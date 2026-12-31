import { DatabaseSync } from "node:sqlite";

export const PRODUCTION_D1_DATABASE_ID = "17c6024d-df21-48d4-9be9-afbbbbe2d770";

const FORBIDDEN_KEYWORDS = new Set([
  "INSERT",
  "UPDATE",
  "DELETE",
  "REPLACE",
  "DROP",
  "ALTER",
  "CREATE",
  "ATTACH",
  "DETACH",
  "VACUUM",
  "REINDEX",
  "BEGIN",
  "COMMIT",
  "ROLLBACK",
  "SAVEPOINT",
  "RELEASE",
  "EXPLAIN",
  "ANALYZE",
  "INTO",
]);

function stripCommentsAndLiterals(sql) {
  let noComments = "";
  let tokensOnly = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Line comment
    if (ch === "-" && next === "-") {
      i += 2;
      while (i < n && sql[i] !== "\n") i++;
      noComments += " ";
      tokensOnly += " ";
      continue;
    }
    // Block comment
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(sql[i] === "*" && sql[i + 1] === "/")) i++;
      if (i >= n) throw new Error("Unclosed SQL block comment rejected.");
      i += 2;
      noComments += " ";
      tokensOnly += " ";
      continue;
    }
    // Single or double quoted string / identifier literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let lit = ch;
      i++;
      while (i < n) {
        const c = sql[i];
        lit += c;
        if (c === quote) {
          if (sql[i + 1] === quote) {
            lit += sql[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      noComments += lit;
      tokensOnly += " __LIT__ ";
      continue;
    }
    noComments += ch;
    tokensOnly += ch;
    i++;
  }
  return {
    cleaned: noComments.trim(),
    tokensOnly: tokensOnly.trim(),
  };
}

/**
 * Enforces strictly read-only single-statement SQL before any local or remote execution.
 */
export function assertReadOnlySql(rawSql) {
  if (typeof rawSql !== "string" || !rawSql.trim()) {
    throw new Error("SQL statement must be a non-empty string.");
  }
  const { cleaned, tokensOnly } = stripCommentsAndLiterals(rawSql);
  if (!cleaned) throw new Error("Empty SQL after stripping comments.");

  // Allow at most one trailing semicolon; reject multi-statement payloads.
  const withoutTrailingSemi = tokensOnly.replace(/;\s*$/, "");
  if (withoutTrailingSemi.includes(";")) {
    throw new Error("Multi-statement SQL is strictly forbidden in read-only audit mode.");
  }

  const normalizedUpper = withoutTrailingSemi.trim().toUpperCase();
  const pragmaMatch = cleaned.replace(/;\s*$/, "").trim().match(
    /^PRAGMA\s+(table_info|index_list)\(\s*'?([a-zA-Z0-9_]+)'?\s*\)$/i
  );
  if (normalizedUpper.startsWith("PRAGMA")) {
    if (!pragmaMatch) {
      throw new Error("Only read-only PRAGMA table_info(<table_name>) or PRAGMA index_list(<table_name>) are allowed.");
    }
    return cleaned.replace(/;\s*$/, "").trim();
  }

  if (!/^(SELECT|WITH)\s/.test(normalizedUpper)) {
    throw new Error("Only SELECT, WITH, and whitelisted read-only PRAGMA statements are permitted.");
  }

  const words = normalizedUpper.split(/[^A-Z0-9_]+/).filter(Boolean);
  for (const w of words) {
    if (FORBIDDEN_KEYWORDS.has(w)) {
      throw new Error(`Forbidden SQL keyword "${w}" detected in read-only audit query.`);
    }
  }
  return cleaned.replace(/;\s*$/, "").trim();
}

export class CloudflareD1ReadClient {
  constructor({
    accountId,
    databaseId,
    apiToken,
    environment = "production_d1",
    expectedDatabaseId = PRODUCTION_D1_DATABASE_ID,
    fetchImpl = fetch,
    baseUrl = "https://api.cloudflare.com/client/v4",
  }) {
    if (!accountId || !databaseId || !apiToken) {
      throw new Error("CloudflareD1ReadClient requires accountId, databaseId, and apiToken.");
    }
    if (environment === "production_d1" && databaseId !== expectedDatabaseId) {
      throw new Error(
        `Environment isolation error: production_d1 requires databaseId="${expectedDatabaseId}", received "${databaseId}".`
      );
    }
    this.accountId = String(accountId);
    this.databaseId = String(databaseId);
    this.apiToken = String(apiToken);
    this.environment = environment;
    this.fetchImpl = fetchImpl;
    this.baseUrl = String(baseUrl).replace(/\/$/, "");
    this.queriesExecuted = 0;
  }

  async query(sql, params = []) {
    const safeSql = assertReadOnlySql(sql);
    const endpoint = `${this.baseUrl}/accounts/${encodeURIComponent(this.accountId)}/d1/database/${encodeURIComponent(this.databaseId)}/query`;
    const bodyStr = JSON.stringify({ sql: safeSql, params: Array.isArray(params) ? params : [] });

    let res;
    let text = "";
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      res = await this.fetchImpl(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
        },
        body: bodyStr,
      });
      text = await res.text();
      if (![429, 502, 503, 504].includes(res.status) || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 150 * attempt));
    }

    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`Cloudflare D1 API returned non-JSON HTTP ${res.status}: ${text.slice(0, 240)}`);
    }
    if (!res.ok || payload.success === false) {
      const msg = (payload && Array.isArray(payload.errors) && payload.errors[0]?.message) || text.slice(0, 240);
      throw new Error(`Cloudflare D1 read error (HTTP ${res.status}): ${msg}`);
    }
    this.queriesExecuted += 1;
    const first = Array.isArray(payload.result) ? payload.result[0] : payload.result;
    return Array.isArray(first?.results) ? first.results : [];
  }

  async first(sql, params = []) {
    const rows = await this.query(sql, params);
    return rows.length ? rows[0] : null;
  }

  async fetchAllRows(table, columns, orderBy, pageSize = 1000) {
    if (!/^[a-zA-Z0-9_]+$/.test(table)) throw new Error(`Invalid table identifier: ${table}`);
    for (const c of columns) {
      if (!/^[a-zA-Z0-9_]+$/.test(c)) throw new Error(`Invalid column identifier: ${c}`);
    }
    const safeOrder = /^[a-zA-Z0-9_,\s]+$/.test(orderBy) ? orderBy : columns[0];
    const rows = [];
    let offset = 0;
    while (true) {
      const sql = `SELECT ${columns.join(", ")} FROM ${table} ORDER BY ${safeOrder} LIMIT ? OFFSET ?`;
      const chunk = await this.query(sql, [pageSize, offset]);
      rows.push(...chunk);
      if (chunk.length < pageSize) break;
      offset += chunk.length;
    }
    return rows;
  }
}

export class LocalSqliteReadClient {
  constructor({ dbPath, environment = "local_dev", inMemoryDb = null }) {
    if (environment === "production_d1") {
      throw new Error("Environment isolation error: LocalSqliteReadClient cannot be used with environment='production_d1'.");
    }
    this.environment = environment;
    this.databaseId = inMemoryDb ? "in_memory_fixture" : String(dbPath);
    this.db = inMemoryDb || new DatabaseSync(dbPath, { readOnly: true });
    this.queriesExecuted = 0;
  }

  async query(sql, params = []) {
    const safeSql = assertReadOnlySql(sql);
    const stmt = this.db.prepare(safeSql);
    const rows = stmt.all(...(Array.isArray(params) ? params : []));
    this.queriesExecuted += 1;
    return rows;
  }

  async first(sql, params = []) {
    const rows = await this.query(sql, params);
    return rows.length ? rows[0] : null;
  }

  async fetchAllRows(table, columns, orderBy, pageSize = 1000) {
    if (!/^[a-zA-Z0-9_]+$/.test(table)) throw new Error(`Invalid table identifier: ${table}`);
    for (const c of columns) {
      if (!/^[a-zA-Z0-9_]+$/.test(c)) throw new Error(`Invalid column identifier: ${c}`);
    }
    const safeOrder = /^[a-zA-Z0-9_,\s]+$/.test(orderBy) ? orderBy : columns[0];
    const rows = [];
    let offset = 0;
    while (true) {
      const sql = `SELECT ${columns.join(", ")} FROM ${table} ORDER BY ${safeOrder} LIMIT ? OFFSET ?`;
      const chunk = await this.query(sql, [pageSize, offset]);
      rows.push(...chunk);
      if (chunk.length < pageSize) break;
      offset += chunk.length;
    }
    return rows;
  }

  close() {
    if (this.db && typeof this.db.close === "function") {
      try { this.db.close(); } catch {}
    }
  }
}
