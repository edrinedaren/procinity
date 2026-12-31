import crypto from "node:crypto";

const DOMAIN_DEPENDENCIES = {
  accounts: ["users"],
  businesses: ["businesses", "users"],
  registrations: ["users", "registration_events"],
  sessions: ["sessions", "users"],
  activity: ["site_page_view_events", "site_usage_sessions", "users"],
  visits: ["site_visits", "site_visitors", "users"],
  counters: ["analytics_counters"],
  anomalies: ["users", "sessions", "registration_events", "site_visitors", "site_visits", "site_usage_sessions", "site_page_view_events"],
};

export async function inspectSchemaDrift(readClient, manifest) {
  const objects = await readClient.query(`
    SELECT name, type, sql
    FROM sqlite_master
    WHERE type IN ('table', 'index')
    ORDER BY type ASC, name ASC
  `);

  const presentTables = new Set(objects.filter((r) => r.type === "table").map((r) => r.name));
  const missingTables = [];
  const missingColumns = {};
  const liveSchemaColumns = {};

  for (const [tableName, spec] of Object.entries(manifest.tables || {})) {
    if (!presentTables.has(tableName)) {
      if (spec.required !== false) missingTables.push(tableName);
      liveSchemaColumns[tableName] = null;
      continue;
    }
    const colsInfo = await readClient.query(`PRAGMA table_info('${tableName}')`);
    const colNames = colsInfo.map((c) => c.name);
    liveSchemaColumns[tableName] = colsInfo.map((c) => ({ name: c.name, type: c.type, notnull: c.notnull }));

    const colSet = new Set(colNames);
    const missingForTable = (spec.columns || []).filter((reqCol) => !colSet.has(reqCol));
    if (missingForTable.length > 0) {
      missingColumns[tableName] = missingForTable;
    }
  }

  const manifestTableSet = new Set(Object.keys(manifest.tables || {}));
  const unexpectedTables = Array.from(presentTables)
    .filter((t) => !t.startsWith("sqlite_") && !manifestTableSet.has(t))
    .sort();

  const unusableTables = new Set([
    ...missingTables,
    ...Object.keys(missingColumns),
  ]);

  const domainAvailability = {};
  for (const [domain, deps] of Object.entries(DOMAIN_DEPENDENCIES)) {
    const blockedBy = deps.filter((t) => unusableTables.has(t));
    domainAvailability[domain] = {
      available: blockedBy.length === 0,
      blocked_by: blockedBy,
    };
  }

  const schemaDigestInput = JSON.stringify({ objects, liveSchemaColumns });
  const schema_sha256 = crypto.createHash("sha256").update(schemaDigestInput, "utf8").digest("hex");

  return {
    ok: missingTables.length === 0 && Object.keys(missingColumns).length === 0,
    manifest_version: manifest.version || "v1",
    schema_sha256,
    present_table_count: presentTables.size,
    missing_tables: missingTables,
    missing_columns: missingColumns,
    unexpected_tables: unexpectedTables,
    domain_availability: domainAvailability,
  };
}
