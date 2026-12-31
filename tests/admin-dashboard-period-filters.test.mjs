import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function createTestEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.join(ROOT, "schema.sql"), "utf-8"));
  const migrationsDir = path.join(ROOT, "migrations");
  if (fs.existsSync(migrationsDir)) {
    for (const f of fs.readdirSync(migrationsDir).sort()) {
      if (!f.endsWith(".sql")) continue;
      try {
        sqlite.exec(fs.readFileSync(path.join(migrationsDir, f), "utf-8"));
      } catch {}
    }
  }

  const DB = {
    prepare(sql) {
      let bound = [];
      return {
        bind(...args) {
          bound = args.map((a) => (a === undefined ? null : a));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...bound);
          return row ? (col ? row[col] : row) : null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bound) || [], success: true, meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...bound);
          return {
            success: true,
            meta: { changes: meta.changes, last_row_id: Number(meta.lastInsertRowid || 0) },
          };
        },
      };
    },
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        try { sqlite.exec("ROLLBACK"); } catch {}
        throw err;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };

  return { sqlite, env: { DB } };
}

async function apiCall(env, method, apiPath, body, cookie) {
  const headers = {
    origin: "https://test.local",
    "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    "cf-connecting-ip": "102.88.10.20",
  };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await worker.fetch(
    new Request("https://test.local/api/" + apiPath, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    env
  );
  const sc = res.headers.get("set-cookie");
  const nextCookie = sc ? sc.split(";")[0] : cookie;
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data, cookie: nextCookie };
}

test("public/index.html admin dashboard defaults to Last 24 Hours, has 1/3/7/30d filters without All Time, and updates all cards", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");

  // Compile all inline scripts to ensure zero SyntaxErrors
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let idx = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    idx++;
    new vm.Script(match[1], { filename: `public/index.html#script-${idx}` });
  }
  assert.ok(idx > 0);

  // Check default state initialization in source
  const initStart = html.indexOf("window._adminDash = window._adminDash || null;");
  const initEnd = html.indexOf("window.toggleAdminRegFilter = function", initStart);
  assert.ok(initStart > 0 && initEnd > initStart);
  const initSrc = html.slice(initStart, initEnd);

  const calls = [];
  const initSandbox = {
    window: {},
    render: () => {},
  };
  initSandbox.window.loadAdminDashboard = (f) => calls.push(["dash", f, initSandbox.window._adminPeriodDays]);
  initSandbox.window.loadAdminRegPopupAccounts = (p) => calls.push(["regPopup", p, initSandbox.window._adminPeriodDays]);
  vm.createContext(initSandbox);
  vm.runInContext(initSrc, initSandbox);

  assert.equal(initSandbox.window._adminPeriodDays, 1);
  assert.equal(initSandbox.window._adminUsageDays, 1);
  assert.equal(initSandbox.window._adminRegistrationDays, 1);
  assert.equal(initSandbox.window._adminVisitorsDays, 1);

  // Changing filter updates all synchronized period vars & reloads dashboard
  initSandbox.window.selectAdminPeriod(3);
  assert.equal(initSandbox.window._adminPeriodDays, 3);
  assert.equal(initSandbox.window._adminUsageDays, 3);
  assert.equal(initSandbox.window._adminRegistrationDays, 3);
  assert.equal(initSandbox.window._adminVisitorsDays, 3);
  assert.deepEqual(calls[0], ["dash", true, 3]);

  // Extract adminView() and render with both 24h and 7d payloads to confirm primary numbers are period numbers (not lifetime totals!)
  const viewStart = html.indexOf("function adminView(){");
  const viewEnd = html.indexOf("function adminUploadView(){", viewStart);
  assert.ok(viewStart > 0 && viewEnd > viewStart);
  const viewSrc = html.slice(viewStart, viewEnd);

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const makeDashPayload = (days) => ({
    ok: true,
    timezone: "UTC",
    period_days: days,
    totals: {
      total_users: 999, // even if present, must NOT be rendered on Registered accounts card
      businesses_count: days === 1 ? 2 : 5,
      businesses_selected: days === 1 ? 2 : 5,
      businesses_in_period: days === 1 ? 2 : 5,
      registered_selected: days === 1 ? 3 : 8,
      registered_in_visitor_window: days === 1 ? 3 : 8,
      premium_subscribers: 14,
    },
    visitors: days === 1 ? 11 : 44,
    visitor_stats: {
      period_days: days,
      total_visits: days === 1 ? 15 : 62,
      unique_visitors: days === 1 ? 11 : 44,
      returning_visitors: days === 1 ? 4 : 19,
      active_sessions: 2,
      page_views: days === 1 ? 30 : 120,
      admin_excluded_visits: days === 1 ? 1 : 6,
      admin_excluded_visitors: 1,
      devices: { mobile: 8, desktop: 3, tablet: 0 },
    },
    conversion: {
      period_days: days,
      registrations: days === 1 ? 2 : 7,
      total_registrations: days === 1 ? 3 : 8,
      unattributed_registrations: 1,
      visitors: days === 1 ? 11 : 44,
      rate_percent: days === 1 ? 18.2 : 15.9,
    },
    activity: {
      period_days: days,
      active_in_period: days === 1 ? 6 : 23,
      active_in_period_signed_in: days === 1 ? 2 : 9,
      active_24h: 6,
      active_24h_signed_in: 2,
      active_7d: 23,
      avg_session_seconds: days === 1 ? 180 : 420,
    },
    daily_usage: {
      avg_daily_seconds: days === 1 ? 240 : 540,
      total_seconds: 1200,
      tracked_visitors: 5,
    },
    registration_methods: { google_accounts: 2, password_accounts: 1, passkey_accounts: 0 },
    diagnostics: {
      timezone: "UTC",
      period_days: days,
      tables_ready: true,
      bot_filtered_requests: days === 1 ? 5 : 27,
      admin_excluded_visits: days === 1 ? 1 : 6,
      admin_excluded_visitors: 1,
      cumulative: {
        total_accounts: 999,
        non_admin_accounts: 997,
        total_businesses: 250,
        total_visits: 4200,
        bot_filtered_requests: 310,
      },
      last_visit_recorded_at: Date.now(),
      last_registration_at: Date.now(),
    },
  });

  const sb24 = {
    PX: { u: { id: "adm", is_admin: true }, e: esc },
    window: {
      PX: { u: { id: "adm", is_admin: true }, e: esc },
      _adminPeriodDays: 1,
      _adminVisitorsFilterOpen: true,
      _adminRegistrationFilterOpen: true,
      _adminDash: makeDashPayload(1),
    },
    setTimeout: () => 0,
  };
  vm.createContext(sb24);
  const html24 = vm.runInContext(viewSrc + "; adminView();", sb24);

  assert.ok(!html24.includes("All time"), "Admin dashboard must NOT offer an All time option");
  assert.ok(!html24.includes("All Time"), "Admin dashboard must NOT offer an All Time option");
  assert.ok(html24.includes('<option value="1" selected>24 hours</option>'), "Header filter defaults to 24 hours");
  assert.ok(html24.includes('<option value="3" >3 days</option>'));
  assert.ok(html24.includes('<option value="7" >7 days</option>'));
  assert.ok(html24.includes('<option value="30" >30 days</option>'));
  assert.ok(html24.includes("Active visitors · 24 hours"));
  assert.ok(html24.includes("Current premium subscribers"));
  assert.ok(html24.includes("Current active state"));
  assert.ok(html24.includes("Selected period (Last 24 hours):"));
  assert.ok(html24.includes("All-time cumulative: Accounts 999 · Businesses 250"));
  // Primary Registered accounts card must show 3 (not 999)
  assert.ok(html24.includes(">3</div><div class=\"mu\" style=\"margin-top:3px\">Last 24 hours · tap to view list</div>"));
  // Primary Registered businesses card must show 2 (not 250)
  assert.ok(html24.includes("Registered businesses</div><div style=\"font-size:25px;font-weight:700;margin-top:5px\">2</div>"));

  // Switch to 7 days and assert every applicable metric updates dynamically
  const sb7 = {
    PX: { u: { id: "adm", is_admin: true }, e: esc },
    window: {
      PX: { u: { id: "adm", is_admin: true }, e: esc },
      _adminPeriodDays: 7,
      _adminDash: makeDashPayload(7),
    },
    setTimeout: () => 0,
  };
  vm.createContext(sb7);
  const html7 = vm.runInContext(viewSrc + "; adminView();", sb7);
  assert.ok(html7.includes("Active visitors · 7 days"));
  assert.ok(!html7.includes("Active · 24 hours"), "Active card must not remain hardcoded to 24 hours on 7d filter");
  assert.ok(html7.includes("9 signed-in · Last 7 days"));
  assert.ok(html7.includes("Selected period (Last 7 days):"));
  assert.ok(html7.includes(">8</div><div class=\"mu\" style=\"margin-top:3px\">Last 7 days · tap to view list</div>"));
  assert.ok(html7.includes("Registered businesses</div><div style=\"font-size:25px;font-weight:700;margin-top:5px\">5</div>"));
  assert.ok(html7.includes("Average session</div><div style=\"font-size:25px;font-weight:700;margin-top:5px\">7 min</div>"));
  assert.ok(html7.includes("Average daily use</div><div style=\"font-size:25px;font-weight:700;margin-top:5px\">9 min</div>"));
});

test("GET /api/admin/analytics defaults to 24h and returns exact period-accurate metrics for 1, 3, 7, and 30 days", async () => {
  const { sqlite, env } = createTestEnv();
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 86400 * 1000;

  // Create admin account dated 60 days ago (so excluded from 1/3/7/30 and also flagged is_admin=1)
  const adminSignup = await apiCall(env, "POST", "auth/signup", {
    email: "admin-dash@example.com",
    password: "AdminPassword123!",
    name: "Dashboard Admin",
  });
  assert.equal(adminSignup.status, 200);
  const adminId = adminSignup.data.user.id;
  sqlite.prepare("UPDATE users SET is_admin=1, is_premium=1, created_at=? WHERE id=?").run(now - 60 * day, adminId);

  // Trigger analytics tables init via initial default call (no query params -> must default to 1 day = 24h)
  const emptyDefault = await apiCall(env, "GET", "admin/analytics", undefined, adminSignup.cookie);
  assert.equal(emptyDefault.status, 200);
  assert.equal(emptyDefault.data.period_days, 1);
  assert.equal(emptyDefault.data.visitor_days, 1);
  assert.equal(emptyDefault.data.registration_days, 1);
  assert.equal(emptyDefault.data.daily_usage_days, 1);

  // Seed users across all 5 time buckets:
  // Bucket 24h (6h ago): u1 (attributed non-admin, premium), u2 (unattributed non-admin), uAdmNew (new admin 6h ago - MUST be excluded!)
  // Bucket 3d (2d ago): u3 (attributed non-admin)
  // Bucket 7d (5d ago): u4 (attributed non-admin, seconds-unit created_at to test normalizeTsExpr!)
  // Bucket 30d (15d ago): u5 (unattributed non-admin)
  // Bucket >30d (45d ago): uOld (non-admin, premium)
  const insUser = sqlite.prepare("INSERT INTO users (id, email, name, pw_hash, is_premium, is_admin, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)");
  const insRegEv = sqlite.prepare("INSERT INTO registration_events (user_id, visitor_id, visit_id, auth_method, created_at) VALUES (?,?,?,?,?)");
  const insVisitor = sqlite.prepare("INSERT INTO site_visitors (visitor_id, first_seen_at, last_seen_at, visit_count, is_admin_seen, last_user_id, last_device_type) VALUES (?,?,?,?,?,?,?)");
  const insVisit = sqlite.prepare("INSERT INTO site_visits (visit_id, visitor_id, user_id, is_authenticated, is_admin, is_returning, device_type, path, page_views, first_seen_at, last_seen_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
  const insSess = sqlite.prepare("INSERT INTO site_usage_sessions (session_id, visitor_id, user_id, is_admin, active_seconds, first_seen_at, last_seen_at) VALUES (?,?,?,?,?,?,?)");
  const insDaily = sqlite.prepare("INSERT INTO site_usage_daily (visitor_id, day, active_seconds, is_admin) VALUES (?,?,?,?)");
  const insBiz = sqlite.prepare("INSERT INTO businesses (id, user_id, name, category, location, created_at, updated_at) VALUES (?,?,?,?,?,?,?)");
  const insCounter = sqlite.prepare("INSERT INTO analytics_counters (day, metric, count) VALUES (?,?,?)");

  // Users
  insUser.run("u-24h-a", "u24a@example.com", "U24A", "h", 1, 0, now - 6 * hour, now - 6 * hour);
  insUser.run("u-24h-b", "u24b@example.com", "U24B", "h", 0, 0, now - 8 * hour, now - 8 * hour);
  insUser.run("u-24h-adm", "u24adm@example.com", "U24Adm", "h", 0, 1, now - 5 * hour, now - 5 * hour);
  insUser.run("u-3d", "u3d@example.com", "U3D", "h", 0, 0, now - 2 * day, now - 2 * day);
  insUser.run("u-7d", "u7d@example.com", "U7D", "h", 0, 0, Math.floor((now - 5 * day) / 1000), Math.floor((now - 5 * day) / 1000)); // seconds!
  insUser.run("u-30d", "u30d@example.com", "U30D", "h", 0, 0, now - 15 * day, now - 15 * day);
  insUser.run("u-old", "uold@example.com", "UOld", "h", 1, 0, now - 45 * day, now - 45 * day);

  // Visitors & visits
  // 24h: v-24a (attributed to u-24h-a, returning), v-24b (guest), v-adm (admin activity - MUST exclude)
  insVisitor.run("v-24a", now - 2 * day, now - 5 * hour, 2, 0, "u-24h-a", "mobile");
  insVisit.run("vis-24a-1", "v-24a", "u-24h-a", 1, 0, 1, "mobile", "/discover", 3, now - 6 * hour, now - 5 * hour);
  insVisitor.run("v-24b", now - 4 * hour, now - 3 * hour, 1, 0, "", "desktop");
  insVisit.run("vis-24b-1", "v-24b", "", 0, 0, 0, "desktop", "/market", 2, now - 4 * hour, now - 3 * hour);
  insVisitor.run("v-adm", now - 10 * day, now - 1 * hour, 5, 1, adminId, "desktop");
  insVisit.run("vis-adm-1", "v-adm", adminId, 1, 1, 1, "desktop", "/me/Admin", 4, now - 2 * hour, now - 1 * hour);
  insVisit.run("vis-adm-2", "v-adm", "u-24h-adm", 1, 1, 1, "desktop", "/me/Admin", 2, now - 2 * day, now - 2 * day);

  // 3d: v-3d (returning, attributed to u-3d)
  insVisitor.run("v-3d", now - 4 * day, now - 2 * day, 2, 0, "u-3d", "mobile");
  insVisit.run("vis-3d-1", "v-3d", "u-3d", 1, 0, 1, "mobile", "/discover", 5, now - 2 * day, now - 2 * day);

  // 7d: v-7d (attributed to u-7d, non-returning)
  insVisitor.run("v-7d", now - 5 * day, now - 5 * day, 1, 0, "u-7d", "desktop");
  insVisit.run("vis-7d-1", "v-7d", "u-7d", 1, 0, 0, "desktop", "/discover", 2, now - 5 * day, now - 5 * day);

  // 30d: v-30d (returning guest), plus >30d: v-old
  insVisitor.run("v-30d", now - 20 * day, now - 15 * day, 2, 0, "", "mobile");
  insVisit.run("vis-30d-1", "v-30d", "", 0, 0, 1, "mobile", "/discover", 1, now - 15 * day, now - 15 * day);
  insVisitor.run("v-old", now - 50 * day, now - 45 * day, 1, 0, "u-old", "desktop");
  insVisit.run("vis-old-1", "v-old", "u-old", 1, 0, 0, "desktop", "/discover", 1, now - 45 * day, now - 45 * day);

  // Registration attribution events
  insRegEv.run("u-24h-a", "v-24a", "vis-24a-1", "Password", now - 6 * hour);
  insRegEv.run("u-24h-b", "", "", "Password", now - 8 * hour); // unattributed
  insRegEv.run("u-24h-adm", "v-adm", "vis-adm-1", "Password", now - 5 * hour); // admin (excluded!)
  insRegEv.run("u-3d", "v-3d", "vis-3d-1", "Password", now - 2 * day);
  insRegEv.run("u-7d", "v-7d", "vis-7d-1", "Password", Math.floor((now - 5 * day) / 1000));
  insRegEv.run("u-30d", "", "", "Password", now - 15 * day); // unattributed
  insRegEv.run("u-old", "v-old", "vis-old-1", "Password", now - 45 * day);

  // Usage sessions (for active_in_period, avg_session_seconds, and 24h daily_usage)
  insSess.run("sess-24a", "v-24a", "u-24h-a", 0, 120, now - 6 * hour, now - 5 * hour);
  insSess.run("sess-adm", "v-adm", adminId, 1, 900, now - 2 * hour, now - 1 * hour); // excluded admin!
  insSess.run("sess-3d", "v-3d", "u-3d", 0, 240, now - 2 * day, now - 2 * day);
  insSess.run("sess-7d", "v-7d", "u-7d", 0, 360, now - 5 * day, now - 5 * day);
  insSess.run("sess-30d", "v-30d", "", 0, 480, now - 15 * day, now - 15 * day);
  insSess.run("sess-old", "v-old", "u-old", 0, 600, now - 45 * day, now - 45 * day);

  // Daily usage buckets (for 3d, 7d, 30d)
  const dayStr = (offsetDays) => new Date(now - offsetDays * day).toISOString().slice(0, 10);
  insDaily.run("v-24a", dayStr(0), 120, 0);
  insDaily.run("v-adm", dayStr(0), 900, 1); // excluded admin
  insDaily.run("v-3d", dayStr(2), 240, 0);
  insDaily.run("v-7d", dayStr(5), 360, 0);
  insDaily.run("v-30d", dayStr(15), 480, 0);
  insDaily.run("v-old", dayStr(45), 600, 0);

  // Businesses across buckets (including seconds timestamp in 7d)
  insBiz.run("biz-24h", "u-24h-a", "Biz 24h", "Services", "Kampala", now - 4 * hour, now - 4 * hour);
  insBiz.run("biz-3d", "u-3d", "Biz 3d", "Shops", "Entebbe", now - 2 * day, now - 2 * day);
  insBiz.run("biz-7d", "u-7d", "Biz 7d", "Restaurants", "Jinja", Math.floor((now - 5 * day) / 1000), Math.floor((now - 5 * day) / 1000));
  insBiz.run("biz-30d", "u-30d", "Biz 30d", "Services", "Gulu", now - 15 * day, now - 15 * day);
  insBiz.run("biz-old", "u-old", "Biz Old", "Services", "Mbale", now - 45 * day, now - 45 * day);

  // Bot counters across buckets
  insCounter.run(dayStr(0), "bot_filtered_requests", 2);
  insCounter.run(dayStr(2), "bot_filtered_requests", 3);
  insCounter.run(dayStr(5), "bot_filtered_requests", 5);
  insCounter.run(dayStr(15), "bot_filtered_requests", 10);
  insCounter.run(dayStr(45), "bot_filtered_requests", 50);

  // Expected values across all 4 windows
  const expected = {
    1: {
      visitors: 2,          // v-24a, v-24b (v-adm excluded)
      returning: 1,         // v-24a
      accounts: 2,          // u-24h-a, u-24h-b (u-24h-adm excluded)
      businesses: 1,        // biz-24h
      attributed: 1,        // u-24h-a (1 / 2 = 50%)
      rate: 50,
      active: 1,            // v-24a (v-adm excluded)
      activeSignedIn: 1,    // u-24h-a
      avgSessionSec: 120,   // avg(120)
      avgDailySec: 120,     // avg(120)
      botFiltered: 2,
      adminExcludedVisits: 1,
    },
    3: {
      visitors: 3,          // + v-3d
      returning: 2,         // + v-3d
      accounts: 3,          // + u-3d
      businesses: 2,        // + biz-3d
      attributed: 2,        // + u-3d (2 / 3 = 66.7%)
      rate: 66.7,
      active: 2,            // v-24a, v-3d
      activeSignedIn: 2,
      avgSessionSec: 180,   // (120 + 240) / 2
      avgDailySec: 180,     // (120 + 240) / 2
      botFiltered: 5,       // 2 + 3
      adminExcludedVisits: 2, // vis-adm-1, vis-adm-2 (Wait: vis-adm-2 is exactly now - 3*day so >= now - 3*day)
    },
    7: {
      visitors: 4,          // + v-7d
      returning: 2,
      accounts: 4,          // + u-7d (with seconds ts)
      businesses: 3,        // + biz-7d (with seconds ts)
      attributed: 3,        // + u-7d (3 / 4 = 75%)
      rate: 75,
      active: 3,            // v-24a, v-3d, v-7d
      activeSignedIn: 3,
      avgSessionSec: 240,   // (120 + 240 + 360) / 3
      avgDailySec: 240,     // (120 + 240 + 360) / 3
      botFiltered: 10,      // 2 + 3 + 5
      adminExcludedVisits: 2,
    },
    30: {
      visitors: 5,          // + v-30d
      returning: 3,         // + v-30d
      accounts: 5,          // + u-30d
      businesses: 4,        // + biz-30d
      attributed: 3,        // 3 / 5 = 60%
      rate: 60,
      active: 4,            // + v-30d
      activeSignedIn: 3,    // v-30d is guest
      avgSessionSec: 300,   // (120 + 240 + 360 + 480) / 4
      avgDailySec: 300,     // (120 + 240 + 360 + 480) / 4
      botFiltered: 20,      // 2 + 3 + 5 + 10
      adminExcludedVisits: 2,
    },
  };

  for (const days of [1, 3, 7, 30]) {
    const queryPath = days === 1 ? "admin/analytics" : `admin/analytics?days=${days}`;
    const res = await apiCall(env, "GET", queryPath, undefined, adminSignup.cookie);
    assert.equal(res.status, 200);
    const d = res.data;
    const ex = expected[days];

    assert.equal(d.period_days, days, `period_days mismatch for days=${days}`);
    assert.equal(d.visitor_stats.unique_visitors, ex.visitors, `unique_visitors mismatch for days=${days}`);
    assert.equal(d.visitor_stats.returning_visitors, ex.returning, `returning_visitors mismatch for days=${days}`);
    assert.equal(d.totals.registered_selected, ex.accounts, `registered_selected mismatch for days=${days}`);
    assert.equal(d.totals.registered_in_visitor_window, ex.accounts, `registered_in_visitor_window mismatch for days=${days}`);
    assert.equal(d.totals.businesses_selected, ex.businesses, `businesses_selected mismatch for days=${days}`);
    assert.equal(d.totals.businesses_count, ex.businesses, `businesses_count mismatch for days=${days}`);
    assert.equal(d.conversion.registrations, ex.attributed, `conversion.registrations mismatch for days=${days}`);
    assert.equal(d.conversion.rate_percent, ex.rate, `conversion.rate_percent mismatch for days=${days}`);
    assert.equal(d.activity.active_in_period, ex.active, `active_in_period mismatch for days=${days}`);
    assert.equal(d.activity.active_in_period_signed_in, ex.activeSignedIn, `active_in_period_signed_in mismatch for days=${days}`);
    assert.equal(Math.round(d.activity.avg_session_seconds), ex.avgSessionSec, `avg_session_seconds mismatch for days=${days}`);
    assert.equal(Math.round(d.daily_usage.avg_daily_seconds), ex.avgDailySec, `avg_daily_seconds mismatch for days=${days}`);
    assert.equal(d.daily_usage_days, days, `daily_usage_days mismatch for days=${days}`);

    // Current-state premium subscribers stays constant (adminId + u-24h-a + u-old = 3)
    assert.equal(d.totals.premium_subscribers, 3, `premium_subscribers must be current-state for days=${days}`);

    // Diagnostics distinguishes selected period from cumulative all-time
    assert.equal(d.diagnostics.bot_filtered_requests, ex.botFiltered, `period bot_filtered_requests mismatch for days=${days}`);
    assert.equal(d.diagnostics.admin_excluded_visits, ex.adminExcludedVisits, `period admin_excluded_visits mismatch for days=${days}`);
    assert.equal(d.diagnostics.cumulative.total_accounts, 8, "cumulative total_accounts includes all 8 rows (2 admins + 6 non-admins)");
    assert.equal(d.diagnostics.cumulative.non_admin_accounts, 6, "cumulative non_admin_accounts includes all 6 non-admins");
    assert.equal(d.diagnostics.cumulative.total_businesses, 5, "cumulative total_businesses includes all 5 rows");
    assert.equal(d.diagnostics.cumulative.bot_filtered_requests, 70, "cumulative bot_filtered_requests sums all days (2+3+5+10+50)");
  }

  // Also verify admin/accounts?exclude_admins=1&days=1 excludes the 6h-old admin account so popup matches card count
  const accPopupRes = await apiCall(env, "GET", "admin/accounts?page=1&page_size=20&exclude_admins=1&days=1", undefined, adminSignup.cookie);
  assert.equal(accPopupRes.status, 200);
  assert.equal(accPopupRes.data.total, 2);
});
