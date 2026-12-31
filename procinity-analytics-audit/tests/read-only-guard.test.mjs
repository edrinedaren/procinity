import test from "node:test";
import assert from "node:assert/strict";
import {
  assertReadOnlySql,
  CloudflareD1ReadClient,
  LocalSqliteReadClient,
  PRODUCTION_D1_DATABASE_ID,
} from "../src/d1/read-only-client.mjs";

test("assertReadOnlySql permits safe SELECT, WITH, and PRAGMA table_info queries", () => {
  assert.doesNotThrow(() => assertReadOnlySql("SELECT COUNT(*) FROM users"));
  assert.doesNotThrow(() => assertReadOnlySql("/* comment */ WITH x AS (SELECT 1) SELECT * FROM x;"));
  assert.doesNotThrow(() => assertReadOnlySql("SELECT '--DELETE FROM users' AS txt"));
  assert.doesNotThrow(() => assertReadOnlySql("PRAGMA table_info('users')"));
  assert.doesNotThrow(() => assertReadOnlySql("PRAGMA index_list(site_visits)"));
});

test("assertReadOnlySql rejects mutations, DDL, multi-statements, and writable PRAGMAs", () => {
  const blocked = [
    "DELETE FROM users",
    "UPDATE users SET is_admin = 1",
    "INSERT INTO users(id, email) VALUES('1', 'x')",
    "DROP TABLE users",
    "ALTER TABLE users ADD COLUMN evil TEXT",
    "CREATE TABLE x(id TEXT)",
    "SELECT 1; DROP TABLE users",
    "WITH cte AS (SELECT 1) DELETE FROM users",
    "PRAGMA journal_mode = OFF",
    "PRAGMA writable_schema = ON",
    "ATTACH DATABASE 'x.db' AS x",
    "VACUUM",
  ];
  for (const sql of blocked) {
    assert.throws(() => assertReadOnlySql(sql), /forbidden|Only SELECT|Only read-only|Multi-statement/i, `Should reject: ${sql}`);
  }
});

test("CloudflareD1ReadClient enforces production database_id allowlist and rejects mutations pre-network", async () => {
  assert.throws(
    () =>
      new CloudflareD1ReadClient({
        accountId: "acc_1",
        databaseId: "wrong-db-id",
        apiToken: "tok",
        environment: "production_d1",
      }),
    /Environment isolation error/
  );

  let networkCalls = 0;
  const client = new CloudflareD1ReadClient({
    accountId: "acc_1",
    databaseId: PRODUCTION_D1_DATABASE_ID,
    apiToken: "tok",
    environment: "production_d1",
    fetchImpl: async () => {
      networkCalls += 1;
      return new Response(JSON.stringify({ success: true, result: [{ results: [{ n: 1 }] }] }), { status: 200 });
    },
  });

  await assert.rejects(() => client.query("DELETE FROM users"), /Forbidden SQL keyword|Only SELECT/);
  assert.equal(networkCalls, 0, "Forbidden query must fail before making any HTTP call");

  const rows = await client.query("SELECT 1 AS n");
  assert.equal(rows[0].n, 1);
  assert.equal(networkCalls, 1);
});

test("LocalSqliteReadClient refuses environment='production_d1'", () => {
  assert.throws(
    () => new LocalSqliteReadClient({ dbPath: ":memory:", environment: "production_d1" }),
    /Environment isolation error/
  );
});

test("CloudflareD1ReadClient retries transient 503 read errors up to 3 attempts", async () => {
  let calls = 0;
  const client = new CloudflareD1ReadClient({
    accountId: "acc_1",
    databaseId: PRODUCTION_D1_DATABASE_ID,
    apiToken: "tok",
    environment: "production_d1",
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(JSON.stringify({ success: false, errors: [{ message: "Service unavailable" }] }), { status: 503 });
      }
      return new Response(JSON.stringify({ success: true, result: [{ results: [{ ok: 1 }] }] }), { status: 200 });
    },
  });
  const rows = await client.query("SELECT 1 AS ok");
  assert.equal(rows[0].ok, 1);
  assert.equal(calls, 3);
});
