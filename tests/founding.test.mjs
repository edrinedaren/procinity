import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { hmacSha256Hex } from "../src/walletProviders.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function createTestEnv(extraEnv = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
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

  return {
    sqlite,
    env: {
      DB,
      ADMIN_BOOTSTRAP_EMAIL: "edrine638@gmail.com",
      ...extraEnv,
    },
  };
}

async function req(env, pathname, { method = "GET", body = null, cookie = "", headers = {}, rawBody = null } = {}) {
  const h = new Headers({
    origin: "https://procinity.example",
    "cf-connecting-ip": "198.51.100.10",
    ...headers,
  });
  if (cookie) h.set("cookie", cookie);
  let payload = undefined;
  if (rawBody !== null) {
    payload = rawBody;
    if (!h.has("content-type")) h.set("content-type", "application/json");
  } else if (body !== null) {
    payload = JSON.stringify(body);
    h.set("content-type", "application/json");
  }
  const request = new Request(`https://procinity.example${pathname}`, {
    method,
    headers: h,
    body: payload,
  });
  const res = await worker.fetch(request, env, { waitUntil() {} });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {}
  return { res, status: res.status, data, text, setCookie: res.headers.get("set-cookie") || "" };
}

async function signup(env, email, password, name) {
  const r = await req(env, "/api/auth/signup", {
    method: "POST",
    body: { email, password, name },
  });
  assert.equal(r.status, 200, `Signup failed for ${email}: ${r.text}`);
  const cookie = r.setCookie.split(";")[0];
  return { cookie, user: r.data.user };
}

test("Founding UI, copy, timing, mobile responsiveness, syntax, and SW cache integration", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const foundingJs = fs.readFileSync(path.join(ROOT, "public/founding.js"), "utf-8");
  const swJs = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf-8");

  // Parse all inline scripts in public/index.html
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    new vm.Script(match[1], { filename: `public/index.html#script-${count}` });
  }
  assert.ok(count > 0);

  // Parse public/founding.js
  new vm.Script(foundingJs, { filename: "public/founding.js" });

  // Required copy & structure
  assert.ok(foundingJs.includes("FOUNDING MEMBERSHIP · LIMITED AVAILABILITY"), "Expected kicker label");
  assert.ok(foundingJs.includes("Become a Procinity Founding Member"), "Expected exact headline");
  assert.ok(
    foundingJs.includes("Join the first generation of Procinity members and play a defining role in shaping the future of how people discover businesses, connect and engage with opportunities."),
    "Expected exact supporting text"
  );
  assert.ok(foundingJs.includes("Lifetime Membership"), "Expected Lifetime Membership benefit");
  assert.ok(foundingJs.includes("Direct Founder Access"), "Expected Direct Founder Access benefit");
  assert.ok(foundingJs.includes("Permanent Founding Member Recognition"), "Expected Recognition benefit");
  assert.ok(foundingJs.includes("$25") && foundingJs.includes("USD"), "Expected $25 USD pricing");
  assert.ok(foundingJs.includes("One-time payment. Limited to the first 50 founding members."), "Expected 50-member limit copy");
  assert.ok(foundingJs.includes("Secure Founding Membership"), "Expected primary CTA label");
  assert.ok(foundingJs.includes("Continue to Procinity"), "Expected discreet dismissal option");

  // Auto-show delay ~7s, dismissal persistence, accessibility & mobile layout
  assert.ok(foundingJs.includes("var AUTO_DELAY_MS = 7000;"), "Expected 7s auto popup delay");
  assert.ok(foundingJs.includes("px_founding_dismissed_v1"), "Expected persistent dismissal key");
  assert.ok(foundingJs.includes("prefers-reduced-motion"), "Expected reduced-motion support");
  assert.ok(foundingJs.includes("@media (max-width:480px)"), "Expected mobile responsive stylesheet");
  assert.ok(foundingJs.includes("100dvh"), "Expected mobile viewport-safe scrollable panel");

  // Zero emojis inside founding.js
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(foundingJs), "Expected no playful emojis in founding.js");

  // Integration hooks in index.html & sw.js
  assert.ok(html.includes('<script src="founding.js"></script>'), "Expected founding.js script tag");
  assert.ok(html.includes('row("Founding","Founding Membership")'), "Expected Me tab reopen entry");
  assert.ok(html.includes("window.foundingBadgeHTML"), "Expected Founding badge rendered on profile surfaces");
  assert.ok(swJs.includes('"/founding.js"'), "Expected /founding.js in Service Worker shell cache");
  assert.ok(swJs.includes("procinity-v31"), "Expected bumped service worker cache version");
});

test("Founding API fail-closed security, auth guards, and zero secret exposure", async () => {
  const { env } = createTestEnv({
    STRIPE_SECRET_KEY: "",
    STRIPE_WEBHOOK_SECRET: "",
    WALLET_PROVIDER_SECRET_KEY: "secret-should-never-leak",
  });

  // Public status returns live real count (0 claimed, 50 remaining) and no secrets
  const st = await req(env, "/api/founding/status");
  assert.equal(st.status, 200);
  assert.equal(st.data.max_slots, 50);
  assert.equal(st.data.claimed_slots, 0);
  assert.equal(st.data.remaining_slots, 50);
  assert.equal(st.data.sold_out, false);
  assert.equal(st.data.price_usd, 25);
  assert.equal(st.data.currency, "USD");
  assert.equal(st.data.checkout_configured, false);
  assert.ok(!st.text.includes("secret-should-never-leak"), "Must never leak server secrets");

  // Protected routes reject unauthenticated visitors
  assert.equal((await req(env, "/api/founding/checkout", { method: "POST", body: {} })).status, 401);
  assert.equal((await req(env, "/api/founding/verify", { method: "POST", body: { reference: "FM-123" } })).status, 401);
  assert.equal((await req(env, "/api/founding/founder-access")).status, 401);

  // Signed-in checkout fails closed (503) when no external payment provider is configured
  const alice = await signup(env, "alice@example.com", "StrongPass!1234", "Alice");
  const co = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: alice.cookie,
    body: { idempotency_key: "alice-key-1" },
  });
  assert.equal(co.status, 503);
  assert.equal(co.data.code, "payment_provider_unconfigured");
  assert.equal(co.data.checkout_url, undefined);

  // Webhook rejects missing/invalid signature with 401
  const badWh = await req(env, "/api/founding/webhooks/stripe", {
    method: "POST",
    rawBody: JSON.stringify({ id: "evt_fake", type: "checkout.session.completed" }),
  });
  assert.equal(badWh.status, 401);
  assert.equal(badWh.data.code, "invalid_webhook_signature");
});

test("Full Founding Membership lifecycle: checkout, idempotency, Stripe HMAC webhook, duplicate prevention, Founder access, and 50-slot cap", async () => {
  const whSecret = "whsec_test_founding_secret_987654";
  let paidState = {};

  const adapter = {
    code: "stripe",
    displayName: "Stripe Checkout (USD)",
    async createCheckout({ reference }) {
      return {
        ok: true,
        sessionId: `cs_test_${reference}`,
        checkoutUrl: `https://checkout.stripe.com/c/pay/cs_test_${reference}`,
      };
    },
    async verifyCheckout({ reference, sessionId }) {
      return paidState[reference] || { paid: false, sessionId };
    },
  };

  const { sqlite, env } = createTestEnv({
    STRIPE_WEBHOOK_SECRET: whSecret,
    FOUNDING_CHECKOUT_ADAPTER: adapter,
  });

  const founder = await signup(env, "edrine638@gmail.com", "FounderPass!1234", "Edrine Founder");
  sqlite.prepare("UPDATE users SET is_admin=1 WHERE id=?").run(founder.user.id);

  const alice = await signup(env, "alice@example.com", "AlicePass!1234", "Alice Nakato");
  const bob = await signup(env, "bob@example.com", "BobPass!1234", "Bob Okello");

  // 1. Create checkout session (and verify idempotency key reuses same session)
  const co1 = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: alice.cookie,
    body: { idempotency_key: "alice-checkout-001" },
  });
  assert.equal(co1.status, 200);
  assert.ok(co1.data.reference.startsWith("FM-"));
  assert.ok(co1.data.checkout_url.startsWith("https://checkout.stripe.com/"));

  const coReuse = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: alice.cookie,
    body: { idempotency_key: "alice-checkout-001" },
  });
  assert.equal(coReuse.status, 200);
  assert.equal(coReuse.data.reference, co1.data.reference);
  assert.equal(coReuse.data.reused, true);

  // 2. Verify before payment remains pending (never fabricates confirmation)
  const vfPending = await req(env, "/api/founding/verify", {
    method: "POST",
    cookie: alice.cookie,
    body: { reference: co1.data.reference },
  });
  assert.equal(vfPending.status, 200);
  assert.equal(vfPending.data.confirmed, false);

  // 3. Cross-account verification blocked
  const vfWrongUser = await req(env, "/api/founding/verify", {
    method: "POST",
    cookie: bob.cookie,
    body: { reference: co1.data.reference },
  });
  assert.equal(vfWrongUser.status, 403);

  // 4. Non-founding user blocked from Direct Founder Access
  const faBob = await req(env, "/api/founding/founder-access", { cookie: bob.cookie });
  assert.equal(faBob.status, 403);
  assert.equal(faBob.data.code, "founding_required");

  // 5. Tampered amount webhook rejected with 400
  const nowSec = Math.floor(Date.now() / 1000);
  const badAmtBody = JSON.stringify({
    id: "evt_bad_amt",
    type: "checkout.session.completed",
    data: {
      object: {
        id: co1.data.session_id,
        client_reference_id: co1.data.reference,
        payment_status: "paid",
        amount_total: 100, // tampered!
        currency: "usd",
      },
    },
  });
  const badAmtSig = await hmacSha256Hex(whSecret, `${nowSec}.${badAmtBody}`);
  const badAmtRes = await req(env, "/api/founding/webhooks/stripe", {
    method: "POST",
    rawBody: badAmtBody,
    headers: { "stripe-signature": `t=${nowSec},v1=${badAmtSig}` },
  });
  assert.equal(badAmtRes.status, 400);
  assert.equal(badAmtRes.data.code, "webhook_mismatch");

  // 6. Valid Stripe-signed webhook confirms Alice as Founding Member #1
  const okBody = JSON.stringify({
    id: "evt_ok_alice",
    type: "checkout.session.completed",
    data: {
      object: {
        id: co1.data.session_id,
        client_reference_id: co1.data.reference,
        payment_intent: "pi_alice_001",
        payment_status: "paid",
        amount_total: 2500,
        currency: "usd",
      },
    },
  });
  const okSig = await hmacSha256Hex(whSecret, `${nowSec}.${okBody}`);
  const okRes = await req(env, "/api/founding/webhooks/stripe", {
    method: "POST",
    rawBody: okBody,
    headers: { "stripe-signature": `t=${nowSec},v1=${okSig}` },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.data.processed, true);
  assert.equal(okRes.data.membership.member_number, 1);

  // 7. Replaying same webhook event is idempotent
  const replayRes = await req(env, "/api/founding/webhooks/stripe", {
    method: "POST",
    rawBody: okBody,
    headers: { "stripe-signature": `t=${nowSec},v1=${okSig}` },
  });
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.data.duplicate, true);

  // 8. Live remaining slots dropped accurately from 50 to 49
  const stAfter = await req(env, "/api/founding/status", { cookie: alice.cookie });
  assert.equal(stAfter.data.claimed_slots, 1);
  assert.equal(stAfter.data.remaining_slots, 49);
  assert.equal(stAfter.data.user_membership.is_founding_member, true);
  assert.equal(stAfter.data.user_membership.member_number, 1);

  // 9. /api/me reflects permanent Founding Member status
  const meAlice = await req(env, "/api/me", { cookie: alice.cookie });
  assert.equal(meAlice.data.user.is_founding_member, true);
  assert.equal(meAlice.data.user.founding_member_number, 1);
  const meBob = await req(env, "/api/me", { cookie: bob.cookie });
  assert.equal(meBob.data.user.is_founding_member, false);
  assert.equal(meBob.data.user.founding_member_number, null);

  // 10. Duplicate purchase prevented for Alice
  const dupCo = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: alice.cookie,
    body: { idempotency_key: "alice-checkout-second" },
  });
  assert.equal(dupCo.status, 409);
  assert.equal(dupCo.data.code, "already_founding_member");

  // 11. Direct Founder Access succeeds for Founding Member Alice
  const faAlice = await req(env, "/api/founding/founder-access", { cookie: alice.cookie });
  assert.equal(faAlice.status, 200);
  assert.equal(faAlice.data.founder.id, founder.user.id);
  assert.equal(faAlice.data.founder.email, undefined); // no private email leaked

  // 12. Verify server-side checkout verification path for Bob
  const coBob = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: bob.cookie,
    body: { idempotency_key: "bob-checkout-001" },
  });
  assert.equal(coBob.status, 200);
  paidState[coBob.data.reference] = {
    paid: true,
    amountCents: 2500,
    currency: "USD",
    paymentRef: "pi_bob_002",
    sessionId: coBob.data.session_id,
  };
  const vfBob = await req(env, "/api/founding/verify", {
    method: "POST",
    cookie: bob.cookie,
    body: { reference: coBob.data.reference },
  });
  assert.equal(vfBob.status, 200);
  assert.equal(vfBob.data.confirmed, true);
  assert.equal(vfBob.data.membership.member_number, 2);

  // 13. Enforcing exact 50-slot cap
  const now = Date.now();
  for (let n = 3; n <= 50; n++) {
    const uid = `cap_u_${n}`;
    sqlite.prepare("INSERT INTO users(id,email,name,created_at) VALUES(?,?,?,?)").run(uid, `cap${n}@example.com`, `Cap ${n}`, now);
    sqlite.prepare(
      "INSERT INTO founding_memberships(id,user_id,member_number,amount_cents,currency,provider,status,confirmed_at,created_at) VALUES(?,?,?,2500,'USD','stripe','confirmed',?,?)"
    ).run(`fm_cap_${n}`, uid, n, now, now);
  }
  const stFull = await req(env, "/api/founding/status");
  assert.equal(stFull.data.claimed_slots, 50);
  assert.equal(stFull.data.remaining_slots, 0);
  assert.equal(stFull.data.sold_out, true);

  const lateUser = await signup(env, "late@example.com", "LatePass!1234", "Late Visitor");
  const coFull = await req(env, "/api/founding/checkout", {
    method: "POST",
    cookie: lateUser.cookie,
    body: { idempotency_key: "late-checkout-051" },
  });
  assert.equal(coFull.status, 409);
  assert.equal(coFull.data.code, "sold_out");
});
