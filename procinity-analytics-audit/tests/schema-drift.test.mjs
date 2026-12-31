import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInMemoryProcinityDb } from "./fixtures/synthetic-db.mjs";
import { LocalSqliteReadClient } from "../src/d1/read-only-client.mjs";
import { executeAuditPipeline } from "../src/engine/run-audit-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../config/schema-manifest.v1.json"), "utf8"));

test("Schema drift detector flags missing column and prevents fabricated zeros", async () => {
  const db = createInMemoryProcinityDb();
  // Drop auth_method column from registration_events to simulate schema change
  db.exec("ALTER TABLE registration_events DROP COLUMN auth_method");

  const readClient = new LocalSqliteReadClient({ inMemoryDb: db, environment: "local_dev" });
  try {
    const res = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate: "2026-12-30",
      dryRun: true,
    });

    assert.equal(res.report.schema_check.ok, false);
    assert.deepEqual(res.report.schema_check.missing_columns.registration_events, ["auth_method"]);
    assert.equal(res.report.metric_statuses.registrations, "unavailable");
    assert.equal(res.report.source_b_direct_sql.domains.registrations.available, false);
    assert.equal(res.report.source_c_js_recalculation.domains.registrations.available, false);
    // Unaffected domains still succeed and achieve parity
    assert.equal(res.ok, true);
    assert.equal(res.report.metric_statuses.accounts, undefined);
    assert.equal(res.report.metric_statuses.registered_accounts, "verified");
  } finally {
    readClient.close();
  }
});
