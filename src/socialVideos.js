// Social Video Recommendation & Gradual Rollout Engine
// Strictly data-driven transition from verified commercial-safe external creators
// (Wikimedia Commons, PeerTube Federation) to genuine Procinity user-uploaded videos.

import crypto from "node:crypto";
import { APPROVED_DISCOVER_VIDEOS } from "./discoverVideos.js";
import {
  MODERATION_RULE_VERSION,
  assertPublicHttpUrl,
  deterministicTextCheck,
  normalizeAndInspectUrls,
  moderateExternalSocialItem,
} from "./contentModeration.js";

export const SOCIAL_VIDEO_BOT_UA = "ProcinitySocialBot/1.0 (https://procinity.app; social@procinity.app)";
export const SOCIAL_VIDEO_SYNC_INTERVAL_MS = 30 * 60 * 1000;
export const SOCIAL_VIDEO_HISTORY_TTL_MS = 12 * 60 * 60 * 1000;
export const MIN_SOCIAL_VIDEO_SHORT_EDGE = 720;

const TOPIC_CATEGORIES = new Set([
  "boutiques_fashion",
  "restaurants_dining",
  "hotels_travel",
  "business_products",
  "lifestyle_entertainment",
]);

const TOPIC_LABELS = Object.freeze({
  boutiques_fashion: "Boutiques & Fashion",
  restaurants_dining: "Dining & Culinary",
  hotels_travel: "Hotels & Travel",
  business_products: "Business & Products",
  lifestyle_entertainment: "Lifestyle & Culture",
});

const TOPIC_WEIGHTS = Object.freeze({
  boutiques_fashion: 1.35,
  restaurants_dining: 1.35,
  hotels_travel: 1.25,
  business_products: 1.15,
  lifestyle_entertainment: 1.15,
});

const REGION_WEIGHTS = Object.freeze({
  africa: 1.32,
  europe: 1.24,
  north_america: 1.24,
  global: 1.0,
});

const ALLOWED_PEERTUBE_LICENSES = new Set([1, 2, 7]); // Attribution, Attribution-ShareAlike, Public Domain Dedication
const PROHIBITED_EMBED_HOSTS_RX = /(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|vimeo\.com|dailymotion\.com|dai\.ly)/i;
const NEGATIVE_CONTENT_RX = /\b(war|bomb|missile|military|protest|riot|election|parliament|politic|corpse|funeral|accident|crash|crime|murder|police|arrest|minecraft|roblox|fortnite|valorant|stream vod|podcast|lecture|webinar|sermon|19\d\d|194\d|195\d|196\d|newsreel|archival|black and white)\b/i;

const ensuredDbs = new WeakSet();
const seededDbs = new WeakSet();
let _syncVideosPromise = null;
let _lastVideoSyncAt = 0;

function cleanText(s, maxLen = 280) {
  return String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function hashId(prefix, input) {
  const digest = crypto.createHash("sha256").update(String(input || "")).digest("hex").slice(0, 18);
  return `${prefix}${digest}`;
}

export function isSafeHttpsStreamUrl(url) {
  if (typeof url !== "string") return false;
  const s = url.trim();
  if (!/^https:\/\/[^\s"'<>]+$/i.test(s)) return false;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return false;
    if (PROHIBITED_EMBED_HOSTS_RX.test(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isValidLocalMediaUrl(url) {
  if (typeof url !== "string") return false;
  const s = url.trim();
  return s.startsWith("/api/videos/") || s.startsWith("/api/images/") || s.startsWith("/assets/");
}

export function isPlayableSocialVideoUrl(url) {
  return isSafeHttpsStreamUrl(url) || (typeof url === "string" && url.trim().startsWith("/api/videos/"));
}

export function isPlayableSocialThumbUrl(url) {
  return isSafeHttpsStreamUrl(url) || isValidLocalMediaUrl(url);
}

export function canonicalizeVideoUrl(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (s.startsWith("/")) return s.split("#")[0];
  try {
    const u = new URL(s);
    u.hash = "";
    u.search = "";
    return `${u.protocol}//${u.host.toLowerCase()}${u.pathname}`;
  } catch {
    return s.split("?")[0].split("#")[0].toLowerCase();
  }
}

export function normalizeSocialTopic(rawCategory = "", textHint = "") {
  const cat = String(rawCategory || "").trim().toLowerCase();
  const hay = `${cat} ${String(textHint || "")}`.toLowerCase();

  if (TOPIC_CATEGORIES.has(cat)) return cat;
  if (/\bboutique\s+hotel\b/.test(hay)) {
    return "hotels_travel";
  }
  if (
    /boutique|fashion|runway|couture|apparel|sneaker|footwear|jewelry|jewellery|garment|dress|saree|knitwear|swimwear|lookbook/.test(
      hay
    )
  ) {
    return "boutiques_fashion";
  }
  if (
    /restaurant|bakery|bakeries|dining|meal|plated|dish|food|bistro|chef|cuisine|sushi|pizza|coffee|espresso|cocktail|patisserie|cupcake|popcorn|kitchen|platter/.test(
      hay
    )
  ) {
    return "restaurants_dining";
  }
  if (/hotel|resort|safari|lodge|villa|suite|inn|hospitality|beachfront|travel|promenade|waterfront|canal|harbour/.test(hay)) {
    return "hotels_travel";
  }
  if (/festival|concert|music|lifestyle|nightlife|entertainment|lounge|culture|showroom|art|cinema|dinner show/.test(hay)) {
    return "lifestyle_entertainment";
  }
  if (/shop|store|market|supermarket|product|service|artisan|mercantile|retail|showroom|workshop|cheese|grocery/.test(hay)) {
    return "business_products";
  }
  return "business_products";
}

export function classifyMacroRegion(location = "", textHint = "") {
  const hay = `${String(location || "")} ${String(textHint || "")}`.toLowerCase();
  if (
    /\b(nigeria|lagos|ikeja|abuja|uganda|kampala|murchison|kenya|nairobi|mombasa|south africa|cape town|johannesburg|durban|rwanda|kigali|ghana|accra|cape coast|egypt|cairo|alexandria|morocco|marrakech|casablanca|tanzania|zanzibar|arusha|senegal|dakar|ethiopia|addis ababa|tunisia|namibia|botswana|zambia|africa)\b/.test(
      hay
    )
  ) {
    return "africa";
  }
  if (
    /\b(italy|milan|rome|florence|venice|france|paris|dole|beynost|lyon|uk|united kingdom|london|manchester|edinburgh|spain|madrid|barcelona|portugal|lisbon|funchal|madeira|porto|belgium|brussels|antwerp|germany|berlin|munich|neckarsulm|berchtesgaden|netherlands|amsterdam|utrecht|woerden|austria|vienna|velden|finland|helsinki|iceland|reykjavik|switzerland|zurich|geneva|greece|athens|sweden|stockholm|lund|denmark|copenhagen|ireland|dublin|europe)\b/.test(
      hay
    )
  ) {
    return "europe";
  }
  if (
    /\b(united states|usa|new york|nyc|brooklyn|manhattan|miami|los angeles|california|chicago|atlanta|tampa|portland|seattle|austin|houston|dallas|las vegas|san francisco|boston|washington|petaluma|boonville|gatlinburg|little river|, ny\b|, ca\b|, il\b|, ga\b|, fl\b|, nv\b|, or\b|, tn\b|, tx\b|, ma\b|, wa\b)\b/.test(
      hay
    )
  ) {
    return "north_america";
  }
  return "global";
}

function isOpenCommercialLicense(licRaw = "") {
  const l = String(licRaw || "").trim();
  if (!l) return false;
  if (/nc|nd|non-commercial|no-deriv|all rights|fair use|copyrighted/i.test(l)) return false;
  return /\b(cc0|cc-by|cc by|cc-by-sa|cc by-sa|public domain|pd|pdm|attribution)\b/i.test(l);
}

function isOwnerVisibleToViewer(ownerStateJson, { isSelf = false, viewerFollows = false } = {}) {
  if (isSelf) return true;
  if (!ownerStateJson) return true;
  let st = null;
  try {
    st = typeof ownerStateJson === "string" ? JSON.parse(ownerStateJson || "{}") : ownerStateJson;
  } catch {
    st = null;
  }
  if (!st || typeof st !== "object") return true;
  if (st.priv === true) return false;
  if (st.priv && typeof st.priv === "object") {
    const vis = Number(st.priv.vis);
    if (vis === 2) return false;
    if (vis === 1) return Boolean(viewerFollows);
  }
  return true;
}

// Curated lifestyle/entertainment & regional commercial showcase entries verified directly from PeerTube/Wikimedia
// to enrich the initial Social creator pool alongside mapped commercial showcase entries.
const SUPPLEMENTAL_SOCIAL_CURATED_VIDEOS = [
  {
    id: "sv_wm_147678741",
    sourceProvider: "wikimedia_commons",
    externalId: "147678741",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm",
    title: "Coastal Seafood Dining Table",
    caption: "Fresh California coastal seafood dining and harborfront patio atmosphere.",
    topicCategory: "restaurants_dining",
    regionMacro: "north_america",
    location: "Fort Bragg, CA",
    thumbnailUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm/1280px-Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm.jpg",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/19/Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm/Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm.720p.vp9.webm",
    videoUrlLow: "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/19/Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm/Princess_Seafood_Restaurant_-_April_2024_-_Sarah_Stierch_02.webm.720p.vp9.webm",
    mimeType: "video/webm",
    width: 1280,
    height: 720,
    durationSec: 18,
    authorName: "Sarah Stierch",
    authorHandle: "sarahstierch.commons",
    licenseName: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0",
    rightsBasis: "CC BY 4.0 — commercial streaming permitted with creator attribution.",
  },
];

function buildInitialSeedCatalog() {
  const mapped = [];
  for (const v of APPROVED_DISCOVER_VIDEOS) {
    if (!v || !isPlayableSocialVideoUrl(v.videoUrl) || !isPlayableSocialThumbUrl(v.thumbnailUrl)) continue;
    if (!isOpenCommercialLicense(v.licenseName || "CC BY")) continue;
    const topicCategory = normalizeSocialTopic(
      v.category,
      `${v.caption || ""} ${v.businessName || ""} ${v.sourceTitle || ""}`
    );
    const regionMacro = classifyMacroRegion(v.location, `${v.caption || ""} ${v.sourceTitle || ""}`);
    const canonicalVideo = canonicalizeVideoUrl(v.videoUrl);
    const baseKey = `socvid:${v.sourceProvider}:${v.id}:${canonicalVideo}`;
    mapped.push({
      id: `svid_${String(v.id)}`,
      sourceProvider: String(v.sourceProvider || "wikimedia_commons"),
      externalId: String(v.pageId || v.id),
      dedupeKey: baseKey,
      canonicalVideoUrl: canonicalVideo,
      videoUrl: v.videoUrl,
      videoUrlLow: v.videoUrlLow || v.videoUrl,
      mimeType: v.mimeType || "video/webm",
      thumbnailUrl: v.thumbnailUrl,
      sourceUrl: v.sourceUrl || "",
      title: cleanText(v.businessName || v.sourceTitle || "", 120),
      caption: cleanText(v.caption || "", 360),
      topicCategory,
      regionMacro,
      location: cleanText(v.location || "", 100),
      authorName: cleanText(v.author || v.businessName || "Creator", 100),
      authorHandle: cleanText(String(v.author || "creator").toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 32), 60),
      authorAvatar: "",
      creatorUrl: v.businessUrl || v.sourceUrl || "",
      licenseName: cleanText(v.licenseName || "CC BY 4.0", 80),
      licenseUrl: v.licenseUrl || "",
      rightsBasis: cleanText(v.rightsBasis || "Verified open commercial-safe creator license", 200),
      width: Number(v.width) || 1280,
      height: Number(v.height) || 720,
      durationSec: Math.max(5, Number(v.durationSec) || 20),
      origLikes: null,
      origComments: null,
      ownerUserId: "",
      procinityBusinessId: "",
    });
  }
  for (const s of SUPPLEMENTAL_SOCIAL_CURATED_VIDEOS) {
    if (!isPlayableSocialVideoUrl(s.videoUrl) || !isPlayableSocialThumbUrl(s.thumbnailUrl)) continue;
    const canonicalVideo = canonicalizeVideoUrl(s.videoUrl);
    mapped.push({
      ...s,
      dedupeKey: `socvid:${s.sourceProvider}:${s.id}:${canonicalVideo}`,
      canonicalVideoUrl: canonicalVideo,
      authorAvatar: "",
      creatorUrl: s.sourceUrl || "",
      origLikes: null,
      origComments: null,
      ownerUserId: "",
      procinityBusinessId: "",
    });
  }
  return deduplicateSocialVideoPool(mapped);
}

const INITIAL_SOCIAL_VIDEO_SEED = buildInitialSeedCatalog();

export async function ensureSocialVideoTables(env) {
  if (!env || !env.DB || ensuredDbs.has(env.DB)) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS social_videos (
      id TEXT PRIMARY KEY,
      source_provider TEXT NOT NULL,
      external_id TEXT NOT NULL DEFAULT '',
      dedupe_key TEXT NOT NULL UNIQUE,
      canonical_video_url TEXT NOT NULL,
      video_url TEXT NOT NULL,
      video_url_low TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT 'video/webm',
      thumbnail_url TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      topic_category TEXT NOT NULL DEFAULT 'business_products',
      region_macro TEXT NOT NULL DEFAULT 'global',
      location TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '',
      author_handle TEXT NOT NULL DEFAULT '',
      author_avatar TEXT NOT NULL DEFAULT '',
      creator_url TEXT NOT NULL DEFAULT '',
      license_name TEXT NOT NULL DEFAULT '',
      license_url TEXT NOT NULL DEFAULT '',
      rights_basis TEXT NOT NULL DEFAULT '',
      width INTEGER NOT NULL DEFAULT 1280,
      height INTEGER NOT NULL DEFAULT 720,
      duration_sec INTEGER NOT NULL DEFAULT 20,
      orig_likes INTEGER,
      orig_comments INTEGER,
      owner_user_id TEXT NOT NULL DEFAULT '',
      procinity_business_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      moderation_version INTEGER NOT NULL DEFAULT 1,
      failure_count INTEGER NOT NULL DEFAULT 0,
      last_verified_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_social_videos_status_provider ON social_videos(status, source_provider, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_social_videos_canon ON social_videos(canonical_video_url)",
    `CREATE TABLE IF NOT EXISTS social_video_history (
      viewer_key TEXT NOT NULL,
      video_id TEXT NOT NULL,
      seen_at INTEGER NOT NULL,
      PRIMARY KEY (viewer_key, video_id)
    )`,
    "CREATE INDEX IF NOT EXISTS idx_social_video_history_seen ON social_video_history(viewer_key, seen_at DESC)",
  ];
  for (const sql of stmts) {
    await env.DB.prepare(sql).run();
  }
  ensuredDbs.add(env.DB);
}

export async function ensureSocialVideosSeeded(env) {
  if (!env || !env.DB) return false;
  await ensureSocialVideoTables(env);
  if (seededDbs.has(env.DB)) return true;

  const existing = await env.DB.prepare("SELECT COUNT(*) AS n FROM social_videos WHERE status='active'").first().catch(() => null);
  if (existing && Number(existing.n || 0) >= INITIAL_SOCIAL_VIDEO_SEED.length) {
    seededDbs.add(env.DB);
    return true;
  }

  const now = Date.now();
  const upsertSql = `INSERT INTO social_videos (
    id, source_provider, external_id, dedupe_key, canonical_video_url,
    video_url, video_url_low, mime_type, thumbnail_url, source_url,
    title, caption, topic_category, region_macro, location,
    author_name, author_handle, author_avatar, creator_url,
    license_name, license_url, rights_basis,
    width, height, duration_sec, orig_likes, orig_comments,
    owner_user_id, procinity_business_id,
    status, moderation_status, moderation_version, failure_count, last_verified_at, created_at, updated_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active','approved',?,0,?,?,?)
  ON CONFLICT(dedupe_key) DO UPDATE SET
    video_url=excluded.video_url,
    video_url_low=excluded.video_url_low,
    thumbnail_url=excluded.thumbnail_url,
    topic_category=excluded.topic_category,
    region_macro=excluded.region_macro,
    last_verified_at=excluded.last_verified_at,
    updated_at=excluded.updated_at
  WHERE social_videos.status NOT IN ('moderation_blocked', 'unavailable')`;

  const stmts = [];
  for (let i = 0; i < INITIAL_SOCIAL_VIDEO_SEED.length; i++) {
    const v = INITIAL_SOCIAL_VIDEO_SEED[i];
    const ts = now - i * 3600_000;
    const srcProv = v.source_provider || v.sourceProvider || "wikimedia_commons";
    const canonUrl = v.canonical_video_url || v.canonicalVideoUrl || canonicalizeVideoUrl(v.video_url || v.videoUrl);
    const dedupeKey = v.dedupe_key || v.dedupeKey || `socvid:${srcProv}:${v.id}:${canonUrl}`;
    stmts.push(
      env.DB.prepare(upsertSql).bind(
        v.id,
        srcProv,
        v.external_id || v.externalId || "",
        dedupeKey,
        canonUrl,
        v.video_url || v.videoUrl || "",
        v.video_url_low || v.videoUrlLow || v.video_url || v.videoUrl || "",
        v.mime_type || v.mimeType || "video/webm",
        v.thumbnail_url || v.thumbnailUrl || "",
        v.source_url || v.sourceUrl || "",
        v.title || "",
        v.caption || "",
        v.topic_category || v.topicCategory || "business_products",
        v.region_macro || v.regionMacro || "global",
        v.location || "",
        v.author_name || v.authorName || "Creator",
        v.author_handle || v.authorHandle || "",
        v.author_avatar || v.authorAvatar || "",
        v.creator_url || v.creatorUrl || "",
        v.license_name || v.licenseName || "CC BY",
        v.license_url || v.licenseUrl || "",
        v.rights_basis || v.rightsBasis || "",
        v.width || 1280,
        v.height || 720,
        v.duration_sec || v.durationSec || 20,
        v.orig_likes ?? v.origLikes ?? null,
        v.orig_comments ?? v.origComments ?? null,
        v.owner_user_id || v.ownerUserId || "",
        v.procinity_business_id || v.procinityBusinessId || "",
        MODERATION_RULE_VERSION,
        now,
        ts,
        now
      )
    );
  }
  for (let i = 0; i < stmts.length; i += 25) {
    await env.DB.batch(stmts.slice(i, i + 25));
  }
  seededDbs.add(env.DB);
  return true;
}

export function normalizeSocialVideoRecord(row) {
  if (!row || typeof row !== "object") return null;
  const videoUrl = String(row.video_url || row.videoUrl || "").trim();
  const thumbUrl = String(row.thumbnail_url || row.thumbnailUrl || "").trim();
  if (!isPlayableSocialVideoUrl(videoUrl)) return null;
  if (!thumbUrl && !videoUrl.startsWith("/api/videos/")) return null;
  if (thumbUrl && !isPlayableSocialThumbUrl(thumbUrl)) return null;

  const provider = String(row.source_provider || row.sourceProvider || "wikimedia_commons").trim().toLowerCase();
  const isUserVideo = provider === "procinity_business" || provider === "procinity_user" || !!row.is_procinity_user;
  const caption = cleanText(row.caption || row.title || "", 360);
  const title = cleanText(row.title || row.business_name || row.source_title || "", 120);
  const location = cleanText(row.location || "", 100);
  const topicCategory = normalizeSocialTopic(
    row.topic_category || row.topicCategory || row.category || row.business_category || "",
    `${title} ${caption}`
  );
  const rawRegion = String(row.region_macro || row.regionMacro || "").trim().toLowerCase();
  const regionMacro = ["africa", "europe", "north_america", "global"].includes(rawRegion)
    ? rawRegion
    : classifyMacroRegion(location, caption);

  const authorName = cleanText(row.author_name || row.authorName || row.business_name || row.author || "Creator", 100);
  const rawHandle = cleanText(row.author_handle || row.authorHandle || "", 64).replace(/^@/, "");
  const procBizId = String(row.procinity_business_id || row.procinityBusinessId || "").trim();
  const ownerUserId = String(row.owner_user_id || row.ownerUserId || "").trim();
  const createdAt = Number(row.created_at || row.createdAt || row.published_ts || 0) || Date.now();
  const videoUrlLow = String(row.video_url_low || row.videoUrlLow || videoUrl).trim();
  const canonicalUrl = canonicalizeVideoUrl(videoUrl);

  return {
    id: String(row.id || ""),
    kind: "social_video",
    source_provider: provider,
    source_kind: isUserVideo ? "procinity_video" : provider,
    is_procinity_user: isUserVideo,
    external_id: String(row.external_id || row.externalId || row.page_id || ""),
    dedupe_key: String(row.dedupe_key || row.dedupeKey || `socvid:${provider}:${String(row.id || "")}:${canonicalUrl}`),
    canonical_video_url: canonicalUrl,
    video_url: videoUrl,
    video_url_low: isPlayableSocialVideoUrl(videoUrlLow) ? videoUrlLow : videoUrl,
    mime_type: String(row.mime_type || row.mimeType || (/\.mp4(\?|$)/i.test(videoUrl) ? "video/mp4" : "video/webm")),
    thumbnail_url: thumbUrl,
    source_url: isSafeHttpsStreamUrl(row.source_url || row.sourceUrl)
      ? String(row.source_url || row.sourceUrl)
      : (procBizId ? `/?biz=${encodeURIComponent(procBizId)}` : ""),
    original_url: isSafeHttpsStreamUrl(row.source_url || row.sourceUrl)
      ? String(row.source_url || row.sourceUrl)
      : "",
    title,
    caption,
    topic_category: topicCategory,
    topic_label: TOPIC_LABELS[topicCategory] || "Lifestyle & Business",
    region_macro: regionMacro,
    location,
    author_name: authorName,
    author_handle: rawHandle,
    author_avatar: isPlayableSocialThumbUrl(row.author_avatar || row.authorAvatar || "") ? String(row.author_avatar || row.authorAvatar) : "",
    creator_url: isSafeHttpsStreamUrl(row.creator_url || row.creatorUrl || "") ? String(row.creator_url || row.creatorUrl) : "",
    license_name: cleanText(row.license_name || row.licenseName || (isUserVideo ? "Procinity Creator" : "CC BY"), 80),
    license_url: isSafeHttpsStreamUrl(row.license_url || row.licenseUrl || "") ? String(row.license_url || row.licenseUrl) : "",
    rights_basis: cleanText(row.rights_basis || row.rightsBasis || "", 200),
    width: Number(row.width) || 1280,
    height: Number(row.height) || 720,
    duration_sec: Math.max(1, Number(row.duration_sec || row.durationSec) || 15),
    orig_likes: typeof row.orig_likes === "number" && isFinite(row.orig_likes) && row.orig_likes >= 0 ? row.orig_likes : null,
    orig_comments: typeof row.orig_comments === "number" && isFinite(row.orig_comments) && row.orig_comments >= 0 ? row.orig_comments : null,
    procinity_likes: Number(row.procinity_likes || 0) || 0,
    procinity_comments: Number(row.procinity_comments || 0) || 0,
    procinity_liked: !!row.procinity_liked,
    user_engagement_score: Number(row.user_engagement_score || 0) || 0,
    owner_user_id: ownerUserId,
    procinity_business_id: procBizId,
    published_ts: createdAt,
    created_at: createdAt,
  };
}

export function deduplicateSocialVideoPool(videos = []) {
  const out = [];
  const seenIds = new Set();
  const seenUrls = new Set();
  const seenSourceUrls = new Set();
  const seenFingerprints = new Set();

  for (const raw of videos) {
    const v = normalizeSocialVideoRecord(raw);
    if (!v || !v.id) continue;
    if (seenIds.has(v.id)) continue;

    const cUrl = v.canonical_video_url;
    if (cUrl && seenUrls.has(cUrl)) continue;

    const sUrl = v.source_url ? canonicalizeVideoUrl(v.source_url) : "";
    if (sUrl && !v.is_procinity_user && seenSourceUrls.has(sUrl)) continue;

    const fp = `${(v.author_handle || v.author_name || "").toLowerCase()}|${(v.caption || v.title || "").toLowerCase().slice(0, 72)}`;
    if (fp.length > 8 && seenFingerprints.has(fp)) continue;

    seenIds.add(v.id);
    if (cUrl) seenUrls.add(cUrl);
    if (sUrl && !v.is_procinity_user) seenSourceUrls.add(sUrl);
    if (fp.length > 8) seenFingerprints.add(fp);
    out.push(v);
  }
  return out;
}

// Strict data-driven gradual rollout policy:
// Computed purely from verified DB user-uploaded videos and genuine platform engagement.
// Zero launch-date thresholds and zero fabricated counts.
export function computeSocialVideoRolloutPolicy({
  userVideoCount = 0,
  userEngagementScore = 0,
} = {}) {
  const uploads = Math.max(0, Number(userVideoCount) || 0);
  const engagement = Math.max(0, Number(userEngagementScore) || 0);

  if (uploads === 0) {
    return {
      phase: "early_launch",
      phaseLabel: "Early Launch",
      dataDrivenBasis: "uploads_and_engagement_only",
      userVideoCount: 0,
      userEngagementScore: 0,
      targetUserShare: 0,
      targetExternalShare: 1,
    };
  }

  let phase = "early_launch";
  let phaseLabel = "Early Launch";
  let targetUserShare = 0.1;

  if (uploads < 5 || (uploads < 10 && engagement < 4)) {
    phase = "early_launch";
    phaseLabel = "Early Launch";
    // Gradually introduce early Procinity uploads (10% -> 24%) while external creators carry ~76%-90%
    const uploadRatio = Math.min(1, uploads / 5);
    const engBoost = Math.min(0.05, engagement * 0.008);
    targetUserShare = Math.min(0.24, 0.08 + uploadRatio * 0.12 + engBoost);
  } else if (uploads < 40 || engagement < 25) {
    phase = "growing_community";
    phaseLabel = "Growing Community";
    // Smooth continuous progression from ~26% up to ~68% as both real uploads and engagement expand
    const uploadProgress = Math.min(1, Math.max(0, (uploads - 5) / 35));
    const engProgress = Math.min(1, engagement / 30);
    targetUserShare = 0.26 + uploadProgress * 0.30 + engProgress * 0.12;
  } else {
    phase = "established_community";
    phaseLabel = "Established Community";
    // Primary user-generated feed (75% -> 85%) while keeping 15%..25% external diversity & discovery
    const depthProgress = Math.min(1, Math.max(0, (uploads - 40) / 80) * 0.6 + Math.min(1, (engagement - 25) / 100) * 0.4);
    targetUserShare = Math.min(0.85, 0.75 + depthProgress * 0.1);
  }

  const roundedUser = Math.round(targetUserShare * 1000) / 1000;
  return {
    phase,
    phaseLabel,
    dataDrivenBasis: "uploads_and_engagement_only",
    userVideoCount: uploads,
    userEngagementScore: Math.round(engagement * 10) / 10,
    targetUserShare: roundedUser,
    targetExternalShare: Math.round((1 - roundedUser) * 1000) / 1000,
  };
}

function deterministicHashFloat(seedStr) {
  let h = 2166136261;
  const s = String(seedStr || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

function scoreSocialVideoCandidate(v, { isUser = false, isRecentSeen = false, seed = "", now = Date.now() } = {}) {
  const topicW = TOPIC_WEIGHTS[v.topic_category] || 1.0;
  const regionW = REGION_WEIGHTS[v.region_macro] || 1.0;
  const qualityBonus = Math.min(Number(v.width || 1280), Number(v.height || 720)) >= 1080 ? 12 : 6;
  const durationFit = v.duration_sec >= 12 && v.duration_sec <= 95 ? 8 : 3;

  const likes = Number(v.procinity_likes || 0) + Number(v.orig_likes || 0);
  const cmts = Number(v.procinity_comments || 0) + Number(v.orig_comments || 0);
  const analyticsScore = Number(v.user_engagement_score || 0);
  const engScore = 10 * Math.log1p(likes * 2 + cmts * 3 + analyticsScore);

  const ageHours = v.published_ts > 0 ? Math.max(0, (now - v.published_ts) / 3600_000) : 72;
  const freshnessBonus = isUser
    ? Math.max(0, 26 - Math.log1p(ageHours / 6) * 8)
    : Math.max(0, 14 - Math.log1p(ageHours / 24) * 4);

  const rotationJitter = deterministicHashFloat(`${seed}:${v.id}`) * 9;
  const seenPenalty = isRecentSeen ? 140 : 0;

  return topicW * 18 + regionW * 14 + qualityBonus + durationFit + engScore + freshnessBonus + rotationJitter - seenPenalty;
}

function pickDiverseFromSortedPool(pool, count, alreadyPicked = []) {
  if (!count || !pool.length) return [];
  const chosen = [];
  const usedIdx = new Uint8Array(pool.length);
  const recentWindow = alreadyPicked.slice(-6);

  for (let step = 0; step < count && chosen.length < pool.length; step++) {
    let bestIdx = -1;
    let bestAdjusted = -Infinity;

    for (let i = 0; i < pool.length; i++) {
      if (usedIdx[i]) continue;
      const cand = pool[i];
      let penalty = 0;
      const tail = recentWindow.concat(chosen).slice(-5);
      for (let t = 0; t < tail.length; t++) {
        const prev = tail[t];
        const dist = tail.length - t;
        const candAuth = (cand.author_handle || cand.author_name || "").toLowerCase();
        const prevAuth = (prev.author_handle || prev.author_name || "").toLowerCase();
        if (candAuth && candAuth === prevAuth) penalty += dist <= 2 ? 75 : 35;
        if (cand.topic_category === prev.topic_category) penalty += dist === 1 ? 34 : dist <= 2 ? 18 : 7;
        if (cand.region_macro === prev.region_macro && dist === 1) penalty += 14;
      }
      const adj = (cand._score || 0) - penalty;
      if (adj > bestAdjusted) {
        bestAdjusted = adj;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    usedIdx[bestIdx] = 1;
    chosen.push(pool[bestIdx]);
  }
  return chosen;
}

export function selectRecommendedSocialVideos({
  externalPool = [],
  userPool = [],
  rolloutPolicy = null,
  recentIds = [],
  excludeIds = [],
  limit = 16,
  seed = "",
  now = Date.now(),
} = {}) {
  const cleanExt = deduplicateSocialVideoPool(externalPool);
  const cleanUser = deduplicateSocialVideoPool(userPool);
  const excl = new Set((excludeIds || []).map(String));
  const recentSet = new Set((recentIds || []).map(String));

  const availExt = cleanExt.filter((v) => !excl.has(v.id));
  const availUser = cleanUser.filter((v) => !excl.has(v.id));

  const policy =
    rolloutPolicy ||
    computeSocialVideoRolloutPolicy({
      userVideoCount: cleanUser.length,
      userEngagementScore: cleanUser.reduce((sum, u) => sum + (Number(u.user_engagement_score) || 0), 0),
    });

  const scoredUser = availUser
    .map((v) => ({
      ...v,
      _score: scoreSocialVideoCandidate(v, { isUser: true, isRecentSeen: recentSet.has(v.id), seed, now }),
    }))
    .sort((a, b) => b._score - a._score);

  const scoredExt = availExt
    .map((v) => ({
      ...v,
      _score: scoreSocialVideoCandidate(v, { isUser: false, isRecentSeen: recentSet.has(v.id), seed, now }),
    }))
    .sort((a, b) => b._score - a._score);

  const targetCount = Math.max(1, Math.min(40, Number(limit) || 16));
  const desiredUserSlots = Math.min(
    scoredUser.length,
    policy.targetUserShare > 0
      ? Math.max(scoredUser.length > 0 ? 1 : 0, Math.round(targetCount * policy.targetUserShare))
      : 0
  );
  const desiredExtSlots = Math.min(scoredExt.length, targetCount - desiredUserSlots);
  const actualUserSlots = Math.min(scoredUser.length, targetCount - desiredExtSlots);

  const pickedUser = pickDiverseFromSortedPool(scoredUser, actualUserSlots);
  const pickedExt = pickDiverseFromSortedPool(scoredExt, desiredExtSlots, pickedUser);

  // Interleave smoothly proportional to target ratio without clumping or consecutive same-creator streaks
  const combined = [];
  let ui = 0;
  let ei = 0;
  const totalOut = pickedUser.length + pickedExt.length;
  const userRatio = totalOut > 0 ? pickedUser.length / totalOut : 0;

  for (let pos = 0; pos < totalOut; pos++) {
    const idealUserSoFar = (pos + 1) * userRatio;
    const needUser = ui < pickedUser.length && (ei >= pickedExt.length || ui < idealUserSoFar);
    if (needUser) {
      combined.push(pickedUser[ui++]);
    } else if (ei < pickedExt.length) {
      combined.push(pickedExt[ei++]);
    } else if (ui < pickedUser.length) {
      combined.push(pickedUser[ui++]);
    }
  }

  for (const item of combined) {
    delete item._score;
    delete item.user_engagement_score;
  }

  return {
    videos: combined,
    policy,
    counts: {
      totalAvailable: availUser.length + availExt.length,
      userAvailable: availUser.length,
      externalAvailable: availExt.length,
      userReturned: pickedUser.length,
      externalReturned: pickedExt.length,
    },
  };
}

// ---------- Live Verified External Creator Sync (Wikimedia Commons & PeerTube) ----------

const WIKIMEDIA_SOCIAL_QUERIES = [
  { q: "restaurant webm", topic: "restaurants_dining" },
  { q: "fashion webm", topic: "boutiques_fashion" },
  { q: "hotel webm", topic: "hotels_travel" },
  { q: "bakery webm", topic: "restaurants_dining" },
  { q: "market webm", topic: "business_products" },
];

const PEERTUBE_SOCIAL_QUERIES = [
  { q: "restaurant plated food", topic: "restaurants_dining" },
  { q: "fashion boutique", topic: "boutiques_fashion" },
  { q: "hotel resort travel", topic: "hotels_travel" },
  { q: "coffee craft shop", topic: "business_products" },
  { q: "africa city lifestyle", topic: "lifestyle_entertainment" },
];

async function probeVideoStream(url) {
  if (!isSafeHttpsStreamUrl(url)) return false;
  const pubCheck = await assertPublicHttpUrl(url);
  if (!pubCheck.ok) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(pubCheck.url.href, {
      method: "GET",
      headers: {
        "User-Agent": SOCIAL_VIDEO_BOT_UA,
        Range: "bytes=0-1023",
      },
      signal: ctrl.signal,
    });
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    try { await res.body?.cancel(); } catch {}
    return (res.status === 200 || res.status === 206) && ct.startsWith("video/");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function discoverWikimediaSocialVideos({ timeoutMs = 6000, maxQueries = 2 } = {}) {
  const discovered = [];
  const offset = Math.floor(Date.now() / SOCIAL_VIDEO_SYNC_INTERVAL_MS) % WIKIMEDIA_SOCIAL_QUERIES.length;

  for (let qi = 0; qi < Math.min(maxQueries, WIKIMEDIA_SOCIAL_QUERIES.length); qi++) {
    const spec = WIKIMEDIA_SOCIAL_QUERIES[(offset + qi) % WIKIMEDIA_SOCIAL_QUERIES.length];
    const apiUrl =
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=" +
      encodeURIComponent(spec.q) +
      "&prop=videoinfo&viprop=url|mime|size|derivatives|extmetadata&viurlwidth=1280";

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(apiUrl, {
        headers: { "User-Agent": SOCIAL_VIDEO_BOT_UA, accept: "application/json" },
        signal: ctrl.signal,
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const pages = Object.values((data && data.query && data.query.pages) || {});
      for (const p of pages) {
        if (!p || p.missing !== undefined || !p.pageid) continue;
        const vi = Array.isArray(p.videoinfo) ? p.videoinfo[0] : null;
        if (!vi || !isSafeHttpsStreamUrl(vi.thumburl)) continue;

        const dur = Number(vi.duration) || 0;
        if (dur < 5 || dur > 250) continue;

        const meta = vi.extmetadata || {};
        const licName = cleanText((meta.LicenseShortName && meta.LicenseShortName.value) || "", 80);
        if (!isOpenCommercialLicense(licName)) continue;

        const titleClean = cleanText(String(p.title || "").replace(/^File:/i, "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), 120);
        const descClean = cleanText((meta.ImageDescription && meta.ImageDescription.value) || titleClean, 240);
        if (!titleClean || NEGATIVE_CONTENT_RX.test(`${titleClean} ${descClean}`)) continue;

        const derivs = Array.isArray(vi.derivatives) ? vi.derivatives : [];
        const hdDerivs = derivs.filter(
          (d) => /video\/webm/i.test(String(d.type || "")) && Math.min(Number(d.width) || 0, Number(d.height) || 0) >= MIN_SOCIAL_VIDEO_SHORT_EDGE
        );
        const d1080 = hdDerivs.find((d) => /\.1080p\.vp9\.webm/i.test(String(d.src || "")));
        const d720 = hdDerivs.find((d) => /\.720p\.vp9\.webm/i.test(String(d.src || ""))) || hdDerivs[0];
        const chosen = d1080 || d720;
        const videoUrl = chosen ? String(chosen.src || "").split("?")[0] : "";
        const lowUrl = d720 ? String(d720.src || "").split("?")[0] : videoUrl;
        if (!isSafeHttpsStreamUrl(videoUrl)) continue;

        const authorRaw = cleanText((meta.Artist && meta.Artist.value) || "Wikimedia Creator", 90);
        const licUrl = cleanText((meta.LicenseUrl && meta.LicenseUrl.value) || "", 200);
        const sourceUrl = `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(p.title || "").replace(/ /g, "_"))}`;

        discovered.push({
          id: `sv_wm_${p.pageid}`,
          sourceProvider: "wikimedia_commons",
          externalId: String(p.pageid),
          dedupeKey: `socvid:wikimedia_commons:${p.pageid}:${canonicalizeVideoUrl(videoUrl)}`,
          canonicalVideoUrl: canonicalizeVideoUrl(videoUrl),
          videoUrl,
          videoUrlLow: isSafeHttpsStreamUrl(lowUrl) ? lowUrl : videoUrl,
          mimeType: "video/webm",
          thumbnailUrl: vi.thumburl,
          sourceUrl,
          title: titleClean,
          caption: descClean || titleClean,
          topicCategory: normalizeSocialTopic(spec.topic, `${titleClean} ${descClean}`),
          regionMacro: classifyMacroRegion("", `${titleClean} ${descClean}`),
          location: "",
          authorName: authorRaw,
          authorHandle: authorRaw.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 32),
          authorAvatar: "",
          creatorUrl: sourceUrl,
          licenseName: licName,
          licenseUrl: isSafeHttpsStreamUrl(licUrl) ? licUrl : "",
          rightsBasis: `${licName} — commercial streaming permitted with creator attribution.`,
          width: Number((chosen && chosen.width) || vi.width) || 1280,
          height: Number((chosen && chosen.height) || vi.height) || 720,
          durationSec: Math.round(dur),
        });
      }
    } catch {
      // Skip failing search batch cleanly
    } finally {
      clearTimeout(timer);
    }
  }
  return discovered;
}

async function discoverPeerTubeSocialVideos({ timeoutMs = 6000, maxQueries = 2 } = {}) {
  const discovered = [];
  const offset = Math.floor(Date.now() / SOCIAL_VIDEO_SYNC_INTERVAL_MS) % PEERTUBE_SOCIAL_QUERIES.length;

  for (let qi = 0; qi < Math.min(maxQueries, PEERTUBE_SOCIAL_QUERIES.length); qi++) {
    const spec = PEERTUBE_SOCIAL_QUERIES[(offset + qi) % PEERTUBE_SOCIAL_QUERIES.length];
    const searchUrl =
      "https://sepiasearch.org/api/v1/search/videos?count=6&durationMin=5&durationMax=210&licenceOneOf=1&licenceOneOf=2&licenceOneOf=7&nsfw=false&search=" +
      encodeURIComponent(spec.q);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(searchUrl, {
        headers: { "User-Agent": SOCIAL_VIDEO_BOT_UA, accept: "application/json" },
        signal: ctrl.signal,
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const rows = Array.isArray(data && data.data) ? data.data : [];

      for (const item of rows.slice(0, 4)) {
        const host = String((item && item.account && item.account.host) || "").trim().toLowerCase();
        const uuid = String((item && item.uuid) || "").trim();
        if (!host || !uuid || PROHIBITED_EMBED_HOSTS_RX.test(host)) continue;

        const instUrl = `https://${host}/api/v1/videos/${encodeURIComponent(uuid)}`;
        const pubCheck = await assertPublicHttpUrl(instUrl);
        if (!pubCheck.ok) continue;

        const vr = await fetch(pubCheck.url.href, {
          headers: { "User-Agent": SOCIAL_VIDEO_BOT_UA, accept: "application/json" },
          signal: ctrl.signal,
        }).catch(() => null);
        if (!vr || !vr.ok) continue;
        const vd = await vr.json().catch(() => null);
        if (!vd || vd.nsfw || !vd.downloadEnabled || !vd.privacy || Number(vd.privacy.id) !== 1) continue;
        if (!vd.licence || !ALLOWED_PEERTUBE_LICENSES.has(Number(vd.licence.id))) continue;

        const dur = Number(vd.duration) || 0;
        if (dur < 5 || dur > 210) continue;

        const title = cleanText(vd.name || "", 120);
        const caption = cleanText(vd.description || title, 240) || title;
        if (!title || NEGATIVE_CONTENT_RX.test(`${title} ${caption}`)) continue;

        const files = (Array.isArray(vd.files) ? vd.files : [])
          .concat(Array.isArray(vd.streamingPlaylists) ? vd.streamingPlaylists.flatMap((sp) => sp.files || []) : [])
          .filter((f) => f && isSafeHttpsStreamUrl(f.fileUrl) && /\.mp4(\?|$)/i.test(f.fileUrl));
        if (!files.length) continue;

        const hdFiles = files
          .filter((f) => Number(f.resolution && f.resolution.id) >= MIN_SOCIAL_VIDEO_SHORT_EDGE)
          .sort((a, b) => Number(b.resolution.id) - Number(a.resolution.id));
        if (!hdFiles.length) continue;
        const best = hdFiles[0];
        const low = hdFiles.find((f) => Number(f.resolution.id) === 720) || files.find((f) => Number(f.resolution && f.resolution.id) >= 480) || best;

        const thumbPath = vd.previewPath || vd.thumbnailPath || item.thumbnailUrl || "";
        const thumbUrl = thumbPath.startsWith("http") ? thumbPath : (thumbPath.startsWith("/") ? `https://${host}${thumbPath}` : "");
        if (!isSafeHttpsStreamUrl(thumbUrl)) continue;

        const streamOk = await probeVideoStream(best.fileUrl);
        if (!streamOk) continue;

        const authorName = cleanText((vd.channel && (vd.channel.displayName || vd.channel.name)) || (vd.account && vd.account.displayName) || host, 90);
        const authorHandle = cleanText(((vd.account && vd.account.name) || "creator") + "@" + host, 64);
        const sourceUrl = isSafeHttpsStreamUrl(vd.url) ? vd.url : `https://${host}/w/${uuid}`;
        const licLabel = cleanText((vd.licence && vd.licence.label) || "CC BY", 80);

        discovered.push({
          id: hashId("sv_pt_", `${host}:${uuid}`),
          sourceProvider: "peertube",
          externalId: uuid,
          dedupeKey: `socvid:peertube:${host}:${uuid}:${canonicalizeVideoUrl(best.fileUrl)}`,
          canonicalVideoUrl: canonicalizeVideoUrl(best.fileUrl),
          videoUrl: best.fileUrl,
          videoUrlLow: low.fileUrl || best.fileUrl,
          mimeType: "video/mp4",
          thumbnailUrl: thumbUrl,
          sourceUrl,
          title,
          caption,
          topicCategory: normalizeSocialTopic(spec.topic, `${title} ${caption}`),
          regionMacro: classifyMacroRegion("", `${title} ${caption}`),
          location: "",
          authorName,
          authorHandle,
          authorAvatar: "",
          creatorUrl: isSafeHttpsStreamUrl(vd.channel && vd.channel.url) ? vd.channel.url : sourceUrl,
          licenseName: licLabel,
          licenseUrl: "",
          rightsBasis: `${licLabel} — PeerTube federation instance direct MP4 stream with creator attribution.`,
          width: Math.round((Number(best.resolution.id) * 16) / 9),
          height: Number(best.resolution.id) || 720,
          durationSec: Math.round(dur),
        });
      }
    } catch {
      // Skip failing search batch cleanly
    } finally {
      clearTimeout(timer);
    }
  }
  return discovered;
}

export async function syncSocialVideos(env, { force = false } = {}) {
  if (!env || !env.DB) return { ok: false, skipped: true };
  await ensureSocialVideosSeeded(env);

  const now = Date.now();
  if (!force && now - _lastVideoSyncAt < SOCIAL_VIDEO_SYNC_INTERVAL_MS) {
    return { ok: true, skipped: true };
  }
  if (_syncVideosPromise) return _syncVideosPromise;

  _syncVideosPromise = (async () => {
    _lastVideoSyncAt = now;
    try {
      const [wmRes, ptRes] = await Promise.allSettled([
        discoverWikimediaSocialVideos({ maxQueries: 2 }),
        discoverPeerTubeSocialVideos({ maxQueries: 2 }),
      ]);
      const candidates = [
        ...(wmRes.status === "fulfilled" ? wmRes.value : []),
        ...(ptRes.status === "fulfilled" ? ptRes.value : []),
      ];
      let inserted = 0;
      const upsertSql = `INSERT INTO social_videos (
        id, source_provider, external_id, dedupe_key, canonical_video_url,
        video_url, video_url_low, mime_type, thumbnail_url, source_url,
        title, caption, topic_category, region_macro, location,
        author_name, author_handle, author_avatar, creator_url,
        license_name, license_url, rights_basis,
        width, height, duration_sec, orig_likes, orig_comments,
        owner_user_id, procinity_business_id,
        status, moderation_status, moderation_version, failure_count, last_verified_at, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL,'','','active',?,?,0,?,?,?)
      ON CONFLICT(dedupe_key) DO UPDATE SET
        video_url=excluded.video_url,
        video_url_low=excluded.video_url_low,
        thumbnail_url=excluded.thumbnail_url,
        last_verified_at=excluded.last_verified_at,
        updated_at=excluded.updated_at
      WHERE social_videos.status NOT IN ('moderation_blocked', 'unavailable')`;

      for (const c of candidates) {
        if (deterministicTextCheck(`${c.title}\n${c.caption}`).blocked) continue;
        const urlCheck = await normalizeAndInspectUrls([c.videoUrl, c.thumbnailUrl, c.sourceUrl], { resolveRedirects: false });
        if (urlCheck.blocked) continue;
        const mod = await moderateExternalSocialItem(
          env,
          {
            id: c.id,
            title: c.title,
            content: c.caption,
            original_url: c.sourceUrl || c.videoUrl,
            image_url: c.thumbnailUrl,
            author_name: c.authorName,
            author_handle: c.authorHandle,
          },
          { targetType: "external_social_video", checkImages: false, actorType: "video_sync" }
        );
        if (!mod.allowed) continue;

        await env.DB.prepare(upsertSql)
          .bind(
            c.id,
            c.sourceProvider,
            c.externalId,
            c.dedupeKey,
            c.canonicalVideoUrl,
            c.videoUrl,
            c.videoUrlLow,
            c.mimeType,
            c.thumbnailUrl,
            c.sourceUrl,
            c.title,
            c.caption,
            c.topicCategory,
            c.regionMacro,
            c.location,
            c.authorName,
            c.authorHandle,
            c.authorAvatar,
            c.creatorUrl,
            c.licenseName,
            c.licenseUrl,
            c.rightsBasis,
            c.width,
            c.height,
            c.durationSec,
            mod.status || "approved",
            MODERATION_RULE_VERSION,
            now,
            now,
            now
          )
          .run();
        inserted++;
      }
      return { ok: true, discovered: candidates.length, upserted: inserted };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : "Sync error" };
    } finally {
      _syncVideosPromise = null;
    }
  })();

  return _syncVideosPromise;
}

// ---------- DB Queries & Engagement Attachment ----------

async function attachSocialVideoEngagement(env, videos, viewerId = "") {
  if (!env || !env.DB || !Array.isArray(videos) || !videos.length) return videos;
  const ids = [...new Set(videos.map((v) => String(v.id || "")).filter(Boolean))];
  if (!ids.length) return videos;

  const likeCounts = new Map();
  const cmtCounts = new Map();
  const likedSet = new Set();
  const anaScores = new Map();
  const cleanViewer = String(viewerId || "").trim();

  try {
    for (let i = 0; i < ids.length; i += 40) {
      const chunk = ids.slice(i, i + 40);
      const ph = chunk.map(() => "?").join(",");

      const lRes = await env.DB.prepare(
        `SELECT post_id, COUNT(*) AS cnt FROM social_post_likes WHERE post_id IN (${ph}) GROUP BY post_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const r of lRes.results || []) {
        likeCounts.set(String(r.post_id), Number(r.cnt) || 0);
      }

      const cRes = await env.DB.prepare(
        `SELECT post_id, COUNT(*) AS cnt FROM social_comments WHERE status='active' AND post_id IN (${ph}) GROUP BY post_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const r of cRes.results || []) {
        cmtCounts.set(String(r.post_id), Number(r.cnt) || 0);
      }

      if (cleanViewer) {
        const vRes = await env.DB.prepare(
          `SELECT post_id FROM social_post_likes WHERE user_id=? AND post_id IN (${ph})`
        ).bind(cleanViewer, ...chunk).all().catch(() => ({ results: [] }));
        for (const r of vRes.results || []) {
          likedSet.add(String(r.post_id));
        }
      }

      const aRes = await env.DB.prepare(
        `SELECT video_id, SUM(qualified_view) AS qv, SUM(liked) AS al, SUM(commented) AS ac FROM discover_video_analytics WHERE video_id IN (${ph}) GROUP BY video_id`
      ).bind(...chunk).all().catch(() => ({ results: [] }));
      for (const r of aRes.results || []) {
        const score = (Number(r.al) || 0) * 2 + (Number(r.ac) || 0) * 3 + (Number(r.qv) || 0) * 0.5;
        anaScores.set(String(r.video_id), score);
      }
    }
  } catch {}

  for (const v of videos) {
    const lk = likeCounts.get(v.id) || 0;
    const cm = cmtCounts.get(v.id) || 0;
    const ana = anaScores.get(v.id) || 0;
    v.procinity_likes = lk;
    v.procinity_comments = cm;
    v.procinity_liked = cleanViewer ? likedSet.has(v.id) : false;
    v.user_engagement_score = lk * 2 + cm * 3 + ana;
  }
  return videos;
}

export async function getActiveProcinityUserVideos(
  env,
  {
    q = "",
    viewerId = "",
    followedUserIds = [],
    followedBusinessIds = [],
    onlyFollowed = false,
    blockedIds = new Set(),
    blockedKeys = new Set(),
  } = {}
) {
  if (!env || !env.DB) return [];
  const followUserSet = new Set((followedUserIds || []).map(String));
  const followBizSet = new Set((followedBusinessIds || []).map(String));
  const cleanQ = String(q || "").trim().toLowerCase();

  const out = [];

  // 1. Genuine uploaded business videos stored in discover_videos (via POST /api/businesses/:id/videos)
  try {
    const res = await env.DB.prepare(
      `SELECT dv.id, dv.source_provider, dv.source_title, dv.source_url, dv.caption, dv.category, dv.location,
              dv.thumbnail_url, dv.video_url, dv.video_url_low, dv.mime_type, dv.width, dv.height, dv.duration_sec,
              dv.author, dv.license_name, dv.license_url, dv.business_name, dv.business_category, dv.business_url,
              dv.procinity_business_id, dv.owner_user_id, dv.created_at,
              b.logo AS business_logo, b.user_id AS biz_user_id, u.handle AS owner_handle, u.name AS owner_name, u.avatar AS owner_avatar, u.state AS owner_state
       FROM discover_videos dv
       LEFT JOIN businesses b ON b.id = dv.procinity_business_id
       LEFT JOIN users u ON u.id = COALESCE(NULLIF(dv.owner_user_id, ''), b.user_id)
       LEFT JOIN user_moderation_status ums ON ums.user_id = COALESCE(NULLIF(dv.owner_user_id, ''), b.user_id)
       WHERE dv.status = 'active'
         AND dv.source_provider IN ('procinity_business', 'procinity_user')
         AND COALESCE(ums.is_banned, 0) = 0
       ORDER BY dv.created_at DESC
       LIMIT 200`
    ).all();

    for (const r of res.results || []) {
      const ownerId = String(r.owner_user_id || r.biz_user_id || "").trim();
      const bizId = String(r.procinity_business_id || "").trim();
      if (blockedIds.has(r.id) || (ownerId && (blockedIds.has(ownerId) || blockedKeys.has("ep_usr_" + ownerId))) || (bizId && (blockedIds.has(bizId) || blockedKeys.has("biz_" + bizId)))) {
        continue;
      }
      const viewerFollowsOwner = (ownerId && followUserSet.has(ownerId)) || (bizId && followBizSet.has(bizId));
      if (onlyFollowed && !viewerFollowsOwner) continue;
      if (!isOwnerVisibleToViewer(r.owner_state, { isSelf: !!viewerId && ownerId === viewerId, viewerFollows: viewerFollowsOwner })) {
        continue;
      }

      const norm = normalizeSocialVideoRecord({
        ...r,
        owner_user_id: ownerId,
        author_name: r.business_name || r.author || r.owner_name || "Procinity Creator",
        author_handle: r.owner_handle || "",
        author_avatar: r.business_logo || r.owner_avatar || "",
      });
      if (!norm) continue;
      if (cleanQ) {
        const hay = `${norm.title} ${norm.caption} ${norm.author_name} ${norm.location} ${norm.topic_label}`.toLowerCase();
        if (!hay.includes(cleanQ)) continue;
      }
      out.push(norm);
    }
  } catch {}

  // 2. Native Procinity user videos stored directly in social_videos
  try {
    const sRes = await env.DB.prepare(
      `SELECT sv.*, u.state AS owner_state, u.handle AS owner_handle, u.name AS owner_name, u.avatar AS owner_avatar
       FROM social_videos sv
       LEFT JOIN users u ON u.id = sv.owner_user_id
       LEFT JOIN user_moderation_status ums ON ums.user_id = sv.owner_user_id
       WHERE sv.status = 'active'
         AND sv.source_provider IN ('procinity_business', 'procinity_user')
         AND COALESCE(ums.is_banned, 0) = 0
       ORDER BY sv.created_at DESC
       LIMIT 200`
    ).all();

    for (const r of sRes.results || []) {
      const ownerId = String(r.owner_user_id || "").trim();
      const bizId = String(r.procinity_business_id || "").trim();
      if (blockedIds.has(r.id) || (ownerId && (blockedIds.has(ownerId) || blockedKeys.has("ep_usr_" + ownerId))) || (bizId && (blockedIds.has(bizId) || blockedKeys.has("biz_" + bizId)))) {
        continue;
      }
      const viewerFollowsOwner = (ownerId && followUserSet.has(ownerId)) || (bizId && followBizSet.has(bizId));
      if (onlyFollowed && !viewerFollowsOwner) continue;
      if (!isOwnerVisibleToViewer(r.owner_state, { isSelf: !!viewerId && ownerId === viewerId, viewerFollows: viewerFollowsOwner })) {
        continue;
      }
      const norm = normalizeSocialVideoRecord({
        ...r,
        author_name: r.author_name || r.owner_name || "Procinity Creator",
        author_handle: r.author_handle || r.owner_handle || "",
        author_avatar: r.author_avatar || r.owner_avatar || "",
      });
      if (!norm) continue;
      if (cleanQ) {
        const hay = `${norm.title} ${norm.caption} ${norm.author_name} ${norm.location} ${norm.topic_label}`.toLowerCase();
        if (!hay.includes(cleanQ)) continue;
      }
      out.push(norm);
    }
  } catch {}

  return deduplicateSocialVideoPool(out);
}

export async function getRecentSocialVideoHistory(env, viewerKey, limit = 60) {
  if (!env || !env.DB || !viewerKey) return [];
  await ensureSocialVideoTables(env);
  const cutoff = Date.now() - SOCIAL_VIDEO_HISTORY_TTL_MS;
  try {
    const res = await env.DB.prepare(
      "SELECT video_id FROM social_video_history WHERE viewer_key=? AND seen_at>=? ORDER BY seen_at DESC LIMIT ?"
    )
      .bind(String(viewerKey), cutoff, Math.max(1, limit))
      .all();
    return (res.results || []).map((r) => String(r.video_id));
  } catch {
    return [];
  }
}

export async function recordSeenSocialVideos(env, viewerKey, videoIds = []) {
  if (!env || !env.DB || !viewerKey || !Array.isArray(videoIds) || !videoIds.length) return 0;
  await ensureSocialVideoTables(env);
  const now = Date.now();
  let written = 0;
  try {
    for (let i = 0; i < videoIds.length; i++) {
      const vid = String(videoIds[i] || "").trim().slice(0, 120);
      if (!vid) continue;
      await env.DB.prepare(
        "INSERT INTO social_video_history(viewer_key, video_id, seen_at) VALUES(?,?,?) ON CONFLICT(viewer_key, video_id) DO UPDATE SET seen_at=excluded.seen_at"
      )
        .bind(String(viewerKey), vid, now + i)
        .run();
      written++;
    }
    await env.DB.prepare(
      "DELETE FROM social_video_history WHERE viewer_key=? AND video_id NOT IN (SELECT video_id FROM social_video_history WHERE viewer_key=? ORDER BY seen_at DESC LIMIT 120)"
    )
      .bind(String(viewerKey), String(viewerKey))
      .run();
  } catch {}
  return written;
}

export async function reportUnavailableSocialVideo(env, { id = "", reason = "" } = {}) {
  const vid = String(id || "").trim();
  if (!vid || !env || !env.DB) return { ok: false, updated: false };
  await ensureSocialVideosSeeded(env);

  const row = await env.DB.prepare(
    "SELECT id, source_provider, video_url, thumbnail_url, failure_count, status FROM social_videos WHERE id=?"
  )
    .bind(vid)
    .first()
    .catch(() => null);
  if (!row) return { ok: false, updated: false, notFound: true };

  if (row.source_provider === "procinity_business" || row.source_provider === "procinity_user") {
    return { ok: true, id: vid, status: row.status, deactivated: false };
  }

  const streamOk = await probeVideoStream(row.video_url);
  const now = Date.now();
  const nextFails = Number(row.failure_count || 0) + 1;
  const shouldDeactivate = !streamOk || nextFails >= 2 || /media_error|404|410|broken/i.test(String(reason));

  if (shouldDeactivate) {
    await env.DB.prepare("UPDATE social_videos SET status='unavailable', failure_count=?, updated_at=? WHERE id=?")
      .bind(nextFails, now, vid)
      .run();
    return { ok: true, id: vid, status: "unavailable", deactivated: true, streamOk };
  }

  await env.DB.prepare("UPDATE social_videos SET failure_count=?, updated_at=? WHERE id=?")
    .bind(nextFails, now, vid)
    .run();
  return { ok: true, id: vid, status: row.status, deactivated: false, failureCount: nextFails };
}

export async function getSocialVideoById(env, id = "", viewerId = "") {
  if (!env || !env.DB || !id) return null;
  await ensureSocialVideosSeeded(env);
  const cleanId = String(id).trim();

  let row = await env.DB.prepare(
    "SELECT * FROM social_videos WHERE id=? AND status='active'"
  )
    .bind(cleanId)
    .first()
    .catch(() => null);

  if (!row) {
    row = await env.DB.prepare(
      `SELECT dv.*, b.logo AS business_logo, b.user_id AS biz_user_id, u.handle AS owner_handle, u.name AS owner_name, u.avatar AS owner_avatar, u.state AS owner_state
       FROM discover_videos dv
       LEFT JOIN businesses b ON b.id = dv.procinity_business_id
       LEFT JOIN users u ON u.id = COALESCE(NULLIF(dv.owner_user_id, ''), b.user_id)
       LEFT JOIN user_moderation_status ums ON ums.user_id = COALESCE(NULLIF(dv.owner_user_id, ''), b.user_id)
       WHERE dv.id=? AND dv.status='active' AND dv.source_provider IN ('procinity_business','procinity_user') AND COALESCE(ums.is_banned,0)=0`
    )
      .bind(cleanId)
      .first()
      .catch(() => null);
  }
  if (!row) return null;

  const norm = normalizeSocialVideoRecord({
    ...row,
    owner_user_id: row.owner_user_id || row.biz_user_id || "",
    author_name: row.author_name || row.business_name || row.owner_name || row.author || "Creator",
    author_handle: row.author_handle || row.owner_handle || "",
    author_avatar: row.author_avatar || row.business_logo || row.owner_avatar || "",
  });
  if (!norm) return null;

  await attachSocialVideoEngagement(env, [norm], viewerId);
  return norm;
}

export async function getSocialVideosFeed(
  env,
  {
    q = "",
    section = "explore",
    limit = 12,
    offset = 0,
    viewerId = "",
    viewerKey = "",
    seed = "",
    exclude = "",
    recent = "",
    followedUserIds = [],
    followedBusinessIds = [],
    blockedIds = new Set(),
    blockedKeys = new Set(),
    record = false,
  } = {}
) {
  await ensureSocialVideosSeeded(env);
  const cleanSection = String(section || "explore").toLowerCase();
  const cleanLimit = Math.max(1, Math.min(30, Number(limit) || 12));
  const cleanOffset = Math.max(0, Number(offset) || 0);
  const cleanQ = String(q || "").trim().toLowerCase();

  // Following feed strictly shows genuine followed Procinity user/business videos (no unfollowed cold-start videos)
  if (cleanSection === "following") {
    const folUserVideos = await getActiveProcinityUserVideos(env, {
      q: cleanQ,
      viewerId,
      followedUserIds,
      followedBusinessIds,
      onlyFollowed: true,
      blockedIds,
      blockedKeys,
    });
    await attachSocialVideoEngagement(env, folUserVideos, viewerId);
    const total = folUserVideos.length;
    const page = folUserVideos.slice(cleanOffset, cleanOffset + cleanLimit);
    return {
      ok: true,
      videos: page,
      total,
      hasMore: cleanOffset + page.length < total,
      nextOffset: cleanOffset + page.length < total ? cleanOffset + page.length : null,
      rollout: computeSocialVideoRolloutPolicy({
        userVideoCount: total,
        userEngagementScore: folUserVideos.reduce((s, u) => s + (Number(u.user_engagement_score) || 0), 0),
      }),
    };
  }

  // Explore / default Social feed: gradual data-driven mix of genuine user videos + verified external creator videos
  const allUserVideos = await getActiveProcinityUserVideos(env, {
    q: "",
    viewerId,
    followedUserIds,
    followedBusinessIds,
    onlyFollowed: false,
    blockedIds,
    blockedKeys,
  });
  await attachSocialVideoEngagement(env, allUserVideos, viewerId);

  const globalUserVideoCount = allUserVideos.length;
  const globalUserEngagementScore = allUserVideos.reduce((s, u) => s + (Number(u.user_engagement_score) || 0), 0);
  const policy = computeSocialVideoRolloutPolicy({
    userVideoCount: globalUserVideoCount,
    userEngagementScore: globalUserEngagementScore,
  });

  let extRows = [];
  try {
    const extRes = await env.DB.prepare(
      "SELECT * FROM social_videos WHERE status='active' AND source_provider NOT IN ('procinity_business','procinity_user') ORDER BY created_at DESC LIMIT 300"
    ).all();
    extRows = extRes.results || [];
  } catch {
    extRows = INITIAL_SOCIAL_VIDEO_SEED;
  }

  const extVideos = deduplicateSocialVideoPool(extRows).filter((v) => {
    if (blockedIds.has(v.id)) return false;
    if (cleanQ) {
      const hay = `${v.title} ${v.caption} ${v.author_name} ${v.location} ${v.topic_label} ${v.region_macro}`.toLowerCase();
      if (!hay.includes(cleanQ)) return false;
    }
    return true;
  });

  const filteredUserVideos = cleanQ
    ? allUserVideos.filter((v) =>
        `${v.title} ${v.caption} ${v.author_name} ${v.location} ${v.topic_label}`.toLowerCase().includes(cleanQ)
      )
    : allUserVideos;

  await attachSocialVideoEngagement(env, extVideos, viewerId);

  const parseList = (s) =>
    String(s || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const excludeIds = parseList(exclude);
  const clientRecent = parseList(recent);
  const serverRecent = viewerKey ? await getRecentSocialVideoHistory(env, viewerKey, 60) : [];
  const combinedRecent = [...new Set([...serverRecent, ...clientRecent])];

  const selection = selectRecommendedSocialVideos({
    externalPool: extVideos,
    userPool: filteredUserVideos,
    rolloutPolicy: policy,
    recentIds: combinedRecent,
    excludeIds,
    limit: cleanLimit,
    seed: seed || String(Math.floor(Date.now() / (10 * 60 * 1000))),
  });

  if (record && viewerKey && selection.videos.length > 0) {
    await recordSeenSocialVideos(
      env,
      viewerKey,
      selection.videos.map((v) => v.id)
    );
  }

  const totalPool = filteredUserVideos.length + extVideos.length;
  const remainingUnexcluded = Math.max(0, selection.counts.totalAvailable - selection.videos.length);

  return {
    ok: true,
    videos: selection.videos,
    total: totalPool,
    hasMore: remainingUnexcluded > 0,
    nextOffset: cleanOffset + selection.videos.length,
    rollout: policy,
    counts: selection.counts,
  };
}
