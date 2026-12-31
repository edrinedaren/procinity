import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInMemoryProcinityDb, seedEdgeCaseDataset } from "./fixtures/synthetic-db.mjs";
import { LocalSqliteReadClient } from "../src/d1/read-only-client.mjs";
import { inspectSchemaDrift } from "../src/engine/schema-check.mjs";
import { runSourceBSql } from "../src/engine/sql-runner.mjs";
import { runSourceCJs } from "../src/engine/js-recalculate.mjs";
import { executeAuditPipeline } from "../src/engine/run-audit-core.mjs";
import { normalizeTsMs, utcDayWindow } from "../src/engine/timestamps.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../config/schema-manifest.v1.json"), "utf8"));

test("Timestamp normalization handles seconds, milliseconds, boundaries, NULL, 0, strings, and far future", () => {
  assert.deepEqual(normalizeTsMs(1700000000), { ms: 1700000000000, kind: "seconds" });
  assert.deepEqual(normalizeTsMs(1700000000123), { ms: 1700000000123, kind: "ms" });
  assert.deepEqual(normalizeTsMs(null), { ms: null, kind: "null" });
  assert.deepEqual(normalizeTsMs(0), { ms: null, kind: "invalid" });
  assert.deepEqual(normalizeTsMs(-100), { ms: null, kind: "invalid" });
  assert.deepEqual(normalizeTsMs("1700000000"), { ms: null, kind: "invalid" });
  assert.deepEqual(normalizeTsMs(9e15), { ms: null, kind: "invalid" });

  const w = utcDayWindow("2026-12-30");
  assert.equal(w.win_end_ms - w.win_start_ms, 86400000);
});

test("Source B (SQL) and Source C (JS) agree 100% across edge cases, drift, cutovers, and Source A discrepancies", async () => {
  const db = createInMemoryProcinityDb();
  const auditDate = "2026-12-30";
  const { winStart, winEnd, nowMs } = seedEdgeCaseDataset(db, { auditDate });
  const readClient = new LocalSqliteReadClient({ inMemoryDb: db, environment: "local_dev" });

  try {
    // 1. Run with known cutover_ms just before winStart (separates legacy vs post-tracking)
    const knownRes = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate,
      nowMs,
      mode: "daily",
      cutoverMs: winStart - 100000,
      sourceAPayload: {
        generated_at: nowMs,
        timezone: "UTC",
        totals: {
          total_users: 8, // includes admin
          businesses_count: 3, // includes 1 orphan
        },
        visitor_stats: {
          active_sessions: 3, // site_visits instead of valid auth sessions (2)
        },
        conversion: {
          registrations: 4,
          visitors: 2,
          rate_percent: 100, // artificially capped
        },
      },
      dryRun: true,
    });

    assert.equal(knownRes.ok, true, "All domains must achieve exact SQL vs JS parity");
    const b = knownRes.report.source_b_direct_sql.domains;

    // Accounts & Businesses
    assert.equal(b.accounts.total_accounts, 8);
    assert.equal(b.accounts.admin_accounts, 1);
    assert.equal(b.accounts.non_admin_accounts, 7);
    assert.equal(b.accounts.created_at_seconds_count, 2);
    assert.equal(b.accounts.created_at_invalid_or_null_count, 1);

    assert.equal(b.businesses.total_businesses, 3);
    assert.equal(b.businesses.linked_businesses, 2);
    assert.equal(b.businesses.orphaned_businesses, 1);

    // Registrations (pre vs post cutover & UTC window bounds [winStart, winEnd))
    assert.equal(b.registrations.pre_tracking_missing_reg_event, 2); // u_legacy_sec, u_admin_curr
    assert.equal(b.registrations.post_tracking_missing_reg_event, 2); // u_win_missing_reg + u_demoted(NULL created_at)
    assert.equal(b.registrations.orphaned_reg_events, 1);
    assert.equal(b.registrations.window_users_total, 3); // u_win_ok (@winStart), u_dup_email, u_win_missing_reg (@winEnd-1); excludes winStart-1 and winEnd
    assert.equal(b.registrations.window_reg_events_total, 3); // u_win_ok, u_dup_email, u_deleted_ghost

    // Sessions normalized (seconds + ms + invalid + orphan)
    assert.equal(b.sessions.total_sessions, 6);
    assert.equal(b.sessions.valid_auth_sessions, 2);
    assert.equal(b.sessions.expired_auth_sessions, 1);
    assert.equal(b.sessions.seconds_format_expires_at, 2);
    assert.equal(b.sessions.null_or_invalid_expires_at, 2);
    assert.equal(b.sessions.valid_unexpired_orphaned_sessions, 1);

    // Activity taxonomy separation Q6.1 - Q6.5
    assert.equal(b.activity.confirmed_active_auth_non_admin, 2); // u_win_ok + pv_deleted_u (u_deleted_ghost non-admin event); excludes u_admin_curr!
    assert.equal(b.activity.confirmed_active_anon_visitors, 1); // v_anon_1 only (edges excluded)
    assert.equal(b.activity.admin_accounts_by_event_flag, 1); // u_demoted (ev flag=1)
    assert.equal(b.activity.admin_accounts_by_current_role, 1); // u_admin_curr (curr role=1, ts in seconds!)
    assert.equal(b.activity.sessions_last_seen_in_window, 2); // us_with_pv, us_hb_only_in_win
    assert.equal(b.activity.overlapping_sessions_without_confirmed_pv_event, 2); // us_hb_only_in_win, us_span_overlap

    // Bidirectional admin drift Q7
    assert.equal(b.activity.drift.site_page_view_events.event_non_admin_user_now_admin, 1); // pv_drift_up
    assert.equal(b.activity.drift.site_page_view_events.event_admin_user_now_non_admin, 1); // pv_drift_down
    assert.equal(b.activity.drift.site_page_view_events.deleted_or_missing_user, 1); // pv_deleted_u

    // Anomalies
    assert.equal(b.anomalies.duplicate_email_groups, 1);
    assert.equal(b.anomalies.visits_exceeding_pv_event_rows, 1); // vis_auth_1 (3 vs 1); vis_drift_1 has 1 pv event (pv_drift_up)
    assert.equal(b.anomalies.visitors_visit_count_mismatch, 1);

    // Visitors & admin exclusion all-time summary
    assert.equal(b.visits.total_site_visitors, 1);
    assert.equal(b.visits.total_site_visits, 3);
    assert.equal(b.visits.all_time_non_admin_visits, 2);
    assert.equal(b.visits.all_time_non_admin_unique_visitors, 2);
    assert.equal(b.visits.all_time_admin_excluded_visits, 1); // vis_drift_1 belongs to u_admin_curr
    assert.equal(b.visits.all_time_admin_excluded_visitors, 1);

    // Source A discrepancies detected (accounts, businesses, sessions, conversion cap, visitors, pv rows)
    assert.equal(knownRes.report.source_a_dashboard_comparison.status, "available");
    const discMetrics = new Set(knownRes.report.source_a_dashboard_comparison.discrepancies.map((d) => d.metric));
    assert.ok(discMetrics.has("totals.total_users_includes_admins"));
    assert.ok(discMetrics.has("totals.businesses_count"));
    assert.ok(discMetrics.has("visitor_stats.active_sessions"));
    assert.ok(discMetrics.has("conversion.rate_percent"));

    // Heartbeat UTC window explicitly marked unavailable
    assert.equal(knownRes.report.metric_statuses.heartbeat_confirmed_activity_in_utc_window, "unavailable");

    // 2. Run with cutoverMs = null (UNKNOWN) and omitted Source A (unavailable)
    const unknownRes = await executeAuditPipeline({
      readClient,
      schemaManifest: manifest,
      environment: "local_dev",
      databaseId: "in_memory_fixture",
      auditDate,
      nowMs,
      mode: "daily",
      cutoverMs: null,
      dryRun: true,
    });
    assert.equal(unknownRes.ok, true);
    assert.equal(unknownRes.report.cutover.status, "UNKNOWN");
    assert.equal(unknownRes.report.source_b_direct_sql.domains.registrations.missing_reg_event_cutover_unknown, 4);
    assert.equal(unknownRes.report.source_a_dashboard_comparison.status, "unavailable");
    assert.equal(winStart < winEnd, true);
  } finally {
    readClient.close();
  }
});

test("Source C pagination fetches multi-page tables completely without truncation", async () => {
  const db = createInMemoryProcinityDb();
  const nowMs = Date.now();
  const ins = db.prepare("INSERT INTO users(id, email, is_admin, created_at, updated_at) VALUES(?,?,?,?,?)");
  for (let i = 0; i < 25; i++) {
    ins.run(`u_${String(i).padStart(3, "0")}`, `u${i}@example.com`, i % 5 === 0 ? 1 : 0, nowMs, nowMs);
  }
  const readClient = new LocalSqliteReadClient({ inMemoryDb: db, environment: "local_dev" });
  const schemaCheck = await inspectSchemaDrift(readClient, manifest);
  // Override fetchAllRows default pageSize implicitly via direct test on fetchAllRows + full recalc
  const paginated = await readClient.fetchAllRows("users", ["id", "is_admin"], "id ASC", 7);
  assert.equal(paginated.length, 25);

  const b = await runSourceBSql(readClient, { win_start_ms: nowMs - 1000, win_end_ms: nowMs + 1000, now_ms: nowMs, schemaCheck });
  const c = await runSourceCJs(readClient, { win_start_ms: nowMs - 1000, win_end_ms: nowMs + 1000, now_ms: nowMs, schemaCheck });
  assert.deepEqual(b.domains.accounts, c.domains.accounts);
  readClient.close();
});
