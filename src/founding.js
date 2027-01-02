// Procinity Founding Membership backend module
// Self-contained: manages the limited 50-slot $25 USD one-time Founding Membership,
// pluggable server-side checkout (Stripe Checkout OR configured licensed PSP / wallet provider),
// cryptographic webhook verification, atomic duplicate prevention, and permanent Founding Member status.

import {
  constantTimeEqual,
  hmacSha256Hex,
  verifyProviderWebhookSignature,
} from "./walletProviders.js";

export const FOUNDING_MAX_SLOTS = 50;
export const FOUNDING_PRICE_CENTS = 2500;
export const FOUNDING_PRICE_USD = 25;
export const FOUNDING_CURRENCY = "USD";

const STRIPE_TOLERANCE_SECONDS = 300;
const _foundingReadyDbs = new WeakSet();
const enc = new TextEncoder();

function foundingErr(status, message, code = "founding_error", extra = null) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  if (extra && typeof extra === "object") e.extra = extra;
  return e;
}

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(String(input || "")));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeHttpsCheckoutUrl(raw, allowLocalHttp = false) {
  const s = String(raw || "").trim();
  if (!s || s.length > 2048) return "";
  try {
    const u = new URL(s);
    if (u.protocol === "https:") return u.toString();
    if (allowLocalHttp && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
      return u.toString();
    }
    return "";
  } catch {
    return "";
  }
}

function safeReturnOrigin(request) {
  try {
    const u = new URL(request.url);
    if (u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"))) {
      return u.origin;
    }
  } catch {}
  return "";
}

function parseStripeSignatureHeader(headerVal) {
  const out = { timestamp: "", v1: [] };
  const parts = String(headerVal || "").split(",");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === "t") out.timestamp = v;
    if (k === "v1" && v) out.v1.push(v.toLowerCase());
  }
  return out;
}

async function verifyStripeWebhookSignature(secret, headerVal, rawBody, nowMs = Date.now()) {
  if (!secret || !headerVal) return false;
  const parsed = parseStripeSignatureHeader(headerVal);
  if (!parsed.timestamp || !parsed.v1.length) return false;
  const tsNum = Number(parsed.timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0) return false;
  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - tsNum) > STRIPE_TOLERANCE_SECONDS) return false;

  const expected = (await hmacSha256Hex(secret, `${parsed.timestamp}.${rawBody}`)).toLowerCase();
  return parsed.v1.some((sig) => constantTimeEqual(sig, expected));
}

export async function ensureFoundingTables(env) {
  if (!env || !env.DB || _foundingReadyDbs.has(env.DB)) return;

  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS founding_memberships (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL UNIQUE," +
        "member_number INTEGER NOT NULL UNIQUE CHECK (member_number >= 1 AND member_number <= 50)," +
        "amount_cents INTEGER NOT NULL DEFAULT 2500," +
        "currency TEXT NOT NULL DEFAULT 'USD'," +
        "provider TEXT NOT NULL," +
        "provider_session_id TEXT," +
        "provider_payment_ref TEXT," +
        "status TEXT NOT NULL DEFAULT 'confirmed'," +
        "confirmed_at INTEGER NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "metadata_json TEXT NOT NULL DEFAULT '{}'," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_founding_memberships_psess " +
      "ON founding_memberships(provider_session_id) WHERE provider_session_id IS NOT NULL AND provider_session_id <> ''"
    ),
    env.DB.prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_founding_memberships_pref " +
      "ON founding_memberships(provider_payment_ref) WHERE provider_payment_ref IS NOT NULL AND provider_payment_ref <> ''"
    ),
    env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_founding_memberships_status " +
      "ON founding_memberships(status, member_number ASC)"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS founding_checkout_sessions (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "reference TEXT NOT NULL UNIQUE," +
        "idempotency_key TEXT NOT NULL," +
        "amount_cents INTEGER NOT NULL DEFAULT 2500," +
        "currency TEXT NOT NULL DEFAULT 'USD'," +
        "provider TEXT NOT NULL," +
        "provider_session_id TEXT," +
        "checkout_url TEXT," +
        "status TEXT NOT NULL DEFAULT 'pending'," +
        "verified_at INTEGER," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "UNIQUE(user_id, idempotency_key)," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_founding_checkout_user " +
      "ON founding_checkout_sessions(user_id, created_at DESC)"
    ),
    env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_founding_checkout_psess " +
      "ON founding_checkout_sessions(provider_session_id)"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS founding_webhook_events (" +
        "event_id TEXT PRIMARY KEY," +
        "provider TEXT NOT NULL," +
        "event_type TEXT NOT NULL," +
        "payload_hash TEXT NOT NULL," +
        "status TEXT NOT NULL," +
        "detail TEXT," +
        "processed_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_founding_wh_provider " +
      "ON founding_webhook_events(provider, processed_at DESC)"
    ),
  ]);

  try {
    const info = await env.DB.prepare("PRAGMA table_info(users)").all();
    const cols = new Set((info.results || []).map((c) => c.name));
    if (!cols.has("is_founding_member")) {
      await env.DB.prepare("ALTER TABLE users ADD COLUMN is_founding_member INTEGER NOT NULL DEFAULT 0").run();
    }
    if (!cols.has("founding_member_number")) {
      await env.DB.prepare("ALTER TABLE users ADD COLUMN founding_member_number INTEGER").run();
    }
  } catch (err) {
    const msg = String((err && err.message) || "");
    if (!msg.includes("duplicate column")) throw err;
  }

  _foundingReadyDbs.add(env.DB);
}

export function getFoundingCheckoutConfig(env) {
  const customAdapter = env && env.FOUNDING_CHECKOUT_ADAPTER;
  if (customAdapter && typeof customAdapter.createCheckout === "function") {
    return {
      configured: true,
      provider: String(customAdapter.code || "custom").toLowerCase(),
      providerLabel: String(customAdapter.displayName || "Configured Payment Provider"),
      mode: "adapter",
      requiredEnvVars: [],
    };
  }

  const explicitProvider = String((env && env.FOUNDING_CHECKOUT_PROVIDER) || "").trim().toLowerCase();
  const stripeSecret = String((env && env.STRIPE_SECRET_KEY) || "").trim();
  const stripeWhSecret = String((env && env.STRIPE_WEBHOOK_SECRET) || "").trim();

  if (stripeSecret && stripeWhSecret && (!explicitProvider || explicitProvider === "stripe")) {
    return {
      configured: true,
      provider: "stripe",
      providerLabel: "Stripe Checkout (USD)",
      mode: "stripe",
      requiredEnvVars: [],
    };
  }

  // Optional bridge to existing server-side PSP / Wallet provider checkout endpoints
  const pspSecret = String((env && (env.FOUNDING_PSP_SECRET_KEY || env.WALLET_PROVIDER_SECRET_KEY)) || "").trim();
  const pspWebhook = String((env && (env.FOUNDING_WEBHOOK_SECRET || env.WALLET_WEBHOOK_SECRET)) || "").trim();
  const pspCollectionUrl = String((env && (env.FOUNDING_CHECKOUT_URL || env.WALLET_PROVIDER_COLLECTION_URL)) || "").trim();
  const pspVerifyUrl = String((env && env.FOUNDING_VERIFY_URL) || "").trim();
  const pspName = String((env && (env.FOUNDING_CHECKOUT_PROVIDER || env.WALLET_PROVIDER)) || "").trim().toLowerCase();

  if (pspName && pspSecret && pspWebhook && pspCollectionUrl && safeHttpsCheckoutUrl(pspCollectionUrl)) {
    return {
      configured: true,
      provider: pspName,
      providerLabel: `${pspName.toUpperCase()} Checkout (USD)`,
      mode: "psp",
      collectionUrl: pspCollectionUrl,
      verifyUrl: pspVerifyUrl,
      requiredEnvVars: [],
    };
  }

  return {
    configured: false,
    provider: "",
    providerLabel: "Payment provider awaiting configuration",
    mode: "unconfigured",
    requiredEnvVars: [
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
    ],
  };
}

async function countConfirmedMembers(env) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM founding_memberships WHERE status='confirmed'"
  ).first();
  return Math.max(0, Number((row && row.n) || 0));
}

async function findFounderPublicProfile(env) {
  const bootstrapEmail = String((env && env.ADMIN_BOOTSTRAP_EMAIL) || "edrine638@gmail.com").trim().toLowerCase();
  const info = await env.DB.prepare("PRAGMA table_info(users)").all().catch(() => ({ results: [] }));
  const cols = new Set((info.results || []).map((c) => c.name));
  const sel = [
    "id",
    cols.has("name") ? "name" : "'' AS name",
    cols.has("handle") ? "handle" : "'' AS handle",
    cols.has("avatar") ? "avatar" : "'' AS avatar",
  ].join(",");

  let row = null;
  if (bootstrapEmail && cols.has("email")) {
    row = await env.DB.prepare(`SELECT ${sel} FROM users WHERE lower(email)=? LIMIT 1`).bind(bootstrapEmail).first().catch(() => null);
  }
  if (!row && cols.has("is_admin")) {
    row = await env.DB.prepare(`SELECT ${sel} FROM users WHERE COALESCE(is_admin,0)=1 ORDER BY created_at ASC LIMIT 1`).first().catch(() => null);
  }
  if (!row) return null;
  const av = row.avatar && typeof row.avatar === "string" && row.avatar.startsWith("/api/images/") ? row.avatar : "";
  return {
    id: String(row.id),
    name: String(row.name || "Procinity Founder"),
    handle: String(row.handle || ""),
    avatar: av,
  };
}

export async function getFoundingStatus(env, user = null) {
  await ensureFoundingTables(env);
  const cfg = getFoundingCheckoutConfig(env);
  const claimed = await countConfirmedMembers(env);
  const remaining = Math.max(0, FOUNDING_MAX_SLOTS - claimed);

  let userMembership = null;
  let pendingSession = null;

  if (user && user.id) {
    const mem = await env.DB.prepare(
      "SELECT id, member_number, amount_cents, currency, provider, provider_payment_ref, status, confirmed_at " +
      "FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
    ).bind(user.id).first();

    if (mem) {
      userMembership = {
        is_founding_member: true,
        member_number: Number(mem.member_number),
        amount_cents: Number(mem.amount_cents),
        currency: String(mem.currency || FOUNDING_CURRENCY),
        confirmed_at: Number(mem.confirmed_at),
        reference: String(mem.provider_payment_ref || mem.id),
      };
    } else {
      const pend = await env.DB.prepare(
        "SELECT reference, provider, provider_session_id, status, created_at " +
        "FROM founding_checkout_sessions WHERE user_id=? AND status='pending' ORDER BY created_at DESC LIMIT 1"
      ).bind(user.id).first();
      if (pend) {
        pendingSession = {
          reference: String(pend.reference),
          provider: String(pend.provider),
          session_id: String(pend.provider_session_id || ""),
          status: String(pend.status),
          created_at: Number(pend.created_at),
        };
      }
    }
  }

  const founder = await findFounderPublicProfile(env);

  return {
    ok: true,
    max_slots: FOUNDING_MAX_SLOTS,
    claimed_slots: claimed,
    remaining_slots: remaining,
    sold_out: remaining <= 0,
    price_usd: FOUNDING_PRICE_USD,
    price_cents: FOUNDING_PRICE_CENTS,
    currency: FOUNDING_CURRENCY,
    checkout_configured: cfg.configured,
    checkout_provider: cfg.configured ? cfg.provider : "",
    checkout_provider_label: cfg.providerLabel,
    founder_contact_available: Boolean(founder && founder.id),
    user_membership: userMembership,
    pending_session: pendingSession,
  };
}

export async function getFounderAccess(env, user) {
  await ensureFoundingTables(env);
  if (!user || !user.id) throw foundingErr(401, "Please sign in.", "unauthenticated");

  const mem = await env.DB.prepare(
    "SELECT member_number FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
  ).bind(user.id).first();

  if (!mem && !user.is_admin) {
    throw foundingErr(403, "Direct Founder Access is reserved for confirmed Founding Members.", "founding_required");
  }

  const founder = await findFounderPublicProfile(env);
  if (!founder) {
    throw foundingErr(404, "Founder messaging profile is not available right now.", "founder_unavailable");
  }

  return {
    ok: true,
    founder,
    is_self: String(founder.id) === String(user.id),
  };
}

export async function createFoundingCheckout(env, user, payload, request) {
  await ensureFoundingTables(env);
  if (!user || !user.id) throw foundingErr(401, "Please sign in to secure a Founding Membership.", "unauthenticated");

  // 1. Check duplicate membership strictly server-side
  const existingMem = await env.DB.prepare(
    "SELECT member_number, confirmed_at FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
  ).bind(user.id).first();
  if (existingMem) {
    throw foundingErr(
      409,
      `Your account already holds Founding Membership #${existingMem.member_number}.`,
      "already_founding_member"
    );
  }

  // 2. Check live remaining slots
  const claimed = await countConfirmedMembers(env);
  if (claimed >= FOUNDING_MAX_SLOTS) {
    throw foundingErr(
      409,
      "All 50 Founding Membership spots have been claimed.",
      "sold_out"
    );
  }

  // 3. Verify real external payment provider configuration (fail closed)
  const cfg = getFoundingCheckoutConfig(env);
  if (!cfg.configured) {
    throw foundingErr(
      503,
      "Online USD checkout is not yet active on the server. A payment provider must be configured before Founding Memberships can be purchased.",
      "payment_provider_unconfigured",
      { required_env_vars: cfg.requiredEnvVars }
    );
  }

  const rawIdemp = String((payload && payload.idempotency_key) || "").trim();
  const idempotencyKey = /^[A-Za-z0-9._:-]{8,120}$/.test(rawIdemp)
    ? rawIdemp
    : `fm_${user.id.slice(0, 12)}_${crypto.randomUUID()}`;

  // Reuse matching pending session if same idempotency key already created
  const dupSess = await env.DB.prepare(
    "SELECT id, reference, provider, provider_session_id, checkout_url, status " +
    "FROM founding_checkout_sessions WHERE user_id=? AND idempotency_key=? LIMIT 1"
  ).bind(user.id, idempotencyKey).first();

  if (dupSess) {
    if (dupSess.status === "confirmed") {
      throw foundingErr(409, "This Founding Membership payment has already been confirmed.", "already_founding_member");
    }
    if (dupSess.status === "pending" && dupSess.checkout_url) {
      return {
        ok: true,
        reference: dupSess.reference,
        session_id: dupSess.provider_session_id || dupSess.id,
        checkout_url: dupSess.checkout_url,
        provider: dupSess.provider,
        amount_cents: FOUNDING_PRICE_CENTS,
        currency: FOUNDING_CURRENCY,
        reused: true,
      };
    }
  }

  const origin = safeReturnOrigin(request);
  const reference = `FM-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const successUrl = origin ? `${origin}/?founding_ref=${encodeURIComponent(reference)}&founding_status=return` : "";
  const cancelUrl = origin ? `${origin}/?founding_status=cancelled` : "";

  let providerSessionId = "";
  let checkoutUrl = "";

  if (cfg.mode === "adapter") {
    const res = await env.FOUNDING_CHECKOUT_ADAPTER.createCheckout({
      reference,
      idempotencyKey,
      amountCents: FOUNDING_PRICE_CENTS,
      currency: FOUNDING_CURRENCY,
      userId: user.id,
      userEmail: user.email || "",
      userName: user.name || "",
      successUrl,
      cancelUrl,
    });
    if (!res || !res.ok || !res.checkoutUrl) {
      throw foundingErr(502, String((res && res.error) || "Payment provider could not initialize checkout."), "provider_error");
    }
    checkoutUrl = safeHttpsCheckoutUrl(res.checkoutUrl, true);
    providerSessionId = String(res.sessionId || "").trim();
  } else if (cfg.mode === "stripe") {
    if (!successUrl || !cancelUrl) {
      throw foundingErr(400, "Could not determine a secure return URL for checkout.", "invalid_origin");
    }
    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("client_reference_id", reference);
    if (user.email) form.set("customer_email", String(user.email));
    form.set("success_url", `${successUrl}&session_id={CHECKOUT_SESSION_ID}`);
    form.set("cancel_url", cancelUrl);
    form.set("line_items[0][quantity]", "1");
    form.set("line_items[0][price_data][currency]", "usd");
    form.set("line_items[0][price_data][unit_amount]", String(FOUNDING_PRICE_CENTS));
    form.set("line_items[0][price_data][product_data][name]", "Procinity Founding Membership");
    form.set("line_items[0][price_data][product_data][description]", "One-time founding membership payment. Lifetime founding benefits, direct founder access, and permanent profile recognition.");
    form.set("metadata[kind]", "founding_membership");
    form.set("metadata[reference]", reference);
    form.set("metadata[user_id]", String(user.id));

    const resp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${String(env.STRIPE_SECRET_KEY).trim()}`,
        "content-type": "application/x-www-form-urlencoded",
        "idempotency-key": idempotencyKey,
      },
      body: form.toString(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data || !data.url || !data.id) {
      const msg = (data && data.error && data.error.message) || "Stripe Checkout could not be initialized.";
      throw foundingErr(502, String(msg), "provider_rejected");
    }
    checkoutUrl = safeHttpsCheckoutUrl(data.url, false);
    providerSessionId = String(data.id);
  } else if (cfg.mode === "psp") {
    const secret = String((env && (env.FOUNDING_PSP_SECRET_KEY || env.WALLET_PROVIDER_SECRET_KEY)) || "").trim();
    const resp = await fetch(cfg.collectionUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secret}`,
        "x-idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        kind: "founding_membership",
        reference,
        amount_cents: FOUNDING_PRICE_CENTS,
        amount_minor: FOUNDING_PRICE_CENTS,
        amount: FOUNDING_PRICE_USD,
        currency: FOUNDING_CURRENCY,
        customer_email: user.email || "",
        customer_name: user.name || "",
        user_id: user.id,
        redirect_url: successUrl,
        cancel_url: cancelUrl,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    const rawUrl = (data && (data.checkout_url || data.link || (data.data && (data.data.link || data.data.checkout_url)))) || "";
    if (!resp.ok || !rawUrl) {
      const msg = (data && (data.message || data.error)) || "Payment provider could not initialize checkout.";
      throw foundingErr(502, String(msg), "provider_rejected");
    }
    checkoutUrl = safeHttpsCheckoutUrl(rawUrl, false);
    providerSessionId = String((data && (data.session_id || data.provider_ref || data.id || (data.data && data.data.id))) || "");
  }

  if (!checkoutUrl) {
    throw foundingErr(502, "Payment provider returned an invalid checkout URL.", "invalid_checkout_url");
  }

  const now = Date.now();
  const id = `fcs_${crypto.randomUUID()}`;
  await env.DB.prepare(
    "INSERT INTO founding_checkout_sessions(" +
      "id,user_id,reference,idempotency_key,amount_cents,currency,provider,provider_session_id,checkout_url,status,created_at,updated_at" +
    ") VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)"
  ).bind(
    id,
    user.id,
    reference,
    idempotencyKey,
    FOUNDING_PRICE_CENTS,
    FOUNDING_CURRENCY,
    cfg.provider,
    providerSessionId || null,
    checkoutUrl,
    now,
    now
  ).run();

  return {
    ok: true,
    reference,
    session_id: providerSessionId || id,
    checkout_url: checkoutUrl,
    provider: cfg.provider,
    amount_cents: FOUNDING_PRICE_CENTS,
    currency: FOUNDING_CURRENCY,
  };
}

async function confirmFoundingMembershipAtomic(env, {
  session,
  provider,
  providerSessionId,
  providerPaymentRef,
  amountCents,
  currency,
  metadata = {},
}) {
  if (!session || !session.user_id) {
    throw foundingErr(404, "Checkout session not found.", "session_not_found");
  }
  if (Number(amountCents) !== FOUNDING_PRICE_CENTS || String(currency || "").toUpperCase() !== FOUNDING_CURRENCY) {
    throw foundingErr(400, "Payment amount or currency does not match Founding Membership ($25 USD).", "amount_mismatch");
  }

  // Idempotent return if this user is already confirmed
  const existing = await env.DB.prepare(
    "SELECT id, member_number, amount_cents, currency, provider_payment_ref, confirmed_at " +
    "FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
  ).bind(session.user_id).first();

  if (existing) {
    await env.DB.prepare(
      "UPDATE founding_checkout_sessions SET status='confirmed', verified_at=COALESCE(verified_at,?), updated_at=? WHERE id=?"
    ).bind(Date.now(), Date.now(), session.id).run();
    return {
      already_confirmed: true,
      membership: {
        is_founding_member: true,
        member_number: Number(existing.member_number),
        amount_cents: Number(existing.amount_cents),
        currency: String(existing.currency),
        confirmed_at: Number(existing.confirmed_at),
        reference: String(existing.provider_payment_ref || session.reference),
      },
    };
  }

  const now = Date.now();
  const safeMeta = JSON.stringify({
    reference: session.reference,
    ...(metadata && typeof metadata === "object" ? metadata : {}),
  }).slice(0, 1000);

  // Retry loop allocates the lowest available sequential member_number 1..50 without race collisions
  for (let attempt = 0; attempt < 8; attempt++) {
    const takenRows = await env.DB.prepare(
      "SELECT member_number FROM founding_memberships ORDER BY member_number ASC"
    ).all();
    const taken = new Set((takenRows.results || []).map((r) => Number(r.member_number)));

    let nextNum = 0;
    for (let n = 1; n <= FOUNDING_MAX_SLOTS; n++) {
      if (!taken.has(n)) {
        nextNum = n;
        break;
      }
    }
    if (nextNum === 0) {
      throw foundingErr(409, "All 50 Founding Membership spots have already been assigned.", "sold_out");
    }

    const memId = `fm_${crypto.randomUUID()}`;
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO founding_memberships(" +
            "id,user_id,member_number,amount_cents,currency,provider,provider_session_id,provider_payment_ref,status,confirmed_at,created_at,metadata_json" +
          ") VALUES(?,?,?,?,?,?,?,?,'confirmed',?,?,?)"
        ).bind(
          memId,
          session.user_id,
          nextNum,
          FOUNDING_PRICE_CENTS,
          FOUNDING_CURRENCY,
          String(provider || session.provider),
          providerSessionId ? String(providerSessionId) : (session.provider_session_id || null),
          providerPaymentRef ? String(providerPaymentRef) : session.reference,
          now,
          now,
          safeMeta
        ),
        env.DB.prepare(
          "UPDATE founding_checkout_sessions SET status='confirmed', provider_session_id=COALESCE(NULLIF(?,''),provider_session_id), verified_at=?, updated_at=? WHERE id=?"
        ).bind(String(providerSessionId || ""), now, now, session.id),
        env.DB.prepare(
          "UPDATE users SET is_founding_member=1, founding_member_number=? WHERE id=?"
        ).bind(nextNum, session.user_id),
      ]);

      return {
        already_confirmed: false,
        membership: {
          is_founding_member: true,
          member_number: nextNum,
          amount_cents: FOUNDING_PRICE_CENTS,
          currency: FOUNDING_CURRENCY,
          confirmed_at: now,
          reference: String(providerPaymentRef || session.reference),
        },
      };
    } catch (err) {
      const msg = String((err && err.message) || "");
      if (msg.includes("founding_memberships.user_id")) {
        const raced = await env.DB.prepare(
          "SELECT member_number, amount_cents, currency, provider_payment_ref, confirmed_at FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
        ).bind(session.user_id).first();
        if (raced) {
          return {
            already_confirmed: true,
            membership: {
              is_founding_member: true,
              member_number: Number(raced.member_number),
              amount_cents: Number(raced.amount_cents),
              currency: String(raced.currency),
              confirmed_at: Number(raced.confirmed_at),
              reference: String(raced.provider_payment_ref || session.reference),
            },
          };
        }
      }
      if (msg.includes("member_number") && attempt < 7) {
        continue;
      }
      throw err;
    }
  }

  throw foundingErr(409, "Could not assign a Founding Membership slot due to high demand. Please retry.", "slot_contention");
}

export async function verifyFoundingCheckout(env, user, payload) {
  await ensureFoundingTables(env);
  if (!user || !user.id) throw foundingErr(401, "Please sign in.", "unauthenticated");

  const reference = String((payload && payload.reference) || "").trim().slice(0, 120);
  const sessionId = String((payload && payload.session_id) || "").trim().slice(0, 200);
  if (!reference && !sessionId) {
    throw foundingErr(400, "Missing checkout reference.", "missing_reference");
  }

  let session = null;
  if (reference) {
    session = await env.DB.prepare(
      "SELECT * FROM founding_checkout_sessions WHERE reference=? LIMIT 1"
    ).bind(reference).first();
  }
  if (!session && sessionId) {
    session = await env.DB.prepare(
      "SELECT * FROM founding_checkout_sessions WHERE provider_session_id=? LIMIT 1"
    ).bind(sessionId).first();
  }
  if (!session) {
    throw foundingErr(404, "Founding Membership checkout session was not found.", "session_not_found");
  }
  if (String(session.user_id) !== String(user.id)) {
    throw foundingErr(403, "This checkout session does not belong to your account.", "forbidden");
  }

  // Already confirmed by webhook or prior verification
  if (session.status === "confirmed") {
    const mem = await env.DB.prepare(
      "SELECT member_number, amount_cents, currency, provider_payment_ref, confirmed_at " +
      "FROM founding_memberships WHERE user_id=? AND status='confirmed' LIMIT 1"
    ).bind(user.id).first();
    if (mem) {
      return {
        ok: true,
        confirmed: true,
        membership: {
          is_founding_member: true,
          member_number: Number(mem.member_number),
          amount_cents: Number(mem.amount_cents),
          currency: String(mem.currency),
          confirmed_at: Number(mem.confirmed_at),
          reference: String(mem.provider_payment_ref || session.reference),
        },
      };
    }
  }

  const cfg = getFoundingCheckoutConfig(env);
  if (!cfg.configured) {
    throw foundingErr(503, "Payment verification provider is not configured on the server.", "payment_provider_unconfigured");
  }

  let verifyResult = { paid: false, amountCents: 0, currency: "", providerPaymentRef: "", providerSessionId: session.provider_session_id || sessionId };

  if (cfg.mode === "adapter") {
    if (typeof env.FOUNDING_CHECKOUT_ADAPTER.verifyCheckout !== "function") {
      throw foundingErr(501, "Server verification adapter is not implemented.", "verify_not_implemented");
    }
    const r = await env.FOUNDING_CHECKOUT_ADAPTER.verifyCheckout({
      reference: session.reference,
      sessionId: session.provider_session_id || sessionId,
      userId: user.id,
    });
    verifyResult = {
      paid: Boolean(r && r.paid),
      amountCents: Number((r && r.amountCents) || 0),
      currency: String((r && r.currency) || "").toUpperCase(),
      providerPaymentRef: String((r && r.paymentRef) || session.reference),
      providerSessionId: String((r && r.sessionId) || session.provider_session_id || sessionId),
    };
  } else if (cfg.mode === "stripe") {
    const sid = String(session.provider_session_id || sessionId || "").trim();
    if (!sid || !/^cs_[A-Za-z0-9_]+$/.test(sid)) {
      throw foundingErr(400, "Invalid Stripe Checkout session identifier.", "invalid_session_id");
    }
    const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sid)}`, {
      method: "GET",
      headers: { authorization: `Bearer ${String(env.STRIPE_SECRET_KEY).trim()}` },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data) {
      throw foundingErr(502, "Unable to verify payment status with Stripe right now.", "verify_failed");
    }
    const metaUser = String((data.metadata && data.metadata.user_id) || "");
    const metaRef = String(data.client_reference_id || (data.metadata && data.metadata.reference) || "");
    if ((metaUser && metaUser !== String(user.id)) || (metaRef && metaRef !== String(session.reference))) {
      throw foundingErr(403, "Verified payment session does not match this membership request.", "session_mismatch");
    }
    verifyResult = {
      paid: data.payment_status === "paid" && data.status === "complete",
      amountCents: Number(data.amount_total || 0),
      currency: String(data.currency || "").toUpperCase(),
      providerPaymentRef: String(data.payment_intent || data.id || session.reference),
      providerSessionId: String(data.id || sid),
    };
  } else if (cfg.mode === "psp") {
    if (!cfg.verifyUrl || !safeHttpsCheckoutUrl(cfg.verifyUrl)) {
      return {
        ok: true,
        confirmed: false,
        status: "pending",
        message: "Awaiting confirmed webhook notification from the payment provider.",
      };
    }
    const secret = String((env && (env.FOUNDING_PSP_SECRET_KEY || env.WALLET_PROVIDER_SECRET_KEY)) || "").trim();
    const urlObj = new URL(cfg.verifyUrl);
    urlObj.searchParams.set("reference", session.reference);
    if (session.provider_session_id || sessionId) {
      urlObj.searchParams.set("session_id", String(session.provider_session_id || sessionId));
    }
    const resp = await fetch(urlObj.toString(), {
      method: "GET",
      headers: { authorization: `Bearer ${secret}` },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw foundingErr(502, "Unable to verify payment status with payment provider right now.", "verify_failed");
    }
    const st = String((data && (data.status || (data.data && data.data.status))) || "").toLowerCase();
    const rawAmtCents = data.amount_cents != null
      ? Number(data.amount_cents)
      : (data.amount != null ? Math.round(Number(data.amount) * 100) : (data.data && data.data.amount != null ? Math.round(Number(data.data.amount) * 100) : 0));
    const cur = String(data.currency || (data.data && data.data.currency) || "").toUpperCase();
    verifyResult = {
      paid: st === "paid" || st === "successful" || st === "succeeded" || st === "completed",
      amountCents: rawAmtCents,
      currency: cur,
      providerPaymentRef: String((data && (data.payment_ref || data.tx_ref || data.id)) || session.reference),
      providerSessionId: String((data && (data.session_id || session.provider_session_id || sessionId)) || ""),
    };
  }

  if (!verifyResult.paid) {
    return {
      ok: true,
      confirmed: false,
      status: "pending",
      message: "Payment has not been confirmed by the payment provider yet.",
    };
  }

  const res = await confirmFoundingMembershipAtomic(env, {
    session,
    provider: cfg.provider,
    providerSessionId: verifyResult.providerSessionId,
    providerPaymentRef: verifyResult.providerPaymentRef,
    amountCents: verifyResult.amountCents,
    currency: verifyResult.currency,
    metadata: { verified_via: "server_verify" },
  });

  return {
    ok: true,
    confirmed: true,
    already_confirmed: res.already_confirmed,
    membership: res.membership,
  };
}

export async function processFoundingWebhook(env, providerCodeRaw, headers, rawBody) {
  await ensureFoundingTables(env);
  const providerCode = String(providerCodeRaw || "").trim().toLowerCase();

  let sigValid = false;
  if (env && env.FOUNDING_CHECKOUT_ADAPTER && typeof env.FOUNDING_CHECKOUT_ADAPTER.verifyWebhook === "function") {
    sigValid = Boolean(await env.FOUNDING_CHECKOUT_ADAPTER.verifyWebhook({ headers, rawBody, providerCode, env }));
  } else if (providerCode === "stripe") {
    const secret = String((env && env.STRIPE_WEBHOOK_SECRET) || "").trim();
    sigValid = await verifyStripeWebhookSignature(secret, headers.get("stripe-signature"), rawBody);
  } else {
    const foundingEnv = {
      ...env,
      WALLET_WEBHOOK_SECRET: String((env && (env.FOUNDING_WEBHOOK_SECRET || env.WALLET_WEBHOOK_SECRET)) || "").trim(),
    };
    sigValid = await verifyProviderWebhookSignature(foundingEnv, providerCode, headers, rawBody);
  }

  if (!sigValid) {
    throw foundingErr(401, "Invalid webhook signature.", "invalid_webhook_signature");
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    throw foundingErr(400, "Malformed webhook JSON.", "invalid_webhook_payload");
  }

  const payloadHash = await sha256Hex(rawBody);
  const eventId = String(payload.id || payload.event_id || `fw_${payloadHash.slice(0, 32)}`).slice(0, 160);
  const eventType = String(payload.type || payload.event || "payment.updated").slice(0, 120);

  const dup = await env.DB.prepare(
    "SELECT event_id, status FROM founding_webhook_events WHERE event_id=? LIMIT 1"
  ).bind(eventId).first();
  if (dup) {
    return { ok: true, duplicate: true, event_id: eventId, status: dup.status };
  }

  const now = Date.now();
  let reference = "";
  let providerSessionId = "";
  let providerPaymentRef = "";
  let amountCents = 0;
  let currency = "";
  let isPaidEvent = false;
  let isFailedEvent = false;

  if (providerCode === "stripe") {
    const obj = (payload.data && payload.data.object) || {};
    reference = String(obj.client_reference_id || (obj.metadata && obj.metadata.reference) || "");
    providerSessionId = String(obj.id || "");
    providerPaymentRef = String(obj.payment_intent || obj.id || "");
    amountCents = Number(obj.amount_total || 0);
    currency = String(obj.currency || "").toUpperCase();
    isPaidEvent = (
      (eventType === "checkout.session.completed" && obj.payment_status === "paid") ||
      eventType === "checkout.session.async_payment_succeeded"
    );
    isFailedEvent = eventType === "checkout.session.async_payment_failed" || eventType === "checkout.session.expired";
  } else {
    const data = payload.data && typeof payload.data === "object" ? payload.data : payload;
    reference = String(data.reference || data.tx_ref || payload.reference || "");
    providerSessionId = String(data.session_id || data.provider_ref || "");
    providerPaymentRef = String(data.payment_ref || data.id || reference);
    amountCents = data.amount_cents != null
      ? Number(data.amount_cents)
      : (data.amount != null ? Math.round(Number(data.amount) * 100) : 0);
    currency = String(data.currency || "").toUpperCase();
    const st = String(data.status || eventType || "").toLowerCase();
    isPaidEvent = st === "paid" || st === "successful" || st === "succeeded" || st === "completed" || eventType === "payment.succeeded";
    isFailedEvent = st === "failed" || st === "cancelled" || st === "expired" || eventType === "payment.failed";
  }

  let session = null;
  if (reference) {
    session = await env.DB.prepare("SELECT * FROM founding_checkout_sessions WHERE reference=? LIMIT 1").bind(reference).first();
  }
  if (!session && providerSessionId) {
    session = await env.DB.prepare("SELECT * FROM founding_checkout_sessions WHERE provider_session_id=? LIMIT 1").bind(providerSessionId).first();
  }

  if (!session) {
    await env.DB.prepare(
      "INSERT INTO founding_webhook_events(event_id,provider,event_type,payload_hash,status,detail,processed_at) VALUES(?,?,?,?, 'ignored', 'Checkout session not found', ?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now).run();
    return { ok: true, ignored: true, event_id: eventId };
  }

  if (isFailedEvent && !isPaidEvent) {
    await env.DB.prepare(
      "UPDATE founding_checkout_sessions SET status='failed', updated_at=? WHERE id=? AND status='pending'"
    ).bind(now, session.id).run();
    await env.DB.prepare(
      "INSERT INTO founding_webhook_events(event_id,provider,event_type,payload_hash,status,detail,processed_at) VALUES(?,?,?,?, 'processed', 'Marked session failed', ?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now).run();
    return { ok: true, processed: true, status: "failed", event_id: eventId };
  }

  if (!isPaidEvent) {
    await env.DB.prepare(
      "INSERT INTO founding_webhook_events(event_id,provider,event_type,payload_hash,status,detail,processed_at) VALUES(?,?,?,?, 'ignored', 'Non-terminal event', ?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now).run();
    return { ok: true, ignored: true, event_id: eventId };
  }

  if (Number(amountCents) !== FOUNDING_PRICE_CENTS || String(currency || "").toUpperCase() !== FOUNDING_CURRENCY) {
    await env.DB.prepare(
      "INSERT INTO founding_webhook_events(event_id,provider,event_type,payload_hash,status,detail,processed_at) VALUES(?,?,?,?, 'rejected', 'Amount or currency mismatch', ?)"
    ).bind(eventId, providerCode, eventType, payloadHash, now).run();
    throw foundingErr(400, "Webhook amount or currency mismatch.", "webhook_mismatch");
  }

  const confirmed = await confirmFoundingMembershipAtomic(env, {
    session,
    provider: providerCode,
    providerSessionId,
    providerPaymentRef,
    amountCents,
    currency,
    metadata: { verified_via: "webhook", webhook_event_id: eventId },
  });

  await env.DB.prepare(
    "INSERT INTO founding_webhook_events(event_id,provider,event_type,payload_hash,status,detail,processed_at) VALUES(?,?,?,?, 'processed', ?, ?)"
  ).bind(eventId, providerCode, eventType, payloadHash, `Member #${confirmed.membership.member_number}`, now).run();

  return {
    ok: true,
    processed: true,
    event_id: eventId,
    already_confirmed: confirmed.already_confirmed,
    membership: confirmed.membership,
  };
}
