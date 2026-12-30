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

async function apiCall(env, method, apiPath, body, { cookie, ua, ip, headers: extraHeaders } = {}) {
  const headers = {
    origin: "https://test.local",
    "user-agent": ua || "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    "cf-connecting-ip": ip || "102.88.10.1",
    ...(extraHeaders || {}),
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
  return { status: res.status, data, cookie: nextCookie, setCookie: sc };
}

test("early analytics bootstrap lives before auth.js and uses blocker-resilient first-party endpoints", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const authJs = fs.readFileSync(path.join(ROOT, "public/auth.js"), "utf-8");

  const trackerIdx = html.indexOf("window.__pxUsageTracker=true");
  const authScriptIdx = html.indexOf('<script src="auth.js"></script>');
  assert.ok(trackerIdx > 0, "Expected __pxUsageTracker in index.html");
  assert.ok(authScriptIdx > 0, "Expected auth.js script tag in index.html");
  assert.ok(trackerIdx < authScriptIdx, "__pxUsageTracker must initialize BEFORE auth.js loads");
  assert.equal(html.indexOf("window.__pxUsageTracker=true", trackerIdx + 10), -1, "Should have no duplicate late tracker block");
  assert.ok(html.includes('endpoint:"app/presence"'), "Frontend should use neutral app/presence endpoint");
  assert.ok(html.includes('sendEvent("app/activity"'), "Frontend should use neutral app/activity endpoint");
  assert.ok(authJs.includes('__pxTrackVisit({ syncAuth: true })'), "auth.js signedIn should immediately sync auth identity");

  // Verify every inline script in public/index.html compiles cleanly
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let idx = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    idx++;
    new vm.Script(match[1], { filename: `public/index.html#script-${idx}` });
  }
});

test("bot filter allows genuine mobile/in-app browsers (WhatsApp WebView, CUBOT, YaBrowser) while filtering crawlers/scripts", async () => {
  const { env } = createTestEnv();

  const allowedAgents = [
    ["vid_whatsapp_webview_0001", "Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FBAN/WhatsApp;WhatsApp/2.24.1]"],
    ["vid_cubot_phone_0000002", "Mozilla/5.0 (Linux; Android 12; CUBOT P80 Build/SP1A.210812.016) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36"],
    ["vid_yabrowser_mobile_0003", "Mozilla/5.0 (Linux; Android 11) YaBrowser/24.1.2.90.00 Mobile Safari/537.36"],
  ];

  for (const [vid, ua] of allowedAgents) {
    const res = await apiCall(env, "POST", "app/presence", {
      visitor_id: vid,
      visit_id: "vs_" + vid,
      event_id: "ev_" + vid,
      path: "/discover",
    }, { ua });
    assert.equal(res.status, 200);
    assert.equal(res.data.filtered, undefined, `Genuine UA should not be filtered: ${ua}`);
    assert.equal(res.data.is_new_visit, true);
  }

  const botAgents = [
    { ua: "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    { ua: "curl/8.4.0" },
    { ua: "HeadlessChrome/121.0.6167.85 Safari/537.36" },
    { ua: "WhatsApp/2.23.20.0 A" },
    { ua: "Mozilla/5.0", headers: { purpose: "prefetch" } },
  ];

  for (let i = 0; i < botAgents.length; i++) {
    const b = botAgents[i];
    const res = await apiCall(env, "POST", "app/presence", {
      visitor_id: "vid_bot_candidate_000" + i,
      visit_id: "vs_bot_" + i + "_00000000",
      event_id: "ev_bot_" + i + "_00000000",
      path: "/discover",
    }, { ua: b.ua, headers: b.headers });
    assert.equal(res.status, 200);
    assert.equal(res.data.filtered, true, `Automated request should be filtered: ${b.ua}`);
  }
});

test("visitor tracking handles navigation deduplication, returning visitors, shared-browser admin safety, and accurate signup conversion", async () => {
  const { sqlite, env } = createTestEnv();

  // Create 1 admin + 4 historical unattributed accounts (simulating pre-existing DB accounts with empty visitor_id)
  const adminRes = await apiCall(env, "POST", "auth/signup", {
    email: "admin-analytics@example.com",
    password: "Password123!",
    name: "Admin User",
  });
  assert.equal(adminRes.status, 200);
  sqlite.prepare("UPDATE users SET is_admin=1 WHERE id=?").run(adminRes.data.user.id);

  for (let i = 1; i <= 4; i++) {
    const h = await apiCall(env, "POST", "auth/signup", {
      email: `legacy${i}@example.com`,
      password: "Password123!",
      name: `Legacy ${i}`,
    });
    assert.equal(h.status, 200);
  }

  // Admin visits multiple tabs/sessions -> all excluded from visitor metrics
  for (let s = 1; s <= 3; s++) {
    const r = await apiCall(env, "POST", "app/presence", {
      visitor_id: "vid_admin_browser_0001",
      visit_id: `vs_admin_session_000${s}`,
      event_id: `ev_admin_init_000${s}`,
      path: "/me/Admin",
    }, { cookie: adminRes.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.data.excluded_admin, true);
  }

  // Visitor A: opens site (Discover) -> Shopping -> Social -> Business profile, plus duplicate retry
  const vidA = "vid_human_visitor_aaaa1";
  const vsA1 = "vs_human_sess_aaaa1";
  await apiCall(env, "POST", "app/presence", { visitor_id: vidA, visit_id: vsA1, event_id: "ev_a_1_open_0001", path: "/discover", is_pageview: false });
  await apiCall(env, "POST", "app/presence", { visitor_id: vidA, visit_id: vsA1, event_id: "ev_a_2_shop_0002", path: "/market", is_pageview: true });
  // Duplicate retry with identical event_id must NOT double-count page view
  await apiCall(env, "POST", "app/presence", { visitor_id: vidA, visit_id: vsA1, event_id: "ev_a_2_shop_0002", path: "/market", is_pageview: true });
  await apiCall(env, "POST", "app/presence", { visitor_id: vidA, visit_id: vsA1, event_id: "ev_a_3_soc_00003", path: "/me", is_pageview: true });
  const aBiz = await apiCall(env, "POST", "app/presence", { visitor_id: vidA, visit_id: vsA1, event_id: "ev_a_4_biz_00004", path: "/business/biz-1", is_pageview: true });
  assert.equal(aBiz.data.page_views, 4);
  await apiCall(env, "POST", "app/activity", { visitor_id: vidA, visit_id: vsA1, seconds: 25 });

  // Visitor A returns later in a new session
  const retA = await apiCall(env, "POST", "app/presence", {
    visitor_id: vidA,
    visit_id: "vs_human_sess_aaaa2",
    event_id: "ev_a_5_ret_00005",
    path: "/discover",
    is_pageview: false,
  });
  assert.equal(retA.data.is_returning, true);

  // Visitor B opens on same CGNAT IP, never hits /app/presence directly (e.g. instant signup), signs up with visitor_id
  const vidB = "vid_human_visitor_bbbb2";
  const bSignup = await apiCall(env, "POST", "auth/signup", {
    email: "new-visitor-b@example.com",
    password: "Password123!",
    name: "Visitor B",
    visitor_id: vidB,
    visit_id: "vs_human_sess_bbbb1",
  }, { ip: "102.88.10.1" });
  assert.equal(bSignup.status, 200);

  // Fetch admin analytics BEFORE shared-browser sign-in to assert exact 2 visitors & 1 attributed registration (1 / 2 = 50%, NOT 250%!)
  const dash1 = await apiCall(env, "GET", "admin/analytics?visitor_days=1", undefined, { cookie: adminRes.cookie });
  assert.equal(dash1.status, 200);
  assert.equal(dash1.data.ok, true);
  assert.equal(dash1.data.visitor_stats.unique_visitors, 2); // vidA + vidB
  assert.equal(dash1.data.visitor_stats.total_visits, 3); // vsA1, vsA2, vsB1
  assert.equal(dash1.data.visitor_stats.returning_visitors, 1); // vidA
  assert.equal(dash1.data.visitor_stats.page_views, 6); // 4 in vsA1 + 1 in vsA2 + 1 in vsB1
  assert.equal(dash1.data.visitor_stats.admin_excluded_visits, 3);
  assert.equal(dash1.data.visitor_stats.admin_excluded_visitors, 1);
  assert.equal(dash1.data.conversion.registrations, 1); // only attributed live signup (vidB)
  assert.equal(dash1.data.conversion.unattributed_registrations, 4); // 4 legacy unattributed accounts
  assert.equal(dash1.data.conversion.rate_percent, 50); // 1 / 2 = 50.0% (never 5 / 2 = 250%)
  assert.ok(dash1.data.activity.active_24h >= 1);

  // Verify legacy aliases /api/analytics/visit and /api/analytics/heartbeat still work identically
  const legacyRes = await apiCall(env, "POST", "analytics/visit", {
    visitor_id: vidA,
    visit_id: "vs_human_sess_aaaa2",
    event_id: "ev_a_6_legacy_0006",
    path: "/me",
    is_pageview: true,
  });
  assert.equal(legacyRes.status, 200);
  assert.equal(legacyRes.data.page_views, 2);
  const legacyHb = await apiCall(env, "POST", "analytics/heartbeat", {
    visitor_id: vidA,
    visit_id: "vs_human_sess_aaaa2",
    seconds: 15,
  });
  assert.equal(legacyHb.status, 200);

  // Verify non-admin user taking over admin's browser clears stale is_admin_seen
  const sharedRes = await apiCall(env, "POST", "app/presence", {
    visitor_id: "vid_admin_browser_0001",
    visit_id: "vs_shared_nonadmin_1",
    event_id: "ev_shared_nonadmin_1",
    path: "/discover",
  }, { cookie: bSignup.cookie });
  assert.equal(sharedRes.status, 200);
  assert.equal(sharedRes.data.excluded_admin, false);

  // Subsequent anonymous visit on that same browser (now owned by non-admin) is NOT excluded as admin
  const sharedAnon = await apiCall(env, "POST", "app/presence", {
    visitor_id: "vid_admin_browser_0001",
    visit_id: "vs_shared_nonadmin_2",
    event_id: "ev_shared_nonadmin_2",
    path: "/market",
  });
  assert.equal(sharedAnon.status, 200);
  assert.equal(sharedAnon.data.excluded_admin, false);

  // Verify all 5 reporting windows (24h, 3d, 7d, 30d, all time) respond cleanly with consistent attribution
  for (const days of [0, 1, 3, 7, 30]) {
    const winRes = await apiCall(env, "GET", `admin/analytics?visitor_days=${days}`, undefined, { cookie: adminRes.cookie });
    assert.equal(winRes.status, 200);
    assert.equal(winRes.data.visitor_stats.unique_visitors, 3);
    assert.ok(winRes.data.conversion.rate_percent <= 100, `Conversion rate must never exceed 100% for days=${days}`);
  }
});

