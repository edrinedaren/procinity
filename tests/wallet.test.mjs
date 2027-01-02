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
        try {
          sqlite.exec("ROLLBACK");
        } catch {}
        throw err;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };

  return { sqlite, env: { DB, ...extraEnv } };
}

async function apiCall(env, method, apiPath, body, cookie, extraHeaders = {}) {
  const headers = { origin: "https://test.local", ...extraHeaders };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  const rawBody =
    body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  const res = await worker.fetch(
    new Request("https://test.local/api/" + apiPath, {
      method,
      headers,
      body: rawBody,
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

async function signupUser(sqlite, env, { email, name, handle, phone = "", isAdmin = false }) {
  const r = await apiCall(env, "POST", "auth/signup", {
    email,
    password: "WalletPassword123!",
    name,
    handle,
  });
  assert.equal(r.status, 200);
  if (handle) {
    sqlite.prepare("UPDATE users SET handle=? WHERE id=?").run(handle, r.data.user.id);
  }
  if (phone) {
    sqlite.prepare("UPDATE users SET phone=? WHERE id=?").run(phone, r.data.user.id);
  }
  if (isAdmin) {
    sqlite.prepare("UPDATE users SET is_admin=1 WHERE id=?").run(r.data.user.id);
  }
  return { id: r.data.user.id, email, handle, name, cookie: r.cookie };
}

test("UI & SW integration: Wallet placed between My business and Work in Me tab and Admin top nav", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const walletJs = fs.readFileSync(path.join(ROOT, "public/wallet.js"), "utf-8");
  const swJs = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf-8");

  // Parse inline scripts from public/index.html
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    new vm.Script(match[1], { filename: `public/index.html#script-${count}` });
  }
  assert.ok(count > 0);

  // Parse public/wallet.js
  new vm.Script(walletJs, { filename: "public/wallet.js" });

  // Me tab placement: Wallet below "My business", Work below "My listings"
  const walletRowMatch = html.match(/row\("BizProfile","My business"\)\+row\("Wallet","Wallet"\)/);
  assert.ok(walletRowMatch, 'Expected Wallet row directly below "My business"');
  const workRowMatch = html.match(/row\("Listings","My listings"\)\+row\("Work","Work"\)/);
  assert.ok(workRowMatch, 'Expected Work row directly below "My listings"');
  assert.ok(html.includes('<script src="wallet.js"></script>'), "Expected wallet.js script tag");
  assert.ok(
    html.includes('data-admin-section="wallet"') || html.includes('data-admin-section=\\"wallet\\"'),
    "Expected Wallet button in adminTopNav"
  );
  assert.ok(swJs.includes('"/wallet.js"'), "Expected /wallet.js in Service Worker shell cache");
  assert.ok(/procinity-v3\d+/.test(swJs), "Expected service worker cache version procinity-v30 or newer");
});

test("Security, Auth, RBAC, Custody-Lock fail-closed, and Zero secret exposure", async () => {
  const { sqlite, env } = createTestEnv({
    WALLET_PROVIDER: "flutterwave",
    WALLET_PROVIDER_SECRET_KEY: "super-secret-provider-key-never-expose",
    WALLET_WEBHOOK_SECRET: "super-secret-webhook-key-never-expose",
  });

  const unauthDash = await apiCall(env, "GET", "wallet/dashboard");
  assert.equal(unauthDash.status, 401);

  const unauthTx = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "unauth_key_123456",
    recipient: "@bob",
    amount: 5000,
  });
  assert.equal(unauthTx.status, 401);

  const alice = await signupUser(sqlite, env, {
    email: "alice@example.com",
    name: "Alice Nakato",
    handle: "alice_n",
    phone: "+256772111222",
  });
  const bob = await signupUser(sqlite, env, {
    email: "bob@example.com",
    name: "Bob Kigozi",
    handle: "bob_k",
    phone: "+256701333444",
  });

  // Non-admin blocked from admin wallet endpoints
  const nonAdmin = await apiCall(env, "GET", "admin/wallet/overview", undefined, alice.cookie);
  assert.equal(nonAdmin.status, 403);

  // Dashboard loads initial 0 balance and auto-provisions PXW Wallet ID
  const dash = await apiCall(env, "GET", "wallet/dashboard", undefined, alice.cookie);
  assert.equal(dash.status, 200);
  assert.equal(dash.data.balance.available_minor, 0);
  assert.equal(dash.data.balance.available_formatted, "UGX 0");
  assert.match(dash.data.wallet.wallet_id, /^PXW-[A-F0-9]{8}$/);
  assert.equal(dash.data.custody.live_custody_enabled, false);

  // Verify no server secrets leak to dashboard or /api/config
  const cfg = await apiCall(env, "GET", "config");
  const serialized = JSON.stringify({ dash: dash.data, cfg: cfg.data });
  assert.ok(!serialized.includes("super-secret-provider-key-never-expose"));
  assert.ok(!serialized.includes("super-secret-webhook-key-never-expose"));
  assert.equal(dash.data.wallet.pin_hash, undefined);

  // Recipient lookup works by @username, phone (local 070... or +256...), and Wallet ID
  const bobDash = await apiCall(env, "GET", "wallet/dashboard", undefined, bob.cookie);
  const bobWid = bobDash.data.wallet.wallet_id;

  const byHandle = await apiCall(env, "GET", "wallet/recipients/lookup?q=@bob_k", undefined, alice.cookie);
  assert.equal(byHandle.status, 200);
  assert.equal(byHandle.data.recipient.user_id, bob.id);
  assert.equal(byHandle.data.recipient.email, undefined);

  const byLocalPhone = await apiCall(env, "GET", "wallet/recipients/lookup?q=0701333444", undefined, alice.cookie);
  assert.equal(byLocalPhone.status, 200);
  assert.equal(byLocalPhone.data.recipient.user_id, bob.id);

  const byWid = await apiCall(env, "GET", `wallet/recipients/lookup?q=${bobWid}`, undefined, alice.cookie);
  assert.equal(byWid.status, 200);
  assert.equal(byWid.data.recipient.user_id, bob.id);

  // Quote & confirmation details calculation
  const depQuote = await apiCall(env, "POST", "wallet/quote", {
    action: "deposit",
    method: "mtn_momo_ug",
    amount: 20000,
    currency: "UGX",
  }, alice.cookie);
  assert.equal(depQuote.status, 200);
  assert.equal(depQuote.data.amount_minor, 20000);
  assert.equal(depQuote.data.fee_minor, 800); // 1.5% of 20000 (300) + 500 = 800
  assert.equal(depQuote.data.total_minor, 20800);

  // Custody-locked fail closed: transfers/deposits/withdrawals MUST reject with 503 custody_disabled
  const blockedSend = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "custody_lock_send_1",
    recipient: bobWid,
    amount: 5000,
    pin: "4829",
  }, alice.cookie);
  assert.equal(blockedSend.status, 503);
  assert.equal(blockedSend.data.code, "custody_disabled");

  const blockedDep = await apiCall(env, "POST", "wallet/deposit", {
    idempotency_key: "custody_lock_dep_1",
    method: "mtn_momo_ug",
    account_number: "0772111222",
    amount: 10000,
  }, alice.cookie);
  assert.equal(blockedDep.status, 503);
  assert.equal(blockedDep.data.code, "custody_disabled");

  // Confirm no fake transactions or ledger credits were written
  const aliceAfter = await apiCall(env, "GET", "wallet/dashboard", undefined, alice.cookie);
  assert.equal(aliceAfter.data.balance.available_minor, 0);
  assert.equal(aliceAfter.data.transactions.length, 0);
});

test("Full Wallet Lifecycle: OTP + PIN Lockout + Deposit HMAC Webhook + P2P + Idempotency + Admin Freeze/Review", async () => {
  const sentOtps = [];
  const webhookSecret = "whsec_procinity_test_secret_991";
  const { sqlite, env } = createTestEnv({
    WALLET_LIVE_CUSTODY_ENABLED: "true",
    WALLET_PROVIDER: "flutterwave",
    WALLET_WEBHOOK_SECRET: webhookSecret,
    WALLET_OTP_SENDER: async ({ user, action, code, challengeId }) => {
      sentOtps.push({ userId: user.id, action, code, challengeId });
      return true;
    },
    WALLET_PROVIDER_ADAPTER: {
      code: "flutterwave",
      displayName: "Flutterwave Test Licensed Adapter",
      async initiateCollection({ reference }) {
        return { ok: true, status: "pending", providerRef: "FLW-" + reference };
      },
      async initiatePayout({ reference }) {
        return { ok: true, status: "successful", providerRef: "FLW-PAY-" + reference };
      },
    },
  });

  const admin = await signupUser(sqlite, env, {
    email: "admin-wal@example.com",
    name: "Wallet Admin",
    handle: "waladmin",
    isAdmin: true,
  });
  const alice = await signupUser(sqlite, env, {
    email: "alice-live@example.com",
    name: "Alice Live",
    handle: "alicelive",
    phone: "+256772555111",
  });
  const bob = await signupUser(sqlite, env, {
    email: "bob-live@example.com",
    name: "Bob Live",
    handle: "boblive",
    phone: "+256752999888",
  });
  const tempUser = await signupUser(sqlite, env, {
    email: "temp-wal@example.com",
    name: "Temp User",
    handle: "tempwal",
  });

  // Ensure Wallet row doesn't break admin account deletion (CASCADE check)
  await apiCall(env, "GET", "wallet/dashboard", undefined, tempUser.cookie);
  const delTemp = await apiCall(env, "DELETE", `admin/accounts/${tempUser.id}`, { confirm: true }, admin.cookie);
  assert.equal(delTemp.status, 200);

  // 1. Alice sets Wallet PIN via OTP
  const otpReq = await apiCall(env, "POST", "wallet/otp/request", { action: "pin_set" }, alice.cookie);
  assert.equal(otpReq.status, 200);
  const otpEntry = sentOtps.find((x) => x.challengeId === otpReq.data.challenge_id);
  assert.ok(otpEntry && /^\d{6}$/.test(otpEntry.code));

  // Weak PIN rejected
  const weakPin = await apiCall(env, "POST", "wallet/pin", {
    new_pin: "1234",
    challenge_id: otpEntry.challengeId,
    otp_code: otpEntry.code,
  }, alice.cookie);
  assert.equal(weakPin.status, 400);

  const setPin = await apiCall(env, "POST", "wallet/pin", {
    new_pin: "4829",
    challenge_id: otpEntry.challengeId,
    otp_code: otpEntry.code,
  }, alice.cookie);
  assert.equal(setPin.status, 200);

  // Reusing same OTP fails (single-use enforcement)
  const reuseOtp = await apiCall(env, "POST", "wallet/pin", {
    current_pin: "4829",
    new_pin: "7391",
    challenge_id: otpEntry.challengeId,
    otp_code: otpEntry.code,
  }, alice.cookie);
  assert.equal(reuseOtp.status, 400);

  // 2. Link payment method
  const linkPm = await apiCall(env, "POST", "wallet/payment-methods", {
    method_type: "mtn_momo_ug",
    label: "Alice MTN MoMo",
    account_number: "0772555111",
    currency: "UGX",
    is_default: true,
  }, alice.cookie);
  assert.equal(linkPm.status, 201);
  assert.equal(linkPm.data.payment_method.masked_account, "077••••111");

  // 3. Deposit initiation -> pending -> HMAC Webhook verification -> settled credit
  const dep = await apiCall(env, "POST", "wallet/deposit", {
    idempotency_key: "dep_alice_0001",
    method: "mtn_momo_ug",
    account_number: "0772555111",
    amount: 200000,
    currency: "UGX",
  }, alice.cookie);
  assert.equal(dep.status, 200);
  const depRef = dep.data.transaction.reference;
  assert.equal(dep.data.transaction.status, "pending");

  // Bad webhook signature rejected & logs security alert
  const badPayload = JSON.stringify({
    event_id: "evt_bad_sig_1",
    reference: depRef,
    amount_minor: 200000,
    currency: "UGX",
    status: "successful",
  });
  const badWh = await apiCall(env, "POST", "wallet/webhooks/flutterwave", badPayload, undefined, {
    "content-type": "application/json",
    "x-wallet-signature": "deadbeef",
  });
  assert.equal(badWh.status, 401);

  // Amount mismatch rejected even with valid HMAC signature
  const mismatchPayload = JSON.stringify({
    event_id: "evt_mismatch_1",
    reference: depRef,
    amount_minor: 999999,
    currency: "UGX",
    status: "successful",
  });
  const mismatchSig = await hmacSha256Hex(webhookSecret, mismatchPayload);
  const mismatchWh = await apiCall(env, "POST", "wallet/webhooks/flutterwave", mismatchPayload, undefined, {
    "content-type": "application/json",
    "x-wallet-signature": mismatchSig,
  });
  assert.equal(mismatchWh.status, 400);

  // Valid HMAC webhook settles deposit & credits ledger exactly once
  const validPayload = JSON.stringify({
    event_id: "evt_valid_dep_1",
    event_type: "charge.completed",
    reference: depRef,
    provider_ref: "FLW-" + depRef,
    amount_minor: 200000,
    currency: "UGX",
    status: "successful",
  });
  const validSig = await hmacSha256Hex(webhookSecret, validPayload);
  const okWh = await apiCall(env, "POST", "wallet/webhooks/flutterwave", validPayload, undefined, {
    "content-type": "application/json",
    "x-wallet-signature": validSig,
  });
  assert.equal(okWh.status, 200);
  assert.equal(okWh.data.status, "successful");

  // Replaying same webhook event is idempotent and does NOT double-credit
  const replayWh = await apiCall(env, "POST", "wallet/webhooks/flutterwave", validPayload, undefined, {
    "content-type": "application/json",
    "x-wallet-signature": validSig,
  });
  assert.equal(replayWh.status, 200);
  assert.equal(replayWh.data.duplicate, true);

  const aliceDashAfterDep = await apiCall(env, "GET", "wallet/dashboard", undefined, alice.cookie);
  assert.equal(aliceDashAfterDep.data.balance.available_minor, 200000);

  // 4. Bob creates a payment request to Alice, Alice quotes & pays it (with P2P + idempotency + receipt)
  const aliceWid = aliceDashAfterDep.data.wallet.wallet_id;
  const reqPay = await apiCall(env, "POST", "wallet/requests", {
    payer: aliceWid,
    amount: 45000,
    currency: "UGX",
    note: "Design invoice #12",
  }, bob.cookie);
  assert.equal(reqPay.status, 201);
  const reqId = reqPay.data.request.id;

  const p2pQuote = await apiCall(env, "POST", "wallet/quote", {
    action: "p2p_send",
    recipient: "@boblive",
    amount: 45000,
    currency: "UGX",
  }, alice.cookie);
  assert.equal(p2pQuote.status, 200);
  assert.equal(p2pQuote.data.fee_minor, 0);
  assert.equal(p2pQuote.data.total_minor, 45000);
  assert.equal(p2pQuote.data.requires_pin, true);
  assert.equal(p2pQuote.data.sufficient_balance, true);

  // Execute P2P transfer
  const sendTx = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "p2p_alice_bob_001",
    recipient: "@boblive",
    amount: 45000,
    currency: "UGX",
    pin: "4829",
    note: "Design invoice #12",
    payment_request_id: reqId,
  }, alice.cookie);
  assert.equal(sendTx.status, 200);
  assert.equal(sendTx.data.idempotent_replay, false);
  assert.equal(sendTx.data.balance.available_minor, 155000);

  // Idempotent replay returns original transaction without charging again
  const sendReplay = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "p2p_alice_bob_001",
    recipient: "@boblive",
    amount: 45000,
    currency: "UGX",
    pin: "4829",
  }, alice.cookie);
  assert.equal(sendReplay.status, 200);
  assert.equal(sendReplay.data.idempotent_replay, true);

  // Same idempotency key with changed amount triggers 409 conflict
  const sendConflict = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "p2p_alice_bob_001",
    recipient: "@boblive",
    amount: 50000,
    currency: "UGX",
    pin: "4829",
  }, alice.cookie);
  assert.equal(sendConflict.status, 409);

  // Verify Bob received exact UGX 45,000 and Alice receipt works
  const bobDash = await apiCall(env, "GET", "wallet/dashboard", undefined, bob.cookie);
  assert.equal(bobDash.data.balance.available_minor, 45000);

  const receiptRes = await apiCall(env, "GET", `wallet/transactions/${sendTx.data.transaction.id}/receipt`, undefined, bob.cookie);
  assert.equal(receiptRes.status, 200);
  assert.equal(receiptRes.data.receipt.receipt_number, sendTx.data.transaction.reference);

  // Insufficient balance check
  const overSpend = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "p2p_bob_overspend_1",
    recipient: aliceWid,
    amount: 99000,
    currency: "UGX",
    pin: "4829",
  }, bob.cookie);
  // Bob hasn't set PIN yet -> returns pin_not_set; set Bob's PIN then verify insufficient balance
  const bobOtp = await apiCall(env, "POST", "wallet/otp/request", { action: "pin_set" }, bob.cookie);
  const bobOtpCode = sentOtps.find((x) => x.challengeId === bobOtp.data.challenge_id).code;
  await apiCall(env, "POST", "wallet/pin", {
    new_pin: "6194",
    challenge_id: bobOtp.data.challenge_id,
    otp_code: bobOtpCode,
  }, bob.cookie);

  const bobOverspend = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "p2p_bob_overspend_2",
    recipient: aliceWid,
    amount: 99000,
    currency: "UGX",
    pin: "6194",
  }, bob.cookie);
  assert.equal(bobOverspend.status, 400);
  assert.equal(bobOverspend.data.code, "insufficient_balance");

  // 5. Alice initiates withdrawal (requires PIN + OTP), then Admin rejects & reverses funds back to Alice
  const wdrOtp = await apiCall(env, "POST", "wallet/otp/request", { action: "withdrawal" }, alice.cookie);
  const wdrOtpCode = sentOtps.find((x) => x.challengeId === wdrOtp.data.challenge_id).code;
  const wdr = await apiCall(env, "POST", "wallet/withdraw", {
    idempotency_key: "wdr_alice_001",
    method: "airtel_money_ug",
    account_number: "0752111222",
    amount: 50000,
    currency: "UGX",
    pin: "4829",
    challenge_id: wdrOtp.data.challenge_id,
    otp_code: wdrOtpCode,
  }, alice.cookie);
  assert.equal(wdr.status, 200);
  assert.equal(wdr.data.transaction.status, "pending");
  // 50,000 + (1.5% * 50,000 + 500 = 1,250) = 51,250 held from 155,000 -> 103,750 remaining
  assert.equal(wdr.data.balance.available_minor, 103750);

  const adminReject = await apiCall(env, "POST", `admin/wallet/withdrawals/${wdr.data.transaction.id}/review`, {
    decision: "reject",
    note: "Destination account name verification mismatch",
  }, admin.cookie);
  assert.equal(adminReject.status, 200);
  assert.equal(adminReject.data.status, "reversed");

  const aliceAfterReverse = await apiCall(env, "GET", "wallet/dashboard", undefined, alice.cookie);
  assert.equal(aliceAfterReverse.data.balance.available_minor, 155000);

  // 6. Wrong PIN lockout protection + Security alert generation
  for (let i = 0; i < 5; i++) {
    const failPin = await apiCall(env, "POST", "wallet/transfer", {
      idempotency_key: `pin_fail_attempt_${i}_x`,
      recipient: aliceWid,
      amount: 5000,
      currency: "UGX",
      pin: "9081",
    }, bob.cookie);
    assert.ok(failPin.status === 401 || failPin.status === 423);
  }
  const lockedTry = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "pin_fail_locked_after_5",
    recipient: aliceWid,
    amount: 5000,
    currency: "UGX",
    pin: "6194",
  }, bob.cookie);
  assert.equal(lockedTry.status, 423);
  assert.equal(lockedTry.data.code, "pin_locked");

  // 7. Admin freeze/unfreeze wallet & check overview metrics + alerts + audit log
  const freezeRes = await apiCall(env, "POST", `admin/wallet/accounts/${alice.id}/freeze`, {
    action: "freeze",
    reason: "Manual AML verification hold",
  }, admin.cookie);
  assert.equal(freezeRes.status, 200);
  assert.equal(freezeRes.data.status, "frozen");

  const frozenSend = await apiCall(env, "POST", "wallet/transfer", {
    idempotency_key: "alice_frozen_send_1",
    recipient: "@boblive",
    amount: 5000,
    currency: "UGX",
    pin: "4829",
  }, alice.cookie);
  assert.equal(frozenSend.status, 403);
  assert.equal(frozenSend.data.code, "wallet_frozen");

  const adminOverview = await apiCall(env, "GET", "admin/wallet/overview", undefined, admin.cookie);
  assert.equal(adminOverview.status, 200);
  assert.equal(adminOverview.data.metrics.frozen_wallets, 1);
  assert.equal(adminOverview.data.metrics.successful_volume_minor, 245000); // 200k deposit + 45k p2p
  assert.ok(adminOverview.data.metrics.open_security_alerts >= 2);

  const alertsRes = await apiCall(env, "GET", "admin/wallet/alerts?resolved=open", undefined, admin.cookie);
  assert.equal(alertsRes.status, 200);
  assert.ok(alertsRes.data.alerts.length >= 2);

  const resolveRes = await apiCall(env, "POST", `admin/wallet/alerts/${alertsRes.data.alerts[0].id}/resolve`, {
    note: "Verified in compliance console",
  }, admin.cookie);
  assert.equal(resolveRes.status, 200);

  const unfreezeRes = await apiCall(env, "POST", `admin/wallet/accounts/${alice.id}/freeze`, {
    action: "unfreeze",
    reason: "Documents verified",
  }, admin.cookie);
  assert.equal(unfreezeRes.status, 200);
  assert.equal(unfreezeRes.data.status, "active");

  const auditRes = await apiCall(env, "GET", "admin/wallet/audit", undefined, admin.cookie);
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.audit_log.length >= 4);
});
