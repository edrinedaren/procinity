// Procinity backend: Cloudflare Worker + Static Assets + D1.
// This is a normal Worker (it has a real entry point, see "main" in wrangler.toml).
// Cloudflare serves the files in /public by itself; only /api/* is sent to this code
// (see run_worker_first in wrangler.toml). Bindings used:
//   DB                D1 database "procinity"        (wrangler.toml)
//   ASSETS            the /public static files       (wrangler.toml)
//   GOOGLE_CLIENT_ID  optional variable   (dashboard > Worker > Settings > Variables and Secrets)
//   RESEND_API_KEY    optional secret     (same place)
//   MAIL_FROM         optional variable   (same place)

import { syncJobs, getPublicJobs, isSyncInProgress, SYNC_INTERVAL_MS } from "./jobsSync.js";
import { syncCourses, getPublicCourses, getCourseLessons, getCourseLessonContent, isCourseSyncInProgress, COURSE_SYNC_INTERVAL_MS } from "./coursesSync.js";
import { syncStudies, getPublicStudies, isStudiesSyncInProgress, STUDIES_SYNC_INTERVAL_MS, STUDY_TOPICS } from "./studiesSync.js";
import {
  syncSocialFeed,
  syncSocialProfiles,
  syncSocialCommunities,
  getPublicSocialFeed,
  getSocialPostDetail,
  getSocialCommunityDetail,
  toggleSocialPostLike,
  createSocialComment,
  toggleSocialCommentLike,
  getSocialFeedMode,
  setSocialFeedMode,
  getSocialPlaceholderBackup,
  getSocialSyncStatus,
  getUserFollows,
  setUserFollow,
  isSocialSyncInProgress,
  SOCIAL_SYNC_INTERVAL_MS,
} from "./socialSync.js";
import { getRestaurantMenu, listRestaurantMenusMeta } from "./restaurantMenus.js";
import { getExternalMarketplaceProducts } from "./externalMarketplaceProducts.js";
import { ADMIN_RANK_WEIGHTS } from "./discoverFeed.js";
import {
  getLiveHotels,
  getLiveRentals,
  getLiveRestaurants,
  getLiveTrips,
  getLiveTickets,
  getLiveServices,
  getLiveFlights,
  findVerifiedRestaurant,
  warmBookingsDirectory,
} from "./bookingsProvider.js";
import { getDiscoverFeed, getLiveDiscoverReal, getAdminDiscoverItems, invalidateDiscoverGroupsCache, VERIFIED_DISCOVER_BIZ } from "./discoverProvider.js";
import { syncDiscoverSocialSources } from "./discoverSocialSources.js";
import { getDiscoverOEmbedEmbed, ensureDiscoverOEmbedSeeded, oEmbedPosterSvg, reportDiscoverOEmbedUnavailable, syncDiscoverOEmbedSources } from "./discoverOEmbed.js";
import { syncWikimediaSources } from "./discoverWikimediaSources.js";
import {
  getDiscoverVideosPayload,
  proxyDiscoverVideoMedia,
  recordSeenVideos,
  reportUnavailableDiscoverVideo,
  syncPersonalCreatorSocialVideos,
  verifyAndSyncDiscoverVideos,
} from "./discoverVideos.js";
import {
  ensureSocialVideoTables,
  getSocialVideosFeed,
  recordSeenSocialVideos,
  reportUnavailableSocialVideo,
  syncSocialVideos,
} from "./socialVideos.js";
import {
  MODERATION_RULE_VERSION,
  validateImageMagicBytes,
  hasAiClassifierConfigured,
  ensureModerationTables,
  checkUserModerationStanding,
  moderateTextAndLinks,
  moderateExternalImageUrl,
  submitSocialContentReport,
} from "./contentModeration.js";
import {
  getWalletDashboardPayload,
  lookupWalletRecipient,
  buildWalletQuote,
  createWalletOtpChallenge,
  verifyAndConsumeWalletOtp,
  setOrUpdateWalletPin,
  linkWalletPaymentMethod,
  removeWalletPaymentMethod,
  createPaymentRequest,
  respondToPaymentRequest,
  executeP2PTransfer,
  initiateWalletDeposit,
  initiateWalletWithdrawal,
  listUserTransactions,
  getTransactionReceipt,
  processProviderWebhook,
  adminGetWalletOverview,
  adminListWalletAccounts,
  adminListWalletTransactions,
  adminListSecurityAlerts,
  adminResolveSecurityAlert,
  adminFreezeOrUnfreezeWallet,
  adminReviewWithdrawal,
  adminListAuditLog,
} from "./wallet.js";
import {
  getFoundingStatus,
  getFounderAccess,
  createFoundingCheckout,
  verifyFoundingCheckout,
  processFoundingWebhook,
} from "./founding.js";
import staticFirebaseConfig from "../firebase-applet-config.json" with { type: "json" };

function getFirebaseConfig(env) {
  const baseline =
    staticFirebaseConfig && typeof staticFirebaseConfig === "object" && !Array.isArray(staticFirebaseConfig)
      ? staticFirebaseConfig
      : null;
  let envCfg = env && env.FIREBASE_CONFIG ? env.FIREBASE_CONFIG : null;
  if (typeof envCfg === "string") {
    try { envCfg = JSON.parse(envCfg); } catch { envCfg = null; }
  }
  if (!envCfg || typeof envCfg !== "object" || Array.isArray(envCfg)) {
    envCfg = null;
  }
  if (!baseline && !envCfg) return null;
  const merged = {
    ...(baseline || {}),
    ...(envCfg || {}),
  };
  const envApiKey = env && typeof env.FIREBASE_API_KEY === "string" ? env.FIREBASE_API_KEY.trim() : "";
  const cfgApiKey = typeof merged.apiKey === "string" ? merged.apiKey.trim() : "";
  return {
    ...merged,
    apiKey: envApiKey || cfgApiKey || "",
  };
}

let _searchBookingsDirCache = { ts: 0, map: null };
async function getSearchBookingsDirectory(env) {
  const now = Date.now();
  if (_searchBookingsDirCache.map && now - _searchBookingsDirCache.ts < 60000) {
    return _searchBookingsDirCache.map;
  }
  const map = {};
  try {
    const rows = await env.DB.prepare(
      "SELECT bucket, items FROM bookings_directory WHERE bucket IN ('v4:services','v4:hotels','v4:rentals_A','v4:rentals_V','v4:restaurants','v4:trips')"
    ).all();
    for (const r of rows.results || []) {
      try {
        const parsed = JSON.parse(r.items || "[]");
        if (Array.isArray(parsed)) map[r.bucket] = parsed;
      } catch {}
    }
    _searchBookingsDirCache = { ts: now, map };
  } catch {
    return _searchBookingsDirCache.map || {};
  }
  return map;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64u = {
  enc(buf) {
    const b = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(s) {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  },
};

const SESSION_DAYS = 30;
const COOKIE = "pc_session";
const STATE_MAX = 200 * 1024;
const BIZ_MAX_FREE = 1;
const BIZ_MAX_PER_USER = 10;
const BIZ_IMAGE_MAX_COUNT = 4;
const BIZ_CATEGORIES = new Set(["Shops", "Boutiques", "Bakeries", "Restaurants", "Resorts", "Supermarkets", "Butchers", "Services", "Healthcare", "Education", "Finance", "Legal", "Real Estate", "Logistics", "Manufacturing", "Agriculture", "Energy", "Technology", "Entertainment", "Fitness", "Automotive", "Construction", "Other"]);
const PRODUCT_IMAGE_MAX_COUNT = 4;
const PRODUCT_CURRENCIES = new Set(["AED","AFN","ALL","AMD","ANG","AOA","ARS","AUD","AWG","AZN","BAM","BBD","BDT","BGN","BHD","BIF","BMD","BND","BOB","BOV","BRL","BSD","BTN","BWP","BYN","BZD","CAD","CDF","CHE","CHF","CHW","CLF","CLP","CNY","COP","COU","CRC","CUP","CVE","CZK","DJF","DKK","DOP","DZD","EGP","ERN","ETB","EUR","FJD","FKP","GBP","GEL","GHS","GIP","GMD","GNF","GTQ","GYD","HKD","HNL","HTG","HUF","IDR","ILS","INR","IQD","IRR","ISK","JMD","JOD","JPY","KES","KGS","KHR","KMF","KPW","KRW","KWD","KYD","KZT","LAK","LBP","LKR","LRD","LSL","LYD","MAD","MDL","MGA","MKD","MMK","MNT","MOP","MRU","MUR","MVR","MWK","MXN","MXV","MYR","MZN","NAD","NGN","NIO","NOK","NPR","NZD","OMR","PAB","PEN","PGK","PHP","PKR","PLN","PYG","QAR","RON","RSD","RUB","RWF","SAR","SBD","SCR","SDG","SEK","SGD","SHP","SLE","SOS","SRD","SSP","STN","SVC","SYP","SZL","THB","TJS","TMT","TND","TOP","TRY","TTD","TWD","TZS","UAH","UGX","USD","USN","UYI","UYU","UYW","UZS","VED","VES","VND","VUV","WST","XAF","XCD","XCG","XDR","XOF","XPF","XSU","XUA","YER","ZAR","ZMW","ZWG"]);
const PRODUCT_CONDITIONS = new Set(["New", "Resale"]);
const PRODUCT_CATEGORIES = new Set(["Apparel", "Tech", "Accessories", "Footwear", "Home", "Vehicles", "Equipment", "Food & Drink", "Beauty", "Books", "Other"]);

const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let fxCache = null;
let fxInFlight = null;

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function collectValidRates(rawMap, out, overwrite) {
  if (!rawMap || typeof rawMap !== "object") return 0;
  let added = 0;
  for (const [k, rawVal] of Object.entries(rawMap)) {
    const code = String(k || "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || !PRODUCT_CURRENCIES.has(code)) continue;
    if (!overwrite && out[code] !== undefined) continue;
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val <= 0) continue;
    out[code] = val;
    added++;
  }
  return added;
}

async function getExchangeRates() {
  const now = Date.now();
  if (fxCache && now - fxCache.updated_at < FX_CACHE_TTL_MS) {
    return fxCache;
  }
  if (fxInFlight) return fxInFlight;
  fxInFlight = (async () => {
    const rates = Object.create(null);
    const [primary, secondary] = await Promise.all([
      fetchJsonWithTimeout("https://open.er-api.com/v6/latest/USD"),
      fetchJsonWithTimeout("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json"),
    ]);

    let source = "";
    if (primary && primary.result === "success" && collectValidRates(primary.rates, rates, true) >= 50) {
      source = "open.er-api.com";
      if (secondary && secondary.usd) {
        collectValidRates(secondary.usd, rates, false);
      }
    } else if (secondary && secondary.usd && collectValidRates(secondary.usd, rates, true) >= 50) {
      source = "fawazahmed0/currency-api";
    }

    if (!source) {
      return null;
    }

    rates.USD = 1;
    const payload = {
      base: "USD",
      rates,
      source,
      updated_at: Date.now(),
    };
    fxCache = payload;
    return payload;
  })();
  try {
    return await fxInFlight;
  } finally {
    fxInFlight = null;
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (m, s = 400) => new HttpError(s, m);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

const rand = (n = 32) => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));

async function sha256(data) {
  const buf = typeof data === "string" ? enc.encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
}
const sha256hex = async (s) =>
  [...(await sha256(s))].map((b) => b.toString(16).padStart(2, "0")).join("");

const _paymentsReadyDbs = new WeakSet();
const _adminAnalyticsReadyDbs = new WeakSet();

function detectDeviceType(uaRaw) {
  const ua = String(uaRaw || "").toLowerCase();
  if (!ua) return "unknown";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(ua)) return "mobile";
  return "desktop";
}
function isAutomatedRequest(request) {
  if (!request || !request.headers) return false;
  const purpose = String(request.headers.get("purpose") || request.headers.get("sec-purpose") || request.headers.get("x-purpose") || "").toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("prerender") || purpose.includes("preview")) return true;
  const ua = String(request.headers.get("user-agent") || "").trim();
  if (!ua) return true;
  if (/^whatsapp\//i.test(ua) && !/mozilla\//i.test(ua)) return true;
  if (/\b(googlebot|adsbot-google|mediapartners-google|apis-google|bingbot|bingpreview|msnbot|baiduspider|yandexbot|yandexrenderresourcesbot|sogou|exabot|duckduckbot|slurp|yahoo!\s*slurp|facebot|facebookexternalhit|facebookcatalog|ia_archiver|twitterbot|linkedinbot|telegrambot|discordbot|slackbot|pinterestbot|applebot|redditbot|snapchat|skypeuripreview|vkshare|qwantify|seznambot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-web|anthropic-ai|ccbot|google-extended|perplexitybot|amazonbot|meta-externalagent|headlesschrome|chrome-lighthouse|lighthouse|pagespeed|gtmetrix|ptst|phantomjs|puppeteer|playwright|selenium|uptimerobot|pingdom|pingbot|statuscake|site24x7|datadog|newrelic|betterstack|checkly|kube-probe|cloudflare-healthcheck|healthcheck|amazon-route53|scrapy|httrack|nessus|nikto|nuclei|sqlmap|zgrab|masscan|censys|shodan)\b|(?:^|\s)(curl\/|wget\/|python-requests|python-urllib|go-http-client|java\/|axios\/|node-fetch|undici|libwww-perl|httpunit|postmanruntime)|(?:[a-z0-9._-]bot(?:\/[0-9]|_bot\b|-bot\b|\s*\+https?:\/\/))/i.test(ua)) {
    return true;
  }
  return false;
}
function sanitizeVisitorId(raw) {
  const v = String(raw || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
  return v.length >= 16 ? v : "";
}
function sanitizeVisitId(raw) {
  const v = String(raw || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
  return v.length >= 12 ? v : "";
}
function visitorCookie(request, visitorId) {
  let isHttps = false;
  try { isHttps = new URL(request.url).protocol === "https:"; } catch {}
  return `pc_vid=${visitorId}; Path=/; SameSite=Lax;${isHttps ? " Secure;" : ""} Max-Age=31536000`;
}
function normalizeTsExpr(col) {
  return `(CASE WHEN ${col} IS NOT NULL AND ${col} > 0 AND ${col} < 100000000000 THEN ${col} * 1000 ELSE ${col} END)`;
}
function sanitizeTrackPath(raw) {
  const s = String(raw || "/").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!s) return "/";
  return (s.startsWith("/") ? s : "/" + s).slice(0, 200);
}
function sanitizeTrackReferrer(raw) {
  const s = String(raw || "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return (u.origin + u.pathname).slice(0, 240);
  } catch {
    return "";
  }
}

// ---------- Backblaze B2 S3 storage ----------
const B2_DEFAULT_BUCKET = "procinity-images-2026";
const B2_DEFAULT_ENDPOINT = "https://s3.eu-central-003.backblazeb2.com";
const B2_DEFAULT_REGION = "eu-central-003";
const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
const VIDEO_MAX_DURATION_SEC = 60; // 60 seconds

function getB2Config(env) {
  const keyId = env.B2_APPLICATION_KEY_ID || env.B2_KEY_ID || "";
  const key = env.B2_APPLICATION_KEY || "";
  const bucket = env.B2_BUCKET_NAME || B2_DEFAULT_BUCKET;
  const endpoint = (env.B2_ENDPOINT || B2_DEFAULT_ENDPOINT).replace(/\/+$/, "");
  const region = env.B2_REGION || B2_DEFAULT_REGION;
  return {
    keyId,
    key,
    bucket,
    endpoint,
    region,
    isConfigured: !!(keyId && key),
  };
}

async function hmacSha256(key, data) {
  const k = typeof key === "string" ? enc.encode(key) : key;
  const d = typeof data === "string" ? enc.encode(data) : data;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    k,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, d));
}

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getSignatureKey(key, dateStamp, regionName, serviceName) {
  const kDate = await hmacSha256("AWS4" + key, dateStamp);
  const kRegion = await hmacSha256(kDate, regionName);
  const kService = await hmacSha256(kRegion, serviceName);
  const kSigning = await hmacSha256(kService, "aws4_request");
  return kSigning;
}

function isAllowedB2Key(k) {
  if (typeof k !== "string" || !k) return false;
  if (k.includes("..") || k.includes("//") || k.startsWith("/") || k.endsWith("/")) return false;
  return /^(users|businesses|products|discover\/admin)\/[a-zA-Z0-9_\-\/.]+\.(jpg|jpeg|png|webp|gif)$/.test(k);
}

function isAllowedVideoKey(k) {
  if (typeof k !== "string" || !k) return false;
  if (k.includes("..") || k.includes("//") || k.startsWith("/") || k.endsWith("/")) return false;
  return /^(users|businesses|products|discover\/admin)\/[a-zA-Z0-9_\-\/.]+\.(mp4|webm)$/.test(k);
}

function isAllowedStorageKey(k) {
  return isAllowedB2Key(k) || isAllowedVideoKey(k);
}

function extractB2Key(ref) {
  if (typeof ref !== "string" || !ref) return null;
  const s = ref.trim();
  if (s.startsWith("/api/images/")) {
    const k = s.slice("/api/images/".length).replace(/^\/+/, "");
    return isAllowedB2Key(k) ? k : null;
  }
  return isAllowedB2Key(s) ? s : null;
}

function extractVideoKey(ref) {
  if (typeof ref !== "string" || !ref) return null;
  const s = ref.trim();
  if (s.startsWith("/api/videos/")) {
    const k = s.slice("/api/videos/".length).replace(/^\/+/, "");
    return isAllowedVideoKey(k) ? k : null;
  }
  return isAllowedVideoKey(s) ? s : null;
}

async function b2Fetch({ method, key, body, contentType, range, env }) {
  const conf = getB2Config(env);
  if (!conf.isConfigured) {
    throw bad("Backblaze B2 storage credentials are not configured. Set B2_APPLICATION_KEY_ID and B2_APPLICATION_KEY.", 503);
  }

  const cleanKey = key.replace(/^\/+/, "");
  const encodedKey = cleanKey.split("/").map(encodeURIComponent).join("/");
  const canonicalUri = `/${encodeURIComponent(conf.bucket)}/${encodedKey}`;
  const url = `${conf.endpoint}${canonicalUri}`;
  const host = new URL(conf.endpoint).host;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const payload = body || new Uint8Array(0);
  const payloadHash = await sha256hex(payload);

  const headersToSign = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headersToSign["content-type"] = contentType;
  }

  const sortedKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${conf.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSignatureKey(conf.key, dateStamp, conf.region, "s3");
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const authHeader = `AWS4-HMAC-SHA256 Credential=${conf.keyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const requestHeaders = new Headers();
  requestHeaders.set("Host", host);
  requestHeaders.set("x-amz-date", amzDate);
  requestHeaders.set("x-amz-content-sha256", payloadHash);
  requestHeaders.set("Authorization", authHeader);
  if (contentType) {
    requestHeaders.set("Content-Type", contentType);
  }
  if (range) {
    requestHeaders.set("Range", range);
  }

  return fetch(url, {
    method,
    headers: requestHeaders,
    body: method !== "GET" && method !== "HEAD" && payload.length > 0 ? payload : undefined,
  });
}

const _fallbackImages = new Map();

async function b2PutObject(env, key, binaryData, contentType, routePrefix = "/api/images/") {
  if (!isAllowedStorageKey(key)) throw bad("Invalid storage key.", 400);
  const conf = getB2Config(env);
  if (!conf.isConfigured) {
    if (env.IMAGE_STORE) {
      env.IMAGE_STORE.set(key, { bytes: binaryData, contentType });
    } else {
      _fallbackImages.set(key, { bytes: binaryData, contentType });
    }
    return `${routePrefix}${key}`;
  }
  const res = await b2Fetch({
    method: "PUT",
    key,
    body: binaryData,
    contentType,
    env,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`B2 PUT failed (${res.status}):`, errText);
    throw bad("Failed to upload file to Backblaze B2 storage. Check credentials and bucket name.", 502);
  }
  return `${routePrefix}${key}`;
}

async function b2DeleteObject(env, key) {
  if (!key || !isAllowedStorageKey(key)) return;
  const conf = getB2Config(env);
  if (!conf.isConfigured) {
    if (env.IMAGE_STORE) {
      env.IMAGE_STORE.delete(key);
    } else {
      _fallbackImages.delete(key);
    }
    return;
  }
  try {
    const res = await b2Fetch({ method: "DELETE", key, env });
    if (!res.ok && res.status !== 404) {
      console.warn(`B2 DELETE status ${res.status} for key ${key}`);
    }
  } catch (err) {
    console.warn(`B2 DELETE error for key ${key}:`, err.message);
  }
}

function parseImageDataUrl(str) {
  if (typeof str !== "string") return null;
  const s = str.trim();
  const match = s.match(/^data:(image\/(jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const contentType = match[1];
  const ext = match[2] === "jpeg" ? "jpg" : match[2];
  const rawBase64 = match[3];
  const binaryLen = Math.floor((rawBase64.length * 3) / 4);
  if (binaryLen > IMAGE_MAX_BYTES) {
    throw bad("Image is too large (maximum 5 MB).");
  }
  const bytes = Uint8Array.from(atob(rawBase64), (c) => c.charCodeAt(0));
  if (bytes.length > IMAGE_MAX_BYTES) {
    throw bad("Image is too large (maximum 5 MB).");
  }
  return { contentType, ext, bytes };
}

async function verifyApprovedImageReference(env, imageUrl, label = "Image") {
  const k = extractB2Key(imageUrl);
  if (!k) throw bad(`${label} has an invalid storage reference.`);
  return `/api/images/${k}`;
}

async function processImageUpload(env, val, destinationKeyPrefix, label = "Image", opts = {}) {
  if (!val) return "";
  const s = String(val).trim();
  if (s.startsWith("/api/images/")) {
    return await verifyApprovedImageReference(env, s, label);
  }
  const parsed = parseImageDataUrl(s);
  if (!parsed) {
    throw bad(`${label} is invalid. Pick a valid JPEG, PNG, WebP, or GIF image.`);
  }
  const validation = validateImageMagicBytes(parsed.bytes, parsed.contentType);
  if (!validation.valid || validation.disguised) {
    throw bad(validation.reason || `${label} is not a valid image file.`, 400);
  }
  const key = `${destinationKeyPrefix}-${crypto.randomUUID()}.${parsed.ext}`;
  // Upload directly to storage; AI moderation must not delay or block uploads.
  return await b2PutObject(env, key, parsed.bytes, validation.detectedMime || parsed.contentType);
}

// ---------- passwords (PBKDF2-SHA256, 100k iterations is the Workers maximum) ----------
async function hashPw(pw, salt = crypto.getRandomValues(new Uint8Array(16)), iter = 100000) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${b64u.enc(salt)}$${b64u.enc(bits)}`;
}
async function checkPw(pw, stored) {
  if (!stored) return false;
  const [, iter, salt, hash] = stored.split("$");
  const again = await hashPw(pw, b64u.dec(salt), +iter);
  const a = enc.encode(again.split("$")[3]);
  const b = enc.encode(hash);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

// ---------- validation ----------
const cleanEmail = (e) => {
  e = String(e || "").trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw bad("Enter a valid email address.");
  return e;
};
const cleanPw = (p) => {
  p = String(p || "");
  if (p.length < 8) throw bad("Password must be at least 8 characters.");
  if (p.length > 128) throw bad("Password is too long.");
  return p;
};
const cleanText = (v, max, label) => {
  v = String(v == null ? "" : v).trim();
  if (v.length > max) throw bad(`${label} is too long (max ${max} characters).`);
  return v;
};
const cleanPhone = (v) => {
  const p = cleanText(v, 30, "Phone number");
  if (p && !/^[+\d][\d\s\-().]{5,}$/.test(p)) throw bad("Enter a valid phone number.");
  return p;
};
const cleanOptionalEmail = (v) => {
  const e = String(v == null ? "" : v).trim().toLowerCase();
  return e ? cleanEmail(e) : "";
};
const cleanImageData = (v, label = "Image") => {
  const s = String(v == null ? "" : v).trim();
  if (!s) return "";
  if (s.startsWith("/api/images/")) {
    if (!extractB2Key(s)) throw bad(`${label} has an invalid storage reference.`);
    return s;
  }
  if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > IMAGE_MAX_BYTES * 1.4) {
    throw bad(`${label} is invalid or too large. Pick an image under 5 MB.`);
  }
  return s;
};
const cleanBusinessImages = (arr) => {
  if (arr == null) return [];
  if (!Array.isArray(arr)) throw bad("Business images must be a list.");
  if (arr.length > BIZ_IMAGE_MAX_COUNT) throw bad(`You can upload up to ${BIZ_IMAGE_MAX_COUNT} images per business.`);
  const out = [];
  for (const item of arr) {
    const cleaned = cleanImageData(item, "Business image");
    if (cleaned) out.push(cleaned);
  }
  return out;
};
const cleanPrice = (v) => {
  const n = typeof v === "number" ? v : Number(String(v == null ? "" : v).trim());
  if (!Number.isFinite(n) || n <= 0 || n > 1000000000) throw bad("Enter a valid product price greater than 0.");
  return Math.round(n * 100) / 100;
};
const parseCoordPair = (latVal, lngVal) => {
  const hasLat = latVal !== undefined && latVal !== null && String(latVal).trim() !== "";
  const hasLng = lngVal !== undefined && lngVal !== null && String(lngVal).trim() !== "";
  if (!hasLat && !hasLng) return { latitude: null, longitude: null };
  if (!hasLat || !hasLng) throw bad("Enter both latitude and longitude, or leave both blank.");
  const lat = typeof latVal === "number" ? latVal : Number(String(latVal).trim());
  const lng = typeof lngVal === "number" ? lngVal : Number(String(lngVal).trim());
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw bad("Latitude must be between -90 and 90.");
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw bad("Longitude must be between -180 and 180.");
  return {
    latitude: Math.round(lat * 1e6) / 1e6,
    longitude: Math.round(lng * 1e6) / 1e6,
  };
};
const cleanProductImages = (arr) => {
  if (!Array.isArray(arr)) throw bad("Product images must be a list.");
  if (arr.length > PRODUCT_IMAGE_MAX_COUNT) throw bad(`You can upload up to ${PRODUCT_IMAGE_MAX_COUNT} images per product.`);
  const out = [];
  for (const item of arr) {
    const cleaned = cleanImageData(item, "Product image");
    if (cleaned) out.push(cleaned);
  }
  if (!out.length) throw bad("Add at least 1 product image.");
  return out;
};
const safeParseImages = (raw) => {
  try {
    const parsed = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => typeof x === "string" && x.startsWith("/api/images/") && isAllowedB2Key(x.slice("/api/images/".length)));
  } catch {
    return [];
  }
};
const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 24);

async function uniqueHandle(env, base) {
  base = slug(base) || "user";
  let h = base;
  for (let i = 0; i < 8; i++) {
    const hit = await env.DB.prepare("SELECT 1 FROM users WHERE handle=?").bind(h).first();
    if (!hit) return h;
    h = base + Math.floor(1000 + Math.random() * 9000);
  }
  return base + rand(4).replace(/[^a-z0-9]/gi, "").toLowerCase();
}

// ---------- rate limiting ----------
async function limit(env, key, max, windowSec) {
  const now = Date.now();
  const row = await env.DB.prepare("SELECT n, reset_at FROM rate WHERE k=?").bind(key).first();
  if (!row || row.reset_at < now) {
    await env.DB.prepare("INSERT OR REPLACE INTO rate(k,n,reset_at) VALUES(?,?,?)").bind(key, 1, now + windowSec * 1000).run();
    return;
  }
  if (row.n >= max) throw bad("Too many attempts. Please wait a few minutes and try again.", 429);
  await env.DB.prepare("UPDATE rate SET n=n+1 WHERE k=?").bind(key).run();
}
async function clearLimit(env, key) {
  await env.DB.prepare("DELETE FROM rate WHERE k=?").bind(key).run();
}

// ---------- sessions ----------
function cookies(request) {
  const out = {};
  (request.headers.get("cookie") || "").split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}
function sessionCookie(request, token, maxAge) {
  let isHttps = false;
  let isCrossSiteOrIframe = false;
  try {
    const u = new URL(request.url);
    isHttps = u.protocol === "https:";
    const secSite = request.headers.get("sec-fetch-site");
    const secDest = request.headers.get("sec-fetch-dest");
    const referer = request.headers.get("referer");
    if (isHttps) {
      if (secSite === "cross-site" || secDest === "iframe") {
        isCrossSiteOrIframe = true;
      } else if (referer) {
        try {
          if (new URL(referer).origin !== u.origin) isCrossSiteOrIframe = true;
        } catch {}
      }
    }
  } catch {}

  let attrs = "Path=/; HttpOnly;";
  if (isHttps) {
    attrs += " Secure;";
    if (isCrossSiteOrIframe) {
      attrs += " SameSite=None; Partitioned;";
    } else {
      attrs += " SameSite=Lax;";
    }
  } else {
    attrs += " SameSite=Lax;";
  }
  attrs += ` Max-Age=${maxAge}`;
  return `${COOKIE}=${token}; ${attrs}`;
}
function clearSessionResponse(request, data = { ok: true }, status = 200) {
  let isHttps = false;
  try { isHttps = new URL(request.url).protocol === "https:"; } catch {}
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  if (isHttps) {
    headers.append("set-cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    headers.append("set-cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`);
  } else {
    headers.append("set-cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function socialModeCookie(request, mode) {
  let isHttps = false;
  let isCrossSiteOrIframe = false;
  try {
    const u = new URL(request.url);
    isHttps = u.protocol === "https:";
    const secSite = request.headers.get("sec-fetch-site");
    const secDest = request.headers.get("sec-fetch-dest");
    const referer = request.headers.get("referer");
    if (isHttps) {
      if (secSite === "cross-site" || secDest === "iframe") {
        isCrossSiteOrIframe = true;
      } else if (referer) {
        try {
          if (new URL(referer).origin !== u.origin) isCrossSiteOrIframe = true;
        } catch {}
      }
    }
  } catch {}
  let attrs = "Path=/; HttpOnly;";
  if (isHttps) {
    attrs += isCrossSiteOrIframe ? " Secure; SameSite=None; Partitioned;" : " Secure; SameSite=Lax;";
  } else {
    attrs += " SameSite=Lax;";
  }
  attrs += ` Max-Age=${365 * 86400}`;
  return `pc_social_mode=${mode === "placeholder" ? "placeholder" : "external"}; ${attrs}`;
}

async function startSession(env, request, userId) {
  const token = rand(32);
  const id = await sha256hex(token);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO sessions(id,user_id,created_at,expires_at,ua) VALUES(?,?,?,?,?)")
    .bind(id, userId, now, now + SESSION_DAYS * 864e5, (request.headers.get("user-agent") || "").slice(0, 200))
    .run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  return sessionCookie(request, token, SESSION_DAYS * 86400);
}
function getBootstrapEmail(env) {
  const fromEnv = env && typeof env.ADMIN_BOOTSTRAP_EMAIL === "string" ? env.ADMIN_BOOTSTRAP_EMAIL : "";
  const fromProcess =
    typeof process !== "undefined" && process && process.env && typeof process.env.ADMIN_BOOTSTRAP_EMAIL === "string"
      ? process.env.ADMIN_BOOTSTRAP_EMAIL
      : "";
  return (fromEnv || fromProcess).trim().toLowerCase();
}
async function ensureAdminBootstrap(env, dbUser, verifiedGoogle) {
  if (
    !dbUser ||
    !dbUser.email ||
    !verifiedGoogle ||
    verifiedGoogle.verified !== true ||
    typeof verifiedGoogle.sub !== "string" ||
    !verifiedGoogle.sub.trim() ||
    typeof verifiedGoogle.email !== "string"
  ) {
    return dbUser;
  }
  try {
    const bootstrapEmail = getBootstrapEmail(env);
    const userEmail = dbUser.email.trim().toLowerCase();
    const tokenEmail = verifiedGoogle.email.trim().toLowerCase();
    const tokenSub = verifiedGoogle.sub.trim();
    if (!bootstrapEmail || userEmail !== bootstrapEmail || tokenEmail !== bootstrapEmail || dbUser.google_sub !== tokenSub) {
      return dbUser;
    }
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS admin_bootstrap_log (" +
        "email TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "bootstrapped_at INTEGER NOT NULL" +
      ")"
    ).run();
    const now = Date.now();
    if (dbUser.is_admin) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO admin_bootstrap_log(email, user_id, bootstrapped_at) " +
          "SELECT ?, id, ? FROM users WHERE id=? AND is_admin=1"
      ).bind(bootstrapEmail, now, dbUser.id).run();
      return dbUser;
    }
    const batchRes = await env.DB.batch([
      env.DB.prepare(
        "UPDATE users SET is_admin=1 WHERE id=? AND lower(trim(email))=? " +
          "AND NOT EXISTS (SELECT 1 FROM admin_bootstrap_log WHERE email=?)"
      ).bind(dbUser.id, bootstrapEmail, bootstrapEmail),
      env.DB.prepare(
        "INSERT OR IGNORE INTO admin_bootstrap_log(email, user_id, bootstrapped_at) " +
          "SELECT ?, id, ? FROM users WHERE id=? AND is_admin=1"
      ).bind(bootstrapEmail, now, dbUser.id),
    ]);
    if (
      batchRes &&
      batchRes[0] &&
      batchRes[0].meta &&
      batchRes[0].meta.changes === 1 &&
      batchRes[1] &&
      batchRes[1].meta &&
      batchRes[1].meta.changes === 1
    ) {
      dbUser.is_admin = 1;
    }
  } catch (err) {
    console.error('[Admin Bootstrap Error]', err && err.message ? err.message : err);
  }
  return dbUser;
}

async function isAccountSuspended(env, userId) {
  if (!env || !env.DB || !userId) return { suspended: false, reason: "" };
  try {
    const row = await env.DB.prepare(
      "SELECT is_banned, last_reason FROM user_moderation_status WHERE user_id=?"
    ).bind(userId).first();
    if (row && Number(row.is_banned || 0) === 1) {
      return {
        suspended: true,
        reason: String(row.last_reason || "").trim() || "This account has been suspended by an administrator.",
      };
    }
  } catch {}
  return { suspended: false, reason: "" };
}

async function currentUser(env, request) {
  const token = cookies(request)[COOKIE];
  if (!token) return null;
  const id = await sha256hex(token);
  const row = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?"
  ).bind(id, Date.now()).first();
  if (!row) return null;
  if (!row.is_admin) {
    const susp = await isAccountSuspended(env, row.id);
    if (susp.suspended) return null;
  }
  return row;
}
async function requireUser(env, request) {
  const u = await currentUser(env, request);
  if (!u) throw bad("Please sign in.", 401);
  return u;
}

function isPremiumUser(u) {
  return !!(u && (u.is_admin === 1 || u.is_admin === true || u.is_premium === 1 || u.is_premium === true || u.plan === "premium"));
}
function userBizLimit(u) {
  return isPremiumUser(u) ? BIZ_MAX_PER_USER : BIZ_MAX_FREE;
}
function publicUser(u) {
  const premium = isPremiumUser(u);
  return {
    id: u.id,
    email: u.email,
    name: u.name || "",
    handle: u.handle || "",
    headline: u.headline || "",
    bio: u.bio || "",
    phone: u.phone || "",
    location: u.location || "",
    avatar: (u.avatar && typeof u.avatar === "string" && u.avatar.startsWith("/api/images/")) ? u.avatar : "",
    hasPassword: !!u.pw_hash,
    google: !!u.google_sub,
    is_premium: premium,
    is_admin: !!u.is_admin,
    is_founding_member: !!(u.is_founding_member === 1 || u.is_founding_member === true),
    founding_member_number: (Number(u.founding_member_number || 0) > 0) ? Number(u.founding_member_number) : null,
    business_limit: premium ? BIZ_MAX_PER_USER : BIZ_MAX_FREE,
    created_at: u.created_at,
  };
}
function publicBusiness(b, viewer) {
  const lat = b.latitude != null && b.latitude !== "" && Number.isFinite(Number(b.latitude)) ? Number(b.latitude) : null;
  const lng = b.longitude != null && b.longitude !== "" && Number.isFinite(Number(b.longitude)) ? Number(b.longitude) : null;
  const validCoords = lat !== null && lng !== null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const revCount = Number(b.review_count || 0);
  const avgVal = b.avg_rating != null && revCount > 0 && Number.isFinite(Number(b.avg_rating))
    ? Math.round(Number(b.avg_rating) * 10) / 10
    : null;
  return {
    id: b.id,
    user_id: b.user_id,
    name: b.name || "",
    category: b.category || "",
    location: b.location || "",
    latitude: validCoords ? lat : null,
    longitude: validCoords ? lng : null,
    phone: b.phone || "",
    email: b.email || "",
    description: b.description || "",
    logo: (b.logo && typeof b.logo === "string" && b.logo.startsWith("/api/images/")) ? b.logo : "",
    images: safeParseImages(b.images),
    owner_name: b.owner_name || "",
    owner_handle: b.owner_handle || "",
    rating: avgVal,
    review_count: revCount,
    is_owner: !!(viewer && viewer.id === b.user_id),
    created_at: b.created_at,
    updated_at: b.updated_at,
  };
}
function publicProduct(p, viewer) {
  const ownerId = p.user_id || p.business_user_id || "";
  let imgs = [];
  if (Array.isArray(p.images)) {
    imgs = p.images.filter((x) => typeof x === "string" && (x.startsWith("https://") || x.startsWith("/api/images/")));
  } else {
    imgs = safeParseImages(p.images);
    if (!imgs.length && typeof p.images === "string" && p.images.startsWith("https://")) {
      imgs = [p.images];
    }
  }
  return {
    id: p.id,
    business_id: p.business_id,
    user_id: ownerId,
    owner_name: p.owner_name || "",
    owner_handle: p.owner_handle || "",
    name: p.name || "",
    description: p.description || "",
    price: Number(p.price),
    currency: p.currency || "USD",
    category: p.category || "",
    condition: p.condition || "New",
    images: imgs,
    published: !!p.published,
    business_name: p.business_name || "",
    business_category: p.business_category || "",
    business_location: p.business_location || "",
    original_url: p.original_url || "",
    marketplace_name: p.marketplace_name || "",
    is_owner: !!(viewer && ownerId && viewer.id === ownerId),
    created_at: p.created_at,
    updated_at: p.updated_at,
  };
}
function publicBusinessPost(p, viewer) {
  return {
    id: p.id,
    business_id: p.business_id,
    user_id: p.user_id,
    content: p.content || "",
    image: (p.image && typeof p.image === "string" && p.image.startsWith("/api/images/")) ? p.image : "",
    is_owner: !!(viewer && viewer.id === p.user_id),
    created_at: p.created_at,
    updated_at: p.updated_at,
  };
}
async function passkeyList(env, userId) {
  const r = await env.DB.prepare("SELECT id,label,created_at FROM passkeys WHERE user_id=? ORDER BY created_at").bind(userId).all();
  return r.results || [];
}

async function createUser(env, { email, name, pw, googleSub }) {
  const id = crypto.randomUUID();
  const now = Date.now();
  const display = cleanText(name, 60, "Name") || email.split("@")[0];
  const handle = await uniqueHandle(env, display);
  await env.DB.prepare(
    "INSERT INTO users(id,email,name,handle,pw_hash,google_sub,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)"
  ).bind(id, email, display, handle, pw ? await hashPw(pw) : null, googleSub || null, "{}", now, now).run();
  return id;
}
async function ensureAnalyticsAttributionTables(env) {
  if (!env || !env.DB) return;
  try {
    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS registration_events (user_id TEXT PRIMARY KEY,visitor_id TEXT NOT NULL DEFAULT '',visit_id TEXT NOT NULL DEFAULT '',auth_method TEXT NOT NULL,created_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_registration_events_created ON registration_events(created_at DESC)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_registration_events_visitor ON registration_events(visitor_id)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS analytics_counters (day TEXT NOT NULL,metric TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,metric))"),
    ]);
  } catch (err) {
    console.warn("[Analytics Attribution Init]", String((err && err.message) || err));
  }
}
async function recordRegistrationEvent(env, request, { userId, visitorId, visitId, authMethod, createdAt, isAdmin }) {
  if (!env || !env.DB || !userId) return;
  try {
    await ensureAnalyticsAttributionTables(env);
    const cookieVid = request ? cookies(request).pc_vid : "";
    const vid = sanitizeVisitorId(visitorId || cookieVid);
    let vsid = sanitizeVisitId(visitId);
    const method = String(authMethod || "Unknown").slice(0, 40);
    const ts = Number(createdAt) > 0 ? Number(createdAt) : Date.now();
    const adminFlag = isAdmin ? 1 : 0;
    const ua = request ? String(request.headers.get("user-agent") || "").slice(0, 240) : "";
    const deviceType = detectDeviceType(ua);
    if (vid && !vsid) {
      const dayBucket = new Date(ts).toISOString().slice(0, 10);
      vsid = "v_" + (await sha256hex(vid + ":" + dayBucket)).slice(0, 28);
    }
    await env.DB.prepare(
      "INSERT OR IGNORE INTO registration_events(user_id,visitor_id,visit_id,auth_method,created_at) VALUES(?,?,?,?,?)"
    ).bind(String(userId), vid, vsid, method, ts).run();
    if (vid) {
      await env.DB.prepare(
        "INSERT INTO site_visitors(visitor_id,first_seen_at,last_seen_at,visit_count,is_admin_seen,last_user_id,last_device_type) VALUES(?,?,?,1,?,?,?) " +
        "ON CONFLICT(visitor_id) DO UPDATE SET last_seen_at=excluded.last_seen_at,is_admin_seen=excluded.is_admin_seen,last_user_id=excluded.last_user_id,last_device_type=CASE WHEN excluded.last_device_type<>'unknown' THEN excluded.last_device_type ELSE site_visitors.last_device_type END"
      ).bind(vid, ts, ts, adminFlag, String(userId), deviceType).run().catch(() => {});
      if (vsid) {
        const upVisit = await env.DB.prepare(
          "UPDATE site_visits SET user_id=CASE WHEN COALESCE(user_id,'')='' THEN ? ELSE user_id END, is_authenticated=1, is_admin=CASE WHEN ?=1 THEN 1 ELSE 0 END, last_seen_at=MAX(last_seen_at,?) WHERE visit_id=? AND visitor_id=?"
        ).bind(String(userId), adminFlag, ts, vsid, vid).run().catch(() => null);
        if (!upVisit || !upVisit.meta || Number(upVisit.meta.changes) === 0) {
          await env.DB.prepare(
            "INSERT OR IGNORE INTO site_visits(visit_id,visitor_id,user_id,is_authenticated,is_admin,is_returning,device_type,path,referrer,user_agent,page_views,first_seen_at,last_seen_at) VALUES(?,?,?,1,?,0,?,'/','',?,1,?,?)"
          ).bind(vsid, vid, String(userId), adminFlag, deviceType, ua, ts, ts).run().catch(() => {});
        }
      }
    }
  } catch (err) {
    console.warn("[Registration Attribution]", String((err && err.message) || err));
  }
}
async function incrementAnalyticsCounter(env, metric, amount = 1) {
  if (!env || !env.DB || !metric) return;
  try {
    const dayKey = new Date().toISOString().slice(0, 10);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS analytics_counters (day TEXT NOT NULL,metric TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,metric))").run();
    await env.DB.prepare(
      "INSERT INTO analytics_counters(day,metric,count) VALUES(?,?,?) ON CONFLICT(day,metric) DO UPDATE SET count=analytics_counters.count+excluded.count"
    ).bind(dayKey, String(metric).slice(0, 64), Math.max(1, Number(amount) || 1)).run();
  } catch {}
}
function isAnalyticsExcludedAdmin(env, user) {
  if (!user) return false;
  if (user.is_admin === 1 || user.is_admin === true) return true;
  const bootstrapEmail = getBootstrapEmail(env);
  if (bootstrapEmail && typeof user.email === "string" && user.email.trim().toLowerCase() === bootstrapEmail) {
    return true;
  }
  return false;
}
async function markAdminAnalyticsExcluded(env, request, user, rawVisitorId = "") {
  if (!env || !env.DB || !isAnalyticsExcludedAdmin(env, user)) return;
  try {
    const userId = String(user.id || "").trim();
    const cookieVid = request ? (cookies(request).pc_vid || "") : "";
    const visitorId = sanitizeVisitorId(rawVisitorId || cookieVid);
    if (!userId && !visitorId) return;
    await env.DB.prepare(
      "UPDATE site_visits SET is_admin=1,user_id=CASE WHEN COALESCE(user_id,'')='' THEN ? ELSE user_id END " +
      "WHERE (?<>'' AND user_id=?) OR (?<>'' AND visitor_id=? AND (COALESCE(user_id,'')='' OR user_id=?))"
    ).bind(userId, userId, userId, visitorId, visitorId, userId).run().catch(() => {});
    await env.DB.prepare(
      "UPDATE site_page_view_events SET is_admin=1,user_id=CASE WHEN COALESCE(user_id,'')='' THEN ? ELSE user_id END " +
      "WHERE (?<>'' AND user_id=?) OR (?<>'' AND visitor_id=? AND (COALESCE(user_id,'')='' OR user_id=?))"
    ).bind(userId, userId, userId, visitorId, visitorId, userId).run().catch(() => {});
    await env.DB.prepare(
      "UPDATE site_usage_sessions SET is_admin=1,user_id=CASE WHEN COALESCE(user_id,'')='' THEN ? ELSE user_id END " +
      "WHERE (?<>'' AND user_id=?) OR (?<>'' AND visitor_id=? AND (COALESCE(user_id,'')='' OR user_id=?))"
    ).bind(userId, userId, userId, visitorId, visitorId, userId).run().catch(() => {});
    if (visitorId) {
      await env.DB.prepare("UPDATE site_usage_daily SET is_admin=1 WHERE visitor_id=?").bind(visitorId).run().catch(() => {});
      await env.DB.prepare(
        "UPDATE site_visitors SET is_admin_seen=1,last_user_id=CASE WHEN ?<>'' THEN ? ELSE last_user_id END WHERE visitor_id=?"
      ).bind(userId, userId, visitorId).run().catch(() => {});
    }
  } catch {}
}

// ---------- email (Resend) ----------
async function sendMail(env, to, subject, text) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
  });
  return r.ok;
}

// ---------- WebAuthn helpers ----------
function derToRaw(der) {
  // ECDSA signature DER -> r||s (64 bytes) for WebCrypto
  let i = 2;
  if (der[1] & 0x80) i += der[1] & 0x7f;
  if (der[i] !== 0x02) throw new Error("bad sig");
  let rl = der[i + 1];
  let r = der.slice(i + 2, i + 2 + rl);
  i = i + 2 + rl;
  if (der[i] !== 0x02) throw new Error("bad sig");
  let sl = der[i + 1];
  let s = der.slice(i + 2, i + 2 + sl);
  const fix = (x) => {
    while (x.length > 32 && x[0] === 0) x = x.slice(1);
    const o = new Uint8Array(32);
    o.set(x, 32 - x.length);
    return o;
  };
  const out = new Uint8Array(64);
  out.set(fix(r), 0);
  out.set(fix(s), 32);
  return out;
}
async function importPasskey(spki, alg) {
  if (alg === -7) return crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  if (alg === -257) return crypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  throw bad("Unsupported passkey type.");
}
async function takeChallenge(env, challenge, kind) {
  const row = await env.DB.prepare("SELECT * FROM challenges WHERE challenge=?").bind(challenge).first();
  if (row) await env.DB.prepare("DELETE FROM challenges WHERE challenge=?").bind(challenge).run();
  if (!row || row.kind !== kind || row.expires_at < Date.now()) throw bad("That request expired. Please try again.");
  return row;
}
async function saveChallenge(env, kind, userId) {
  const challenge = rand(32);
  const now = Date.now();
  await env.DB.prepare("DELETE FROM challenges WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare("INSERT INTO challenges(challenge,kind,user_id,expires_at) VALUES(?,?,?,?)")
    .bind(challenge, kind, userId || null, now + 5 * 60 * 1000).run();
  return challenge;
}
function checkClientData(cdB64, url, type) {
  let cd;
  try {
    cd = JSON.parse(dec.decode(b64u.dec(cdB64)));
  } catch {
    throw bad("Invalid passkey response.");
  }
  if (cd.type !== type) throw bad("Invalid passkey response.");
  if (cd.origin !== url.origin) throw bad("Passkey origin mismatch.");
  return cd;
}

const _bpReadyDbs = new WeakSet();
async function ensureAdminDiscoverPostsTable(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_discover_posts (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,caption TEXT NOT NULL DEFAULT '',image_url TEXT NOT NULL DEFAULT '',creator_name TEXT NOT NULL DEFAULT '',creator_url TEXT NOT NULL DEFAULT '',original_url TEXT NOT NULL DEFAULT '',business_name TEXT NOT NULL DEFAULT '',business_id TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT 'Discover',location TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active')").run();
}

async function ensureBusinessPostsTable(env) {
  if (!env || !env.DB || _bpReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_posts (" +
        "id TEXT PRIMARY KEY," +
        "business_id TEXT NOT NULL," +
        "user_id TEXT NOT NULL," +
        "content TEXT NOT NULL," +
        "image TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_posts_biz_created ON business_posts(business_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_posts_user ON business_posts(user_id)"),
  ]);
  _bpReadyDbs.add(env.DB);
}

const _dvReadyDbs = new WeakSet();
async function ensureDiscoverVideoBusinessSchema(env) {
  if (!env || !env.DB || _dvReadyDbs.has(env.DB)) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_videos (" +
        "id TEXT PRIMARY KEY," +
        "source_provider TEXT NOT NULL DEFAULT 'wikimedia_commons'," +
        "page_id INTEGER," +
        "source_title TEXT NOT NULL DEFAULT ''," +
        "source_url TEXT NOT NULL DEFAULT ''," +
        "caption TEXT NOT NULL," +
        "category TEXT NOT NULL DEFAULT 'Shops'," +
        "location TEXT NOT NULL DEFAULT ''," +
        "thumbnail_url TEXT NOT NULL DEFAULT ''," +
        "video_url TEXT NOT NULL," +
        "video_url_low TEXT NOT NULL DEFAULT ''," +
        "mime_type TEXT NOT NULL DEFAULT 'video/webm'," +
        "width INTEGER NOT NULL DEFAULT 640," +
        "height INTEGER NOT NULL DEFAULT 360," +
        "duration_sec INTEGER NOT NULL DEFAULT 15," +
        "author TEXT NOT NULL DEFAULT ''," +
        "license_name TEXT NOT NULL DEFAULT ''," +
        "license_url TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "business_name TEXT NOT NULL DEFAULT ''," +
        "business_category TEXT NOT NULL DEFAULT ''," +
        "business_url TEXT NOT NULL DEFAULT ''," +
        "creator_url TEXT NOT NULL DEFAULT ''," +
        "procinity_business_id TEXT NOT NULL DEFAULT ''," +
        "verification_status TEXT NOT NULL DEFAULT 'unverified'," +
        "verification_source TEXT NOT NULL DEFAULT ''," +
        "owner_user_id TEXT," +
        "upstream_platform TEXT NOT NULL DEFAULT ''," +
        "upstream_post_ref TEXT NOT NULL DEFAULT ''," +
        "upstream_video_url TEXT NOT NULL DEFAULT ''," +
        "upstream_video_url_low TEXT NOT NULL DEFAULT ''," +
        "upstream_thumb_url TEXT NOT NULL DEFAULT ''," +
        "upstream_headers TEXT NOT NULL DEFAULT ''," +
        "failure_count INTEGER NOT NULL DEFAULT 0," +
        "last_verified_at INTEGER NOT NULL DEFAULT 0," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ).run();
    const info = await env.DB.prepare("PRAGMA table_info(discover_videos)").all();
    const cols = new Set((info.results || []).map((c) => c.name));
    const missingCols = [
      ["business_name", "TEXT DEFAULT ''"],
      ["business_category", "TEXT DEFAULT ''"],
      ["business_url", "TEXT DEFAULT ''"],
      ["creator_url", "TEXT DEFAULT ''"],
      ["procinity_business_id", "TEXT DEFAULT ''"],
      ["verification_status", "TEXT DEFAULT 'unverified'"],
      ["verification_source", "TEXT DEFAULT ''"],
      ["owner_user_id", "TEXT"],
      ["upstream_platform", "TEXT DEFAULT ''"],
      ["upstream_post_ref", "TEXT DEFAULT ''"],
      ["upstream_video_url", "TEXT DEFAULT ''"],
      ["upstream_video_url_low", "TEXT DEFAULT ''"],
      ["upstream_thumb_url", "TEXT DEFAULT ''"],
      ["upstream_headers", "TEXT DEFAULT ''"],
      ["product_id", "TEXT DEFAULT ''"],
    ];
    for (const [col, def] of missingCols) {
      if (!cols.has(col)) {
        await env.DB.prepare(`ALTER TABLE discover_videos ADD COLUMN ${col} ${def}`).run();
      }
    }
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_discover_videos_procinity_biz ON discover_videos(procinity_business_id)").run();
  } catch (e) {
    console.warn("[Discover Videos Schema Warning]", e && e.message ? e.message : e);
  }
  _dvReadyDbs.add(env.DB);
}

const _dvaReadyDbs = new WeakSet();
async function ensureDiscoverVideoAnalyticsTable(env) {
  if (!env || !env.DB || _dvaReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_video_analytics (" +
        "video_id TEXT NOT NULL," +
        "business_id TEXT NOT NULL," +
        "viewer_key TEXT NOT NULL," +
        "qualified_view INTEGER NOT NULL DEFAULT 0," +
        "watch_duration_sec REAL NOT NULL DEFAULT 0," +
        "liked INTEGER NOT NULL DEFAULT 0," +
        "commented INTEGER NOT NULL DEFAULT 0," +
        "profile_visit INTEGER NOT NULL DEFAULT 0," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "PRIMARY KEY (video_id, viewer_key)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_disc_vid_analytics_biz ON discover_video_analytics(business_id, updated_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_disc_vid_analytics_vid ON discover_video_analytics(video_id, updated_at DESC)"),
  ]);
  _dvaReadyDbs.add(env.DB);
}

const _leadsReadyDbs = new WeakSet();
async function ensureBusinessLeadsTable(env) {
  if (!env || !env.DB || _leadsReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_leads (" +
        "id TEXT PRIMARY KEY," +
        "business_id TEXT NOT NULL," +
        "customer_name TEXT NOT NULL DEFAULT 'Valued Customer'," +
        "customer_email TEXT NOT NULL DEFAULT ''," +
        "customer_phone TEXT NOT NULL DEFAULT ''," +
        "source TEXT NOT NULL DEFAULT 'discover'," +
        "inquiry_text TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'New'," +
        "notes TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_leads_biz ON business_leads(business_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_leads_status ON business_leads(business_id, status)"),
  ]);
  _leadsReadyDbs.add(env.DB);
}

const LEAD_STATUSES = new Set(["New", "Contacted", "Interested", "Converted", "Closed"]);
const LEAD_SOURCES = new Set(["discover", "profile", "video", "shopping", "search", "direct", "manual", "referral"]);
const BIZ_EVENT_TYPES = new Set(["profile_visit", "whatsapp_click", "phone_click", "email_click", "website_click", "procinity_message", "inquiry", "search_appearance", "direct_search"]);
const REVIEW_REPORT_REASONS = new Set(["spam", "fake", "abusive", "inappropriate", "off_topic", "other"]);
const TX_PAYMENT_METHODS = new Set(["mobile_money", "card", "cash_on_delivery", "cash"]);
const TX_ORDER_STATUSES = new Set(["pending", "processing", "completed", "cancelled", "refunded"]);
const TX_PAYMENT_STATUSES = new Set(["pending", "paid", "failed", "cancelled", "refunded"]);

const _bizEventsReadyDbs = new WeakSet();
async function ensureBusinessAnalyticsEventsTable(env) {
  if (!env || !env.DB || _bizEventsReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_analytics_events (" +
        "id TEXT PRIMARY KEY," +
        "business_id TEXT NOT NULL," +
        "event_type TEXT NOT NULL," +
        "source TEXT NOT NULL DEFAULT 'profile'," +
        "viewer_key TEXT NOT NULL DEFAULT ''," +
        "video_id TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_biz_events_biz_created ON business_analytics_events(business_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_biz_events_type_created ON business_analytics_events(business_id, event_type, created_at DESC)"),
  ]);
  _bizEventsReadyDbs.add(env.DB);
}

const _bizReviewsReadyDbs = new WeakSet();
async function ensureBusinessReviewsTables(env) {
  if (!env || !env.DB || _bizReviewsReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_reviews (" +
        "id TEXT PRIMARY KEY," +
        "business_id TEXT NOT NULL," +
        "user_id TEXT NOT NULL," +
        "rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5)," +
        "title TEXT NOT NULL DEFAULT ''," +
        "comment TEXT NOT NULL," +
        "order_id TEXT NOT NULL DEFAULT ''," +
        "verified_purchase INTEGER NOT NULL DEFAULT 0," +
        "owner_reply TEXT NOT NULL DEFAULT ''," +
        "owner_reply_at INTEGER," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "UNIQUE(business_id, user_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_reviews_biz ON business_reviews(business_id, status, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_reviews_user ON business_reviews(user_id, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_review_reports (" +
        "id TEXT PRIMARY KEY," +
        "review_id TEXT NOT NULL," +
        "business_id TEXT NOT NULL," +
        "reporter_user_id TEXT NOT NULL," +
        "reason TEXT NOT NULL," +
        "details TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'open'," +
        "created_at INTEGER NOT NULL," +
        "UNIQUE(review_id, reporter_user_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_business_review_reports_biz ON business_review_reports(business_id, created_at DESC)"),
  ]);
  _bizReviewsReadyDbs.add(env.DB);
}

const _bizTxReadyDbs = new WeakSet();
async function ensureBusinessTransactionsTable(env) {
  if (!env || !env.DB || _bizTxReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS business_transactions (" +
        "id TEXT PRIMARY KEY," +
        "reference TEXT NOT NULL UNIQUE," +
        "business_id TEXT NOT NULL," +
        "product_id TEXT NOT NULL DEFAULT ''," +
        "buyer_user_id TEXT NOT NULL," +
        "buyer_name TEXT NOT NULL DEFAULT ''," +
        "delivery_mode TEXT NOT NULL DEFAULT 'Delivery'," +
        "delivery_address TEXT NOT NULL DEFAULT ''," +
        "item_title TEXT NOT NULL," +
        "item_type TEXT NOT NULL DEFAULT 'product'," +
        "quantity INTEGER NOT NULL DEFAULT 1," +
        "unit_amount REAL NOT NULL," +
        "total_amount REAL NOT NULL," +
        "currency TEXT NOT NULL DEFAULT 'USD'," +
        "payment_method TEXT NOT NULL DEFAULT 'mobile_money'," +
        "payment_reference TEXT NOT NULL DEFAULT ''," +
        "payment_status TEXT NOT NULL DEFAULT 'pending'," +
        "order_status TEXT NOT NULL DEFAULT 'pending'," +
        "notes TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "paid_at INTEGER" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_biz_tx_biz_created ON business_transactions(business_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_biz_tx_buyer_created ON business_transactions(buyer_user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_biz_tx_status ON business_transactions(business_id, payment_status, order_status)"),
  ]);
  _bizTxReadyDbs.add(env.DB);
}

const _tableBookingsReadyDbs = new WeakSet();
async function ensureTableBookingsTable(env) {
  if (!env || !env.DB || _tableBookingsReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS table_bookings (" +
        "id TEXT PRIMARY KEY," +
        "reference TEXT NOT NULL UNIQUE," +
        "viewer_key TEXT NOT NULL DEFAULT ''," +
        "user_id TEXT NOT NULL DEFAULT ''," +
        "restaurant_id TEXT NOT NULL," +
        "restaurant_name TEXT NOT NULL," +
        "restaurant_location TEXT NOT NULL DEFAULT ''," +
        "booking_url TEXT NOT NULL DEFAULT ''," +
        "booking_date TEXT NOT NULL," +
        "booking_time TEXT NOT NULL," +
        "guests INTEGER NOT NULL DEFAULT 2," +
        "notes TEXT NOT NULL DEFAULT ''," +
        "guest_name TEXT NOT NULL," +
        "guest_phone TEXT NOT NULL," +
        "guest_email TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'Confirmed'," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_table_bookings_viewer ON table_bookings(viewer_key, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_table_bookings_user ON table_bookings(user_id, created_at DESC)"),
  ]);
  _tableBookingsReadyDbs.add(env.DB);
}

function cleanHttpUrl(v, label = "URL", required = false) {
  const s = String(v || "").trim();
  if (!s) {
    if (required) throw bad(`${label} is required.`);
    return "";
  }
  if (s.length > 1000) throw bad(`${label} is too long.`);
  if (!/^https:\/\/[^\s]+$/i.test(s)) throw bad(`${label} must start with https://`);
  return s;
}

function cleanVideoSourceUrl(v, bizId) {
  const s = String(v || "").trim();
  if (!s) throw bad("Upload a short video file or enter an https:// video URL.");
  if (s.length > 1000) throw bad("Video URL is too long.");
  if (s.startsWith("/api/videos/")) {
    const k = extractVideoKey(s);
    if (!k || (bizId && !k.startsWith(`businesses/${bizId}/videos/`))) {
      throw bad("You do not have permission to use this video reference.", 403);
    }
    return `/api/videos/${k}`;
  }
  if (!/^https:\/\/[^\s]+$/i.test(s)) throw bad("Video URL must start with https:// or be uploaded via Procinity.");
  return s;
}

function cleanVideoThumbUrl(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  if (s.length > 1000) throw bad("Thumbnail URL is too long.");
  if (s.startsWith("/api/images/") || s.startsWith("/images/") || s.startsWith("/assets/")) return s;
  if (/^https:\/\/[^\s]+$/i.test(s)) return s;
  throw bad("Thumbnail must be an https:// URL or uploaded image.");
}

const _savedBlockedReadyDbs = new WeakSet();
async function ensureSavedAndBlockedTables(env) {
  if (!env || !env.DB || _savedBlockedReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS saved_items (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "item_type TEXT NOT NULL DEFAULT 'business'," +
        "item_id TEXT NOT NULL," +
        "item_key TEXT NOT NULL DEFAULT ''," +
        "title TEXT NOT NULL DEFAULT ''," +
        "subtitle TEXT NOT NULL DEFAULT ''," +
        "image TEXT NOT NULL DEFAULT ''," +
        "data_json TEXT NOT NULL DEFAULT '{}'," +
        "created_at INTEGER NOT NULL," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE," +
        "UNIQUE(user_id, item_type, item_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_saved_items_user ON saved_items(user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_saved_items_user_type ON saved_items(user_id, item_type, item_id)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS blocked_entities (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "entity_type TEXT NOT NULL DEFAULT 'business'," +
        "entity_id TEXT NOT NULL," +
        "entity_key TEXT NOT NULL DEFAULT ''," +
        "name TEXT NOT NULL DEFAULT ''," +
        "details TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE," +
        "UNIQUE(user_id, entity_type, entity_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_blocked_entities_user ON blocked_entities(user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_blocked_entities_user_type ON blocked_entities(user_id, entity_type, entity_id)"),
  ]);
  _savedBlockedReadyDbs.add(env.DB);
}

const _conversationsReadyDbs = new WeakSet();
async function ensureConversationsTables(env) {
  if (!env || !env.DB || _conversationsReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS conversations (" +
        "id TEXT PRIMARY KEY," +
        "user1_id TEXT NOT NULL," +
        "user2_id TEXT NOT NULL," +
        "business_id TEXT," +
        "last_message_text TEXT NOT NULL DEFAULT ''," +
        "last_message_at INTEGER NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE," +
        "FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE," +
        "UNIQUE(user1_id, user2_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_conversations_user1 ON conversations(user1_id, last_message_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_conversations_user2 ON conversations(user2_id, last_message_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS direct_messages (" +
        "id TEXT PRIMARY KEY," +
        "conversation_id TEXT NOT NULL," +
        "sender_id TEXT NOT NULL," +
        "recipient_id TEXT NOT NULL," +
        "text TEXT NOT NULL," +
        "read_at INTEGER," +
        "created_at INTEGER NOT NULL," +
        "FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE," +
        "FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE," +
        "FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_direct_messages_convo ON direct_messages(conversation_id, created_at ASC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_direct_messages_recipient_unread ON direct_messages(recipient_id, read_at) WHERE read_at IS NULL"),
  ]);
  _conversationsReadyDbs.add(env.DB);
}

const _shoppingDestReadyDbs = new WeakSet();
async function ensureShoppingDestinationTables(env) {
  if (!env || !env.DB || _shoppingDestReadyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS shopping_message_destinations (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL UNIQUE," +
        "phone_hash TEXT NOT NULL UNIQUE," +
        "verified_by_user INTEGER NOT NULL DEFAULT 0," +
        "verified_at INTEGER," +
        "active INTEGER NOT NULL DEFAULT 0," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL," +
        "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_shopping_dest_active ON shopping_message_destinations(active, verified_by_user)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_shopping_dest_phone_hash ON shopping_message_destinations(phone_hash)"),
  ]);
  _shoppingDestReadyDbs.add(env.DB);
}

function normalizeShoppingPhone(raw) {
  if (raw == null) return "";
  let s = String(raw).trim();
  if (!s) return "";
  if (/[a-zA-Z]/.test(s)) return "";
  if (s.startsWith("+")) {
    s = s.slice(1).replace(/\D/g, "");
    if (s.startsWith("0")) return "";
  } else if (s.startsWith("00")) {
    s = s.slice(2).replace(/\D/g, "");
    if (!s || s.startsWith("0")) return "";
  } else {
    const digitsOnly = s.replace(/\D/g, "");
    if (/^07\d{8}$/.test(digitsOnly)) {
      s = "256" + digitsOnly.slice(1);
    } else if (/^7\d{8}$/.test(digitsOnly)) {
      s = "256" + digitsOnly;
    } else {
      s = digitsOnly;
    }
  }
  if (!/^\d{7,15}$/.test(s)) return "";
  return s;
}

async function hashShoppingPhone(canonicalDigits) {
  if (!canonicalDigits) return "";
  return sha256hex("procinity:shopping-dest:v1:" + canonicalDigits);
}

function getConfiguredShoppingPhone(env) {
  const fromEnv = env && typeof env.SHOPPING_MESSAGE_PHONE === "string" ? env.SHOPPING_MESSAGE_PHONE : "";
  const fromProcess =
    typeof process !== "undefined" && process && process.env && typeof process.env.SHOPPING_MESSAGE_PHONE === "string"
      ? process.env.SHOPPING_MESSAGE_PHONE
      : "";
  return normalizeShoppingPhone(fromEnv || fromProcess);
}

function getConfiguredShoppingOwnerEmail(env) {
  const fromEnv = env && typeof env.SHOPPING_MESSAGE_OWNER_EMAIL === "string" ? env.SHOPPING_MESSAGE_OWNER_EMAIL : "";
  const fromProcess =
    typeof process !== "undefined" && process && process.env && typeof process.env.SHOPPING_MESSAGE_OWNER_EMAIL === "string"
      ? process.env.SHOPPING_MESSAGE_OWNER_EMAIL
      : "";
  return String(fromEnv || fromProcess || "edrine638@gmail.com").trim().toLowerCase();
}

function isShoppingDestOwnerEligible(env, user, canonicalPhone) {
  if (!user || !user.id) return false;
  if (Number(user.is_admin || 0) === 1 || user.is_admin === true) return true;
  const bootstrapEmail = getBootstrapEmail(env);
  const userEmail = String(user.email || "").trim().toLowerCase();
  if (bootstrapEmail && userEmail && userEmail === bootstrapEmail) return true;
  const configuredCanonical = getConfiguredShoppingPhone(env);
  if (!bootstrapEmail && configuredCanonical && canonicalPhone && configuredCanonical === canonicalPhone && !!(user.google_sub || user.pw_hash)) {
    return true;
  }
  return false;
}

async function verifyAndSyncShoppingDestination(env, user, opts = {}) {
  await ensureShoppingDestinationTables(env);
  await ensureModerationTables(env);
  const standing = await checkUserModerationStanding(env, user.id);
  if (!standing.allowed) throw bad(standing.reason, 403);

  const rawInput = opts.phone !== undefined ? String(opts.phone || "").trim() : String(user.phone || "").trim();
  const canonical = normalizeShoppingPhone(rawInput);
  if (!canonical) throw bad("Enter a valid phone number.", 400);

  const configuredCanonical = getConfiguredShoppingPhone(env);
  if (configuredCanonical && canonical !== configuredCanonical) {
    throw bad("Phone number does not match the configured store account.", 403);
  }
  if (!isShoppingDestOwnerEligible(env, user, canonical)) {
    throw bad("Your account is not authorized to activate global Shopping messaging.", 403);
  }

  const phoneHash = await hashShoppingPhone(canonical);

  // Prevent duplicate account claims on the same normalized phone number
  const otherUsers = await env.DB.prepare(
    "SELECT id, phone FROM users WHERE id<>? AND TRIM(COALESCE(phone,''))<>''"
  ).bind(user.id).all();
  for (const row of otherUsers.results || []) {
    if (normalizeShoppingPhone(row.phone) === canonical) {
      throw bad("This phone number is already associated with another account.", 409);
    }
  }

  const existingOtherDest = await env.DB.prepare(
    "SELECT id, user_id FROM shopping_message_destinations WHERE user_id<>? AND active=1 LIMIT 1"
  ).bind(user.id).first();
  if (existingOtherDest) {
    throw bad("Another verified account is already active for Shopping messaging.", 409);
  }

  const existingHashRow = await env.DB.prepare(
    "SELECT id, user_id FROM shopping_message_destinations WHERE phone_hash=? AND user_id<>? LIMIT 1"
  ).bind(phoneHash, user.id).first();
  if (existingHashRow) {
    throw bad("This phone identifier is already linked to another account.", 409);
  }

  const now = Date.now();
  const shouldUpdatePhone = opts.updateProfilePhone !== false && (!user.phone || normalizeShoppingPhone(user.phone) !== canonical);
  if (shouldUpdatePhone && rawInput) {
    const safePhone = cleanPhone(rawInput);
    await env.DB.prepare("UPDATE users SET phone=?, updated_at=? WHERE id=?").bind(safePhone, now, user.id).run();
  }

  const destId = "shdest_" + crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO shopping_message_destinations(id, user_id, phone_hash, verified_by_user, verified_at, active, created_at, updated_at) " +
    "VALUES(?,?,?,1,?,1,?,?) " +
    "ON CONFLICT(user_id) DO UPDATE SET phone_hash=excluded.phone_hash, verified_by_user=1, verified_at=excluded.verified_at, active=1, updated_at=excluded.updated_at"
  ).bind(destId, user.id, phoneHash, now, now, now).run();

  return { ok: true, verified: true, active: true };
}

async function resolveVerifiedShoppingDestination(env) {
  await ensureConversationsTables(env);
  await ensureModerationTables(env);
  await ensureShoppingDestinationTables(env);

  const configuredCanonical = getConfiguredShoppingPhone(env);
  const configuredHash = configuredCanonical ? await hashShoppingPhone(configuredCanonical) : "";
  const bootstrapEmail = getBootstrapEmail(env);
  const shoppingOwnerEmail = getConfiguredShoppingOwnerEmail(env);

  // Shopping placeholder listings route to the explicitly configured store owner.
  // Resolve by email on the server so the address is never exposed in client data.
  if (shoppingOwnerEmail) {
    const owner = await env.DB.prepare(
      "SELECT u.id, u.email, u.name, u.handle, u.avatar, u.headline, u.location, u.phone AS user_phone, u.state, u.google_sub, u.pw_hash, u.is_admin, " +
      "COALESCE(ums.is_banned,0) AS is_banned " +
      "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
      "WHERE lower(trim(u.email))=? LIMIT 1"
    ).bind(shoppingOwnerEmail).first();
    if (owner) {
      if (Number(owner.is_banned || 0) === 1) return { ok: false, reason: "account_unavailable" };
      return { ok: true, user: owner };
    }
  }

  const rows = await env.DB.prepare(
    "SELECT d.id AS dest_id, d.user_id, d.phone_hash, d.verified_by_user, d.active, " +
    "u.id, u.email, u.name, u.handle, u.avatar, u.headline, u.location, u.phone AS user_phone, u.state, u.google_sub, u.pw_hash, u.is_admin, " +
    "COALESCE(ums.is_banned,0) AS is_banned " +
    "FROM shopping_message_destinations d " +
    "INNER JOIN users u ON u.id=d.user_id " +
    "LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
    "WHERE d.active=1 AND d.verified_by_user=1 LIMIT 2"
  ).all();

  const candidates = rows.results || [];
  if (candidates.length === 1) {
    const dest = candidates[0];
    if (Number(dest.is_banned || 0) === 1) {
      return { ok: false, reason: "account_unavailable" };
    }
    if (configuredHash && dest.phone_hash !== configuredHash) {
      await env.DB.prepare("UPDATE shopping_message_destinations SET active=0, updated_at=? WHERE id=?").bind(Date.now(), dest.dest_id).run();
      return { ok: false, reason: "verification_required" };
    }
    const profileCanon = normalizeShoppingPhone(dest.user_phone);
    if (profileCanon) {
      const profileHash = await hashShoppingPhone(profileCanon);
      if (profileHash !== dest.phone_hash) {
        await env.DB.prepare("UPDATE shopping_message_destinations SET active=0, updated_at=? WHERE id=?").bind(Date.now(), dest.dest_id).run();
        return { ok: false, reason: "verification_required" };
      }
    }
    if (bootstrapEmail && String(dest.email || "").trim().toLowerCase() !== bootstrapEmail && Number(dest.is_admin || 0) !== 1) {
      return { ok: false, reason: "verification_required" };
    }
    return { ok: true, user: dest };
  }

  if (candidates.length > 1) {
    return { ok: false, reason: "ambiguous_destination" };
  }

  return { ok: false, reason: "verification_required" };
}

const _bizCoordsReadyDbs = new WeakSet();
async function ensureBusinessCoordsColumns(env) {
  if (!env || !env.DB || _bizCoordsReadyDbs.has(env.DB)) return;
  try {
    const info = await env.DB.prepare("PRAGMA table_info(businesses)").all();
    const cols = new Set((info.results || []).map((c) => c.name));
    if (!cols.has("latitude")) {
      await env.DB.prepare("ALTER TABLE businesses ADD COLUMN latitude REAL").run();
    }
    if (!cols.has("longitude")) {
      await env.DB.prepare("ALTER TABLE businesses ADD COLUMN longitude REAL").run();
    }
  } catch (err) {
    const msg = String((err && err.message) || "");
    if (!msg.includes("duplicate column")) throw err;
  }
  _bizCoordsReadyDbs.add(env.DB);
}

// ---------- routes ----------
async function handle(request, env, url, ctx = null) {
  if (!env.DB) throw bad("The database is not connected yet. Add the D1 binding named DB.", 503);
  const method = request.method;
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
  const ip = request.headers.get("cf-connecting-ip") || "0";

  const reqOrigin = request.headers.get("origin");
  const isSameOrigin = reqOrigin ? reqOrigin === url.origin : request.headers.get("sec-fetch-site") !== "cross-site";
  if (method !== "GET" && method !== "HEAD" && path !== "discover/feed") {
    if (!isSameOrigin) throw bad("Blocked request.", 403);
  }
  const body = async () => {
    try {
      return (await request.json()) || {};
    } catch {
      return {};
    }
  };

  if (path === "config" && method === "GET") {
    const fbConfig = getFirebaseConfig(env);
    return json({
      googleClientId: env.GOOGLE_CLIENT_ID || (fbConfig && fbConfig.oAuthClientId) || "",
      firebaseConfig: fbConfig,
      emailEnabled: !!(env.RESEND_API_KEY && env.MAIL_FROM),
    });
  }

  // --- sign up / sign in ---
  if (path === "auth/signup" && method === "POST") {
    const b = await body();
    await limit(env, "signup:" + ip, 10, 3600);
    const email = cleanEmail(b.email);
    const pw = cleanPw(b.password);
    if (await env.DB.prepare("SELECT 1 FROM users WHERE email=?").bind(email).first())
      throw bad("An account with this email already exists. Try signing in.", 409);
    const id = await createUser(env, { email, name: b.name, pw });
    const user = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
    await recordRegistrationEvent(env, request, {
      userId: id,
      visitorId: b.visitor_id,
      visitId: b.visit_id,
      authMethod: "Password",
      createdAt: user && user.created_at,
      isAdmin: !!(user && user.is_admin),
    });
    return json({ user: publicUser(user), state: {}, passkeys: [] }, 200, { "set-cookie": await startSession(env, request, id) });
  }

  if (path === "auth/login" && method === "POST") {
    const b = await body();
    const email = cleanEmail(b.email);
    await limit(env, "login:ip:" + ip, 30, 900);
    await limit(env, "login:" + email, 8, 900);
    const user = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    // run the hash either way so timing does not reveal whether the account exists
    const ok = await checkPw(String(b.password || ""), user ? user.pw_hash : await hashPw("x"));
    if (!user || !ok) {
      if (user && !user.pw_hash) throw bad("This account has no password. Use Google or a passkey, or reset your password.", 401);
      throw bad("Incorrect email or password.", 401);
    }
    if (!user.is_admin) {
      const susp = await isAccountSuspended(env, user.id);
      if (susp.suspended) throw bad("This account has been suspended. " + susp.reason, 403);
    }
    await clearLimit(env, "login:" + email);
    await markAdminAnalyticsExcluded(env, request, user, b.visitor_id);
    return json(
      { user: publicUser(user), state: JSON.parse(user.state || "{}"), passkeys: await passkeyList(env, user.id) },
      200,
      { "set-cookie": await startSession(env, request, user.id) }
    );
  }

  if (path === "auth/logout" && method === "POST") {
    const token = cookies(request)[COOKIE];
    if (token) {
      try {
        await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(await sha256hex(token)).run();
      } catch (e) {
        console.warn("[Auth Logout] Session delete warning:", e && e.message ? e.message : e);
      }
    }
    return clearSessionResponse(request, { ok: true }, 200);
  }

  if (path === "auth/google" && method === "POST") {
    let authStage = "request_parse";
    const sanitizeAuthErr = (val) =>
      String(val || "")
        .replace(/AIza[A-Za-z0-9_-]{10,}/g, "[redacted]")
        .replace(/([?&]key=)[^&\s]+/gi, "$1[redacted]")
        .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
        .slice(0, 160);
    try {
      const b = await body();
      authStage = "rate_limit";
      await limit(env, "google:" + ip, 30, 900);
      const fbConfig = getFirebaseConfig(env);
      const effectiveGoogleClientId = env.GOOGLE_CLIENT_ID || (fbConfig && fbConfig.oAuthClientId) || "";
      const firebaseIdToken = typeof b.firebaseIdToken === "string" ? b.firebaseIdToken.trim() : "";
      const accessToken = typeof b.accessToken === "string" ? b.accessToken.trim() : "";
      const credential = typeof b.credential === "string" ? b.credential.trim() : "";

      let sub = "";
      let emailRaw = "";
      let displayName = "";
      let verifiedGoogleEmail = false;

      authStage = "token_verify";
      if (firebaseIdToken) {
        const apiKey = (fbConfig && fbConfig.apiKey) || env.FIREBASE_API_KEY || "";
        if (!apiKey) throw bad("Google sign-in is not set up.", 501);
        let r;
        try {
          r = await fetch(
            "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(apiKey),
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ idToken: firebaseIdToken }),
            }
          );
        } catch (fetchErr) {
          console.error("[Auth Google] accounts:lookup network error:", sanitizeAuthErr(fetchErr && fetchErr.message ? fetchErr.message : fetchErr));
          throw bad("Could not verify Google sign-in with Firebase authentication.", 502);
        }
        if (!r.ok) {
          const errData = await r.json().catch(() => ({}));
          const errObj = errData && errData.error ? errData.error : {};
          const errDetails = Array.isArray(errObj.details) ? errObj.details : [];
          const errInfo = errDetails.find((d) => d && d.reason);
          const safeReason = String((errInfo && errInfo.reason) || errObj.status || "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 64);
          const safeMsg = sanitizeAuthErr(errObj.message || "").slice(0, 140);
          console.error("[Auth Google] Firebase accounts:lookup failed:", r.status, safeReason || "unknown", safeMsg);
          if (safeReason === "API_KEY_INVALID" || /api key expired|api key not valid/i.test(safeMsg)) {
            const projLabel = (fbConfig && fbConfig.projectId) || env.FIREBASE_PROJECT_ID || "your Firebase project";
            throw bad(`Firebase API key is invalid or expired (API_KEY_INVALID). Renew the Web API key for project ${projLabel} or set FIREBASE_API_KEY.`, 502);
          }
          throw bad("Google sign-in verification failed" + (safeReason ? " (" + safeReason + ")" : safeMsg ? " (" + safeMsg + ")" : "") + ".", 401);
        }
        const data = await r.json().catch(() => ({}));
        const fbUser = data && Array.isArray(data.users) ? data.users[0] : null;
        if (!fbUser) {
          console.error("[Auth Google] accounts:lookup returned empty users list");
          throw bad("Google sign-in failed (missing Firebase user).", 401);
        }
        if (fbUser.disabled) throw bad("This account is disabled.", 403);
        const googleProvider = Array.isArray(fbUser.providerUserInfo)
          ? fbUser.providerUserInfo.find((p) => p && p.providerId === "google.com")
          : null;
        if (!googleProvider) {
          console.error("[Auth Google] Firebase user missing google.com provider entry");
          throw bad("Google sign-in failed (missing Google provider).", 401);
        }
        const fbEmail =
          typeof fbUser.email === "string" && fbUser.email.trim()
            ? fbUser.email
            : (typeof googleProvider.email === "string" ? googleProvider.email : "");
        if (!fbEmail.trim()) {
          console.error("[Auth Google] Firebase user missing email");
          throw bad("Google sign-in failed (missing email).", 401);
        }
        if (fbUser.emailVerified !== true) throw bad("Your Google email is not verified.", 401);
        const rawSub = typeof googleProvider.rawId === "string" && googleProvider.rawId.trim()
          ? googleProvider.rawId.trim()
          : (typeof fbUser.localId === "string" && fbUser.localId.trim() ? "fb:" + fbUser.localId.trim() : "");
        if (!rawSub) throw bad("Google sign-in failed.", 401);
        sub = rawSub;
        emailRaw = fbEmail;
        displayName = typeof fbUser.displayName === "string"
          ? fbUser.displayName
          : (typeof googleProvider.displayName === "string" ? googleProvider.displayName : "");
        verifiedGoogleEmail = true;
      } else if (accessToken) {
        if (!effectiveGoogleClientId) throw bad("Google sign-in is not set up.", 501);
        let tiRes;
        try {
          tiRes = await fetch("https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=" + encodeURIComponent(accessToken));
        } catch (fetchErr) {
          console.error("[Auth Google] tokeninfo network error:", sanitizeAuthErr(fetchErr && fetchErr.message ? fetchErr.message : fetchErr));
          throw bad("Could not verify Google access token.", 502);
        }
        if (!tiRes.ok) throw bad("Google sign-in failed.", 401);
        const ti = await tiRes.json().catch(() => ({}));
        const tokenAud = String(ti.aud || ti.azp || "");
        if (tokenAud !== effectiveGoogleClientId || !Number.isFinite(Number(ti.expires_in)) || Number(ti.expires_in) <= 0) {
          throw bad("Google sign-in failed.", 401);
        }
        let uiRes;
        try {
          uiRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { authorization: "Bearer " + accessToken },
          });
        } catch (fetchErr) {
          console.error("[Auth Google] userinfo network error:", sanitizeAuthErr(fetchErr && fetchErr.message ? fetchErr.message : fetchErr));
          throw bad("Could not fetch Google user profile.", 502);
        }
        if (!uiRes.ok) throw bad("Google sign-in failed.", 401);
        const ui = await uiRes.json().catch(() => ({}));
        if (!ui || typeof ui.sub !== "string" || !ui.sub.trim() || typeof ui.email !== "string" || !ui.email.trim()) {
          throw bad("Google sign-in failed.", 401);
        }
        if (ui.email_verified !== true) {
          throw bad("Your Google email is not verified.", 401);
        }
        sub = ui.sub.trim();
        emailRaw = ui.email;
        displayName = typeof ui.name === "string" ? ui.name : "";
        verifiedGoogleEmail = true;
      } else if (credential) {
        if (!effectiveGoogleClientId) throw bad("Google sign-in is not set up.", 501);
        let r;
        try {
          r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
        } catch (fetchErr) {
          console.error("[Auth Google] credential tokeninfo network error:", sanitizeAuthErr(fetchErr && fetchErr.message ? fetchErr.message : fetchErr));
          throw bad("Could not verify Google sign-in token.", 502);
        }
        if (!r.ok) throw bad("Google sign-in failed.", 401);
        const g = await r.json().catch(() => null);
        if (
          !g ||
          g.aud !== effectiveGoogleClientId ||
          !/^(https:\/\/)?accounts\.google\.com$/.test(String(g.iss || "")) ||
          !Number.isFinite(+g.exp) ||
          +g.exp * 1000 < Date.now()
        ) {
          throw bad("Google sign-in failed.", 401);
        }
        if (g.email_verified !== true && g.email_verified !== "true") {
          throw bad("Your Google email is not verified.", 401);
        }
        if (typeof g.sub !== "string" || !g.sub.trim() || typeof g.email !== "string" || !g.email.trim()) {
          throw bad("Google sign-in failed.", 401);
        }
        sub = g.sub.trim();
        emailRaw = g.email;
        displayName = typeof g.name === "string" ? g.name : "";
        verifiedGoogleEmail = true;
      } else {
        const apiKey = (fbConfig && fbConfig.apiKey) || env.FIREBASE_API_KEY || "";
        if (!apiKey && !effectiveGoogleClientId) throw bad("Google sign-in is not set up.", 501);
        throw bad("Missing Google sign-in token.", 400);
      }

      if (!verifiedGoogleEmail || !sub) throw bad("Google sign-in failed.", 401);
      const email = cleanEmail(emailRaw);
      const safeDisplayName = String(displayName || "").trim().slice(0, 60);

      authStage = "user_lookup";
      let user = await env.DB.prepare("SELECT * FROM users WHERE google_sub=?").bind(sub).first();
      if (!user) user = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
      if (!user) user = await env.DB.prepare("SELECT * FROM users WHERE lower(trim(email))=?").bind(email).first();
      if (user && !user.google_sub) {
        authStage = "user_link";
        const bootstrapEmail = getBootstrapEmail(env);
        if (bootstrapEmail && email === bootstrapEmail) {
          await env.DB.prepare("UPDATE users SET google_sub=?, pw_hash=NULL, updated_at=? WHERE id=?").bind(sub, Date.now(), user.id).run();
          await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM passkeys WHERE user_id=?").bind(user.id).run();
        } else {
          await env.DB.prepare("UPDATE users SET google_sub=?, updated_at=? WHERE id=?").bind(sub, Date.now(), user.id).run();
        }
        user = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
      }
      let isNewGoogleUser = false;
      if (!user) {
        authStage = "user_create";
        isNewGoogleUser = true;
        const id = await createUser(env, { email, name: safeDisplayName, googleSub: sub });
        user = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
        await recordRegistrationEvent(env, request, {
          userId: id,
          visitorId: b.visitor_id,
          visitId: b.visit_id,
          authMethod: "Google",
          createdAt: user && user.created_at,
          isAdmin: !!(user && user.is_admin),
        });
      }
      if (!user) throw bad("Could not initialize Google user account.", 500);

      authStage = "admin_bootstrap";
      user = await ensureAdminBootstrap(env, user, {
        verified: verifiedGoogleEmail,
        sub,
        email,
      });
      if (!user.is_admin) {
        const susp = await isAccountSuspended(env, user.id);
        if (susp.suspended) throw bad("This account has been suspended. " + susp.reason, 403);
      }

      authStage = "session_create";
      await markAdminAnalyticsExcluded(env, request, user, b.visitor_id);
      let parsedState = {};
      try {
        parsedState = JSON.parse(user.state || "{}");
        if (!parsedState || typeof parsedState !== "object" || Array.isArray(parsedState)) parsedState = {};
      } catch {
        parsedState = {};
      }
      return json(
        { user: publicUser(user), state: parsedState, passkeys: await passkeyList(env, user.id), is_new: isNewGoogleUser },
        200,
        { "set-cookie": await startSession(env, request, user.id) }
      );
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const errName = String((err && err.name) || "Error").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 48) || "Error";
      const safeErrMsg = sanitizeAuthErr(err && err.message ? err.message : err);
      console.error(`[Auth Google] Unhandled error at stage=${authStage} (${errName}):`, safeErrMsg);
      throw bad(`Google sign-in failed during ${authStage} (${errName}).`, 500);
    }
  }

  // --- forgot / reset password (email code) ---
  if (path === "auth/forgot" && method === "POST") {
    const b = await body();
    const email = cleanEmail(b.email);
    await limit(env, "forgot:ip:" + ip, 10, 3600);
    await limit(env, "forgot:" + email, 3, 3600);
    if (!(env.RESEND_API_KEY && env.MAIL_FROM)) throw bad("Password reset email is not set up yet.", 501);
    const user = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
    if (user) {
      const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
      const code = String(n).padStart(6, "0");
      await env.DB.prepare("INSERT OR REPLACE INTO reset_codes(email,code_hash,expires_at,attempts) VALUES(?,?,?,0)")
        .bind(email, await sha256hex(code + ":" + email), Date.now() + 15 * 60 * 1000).run();
      await sendMail(env, email, "Your Procinity reset code", `Your Procinity password reset code is ${code}. It expires in 15 minutes. If you did not ask for this, you can ignore this email.`);
    }
    return json({ ok: true }); // same answer whether or not the account exists
  }

  if (path === "auth/reset" && method === "POST") {
    const b = await body();
    const email = cleanEmail(b.email);
    const pw = cleanPw(b.password);
    await limit(env, "reset:ip:" + ip, 20, 3600);
    const row = await env.DB.prepare("SELECT * FROM reset_codes WHERE email=?").bind(email).first();
    if (!row || row.expires_at < Date.now() || row.attempts >= 5) throw bad("That code is invalid or has expired. Request a new one.");
    await env.DB.prepare("UPDATE reset_codes SET attempts=attempts+1 WHERE email=?").bind(email).run();
    if ((await sha256hex(String(b.code || "").trim() + ":" + email)) !== row.code_hash) throw bad("That code is not correct.");
    const user = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
    if (!user) throw bad("That code is invalid or has expired. Request a new one.");
    await env.DB.prepare("UPDATE users SET pw_hash=?, updated_at=? WHERE id=?").bind(await hashPw(pw), Date.now(), user.id).run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id).run();
    await env.DB.prepare("DELETE FROM reset_codes WHERE email=?").bind(email).run();
    return json({ ok: true });
  }

  // --- passkey sign-in (no session needed) ---
  if (path === "passkey/login-options" && method === "POST") {
    await limit(env, "pklo:" + ip, 60, 900);
    return json({ challenge: await saveChallenge(env, "login"), rpId: url.hostname });
  }
  if (path === "passkey/login" && method === "POST") {
    const b = await body();
    await limit(env, "pkl:" + ip, 30, 900);
    const r = b.response || {};
    const cd = checkClientData(r.clientDataJSON, url, "webauthn.get");
    await takeChallenge(env, cd.challenge, "login");
    const pk = await env.DB.prepare("SELECT * FROM passkeys WHERE id=?").bind(String(b.id || "")).first();
    if (!pk) throw bad("This passkey is not registered. Sign in another way.", 401);
    const authData = b64u.dec(r.authenticatorData);
    const rpHash = await sha256(url.hostname);
    for (let i = 0; i < 32; i++) if (authData[i] !== rpHash[i]) throw bad("Passkey check failed.", 401);
    if (!(authData[32] & 1)) throw bad("Passkey check failed.", 401);
    const counter = new DataView(authData.buffer, authData.byteOffset).getUint32(33);
    const cdHash = await sha256(b64u.dec(r.clientDataJSON));
    const signed = new Uint8Array(authData.length + 32);
    signed.set(authData, 0);
    signed.set(cdHash, authData.length);
    let sig = b64u.dec(r.signature);
    if (pk.alg === -7) sig = derToRaw(sig);
    const key = await importPasskey(b64u.dec(pk.public_key), pk.alg);
    const alg = pk.alg === -7 ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" };
    if (!(await crypto.subtle.verify(alg, key, sig, signed))) throw bad("Passkey check failed.", 401);
    if ((counter || pk.counter) && counter <= pk.counter) throw bad("Passkey check failed.", 401);
    await env.DB.prepare("UPDATE passkeys SET counter=? WHERE id=?").bind(counter, pk.id).run();
    const user = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(pk.user_id).first();
    if (!user) throw bad("Account not found.", 401);
    if (!user.is_admin) {
      const susp = await isAccountSuspended(env, user.id);
      if (susp.suspended) throw bad("This account has been suspended. " + susp.reason, 403);
    }
    await markAdminAnalyticsExcluded(env, request, user, b.visitor_id);
    return json(
      { user: publicUser(user), state: JSON.parse(user.state || "{}"), passkeys: await passkeyList(env, user.id) },
      200,
      { "set-cookie": await startSession(env, request, user.id) }
    );
  }

  // --- public secure image delivery from Backblaze B2 ---
  if (path.startsWith("images/") && (method === "GET" || method === "HEAD")) {
    const key = path.slice("images/".length).replace(/^\/+/, "");
    if (!isAllowedB2Key(key)) throw bad("Invalid image key.", 400);
    const defaultImgCt = key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : key.endsWith(".gif") ? "image/gif" : "image/jpeg";
    const imgCacheControl = "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800";
    const reqIfNoneMatch = String(request.headers.get("if-none-match") || "").trim();
    const etagMatches = (etag) => {
      if (!etag || !reqIfNoneMatch) return false;
      if (reqIfNoneMatch === "*") return true;
      const norm = (v) => v.replace(/^W\//, "").trim();
      const target = norm(etag);
      return reqIfNoneMatch.split(",").some((part) => norm(part) === target);
    };
    const conf = getB2Config(env);
    if (!conf.isConfigured) {
      const local = env.IMAGE_STORE ? env.IMAGE_STORE.get(key) : _fallbackImages.get(key);
      if (!local) throw bad("Image not found.", 404);
      const localEtag = local.etag || `W/"${key}-${local.bytes ? local.bytes.byteLength || local.bytes.length || 0 : 0}"`;
      const headers = {
        "content-type": local.contentType || defaultImgCt,
        "cache-control": imgCacheControl,
        "etag": localEtag,
      };
      if (etagMatches(localEtag)) {
        return new Response(null, { status: 304, headers });
      }
      return new Response(method === "HEAD" ? null : local.bytes, {
        status: 200,
        headers,
      });
    }

    const res = await b2Fetch({ method, key, env });
    if (!res.ok) {
      if (res.status === 404) throw bad("Image not found.", 404);
      const err = await res.text().catch(() => "");
      console.error(`B2 GET failed (${res.status}):`, err);
      throw bad("Could not load image.", 502);
    }

    const ct = res.headers.get("content-type") || defaultImgCt;
    const headers = {
      "content-type": ct,
      "cache-control": imgCacheControl,
    };
    const etag = res.headers.get("etag");
    if (etag) headers["etag"] = etag;
    const cl = res.headers.get("content-length");
    if (cl) headers["content-length"] = cl;
    if (etag && etagMatches(etag)) {
      if (res.body && typeof res.body.cancel === "function") {
        res.body.cancel().catch(() => {});
      }
      return new Response(null, { status: 304, headers });
    }

    return new Response(method === "HEAD" ? null : res.body, {
      status: 200,
      headers,
    });
  }

  // --- public secure video delivery (with Range support) from Backblaze B2 or local store ---
  if (path.startsWith("videos/") && (method === "GET" || method === "HEAD")) {
    const key = path.slice("videos/".length).replace(/^\/+/, "");
    if (!isAllowedVideoKey(key)) throw bad("Invalid video key.", 400);
    const defaultCt = key.endsWith(".webm") ? "video/webm" : "video/mp4";
    const rangeHdr = request.headers.get("range") || "";

    const conf = getB2Config(env);
    if (!conf.isConfigured) {
      const local = env.IMAGE_STORE ? env.IMAGE_STORE.get(key) : _fallbackImages.get(key);
      if (!local) throw bad("Video not found.", 404);
      const rawBytes = local.bytes instanceof Uint8Array ? local.bytes : new Uint8Array(local.bytes);
      const total = rawBytes.byteLength;
      const ct = local.contentType || defaultCt;
      if (rangeHdr) {
        const rm = /^bytes=(\d*)-(\d*)$/i.exec(rangeHdr.trim());
        if (!rm || (!rm[1] && !rm[2])) {
          return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}`, "accept-ranges": "bytes" } });
        }
        let start = rm[1] ? Number(rm[1]) : Math.max(0, total - Number(rm[2]));
        let end = rm[1] && rm[2] ? Math.min(total - 1, Number(rm[2])) : total - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
          return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}`, "accept-ranges": "bytes" } });
        }
        const slice = rawBytes.subarray(start, end + 1);
        return new Response(method === "HEAD" ? null : slice, {
          status: 206,
          headers: {
            "content-type": ct,
            "content-length": String(slice.byteLength),
            "content-range": `bytes ${start}-${end}/${total}`,
            "accept-ranges": "bytes",
            "cache-control": "public, max-age=86400",
          },
        });
      }
      return new Response(method === "HEAD" ? null : rawBytes, {
        status: 200,
        headers: {
          "content-type": ct,
          "content-length": String(total),
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=86400",
        },
      });
    }

    const res = await b2Fetch({ method, key, range: rangeHdr || undefined, env });
    if (!res.ok && res.status !== 206) {
      if (res.status === 404) throw bad("Video not found.", 404);
      if (res.status === 416) {
        return new Response(null, { status: 416, headers: { "accept-ranges": "bytes" } });
      }
      const err = await res.text().catch(() => "");
      console.error(`B2 video GET failed (${res.status}):`, err);
      throw bad("Could not load video.", 502);
    }

    const ct = res.headers.get("content-type") || defaultCt;
    const headers = {
      "content-type": ct,
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=86400",
    };
    for (const hName of ["etag", "content-length", "content-range"]) {
      const hv = res.headers.get(hName);
      if (hv) headers[hName] = hv;
    }

    return new Response(method === "HEAD" ? null : res.body, {
      status: res.status === 206 ? 206 : 200,
      headers,
    });
  }

  // --- public business directory & profiles (no session needed) ---
  if (path === "businesses" && method === "GET") {
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
    const cat = String(url.searchParams.get("category") || "").trim();
    const withCoords = url.searchParams.get("with_coords") === "1";
    const where = [];
    const binds = [];
    if (withCoords) {
      where.push("b.latitude IS NOT NULL AND b.longitude IS NOT NULL");
    }
    if (cat && cat !== "All") {
      where.push("b.category=?");
      binds.push(cat);
    }
    if (q) {
      const pat = "%" + q.replace(/[!%_]/g, "!$&") + "%";
      where.push("(LOWER(b.name) LIKE ? ESCAPE '!' OR LOWER(b.category) LIKE ? ESCAPE '!' OR LOWER(b.location) LIKE ? ESCAPE '!' OR LOWER(b.description) LIKE ? ESCAPE '!')");
      binds.push(pat, pat, pat, pat);
    }
    const sql =
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle, " +
      "(SELECT COUNT(*) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS review_count, " +
      "(SELECT AVG(br.rating) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS avg_rating " +
      "FROM businesses b LEFT JOIN users u ON u.id=b.user_id" +
      (where.length ? " WHERE " + where.join(" AND ") : "") +
      " ORDER BY b.created_at DESC LIMIT 200";
    const r = await env.DB.prepare(sql).bind(...binds).all();
    const viewer = await currentUser(env, request);
    return json({ businesses: (r.results || []).map((b) => publicBusiness(b, viewer)) });
  }

  const bizPublicMatch = path.match(/^businesses\/([^/]+)$/);
  if (bizPublicMatch && bizPublicMatch[1] !== "my" && method === "GET") {
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const id = decodeURIComponent(bizPublicMatch[1]);
    const row = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle, " +
      "(SELECT COUNT(*) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS review_count, " +
      "(SELECT AVG(br.rating) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS avg_rating " +
      "FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    if (!row) throw bad("Business not found.", 404);
    const viewer = await currentUser(env, request);
    return json({ business: publicBusiness(row, viewer) });
  }

  const loadShoppingAdminOverrides = async () => {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS discover_admin_overrides (item_id TEXT PRIMARY KEY, rank INTEGER NOT NULL DEFAULT 5, frozen INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
    const rows = await env.DB.prepare("SELECT item_id,rank,frozen,deleted FROM discover_admin_overrides WHERE item_id LIKE 'shop:%'").all();
    return new Map((rows.results || []).map((row) => {
      const id = String(row.item_id || "").slice(5);
      const parsedRank = Number(row.rank);
      return [id, {
        rank: Number.isFinite(parsedRank) ? Math.min(10, Math.max(1, Math.round(parsedRank))) : 5,
        frozen: Number(row.frozen) === 1,
        deleted: Number(row.deleted) === 1,
      }];
    }));
  };
  const rankShoppingProducts = (list, overrides, seedRaw = "") => {
    const seedStr = String(seedRaw || "").trim();
    const hash32 = (str) => {
      let h = 0x811c9dc5;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
      h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
    return list
      .map((p) => {
        const ov = overrides.get(String(p.id));
        const rank = ov ? ov.rank : 5;
        const weight = Math.max(0.0005, ADMIN_RANK_WEIGHTS[rank] || 1.0);
        const uRaw = seedStr ? hash32(seedStr + "|shop:" + String(p.id)) : Math.random();
        const u = Math.max(1e-9, Math.min(1 - 1e-9, uRaw));
        return { p, score: -Math.log(u) / weight };
      })
      .sort((a, b) => a.score - b.score)
      .map((x) => x.p);
  };

  // --- public product listings (published only unless viewer is owner; no session needed) ---
  if (path === "products" && method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
    const cond = String(url.searchParams.get("condition") || "").trim();
    const cat = String(url.searchParams.get("category") || "").trim();
    const bizId = String(url.searchParams.get("business_id") || "").trim();
    const seed = String(url.searchParams.get("seed") || "").trim().slice(0, 120);
    const where = ["p.published=1"];
    const binds = [];
    if (cond && cond !== "All") {
      where.push("p.condition=?");
      binds.push(cond);
    }
    if (cat && cat !== "All") {
      where.push("p.category=?");
      binds.push(cat);
    }
    if (bizId) {
      where.push("p.business_id=?");
      binds.push(bizId);
    }
    if (q) {
      const pat = "%" + q.replace(/[!%_]/g, "!$&") + "%";
      where.push("(LOWER(p.name) LIKE ? ESCAPE '!' OR LOWER(p.category) LIKE ? ESCAPE '!' OR LOWER(p.description) LIKE ? ESCAPE '!' OR LOWER(b.name) LIKE ? ESCAPE '!')");
      binds.push(pat, pat, pat, pat);
    }
    const sql =
      "SELECT p.*, b.user_id AS business_user_id, b.name AS business_name, b.category AS business_category, b.location AS business_location, " +
      "u.name AS owner_name, u.handle AS owner_handle " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id " +
      "LEFT JOIN users u ON u.id=COALESCE(NULLIF(p.user_id,''), b.user_id) WHERE " +
      where.join(" AND ") +
      " ORDER BY p.created_at DESC LIMIT 200";
    const [r, shopOverrides] = await Promise.all([
      env.DB.prepare(sql).bind(...binds).all(),
      loadShoppingAdminOverrides(),
    ]);
    const isVisibleProduct = (p) => {
      const ov = shopOverrides.get(String(p && p.id));
      return !(ov && (ov.deleted || ov.frozen));
    };
    const dbProducts = (r.results || []).map((p) => publicProduct(p, null)).filter(isVisibleProduct);

    const extProds = getExternalMarketplaceProducts().filter((p) => {
      if (!isVisibleProduct(p)) return false;
      if (bizId && p.business_id !== bizId) return false;
      if (cond && cond !== "All" && p.condition !== cond) return false;
      if (cat && cat !== "All" && p.category !== cat) return false;
      if (q) {
        const text = `${p.name} ${p.category} ${p.description} ${p.business_name} ${p.marketplace_name || ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });

    const viewer = await currentUser(env, request);
    const ranked = rankShoppingProducts([...extProds, ...dbProducts], shopOverrides, seed);
    return json({ products: ranked.map((p) => publicProduct(p, viewer)) });
  }

  const prodPublicMatch = path.match(/^products\/([^/]+)$/);
  if (prodPublicMatch && prodPublicMatch[1] !== "my" && method === "GET") {
    const id = decodeURIComponent(prodPublicMatch[1]);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS discover_admin_overrides (item_id TEXT PRIMARY KEY, rank INTEGER NOT NULL DEFAULT 5, frozen INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
    const [row, ovRow] = await Promise.all([
      env.DB.prepare(
        "SELECT p.*, b.user_id AS business_user_id, b.name AS business_name, b.category AS business_category, b.location AS business_location, " +
        "u.name AS owner_name, u.handle AS owner_handle " +
        "FROM products p INNER JOIN businesses b ON b.id=p.business_id " +
        "LEFT JOIN users u ON u.id=COALESCE(NULLIF(p.user_id,''), b.user_id) WHERE p.id=?"
      ).bind(id).first(),
      env.DB.prepare("SELECT frozen,deleted FROM discover_admin_overrides WHERE item_id=?").bind("shop:" + id).first(),
    ]);
    if (ovRow && Number(ovRow.deleted) === 1) {
      throw bad("Product not found.", 404);
    }
    const isFrozen = !!(ovRow && Number(ovRow.frozen) === 1);
    const viewer = await currentUser(env, request);
    if (row) {
      const ownerId = (row.user_id || row.business_user_id);
      const isPrivileged = !!(viewer && (viewer.is_admin || viewer.id === ownerId));
      if ((!row.published || isFrozen) && !isPrivileged) {
        throw bad("Product not found.", 404);
      }
      return json({ product: publicProduct(row, viewer) });
    }

    const extMatch = getExternalMarketplaceProducts().find((p) => p.id === id);
    if (extMatch) {
      if (isFrozen && !(viewer && viewer.is_admin)) {
        throw bad("Product not found.", 404);
      }
      return json({ product: publicProduct(extMatch, viewer) });
    }

    throw bad("Product not found.", 404);
  }

  if (path === "business-posts" && method === "GET") {
    const bizId = String(url.searchParams.get("business_id") || "").trim();
    if (!bizId) throw bad("Missing business_id.");
    await ensureBusinessPostsTable(env);
    await ensureModerationTables(env);
    const r = await env.DB.prepare(
      "SELECT bp.* FROM business_posts bp " +
      "LEFT JOIN user_moderation_status ums ON ums.user_id=bp.user_id " +
      "WHERE bp.business_id=? AND COALESCE(bp.moderation_status,'active')='active' AND COALESCE(ums.is_banned,0)=0 " +
      "ORDER BY bp.created_at DESC LIMIT 100"
    ).bind(bizId).all();
    const viewer = await currentUser(env, request);
    return json({ posts: (r.results || []).map((p) => publicBusinessPost(p, viewer)) });
  }

  // --- public real external job listings (no session needed) ---
  if (path === "jobs" && method === "GET") {
    const typeRaw = String(url.searchParams.get("type") || "job").trim().toLowerCase();
    const type = ["job", "freelance", "all"].includes(typeRaw) ? typeRaw : "job";
    const regionRaw = String(url.searchParams.get("region") || "all").trim().toLowerCase();
    const region = ["all", "latest", "uganda", "east_africa", "remote"].includes(regionRaw) ? regionRaw : "all";
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const limitParam = Number(url.searchParams.get("limit") || 250);
    const allowAutoRefresh = url.searchParams.get("refresh") !== "0";

    let data = await getPublicJobs(env, { region, q, limit: limitParam, type });
    const isStale = !data.last_sync_at || Date.now() - data.last_sync_at >= SYNC_INTERVAL_MS;
    if (allowAutoRefresh && (data.jobs.length === 0 || isStale || isSyncInProgress())) {
      syncJobs(env, { force: data.jobs.length === 0, verify: true }).catch((err) => {
        console.error("Background job sync error:", err);
      });
    }
    return json({
      jobs: data.jobs,
      sources: data.sources,
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: SYNC_INTERVAL_MS,
    });
  }

  if (path === "jobs/refresh" && method === "POST") {
    await limit(env, "jobs_refresh:" + ip, 10, 600);
    const typeRaw = String(url.searchParams.get("type") || "job").trim().toLowerCase();
    const type = ["job", "freelance", "all"].includes(typeRaw) ? typeRaw : "job";
    const regionRaw = String(url.searchParams.get("region") || "all").trim().toLowerCase();
    const region = ["all", "latest", "uganda", "east_africa", "remote"].includes(regionRaw) ? regionRaw : "all";
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const result = await syncJobs(env, { force: true, verify: true });
    const data = await getPublicJobs(env, { region, q, limit: 250, type });
    return json({
      jobs: data.jobs,
      sources: data.sources,
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: SYNC_INTERVAL_MS,
      sync: result,
    });
  }

  // --- public external research studies (live sync + cached, no session needed) ---
  if (path === "studies" && method === "GET") {
    const topic = String(url.searchParams.get("topic") || "All").trim().slice(0, 80);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const limitParam = Number(url.searchParams.get("limit") || 100);
    const allowAutoRefresh = url.searchParams.get("refresh") !== "0";

    let data = await getPublicStudies(env, { topic, q, limit: limitParam });
    const isStale = !data.last_sync_at || Date.now() - data.last_sync_at >= STUDIES_SYNC_INTERVAL_MS;
    if (allowAutoRefresh && (data.studies.length === 0 || isStale || isStudiesSyncInProgress())) {
      await syncStudies(env, { force: data.studies.length === 0 });
      data = await getPublicStudies(env, { topic, q, limit: limitParam });
    }
    return json({
      studies: data.studies,
      topics: ["All", ...STUDY_TOPICS],
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: STUDIES_SYNC_INTERVAL_MS,
    });
  }

  if (path === "studies/refresh" && method === "POST") {
    await limit(env, "studies_refresh:" + ip, 10, 600);
    const topic = String(url.searchParams.get("topic") || "All").trim().slice(0, 80);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const result = await syncStudies(env, { force: true });
    const data = await getPublicStudies(env, { topic, q, limit: 100 });
    return json({
      studies: data.studies,
      topics: ["All", ...STUDY_TOPICS],
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: STUDIES_SYNC_INTERVAL_MS,
      sync: result,
    });
  }

  // --- public external verified free courses (live sync + cached, no session needed) ---
  if (path === "courses" && method === "GET") {
    const category = String(url.searchParams.get("category") || "All").trim().slice(0, 80);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const limitParam = Number(url.searchParams.get("limit") || 200);
    const allowAutoRefresh = url.searchParams.get("refresh") !== "0";

    let data = await getPublicCourses(env, { category, q, limit: limitParam });
    const needsStage3Backfill = data.courses.length > 0 && data.courses.every((c) => !c.accessReason && !c.licenseName);
    const isStale = !data.last_sync_at || Date.now() - data.last_sync_at >= COURSE_SYNC_INTERVAL_MS || needsStage3Backfill;
    if (allowAutoRefresh && (data.courses.length === 0 || isStale || isCourseSyncInProgress())) {
      await syncCourses(env, { force: data.courses.length === 0 || needsStage3Backfill });
      data = await getPublicCourses(env, { category, q, limit: limitParam });
    }
    return json({
      courses: data.courses,
      sources: data.sources,
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: COURSE_SYNC_INTERVAL_MS,
    });
  }

  if (path === "courses/refresh" && method === "POST") {
    await limit(env, "courses_refresh:" + ip, 10, 600);
    const category = String(url.searchParams.get("category") || "All").trim().slice(0, 80);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const result = await syncCourses(env, { force: true });
    const data = await getPublicCourses(env, { category, q, limit: 200 });
    return json({
      courses: data.courses,
      sources: data.sources,
      last_sync_at: data.last_sync_at,
      refresh_interval_ms: COURSE_SYNC_INTERVAL_MS,
      sync: result,
    });
  }

  const courseLessonsMatch = path.match(/^courses\/([^/]+)\/lessons$/);
  if (courseLessonsMatch && method === "GET") {
    let id = "";
    try { id = decodeURIComponent(courseLessonsMatch[1]); } catch { throw bad("Invalid course ID.", 400); }
    const data = await getCourseLessons(env, id);
    if (!data) throw bad("Course not found.", 404);
    return json({ ok: true, ...data });
  }

  const courseLessonMatch = path.match(/^courses\/([^/]+)\/lesson$/);
  if (courseLessonMatch && method === "GET") {
    let id = "";
    try { id = decodeURIComponent(courseLessonMatch[1]); } catch { throw bad("Invalid course ID.", 400); }
    const lessonId = String(url.searchParams.get("lessonId") || "").trim().slice(0, 100);
    if (!lessonId) throw bad("Missing lessonId.", 400);
    const lesson = await getCourseLessonContent(env, id, lessonId);
    if (!lesson) throw bad("Lesson not found.", 404);
    return json({ ok: true, lesson });
  }

  // --- public live exchange rates (free upstream feeds, 6h cache, no session needed) ---
  if (path === "exchange-rates" && method === "GET") {
    const fx = await getExchangeRates();
    if (!fx) {
      return json({ ok: false, error: "Live exchange rates are currently unavailable." }, 503);
    }
    return json(
      { ok: true, base: fx.base, rates: fx.rates, updated_at: fx.updated_at },
      200,
      { "cache-control": "public, max-age=3600" }
    );
  }

  // --- public dynamic restaurant menus (live sync + verified cache, no session needed) ---
  if (path === "restaurants" && method === "GET") {
    return json({ ok: true, restaurants: listRestaurantMenusMeta() });
  }

  const restMenuMatch = path.match(/^restaurants\/([^/]+)\/menu$/);
  if (restMenuMatch && method === "GET") {
    const restId = decodeURIComponent(restMenuMatch[1]);
    const refresh = url.searchParams.get("refresh") === "1";
    if (refresh) {
      await limit(env, "rest_menu_refresh:" + ip, 30, 600);
    }
    const menu = await getRestaurantMenu(env, restId, { refresh });
    if (!menu) {
      const rest = findVerifiedRestaurant(restId);
      if (rest) {
        return json({
          ok: false,
          unavailable: true,
          id: restId,
          name: rest.name,
          officialUrl: rest.bookingUrl || "",
          message: "Digital menu details are currently unavailable for this restaurant."
        }, 404);
      }
      throw bad("Restaurant menu not found.", 404);
    }
    return json({ ok: true, menu });
  }

  // --- public live Bookings category search endpoints (server-side providers, short-TTL cached) ---
  if (path.startsWith("bookings/") && method === "GET") {
    const sub = path.slice("bookings/".length);
    const sp = url.searchParams;
    const common = {
      q: sp.get("q") || "",
      location: sp.get("location") || "",
      dloc: sp.get("dloc") || "",
      lat: sp.get("lat"),
      lng: sp.get("lng"),
      refresh: sp.get("refresh") === "1",
      page: sp.get("page") || "1",
      recent: sp.get("recent") || "",
      seed: sp.get("seed") || "",
    };
    try {
      if (sub === "hotels") {
        return json(await getLiveHotels(env, {
          ...common,
          checkin: sp.get("checkin") || "",
          checkout: sp.get("checkout") || "",
          guests: sp.get("guests") || "",
        }, ctx));
      }
      if (sub === "rentals") {
        return json(await getLiveRentals(env, {
          ...common,
          tab: sp.get("tab") || "A",
          vtype: sp.get("vtype") || "",
          checkin: sp.get("checkin") || "",
          checkout: sp.get("checkout") || "",
          guests: sp.get("guests") || "",
        }, ctx));
      }
      if (sub === "restaurants") {
        return json(await getLiveRestaurants(env, {
          ...common,
          category: sp.get("category") || "All",
        }, ctx));
      }
      if (sub === "trips") {
        return json(await getLiveTrips(env, {
          ...common,
        }, ctx));
      }
      if (sub === "tickets") {
        return json(await getLiveTickets(env, {
          ...common,
          location: sp.get("location") || "",
          date: sp.get("date") || "",
          category: sp.get("category") || "All",
        }));
      }
      if (sub === "services") {
        return json(await getLiveServices(env, {
          ...common,
          category: sp.get("category") || "All",
          minRating: sp.get("minRating") || "Any rating",
        }, ctx));
      }
      if (sub === "flights") {
        return json(await getLiveFlights(env, {
          from: sp.get("from") || "",
          to: sp.get("to") || "",
          depart: sp.get("depart") || "",
          ret: sp.get("return") || sp.get("ret") || "",
          travelers: sp.get("travelers") || "1",
          cabin: sp.get("cabin") || "ECONOMY",
          refresh: sp.get("refresh") === "1",
        }));
      }
    } catch (err) {
      console.error("[Bookings Provider Error]", sub, err && err.message ? err.message : err);
      return json({ ok: false, category: sub, error: "Could not load live listings right now. Please try again." }, 502);
    }
  }

  // --- restaurant table bookings (persisted confirmation flow) ---
  if (path === "bookings/tables" && method === "GET") {
    await ensureTableBookingsTable(env);
    const viewer = await currentUser(env, request);
    const rawClientKey = String(url.searchParams.get("viewerKey") || request.headers.get("x-viewer-key") || "")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 64);
    const viewerKey = viewer ? ("u_" + viewer.id) : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    if (!viewer && !viewerKey) return json({ ok: true, bookings: [] });
    const rows = viewer
      ? await env.DB.prepare(
          "SELECT * FROM table_bookings WHERE user_id=? OR viewer_key=? ORDER BY created_at DESC LIMIT 50"
        ).bind(viewer.id, viewerKey).all()
      : await env.DB.prepare(
          "SELECT * FROM table_bookings WHERE viewer_key=? ORDER BY created_at DESC LIMIT 50"
        ).bind(viewerKey).all();
    return json({ ok: true, bookings: rows.results || [] });
  }

  if (path === "bookings/tables" && method === "POST") {
    await ensureTableBookingsTable(env);
    const viewer = await currentUser(env, request);
    const b = await body();
    const rawClientKey = String((b && b.viewer_key) || request.headers.get("x-viewer-key") || "")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 64);
    const viewerKey = viewer ? ("u_" + viewer.id) : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : ("ip_" + ip));
    await limit(env, "table_bookings:" + viewerKey, 30, 3600);

    const restaurantId = cleanText(b && b.restaurant_id, 120, "Restaurant") || "restaurant";
    const restaurantName = cleanText(b && b.restaurant_name, 160, "Restaurant name");
    if (!restaurantName) throw bad("Restaurant name is required.");
    const restaurantLocation = cleanText((b && b.restaurant_location) || "", 240, "Restaurant location");
    const bookingUrl = cleanText((b && b.booking_url) || "", 500, "Booking URL");
    const bookingDate = cleanText(b && b.booking_date, 30, "Date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) throw bad("Please select a valid reservation date.");
    const bookingTime = cleanText(b && b.booking_time, 40, "Time");
    if (!bookingTime) throw bad("Please enter a reservation time.");
    const guestsRaw = Number((b && b.guests) || 2);
    if (!Number.isInteger(guestsRaw) || guestsRaw < 1 || guestsRaw > 20) {
      throw bad("Number of guests must be between 1 and 20.");
    }
    const notes = cleanText((b && b.notes) || "", 300, "Table note");
    const guestName = cleanText(b && b.guest_name, 120, "Full name");
    if (!guestName) throw bad("Please enter your full name.");
    const guestPhone = cleanText(b && b.guest_phone, 40, "Phone number");
    if (!guestPhone || guestPhone.length < 5) throw bad("Please enter a valid phone number.");
    const guestEmail = cleanText((b && b.guest_email) || "", 160, "Email");

    const now = Date.now();
    const id = "tb_" + crypto.randomUUID();
    const reference = "TBL-" + id.slice(3, 11).toUpperCase();
    const userId = viewer ? viewer.id : "";

    await env.DB.prepare(
      "INSERT INTO table_bookings(id, reference, viewer_key, user_id, restaurant_id, restaurant_name, restaurant_location, booking_url, booking_date, booking_time, guests, notes, guest_name, guest_phone, guest_email, status, created_at, updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      id, reference, viewerKey, userId, restaurantId, restaurantName, restaurantLocation,
      bookingUrl, bookingDate, bookingTime, guestsRaw, notes, guestName, guestPhone, guestEmail,
      "Confirmed", now, now
    ).run();

    return json({
      ok: true,
      booking: {
        id,
        reference,
        viewer_key: viewerKey,
        user_id: userId,
        restaurant_id: restaurantId,
        restaurant_name: restaurantName,
        restaurant_location: restaurantLocation,
        booking_url: bookingUrl,
        booking_date: bookingDate,
        booking_time: bookingTime,
        guests: guestsRaw,
        notes,
        guest_name: guestName,
        guest_phone: guestPhone,
        guest_email: guestEmail,
        status: "Confirmed",
        created_at: now,
        updated_at: now,
      }
    }, 201);
  }

  const cancelTableMatch = path.match(/^bookings\/tables\/([^/]+)\/cancel$/);
  if (cancelTableMatch && method === "POST") {
    await ensureTableBookingsTable(env);
    const tbId = decodeURIComponent(cancelTableMatch[1]);
    const viewer = await currentUser(env, request);
    const b = await body();
    const rawClientKey = String((b && b.viewer_key) || request.headers.get("x-viewer-key") || "")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 64);
    const viewerKey = viewer ? ("u_" + viewer.id) : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    const row = await env.DB.prepare("SELECT * FROM table_bookings WHERE id=?").bind(tbId).first();
    if (!row) throw bad("Table reservation not found.", 404);
    const owns = (viewer && row.user_id && row.user_id === viewer.id) || (viewerKey && row.viewer_key === viewerKey);
    if (!owns) throw bad("Not allowed to modify this reservation.", 403);
    const now = Date.now();
    await env.DB.prepare("UPDATE table_bookings SET status='Cancelled', updated_at=? WHERE id=?").bind(now, tbId).run();
    return json({ ok: true, id: tbId, status: "Cancelled", updated_at: now });
  }

  // --- Discover: official TikTok / Instagram embed viewing + monitoring ---
  if (path === "discover/social/embed" && method === "GET") {
    try {
      const q = new URL(request.url).searchParams;
      return json(await getDiscoverOEmbedEmbed(env, { platform: q.get("platform") || "", ref: q.get("ref") || "" }));
    } catch (err) {
      console.error("[Discover Social Embed Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "temporary" }, 502);
    }
  }
  if (path === "discover/social/unavailable" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      return json(await reportDiscoverOEmbedUnavailable(env, { id: (body && body.id) || "", reason: (body && body.reason) || "" }));
    } catch (err) {
      console.error("[Discover Social Unavailable Error]", err && err.message ? err.message : err);
      return json({ ok: false }, 500);
    }
  }
  if (path.startsWith("discover/social/poster/") && (method === "GET" || method === "HEAD")) {
    const parts = path.slice("discover/social/poster/".length).split("/").filter(Boolean);
    const pid = parts.length >= 2 ? parts[0] + "_" + parts.slice(1).join("/") : "";
    let svgRow = null;
    try {
      if (/^(?:tiktok|instagram)_[\w-]+$/.test(pid) && env.DB) {
        svgRow = await env.DB.prepare("SELECT id, platform, name, category, location FROM discover_oembed_posts WHERE id=? AND dead=0").bind(pid).first();
      }
    } catch {}
    if (!svgRow) return json({ ok: false, error: "not_found" }, 404);
    return new Response(oEmbedPosterSvg(svgRow), {
      headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  }
  if (path === "discover/feed" && method === "POST") {
    await ensureDiscoverOEmbedSeeded(env); // instant, no network
    try {
      const b = await body();
      const viewer = isSameOrigin ? await currentUser(env, request) : null;
      const rawClientKey = String((b && b.viewerKey) || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
      return json(await getDiscoverFeed(env, {
        seed: b.seed,
        limit: b.limit,
        category: b.category,
        seen: b.seen,
        seenItems: b.seenItems,
        recent: b.recent,
        recentItems: b.recentItems,
        prevTopItems: b.prevTopItems,
        prevTopBiz: b.prevTopBiz,
        viewerKey: isSameOrigin ? viewerKey : "",
        itemCounts: b.itemCounts,
        bizCounts: b.bizCounts,
        record: isSameOrigin ? b.record : false,
        origin: url.origin,
        ctx: typeof ctx !== "undefined" ? ctx : null,
      }), 200, { "Cache-Control": "no-store" });
    } catch (err) {
      console.error("[Discover Feed Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "Could not load Discover right now." }, 502);
    }
  }

  if (path === "discover/real" && method === "GET") {
    const sp = url.searchParams;
    try {
      const viewer = await currentUser(env, request);
      const rawClientKey = String(sp.get("viewerKey") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
      return json(await getLiveDiscoverReal(env, {
        exclude: sp.get("exclude") || "",
        excludeBusinesses: sp.get("excludeBusinesses") || "",
        seed: sp.get("seed") || "",
        limit: sp.get("limit") || "",
        page: sp.get("page") || "",
        offset: sp.get("offset") || "",
        category: sp.get("category") || "",
        viewerKey,
      }));
    } catch (err) {
      console.error("[Discover Provider Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "Could not load Discover businesses right now." }, 502);
    }
  }

  if (path.startsWith("discover/videos/media/") && (method === "GET" || method === "HEAD")) {
    const vidId = path.slice("discover/videos/media/".length).split("/")[0];
    return proxyDiscoverVideoMedia(env, request, vidId, { kind: "video" });
  }

  if (path.startsWith("discover/videos/thumb/") && (method === "GET" || method === "HEAD")) {
    const vidId = path.slice("discover/videos/thumb/".length).split("/")[0];
    return proxyDiscoverVideoMedia(env, request, vidId, { kind: "thumb" });
  }

  if (path === "discover/videos" && method === "GET") {
    const sp = url.searchParams;
    try {
      const viewer = await currentUser(env, request);
      const rawClientKey = String(sp.get("viewerKey") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
      const payload = await getDiscoverVideosPayload(env, {
        viewerKey,
        seed: sp.get("seed") || "",
        nonVideoCount: sp.get("nonVideoCount") || 100,
        limit: sp.get("limit") !== null && sp.get("limit") !== "" ? sp.get("limit") : null,
        exclude: sp.get("exclude") || "",
        recent: sp.get("recent") || "",
        category: sp.get("category") || "",
        includePool: sp.get("pool") === "1",
        record: sp.get("record") === "1",
        origin: url.origin,
        syncPersonal: true,
      });
      try {
        const bg = Promise.all([
          verifyAndSyncDiscoverVideos(env).catch(() => {}),
          syncPersonalCreatorSocialVideos(env).catch(() => {}),
        ]).catch(() => {});
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(bg);
      } catch {}
      return json(payload, 200, {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      });
    } catch (err) {
      console.error("[Discover Videos Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "Could not load Discover videos right now." }, 502);
    }
  }

  if (path === "discover/videos/seen" && method === "POST") {
    const b = await body();
    const viewer = await currentUser(env, request);
    const rawClientKey = String(b.viewerKey || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    const ids = Array.isArray(b.ids) ? b.ids.slice(0, 30) : [];
    const written = viewerKey ? await recordSeenVideos(env, viewerKey, ids) : 0;
    return json({ ok: true, recorded: written });
  }

  if (path === "discover/videos/unavailable" && method === "POST") {
    const b = await body();
    if (!b || !b.id) return json({ ok: false, error: "Missing video id." }, 400);
    await limit(env, "disc_vid_unavail:" + ip, 30, 600);
    const res = await reportUnavailableDiscoverVideo(env, {
      id: b.id,
      reason: b.reason || "",
    });
    return json(res, res.ok ? 200 : 404);
  }

  if (path === "discover/videos/analytics" && method === "POST") {
    await ensureDiscoverVideoBusinessSchema(env);
    await ensureDiscoverVideoAnalyticsTable(env);
    await limit(env, "disc_vid_ana:" + ip, 120, 600);
    const b = await body();
    const videoId = cleanText(b && b.video_id, 120, "Video");
    if (!videoId) throw bad("Missing video_id.");
    const vidRow = await env.DB.prepare(
      "SELECT id, procinity_business_id FROM discover_videos WHERE id=?"
    ).bind(videoId).first();
    const businessId = cleanText((b && b.business_id) || (vidRow && vidRow.procinity_business_id) || "", 120, "Business");
    if (!businessId) return json({ ok: true, skipped: true });
    const viewer = await currentUser(env, request);
    const rawClientKey = String((b && b.viewerKey) || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "anon_" + ip);
    const qView = b && b.qualified_view ? 1 : 0;
    const watchSec = Math.max(0, Math.min(3600, Number(b && b.watch_duration_sec) || 0));
    const liked = b && b.liked ? 1 : 0;
    const commented = b && b.commented ? 1 : 0;
    const profileVisit = b && b.profile_visit ? 1 : 0;
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO discover_video_analytics(video_id, business_id, viewer_key, qualified_view, watch_duration_sec, liked, commented, profile_visit, created_at, updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(video_id, viewer_key) DO UPDATE SET " +
      "business_id=excluded.business_id," +
      "qualified_view=MAX(discover_video_analytics.qualified_view, excluded.qualified_view)," +
      "watch_duration_sec=MAX(discover_video_analytics.watch_duration_sec, excluded.watch_duration_sec)," +
      "liked=MAX(discover_video_analytics.liked, excluded.liked)," +
      "commented=MAX(discover_video_analytics.commented, excluded.commented)," +
      "profile_visit=MAX(discover_video_analytics.profile_visit, excluded.profile_visit)," +
      "updated_at=excluded.updated_at"
    ).bind(videoId, businessId, viewerKey, qView, watchSec, liked, commented, profileVisit, now, now).run();
    return json({ ok: true });
  }

  // --- public external Social feed (Bluesky + RSS/Atom + Procinity user posts + preserved placeholder backup) ---
  if (path === "social/feed" && method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const source = String(url.searchParams.get("source") || "all").trim().toLowerCase();
    const section = String(url.searchParams.get("section") || "all").trim().toLowerCase();
    const profession = String(url.searchParams.get("profession") || "").trim();
    const community = String(url.searchParams.get("community") || "").trim();
    const seed = String(url.searchParams.get("seed") || "").trim().slice(0, 64);
    const seen = String(url.searchParams.get("seen") || "").trim().slice(0, 3000);
    const excludeIds = String(url.searchParams.get("exclude") || "").trim().slice(0, 3000);
    const joinedCommunities = String(url.searchParams.get("joined") || "").trim().slice(0, 1500);
    const defaultLimit = section === "personnel" ? 15 : 20;
    const limitParam = Number(url.searchParams.get("limit") || defaultLimit);
    const offsetParam = Number(url.searchParams.get("offset") || 0);
    const allowAutoRefresh = url.searchParams.get("refresh") !== "0";

    const rawClientKey = String(url.searchParams.get("viewerKey") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const excludeVideos = String(url.searchParams.get("excludeVideos") || "").trim().slice(0, 1200);
    const recentVideos = String(url.searchParams.get("recentVideos") || "").trim().slice(0, 1200);

    const viewer = await currentUser(env, request);
    const viewerId = viewer ? viewer.id : "";
    const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    const cookieMode = cookies(request)["pc_social_mode"] || "";
    const mode = await getSocialFeedMode(env, viewer, cookieMode);

    const scheduleBg = (promiseFactory) => {
      try {
        const p = Promise.resolve().then(promiseFactory).catch((err) => {
          console.warn("[Social BG Sync Warning]", err && err.message ? err.message : err);
        });
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(p);
        }
      } catch {}
    };

    let data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, viewerKey, seed, seen, excludeIds, joinedCommunities, excludeVideos, recentVideos });
    const isStale = !data.last_sync_at || Date.now() - data.last_sync_at >= SOCIAL_SYNC_INTERVAL_MS;
    const missingOrigEngagement =
      (section === "all" || section === "explore" || section === "community") &&
      (data.items || []).some((it) => it.source_kind === "bluesky" && it.orig_likes == null);

    if (mode !== "placeholder" && allowAutoRefresh && section !== "following") {
      try {
        if (section === "personnel") {
          const isEmptyPers = (data.profiles || []).length === 0 && !q && !profession;
          if (isEmptyPers) {
            await syncSocialProfiles(env);
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, viewerKey, seed: data.seed || seed, seen, excludeIds, joinedCommunities, excludeVideos, recentVideos });
          } else if (isStale || (data.total || 0) < 25) {
            scheduleBg(() => syncSocialProfiles(env));
          }
        } else if (section === "community") {
          const hasNoComms = (data.communities || []).length === 0 && !q && !community;
          const hasTooFewPosts = (data.items || []).length < 10 && offsetParam === 0 && !q && !community;
          const needsMoreCommDepth = !q && !community && (data.total || 0) < 120;
          const missingCommCounts = (data.communities || []).length > 0 && !(data.communities || []).some((c) => c.members_count != null);
          if (hasNoComms || hasTooFewPosts) {
            if (hasNoComms) await syncSocialCommunities(env);
            if (hasTooFewPosts) await syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 });
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, viewerKey, seed, seen, excludeIds, joinedCommunities, excludeVideos, recentVideos });
            if ((data.total || 0) < 120 && !isSocialSyncInProgress()) {
              scheduleBg(() => syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 }));
            }
          } else if (!isSocialSyncInProgress() && (isStale || needsMoreCommDepth || missingCommCounts || missingOrigEngagement)) {
            scheduleBg(async () => {
              if (missingCommCounts) await syncSocialCommunities(env);
              await syncSocialFeed(env, { force: needsMoreCommDepth, maxSources: 6, maxSubrequests: 8 });
            });
          }
        } else {
          const isSparseExplore = (data.items || []).length < 10 && offsetParam === 0 && !q && (data.userPosts || []).length === 0;
          const needsMoreDepth = !q && (data.total || 0) < 250;
          if (isSparseExplore) {
            await syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 });
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, viewerKey, seed, seen, excludeIds, joinedCommunities, excludeVideos, recentVideos });
            if ((data.total || 0) < 250 && !isSocialSyncInProgress()) {
              scheduleBg(() => syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 }));
            }
          } else if (!isSocialSyncInProgress() && (isStale || needsMoreDepth || missingOrigEngagement)) {
            scheduleBg(() => syncSocialFeed(env, { force: needsMoreDepth, maxSources: 6, maxSubrequests: 8 }));
          } else if (!isSocialSyncInProgress()) {
            scheduleBg(() => syncSocialVideos(env, { force: false }));
          }
        }
      } catch (err) {
        console.warn("[Social Feed AutoRefresh Warning]", err && err.message ? err.message : err);
      }
    }

    const fallbackPlaceholder = mode === "placeholder";

    return json({
      ok: true,
      mode,
      fallbackPlaceholder,
      authenticated: typeof data.authenticated === "boolean" ? data.authenticated : !!viewerId,
      followingCount: typeof data.followingCount === "number" ? data.followingCount : undefined,
      profiles: data.profiles || [],
      items: data.items || [],
      userPosts: data.userPosts || [],
      videos: data.videos || [],
      videoRollout: data.videoRollout || null,
      videoHasMore: !!data.videoHasMore,
      communities: data.communities || [],
      total: data.total || 0,
      hasMore: !!data.hasMore,
      nextOffset: data.nextOffset ?? null,
      seed: data.seed || "",
      sources: data.sources || [],
      last_sync_at: data.last_sync_at || 0,
      last_successful_sync_at: data.last_successful_sync_at || 0,
      sync_status: data.sync_status || null,
      refresh_interval_ms: SOCIAL_SYNC_INTERVAL_MS,
    });
  }

  if (path === "social/status" && method === "GET") {
    const status = await getSocialSyncStatus(env);
    return json({ ok: true, ...status });
  }

  if (path === "social/refresh" && method === "POST") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const source = String(url.searchParams.get("source") || "all").trim().toLowerCase();
    const section = String(url.searchParams.get("section") || "all").trim().toLowerCase();
    const profession = String(url.searchParams.get("profession") || "").trim();
    const community = String(url.searchParams.get("community") || "").trim();
    const seed = String(url.searchParams.get("seed") || "").trim().slice(0, 64);
    const seen = String(url.searchParams.get("seen") || "").trim().slice(0, 3000);
    const excludeIds = String(url.searchParams.get("exclude") || "").trim().slice(0, 3000);
    const joinedCommunities = String(url.searchParams.get("joined") || "").trim().slice(0, 1500);
    const defaultLimit = section === "personnel" ? 15 : 20;
    const limitParam = Number(url.searchParams.get("limit") || defaultLimit);
    const excludeVideos = String(url.searchParams.get("excludeVideos") || "").trim().slice(0, 1200);
    const recentVideos = String(url.searchParams.get("recentVideos") || "").trim().slice(0, 1200);
    let syncRes = null;
    try {
      const runSync = async () => {
        if (section === "personnel") {
          return { profiles: (await syncSocialProfiles(env)).length };
        }
        if (section === "community") {
          const comms = await syncSocialCommunities(env);
          const feedRes = await syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 });
          return { communities: comms.length, ...feedRes };
        }
        if (section !== "following") {
          return await syncSocialFeed(env, { force: true, maxSources: 6, maxSubrequests: 8 });
        }
        return { skipped: true };
      };
      const syncPromise = runSync().catch((err) => ({
        ok: false,
        error: err && err.message ? err.message : "Refresh failed",
      }));
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(syncPromise.catch(() => {}));
      }
      const timeoutToken = { ok: true, pending: true };
      syncRes = await Promise.race([
        syncPromise,
        new Promise((resolve) => setTimeout(() => resolve(timeoutToken), 2800)),
      ]);
    } catch (err) {
      syncRes = { ok: false, error: err && err.message ? err.message : "Refresh failed" };
    }
    const viewer = await currentUser(env, request);
    const viewerId = viewer ? viewer.id : "";
    const rawClientKey = String(url.searchParams.get("viewerKey") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    const data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: 0, viewerId, viewerKey, seed, seen, excludeIds, joinedCommunities, excludeVideos, recentVideos });
    const cookieMode = cookies(request)["pc_social_mode"] || "";
    const mode = await getSocialFeedMode(env, viewer, cookieMode);
    const fallbackPlaceholder = mode === "placeholder";
    return json({
      ok: true,
      mode,
      fallbackPlaceholder,
      authenticated: typeof data.authenticated === "boolean" ? data.authenticated : !!viewerId,
      followingCount: typeof data.followingCount === "number" ? data.followingCount : undefined,
      profiles: data.profiles || [],
      items: data.items || [],
      userPosts: data.userPosts || [],
      videos: data.videos || [],
      videoRollout: data.videoRollout || null,
      videoHasMore: !!data.videoHasMore,
      communities: data.communities || [],
      total: data.total || 0,
      hasMore: !!data.hasMore,
      nextOffset: data.nextOffset ?? null,
      seed: data.seed || "",
      sources: data.sources || [],
      last_sync_at: data.last_sync_at || 0,
      last_successful_sync_at: data.last_successful_sync_at || 0,
      sync_status: data.sync_status || null,
      refresh_interval_ms: SOCIAL_SYNC_INTERVAL_MS,
      sync: syncRes,
    });
  }

  if (path === "social/post" && method === "GET") {
    await limit(env, "social_post:" + ip, 60, 600);
    const id = String(url.searchParams.get("id") || "").trim();
    const offset = Number(url.searchParams.get("offset") || 0);
    const limitParam = Number(url.searchParams.get("limit") || 15);
    if (!id) throw bad("Missing post id.");
    const viewer = await currentUser(env, request);
    const detail = await getSocialPostDetail(env, { id, offset, limit: limitParam, viewerId: viewer ? viewer.id : "" });
    if (!detail || !detail.found) return json({ ok: false, error: "Post not found." }, 404);
    return json({ ok: true, ...detail });
  }

  if (path === "social/community" && method === "GET") {
    await limit(env, "social_comm:" + ip, 60, 600);
    const id = String(url.searchParams.get("id") || "").trim();
    const offset = Number(url.searchParams.get("offset") || 0);
    const limitParam = Number(url.searchParams.get("limit") || 20);
    if (!id) throw bad("Missing community id.");
    const viewer = await currentUser(env, request);
    const detail = await getSocialCommunityDetail(env, { id, offset, limit: limitParam, viewerId: viewer ? viewer.id : "" });
    if (!detail || !detail.found) return json({ ok: false, error: "Community not found." }, 404);
    return json({ ok: true, ...detail });
  }

  if (path === "social/placeholder-backup" && method === "GET") {
    const backup = await getSocialPlaceholderBackup(env);
    return json({ ok: true, ...backup });
  }

  if (path === "search" && method === "GET") {
    const startedAt = Date.now();
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    const category = String(url.searchParams.get("category") || "all").trim().toLowerCase();
    const limitParam = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "40", 10) || 40));
    const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);

    const emptyCounts = {
      businesses: 0,
      people: 0,
      posts: 0,
      products: 0,
      services: 0,
      bookings: 0,
      communities: 0,
      total: 0,
    };
    const emptyResults = {
      businesses: [],
      people: [],
      posts: [],
      products: [],
      services: [],
      bookings: [],
      communities: [],
    };

    if (!q) {
      return json({
        ok: true,
        query: "",
        category,
        results: emptyResults,
        all: [],
        counts: emptyCounts,
        meta: { latencyMs: 0, source: "d1", category },
      });
    }

    const qLower = q.toLowerCase();
    const qClean = qLower.replace(/^[@#]+/, "").trim();
    const qTokens = qClean
      .split(/[\s,]+/)
      .map((t) => t.replace(/^[@#]+/, "").trim())
      .filter(Boolean);

    if (!qClean || qTokens.length === 0) {
      return json({
        ok: true,
        query: q,
        category,
        results: emptyResults,
        all: [],
        counts: emptyCounts,
        meta: { latencyMs: Date.now() - startedAt, source: "d1", category },
      });
    }

    function levenshteinBounded(a, b, maxDist = 1) {
      if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
      if (a === b) return 0;
      const al = a.length;
      const bl = b.length;
      let prev = new Array(bl + 1);
      for (let j = 0; j <= bl; j++) prev[j] = j;
      for (let i = 1; i <= al; i++) {
        const cur = [i];
        let rowMin = cur[0];
        for (let j = 1; j <= bl; j++) {
          const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
          const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
          cur.push(v);
          if (v < rowMin) rowMin = v;
        }
        if (rowMin > maxDist) return maxDist + 1;
        prev = cur;
      }
      return prev[bl];
    }

    function extractHashtagsText(...chunks) {
      const seen = new Set();
      const out = [];
      for (const ch of chunks) {
        if (!ch) continue;
        const matches = String(ch).match(/#[a-z0-9_]{2,}/gi);
        if (!matches) continue;
        for (const m of matches) {
          const lm = m.toLowerCase();
          if (!seen.has(lm)) {
            seen.add(lm);
            out.push(m);
          }
        }
      }
      return out.join(" ");
    }

    function cleanHeadingTitle(rawTitle) {
      return String(rawTitle || "")
        .replace(/^File:/i, "")
        .replace(/\.(webm|mp4|mov|jpg|jpeg|png|webp)$/i, "")
        .replace(/_/g, " ")
        .trim();
    }

    function matchScore(text, weight = 1) {
      if (!text) return 0;
      const tLower = String(text).toLowerCase();
      if (!tLower) return 0;

      const textWords = tLower.split(/[^a-z0-9_]+/i).filter(Boolean);

      // Single-character searches (e.g. "J") match word/handle prefixes rather than random mid-word letters
      if (qClean.length === 1) {
        const ch = qClean;
        if (tLower === ch) return Math.round(100 * weight);
        if (tLower.startsWith(ch) || tLower.startsWith("@" + ch) || tLower.startsWith("#" + ch)) {
          return Math.round(92 * weight);
        }
        for (let i = 0; i < textWords.length; i++) {
          if (textWords[i].startsWith(ch)) {
            return Math.round((i === 0 ? 88 : 74) * weight);
          }
        }
        return 0;
      }

      if (tLower === qClean || tLower === "@" + qClean || tLower === "#" + qClean) {
        return Math.round(100 * weight);
      }
      if (tLower.startsWith(qClean) || tLower.startsWith("@" + qClean) || tLower.startsWith("#" + qClean)) {
        const nextIdx = tLower.startsWith(qClean) ? qClean.length : qClean.length + 1;
        const nextCh = tLower.charAt(nextIdx);
        const wholeStartWord = !nextCh || /[^a-z0-9_]/i.test(nextCh);
        return Math.round((wholeStartWord ? 97 : 94) * weight);
      }

      // Differentiate standalone word / phrase match from substring inside a longer word
      let hasWholeSingleWord = false;
      if (qTokens.length === 1) {
        for (let wi = 0; wi < textWords.length; wi++) {
          if (textWords[wi] === qClean) {
            hasWholeSingleWord = true;
            break;
          }
        }
      }
      if (hasWholeSingleWord) {
        return Math.round(93 * weight);
      }
      if (tLower.includes(qClean)) {
        const idx = tLower.indexOf(qClean);
        const before = idx === 0 ? " " : tLower.charAt(idx - 1);
        const after = tLower.charAt(idx + qClean.length) || " ";
        const wholePhrase = /[^a-z0-9_]/i.test(before) && /[^a-z0-9_]/i.test(after);
        return Math.round((wholePhrase ? 92 : 85) * weight);
      }

      let matchedTokens = 0;
      let exactWordHits = 0;
      let fuzzyHits = 0;

      for (const token of qTokens) {
        if (!token) continue;
        let hit = false;
        let isExact = false;
        if (token.length === 1) {
          for (const tw of textWords) {
            if (tw.startsWith(token)) {
              hit = true;
              if (tw === token) isExact = true;
              break;
            }
          }
        } else {
          for (const tw of textWords) {
            if (tw === token) {
              hit = true;
              isExact = true;
              break;
            }
            if (tw.startsWith(token) || tw.includes(token)) {
              hit = true;
              break;
            }
            if (token.length >= 4 && tw.length >= 4 && tw.charCodeAt(0) === token.charCodeAt(0)) {
              if (levenshteinBounded(tw, token, 1) <= 1) {
                hit = true;
                fuzzyHits++;
                break;
              }
            }
          }
          if (!hit && tLower.includes(token)) {
            hit = true;
          }
        }
        if (hit) {
          matchedTokens++;
          if (isExact) exactWordHits++;
        }
      }

      if (matchedTokens === 0) return 0;
      if (qTokens.length > 1 && matchedTokens < qTokens.length) {
        // Require all tokens when <= 2 words; allow partial high-signal match on 3+ words
        if (qTokens.length <= 2) return 0;
        const minNeeded = Math.max(2, Math.ceil(qTokens.length * 0.6));
        if (matchedTokens < minNeeded) return 0;
        return Math.round((46 + matchedTokens * 10 - fuzzyHits * 8) * weight);
      }
      if (qTokens.length > 1 && matchedTokens === qTokens.length) {
        return Math.round((86 + Math.min(8, exactWordHits * 3) - fuzzyHits * 6) * weight);
      }
      return Math.round((76 + (exactWordHits ? 8 : 0) - fuzzyHits * 15) * weight);
    }

    function escapeSqlLike(s) {
      return String(s || "").replace(/[!%_]/g, "!$&");
    }

    // Build pre-filter SQL LIKE predicates across tokens + short typo prefixes so multi-word and minor typo queries pass SQL fast
    function buildSqlLikeCondition(cols) {
      const expr = cols.map((c) => `LOWER(COALESCE(${c},''))`).join(" || ' ' || ");
      const longTokens = qTokens.filter((t) => t.length >= 2);
      const activeTokens = longTokens.length ? longTokens.slice(0, 4) : [qClean];
      const parts = [];
      const binds = [];
      for (const tok of activeTokens) {
        parts.push(`(${expr}) LIKE ? ESCAPE '!'`);
        binds.push(`%${escapeSqlLike(tok)}%`);
        if (tok.length >= 4) {
          parts.push(`(${expr}) LIKE ? ESCAPE '!'`);
          binds.push(`%${escapeSqlLike(tok.slice(0, 3))}%`);
        }
        if (activeTokens.length === 1 && tok.length >= 5) {
          parts.push(`(${expr}) LIKE ? ESCAPE '!'`);
          binds.push(`%${escapeSqlLike(tok[0])}%${escapeSqlLike(tok.slice(-2))}%`);
        }
      }
      return {
        sql: parts.length === 1 ? parts[0] : `(${parts.join(" OR ")})`,
        binds,
      };
    }

    function withTaskTimeout(promise, ms = 3000) {
      return Promise.race([
        promise,
        new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), ms)),
      ]);
    }

    const viewer = await currentUser(env, request).catch(() => null);
    const viewerId = viewer && viewer.id ? String(viewer.id) : "";

    const blockedIds = new Set();
    const blockedKeys = new Set();
    const followedUserIds = new Set();
    const followedBizIds = new Set();

    if (viewerId) {
      await Promise.allSettled([
        (async () => {
          const rows = await env.DB.prepare(
            "SELECT entity_id, entity_key FROM blocked_entities WHERE user_id=?"
          ).bind(viewerId).all();
          for (const r of rows.results || []) {
            if (r.entity_id) blockedIds.add(String(r.entity_id));
            if (r.entity_key) blockedKeys.add(String(r.entity_key));
          }
        })(),
        (async () => {
          const f = await getUserFollows(env, viewerId);
          for (const u of f.followedUserIds || []) followedUserIds.add(String(u));
          for (const b of f.followedBusinessIds || []) followedBizIds.add(String(b));
        })(),
      ]);
    }

    function isEntityBlocked(candidates) {
      if (!blockedIds.size && !blockedKeys.size) return false;
      for (const c of candidates) {
        if (!c) continue;
        const sc = String(c);
        if (blockedIds.has(sc) || blockedKeys.has(sc)) return true;
      }
      return false;
    }

    function isUserVisibleToViewer(stateStr, targetUserId) {
      if (viewerId && String(targetUserId) === viewerId) return true;
      let st = {};
      try { st = JSON.parse(stateStr || "{}"); } catch {}
      const priv = (st && typeof st.priv === "object" && st.priv) ? st.priv : {};
      const vis = Number(priv.vis || 0);
      if (vis === 2) return false;
      if (vis === 1 && !followedUserIds.has(String(targetUserId))) return false;
      return true;
    }

    const want = (cat) => category === "all" || category === cat;

    let businesses = [];
    let people = [];
    let posts = [];
    let products = [];
    let services = [];
    let bookings = [];
    let communities = [];

    const tasks = [];

    const catBudgetMs = category === "all" ? 2400 : 4000;
    const postBudgetMs = 4000;

    // 1. Registered Businesses
    if (want("businesses")) {
      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["b.name", "b.description", "b.category", "b.location"]);
        const res = await env.DB.prepare(
          "SELECT b.id, b.user_id, b.name, b.description, b.category, b.location, b.logo, b.images " +
          "FROM businesses b LEFT JOIN user_moderation_status ums ON ums.user_id=b.user_id " +
          "WHERE COALESCE(ums.is_banned,0)=0 AND " + cond.sql + " ORDER BY b.updated_at DESC LIMIT 100"
        ).bind(...cond.binds).all();
        for (const b of res.results || []) {
          if (isEntityBlocked([b.id, "biz_" + b.id, b.user_id, "usr_" + b.user_id])) continue;
          let imgs = [];
          try { imgs = JSON.parse(b.images || "[]"); } catch {}
          businesses.push({
            id: String(b.id),
            name: b.name || "",
            description: b.description || "",
            category: b.category || "Business",
            location: b.location || "",
            image: b.logo || (Array.isArray(imgs) && imgs[0]) || "",
            is_registered_business: true,
            type: "business",
          });
        }
      })().catch(() => {}), catBudgetMs));
    }

    // 2. Personnel (Registered Procinity users + active external_social_profiles)
    if (want("people")) {
      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["u.name", "u.handle", "u.headline", "u.bio", "u.location"]);
        const res = await env.DB.prepare(
          "SELECT u.id, u.name, u.handle, u.headline, u.bio, u.location, u.avatar, u.state " +
          "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
          "WHERE TRIM(COALESCE(u.name,''))<>'' AND COALESCE(ums.is_banned,0)=0 AND " + cond.sql + " " +
          "ORDER BY u.updated_at DESC LIMIT 80"
        ).bind(...cond.binds).all();
        for (const u of res.results || []) {
          const uid = String(u.id);
          if (isEntityBlocked([uid, "usr_" + uid, "ep_usr_" + uid, u.handle ? "h:" + String(u.handle).toLowerCase() : ""])) continue;
          if (!isUserVisibleToViewer(u.state, uid)) continue;
          people.push({
            id: "usr_" + uid,
            user_id: uid,
            name: u.name || "Procinity Member",
            handle: u.handle || "",
            username: u.handle || "",
            avatar: (u.avatar && String(u.avatar).startsWith("/api/images/")) ? u.avatar : "",
            bio: u.bio || u.headline || "",
            headline: u.headline || "",
            role: u.headline || u.bio || "Procinity Member",
            location: u.location || "",
            is_procinity_user: true,
            followKey: "ep_usr_" + uid,
            type: "person",
          });
        }
      })().catch(() => {}), catBudgetMs));

      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["name", "handle", "profession", "role", "location"]);
        const res = await env.DB.prepare(
          "SELECT id, source_id, actor, name, handle, avatar, profession, role, location, profile_url " +
          "FROM external_social_profiles " +
          "WHERE status='active' AND COALESCE(moderation_status,'') NOT IN ('rejected','quarantined','blocked') " +
          "AND " + cond.sql + " ORDER BY rowid ASC LIMIT 100"
        ).bind(...cond.binds).all();
        for (const p of res.results || []) {
          if (isEntityBlocked([p.id, "ep_" + p.id, p.handle ? "h:" + String(p.handle).toLowerCase() : ""])) continue;
          people.push({
            id: String(p.id),
            name: p.name || "",
            handle: p.handle || p.actor || "",
            username: p.handle || p.actor || "",
            avatar: p.avatar || "",
            bio: p.role || p.profession || "",
            headline: p.role || "",
            profession: p.profession || "",
            role: p.role || "",
            location: p.location || "",
            profile_url: p.profile_url || "",
            is_procinity_user: false,
            followKey: "ep_" + String(p.id),
            type: "person",
          });
        }
      })().catch(() => {}), catBudgetMs));
    }

    // 3. Posts (ALL catalogues: business_posts + external_social_posts + social_videos + discover_videos + social_placeholder_backup + curated Discover posts)
    if (want("posts")) {
      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["bp.content", "b.name", "b.category", "b.location"]);
        const res = await env.DB.prepare(
          "SELECT bp.id, bp.business_id, bp.user_id, bp.content, bp.image, bp.created_at, " +
          "b.name AS business_name, b.category AS business_category, b.location AS business_location, b.logo AS business_logo, u.state AS owner_state " +
          "FROM business_posts bp INNER JOIN businesses b ON b.id=bp.business_id " +
          "LEFT JOIN users u ON u.id=bp.user_id " +
          "LEFT JOIN user_moderation_status ums ON ums.user_id=bp.user_id " +
          "WHERE COALESCE(bp.moderation_status,'active')='active' AND COALESCE(ums.is_banned,0)=0 AND " + cond.sql + " " +
          "ORDER BY bp.created_at DESC LIMIT 120"
        ).bind(...cond.binds).all();
        for (const p of res.results || []) {
          if (isEntityBlocked([p.id, "bp_" + p.id, p.business_id, "biz_" + p.business_id, p.user_id, "usr_" + p.user_id])) continue;
          if (!isUserVisibleToViewer(p.owner_state, p.user_id)) continue;
          const cap = p.content || "";
          posts.push({
            id: "bp_" + String(p.id),
            raw_id: String(p.id),
            business_id: p.business_id,
            user_id: p.user_id,
            author_name: p.business_name || "Procinity Business",
            title: String(cap).split("\n")[0].slice(0, 120) || (p.business_name || "Post"),
            heading: p.business_name || "",
            caption: cap,
            content: cap,
            description: cap,
            hashtags: extractHashtagsText(cap),
            image_url: p.image || p.business_logo || "",
            category: p.business_category || "",
            location: p.business_location || "",
            created_at: p.created_at,
            source_kind: "business_post",
            type: "post",
          });
        }
      })().catch(() => {}), postBudgetMs));

      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["caption","creator_name","business_name","category","location"]);
        const res = await env.DB.prepare("SELECT id,caption,image_url,creator_name,creator_url,original_url,business_name,business_id,category,location,created_at FROM admin_discover_posts WHERE status='active' AND " + cond.sql + " ORDER BY created_at DESC LIMIT 250").bind(...cond.binds).all();
        for (const p of res.results || []) {
          if (isEntityBlocked([p.id,p.business_id])) continue;
          posts.push({id:String(p.id),author_name:p.creator_name || p.business_name || "Procinity Discover",author_handle:"",title:String(p.caption || "").split("\\n")[0].slice(0,110) || "Photo post",heading:p.business_name || "",caption:p.caption || "",content:p.caption || "",description:p.caption || "",image_url:p.image_url || "",original_url:p.original_url || "",creator_url:p.creator_url || "",business_name:p.business_name || "",business_id:p.business_id || "",category:p.category || "Discover",location:p.location || "",created_at:Number(p.created_at) || 0,source_kind:"admin_photo",type:"post"});
        }
      })().catch(() => {}), postBudgetMs));

      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["title", "content", "author_name", "author_handle", "topic", "source_name", "external_link_title", "extra_json"]);
        const res = await env.DB.prepare(
          "SELECT id, source_kind, source_name, author_name, author_handle, author_avatar, title, content, image_url, original_url, external_link_title, extra_json, published_ts, topic " +
          "FROM external_social_posts " +
          "WHERE status='active' AND COALESCE(moderation_status,'') NOT IN ('rejected','quarantined','blocked') " +
          "AND " + cond.sql + " ORDER BY published_ts DESC LIMIT 250"
        ).bind(...cond.binds).all();
        for (const p of res.results || []) {
          if (isEntityBlocked([p.id, p.author_handle, p.author_handle ? "h:" + String(p.author_handle).toLowerCase() : ""])) continue;
          let extra = {};
          try { if (p.extra_json) extra = JSON.parse(p.extra_json); } catch {}
          const headingTxt = p.external_link_title || (extra && extra.community_name) || "";
          const quoteTxt = (extra && (extra.quote_text || extra.alt_text)) || "";
          const bodyTxt = p.content || p.title || headingTxt || "";
          const primaryTitle = p.title || p.external_link_title || String(p.content || "").split("\n")[0].slice(0, 110) || (p.author_name || "Post");
          posts.push({
            id: String(p.id),
            author_name: p.author_name || p.source_name || "",
            author_handle: p.author_handle || "",
            author_avatar: p.author_avatar || "",
            title: primaryTitle,
            heading: headingTxt,
            caption: bodyTxt,
            content: bodyTxt,
            description: quoteTxt || bodyTxt,
            hashtags: extractHashtagsText(primaryTitle, headingTxt, bodyTxt, quoteTxt),
            image_url: p.image_url || "",
            original_url: p.original_url || "",
            topic: p.topic || (extra && extra.topic) || "",
            created_at: Number(p.published_ts) || 0,
            source_kind: p.source_kind || "external_post",
            type: "post",
          });
        }
      })().catch(() => {}), postBudgetMs));

      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["title", "caption", "author_name", "author_handle", "topic_category", "location"]);
        const res = await env.DB.prepare(
          "SELECT id, source_provider, title, caption, topic_category, location, thumbnail_url, video_url, author_name, author_handle, author_avatar, procinity_business_id, duration_sec, created_at " +
          "FROM social_videos " +
          "WHERE status='active' AND COALESCE(moderation_status,'approved')='approved' " +
          "AND " + cond.sql + " ORDER BY created_at DESC LIMIT 200"
        ).bind(...cond.binds).all();
        for (const v of res.results || []) {
          if (isEntityBlocked([v.id, v.author_handle, v.procinity_business_id])) continue;
          const cap = v.caption || v.title || "";
          posts.push({
            id: String(v.id),
            author_name: v.author_name || "",
            author_handle: v.author_handle || "",
            author_avatar: v.author_avatar || "",
            title: v.title || String(v.caption || "").slice(0, 110) || "Video Post",
            heading: v.title || "",
            caption: cap,
            content: cap,
            description: cap,
            hashtags: extractHashtagsText(v.title, cap),
            image_url: v.thumbnail_url || "",
            video_url: v.video_url || "",
            topic: v.topic_category || "",
            location: v.location || "",
            created_at: Number(v.created_at) || 0,
            source_kind: "social_video",
            type: "post",
          });
        }
      })().catch(() => {}), postBudgetMs));

      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["caption", "source_title", "business_name", "business_category", "category", "location", "author"]);
        const res = await env.DB.prepare(
          "SELECT id, source_provider, source_title, caption, category, location, thumbnail_url, video_url, author, business_name, business_category, business_url, procinity_business_id, duration_sec, license_name, source_url, created_at " +
          "FROM discover_videos " +
          "WHERE status='active' AND " + cond.sql + " ORDER BY created_at DESC LIMIT 250"
        ).bind(...cond.binds).all();
        for (const v of res.results || []) {
          if (isEntityBlocked([v.id, v.procinity_business_id])) continue;
          const cleanedHeading = cleanHeadingTitle(v.source_title);
          const cap = v.caption || "";
          const bizTitle = v.business_name || "";
          posts.push({
            id: String(v.id),
            author_name: bizTitle || v.author || "",
            business_name: bizTitle,
            business_id: v.procinity_business_id || "",
            title: bizTitle || cleanedHeading || String(cap).slice(0, 90) || "Discover Video",
            heading: cleanedHeading && cleanedHeading !== bizTitle ? cleanedHeading : "",
            caption: cap,
            content: cap,
            description: cap,
            hashtags: extractHashtagsText(bizTitle, cleanedHeading, cap),
            image_url: v.thumbnail_url || "",
            video_url: v.video_url || "",
            category: v.business_category || v.category || "",
            location: v.location || "",
            business_url: v.business_url || "",
            source_url: v.source_url || "",
            creator_url: v.creator_url || "",
            license_name: v.license_name || "",
            duration_sec: v.duration_sec || 15,
            created_at: Number(v.created_at) || 0,
            source_kind: "discover_video",
            type: "post",
          });
        }
      })().catch(() => {}), postBudgetMs));

      // Social placeholder backup posts (if present in D1 backup)
      tasks.push(withTaskTimeout((async () => {
        const bk = await getSocialPlaceholderBackup(env).catch(() => null);
        if (!bk || !bk.payload) return;
        const pObj = bk.payload;
        const peopleList = Array.isArray(pObj.PEOPLE) ? pObj.PEOPLE : [];
        if (Array.isArray(pObj.POSTS)) {
          pObj.POSTS.forEach((pt, idx) => {
            if (!pt || !pt.t) return;
            const author = (typeof pt.p === "number" && peopleList[pt.p]) ? peopleList[pt.p] : {};
            posts.push({
              id: "bk_post_" + idx,
              author_name: author.n || "Member",
              title: String(pt.t).slice(0, 100),
              heading: author.role || "",
              caption: pt.t,
              content: pt.t,
              description: pt.t,
              hashtags: extractHashtagsText(pt.t),
              category: author.role || "",
              location: author.loc || "",
              source_kind: "placeholder_post",
              type: "post",
            });
          });
        }
        if (Array.isArray(pObj.communityPosts)) {
          pObj.communityPosts.forEach((cp, idx) => {
            if (!cp || !cp.text) return;
            posts.push({
              id: "bk_comm_" + idx,
              author_name: cp.authorName || cp.community || "Community Member",
              title: String(cp.text).slice(0, 100),
              heading: cp.community || "",
              caption: cp.text,
              content: cp.text,
              description: cp.text,
              hashtags: extractHashtagsText(cp.text),
              category: cp.community || "",
              source_kind: "placeholder_post",
              type: "post",
            });
          });
        }
        if (Array.isArray(pObj.businessUpdates)) {
          pObj.businessUpdates.forEach((bu, idx) => {
            if (!bu || !bu.text) return;
            posts.push({
              id: "bk_bizu_" + idx,
              author_name: bu.bizName || "Business",
              title: bu.bizName || String(bu.text).slice(0, 100),
              heading: bu.category || "",
              caption: bu.text,
              content: bu.text,
              description: bu.text,
              hashtags: extractHashtagsText(bu.text),
              category: bu.category || "",
              location: bu.loc || "",
              source_kind: "placeholder_post",
              type: "post",
            });
          });
        }
      })().catch(() => {}), 1500));

      // Curated Discover business photo/showcase posts (rendered in Discover feed as posts)
      if (Array.isArray(VERIFIED_DISCOVER_BIZ)) {
        for (const vb of VERIFIED_DISCOVER_BIZ) {
          if (!vb || !vb.n) continue;
          const cap = vb.t || "";
          posts.push({
            id: "dpost_" + String(vb.id || vb.n),
            author_name: vb.n,
            business_name: vb.n,
            title: vb.n,
            heading: vb.c ? (vb.n + " · " + vb.c) : vb.n,
            caption: cap,
            content: cap,
            description: cap,
            hashtags: extractHashtagsText(cap),
            image_url: vb.img || vb.cardImg || vb.logo || "",
            category: vb.c || "Discover",
            location: vb.loc || "",
            source_kind: "discover_post",
            raw_disc_post: vb,
            type: "post",
          });
        }
      }
    }

    // 4. Products
    if (want("products")) {
      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["p.name", "p.description", "p.category", "p.condition", "b.name"]);
        const res = await env.DB.prepare(
          "SELECT p.id, p.business_id, p.user_id, p.name, p.description, p.price, p.currency, p.category, p.condition, p.images, b.name AS business_name " +
          "FROM products p LEFT JOIN businesses b ON b.id=p.business_id " +
          "LEFT JOIN user_moderation_status ums ON ums.user_id=p.user_id " +
          "WHERE COALESCE(p.published,1)=1 AND COALESCE(ums.is_banned,0)=0 AND " + cond.sql + " " +
          "ORDER BY p.updated_at DESC LIMIT 100"
        ).bind(...cond.binds).all();
        for (const prod of res.results || []) {
          if (isEntityBlocked([prod.id, prod.business_id, "biz_" + prod.business_id, prod.user_id])) continue;
          let imgs = [];
          try { imgs = JSON.parse(prod.images || "[]"); } catch {}
          products.push({
            id: String(prod.id),
            business_id: prod.business_id || "",
            business_name: prod.business_name || "",
            name: prod.name || "",
            description: prod.description || "",
            price: prod.price != null ? Number(prod.price) : 0,
            currency: prod.currency || "USD",
            category: prod.category || "General",
            condition: prod.condition || "New",
            image: (Array.isArray(imgs) && imgs[0]) || "",
            images: Array.isArray(imgs) ? imgs : [],
            is_registered_product: true,
            type: "product",
          });
        }
      })().catch(() => {}), catBudgetMs));
    }

    // 5. Communities
    if (want("communities")) {
      tasks.push(withTaskTimeout((async () => {
        const cond = buildSqlLikeCondition(["name", "description", "topic", "source_platform"]);
        const res = await env.DB.prepare(
          "SELECT id, name, emoji, avatar, topic, description, members_count, members_label, community_url " +
          "FROM external_social_communities " +
          "WHERE status='active' AND COALESCE(moderation_status,'') NOT IN ('rejected','quarantined','blocked') " +
          "AND " + cond.sql + " ORDER BY COALESCE(members_count,0) DESC LIMIT 60"
        ).bind(...cond.binds).all();
        for (const c of res.results || []) {
          if (isEntityBlocked([c.id])) continue;
          communities.push({
            id: String(c.id),
            name: c.name || "",
            emoji: c.emoji || "💬",
            description: c.description || "",
            topic: c.topic || "",
            avatar: c.avatar || "",
            members_count: c.members_count != null ? Number(c.members_count) : null,
            members_label: c.members_label || "",
            community_url: c.community_url || "",
            type: "community",
          });
        }
      })().catch(() => {}), catBudgetMs));
    }

    // 6. Services & Bookings from cached SQLite bookings_directory (never block Businesses or Posts)
    if (want("services") || want("bookings")) {
      tasks.push(withTaskTimeout((async () => {
        const dirRows = await getSearchBookingsDirectory(env);
        if (want("services") && Array.isArray(dirRows["v4:services"])) {
          for (const sv of dirRows["v4:services"]) {
            if (!sv || !sv.name) continue;
            services.push({
              id: String(sv.id || ""),
              name: sv.name || "",
              provider: sv.provider || "",
              type_label: sv.type || "",
              description: sv.desc || sv.type || "",
              category: sv.category || "Services",
              destination: sv.destination || "",
              location: sv.destination || "",
              price: sv.price != null ? sv.price : null,
              rating: sv.rating != null ? sv.rating : null,
              reviews: sv.reviews != null ? sv.reviews : null,
              icon: sv.icon || "🛠️",
              images: Array.isArray(sv.images) ? sv.images : [],
              image: (Array.isArray(sv.images) && sv.images[0]) || "",
              amenities: Array.isArray(sv.amenities) ? sv.amenities : [],
              bookingUrl: sv.bookingUrl || "",
              source: sv.source || "",
              verified: !!sv.verified,
              type: "service",
            });
          }
        }
        if (want("bookings")) {
          const bkBuckets = [
            ["v4:hotels", "hotels", "Stay"],
            ["v4:rentals_A", "rentals_A", "Apartment"],
            ["v4:rentals_V", "rentals_V", "Vehicle"],
            ["v4:restaurants", "restaurants", "Restaurant"],
            ["v4:trips", "trips", "Trip"],
          ];
          for (const [bKey, bucketName, defaultSubtype] of bkBuckets) {
            const arr = dirRows[bKey];
            if (!Array.isArray(arr)) continue;
            for (const item of arr) {
              if (!item || !item.name) continue;
              bookings.push({
                id: String(item.id || ""),
                name: item.name || item.title || "",
                subtype: item.type || item.cuisine || item.category || defaultSubtype,
                destination: item.destination || item.location || "",
                location: item.destination || item.location || "",
                description: item.desc || item.cuisine || item.type || "",
                price: item.price != null ? item.price : null,
                rating: item.rating != null ? item.rating : null,
                image: (Array.isArray(item.images) && item.images[0]) || "",
                images: Array.isArray(item.images) ? item.images : [],
                booking_bucket: bucketName,
                raw_item: item,
                type: "booking",
              });
            }
          }
        }
      })().catch(() => {}), catBudgetMs));
    }

    await Promise.allSettled(tasks);

    function scoreFieldTuple(fieldsWithWeights) {
      let best = 0;
      for (const [txt, w] of fieldsWithWeights) {
        if (!txt) continue;
        const s = matchScore(txt, w);
        if (s > best) best = s;
      }
      // Also score joined text so multi-word queries spanning title + heading + caption + hashtags match cleanly
      const joined = fieldsWithWeights.map((x) => x[0]).filter(Boolean).join(" ");
      if (joined) {
        const js = matchScore(joined, 0.90);
        if (js > best) best = js;
      }
      return best;
    }

    function processCategory(list, fieldsFn) {
      const out = [];
      for (const item of list) {
        const s = scoreFieldTuple(fieldsFn(item));
        if (s > 0) out.push({ ...item, score: s });
      }
      out.sort((a, b) => b.score - a.score || (Number(b.created_at || 0) - Number(a.created_at || 0)));
      return out;
    }

    function dedupeMatchedPosts(list) {
      const byCanon = new Map();
      for (const p of list) {
        const pid = String(p.id || "");
        const baseId = pid.startsWith("svid_") ? pid.slice(5) : pid;
        const textSig = (String(p.title || "").toLowerCase().trim() + "::" + String(p.caption || "").toLowerCase().trim().slice(0, 90));
        const key = baseId || textSig;
        const prev = byCanon.get(key);
        if (!prev) {
          byCanon.set(key, p);
        } else {
          // Prefer discover_video over mirrored svid_ copy and keep highest score
          const pScore = Number(p.score || 0);
          const prevScore = Number(prev.score || 0);
          const preferNew = (p.source_kind === "discover_video" && prev.source_kind === "social_video") ||
            (pScore > prevScore && !(prev.source_kind === "discover_video" && p.source_kind === "social_video"));
          if (preferNew) {
            byCanon.set(key, {
              ...prev,
              ...p,
              score: Math.max(pScore, prevScore),
            });
          } else {
            byCanon.set(key, {
              ...p,
              ...prev,
              score: Math.max(pScore, prevScore),
            });
          }
        }
      }
      return Array.from(byCanon.values()).sort(
        (a, b) => b.score - a.score || (Number(b.created_at || 0) - Number(a.created_at || 0))
      );
    }

    const matchedBiz = processCategory(businesses, (b) => [
      [b.name, 1.1],
      [b.category, 0.95],
      [b.description, 0.9],
      [b.location, 0.85],
    ]);
    const matchedPeople = processCategory(people, (p) => [
      [p.name, 1.15],
      [p.handle, 1.1],
      [p.username, 1.1],
      [p.role, 0.9],
      [p.profession, 0.9],
      [p.headline, 0.9],
      [p.bio, 0.85],
      [p.location, 0.8],
    ]);
    const matchedPosts = dedupeMatchedPosts(processCategory(posts, (p) => [
      [p.title, 1.28],
      [p.heading, 1.18],
      [p.hashtags, 1.12],
      [p.caption, 1.0],
      [p.content, 0.98],
      [p.description, 0.95],
      [p.author_name, 0.92],
      [p.author_handle, 0.9],
      [p.topic, 0.85],
      [p.category, 0.85],
      [p.location, 0.8],
    ]));
    const matchedProds = processCategory(products, (pr) => [
      [pr.name, 1.1],
      [pr.category, 0.95],
      [pr.description, 0.9],
      [pr.business_name, 0.85],
    ]);
    const matchedSvc = processCategory(services, (s) => [
      [s.name, 1.1],
      [s.type_label, 1.05],
      [s.category, 0.95],
      [s.provider, 0.95],
      [s.description, 0.9],
      [s.destination, 0.85],
    ]);
    const matchedBk = processCategory(bookings, (bk) => [
      [bk.name, 1.1],
      [bk.subtype, 0.95],
      [bk.destination, 0.9],
      [bk.description, 0.85],
    ]).map(({ raw_item, ...rest }) => ({ ...rest, booking_item: raw_item }));
    const matchedComm = processCategory(communities, (c) => [
      [c.name, 1.15],
      [c.topic, 1.0],
      [c.description, 0.9],
    ]);

    const allResults = [
      ...matchedBiz.slice(0, 10),
      ...matchedPeople.slice(0, 10),
      ...matchedPosts.slice(0, 20),
      ...matchedProds.slice(0, 10),
      ...matchedSvc.slice(0, 10),
      ...matchedComm.slice(0, 10),
      ...matchedBk.slice(0, 10),
    ].sort((a, b) => b.score - a.score || (Number(b.created_at || 0) - Number(a.created_at || 0)));

    return json({
      ok: true,
      query: q,
      category,
      results: {
        businesses: matchedBiz.slice(offset, offset + limitParam),
        people: matchedPeople.slice(offset, offset + limitParam),
        posts: matchedPosts.slice(offset, offset + limitParam),
        products: matchedProds.slice(offset, offset + limitParam),
        services: matchedSvc.slice(offset, offset + limitParam),
        bookings: matchedBk.slice(offset, offset + limitParam),
        communities: matchedComm.slice(offset, offset + limitParam),
      },
      all: allResults.slice(offset, offset + Math.max(limitParam, 45)),
      counts: {
        businesses: matchedBiz.length,
        people: matchedPeople.length,
        posts: matchedPosts.length,
        products: matchedProds.length,
        services: matchedSvc.length,
        bookings: matchedBk.length,
        communities: matchedComm.length,
        total:
          matchedBiz.length +
          matchedPeople.length +
          matchedPosts.length +
          matchedProds.length +
          matchedSvc.length +
          matchedBk.length +
          matchedComm.length,
      },
      meta: {
        latencyMs: Date.now() - startedAt,
        source: "d1",
        category,
      },
    });
  }

  if (path === "social/mode" && method === "POST") {
    await limit(env, "social_mode:" + ip, 30, 600);
    const b = await body();
    const reqMode = String(b.mode || "").trim().toLowerCase();
    if (reqMode !== "external" && reqMode !== "placeholder") {
      throw bad("Choose external or placeholder mode.");
    }
    const viewer = await currentUser(env, request);
    const savedMode = await setSocialFeedMode(env, reqMode, viewer);
    return json(
      { ok: true, mode: savedMode, persistedToAccount: !!(viewer && viewer.id) },
      200,
      { "set-cookie": socialModeCookie(request, savedMode) }
    );
  }

  if (path === "social/videos" && method === "GET") {
    const sp = url.searchParams;
    try {
      const viewer = await currentUser(env, request);
      const viewerId = viewer ? viewer.id : "";
      const rawClientKey = String(sp.get("viewerKey") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
      const section = String(sp.get("section") || "explore").trim().toLowerCase();
      let followedUserIds = [];
      let followedBusinessIds = [];
      if (viewerId) {
        try {
          const fData = await getUserFollows(env, viewerId);
          followedUserIds = fData.followedUserIds || [];
          followedBusinessIds = fData.followedBusinessIds || [];
        } catch {}
      }
      const payload = await getSocialVideosFeed(env, {
        q: sp.get("q") || "",
        section: section === "following" ? "following" : "explore",
        limit: sp.get("limit") || 12,
        offset: sp.get("offset") || 0,
        viewerId,
        viewerKey,
        seed: sp.get("seed") || "",
        exclude: sp.get("exclude") || "",
        recent: sp.get("recent") || "",
        followedUserIds,
        followedBusinessIds,
        record: sp.get("record") === "1",
      });
      try {
        const bg = Promise.resolve().then(() => syncSocialVideos(env, { force: false })).catch(() => {});
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(bg);
      } catch {}
      return json(payload, 200, {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      });
    } catch (err) {
      console.error("[Social Videos Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "Could not load Social videos right now." }, 502);
    }
  }

  if (path === "social/videos/seen" && method === "POST") {
    await limit(env, "soc_vid_seen:" + ip, 60, 600);
    const b = await body();
    const viewer = await currentUser(env, request);
    const rawClientKey = String((b && b.viewerKey) || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    const viewerKey = viewer ? "u_" + viewer.id : (rawClientKey ? (rawClientKey.startsWith("g_") ? rawClientKey : "g_" + rawClientKey) : "");
    const ids = Array.isArray(b && b.ids) ? b.ids.slice(0, 30) : [];
    const written = viewerKey ? await recordSeenSocialVideos(env, viewerKey, ids) : 0;
    return json({ ok: true, recorded: written });
  }

  if (path === "social/videos/unavailable" && method === "POST") {
    const b = await body();
    if (!b || !b.id) return json({ ok: false, error: "Missing video id." }, 400);
    await limit(env, "soc_vid_unavail:" + ip, 30, 600);
    const res = await reportUnavailableSocialVideo(env, {
      id: b.id,
      reason: b.reason || "",
    });
    return json(res, res.ok ? 200 : 404);
  }

  // --- public business engagement tracking (profile visits & contact clicks) ---
  const bizEventMatch = path.match(/^businesses\/([^/]+)\/events$/);
  if (bizEventMatch && method === "POST") {
    await ensureBusinessAnalyticsEventsTable(env);
    const bizId = decodeURIComponent(bizEventMatch[1]);
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    const viewer = await currentUser(env, request);
    if (viewer && viewer.id === biz.user_id) {
      return json({ ok: true, skipped: "owner" });
    }
    const rlKey = viewer ? viewer.id : ip;
    await limit(env, "biz_evt:" + rlKey, 180, 600);
    const b = await body();
    const eventType = String((b && b.event_type) || "").trim().toLowerCase();
    if (!BIZ_EVENT_TYPES.has(eventType)) throw bad("Unsupported event_type.");
    const rawSrc = String((b && b.source) || "profile").trim().toLowerCase();
    const source = LEAD_SOURCES.has(rawSrc) ? rawSrc : "profile";
    const videoId = cleanText((b && b.video_id) || "", 120, "Video");
    const viewerKey = viewer ? `u:${viewer.id}` : `anon:${await sha256hex(ip + "|" + (request.headers.get("user-agent") || ""))}`;
    await env.DB.prepare(
      "INSERT INTO business_analytics_events(id, business_id, event_type, source, viewer_key, video_id, created_at) VALUES(?,?,?,?,?,?,?)"
    ).bind("bevt_" + crypto.randomUUID(), bizId, eventType, source, viewerKey.slice(0, 80), videoId, Date.now()).run();
    return json({ ok: true });
  }

  // --- public business reviews (safe public reviewer profile only; zero emails/phones) ---
  const bizReviewsPubMatch = path.match(/^businesses\/([^/]+)\/reviews$/);
  if (bizReviewsPubMatch && method === "GET") {
    await ensureBusinessReviewsTables(env);
    const bizId = decodeURIComponent(bizReviewsPubMatch[1]);
    const biz = await env.DB.prepare("SELECT id, user_id, name FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    const viewer = await currentUser(env, request);
    const r = await env.DB.prepare(
      "SELECT br.id, br.business_id, br.user_id, br.rating, br.title, br.comment, br.verified_purchase, br.owner_reply, br.owner_reply_at, br.created_at, br.updated_at, " +
      "u.name AS reviewer_name, u.handle AS reviewer_handle, u.avatar AS reviewer_avatar " +
      "FROM business_reviews br LEFT JOIN users u ON u.id=br.user_id " +
      "WHERE br.business_id=? AND br.status='active' ORDER BY br.created_at DESC LIMIT 200"
    ).bind(bizId).all();
    const rows = r.results || [];
    let reportedSet = new Set();
    if (viewer && viewer.id === biz.user_id && rows.length) {
      const repRes = await env.DB.prepare(
        "SELECT review_id FROM business_review_reports WHERE business_id=? AND reporter_user_id=?"
      ).bind(bizId, viewer.id).all();
      reportedSet = new Set((repRes.results || []).map((x) => x.review_id));
    }
    const breakdown = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
    let sum = 0;
    let viewerReviewed = false;
    const reviews = rows.map((row) => {
      const ratingNum = Math.max(1, Math.min(5, Math.round(Number(row.rating) || 0)));
      sum += ratingNum;
      breakdown[String(ratingNum)] = (breakdown[String(ratingNum)] || 0) + 1;
      if (viewer && viewer.id === row.user_id) viewerReviewed = true;
      return {
        id: row.id,
        business_id: row.business_id,
        reviewer_user_id: row.user_id,
        reviewer_name: row.reviewer_name || (row.reviewer_handle ? "@" + row.reviewer_handle : "Procinity Member"),
        reviewer_handle: row.reviewer_handle || "",
        reviewer_avatar: (row.reviewer_avatar && String(row.reviewer_avatar).startsWith("/api/images/")) ? row.reviewer_avatar : "",
        rating: ratingNum,
        title: row.title || "",
        comment: row.comment || "",
        verified_purchase: !!row.verified_purchase,
        owner_reply: row.owner_reply || "",
        owner_reply_at: row.owner_reply_at || null,
        reported_by_owner: reportedSet.has(row.id),
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    });
    const totalReviews = reviews.length;
    const avgRating = totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : null;
    return json({
      ok: true,
      business_id: bizId,
      average_rating: avgRating,
      total_reviews: totalReviews,
      rating_breakdown: breakdown,
      viewer_has_reviewed: viewerReviewed,
      is_owner: !!(viewer && viewer.id === biz.user_id),
      reviews,
    });
  }

  async function ensureAdminAnalyticsTables(env) {
    if (!env || !env.DB || _adminAnalyticsReadyDbs.has(env.DB)) return;
    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_usage_sessions (session_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,country TEXT NOT NULL DEFAULT 'Unknown',active_seconds INTEGER NOT NULL DEFAULT 0,first_seen_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_admin_usage_user_last ON admin_usage_sessions(user_id,last_seen_at DESC)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_admin_usage_country_last ON admin_usage_sessions(country,last_seen_at DESC)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_usage_daily (user_id TEXT NOT NULL,day TEXT NOT NULL,active_seconds INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,day))"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS site_visitors (visitor_id TEXT PRIMARY KEY,first_seen_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,visit_count INTEGER NOT NULL DEFAULT 1,is_admin_seen INTEGER NOT NULL DEFAULT 0,last_user_id TEXT NOT NULL DEFAULT '',last_device_type TEXT NOT NULL DEFAULT 'unknown')"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen ON site_visitors(last_seen_at DESC)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS site_visits (visit_id TEXT PRIMARY KEY,visitor_id TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT '',is_authenticated INTEGER NOT NULL DEFAULT 0,is_admin INTEGER NOT NULL DEFAULT 0,is_returning INTEGER NOT NULL DEFAULT 0,device_type TEXT NOT NULL DEFAULT 'unknown',path TEXT NOT NULL DEFAULT '/',referrer TEXT NOT NULL DEFAULT '',user_agent TEXT NOT NULL DEFAULT '',page_views INTEGER NOT NULL DEFAULT 1,first_seen_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits(visitor_id,last_seen_at DESC)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_visits_last_seen ON site_visits(last_seen_at DESC)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_visits_admin_seen ON site_visits(is_admin,last_seen_at DESC)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS site_usage_sessions (session_id TEXT PRIMARY KEY,visitor_id TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT '',is_admin INTEGER NOT NULL DEFAULT 0,active_seconds INTEGER NOT NULL DEFAULT 0,first_seen_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_usage_last_seen ON site_usage_sessions(last_seen_at DESC)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS site_usage_daily (visitor_id TEXT NOT NULL,day TEXT NOT NULL,active_seconds INTEGER NOT NULL DEFAULT 0,is_admin INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(visitor_id,day))"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS site_page_view_events (event_id TEXT PRIMARY KEY,visit_id TEXT NOT NULL,visitor_id TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT '',is_admin INTEGER NOT NULL DEFAULT 0,path TEXT NOT NULL DEFAULT '/',created_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_pv_visit ON site_page_view_events(visit_id,created_at DESC)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS registration_events (user_id TEXT PRIMARY KEY,visitor_id TEXT NOT NULL DEFAULT '',visit_id TEXT NOT NULL DEFAULT '',auth_method TEXT NOT NULL,created_at INTEGER NOT NULL)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_registration_events_created ON registration_events(created_at DESC)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_registration_events_visitor ON registration_events(visitor_id)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS analytics_counters (day TEXT NOT NULL,metric TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,metric))"),
    ]);
    // Safely migrate older tables without losing existing records.
    const migrations = [
      ["site_visitors", "visit_count", "ALTER TABLE site_visitors ADD COLUMN visit_count INTEGER NOT NULL DEFAULT 1"],
      ["site_visitors", "is_admin_seen", "ALTER TABLE site_visitors ADD COLUMN is_admin_seen INTEGER NOT NULL DEFAULT 0"],
      ["site_visitors", "last_user_id", "ALTER TABLE site_visitors ADD COLUMN last_user_id TEXT NOT NULL DEFAULT ''"],
      ["site_visitors", "last_device_type", "ALTER TABLE site_visitors ADD COLUMN last_device_type TEXT NOT NULL DEFAULT 'unknown'"],
      ["site_usage_sessions", "user_id", "ALTER TABLE site_usage_sessions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''"],
      ["site_usage_sessions", "is_admin", "ALTER TABLE site_usage_sessions ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0"],
      ["site_usage_daily", "is_admin", "ALTER TABLE site_usage_daily ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0"],
    ];
    for (const [table, col, sql] of migrations) {
      try {
        const info = await env.DB.prepare("PRAGMA table_info(" + table + ")").all();
        const cols = new Set((info.results || []).map((c) => c.name));
        if (!cols.has(col)) await env.DB.prepare(sql).run();
      } catch (err) {
        const msg = String((err && err.message) || "");
        if (!msg.includes("duplicate column")) console.warn("[Analytics Migration]", table, col, msg);
      }
    }
    try {
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_usage_admin_seen ON site_usage_sessions(is_admin,last_seen_at DESC)").run();
    } catch {}
    // Backfill any pre-migration site_visitors rows into site_visits without overwriting real visits.
    try {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO site_visits(visit_id,visitor_id,user_id,is_authenticated,is_admin,is_returning,device_type,path,referrer,user_agent,page_views,first_seen_at,last_seen_at) " +
        "SELECT 'legacy_' || visitor_id, visitor_id, COALESCE(last_user_id,''), CASE WHEN COALESCE(last_user_id,'')<>'' THEN 1 ELSE 0 END, COALESCE(is_admin_seen,0), 0, COALESCE(NULLIF(last_device_type,''),'unknown'), '/', '', '', 1, COALESCE(first_seen_at,0), COALESCE(last_seen_at,COALESCE(first_seen_at,0)) " +
        "FROM site_visitors WHERE NOT EXISTS (SELECT 1 FROM site_visits sv WHERE sv.visitor_id = site_visitors.visitor_id)"
      ).run();
    } catch (err) {
      console.warn("[Analytics Backfill]", String((err && err.message) || err));
    }
    // Backfill any pre-existing accounts into registration_events without modifying users.
    try {
      const uInfo = await env.DB.prepare("PRAGMA table_info(users)").all();
      const uCols = new Set((uInfo.results || []).map((c) => c.name));
      if (uCols.has("id")) {
        const hasG = uCols.has("google_sub");
        const hasP = uCols.has("pw_hash");
        const hasC = uCols.has("created_at");
        const methodExpr = hasG && hasP
          ? "CASE WHEN u.google_sub IS NOT NULL AND trim(u.google_sub)<>'' AND u.pw_hash IS NOT NULL AND trim(u.pw_hash)<>'' THEN 'Google / Password' WHEN u.google_sub IS NOT NULL AND trim(u.google_sub)<>'' THEN 'Google' WHEN u.pw_hash IS NOT NULL AND trim(u.pw_hash)<>'' THEN 'Password' WHEN EXISTS (SELECT 1 FROM passkeys p WHERE p.user_id=u.id) THEN 'Passkey' ELSE 'Unknown' END"
          : (hasG ? "CASE WHEN u.google_sub IS NOT NULL AND trim(u.google_sub)<>'' THEN 'Google' ELSE 'Unknown' END" : (hasP ? "CASE WHEN u.pw_hash IS NOT NULL AND trim(u.pw_hash)<>'' THEN 'Password' ELSE 'Unknown' END" : "'Unknown'"));
        const createdExpr = hasC ? normalizeTsExpr("u.created_at") : "0";
        await env.DB.prepare(
          "INSERT OR IGNORE INTO registration_events(user_id,visitor_id,visit_id,auth_method,created_at) " +
          "SELECT u.id,'',''," + methodExpr + ",COALESCE(" + createdExpr + ",0) FROM users u"
        ).run();
      }
    } catch (err) {
      console.warn("[Registration Backfill]", String((err && err.message) || err));
    }
    _adminAnalyticsReadyDbs.add(env.DB);
  }

  // Public visitor tracking endpoints (must live ABOVE requireUser so anonymous & pre-auth visitors are recorded).
  if ((path === "analytics/visit" || path === "app/presence") && method === "POST") {
    if (isAutomatedRequest(request)) {
      await incrementAnalyticsCounter(env, "bot_filtered_requests", 1);
      return json({ ok: true, filtered: true, reason: "automated" });
    }
    const payload = await body();
    const cookieVid = cookies(request).pc_vid || "";
    const visitorId = sanitizeVisitorId(payload.visitor_id || cookieVid);
    if (!visitorId) throw bad("Invalid visitor identifier.", 400);
    try { await limit(env, "avisit:" + ip + ":" + visitorId.slice(0, 16), 240, 60); }
    catch (err) { if (err instanceof HttpError && err.status === 429) throw err; }
    await ensureAdminAnalyticsTables(env);
    const now = Date.now();
    const dayBucket = new Date(now).toISOString().slice(0, 10);
    const rawVisitId = sanitizeVisitId(payload.visit_id);
    const visitId = rawVisitId || ("v_" + (await sha256hex(visitorId + ":" + dayBucket)).slice(0, 28));
    const rawEventId = String(payload.event_id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
    const eventId = rawEventId.length >= 8 ? rawEventId : "";
    const isPageView = payload.is_pageview === true || payload.is_pageview === 1;
    const isAuthSync = payload.is_auth_sync === true || payload.is_auth_sync === 1;
    const trackPath = sanitizeTrackPath(payload.path);
    const referrer = sanitizeTrackReferrer(payload.referrer);
    const ua = String(request.headers.get("user-agent") || "").slice(0, 240);
    const deviceType = detectDeviceType(ua);

    // Server-side identity resolution only (never trust client is_admin/user_id).
    const authUser = await currentUser(env, request);
    const userId = authUser ? String(authUser.id || "") : "";
    const isAuthenticated = authUser ? 1 : 0;
    const isAdmin = isAnalyticsExcludedAdmin(env, authUser) ? 1 : 0;

    const existingVisit = await env.DB.prepare(
      "SELECT visit_id, visitor_id, is_returning, is_admin, user_id, is_authenticated, page_views FROM site_visits WHERE visit_id=?"
    ).bind(visitId).first();

    let isReturning = 0;
    let isNewVisit = false;
    let pageViews = 1;
    let effectiveAdminOut = isAdmin;

    if (!existingVisit) {
      const existingVisitor = await env.DB.prepare(
        "SELECT visitor_id, visit_count, is_admin_seen FROM site_visitors WHERE visitor_id=?"
      ).bind(visitorId).first();
      const priorVisit = await env.DB.prepare(
        "SELECT 1 AS ok FROM site_visits WHERE visitor_id=? AND COALESCE(is_admin,0)=0 LIMIT 1"
      ).bind(visitorId).first();
      isReturning = (priorVisit || (!isAuthenticated && existingVisitor && Number(existingVisitor.is_admin_seen) !== 1)) ? 1 : 0;
      // Exclude admin browsers when signed in as admin OR when that browser was last used by admin and is currently signed out;
      // whenever a verified non-admin signs in, clear is_admin_seen and do not exclude them.
      const effectiveAdmin = isAdmin ? 1 : (isAuthenticated ? 0 : (existingVisitor && Number(existingVisitor.is_admin_seen) === 1 ? 1 : 0));
      effectiveAdminOut = effectiveAdmin;

      const insVisit = await env.DB.prepare(
        "INSERT OR IGNORE INTO site_visits(visit_id,visitor_id,user_id,is_authenticated,is_admin,is_returning,device_type,path,referrer,user_agent,page_views,first_seen_at,last_seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?,?)"
      ).bind(visitId, visitorId, userId, isAuthenticated, effectiveAdmin, isReturning, deviceType, trackPath, referrer, ua, now, now).run();
      const inserted = !!(insVisit && insVisit.meta && Number(insVisit.meta.changes) > 0);

      await env.DB.prepare(
        "INSERT INTO site_visitors(visitor_id,first_seen_at,last_seen_at,visit_count,is_admin_seen,last_user_id,last_device_type) VALUES(?,?,?,1,?,?,?) " +
        "ON CONFLICT(visitor_id) DO UPDATE SET last_seen_at=excluded.last_seen_at,visit_count=site_visitors.visit_count+CASE WHEN ?=1 THEN 1 ELSE 0 END," +
        "is_admin_seen=CASE WHEN ?=1 THEN 1 WHEN ?=1 THEN 0 ELSE site_visitors.is_admin_seen END," +
        "last_user_id=CASE WHEN excluded.last_user_id<>'' THEN excluded.last_user_id ELSE site_visitors.last_user_id END," +
        "last_device_type=CASE WHEN excluded.last_device_type<>'unknown' THEN excluded.last_device_type ELSE site_visitors.last_device_type END"
      ).bind(visitorId, now, now, isAdmin ? 1 : effectiveAdmin, userId, deviceType, inserted ? 1 : 0, isAdmin, isAuthenticated).run();

      if (eventId && !isAuthSync) {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO site_page_view_events(event_id,visit_id,visitor_id,user_id,is_admin,path,created_at) VALUES(?,?,?,?,?,?,?)"
        ).bind(eventId, visitId, visitorId, userId, effectiveAdmin, trackPath, now).run();
      }
      isNewVisit = inserted;
      pageViews = 1;
    } else {
      isReturning = Number(existingVisit.is_returning || 0);
      const nextUserId = userId || String(existingVisit.user_id || "");
      const nextAuth = isAuthenticated || Number(existingVisit.is_authenticated || 0) === 1 ? 1 : 0;
      const isDifferentNonAdmin = isAuthenticated && !isAdmin && String(existingVisit.user_id || "") !== userId;
      const nextAdmin = isAdmin ? 1 : (isDifferentNonAdmin ? 0 : (isAuthenticated ? 0 : (Number(existingVisit.is_admin || 0) === 1 ? 1 : 0)));
      effectiveAdminOut = nextAdmin;
      pageViews = Number(existingVisit.page_views || 1);

      let incPv = 0;
      if (isPageView && !isAuthSync) {
        if (eventId) {
          const evRes = await env.DB.prepare(
            "INSERT OR IGNORE INTO site_page_view_events(event_id,visit_id,visitor_id,user_id,is_admin,path,created_at) VALUES(?,?,?,?,?,?,?)"
          ).bind(eventId, visitId, visitorId, nextUserId, nextAdmin, trackPath, now).run();
          if (evRes && evRes.meta && Number(evRes.meta.changes) > 0) incPv = 1;
        } else {
          incPv = 1;
        }
      }

      if (incPv > 0) pageViews += incPv;

      await env.DB.prepare(
        "UPDATE site_visits SET user_id=?,is_authenticated=?,is_admin=?,page_views=page_views+?,path=CASE WHEN ?<>'' THEN ? ELSE path END,last_seen_at=? WHERE visit_id=?"
      ).bind(nextUserId, nextAuth, nextAdmin, incPv, (isPageView && !isAuthSync) ? trackPath : "", trackPath, now, visitId).run();

      await env.DB.prepare(
        "INSERT INTO site_visitors(visitor_id,first_seen_at,last_seen_at,visit_count,is_admin_seen,last_user_id,last_device_type) VALUES(?,?,?,1,?,?,?) " +
        "ON CONFLICT(visitor_id) DO UPDATE SET last_seen_at=excluded.last_seen_at," +
        "is_admin_seen=CASE WHEN ?=1 THEN 1 WHEN ?=1 THEN 0 ELSE site_visitors.is_admin_seen END," +
        "last_user_id=CASE WHEN excluded.last_user_id<>'' THEN excluded.last_user_id ELSE site_visitors.last_user_id END," +
        "last_device_type=CASE WHEN excluded.last_device_type<>'unknown' THEN excluded.last_device_type ELSE site_visitors.last_device_type END"
      ).bind(visitorId, now, now, isAdmin ? 1 : nextAdmin, nextUserId, deviceType, isAdmin, isAuthenticated).run();
    }

    if (isAdmin === 1) {
      const sessionId = await sha256hex(visitorId + ":" + visitId);
      await env.DB.prepare("UPDATE site_visits SET is_admin=1,user_id=CASE WHEN user_id='' THEN ? ELSE user_id END WHERE user_id=? OR (visitor_id=? AND (user_id='' OR user_id=?))").bind(userId, userId, visitorId, userId).run();
      await env.DB.prepare("UPDATE site_page_view_events SET is_admin=1,user_id=CASE WHEN user_id='' THEN ? ELSE user_id END WHERE user_id=? OR (visitor_id=? AND (user_id='' OR user_id=?))").bind(userId, userId, visitorId, userId).run();
      await env.DB.prepare("UPDATE site_usage_sessions SET is_admin=1,user_id=CASE WHEN user_id='' THEN ? ELSE user_id END WHERE session_id=? OR user_id=? OR (visitor_id=? AND (user_id='' OR user_id=?))").bind(userId, sessionId, userId, visitorId, userId).run();
      await env.DB.prepare("UPDATE site_usage_daily SET is_admin=1 WHERE visitor_id=?").bind(visitorId).run();
    }

    return json({
      ok: true,
      visit_id: visitId,
      visitor_id: visitorId,
      is_new_visit: isNewVisit,
      is_returning: !!isReturning,
      page_views: pageViews,
      is_authenticated: !!isAuthenticated,
      excluded_admin: !!effectiveAdminOut,
    }, 200, { "set-cookie": visitorCookie(request, visitorId) });
  }

  if ((path === "analytics/heartbeat" || path === "app/activity") && method === "POST") {
    if (isAutomatedRequest(request)) {
      return json({ ok: true, filtered: true, reason: "automated" });
    }
    const heartbeat = await body();
    const cookieVid = cookies(request).pc_vid || "";
    const visitorId = sanitizeVisitorId(heartbeat.visitor_id || cookieVid);
    if (!visitorId) throw bad("Invalid visitor identifier.", 400);
    try { await limit(env, "ahb:" + ip + ":" + visitorId.slice(0, 16), 180, 60); }
    catch (err) { if (err instanceof HttpError && err.status === 429) throw err; }
    await ensureAdminAnalyticsTables(env);
    const now = Date.now();
    const dayKey = new Date(now).toISOString().slice(0, 10);
    const rawVisitId = sanitizeVisitId(heartbeat.visit_id);
    const visitId = rawVisitId || ("v_" + (await sha256hex(visitorId + ":" + dayKey)).slice(0, 28));
    const sessionId = await sha256hex(visitorId + ":" + visitId);

    const authUser = await currentUser(env, request);
    const userId = authUser ? String(authUser.id || "") : "";
    const isAuthenticated = authUser ? 1 : 0;
    const isAdmin = isAnalyticsExcludedAdmin(env, authUser) ? 1 : 0;

    const existingVisit = await env.DB.prepare("SELECT is_admin, user_id FROM site_visits WHERE visit_id=?").bind(visitId).first();
    const existingVisitor = await env.DB.prepare("SELECT is_admin_seen FROM site_visitors WHERE visitor_id=?").bind(visitorId).first();
    const isDifferentNonAdmin = isAuthenticated && !isAdmin && existingVisit && String(existingVisit.user_id || "") !== userId;
    const effectiveAdmin = isAdmin
      ? 1
      : (isAuthenticated
        ? 0
        : ((existingVisit && Number(existingVisit.is_admin) === 1) || (existingVisitor && Number(existingVisitor.is_admin_seen) === 1) ? 1 : 0));
    const effectiveUserId = userId || String((existingVisit && existingVisit.user_id) || "");

    const rawSeconds = Number(heartbeat.seconds);
    const activeSeconds = Number.isFinite(rawSeconds) ? Math.max(0, Math.min(30, Math.round(rawSeconds))) : 0;
    const ua = String(request.headers.get("user-agent") || "").slice(0, 240);
    const deviceType = detectDeviceType(ua);

    await env.DB.prepare(
      "INSERT INTO site_visitors(visitor_id,first_seen_at,last_seen_at,visit_count,is_admin_seen,last_user_id,last_device_type) VALUES(?,?,?,1,?,?,?) " +
      "ON CONFLICT(visitor_id) DO UPDATE SET last_seen_at=excluded.last_seen_at," +
      "is_admin_seen=CASE WHEN ?=1 THEN 1 WHEN ?=1 THEN 0 ELSE site_visitors.is_admin_seen END," +
      "last_user_id=CASE WHEN excluded.last_user_id<>'' THEN excluded.last_user_id ELSE site_visitors.last_user_id END"
    ).bind(visitorId, now, now, isAdmin ? 1 : effectiveAdmin, effectiveUserId, deviceType, isAdmin, isAuthenticated).run();

    if (existingVisit) {
      await env.DB.prepare(
        "UPDATE site_visits SET last_seen_at=?,is_admin=?,user_id=?,is_authenticated=CASE WHEN ?=1 THEN 1 ELSE is_authenticated END WHERE visit_id=?"
      ).bind(now, effectiveAdmin, effectiveUserId, isAuthenticated, visitId).run();
    } else {
      const priorVisitor = await env.DB.prepare("SELECT 1 AS ok FROM site_visits WHERE visitor_id=? AND COALESCE(is_admin,0)=0 LIMIT 1").bind(visitorId).first();
      await env.DB.prepare(
        "INSERT OR IGNORE INTO site_visits(visit_id,visitor_id,user_id,is_authenticated,is_admin,is_returning,device_type,path,referrer,user_agent,page_views,first_seen_at,last_seen_at) VALUES(?,?,?,?,?,?,?, '/', '', ?, 1, ?, ?)"
      ).bind(visitId, visitorId, effectiveUserId, isAuthenticated, effectiveAdmin, priorVisitor ? 1 : 0, deviceType, ua, now, now).run();
    }

    if (activeSeconds > 0) {
      await env.DB.prepare(
        "INSERT INTO site_usage_sessions(session_id,visitor_id,user_id,is_admin,active_seconds,first_seen_at,last_seen_at) VALUES(?,?,?,?,?,?,?) " +
        "ON CONFLICT(session_id) DO UPDATE SET active_seconds=site_usage_sessions.active_seconds+excluded.active_seconds,last_seen_at=excluded.last_seen_at,is_admin=CASE WHEN ?=1 THEN 1 ELSE site_usage_sessions.is_admin END,user_id=CASE WHEN excluded.user_id<>'' THEN excluded.user_id ELSE site_usage_sessions.user_id END"
      ).bind(sessionId, visitorId, effectiveUserId, effectiveAdmin, activeSeconds, now, now, effectiveAdmin).run();

      await env.DB.prepare(
        "INSERT INTO site_usage_daily(visitor_id,day,active_seconds,is_admin) VALUES(?,?,?,?) " +
        "ON CONFLICT(visitor_id,day) DO UPDATE SET active_seconds=site_usage_daily.active_seconds+excluded.active_seconds,is_admin=CASE WHEN ?=1 THEN 1 ELSE site_usage_daily.is_admin END"
      ).bind(visitorId, dayKey, activeSeconds, effectiveAdmin, effectiveAdmin).run();
    }

    if (isAdmin === 1) {
      await markAdminAnalyticsExcluded(env, request, authUser, visitorId);
    }

    return json({ ok: true, excluded_admin: !!effectiveAdmin }, 200, { "set-cookie": visitorCookie(request, visitorId) });
  }

  // --- Procinity Wallet payment provider webhooks (verified via HMAC-SHA256 signature, no user session) ---
  if (path.match(/^wallet\/webhooks\/[^/]+$/) && method === "POST") {
    await limit(env, "wallet_wh:" + ip, 120, 60);
    const providerCode = decodeURIComponent(path.slice("wallet/webhooks/".length));
    const rawBody = await request.text();
    if (rawBody.length > 256 * 1024) throw bad("Webhook payload too large.", 413);
    return json(await processProviderWebhook(env, providerCode, request.headers, rawBody, request));
  }

  // --- Procinity Founding Membership public status & verified webhooks ---
  if (path === "founding/status" && method === "GET") {
    await limit(env, "founding_status:" + ip, 120, 60);
    const maybeUser = await currentUser(env, request).catch(() => null);
    return json(await getFoundingStatus(env, maybeUser));
  }

  if (path.match(/^founding\/webhooks\/[^/]+$/) && method === "POST") {
    await limit(env, "founding_wh:" + ip, 120, 60);
    const providerCode = decodeURIComponent(path.slice("founding/webhooks/".length));
    const rawBody = await request.text();
    if (rawBody.length > 256 * 1024) throw bad("Webhook payload too large.", 413);
    return json(await processFoundingWebhook(env, providerCode, request.headers, rawBody));
  }

  // ===== everything below needs a session =====
  const user = await requireUser(env, request);

  if (path === "social/post/like" && method === "POST") {
    await limit(env, "social_like:" + user.id, 60, 600);
    const b = await body();
    const postId = String((b && b.post_id) || "").trim().slice(0, 120);
    if (!postId || typeof (b && b.liked) !== "boolean") {
      throw bad("Missing post_id or liked boolean.");
    }
    const res = await toggleSocialPostLike(env, { postId, userId: user.id, liked: b.liked });
    if (!res || !res.found) return json({ ok: false, error: "Post not found." }, 404);
    return json(res);
  }

  if (path === "social/comment" && method === "POST") {
    await limit(env, "social_cmt:" + user.id, 40, 600);
    const b = await body();
    const postId = String((b && b.post_id) || "").trim().slice(0, 120);
    const textVal = String((b && b.text) || "").trim();
    const parentCommentId = String((b && b.parent_comment_id) || "").trim().slice(0, 300);
    const parentSource = String((b && b.parent_source) || "procinity").trim().toLowerCase();
    if (!postId || !textVal) throw bad("Write a comment first.");
    if (textVal.length > 1000) throw bad("Comment cannot exceed 1000 characters.");
    const cmtMod = await moderateTextAndLinks(env, {
      text: textVal,
      userId: user.id,
      targetType: "social_comment",
      targetId: postId,
      contextLabel: "Social comment or reply",
      resolveRedirects: true,
    });
    if (!cmtMod.allowed) {
      throw bad(cmtMod.reason || "Your comment violates Procinity's adult and nudity content policy.", cmtMod.httpStatus || 422);
    }
    const res = await createSocialComment(env, {
      postId,
      userId: user.id,
      authorName: user.name || (user.handle ? "@" + user.handle : "Procinity Member"),
      text: textVal,
      parentCommentId,
      parentSource,
    });
    if (res && res.invalid) throw bad("Write a valid comment first.");
    if (res && res.invalidParent) throw bad("The comment you are replying to no longer exists.", 404);
    if (!res || !res.found) return json({ ok: false, error: "Post not found." }, 404);
    return json(res);
  }

  if (path === "social/report" && method === "POST") {
    await limit(env, "social_rep:" + user.id, 30, 600);
    const b = await body();
    const res = await submitSocialContentReport(env, {
      targetType: b && b.target_type,
      targetId: b && b.target_id,
      reporterUserId: user.id,
      reason: b && b.reason,
      details: b && b.details,
    });
    if (!res.ok) {
      return json({ ok: false, error: res.error || "Could not submit report." }, res.status || 400);
    }
    return json(res);
  }

  if (path === "moderation/audit" && method === "GET") {
    if (!user.is_admin) throw bad("Forbidden.", 403);
    await ensureModerationTables(env);
    const [decisionsRes, reportsRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM moderation_decisions ORDER BY created_at DESC LIMIT 100").all(),
      env.DB.prepare("SELECT * FROM social_content_reports ORDER BY created_at DESC LIMIT 100").all(),
    ]);
    return json({
      ok: true,
      rule_version: MODERATION_RULE_VERSION,
      decisions: decisionsRes.results || [],
      reports: reportsRes.results || [],
    });
  }

  if (path === "social/follows" && method === "GET") {
    const res = await getUserFollows(env, user.id, user.state);
    return json({ ok: true, ...res });
  }

  if (path === "social/follow" && method === "POST") {
    await limit(env, "social_follow:" + user.id, 120, 600);
    const b = await body();
    const targetKey = String((b && b.target_key) || "").trim().slice(0, 140);
    const targetType = String((b && b.target_type) || "").trim().slice(0, 32);
    const targetId = String((b && b.target_id) || "").trim().slice(0, 120);
    if ((!targetKey && (!targetType || !targetId)) || typeof (b && b.follow) !== "boolean") {
      throw bad("Missing follow target or follow boolean.");
    }
    const res = await setUserFollow(env, {
      userId: user.id,
      targetKey,
      targetType,
      targetId,
      follow: b.follow,
    });
    if (!res || !res.ok) throw bad((res && res.error) || "Could not update follow status.");
    return json(res);
  }

  if (path === "social/comment/like" && method === "POST") {
    await limit(env, "social_cmt_like:" + user.id, 90, 600);
    const b = await body();
    const postId = String((b && b.post_id) || "").trim().slice(0, 120);
    const commentId = String((b && b.comment_id) || "").trim().slice(0, 300);
    if (!postId || !commentId || typeof (b && b.liked) !== "boolean") {
      throw bad("Missing post_id, comment_id, or liked boolean.");
    }
    const res = await toggleSocialCommentLike(env, { postId, commentId, userId: user.id, liked: b.liked });
    if (!res || !res.found) return json({ ok: false, error: "Comment or post not found." }, 404);
    return json(res);
  }

  if (path === "me" && method === "GET") {
    if (isAnalyticsExcludedAdmin(env, user)) {
      await markAdminAnalyticsExcluded(env, request, user);
    }
    return json({ user: publicUser(user), state: JSON.parse(user.state || "{}"), passkeys: await passkeyList(env, user.id) });
  }

  if (path === "me" && method === "PATCH") {
    const b = await body();
    const standing = await checkUserModerationStanding(env, user.id);
    if (!standing.allowed) throw bad(standing.reason, 403);
    const f = {};
    if ("name" in b) {
      f.name = cleanText(b.name, 60, "Name");
      if (!f.name) throw bad("Name can't be empty.");
    }
    if ("headline" in b) f.headline = cleanText(b.headline, 80, "Headline");
    if ("bio" in b) f.bio = cleanText(b.bio, 300, "Bio");
    if ("phone" in b) {
      f.phone = cleanText(b.phone, 30, "Phone number");
      if (f.phone && !/^[+\d][\d\s\-().]{5,}$/.test(f.phone)) throw bad("Enter a valid phone number.");
      if (f.phone) {
        const canonPhone = normalizeShoppingPhone(f.phone);
        if (canonPhone) {
          await ensureShoppingDestinationTables(env);
          const phoneHash = await hashShoppingPhone(canonPhone);
          const conflictDest = await env.DB.prepare(
            "SELECT 1 FROM shopping_message_destinations WHERE phone_hash=? AND user_id<>? AND active=1 LIMIT 1"
          ).bind(phoneHash, user.id).first();
          if (conflictDest) throw bad("This phone number is already associated with another account.", 409);
        }
      }
    }
    if ("location" in b) f.location = cleanText(b.location, 80, "Location");
    if ("handle" in b) {
      const h = String(b.handle || "").toLowerCase().replace(/^@/, "");
      if (!/^[a-z0-9_.]{3,24}$/.test(h)) throw bad("Username must be 3 to 24 letters, numbers, dots or underscores.");
      if (await env.DB.prepare("SELECT 1 FROM users WHERE handle=? AND id<>?").bind(h, user.id).first()) throw bad("That username is taken.", 409);
      f.handle = h;
    }
    const profileTextParts = [f.name, f.headline, f.bio, f.handle, f.location].filter(Boolean);
    if (profileTextParts.length) {
      const pMod = await moderateTextAndLinks(env, {
        text: profileTextParts.join("\n"),
        userId: user.id,
        targetType: "user_profile",
        targetId: user.id,
        contextLabel: "User profile information",
        resolveRedirects: true,
      });
      if (!pMod.allowed) {
        throw bad(pMod.reason || "Profile details violate Procinity's content safety policy.", pMod.httpStatus || 422);
      }
    }
    let oldAvatarToDelete = null;
    if ("avatar" in b) {
      const a = String(b.avatar || "").trim();
      if (!a) {
        f.avatar = "";
        if (user.avatar) oldAvatarToDelete = extractB2Key(user.avatar);
      } else if (a.startsWith("/api/images/")) {
        const k = extractB2Key(a);
        if (!k) throw bad("Invalid photo reference.");
        if (!k.startsWith(`users/${user.id}/`) && a !== user.avatar) {
          throw bad("You do not have permission to use this photo reference.", 403);
        }
        await verifyApprovedImageReference(env, a, "Profile photo");
        f.avatar = `/api/images/${k}`;
        if (user.avatar && user.avatar !== f.avatar) {
          oldAvatarToDelete = extractB2Key(user.avatar);
        }
      } else {
        const uploaded = await processImageUpload(env, a, `users/${user.id}/avatar`, "Profile photo", {
          userId: user.id,
          targetType: "user_avatar",
          targetId: user.id,
        });
        f.avatar = uploaded;
        if (user.avatar && user.avatar !== uploaded) {
          oldAvatarToDelete = extractB2Key(user.avatar);
        }
      }
    }
    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(`UPDATE users SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=?`)
        .bind(...keys.map((k) => f[k]), Date.now(), user.id).run();
    }
    if ("phone" in f) {
      await ensureShoppingDestinationTables(env);
      const nextCanon = normalizeShoppingPhone(f.phone);
      const nextHash = nextCanon ? await hashShoppingPhone(nextCanon) : "";
      const existingDest = await env.DB.prepare(
        "SELECT id, phone_hash, active FROM shopping_message_destinations WHERE user_id=?"
      ).bind(user.id).first();
      if (existingDest && (!nextHash || existingDest.phone_hash !== nextHash)) {
        await env.DB.prepare(
          "UPDATE shopping_message_destinations SET active=0, verified_by_user=0, updated_at=? WHERE user_id=?"
        ).bind(Date.now(), user.id).run();
      }
    }
    if (oldAvatarToDelete) {
      await b2DeleteObject(env, oldAvatarToDelete);
    }
    const fresh = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
    return json({ user: publicUser(fresh) });
  }

  // --- authenticated image upload & delete endpoints ---
  if (path === "upload" && method === "POST") {
    const b = await body();
    await limit(env, "upload:" + user.id, 60, 3600);
    const standing = await checkUserModerationStanding(env, user.id);
    if (!standing.allowed) throw bad(standing.reason, 403);
    const targetType = String(b.type || "avatar").toLowerCase();
    const data = b.image || b.file;
    if (!data) throw bad("No image data provided.");
    let prefix = `users/${user.id}/avatar`;
    if (targetType === "logo" || targetType === "business" || targetType === "gallery") {
      if (b.business_id) {
        const bizId = cleanText(b.business_id, 100, "Business");
        const hit = await env.DB.prepare("SELECT 1 FROM businesses WHERE id=? AND user_id=?").bind(bizId, user.id).first();
        if (!hit) throw bad("You do not have permission to upload images for this business.", 403);
        prefix = `businesses/${bizId}/${targetType === "logo" ? "logo" : "gallery"}`;
      } else {
        prefix = `users/${user.id}/${targetType === "logo" ? "biz-logo" : "biz-gallery"}`;
      }
    } else if (targetType === "product") {
      if (b.product_id) {
        const prodId = cleanText(b.product_id, 100, "Product");
        const hit = await env.DB.prepare("SELECT 1 FROM products WHERE id=? AND user_id=?").bind(prodId, user.id).first();
        if (!hit) throw bad("You do not have permission to upload images for this product.", 403);
        prefix = `products/${prodId}/img`;
      } else {
        prefix = `users/${user.id}/prod-img`;
      }
    } else if (targetType !== "avatar") {
      throw bad("Unsupported upload type.");
    }
    const url = await processImageUpload(env, data, prefix, "Upload", {
      userId: user.id,
      targetType: `upload_${targetType}`,
      targetId: String(b.business_id || b.product_id || user.id || ""),
    });
    return json({ url, key: extractB2Key(url) });
  }

  if (path === "upload" && method === "DELETE") {
    const b = await body();
    const cleanKey = extractB2Key(b.key || b.url || "");
    if (!cleanKey) throw bad("Invalid image key.");
    let allowed = false;
    if (cleanKey.startsWith(`users/${user.id}/`)) {
      allowed = true;
    } else if (cleanKey.startsWith("businesses/")) {
      const bizId = cleanKey.split("/")[1];
      const hit = await env.DB.prepare("SELECT 1 FROM businesses WHERE id=? AND user_id=?").bind(bizId, user.id).first();
      if (hit) allowed = true;
    } else if (cleanKey.startsWith("products/")) {
      const prodId = cleanKey.split("/")[1];
      const hit = await env.DB.prepare("SELECT 1 FROM products WHERE id=? AND user_id=?").bind(prodId, user.id).first();
      if (hit) allowed = true;
    }
    if (!allowed) throw bad("You do not have permission to delete this image.", 403);
    await b2DeleteObject(env, cleanKey);
    return json({ ok: true });
  }

  if (path === "me/email" && method === "POST") {
    const b = await body();
    const email = cleanEmail(b.email);
    await limit(env, "email:" + user.id, 5, 3600);
    if (!user.pw_hash) throw bad("Set a password first, then you can change your email.");
    if (!(await checkPw(String(b.password || ""), user.pw_hash))) throw bad("Incorrect password.", 401);
    if (await env.DB.prepare("SELECT 1 FROM users WHERE email=? AND id<>?").bind(email, user.id).first()) throw bad("That email is already in use.", 409);
    if (email !== user.email) {
      await env.DB.prepare("UPDATE users SET email=?, google_sub=NULL, updated_at=? WHERE id=?").bind(email, Date.now(), user.id).run();
    }
    const fresh = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
    return json({ user: publicUser(fresh) });
  }

  if (path === "me/password" && method === "POST") {
    const b = await body();
    await limit(env, "pw:" + user.id, 8, 900);
    const next = cleanPw(b.next);
    if (user.pw_hash && !(await checkPw(String(b.current || ""), user.pw_hash))) throw bad("Your current password is incorrect.", 401);
    await env.DB.prepare("UPDATE users SET pw_hash=?, updated_at=? WHERE id=?").bind(await hashPw(next), Date.now(), user.id).run();
    // sign out every other device, keep this one
    const token = cookies(request)[COOKIE];
    await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id<>?").bind(user.id, await sha256hex(token)).run();
    return json({ ok: true });
  }

  if (path === "state" && method === "PUT") {
    const raw = await request.text();
    if (raw.length > STATE_MAX) throw bad("Saved data is too large.", 413);
    let s;
    try {
      s = JSON.parse(raw).state;
    } catch {
      throw bad("Invalid data.");
    }
    if (!s || typeof s !== "object" || Array.isArray(s)) throw bad("Invalid data.");
    await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(s), Date.now(), user.id).run();
    return json({ ok: true });
  }

  if (path === "me" && method === "DELETE") {
    const b = await body();
    await limit(env, "del:" + user.id, 5, 900);
    if (user.pw_hash) {
      if (!(await checkPw(String(b.password || ""), user.pw_hash))) throw bad("Incorrect password.", 401);
    } else if (String(b.confirm || "") !== "DELETE") {
      throw bad('Type DELETE to confirm.');
    }
    await ensureBusinessPostsTable(env);
    await ensureDiscoverVideoBusinessSchema(env);
    await ensureBusinessReviewsTables(env);
    const oldAvatarKey = extractB2Key(user.avatar);
    const userBizs = await env.DB.prepare("SELECT logo, images FROM businesses WHERE user_id=?").bind(user.id).all();
    const userProds = await env.DB.prepare("SELECT images FROM products WHERE user_id=?").bind(user.id).all();
    const userPosts = await env.DB.prepare("SELECT image FROM business_posts WHERE user_id=?").bind(user.id).all();
    const userVideos = await env.DB.prepare("SELECT video_url, thumbnail_url FROM discover_videos WHERE owner_user_id=?").bind(user.id).all();

    await env.DB.batch([
      env.DB.prepare("DELETE FROM business_review_reports WHERE reporter_user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM business_reviews WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM business_posts WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM products WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM discover_videos WHERE owner_user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM businesses WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM passkeys WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM challenges WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM reset_codes WHERE email=?").bind(user.email),
      env.DB.prepare("DELETE FROM saved_items WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM blocked_entities WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM user_follows WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM users WHERE id=?").bind(user.id),
    ]);

    if (oldAvatarKey) await b2DeleteObject(env, oldAvatarKey);
    for (const bRow of (userBizs.results || [])) {
      if (bRow.logo) await b2DeleteObject(env, extractB2Key(bRow.logo));
      for (const imgUrl of safeParseImages(bRow.images)) {
        await b2DeleteObject(env, extractB2Key(imgUrl));
      }
    }
    for (const pRow of (userProds.results || [])) {
      for (const imgUrl of safeParseImages(pRow.images)) {
        await b2DeleteObject(env, extractB2Key(imgUrl));
      }
    }
    for (const bpRow of (userPosts.results || [])) {
      if (bpRow.image) await b2DeleteObject(env, extractB2Key(bpRow.image));
    }
    for (const vRow of (userVideos.results || [])) {
      const vk = extractVideoKey(vRow.video_url);
      if (vk) await b2DeleteObject(env, vk);
      const tk = extractB2Key(vRow.thumbnail_url);
      if (tk) await b2DeleteObject(env, tk);
    }

    return clearSessionResponse(request, { ok: true }, 200);
  }

  // --- passkey management ---
  if (path === "passkey/register-options" && method === "POST") {
    const existing = await passkeyList(env, user.id);
    return json({
      challenge: await saveChallenge(env, "register", user.id),
      rp: { id: url.hostname, name: "Procinity" },
      user: { id: b64u.enc(enc.encode(user.id)), name: user.email, displayName: user.name || user.email },
      exclude: existing.map((p) => p.id),
    });
  }
  if (path === "passkey/register" && method === "POST") {
    const b = await body();
    const r = b.response || {};
    const cd = checkClientData(r.clientDataJSON, url, "webauthn.create");
    const ch = await takeChallenge(env, cd.challenge, "register");
    if (ch.user_id !== user.id) throw bad("That request expired. Please try again.");
    const alg = +r.alg;
    const spki = b64u.dec(r.publicKey || "");
    await importPasskey(spki, alg); // rejects anything we could not verify later
    const id = String(b.id || "");
    if (!id || id.length > 1024) throw bad("Invalid passkey.");
    const count = (await passkeyList(env, user.id)).length;
    if (count >= 10) throw bad("You already have 10 passkeys. Remove one first.");
    await env.DB.prepare("INSERT INTO passkeys(id,user_id,public_key,alg,counter,label,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(id, user.id, r.publicKey, alg, 0, cleanText(b.label, 40, "Label") || "Passkey", Date.now()).run();
    return json({ passkeys: await passkeyList(env, user.id) });
  }
  if (path.startsWith("passkey/") && method === "DELETE") {
    const id = decodeURIComponent(path.slice(8));
    await env.DB.prepare("DELETE FROM passkeys WHERE id=? AND user_id=?").bind(id, user.id).run();
    return json({ passkeys: await passkeyList(env, user.id) });
  }

  // --- premium payments & admin verification ---
  async function ensurePaymentsTable(env) {
    if (!env || !env.DB || _paymentsReadyDbs.has(env.DB)) return;
    await env.DB.batch([
      env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS payments (" +
          "id TEXT PRIMARY KEY," +
          "user_id TEXT NOT NULL," +
          "amount REAL NOT NULL," +
          "currency TEXT NOT NULL DEFAULT 'USD'," +
          "method TEXT NOT NULL DEFAULT 'airtel_money'," +
          "reference TEXT NOT NULL UNIQUE," +
          "merchant_code TEXT NOT NULL DEFAULT '7333117'," +
          "merchant_name TEXT NOT NULL DEFAULT 'BONENBIL procinity'," +
          "status TEXT NOT NULL DEFAULT 'pending_verification'," +
          "created_at INTEGER NOT NULL," +
          "verified_at INTEGER," +
          "verified_by TEXT," +
          "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" +
        ")"
      ),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)"),
    ]);
    try {
      const info = await env.DB.prepare("PRAGMA table_info(users)").all();
      const cols = new Set((info.results || []).map((c) => c.name));
      if (!cols.has("is_admin")) {
        await env.DB.prepare("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0").run();
      }
    } catch (err) {
      const msg = String((err && err.message) || "");
      if (!msg.includes("duplicate column")) throw err;
    }
    _paymentsReadyDbs.add(env.DB);
  }

  if (path === "premium/info" && method === "GET") {
    await ensurePaymentsTable(env);
    const u = await currentUser(env, request);
    if (!u) throw bad("Please sign in.", 401);
    const latest = await env.DB.prepare(
      "SELECT id, user_id, amount, currency, method, reference, merchant_code, merchant_name, status, created_at, verified_at FROM payments WHERE user_id=? ORDER BY created_at DESC LIMIT 1"
    ).bind(u.id).first();
    return json({
      merchant_name: "BONENBIL procinity",
      merchant_code: "7333117",
      price: 5000,
      currency: "UGX",
      is_premium: isPremiumUser(u),
      is_admin: !!u.is_admin,
      latest_payment: latest || null,
    });
  }

  if (path === "premium/pay-airtel" && method === "POST") {
    await ensurePaymentsTable(env);
    const u = await requireUser(env, request);
    await limit(env, "pay_airtel:" + u.id, 10, 3600);
    if (isPremiumUser(u)) {
      throw bad("Your account is already Procinity Premium.");
    }
    const pending = await env.DB.prepare(
      "SELECT id FROM payments WHERE user_id=? AND status='pending_verification' LIMIT 1"
    ).bind(u.id).first();
    if (pending) {
      throw bad("You already have a payment pending verification. Please wait for admin review.", 409);
    }
    const b = await body();
    const rawRef = cleanText(b.reference, 60, "Transaction reference");
    const reference = rawRef.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9._-]{3,60}$/.test(reference)) {
      throw bad("Enter a valid Airtel transaction reference.");
    }

    const existing = await env.DB.prepare("SELECT id FROM payments WHERE lower(reference)=lower(?)").bind(reference).first();
    if (existing) {
      throw bad("This transaction reference has already been submitted or used.", 409);
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      await env.DB.prepare(
        "INSERT INTO payments(id, user_id, amount, currency, method, reference, merchant_code, merchant_name, status, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
      ).bind(id, u.id, 5000, "UGX", "airtel_money", reference, "7333117", "BONENBIL procinity", "pending_verification", now).run();
    } catch (err) {
      if (String((err && err.message) || "").includes("UNIQUE")) {
        throw bad("This transaction reference has already been submitted or used.", 409);
      }
      throw err;
    }

    const created = await env.DB.prepare(
      "SELECT id, user_id, amount, currency, method, reference, merchant_code, merchant_name, status, created_at, verified_at FROM payments WHERE id=?"
    ).bind(id).first();
    return json({ success: true, payment: created });
  }

  if (path === "premium/pay-card" && method === "POST") {
    throw bad("Card payments are coming soon. Please use Airtel Money for now.");
  }

  // Public analytics/visit and analytics/heartbeat routes are mounted above requireUser().

  if (path === "admin/algorithm" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const items = await getAdminDiscoverItems(env, { origin: url.origin });
    return json({ ok:true, items });
  }
  if (path.match(/^admin\/algorithm\/[^/]+\/update$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(path.match(/^admin\/algorithm\/([^/]+)\/update$/)[1]);
    if (!id || id.length > 240) throw bad("Invalid post identifier.", 400);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS discover_admin_overrides (item_id TEXT PRIMARY KEY, rank INTEGER NOT NULL DEFAULT 5, frozen INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
    const b = await body();
    const action = String(b.action || "rank");
    if (action === "delete") {
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,5,0,1,?) ON CONFLICT(item_id) DO UPDATE SET deleted=1,frozen=0,updated_at=excluded.updated_at").bind(id,Date.now()).run();
      try {
        await env.DB.prepare("UPDATE discover_catalogue SET active=0 WHERE id=?").bind(id).run();
      } catch {}
      invalidateDiscoverGroupsCache();
      return json({ ok:true, deleted:true });
    }
    const existingOverride = await env.DB.prepare("SELECT deleted FROM discover_admin_overrides WHERE item_id=?").bind(id).first();
    if (existingOverride && Number(existingOverride.deleted) === 1) {
      throw bad("This item has been permanently deleted.", 404);
    }
    if (action === "freeze") {
      const frozen = b.frozen === false ? 0 : 1;
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,5,?,0,?) ON CONFLICT(item_id) DO UPDATE SET frozen=excluded.frozen,updated_at=excluded.updated_at").bind(id,frozen,Date.now()).run();
      invalidateDiscoverGroupsCache();
      return json({ ok:true, frozen:!!frozen });
    }
    if (action === "rank") {
      const rank = Number(b.rank);
      if (!Number.isInteger(rank) || rank < 1 || rank > 10) throw bad("Rank must be a number from 1 to 10.", 400);
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,?,0,0,?) ON CONFLICT(item_id) DO UPDATE SET rank=excluded.rank,updated_at=excluded.updated_at").bind(id,rank,Date.now()).run();
      invalidateDiscoverGroupsCache();
      return json({ ok:true, rank });
    }
    throw bad("Unknown algorithm action.", 400);
  }

  if (path === "admin/shopping" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const [dbRes, shopOverrides] = await Promise.all([
      env.DB.prepare(
        "SELECT p.*, b.user_id AS business_user_id, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
        "FROM products p INNER JOIN businesses b ON b.id=p.business_id " +
        "WHERE p.published=1 ORDER BY p.created_at DESC LIMIT 500"
      ).all(),
      loadShoppingAdminOverrides(),
    ]);
    const dbItems = (dbRes.results || []).map((p) => {
      const pub = publicProduct(p, u);
      return {
        id: String(pub.id),
        name: String(pub.name || "Untitled product"),
        business_name: String(pub.business_name || "Merchant"),
        category: String(pub.category || "Others"),
        price: Number(pub.price) || 0,
        currency: String(pub.currency || "UGX"),
        condition: String(pub.condition || "New"),
        image_url: String((pub.images && pub.images[0]) || ""),
        source: "merchant",
        original_url: "",
        created_at: Number(p.created_at || 0),
      };
    });
    const extItems = getExternalMarketplaceProducts().map((p) => {
      const pub = publicProduct(p, u);
      return {
        id: String(pub.id),
        name: String(pub.name || "Untitled product"),
        business_name: String(pub.marketplace_name || pub.business_name || "Marketplace"),
        category: String(pub.category || "Others"),
        price: Number(pub.price) || 0,
        currency: String(pub.currency || "UGX"),
        condition: String(pub.condition || "New"),
        image_url: String((pub.images && pub.images[0]) || ""),
        source: "external",
        original_url: String(p.original_url || ""),
        created_at: Number(p.created_at || 0),
      };
    });
    const seen = new Set();
    const items = [];
    for (const raw of [...dbItems, ...extItems]) {
      if (!raw.id || seen.has(raw.id)) continue;
      seen.add(raw.id);
      const ov = shopOverrides.get(raw.id);
      if (ov && ov.deleted) continue;
      items.push({
        ...raw,
        rank: ov ? ov.rank : 5,
        frozen: !!(ov && ov.frozen),
      });
    }
    return json({ ok: true, items });
  }
  if (path.match(/^admin\/shopping\/[^/]+\/update$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(path.match(/^admin\/shopping\/([^/]+)\/update$/)[1]);
    if (!id || id.length > 240) throw bad("Invalid product identifier.", 400);
    const key = "shop:" + id;
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS discover_admin_overrides (item_id TEXT PRIMARY KEY, rank INTEGER NOT NULL DEFAULT 5, frozen INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)").run();
    const b = await body();
    const action = String(b.action || "rank");
    const nowTs = Date.now();
    if (action === "delete") {
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,5,0,1,?) ON CONFLICT(item_id) DO UPDATE SET deleted=1,frozen=0,updated_at=excluded.updated_at").bind(key, nowTs).run();
      try {
        await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
      } catch {}
      return json({ ok: true, deleted: true });
    }
    const existingOverride = await env.DB.prepare("SELECT deleted FROM discover_admin_overrides WHERE item_id=?").bind(key).first();
    if (existingOverride && Number(existingOverride.deleted) === 1) {
      throw bad("This product has been permanently deleted.", 404);
    }
    if (action === "freeze") {
      const frozen = b.frozen === false ? 0 : 1;
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,5,?,0,?) ON CONFLICT(item_id) DO UPDATE SET frozen=excluded.frozen,updated_at=excluded.updated_at").bind(key, frozen, nowTs).run();
      return json({ ok: true, frozen: !!frozen });
    }
    if (action === "rank") {
      const rank = Number(b.rank);
      if (!Number.isInteger(rank) || rank < 1 || rank > 10) throw bad("Rank must be a number from 1 to 10.", 400);
      await env.DB.prepare("INSERT INTO discover_admin_overrides(item_id,rank,frozen,deleted,updated_at) VALUES(?,?,0,0,?) ON CONFLICT(item_id) DO UPDATE SET rank=excluded.rank,updated_at=excluded.updated_at").bind(key, rank, nowTs).run();
      return json({ ok: true, rank });
    }
    throw bad("Unknown shopping action.", 400);
  }

  if (path === "admin/posts" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAdminDiscoverPostsTable(env);
    await ensureDiscoverVideoBusinessSchema(env);
    const photos = await env.DB.prepare("SELECT id,caption,image_url,creator_name,creator_url,original_url,business_name,business_id,category,location,created_at,status FROM admin_discover_posts WHERE status='active' ORDER BY created_at DESC LIMIT 500").all();
    const videos = await env.DB.prepare("SELECT id,caption,video_url,thumbnail_url,mime_type,author,creator_url,source_url,business_name,procinity_business_id,category,location,license_name,license_url,created_at,status FROM discover_videos WHERE source_provider='admin_upload' AND status='active' ORDER BY created_at DESC LIMIT 500").all();
    const pendingPhotos = await env.DB.prepare("SELECT id,caption,image_url,creator_name,creator_url,original_url,business_name,business_id,category,location,created_at,status FROM admin_discover_posts WHERE status='pending_approval' ORDER BY created_at DESC LIMIT 500").all();
    const pendingVideos = await env.DB.prepare("SELECT id,caption,video_url,thumbnail_url,mime_type,width,height,author,creator_url,source_url,business_name,procinity_business_id,category,location,license_name,license_url,created_at,status FROM discover_videos WHERE source_provider='admin_upload' AND status='pending_approval' ORDER BY created_at DESC LIMIT 500").all();
    return json({ok:true,photos:photos.results||[],videos:videos.results||[],pendingPhotos:pendingPhotos.results||[],pendingVideos:pendingVideos.results||[]});
  }
  if (path.match(/^admin\/posts\/photos\/[^/]+\/(approve|reject)$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAdminDiscoverPostsTable(env);
    const m = path.match(/^admin\/posts\/photos\/([^/]+)\/(approve|reject)$/);
    const id = decodeURIComponent(m[1]);
    const nextStatus = m[2] === "approve" ? "active" : "rejected";
    const row = await env.DB.prepare("SELECT id FROM admin_discover_posts WHERE id=?").bind(id).first();
    if (!row) throw bad("Admin photo not found.", 404);
    await env.DB.prepare("UPDATE admin_discover_posts SET status=? WHERE id=?").bind(nextStatus, id).run();
    invalidateDiscoverGroupsCache();
    return json({ok:true,id,status:nextStatus});
  }
  if (path.match(/^admin\/videos\/[^/]+\/(approve|reject)$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureDiscoverVideoBusinessSchema(env);
    const m = path.match(/^admin\/videos\/([^/]+)\/(approve|reject)$/);
    const id = decodeURIComponent(m[1]);
    const nextStatus = m[2] === "approve" ? "active" : "rejected";
    const row = await env.DB.prepare("SELECT id FROM discover_videos WHERE id=? AND source_provider='admin_upload'").bind(id).first();
    if (!row) throw bad("Admin video not found.", 404);
    await env.DB.prepare("UPDATE discover_videos SET status=?,updated_at=? WHERE id=? AND source_provider='admin_upload'").bind(nextStatus, Date.now(), id).run();
    invalidateDiscoverGroupsCache();
    return json({ok:true,id,status:nextStatus});
  }
  if (path.match(/^admin\/posts\/photos\/[^/]+\/delete$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAdminDiscoverPostsTable(env);
    const id = decodeURIComponent(path.match(/^admin\/posts\/photos\/([^/]+)\/delete$/)[1]);
    const row = await env.DB.prepare("SELECT id,image_url FROM admin_discover_posts WHERE id=?").bind(id).first();
    if (!row) throw bad("Admin photo not found.", 404);
    await env.DB.prepare("DELETE FROM admin_discover_posts WHERE id=?").bind(id).run();
    const key = extractB2Key(row.image_url);
    if (key) await b2DeleteObject(env,key);
    invalidateDiscoverGroupsCache();
    return json({ok:true,deleted:true});
  }

if (path.startsWith("admin/posts/photos/") && path.endsWith("/update") && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAdminDiscoverPostsTable(env);
    const id = decodeURIComponent(path.slice("admin/posts/photos/".length, -"/update".length));
    if (!id || id.includes("/")) throw bad("Invalid admin photo identifier.", 400);
    const row = await env.DB.prepare("SELECT id FROM admin_discover_posts WHERE id=?").bind(id).first();
    if (!row) throw bad("Admin photo not found.", 404);
    const b = await body();
    const caption = cleanText(b.caption || "", 240, "Caption");
    if (!caption) throw bad("Caption is required.");
    const creator = cleanText(b.creator_name || "", 120, "Creator");
    const businessName = cleanText(b.business_name || "", 160, "Business name");
    const parseOptionalUrl = (value,label) => { const raw=String(value||"").trim(); if(!raw)return ""; let parsed; try{parsed=new URL(raw);}catch{throw bad("Enter a valid "+label+".");} if(!["http:","https:"].includes(parsed.protocol))throw bad(label+" must use HTTP or HTTPS."); return parsed.toString().slice(0,1000); };
    const creatorUrl = parseOptionalUrl(b.creator_url,"creator channel URL");
    const sourceUrl = parseOptionalUrl(b.source_url,"original post URL");
    await env.DB.prepare("UPDATE admin_discover_posts SET caption=?,creator_name=?,creator_url=?,original_url=?,business_name=? WHERE id=?").bind(caption,creator,creatorUrl,sourceUrl,businessName,id).run();
    invalidateDiscoverGroupsCache();
    return json({ok:true,updated:true});
  }

  if (path === "admin/videos" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureDiscoverVideoBusinessSchema(env);
    const rows = await env.DB.prepare(
      "SELECT id,caption,video_url,thumbnail_url,mime_type,duration_sec,author,source_url,creator_url,business_name,procinity_business_id,product_id,category,location,status,created_at FROM discover_videos WHERE source_provider='admin_upload' ORDER BY created_at DESC LIMIT 500"
    ).all();
    return json({ok:true,videos:rows.results || [],ai_configured:hasAiClassifierConfigured(env)});
  }

  if (path.match(/^admin\/videos\/[^/]+\/update$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureDiscoverVideoBusinessSchema(env);
    const id = decodeURIComponent(path.match(/^admin\/videos\/([^/]+)\/update$/)[1]);
    const row = await env.DB.prepare("SELECT id FROM discover_videos WHERE id=? AND source_provider='admin_upload'").bind(id).first();
    if (!row) throw bad("Admin video not found.", 404);
    const b = await body();
    const caption = cleanText(b.caption || "", 240, "Caption");
    if (!caption) throw bad("Caption is required.");
    const sourceUrlRaw = String(b.source_url || "").trim();
    let sourceUrl = "";
    if (sourceUrlRaw) { let parsed; try { parsed = new URL(sourceUrlRaw); } catch { throw bad("Enter a valid original post URL."); } if (!["http:","https:"].includes(parsed.protocol)) throw bad("Original post URL must use HTTP or HTTPS."); sourceUrl = parsed.toString().slice(0,1000); }
    const creatorUrlRaw = String(b.creator_url || "").trim();
    let creatorUrl = "";
    if (creatorUrlRaw) { let parsed; try { parsed = new URL(creatorUrlRaw); } catch { throw bad("Enter a valid creator channel URL."); } if (!["http:","https:"].includes(parsed.protocol)) throw bad("Creator URL must use HTTP or HTTPS."); creatorUrl = parsed.toString().slice(0,1000); }
    const author = cleanText(b.author || "", 120, "Creator");
    const businessName = cleanText(b.business_name || "", 160, "Business name");
    const businessId = String(b.business_id || "").trim().slice(0,100);
    let biz = null;
    if (businessId) {
      biz = await env.DB.prepare("SELECT id,name,category,location FROM businesses WHERE id=?").bind(businessId).first();
      if (!biz) throw bad("The selected Procinity business could not be found.", 404);
    }
    await env.DB.prepare("UPDATE discover_videos SET caption=?,source_title=?,source_url=?,author=?,creator_url=?,business_name=?,procinity_business_id=?,business_category=?,category=?,location=?,updated_at=? WHERE id=? AND source_provider='admin_upload'")
      .bind(caption,businessName,sourceUrl,author,creatorUrl,businessName,businessId,biz ? (biz.category || "") : "",biz ? (biz.category || "Discover") : "Discover",biz ? (biz.location || "") : "",Date.now(),id).run();
    const updated = await env.DB.prepare("SELECT id,caption,video_url,thumbnail_url,mime_type,duration_sec,author,source_url,creator_url,business_name,procinity_business_id,product_id,category,location,status,created_at FROM discover_videos WHERE id=?").bind(id).first();
    invalidateDiscoverGroupsCache();
    return json({ok:true,video:updated});
  }

  if (path.match(/^admin\/videos\/[^/]+\/delete$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureDiscoverVideoBusinessSchema(env);
    const id = decodeURIComponent(path.match(/^admin\/videos\/([^/]+)\/delete$/)[1]);
    const row = await env.DB.prepare("SELECT id,video_url,video_url_low,thumbnail_url FROM discover_videos WHERE id=? AND source_provider='admin_upload'").bind(id).first();
    if (!row) throw bad("Admin video not found.", 404);
    await env.DB.prepare("DELETE FROM discover_videos WHERE id=? AND source_provider='admin_upload'").bind(id).run();
    const keys = [extractVideoKey(row.video_url),extractVideoKey(row.video_url_low),extractB2Key(row.thumbnail_url)].filter(Boolean);
    for (const key of new Set(keys)) await b2DeleteObject(env,key);
    invalidateDiscoverGroupsCache();
    return json({ok:true,deleted:true});
  }

  const deriveAccountStatus = (modRow) => {
    const nowTs = Date.now();
    const isBanned = Number((modRow && modRow.is_banned) || 0) === 1;
    const isRestricted = Number((modRow && modRow.is_restricted) || 0) === 1 && Number((modRow && modRow.restricted_until) || 0) > nowTs;
    if (isBanned) {
      return {
        status: "suspended",
        status_label: "Suspended",
        is_suspended: true,
        is_restricted: true,
        restricted_until: Number((modRow && modRow.restricted_until) || 0) || null,
        reason: String((modRow && modRow.last_reason) || ""),
      };
    }
    if (isRestricted) {
      return {
        status: "restricted",
        status_label: "Restricted",
        is_suspended: false,
        is_restricted: true,
        restricted_until: Number((modRow && modRow.restricted_until) || 0) || null,
        reason: String((modRow && modRow.last_reason) || ""),
      };
    }
    return {
      status: "active",
      status_label: "Active",
      is_suspended: false,
      is_restricted: false,
      restricted_until: null,
      reason: "",
    };
  };

  const normNumTs = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n < 100000000000 ? n * 1000 : n;
    const parsed = Date.parse(String(v));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const safeAccountAvatar = (v) => {
    const s = String(v || "").trim();
    if (!s) return "";
    if (s.startsWith("/api/images/") || /^https:\/\//i.test(s)) return s;
    return "";
  };

  const safePostMedia = (v) => {
    const s = String(v || "").trim();
    if (!s) return "";
    if (s.startsWith("/api/images/") || s.startsWith("/api/videos/") || s.startsWith("/images/") || s.startsWith("/assets/") || /^https:\/\//i.test(s)) return s;
    return "";
  };

  const ensureAccountDetailSchemas = async () => {
    await Promise.all([
      ensureAdminAnalyticsTables(env).catch(() => {}),
      ensureModerationTables(env).catch(() => {}),
      ensureBusinessPostsTable(env).catch(() => {}),
      ensureDiscoverVideoBusinessSchema(env).catch(() => {}),
      ensureAdminDiscoverPostsTable(env).catch(() => {}),
      ensureSocialVideoTables(env).catch(() => {}),
      ensureDiscoverVideoAnalyticsTable(env).catch(() => {}),
      ensurePaymentsTable(env).catch(() => {}),
    ]);
    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS social_post_likes (post_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (post_id, user_id))"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS social_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, parent_comment_id TEXT NOT NULL DEFAULT '', parent_source TEXT NOT NULL DEFAULT 'external', user_id TEXT NOT NULL, author_name TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active')"),
    ]).catch(() => {});
  };

  const countPostsByUserIds = async (userIds) => {
    const counts = new Map();
    const cleanIds = [...new Set((userIds || []).map((x) => String(x || "").trim()).filter(Boolean))];
    if (!cleanIds.length) return counts;
    for (const id of cleanIds) counts.set(id, 0);

    const ph = cleanIds.map(() => "?").join(",");
    // Map every business owned by this page's users back to its owner user_id
    const bizToOwner = new Map();
    const bizRows = await env.DB.prepare(
      `SELECT id, user_id FROM businesses WHERE user_id IN (${ph})`
    ).bind(...cleanIds).all().catch(() => ({ results: [] }));
    for (const b of bizRows.results || []) {
      bizToOwner.set(String(b.id), String(b.user_id));
    }
    const ownedBizIds = [...bizToOwner.keys()];
    const bizPh = ownedBizIds.map(() => "?").join(",");

    // Deduplicated post identifiers / canonical video URLs per owner user
    const seenPostKeysByUser = new Map();
    for (const id of cleanIds) seenPostKeysByUser.set(id, new Set());
    const addKey = (uid, key) => {
      if (!uid || !seenPostKeysByUser.has(uid)) return;
      const set = seenPostKeysByUser.get(uid);
      if (set.has(key)) return;
      set.add(key);
      counts.set(uid, set.size);
    };

    // 1. business_posts
    const bpSql = ownedBizIds.length
      ? `SELECT id, user_id, business_id FROM business_posts WHERE user_id IN (${ph}) OR business_id IN (${bizPh})`
      : `SELECT id, user_id, business_id FROM business_posts WHERE user_id IN (${ph})`;
    const bpBinds = ownedBizIds.length ? [...cleanIds, ...ownedBizIds] : cleanIds;
    const bpRes = await env.DB.prepare(bpSql).bind(...bpBinds).all().catch(() => ({ results: [] }));
    for (const r of bpRes.results || []) {
      const ownerId = seenPostKeysByUser.has(String(r.user_id))
        ? String(r.user_id)
        : (bizToOwner.get(String(r.business_id)) || "");
      addKey(ownerId, "bp:" + String(r.id));
    }

    // 2. admin_discover_posts
    const adRes = await env.DB.prepare(
      `SELECT id, user_id FROM admin_discover_posts WHERE user_id IN (${ph}) AND COALESCE(status,'active')='active'`
    ).bind(...cleanIds).all().catch(() => ({ results: [] }));
    for (const r of adRes.results || []) {
      addKey(String(r.user_id), "ad:" + String(r.id));
    }

    // 3. discover_videos
    const dvWhere = ownedBizIds.length
      ? `owner_user_id IN (${ph}) OR (procinity_business_id IN (${bizPh}) AND source_provider IN ('procinity_business','procinity_user'))`
      : `owner_user_id IN (${ph})`;
    const dvRes = await env.DB.prepare(
      `SELECT id, owner_user_id, procinity_business_id, video_url FROM discover_videos WHERE COALESCE(status,'active')<>'deleted' AND (${dvWhere})`
    ).bind(...bpBinds).all().catch(() => ({ results: [] }));
    const seenVideoUrlByUser = new Map();
    for (const id of cleanIds) seenVideoUrlByUser.set(id, new Set());
    for (const r of dvRes.results || []) {
      const ownerId = seenPostKeysByUser.has(String(r.owner_user_id))
        ? String(r.owner_user_id)
        : (bizToOwner.get(String(r.procinity_business_id)) || "");
      if (!ownerId) continue;
      if (r.video_url) seenVideoUrlByUser.get(ownerId)?.add(String(r.video_url).trim());
      addKey(ownerId, "vid:" + String(r.id));
    }

    // 4. social_videos (deduped against discover_videos by id or video_url)
    const svWhere = ownedBizIds.length
      ? `(owner_user_id IN (${ph}) OR procinity_business_id IN (${bizPh}))`
      : `owner_user_id IN (${ph})`;
    const svRes = await env.DB.prepare(
      `SELECT id, owner_user_id, procinity_business_id, video_url FROM social_videos WHERE COALESCE(status,'active')='active' AND source_provider IN ('procinity_business','procinity_user') AND ${svWhere}`
    ).bind(...bpBinds).all().catch(() => ({ results: [] }));
    for (const r of svRes.results || []) {
      const ownerId = seenPostKeysByUser.has(String(r.owner_user_id))
        ? String(r.owner_user_id)
        : (bizToOwner.get(String(r.procinity_business_id)) || "");
      if (!ownerId) continue;
      const vUrl = String(r.video_url || "").trim();
      const vidUrlSet = seenVideoUrlByUser.get(ownerId);
      if (seenPostKeysByUser.get(ownerId)?.has("vid:" + String(r.id))) continue;
      if (vUrl && vidUrlSet && vidUrlSet.has(vUrl)) continue;
      if (vUrl && vidUrlSet) vidUrlSet.add(vUrl);
      addKey(ownerId, "vid:" + String(r.id));
    }

    return counts;
  };

  const collectUserPublishedPosts = async (userId, ownedBusinesses) => {
    const bizIds = (ownedBusinesses || []).map((b) => String(b.id));
    const bizById = new Map((ownedBusinesses || []).map((b) => [String(b.id), b]));
    const collected = [];
    const seenVideoIds = new Set();
    const seenVideoUrls = new Set();

    // 1. business_posts strictly belonging to userId or user's businesses
    const bpWhere = bizIds.length
      ? `(bp.user_id=? OR bp.business_id IN (${bizIds.map(() => "?").join(",")}))`
      : `bp.user_id=?`;
    const bpBinds = bizIds.length ? [userId, ...bizIds] : [userId];
    const bpRows = await env.DB.prepare(
      "SELECT bp.id, bp.business_id, bp.user_id, bp.content, bp.image, COALESCE(bp.moderation_status,'active') AS moderation_status, bp.created_at, bp.updated_at, " +
      "b.name AS business_name, b.category AS business_category, b.location AS business_location, b.logo AS business_logo " +
      "FROM business_posts bp LEFT JOIN businesses b ON b.id=bp.business_id " +
      `WHERE ${bpWhere} ORDER BY bp.created_at DESC`
    ).bind(...bpBinds).all().catch(() => ({ results: [] }));
    for (const r of bpRows.results || []) {
      const biz = bizById.get(String(r.business_id || "")) || {};
      const img = safePostMedia(r.image);
      collected.push({
        id: "bp_" + String(r.id),
        raw_id: String(r.id),
        post_source: "business_post",
        media_type: img ? "photo" : "text",
        is_business_post: true,
        caption: String(r.content || ""),
        title: "",
        image_url: img,
        video_url: "",
        thumbnail_url: img,
        mime_type: "",
        duration_sec: null,
        created_at: normNumTs(r.created_at),
        updated_at: normNumTs(r.updated_at || r.created_at),
        status: String(r.moderation_status || "active"),
        business_id: String(r.business_id || ""),
        business_name: String(r.business_name || biz.name || ""),
        business_category: String(r.business_category || biz.category || ""),
        business_location: String(r.business_location || biz.location || ""),
        business_logo: safeAccountAvatar(r.business_logo || biz.logo),
        product_id: "",
        product_name: "",
        location: String(r.business_location || biz.location || ""),
        source_url: "",
        creator_url: "",
        likes_count: 0,
        comments_count: 0,
        views_count: null,
        _lookupIds: [String(r.id), "bp_" + String(r.id)],
      });
    }

    // 2. admin_discover_posts published by userId
    const adRows = await env.DB.prepare(
      "SELECT id, user_id, caption, image_url, creator_name, creator_url, original_url, business_name, business_id, category, location, created_at, status " +
      "FROM admin_discover_posts WHERE user_id=? AND COALESCE(status,'active')='active' ORDER BY created_at DESC"
    ).bind(userId).all().catch(() => ({ results: [] }));
    for (const r of adRows.results || []) {
      const biz = bizById.get(String(r.business_id || "")) || {};
      const img = safePostMedia(r.image_url);
      const bName = String(r.business_name || biz.name || "");
      collected.push({
        id: String(r.id),
        raw_id: String(r.id),
        post_source: "admin_photo",
        media_type: "photo",
        is_business_post: Boolean(r.business_id || bName),
        caption: String(r.caption || ""),
        title: "",
        image_url: img,
        video_url: "",
        thumbnail_url: img,
        mime_type: "",
        duration_sec: null,
        created_at: normNumTs(r.created_at),
        updated_at: normNumTs(r.created_at),
        status: String(r.status || "active"),
        business_id: String(r.business_id || ""),
        business_name: bName,
        business_category: String(r.category || biz.category || ""),
        business_location: String(r.location || biz.location || ""),
        business_logo: safeAccountAvatar(biz.logo),
        product_id: "",
        product_name: "",
        location: String(r.location || biz.location || ""),
        source_url: String(r.original_url || ""),
        creator_url: String(r.creator_url || ""),
        likes_count: 0,
        comments_count: 0,
        views_count: null,
        _lookupIds: [String(r.id)],
      });
    }

    // 3. discover_videos owned by userId or user's businesses
    const dvWhere = bizIds.length
      ? `(dv.owner_user_id=? OR (dv.procinity_business_id IN (${bizIds.map(() => "?").join(",")}) AND dv.source_provider IN ('procinity_business','procinity_user')))`
      : `dv.owner_user_id=?`;
    const dvRows = await env.DB.prepare(
      "SELECT dv.id, dv.source_provider, dv.source_title, dv.source_url, dv.creator_url, dv.caption, dv.category, dv.location, " +
      "dv.thumbnail_url, dv.video_url, dv.video_url_low, dv.mime_type, dv.duration_sec, dv.business_name, dv.business_category, " +
      "dv.procinity_business_id, dv.product_id, dv.status, dv.created_at, dv.updated_at, " +
      "b.name AS biz_name, b.category AS biz_category, b.location AS biz_location, b.logo AS biz_logo " +
      "FROM discover_videos dv LEFT JOIN businesses b ON b.id=dv.procinity_business_id " +
      `WHERE COALESCE(dv.status,'active')<>'deleted' AND ${dvWhere} ORDER BY dv.created_at DESC`
    ).bind(...bpBinds).all().catch(() => ({ results: [] }));
    for (const r of dvRows.results || []) {
      const vid = String(r.id);
      const vUrl = safePostMedia(r.video_url || r.video_url_low);
      seenVideoIds.add(vid);
      if (vUrl) seenVideoUrls.add(vUrl);
      const biz = bizById.get(String(r.procinity_business_id || "")) || {};
      const bName = String(r.business_name || r.biz_name || biz.name || "");
      collected.push({
        id: vid,
        raw_id: vid,
        post_source: "discover_video",
        media_type: "video",
        is_business_post: Boolean(r.procinity_business_id || bName || r.source_provider === "procinity_business"),
        caption: String(r.caption || ""),
        title: String(r.source_title || ""),
        image_url: safePostMedia(r.thumbnail_url),
        video_url: vUrl,
        thumbnail_url: safePostMedia(r.thumbnail_url),
        mime_type: String(r.mime_type || "video/mp4"),
        duration_sec: r.duration_sec != null && Number.isFinite(Number(r.duration_sec)) ? Number(r.duration_sec) : null,
        created_at: normNumTs(r.created_at),
        updated_at: normNumTs(r.updated_at || r.created_at),
        status: String(r.status || "active"),
        business_id: String(r.procinity_business_id || ""),
        business_name: bName,
        business_category: String(r.business_category || r.biz_category || r.category || biz.category || ""),
        business_location: String(r.location || r.biz_location || biz.location || ""),
        business_logo: safeAccountAvatar(r.biz_logo || biz.logo),
        product_id: String(r.product_id || ""),
        product_name: "",
        location: String(r.location || r.biz_location || ""),
        source_url: String(r.source_url || ""),
        creator_url: String(r.creator_url || ""),
        likes_count: 0,
        comments_count: 0,
        views_count: null,
        _lookupIds: [vid],
      });
    }

    // 4. social_videos owned by userId or user's businesses (deduped)
    const svWhere = bizIds.length
      ? `(sv.owner_user_id=? OR sv.procinity_business_id IN (${bizIds.map(() => "?").join(",")}))`
      : `sv.owner_user_id=?`;
    const svRows = await env.DB.prepare(
      "SELECT sv.id, sv.source_provider, sv.title, sv.caption, sv.topic_category, sv.location, sv.thumbnail_url, sv.video_url, sv.video_url_low, " +
      "sv.mime_type, sv.duration_sec, sv.source_url, sv.creator_url, sv.procinity_business_id, sv.status, sv.created_at, sv.updated_at, " +
      "b.name AS biz_name, b.category AS biz_category, b.location AS biz_location, b.logo AS biz_logo " +
      "FROM social_videos sv LEFT JOIN businesses b ON b.id=sv.procinity_business_id " +
      `WHERE COALESCE(sv.status,'active')='active' AND sv.source_provider IN ('procinity_business','procinity_user') AND ${svWhere} ORDER BY sv.created_at DESC`
    ).bind(...bpBinds).all().catch(() => ({ results: [] }));
    for (const r of svRows.results || []) {
      const vid = String(r.id);
      const vUrl = safePostMedia(r.video_url || r.video_url_low);
      if (seenVideoIds.has(vid) || (vUrl && seenVideoUrls.has(vUrl))) continue;
      seenVideoIds.add(vid);
      if (vUrl) seenVideoUrls.add(vUrl);
      const biz = bizById.get(String(r.procinity_business_id || "")) || {};
      const bName = String(r.biz_name || biz.name || "");
      collected.push({
        id: vid,
        raw_id: vid,
        post_source: "social_video",
        media_type: "video",
        is_business_post: Boolean(r.procinity_business_id || bName || r.source_provider === "procinity_business"),
        caption: String(r.caption || r.title || ""),
        title: String(r.title || ""),
        image_url: safePostMedia(r.thumbnail_url),
        video_url: vUrl,
        thumbnail_url: safePostMedia(r.thumbnail_url),
        mime_type: String(r.mime_type || "video/mp4"),
        duration_sec: r.duration_sec != null && Number.isFinite(Number(r.duration_sec)) ? Number(r.duration_sec) : null,
        created_at: normNumTs(r.created_at),
        updated_at: normNumTs(r.updated_at || r.created_at),
        status: String(r.status || "active"),
        business_id: String(r.procinity_business_id || ""),
        business_name: bName,
        business_category: String(r.biz_category || r.topic_category || biz.category || ""),
        business_location: String(r.location || r.biz_location || biz.location || ""),
        business_logo: safeAccountAvatar(r.biz_logo || biz.logo),
        product_id: "",
        product_name: "",
        location: String(r.location || ""),
        source_url: String(r.source_url || ""),
        creator_url: String(r.creator_url || ""),
        likes_count: 0,
        comments_count: 0,
        views_count: null,
        _lookupIds: [vid],
      });
    }

    // Attach product names & engagement metrics in safe chunks
    const productIds = [...new Set(collected.map((p) => p.product_id).filter(Boolean))];
    if (productIds.length) {
      const prodNames = new Map();
      for (let i = 0; i < productIds.length; i += 40) {
        const chunk = productIds.slice(i, i + 40);
        const ph = chunk.map(() => "?").join(",");
        const pRes = await env.DB.prepare(`SELECT id, name FROM products WHERE id IN (${ph})`).bind(...chunk).all().catch(() => ({ results: [] }));
        for (const pr of pRes.results || []) prodNames.set(String(pr.id), String(pr.name || ""));
      }
      for (const p of collected) {
        if (p.product_id && prodNames.has(p.product_id)) p.product_name = prodNames.get(p.product_id);
      }
    }

    const allLookupIds = [...new Set(collected.flatMap((p) => p._lookupIds || [p.id]).filter(Boolean))];
    const likesByPostId = new Map();
    const commentsByPostId = new Map();
    const vidAnaByPostId = new Map();
    for (let i = 0; i < allLookupIds.length; i += 40) {
      const chunk = allLookupIds.slice(i, i + 40);
      const ph = chunk.map(() => "?").join(",");
      const lRes = await env.DB.prepare(
        `SELECT post_id, COUNT(*) AS cnt FROM social_post_likes WHERE post_id IN (${ph}) GROUP BY post_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const row of lRes.results || []) likesByPostId.set(String(row.post_id), Number(row.cnt || 0));

      const cRes = await env.DB.prepare(
        `SELECT post_id, COUNT(*) AS cnt FROM social_comments WHERE status='active' AND post_id IN (${ph}) GROUP BY post_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const row of cRes.results || []) commentsByPostId.set(String(row.post_id), Number(row.cnt || 0));

      const aRes = await env.DB.prepare(
        `SELECT video_id, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(qualified_view),0) AS views FROM discover_video_analytics WHERE video_id IN (${ph}) GROUP BY video_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const row of aRes.results || []) {
        vidAnaByPostId.set(String(row.video_id), {
          likes: Number(row.likes || 0),
          comments: Number(row.comments || 0),
          views: Number(row.views || 0),
        });
      }
    }

    for (const p of collected) {
      let sLikes = 0;
      let sComments = 0;
      for (const lid of (p._lookupIds || [p.id])) {
        sLikes += likesByPostId.get(lid) || 0;
        sComments += commentsByPostId.get(lid) || 0;
      }
      const va = vidAnaByPostId.get(p.id) || vidAnaByPostId.get(p.raw_id);
      p.likes_count = Math.max(sLikes, va ? va.likes : 0);
      p.comments_count = Math.max(sComments, va ? va.comments : 0);
      if (p.media_type === "video" && va) p.views_count = va.views;
      delete p._lookupIds;
    }

    collected.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    return collected;
  };

  if (path === "admin/accounts" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAccountDetailSchemas();
    const info = await env.DB.prepare("PRAGMA table_info(users)").all();
    const cols = new Set((info.results || []).map((c) => c.name));
    const page = Math.max(1, Math.min(100000, Number(url.searchParams.get("page") || 1) || 1));
    const reqSize = Number(url.searchParams.get("page_size") || 50);
    const limitRows = Math.max(5, Math.min(100, Number.isFinite(reqSize) && reqSize > 0 ? Math.round(reqSize) : 50));
    const search = String(url.searchParams.get("q") || "").trim().slice(0, 120);
    const reqDays = Number(url.searchParams.get("days") || 0);
    const days = [1, 3, 7, 30].includes(reqDays) ? reqDays : 0;
    const excludeAdmins = url.searchParams.get("exclude_admins") === "1";
    const hasCreated = cols.has("created_at"), hasHandle = cols.has("handle"), hasName = cols.has("name"), hasEmail = cols.has("email");
    const hasGoogle = cols.has("google_sub"), hasPw = cols.has("pw_hash"), hasAvatar = cols.has("avatar");
    const normCreated = hasCreated ? normalizeTsExpr("created_at") : "NULL";
    const whereParts = [], binds = [];
    if (excludeAdmins && cols.has("is_admin")) {
      whereParts.push("COALESCE(is_admin,0)=0");
    }
    if (days > 0 && hasCreated) {
      whereParts.push(normCreated + ">=?");
      binds.push(Date.now() - days * 86400000);
    }
    if (search) {
      const like = "%" + search.replace(/[!%_]/g, "!$&") + "%";
      const terms = [];
      if (hasName) terms.push("LOWER(name) LIKE LOWER(?) ESCAPE '!'");
      if (hasEmail) terms.push("LOWER(email) LIKE LOWER(?) ESCAPE '!'");
      if (hasHandle) terms.push("LOWER(handle) LIKE LOWER(?) ESCAPE '!'");
      if (terms.length) {
        whereParts.push("(" + terms.join(" OR ") + ")");
        for (let i = 0; i < terms.length; i++) binds.push(like);
      }
    }
    const where = whereParts.length ? " WHERE " + whereParts.join(" AND ") : "";
    const totalRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM users" + where).bind(...binds).first();
    const fields = [
      "id",
      hasName ? "name" : "'' AS name",
      hasEmail ? "email" : "'' AS email",
      hasHandle ? "handle" : "'' AS handle",
      hasAvatar ? "avatar" : "'' AS avatar",
      hasCreated ? (normCreated + " AS created_at") : "NULL AS created_at",
      cols.has("is_admin") ? "is_admin" : "0 AS is_admin",
      cols.has("is_premium") ? "is_premium" : "0 AS is_premium",
      cols.has("is_founding_member") ? "is_founding_member" : "0 AS is_founding_member",
      cols.has("founding_member_number") ? "founding_member_number" : "NULL AS founding_member_number",
      hasGoogle ? "CASE WHEN google_sub IS NOT NULL AND trim(google_sub)<>'' THEN 1 ELSE 0 END AS has_google" : "0 AS has_google",
      hasPw ? "CASE WHEN pw_hash IS NOT NULL AND trim(pw_hash)<>'' THEN 1 ELSE 0 END AS has_password" : "0 AS has_password",
      "(SELECT COUNT(*) FROM passkeys p WHERE p.user_id=users.id) AS passkey_count",
      "(SELECT re.auth_method FROM registration_events re WHERE re.user_id=users.id LIMIT 1) AS registered_method",
    ];
    const rows = await env.DB.prepare(
      "SELECT " + fields.join(",") + " FROM users" + where + " ORDER BY " + (hasCreated ? (normCreated + " DESC, id DESC") : "id DESC") + " LIMIT ? OFFSET ?"
    ).bind(...binds, limitRows, (page - 1) * limitRows).all();

    const userRows = rows.results || [];
    const pageUserIds = userRows.map((r) => String(r.id));
    const modMap = new Map();
    if (pageUserIds.length) {
      const ph = pageUserIds.map(() => "?").join(",");
      const modRes = await env.DB.prepare(
        `SELECT user_id, strike_count, is_restricted, restricted_until, is_banned, last_reason FROM user_moderation_status WHERE user_id IN (${ph})`
      ).bind(...pageUserIds).all().catch(() => ({ results: [] }));
      for (const m of modRes.results || []) modMap.set(String(m.user_id), m);
    }
    const postsCountMap = await countPostsByUserIds(pageUserIds);

    const accounts = userRows.map((row) => {
      const authMethods = [];
      if (Number(row.has_google) === 1) authMethods.push("Google");
      if (Number(row.has_password) === 1) authMethods.push("Password");
      if (Number(row.passkey_count) > 0) authMethods.push("Passkey");
      const st = deriveAccountStatus(modMap.get(String(row.id)));
      return {
        id: row.id,
        name: row.name || "",
        email: row.email || "",
        handle: row.handle || "",
        avatar: safeAccountAvatar(row.avatar),
        created_at: row.created_at || null,
        is_admin: Number(row.is_admin || 0) === 1,
        is_premium: Number(row.is_premium || 0) === 1,
        is_founding_member: Number(row.is_founding_member || 0) === 1,
        founding_member_number: (Number(row.founding_member_number || 0) > 0) ? Number(row.founding_member_number) : null,
        status: st.status,
        status_label: st.status_label,
        is_suspended: st.is_suspended,
        is_restricted: st.is_restricted,
        auth_methods: authMethods,
        registered_method: row.registered_method || (authMethods.length ? authMethods.join(" / ") : "Unknown"),
        posts_count: Number(postsCountMap.get(String(row.id)) || 0),
      };
    });
    return json({ ok: true, total: Number((totalRow && totalRow.n) || 0), page, page_size: limitRows, days, timezone: "UTC", accounts });
  }

  if (path.match(/^admin\/accounts\/[^/]+\/posts$/) && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(path.slice("admin/accounts/".length, -"/posts".length));
    if (!id || id.length > 120) throw bad("Invalid account identifier.", 400);
    await ensureAccountDetailSchemas();
    const exists = await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(id).first();
    if (!exists) throw bad("Account not found.", 404);
    const ownedBusinesses = (await env.DB.prepare("SELECT id, name, category, location, logo FROM businesses WHERE user_id=?").bind(id).all().catch(() => ({ results: [] }))).results || [];
    const allPosts = await collectUserPublishedPosts(id, ownedBusinesses);
    const filterType = String(url.searchParams.get("filter") || "all").trim().toLowerCase();
    const filtered = allPosts.filter((p) => {
      if (filterType === "photos") return p.media_type === "photo";
      if (filterType === "videos") return p.media_type === "video";
      if (filterType === "business") return !!p.is_business_post;
      return true;
    });
    const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page") || 1) || 1));
    const reqSize = Number(url.searchParams.get("page_size") || 24);
    const pageSize = Math.max(1, Math.min(50, Number.isFinite(reqSize) && reqSize > 0 ? Math.round(reqSize) : 24));
    const start = (page - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);
    return json({
      ok: true,
      posts: paged,
      total: filtered.length,
      page,
      page_size: pageSize,
      has_more: start + paged.length < filtered.length,
    });
  }

  if (path.match(/^admin\/accounts\/[^/]+\/status$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(path.slice("admin/accounts/".length, -"/status".length));
    if (!id || id.length > 120) throw bad("Invalid account identifier.", 400);
    await ensureAccountDetailSchemas();
    const target = await env.DB.prepare("SELECT id, email, is_admin FROM users WHERE id=?").bind(id).first();
    if (!target) throw bad("Account not found.", 404);
    const b = await body();
    const action = String((b && b.action) || "").trim().toLowerCase();
    if (action !== "suspend" && action !== "restore") {
      throw bad("Invalid action. Use 'suspend' or 'restore'.", 400);
    }
    if (action === "suspend") {
      if (target.id === u.id) throw bad("You cannot suspend your own active admin account.", 400);
      if (Number(target.is_admin || 0) === 1) throw bad("Administrator accounts cannot be suspended from here.", 403);
      const reason = cleanText((b && b.reason) || "Suspended by administrator", 220, "Reason") || "Suspended by administrator";
      const now = Date.now();
      const restrictedUntil = now + 3650 * 86400000;
      const normEmail = String(target.email || "").trim().toLowerCase();
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO user_moderation_status(user_id,email_normalized,strike_count,is_restricted,restricted_until,is_banned,last_violation_at,last_reason,updated_at) " +
          "VALUES(?,?,0,1,?,1,?,?,?) " +
          "ON CONFLICT(user_id) DO UPDATE SET " +
            "email_normalized=CASE WHEN excluded.email_normalized<>'' THEN excluded.email_normalized ELSE user_moderation_status.email_normalized END," +
            "is_restricted=1, restricted_until=excluded.restricted_until, is_banned=1, last_violation_at=excluded.last_violation_at, last_reason=excluded.last_reason, updated_at=excluded.updated_at"
        ).bind(target.id, normEmail, restrictedUntil, now, reason, now),
        env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.id),
      ]);
      return json({ ok: true, id: target.id, status: "suspended", status_label: "Suspended", is_suspended: true, is_restricted: true, reason });
    }
    const now = Date.now();
    const normEmail = String(target.email || "").trim().toLowerCase();
    await env.DB.prepare(
      "INSERT INTO user_moderation_status(user_id,email_normalized,strike_count,is_restricted,restricted_until,is_banned,last_violation_at,last_reason,updated_at) " +
      "VALUES(?,?,0,0,0,0,0,'',?) " +
      "ON CONFLICT(user_id) DO UPDATE SET is_restricted=0, restricted_until=0, is_banned=0, last_reason='', updated_at=excluded.updated_at"
    ).bind(target.id, normEmail, now).run();
    return json({ ok: true, id: target.id, status: "active", status_label: "Active", is_suspended: false, is_restricted: false, reason: "" });
  }

  if ((path.match(/^admin\/accounts\/[^/]+\/delete$/) && method === "POST") || (path.match(/^admin\/accounts\/[^/]+$/) && method === "DELETE")) {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(
      method === "DELETE"
        ? path.slice("admin/accounts/".length)
        : path.slice("admin/accounts/".length, -"/delete".length)
    );
    if (!id || id.length > 120) throw bad("Invalid account identifier.", 400);
    const b = method === "DELETE" ? await body().catch(() => ({})) : await body();
    const confirmed = b && (b.confirm === true || String(b.confirm || "").trim().toUpperCase() === "DELETE");
    if (!confirmed) throw bad("Explicit confirmation is required to delete an account.", 400);
    await ensureAccountDetailSchemas();
    await ensureBusinessReviewsTables(env);
    await ensureSavedAndBlockedTables(env);
    const target = await env.DB.prepare("SELECT id, email, avatar, is_admin FROM users WHERE id=?").bind(id).first();
    if (!target) throw bad("Account not found.", 404);
    if (target.id === u.id) throw bad("You cannot delete your own active admin account.", 400);
    if (Number(target.is_admin || 0) === 1) throw bad("Administrator accounts cannot be deleted from here.", 403);

    const oldAvatarKey = extractB2Key(target.avatar);
    const userBizs = await env.DB.prepare("SELECT id, logo, images FROM businesses WHERE user_id=?").bind(target.id).all().catch(() => ({ results: [] }));
    const bizIds = (userBizs.results || []).map((r) => String(r.id));
    const userProds = await env.DB.prepare("SELECT images FROM products WHERE user_id=?").bind(target.id).all().catch(() => ({ results: [] }));
    const userPosts = await env.DB.prepare("SELECT image FROM business_posts WHERE user_id=?").bind(target.id).all().catch(() => ({ results: [] }));
    const userVideos = await env.DB.prepare("SELECT video_url, thumbnail_url FROM discover_videos WHERE owner_user_id=?").bind(target.id).all().catch(() => ({ results: [] }));
    const userSocVideos = await env.DB.prepare("SELECT video_url, thumbnail_url FROM social_videos WHERE owner_user_id=?").bind(target.id).all().catch(() => ({ results: [] }));
    const userAdminPhotos = await env.DB.prepare("SELECT image_url FROM admin_discover_posts WHERE user_id=?").bind(target.id).all().catch(() => ({ results: [] }));

    const stmts = [
      env.DB.prepare("DELETE FROM business_review_reports WHERE reporter_user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM business_reviews WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM business_posts WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM products WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM discover_videos WHERE owner_user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM social_videos WHERE owner_user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM admin_discover_posts WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM social_post_likes WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM social_comments WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM businesses WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM passkeys WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM challenges WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM reset_codes WHERE email=?").bind(target.email || ""),
      env.DB.prepare("DELETE FROM saved_items WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM blocked_entities WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM registration_events WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM user_moderation_status WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM users WHERE id=?").bind(target.id),
    ];
    if (bizIds.length) {
      const bph = bizIds.map(() => "?").join(",");
      stmts.unshift(
        env.DB.prepare(`DELETE FROM business_posts WHERE business_id IN (${bph})`).bind(...bizIds),
        env.DB.prepare(`DELETE FROM products WHERE business_id IN (${bph})`).bind(...bizIds),
        env.DB.prepare(`DELETE FROM business_reviews WHERE business_id IN (${bph})`).bind(...bizIds)
      );
    }
    try {
      await env.DB.prepare("DELETE FROM user_follows WHERE user_id=?").bind(target.id).run();
    } catch {}
    await env.DB.batch(stmts);

    const safeDeleteKey = async (k) => { if (k) await b2DeleteObject(env, k).catch(() => {}); };
    await safeDeleteKey(oldAvatarKey);
    for (const bRow of (userBizs.results || [])) {
      if (bRow.logo) await safeDeleteKey(extractB2Key(bRow.logo));
      for (const imgUrl of safeParseImages(bRow.images)) await safeDeleteKey(extractB2Key(imgUrl));
    }
    for (const pRow of (userProds.results || [])) {
      for (const imgUrl of safeParseImages(pRow.images)) await safeDeleteKey(extractB2Key(imgUrl));
    }
    for (const bpRow of (userPosts.results || [])) {
      if (bpRow.image) await safeDeleteKey(extractB2Key(bpRow.image));
    }
    for (const apRow of (userAdminPhotos.results || [])) {
      if (apRow.image_url) await safeDeleteKey(extractB2Key(apRow.image_url));
    }
    for (const vRow of [...(userVideos.results || []), ...(userSocVideos.results || [])]) {
      const vk = extractVideoKey(vRow.video_url);
      if (vk) await safeDeleteKey(vk);
      const tk = extractB2Key(vRow.thumbnail_url);
      if (tk) await safeDeleteKey(tk);
    }
    invalidateDiscoverGroupsCache();
    return json({ ok: true, deleted: true, id: target.id });
  }

  if (path.match(/^admin\/accounts\/[^/]+$/) && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const id = decodeURIComponent(path.slice("admin/accounts/".length));
    if (!id || id.length > 120) throw bad("Invalid account identifier.", 400);
    await ensureAccountDetailSchemas();
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const info = await env.DB.prepare("PRAGMA table_info(users)").all();
    const uCols = new Set((info.results || []).map((c) => c.name));
    const normCreated = uCols.has("created_at") ? normalizeTsExpr("created_at") : "NULL";
    const row = await env.DB.prepare(
      "SELECT id,name,email,handle," +
      (uCols.has("headline") ? "headline," : "'' AS headline,") +
      (uCols.has("bio") ? "bio," : "'' AS bio,") +
      (uCols.has("location") ? "location," : "'' AS location,") +
      (uCols.has("avatar") ? "avatar," : "'' AS avatar,") +
      (uCols.has("is_admin") ? "is_admin," : "0 AS is_admin,") +
      (uCols.has("is_premium") ? "is_premium," : "0 AS is_premium,") +
      (uCols.has("is_founding_member") ? "is_founding_member," : "0 AS is_founding_member,") +
      (uCols.has("founding_member_number") ? "founding_member_number," : "NULL AS founding_member_number,") +
      normCreated + " AS created_at," +
      (uCols.has("updated_at") ? "updated_at," : "NULL AS updated_at,") +
      (uCols.has("google_sub") ? "CASE WHEN google_sub IS NOT NULL AND trim(google_sub)<>'' THEN 1 ELSE 0 END AS has_google," : "0 AS has_google,") +
      (uCols.has("pw_hash") ? "CASE WHEN pw_hash IS NOT NULL AND trim(pw_hash)<>'' THEN 1 ELSE 0 END AS has_password " : "0 AS has_password ") +
      "FROM users WHERE id=?"
    ).bind(id).first();
    if (!row) throw bad("Account not found.", 404);

    const modRow = await env.DB.prepare(
      "SELECT strike_count, is_restricted, restricted_until, is_banned, last_violation_at, last_reason, updated_at FROM user_moderation_status WHERE user_id=?"
    ).bind(id).first().catch(() => null);
    const accountStatus = deriveAccountStatus(modRow);

    const pkRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM passkeys WHERE user_id=?").bind(id).first().catch(() => ({ n: 0 }));
    const payRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM payments WHERE user_id=? AND status='verified'").bind(id).first().catch(() => ({ n: 0 }));
    const visitRow = await env.DB.prepare("SELECT COUNT(*) AS visits, COALESCE(SUM(page_views),0) AS page_views, MAX(last_seen_at) AS last_seen_at FROM site_visits WHERE user_id=?").bind(id).first().catch(() => null);
    const regRow = await env.DB.prepare("SELECT auth_method, visitor_id FROM registration_events WHERE user_id=?").bind(id).first().catch(() => null);
    const lastUsageRow = await env.DB.prepare("SELECT MAX(last_seen_at) AS last_seen_at FROM site_usage_sessions WHERE user_id=?").bind(id).first().catch(() => null);
    const adminFollows = u.id !== row.id ? await getUserFollows(env, u.id, u.state).catch(() => null) : null;
    const isFollowing = Boolean(
      adminFollows &&
      (
        (Array.isArray(adminFollows.followedUserIds) && adminFollows.followedUserIds.includes(row.id)) ||
        (adminFollows.keys && (
          adminFollows.keys["ep_usr_" + row.id] ||
          adminFollows.keys["usr_" + row.id] ||
          adminFollows.keys["u_" + row.id]
        ))
      )
    );

    // Owned businesses (only if user has registered any)
    const bizRows = (await env.DB.prepare(
      "SELECT b.*, " +
      "(SELECT COUNT(*) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS review_count, " +
      "(SELECT AVG(br.rating) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS avg_rating " +
      "FROM businesses b WHERE b.user_id=? ORDER BY b.created_at DESC"
    ).bind(id).all().catch(() => ({ results: [] }))).results || [];

    const ownedBizIds = bizRows.map((b) => String(b.id));
    let allProds = [];
    if (ownedBizIds.length) {
      const bph = ownedBizIds.map(() => "?").join(",");
      allProds = (await env.DB.prepare(
        `SELECT id, business_id, name, category, price, currency, condition, description, images, COALESCE(published,1) AS published, created_at FROM products WHERE business_id IN (${bph}) OR user_id=? ORDER BY created_at DESC`
      ).bind(...ownedBizIds, id).all().catch(() => ({ results: [] }))).results || [];
    }

    const allPosts = await collectUserPublishedPosts(id, bizRows);

    // Build detailed per-business breakdown strictly for businesses owned by this user
    const prodsByBiz = new Map();
    for (const pr of allProds) {
      const bid = String(pr.business_id || "");
      if (!prodsByBiz.has(bid)) prodsByBiz.set(bid, []);
      prodsByBiz.get(bid).push({
        id: pr.id,
        name: pr.name || "",
        category: pr.category || "",
        price: pr.price != null ? pr.price : "",
        currency: pr.currency || "",
        condition: pr.condition || "",
        description: pr.description || "",
        images: safeParseImages(pr.images),
        published: Number(pr.published ?? 1) === 1,
        created_at: normNumTs(pr.created_at),
      });
    }
    const businessesDetailed = bizRows.map((b) => {
      const bid = String(b.id);
      const gallery = safeParseImages(b.images);
      const logo = safeAccountAvatar(b.logo);
      const bizPosts = allPosts.filter((p) => p.business_id === bid);
      const bizVideos = bizPosts.filter((p) => p.media_type === "video");
      const bizPhotoPosts = bizPosts.filter((p) => p.media_type === "photo");
      const bizProds = prodsByBiz.get(bid) || [];
      return {
        id: bid,
        name: b.name || "",
        category: b.category || "",
        location: b.location || "",
        phone: b.phone || "",
        email: b.email || "",
        description: b.description || "",
        logo,
        images: gallery,
        rating: b.avg_rating != null && Number(b.review_count || 0) > 0 ? Math.round(Number(b.avg_rating) * 10) / 10 : null,
        review_count: Number(b.review_count || 0),
        created_at: normNumTs(b.created_at),
        updated_at: normNumTs(b.updated_at),
        products_count: bizProds.length,
        products: bizProds.slice(0, 20),
        photos_count: gallery.length + (logo ? 1 : 0) + bizPhotoPosts.length,
        videos_count: bizVideos.length,
        posts_count: bizPosts.length,
      };
    });

    const photoPostsCount = allPosts.filter((p) => p.media_type === "photo").length;
    const videoPostsCount = allPosts.filter((p) => p.media_type === "video").length;
    const businessPostsCount = allPosts.filter((p) => p.is_business_post).length;
    const textPostsCount = allPosts.filter((p) => p.media_type === "text").length;
    const likesReceived = allPosts.reduce((sum, p) => sum + Number(p.likes_count || 0), 0);
    const commentsReceived = allPosts.reduce((sum, p) => sum + Number(p.comments_count || 0), 0);

    // Determine most recent activity & reliably recorded last active timestamp
    const createdAtTs = normNumTs(row.created_at);
    const visitLastSeenTs = normNumTs(visitRow && visitRow.last_seen_at);
    const pingLastTs = normNumTs(lastUsageRow && lastUsageRow.last_seen_at);
    const lastActiveAt = visitLastSeenTs && pingLastTs
      ? Math.max(visitLastSeenTs, pingLastTs)
      : (visitLastSeenTs || pingLastTs || null);

    const activityCandidates = [];
    if (allPosts.length && allPosts[0].created_at) {
      const latestP = allPosts[0];
      const postVerb = latestP.media_type === "video"
        ? "Published video post"
        : (latestP.media_type === "photo" ? "Published photo post" : "Published business post");
      activityCandidates.push({ label: postVerb, at: latestP.created_at });
    }
    if (businessesDetailed.length && businessesDetailed[0].created_at) {
      activityCandidates.push({ label: "Registered business (" + businessesDetailed[0].name + ")", at: businessesDetailed[0].created_at });
    }
    if (lastActiveAt) {
      activityCandidates.push({ label: "Visited Procinity", at: lastActiveAt });
    }
    const updatedAtTs = normNumTs(row.updated_at);
    if (updatedAtTs && createdAtTs && updatedAtTs > createdAtTs + 60000) {
      activityCandidates.push({ label: "Updated profile details", at: updatedAtTs });
    }
    if (createdAtTs) {
      activityCandidates.push({ label: "Registered account", at: createdAtTs });
    }
    activityCandidates.sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
    const latestAct = activityCandidates[0] || { label: "Registered account", at: createdAtTs };

    const authMethods = [];
    if (Number(row.has_google) === 1) authMethods.push("Google");
    if (Number(row.has_password) === 1) authMethods.push("Password");
    if (Number((pkRow && pkRow.n) || 0) > 0) authMethods.push("Passkey");

    const postsPageSize = 24;
    const pagedPosts = allPosts.slice(0, postsPageSize);

    return json({
      ok: true,
      account: {
        id: row.id,
        name: row.name || "",
        email: row.email || "",
        handle: row.handle || "",
        headline: row.headline || "",
        bio: row.bio || "",
        location: row.location || "",
        avatar: safeAccountAvatar(row.avatar),
        is_admin: Number(row.is_admin || 0) === 1,
        is_premium: Number(row.is_premium || 0) === 1,
        is_founding_member: Number(row.is_founding_member || 0) === 1,
        founding_member_number: (Number(row.founding_member_number || 0) > 0) ? Number(row.founding_member_number) : null,
        is_following: isFollowing,
        status: accountStatus.status,
        status_label: accountStatus.status_label,
        is_suspended: accountStatus.is_suspended,
        is_restricted: accountStatus.is_restricted,
        moderation: {
          strike_count: Number((modRow && modRow.strike_count) || 0),
          is_banned: Number((modRow && modRow.is_banned) || 0) === 1,
          is_restricted: accountStatus.is_restricted,
          restricted_until: accountStatus.restricted_until,
          last_reason: accountStatus.reason,
          updated_at: normNumTs(modRow && modRow.updated_at),
        },
        created_at: createdAtTs,
        updated_at: updatedAtTs,
        auth_methods: authMethods,
        registered_method: (regRow && regRow.auth_method) || (authMethods.length ? authMethods.join(" / ") : "Unknown"),
        linked_visitor_ref: regRow && regRow.visitor_id ? String(regRow.visitor_id).slice(0, 8) : "",
        passkey_count: Number((pkRow && pkRow.n) || 0),
        businesses_count: businessesDetailed.length,
        businesses: businessesDetailed,
        verified_payments: Number((payRow && payRow.n) || 0),
        visits: Number((visitRow && visitRow.visits) || 0),
        page_views: Number((visitRow && visitRow.page_views) || 0),
        last_seen_at: lastActiveAt,
        activity: {
          total_posts: allPosts.length,
          photo_posts: photoPostsCount,
          video_posts: videoPostsCount,
          business_posts: businessPostsCount,
          text_posts: textPostsCount,
          likes_received: likesReceived,
          comments_received: commentsReceived,
          most_recent_activity: latestAct.label,
          most_recent_activity_at: latestAct.at || null,
          last_active_at: lastActiveAt,
        },
        posts: pagedPosts,
        posts_total: allPosts.length,
        posts_page: 1,
        posts_page_size: postsPageSize,
        posts_has_more: allPosts.length > pagedPosts.length,
      },
    });
  }

  if (path === "admin/analytics" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    let tablesReady = true;
    try {
      await ensureAdminAnalyticsTables(env);
    } catch (err) {
      tablesReady = false;
      console.error("[Admin Analytics] schema init failed:", err && err.message ? err.message : err);
    }
    await ensurePaymentsTable(env);
    const now = Date.now();
    const day = 86400000;
    const activeWindowMs = 30 * 60 * 1000;
    const metricErrors = {};
    const read = async (key, work, fallback) => {
      try { return await work(); }
      catch (err) {
        metricErrors[key] = "This metric could not be read from the database.";
        console.error("[Admin Analytics] " + key + ":", err && err.message ? err.message : err);
        return fallback;
      }
    };
    const parsePeriodParam = (name) => {
      const raw = url.searchParams.get(name);
      if (raw === null || raw === "") return null;
      if (raw === "0") return 0;
      const n = Number(raw);
      return [1, 3, 7, 30].includes(n) ? n : null;
    };
    const sharedDays = parsePeriodParam("days") ?? parsePeriodParam("period_days");
    const visitorDays = parsePeriodParam("visitor_days") ?? sharedDays ?? 7;
    const registrationDays = parsePeriodParam("registration_days") ?? sharedDays ?? 1;
    const usageDays = parsePeriodParam("usage_days") ?? sharedDays ?? 1;
    const periodDays = sharedDays ?? 1;

    const userColumns = await read("user_columns", async () => {
      const info = await env.DB.prepare("PRAGMA table_info(users)").all();
      return new Set((info.results || []).map((c) => c.name));
    }, null);
    const bizColumns = await read("biz_columns", async () => {
      const info = await env.DB.prepare("PRAGMA table_info(businesses)").all();
      return new Set((info.results || []).map((c) => c.name));
    }, null);
    const normUserCreated = normalizeTsExpr("created_at");
    const normBizCreated = normalizeTsExpr("created_at");
    const nonAdminUserFilter = userColumns && userColumns.has("is_admin") ? "COALESCE(is_admin,0)=0" : "1=1";
    const nonAdminVisitFilter =
      "COALESCE(is_admin,0)=0 AND (COALESCE(user_id,'')='' OR NOT EXISTS (SELECT 1 FROM users ua WHERE ua.id=site_visits.user_id AND COALESCE(ua.is_admin,0)=1))";
    const nonAdminVisitFilterAlias =
      "COALESCE(v.is_admin,0)=0 AND (COALESCE(v.user_id,'')='' OR NOT EXISTS (SELECT 1 FROM users ua WHERE ua.id=v.user_id AND COALESCE(ua.is_admin,0)=1))";
    const nonAdminUsageFilter =
      "COALESCE(is_admin,0)=0 AND (COALESCE(user_id,'')='' OR NOT EXISTS (SELECT 1 FROM users ua WHERE ua.id=site_usage_sessions.user_id AND COALESCE(ua.is_admin,0)=1))";

    const countUsersSince = async (daysCount) => {
      if (!userColumns || !userColumns.has("created_at")) return 0;
      if (!daysCount) {
        const row = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM users WHERE " + nonAdminUserFilter).first();
        return Number((row && row.n) || 0);
      }
      const row = await env.DB.prepare(
        "SELECT COUNT(DISTINCT id) AS n FROM users WHERE " + nonAdminUserFilter + " AND " + normUserCreated + ">=?"
      ).bind(now - daysCount * day).first();
      return Number((row && row.n) || 0);
    };

    const countBusinessesSince = async (daysCount) => {
      if (!bizColumns || !bizColumns.has("created_at")) {
        if (daysCount) return 0;
        const row = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM businesses").first();
        return Number((row && row.n) || 0);
      }
      if (!daysCount) {
        const row = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM businesses").first();
        return Number((row && row.n) || 0);
      }
      const row = await env.DB.prepare(
        "SELECT COUNT(DISTINCT id) AS n FROM businesses WHERE " + normBizCreated + ">=?"
      ).bind(now - daysCount * day).first();
      return Number((row && row.n) || 0);
    };

    const visitorCutoff = visitorDays ? (now - visitorDays * day) : 0;
    const periodCutoff = periodDays ? (now - periodDays * day) : 0;

    const totals = {
      total_users: await read("total_users", async () => {
        const row = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM users").first();
        return Number((row && row.n) || 0);
      }, 0),
      premium_subscribers: await read("premium_subscribers", async () => {
        if (userColumns && userColumns.has("is_premium")) {
          const row = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM users WHERE COALESCE(is_premium,0)=1").first();
          if (row && Number(row.n) > 0) return Number(row.n);
        }
        const row = await env.DB.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM payments WHERE status='verified'").first();
        return Number((row && row.n) || 0);
      }, 0),
      registered_24h: await read("registered_24h", () => countUsersSince(1), 0),
      registered_3d: await read("registered_3d", () => countUsersSince(3), 0),
      registered_7d: await read("registered_7d", () => countUsersSince(7), 0),
      registered_30d: await read("registered_30d", () => countUsersSince(30), 0),
      businesses_24h: await read("businesses_24h", () => countBusinessesSince(1), 0),
      businesses_3d: await read("businesses_3d", () => countBusinessesSince(3), 0),
      businesses_7d: await read("businesses_7d", () => countBusinessesSince(7), 0),
      businesses_30d: await read("businesses_30d", () => countBusinessesSince(30), 0),
    };
    totals.registered_selected = await read("registered_selected", () => countUsersSince(registrationDays), 0);
    totals.businesses_selected = await read("businesses_selected", () => countBusinessesSince(periodDays), 0);
    totals.businesses_in_period = totals.businesses_selected;
    totals.businesses_count = totals.businesses_selected;

    const visitorStats = await read("visitors", async () => {
      const timeClause = visitorDays ? " AND last_seen_at>=?" : "";
      const timeBinds = visitorDays ? [visitorCutoff] : [];
      const row = await env.DB.prepare(
        "SELECT " +
        "COUNT(*) AS total_visits," +
        "COUNT(DISTINCT visitor_id) AS unique_visitors," +
        "COUNT(DISTINCT CASE WHEN COALESCE(is_returning,0)=1 THEN visitor_id END) AS returning_visitors," +
        "COALESCE(SUM(COALESCE(page_views,1)),0) AS page_views," +
        "SUM(CASE WHEN device_type='mobile' THEN 1 ELSE 0 END) AS mobile_visits," +
        "SUM(CASE WHEN device_type='desktop' THEN 1 ELSE 0 END) AS desktop_visits," +
        "SUM(CASE WHEN device_type='tablet' THEN 1 ELSE 0 END) AS tablet_visits," +
        "SUM(CASE WHEN COALESCE(is_authenticated,0)=1 THEN 1 ELSE 0 END) AS authenticated_visits " +
        "FROM site_visits WHERE " + nonAdminVisitFilter + timeClause
      ).bind(...timeBinds).first();

      const activeRow = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM site_visits WHERE " + nonAdminVisitFilter + " AND last_seen_at>=?"
      ).bind(now - activeWindowMs).first();

      const adminExcludedRow = await env.DB.prepare(
        "SELECT COUNT(*) AS n, COUNT(DISTINCT visitor_id) AS visitors_n FROM site_visits WHERE (COALESCE(is_admin,0)=1 OR EXISTS (SELECT 1 FROM users ua WHERE ua.id=site_visits.user_id AND COALESCE(ua.is_admin,0)=1))" + timeClause
      ).bind(...timeBinds).first();

      const uniqueVisitorsN = Number((row && row.unique_visitors) || 0);
      const returningVisitorsN = Number((row && row.returning_visitors) || 0);
      const newVisitorsN = Math.max(0, uniqueVisitorsN - returningVisitorsN);

      return {
        period_days: visitorDays,
        total_visits: Number((row && row.total_visits) || 0),
        unique_visitors: uniqueVisitorsN,
        new_visitors: newVisitorsN,
        returning_visitors: returningVisitorsN,
        active_sessions: Number((activeRow && activeRow.n) || 0),
        page_views: Number((row && row.page_views) || 0),
        authenticated_visits: Number((row && row.authenticated_visits) || 0),
        admin_excluded_visits: Number((adminExcludedRow && adminExcludedRow.n) || 0),
        admin_excluded_visitors: Number((adminExcludedRow && adminExcludedRow.visitors_n) || 0),
        devices: {
          mobile: Number((row && row.mobile_visits) || 0),
          desktop: Number((row && row.desktop_visits) || 0),
          tablet: Number((row && row.tablet_visits) || 0),
        },
      };
    }, {
      period_days: visitorDays,
      total_visits: 0,
      unique_visitors: 0,
      new_visitors: 0,
      returning_visitors: 0,
      active_sessions: 0,
      page_views: 0,
      authenticated_visits: 0,
      admin_excluded_visits: 0,
      admin_excluded_visitors: 0,
      devices: { mobile: 0, desktop: 0, tablet: 0 },
    });

    const registeredInVisitorWindow = visitorDays === 1
      ? totals.registered_24h
      : visitorDays === 3
        ? totals.registered_3d
        : visitorDays === 7
          ? totals.registered_7d
          : visitorDays === 30
            ? totals.registered_30d
            : await read("registered_in_visitor_window", () => countUsersSince(0), 0);
    totals.registered_in_visitor_window = registeredInVisitorWindow;
    const normRegCreated = normalizeTsExpr("re.created_at");
    const nonAdminVisitFilterSv =
      "COALESCE(sv.is_admin,0)=0 AND (COALESCE(sv.user_id,'')='' OR NOT EXISTS (SELECT 1 FROM users ua WHERE ua.id=sv.user_id AND COALESCE(ua.is_admin,0)=1))";
    const convStats = await read("conversion_stats", async () => {
      const attrSql =
        "SELECT COUNT(DISTINCT re.user_id) AS n FROM registration_events re JOIN users u ON u.id=re.user_id " +
        "WHERE COALESCE(u.is_admin,0)=0 AND COALESCE(re.visitor_id,'')<>''" +
        (visitorDays ? " AND " + normRegCreated + ">=?" : "") +
        " AND EXISTS (SELECT 1 FROM site_visits sv WHERE sv.visitor_id=re.visitor_id AND " + nonAdminVisitFilterSv +
        (visitorDays ? " AND sv.last_seen_at>=?" : "") + ")";
      const attrBinds = visitorDays ? [visitorCutoff, visitorCutoff] : [];
      const attrRow = await env.DB.prepare(attrSql).bind(...attrBinds).first();
      const nonAdminRegSql = "SELECT COUNT(DISTINCT id) AS n FROM users WHERE " + nonAdminUserFilter + (visitorDays ? " AND " + normUserCreated + ">=?" : "");
      const nonAdminRegRow = await env.DB.prepare(nonAdminRegSql).bind(...(visitorDays ? [visitorCutoff] : [])).first();
      const attributed = Number((attrRow && attrRow.n) || 0);
      const nonAdminTotal = Number((nonAdminRegRow && nonAdminRegRow.n) || 0);
      return {
        attributed,
        nonAdminTotal,
        unattributed: Math.max(0, nonAdminTotal - attributed),
      };
    }, { attributed: 0, nonAdminTotal: registeredInVisitorWindow, unattributed: Math.max(0, registeredInVisitorWindow) });

    const conversion = {
      period_days: visitorDays,
      registrations: convStats.attributed,
      total_registrations: convStats.nonAdminTotal,
      unattributed_registrations: convStats.unattributed,
      visitors: visitorStats.unique_visitors,
      rate_percent: visitorStats.unique_visitors > 0
        ? Math.min(100, Math.round((convStats.attributed / visitorStats.unique_visitors) * 1000) / 10)
        : null,
    };

    const recentVisitors = await read("recent_visitors", async () => {
      const timeClause = visitorDays ? " AND v.last_seen_at>=?" : "";
      const timeBinds = visitorDays ? [visitorCutoff] : [];
      const r = await env.DB.prepare(
        "SELECT v.visit_id, v.visitor_id, v.user_id, v.is_authenticated, v.is_returning, v.device_type, v.path, v.page_views, v.first_seen_at, v.last_seen_at, u.name AS user_name, u.handle AS user_handle " +
        "FROM site_visits v LEFT JOIN users u ON u.id=v.user_id " +
        "WHERE " + nonAdminVisitFilterAlias + timeClause + " ORDER BY v.last_seen_at DESC LIMIT 20"
      ).bind(...timeBinds).all();
      return (r.results || []).map((row) => ({
        visit_ref: String(row.visit_id || "").slice(0, 8),
        visitor_ref: String(row.visitor_id || "").slice(0, 8),
        is_authenticated: Number(row.is_authenticated || 0) === 1,
        is_returning: Number(row.is_returning || 0) === 1,
        display_name: row.user_name || (row.user_handle ? "@" + row.user_handle : ""),
        user_handle: row.user_handle || "",
        device_type: row.device_type || "unknown",
        path: row.path || "/",
        page_views: Number(row.page_views || 1),
        first_seen_at: row.first_seen_at || null,
        last_seen_at: row.last_seen_at || null,
      }));
    }, []);

    const visitors = visitorStats.unique_visitors;

    const registrationMethods = await read("registration_methods", () => {
      const timeClause = periodDays && userColumns && userColumns.has("created_at")
        ? (" AND " + normUserCreated + ">=?")
        : "";
      const binds = timeClause ? [periodCutoff] : [];
      return env.DB.prepare(
        "SELECT SUM(CASE WHEN google_sub IS NOT NULL AND trim(google_sub)<>'' THEN 1 ELSE 0 END) AS google_accounts," +
        "SUM(CASE WHEN pw_hash IS NOT NULL AND trim(pw_hash)<>'' THEN 1 ELSE 0 END) AS password_accounts," +
        "(SELECT COUNT(DISTINCT p.user_id) FROM passkeys p JOIN users pu ON pu.id=p.user_id WHERE " +
        (userColumns && userColumns.has("is_admin") ? "COALESCE(pu.is_admin,0)=0" : "1=1") +
        (periodDays && userColumns && userColumns.has("created_at") ? (" AND " + normalizeTsExpr("pu.created_at") + ">=?") : "") +
        ") AS passkey_accounts FROM users WHERE " + nonAdminUserFilter + timeClause
      ).bind(...binds, ...binds).first();
    }, { google_accounts: 0, password_accounts: 0, passkey_accounts: 0 });

    const activity = await read("activity", () => {
      const pCut = periodDays ? (now - periodDays * day) : 0;
      return env.DB.prepare(
        "SELECT " +
        "COUNT(DISTINCT CASE WHEN last_seen_at>=? THEN visitor_id END) AS active_in_period," +
        "COUNT(DISTINCT CASE WHEN last_seen_at>=? AND user_id<>'' THEN user_id END) AS active_in_period_signed_in," +
        "COUNT(DISTINCT CASE WHEN last_seen_at>=? THEN visitor_id END) AS active_24h," +
        "COUNT(DISTINCT CASE WHEN last_seen_at>=? AND user_id<>'' THEN user_id END) AS active_24h_signed_in," +
        "COUNT(DISTINCT CASE WHEN last_seen_at>=? THEN visitor_id END) AS active_7d," +
        "COUNT(DISTINCT visitor_id) AS tracked_users," +
        "COALESCE(AVG(CASE WHEN last_seen_at>=? AND COALESCE(active_seconds,0)>0 THEN active_seconds END),0) AS avg_session_seconds " +
        "FROM site_usage_sessions WHERE " + nonAdminUsageFilter
      ).bind(pCut, pCut, now - day, now - day, now - 7 * day, pCut).first();
    }, {
      active_in_period: 0,
      active_in_period_signed_in: 0,
      active_24h: 0,
      active_24h_signed_in: 0,
      active_7d: 0,
      tracked_users: 0,
      avg_session_seconds: 0,
    });
    if (activity && typeof activity === "object") {
      activity.period_days = periodDays;
    }

    const registrationRows = await read("registrations", async () => {
      if (!userColumns || !userColumns.has("created_at")) return [];
      const rowDays = periodDays || 30;
      const r = await env.DB.prepare(
        "SELECT date(" + normUserCreated + "/1000,'unixepoch') AS day,COUNT(DISTINCT id) AS registrations FROM users WHERE " + nonAdminUserFilter + " AND " + normUserCreated + ">=? GROUP BY date(" + normUserCreated + "/1000,'unixepoch') ORDER BY day DESC LIMIT 30"
      ).bind(now - rowDays * day).all();
      return r.results || [];
    }, []);
    const businesses = await read("businesses", async () => {
      const r = await env.DB.prepare("SELECT id,name,category,location FROM businesses ORDER BY name LIMIT 1000").all();
      return r.results || [];
    }, []);
    const products = await read("products", async () => {
      const r = await env.DB.prepare("SELECT id,business_id,name FROM products ORDER BY name LIMIT 2000").all();
      return r.results || [];
    }, []);
    const todayUtc = new Date(now).toISOString().slice(0, 10);
    const dailyCutoff = usageDays ? new Date(now - (usageDays - 1) * day).toISOString().slice(0, 10) : "";
    const dailyUsageNonAdminSv =
      "NOT EXISTS (SELECT 1 FROM site_visitors sv WHERE sv.visitor_id=d.visitor_id AND (COALESCE(sv.is_admin_seen,0)=1 OR EXISTS (SELECT 1 FROM users ua WHERE ua.id=sv.last_user_id AND COALESCE(ua.is_admin,0)=1)))";
    const dailyUsage = await read("daily_usage", () => usageDays === 1
      ? env.DB.prepare(
          "SELECT COALESCE(AVG(x.active_seconds),0) AS avg_daily_seconds,COALESCE(SUM(x.active_seconds),0) AS total_seconds,COUNT(*) AS tracked_visitors " +
          "FROM (SELECT visitor_id,SUM(active_seconds) AS active_seconds FROM site_usage_sessions WHERE " + nonAdminUsageFilter + " AND last_seen_at>=? GROUP BY visitor_id) x"
        ).bind(now - day).first()
      : (usageDays > 1
          ? env.DB.prepare(
              "SELECT COALESCE(AVG(d.active_seconds),0) AS avg_daily_seconds,COALESCE(SUM(d.active_seconds),0) AS total_seconds,COUNT(DISTINCT d.visitor_id) AS tracked_visitors " +
              "FROM site_usage_daily d WHERE COALESCE(d.is_admin,0)=0 AND d.day>=? AND d.day<=? AND " + dailyUsageNonAdminSv
            ).bind(dailyCutoff, todayUtc).first()
          : env.DB.prepare(
              "SELECT COALESCE(AVG(d.active_seconds),0) AS avg_daily_seconds,COALESCE(SUM(d.active_seconds),0) AS total_seconds,COUNT(DISTINCT d.visitor_id) AS tracked_visitors " +
              "FROM site_usage_daily d WHERE COALESCE(d.is_admin,0)=0 AND " + dailyUsageNonAdminSv
            ).first()), { avg_daily_seconds: 0, total_seconds: 0, tracked_visitors: 0 });

    const diagnostics = await read("diagnostics", async () => {
      const botCutoffDay = visitorDays ? new Date(now - (visitorDays - 1) * day).toISOString().slice(0, 10) : "";
      const botRow = visitorDays
        ? await env.DB.prepare("SELECT COALESCE(SUM(count),0) AS n FROM analytics_counters WHERE metric='bot_filtered_requests' AND day>=? AND day<=?").bind(botCutoffDay, todayUtc).first()
        : await env.DB.prepare("SELECT COALESCE(SUM(count),0) AS n FROM analytics_counters WHERE metric='bot_filtered_requests'").first();
      const allTimeBotRow = await env.DB.prepare("SELECT COALESCE(SUM(count),0) AS n FROM analytics_counters WHERE metric='bot_filtered_requests'").first();
      const allTimeUsersRow = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS total_n, SUM(CASE WHEN " + nonAdminUserFilter + " THEN 1 ELSE 0 END) AS non_admin_n FROM users").first();
      const allTimeBizRow = await env.DB.prepare("SELECT COUNT(DISTINCT id) AS n FROM businesses").first();
      const allTimeVisitsRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM site_visits WHERE " + nonAdminVisitFilter).first();
      const allTimeAdminExcludedRow = await env.DB.prepare(
        "SELECT COUNT(*) AS n, COUNT(DISTINCT visitor_id) AS visitors_n FROM site_visits WHERE (COALESCE(is_admin,0)=1 OR EXISTS (SELECT 1 FROM users ua WHERE ua.id=site_visits.user_id AND COALESCE(ua.is_admin,0)=1))"
      ).first();
      const lastVisitRow = await env.DB.prepare("SELECT MAX(last_seen_at) AS ts FROM site_visits WHERE " + nonAdminVisitFilter).first();
      const lastRegRow = userColumns && userColumns.has("created_at")
        ? await env.DB.prepare("SELECT MAX(" + normUserCreated + ") AS ts FROM users WHERE " + nonAdminUserFilter).first()
        : null;
      return {
        timezone: "UTC",
        period_days: periodDays,
        db_binding: "DB",
        tables_ready: tablesReady,
        bot_filtered_requests: Number((botRow && botRow.n) || 0),
        admin_excluded_visits: visitorStats.admin_excluded_visits,
        admin_excluded_visitors: visitorStats.admin_excluded_visitors,
        cumulative: {
          total_accounts: Number((allTimeUsersRow && allTimeUsersRow.total_n) || 0),
          non_admin_accounts: Number((allTimeUsersRow && allTimeUsersRow.non_admin_n) || 0),
          total_businesses: Number((allTimeBizRow && allTimeBizRow.n) || 0),
          total_visits: Number((allTimeVisitsRow && allTimeVisitsRow.n) || 0),
          bot_filtered_requests: Number((allTimeBotRow && allTimeBotRow.n) || 0),
          admin_excluded_visits: Number((allTimeAdminExcludedRow && allTimeAdminExcludedRow.n) || 0),
          admin_excluded_visitors: Number((allTimeAdminExcludedRow && allTimeAdminExcludedRow.visitors_n) || 0),
        },
        last_visit_recorded_at: (lastVisitRow && lastVisitRow.ts) || null,
        last_registration_at: (lastRegRow && lastRegRow.ts) || null,
        static_assets_note: "Static HTML, scripts, styles, and images are served directly from Cloudflare Assets (run_worker_first = [\"/api/*\"]) and do not invoke the Worker.",
        cloudflare_comparison_note: "Cloudflare HTTP requests include static assets, API polling, crawlers, and repeated loads — not unique human visitors. Procinity reports deduplicated application-level visits only.",
      };
    }, {
      timezone: "UTC",
      period_days: periodDays,
      db_binding: "DB",
      tables_ready: tablesReady,
      bot_filtered_requests: 0,
      admin_excluded_visits: visitorStats.admin_excluded_visits,
      admin_excluded_visitors: visitorStats.admin_excluded_visitors,
      cumulative: {
        total_accounts: 0,
        non_admin_accounts: 0,
        total_businesses: 0,
        total_visits: 0,
        bot_filtered_requests: 0,
        admin_excluded_visits: visitorStats.admin_excluded_visits,
        admin_excluded_visitors: visitorStats.admin_excluded_visitors,
      },
      last_visit_recorded_at: null,
      last_registration_at: null,
      static_assets_note: "Static assets are served directly by Cloudflare Assets outside the Worker.",
      cloudflare_comparison_note: "Cloudflare request counts are not unique human visitors.",
    });

    return json({
      ok: true,
      generated_at: now,
      timezone: "UTC",
      period_days: periodDays,
      totals,
      visitors,
      visitor_stats: visitorStats,
      conversion,
      recent_visitors: recentVisitors,
      registration_methods: registrationMethods,
      activity,
      daily_usage: dailyUsage,
      daily_usage_days: usageDays,
      registration_days: registrationDays,
      visitor_days: visitorDays,
      registrations: registrationRows,
      businesses,
      products,
      diagnostics,
      metric_errors: metricErrors,
      tracking_note: "Real visits, page views, and foreground time are stored persistently in D1 (UTC windows). Known bots, prefetches, and admin activity are excluded from public visitor metrics."
    });
  }
  if (path === "admin/uploads/photo" && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureAdminDiscoverPostsTable(env);
    const b = await body();
    const bizId = String(b.business_id || "").trim().slice(0,100);
    const biz = bizId ? await env.DB.prepare("SELECT id,name,category,location FROM businesses WHERE id=?").bind(bizId).first() : null;
    if (bizId && !biz) throw bad("The selected business could not be found.", 404);
    const productId = String(b.product_id || "").trim();
    let product = null;
    if (productId) {
      if (!bizId) throw bad("Choose a business when attaching a product.", 400);
      product = await env.DB.prepare("SELECT id,name,business_id FROM products WHERE id=?").bind(productId).first();
      if (!product || product.business_id !== bizId) throw bad("The selected product does not belong to this business.", 400);
    }
    const caption = cleanText(b.caption || (product ? product.name : (biz ? biz.name : "Photo post")), 240, "Caption");
    if (!b.image || !String(b.image).startsWith("data:image/")) throw bad("Choose a valid image file.");
    const creator = cleanText(b.creator_name || "", 120, "Creator");
    const parseOptionalUrl = (value,label) => { const raw=String(value||"").trim(); if(!raw)return ""; let parsed; try{parsed=new URL(raw);}catch{throw bad("Enter a valid "+label+".");} if(!["http:","https:"].includes(parsed.protocol))throw bad(label+" must use HTTP or HTTPS."); return parsed.toString().slice(0,1000); };
    const creatorUrl = parseOptionalUrl(b.creator_url,"creator channel URL");
    const sourceUrl = parseOptionalUrl(b.source_url,"original post URL");
    const businessName = cleanText(b.business_name || (biz ? biz.name : ""), 160, "Business name");
    const location = cleanText(b.location || (biz ? biz.location : ""), 200, "Location");
    const image = await processImageUpload(env, String(b.image), biz ? "businesses/" + bizId + "/posts" : "discover/admin/photos", "Admin Discover photo", { userId:u.id,targetType:"admin_discover_photo",targetId:productId||bizId||"standalone" });
    const postId = "admin_photo_" + crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare("INSERT INTO admin_discover_posts(id,user_id,caption,image_url,creator_name,creator_url,original_url,business_name,business_id,category,location,created_at,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(postId,u.id,product ? caption + " · Product: " + product.name : caption,image,creator,creatorUrl,sourceUrl,businessName,bizId,biz ? (biz.category || "Discover") : "Discover",location,now,"active").run();
    return json({ ok:true,post_id:postId,image_url:image },201);
  }

  if (path === "admin/videos/upload" && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    await ensureDiscoverVideoBusinessSchema(env);
    const url = new URL(request.url);
    const bizId = String(url.searchParams.get("business_id") || "").trim().slice(0,100);
    const biz = bizId ? await env.DB.prepare("SELECT id,name,category,location,images,logo FROM businesses WHERE id=?").bind(bizId).first() : null;
    if (bizId && !biz) throw bad("The selected business could not be found.", 404);
    const productId = String(url.searchParams.get("product_id") || "").trim();
    let product = null;
    if (productId) {
      if (!bizId) throw bad("Choose a business when attaching a product.", 400);
      product = await env.DB.prepare("SELECT id,name,business_id FROM products WHERE id=?").bind(productId).first();
      if (!product || product.business_id !== bizId) throw bad("The selected product does not belong to this business.", 400);
    }
    await limit(env, "admin_vid_up:" + u.id, 40, 3600);
    const rawCt = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (rawCt !== "video/mp4" && rawCt !== "video/webm") throw bad("Upload an MP4 or WebM video.", 400);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.byteLength) throw bad("No video file data received.", 400);
    if (bytes.byteLength > VIDEO_MAX_BYTES) throw bad("Videos must be 50 MB or smaller.", 413);
    const duration = Number(request.headers.get("x-video-duration") || 15);
    if (!Number.isFinite(duration) || duration <= 0 || duration > VIDEO_MAX_DURATION_SEC) throw bad("Videos must be " + VIDEO_MAX_DURATION_SEC + " seconds or shorter.", 400);
    const requestedWidth = Number(request.headers.get("x-video-width") || 0);
    const requestedHeight = Number(request.headers.get("x-video-height") || 0);
    const videoWidth = Number.isFinite(requestedWidth) && requestedWidth >= 1 && requestedWidth <= 16384 ? Math.round(requestedWidth) : 1280;
    const videoHeight = Number.isFinite(requestedHeight) && requestedHeight >= 1 && requestedHeight <= 16384 ? Math.round(requestedHeight) : 720;
    if (rawCt === "video/mp4") {
      const valid = bytes.byteLength >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
      if (!valid) throw bad("The selected file is not a valid MP4 video.", 400);
    } else if (!(bytes.byteLength >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)) {
      throw bad("The selected file is not a valid WebM video.", 400);
    }
    const ext = rawCt === "video/webm" ? "webm" : "mp4";
    const key = (bizId ? "businesses/" + bizId : "discover/admin") + "/videos/" + crypto.randomUUID() + "." + ext;
    // Store immediately without waiting for Gemini or AI moderation.
    const videoUrl = await b2PutObject(env, key, bytes, rawCt, "/api/videos/");
    const businessName = cleanText(request.headers.get("x-video-business-name") || (biz ? biz.name : ""), 160, "Business name");
    const location = cleanText(request.headers.get("x-video-location") || (biz ? biz.location : ""), 200, "Location");
    const captionRaw = cleanText(request.headers.get("x-video-caption") || (product ? product.name : (businessName || biz && biz.name || "Video post")), 240, "Caption");
    const sourceUrlRaw = String(request.headers.get("x-video-source-url") || "").trim();
    let sourceUrl = "";
    if (sourceUrlRaw) {
      let parsed;
      try { parsed = new URL(sourceUrlRaw); } catch { throw bad("Enter a valid source URL."); }
      if (!["http:","https:"].includes(parsed.protocol)) throw bad("Source URL must use HTTPS or HTTP.");
      sourceUrl = parsed.toString().slice(0,1000);
    }
    const author = cleanText(request.headers.get("x-video-author") || "", 120, "Creator");
    const creatorUrlRaw = String(request.headers.get("x-video-creator-url") || "").trim();
    let creatorUrl = "";
    if (creatorUrlRaw) { let parsed; try { parsed = new URL(creatorUrlRaw); } catch { throw bad("Enter a valid creator channel URL."); } if (!["http:","https:"].includes(parsed.protocol)) throw bad("Creator URL must use HTTP or HTTPS."); creatorUrl = parsed.toString().slice(0,1000); }
    const caption = product ? captionRaw + " · Product: " + product.name : captionRaw;
    const now = Date.now();
    const thumb = biz ? (safeParseImages(biz.images)[0] || biz.logo || "") : "";
    const id = "admin_vid_" + crypto.randomUUID();
    await env.DB.prepare("INSERT INTO discover_videos(id,source_provider,source_title,source_url,caption,category,location,thumbnail_url,video_url,video_url_low,mime_type,width,height,duration_sec,author,license_name,license_url,status,business_name,business_category,business_url,creator_url,procinity_business_id,verification_status,verification_source,owner_user_id,last_verified_at,created_at,updated_at,product_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,"admin_upload",product ? product.name : businessName,sourceUrl,caption,biz ? (biz.category || "Shops") : "Discover",location,thumb,videoUrl,"",rawCt,videoWidth,videoHeight,Math.round(duration),author,"","","active",businessName,biz ? (biz.category || "Shops") : "","",creatorUrl,bizId,"unverified","admin_upload",u.id,0,now,now,productId || "").run();
    return json({ ok:true,video_id:id,video_url:videoUrl },201);
  }
  if (path === "admin/payments" && method === "GET") {
    await ensurePaymentsTable(env);
    const u = await requireUser(env, request);
    if (!u.is_admin) {
      throw bad("Forbidden: Admin access required.", 403);
    }
    const r = await env.DB.prepare(
      "SELECT p.*, u.email, u.name FROM payments p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC"
    ).all();
    return json({ payments: r.results || [] });
  }

  if (path.match(/^admin\/payments\/([^/]+)\/verify$/) && method === "POST") {
    await ensurePaymentsTable(env);
    const u = await requireUser(env, request);
    if (!u.is_admin) {
      throw bad("Forbidden: Admin access required.", 403);
    }
    let matchId = "";
    try {
      matchId = decodeURIComponent(path.match(/^admin\/payments\/([^/]+)\/verify$/)[1]);
    } catch {
      throw bad("Invalid payment ID.");
    }
    const b = await body();
    const action = String(b.action || "").trim().toLowerCase();
    if (action !== "verify" && action !== "reject") {
      throw bad("Invalid action. Specify verify or reject.");
    }

    const pay = await env.DB.prepare("SELECT * FROM payments WHERE id=?").bind(matchId).first();
    if (!pay) throw bad("Payment record not found.", 404);
    if (pay.status !== "pending_verification") {
      throw bad("This payment has already been reviewed.", 409);
    }

    const now = Date.now();
    const newStatus = action === "verify" ? "verified" : "rejected";
    const updatePayStmt = env.DB.prepare(
      "UPDATE payments SET status=?, verified_at=?, verified_by=? WHERE id=? AND status='pending_verification'"
    ).bind(newStatus, now, u.id, matchId);

    const batchRes = newStatus === "verified"
      ? await env.DB.batch([
          updatePayStmt,
          env.DB.prepare("UPDATE users SET is_premium=1 WHERE id=?").bind(pay.user_id),
        ])
      : await env.DB.batch([updatePayStmt]);

    if (!batchRes[0] || !batchRes[0].meta || batchRes[0].meta.changes !== 1) {
      throw bad("This payment has already been reviewed.", 409);
    }

    const updated = await env.DB.prepare("SELECT * FROM payments WHERE id=?").bind(matchId).first();
    return json({ success: true, payment: updated });
  }

  // --- authenticated business registration & management ---
  if (path === "businesses/my" && method === "GET") {
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const r = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle, " +
      "(SELECT COUNT(*) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS review_count, " +
      "(SELECT AVG(br.rating) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS avg_rating " +
      "FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.user_id=? ORDER BY b.created_at DESC"
    ).bind(user.id).all();
    const premium = isPremiumUser(user);
    return json({
      businesses: (r.results || []).map((b) => publicBusiness(b, user)),
      limit: userBizLimit(user),
      is_premium: premium,
    });
  }

  if (path === "businesses" && method === "POST") {
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const b = await body();
    await limit(env, "biz:" + user.id, 30, 3600);
    const premium = isPremiumUser(user);
    const maxBiz = userBizLimit(user);
    const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM businesses WHERE user_id=?").bind(user.id).first();
    if ((cnt && cnt.n) >= maxBiz) {
      if (!premium) {
        throw bad("Free accounts can register 1 business. Registering additional businesses is a Premium-only feature.", 403);
      }
      throw bad(`You can register up to ${maxBiz} businesses per account.`);
    }
    const name = cleanText(b.name, 80, "Business name");
    if (!name) throw bad("Enter a business name.");
    const category = cleanText(b.category, 40, "Category");
    if (!BIZ_CATEGORIES.has(category)) throw bad("Choose a valid business category.");
    const location = cleanText(b.location, 100, "Location");
    if (!location) throw bad("Enter a business location.");
    const coords = parseCoordPair(b.latitude, b.longitude);
    const description = cleanText(b.description, 500, "Description");
    if (!description) throw bad("Enter a business description.");
    const phone = cleanPhone(b.phone);
    const email = cleanOptionalEmail(b.email);
    if (!phone && !email) throw bad("Add a phone number or email address.");

    const id = crypto.randomUUID();
    const bizTextMod = await moderateTextAndLinks(env, {
      title: name,
      text: `${description}\n${location}`,
      userId: user.id,
      targetType: "business_profile",
      targetId: id,
      contextLabel: "Business listing",
      resolveRedirects: true,
    });
    if (!bizTextMod.allowed) {
      throw bad(bizTextMod.reason || "Business listing violates Procinity's adult and nudity content policy.", bizTextMod.httpStatus || 422);
    }

    const rawImages = cleanBusinessImages(b.images);
    let logoUrl = "";
    const galleryUrls = [];
    const newlyUploadedKeys = [];
    try {
      if (b.logo) {
        const rawLogo = String(b.logo).trim();
        if (rawLogo.startsWith("/api/images/")) {
          const k = extractB2Key(rawLogo);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this logo reference.", 403);
          logoUrl = await verifyApprovedImageReference(env, rawLogo, "Logo");
        } else {
          logoUrl = await processImageUpload(env, rawLogo, `businesses/${id}/logo`, "Logo", {
            userId: user.id,
            targetType: "business_logo",
            targetId: id,
          });
          const lk = extractB2Key(logoUrl);
          if (lk) newlyUploadedKeys.push(lk);
        }
      }

      for (const rawImg of rawImages) {
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          galleryUrls.push(await verifyApprovedImageReference(env, rawImg, "Business image"));
        } else {
          const uploaded = await processImageUpload(env, rawImg, `businesses/${id}/gallery`, "Business image", {
            userId: user.id,
            targetType: "business_gallery",
            targetId: id,
          });
          if (uploaded) {
            galleryUrls.push(uploaded);
            const gk = extractB2Key(uploaded);
            if (gk) newlyUploadedKeys.push(gk);
          }
        }
      }

      const now = Date.now();
      await env.DB.prepare(
        "INSERT INTO businesses(id,user_id,name,category,location,latitude,longitude,phone,email,description,logo,images,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(id, user.id, name, category, location, coords.latitude, coords.longitude, phone, email, description, logoUrl, JSON.stringify(galleryUrls), now, now).run();
    } catch (err) {
      for (const k of newlyUploadedKeys) await b2DeleteObject(env, k);
      throw err;
    }
    const fresh = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle, 0 AS review_count, NULL AS avg_rating FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    return json({ business: publicBusiness(fresh, user) }, 201);
  }

  const bizMatch = path.match(/^businesses\/([^/]+)$/);
  if (bizMatch && bizMatch[1] !== "my" && (method === "PATCH" || method === "DELETE")) {
    await ensureBusinessCoordsColumns(env);
    await ensureBusinessReviewsTables(env);
    const id = decodeURIComponent(bizMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(id).first();
    if (!existing) throw bad("Business not found.", 404);
    if (existing.user_id !== user.id) throw bad("You do not have permission to manage this business.", 403);

    if (method === "DELETE") {
      const prodCnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM products WHERE business_id=?").bind(id).first();
      if ((prodCnt && prodCnt.n) > 0) {
        throw bad("This business still has product listings. Delete its products first before deleting the business.", 409);
      }
      await ensureBusinessPostsTable(env);
      await ensureDiscoverVideoBusinessSchema(env);
      await ensureDiscoverVideoAnalyticsTable(env);
      await ensureBusinessLeadsTable(env);
      await ensureBusinessAnalyticsEventsTable(env);
      const oldPosts = await env.DB.prepare("SELECT image FROM business_posts WHERE business_id=?").bind(id).all();
      const oldVideos = await env.DB.prepare("SELECT video_url, thumbnail_url FROM discover_videos WHERE procinity_business_id=? AND owner_user_id=?").bind(id, user.id).all();
      await env.DB.batch([
        env.DB.prepare("DELETE FROM business_review_reports WHERE business_id=?").bind(id),
        env.DB.prepare("DELETE FROM business_reviews WHERE business_id=?").bind(id),
        env.DB.prepare("DELETE FROM business_analytics_events WHERE business_id=?").bind(id),
        env.DB.prepare("DELETE FROM business_posts WHERE business_id=? AND user_id=?").bind(id, user.id),
        env.DB.prepare("DELETE FROM business_leads WHERE business_id=?").bind(id),
        env.DB.prepare("DELETE FROM discover_video_analytics WHERE business_id=?").bind(id),
        env.DB.prepare("DELETE FROM discover_videos WHERE procinity_business_id=? AND owner_user_id=?").bind(id, user.id),
        env.DB.prepare("DELETE FROM businesses WHERE id=? AND user_id=?").bind(id, user.id),
      ]);

      if (existing.logo) {
        const logoKey = extractB2Key(existing.logo);
        if (logoKey) await b2DeleteObject(env, logoKey);
      }
      const oldGallery = safeParseImages(existing.images);
      for (const imgUrl of oldGallery) {
        const k = extractB2Key(imgUrl);
        if (k) await b2DeleteObject(env, k);
      }
      for (const bpRow of (oldPosts.results || [])) {
        if (bpRow.image) {
          const pk = extractB2Key(bpRow.image);
          if (pk) await b2DeleteObject(env, pk);
        }
      }
      for (const vRow of (oldVideos.results || [])) {
        const vk = extractVideoKey(vRow.video_url);
        if (vk) await b2DeleteObject(env, vk);
        const tk = extractB2Key(vRow.thumbnail_url);
        if (tk) await b2DeleteObject(env, tk);
      }

      return json({ ok: true });
    }

    const b = await body();
    const f = {};
    if ("name" in b) {
      f.name = cleanText(b.name, 80, "Business name");
      if (!f.name) throw bad("Business name can't be empty.");
    }
    if ("category" in b) {
      f.category = cleanText(b.category, 40, "Category");
      if (!BIZ_CATEGORIES.has(f.category)) throw bad("Choose a valid business category.");
    }
    if ("location" in b) {
      f.location = cleanText(b.location, 100, "Location");
      if (!f.location) throw bad("Location can't be empty.");
    }
    if ("latitude" in b || "longitude" in b) {
      const nextLat = "latitude" in b ? b.latitude : existing.latitude;
      const nextLng = "longitude" in b ? b.longitude : existing.longitude;
      const coords = parseCoordPair(nextLat, nextLng);
      f.latitude = coords.latitude;
      f.longitude = coords.longitude;
    }
    if ("description" in b) {
      f.description = cleanText(b.description, 500, "Description");
      if (!f.description) throw bad("Description can't be empty.");
    }
    if ("phone" in b) f.phone = cleanPhone(b.phone);
    if ("email" in b) f.email = cleanOptionalEmail(b.email);
    const nextPhone = "phone" in f ? f.phone : existing.phone;
    const nextEmail = "email" in f ? f.email : existing.email;
    if (!nextPhone && !nextEmail) throw bad("Keep at least one phone number or email address.");

    const nextName = "name" in f ? f.name : existing.name;
    const nextDesc = "description" in f ? f.description : existing.description;
    const nextLoc = "location" in f ? f.location : existing.location;
    if ("name" in f || "description" in f || "location" in f) {
      const bizEditMod = await moderateTextAndLinks(env, {
        title: nextName,
        text: `${nextDesc}\n${nextLoc}`,
        userId: user.id,
        targetType: "business_profile",
        targetId: id,
        contextLabel: "Business profile update",
        resolveRedirects: true,
      });
      if (!bizEditMod.allowed) {
        throw bad(bizEditMod.reason || "Business update violates Procinity's adult and nudity content policy.", bizEditMod.httpStatus || 422);
      }
    }

    let oldLogoKeyToDelete = null;
    if ("logo" in b) {
      const rawLogo = b.logo;
      if (!rawLogo) {
        f.logo = "";
        if (existing.logo) oldLogoKeyToDelete = extractB2Key(existing.logo);
      } else if (typeof rawLogo === "string" && rawLogo.startsWith("/api/images/")) {
        const k = extractB2Key(rawLogo);
        if (!k) throw bad("Invalid logo reference.");
        if (!k.startsWith(`businesses/${id}/`) && !k.startsWith(`users/${user.id}/`) && rawLogo.trim() !== existing.logo) {
          throw bad("You do not have permission to use this logo reference.", 403);
        }
        f.logo = await verifyApprovedImageReference(env, rawLogo, "Logo");
        if (existing.logo && existing.logo !== f.logo) {
          oldLogoKeyToDelete = extractB2Key(existing.logo);
        }
      } else {
        const uploadedLogo = await processImageUpload(env, rawLogo, `businesses/${id}/logo`, "Logo", {
          userId: user.id,
          targetType: "business_logo",
          targetId: id,
        });
        f.logo = uploadedLogo;
        if (existing.logo && existing.logo !== uploadedLogo) {
          oldLogoKeyToDelete = extractB2Key(existing.logo);
        }
      }
    }

    const keysToDeleteFromGallery = [];
    if ("images" in b) {
      const rawList = cleanBusinessImages(b.images);
      const oldGallery = safeParseImages(existing.images);
      const oldGallerySet = new Set(oldGallery.map(extractB2Key).filter(Boolean));
      const newUrls = [];
      for (const item of rawList) {
        if (item.startsWith("/api/images/")) {
          const k = extractB2Key(item);
          if (!k) throw bad("Invalid business image reference.");
          if (!k.startsWith(`businesses/${id}/`) && !k.startsWith(`users/${user.id}/`) && !oldGallerySet.has(k)) {
            throw bad("You do not have permission to use this image reference.", 403);
          }
          newUrls.push(await verifyApprovedImageReference(env, item, "Business image"));
        } else {
          const uploaded = await processImageUpload(env, item, `businesses/${id}/gallery`, "Business image", {
            userId: user.id,
            targetType: "business_gallery",
            targetId: id,
          });
          if (uploaded) newUrls.push(uploaded);
        }
      }
      f.images = JSON.stringify(newUrls);

      const newKeySet = new Set(newUrls.map(extractB2Key).filter(Boolean));
      for (const oldUrl of oldGallery) {
        const oldKey = extractB2Key(oldUrl);
        if (oldKey && !newKeySet.has(oldKey)) {
          keysToDeleteFromGallery.push(oldKey);
        }
      }
    }

    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(`UPDATE businesses SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=? AND user_id=?`)
        .bind(...keys.map((k) => f[k]), Date.now(), id, user.id).run();
    }

    if (oldLogoKeyToDelete) {
      await b2DeleteObject(env, oldLogoKeyToDelete);
    }
    for (const k of keysToDeleteFromGallery) {
      await b2DeleteObject(env, k);
    }

    const fresh = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle, " +
      "(SELECT COUNT(*) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS review_count, " +
      "(SELECT AVG(br.rating) FROM business_reviews br WHERE br.business_id=b.id AND br.status='active') AS avg_rating " +
      "FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    return json({ business: publicBusiness(fresh, user) });
  }

  // --- authenticated direct short video upload (MP4/H.264 or WebM, <= 50 MB, <= 60s) ---
  const bizVidUploadMatch = path.match(/^businesses\/([^/]+)\/videos\/upload$/);
  if (bizVidUploadMatch && method === "POST") {
    const bizId = decodeURIComponent(bizVidUploadMatch[1]);
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to upload videos for this business.", 403);
    await limit(env, "biz_vid_up:" + user.id, 30, 3600);

    const rawCt = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (rawCt !== "video/mp4" && rawCt !== "video/webm") {
      throw bad("Upload a browser-compatible MP4 (H.264) or WebM video file.", 400);
    }
    const durHdr = request.headers.get("x-video-duration");
    if (durHdr !== null && durHdr !== "") {
      const durNum = Number(durHdr);
      if (!Number.isFinite(durNum) || durNum <= 0) throw bad("Invalid video duration.", 400);
      if (durNum > VIDEO_MAX_DURATION_SEC) {
        throw bad(`Videos must be ${VIDEO_MAX_DURATION_SEC} seconds or shorter.`, 400);
      }
    }

    const ab = await request.arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (!bytes.byteLength) throw bad("No video file data received.", 400);
    if (bytes.byteLength > VIDEO_MAX_BYTES) {
      throw bad("Videos must be 50 MB or smaller.", 413);
    }

    if (rawCt === "video/mp4") {
      const hasFtyp = bytes.byteLength >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
      if (!hasFtyp) throw bad("The selected file is not a valid MP4 video.", 400);
    } else {
      const hasEbml = bytes.byteLength >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
      if (!hasEbml) throw bad("The selected file is not a valid WebM video.", 400);
    }

    const ext = rawCt === "video/webm" ? "webm" : "mp4";
    const key = `businesses/${bizId}/videos/${crypto.randomUUID()}.${ext}`;
    // Store immediately without waiting for Gemini or AI moderation.
    const url = await b2PutObject(env, key, bytes, rawCt, "/api/videos/");
    return json({ ok: true, url, key: extractVideoKey(url), mime_type: rawCt, size_bytes: bytes.byteLength }, 201);
  }

  // --- authenticated business videos, video analytics (Premium), and leads & conversions (Premium) ---
  const bizVideosMatch = path.match(/^businesses\/([^/]+)\/videos$/);
  if (bizVideosMatch && (method === "GET" || method === "POST")) {
    await ensureDiscoverVideoBusinessSchema(env);
    const bizId = decodeURIComponent(bizVideosMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage videos for this business.", 403);

    if (method === "GET") {
      const r = await env.DB.prepare(
        "SELECT id, source_provider, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, duration_sec, author, status, business_name, business_category, procinity_business_id, verification_status, created_at, updated_at " +
        "FROM discover_videos WHERE procinity_business_id=? AND status<>'moderation_blocked' ORDER BY created_at DESC"
      ).bind(bizId).all();
      return json({ ok: true, videos: r.results || [] });
    }

    await limit(env, "biz_vid:" + user.id, 40, 3600);
    const b = await body();
    if (b.confirm_authorization === false || b.authorized === false) {
      throw bad("You must confirm authorization to publish commercial showcase videos for this business.", 400);
    }
    const caption = cleanText(b.caption, 240, "Caption");
    if (!caption || caption.length < 3) throw bad("Enter a descriptive video caption (at least 3 characters).");
    const videoUrl = cleanVideoSourceUrl(b.video_url, bizId);
    const rawDur = b.duration_sec != null && b.duration_sec !== "" ? Number(b.duration_sec) : 15;
    if (!Number.isFinite(rawDur) || rawDur <= 0) throw bad("Enter a valid video duration in seconds.");
    if (rawDur > VIDEO_MAX_DURATION_SEC) {
      throw bad(`Business videos must be ${VIDEO_MAX_DURATION_SEC} seconds or shorter.`, 400);
    }
    const durationSec = Math.max(1, Math.round(rawDur));

    const rawW = Number(b.width);
    const rawH = Number(b.height);
    const width = Number.isFinite(rawW) && rawW > 0 ? Math.round(rawW) : 720;
    const height = Number.isFinite(rawH) && rawH > 0 ? Math.round(rawH) : 1280;
    if (rawW > 0 && rawH > 0 && Math.min(rawW, rawH) < 720) {
      throw bad("Video resolution is below the 720p HD commercial standard. Please provide sharp, high-definition footage.", 400);
    }

    let thumbUrl = "";
    if (b.thumbnail_url) {
      const rawThumb = String(b.thumbnail_url).trim();
      if (rawThumb.startsWith("data:image/")) {
        thumbUrl = await processImageUpload(env, rawThumb, `businesses/${bizId}/videos/thumb`, "Video thumbnail", {
          userId: user.id,
          targetType: "video_thumbnail",
          targetId: bizId,
        });
      } else {
        thumbUrl = cleanVideoThumbUrl(rawThumb);
        if (thumbUrl.startsWith("/api/images/")) {
          thumbUrl = await verifyApprovedImageReference(env, thumbUrl, "Video thumbnail");
        } else if (thumbUrl.startsWith("https://")) {
          const extThumbMod = await moderateExternalImageUrl(env, thumbUrl, { targetType: "video_thumbnail", targetId: bizId });
          if (!extThumbMod.allowed) {
            throw bad(extThumbMod.reason || "Video thumbnail failed content safety verification.", extThumbMod.failClosed ? 503 : 422);
          }
        }
      }
    } else {
      const bizImgs = safeParseImages(biz.images);
      thumbUrl = bizImgs[0] || biz.logo || "";
    }
    const category = cleanText(b.category || biz.category || "Shops", 40, "Category") || "Shops";
    const location = cleanText(b.location || biz.location || "", 100, "Location");
    const vidTextMod = await moderateTextAndLinks(env, {
      text: `${caption}\n${location}`,
      urls: [videoUrl.startsWith("https://") ? videoUrl : "", thumbUrl.startsWith("https://") ? thumbUrl : ""].filter(Boolean),
      userId: user.id,
      targetType: "discover_video",
      targetId: bizId,
      contextLabel: "Business showcase video metadata",
      resolveRedirects: true,
    });
    if (!vidTextMod.allowed) {
      throw bad(vidTextMod.reason || "Video caption or link violates Procinity's adult and nudity content policy.", vidTextMod.httpStatus || 422);
    }
    const mimeType = /\.webm(\?|$)/i.test(videoUrl) ? "video/webm" : "video/mp4";
    const id = "biz_vid_" + crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO discover_videos(id, source_provider, source_title, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec, author, license_name, license_url, status, business_name, business_category, business_url, procinity_business_id, verification_status, verification_source, owner_user_id, last_verified_at, created_at, updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      id,
      "procinity_business",
      caption.slice(0, 80),
      videoUrl,
      caption,
      category,
      location,
      thumbUrl,
      videoUrl,
      videoUrl,
      mimeType,
      width,
      height,
      durationSec,
      biz.name || "Procinity Business",
      "Business Video",
      videoUrl,
      "active",
      biz.name || "",
      biz.category || "",
      `/?biz=${encodeURIComponent(bizId)}`,
      bizId,
      "verified",
      "owner_uploaded",
      user.id,
      now,
      now,
      now
    ).run();

    const created = await env.DB.prepare(
      "SELECT id, source_provider, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, duration_sec, author, status, business_name, business_category, procinity_business_id, verification_status, created_at, updated_at FROM discover_videos WHERE id=?"
    ).bind(id).first();
    return json({ ok: true, video: created }, 201);
  }

  const bizVideoItemMatch = path.match(/^businesses\/([^/]+)\/videos\/([^/]+)$/);
  if (bizVideoItemMatch && (method === "PATCH" || method === "DELETE")) {
    await ensureDiscoverVideoBusinessSchema(env);
    const bizId = decodeURIComponent(bizVideoItemMatch[1]);
    const videoId = decodeURIComponent(bizVideoItemMatch[2]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage videos for this business.", 403);

    const existing = await env.DB.prepare(
      "SELECT * FROM discover_videos WHERE id=? AND procinity_business_id=?"
    ).bind(videoId, bizId).first();
    if (!existing) throw bad("Video not found.", 404);

    if (method === "DELETE") {
      await ensureDiscoverVideoAnalyticsTable(env);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM discover_video_analytics WHERE video_id=? AND business_id=?").bind(videoId, bizId),
        env.DB.prepare("DELETE FROM discover_videos WHERE id=? AND procinity_business_id=?").bind(videoId, bizId),
      ]);
      const vk = extractVideoKey(existing.video_url);
      if (vk && vk.startsWith(`businesses/${bizId}/`)) await b2DeleteObject(env, vk);
      const tk = extractB2Key(existing.thumbnail_url);
      if (tk && tk.startsWith(`businesses/${bizId}/`)) await b2DeleteObject(env, tk);
      return json({ ok: true });
    }

    const b = await body();
    const f = {};
    if ("caption" in b) {
      f.caption = cleanText(b.caption, 240, "Caption");
      if (!f.caption) throw bad("Caption cannot be empty.");
    }
    if ("video_url" in b) {
      f.video_url = cleanVideoSourceUrl(b.video_url, bizId);
      f.video_url_low = f.video_url;
      f.source_url = f.video_url;
      f.mime_type = /\.webm(\?|$)/i.test(f.video_url) ? "video/webm" : "video/mp4";
    }
    if ("thumbnail_url" in b) {
      const rawThumb = String(b.thumbnail_url || "").trim();
      if (!rawThumb) {
        f.thumbnail_url = "";
      } else if (rawThumb.startsWith("data:image/")) {
        f.thumbnail_url = await processImageUpload(env, rawThumb, `businesses/${bizId}/videos/thumb`, "Video thumbnail", {
          userId: user.id,
          targetType: "video_thumbnail",
          targetId: videoId,
        });
      } else {
        f.thumbnail_url = cleanVideoThumbUrl(rawThumb);
        if (f.thumbnail_url.startsWith("/api/images/")) {
          f.thumbnail_url = await verifyApprovedImageReference(env, f.thumbnail_url, "Video thumbnail");
        } else if (f.thumbnail_url.startsWith("https://")) {
          const extThumbMod = await moderateExternalImageUrl(env, f.thumbnail_url, { targetType: "video_thumbnail", targetId: videoId });
          if (!extThumbMod.allowed) {
            throw bad(extThumbMod.reason || "Video thumbnail failed content safety verification.", extThumbMod.failClosed ? 503 : 422);
          }
        }
      }
    }
    if ("category" in b) f.category = cleanText(b.category, 40, "Category") || "Shops";
    if ("location" in b) f.location = cleanText(b.location, 100, "Location");
    if ("caption" in f || "location" in f || "video_url" in f || "thumbnail_url" in f) {
      const vUrlCheck = ("video_url" in f ? f.video_url : existing.video_url) || "";
      const tUrlCheck = ("thumbnail_url" in f ? f.thumbnail_url : existing.thumbnail_url) || "";
      const vidEditMod = await moderateTextAndLinks(env, {
        text: `${"caption" in f ? f.caption : existing.caption}\n${"location" in f ? f.location : existing.location}`,
        urls: [vUrlCheck.startsWith("https://") ? vUrlCheck : "", tUrlCheck.startsWith("https://") ? tUrlCheck : ""].filter(Boolean),
        userId: user.id,
        targetType: "discover_video",
        targetId: videoId,
        contextLabel: "Business showcase video update",
        resolveRedirects: true,
      });
      if (!vidEditMod.allowed) {
        throw bad(vidEditMod.reason || "Video update violates Procinity's adult and nudity content policy.", vidEditMod.httpStatus || 422);
      }
    }
    if ("duration_sec" in b) {
      const rawDur = Number(b.duration_sec);
      if (!Number.isFinite(rawDur) || rawDur <= 0) throw bad("Enter a valid video duration in seconds.");
      if (rawDur > VIDEO_MAX_DURATION_SEC) {
        throw bad(`Business videos must be ${VIDEO_MAX_DURATION_SEC} seconds or shorter.`, 400);
      }
      f.duration_sec = Math.max(1, Math.round(rawDur));
    }
    if ("width" in b || "height" in b) {
      const rw = Number(b.width), rh = Number(b.height);
      if (rw > 0 && rh > 0) {
        if (Math.min(rw, rh) < 720) {
          throw bad("Video resolution is below the 720p HD commercial standard.", 400);
        }
        f.width = Math.round(rw);
        f.height = Math.round(rh);
      }
    }
    if ("status" in b) {
      if (existing.status === "moderation_blocked") {
        throw bad("This video was removed for violating Procinity's content safety policy and cannot be re-enabled.", 403);
      }
      const st = String(b.status || "").trim().toLowerCase();
      if (st !== "active" && st !== "paused") throw bad("Invalid video status.");
      f.status = st;
    }

    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(
        `UPDATE discover_videos SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=? AND procinity_business_id=?`
      ).bind(...keys.map((k) => f[k]), Date.now(), videoId, bizId).run();
    }
    const fresh = await env.DB.prepare(
      "SELECT id, source_provider, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, duration_sec, author, status, business_name, business_category, procinity_business_id, verification_status, created_at, updated_at FROM discover_videos WHERE id=?"
    ).bind(videoId).first();
    return json({ ok: true, video: fresh });
  }

  const bizOverviewMatch = path.match(/^businesses\/([^/]+)\/analytics-overview$/);
  if (bizOverviewMatch && method === "GET") {
    await ensureDiscoverVideoBusinessSchema(env);
    await ensureDiscoverVideoAnalyticsTable(env);
    await ensureBusinessLeadsTable(env);
    await ensureBusinessAnalyticsEventsTable(env);
    await ensureBusinessReviewsTables(env);
    await ensureBusinessTransactionsTable(env);
    await ensureBusinessPostsTable(env);
    await ensureSavedAndBlockedTables(env);
    await ensureConversationsTables(env);
    const bizId = decodeURIComponent(bizOverviewMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to view analytics for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Analytics is a Procinity Premium feature." }, 403);
    }
    await limit(env, "biz_ana_ov:" + user.id, 120, 600);

    const rawDays = String(url.searchParams.get("days") || "all").trim().toLowerCase();
    const timeframe = rawDays === "7" ? "7" : rawDays === "30" ? "30" : "all";
    const now = Date.now();
    const windowMs = timeframe === "7" ? (7 * 86400 * 1000) : (timeframe === "30" ? (30 * 86400 * 1000) : 0);
    const cutoff = windowMs ? (now - windowMs) : 0;
    const prevCutoff = windowMs ? (cutoff - windowMs) : 0;

    const mkDelta = (curr, prev, hasPrior) => {
      if (!windowMs || !hasPrior) return null;
      const c = Number(curr || 0);
      const p = Number(prev || 0);
      const delta = Math.round((c - p) * 10) / 10;
      const pct = p > 0 ? Math.round(((c - p) / p) * 1000) / 10 : null;
      return { previous: p, delta, pct };
    };

    // 1. Visibility & Audience: business_analytics_events (profile_visit)
    const evAggSql =
      "SELECT event_type, source, COUNT(*) AS cnt, COUNT(DISTINCT viewer_key) AS uniq " +
      "FROM business_analytics_events WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "") + " GROUP BY event_type, source";
    const evRes = await (cutoff ? env.DB.prepare(evAggSql).bind(bizId, cutoff) : env.DB.prepare(evAggSql).bind(bizId)).all();
    const uniqVisSql =
      "SELECT " +
      "COUNT(DISTINCT CASE WHEN event_type='profile_visit' THEN viewer_key END) AS uniq_visitors, " +
      "COUNT(DISTINCT CASE WHEN event_type IN ('whatsapp_click','phone_click','email_click','website_click','procinity_message') THEN viewer_key END) AS uniq_contactors " +
      "FROM business_analytics_events WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "");
    const uniqVisRow = await (cutoff ? env.DB.prepare(uniqVisSql).bind(bizId, cutoff) : env.DB.prepare(uniqVisSql).bind(bizId)).first();

    const evCounts = {
      profile_visit: 0,
      whatsapp_click: 0,
      phone_click: 0,
      email_click: 0,
      website_click: 0,
      procinity_message: 0,
      inquiry: 0,
      search_appearance: 0,
      direct_search: 0,
    };
    const srcBreakdown = new Map();
    const ensureSrc = (raw) => {
      const s = String(raw || "profile").trim().toLowerCase() || "profile";
      if (!srcBreakdown.has(s)) {
        srcBreakdown.set(s, { source: s, profile_visits: 0, contact_clicks: 0, inquiry_events: 0, leads_count: 0, total_actions: 0 });
      }
      return srcBreakdown.get(s);
    };
    for (const r of (evRes.results || [])) {
      const c = Number(r.cnt || 0);
      const et = String(r.event_type || "");
      if (et in evCounts) evCounts[et] += c;
      const sb = ensureSrc(r.source);
      if (et === "profile_visit") sb.profile_visits += c;
      else if (et === "inquiry") sb.inquiry_events += c;
      else if (et in evCounts) sb.contact_clicks += c;
      sb.total_actions += c;
    }

    let prevEvRow = null;
    let hasPriorEv = false;
    if (windowMs) {
      const prevEvRes = await env.DB.prepare(
        "SELECT " +
        "SUM(CASE WHEN event_type='profile_visit' THEN 1 ELSE 0 END) AS pv, " +
        "COUNT(DISTINCT CASE WHEN event_type='profile_visit' THEN viewer_key END) AS uv, " +
        "SUM(CASE WHEN event_type IN ('whatsapp_click','phone_click','email_click','website_click','procinity_message') THEN 1 ELSE 0 END) AS cc, " +
        "COUNT(DISTINCT CASE WHEN event_type IN ('whatsapp_click','phone_click','email_click','website_click','procinity_message') THEN viewer_key END) AS uc, " +
        "COUNT(*) AS total_rows " +
        "FROM business_analytics_events WHERE business_id=? AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      prevEvRow = prevEvRes || null;
      hasPriorEv = Number(prevEvRow?.total_rows || 0) > 0;
    }

    // Followers (user_follows)
    const bizFollowKey = "biz_" + bizId;
    let followersTotal = 0;
    let followersNew = 0;
    let followersPrev = 0;
    let hasPriorFollows = false;
    try {
      const folTotalRow = await env.DB.prepare(
        "SELECT COUNT(DISTINCT user_id) AS c FROM user_follows WHERE (target_type='business' AND target_id=?) OR target_key=?"
      ).bind(bizId, bizFollowKey).first();
      followersTotal = Number(folTotalRow?.c || 0);
      if (windowMs) {
        const folNewRow = await env.DB.prepare(
          "SELECT COUNT(DISTINCT user_id) AS c FROM user_follows WHERE ((target_type='business' AND target_id=?) OR target_key=?) AND created_at>=?"
        ).bind(bizId, bizFollowKey, cutoff).first();
        followersNew = Number(folNewRow?.c || 0);
        const folPrevRow = await env.DB.prepare(
          "SELECT COUNT(DISTINCT user_id) AS c FROM user_follows WHERE ((target_type='business' AND target_id=?) OR target_key=?) AND created_at>=? AND created_at<?"
        ).bind(bizId, bizFollowKey, prevCutoff, cutoff).first();
        followersPrev = Number(folPrevRow?.c || 0);
        hasPriorFollows = followersPrev > 0;
      } else {
        followersNew = followersTotal;
      }
    } catch {}

    // Saves / bookmarks (saved_items)
    let savesTotal = 0;
    let savesNew = 0;
    let savesPrev = 0;
    let hasPriorSaves = false;
    try {
      const savTotalRow = await env.DB.prepare(
        "SELECT COUNT(DISTINCT user_id) AS c FROM saved_items WHERE item_type='business' AND (item_id=? OR item_key IN (?, ?))"
      ).bind(bizId, bizFollowKey, bizId).first();
      savesTotal = Number(savTotalRow?.c || 0);
      if (windowMs) {
        const savNewRow = await env.DB.prepare(
          "SELECT COUNT(DISTINCT user_id) AS c FROM saved_items WHERE item_type='business' AND (item_id=? OR item_key IN (?, ?)) AND created_at>=?"
        ).bind(bizId, bizFollowKey, bizId, cutoff).first();
        savesNew = Number(savNewRow?.c || 0);
        const savPrevRow = await env.DB.prepare(
          "SELECT COUNT(DISTINCT user_id) AS c FROM saved_items WHERE item_type='business' AND (item_id=? OR item_key IN (?, ?)) AND created_at>=? AND created_at<?"
        ).bind(bizId, bizFollowKey, bizId, prevCutoff, cutoff).first();
        savesPrev = Number(savPrevRow?.c || 0);
        hasPriorSaves = savesPrev > 0;
      } else {
        savesNew = savesTotal;
      }
    } catch {}

    // 2. Content & Video Performance (discover_videos, discover_video_analytics, business_posts)
    const vidsRes = await env.DB.prepare(
      "SELECT id, caption, thumbnail_url, status, duration_sec, created_at FROM discover_videos WHERE procinity_business_id=? ORDER BY created_at DESC"
    ).bind(bizId).all();
    const vids = vidsRes.results || [];
    const vaAggSql =
      "SELECT COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=?" + (cutoff ? " AND updated_at>=?" : "");
    const vaAggRow = await (cutoff ? env.DB.prepare(vaAggSql).bind(bizId, cutoff) : env.DB.prepare(vaAggSql).bind(bizId)).first();
    const vaPerSql =
      "SELECT video_id, COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=?" + (cutoff ? " AND updated_at>=?" : "") + " GROUP BY video_id";
    const vaPerRes = await (cutoff ? env.DB.prepare(vaPerSql).bind(bizId, cutoff) : env.DB.prepare(vaPerSql).bind(bizId)).all();
    const vaPerMap = new Map((vaPerRes.results || []).map((r) => [r.video_id, r]));

    let prevVaRow = null;
    let hasPriorVa = false;
    if (windowMs) {
      prevVaRow = await env.DB.prepare(
        "SELECT COALESCE(SUM(qualified_view),0) AS qv, COUNT(DISTINCT viewer_key) AS uv, COALESCE(SUM(watch_duration_sec),0) AS ws, COALESCE(SUM(liked),0) AS lk, COALESCE(SUM(commented),0) AS cm, COALESCE(SUM(profile_visit),0) AS pv, COUNT(*) AS total_rows " +
        "FROM discover_video_analytics WHERE business_id=? AND updated_at>=? AND updated_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      hasPriorVa = Number(prevVaRow?.total_rows || 0) > 0;
    }

    const postsRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total_posts, SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END) AS new_posts FROM business_posts WHERE business_id=?"
    ).bind(cutoff || 0, bizId).first();
    let prevPosts = 0;
    let hasPriorPosts = false;
    if (windowMs) {
      const prevPostRow = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM business_posts WHERE business_id=? AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      prevPosts = Number(prevPostRow?.c || 0);
      hasPriorPosts = prevPosts > 0;
    }

    const qViews = Number(vaAggRow?.qualified_views || 0);
    const totalWatch = Math.round(Number(vaAggRow?.total_watch_sec || 0) * 10) / 10;
    const avgWatch = qViews > 0 ? Math.round((totalWatch / qViews) * 10) / 10 : 0;
    const videoLikes = Number(vaAggRow?.likes || 0);
    const videoComments = Number(vaAggRow?.comments || 0);
    const videoBreakdown = vids.map((v) => {
      const m = vaPerMap.get(v.id) || {};
      const vq = Number(m.qualified_views || 0);
      const vw = Math.round(Number(m.total_watch_sec || 0) * 10) / 10;
      return {
        id: v.id,
        caption: v.caption || "",
        thumbnail_url: v.thumbnail_url || "",
        status: v.status || "active",
        duration_sec: Number(v.duration_sec || 0),
        qualified_views: vq,
        unique_viewers: Number(m.unique_viewers || 0),
        total_watch_sec: vw,
        avg_watch_sec: vq > 0 ? Math.round((vw / vq) * 10) / 10 : 0,
        likes: Number(m.likes || 0),
        comments: Number(m.comments || 0),
        profile_visits: Number(m.profile_visits || 0),
        created_at: v.created_at,
      };
    }).sort((a, b) => (b.qualified_views - a.qualified_views) || (b.total_watch_sec - a.total_watch_sec) || (b.likes - a.likes) || (b.created_at - a.created_at));

    // 3. Products & Shopping Catalog
    const prodRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) AS pub, SUM(CASE WHEN published=0 THEN 1 ELSE 0 END) AS draft, SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END) AS new_cnt FROM products WHERE business_id=?"
    ).bind(cutoff || 0, bizId).first();
    let prevNewProds = 0;
    let hasPriorProds = false;
    if (windowMs) {
      const ppr = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM products WHERE business_id=? AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      prevNewProds = Number(ppr?.c || 0);
      hasPriorProds = prevNewProds > 0;
    }

    // 4. Leads CRM (business_leads) & Business Direct Conversations (conversations + direct_messages)
    const leadsSql =
      "SELECT id, source, status, notes, created_at, updated_at FROM business_leads WHERE business_id=?" +
      (cutoff ? " AND created_at>=?" : "");
    const leadsRes = await (cutoff ? env.DB.prepare(leadsSql).bind(bizId, cutoff) : env.DB.prepare(leadsSql).bind(bizId)).all();
    const leads = leadsRes.results || [];
    let leadsNew = 0, leadsContacted = 0, leadsInterested = 0, leadsConverted = 0, leadsClosed = 0, leadsWithNotes = 0;
    for (const l of leads) {
      if (l.status === "New") leadsNew++;
      else if (l.status === "Contacted") leadsContacted++;
      else if (l.status === "Interested") leadsInterested++;
      else if (l.status === "Converted") leadsConverted++;
      else if (l.status === "Closed") leadsClosed++;
      if (String(l.notes || "").trim()) leadsWithNotes++;
      const sb = ensureSrc(l.source || "manual");
      sb.leads_count += 1;
      sb.total_actions += 1;
    }
    let prevLeadsRow = null;
    let hasPriorLeads = false;
    if (windowMs) {
      prevLeadsRow = await env.DB.prepare(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN status='Converted' THEN 1 ELSE 0 END) AS conv FROM business_leads WHERE business_id=? AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      hasPriorLeads = Number(prevLeadsRow?.total || 0) > 0;
    }

    const convoSummary = await env.DB.prepare(
      "SELECT COUNT(*) AS total_convos, SUM(CASE WHEN last_message_at>=? THEN 1 ELSE 0 END) AS active_convos FROM conversations WHERE business_id=?"
    ).bind(cutoff || 0, bizId).first();
    const dmSummary = await env.DB.prepare(
      "SELECT " +
      "SUM(CASE WHEN dm.recipient_id=? AND dm.created_at>=? THEN 1 ELSE 0 END) AS cust_msgs, " +
      "SUM(CASE WHEN dm.sender_id=? AND dm.created_at>=? THEN 1 ELSE 0 END) AS owner_replies, " +
      "SUM(CASE WHEN dm.recipient_id=? AND dm.read_at IS NULL THEN 1 ELSE 0 END) AS unread_msgs " +
      "FROM direct_messages dm INNER JOIN conversations c ON c.id=dm.conversation_id WHERE c.business_id=?"
    ).bind(biz.user_id, cutoff || 0, biz.user_id, cutoff || 0, biz.user_id, bizId).first();
    let prevCustMsgs = 0;
    let hasPriorDms = false;
    if (windowMs) {
      const prevDmRow = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM direct_messages dm INNER JOIN conversations c ON c.id=dm.conversation_id WHERE c.business_id=? AND dm.recipient_id=? AND dm.created_at>=? AND dm.created_at<?"
      ).bind(bizId, biz.user_id, prevCutoff, cutoff).first();
      prevCustMsgs = Number(prevDmRow?.c || 0);
      hasPriorDms = prevCustMsgs > 0;
    }

    // 5. Bookings & Procinity Transactions (business_transactions)
    const txSql =
      "SELECT id, buyer_user_id, delivery_mode, item_type, quantity, total_amount, currency, payment_method, payment_status, order_status, created_at " +
      "FROM business_transactions WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "");
    const txRes = await (cutoff ? env.DB.prepare(txSql).bind(bizId, cutoff) : env.DB.prepare(txSql).bind(bizId)).all();
    const txs = txRes.results || [];
    let ordersPaid = 0, ordersPending = 0, ordersProcessing = 0, ordersCompleted = 0, ordersCancelled = 0, ordersRefunded = 0, ordersFailed = 0;
    let bookingsTotal = 0, verifiedBookings = 0, productOrdersTotal = 0, productOrdersVerified = 0, productUnitsSold = 0, confirmedUnitsTotal = 0;
    const allBuyers = new Set();
    const payingBuyers = new Set();
    const confirmedRevByCur = new Map();
    const pendingValByCur = new Map();
    const refundedValByCur = new Map();
    const prodRevByCur = new Map();
    const payMethods = new Map();
    const delModes = new Map();

    const addCur = (map, cur, amt, qty = 0) => {
      const c = String(cur || "USD").toUpperCase();
      if (!map.has(c)) map.set(c, { currency: c, amount: 0, count: 0, units: 0 });
      const entry = map.get(c);
      entry.amount = Math.round((entry.amount + (Number(amt) || 0)) * 100) / 100;
      entry.count += 1;
      entry.units += Number(qty) || 0;
    };

    for (const t of txs) {
      const ps = String(t.payment_status || "pending").toLowerCase();
      const os = String(t.order_status || "pending").toLowerCase();
      const itType = String(t.item_type || "product").toLowerCase();
      const isBooking = itType === "booking" || itType === "service";
      const isVerified = ps === "paid" || os === "completed";
      const qty = Math.max(1, Number(t.quantity) || 1);
      const amt = Number(t.total_amount) || 0;
      const cur = String(t.currency || "USD").toUpperCase();

      if (t.buyer_user_id) allBuyers.add(t.buyer_user_id);
      if (isVerified && t.buyer_user_id) payingBuyers.add(t.buyer_user_id);

      if (ps === "paid") ordersPaid++;
      if (ps === "pending" && os !== "cancelled" && os !== "refunded") ordersPending++;
      if (os === "processing") ordersProcessing++;
      if (os === "completed") ordersCompleted++;
      if (os === "cancelled" || ps === "cancelled") ordersCancelled++;
      if (os === "refunded" || ps === "refunded") ordersRefunded++;
      if (ps === "failed") ordersFailed++;

      if (isBooking) {
        bookingsTotal++;
        if (isVerified) verifiedBookings++;
      } else {
        productOrdersTotal++;
        if (isVerified) {
          productOrdersVerified++;
          productUnitsSold += qty;
        }
        if (ps === "paid" && os !== "refunded") {
          addCur(prodRevByCur, cur, amt, qty);
        }
      }

      if (isVerified) confirmedUnitsTotal += qty;
      if (ps === "paid" && os !== "refunded") addCur(confirmedRevByCur, cur, amt, qty);
      if (ps === "pending" && os !== "cancelled" && os !== "refunded") addCur(pendingValByCur, cur, amt, qty);
      if (ps === "refunded" || os === "refunded") addCur(refundedValByCur, cur, amt, qty);

      const pm = String(t.payment_method || "other").toLowerCase();
      payMethods.set(pm, (payMethods.get(pm) || 0) + 1);
      const dm = String(t.delivery_mode || "Delivery");
      delModes.set(dm, (delModes.get(dm) || 0) + 1);
    }

    let prevTxRow = null;
    let hasPriorTx = false;
    if (windowMs) {
      prevTxRow = await env.DB.prepare(
        "SELECT COUNT(*) AS total, " +
        "SUM(CASE WHEN payment_status='paid' THEN 1 ELSE 0 END) AS paid, " +
        "SUM(CASE WHEN order_status='completed' THEN 1 ELSE 0 END) AS comp, " +
        "SUM(CASE WHEN item_type IN ('booking','service') AND (payment_status='paid' OR order_status='completed') THEN 1 ELSE 0 END) AS vbook, " +
        "SUM(CASE WHEN item_type NOT IN ('booking','service') THEN 1 ELSE 0 END) AS ptotal, " +
        "SUM(CASE WHEN item_type NOT IN ('booking','service') AND (payment_status='paid' OR order_status='completed') THEN 1 ELSE 0 END) AS vpord " +
        "FROM business_transactions WHERE business_id=? AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      hasPriorTx = Number(prevTxRow?.total || 0) > 0;
    }

    // 6. Customer Reviews & Moderation Reports
    const allRevRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total, AVG(rating) AS avg_rating FROM business_reviews WHERE business_id=? AND status='active'"
    ).bind(bizId).first();
    const revSql =
      "SELECT rating, verified_purchase, owner_reply FROM business_reviews WHERE business_id=? AND status='active'" +
      (cutoff ? " AND created_at>=?" : "");
    const revRes = await (cutoff ? env.DB.prepare(revSql).bind(bizId, cutoff) : env.DB.prepare(revSql).bind(bizId)).all();
    const revRows = revRes.results || [];
    const revBreakdown = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
    let revSum = 0, revVerified = 0, revReplied = 0;
    for (const rr of revRows) {
      const rNum = Math.max(1, Math.min(5, Math.round(Number(rr.rating) || 0)));
      revSum += rNum;
      revBreakdown[String(rNum)] += 1;
      if (rr.verified_purchase) revVerified++;
      if (String(rr.owner_reply || "").trim()) revReplied++;
    }
    const repSql = "SELECT COUNT(*) AS c FROM business_review_reports WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "");
    const repRow = await (cutoff ? env.DB.prepare(repSql).bind(bizId, cutoff) : env.DB.prepare(repSql).bind(bizId)).first();
    let prevRevCount = 0;
    let hasPriorRev = false;
    if (windowMs) {
      const prr = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM business_reviews WHERE business_id=? AND status='active' AND created_at>=? AND created_at<?"
      ).bind(bizId, prevCutoff, cutoff).first();
      prevRevCount = Number(prr?.c || 0);
      hasPriorRev = prevRevCount > 0;
    }

    const profileVisits = evCounts.profile_visit;
    const uniqueProfileVisitors = Number(uniqVisRow?.uniq_visitors || 0);
    const totalContactClicks =
      evCounts.whatsapp_click +
      evCounts.phone_click +
      evCounts.email_click +
      evCounts.website_click +
      evCounts.procinity_message;
    const uniqueContactors = Number(uniqVisRow?.uniq_contactors || 0);
    const leadsTotal = leads.length;

    return json({
      ok: true,
      timeframe,
      window: {
        start_at: cutoff || null,
        end_at: now,
        prev_start_at: prevCutoff || null,
        prev_end_at: cutoff || null,
      },
      visibility: {
        profile_visits: profileVisits,
        unique_profile_visitors: uniqueProfileVisitors,
        followers_total: followersTotal,
        followers_new: followersNew,
        saves_total: savesTotal,
        saves_new: savesNew,
        search_appearances: (evCounts.search_appearance || 0) + (srcBreakdown.get("search")?.total_actions || 0),
        direct_searches: (evCounts.direct_search || 0) + (srcBreakdown.get("direct")?.total_actions || 0),
        comparisons: windowMs ? {
          profile_visits: mkDelta(profileVisits, prevEvRow?.pv, hasPriorEv),
          unique_profile_visitors: mkDelta(uniqueProfileVisitors, prevEvRow?.uv, hasPriorEv),
          followers_new: mkDelta(followersNew, followersPrev, hasPriorFollows),
          saves_new: mkDelta(savesNew, savesPrev, hasPriorSaves),
        } : null,
      },
      content_videos: {
        videos_total: vids.length,
        videos_active: vids.filter((v) => v.status === "active").length,
        videos_paused: vids.filter((v) => v.status !== "active").length,
        qualified_video_views: qViews,
        unique_video_viewers: Number(vaAggRow?.unique_viewers || 0),
        total_watch_sec: totalWatch,
        avg_watch_sec: avgWatch,
        video_likes: videoLikes,
        video_comments: videoComments,
        video_engagement_actions: videoLikes + videoComments,
        video_profile_visits: Number(vaAggRow?.profile_visits || 0),
        posts_total: Number(postsRow?.total_posts || 0),
        posts_new: Number(postsRow?.new_posts || 0),
        videos: videoBreakdown,
        comparisons: windowMs ? {
          qualified_video_views: mkDelta(qViews, prevVaRow?.qv, hasPriorVa),
          unique_video_viewers: mkDelta(Number(vaAggRow?.unique_viewers || 0), prevVaRow?.uv, hasPriorVa),
          total_watch_sec: mkDelta(totalWatch, prevVaRow?.ws, hasPriorVa),
          video_likes: mkDelta(videoLikes, prevVaRow?.lk, hasPriorVa),
          video_comments: mkDelta(videoComments, prevVaRow?.cm, hasPriorVa),
          video_profile_visits: mkDelta(Number(vaAggRow?.profile_visits || 0), prevVaRow?.pv, hasPriorVa),
          posts_new: mkDelta(Number(postsRow?.new_posts || 0), prevPosts, hasPriorPosts),
        } : null,
      },
      products_shopping: {
        products_total: Number(prodRow?.total || 0),
        products_published: Number(prodRow?.pub || 0),
        products_draft: Number(prodRow?.draft || 0),
        products_new: Number(prodRow?.new_cnt || 0),
        product_orders_total: productOrdersTotal,
        product_orders_paid_or_completed: productOrdersVerified,
        product_units_sold_confirmed: productUnitsSold,
        product_revenue_by_currency: [...prodRevByCur.values()].sort((a, b) => b.amount - a.amount),
        comparisons: windowMs ? {
          products_new: mkDelta(Number(prodRow?.new_cnt || 0), prevNewProds, hasPriorProds),
          product_orders_total: mkDelta(productOrdersTotal, prevTxRow?.ptotal, hasPriorTx),
          product_orders_paid_or_completed: mkDelta(productOrdersVerified, prevTxRow?.vpord, hasPriorTx),
        } : null,
      },
      contact_leads: {
        total_contact_clicks: totalContactClicks,
        unique_contactors: uniqueContactors,
        whatsapp_clicks: evCounts.whatsapp_click,
        phone_clicks: evCounts.phone_click,
        email_clicks: evCounts.email_click,
        website_clicks: evCounts.website_click,
        procinity_message_clicks: evCounts.procinity_message,
        inquiry_events_count: evCounts.inquiry,
        visitor_to_contact_rate: uniqueProfileVisitors > 0 ? Math.min(100, Math.round((uniqueContactors / uniqueProfileVisitors) * 1000) / 10) : null,
        contact_clicks_per_100_visits: profileVisits > 0 ? Math.round((totalContactClicks / profileVisits) * 1000) / 10 : null,
        conversations_total: Number(convoSummary?.total_convos || 0),
        conversations_active_in_period: Number(convoSummary?.active_convos || 0),
        customer_messages_received: Number(dmSummary?.cust_msgs || 0),
        owner_replies_sent: Number(dmSummary?.owner_replies || 0),
        unread_customer_messages: Number(dmSummary?.unread_msgs || 0),
        leads_total: leadsTotal,
        leads_new: leadsNew,
        leads_contacted: leadsContacted,
        leads_interested: leadsInterested,
        leads_converted: leadsConverted,
        leads_closed: leadsClosed,
        leads_with_notes: leadsWithNotes,
        lead_conversion_rate: leadsTotal > 0 ? Math.round((leadsConverted / leadsTotal) * 1000) / 10 : null,
        comparisons: windowMs ? {
          total_contact_clicks: mkDelta(totalContactClicks, prevEvRow?.cc, hasPriorEv),
          unique_contactors: mkDelta(uniqueContactors, prevEvRow?.uc, hasPriorEv),
          customer_messages_received: mkDelta(Number(dmSummary?.cust_msgs || 0), prevCustMsgs, hasPriorDms),
          leads_total: mkDelta(leadsTotal, prevLeadsRow?.total, hasPriorLeads),
          leads_converted: mkDelta(leadsConverted, prevLeadsRow?.conv, hasPriorLeads),
        } : null,
      },
      transactions_bookings: {
        bookings_total: bookingsTotal,
        verified_bookings: verifiedBookings,
        product_purchases_verified: productOrdersVerified,
        orders_total: txs.length,
        orders_paid: ordersPaid,
        orders_pending_payment: ordersPending,
        orders_processing: ordersProcessing,
        orders_completed: ordersCompleted,
        orders_cancelled: ordersCancelled,
        orders_refunded: ordersRefunded,
        orders_failed: ordersFailed,
        unique_buyers_all: allBuyers.size,
        unique_paying_customers: payingBuyers.size,
        confirmed_units_total: confirmedUnitsTotal,
        confirmed_revenue_by_currency: [...confirmedRevByCur.values()].sort((a, b) => b.amount - a.amount),
        pending_value_by_currency: [...pendingValByCur.values()].sort((a, b) => b.amount - a.amount),
        refunded_value_by_currency: [...refundedValByCur.values()].sort((a, b) => b.amount - a.amount),
        payment_methods: [...payMethods.entries()].map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count),
        delivery_modes: [...delModes.entries()].map(([mode, count]) => ({ mode, count })).sort((a, b) => b.count - a.count),
        comparisons: windowMs ? {
          orders_total: mkDelta(txs.length, prevTxRow?.total, hasPriorTx),
          orders_paid: mkDelta(ordersPaid, prevTxRow?.paid, hasPriorTx),
          orders_completed: mkDelta(ordersCompleted, prevTxRow?.comp, hasPriorTx),
          verified_bookings: mkDelta(verifiedBookings, prevTxRow?.vbook, hasPriorTx),
          product_purchases_verified: mkDelta(productOrdersVerified, prevTxRow?.vpord, hasPriorTx),
        } : null,
      },
      reviews_reputation: {
        reviews_in_period: revRows.length,
        average_rating_period: revRows.length > 0 ? Math.round((revSum / revRows.length) * 10) / 10 : null,
        reviews_all_time: Number(allRevRow?.total || 0),
        average_rating_all_time: Number(allRevRow?.total || 0) > 0 ? Math.round(Number(allRevRow.avg_rating || 0) * 10) / 10 : null,
        rating_breakdown: revBreakdown,
        verified_purchase_reviews: revVerified,
        replied_reviews: revReplied,
        unreplied_reviews: Math.max(0, revRows.length - revReplied),
        owner_reply_rate: revRows.length > 0 ? Math.round((revReplied / revRows.length) * 1000) / 10 : null,
        review_reports_submitted: Number(repRow?.c || 0),
        comparisons: windowMs ? {
          reviews_in_period: mkDelta(revRows.length, prevRevCount, hasPriorRev),
        } : null,
      },
      traffic_sources: [...srcBreakdown.values()].sort((a, b) => b.total_actions - a.total_actions || b.profile_visits - a.profile_visits),
      not_tracked: [
        { category: "Business Visibility", metrics: ["Profile impressions", "Discover feed appearances", "Search result appearances", "Business card views without opening profile", "Feed reach"] },
        { category: "Content & Media", metrics: ["Photo / gallery views", "Business post views, likes, comments & shares", "Video shares & bookmarks", "Video completion rate"] },
        { category: "Shopping & Products", metrics: ["Product impressions", "Product detail views", "Product clicks & product-level enquiries", "Add-to-cart actions", "Unfinished checkout starts"] },
        { category: "Actions & External", metrics: ["Get Directions clicks", "Profile share & QR code clicks", "External off-platform purchases or bookings"] },
      ],
    });
  }

  const bizAnalyticsMatch = path.match(/^businesses\/([^/]+)\/video-analytics$/);
  if (bizAnalyticsMatch && method === "GET") {
    await ensureDiscoverVideoBusinessSchema(env);
    await ensureDiscoverVideoAnalyticsTable(env);
    const bizId = decodeURIComponent(bizAnalyticsMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to view analytics for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Analytics is a Procinity Premium feature." }, 403);
    }

    const rawDays = String(url.searchParams.get("days") || "all").trim().toLowerCase();
    const timeframe = rawDays === "7" ? "7" : rawDays === "30" ? "30" : "all";
    const cutoff = timeframe === "7" ? (Date.now() - 7 * 86400 * 1000) : (timeframe === "30" ? (Date.now() - 30 * 86400 * 1000) : 0);

    const videosRes = await env.DB.prepare(
      "SELECT id, caption, thumbnail_url, status, created_at FROM discover_videos WHERE procinity_business_id=? ORDER BY created_at DESC"
    ).bind(bizId).all();
    const vids = videosRes.results || [];

    const aggSql =
      "SELECT COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=?" + (cutoff ? " AND updated_at>=?" : "");
    const aggRow = await (cutoff ? env.DB.prepare(aggSql).bind(bizId, cutoff) : env.DB.prepare(aggSql).bind(bizId)).first();

    const perSql =
      "SELECT video_id, COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=?" + (cutoff ? " AND updated_at>=?" : "") + " GROUP BY video_id";
    const perVideoRes = await (cutoff ? env.DB.prepare(perSql).bind(bizId, cutoff) : env.DB.prepare(perSql).bind(bizId)).all();

    const perMap = new Map();
    for (const r of (perVideoRes.results || [])) {
      perMap.set(r.video_id, r);
    }

    const qViews = Number(aggRow?.qualified_views || 0);
    const totalWatch = Number(aggRow?.total_watch_sec || 0);
    const summary = {
      timeframe,
      total_videos: vids.length,
      active_videos: vids.filter((v) => v.status === "active").length,
      qualified_views: qViews,
      unique_viewers: Number(aggRow?.unique_viewers || 0),
      total_watch_sec: Math.round(totalWatch * 10) / 10,
      avg_watch_sec: qViews > 0 ? Math.round((totalWatch / qViews) * 10) / 10 : 0,
      likes: Number(aggRow?.likes || 0),
      comments: Number(aggRow?.comments || 0),
      profile_visits: Number(aggRow?.profile_visits || 0),
    };

    const videoBreakdown = vids.map((v) => {
      const m = perMap.get(v.id) || {};
      const vq = Number(m.qualified_views || 0);
      const vw = Number(m.total_watch_sec || 0);
      return {
        id: v.id,
        caption: v.caption || "",
        thumbnail_url: v.thumbnail_url || "",
        status: v.status || "active",
        qualified_views: vq,
        unique_viewers: Number(m.unique_viewers || 0),
        total_watch_sec: Math.round(vw * 10) / 10,
        avg_watch_sec: vq > 0 ? Math.round((vw / vq) * 10) / 10 : 0,
        likes: Number(m.likes || 0),
        comments: Number(m.comments || 0),
        profile_visits: Number(m.profile_visits || 0),
        created_at: v.created_at,
      };
    }).sort((a, b) => (b.qualified_views - a.qualified_views) || (b.total_watch_sec - a.total_watch_sec) || (b.likes - a.likes) || (b.created_at - a.created_at));

    return json({ ok: true, timeframe, summary, videos: videoBreakdown });
  }

  const bizLeadsMatch = path.match(/^businesses\/([^/]+)\/leads$/);
  if (bizLeadsMatch && (method === "GET" || method === "POST")) {
    await ensureBusinessLeadsTable(env);
    await ensureBusinessAnalyticsEventsTable(env);
    await ensureBusinessTransactionsTable(env);
    const bizId = decodeURIComponent(bizLeadsMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage leads for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Analytics is a Procinity Premium feature." }, 403);
    }

    if (method === "GET") {
      const rawDays = String(url.searchParams.get("days") || "all").trim().toLowerCase();
      const timeframe = rawDays === "7" ? "7" : rawDays === "30" ? "30" : "all";
      const cutoff = timeframe === "7" ? (Date.now() - 7 * 86400 * 1000) : (timeframe === "30" ? (Date.now() - 30 * 86400 * 1000) : 0);

      const leadsSql =
        "SELECT id, business_id, customer_name, customer_email, customer_phone, source, inquiry_text, status, notes, created_at, updated_at " +
        "FROM business_leads WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "") + " ORDER BY created_at DESC";
      const r = await (cutoff ? env.DB.prepare(leadsSql).bind(bizId, cutoff) : env.DB.prepare(leadsSql).bind(bizId)).all();
      const leads = r.results || [];
      const total = leads.length;
      const newCount = leads.filter((l) => l.status === "New").length;
      const contactedCount = leads.filter((l) => l.status === "Contacted").length;
      const interestedCount = leads.filter((l) => l.status === "Interested").length;
      const convertedCount = leads.filter((l) => l.status === "Converted").length;
      const closedCount = leads.filter((l) => l.status === "Closed").length;
      const conversionRate = total > 0 ? Math.round((convertedCount / total) * 1000) / 10 : 0;

      const evSql = "SELECT event_type, source, COUNT(*) AS cnt FROM business_analytics_events WHERE business_id=?" + (cutoff ? " AND created_at>=?" : "") + " GROUP BY event_type, source";
      const evRes = await (cutoff ? env.DB.prepare(evSql).bind(bizId, cutoff) : env.DB.prepare(evSql).bind(bizId)).all();
      const eventCounts = {
        profile_visit: 0,
        whatsapp_click: 0,
        phone_click: 0,
        email_click: 0,
        website_click: 0,
        procinity_message: 0,
        inquiry: 0,
      };
      const trafficSources = {};
      for (const er of (evRes.results || [])) {
        const c = Number(er.cnt || 0);
        if (er.event_type in eventCounts) eventCounts[er.event_type] += c;
        const src = String(er.source || "profile").toLowerCase();
        trafficSources[src] = (trafficSources[src] || 0) + c;
      }
      for (const l of leads) {
        const src = String(l.source || "manual").toLowerCase();
        trafficSources[src] = (trafficSources[src] || 0) + 1;
      }

      const txSql = "SELECT item_type, COUNT(*) AS cnt FROM business_transactions WHERE business_id=? AND (payment_status='paid' OR order_status='completed')" + (cutoff ? " AND created_at>=?" : "") + " GROUP BY item_type";
      const txRes = await (cutoff ? env.DB.prepare(txSql).bind(bizId, cutoff) : env.DB.prepare(txSql).bind(bizId)).all();
      let verifiedPurchases = 0;
      let verifiedBookings = 0;
      for (const tr of (txRes.results || [])) {
        const c = Number(tr.cnt || 0);
        if (tr.item_type === "booking" || tr.item_type === "service") verifiedBookings += c;
        else verifiedPurchases += c;
      }

      const totalContactClicks =
        eventCounts.whatsapp_click +
        eventCounts.phone_click +
        eventCounts.email_click +
        eventCounts.website_click +
        eventCounts.procinity_message;

      return json({
        ok: true,
        timeframe,
        leads,
        summary: {
          total,
          new_count: newCount,
          contacted_count: contactedCount,
          interested_count: interestedCount,
          converted_count: convertedCount,
          closed_count: closedCount,
          conversion_rate: conversionRate,
        },
        engagement: {
          profile_visits: eventCounts.profile_visit,
          whatsapp_clicks: eventCounts.whatsapp_click,
          phone_clicks: eventCounts.phone_click,
          email_clicks: eventCounts.email_click,
          website_clicks: eventCounts.website_click,
          procinity_messages: eventCounts.procinity_message,
          inquiries_count: eventCounts.inquiry + leads.length,
          total_contact_clicks: totalContactClicks,
          verified_purchases_count: verifiedPurchases,
          verified_bookings_count: verifiedBookings,
          conversion_rate: conversionRate,
          traffic_sources: Object.entries(trafficSources)
            .map(([source, count]) => ({ source, count }))
            .sort((a, b) => b.count - a.count),
        },
      });
    }

    await limit(env, "biz_lead:" + user.id, 60, 3600);
    const b = await body();
    const customerName = cleanText(b.customer_name, 80, "Customer name");
    if (!customerName) throw bad("Enter the customer's name.");
    const customerEmail = cleanOptionalEmail(b.customer_email);
    const customerPhone = cleanPhone(b.customer_phone);
    const sourceRaw = String(b.source || "manual").trim().toLowerCase();
    const source = LEAD_SOURCES.has(sourceRaw) ? sourceRaw : "manual";
    const inquiryText = cleanText(b.inquiry_text, 600, "Inquiry");
    const statusRaw = String(b.status || "New").trim();
    const status = LEAD_STATUSES.has(statusRaw) ? statusRaw : "New";
    const notes = cleanText(b.notes, 600, "Notes");

    const id = "lead_" + crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO business_leads(id, business_id, customer_name, customer_email, customer_phone, source, inquiry_text, status, notes, created_at, updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(id, bizId, customerName, customerEmail, customerPhone, source, inquiryText, status, notes, now, now).run();

    const created = await env.DB.prepare("SELECT * FROM business_leads WHERE id=?").bind(id).first();
    return json({ ok: true, lead: created }, 201);
  }

  const bizLeadItemMatch = path.match(/^businesses\/([^/]+)\/leads\/([^/]+)$/);
  if (bizLeadItemMatch && (method === "PATCH" || method === "DELETE")) {
    await ensureBusinessLeadsTable(env);
    const bizId = decodeURIComponent(bizLeadItemMatch[1]);
    const leadId = decodeURIComponent(bizLeadItemMatch[2]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage leads for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Analytics is a Procinity Premium feature." }, 403);
    }

    const existing = await env.DB.prepare(
      "SELECT * FROM business_leads WHERE id=? AND business_id=?"
    ).bind(leadId, bizId).first();
    if (!existing) throw bad("Lead not found.", 404);

    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM business_leads WHERE id=? AND business_id=?").bind(leadId, bizId).run();
      return json({ ok: true });
    }

    const b = await body();
    const f = {};
    if ("customer_name" in b) {
      f.customer_name = cleanText(b.customer_name, 80, "Customer name");
      if (!f.customer_name) throw bad("Customer name cannot be empty.");
    }
    if ("customer_email" in b) f.customer_email = cleanOptionalEmail(b.customer_email);
    if ("customer_phone" in b) f.customer_phone = cleanPhone(b.customer_phone);
    if ("inquiry_text" in b) f.inquiry_text = cleanText(b.inquiry_text, 600, "Inquiry");
    if ("notes" in b) f.notes = cleanText(b.notes, 600, "Notes");
    if ("status" in b) {
      const st = String(b.status || "").trim();
      if (!LEAD_STATUSES.has(st)) throw bad("Choose a valid lead status.");
      f.status = st;
    }

    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(
        `UPDATE business_leads SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=? AND business_id=?`
      ).bind(...keys.map((k) => f[k]), Date.now(), leadId, bizId).run();
    }

    const updated = await env.DB.prepare("SELECT * FROM business_leads WHERE id=?").bind(leadId).first();
    return json({ ok: true, lead: updated });
  }

  // --- authenticated customer reviews, owner replies & moderation reports (FREE) ---
  const bizReviewsAuthMatch = path.match(/^businesses\/([^/]+)\/reviews$/);
  if (bizReviewsAuthMatch && method === "POST") {
    await ensureBusinessReviewsTables(env);
    await ensureBusinessTransactionsTable(env);
    const bizId = decodeURIComponent(bizReviewsAuthMatch[1]);
    const biz = await env.DB.prepare("SELECT id, user_id, name FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id === user.id) {
      throw bad("Business owners cannot review their own business.", 403);
    }
    await limit(env, "biz_rev:" + user.id, 20, 3600);

    const existing = await env.DB.prepare(
      "SELECT id FROM business_reviews WHERE business_id=? AND user_id=?"
    ).bind(bizId, user.id).first();
    if (existing) {
      throw bad("You have already reviewed this business.", 409);
    }

    const b = await body();
    const ratingNum = Number(b && b.rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      throw bad("Select a star rating from 1 to 5.");
    }
    const title = cleanText((b && b.title) || "", 120, "Review title");
    const comment = cleanText(b && b.comment, 1000, "Review comment");
    if (!comment || comment.length < 3) {
      throw bad("Write a short review comment (at least 3 characters).");
    }

    // Verified Purchase badge is ONLY set server-side from genuine completed/paid Procinity transactions
    const verifiedTx = await env.DB.prepare(
      "SELECT id FROM business_transactions WHERE business_id=? AND buyer_user_id=? AND (payment_status='paid' OR order_status='completed') ORDER BY created_at DESC LIMIT 1"
    ).bind(bizId, user.id).first();
    const verifiedPurchase = verifiedTx ? 1 : 0;
    const orderId = verifiedTx ? verifiedTx.id : "";

    const revId = "rev_" + crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO business_reviews(id, business_id, user_id, rating, title, comment, order_id, verified_purchase, owner_reply, owner_reply_at, status, created_at, updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(revId, bizId, user.id, ratingNum, title, comment, orderId, verifiedPurchase, "", null, "active", now, now).run();

    return json({
      ok: true,
      review: {
        id: revId,
        business_id: bizId,
        reviewer_user_id: user.id,
        reviewer_name: user.name || (user.handle ? "@" + user.handle : "Procinity Member"),
        reviewer_handle: user.handle || "",
        reviewer_avatar: (user.avatar && String(user.avatar).startsWith("/api/images/")) ? user.avatar : "",
        rating: ratingNum,
        title,
        comment,
        verified_purchase: !!verifiedPurchase,
        owner_reply: "",
        owner_reply_at: null,
        reported_by_owner: false,
        created_at: now,
        updated_at: now,
      },
    }, 201);
  }

  const bizReviewReplyMatch = path.match(/^businesses\/([^/]+)\/reviews\/([^/]+)\/reply$/);
  if (bizReviewReplyMatch && method === "POST") {
    await ensureBusinessReviewsTables(env);
    const bizId = decodeURIComponent(bizReviewReplyMatch[1]);
    const reviewId = decodeURIComponent(bizReviewReplyMatch[2]);
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("Only the business owner can reply to reviews.", 403);

    const rev = await env.DB.prepare(
      "SELECT * FROM business_reviews WHERE id=? AND business_id=? AND status='active'"
    ).bind(reviewId, bizId).first();
    if (!rev) throw bad("Review not found.", 404);

    const b = await body();
    const replyText = cleanText(b && b.reply, 800, "Reply");
    if (!replyText) throw bad("Enter your reply to this review.");
    const now = Date.now();
    await env.DB.prepare(
      "UPDATE business_reviews SET owner_reply=?, owner_reply_at=?, updated_at=? WHERE id=? AND business_id=?"
    ).bind(replyText, now, now, reviewId, bizId).run();

    return json({
      ok: true,
      review: {
        id: rev.id,
        owner_reply: replyText,
        owner_reply_at: now,
        updated_at: now,
      },
    });
  }

  const bizReviewReportMatch = path.match(/^businesses\/([^/]+)\/reviews\/([^/]+)\/report$/);
  if (bizReviewReportMatch && method === "POST") {
    await ensureBusinessReviewsTables(env);
    const bizId = decodeURIComponent(bizReviewReportMatch[1]);
    const reviewId = decodeURIComponent(bizReviewReportMatch[2]);
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("Only the business owner can report reviews for moderation.", 403);

    const rev = await env.DB.prepare(
      "SELECT id FROM business_reviews WHERE id=? AND business_id=?"
    ).bind(reviewId, bizId).first();
    if (!rev) throw bad("Review not found.", 404);

    const existingReport = await env.DB.prepare(
      "SELECT id FROM business_review_reports WHERE review_id=? AND reporter_user_id=?"
    ).bind(reviewId, user.id).first();
    if (existingReport) throw bad("You have already reported this review for moderation.", 409);

    const b = await body();
    const reasonRaw = String((b && b.reason) || "").trim().toLowerCase();
    const reason = REVIEW_REPORT_REASONS.has(reasonRaw) ? reasonRaw : "inappropriate";
    const details = cleanText((b && b.details) || "", 500, "Report details");
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO business_review_reports(id, review_id, business_id, reporter_user_id, reason, details, status, created_at) VALUES(?,?,?,?,?,?,?,?)"
    ).bind("rrep_" + crypto.randomUUID(), reviewId, bizId, user.id, reason, details, "open", now).run();

    return json({ ok: true, reported: true, reason, created_at: now }, 201);
  }

  // --- authenticated Procinity customer checkout orders & business owner transactions (FREE) ---
  if (path === "orders" && method === "POST") {
    await ensureBusinessTransactionsTable(env);
    await limit(env, "orders:" + user.id, 30, 3600);
    const b = await body();
    const items = Array.isArray(b && b.items) ? b.items : [];
    if (!items.length) throw bad("Add at least one item to place an order.");
    if (items.length > 25) throw bad("You can place up to 25 items per order.");

    const pmRaw = String((b && b.payment_method) || "mobile_money").trim().toLowerCase().replace(/\s+/g, "_");
    const paymentMethod = TX_PAYMENT_METHODS.has(pmRaw) ? pmRaw : (pmRaw.includes("card") ? "card" : (pmRaw.includes("cash") ? "cash_on_delivery" : "mobile_money"));
    if (!TX_PAYMENT_METHODS.has(paymentMethod)) throw bad("Choose a valid payment method.");
    const deliveryMode = String((b && b.delivery_mode) || "Delivery").trim() === "Pickup" ? "Pickup" : "Delivery";
    const deliveryAddress = cleanText((b && b.delivery_address) || "", 240, "Delivery address");
    const paymentRef = cleanText((b && b.payment_reference) || "", 100, "Payment reference");
    const notes = cleanText((b && b.notes) || "", 400, "Order notes");

    const now = Date.now();
    const inserts = [];
    const createdRows = [];
    const buyerName = user.name || (user.handle ? "@" + user.handle : "Procinity Customer");

    for (const item of items) {
      const prodId = cleanText(item && item.product_id, 100, "Product");
      if (!prodId) throw bad("Each item must reference a registered Procinity product.");
      const qtyRaw = Number((item && item.quantity) || 1);
      if (!Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > 100) {
        throw bad("Item quantity must be between 1 and 100.");
      }
      const prod = await env.DB.prepare(
        "SELECT p.*, b.user_id AS biz_owner_id, b.name AS business_name " +
        "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE p.id=?"
      ).bind(prodId).first();
      if (!prod || !prod.published) throw bad("One or more products are no longer available.", 404);
      if (prod.biz_owner_id === user.id || prod.user_id === user.id) {
        throw bad("You cannot place a customer order on your own business.", 403);
      }

      const unitAmount = Number(prod.price) || 0;
      const totalAmount = Math.round(unitAmount * qtyRaw * 100) / 100;
      const currency = prod.currency || "USD";
      const txId = "tx_" + crypto.randomUUID();
      const reference = "TXN-" + txId.slice(3, 11).toUpperCase();

      // Payment starts strictly pending; never auto-marked Paid without server/owner confirmation
      inserts.push(
        env.DB.prepare(
          "INSERT INTO business_transactions(id, reference, business_id, product_id, buyer_user_id, buyer_name, delivery_mode, delivery_address, item_title, item_type, quantity, unit_amount, total_amount, currency, payment_method, payment_reference, payment_status, order_status, notes, created_at, updated_at, paid_at) " +
          "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
        ).bind(
          txId, reference, prod.business_id, prod.id, user.id, buyerName,
          deliveryMode, deliveryAddress, prod.name || "Product", "product", qtyRaw,
          unitAmount, totalAmount, currency, paymentMethod, paymentRef,
          "pending", "pending", notes, now, now, null
        )
      );
      createdRows.push({
        id: txId,
        reference,
        business_id: prod.business_id,
        business_name: prod.business_name || "",
        product_id: prod.id,
        item_title: prod.name || "Product",
        item_type: "product",
        quantity: qtyRaw,
        unit_amount: unitAmount,
        total_amount: totalAmount,
        currency,
        delivery_mode: deliveryMode,
        delivery_address: deliveryAddress,
        payment_method: paymentMethod,
        payment_reference: paymentRef,
        payment_status: "pending",
        order_status: "pending",
        notes,
        created_at: now,
        updated_at: now,
        paid_at: null,
      });
    }

    await env.DB.batch(inserts);
    return json({ ok: true, orders: createdRows }, 201);
  }

  if (path === "orders/my" && method === "GET") {
    await ensureBusinessTransactionsTable(env);
    const r = await env.DB.prepare(
      "SELECT bt.*, b.name AS business_name, b.phone AS business_phone " +
      "FROM business_transactions bt LEFT JOIN businesses b ON b.id=bt.business_id " +
      "WHERE bt.buyer_user_id=? ORDER BY bt.created_at DESC LIMIT 200"
    ).bind(user.id).all();
    const orders = (r.results || []).map((row) => ({
      id: row.id,
      reference: row.reference,
      business_id: row.business_id,
      business_name: row.business_name || "",
      business_phone: row.business_phone || "",
      product_id: row.product_id,
      item_title: row.item_title,
      item_type: row.item_type,
      quantity: Number(row.quantity || 1),
      unit_amount: Number(row.unit_amount || 0),
      total_amount: Number(row.total_amount || 0),
      currency: row.currency || "USD",
      delivery_mode: row.delivery_mode || "Delivery",
      delivery_address: row.delivery_address || "",
      payment_method: row.payment_method,
      payment_reference: row.payment_reference || "",
      payment_status: row.payment_status,
      order_status: row.order_status,
      notes: row.notes || "",
      created_at: row.created_at,
      updated_at: row.updated_at,
      paid_at: row.paid_at || null,
    }));
    return json({ ok: true, orders });
  }

  const bizTxListMatch = path.match(/^businesses\/([^/]+)\/transactions$/);
  if (bizTxListMatch && method === "GET") {
    await ensureBusinessTransactionsTable(env);
    const bizId = decodeURIComponent(bizTxListMatch[1]);
    const biz = await env.DB.prepare("SELECT id, user_id, name FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to view transactions for this business.", 403);

    const filterRaw = String(url.searchParams.get("filter") || "all").trim().toLowerCase();
    const r = await env.DB.prepare(
      "SELECT bt.*, u.name AS buyer_profile_name, u.handle AS buyer_handle " +
      "FROM business_transactions bt LEFT JOIN users u ON u.id=bt.buyer_user_id " +
      "WHERE bt.business_id=? ORDER BY bt.created_at DESC LIMIT 300"
    ).bind(bizId).all();
    const allRows = (r.results || []).map((row) => ({
      id: row.id,
      reference: row.reference,
      business_id: row.business_id,
      product_id: row.product_id,
      customer_name: row.buyer_profile_name || row.buyer_name || (row.buyer_handle ? "@" + row.buyer_handle : "Procinity Customer"),
      customer_handle: row.buyer_handle || "",
      delivery_mode: row.delivery_mode || "Delivery",
      delivery_address: row.delivery_address || "",
      item_title: row.item_title,
      item_type: row.item_type,
      quantity: Number(row.quantity || 1),
      unit_amount: Number(row.unit_amount || 0),
      total_amount: Number(row.total_amount || 0),
      currency: row.currency || "USD",
      payment_method: row.payment_method,
      payment_reference: row.payment_reference || "",
      payment_status: row.payment_status,
      order_status: row.order_status,
      notes: row.notes || "",
      created_at: row.created_at,
      updated_at: row.updated_at,
      paid_at: row.paid_at || null,
    }));

    const counts = {
      all: allRows.length,
      pending: allRows.filter((t) => t.order_status === "pending" || t.payment_status === "pending").length,
      paid: allRows.filter((t) => t.payment_status === "paid").length,
      processing: allRows.filter((t) => t.order_status === "processing").length,
      completed: allRows.filter((t) => t.order_status === "completed").length,
      cancelled: allRows.filter((t) => t.order_status === "cancelled" || t.payment_status === "cancelled").length,
      refunded: allRows.filter((t) => t.order_status === "refunded" || t.payment_status === "refunded").length,
    };

    const transactions = filterRaw === "all"
      ? allRows
      : allRows.filter((t) => {
          if (filterRaw === "paid") return t.payment_status === "paid";
          if (filterRaw === "pending") return t.order_status === "pending" || t.payment_status === "pending";
          if (filterRaw === "processing") return t.order_status === "processing";
          if (filterRaw === "completed") return t.order_status === "completed";
          if (filterRaw === "cancelled") return t.order_status === "cancelled" || t.payment_status === "cancelled";
          if (filterRaw === "refunded") return t.order_status === "refunded" || t.payment_status === "refunded";
          return true;
        });

    return json({ ok: true, filter: filterRaw, counts, transactions });
  }

  const bizTxItemMatch = path.match(/^businesses\/([^/]+)\/transactions\/([^/]+)$/);
  if (bizTxItemMatch && (method === "GET" || method === "PATCH")) {
    await ensureBusinessTransactionsTable(env);
    const bizId = decodeURIComponent(bizTxItemMatch[1]);
    const txId = decodeURIComponent(bizTxItemMatch[2]);
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage transactions for this business.", 403);

    const existing = await env.DB.prepare(
      "SELECT bt.*, u.name AS buyer_profile_name, u.handle AS buyer_handle " +
      "FROM business_transactions bt LEFT JOIN users u ON u.id=bt.buyer_user_id " +
      "WHERE bt.id=? AND bt.business_id=?"
    ).bind(txId, bizId).first();
    if (!existing) throw bad("Transaction not found.", 404);

    if (method === "GET") {
      return json({
        ok: true,
        transaction: {
          id: existing.id,
          reference: existing.reference,
          business_id: existing.business_id,
          product_id: existing.product_id,
          customer_name: existing.buyer_profile_name || existing.buyer_name || (existing.buyer_handle ? "@" + existing.buyer_handle : "Procinity Customer"),
          customer_handle: existing.buyer_handle || "",
          delivery_mode: existing.delivery_mode || "Delivery",
          delivery_address: existing.delivery_address || "",
          item_title: existing.item_title,
          item_type: existing.item_type,
          quantity: Number(existing.quantity || 1),
          unit_amount: Number(existing.unit_amount || 0),
          total_amount: Number(existing.total_amount || 0),
          currency: existing.currency || "USD",
          payment_method: existing.payment_method,
          payment_reference: existing.payment_reference || "",
          payment_status: existing.payment_status,
          order_status: existing.order_status,
          notes: existing.notes || "",
          created_at: existing.created_at,
          updated_at: existing.updated_at,
          paid_at: existing.paid_at || null,
        },
      });
    }

    const b = await body();
    const f = {};
    const nextPayRef = "payment_reference" in b
      ? cleanText(b.payment_reference, 100, "Payment reference")
      : (existing.payment_reference || "");
    if ("payment_reference" in b) f.payment_reference = nextPayRef;
    if ("notes" in b) f.notes = cleanText(b.notes, 400, "Notes");

    let nextPayStatus = existing.payment_status;
    if ("payment_status" in b) {
      const ps = String(b.payment_status || "").trim().toLowerCase();
      if (!TX_PAYMENT_STATUSES.has(ps)) throw bad("Choose a valid payment status.");
      if (ps === "paid" && existing.payment_status !== "paid") {
        if (b.confirm_payment !== true) {
          throw bad("Confirm payment receipt before marking this transaction as Paid.", 400);
        }
        const isCashMethod = existing.payment_method === "cash" || existing.payment_method === "cash_on_delivery";
        if (!isCashMethod && nextPayRef.trim().length < 4) {
          throw bad("Enter a valid payment transaction reference before marking as Paid.", 400);
        }
        f.paid_at = existing.paid_at || Date.now();
      } else if (ps === "refunded" && existing.payment_status !== "paid") {
        throw bad("Only a Paid transaction can be marked Refunded.", 400);
      }
      f.payment_status = ps;
      nextPayStatus = ps;
    }

    if ("order_status" in b) {
      const os = String(b.order_status || "").trim().toLowerCase();
      if (!TX_ORDER_STATUSES.has(os)) throw bad("Choose a valid order status.");
      if (os === "completed" && nextPayStatus !== "paid") {
        throw bad("Confirm payment before marking an order as Completed.", 400);
      }
      if (os === "refunded" && nextPayStatus !== "paid" && nextPayStatus !== "refunded") {
        throw bad("Only a Paid order can be refunded.", 400);
      }
      if (os === "refunded" && nextPayStatus === "paid") {
        f.payment_status = "refunded";
      }
      f.order_status = os;
    }

    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(
        `UPDATE business_transactions SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=? AND business_id=?`
      ).bind(...keys.map((k) => f[k]), Date.now(), txId, bizId).run();
    }

    const updated = await env.DB.prepare(
      "SELECT bt.*, u.name AS buyer_profile_name, u.handle AS buyer_handle " +
      "FROM business_transactions bt LEFT JOIN users u ON u.id=bt.buyer_user_id " +
      "WHERE bt.id=? AND bt.business_id=?"
    ).bind(txId, bizId).first();
    return json({
      ok: true,
      transaction: {
        id: updated.id,
        reference: updated.reference,
        business_id: updated.business_id,
        product_id: updated.product_id,
        customer_name: updated.buyer_profile_name || updated.buyer_name || (updated.buyer_handle ? "@" + updated.buyer_handle : "Procinity Customer"),
        customer_handle: updated.buyer_handle || "",
        delivery_mode: updated.delivery_mode || "Delivery",
        delivery_address: updated.delivery_address || "",
        item_title: updated.item_title,
        item_type: updated.item_type,
        quantity: Number(updated.quantity || 1),
        unit_amount: Number(updated.unit_amount || 0),
        total_amount: Number(updated.total_amount || 0),
        currency: updated.currency || "USD",
        payment_method: updated.payment_method,
        payment_reference: updated.payment_reference || "",
        payment_status: updated.payment_status,
        order_status: updated.order_status,
        notes: updated.notes || "",
        created_at: updated.created_at,
        updated_at: updated.updated_at,
        paid_at: updated.paid_at || null,
      },
    });
  }

  // --- authenticated product listings & management ---
  if (path === "products/my" && method === "GET") {
    const bizId = String(url.searchParams.get("business_id") || "").trim();
    const where = ["p.user_id=?"];
    const binds = [user.id];
    if (bizId) {
      where.push("p.business_id=?");
      binds.push(bizId);
    }
    const r = await env.DB.prepare(
      "SELECT p.*, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE " +
      where.join(" AND ") +
      " ORDER BY p.created_at DESC"
    ).bind(...binds).all();
    return json({ products: (r.results || []).map((p) => publicProduct(p, user)) });
  }

  if (path === "products" && method === "POST") {
    const b = await body();
    await limit(env, "prod:" + user.id, 60, 3600);
    const businessId = cleanText(b.business_id, 100, "Business");
    if (!businessId) throw bad("Select one of your registered businesses for this product.");
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(businessId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to add products to this business.", 403);

    const name = cleanText(b.name, 100, "Product name");
    if (!name) throw bad("Enter a product name.");
    const description = cleanText(b.description, 1000, "Description");
    if (!description) throw bad("Enter a product description.");
    const price = cleanPrice(b.price);
    const currency = cleanText(b.currency || "USD", 10, "Currency").toUpperCase();
    if (!PRODUCT_CURRENCIES.has(currency)) throw bad("Choose a valid currency.");
    const category = cleanText(b.category, 40, "Category");
    if (!PRODUCT_CATEGORIES.has(category)) throw bad("Choose a valid product category.");
    const condition = cleanText(b.condition, 20, "Condition");
    if (!PRODUCT_CONDITIONS.has(condition)) throw bad("Choose a valid condition (New or Resale).");
    const rawImages = cleanProductImages(b.images);
    const published = b.published === false || b.published === 0 ? 0 : 1;

    const id = crypto.randomUUID();
    const prodMod = await moderateTextAndLinks(env, {
      title: name,
      text: description,
      userId: user.id,
      targetType: "product_listing",
      targetId: id,
      contextLabel: "Product listing",
      resolveRedirects: true,
    });
    if (!prodMod.allowed) {
      throw bad(prodMod.reason || "Product listing violates Procinity's adult and nudity content policy.", prodMod.httpStatus || 422);
    }

    const uploadedImages = [];
    const newlyUploadedKeys = [];
    try {
      for (const rawImg of rawImages) {
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          uploadedImages.push(await verifyApprovedImageReference(env, rawImg, "Product image"));
        } else {
          const uploaded = await processImageUpload(env, rawImg, `products/${id}/img`, "Product image", {
            userId: user.id,
            targetType: "product_image",
            targetId: id,
          });
          if (uploaded) {
            uploadedImages.push(uploaded);
            const pk = extractB2Key(uploaded);
            if (pk) newlyUploadedKeys.push(pk);
          }
        }
      }
      if (!uploadedImages.length) throw bad("Add at least 1 product image.");

      const now = Date.now();
      await env.DB.prepare(
        "INSERT INTO products(id,business_id,user_id,name,description,price,currency,category,condition,images,published,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(id, businessId, user.id, name, description, price, currency, category, condition, JSON.stringify(uploadedImages), published, now, now).run();
    } catch (err) {
      for (const k of newlyUploadedKeys) await b2DeleteObject(env, k);
      throw err;
    }

    const fresh = await env.DB.prepare(
      "SELECT p.*, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE p.id=?"
    ).bind(id).first();
    return json({ product: publicProduct(fresh, user) }, 201);
  }

  const prodMatch = path.match(/^products\/([^/]+)$/);
  if (prodMatch && prodMatch[1] !== "my" && (method === "PATCH" || method === "DELETE")) {
    const id = decodeURIComponent(prodMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(id).first();
    if (!existing) throw bad("Product not found.", 404);
    if (existing.user_id !== user.id) throw bad("You do not have permission to manage this product.", 403);

    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM products WHERE id=? AND user_id=?").bind(id, user.id).run();

      const oldProdImages = safeParseImages(existing.images);
      for (const imgUrl of oldProdImages) {
        const k = extractB2Key(imgUrl);
        if (k) await b2DeleteObject(env, k);
      }

      return json({ ok: true });
    }

    const b = await body();
    const f = {};
    if ("business_id" in b) {
      const nextBizId = cleanText(b.business_id, 100, "Business");
      if (!nextBizId) throw bad("Select a business for this product.");
      const targetBiz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(nextBizId).first();
      if (!targetBiz) throw bad("Business not found.", 404);
      if (targetBiz.user_id !== user.id) throw bad("You do not have permission to move this product to that business.", 403);
      f.business_id = nextBizId;
    }
    if ("name" in b) {
      f.name = cleanText(b.name, 100, "Product name");
      if (!f.name) throw bad("Product name can't be empty.");
    }
    if ("description" in b) {
      f.description = cleanText(b.description, 1000, "Description");
      if (!f.description) throw bad("Description can't be empty.");
    }
    if ("price" in b) f.price = cleanPrice(b.price);
    if ("currency" in b) {
      f.currency = cleanText(b.currency, 10, "Currency").toUpperCase();
      if (!PRODUCT_CURRENCIES.has(f.currency)) throw bad("Choose a valid currency.");
    }
    if ("category" in b) {
      f.category = cleanText(b.category, 40, "Category");
      if (!PRODUCT_CATEGORIES.has(f.category)) throw bad("Choose a valid product category.");
    }
    if ("condition" in b) {
      f.condition = cleanText(b.condition, 20, "Condition");
      if (!PRODUCT_CONDITIONS.has(f.condition)) throw bad("Choose a valid condition (New or Resale).");
    }

    if ("name" in f || "description" in f) {
      const prodEditMod = await moderateTextAndLinks(env, {
        title: "name" in f ? f.name : existing.name,
        text: "description" in f ? f.description : existing.description,
        userId: user.id,
        targetType: "product_listing",
        targetId: id,
        contextLabel: "Product listing update",
        resolveRedirects: true,
      });
      if (!prodEditMod.allowed) {
        throw bad(prodEditMod.reason || "Product update violates Procinity's adult and nudity content policy.", prodEditMod.httpStatus || 422);
      }
    }

    const keysToDeleteFromProdImages = [];
    if ("images" in b) {
      const rawList = cleanProductImages(b.images);
      const oldProdImages = safeParseImages(existing.images);
      const oldProdSet = new Set(oldProdImages.map(extractB2Key).filter(Boolean));
      const newUrls = [];
      for (const item of rawList) {
        if (item.startsWith("/api/images/")) {
          const k = extractB2Key(item);
          if (!k) throw bad("Invalid product image reference.");
          if (!k.startsWith(`products/${id}/`) && !k.startsWith(`users/${user.id}/`) && !oldProdSet.has(k)) {
            throw bad("You do not have permission to use this image reference.", 403);
          }
          newUrls.push(await verifyApprovedImageReference(env, item, "Product image"));
        } else {
          const uploaded = await processImageUpload(env, item, `products/${id}/img`, "Product image", {
            userId: user.id,
            targetType: "product_image",
            targetId: id,
          });
          if (uploaded) newUrls.push(uploaded);
        }
      }
      if (!newUrls.length) throw bad("Add at least 1 product image.");
      f.images = JSON.stringify(newUrls);

      const newKeySet = new Set(newUrls.map(extractB2Key).filter(Boolean));
      for (const oldUrl of oldProdImages) {
        const oldKey = extractB2Key(oldUrl);
        if (oldKey && !newKeySet.has(oldKey)) {
          keysToDeleteFromProdImages.push(oldKey);
        }
      }
    }
    if ("published" in b) {
      f.published = b.published ? 1 : 0;
    }

    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(`UPDATE products SET ${keys.map((k) => k + "=?").join(",")}, updated_at=? WHERE id=? AND user_id=?`)
        .bind(...keys.map((k) => f[k]), Date.now(), id, user.id).run();
    }

    for (const k of keysToDeleteFromProdImages) {
      await b2DeleteObject(env, k);
    }

    const fresh = await env.DB.prepare(
      "SELECT p.*, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE p.id=?"
    ).bind(id).first();
    return json({ product: publicProduct(fresh, user) });
  }

  // --- authenticated business posts ---
  if (path === "business-posts" && method === "POST") {
    await ensureBusinessPostsTable(env);
    await ensureModerationTables(env);
    const b = await body();
    await limit(env, "bpost:" + user.id, 60, 3600);
    const businessId = cleanText(b.business_id, 100, "Business");
    if (!businessId) throw bad("Missing business.");
    const biz = await env.DB.prepare("SELECT id, user_id FROM businesses WHERE id=?").bind(businessId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to post for this business.", 403);

    const content = cleanText(b.content, 1000, "Post");
    if (!content) throw bad("Write something for your post.");

    const id = crypto.randomUUID();
    const postMod = await moderateTextAndLinks(env, {
      text: content,
      userId: user.id,
      targetType: "business_post",
      targetId: id,
      contextLabel: "Business social post",
      resolveRedirects: true,
    });
    if (!postMod.allowed) {
      throw bad(postMod.reason || "Your post violates Procinity's adult and nudity content policy.", postMod.httpStatus || 422);
    }

    let imageUrl = "";
    let uploadedKey = null;
    try {
      if (b.image) {
        const rawImg = String(b.image).trim();
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          imageUrl = await verifyApprovedImageReference(env, rawImg, "Post image");
        } else {
          imageUrl = await processImageUpload(env, rawImg, `businesses/${businessId}/posts/${id}`, "Post image", {
            userId: user.id,
            targetType: "business_post_image",
            targetId: id,
          });
          uploadedKey = extractB2Key(imageUrl);
        }
      }
      const now = Date.now();
      await env.DB.prepare(
        "INSERT INTO business_posts(id,business_id,user_id,content,image,moderation_status,moderation_version,moderation_reason,content_hash,created_at,updated_at) VALUES(?,?,?,?,?,'active',?,?,?, ?,?)"
      ).bind(id, businessId, user.id, content, imageUrl, MODERATION_RULE_VERSION, "", postMod.contentHash || "", now, now).run();
    } catch (err) {
      if (uploadedKey) await b2DeleteObject(env, uploadedKey);
      throw err;
    }

    const fresh = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(id).first();
    return json({ post: publicBusinessPost(fresh, user) }, 201);
  }

  const bizPostMatch = path.match(/^business-posts\/([^/]+)$/);
  if (bizPostMatch && (method === "PATCH" || method === "DELETE")) {
    await ensureBusinessPostsTable(env);
    await ensureModerationTables(env);
    const id = decodeURIComponent(bizPostMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(id).first();
    if (!existing) throw bad("Post not found.", 404);
    if (existing.user_id !== user.id) throw bad("You do not have permission to manage this post.", 403);

    if (method === "PATCH") {
      await limit(env, "bpost_edit:" + user.id, 60, 3600);
      const b = await body();
      const nextContent = "content" in b ? cleanText(b.content, 1000, "Post") : existing.content;
      if (!nextContent) throw bad("Post content cannot be empty.");
      const editMod = await moderateTextAndLinks(env, {
        text: nextContent,
        userId: user.id,
        targetType: "business_post",
        targetId: id,
        contextLabel: "Edited business social post",
        resolveRedirects: true,
      });
      if (!editMod.allowed) {
        throw bad(editMod.reason || "Edited post violates Procinity's adult and nudity content policy.", editMod.httpStatus || 422);
      }

      let nextImage = existing.image || "";
      let oldImageToDelete = null;
      let newUploadedKey = null;
      if ("image" in b) {
        const rawImg = String(b.image || "").trim();
        if (!rawImg) {
          nextImage = "";
          if (existing.image) oldImageToDelete = extractB2Key(existing.image);
        } else if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || (!k.startsWith(`users/${user.id}/`) && !k.startsWith(`businesses/${existing.business_id}/`) && rawImg !== existing.image)) {
            throw bad("You do not have permission to use this image reference.", 403);
          }
          nextImage = await verifyApprovedImageReference(env, rawImg, "Post image");
          if (existing.image && existing.image !== nextImage) oldImageToDelete = extractB2Key(existing.image);
        } else {
          nextImage = await processImageUpload(env, rawImg, `businesses/${existing.business_id}/posts/${id}`, "Post image", {
            userId: user.id,
            targetType: "business_post_image",
            targetId: id,
          });
          newUploadedKey = extractB2Key(nextImage);
          if (existing.image && existing.image !== nextImage) oldImageToDelete = extractB2Key(existing.image);
        }
      }

      try {
        await env.DB.prepare(
          "UPDATE business_posts SET content=?, image=?, moderation_status='active', moderation_version=?, moderation_reason='', content_hash=?, updated_at=? WHERE id=? AND user_id=?"
        ).bind(nextContent, nextImage, MODERATION_RULE_VERSION, editMod.contentHash || "", Date.now(), id, user.id).run();
      } catch (err) {
        if (newUploadedKey) await b2DeleteObject(env, newUploadedKey);
        throw err;
      }
      if (oldImageToDelete) await b2DeleteObject(env, oldImageToDelete);
      const fresh = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(id).first();
      return json({ post: publicBusinessPost(fresh, user) });
    }

    await env.DB.prepare("DELETE FROM business_posts WHERE id=? AND user_id=?").bind(id, user.id).run();
    if (existing.image) {
      const k = extractB2Key(existing.image);
      if (k) await b2DeleteObject(env, k);
    }
    return json({ ok: true });
  }

  // --- persistent saved items ---
  if (path === "saved" && method === "GET") {
    await ensureSavedAndBlockedTables(env);
    const r = await env.DB.prepare(
      "SELECT id, user_id, item_type, item_id, item_key, title, subtitle, image, data_json, created_at FROM saved_items WHERE user_id=? ORDER BY created_at DESC"
    ).bind(user.id).all();
    const items = (r.results || []).map((row) => ({
      id: row.id,
      item_type: row.item_type,
      item_id: row.item_id,
      item_key: row.item_key || "",
      title: row.title || "",
      subtitle: row.subtitle || "",
      image: row.image || "",
      data: (function () { try { return JSON.parse(row.data_json || "{}"); } catch { return {}; } })(),
      created_at: row.created_at,
    }));
    return json({ ok: true, items });
  }

  if (path === "saved" && method === "POST") {
    await ensureSavedAndBlockedTables(env);
    await limit(env, "save:" + user.id, 120, 600);
    const b = await body();
    const itemType = cleanText(b.item_type || "business", 40, "Item type").toLowerCase();
    const itemId = cleanText(b.item_id, 120, "Item ID");
    if (!itemId) throw bad("Missing item_id.", 400);
    const itemKey = cleanText(b.item_key || "", 120, "Item key");
    const title = cleanText(b.title || "", 120, "Title");
    const subtitle = cleanText(b.subtitle || "", 120, "Subtitle");
    const image = cleanText(b.image || "", 500, "Image");
    const dataObj = (b.data && typeof b.data === "object" && !Array.isArray(b.data)) ? b.data : {};
    const dataJson = JSON.stringify(dataObj);

    const existing = await env.DB.prepare(
      "SELECT id, user_id, item_type, item_id, item_key, title, subtitle, image, data_json, created_at FROM saved_items WHERE user_id=? AND item_type=? AND item_id=?"
    ).bind(user.id, itemType, itemId).first();

    if (existing) {
      return json({
        ok: true,
        saved: true,
        already_saved: true,
        item: {
          id: existing.id,
          item_type: existing.item_type,
          item_id: existing.item_id,
          item_key: existing.item_key,
          title: existing.title,
          subtitle: existing.subtitle,
          image: existing.image,
          data: (function () { try { return JSON.parse(existing.data_json || "{}"); } catch { return {}; } })(),
          created_at: existing.created_at,
        },
      });
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO saved_items(id, user_id, item_type, item_id, item_key, title, subtitle, image, data_json, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
    ).bind(id, user.id, itemType, itemId, itemKey, title, subtitle, image, dataJson, now).run();

    try {
      const userRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(user.id).first();
      let state = {};
      try { state = JSON.parse((userRow && userRow.state) || "{}"); } catch {}
      state.saved = state.saved || {};
      state.savedKeys = state.savedKeys || {};
      state.saved[itemId] = true;
      if (itemKey) state.savedKeys[itemKey] = true;
      await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(state), now, user.id).run();
    } catch (e) {
      console.warn("[Saved State Sync Warning]", e.message);
    }

    return json({
      ok: true,
      saved: true,
      item: {
        id,
        item_type: itemType,
        item_id: itemId,
        item_key: itemKey,
        title,
        subtitle,
        image,
        data: dataObj,
        created_at: now,
      },
    }, 201);
  }

  if ((path === "saved/remove" && method === "POST") || (path === "saved" && method === "DELETE") || (path.startsWith("saved/") && method === "DELETE")) {
    await ensureSavedAndBlockedTables(env);
    await limit(env, "unsave:" + user.id, 120, 600);
    const b = await body();
    let itemId = cleanText(b.item_id || "", 120, "Item ID");
    let itemKey = cleanText(b.item_key || "", 120, "Item key");
    let idVal = cleanText(b.id || "", 120, "ID");
    if (!itemId && !itemKey && !idVal && path.startsWith("saved/")) {
      idVal = decodeURIComponent(path.slice("saved/".length));
    }
    if (!itemId && !itemKey && !idVal) throw bad("Missing item_id, item_key, or id.", 400);

    const conditions = ["user_id=?"];
    const params = [user.id];
    const subConds = [];
    if (idVal) { subConds.push("id=?"); params.push(idVal); }
    if (itemId) { subConds.push("item_id=?"); params.push(itemId); }
    if (itemKey) { subConds.push("item_key=?"); params.push(itemKey); }
    conditions.push("(" + subConds.join(" OR ") + ")");

    await env.DB.prepare(`DELETE FROM saved_items WHERE ${conditions.join(" AND ")}`).bind(...params).run();

    try {
      const userRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(user.id).first();
      let state = {};
      try { state = JSON.parse((userRow && userRow.state) || "{}"); } catch {}
      if (state.saved) {
        if (itemId) delete state.saved[itemId];
        if (idVal) delete state.saved[idVal];
      }
      if (state.savedKeys && itemKey) {
        delete state.savedKeys[itemKey];
      }
      await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(state), Date.now(), user.id).run();
    } catch (e) {
      console.warn("[Saved State Sync Warning]", e.message);
    }

    return json({ ok: true, saved: false });
  }

  // --- persistent blocked entities ---
  if (path === "blocks" && method === "GET") {
    await ensureSavedAndBlockedTables(env);
    const r = await env.DB.prepare(
      "SELECT id, user_id, entity_type, entity_id, entity_key, name, details, created_at FROM blocked_entities WHERE user_id=? ORDER BY created_at DESC"
    ).bind(user.id).all();
    return json({ ok: true, blocked: r.results || [] });
  }

  if (path === "blocks" && method === "POST") {
    await ensureSavedAndBlockedTables(env);
    await limit(env, "block:" + user.id, 60, 600);
    const b = await body();
    const entityType = cleanText(b.entity_type || "business", 40, "Entity type").toLowerCase();
    const entityId = cleanText(b.entity_id, 120, "Entity ID");
    if (!entityId) throw bad("Missing entity_id.", 400);
    const entityKey = cleanText(b.entity_key || "", 120, "Entity key");
    const name = cleanText(b.name || "", 120, "Name");
    const details = cleanText(b.details || "", 200, "Details");

    const existing = await env.DB.prepare(
      "SELECT id FROM blocked_entities WHERE user_id=? AND entity_type=? AND entity_id=?"
    ).bind(user.id, entityType, entityId).first();

    const id = existing ? existing.id : crypto.randomUUID();
    const now = Date.now();
    if (!existing) {
      await env.DB.prepare(
        "INSERT INTO blocked_entities(id, user_id, entity_type, entity_id, entity_key, name, details, created_at) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(id, user.id, entityType, entityId, entityKey, name, details, now).run();
    }

    try {
      const userRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(user.id).first();
      let state = {};
      try { state = JSON.parse((userRow && userRow.state) || "{}"); } catch {}
      state.blocked = state.blocked || {};
      state.blockedKeys = state.blockedKeys || {};
      state.blocked[entityId] = true;
      if (entityKey) state.blockedKeys[entityKey] = true;
      if (state.follow) {
        delete state.follow["b" + entityId];
        delete state.follow[entityId];
        if (entityKey) delete state.follow[entityKey];
      }
      await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(state), now, user.id).run();
    } catch (e) {
      console.warn("[Blocked State Sync Warning]", e.message);
    }

    try {
      await env.DB.prepare(
        "DELETE FROM user_follows WHERE user_id=? AND (target_id=? OR (target_key<>'' AND target_key IN (?, ?, ?)))"
      )
        .bind(user.id, entityId, entityKey || entityId, "ep_" + entityId, "biz_" + entityId)
        .run();
    } catch {}

    return json({ ok: true, blocked: true, entity: { id, entity_type: entityType, entity_id: entityId, entity_key: entityKey, name, details, created_at: now } }, 201);
  }

  if ((path === "blocks/unblock" && method === "POST") || (path === "blocks" && method === "DELETE") || (path.startsWith("blocks/") && method === "DELETE")) {
    await ensureSavedAndBlockedTables(env);
    await limit(env, "unblock:" + user.id, 60, 600);
    const b = await body();
    let entityId = cleanText(b.entity_id || "", 120, "Entity ID");
    let entityKey = cleanText(b.entity_key || "", 120, "Entity key");
    let idVal = cleanText(b.id || "", 120, "ID");
    if (!entityId && !entityKey && !idVal && path.startsWith("blocks/")) {
      idVal = decodeURIComponent(path.slice("blocks/".length));
    }
    if (!entityId && !entityKey && !idVal) throw bad("Missing entity_id, entity_key, or id.", 400);

    const conditions = ["user_id=?"];
    const params = [user.id];
    const subConds = [];
    if (idVal) { subConds.push("id=?"); params.push(idVal); }
    if (entityId) { subConds.push("entity_id=?"); params.push(entityId); }
    if (entityKey) { subConds.push("entity_key=?"); params.push(entityKey); }
    conditions.push("(" + subConds.join(" OR ") + ")");

    await env.DB.prepare(`DELETE FROM blocked_entities WHERE ${conditions.join(" AND ")}`).bind(...params).run();

    try {
      const userRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(user.id).first();
      let state = {};
      try { state = JSON.parse((userRow && userRow.state) || "{}"); } catch {}
      if (state.blocked) {
        if (entityId) delete state.blocked[entityId];
        if (idVal) delete state.blocked[idVal];
      }
      if (state.blockedKeys && entityKey) {
        delete state.blockedKeys[entityKey];
      }
      await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(state), Date.now(), user.id).run();
    } catch (e) {
      console.warn("[Blocked State Sync Warning]", e.message);
    }

    return json({ ok: true, unblocked: true });
  }

  // ===== global Shopping messaging destination (verified owner, zero plaintext phone exposure) =====
  if (path === "me/shopping-destination" && method === "GET") {
    await ensureShoppingDestinationTables(env);
    const dest = await env.DB.prepare(
      "SELECT id, verified_by_user, active FROM shopping_message_destinations WHERE user_id=?"
    ).bind(user.id).first();
    const profileCanon = normalizeShoppingPhone(user.phone);
    const eligible = isShoppingDestOwnerEligible(env, user, profileCanon || getConfiguredShoppingPhone(env));
    return json({
      ok: true,
      eligible,
      verified: Boolean(dest && dest.verified_by_user === 1),
      active: Boolean(dest && dest.active === 1 && dest.verified_by_user === 1),
      has_profile_phone: Boolean(profileCanon),
    });
  }

  if (path === "me/shopping-destination/verify" && method === "POST") {
    await limit(env, "shop_dest_verify:" + user.id, 10, 900);
    const b = await body();
    const result = await verifyAndSyncShoppingDestination(env, user, {
      phone: b && b.use_profile_phone ? undefined : b.phone,
      updateProfilePhone: !(b && b.use_profile_phone),
    });
    return json(result);
  }

  if (path === "me/shopping-destination" && method === "DELETE") {
    await ensureShoppingDestinationTables(env);
    await env.DB.prepare(
      "UPDATE shopping_message_destinations SET active=0, updated_at=? WHERE user_id=?"
    ).bind(Date.now(), user.id).run();
    return json({ ok: true, active: false });
  }

  if (path === "shopping/message" && method === "POST") {
    await ensureConversationsTables(env);
    await ensureModerationTables(env);
    await ensureShoppingDestinationTables(env);
    await limit(env, "shopping_msg:" + user.id, 60, 60);

    const standing = await checkUserModerationStanding(env, user.id);
    if (!standing.allowed) throw bad(standing.reason, 403);

    const dest = await resolveVerifiedShoppingDestination(env);
    if (!dest.ok || !dest.user) {
      return json({
        ok: false,
        verification_required: true,
        error: "Direct seller messaging is unavailable until the store account phone is verified.",
      }, 409);
    }

    const recipient = dest.user;
    const recipientId = recipient.id;
    if (recipientId === user.id) {
      return json({
        ok: false,
        self_recipient: true,
        error: "This listing routes to your own Procinity account. Open Messages to view customer inquiries.",
      }, 400);
    }

    if (await isMessagingBlocked(user.id, recipientId)) {
      throw bad("Messaging is unavailable for this account.", 403);
    }

    const [u1, u2] = user.id < recipientId ? [user.id, recipientId] : [recipientId, user.id];
    let conv = await env.DB.prepare(
      "SELECT * FROM conversations WHERE user1_id=? AND user2_id=?"
    ).bind(u1, u2).first();
    const reused = !!conv;

    if (!conv) {
      const priv = parseMessagingPrivacy(recipient.state);
      if (priv.msg === 2) {
        throw bad("This account does not accept direct messages.", 403);
      }
      if (priv.msg === 1) {
        const follows = await isFollowingForMessaging(user, recipientId, null);
        if (!follows) {
          throw bad("Only followers can start a chat with this account.", 403);
        }
      }
    }

    const b = await body();
    let initialMessage = cleanText(b.initial_message || b.message || b.text || "", 2000, "Message");
    if (initialMessage) {
      const mMod = await moderateTextAndLinks(env, {
        text: initialMessage,
        userId: user.id,
        targetType: "direct_message",
        targetId: user.id,
        contextLabel: "Direct message",
        resolveRedirects: false,
      });
      if (!mMod.allowed) {
        throw bad(mMod.reason || "Message violates Procinity's content safety policy.", mMod.httpStatus || 422);
      }
    }

    const now = Date.now();
    if (!conv) {
      const convId = "conv_" + crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO conversations(id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at) " +
        "VALUES(?,?,?,?,?,?,?,?)"
      ).bind(convId, u1, u2, null, initialMessage || "", now, now, now).run();
      conv = {
        id: convId,
        user1_id: u1,
        user2_id: u2,
        business_id: null,
        last_message_text: initialMessage || "",
        last_message_at: now,
        created_at: now,
        updated_at: now,
      };
    }

    if (initialMessage) {
      const msgId = "msg_" + crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO direct_messages(id, conversation_id, sender_id, recipient_id, text, read_at, created_at) " +
        "VALUES(?,?,?,?,?,NULL,?)"
      ).bind(msgId, conv.id, user.id, recipientId, initialMessage, now).run();
      await env.DB.prepare(
        "UPDATE conversations SET last_message_text=?, last_message_at=?, updated_at=? WHERE id=?"
      ).bind(initialMessage, now, now, conv.id).run();
      conv.last_message_text = initialMessage;
      conv.last_message_at = now;
    }

    await env.DB.prepare(
      "UPDATE direct_messages SET read_at=? WHERE conversation_id=? AND recipient_id=? AND read_at IS NULL"
    ).bind(now, conv.id, user.id).run();

    const msgsRes = await env.DB.prepare(
      "SELECT id, conversation_id, sender_id, recipient_id, text, read_at, created_at " +
      "FROM direct_messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 100"
    ).bind(conv.id).all();

    return json({
      ok: true,
      reused,
      conversation: conv,
      recipient: messagingPublicUser(recipient),
      messages: msgsRes.results || [],
    }, reused ? 200 : 201);
  }

  // ===== direct messaging & user lookup =====
  function messagingPublicUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      name: u.name || "",
      handle: u.handle || "",
      avatar: (u.avatar && typeof u.avatar === "string" && u.avatar.startsWith("/api/images/")) ? u.avatar : "",
      headline: u.headline || "",
      location: u.location || "",
    };
  }
  function parseMessagingPrivacy(stateStr) {
    let st = {};
    try { st = JSON.parse(stateStr || "{}"); } catch {}
    const priv = (st && typeof st.priv === "object" && st.priv) ? st.priv : {};
    return {
      vis: Number(priv.vis || 0),
      msg: Number(priv.msg || 0),
    };
  }
  async function isMessagingBlocked(userA, userB) {
    await ensureSavedAndBlockedTables(env);
    const aKeys = [userA, "usr_" + userA, "ep_" + userA, "ep_usr_" + userA];
    const bKeys = [userB, "usr_" + userB, "ep_" + userB, "ep_usr_" + userB];
    const hit = await env.DB.prepare(
      "SELECT 1 FROM blocked_entities WHERE " +
      "(user_id=? AND (entity_id IN (?,?,?,?) OR entity_key IN (?,?,?,?))) OR " +
      "(user_id=? AND (entity_id IN (?,?,?,?) OR entity_key IN (?,?,?,?))) LIMIT 1"
    ).bind(userA, ...bKeys, ...bKeys, userB, ...aKeys, ...aKeys).first();
    return !!hit;
  }
  async function isFollowingForMessaging(senderUser, recipientId, businessId) {
    const rKeys = [recipientId, "usr_" + recipientId, "ep_" + recipientId, "ep_usr_" + recipientId];
    if (businessId) rKeys.push(businessId, "biz_" + businessId);
    try {
      const st = JSON.parse((senderUser && senderUser.state) || "{}");
      if (st && st.follow && typeof st.follow === "object") {
        for (const k of rKeys) {
          if (st.follow[k]) return true;
        }
      }
    } catch {}
    try {
      const ph = rKeys.map(() => "?").join(",");
      const row = await env.DB.prepare(
        `SELECT 1 FROM user_follows WHERE user_id=? AND (target_id IN (${ph}) OR target_key IN (${ph})) LIMIT 1`
      ).bind(senderUser.id, ...rKeys, ...rKeys).first();
      if (row) return true;
    } catch {}
    return false;
  }

  if (path === "users/lookup" && method === "GET") {
    await ensureModerationTables(env);
    await ensureSavedAndBlockedTables(env);
    await limit(env, "users_lookup:" + user.id, 120, 60);
    const rawQ = cleanText(url.searchParams.get("q") || "", 80, "Search");
    const qNorm = rawQ.replace(/^@/, "").trim().toLowerCase();
    const idLookup = qNorm.replace(/^usr_/, "");
    const selfKeys = [user.id, "usr_" + user.id, "ep_" + user.id, "ep_usr_" + user.id];
    const blockFilterSql =
      "NOT EXISTS (SELECT 1 FROM blocked_entities be WHERE " +
      "((be.user_id=? AND (be.entity_id IN (u.id, 'usr_'||u.id, 'ep_'||u.id, 'ep_usr_'||u.id) OR be.entity_key IN (u.id, 'usr_'||u.id, 'ep_'||u.id, 'ep_usr_'||u.id))) OR " +
      "(be.user_id=u.id AND (be.entity_id IN (?,?,?,?) OR be.entity_key IN (?,?,?,?)))))";

    let rowsRes;
    if (qNorm) {
      const pat = "%" + qNorm.replace(/[!%_]/g, "!$&") + "%";
      rowsRes = await env.DB.prepare(
        "SELECT u.id, u.name, u.handle, u.avatar, u.headline, u.location, u.state " +
        "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
        "WHERE u.id<>? AND COALESCE(ums.is_banned,0)=0 AND " + blockFilterSql + " AND " +
        "(u.id=? OR LOWER(u.handle) LIKE ? ESCAPE '!' OR LOWER(u.name) LIKE ? ESCAPE '!' OR LOWER(u.headline) LIKE ? ESCAPE '!') " +
        "ORDER BY CASE WHEN LOWER(u.handle)=? OR u.id=? THEN 0 ELSE 1 END, u.updated_at DESC LIMIT 30"
      ).bind(user.id, user.id, ...selfKeys, ...selfKeys, idLookup, pat, pat, pat, qNorm, idLookup).all();
    } else {
      rowsRes = await env.DB.prepare(
        "SELECT u.id, u.name, u.handle, u.avatar, u.headline, u.location, u.state " +
        "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
        "WHERE u.id<>? AND COALESCE(ums.is_banned,0)=0 AND " + blockFilterSql + " " +
        "ORDER BY u.updated_at DESC, u.created_at DESC LIMIT 30"
      ).bind(user.id, user.id, ...selfKeys, ...selfKeys).all();
    }

    const users = [];
    for (const u of (rowsRes.results || [])) {
      const priv = parseMessagingPrivacy(u.state);
      if (priv.msg === 2 || priv.vis === 2) continue;
      users.push(messagingPublicUser(u));
      if (users.length >= 15) break;
    }
    return json({ ok: true, users });
  }

  if (path === "conversations" && method === "GET") {
    await ensureConversationsTables(env);
    await limit(env, "conversations_list:" + user.id, 120, 60);

    const rows = await env.DB.prepare(
      "SELECT id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at " +
      "FROM conversations WHERE (user1_id=? OR user2_id=?) AND EXISTS (SELECT 1 FROM direct_messages dm WHERE dm.conversation_id=conversations.id) ORDER BY last_message_at DESC LIMIT 50"
    ).bind(user.id, user.id).all();

    const convList = rows.results || [];
    const otherUserIds = new Set();
    for (const c of convList) {
      const other = c.user1_id === user.id ? c.user2_id : c.user1_id;
      otherUserIds.add(other);
    }

    const userMap = new Map();
    if (otherUserIds.size > 0) {
      const placeholders = Array.from(otherUserIds).map(() => "?").join(",");
      const uRows = await env.DB.prepare(
        `SELECT id, name, handle, avatar, headline, location FROM users WHERE id IN (${placeholders})`
      ).bind(...Array.from(otherUserIds)).all();
      for (const u of (uRows.results || [])) {
        userMap.set(u.id, messagingPublicUser(u));
      }
    }

    const conversations = [];
    for (const c of convList) {
      const otherId = c.user1_id === user.id ? c.user2_id : c.user1_id;
      const unreadRow = await env.DB.prepare(
        "SELECT COUNT(*) as c FROM direct_messages WHERE conversation_id=? AND recipient_id=? AND read_at IS NULL"
      ).bind(c.id, user.id).first();
      conversations.push({
        id: c.id,
        user1_id: c.user1_id,
        user2_id: c.user2_id,
        business_id: c.business_id,
        last_message_text: c.last_message_text || "",
        last_message_at: c.last_message_at || c.created_at,
        created_at: c.created_at,
        updated_at: c.updated_at,
        other_user: userMap.get(otherId) || { id: otherId, name: "Procinity User", handle: "", avatar: "" },
        unread_count: Number(unreadRow?.c || 0),
      });
    }

    return json({ ok: true, conversations });
  }

  if (path === "conversations" && method === "POST") {
    await ensureConversationsTables(env);
    await ensureModerationTables(env);
    await limit(env, "conversations_create:" + user.id, 60, 60);
    const b = await body();
    const rawRecipient = cleanText(b.recipient_id || b.recipient || b.handle || "", 120, "Recipient ID").trim();
    if (!rawRecipient) throw bad("Recipient ID is required.", 400);
    const strippedId = rawRecipient.replace(/^usr_/, "").trim();
    const strippedHandle = rawRecipient.replace(/^@/, "").trim().toLowerCase();
    if (!strippedId && !strippedHandle) throw bad("Recipient ID is required.", 400);
    if (strippedId === user.id || (user.handle && strippedHandle && strippedHandle === String(user.handle).toLowerCase())) {
      throw bad("Cannot message your own account.", 400);
    }

    let recipient = await env.DB.prepare(
      "SELECT u.id, u.name, u.handle, u.avatar, u.headline, u.location, u.state, COALESCE(ums.is_banned,0) AS is_banned " +
      "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id WHERE u.id=?"
    ).bind(strippedId).first();
    if (!recipient && strippedHandle && rawRecipient.indexOf("usr_") !== 0) {
      recipient = await env.DB.prepare(
        "SELECT u.id, u.name, u.handle, u.avatar, u.headline, u.location, u.state, COALESCE(ums.is_banned,0) AS is_banned " +
        "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id WHERE LOWER(u.handle)=LOWER(?)"
      ).bind(strippedHandle).first();
    }
    if (!recipient || Number(recipient.is_banned || 0) === 1) throw bad("Recipient user not found.", 404);
    const recipientId = recipient.id;
    if (recipientId === user.id) throw bad("Cannot message your own account.", 400);

    if (await isMessagingBlocked(user.id, recipientId)) {
      throw bad("Messaging is unavailable for this account.", 403);
    }

    const [u1, u2] = user.id < recipientId ? [user.id, recipientId] : [recipientId, user.id];
    let conv = await env.DB.prepare(
      "SELECT * FROM conversations WHERE user1_id=? AND user2_id=?"
    ).bind(u1, u2).first();

    const now = Date.now();
    const businessId = cleanText(b.business_id || "", 120, "Business ID") || null;
    if (!conv) {
      const priv = parseMessagingPrivacy(recipient.state);
      if (priv.msg === 2) {
        throw bad("This user does not accept direct messages.", 403);
      }
      if (priv.msg === 1) {
        const follows = await isFollowingForMessaging(user, recipientId, businessId);
        if (!follows) {
          throw bad("Only followers can start a chat with this user.", 403);
        }
      }
    }
    let initialMessage = cleanText(b.initial_message || b.message || b.text || "", 2000, "Message");

    if (!conv) {
      const convId = "conv_" + crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO conversations(id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at) " +
        "VALUES(?,?,?,?,?,?,?,?)"
      ).bind(convId, u1, u2, businessId, initialMessage || "", now, now, now).run();
      conv = {
        id: convId,
        user1_id: u1,
        user2_id: u2,
        business_id: businessId,
        last_message_text: initialMessage || "",
        last_message_at: now,
        created_at: now,
        updated_at: now,
      };
    } else if (businessId && !conv.business_id) {
      await env.DB.prepare("UPDATE conversations SET business_id=?, updated_at=? WHERE id=?").bind(businessId, now, conv.id).run();
      conv.business_id = businessId;
    }

    if (initialMessage) {
      const msgId = "msg_" + crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO direct_messages(id, conversation_id, sender_id, recipient_id, text, read_at, created_at) " +
        "VALUES(?,?,?,?,?,NULL,?)"
      ).bind(msgId, conv.id, user.id, recipientId, initialMessage, now).run();
      await env.DB.prepare(
        "UPDATE conversations SET last_message_text=?, last_message_at=?, updated_at=? WHERE id=?"
      ).bind(initialMessage, now, now, conv.id).run();
      conv.last_message_text = initialMessage;
      conv.last_message_at = now;
    }

    // Mark any unread messages from recipient as read
    await env.DB.prepare(
      "UPDATE direct_messages SET read_at=? WHERE conversation_id=? AND recipient_id=? AND read_at IS NULL"
    ).bind(now, conv.id, user.id).run();

    const msgsRes = await env.DB.prepare(
      "SELECT id, conversation_id, sender_id, recipient_id, text, read_at, created_at " +
      "FROM direct_messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 100"
    ).bind(conv.id).all();

    return json({
      ok: true,
      conversation: conv,
      recipient: messagingPublicUser(recipient),
      messages: msgsRes.results || [],
    }, 201);
  }

  if (path.startsWith("conversations/") && !path.includes("/messages") && method === "GET") {
    await ensureConversationsTables(env);
    await limit(env, "conversations_get:" + user.id, 120, 60);
    const convId = decodeURIComponent(path.slice("conversations/".length)).trim();
    if (!convId) throw bad("Conversation ID required.", 400);

    const conv = await env.DB.prepare("SELECT * FROM conversations WHERE id=?").bind(convId).first();
    if (!conv) throw bad("Conversation not found.", 404);
    if (conv.user1_id !== user.id && conv.user2_id !== user.id) {
      throw bad("Access denied.", 403);
    }

    const otherId = conv.user1_id === user.id ? conv.user2_id : conv.user1_id;
    const recipient = await env.DB.prepare(
      "SELECT id, name, handle, avatar, headline, location FROM users WHERE id=?"
    ).bind(otherId).first();

    const now = Date.now();
    await env.DB.prepare(
      "UPDATE direct_messages SET read_at=? WHERE conversation_id=? AND recipient_id=? AND read_at IS NULL"
    ).bind(now, conv.id, user.id).run();

    const msgsRes = await env.DB.prepare(
      "SELECT id, conversation_id, sender_id, recipient_id, text, read_at, created_at " +
      "FROM direct_messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 100"
    ).bind(conv.id).all();

    return json({
      ok: true,
      conversation: conv,
      recipient: recipient ? messagingPublicUser(recipient) : { id: otherId, name: "Procinity User", handle: "", avatar: "" },
      messages: msgsRes.results || [],
    });
  }

  if (path.startsWith("conversations/") && path.endsWith("/messages") && method === "POST") {
    await ensureConversationsTables(env);
    await limit(env, "conversations_msg:" + user.id, 120, 60);
    const parts = path.split("/");
    const convId = decodeURIComponent(parts[1] || "").trim();
    if (!convId) throw bad("Conversation ID required.", 400);

    const conv = await env.DB.prepare("SELECT * FROM conversations WHERE id=?").bind(convId).first();
    if (!conv) throw bad("Conversation not found.", 404);
    if (conv.user1_id !== user.id && conv.user2_id !== user.id) {
      throw bad("Access denied.", 403);
    }

    const b = await body();
    const text = cleanText(b.text || b.message || "", 2000, "Message");
    if (!text) throw bad("Message cannot be empty.", 400);

    const otherId = conv.user1_id === user.id ? conv.user2_id : conv.user1_id;
    if (await isMessagingBlocked(user.id, otherId)) {
      throw bad("Messaging is unavailable for this conversation.", 403);
    }
    const now = Date.now();
    const msgId = "msg_" + crypto.randomUUID();

    await env.DB.prepare(
      "INSERT INTO direct_messages(id, conversation_id, sender_id, recipient_id, text, read_at, created_at) " +
      "VALUES(?,?,?,?,?,NULL,?)"
    ).bind(msgId, conv.id, user.id, otherId, text, now).run();

    await env.DB.prepare(
      "UPDATE conversations SET last_message_text=?, last_message_at=?, updated_at=? WHERE id=?"
    ).bind(text, now, now, conv.id).run();

    return json({
      ok: true,
      message: {
        id: msgId,
        conversation_id: conv.id,
        sender_id: user.id,
        recipient_id: otherId,
        text,
        read_at: null,
        created_at: now,
      },
    }, 201);
  }

  // --- Procinity Founding Membership authenticated endpoints ---
  if (path === "founding/checkout" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "founding_co:" + u.id, 20, 600);
    return json(await createFoundingCheckout(env, u, await body(), request));
  }

  if (path === "founding/verify" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "founding_vf:" + u.id, 30, 600);
    return json(await verifyFoundingCheckout(env, u, await body()));
  }

  if (path === "founding/founder-access" && method === "GET") {
    const u = await requireUser(env, request);
    await limit(env, "founding_fa:" + u.id, 40, 600);
    return json(await getFounderAccess(env, u));
  }

  // --- Procinity Wallet endpoints ---
  if (path === "wallet/dashboard" && method === "GET") {
    const u = await requireUser(env, request);
    return json(await getWalletDashboardPayload(env, u));
  }

  if (path === "wallet/recipients/lookup" && method === "GET") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_lookup:" + u.id, 60, 600);
    return json(await lookupWalletRecipient(env, u.id, url.searchParams.get("q") || ""));
  }

  if (path === "wallet/quote" && method === "POST") {
    const u = await requireUser(env, request);
    return json(await buildWalletQuote(env, u, await body()));
  }

  if (path === "wallet/otp/request" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_otp_req:" + u.id, 10, 900);
    const b = await body();
    return json(await createWalletOtpChallenge(env, u, b.action, sendMail));
  }

  if (path === "wallet/otp/verify" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_otp_ver:" + u.id, 20, 900);
    const b = await body();
    return json(await verifyAndConsumeWalletOtp(env, u.id, b.action, b.challenge_id, b.code, false, request));
  }

  if (path === "wallet/pin" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_pin_set:" + u.id, 10, 900);
    const b = await body();
    return json(
      await setOrUpdateWalletPin(
        env,
        u,
        {
          currentPin: b.current_pin,
          newPin: b.new_pin,
          challengeId: b.challenge_id,
          otpCode: b.otp_code,
          password: b.password,
          checkPasswordFn: checkPw,
        },
        request
      )
    );
  }

  if (path === "wallet/payment-methods" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_pm:" + u.id, 20, 3600);
    return json(await linkWalletPaymentMethod(env, u, await body()), 201);
  }

  if (path.match(/^wallet\/payment-methods\/[^/]+$/) && method === "DELETE") {
    const u = await requireUser(env, request);
    const mid = decodeURIComponent(path.slice("wallet/payment-methods/".length));
    return json(await removeWalletPaymentMethod(env, u, mid));
  }

  if (path === "wallet/requests" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_req:" + u.id, 25, 3600);
    return json(await createPaymentRequest(env, u, await body()), 201);
  }

  if (path.match(/^wallet\/requests\/[^/]+\/respond$/) && method === "POST") {
    const u = await requireUser(env, request);
    const reqId = decodeURIComponent(path.slice("wallet/requests/".length, -"/respond".length));
    const b = await body();
    return json(await respondToPaymentRequest(env, u, reqId, b.action));
  }

  if (path === "wallet/transfer" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_tx:" + u.id, 30, 3600);
    return json(await executeP2PTransfer(env, u, await body(), request));
  }

  if (path === "wallet/deposit" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_dep:" + u.id, 20, 3600);
    return json(await initiateWalletDeposit(env, u, await body(), request));
  }

  if (path === "wallet/withdraw" && method === "POST") {
    const u = await requireUser(env, request);
    await limit(env, "wallet_wdr:" + u.id, 15, 3600);
    return json(await initiateWalletWithdrawal(env, u, await body(), request));
  }

  if (path === "wallet/transactions" && method === "GET") {
    const u = await requireUser(env, request);
    return json(
      await listUserTransactions(env, u, {
        status: url.searchParams.get("status") || "all",
        limit: Number(url.searchParams.get("limit") || 50),
      })
    );
  }

  if (path.match(/^wallet\/transactions\/[^/]+\/receipt$/) && method === "GET") {
    const u = await requireUser(env, request);
    const txId = decodeURIComponent(path.slice("wallet/transactions/".length, -"/receipt".length));
    return json(await getTransactionReceipt(env, u, txId));
  }

  // --- Admin Wallet Management endpoints ---
  if (path === "admin/wallet/overview" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    return json(await adminGetWalletOverview(env));
  }

  if (path === "admin/wallet/accounts" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    return json(
      await adminListWalletAccounts(env, {
        q: url.searchParams.get("q") || "",
        status: url.searchParams.get("status") || "all",
      })
    );
  }

  if (path === "admin/wallet/transactions" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    return json(
      await adminListWalletTransactions(env, {
        status: url.searchParams.get("status") || "all",
        type: url.searchParams.get("type") || "all",
        q: url.searchParams.get("q") || "",
      })
    );
  }

  if (path === "admin/wallet/alerts" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    return json(
      await adminListSecurityAlerts(env, {
        resolved: url.searchParams.get("resolved") || "open",
      })
    );
  }

  if (path.match(/^admin\/wallet\/alerts\/[^/]+\/resolve$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const alertId = decodeURIComponent(path.slice("admin/wallet/alerts/".length, -"/resolve".length));
    const b = await body();
    return json(await adminResolveSecurityAlert(env, u, alertId, b.note));
  }

  if (path.match(/^admin\/wallet\/accounts\/[^/]+\/freeze$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const targetUserId = decodeURIComponent(path.slice("admin/wallet/accounts/".length, -"/freeze".length));
    return json(await adminFreezeOrUnfreezeWallet(env, u, targetUserId, await body()));
  }

  if (path.match(/^admin\/wallet\/withdrawals\/[^/]+\/review$/) && method === "POST") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    const txId = decodeURIComponent(path.slice("admin/wallet/withdrawals/".length, -"/review".length));
    return json(await adminReviewWithdrawal(env, u, txId, await body()));
  }

  if (path === "admin/wallet/audit" && method === "GET") {
    const u = await requireUser(env, request);
    if (!u.is_admin) throw bad("Forbidden: Admin access required.", 403);
    return json(await adminListAuditLog(env));
  }

  throw bad("Not found.", 404);
}

// ---------- entry point ----------
function plain(status, text, headers = {}) {
  return new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // API
    if (path === "/api" || path.startsWith("/api/")) {
      try {
        return await handle(request, env, url, ctx);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        if (e && typeof e.status === "number" && e.status >= 400 && e.status < 600) {
          return json(
            {
              error: e.message || "Request could not be completed.",
              ...(e.code ? { code: e.code } : {}),
              ...(e.extra && typeof e.extra === "object" ? e.extra : {}),
            },
            e.status
          );
        }
        console.error(e && e.stack ? e.stack : e);
        return json({ error: "Something went wrong. Please try again." }, 500);
      }
    }

    // Static files. Normally Cloudflare answers these before this Worker runs;
    // this is the safety net for any request that still reaches the Worker.
    if (request.method !== "GET" && request.method !== "HEAD") {
      return plain(405, "Method not allowed", { allow: "GET, HEAD" });
    }
    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return plain(500, "Static files are not available (the ASSETS binding is missing).");
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(_event, env, ctx) {
    const runAll = Promise.allSettled([
      syncJobs(env, { force: true, verify: false }),
      syncSocialFeed(env, { force: true, maxSources: 10, maxSubrequests: 15 }),
      warmBookingsDirectory(env, { force: false, maxBuckets: 2 }),
      verifyAndSyncDiscoverVideos(env),
      syncPersonalCreatorSocialVideos(env, { force: false, includeDiscovery: true, maxItems: 6 }),
      syncDiscoverSocialSources(env, { maxSources: 4 }),
      syncDiscoverOEmbedSources(env, { maxSources: 8 }),
      syncWikimediaSources(env, { maxSources: 12 }),
    ]);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(runAll);
    } else {
      await runAll;
    }
  },
};
