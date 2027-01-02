// Procinity Wallet Core Engine
// Server-authoritative ledger balance derivation, PIN & OTP security, idempotency,
// fraud monitoring, transaction receipts, webhook reconciliation, and Admin management.

import {
  getPaymentMethodCatalog,
  getPaymentMethodSpec,
  getWalletCustodyStatus,
  getWalletProvider,
  verifyProviderWebhookSignature,
} from "./walletProviders.js";

const enc = new TextEncoder();
const _walletReadyDbs = new WeakSet();

const b64u = {
  enc(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(str) {
    const norm = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
};

async function sha256Hex(input) {
  const bytes = typeof input === "string" ? enc.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeStrEq(a, b) {
  const ba = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

async function hashPin(pin, salt = crypto.getRandomValues(new Uint8Array(16)), iter = 100000) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return `pin_pbkdf2$${iter}$${b64u.enc(salt)}$${b64u.enc(bits)}`;
}

async function verifyPinHash(pin, stored) {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pin_pbkdf2") return false;
  const iter = Number(parts[1]);
  if (!Number.isFinite(iter) || iter < 10000) return false;
  const computed = await hashPin(String(pin), b64u.dec(parts[2]), iter);
  return constantTimeStrEq(computed.split("$")[3], parts[3]);
}

function walletErr(status, message, code = "wallet_error", extra = null) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if (extra && typeof extra === "object") err.extra = extra;
  return err;
}

export function cleanWalletText(raw, maxLen = 200) {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function normalizeCurrency(raw) {
  const c = String(raw || "UGX").trim().toUpperCase();
  return ["UGX", "USD", "EUR", "GBP"].includes(c) ? c : "UGX";
}

export function currencyMinorScale(currency) {
  return normalizeCurrency(currency) === "UGX" ? 1 : 100;
}

export function parseAmountToMinor(amountInput, currency = "UGX") {
  const cur = normalizeCurrency(currency);
  const scale = currencyMinorScale(cur);
  if (typeof amountInput === "number") {
    if (!Number.isFinite(amountInput) || amountInput <= 0) {
      throw walletErr(400, "Enter a valid positive amount.", "invalid_amount");
    }
    const minor = Math.round(amountInput * scale);
    if (minor <= 0 || minor > 500000000) {
      throw walletErr(400, "Amount is outside permitted transaction limits.", "amount_out_of_bounds");
    }
    return minor;
  }
  const str = String(amountInput || "").trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw walletErr(400, "Enter a valid numeric amount.", "invalid_amount");
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) {
    throw walletErr(400, "Enter a valid positive amount.", "invalid_amount");
  }
  const minor = Math.round(num * scale);
  if (minor <= 0 || minor > 500000000) {
    throw walletErr(400, "Amount is outside permitted transaction limits.", "amount_out_of_bounds");
  }
  return minor;
}

export function formatMoneyMinor(minor, currency = "UGX") {
  const cur = normalizeCurrency(currency);
  const scale = currencyMinorScale(cur);
  const major = Number(minor || 0) / scale;
  const formatted = major.toLocaleString("en-US", {
    minimumFractionDigits: scale === 1 ? 0 : 2,
    maximumFractionDigits: scale === 1 ? 0 : 2,
  });
  return `${cur} ${formatted}`;
}

export function validateWalletPinFormat(pinRaw) {
  const pin = String(pinRaw || "").trim();
  if (!/^\d{4,6}$/.test(pin)) {
    throw walletErr(400, "Wallet PIN must be 4 to 6 digits.", "invalid_pin_format");
  }
  if (/^(\d)\1+$/.test(pin) || ["0123", "1234", "2345", "3456", "4567", "5678", "6789", "9876", "4321", "12345", "54321", "123456", "654321"].includes(pin)) {
    throw walletErr(400, "Choose a stronger PIN without repeated or sequential digits.", "weak_pin");
  }
  return pin;
}

function maskEmail(email) {
  const s = String(email || "").trim();
  const at = s.indexOf("@");
  if (at <= 1) return s ? "***" : "";
  return `${s.slice(0, 2)}***${s.slice(at)}`;
}

function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 6) return "";
  return `***${digits.slice(-4)}`;
}

function normalizePhoneCandidates(raw) {
  const s = String(raw || "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7) return [];
  const out = new Set([digits]);
  if (digits.startsWith("0") && digits.length >= 9) {
    out.add("256" + digits.slice(1));
  }
  if (digits.startsWith("256") && digits.length >= 12) {
    out.add("0" + digits.slice(3));
  }
  return [...out];
}

function maskAccountInput(methodType, rawAccount) {
  const clean = cleanWalletText(rawAccount, 80);
  if (!clean) throw walletErr(400, "Account or phone number is required.", "missing_account");
  if (methodType === "visa_mastercard") {
    const digits = clean.replace(/\D/g, "");
    if (digits.length < 4) throw walletErr(400, "Enter the last 4 digits or tokenized reference of the card.", "invalid_card_mask");
    return `•••• ${digits.slice(-4)}`;
  }
  if (clean.length <= 4) return `••${clean}`;
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

function generateReference(prefix = "PXW") {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const randBytes = crypto.getRandomValues(new Uint8Array(4));
  const hex = [...randBytes].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${prefix}-${y}${m}${d}-${hex}`;
}

async function maybeReplaceEmptyLegacyTable(env, tableName, requiredCol) {
  const info = await env.DB.prepare(`PRAGMA table_info(${tableName})`).all().catch(() => null);
  const cols = (info && Array.isArray(info.results)) ? info.results.map((c) => String(c.name || "").toLowerCase()) : [];
  if (!cols.length || cols.includes(requiredCol.toLowerCase())) return;
  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tableName}`).first().catch(() => null);
  const count = Number((countRow && countRow.n) || 0);
  if (count > 0) {
    throw walletErr(500, `Legacy ${tableName} table contains ${count} rows and requires manual migration.`, "legacy_wallet_schema");
  }
  await env.DB.prepare(`DROP TABLE IF EXISTS ${tableName}`).run();
}

export async function ensureWalletTables(env) {
  if (!env || !env.DB || _walletReadyDbs.has(env.DB)) return;
  await maybeReplaceEmptyLegacyTable(env, "wallets", "status");
  await maybeReplaceEmptyLegacyTable(env, "wallet_transactions", "idempotency_key");
  const stmts = [
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallets (" +
        "user_id TEXT PRIMARY KEY," +
        "wallet_id TEXT NOT NULL UNIQUE," +
        "currency TEXT NOT NULL DEFAULT 'UGX'," +
        "status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'frozen', 'restricted'))," +
        "freeze_reason TEXT NOT NULL DEFAULT ''," +
        "frozen_by TEXT NOT NULL DEFAULT ''," +
        "frozen_at INTEGER," +
        "pin_hash TEXT NOT NULL DEFAULT ''," +
        "pin_attempts INTEGER NOT NULL DEFAULT 0," +
        "pin_locked_until INTEGER NOT NULL DEFAULT 0," +
        "pin_updated_at INTEGER," +
        "kyc_tier TEXT NOT NULL DEFAULT 'basic'," +
        "daily_limit_minor INTEGER NOT NULL DEFAULT 5000000," +
        "single_tx_limit_minor INTEGER NOT NULL DEFAULT 2000000," +
        "otp_threshold_minor INTEGER NOT NULL DEFAULT 100000," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallets_wallet_id ON wallets(wallet_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallets_status ON wallets(status, updated_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_transactions (" +
        "id TEXT PRIMARY KEY," +
        "reference TEXT NOT NULL UNIQUE," +
        "idempotency_key TEXT NOT NULL UNIQUE," +
        "type TEXT NOT NULL CHECK(type IN ('deposit', 'withdrawal', 'p2p_send', 'p2p_receive', 'payment_request', 'fee', 'reversal'))," +
        "status TEXT NOT NULL CHECK(status IN ('pending', 'successful', 'failed', 'reversed'))," +
        "sender_user_id TEXT NOT NULL DEFAULT ''," +
        "recipient_user_id TEXT NOT NULL DEFAULT ''," +
        "recipient_query TEXT NOT NULL DEFAULT ''," +
        "amount_minor INTEGER NOT NULL CHECK(amount_minor >= 0)," +
        "fee_minor INTEGER NOT NULL DEFAULT 0 CHECK(fee_minor >= 0)," +
        "total_minor INTEGER NOT NULL CHECK(total_minor >= 0)," +
        "currency TEXT NOT NULL DEFAULT 'UGX'," +
        "provider_code TEXT NOT NULL DEFAULT ''," +
        "provider_method TEXT NOT NULL DEFAULT ''," +
        "provider_ref TEXT NOT NULL DEFAULT ''," +
        "destination_mask TEXT NOT NULL DEFAULT ''," +
        "note TEXT NOT NULL DEFAULT ''," +
        "risk_score INTEGER NOT NULL DEFAULT 0," +
        "risk_flags_json TEXT NOT NULL DEFAULT '[]'," +
        "receipt_json TEXT NOT NULL DEFAULT '{}'," +
        "failure_reason TEXT NOT NULL DEFAULT ''," +
        "admin_review_status TEXT NOT NULL DEFAULT ''," +
        "admin_reviewed_by TEXT NOT NULL DEFAULT ''," +
        "admin_reviewed_at INTEGER," +
        "admin_review_note TEXT NOT NULL DEFAULT ''," +
        "metadata_json TEXT NOT NULL DEFAULT '{}'," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "completed_at INTEGER" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_tx_sender ON wallet_transactions(sender_user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_tx_recipient ON wallet_transactions(recipient_user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_tx_status ON wallet_transactions(status, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_tx_type_status ON wallet_transactions(type, status, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_tx_provider_ref ON wallet_transactions(provider_code, provider_ref)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_ledger_entries (" +
        "id TEXT PRIMARY KEY," +
        "transaction_id TEXT NOT NULL," +
        "wallet_user_id TEXT NOT NULL," +
        "entry_type TEXT NOT NULL CHECK(entry_type IN ('credit', 'debit'))," +
        "amount_minor INTEGER NOT NULL CHECK(amount_minor > 0)," +
        "currency TEXT NOT NULL DEFAULT 'UGX'," +
        "balance_after_minor INTEGER NOT NULL DEFAULT 0," +
        "description TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger_entries(wallet_user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_ledger_tx ON wallet_ledger_entries(transaction_id)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_payment_requests (" +
        "id TEXT PRIMARY KEY," +
        "reference TEXT NOT NULL UNIQUE," +
        "requester_user_id TEXT NOT NULL," +
        "payer_user_id TEXT NOT NULL," +
        "amount_minor INTEGER NOT NULL CHECK(amount_minor > 0)," +
        "currency TEXT NOT NULL DEFAULT 'UGX'," +
        "note TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired'))," +
        "transaction_id TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "expires_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_req_requester ON wallet_payment_requests(requester_user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_req_payer ON wallet_payment_requests(payer_user_id, status, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_payment_methods (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "method_type TEXT NOT NULL CHECK(method_type IN ('mtn_momo_ug', 'airtel_money_ug', 'visa_mastercard', 'bank_transfer', 'international'))," +
        "provider_code TEXT NOT NULL DEFAULT ''," +
        "label TEXT NOT NULL," +
        "masked_account TEXT NOT NULL," +
        "country TEXT NOT NULL DEFAULT 'UG'," +
        "currency TEXT NOT NULL DEFAULT 'UGX'," +
        "provider_token TEXT NOT NULL DEFAULT ''," +
        "is_default INTEGER NOT NULL DEFAULT 0," +
        "status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled'))," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_pm_user ON wallet_payment_methods(user_id, status, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_otp_challenges (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "action TEXT NOT NULL," +
        "code_hash TEXT NOT NULL," +
        "target_mask TEXT NOT NULL DEFAULT ''," +
        "attempts INTEGER NOT NULL DEFAULT 0," +
        "max_attempts INTEGER NOT NULL DEFAULT 5," +
        "expires_at INTEGER NOT NULL," +
        "verified_at INTEGER," +
        "consumed_at INTEGER," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_otp_user ON wallet_otp_challenges(user_id, action, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_security_events (" +
        "id TEXT PRIMARY KEY," +
        "wallet_user_id TEXT NOT NULL DEFAULT ''," +
        "transaction_id TEXT NOT NULL DEFAULT ''," +
        "event_type TEXT NOT NULL," +
        "severity TEXT NOT NULL DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical'))," +
        "details_json TEXT NOT NULL DEFAULT '{}'," +
        "ip TEXT NOT NULL DEFAULT ''," +
        "user_agent TEXT NOT NULL DEFAULT ''," +
        "resolved INTEGER NOT NULL DEFAULT 0," +
        "resolved_by TEXT NOT NULL DEFAULT ''," +
        "resolved_note TEXT NOT NULL DEFAULT ''," +
        "resolved_at INTEGER," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_sec_resolved ON wallet_security_events(resolved, severity, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_sec_user ON wallet_security_events(wallet_user_id, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_webhook_events (" +
        "event_id TEXT PRIMARY KEY," +
        "provider_code TEXT NOT NULL," +
        "event_type TEXT NOT NULL DEFAULT ''," +
        "signature_valid INTEGER NOT NULL DEFAULT 0," +
        "payload_hash TEXT NOT NULL," +
        "status TEXT NOT NULL DEFAULT 'processed'," +
        "detail TEXT NOT NULL DEFAULT ''," +
        "processed_at INTEGER NOT NULL," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_wh_provider ON wallet_webhook_events(provider_code, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS wallet_admin_audit_log (" +
        "id TEXT PRIMARY KEY," +
        "admin_user_id TEXT NOT NULL," +
        "target_user_id TEXT NOT NULL DEFAULT ''," +
        "transaction_id TEXT NOT NULL DEFAULT ''," +
        "action TEXT NOT NULL," +
        "reason TEXT NOT NULL DEFAULT ''," +
        "details_json TEXT NOT NULL DEFAULT '{}'," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_audit_created ON wallet_admin_audit_log(created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_wallet_audit_target ON wallet_admin_audit_log(target_user_id, created_at DESC)"),
  ];
  await env.DB.batch(stmts);
  _walletReadyDbs.add(env.DB);
}

export async function ensureUserWallet(env, userId, preferredCurrency = "UGX") {
  await ensureWalletTables(env);
  const uid = String(userId || "").trim();
  if (!uid) throw walletErr(400, "Valid user ID is required.", "invalid_user");
  const existing = await env.DB.prepare("SELECT * FROM wallets WHERE user_id=?").bind(uid).first();
  if (existing) return existing;

  const now = Date.now();
  const det = (await sha256Hex("procinity-wallet-v1:" + uid)).slice(0, 8).toUpperCase();
  let walletId = `PXW-${det}`;
  const collision = await env.DB.prepare("SELECT user_id FROM wallets WHERE wallet_id=?").bind(walletId).first();
  if (collision) {
    const r = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    walletId = `PXW-${r}`;
  }
  const currency = normalizeCurrency(preferredCurrency);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO wallets(user_id,wallet_id,currency,status,created_at,updated_at) VALUES(?,?,?,?,?,?)"
  ).bind(uid, walletId, currency, "active", now, now).run();
  return await env.DB.prepare("SELECT * FROM wallets WHERE user_id=?").bind(uid).first();
}

// Strict server-side balance derivation from immutable ledger entries
export async function computeLedgerBalance(env, userId, currency = "UGX") {
  await ensureWalletTables(env);
  const cur = normalizeCurrency(currency);
  const row = await env.DB.prepare(
    "SELECT " +
      "COALESCE(SUM(CASE WHEN entry_type='credit' THEN amount_minor ELSE 0 END), 0) AS total_credits, " +
      "COALESCE(SUM(CASE WHEN entry_type='debit' THEN amount_minor ELSE 0 END), 0) AS total_debits " +
    "FROM wallet_ledger_entries WHERE wallet_user_id=? AND currency=?"
  ).bind(String(userId), cur).first();

  const credits = Number((row && row.total_credits) || 0);
  const debits = Number((row && row.total_debits) || 0);
  const balanceMinor = Math.max(0, credits - debits);

  const pendingInRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount_minor), 0) AS n FROM wallet_transactions WHERE recipient_user_id=? AND type='deposit' AND status='pending' AND currency=?"
  ).bind(String(userId), cur).first();
  const pendingOutRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(total_minor), 0) AS n FROM wallet_transactions WHERE sender_user_id=? AND type='withdrawal' AND status='pending' AND currency=?"
  ).bind(String(userId), cur).first();

  return {
    currency: cur,
    available_minor: balanceMinor,
    available_formatted: formatMoneyMinor(balanceMinor, cur),
    total_credits_minor: credits,
    total_debits_minor: debits,
    pending_inbound_minor: Number((pendingInRow && pendingInRow.n) || 0),
    pending_withdrawal_minor: Number((pendingOutRow && pendingOutRow.n) || 0),
  };
}

export async function logSecurityEvent(env, { walletUserId = "", transactionId = "", eventType, severity = "medium", details = {}, request = null }) {
  try {
    await ensureWalletTables(env);
    const id = "wsec_" + crypto.randomUUID();
    const now = Date.now();
    const ip = request ? String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "").slice(0, 64) : "";
    const ua = request ? String(request.headers.get("user-agent") || "").slice(0, 200) : "";
    await env.DB.prepare(
      "INSERT INTO wallet_security_events(id,wallet_user_id,transaction_id,event_type,severity,details_json,ip,user_agent,resolved,created_at) VALUES(?,?,?,?,?,?,?,?,0,?)"
    ).bind(
      id,
      String(walletUserId || ""),
      String(transactionId || ""),
      String(eventType || "unknown"),
      ["low", "medium", "high", "critical"].includes(severity) ? severity : "medium",
      JSON.stringify(details || {}),
      ip,
      ua,
      now
    ).run();
    return id;
  } catch {
    return "";
  }
}

async function assertWalletPinValid(env, wallet, pinRaw, request) {
  const now = Date.now();
  if (!wallet.pin_hash) {
    throw walletErr(400, "Set up your Wallet PIN before authorizing transactions.", "pin_not_set");
  }
  if (Number(wallet.pin_locked_until || 0) > now) {
    const mins = Math.max(1, Math.ceil((Number(wallet.pin_locked_until) - now) / 60000));
    throw walletErr(423, `Wallet PIN temporarily locked due to repeated failed attempts. Try again in ${mins} min.`, "pin_locked");
  }
  const pin = String(pinRaw || "").trim();
  if (!/^\d{4,6}$/.test(pin)) {
    throw walletErr(400, "Enter your 4 to 6 digit Wallet PIN.", "pin_required");
  }
  const ok = await verifyPinHash(pin, wallet.pin_hash);
  if (!ok) {
    const attempts = Number(wallet.pin_attempts || 0) + 1;
    const lockedUntil = attempts >= 5 ? now + 15 * 60 * 1000 : 0;
    await env.DB.prepare(
      "UPDATE wallets SET pin_attempts=?, pin_locked_until=?, updated_at=? WHERE user_id=?"
    ).bind(attempts, lockedUntil, now, wallet.user_id).run();

    await logSecurityEvent(env, {
      walletUserId: wallet.user_id,
      eventType: lockedUntil ? "pin_lockout" : "pin_failed_attempt",
      severity: lockedUntil ? "high" : "medium",
      details: { attempts, locked_until: lockedUntil },
      request,
    });

    if (lockedUntil) {
      throw walletErr(423, "Too many incorrect PIN attempts. Wallet PIN locked for 15 minutes.", "pin_locked");
    }
    throw walletErr(401, `Incorrect Wallet PIN (${5 - attempts} attempts remaining).`, "pin_invalid");
  }
  if (Number(wallet.pin_attempts || 0) > 0 || Number(wallet.pin_locked_until || 0) > 0) {
    await env.DB.prepare("UPDATE wallets SET pin_attempts=0, pin_locked_until=0, updated_at=? WHERE user_id=?").bind(now, wallet.user_id).run();
  }
}

export async function createWalletOtpChallenge(env, user, actionRaw, sendMailFn) {
  await ensureWalletTables(env);
  const action = cleanWalletText(actionRaw, 40).toLowerCase();
  const allowedActions = ["pin_set", "pin_change", "p2p_send", "withdrawal", "payment_method_add", "payment_request_pay"];
  if (!allowedActions.includes(action)) {
    throw walletErr(400, "Unsupported OTP action.", "invalid_otp_action");
  }

  const now = Date.now();
  const recentRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM wallet_otp_challenges WHERE user_id=? AND created_at>?"
  ).bind(user.id, now - 10 * 60 * 1000).first();
  if (Number((recentRow && recentRow.n) || 0) >= 5) {
    throw walletErr(429, "Too many verification codes requested. Wait a few minutes before retrying.", "otp_rate_limited");
  }

  const digits = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  const code = String(digits).padStart(6, "0");
  const challengeId = "wotp_" + crypto.randomUUID();
  const codeHash = await sha256Hex(`${challengeId}:${code}`);
  const expiresAt = now + 10 * 60 * 1000;
  const email = String(user.email || "").trim();
  const targetMask = maskEmail(email) || maskPhone(user.phone) || "registered contact";

  let delivered = false;
  if (env && typeof env.WALLET_OTP_SENDER === "function") {
    delivered = Boolean(await env.WALLET_OTP_SENDER({ user, action, code, challengeId, expiresAt }));
  } else if (email && typeof sendMailFn === "function" && env.RESEND_API_KEY && env.MAIL_FROM) {
    const labelMap = {
      pin_set: "set your Wallet PIN",
      pin_change: "change your Wallet PIN",
      p2p_send: "authorize a wallet transfer",
      withdrawal: "authorize a wallet withdrawal",
      payment_method_add: "link a payment method",
      payment_request_pay: "authorize a payment request",
    };
    delivered = Boolean(
      await sendMailFn(
        env,
        email,
        "Your Procinity Wallet verification code",
        `Your Procinity Wallet verification code to ${labelMap[action] || "verify an action"} is ${code}. It expires in 10 minutes. Never share this code with anyone.`
      )
    );
  }

  if (!delivered) {
    throw walletErr(
      501,
      "OTP email delivery is not configured on the server yet. Configure RESEND_API_KEY and MAIL_FROM to send verification codes.",
      "otp_delivery_not_configured"
    );
  }

  await env.DB.prepare(
    "INSERT INTO wallet_otp_challenges(id,user_id,action,code_hash,target_mask,attempts,max_attempts,expires_at,created_at) VALUES(?,?,?,?,?,0,5,?,?)"
  ).bind(challengeId, user.id, action, codeHash, targetMask, expiresAt, now).run();

  return {
    ok: true,
    challenge_id: challengeId,
    action,
    target_mask: targetMask,
    expires_at: expiresAt,
    ttl_seconds: 600,
  };
}

export async function verifyAndConsumeWalletOtp(env, userId, actionRaw, challengeIdRaw, codeRaw, consumeNow = true, request = null) {
  await ensureWalletTables(env);
  const action = cleanWalletText(actionRaw, 40).toLowerCase();
  const challengeId = cleanWalletText(challengeIdRaw, 80);
  const code = String(codeRaw || "").trim();
  if (!challengeId || !/^\d{6}$/.test(code)) {
    throw walletErr(400, "Enter the 6-digit OTP verification code.", "otp_required");
  }

  const row = await env.DB.prepare(
    "SELECT * FROM wallet_otp_challenges WHERE id=? AND user_id=?"
  ).bind(challengeId, userId).first();
  if (!row || row.action !== action) {
    throw walletErr(400, "Invalid OTP verification challenge.", "otp_invalid");
  }
  const now = Date.now();
  if (row.consumed_at) {
    throw walletErr(400, "This verification code has already been used.", "otp_consumed");
  }
  if (Number(row.expires_at) <= now) {
    throw walletErr(400, "This verification code has expired. Request a new one.", "otp_expired");
  }
  if (Number(row.attempts || 0) >= Number(row.max_attempts || 5)) {
    throw walletErr(429, "Too many incorrect OTP attempts. Request a new verification code.", "otp_attempts_exceeded");
  }

  const candidateHash = await sha256Hex(`${challengeId}:${code}`);
  if (!constantTimeStrEq(candidateHash, row.code_hash)) {
    const nextAttempts = Number(row.attempts || 0) + 1;
    await env.DB.prepare("UPDATE wallet_otp_challenges SET attempts=? WHERE id=?").bind(nextAttempts, challengeId).run();
    if (nextAttempts >= Number(row.max_attempts || 5)) {
      await logSecurityEvent(env, {
        walletUserId: userId,
        eventType: "otp_brute_force",
        severity: "high",
        details: { action, challenge_id: challengeId, attempts: nextAttempts },
        request,
      });
    }
    throw walletErr(401, "Incorrect OTP verification code.", "otp_invalid");
  }

  if (consumeNow) {
    const consumeRes = await env.DB.prepare("UPDATE wallet_otp_challenges SET verified_at=COALESCE(verified_at,?), consumed_at=? WHERE id=? AND consumed_at IS NULL")
      .bind(now, now, challengeId).run();
    if (!consumeRes || !consumeRes.meta || consumeRes.meta.changes === 0) {
      throw walletErr(400, "This verification code has already been used.", "otp_consumed");
    }
  } else {
    await env.DB.prepare("UPDATE wallet_otp_challenges SET verified_at=COALESCE(verified_at,?) WHERE id=?")
      .bind(now, challengeId).run();
  }

  return { ok: true, challenge_id: challengeId, verified_at: now, consumed: consumeNow };
}

export async function lookupWalletRecipient(env, requesterUserId, rawQuery) {
  await ensureWalletTables(env);
  const query = cleanWalletText(rawQuery, 100);
  if (!query || query.length < 2) {
    throw walletErr(400, "Enter a @username, phone number, or Wallet ID.", "invalid_recipient_query");
  }

  const cleanHandle = query.replace(/^@/, "").toLowerCase();
  const upperWalletId = query.toUpperCase();
  const phoneCandidates = normalizePhoneCandidates(query);

  let userRow = null;
  if (upperWalletId.startsWith("PXW-")) {
    userRow = await env.DB.prepare(
      "SELECT u.id, u.name, u.handle, u.phone, u.avatar, w.wallet_id, w.status AS wallet_status " +
      "FROM wallets w JOIN users u ON u.id=w.user_id WHERE UPPER(w.wallet_id)=? LIMIT 1"
    ).bind(upperWalletId).first();
  }

  if (!userRow && phoneCandidates.length) {
    const allUsersWithPhone = await env.DB.prepare(
      "SELECT id, name, handle, phone, avatar FROM users WHERE phone IS NOT NULL AND trim(phone)<>'' LIMIT 500"
    ).all();
    for (const u of (allUsersWithPhone.results || [])) {
      const uCandidates = normalizePhoneCandidates(u.phone);
      if (uCandidates.some((c) => phoneCandidates.includes(c))) {
        userRow = u;
        break;
      }
    }
  }

  if (!userRow) {
    userRow = await env.DB.prepare(
      "SELECT id, name, handle, phone, avatar FROM users WHERE lower(handle)=? LIMIT 1"
    ).bind(cleanHandle).first();
  }

  if (!userRow) {
    // Allow partial handle/name search returning up to 5 safe matches
    const like = `%${cleanHandle.replace(/[!%_]/g, "!$&")}%`;
    const matchesRes = await env.DB.prepare(
      "SELECT u.id, u.name, u.handle, u.phone, u.avatar, COALESCE(ums.is_banned, 0) AS is_banned " +
      "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
      "WHERE u.id<>? AND COALESCE(ums.is_banned,0)=0 AND (lower(COALESCE(u.handle,'')) LIKE ? ESCAPE '!' OR lower(COALESCE(u.name,'')) LIKE ? ESCAPE '!') " +
      "LIMIT 5"
    ).bind(requesterUserId, like, like).all();

    const list = [];
    for (const row of (matchesRes.results || [])) {
      const w = await ensureUserWallet(env, row.id);
      list.push({
        user_id: row.id,
        wallet_id: w.wallet_id,
        name: row.name || row.handle || "Procinity member",
        handle: row.handle || "",
        avatar: row.avatar && row.avatar.startsWith("/api/images/") ? row.avatar : "",
        masked_phone: maskPhone(row.phone),
        wallet_status: w.status,
        can_receive: w.status === "active",
        is_self: row.id === requesterUserId,
      });
    }
    return { matches: list, recipient: list.length === 1 ? list[0] : null };
  }

  const modRow = await env.DB.prepare(
    "SELECT is_banned FROM user_moderation_status WHERE user_id=?"
  ).bind(userRow.id).first().catch(() => null);
  if (modRow && Number(modRow.is_banned) === 1) {
    throw walletErr(404, "This recipient account is currently unavailable.", "recipient_unavailable");
  }

  const w = await ensureUserWallet(env, userRow.id);
  const rec = {
    user_id: userRow.id,
    wallet_id: userRow.wallet_id || w.wallet_id,
    name: userRow.name || userRow.handle || "Procinity member",
    handle: userRow.handle || "",
    avatar: userRow.avatar && userRow.avatar.startsWith("/api/images/") ? userRow.avatar : "",
    masked_phone: maskPhone(userRow.phone),
    wallet_status: w.status,
    can_receive: w.status === "active" && userRow.id !== requesterUserId,
    is_self: userRow.id === requesterUserId,
  };
  return { matches: [rec], recipient: rec };
}

export function calculateFeeMinor(action, amountMinor, methodId = "") {
  if (action === "p2p_send" || action === "payment_request_pay") {
    // Transparent fee policy: free domestic P2P inside Procinity Wallet
    return 0;
  }
  const spec = getPaymentMethodSpec(methodId);
  if (!spec) {
    throw walletErr(400, "Select a supported payment method.", "invalid_payment_method");
  }
  const pct = Math.round((Number(amountMinor) * Number(spec.feePercent || 0)) / 100);
  return Math.max(0, pct + Number(spec.feeFlatMinor || 0));
}

export async function evaluateTransactionRisk(env, { userId, wallet, txType, amountMinor, recipientUserId = "", request = null }) {
  const now = Date.now();
  const flags = [];
  let score = 0;

  if (wallet.status !== "active") {
    flags.push(`wallet_status_${wallet.status}`);
    score += 100;
  }
  if (recipientUserId && recipientUserId === userId) {
    flags.push("self_transfer_attempt");
    score += 100;
  }
  if (amountMinor > Number(wallet.single_tx_limit_minor || 2000000)) {
    flags.push("exceeds_single_transaction_limit");
    score += 65;
  }

  // Recent 10-minute velocity check
  const velRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM wallet_transactions WHERE sender_user_id=? AND created_at>?"
  ).bind(userId, now - 10 * 60 * 1000).first();
  if (Number((velRow && velRow.n) || 0) >= 5) {
    flags.push("high_tx_velocity_10m");
    score += 45;
  }

  // 24h outbound volume check
  const dayOutRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(total_minor), 0) AS n FROM wallet_transactions WHERE sender_user_id=? AND status IN ('pending','successful') AND type IN ('p2p_send','withdrawal','payment_request') AND created_at>?"
  ).bind(userId, now - 24 * 60 * 60 * 1000).first();
  const projected24h = Number((dayOutRow && dayOutRow.n) || 0) + amountMinor;
  if (txType !== "deposit" && projected24h > Number(wallet.daily_limit_minor || 5000000)) {
    flags.push("exceeds_daily_outbound_limit");
    score += 60;
  }

  // Repeated failed transactions burst
  const failRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM wallet_transactions WHERE (sender_user_id=? OR recipient_user_id=?) AND status='failed' AND created_at>?"
  ).bind(userId, userId, now - 60 * 60 * 1000).first();
  if (Number((failRow && failRow.n) || 0) >= 4) {
    flags.push("recent_failed_burst");
    score += 30;
  }

  const shouldBlock = score >= 60;
  if (score >= 30) {
    await logSecurityEvent(env, {
      walletUserId: userId,
      eventType: shouldBlock ? "transaction_risk_blocked" : "transaction_risk_flagged",
      severity: score >= 80 ? "critical" : (score >= 60 ? "high" : "medium"),
      details: { tx_type: txType, amount_minor: amountMinor, risk_score: score, flags, recipient_user_id: recipientUserId },
      request,
    });
  }

  return { score, flags, shouldBlock };
}

function buildReceiptObject(tx, senderInfo, recipientInfo) {
  return {
    receipt_number: tx.reference,
    transaction_id: tx.id,
    type: tx.type,
    status: tx.status,
    currency: tx.currency,
    amount_minor: tx.amount_minor,
    amount_formatted: formatMoneyMinor(tx.amount_minor, tx.currency),
    fee_minor: tx.fee_minor,
    fee_formatted: formatMoneyMinor(tx.fee_minor, tx.currency),
    total_minor: tx.total_minor,
    total_formatted: formatMoneyMinor(tx.total_minor, tx.currency),
    provider_code: tx.provider_code || "",
    provider_method: tx.provider_method || "",
    provider_ref: tx.provider_ref || "",
    destination_mask: tx.destination_mask || "",
    note: tx.note || "",
    sender: senderInfo || null,
    recipient: recipientInfo || null,
    created_at: tx.created_at,
    completed_at: tx.completed_at || null,
    failure_reason: tx.failure_reason || "",
  };
}

function formatTransactionForUser(tx, viewerUserId) {
  const isIncoming = tx.recipient_user_id === viewerUserId && tx.sender_user_id !== viewerUserId;
  let receipt = {};
  try { receipt = JSON.parse(tx.receipt_json || "{}"); } catch {}
  let riskFlags = [];
  try { riskFlags = JSON.parse(tx.risk_flags_json || "[]"); } catch {}
  return {
    id: tx.id,
    reference: tx.reference,
    idempotency_key: tx.idempotency_key,
    type: tx.type,
    direction: tx.type === "deposit" ? "in" : (tx.type === "withdrawal" ? "out" : (isIncoming ? "in" : "out")),
    status: tx.status,
    amount_minor: Number(tx.amount_minor),
    fee_minor: Number(tx.fee_minor),
    total_minor: Number(tx.total_minor),
    currency: tx.currency,
    amount_formatted: formatMoneyMinor(tx.amount_minor, tx.currency),
    fee_formatted: formatMoneyMinor(tx.fee_minor, tx.currency),
    total_formatted: formatMoneyMinor(tx.total_minor, tx.currency),
    provider_code: tx.provider_code || "",
    provider_method: tx.provider_method || "",
    provider_ref: tx.provider_ref || "",
    destination_mask: tx.destination_mask || "",
    note: tx.note || "",
    failure_reason: tx.failure_reason || "",
    risk_score: Number(tx.risk_score || 0),
    risk_flags: riskFlags,
    sender_user_id: tx.sender_user_id || "",
    recipient_user_id: tx.recipient_user_id || "",
    counterparty_name: isIncoming ? (tx.sender_name || tx.sender_handle || "Procinity member") : (tx.recipient_name || tx.recipient_handle || tx.destination_mask || "Wallet"),
    counterparty_handle: isIncoming ? (tx.sender_handle || "") : (tx.recipient_handle || ""),
    receipt,
    created_at: tx.created_at,
    updated_at: tx.updated_at,
    completed_at: tx.completed_at,
  };
}

export async function getWalletDashboardPayload(env, user) {
  const wallet = await ensureUserWallet(env, user.id);
  const balance = await computeLedgerBalance(env, user.id, wallet.currency);
  const custody = getWalletCustodyStatus(env);

  const txRes = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, ru.name AS recipient_name, ru.handle AS recipient_handle " +
    "FROM wallet_transactions t " +
    "LEFT JOIN users su ON su.id=t.sender_user_id " +
    "LEFT JOIN users ru ON ru.id=t.recipient_user_id " +
    "WHERE t.sender_user_id=? OR t.recipient_user_id=? " +
    "ORDER BY t.created_at DESC LIMIT 30"
  ).bind(user.id, user.id).all();

  const pmRes = await env.DB.prepare(
    "SELECT id, method_type, provider_code, label, masked_account, country, currency, is_default, status, created_at " +
    "FROM wallet_payment_methods WHERE user_id=? AND status='active' ORDER BY is_default DESC, created_at DESC"
  ).bind(user.id).all();

  const reqInRes = await env.DB.prepare(
    "SELECT r.*, u.name AS requester_name, u.handle AS requester_handle, w.wallet_id AS requester_wallet_id " +
    "FROM wallet_payment_requests r " +
    "JOIN users u ON u.id=r.requester_user_id " +
    "LEFT JOIN wallets w ON w.user_id=r.requester_user_id " +
    "WHERE r.payer_user_id=? ORDER BY r.created_at DESC LIMIT 20"
  ).bind(user.id).all();

  const reqOutRes = await env.DB.prepare(
    "SELECT r.*, u.name AS payer_name, u.handle AS payer_handle, w.wallet_id AS payer_wallet_id " +
    "FROM wallet_payment_requests r " +
    "JOIN users u ON u.id=r.payer_user_id " +
    "LEFT JOIN wallets w ON w.user_id=r.payer_user_id " +
    "WHERE r.requester_user_id=? ORDER BY r.created_at DESC LIMIT 20"
  ).bind(user.id).all();

  const transactions = (txRes.results || []).map((t) => formatTransactionForUser(t, user.id));

  return {
    ok: true,
    wallet: {
      wallet_id: wallet.wallet_id,
      user_id: wallet.user_id,
      currency: wallet.currency,
      status: wallet.status,
      freeze_reason: wallet.freeze_reason || "",
      has_pin: Boolean(wallet.pin_hash),
      pin_locked: Number(wallet.pin_locked_until || 0) > Date.now(),
      pin_locked_until: Number(wallet.pin_locked_until || 0),
      kyc_tier: wallet.kyc_tier || "basic",
      daily_limit_minor: Number(wallet.daily_limit_minor || 5000000),
      single_tx_limit_minor: Number(wallet.single_tx_limit_minor || 2000000),
      otp_threshold_minor: Number(wallet.otp_threshold_minor || 100000),
      created_at: wallet.created_at,
    },
    balance,
    custody,
    otp_email_configured: Boolean((env && env.WALLET_OTP_SENDER) || (env && env.RESEND_API_KEY && env.MAIL_FROM)),
    payment_method_catalog: getPaymentMethodCatalog(),
    saved_payment_methods: pmRes.results || [],
    recent_transactions: transactions.slice(0, 5),
    transactions,
    incoming_requests: (reqInRes.results || []).map((r) => ({
      ...r,
      amount_formatted: formatMoneyMinor(r.amount_minor, r.currency),
    })),
    outgoing_requests: (reqOutRes.results || []).map((r) => ({
      ...r,
      amount_formatted: formatMoneyMinor(r.amount_minor, r.currency),
    })),
  };
}

export async function setOrUpdateWalletPin(env, user, { currentPin = "", newPin, challengeId = "", otpCode = "", password = "", checkPasswordFn = null }, request = null) {
  const wallet = await ensureUserWallet(env, user.id);
  const cleanNewPin = validateWalletPinFormat(newPin);
  const now = Date.now();

  if (wallet.pin_hash) {
    // Changing an existing PIN requires current PIN AND OTP verification
    await assertWalletPinValid(env, wallet, currentPin, request);
    await verifyAndConsumeWalletOtp(env, user.id, "pin_change", challengeId, otpCode, true, request);
  } else {
    // Initial PIN creation: require OTP if configured OR account password verification
    const otpAvailable = Boolean((env && env.WALLET_OTP_SENDER) || (env && env.RESEND_API_KEY && env.MAIL_FROM));
    if (challengeId && otpCode) {
      await verifyAndConsumeWalletOtp(env, user.id, "pin_set", challengeId, otpCode, true, request);
    } else if (!otpAvailable && user.pw_hash && typeof checkPasswordFn === "function" && password) {
      const okPw = await checkPasswordFn(String(password), user.pw_hash);
      if (!okPw) throw walletErr(401, "Incorrect account password.", "invalid_password");
    } else if (otpAvailable) {
      throw walletErr(400, "OTP verification is required to set your Wallet PIN.", "otp_required");
    } else {
      throw walletErr(400, "Verify your identity with your account password or configure OTP email delivery to set your PIN.", "verification_required");
    }
  }

  const nextHash = await hashPin(cleanNewPin);
  await env.DB.prepare(
    "UPDATE wallets SET pin_hash=?, pin_attempts=0, pin_locked_until=0, pin_updated_at=?, updated_at=? WHERE user_id=?"
  ).bind(nextHash, now, now, user.id).run();

  await logSecurityEvent(env, {
    walletUserId: user.id,
    eventType: wallet.pin_hash ? "wallet_pin_changed" : "wallet_pin_created",
    severity: "low",
    details: { at: now },
    request,
  });

  return { ok: true, has_pin: true, pin_updated_at: now };
}

export async function linkWalletPaymentMethod(env, user, payload) {
  const wallet = await ensureUserWallet(env, user.id);
  const methodType = String((payload && payload.method_type) || "").trim().toLowerCase();
  const spec = getPaymentMethodSpec(methodType);
  if (!spec) throw walletErr(400, "Select a valid payment method.", "invalid_payment_method");

  const accountNumber = cleanWalletText((payload && payload.account_number) || "", 80);
  const maskedAccount = maskAccountInput(methodType, accountNumber);
  const label = cleanWalletText((payload && payload.label) || spec.label, 60) || spec.label;
  const currency = normalizeCurrency((payload && payload.currency) || spec.currencies[0] || wallet.currency);
  const country = cleanWalletText((payload && payload.country) || spec.region || "UG", 12).toUpperCase();
  const setDefault = Boolean(payload && payload.is_default);

  const countRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM wallet_payment_methods WHERE user_id=? AND status='active'"
  ).bind(user.id).first();
  if (Number((countRow && countRow.n) || 0) >= 10) {
    throw walletErr(400, "Maximum of 10 saved payment methods reached.", "payment_method_limit");
  }

  const custody = getWalletCustodyStatus(env);
  const now = Date.now();
  const id = "wpm_" + crypto.randomUUID();
  const stmts = [];
  if (setDefault) {
    stmts.push(env.DB.prepare("UPDATE wallet_payment_methods SET is_default=0 WHERE user_id=?").bind(user.id));
  }
  stmts.push(
    env.DB.prepare(
      "INSERT INTO wallet_payment_methods(id,user_id,method_type,provider_code,label,masked_account,country,currency,is_default,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,'active',?,?)"
    ).bind(id, user.id, methodType, custody.provider_code || "pending_provider", label, maskedAccount, country, currency, setDefault ? 1 : 0, now, now)
  );
  await env.DB.batch(stmts);

  const created = await env.DB.prepare(
    "SELECT id, method_type, provider_code, label, masked_account, country, currency, is_default, status, created_at FROM wallet_payment_methods WHERE id=?"
  ).bind(id).first();
  return { ok: true, payment_method: created };
}

export async function removeWalletPaymentMethod(env, user, methodId) {
  await ensureWalletTables(env);
  const res = await env.DB.prepare(
    "UPDATE wallet_payment_methods SET status='disabled', updated_at=? WHERE id=? AND user_id=? AND status='active'"
  ).bind(Date.now(), cleanWalletText(methodId, 80), user.id).run();
  if (!res || !res.meta || res.meta.changes === 0) {
    throw walletErr(404, "Payment method not found.", "not_found");
  }
  return { ok: true };
}

export async function buildWalletQuote(env, user, payload) {
  const wallet = await ensureUserWallet(env, user.id);
  const action = String((payload && payload.action) || "").trim().toLowerCase();
  if (!["p2p_send", "deposit", "withdrawal", "payment_request_pay"].includes(action)) {
    throw walletErr(400, "Invalid wallet action.", "invalid_action");
  }
  const currency = normalizeCurrency((payload && payload.currency) || wallet.currency);
  const amountMinor = parseAmountToMinor(payload && payload.amount, currency);
  const methodId = String((payload && payload.method) || "").trim().toLowerCase();
  const feeMinor = calculateFeeMinor(action, amountMinor, methodId);
  const totalMinor = amountMinor + feeMinor;
  const custody = getWalletCustodyStatus(env);
  const balance = await computeLedgerBalance(env, user.id, currency);

  let recipient = null;
  if (action === "p2p_send") {
    const query = cleanWalletText((payload && (payload.recipient || payload.recipient_query || payload.wallet_id)) || "", 100);
    const looked = await lookupWalletRecipient(env, user.id, query);
    recipient = looked.recipient;
    if (!recipient) {
      throw walletErr(404, "No unique registered Procinity recipient matched that username, phone, or Wallet ID.", "recipient_not_found");
    }
    if (recipient.is_self) {
      throw walletErr(400, "You cannot send money to your own wallet.", "self_transfer_blocked");
    }
    if (!recipient.can_receive) {
      throw walletErr(400, "Recipient wallet is currently restricted and cannot receive transfers.", "recipient_restricted");
    }
  }

  let methodSpec = null;
  if (action === "deposit" || action === "withdrawal") {
    methodSpec = getPaymentMethodSpec(methodId);
    if (!methodSpec) throw walletErr(400, "Select a supported payment method.", "invalid_payment_method");
    if (action === "deposit" && !methodSpec.supportsDeposit) {
      throw walletErr(400, `${methodSpec.label} does not support deposits.`, "method_unsupported");
    }
    if (action === "withdrawal" && !methodSpec.supportsWithdrawal) {
      throw walletErr(400, `${methodSpec.label} does not support withdrawals.`, "method_unsupported");
    }
    if (amountMinor < methodSpec.minAmountMinor || amountMinor > methodSpec.maxAmountMinor) {
      throw walletErr(
        400,
        `${methodSpec.label} supports amounts between ${formatMoneyMinor(methodSpec.minAmountMinor, currency)} and ${formatMoneyMinor(methodSpec.maxAmountMinor, currency)}.`,
        "amount_out_of_method_bounds"
      );
    }
  }

  const requiresBalance = action === "p2p_send" || action === "withdrawal" || action === "payment_request_pay";
  const sufficientBalance = !requiresBalance || balance.available_minor >= totalMinor;
  const requiresOtp = action === "withdrawal" || totalMinor >= Number(wallet.otp_threshold_minor || 100000);

  return {
    ok: true,
    action,
    currency,
    amount_minor: amountMinor,
    amount_formatted: formatMoneyMinor(amountMinor, currency),
    fee_minor: feeMinor,
    fee_formatted: formatMoneyMinor(feeMinor, currency),
    total_minor: totalMinor,
    total_formatted: formatMoneyMinor(totalMinor, currency),
    recipient,
    method: methodSpec,
    sufficient_balance: sufficientBalance,
    available_minor: balance.available_minor,
    available_formatted: balance.available_formatted,
    requires_pin: action !== "deposit",
    requires_otp: requiresOtp,
    wallet_status: wallet.status,
    custody,
  };
}

export async function createPaymentRequest(env, user, payload) {
  const wallet = await ensureUserWallet(env, user.id);
  if (wallet.status !== "active") {
    throw walletErr(403, "Your wallet is currently frozen or restricted.", "wallet_frozen");
  }
  const currency = normalizeCurrency((payload && payload.currency) || wallet.currency);
  const amountMinor = parseAmountToMinor(payload && payload.amount, currency);
  const payerQuery = cleanWalletText((payload && (payload.payer || payload.recipient || payload.target)) || "", 100);
  const note = cleanWalletText((payload && payload.note) || "", 180);

  const looked = await lookupWalletRecipient(env, user.id, payerQuery);
  if (!looked.recipient) {
    throw walletErr(404, "Registered user not found for that username, phone number, or Wallet ID.", "recipient_not_found");
  }
  if (looked.recipient.is_self) {
    throw walletErr(400, "You cannot request money from yourself.", "self_request_blocked");
  }

  const now = Date.now();
  const id = "wreq_" + crypto.randomUUID();
  const ref = generateReference("REQ");
  const expiresAt = now + 7 * 86400000;

  await env.DB.prepare(
    "INSERT INTO wallet_payment_requests(id,reference,requester_user_id,payer_user_id,amount_minor,currency,note,status,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,?,'pending',?,?,?)"
  ).bind(id, ref, user.id, looked.recipient.user_id, amountMinor, currency, note, now, now, expiresAt).run();

  return {
    ok: true,
    request: {
      id,
      reference: ref,
      requester_user_id: user.id,
      payer_user_id: looked.recipient.user_id,
      payer_name: looked.recipient.name,
      payer_handle: looked.recipient.handle,
      payer_wallet_id: looked.recipient.wallet_id,
      amount_minor: amountMinor,
      amount_formatted: formatMoneyMinor(amountMinor, currency),
      currency,
      note,
      status: "pending",
      created_at: now,
      expires_at: expiresAt,
    },
  };
}

export async function respondToPaymentRequest(env, user, requestId, actionRaw) {
  await ensureWalletTables(env);
  const action = String(actionRaw || "").trim().toLowerCase();
  if (!["decline", "cancel"].includes(action)) {
    throw walletErr(400, "Specify decline or cancel.", "invalid_action");
  }
  const reqRow = await env.DB.prepare("SELECT * FROM wallet_payment_requests WHERE id=?").bind(cleanWalletText(requestId, 80)).first();
  if (!reqRow) throw walletErr(404, "Payment request not found.", "not_found");
  if (reqRow.status !== "pending") {
    throw walletErr(409, "This payment request is no longer pending.", "request_not_pending");
  }
  if (action === "decline" && reqRow.payer_user_id !== user.id) {
    throw walletErr(403, "Only the requested payer can decline this request.", "forbidden");
  }
  if (action === "cancel" && reqRow.requester_user_id !== user.id) {
    throw walletErr(403, "Only the requester can cancel this request.", "forbidden");
  }
  const nextStatus = action === "decline" ? "declined" : "cancelled";
  await env.DB.prepare("UPDATE wallet_payment_requests SET status=?, updated_at=? WHERE id=? AND status='pending'")
    .bind(nextStatus, Date.now(), reqRow.id).run();
  return { ok: true, id: reqRow.id, status: nextStatus };
}

function assertIdempotencyKey(raw) {
  const key = cleanWalletText(raw, 128);
  if (!key || key.length < 8 || !/^[a-zA-Z0-9._:-]{8,128}$/.test(key)) {
    throw walletErr(400, "A valid unique idempotency_key is required to prevent duplicate transactions.", "invalid_idempotency_key");
  }
  return key;
}

export async function executeP2PTransfer(env, user, payload, request = null) {
  const wallet = await ensureUserWallet(env, user.id);
  const idempotencyKey = assertIdempotencyKey(payload && payload.idempotency_key);
  const currency = normalizeCurrency((payload && payload.currency) || wallet.currency);
  const amountMinor = parseAmountToMinor(payload && payload.amount, currency);
  const recipientQuery = cleanWalletText((payload && (payload.recipient || payload.recipient_query || payload.wallet_id)) || "", 100);
  const note = cleanWalletText((payload && payload.note) || "", 180);
  const paymentRequestId = cleanWalletText((payload && payload.payment_request_id) || "", 80);

  // Check duplicate / replay before charging
  const existingTx = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, ru.name AS recipient_name, ru.handle AS recipient_handle " +
    "FROM wallet_transactions t LEFT JOIN users su ON su.id=t.sender_user_id LEFT JOIN users ru ON ru.id=t.recipient_user_id " +
    "WHERE t.idempotency_key=?"
  ).bind(idempotencyKey).first();

  if (existingTx) {
    if (existingTx.sender_user_id !== user.id || existingTx.type !== "p2p_send" || Number(existingTx.amount_minor) !== amountMinor) {
      throw walletErr(409, "Idempotency key has already been used with different transfer details.", "idempotency_conflict");
    }
    return {
      ok: true,
      idempotent_replay: true,
      transaction: formatTransactionForUser(existingTx, user.id),
    };
  }

  if (wallet.status !== "active") {
    await logSecurityEvent(env, {
      walletUserId: user.id,
      eventType: "frozen_wallet_transfer_attempt",
      severity: "high",
      details: { wallet_status: wallet.status, amount_minor: amountMinor },
      request,
    });
    throw walletErr(403, `Your wallet is ${wallet.status}${wallet.freeze_reason ? `: ${wallet.freeze_reason}` : "."}`, "wallet_frozen");
  }

  const looked = await lookupWalletRecipient(env, user.id, recipientQuery);
  if (!looked.recipient) {
    throw walletErr(404, "Recipient not found for that username, phone number, or Wallet ID.", "recipient_not_found");
  }
  const recipient = looked.recipient;
  if (recipient.is_self || recipient.user_id === user.id) {
    await logSecurityEvent(env, {
      walletUserId: user.id,
      eventType: "self_transfer_blocked",
      severity: "medium",
      details: { amount_minor: amountMinor },
      request,
    });
    throw walletErr(400, "You cannot send money to your own wallet.", "self_transfer_blocked");
  }
  if (!recipient.can_receive) {
    throw walletErr(400, "Recipient wallet cannot currently receive transfers.", "recipient_restricted");
  }

  const feeMinor = calculateFeeMinor("p2p_send", amountMinor);
  const totalMinor = amountMinor + feeMinor;

  // Enforce custody & regulatory lock BEFORE moving or fabricating funds
  const custody = getWalletCustodyStatus(env);
  if (!custody.live_custody_enabled) {
    throw walletErr(503, custody.notice, "custody_disabled", { custody });
  }

  // Authorize PIN & OTP (if above threshold)
  await assertWalletPinValid(env, wallet, payload && payload.pin, request);
  const requiresOtp = totalMinor >= Number(wallet.otp_threshold_minor || 100000);
  if (requiresOtp) {
    await verifyAndConsumeWalletOtp(env, user.id, "p2p_send", payload && payload.challenge_id, payload && payload.otp_code, true, request);
  }

  // Fraud & limits check
  const risk = await evaluateTransactionRisk(env, {
    userId: user.id,
    wallet,
    txType: "p2p_send",
    amountMinor: totalMinor,
    recipientUserId: recipient.user_id,
    request,
  });
  if (risk.shouldBlock) {
    throw walletErr(403, "Transfer blocked by security and limit controls. Check your limits or contact support.", "risk_blocked", { risk });
  }

  // Server-side balance check (NEVER trust client balances)
  const senderBal = await computeLedgerBalance(env, user.id, currency);
  if (senderBal.available_minor < totalMinor) {
    throw walletErr(
      400,
      `Insufficient wallet balance. Available: ${senderBal.available_formatted}, Required: ${formatMoneyMinor(totalMinor, currency)}.`,
      "insufficient_balance"
    );
  }

  const recipientBal = await computeLedgerBalance(env, recipient.user_id, currency);
  const now = Date.now();
  const txId = "wtx_" + crypto.randomUUID();
  const reference = generateReference("PXW");
  const senderNextBal = senderBal.available_minor - totalMinor;
  const recipientNextBal = recipientBal.available_minor + amountMinor;

  const receipt = buildReceiptObject(
    {
      id: txId,
      reference,
      type: "p2p_send",
      status: "successful",
      currency,
      amount_minor: amountMinor,
      fee_minor: feeMinor,
      total_minor: totalMinor,
      provider_code: custody.provider_code,
      provider_method: "procinity_wallet_p2p",
      destination_mask: recipient.wallet_id,
      note,
      created_at: now,
      completed_at: now,
    },
    { user_id: user.id, wallet_id: wallet.wallet_id, name: user.name || "", handle: user.handle || "" },
    { user_id: recipient.user_id, wallet_id: recipient.wallet_id, name: recipient.name || "", handle: recipient.handle || "" }
  );

  const stmts = [
    env.DB.prepare(
      "INSERT INTO wallet_transactions(id,reference,idempotency_key,type,status,sender_user_id,recipient_user_id,recipient_query,amount_minor,fee_minor,total_minor,currency,provider_code,provider_method,destination_mask,note,risk_score,risk_flags_json,receipt_json,created_at,updated_at,completed_at) " +
      "VALUES(?,?,?,'p2p_send','successful',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      txId, reference, idempotencyKey, user.id, recipient.user_id, recipientQuery,
      amountMinor, feeMinor, totalMinor, currency, custody.provider_code, "procinity_wallet_p2p",
      recipient.wallet_id, note, risk.score, JSON.stringify(risk.flags), JSON.stringify(receipt),
      now, now, now
    ),
    env.DB.prepare(
      "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'debit',?,?,?,?,?)"
    ).bind("wle_" + crypto.randomUUID(), txId, user.id, totalMinor, currency, senderNextBal, `Transfer to ${recipient.wallet_id}`, now),
    env.DB.prepare(
      "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'credit',?,?,?,?,?)"
    ).bind("wle_" + crypto.randomUUID(), txId, recipient.user_id, amountMinor, currency, recipientNextBal, `Transfer from ${wallet.wallet_id}`, now),
  ];

  if (paymentRequestId) {
    stmts.push(
      env.DB.prepare("UPDATE wallet_payment_requests SET status='accepted', transaction_id=?, updated_at=? WHERE id=? AND payer_user_id=? AND status='pending'")
        .bind(txId, now, paymentRequestId, user.id)
    );
  }

  try {
    await env.DB.batch(stmts);
  } catch (err) {
    if (String((err && err.message) || "").includes("UNIQUE")) {
      const replay = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE idempotency_key=?").bind(idempotencyKey).first();
      if (replay) return { ok: true, idempotent_replay: true, transaction: formatTransactionForUser(replay, user.id) };
    }
    throw err;
  }

  const savedTx = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, ru.name AS recipient_name, ru.handle AS recipient_handle " +
    "FROM wallet_transactions t LEFT JOIN users su ON su.id=t.sender_user_id LEFT JOIN users ru ON ru.id=t.recipient_user_id WHERE t.id=?"
  ).bind(txId).first();

  return {
    ok: true,
    idempotent_replay: false,
    transaction: formatTransactionForUser(savedTx, user.id),
    balance: await computeLedgerBalance(env, user.id, currency),
  };
}

export async function initiateWalletDeposit(env, user, payload, request = null) {
  const wallet = await ensureUserWallet(env, user.id);
  const idempotencyKey = assertIdempotencyKey(payload && payload.idempotency_key);
  const methodId = String((payload && payload.method) || "").trim().toLowerCase();
  const spec = getPaymentMethodSpec(methodId);
  if (!spec || !spec.supportsDeposit) {
    throw walletErr(400, "Select a supported payment method for adding money.", "invalid_payment_method");
  }
  const currency = normalizeCurrency((payload && payload.currency) || spec.currencies[0] || wallet.currency);
  const amountMinor = parseAmountToMinor(payload && payload.amount, currency);
  if (amountMinor < spec.minAmountMinor || amountMinor > spec.maxAmountMinor) {
    throw walletErr(400, `${spec.label} deposits must be between ${formatMoneyMinor(spec.minAmountMinor, currency)} and ${formatMoneyMinor(spec.maxAmountMinor, currency)}.`, "amount_out_of_method_bounds");
  }

  const existing = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE idempotency_key=?").bind(idempotencyKey).first();
  if (existing) {
    if (existing.recipient_user_id !== user.id || existing.type !== "deposit" || Number(existing.amount_minor) !== amountMinor) {
      throw walletErr(409, "Idempotency key has already been used with different deposit details.", "idempotency_conflict");
    }
    return { ok: true, idempotent_replay: true, transaction: formatTransactionForUser(existing, user.id) };
  }

  if (wallet.status !== "active") {
    throw walletErr(403, `Your wallet is ${wallet.status} and cannot accept deposits right now.`, "wallet_frozen");
  }

  const custody = getWalletCustodyStatus(env);
  if (!custody.live_custody_enabled) {
    throw walletErr(503, custody.notice, "custody_disabled", { custody });
  }

  const destinationMask = maskAccountInput(methodId, (payload && payload.account_number) || spec.label);
  const feeMinor = calculateFeeMinor("deposit", amountMinor, methodId);
  const totalMinor = amountMinor + feeMinor;

  const risk = await evaluateTransactionRisk(env, { userId: user.id, wallet, txType: "deposit", amountMinor, request });
  if (risk.shouldBlock) {
    throw walletErr(403, "Deposit blocked by security review.", "risk_blocked");
  }

  const provider = getWalletProvider(env);
  const reference = generateReference("DEP");
  const txId = "wtx_" + crypto.randomUUID();
  const providerResp = await provider.initiateCollection({
    reference,
    idempotencyKey,
    amountMinor: totalMinor,
    currency,
    method: methodId,
    destinationMask,
    userId: user.id,
    userEmail: user.email || "",
  });

  if (!providerResp || !providerResp.ok) {
    throw walletErr(502, (providerResp && providerResp.error) || "Payment provider could not initialize deposit.", (providerResp && providerResp.code) || "provider_error");
  }

  const now = Date.now();
  const receipt = buildReceiptObject(
    {
      id: txId,
      reference,
      type: "deposit",
      status: "pending",
      currency,
      amount_minor: amountMinor,
      fee_minor: feeMinor,
      total_minor: totalMinor,
      provider_code: provider.code,
      provider_method: methodId,
      provider_ref: providerResp.providerRef || "",
      destination_mask: destinationMask,
      note: `Add money via ${spec.label}`,
      created_at: now,
    },
    null,
    { user_id: user.id, wallet_id: wallet.wallet_id, name: user.name || "", handle: user.handle || "" }
  );

  await env.DB.prepare(
    "INSERT INTO wallet_transactions(id,reference,idempotency_key,type,status,sender_user_id,recipient_user_id,amount_minor,fee_minor,total_minor,currency,provider_code,provider_method,provider_ref,destination_mask,note,risk_score,risk_flags_json,receipt_json,created_at,updated_at) " +
    "VALUES(?,?,?,'deposit','pending','',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    txId, reference, idempotencyKey, user.id, amountMinor, feeMinor, totalMinor,
    currency, provider.code, methodId, String(providerResp.providerRef || ""),
    destinationMask, `Add money via ${spec.label}`, risk.score, JSON.stringify(risk.flags),
    JSON.stringify(receipt), now, now
  ).run();

  const saved = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE id=?").bind(txId).first();
  return {
    ok: true,
    idempotent_replay: false,
    checkout_url: providerResp.checkoutUrl || "",
    transaction: formatTransactionForUser(saved, user.id),
  };
}

export async function initiateWalletWithdrawal(env, user, payload, request = null) {
  const wallet = await ensureUserWallet(env, user.id);
  const idempotencyKey = assertIdempotencyKey(payload && payload.idempotency_key);
  const methodId = String((payload && payload.method) || "").trim().toLowerCase();
  const spec = getPaymentMethodSpec(methodId);
  if (!spec || !spec.supportsWithdrawal) {
    throw walletErr(400, "Select a supported withdrawal method.", "invalid_payment_method");
  }
  const currency = normalizeCurrency((payload && payload.currency) || spec.currencies[0] || wallet.currency);
  const amountMinor = parseAmountToMinor(payload && payload.amount, currency);
  if (amountMinor < spec.minAmountMinor || amountMinor > spec.maxAmountMinor) {
    throw walletErr(400, `${spec.label} withdrawals must be between ${formatMoneyMinor(spec.minAmountMinor, currency)} and ${formatMoneyMinor(spec.maxAmountMinor, currency)}.`, "amount_out_of_method_bounds");
  }

  const existing = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE idempotency_key=?").bind(idempotencyKey).first();
  if (existing) {
    if (existing.sender_user_id !== user.id || existing.type !== "withdrawal" || Number(existing.amount_minor) !== amountMinor) {
      throw walletErr(409, "Idempotency key has already been used with different withdrawal details.", "idempotency_conflict");
    }
    return { ok: true, idempotent_replay: true, transaction: formatTransactionForUser(existing, user.id) };
  }

  if (wallet.status !== "active") {
    throw walletErr(403, `Your wallet is ${wallet.status}${wallet.freeze_reason ? `: ${wallet.freeze_reason}` : "."}`, "wallet_frozen");
  }

  const destinationMask = maskAccountInput(methodId, (payload && payload.account_number) || "");
  const feeMinor = calculateFeeMinor("withdrawal", amountMinor, methodId);
  const totalMinor = amountMinor + feeMinor;

  const custody = getWalletCustodyStatus(env);
  if (!custody.live_custody_enabled) {
    throw walletErr(503, custody.notice, "custody_disabled", { custody });
  }

  // Withdrawals ALWAYS require Wallet PIN + OTP verification
  await assertWalletPinValid(env, wallet, payload && payload.pin, request);
  await verifyAndConsumeWalletOtp(env, user.id, "withdrawal", payload && payload.challenge_id, payload && payload.otp_code, true, request);

  const risk = await evaluateTransactionRisk(env, { userId: user.id, wallet, txType: "withdrawal", amountMinor: totalMinor, request });
  if (risk.shouldBlock) {
    throw walletErr(403, "Withdrawal blocked by security and limit controls.", "risk_blocked", { risk });
  }

  const bal = await computeLedgerBalance(env, user.id, currency);
  if (bal.available_minor < totalMinor) {
    throw walletErr(400, `Insufficient balance. Available: ${bal.available_formatted}, Total with fee: ${formatMoneyMinor(totalMinor, currency)}.`, "insufficient_balance");
  }

  const now = Date.now();
  const txId = "wtx_" + crypto.randomUUID();
  const reference = generateReference("WDR");
  const nextBal = bal.available_minor - totalMinor;
  const provider = getWalletProvider(env);

  const receipt = buildReceiptObject(
    {
      id: txId,
      reference,
      type: "withdrawal",
      status: "pending",
      currency,
      amount_minor: amountMinor,
      fee_minor: feeMinor,
      total_minor: totalMinor,
      provider_code: provider.code,
      provider_method: methodId,
      destination_mask: destinationMask,
      note: `Withdraw to ${spec.label} (${destinationMask})`,
      created_at: now,
    },
    { user_id: user.id, wallet_id: wallet.wallet_id, name: user.name || "", handle: user.handle || "" },
    null
  );

  // Place atomic hold debit in ledger and create pending withdrawal for payout / admin review
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO wallet_transactions(id,reference,idempotency_key,type,status,sender_user_id,recipient_user_id,amount_minor,fee_minor,total_minor,currency,provider_code,provider_method,destination_mask,note,risk_score,risk_flags_json,receipt_json,admin_review_status,created_at,updated_at) " +
      "VALUES(?,?,?,'withdrawal','pending',?,'',?,?,?,?,?,?,?,?,?,?,?,'pending_review',?,?)"
    ).bind(
      txId, reference, idempotencyKey, user.id, amountMinor, feeMinor, totalMinor, currency,
      provider.code, methodId, destinationMask, `Withdraw to ${spec.label} (${destinationMask})`,
      risk.score, JSON.stringify(risk.flags), JSON.stringify(receipt), now, now
    ),
    env.DB.prepare(
      "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'debit',?,?,?,?,?)"
    ).bind("wle_" + crypto.randomUUID(), txId, user.id, totalMinor, currency, nextBal, `Withdrawal hold (${reference})`, now),
  ]);

  const saved = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE id=?").bind(txId).first();
  return {
    ok: true,
    idempotent_replay: false,
    transaction: formatTransactionForUser(saved, user.id),
    balance: await computeLedgerBalance(env, user.id, currency),
  };
}

export async function listUserTransactions(env, user, { status = "all", limit = 50 } = {}) {
  await ensureUserWallet(env, user.id);
  const cleanStatus = ["pending", "successful", "failed", "reversed"].includes(String(status || "").toLowerCase())
    ? String(status).toLowerCase()
    : "";
  const lim = Math.max(1, Math.min(100, Number(limit) || 50));
  const whereExtra = cleanStatus ? " AND t.status=?" : "";
  const binds = cleanStatus ? [user.id, user.id, cleanStatus, lim] : [user.id, user.id, lim];
  const res = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, ru.name AS recipient_name, ru.handle AS recipient_handle " +
    "FROM wallet_transactions t " +
    "LEFT JOIN users su ON su.id=t.sender_user_id " +
    "LEFT JOIN users ru ON ru.id=t.recipient_user_id " +
    "WHERE (t.sender_user_id=? OR t.recipient_user_id=?)" + whereExtra +
    " ORDER BY t.created_at DESC LIMIT ?"
  ).bind(...binds).all();

  return {
    ok: true,
    transactions: (res.results || []).map((t) => formatTransactionForUser(t, user.id)),
  };
}

export async function getTransactionReceipt(env, user, txId) {
  await ensureWalletTables(env);
  const row = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, ru.name AS recipient_name, ru.handle AS recipient_handle " +
    "FROM wallet_transactions t " +
    "LEFT JOIN users su ON su.id=t.sender_user_id " +
    "LEFT JOIN users ru ON ru.id=t.recipient_user_id " +
    "WHERE t.id=? OR t.reference=?"
  ).bind(cleanWalletText(txId, 80), cleanWalletText(txId, 80)).first();
  if (!row) throw walletErr(404, "Transaction not found.", "not_found");
  if (!user.is_admin && row.sender_user_id !== user.id && row.recipient_user_id !== user.id) {
    throw walletErr(403, "Access denied to this transaction receipt.", "forbidden");
  }
  const formatted = formatTransactionForUser(row, user.id);
  return { ok: true, transaction: formatted, receipt: formatted.receipt };
}

export async function processProviderWebhook(env, providerCodeRaw, requestHeaders, rawBody, request = null) {
  await ensureWalletTables(env);
  const providerCode = cleanWalletText(providerCodeRaw, 40).toLowerCase();
  const validSig = await verifyProviderWebhookSignature(env, providerCode, requestHeaders, rawBody);
  const payloadHash = await sha256Hex(String(rawBody || ""));
  const now = Date.now();

  if (!validSig) {
    await logSecurityEvent(env, {
      eventType: "webhook_invalid_signature",
      severity: "critical",
      details: { provider_code: providerCode, payload_hash: payloadHash },
      request,
    });
    throw walletErr(401, "Invalid webhook signature.", "invalid_webhook_signature");
  }

  let evt = null;
  try {
    evt = JSON.parse(String(rawBody || "{}"));
  } catch {
    throw walletErr(400, "Malformed JSON webhook payload.", "invalid_webhook_payload");
  }

  const eventId = cleanWalletText(evt.event_id || evt.id || `${providerCode}:${payloadHash.slice(0, 24)}`, 120);
  const eventType = cleanWalletText(evt.event_type || evt.event || "payment.update", 60);

  const dup = await env.DB.prepare("SELECT event_id, status FROM wallet_webhook_events WHERE event_id=?").bind(eventId).first();
  if (dup) {
    return { ok: true, duplicate: true, event_id: eventId, status: dup.status };
  }

  const reference = cleanWalletText(evt.reference || evt.tx_ref || "", 80);
  const providerRef = cleanWalletText(evt.provider_ref || evt.flw_ref || "", 80);
  const nextStatusRaw = cleanWalletText(evt.status || "", 30).toLowerCase();

  let tx = null;
  if (reference) {
    tx = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE reference=?").bind(reference).first();
  }
  if (!tx && providerRef) {
    tx = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE provider_ref=?").bind(providerRef).first();
  }

  if (!tx) {
    await env.DB.prepare(
      "INSERT INTO wallet_webhook_events(event_id,provider_code,event_type,signature_valid,payload_hash,status,detail,processed_at,created_at) VALUES(?,?,?,1,?,'ignored','Transaction reference not found',?,?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now, now).run();
    return { ok: true, event_id: eventId, matched: false };
  }

  // Strict provider/amount/currency match guard
  const evtAmountMinor = evt.amount_minor !== undefined ? Number(evt.amount_minor) : null;
  const evtCurrency = evt.currency ? normalizeCurrency(evt.currency) : tx.currency;
  if ((evtAmountMinor !== null && evtAmountMinor !== Number(tx.total_minor) && evtAmountMinor !== Number(tx.amount_minor)) || evtCurrency !== tx.currency) {
    await logSecurityEvent(env, {
      walletUserId: tx.recipient_user_id || tx.sender_user_id,
      transactionId: tx.id,
      eventType: "webhook_amount_currency_mismatch",
      severity: "critical",
      details: { event_amount: evtAmountMinor, expected_amount: tx.amount_minor, event_currency: evtCurrency, expected_currency: tx.currency },
      request,
    });
    await env.DB.prepare(
      "INSERT INTO wallet_webhook_events(event_id,provider_code,event_type,signature_valid,payload_hash,status,detail,processed_at,created_at) VALUES(?,?,?,1,?,'rejected','Amount or currency mismatch',?,?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now, now).run();
    throw walletErr(400, "Webhook amount or currency mismatch.", "webhook_mismatch");
  }

  const normalizedOutcome =
    ["successful", "success", "completed", "settled", "paid"].includes(nextStatusRaw) ? "successful"
    : ["reversed", "refunded", "chargeback"].includes(nextStatusRaw) ? "reversed"
    : ["failed", "error", "cancelled", "declined"].includes(nextStatusRaw) ? "failed"
    : "";

  if (!normalizedOutcome) {
    await env.DB.prepare(
      "INSERT INTO wallet_webhook_events(event_id,provider_code,event_type,signature_valid,payload_hash,status,detail,processed_at,created_at) VALUES(?,?,?,1,?,'ignored',?,?,?)"
    ).bind(eventId, providerCode, eventType, payloadHash, `Non-terminal status: ${nextStatusRaw}`, now, now).run();
    return { ok: true, event_id: eventId, transaction_id: tx.id, status: tx.status };
  }

  const stmts = [
    env.DB.prepare(
      "INSERT INTO wallet_webhook_events(event_id,provider_code,event_type,signature_valid,payload_hash,status,detail,processed_at,created_at) VALUES(?,?,?,1,?,'processed',?,?,?)"
    ).bind(eventId, providerCode, eventType, payloadHash, `Transitioned to ${normalizedOutcome}`, now, now),
  ];

  if (tx.status === "pending") {
    let existingReceipt = {};
    try { existingReceipt = JSON.parse(tx.receipt_json || "{}"); } catch {}
    existingReceipt.status = normalizedOutcome;
    existingReceipt.provider_ref = providerRef || tx.provider_ref || "";
    existingReceipt.completed_at = now;
    if (normalizedOutcome === "failed" || normalizedOutcome === "reversed") {
      existingReceipt.failure_reason = cleanWalletText(evt.failure_reason || `Provider reported ${normalizedOutcome}`, 160);
    }

    stmts.push(
      env.DB.prepare(
        "UPDATE wallet_transactions SET status=?, provider_ref=CASE WHEN ?<>'' THEN ? ELSE provider_ref END, failure_reason=?, receipt_json=?, updated_at=?, completed_at=? WHERE id=? AND status='pending'"
      ).bind(
        normalizedOutcome,
        providerRef,
        providerRef,
        existingReceipt.failure_reason || "",
        JSON.stringify(existingReceipt),
        now,
        now,
        tx.id
      )
    );

    if (tx.type === "deposit" && normalizedOutcome === "successful") {
      const bal = await computeLedgerBalance(env, tx.recipient_user_id, tx.currency);
      stmts.push(
        env.DB.prepare(
          "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'credit',?,?,?,?,?)"
        ).bind(`wle_dep_${tx.id}`, tx.id, tx.recipient_user_id, Number(tx.amount_minor), tx.currency, bal.available_minor + Number(tx.amount_minor), `Deposit settled (${tx.reference})`, now)
      );
    } else if (tx.type === "withdrawal" && (normalizedOutcome === "failed" || normalizedOutcome === "reversed")) {
      const bal = await computeLedgerBalance(env, tx.sender_user_id, tx.currency);
      stmts.push(
        env.DB.prepare(
          "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'credit',?,?,?,?,?)"
        ).bind(`wle_wrev_${tx.id}`, tx.id, tx.sender_user_id, Number(tx.total_minor), tx.currency, bal.available_minor + Number(tx.total_minor), `Withdrawal ${normalizedOutcome} refund (${tx.reference})`, now)
      );
    }
  }

  await env.DB.batch(stmts);
  return { ok: true, event_id: eventId, transaction_id: tx.id, status: normalizedOutcome };
}

// ---------------- ADMIN WALLET MANAGEMENT ----------------

async function writeAdminAudit(env, adminUserId, { targetUserId = "", transactionId = "", action, reason = "", details = {} }) {
  const id = "waud_" + crypto.randomUUID();
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO wallet_admin_audit_log(id,admin_user_id,target_user_id,transaction_id,action,reason,details_json,created_at) VALUES(?,?,?,?,?,?,?,?)"
  ).bind(id, adminUserId, String(targetUserId || ""), String(transactionId || ""), String(action), cleanWalletText(reason, 220), JSON.stringify(details || {}), now).run();
  return id;
}

export async function adminGetWalletOverview(env) {
  await ensureWalletTables(env);
  const custody = getWalletCustodyStatus(env);

  const accStats = await env.DB.prepare(
    "SELECT COUNT(*) AS total_wallets, " +
      "SUM(CASE WHEN status='frozen' THEN 1 ELSE 0 END) AS frozen_wallets, " +
      "SUM(CASE WHEN status='restricted' THEN 1 ELSE 0 END) AS restricted_wallets, " +
      "SUM(CASE WHEN pin_hash<>'' THEN 1 ELSE 0 END) AS pin_enabled_wallets " +
    "FROM wallets"
  ).first();

  const txStats = await env.DB.prepare(
    "SELECT COUNT(*) AS total_transactions, " +
      "COALESCE(SUM(CASE WHEN status='successful' THEN amount_minor ELSE 0 END), 0) AS successful_volume_minor, " +
      "COALESCE(SUM(CASE WHEN status='successful' THEN fee_minor ELSE 0 END), 0) AS total_fees_minor, " +
      "SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending_count, " +
      "SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed_count, " +
      "SUM(CASE WHEN status='reversed' THEN 1 ELSE 0 END) AS reversed_count, " +
      "SUM(CASE WHEN type='withdrawal' AND status='pending' THEN 1 ELSE 0 END) AS pending_withdrawals_count, " +
      "COALESCE(SUM(CASE WHEN type='withdrawal' AND status='pending' THEN amount_minor ELSE 0 END), 0) AS pending_withdrawals_minor " +
    "FROM wallet_transactions"
  ).first();

  const secStats = await env.DB.prepare(
    "SELECT COUNT(*) AS total_alerts, SUM(CASE WHEN resolved=0 THEN 1 ELSE 0 END) AS open_alerts FROM wallet_security_events"
  ).first();

  const volMinor = Number((txStats && txStats.successful_volume_minor) || 0);
  const pendWithdrawMinor = Number((txStats && txStats.pending_withdrawals_minor) || 0);

  return {
    ok: true,
    custody,
    metrics: {
      total_wallets: Number((accStats && accStats.total_wallets) || 0),
      frozen_wallets: Number((accStats && accStats.frozen_wallets) || 0),
      restricted_wallets: Number((accStats && accStats.restricted_wallets) || 0),
      pin_enabled_wallets: Number((accStats && accStats.pin_enabled_wallets) || 0),
      total_transactions: Number((txStats && txStats.total_transactions) || 0),
      successful_volume_minor: volMinor,
      successful_volume_formatted: formatMoneyMinor(volMinor, "UGX"),
      total_fees_minor: Number((txStats && txStats.total_fees_minor) || 0),
      pending_count: Number((txStats && txStats.pending_count) || 0),
      failed_count: Number((txStats && txStats.failed_count) || 0),
      reversed_count: Number((txStats && txStats.reversed_count) || 0),
      pending_withdrawals_count: Number((txStats && txStats.pending_withdrawals_count) || 0),
      pending_withdrawals_minor: pendWithdrawMinor,
      pending_withdrawals_formatted: formatMoneyMinor(pendWithdrawMinor, "UGX"),
      open_security_alerts: Number((secStats && secStats.open_alerts) || 0),
      total_security_alerts: Number((secStats && secStats.total_alerts) || 0),
    },
  };
}

export async function adminListWalletAccounts(env, { q = "", status = "all" } = {}) {
  await ensureWalletTables(env);
  const where = [];
  const binds = [];
  if (["active", "frozen", "restricted"].includes(status)) {
    where.push("w.status=?");
    binds.push(status);
  }
  const search = cleanWalletText(q, 80);
  if (search) {
    const like = `%${search.replace(/[!%_]/g, "!$&")}%`;
    where.push("(UPPER(w.wallet_id) LIKE UPPER(?) ESCAPE '!' OR LOWER(COALESCE(u.name,'')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(u.handle,'')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(u.email,'')) LIKE LOWER(?) ESCAPE '!')");
    binds.push(like, like, like, like);
  }
  const sql =
    "SELECT w.user_id, w.wallet_id, w.currency, w.status, w.freeze_reason, w.frozen_at, w.kyc_tier, " +
      "CASE WHEN w.pin_hash<>'' THEN 1 ELSE 0 END AS has_pin, w.created_at, w.updated_at, " +
      "u.name, u.handle, u.email, u.is_admin, " +
      "COALESCE((SELECT SUM(CASE WHEN entry_type='credit' THEN amount_minor ELSE -amount_minor END) FROM wallet_ledger_entries l WHERE l.wallet_user_id=w.user_id), 0) AS balance_minor, " +
      "(SELECT COUNT(*) FROM wallet_transactions t WHERE t.sender_user_id=w.user_id OR t.recipient_user_id=w.user_id) AS tx_count " +
    "FROM wallets w JOIN users u ON u.id=w.user_id " +
    (where.length ? "WHERE " + where.join(" AND ") + " " : "") +
    "ORDER BY w.updated_at DESC LIMIT 100";

  const res = await env.DB.prepare(sql).bind(...binds).all();
  return {
    ok: true,
    accounts: (res.results || []).map((a) => ({
      ...a,
      has_pin: Boolean(a.has_pin),
      is_admin: Boolean(a.is_admin),
      balance_minor: Math.max(0, Number(a.balance_minor || 0)),
      balance_formatted: formatMoneyMinor(Math.max(0, Number(a.balance_minor || 0)), a.currency || "UGX"),
    })),
  };
}

export async function adminListWalletTransactions(env, { status = "all", type = "all", q = "" } = {}) {
  await ensureWalletTables(env);
  const where = [];
  const binds = [];
  if (["pending", "successful", "failed", "reversed"].includes(status)) {
    where.push("t.status=?");
    binds.push(status);
  }
  if (["deposit", "withdrawal", "p2p_send", "p2p_receive", "payment_request", "reversal"].includes(type)) {
    where.push("t.type=?");
    binds.push(type);
  }
  const search = cleanWalletText(q, 80);
  if (search) {
    const like = `%${search.replace(/[!%_]/g, "!$&")}%`;
    where.push("(UPPER(t.reference) LIKE UPPER(?) ESCAPE '!' OR LOWER(COALESCE(su.handle,'')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(ru.handle,'')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(t.failure_reason,'')) LIKE LOWER(?) ESCAPE '!')");
    binds.push(like, like, like, like);
  }

  const res = await env.DB.prepare(
    "SELECT t.*, su.name AS sender_name, su.handle AS sender_handle, su.email AS sender_email, " +
      "ru.name AS recipient_name, ru.handle AS recipient_handle, ru.email AS recipient_email " +
    "FROM wallet_transactions t " +
    "LEFT JOIN users su ON su.id=t.sender_user_id " +
    "LEFT JOIN users ru ON ru.id=t.recipient_user_id " +
    (where.length ? "WHERE " + where.join(" AND ") + " " : "") +
    "ORDER BY t.created_at DESC LIMIT 120"
  ).bind(...binds).all();

  return {
    ok: true,
    transactions: (res.results || []).map((t) => ({
      ...formatTransactionForUser(t, t.sender_user_id || ""),
      sender_name: t.sender_name || "",
      sender_handle: t.sender_handle || "",
      sender_email: t.sender_email || "",
      recipient_name: t.recipient_name || "",
      recipient_handle: t.recipient_handle || "",
      recipient_email: t.recipient_email || "",
      admin_review_status: t.admin_review_status || "",
      admin_review_note: t.admin_review_note || "",
    })),
  };
}

export async function adminListSecurityAlerts(env, { resolved = "open" } = {}) {
  await ensureWalletTables(env);
  const where = resolved === "open" ? "WHERE e.resolved=0" : (resolved === "resolved" ? "WHERE e.resolved=1" : "");
  const res = await env.DB.prepare(
    "SELECT e.*, u.name AS user_name, u.handle AS user_handle, w.wallet_id " +
    "FROM wallet_security_events e " +
    "LEFT JOIN users u ON u.id=e.wallet_user_id " +
    "LEFT JOIN wallets w ON w.user_id=e.wallet_user_id " +
    where + " ORDER BY e.created_at DESC LIMIT 100"
  ).all();

  return {
    ok: true,
    alerts: (res.results || []).map((a) => {
      let details = {};
      try { details = JSON.parse(a.details_json || "{}"); } catch {}
      return { ...a, resolved: Boolean(a.resolved), details };
    }),
  };
}

export async function adminResolveSecurityAlert(env, adminUser, alertId, noteRaw) {
  await ensureWalletTables(env);
  const id = cleanWalletText(alertId, 80);
  const note = cleanWalletText(noteRaw || "Reviewed by administrator", 200) || "Reviewed by administrator";
  const now = Date.now();
  const row = await env.DB.prepare("SELECT * FROM wallet_security_events WHERE id=?").bind(id).first();
  if (!row) throw walletErr(404, "Security alert not found.", "not_found");
  await env.DB.prepare(
    "UPDATE wallet_security_events SET resolved=1, resolved_by=?, resolved_note=?, resolved_at=? WHERE id=?"
  ).bind(adminUser.id, note, now, id).run();
  await writeAdminAudit(env, adminUser.id, {
    targetUserId: row.wallet_user_id,
    transactionId: row.transaction_id,
    action: "resolve_security_alert",
    reason: note,
    details: { alert_id: id, event_type: row.event_type },
  });
  return { ok: true, id, resolved: true };
}

export async function adminFreezeOrUnfreezeWallet(env, adminUser, targetUserId, { action, reason }) {
  const wallet = await ensureUserWallet(env, targetUserId);
  const cleanAction = String(action || "").trim().toLowerCase();
  if (!["freeze", "unfreeze"].includes(cleanAction)) {
    throw walletErr(400, "Specify freeze or unfreeze.", "invalid_action");
  }
  const cleanReason = cleanWalletText(reason, 220);
  if (cleanAction === "freeze" && cleanReason.length < 5) {
    throw walletErr(400, "Provide a clear legal/compliance reason before freezing a wallet.", "reason_required");
  }

  const now = Date.now();
  if (cleanAction === "freeze") {
    await env.DB.prepare(
      "UPDATE wallets SET status='frozen', freeze_reason=?, frozen_by=?, frozen_at=?, updated_at=? WHERE user_id=?"
    ).bind(cleanReason, adminUser.id, now, now, wallet.user_id).run();
    await logSecurityEvent(env, {
      walletUserId: wallet.user_id,
      eventType: "wallet_frozen_by_admin",
      severity: "high",
      details: { reason: cleanReason, admin_user_id: adminUser.id },
    });
  } else {
    await env.DB.prepare(
      "UPDATE wallets SET status='active', freeze_reason='', frozen_by='', frozen_at=NULL, updated_at=? WHERE user_id=?"
    ).bind(now, wallet.user_id).run();
  }

  await writeAdminAudit(env, adminUser.id, {
    targetUserId: wallet.user_id,
    action: cleanAction === "freeze" ? "freeze_wallet" : "unfreeze_wallet",
    reason: cleanReason || "Restored after admin review",
    details: { wallet_id: wallet.wallet_id },
  });

  return { ok: true, user_id: wallet.user_id, wallet_id: wallet.wallet_id, status: cleanAction === "freeze" ? "frozen" : "active", freeze_reason: cleanAction === "freeze" ? cleanReason : "" };
}

export async function adminReviewWithdrawal(env, adminUser, txId, { decision, note }) {
  await ensureWalletTables(env);
  const cleanDecision = String(decision || "").trim().toLowerCase();
  if (!["approve", "reject"].includes(cleanDecision)) {
    throw walletErr(400, "Decision must be approve or reject.", "invalid_decision");
  }
  const cleanNote = cleanWalletText(note, 220);
  if (cleanDecision === "reject" && cleanNote.length < 4) {
    throw walletErr(400, "Provide a reason when rejecting a withdrawal request.", "reason_required");
  }

  const tx = await env.DB.prepare("SELECT * FROM wallet_transactions WHERE id=? AND type='withdrawal'").bind(cleanWalletText(txId, 80)).first();
  if (!tx) throw walletErr(404, "Withdrawal transaction not found.", "not_found");
  if (tx.status !== "pending") {
    throw walletErr(409, "Only pending withdrawals can be reviewed.", "already_processed");
  }

  const now = Date.now();
  if (cleanDecision === "reject") {
    const bal = await computeLedgerBalance(env, tx.sender_user_id, tx.currency);
    let receipt = {};
    try { receipt = JSON.parse(tx.receipt_json || "{}"); } catch {}
    receipt.status = "reversed";
    receipt.failure_reason = cleanNote;
    receipt.completed_at = now;

    const revRes = await env.DB.batch([
      env.DB.prepare(
        "UPDATE wallet_transactions SET status='reversed', admin_review_status='rejected', admin_reviewed_by=?, admin_reviewed_at=?, admin_review_note=?, failure_reason=?, receipt_json=?, updated_at=?, completed_at=? WHERE id=? AND status='pending'"
      ).bind(adminUser.id, now, cleanNote, cleanNote, JSON.stringify(receipt), now, now, tx.id),
      env.DB.prepare(
        "INSERT INTO wallet_ledger_entries(id,transaction_id,wallet_user_id,entry_type,amount_minor,currency,balance_after_minor,description,created_at) VALUES(?,?,?,'credit',?,?,?,?,?)"
      ).bind(`wle_wrev_${tx.id}`, tx.id, tx.sender_user_id, Number(tx.total_minor), tx.currency, bal.available_minor + Number(tx.total_minor), `Withdrawal rejected & reversed (${tx.reference})`, now),
    ]);
    if (revRes && revRes[0] && revRes[0].meta && revRes[0].meta.changes === 0) {
      throw walletErr(409, "Withdrawal has already been processed.", "already_processed");
    }

    await writeAdminAudit(env, adminUser.id, {
      targetUserId: tx.sender_user_id,
      transactionId: tx.id,
      action: "reject_withdrawal",
      reason: cleanNote,
      details: { reference: tx.reference, amount_minor: tx.amount_minor, currency: tx.currency },
    });

    return { ok: true, id: tx.id, status: "reversed", admin_review_status: "rejected" };
  }

  // Approve: requires live licensed provider to execute real payout
  const custody = getWalletCustodyStatus(env);
  if (!custody.live_custody_enabled) {
    throw walletErr(503, custody.notice, "custody_disabled", { custody });
  }
  const provider = getWalletProvider(env);
  const payoutResp = await provider.initiatePayout({
    reference: tx.reference,
    idempotencyKey: `payout:${tx.id}`,
    amountMinor: Number(tx.amount_minor),
    currency: tx.currency,
    method: tx.provider_method,
    destinationMask: tx.destination_mask,
    userId: tx.sender_user_id,
  });

  if (!payoutResp || !payoutResp.ok) {
    throw walletErr(502, (payoutResp && payoutResp.error) || "Payment provider payout dispatch failed.", "provider_payout_error");
  }

  const finalStatus = payoutResp.status === "successful" ? "successful" : "pending";
  let receipt = {};
  try { receipt = JSON.parse(tx.receipt_json || "{}"); } catch {}
  receipt.status = finalStatus;
  receipt.provider_ref = payoutResp.providerRef || tx.provider_ref || "";
  if (finalStatus === "successful") receipt.completed_at = now;

  await env.DB.prepare(
    "UPDATE wallet_transactions SET status=?, provider_ref=CASE WHEN ?<>'' THEN ? ELSE provider_ref END, admin_review_status='approved', admin_reviewed_by=?, admin_reviewed_at=?, admin_review_note=?, receipt_json=?, updated_at=?, completed_at=CASE WHEN ?='successful' THEN ? ELSE completed_at END WHERE id=?"
  ).bind(
    finalStatus,
    String(payoutResp.providerRef || ""),
    String(payoutResp.providerRef || ""),
    adminUser.id,
    now,
    cleanNote || "Approved for payout",
    JSON.stringify(receipt),
    now,
    finalStatus,
    now,
    tx.id
  ).run();

  await writeAdminAudit(env, adminUser.id, {
    targetUserId: tx.sender_user_id,
    transactionId: tx.id,
    action: "approve_withdrawal",
    reason: cleanNote || "Approved for payout",
    details: { reference: tx.reference, amount_minor: tx.amount_minor, provider_ref: payoutResp.providerRef || "" },
  });

  return { ok: true, id: tx.id, status: finalStatus, admin_review_status: "approved", provider_ref: payoutResp.providerRef || "" };
}

export async function adminListAuditLog(env) {
  await ensureWalletTables(env);
  const res = await env.DB.prepare(
    "SELECT a.*, au.name AS admin_name, au.email AS admin_email, tu.name AS target_name, tu.handle AS target_handle " +
    "FROM wallet_admin_audit_log a " +
    "LEFT JOIN users au ON au.id=a.admin_user_id " +
    "LEFT JOIN users tu ON tu.id=a.target_user_id " +
    "ORDER BY a.created_at DESC LIMIT 100"
  ).all();
  return { ok: true, audit_log: res.results || [] };
}
