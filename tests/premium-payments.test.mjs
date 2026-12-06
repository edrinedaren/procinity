import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function createTestEnv(extra = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.join(ROOT, "schema.sql"), "utf-8"));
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
  return {
    sqlite,
    env: {
      DB,
      GOOGLE_CLIENT_ID: "test-google-client-id",
      ADMIN_BOOTSTRAP_EMAIL: "boss-admin@example.com",
      ...extra,
    },
  };
}

async function apiCall(env, method, apiPath, body, cookie) {
  const headers = { origin: "https://test.local" };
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

test("unauthenticated access to premium and admin endpoints is rejected with 401", async () => {
  const { env } = createTestEnv();
  for (const [m, p, b] of [
    ["GET", "premium/info"],
    ["POST", "premium/pay-airtel", { reference: "TX123456" }],
    ["POST", "premium/pay-card", {}],
    ["GET", "admin/payments"],
    ["POST", "admin/payments/any-id/verify", { action: "verify" }],
  ]) {
    const r = await apiCall(env, m, p, b);
    assert.equal(r.status, 401, `${m} /api/${p} should return 401`);
  }
});

test("no first-user auto-promotion, no admin toggle, and no user privilege escalation", async () => {
  const { env } = createTestEnv();
  const u1 = await apiCall(env, "POST", "auth/signup", {
    email: "first@example.com",
    password: "Password123!",
    name: "First User",
  });
  assert.equal(u1.status, 200);
  assert.equal(u1.data.user.is_admin, false);
  assert.equal(u1.data.user.is_premium, false);

  const patchRes = await apiCall(
    env,
    "PATCH",
    "me",
    { is_admin: 1, is_premium: 1, name: "Edited" },
    u1.cookie
  );
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.user.is_admin, false);
  assert.equal(patchRes.data.user.is_premium, false);

  const stateRes = await apiCall(
    env,
    "PUT",
    "state",
    { state: { is_admin: true, is_premium: true } },
    u1.cookie
  );
  assert.equal(stateRes.status, 200);

  const meRes = await apiCall(env, "GET", "me", undefined, u1.cookie);
  assert.equal(meRes.data.user.is_admin, false);
  assert.equal(meRes.data.user.is_premium, false);

  const toggleRes = await apiCall(env, "POST", "admin/toggle", {}, u1.cookie);
  assert.equal(toggleRes.status, 404);
});

test("ADMIN_BOOTSTRAP_EMAIL cannot be claimed by unverified signup or email change, and is not exposed to client", async () => {
  const { env } = createTestEnv();

  // Bootstrap email must not appear in config or static client files
  const cfg = await apiCall(env, "GET", "config");
  assert.equal(cfg.status, 200);
  assert.equal(JSON.stringify(cfg.data).includes("boss-admin@example.com"), false);
  const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const authJs = fs.readFileSync(path.join(ROOT, "public/auth.js"), "utf-8");
  assert.equal(indexHtml.includes("ADMIN_BOOTSTRAP_EMAIL"), false);
  assert.equal(authJs.includes("ADMIN_BOOTSTRAP_EMAIL"), false);

  // 1) Attacker signs up via password with ADMIN_BOOTSTRAP_EMAIL before real admin exists
  const squatter = await apiCall(env, "POST", "auth/signup", {
    email: "boss-admin@example.com",
    password: "AttackerPassword123!",
    name: "Squatter",
  });
  assert.equal(squatter.status, 200);
  assert.equal(squatter.data.user.is_admin, false);

  const squatterMe = await apiCall(env, "GET", "me", undefined, squatter.cookie);
  assert.equal(squatterMe.data.user.is_admin, false);

  const squatterPremInfo = await apiCall(env, "GET", "premium/info", undefined, squatter.cookie);
  assert.equal(squatterPremInfo.status, 200);
  assert.equal(squatterPremInfo.data.is_admin, false);

  const squatterAdmin = await apiCall(env, "GET", "admin/payments", undefined, squatter.cookie);
  assert.equal(squatterAdmin.status, 403);

  // 2) Verified Google user (different email) adds password and tries changing email to ADMIN_BOOTSTRAP_EMAIL
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      if (u.includes("alice-token")) {
        return new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "true",
            sub: "google-sub-alice",
            email: "alice@example.com",
            name: "Alice",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (u.includes("boss-token")) {
        return new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "true",
            sub: "google-sub-boss",
            email: "boss-admin@example.com",
            name: "Real Boss",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
    }
    throw new Error("Unexpected outbound fetch in test: " + u);
  };

  try {
    const alice = await apiCall(env, "POST", "auth/google", { credential: "alice-token" });
    assert.equal(alice.status, 200);
    assert.equal(alice.data.user.is_admin, false);

    // Alice sets a password and tries to switch email to another unverified bootstrap email
    const { env: env2 } = createTestEnv({ ADMIN_BOOTSTRAP_EMAIL: "other-boss@example.com" });
    const alice2 = await apiCall(env2, "POST", "auth/google", { credential: "alice-token" });
    await apiCall(env2, "POST", "me/password", { next: "AlicePass123!" }, alice2.cookie);
    const emailChange = await apiCall(
      env2,
      "POST",
      "me/email",
      { email: "other-boss@example.com", password: "AlicePass123!" },
      alice2.cookie
    );
    assert.equal(emailChange.status, 200);
    assert.equal(emailChange.data.user.is_admin, false);
    const alice2Admin = await apiCall(env2, "GET", "admin/payments", undefined, alice2.cookie);
    assert.equal(alice2Admin.status, 403);

    // 3) Real verified Google admin logs in with boss-admin@example.com
    const boss = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(boss.status, 200);
    assert.equal(boss.data.user.is_admin, true);

    // Squatter's old session and password must be invalidated
    const squatterSessionAfter = await apiCall(env, "GET", "me", undefined, squatter.cookie);
    assert.equal(squatterSessionAfter.status, 401);
    const squatterLoginAfter = await apiCall(env, "POST", "auth/login", {
      email: "boss-admin@example.com",
      password: "AttackerPassword123!",
    });
    assert.equal(squatterLoginAfter.status, 401);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("purchase flow, tampering resistance, validation, replay protection, and state transitions", async () => {
  const { sqlite, env } = createTestEnv();

  const user = await apiCall(env, "POST", "auth/signup", {
    email: "buyer@example.com",
    password: "BuyerPassword123!",
    name: "Buyer",
  });
  const other = await apiCall(env, "POST", "auth/signup", {
    email: "other@example.com",
    password: "OtherPassword123!",
    name: "Other",
  });
  const adminSignup = await apiCall(env, "POST", "auth/signup", {
    email: "reviewer@example.com",
    password: "AdminPassword123!",
    name: "Reviewer",
  });
  // Explicitly mark reviewer as admin in DB (simulating verified admin)
  sqlite.prepare("UPDATE users SET is_admin=1 WHERE email=?").run("reviewer@example.com");

  // Info check
  const info = await apiCall(env, "GET", "premium/info", undefined, user.cookie);
  assert.equal(info.status, 200);
  assert.equal(info.data.price, 5000);
  assert.equal(info.data.currency, "UGX");
  assert.equal(info.data.merchant_name, "BONENBIL procinity");
  assert.equal(info.data.merchant_code, "7333117");
  assert.equal(info.data.is_premium, false);

  // Tampered payload ignored
  const pay1 = await apiCall(
    env,
    "POST",
    "premium/pay-airtel",
    {
      id: "forged-id",
      reference: " tx 987654 ",
      amount: 1,
      currency: "USD",
      status: "verified",
      user_id: other.data.user.id,
      merchant_code: "000000",
    },
    user.cookie
  );
  assert.equal(pay1.status, 200);
  assert.notEqual(pay1.data.payment.id, "forged-id");
  assert.equal(pay1.data.payment.reference, "TX987654");
  assert.equal(pay1.data.payment.amount, 5000);
  assert.equal(pay1.data.payment.currency, "UGX");
  assert.equal(pay1.data.payment.status, "pending_verification");
  assert.equal(pay1.data.payment.user_id, user.data.user.id);
  assert.equal(pay1.data.payment.merchant_code, "7333117");
  assert.equal("verified_by" in pay1.data.payment, false);

  // Still not premium while pending, and 2nd business blocked
  const biz1 = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Shop 1", category: "Shops", location: "Kampala", description: "Desc", phone: "+256700000001" },
    user.cookie
  );
  assert.equal(biz1.status, 201);
  const biz2Blocked = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Shop 2", category: "Shops", location: "Kampala", description: "Desc", phone: "+256700000002" },
    user.cookie
  );
  assert.equal(biz2Blocked.status, 403);

  // Normal user cannot submit second pending payment while first is pending
  const secondPending = await apiCall(
    env,
    "POST",
    "premium/pay-airtel",
    { reference: "TX111222" },
    user.cookie
  );
  assert.equal(secondPending.status, 409);

  // Case-variant duplicate blocked for another user
  const dupLower = await apiCall(
    env,
    "POST",
    "premium/pay-airtel",
    { reference: "tx987654" },
    other.cookie
  );
  assert.equal(dupLower.status, 409);

  // Malformed references rejected
  for (const badRef of ["", "ab", "!!!", "A".repeat(61)]) {
    const badRes = await apiCall(env, "POST", "premium/pay-airtel", { reference: badRef }, other.cookie);
    assert.equal(badRes.status, 400);
  }

  // Normal user cannot access admin endpoints or self-approve
  assert.equal((await apiCall(env, "GET", "admin/payments", undefined, user.cookie)).status, 403);
  assert.equal(
    (await apiCall(env, "POST", `admin/payments/${pay1.data.payment.id}/verify`, { action: "verify" }, user.cookie)).status,
    403
  );

  // Admin rejects first payment -> user stays non-premium and can resubmit
  const rejectRes = await apiCall(
    env,
    "POST",
    `admin/payments/${pay1.data.payment.id}/verify`,
    { action: "reject" },
    adminSignup.cookie
  );
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.data.payment.status, "rejected");

  const infoAfterReject = await apiCall(env, "GET", "premium/info", undefined, user.cookie);
  assert.equal(infoAfterReject.data.is_premium, false);
  assert.equal(infoAfterReject.data.latest_payment.status, "rejected");
  assert.equal("verified_by" in infoAfterReject.data.latest_payment, false);

  // User resubmits valid reference
  const pay2 = await apiCall(env, "POST", "premium/pay-airtel", { reference: "TX654321" }, user.cookie);
  assert.equal(pay2.status, 200);
  assert.equal(pay2.data.payment.status, "pending_verification");

  // Admin approves pay2
  const approve1 = await apiCall(
    env,
    "POST",
    `admin/payments/${pay2.data.payment.id}/verify`,
    { action: "verify" },
    adminSignup.cookie
  );
  assert.equal(approve1.status, 200);
  assert.equal(approve1.data.payment.status, "verified");

  // Replay / double approval and verified->rejected flip must fail with 409
  const approve2 = await apiCall(
    env,
    "POST",
    `admin/payments/${pay2.data.payment.id}/verify`,
    { action: "verify" },
    adminSignup.cookie
  );
  assert.equal(approve2.status, 409);

  const flipReject = await apiCall(
    env,
    "POST",
    `admin/payments/${pay2.data.payment.id}/verify`,
    { action: "reject" },
    adminSignup.cookie
  );
  assert.equal(flipReject.status, 409);

  const rejectFlip = await apiCall(
    env,
    "POST",
    `admin/payments/${pay1.data.payment.id}/verify`,
    { action: "verify" },
    adminSignup.cookie
  );
  assert.equal(rejectFlip.status, 409);

  // User is now Premium and can register a 2nd business
  const infoAfterApprove = await apiCall(env, "GET", "premium/info", undefined, user.cookie);
  assert.equal(infoAfterApprove.data.is_premium, true);
  assert.equal(infoAfterApprove.data.latest_payment.status, "verified");
  assert.equal("verified_by" in infoAfterApprove.data.latest_payment, false);

  const biz2Allowed = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Shop 2", category: "Shops", location: "Kampala", description: "Desc", phone: "+256700000002" },
    user.cookie
  );
  assert.equal(biz2Allowed.status, 201);

  // Concurrent duplicate reference race between two users hits 409 on loser
  const other2 = await apiCall(env, "POST", "auth/signup", {
    email: "other2@example.com",
    password: "Other2Password123!",
    name: "Other2",
  });
  const [raceA, raceB] = await Promise.all([
    apiCall(env, "POST", "premium/pay-airtel", { reference: "TXRACE999" }, other.cookie),
    apiCall(env, "POST", "premium/pay-airtel", { reference: "txrace999" }, other2.cookie),
  ]);
  const raceStatuses = [raceA.status, raceB.status].sort();
  assert.deepEqual(raceStatuses, [200, 409]);

  // Rate limit on pay-airtel (10/hr -> 11th returns 429)
  const rateUser = await apiCall(env, "POST", "auth/signup", {
    email: "ratetest@example.com",
    password: "RatePassword123!",
    name: "Rate User",
  });
  for (let i = 0; i < 10; i++) {
    const r = await apiCall(env, "POST", "premium/pay-airtel", { reference: "" }, rateUser.cookie);
    assert.equal(r.status, 400);
  }
  const rateLimited = await apiCall(env, "POST", "premium/pay-airtel", { reference: "TXRATE11" }, rateUser.cookie);
  assert.equal(rateLimited.status, 429);
});

test("UI loadPremInfo, loadAdminPayments, and payView handle API responses without re-entrant render loops", async () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const start = html.indexOf("window._premInfo = window._premInfo || null;");
  const end = html.indexOf("function shipView()");
  assert.ok(start > 0 && end > start, "Could not locate PayM UI block in public/index.html");
  const snippet = html.slice(start, end);

  let renderCount = 0;
  let inRender = false;
  let reentrantRenders = 0;
  let infoCalls = 0;
  let adminCalls = 0;

  const sandbox = {
    window: null,
    PX: {
      u: { id: "u-admin", email: "admin@example.com", is_premium: false, is_admin: true },
      api: async (method, apiPath) => {
        if (method === "GET" && apiPath === "premium/info") {
          infoCalls++;
          return {
            ok: true,
            status: 200,
            d: {
              merchant_name: "BONENBIL procinity",
              merchant_code: "7333117",
              price: 5000,
              currency: "UGX",
              is_premium: false,
              is_admin: true,
              latest_payment: {
                id: "pay-1",
                reference: "TX987654",
                amount: 5000,
                currency: "UGX",
                status: "pending_verification",
                created_at: Date.now(),
              },
            },
          };
        }
        if (method === "GET" && apiPath === "admin/payments") {
          adminCalls++;
          return {
            ok: true,
            status: 200,
            d: {
              payments: [
                {
                  id: "pay-1",
                  name: "Test Buyer",
                  email: "buyer@example.com",
                  reference: "TX987654",
                  amount: 5000,
                  status: "pending_verification",
                  created_at: Date.now(),
                },
              ],
            },
          };
        }
        return { ok: false, status: 404, d: {} };
      },
    },
    _biz: { isPremium: false, limit: 1 },
    esc: (s) => String(s == null ? "" : s),
    toast: () => {},
    document: { getElementById: () => null },
    setTimeout,
    render() {
      if (inRender) reentrantRenders++;
      renderCount++;
      inRender = true;
      try {
        return sandbox.payView();
      } finally {
        inRender = false;
      }
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(snippet, sandbox);

  const initialHtml = sandbox.render();
  assert.equal(reentrantRenders, 0, "payView() must not trigger synchronous re-entrant render()");
  assert.ok(initialHtml.includes("7333117"));
  assert.ok(!initialHtml.includes("BONENBIL procinity"));
  assert.ok(!initialHtml.includes("Merchant Name"));

  // Allow scheduled loadPremInfo() + loadAdminPayments() to settle
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(infoCalls, 1);
  assert.equal(adminCalls, 1);
  assert.equal(reentrantRenders, 0);
  assert.ok(sandbox._premInfo && sandbox._premInfo.latest_payment);
  assert.equal(sandbox._adminPayments.length, 1);

  const populatedHtml = sandbox.payView();
  assert.ok(populatedHtml.includes("Pending verification"));
  assert.ok(populatedHtml.includes("TX987654"));
  assert.ok(populatedHtml.includes("Verify & Activate"));

  // Error path must not infinite-loop loadPremInfo()
  sandbox._premInfo = null;
  sandbox._premErr = "";
  sandbox._premLoading = false;
  sandbox.PX.api = async () => {
    infoCalls++;
    return { ok: false, status: 500, d: { error: "Server error" } };
  };
  sandbox.render();
  await new Promise((r) => setTimeout(r, 30));
  const callsAfterError = infoCalls;
  const errHtml = sandbox.render();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(infoCalls, callsAfterError, "Failed loadPremInfo must not loop on subsequent render()");
  assert.ok(errHtml.includes("Server error") && errHtml.includes("Retry"));

  // Duplicate submission guard (_premSubmitting), admin double-click guard (_adminVerifyingId), and account switch reset
  let resolveSubmit;
  let submitCalls = 0;
  let verifyCalls = 0;
  let resolveVerify;
  const fakeInput = { value: "TXUI777", focused: false, focus() { this.focused = true; } };
  const fakeErr = { textContent: "" };
  sandbox.document = {
    getElementById: (id) => (id === "airtelRefVal" ? fakeInput : id === "airtelErr" ? fakeErr : null),
  };
  sandbox._premInfo = { merchant_name: "BONENBIL procinity", merchant_code: "7333117", price: 5000, currency: "UGX", is_premium: false, is_admin: true, latest_payment: null };
  sandbox._premErr = "";
  sandbox.PX.api = (method, apiPath) => {
    if (method === "POST" && apiPath === "premium/pay-airtel") {
      submitCalls++;
      return new Promise((r) => { resolveSubmit = r; });
    }
    if (method === "POST" && apiPath === "admin/payments/pay-1/verify") {
      verifyCalls++;
      return new Promise((r) => { resolveVerify = r; });
    }
    if (method === "GET" && apiPath === "premium/info") {
      infoCalls++;
      return Promise.resolve({
        ok: true,
        status: 200,
        d: { merchant_name: "BONENBIL procinity", merchant_code: "7333117", price: 5000, currency: "UGX", is_premium: false, is_admin: false, latest_payment: { id: "pay-ui", reference: "TXUI777", status: "pending_verification" } },
      });
    }
    return Promise.resolve({ ok: true, status: 200, d: { payments: [] } });
  };
  sandbox.submitAirtelRef();
  sandbox.submitAirtelRef();
  assert.equal(submitCalls, 1, "Duplicate submitAirtelRef clicks must be ignored while submitting");
  resolveSubmit({ ok: true, status: 200, d: { payment: { id: "pay-ui", reference: "TXUI777", status: "pending_verification" } } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sandbox._premSubmitting, false);
  assert.equal(sandbox._premInfo.latest_payment.status, "pending_verification");

  sandbox.adminVerifyPayment("pay-1", "verify");
  sandbox.adminVerifyPayment("pay-1", "verify");
  assert.equal(verifyCalls, 1, "Duplicate adminVerifyPayment clicks must be ignored while verifying");
  resolveVerify({ ok: true, status: 200, d: { payment: { id: "pay-1", status: "verified" } } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sandbox._adminVerifyingId, "");

  // Switching PX.u.id clears stale cached _premInfo and _adminPayments
  sandbox._adminPayments = [{ id: "stale" }];
  sandbox.PX.u = { id: "u-second-user", email: "second@example.com", is_premium: false, is_admin: false };
  sandbox.payView();
  assert.equal(sandbox._premInfo, null);
  assert.equal(sandbox._adminPayments.length, 0);
  await new Promise((r) => setTimeout(r, 20));
});

test("Google bootstrap rejects unverified and malformed verification claims across token-validation paths", async (t) => {
  const origFetch = globalThis.fetch;

  const cases = [
    {
      name: "credential email_verified=false (boolean)",
      body: { credential: "cred-bool-false" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: false,
            sub: "sub-cred-bool-false",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential email_verified='false' (string)",
      body: { credential: "cred-str-false" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "false",
            sub: "sub-cred-str-false",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential missing email_verified claim",
      body: { credential: "cred-missing-ev" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            sub: "sub-cred-missing-ev",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential malformed email_verified='yes'",
      body: { credential: "cred-malformed-ev" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "yes",
            sub: "sub-cred-malformed-ev",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential missing sub claim",
      body: { credential: "cred-missing-sub" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "true",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "accessToken userinfo email_verified=false",
      body: { accessToken: "at-bool-false" },
      handler: (url) => {
        if (url.includes("tokeninfo")) {
          return new Response(JSON.stringify({ aud: "test-google-client-id", expires_in: "3600" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            sub: "sub-at-bool-false",
            email: "boss-admin@example.com",
            email_verified: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      },
    },
    {
      name: "accessToken userinfo missing email_verified",
      body: { accessToken: "at-missing-ev" },
      handler: (url) => {
        if (url.includes("tokeninfo")) {
          return new Response(JSON.stringify({ aud: "test-google-client-id", expires_in: "3600" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            sub: "sub-at-missing-ev",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      },
    },
    {
      name: "accessToken userinfo malformed email_verified='false' (string)",
      body: { accessToken: "at-str-false" },
      handler: (url) => {
        if (url.includes("tokeninfo")) {
          return new Response(JSON.stringify({ aud: "test-google-client-id", expires_in: "3600" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            sub: "sub-at-str-false",
            email: "boss-admin@example.com",
            email_verified: "false",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      },
    },
    {
      name: "accessToken userinfo missing sub claim",
      body: { accessToken: "at-missing-sub" },
      handler: (url) => {
        if (url.includes("tokeninfo")) {
          return new Response(JSON.stringify({ aud: "test-google-client-id", expires_in: "3600" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            email: "boss-admin@example.com",
            email_verified: true,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      },
    },
    {
      name: "firebaseIdToken emailVerified=false",
      body: { firebaseIdToken: "fb-bool-false" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                localId: "fb-uid-1",
                email: "boss-admin@example.com",
                emailVerified: false,
                providerUserInfo: [{ providerId: "google.com", rawId: "sub-fb-bool-false" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "firebaseIdToken malformed emailVerified='false' (string)",
      body: { firebaseIdToken: "fb-str-false" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                localId: "fb-uid-3",
                email: "boss-admin@example.com",
                emailVerified: "false",
                providerUserInfo: [{ providerId: "google.com", rawId: "sub-fb-str-false" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "firebaseIdToken missing emailVerified",
      body: { firebaseIdToken: "fb-missing-ev" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                localId: "fb-uid-2",
                email: "boss-admin@example.com",
                providerUserInfo: [{ providerId: "google.com", rawId: "sub-fb-missing-ev" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "firebaseIdToken missing sub (rawId and localId)",
      body: { firebaseIdToken: "fb-missing-sub" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                email: "boss-admin@example.com",
                emailVerified: true,
                providerUserInfo: [{ providerId: "google.com" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential wrong aud",
      body: { credential: "cred-wrong-aud" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "some-other-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "true",
            sub: "sub-cred-wrong-aud",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential wrong iss",
      body: { credential: "cred-wrong-iss" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://evil.example.com",
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email_verified: "true",
            sub: "sub-cred-wrong-iss",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential expired exp",
      body: { credential: "cred-expired" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            exp: String(Math.floor(Date.now() / 1000) - 60),
            email_verified: "true",
            sub: "sub-cred-expired",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "credential missing exp",
      body: { credential: "cred-missing-exp" },
      handler: () =>
        new Response(
          JSON.stringify({
            aud: "test-google-client-id",
            iss: "https://accounts.google.com",
            email_verified: "true",
            sub: "sub-cred-missing-exp",
            email: "boss-admin@example.com",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "accessToken wrong aud",
      body: { accessToken: "at-wrong-aud" },
      handler: () =>
        new Response(JSON.stringify({ aud: "other-client-id", expires_in: "3600" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    },
    {
      name: "accessToken expired expires_in=0",
      body: { accessToken: "at-expired" },
      handler: () =>
        new Response(JSON.stringify({ aud: "test-google-client-id", expires_in: "0" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    },
    {
      name: "firebaseIdToken missing google.com provider",
      body: { firebaseIdToken: "fb-no-google-provider" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                localId: "fb-uid-4",
                email: "boss-admin@example.com",
                emailVerified: true,
                providerUserInfo: [{ providerId: "password" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
    {
      name: "firebaseIdToken disabled account returns 403",
      expectedStatus: 403,
      body: { firebaseIdToken: "fb-disabled" },
      handler: () =>
        new Response(
          JSON.stringify({
            users: [
              {
                localId: "fb-uid-5",
                email: "boss-admin@example.com",
                disabled: true,
                emailVerified: true,
                providerUserInfo: [{ providerId: "google.com", rawId: "sub-fb-disabled" }],
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        ),
    },
  ];

  try {
    for (const c of cases) {
      await t.test(c.name, async () => {
        const { sqlite, env } = createTestEnv();
        globalThis.fetch = async (url) => c.handler(String(url));
        const res = await apiCall(env, "POST", "auth/google", c.body);
        const dbRow = sqlite.prepare("SELECT is_admin FROM users WHERE lower(email)=lower(?)").get("boss-admin@example.com");
        assert.equal(
          res.status,
          c.expectedStatus || 401,
          `${c.name}: expected ${c.expectedStatus || 401} rejection, got ${res.status} (is_admin=${dbRow ? dbRow.is_admin : "none"})`
        );
        assert.equal(dbRow ? !!dbRow.is_admin : false, false, `${c.name}: account must not become admin`);
      });
    }

    await t.test("user-supplied body claims cannot override verified Google token claims", async () => {
      const { sqlite, env } = createTestEnv();
      globalThis.fetch = async (url) => {
        if (String(url).startsWith("https://oauth2.googleapis.com/tokeninfo")) {
          return new Response(
            JSON.stringify({
              aud: "test-google-client-id",
              iss: "https://accounts.google.com",
              exp: String(Math.floor(Date.now() / 1000) + 3600),
              email_verified: "true",
              sub: "google-sub-alice",
              email: "alice@example.com",
              name: "Alice",
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        throw new Error("Unexpected outbound fetch in test: " + url);
      };

      const res = await apiCall(env, "POST", "auth/google", {
        credential: "alice-token",
        email: "boss-admin@example.com",
        email_verified: true,
        emailVerified: true,
        sub: "forged-boss-sub",
        google_sub: "forged-boss-sub",
        is_admin: true,
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.user.email, "alice@example.com");
      assert.equal(res.data.user.is_admin, false);
      const bossRow = sqlite.prepare("SELECT * FROM users WHERE lower(email)=lower(?)").get("boss-admin@example.com");
      assert.equal(bossRow, undefined);

      const noTokenRes = await apiCall(env, "POST", "auth/google", {
        email: "boss-admin@example.com",
        email_verified: true,
        sub: "forged-boss-sub",
        is_admin: true,
      });
      assert.equal(noTokenRes.status, 400);
    });
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("arbitrary nonempty google_sub does not grant bootstrap admin", async () => {
  const { sqlite, env } = createTestEnv();
  const signup = await apiCall(env, "POST", "auth/signup", {
    email: "boss-admin@example.com",
    password: "Password123!",
    name: "Unverified Account",
  });
  assert.equal(signup.status, 200);
  assert.equal(signup.data.user.is_admin, false);

  // Set an arbitrary nonempty google_sub directly on a non-admin account (without verified Google login)
  sqlite.prepare("UPDATE users SET google_sub=?, is_admin=0 WHERE id=?").run("arbitrary-nonempty-sub", signup.data.user.id);

  for (let i = 0; i < 3; i++) {
    const meRes = await apiCall(env, "GET", "me", undefined, signup.cookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.is_admin, false, `Lookup #${i + 1}: arbitrary nonempty google_sub must not auto-promote to admin`);

    const premRes = await apiCall(env, "GET", "premium/info", undefined, signup.cookie);
    assert.equal(premRes.status, 200);
    assert.equal(premRes.data.is_admin, false, `Premium info #${i + 1}: arbitrary nonempty google_sub must not auto-promote to admin`);
  }

  const adminRes = await apiCall(env, "GET", "admin/payments", undefined, signup.cookie);
  assert.equal(adminRes.status, 403, "Account with arbitrary nonempty google_sub must be rejected from admin endpoints");
});

test("demoted bootstrap admin stays demoted across repeated /api/me, /api/premium/info, /api/admin/payments, and Google re-login", async () => {
  const origFetch = globalThis.fetch;
  const { sqlite, env } = createTestEnv();

  globalThis.fetch = async (url) => {
    if (String(url).startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return new Response(
        JSON.stringify({
          aud: "test-google-client-id",
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          email_verified: "true",
          sub: "google-sub-boss",
          email: "boss-admin@example.com",
          name: "Real Boss",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    throw new Error("Unexpected outbound fetch in test: " + url);
  };

  try {
    const boss = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(boss.status, 200);
    assert.equal(boss.data.user.is_admin, true);

    // Demote bootstrap admin in DB
    sqlite.prepare("UPDATE users SET is_admin=0 WHERE id=?").run(boss.data.user.id);

    // Repeated /api/me, /api/premium/info, and /api/admin/payments lookups must keep user demoted
    for (let i = 0; i < 3; i++) {
      const meAfterDemote = await apiCall(env, "GET", "me", undefined, boss.cookie);
      assert.equal(meAfterDemote.status, 200);
      assert.equal(meAfterDemote.data.user.is_admin, false, `Demoted admin must stay demoted after GET /api/me #${i + 1}`);

      const premAfterDemote = await apiCall(env, "GET", "premium/info", undefined, boss.cookie);
      assert.equal(premAfterDemote.status, 200);
      assert.equal(premAfterDemote.data.is_admin, false, `Demoted admin must stay demoted after GET /api/premium/info #${i + 1}`);

      const adminAfterDemote = await apiCall(env, "GET", "admin/payments", undefined, boss.cookie);
      assert.equal(adminAfterDemote.status, 403, `Demoted admin must stay blocked from GET /api/admin/payments #${i + 1}`);
    }

    // Re-authenticating with Google must NOT repeat bootstrap promotion once demoted
    const bossRelogin = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(bossRelogin.status, 200);
    assert.equal(bossRelogin.data.user.is_admin, false, "Google re-login must not restore admin privileges after demotion");

    const adminAfterRelogin = await apiCall(env, "GET", "admin/payments", undefined, bossRelogin.cookie);
    assert.equal(adminAfterRelogin.status, 403, "Demoted admin must remain blocked from /api/admin/payments after Google re-login");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("second account cannot claim bootstrap privileges after initial bootstrap admin demotion", async () => {
  const origFetch = globalThis.fetch;
  const { sqlite, env } = createTestEnv();

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("boss-first-token")) {
      return new Response(
        JSON.stringify({
          aud: "test-google-client-id",
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          email_verified: "true",
          sub: "google-sub-boss-1",
          email: "boss-admin@example.com",
          name: "First Boss",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (u.includes("second-claimer-token")) {
      return new Response(
        JSON.stringify({
          aud: "test-google-client-id",
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          email_verified: "true",
          sub: "google-sub-second-claimer",
          email: "boss-admin@example.com",
          name: "Second Account",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    throw new Error("Unexpected outbound fetch in test: " + u);
  };

  try {
    // Simulate an existing DB where schema.sql migration for admin_bootstrap_log has not run yet
    sqlite.exec("DROP TABLE IF EXISTS admin_bootstrap_log");

    // 1) Initial bootstrap admin signs in and receives admin once
    const first = await apiCall(env, "POST", "auth/google", { credential: "boss-first-token" });
    assert.equal(first.status, 200);
    assert.equal(first.data.user.is_admin, true);

    // 2) Initial admin is demoted and changes email (freeing bootstrap email for a second account)
    sqlite.prepare("UPDATE users SET is_admin=0 WHERE id=?").run(first.data.user.id);
    await apiCall(env, "POST", "me/password", { next: "BossPass123!" }, first.cookie);
    const emailMove = await apiCall(
      env,
      "POST",
      "me/email",
      { email: "demoted-former-boss@example.com", password: "BossPass123!" },
      first.cookie
    );
    assert.equal(emailMove.status, 200);
    assert.equal(emailMove.data.user.is_admin, false);

    // 3) Second account with a distinct Google subject signs in using ADMIN_BOOTSTRAP_EMAIL
    const second = await apiCall(env, "POST", "auth/google", { credential: "second-claimer-token" });
    assert.equal(second.status, 200);
    assert.equal(second.data.user.is_admin, false, "Second account must not claim bootstrap admin after prior demotion");

    const secondMe = await apiCall(env, "GET", "me", undefined, second.cookie);
    assert.equal(secondMe.status, 200);
    assert.equal(secondMe.data.user.is_admin, false);

    const secondPrem = await apiCall(env, "GET", "premium/info", undefined, second.cookie);
    assert.equal(secondPrem.status, 200);
    assert.equal(secondPrem.data.is_admin, false);

    const secondAdmin = await apiCall(env, "GET", "admin/payments", undefined, second.cookie);
    assert.equal(secondAdmin.status, 403, "Second account must be blocked from /api/admin/payments");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("atomic bootstrap rolls back claim if promotion or log insert fails so legitimate retry still succeeds", async () => {
  const origFetch = globalThis.fetch;
  const { sqlite, env } = createTestEnv();

  globalThis.fetch = async (url) => {
    if (String(url).startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return new Response(
        JSON.stringify({
          aud: "test-google-client-id",
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          email_verified: "true",
          sub: "google-sub-boss-atomic",
          email: "boss-admin@example.com",
          name: "Atomic Boss",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    throw new Error("Unexpected outbound fetch in test: " + url);
  };

  try {
    // 1) Inject failure on the bootstrap log insert (2nd statement inside DB.batch)
    const origPrepare = env.DB.prepare.bind(env.DB);
    let failLogInsert = true;
    env.DB.prepare = (sql) => {
      const stmt = origPrepare(sql);
      if (failLogInsert && String(sql).includes("INSERT OR IGNORE INTO admin_bootstrap_log")) {
        const origBind = stmt.bind.bind(stmt);
        stmt.bind = (...args) => {
          const boundStmt = origBind(...args);
          boundStmt.run = async () => {
            throw new Error("Simulated transient D1 failure on admin_bootstrap_log insert");
          };
          return boundStmt;
        };
      }
      return stmt;
    };

    const firstAttempt = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(firstAttempt.status, 200);
    assert.equal(firstAttempt.data.user.is_admin, false, "Failed batch must roll back is_admin promotion");

    const logAfterFailure = sqlite.prepare("SELECT * FROM admin_bootstrap_log WHERE email=?").get("boss-admin@example.com");
    assert.equal(logAfterFailure, undefined, "Failed promotion must not leave admin_bootstrap_log claimed");

    // 2) Clear transient failure and retry legitimate Google login -> bootstrap succeeds
    failLogInsert = false;
    const retryAttempt = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(retryAttempt.status, 200);
    assert.equal(retryAttempt.data.user.is_admin, true, "Retry after rolled-back bootstrap must succeed");

    const logAfterSuccess = sqlite.prepare("SELECT * FROM admin_bootstrap_log WHERE email=?").get("boss-admin@example.com");
    assert.ok(logAfterSuccess, "Successful atomic bootstrap must record claim in admin_bootstrap_log");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("pre-existing admin_bootstrap_log entry prevents promotion even when no admin exists", async () => {
  const origFetch = globalThis.fetch;
  const { sqlite, env } = createTestEnv();

  sqlite.prepare("INSERT INTO admin_bootstrap_log(email, user_id, bootstrapped_at) VALUES(?,?,?)").run(
    "boss-admin@example.com",
    "prior-admin-id",
    Date.now() - 10000
  );

  globalThis.fetch = async (url) => {
    if (String(url).startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return new Response(
        JSON.stringify({
          aud: "test-google-client-id",
          iss: "https://accounts.google.com",
          exp: String(Math.floor(Date.now() / 1000) + 3600),
          email_verified: "true",
          sub: "google-sub-preexisting-log",
          email: "boss-admin@example.com",
          name: "New Claimer",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    throw new Error("Unexpected outbound fetch in test: " + url);
  };

  try {
    const login = await apiCall(env, "POST", "auth/google", { credential: "boss-token" });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.is_admin, false, "Pre-existing admin_bootstrap_log entry must block promotion");

    const adminRes = await apiCall(env, "GET", "admin/payments", undefined, login.cookie);
    assert.equal(adminRes.status, 403);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("payment verification atomically rolls back status if premium entitlement update fails", async () => {
  const { sqlite, env } = createTestEnv();

  const buyer = await apiCall(env, "POST", "auth/signup", {
    email: "atomic-buyer@example.com",
    password: "BuyerPassword123!",
    name: "Atomic Buyer",
  });
  const admin = await apiCall(env, "POST", "auth/signup", {
    email: "atomic-admin@example.com",
    password: "AdminPassword123!",
    name: "Atomic Admin",
  });
  sqlite.prepare("UPDATE users SET is_admin=1 WHERE id=?").run(admin.data.user.id);

  const pay = await apiCall(env, "POST", "premium/pay-airtel", { reference: "TXATOMIC777" }, buyer.cookie);
  assert.equal(pay.status, 200);

  const origPrepare = env.DB.prepare.bind(env.DB);
  let failUserPremiumUpdate = true;
  env.DB.prepare = (sql) => {
    const stmt = origPrepare(sql);
    if (failUserPremiumUpdate && String(sql).includes("UPDATE users SET is_premium=1")) {
      const origBind = stmt.bind.bind(stmt);
      stmt.bind = (...args) => {
        const boundStmt = origBind(...args);
        boundStmt.run = async () => {
          throw new Error("Simulated transient D1 failure on users.is_premium update");
        };
        return boundStmt;
      };
    }
    return stmt;
  };

  const failedVerify = await apiCall(
    env,
    "POST",
    `admin/payments/${pay.data.payment.id}/verify`,
    { action: "verify" },
    admin.cookie
  );
  assert.equal(failedVerify.status, 500);

  const rowAfterFailure = sqlite.prepare("SELECT status FROM payments WHERE id=?").get(pay.data.payment.id);
  const buyerAfterFailure = sqlite.prepare("SELECT is_premium FROM users WHERE id=?").get(buyer.data.user.id);
  assert.equal(rowAfterFailure.status, "pending_verification", "Failed batch must roll back payment status");
  assert.equal(buyerAfterFailure.is_premium, 0, "Failed batch must leave user non-premium");

  failUserPremiumUpdate = false;
  const retryVerify = await apiCall(
    env,
    "POST",
    `admin/payments/${pay.data.payment.id}/verify`,
    { action: "verify" },
    admin.cookie
  );
  assert.equal(retryVerify.status, 200);
  assert.equal(retryVerify.data.payment.status, "verified");

  const buyerInfo = await apiCall(env, "GET", "premium/info", undefined, buyer.cookie);
  assert.equal(buyerInfo.data.is_premium, true);
});
