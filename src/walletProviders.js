// Pluggable Payment Provider Abstraction for Procinity Wallet
// Supports swapping regulated payment processors via WALLET_PROVIDER without modifying wallet ledger logic.
// Real-money custody & P2P transfers stay disabled unless WALLET_LIVE_CUSTODY_ENABLED === "true"
// AND valid licensed provider credentials + webhook secret are configured server-side.

const enc = new TextEncoder();

export const SUPPORTED_PAYMENT_METHODS = Object.freeze([
  {
    id: "mtn_momo_ug",
    label: "MTN Mobile Money Uganda",
    shortLabel: "MTN MoMo UG",
    category: "mobile_money",
    region: "UG",
    currencies: ["UGX"],
    supportsDeposit: true,
    supportsWithdrawal: true,
    feePercent: 1.5,
    feeFlatMinor: 500,
    minAmountMinor: 1000,
    maxAmountMinor: 5000000,
    accountHint: "077 / 078 / 076 mobile number",
  },
  {
    id: "airtel_money_ug",
    label: "Airtel Money Uganda",
    shortLabel: "Airtel Money UG",
    category: "mobile_money",
    region: "UG",
    currencies: ["UGX"],
    supportsDeposit: true,
    supportsWithdrawal: true,
    feePercent: 1.5,
    feeFlatMinor: 500,
    minAmountMinor: 1000,
    maxAmountMinor: 5000000,
    accountHint: "070 / 075 / 074 mobile number",
  },
  {
    id: "visa_mastercard",
    label: "Visa & Mastercard",
    shortLabel: "Visa / Mastercard",
    category: "card",
    region: "GLOBAL",
    currencies: ["UGX", "USD", "EUR", "GBP"],
    supportsDeposit: true,
    supportsWithdrawal: false,
    feePercent: 2.9,
    feeFlatMinor: 1000,
    minAmountMinor: 5000,
    maxAmountMinor: 20000000,
    accountHint: "Debit or credit card (Visa, Mastercard · 3D Secure)",
  },
  {
    id: "bank_transfer",
    label: "Bank Transfer",
    shortLabel: "Bank Transfer",
    category: "bank",
    region: "UG",
    currencies: ["UGX", "USD"],
    supportsDeposit: true,
    supportsWithdrawal: true,
    feePercent: 0.5,
    feeFlatMinor: 2500,
    minAmountMinor: 10000,
    maxAmountMinor: 50000000,
    accountHint: "Stanbic, Centenary, ABSA, Equity or local bank account (EFT / RTGS)",
  },
  {
    id: "international",
    label: "International Payment Methods",
    shortLabel: "International",
    category: "international",
    region: "GLOBAL",
    currencies: ["USD", "EUR", "GBP", "UGX"],
    supportsDeposit: true,
    supportsWithdrawal: true,
    feePercent: 3.2,
    feeFlatMinor: 2000,
    minAmountMinor: 10000,
    maxAmountMinor: 25000000,
    accountHint: "SWIFT code, IBAN, or international card account",
  },
]);

export function getPaymentMethodCatalog() {
  return SUPPORTED_PAYMENT_METHODS.map((m) => ({
    ...m,
    currencies: [...m.currencies],
  }));
}

export function getPaymentMethodSpec(methodId) {
  const key = String(methodId || "").trim().toLowerCase();
  return SUPPORTED_PAYMENT_METHODS.find((m) => m.id === key) || null;
}

export const LICENSED_PROVIDER_REGISTRY = Object.freeze({
  flutterwave: {
    code: "flutterwave",
    displayName: "Flutterwave (Licensed PSP Adapter)",
    regions: ["UG", "EAST_AFRICA", "GLOBAL"],
    methods: ["mtn_momo_ug", "airtel_money_ug", "visa_mastercard", "bank_transfer", "international"],
    signatureHeader: "verif-hash",
    hmacHeader: "x-flutterwave-signature",
  },
  dpo: {
    code: "dpo",
    displayName: "DPO Group (Licensed PSP Adapter)",
    regions: ["UG", "AFRICA", "GLOBAL"],
    methods: ["mtn_momo_ug", "airtel_money_ug", "visa_mastercard", "bank_transfer", "international"],
    signatureHeader: "x-dpo-signature",
    hmacHeader: "x-dpo-signature",
  },
  paystack: {
    code: "paystack",
    displayName: "Paystack (Licensed PSP Adapter)",
    regions: ["AFRICA", "GLOBAL"],
    methods: ["visa_mastercard", "bank_transfer", "international"],
    signatureHeader: "x-paystack-signature",
    hmacHeader: "x-paystack-signature",
  },
  mtn_airtel_direct: {
    code: "mtn_airtel_direct",
    displayName: "Direct Uganda Mobile Money Partner Adapter",
    regions: ["UG"],
    methods: ["mtn_momo_ug", "airtel_money_ug", "bank_transfer"],
    signatureHeader: "x-wallet-signature",
    hmacHeader: "x-wallet-signature",
  },
});

export function getWalletCustodyStatus(env) {
  const liveFlag = String((env && env.WALLET_LIVE_CUSTODY_ENABLED) || "").trim().toLowerCase() === "true";
  const providerCode = String((env && env.WALLET_PROVIDER) || "").trim().toLowerCase();
  const providerSpec = LICENSED_PROVIDER_REGISTRY[providerCode] || null;
  const hasProviderAdapter = !!(env && env.WALLET_PROVIDER_ADAPTER && typeof env.WALLET_PROVIDER_ADAPTER.initiateCollection === "function");
  const hasCredentials = hasProviderAdapter || !!(env && String(env.WALLET_PROVIDER_SECRET_KEY || "").trim() && String(env.WALLET_WEBHOOK_SECRET || "").trim());

  const active = Boolean(liveFlag && (hasProviderAdapter || (providerSpec && hasCredentials)));

  let reason = "";
  if (!liveFlag) {
    reason = "Wallet custody and live money movement remain paused pending licensed payment partner onboarding, settlement accounts, and regulatory sign-off.";
  } else if (!providerSpec && !hasProviderAdapter) {
    reason = "No regulated WALLET_PROVIDER is selected on the server.";
  } else if (!hasCredentials) {
    reason = "Server payment provider credentials and webhook signing secret are not configured.";
  }

  return {
    live_custody_enabled: active,
    custody_flag_set: liveFlag,
    provider_code: hasProviderAdapter ? (String(env.WALLET_PROVIDER_ADAPTER.code || providerCode || "custom")) : (providerSpec ? providerSpec.code : ""),
    provider_name: hasProviderAdapter
      ? String(env.WALLET_PROVIDER_ADAPTER.displayName || "Licensed Payment Provider")
      : (providerSpec ? providerSpec.displayName : "Unassigned (Pending Licensed Partner)"),
    credentials_configured: hasCredentials,
    supported_methods: getPaymentMethodCatalog().map((m) => ({
      ...m,
      enabled_for_live_processing: active && (hasProviderAdapter || (providerSpec ? providerSpec.methods.includes(m.id) : false)),
    })),
    status_label: active ? "Live Licensed Processing Active" : "Custody & Live Transfers Locked",
    notice: active
      ? "Licensed payment provider custody and verified settlement are active."
      : reason,
  };
}

export function constantTimeEqual(aRaw, bRaw) {
  const a = enc.encode(String(aRaw || ""));
  const b = enc.encode(String(bRaw || ""));
  if (!a.length || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hmacSha256Hex(secret, payloadText) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secret || "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(String(payloadText || "")));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyProviderWebhookSignature(env, providerCode, requestHeaders, rawBody) {
  const adapter = env && env.WALLET_PROVIDER_ADAPTER;
  if (adapter && typeof adapter.verifyWebhookSignature === "function") {
    return Boolean(await adapter.verifyWebhookSignature({ headers: requestHeaders, rawBody, env }));
  }

  const secret = String((env && env.WALLET_WEBHOOK_SECRET) || "").trim();
  if (!secret) return false;

  const sigHeader =
    requestHeaders.get("x-wallet-signature") ||
    requestHeaders.get("x-paystack-signature") ||
    requestHeaders.get("x-flutterwave-signature") ||
    requestHeaders.get("x-dpo-signature") ||
    "";

  if (sigHeader) {
    const cleanSig = String(sigHeader).trim().replace(/^sha256=/i, "").toLowerCase();
    const expectedHex = (await hmacSha256Hex(secret, rawBody)).toLowerCase();
    return constantTimeEqual(cleanSig, expectedHex);
  }

  // Legacy shared verif-hash header check (only if explicit verif-hash is provided and equals secret)
  const verifHash = requestHeaders.get("verif-hash");
  if (providerCode === "flutterwave" && verifHash) {
    return constantTimeEqual(String(verifHash).trim(), secret);
  }

  return false;
}

export function getWalletProvider(env) {
  const custody = getWalletCustodyStatus(env);
  if (!custody.live_custody_enabled) {
    return {
      code: custody.provider_code || "unconfigured",
      displayName: custody.provider_name,
      isLive: false,
      notice: custody.notice,
      async initiateCollection() {
        return {
          ok: false,
          code: "custody_disabled",
          error: custody.notice,
        };
      },
      async initiatePayout() {
        return {
          ok: false,
          code: "custody_disabled",
          error: custody.notice,
        };
      },
    };
  }

  if (env && env.WALLET_PROVIDER_ADAPTER && typeof env.WALLET_PROVIDER_ADAPTER.initiateCollection === "function") {
    return {
      code: String(env.WALLET_PROVIDER_ADAPTER.code || custody.provider_code),
      displayName: String(env.WALLET_PROVIDER_ADAPTER.displayName || custody.provider_name),
      isLive: true,
      notice: custody.notice,
      initiateCollection: env.WALLET_PROVIDER_ADAPTER.initiateCollection,
      initiatePayout: env.WALLET_PROVIDER_ADAPTER.initiatePayout || (async () => ({
        ok: false,
        code: "payout_not_implemented",
        error: "Payout adapter is not implemented for this provider.",
      })),
    };
  }

  // Regulated provider adapter bridge (external live calls go through configured PSP endpoints when activated)
  const code = custody.provider_code;
  const spec = LICENSED_PROVIDER_REGISTRY[code] || { displayName: custody.provider_name };
  return {
    code,
    displayName: spec.displayName,
    isLive: true,
    notice: custody.notice,
    async initiateCollection(params) {
      const endpoint = String((env && env.WALLET_PROVIDER_COLLECTION_URL) || "").trim();
      if (!endpoint) {
        return {
          ok: false,
          code: "provider_endpoint_missing",
          error: `${spec.displayName} collection endpoint is not configured on the server.`,
        };
      }
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${String(env.WALLET_PROVIDER_SECRET_KEY || "").trim()}`,
          "x-idempotency-key": String(params.idempotencyKey || ""),
        },
        body: JSON.stringify({
          reference: params.reference,
          amount_minor: params.amountMinor,
          currency: params.currency,
          method: params.method,
          account_mask: params.destinationMask,
          customer_email: params.userEmail,
          user_id: params.userId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          code: "provider_rejected",
          error: String((data && (data.message || data.error)) || "Payment provider rejected the collection request."),
        };
      }
      return {
        ok: true,
        status: "pending",
        providerRef: String((data && (data.provider_ref || data.reference || data.id)) || ""),
        checkoutUrl: String((data && (data.checkout_url || data.link)) || ""),
        raw: data,
      };
    },
    async initiatePayout(params) {
      const endpoint = String((env && env.WALLET_PROVIDER_PAYOUT_URL) || "").trim();
      if (!endpoint) {
        return {
          ok: false,
          code: "provider_endpoint_missing",
          error: `${spec.displayName} payout endpoint is not configured on the server.`,
        };
      }
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${String(env.WALLET_PROVIDER_SECRET_KEY || "").trim()}`,
          "x-idempotency-key": String(params.idempotencyKey || ""),
        },
        body: JSON.stringify({
          reference: params.reference,
          amount_minor: params.amountMinor,
          currency: params.currency,
          method: params.method,
          destination_mask: params.destinationMask,
          user_id: params.userId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          code: "provider_rejected",
          error: String((data && (data.message || data.error)) || "Payment provider rejected the payout request."),
        };
      }
      return {
        ok: true,
        status: "pending",
        providerRef: String((data && (data.provider_ref || data.reference || data.id)) || ""),
        raw: data,
      };
    },
  };
}
