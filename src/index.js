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
import {
  getLiveHotels,
  getLiveRentals,
  getLiveRestaurants,
  getLiveTrips,
  getLiveServices,
  getLiveFlights,
  findVerifiedRestaurant,
} from "./bookingsProvider.js";
import { getLiveDiscoverReal } from "./discoverProvider.js";
import {
  getDiscoverVideosPayload,
  recordSeenVideos,
  reportUnavailableDiscoverVideo,
  verifyAndSyncDiscoverVideos,
} from "./discoverVideos.js";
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

// ---------- Backblaze B2 S3 storage ----------
const B2_DEFAULT_BUCKET = "procinity-images-2026";
const B2_DEFAULT_ENDPOINT = "https://s3.eu-central-003.backblazeb2.com";
const B2_DEFAULT_REGION = "eu-central-003";
const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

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
  return /^(users|businesses|products)\/[a-zA-Z0-9_\-\/.]+\.(jpg|jpeg|png|webp)$/.test(k);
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

async function b2Fetch({ method, key, body, contentType, env }) {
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

  return fetch(url, {
    method,
    headers: requestHeaders,
    body: method !== "GET" && method !== "HEAD" && payload.length > 0 ? payload : undefined,
  });
}

const _fallbackImages = new Map();

async function b2PutObject(env, key, binaryData, contentType) {
  if (!isAllowedB2Key(key)) throw bad("Invalid storage key.", 400);
  const conf = getB2Config(env);
  if (!conf.isConfigured) {
    if (env.IMAGE_STORE) {
      env.IMAGE_STORE.set(key, { bytes: binaryData, contentType });
    } else {
      _fallbackImages.set(key, { bytes: binaryData, contentType });
    }
    return `/api/images/${key}`;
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
    throw bad("Failed to upload image to Backblaze B2 storage. Check credentials and bucket name.", 502);
  }
  return `/api/images/${key}`;
}

async function b2DeleteObject(env, key) {
  if (!key || !isAllowedB2Key(key)) return;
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
  const match = s.match(/^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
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

async function processImageUpload(env, val, destinationKeyPrefix, label = "Image") {
  if (!val) return "";
  const s = String(val).trim();
  if (s.startsWith("/api/images/")) {
    const k = extractB2Key(s);
    if (!k) throw bad(`${label} has an invalid storage reference.`);
    return `/api/images/${k}`;
  }
  const parsed = parseImageDataUrl(s);
  if (!parsed) {
    throw bad(`${label} is invalid. Pick a valid JPEG, PNG or WebP image.`);
  }
  const key = `${destinationKeyPrefix}-${crypto.randomUUID()}.${parsed.ext}`;
  return await b2PutObject(env, key, parsed.bytes, parsed.contentType);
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
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > IMAGE_MAX_BYTES * 1.4) {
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

async function currentUser(env, request) {
  const token = cookies(request)[COOKIE];
  if (!token) return null;
  const id = await sha256hex(token);
  const row = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?"
  ).bind(id, Date.now()).first();
  return row || null;
}
async function requireUser(env, request) {
  const u = await currentUser(env, request);
  if (!u) throw bad("Please sign in.", 401);
  return u;
}

function isPremiumUser(u) {
  return !!(u && (u.is_premium === 1 || u.is_premium === true || u.plan === "premium"));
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
    business_limit: premium ? BIZ_MAX_PER_USER : BIZ_MAX_FREE,
    created_at: u.created_at,
  };
}
function publicBusiness(b, viewer) {
  const lat = b.latitude != null && b.latitude !== "" && Number.isFinite(Number(b.latitude)) ? Number(b.latitude) : null;
  const lng = b.longitude != null && b.longitude !== "" && Number.isFinite(Number(b.longitude)) ? Number(b.longitude) : null;
  const validCoords = lat !== null && lng !== null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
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
    is_owner: !!(viewer && viewer.id === b.user_id),
    created_at: b.created_at,
    updated_at: b.updated_at,
  };
}
function publicProduct(p, viewer) {
  return {
    id: p.id,
    business_id: p.business_id,
    user_id: p.user_id,
    name: p.name || "",
    description: p.description || "",
    price: Number(p.price),
    currency: p.currency || "USD",
    category: p.category || "",
    condition: p.condition || "New",
    images: safeParseImages(p.images),
    published: !!p.published,
    business_name: p.business_name || "",
    business_category: p.business_category || "",
    business_location: p.business_location || "",
    is_owner: !!(viewer && viewer.id === p.user_id),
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
        "procinity_business_id TEXT NOT NULL DEFAULT ''," +
        "verification_status TEXT NOT NULL DEFAULT 'unverified'," +
        "verification_source TEXT NOT NULL DEFAULT ''," +
        "owner_user_id TEXT," +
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
      ["procinity_business_id", "TEXT DEFAULT ''"],
      ["verification_status", "TEXT DEFAULT 'unverified'"],
      ["verification_source", "TEXT DEFAULT ''"],
      ["owner_user_id", "TEXT"],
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
const LEAD_SOURCES = new Set(["discover", "profile", "video", "manual", "referral"]);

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

  if (method !== "GET" && method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin ? origin !== url.origin : request.headers.get("sec-fetch-site") === "cross-site") throw bad("Blocked request.", 403);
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
    await clearLimit(env, "login:" + email);
    return json(
      { user: publicUser(user), state: JSON.parse(user.state || "{}"), passkeys: await passkeyList(env, user.id) },
      200,
      { "set-cookie": await startSession(env, request, user.id) }
    );
  }

  if (path === "auth/logout" && method === "POST") {
    const token = cookies(request)[COOKIE];
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(await sha256hex(token)).run();
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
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
      if (!user) {
        authStage = "user_create";
        const id = await createUser(env, { email, name: safeDisplayName, googleSub: sub });
        user = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
      }
      if (!user) throw bad("Could not initialize Google user account.", 500);

      authStage = "admin_bootstrap";
      user = await ensureAdminBootstrap(env, user, {
        verified: verifiedGoogleEmail,
        sub,
        email,
      });

      authStage = "session_create";
      let parsedState = {};
      try {
        parsedState = JSON.parse(user.state || "{}");
        if (!parsedState || typeof parsedState !== "object" || Array.isArray(parsedState)) parsedState = {};
      } catch {
        parsedState = {};
      }
      return json(
        { user: publicUser(user), state: parsedState, passkeys: await passkeyList(env, user.id) },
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

    const conf = getB2Config(env);
    if (!conf.isConfigured) {
      const local = env.IMAGE_STORE ? env.IMAGE_STORE.get(key) : _fallbackImages.get(key);
      if (!local) throw bad("Image not found.", 404);
      const headers = {
        "content-type": local.contentType || (key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg"),
        "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      };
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

    const ct = res.headers.get("content-type") || (key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg");
    const headers = {
      "content-type": ct,
      "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    };
    const etag = res.headers.get("etag");
    if (etag) headers["etag"] = etag;
    const cl = res.headers.get("content-length");
    if (cl) headers["content-length"] = cl;

    return new Response(method === "HEAD" ? null : res.body, {
      status: 200,
      headers,
    });
  }

  // --- public business directory & profiles (no session needed) ---
  if (path === "businesses" && method === "GET") {
    await ensureBusinessCoordsColumns(env);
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
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle FROM businesses b LEFT JOIN users u ON u.id=b.user_id" +
      (where.length ? " WHERE " + where.join(" AND ") : "") +
      " ORDER BY b.created_at DESC LIMIT 200";
    const r = await env.DB.prepare(sql).bind(...binds).all();
    const viewer = await currentUser(env, request);
    return json({ businesses: (r.results || []).map((b) => publicBusiness(b, viewer)) });
  }

  const bizPublicMatch = path.match(/^businesses\/([^/]+)$/);
  if (bizPublicMatch && bizPublicMatch[1] !== "my" && method === "GET") {
    await ensureBusinessCoordsColumns(env);
    const id = decodeURIComponent(bizPublicMatch[1]);
    const row = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    if (!row) throw bad("Business not found.", 404);
    const viewer = await currentUser(env, request);
    return json({ business: publicBusiness(row, viewer) });
  }

  // --- public product listings (published only unless viewer is owner; no session needed) ---
  if (path === "products" && method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
    const cond = String(url.searchParams.get("condition") || "").trim();
    const cat = String(url.searchParams.get("category") || "").trim();
    const bizId = String(url.searchParams.get("business_id") || "").trim();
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
      "SELECT p.*, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE " +
      where.join(" AND ") +
      " ORDER BY p.created_at DESC LIMIT 200";
    const r = await env.DB.prepare(sql).bind(...binds).all();
    const viewer = await currentUser(env, request);
    return json({ products: (r.results || []).map((p) => publicProduct(p, viewer)) });
  }

  const prodPublicMatch = path.match(/^products\/([^/]+)$/);
  if (prodPublicMatch && prodPublicMatch[1] !== "my" && method === "GET") {
    const id = decodeURIComponent(prodPublicMatch[1]);
    const row = await env.DB.prepare(
      "SELECT p.*, b.name AS business_name, b.category AS business_category, b.location AS business_location " +
      "FROM products p INNER JOIN businesses b ON b.id=p.business_id WHERE p.id=?"
    ).bind(id).first();
    const viewer = await currentUser(env, request);
    if (!row || (!row.published && (!viewer || viewer.id !== row.user_id))) {
      throw bad("Product not found.", 404);
    }
    return json({ product: publicProduct(row, viewer) });
  }

  if (path === "business-posts" && method === "GET") {
    const bizId = String(url.searchParams.get("business_id") || "").trim();
    if (!bizId) throw bad("Missing business_id.");
    await ensureBusinessPostsTable(env);
    const r = await env.DB.prepare(
      "SELECT * FROM business_posts WHERE business_id=? ORDER BY created_at DESC LIMIT 100"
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
      await syncJobs(env, { force: data.jobs.length === 0, verify: true });
      data = await getPublicJobs(env, { region, q, limit: limitParam, type });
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
    };
    try {
      if (sub === "hotels") {
        return json(await getLiveHotels(env, {
          ...common,
          checkin: sp.get("checkin") || "",
          checkout: sp.get("checkout") || "",
          guests: sp.get("guests") || "",
        }));
      }
      if (sub === "rentals") {
        return json(await getLiveRentals(env, {
          ...common,
          tab: sp.get("tab") || "A",
          vtype: sp.get("vtype") || "",
          checkin: sp.get("checkin") || "",
          checkout: sp.get("checkout") || "",
          guests: sp.get("guests") || "",
        }));
      }
      if (sub === "restaurants") {
        return json(await getLiveRestaurants(env, {
          ...common,
          category: sp.get("category") || "All",
        }));
      }
      if (sub === "trips") {
        return json(await getLiveTrips(env, {
          ...common,
        }));
      }
      if (sub === "services") {
        return json(await getLiveServices(env, {
          ...common,
          category: sp.get("category") || "All",
          minRating: sp.get("minRating") || "Any rating",
        }));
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

  if (path === "discover/real" && method === "GET") {
    const sp = url.searchParams;
    try {
      return json(await getLiveDiscoverReal(env, {
        exclude: sp.get("exclude") || "",
        seed: sp.get("seed") || "",
        limit: sp.get("limit") || "",
        page: sp.get("page") || "",
        offset: sp.get("offset") || "",
        category: sp.get("category") || "",
      }));
    } catch (err) {
      console.error("[Discover Provider Error]", err && err.message ? err.message : err);
      return json({ ok: false, error: "Could not load Discover businesses right now." }, 502);
    }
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
      });
      try {
        const bg = Promise.resolve().then(() => verifyAndSyncDiscoverVideos(env)).catch(() => {});
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(bg);
      } catch {}
      return json(payload);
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
    const defaultLimit = section === "personnel" ? 15 : 20;
    const limitParam = Number(url.searchParams.get("limit") || defaultLimit);
    const offsetParam = Number(url.searchParams.get("offset") || 0);
    const allowAutoRefresh = url.searchParams.get("refresh") !== "0";

    const viewer = await currentUser(env, request);
    const viewerId = viewer ? viewer.id : "";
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

    let data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, seed });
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
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId, seed: data.seed || seed });
          } else if (isStale || (data.total || 0) < 25) {
            scheduleBg(() => syncSocialProfiles(env));
          }
        } else if (section === "community") {
          const hasNoComms = (data.communities || []).length === 0 && !q && !community;
          const hasNoPosts = (data.items || []).length === 0 && !q && !community;
          const missingCommCounts = (data.communities || []).length > 0 && !(data.communities || []).some((c) => c.members_count != null);
          if (hasNoComms || hasNoPosts) {
            if (hasNoComms) await syncSocialCommunities(env);
            if (hasNoPosts) await syncSocialFeed(env, { force: true, maxSources: 8, maxSubrequests: 12 });
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId });
          } else if (isStale || missingCommCounts || missingOrigEngagement || isSocialSyncInProgress()) {
            scheduleBg(async () => {
              if (missingCommCounts) await syncSocialCommunities(env);
              await syncSocialFeed(env, { force: false, maxSources: 10, maxSubrequests: 14 });
            });
          }
        } else {
          const isEmptyExplore = (data.items || []).length === 0 && !q && (data.userPosts || []).length === 0;
          if (isEmptyExplore) {
            await syncSocialFeed(env, { force: true, maxSources: 8, maxSubrequests: 14 });
            data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: offsetParam, viewerId });
          } else if (isStale || missingOrigEngagement || isSocialSyncInProgress()) {
            scheduleBg(() => syncSocialFeed(env, { force: false, maxSources: 12, maxSubrequests: 18 }));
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
    await limit(env, "social_refresh:" + ip, 10, 600);
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
    const source = String(url.searchParams.get("source") || "all").trim().toLowerCase();
    const section = String(url.searchParams.get("section") || "all").trim().toLowerCase();
    const profession = String(url.searchParams.get("profession") || "").trim();
    const community = String(url.searchParams.get("community") || "").trim();
    const seed = String(url.searchParams.get("seed") || "").trim().slice(0, 64);
    const defaultLimit = section === "personnel" ? 15 : 20;
    const limitParam = Number(url.searchParams.get("limit") || defaultLimit);
    let syncRes = null;
    try {
      if (section === "personnel") {
        syncRes = { profiles: (await syncSocialProfiles(env)).length };
      } else if (section === "community") {
        const comms = await syncSocialCommunities(env);
        const feedRes = await syncSocialFeed(env, { force: true, maxSources: 10, maxSubrequests: 14 });
        syncRes = { communities: comms.length, ...feedRes };
      } else if (section !== "following") {
        syncRes = await syncSocialFeed(env, { force: true, maxSources: 12, maxSubrequests: 18 });
      }
    } catch (err) {
      syncRes = { ok: false, error: err && err.message ? err.message : "Refresh failed" };
    }
    const viewer = await currentUser(env, request);
    const viewerId = viewer ? viewer.id : "";
    const data = await getPublicSocialFeed(env, { q, source, section, profession, community, limit: limitParam, offset: 0, viewerId, seed });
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
    return json({ user: publicUser(user), state: JSON.parse(user.state || "{}"), passkeys: await passkeyList(env, user.id) });
  }

  if (path === "me" && method === "PATCH") {
    const b = await body();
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
    }
    if ("location" in b) f.location = cleanText(b.location, 80, "Location");
    if ("handle" in b) {
      const h = String(b.handle || "").toLowerCase().replace(/^@/, "");
      if (!/^[a-z0-9_.]{3,24}$/.test(h)) throw bad("Username must be 3 to 24 letters, numbers, dots or underscores.");
      if (await env.DB.prepare("SELECT 1 FROM users WHERE handle=? AND id<>?").bind(h, user.id).first()) throw bad("That username is taken.", 409);
      f.handle = h;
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
        f.avatar = `/api/images/${k}`;
        if (user.avatar && user.avatar !== f.avatar) {
          oldAvatarToDelete = extractB2Key(user.avatar);
        }
      } else {
        const uploaded = await processImageUpload(env, a, `users/${user.id}/avatar`, "Profile photo");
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
    const url = await processImageUpload(env, data, prefix, "Upload");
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
    const oldAvatarKey = extractB2Key(user.avatar);
    const userBizs = await env.DB.prepare("SELECT logo, images FROM businesses WHERE user_id=?").bind(user.id).all();
    const userProds = await env.DB.prepare("SELECT images FROM products WHERE user_id=?").bind(user.id).all();
    const userPosts = await env.DB.prepare("SELECT image FROM business_posts WHERE user_id=?").bind(user.id).all();

    await env.DB.batch([
      env.DB.prepare("DELETE FROM business_posts WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM products WHERE user_id=?").bind(user.id),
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

    return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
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
  const _paymentsReadyDbs = new WeakSet();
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
    const r = await env.DB.prepare(
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.user_id=? ORDER BY b.created_at DESC"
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
          logoUrl = `/api/images/${k}`;
        } else {
          logoUrl = await processImageUpload(env, rawLogo, `businesses/${id}/logo`, "Logo");
          const lk = extractB2Key(logoUrl);
          if (lk) newlyUploadedKeys.push(lk);
        }
      }

      for (const rawImg of rawImages) {
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          galleryUrls.push(`/api/images/${k}`);
        } else {
          const uploaded = await processImageUpload(env, rawImg, `businesses/${id}/gallery`, "Business image");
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
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    return json({ business: publicBusiness(fresh, user) }, 201);
  }

  const bizMatch = path.match(/^businesses\/([^/]+)$/);
  if (bizMatch && bizMatch[1] !== "my" && (method === "PATCH" || method === "DELETE")) {
    await ensureBusinessCoordsColumns(env);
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
      const oldPosts = await env.DB.prepare("SELECT image FROM business_posts WHERE business_id=?").bind(id).all();
      await env.DB.batch([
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
        f.logo = `/api/images/${k}`;
        if (existing.logo && existing.logo !== f.logo) {
          oldLogoKeyToDelete = extractB2Key(existing.logo);
        }
      } else {
        const uploadedLogo = await processImageUpload(env, rawLogo, `businesses/${id}/logo`, "Logo");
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
          newUrls.push(`/api/images/${k}`);
        } else {
          const uploaded = await processImageUpload(env, item, `businesses/${id}/gallery`, "Business image");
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
      "SELECT b.*, u.name AS owner_name, u.handle AS owner_handle FROM businesses b LEFT JOIN users u ON u.id=b.user_id WHERE b.id=?"
    ).bind(id).first();
    return json({ business: publicBusiness(fresh, user) });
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
        "FROM discover_videos WHERE procinity_business_id=? ORDER BY created_at DESC"
      ).bind(bizId).all();
      return json({ ok: true, videos: r.results || [] });
    }

    await limit(env, "biz_vid:" + user.id, 40, 3600);
    const b = await body();
    const caption = cleanText(b.caption, 240, "Caption");
    if (!caption) throw bad("Enter a video caption.");
    const videoUrl = cleanHttpUrl(b.video_url, "Video URL", true);
    let thumbUrl = "";
    if (b.thumbnail_url) {
      const rawThumb = String(b.thumbnail_url).trim();
      if (rawThumb.startsWith("data:image/")) {
        thumbUrl = await processImageUpload(env, rawThumb, `businesses/${bizId}/videos/thumb`, "Video thumbnail");
      } else {
        thumbUrl = cleanVideoThumbUrl(rawThumb);
      }
    } else {
      const bizImgs = safeParseImages(biz.images);
      thumbUrl = bizImgs[0] || biz.logo || "";
    }
    const category = cleanText(b.category || biz.category || "Shops", 40, "Category") || "Shops";
    const location = cleanText(b.location || biz.location || "", 100, "Location");
    const durationSec = Math.max(1, Math.min(600, Math.round(Number(b.duration_sec) || 15)));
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
      720,
      1280,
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
      return json({ ok: true });
    }

    const b = await body();
    const f = {};
    if ("caption" in b) {
      f.caption = cleanText(b.caption, 240, "Caption");
      if (!f.caption) throw bad("Caption cannot be empty.");
    }
    if ("video_url" in b) {
      f.video_url = cleanHttpUrl(b.video_url, "Video URL", true);
      f.video_url_low = f.video_url;
      f.source_url = f.video_url;
      f.mime_type = /\.webm(\?|$)/i.test(f.video_url) ? "video/webm" : "video/mp4";
    }
    if ("thumbnail_url" in b) {
      const rawThumb = String(b.thumbnail_url || "").trim();
      if (!rawThumb) {
        f.thumbnail_url = "";
      } else if (rawThumb.startsWith("data:image/")) {
        f.thumbnail_url = await processImageUpload(env, rawThumb, `businesses/${bizId}/videos/thumb`, "Video thumbnail");
      } else {
        f.thumbnail_url = cleanVideoThumbUrl(rawThumb);
      }
    }
    if ("category" in b) f.category = cleanText(b.category, 40, "Category") || "Shops";
    if ("location" in b) f.location = cleanText(b.location, 100, "Location");
    if ("duration_sec" in b) f.duration_sec = Math.max(1, Math.min(600, Math.round(Number(b.duration_sec) || 15)));
    if ("status" in b) {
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

  const bizAnalyticsMatch = path.match(/^businesses\/([^/]+)\/video-analytics$/);
  if (bizAnalyticsMatch && method === "GET") {
    await ensureDiscoverVideoBusinessSchema(env);
    await ensureDiscoverVideoAnalyticsTable(env);
    const bizId = decodeURIComponent(bizAnalyticsMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to view analytics for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Video Analytics is a Procinity Premium feature." }, 403);
    }

    const videosRes = await env.DB.prepare(
      "SELECT id, caption, thumbnail_url, status, created_at FROM discover_videos WHERE procinity_business_id=? ORDER BY created_at DESC"
    ).bind(bizId).all();
    const vids = videosRes.results || [];

    const aggRow = await env.DB.prepare(
      "SELECT COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=?"
    ).bind(bizId).first();

    const perVideoRes = await env.DB.prepare(
      "SELECT video_id, COALESCE(SUM(qualified_view),0) AS qualified_views, COUNT(DISTINCT viewer_key) AS unique_viewers, COALESCE(SUM(watch_duration_sec),0) AS total_watch_sec, COALESCE(SUM(liked),0) AS likes, COALESCE(SUM(commented),0) AS comments, COALESCE(SUM(profile_visit),0) AS profile_visits " +
      "FROM discover_video_analytics WHERE business_id=? GROUP BY video_id"
    ).bind(bizId).all();

    const perMap = new Map();
    for (const r of (perVideoRes.results || [])) {
      perMap.set(r.video_id, r);
    }

    const qViews = Number(aggRow?.qualified_views || 0);
    const totalWatch = Number(aggRow?.total_watch_sec || 0);
    const summary = {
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
    });

    return json({ ok: true, summary, videos: videoBreakdown });
  }

  const bizLeadsMatch = path.match(/^businesses\/([^/]+)\/leads$/);
  if (bizLeadsMatch && (method === "GET" || method === "POST")) {
    await ensureBusinessLeadsTable(env);
    const bizId = decodeURIComponent(bizLeadsMatch[1]);
    const biz = await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bizId).first();
    if (!biz) throw bad("Business not found.", 404);
    if (biz.user_id !== user.id) throw bad("You do not have permission to manage leads for this business.", 403);
    if (!isPremiumUser(user)) {
      return json({ ok: false, premium_required: true, error: "Leads & Conversions is a Procinity Premium feature." }, 403);
    }

    if (method === "GET") {
      const r = await env.DB.prepare(
        "SELECT id, business_id, customer_name, customer_email, customer_phone, source, inquiry_text, status, notes, created_at, updated_at " +
        "FROM business_leads WHERE business_id=? ORDER BY created_at DESC"
      ).bind(bizId).all();
      const leads = r.results || [];
      const total = leads.length;
      const newCount = leads.filter((l) => l.status === "New").length;
      const contactedCount = leads.filter((l) => l.status === "Contacted").length;
      const interestedCount = leads.filter((l) => l.status === "Interested").length;
      const convertedCount = leads.filter((l) => l.status === "Converted").length;
      const closedCount = leads.filter((l) => l.status === "Closed").length;
      const conversionRate = total > 0 ? Math.round((convertedCount / total) * 1000) / 10 : 0;
      return json({
        ok: true,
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
      return json({ ok: false, premium_required: true, error: "Leads & Conversions is a Procinity Premium feature." }, 403);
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
    const uploadedImages = [];
    const newlyUploadedKeys = [];
    try {
      for (const rawImg of rawImages) {
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          uploadedImages.push(`/api/images/${k}`);
        } else {
          const uploaded = await processImageUpload(env, rawImg, `products/${id}/img`, "Product image");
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
          newUrls.push(`/api/images/${k}`);
        } else {
          const uploaded = await processImageUpload(env, item, `products/${id}/img`, "Product image");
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
    let imageUrl = "";
    let uploadedKey = null;
    try {
      if (b.image) {
        const rawImg = String(b.image).trim();
        if (rawImg.startsWith("/api/images/")) {
          const k = extractB2Key(rawImg);
          if (!k || !k.startsWith(`users/${user.id}/`)) throw bad("You do not have permission to use this image reference.", 403);
          imageUrl = `/api/images/${k}`;
        } else {
          imageUrl = await processImageUpload(env, rawImg, `businesses/${businessId}/posts/${id}`, "Post image");
          uploadedKey = extractB2Key(imageUrl);
        }
      }
      const now = Date.now();
      await env.DB.prepare(
        "INSERT INTO business_posts(id,business_id,user_id,content,image,created_at,updated_at) VALUES(?,?,?,?,?,?,?)"
      ).bind(id, businessId, user.id, content, imageUrl, now, now).run();
    } catch (err) {
      if (uploadedKey) await b2DeleteObject(env, uploadedKey);
      throw err;
    }

    const fresh = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(id).first();
    return json({ post: publicBusinessPost(fresh, user) }, 201);
  }

  const bizPostMatch = path.match(/^business-posts\/([^/]+)$/);
  if (bizPostMatch && method === "DELETE") {
    await ensureBusinessPostsTable(env);
    const id = decodeURIComponent(bizPostMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(id).first();
    if (!existing) throw bad("Post not found.", 404);
    if (existing.user_id !== user.id) throw bad("You do not have permission to delete this post.", 403);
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

  // ===== direct messaging & conversations =====
  if (path === "conversations" && method === "GET") {
    await ensureConversationsTables(env);
    await limit(env, "conversations_list:" + user.id, 120, 60);

    const rows = await env.DB.prepare(
      "SELECT id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at " +
      "FROM conversations WHERE user1_id=? OR user2_id=? ORDER BY last_message_at DESC LIMIT 50"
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
        userMap.set(u.id, publicUser(u));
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
    await limit(env, "conversations_create:" + user.id, 60, 60);
    const b = await body();
    let recipientId = cleanText(b.recipient_id || "", 120, "Recipient ID");
    recipientId = recipientId.replace(/^usr_/, "").trim();
    if (!recipientId) throw bad("Recipient ID is required.", 400);
    if (recipientId === user.id) throw bad("Cannot message your own account.", 400);

    const recipient = await env.DB.prepare(
      "SELECT id, name, handle, avatar, headline, location FROM users WHERE id=?"
    ).bind(recipientId).first();
    if (!recipient) throw bad("Recipient user not found.", 404);

    const [u1, u2] = user.id < recipientId ? [user.id, recipientId] : [recipientId, user.id];
    let conv = await env.DB.prepare(
      "SELECT * FROM conversations WHERE user1_id=? AND user2_id=?"
    ).bind(u1, u2).first();

    const now = Date.now();
    const businessId = cleanText(b.business_id || "", 120, "Business ID") || null;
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
      recipient: publicUser(recipient),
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
      recipient: recipient ? publicUser(recipient) : { id: otherId, name: "Procinity User", handle: "", avatar: "" },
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
    ]);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(runAll);
    } else {
      await runAll;
    }
  },
};
