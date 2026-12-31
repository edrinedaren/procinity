import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROCINITY_SCHEMA_PATH = path.resolve(__dirname, "../../../schema.sql");

export function createInMemoryProcinityDb() {
  const db = new DatabaseSync(":memory:");
  const schemaSql = fs.readFileSync(PROCINITY_SCHEMA_PATH, "utf8");
  db.exec(schemaSql);
  return db;
}

export function seedEdgeCaseDataset(db, { auditDate = "2026-12-30", nowMs = Date.parse("2026-12-31T01:00:00.000Z") } = {}) {
  const winStart = Date.parse(`${auditDate}T00:00:00.000Z`);
  const winEnd = winStart + 86400000;
  const sec = (ms) => Math.floor(ms / 1000);

  // Users: mix of admin, non-admin, seconds created_at, ms created_at, invalid created_at, duplicate email
  const insertUser = db.prepare(
    "INSERT INTO users(id, email, name, handle, pw_hash, google_sub, is_premium, is_admin, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
  );
  // Pre-cutover legacy user missing reg_event (seconds timestamp)
  insertUser.run("u_legacy_sec", "legacy@example.com", "Legacy", "legacy", "hash", null, 0, 0, sec(winStart - 5 * 86400000), nowMs);
  // Pre-cutover admin user
  insertUser.run("u_admin_curr", "admin@example.com", "Admin", "admin", null, "g_adm", 1, 1, sec(winStart - 10 * 86400000), nowMs);
  // Post-cutover user inside UTC window WITH registration_event
  insertUser.run("u_win_ok", "winok@example.com", "WinOk", "winok", "hash", null, 0, 0, winStart, nowMs);
  // Post-cutover user inside UTC window (at exact boundary end - 1ms) MISSING registration_event
  insertUser.run("u_win_missing_reg", "missing@example.com", "Missing", "missing", "hash", null, 0, 0, winEnd - 1, nowMs);
  // User just outside window start (-1ms) and exact end (excluded from window)
  insertUser.run("u_before_win", "before@example.com", "Before", "before", "hash", null, 0, 0, winStart - 1, nowMs);
  insertUser.run("u_at_end_win", "after@example.com", "After", "after", "hash", null, 0, 0, winEnd, nowMs);
  // User who was historically admin, now demoted to non-admin, with invalid created_at (NULL)
  insertUser.run("u_demoted", "demoted@example.com", "Demoted", "demoted", "hash", null, 0, 0, null, nowMs);
  // Duplicate email (case-insensitive)
  insertUser.run("u_dup_email", "WINOK@example.com ", "Dup", "dup", "hash", null, 0, 0, winStart + 1000, nowMs);

  // Registration events (including 1 orphaned row for deleted user)
  const insertReg = db.prepare(
    "INSERT INTO registration_events(user_id, visitor_id, visit_id, auth_method, created_at) VALUES(?,?,?,?,?)"
  );
  insertReg.run("u_win_ok", "v_auth_1", "vis_1", "Password", winStart + 100);
  insertReg.run("u_before_win", "v_before", "vis_before", "Password", winStart - 1);
  insertReg.run("u_at_end_win", "v_after", "vis_after", "Password", winEnd);
  insertReg.run("u_dup_email", "v_dup", "vis_dup", "Password", winStart + 1000);
  insertReg.run("u_deleted_ghost", "v_ghost", "vis_ghost", "Google", winStart + 5000);

  // Businesses: 1 linked non-admin, 1 linked admin, 1 orphaned
  const insertBiz = db.prepare(
    "INSERT INTO businesses(id, user_id, name, category, created_at, updated_at) VALUES(?,?,?,?,?,?)"
  );
  insertBiz.run("biz_1", "u_win_ok", "Shop 1", "Retail", winStart, nowMs);
  insertBiz.run("biz_admin", "u_admin_curr", "Admin Biz", "Services", winStart, nowMs);
  insertBiz.run("biz_orphan", "u_deleted_ghost", "Ghost Biz", "Retail", winStart, nowMs);

  // Sessions: ms valid, sec valid, expired, null, invalid text, unexpired orphan
  const insertSess = db.prepare(
    "INSERT INTO sessions(id, user_id, created_at, expires_at, ua) VALUES(?,?,?,?,?)"
  );
  insertSess.run("s_valid_ms", "u_win_ok", nowMs - 1000, nowMs + 600000, "ua");
  insertSess.run("s_valid_sec", "u_legacy_sec", nowMs - 1000, sec(nowMs + 600000), "ua");
  insertSess.run("s_expired_sec", "u_before_win", nowMs - 5000, sec(nowMs - 10000), "ua");
  insertSess.run("s_null", "u_win_ok", nowMs - 1000, null, "ua");
  insertSess.run("s_zero", "u_win_ok", nowMs - 1000, 0, "ua");
  insertSess.run("s_orphan_valid", "u_deleted_ghost", nowMs - 1000, nowMs + 600000, "ua");

  // Visitors & Visits
  db.prepare(
    "INSERT INTO site_visitors(visitor_id, first_seen_at, last_seen_at, visit_count, is_admin_seen, last_user_id, last_device_type) VALUES(?,?,?,?,?,?,?)"
  ).run("v_auth_1", winStart, winStart + 5000, 5, 0, "u_win_ok", "desktop"); // deliberate mismatch (5 vs 1)

  const insVisit = db.prepare(
    "INSERT INTO site_visits(visit_id, visitor_id, user_id, is_authenticated, is_admin, is_returning, device_type, path, page_views, first_seen_at, last_seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  );
  insVisit.run("vis_auth_1", "v_auth_1", "u_win_ok", 1, 0, 0, "desktop", "/", 3, winStart, winStart + 5000); // page_views=3 > 1 pv event row
  insVisit.run("vis_anon_1", "v_anon_1", "", 0, 0, 0, "mobile", "/", 1, winStart + 1000, winStart + 2000);
  insVisit.run("vis_drift_1", "v_drift_1", "u_admin_curr", 1, 0, 0, "desktop", "/", 1, winStart + 3000, winStart + 4000);

  // Page view events (Q6.1, Q6.2, Q6.3, Q7 drift, UTC boundaries)
  const insPv = db.prepare(
    "INSERT INTO site_page_view_events(event_id, visit_id, visitor_id, user_id, is_admin, path, created_at) VALUES(?,?,?,?,?,?,?)"
  );
  // Confirmed auth non-admin in window
  insPv.run("pv_auth_1", "vis_auth_1", "v_auth_1", "u_win_ok", 0, "/", winStart);
  // Confirmed anon in window
  insPv.run("pv_anon_1", "vis_anon_1", "v_anon_1", "", 0, "/discover", winEnd - 1);
  // Outside window boundaries (excluded!)
  insPv.run("pv_before", "vis_anon_1", "v_anon_1", "", 0, "/", winStart - 1);
  insPv.run("pv_at_end", "vis_anon_1", "v_anon_1", "", 0, "/", winEnd);
  // Admin drift direction 1: event is_admin=0, current user u_admin_curr is is_admin=1 (seconds ts!)
  insPv.run("pv_drift_up", "vis_drift_1", "v_drift_1", "u_admin_curr", 0, "/admin", sec(winStart + 60000));
  // Admin drift direction 2: event is_admin=1, current user u_demoted is is_admin=0
  insPv.run("pv_drift_down", "vis_demoted", "v_demoted", "u_demoted", 1, "/admin", winStart + 70000);
  // Deleted user event
  insPv.run("pv_deleted_u", "vis_ghost", "v_ghost", "u_deleted_ghost", 0, "/", winStart + 80000);

  // Usage sessions:
  // 1) last_seen inside window WITH confirmed PV for v_auth_1 -> in Q6.4, NOT in Q6.5
  const insUs = db.prepare(
    "INSERT INTO site_usage_sessions(session_id, visitor_id, user_id, is_admin, active_seconds, first_seen_at, last_seen_at) VALUES(?,?,?,?,?,?,?)"
  );
  insUs.run("us_with_pv", "v_auth_1", "u_win_ok", 0, 120, winStart, winStart + 10000);
  // 2) last_seen inside window WITHOUT confirmed PV -> in BOTH Q6.4 and Q6.5
  insUs.run("us_hb_only_in_win", "v_hb_only", "", 0, 30, winStart + 1000, winStart + 5000);
  // 3) overlaps entire window (started before, ended after) WITHOUT confirmed PV -> in Q6.5, NOT Q6.4
  insUs.run("us_span_overlap", "v_hb_span", "", 0, 60, winStart - 5000, winEnd + 5000);

  // Counters
  db.prepare("INSERT INTO analytics_counters(day, metric, count) VALUES(?,?,?)").run(auditDate, "bot_filtered_requests", 17);

  return { winStart, winEnd, nowMs };
}
