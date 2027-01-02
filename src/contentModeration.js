// Procinity Social & Media Content Moderation Engine
// Strictly prohibits adult, pornographic, nude, and sexual solicitation content
// across uploads, posts, comments, profiles, links, and external feeds.
// Fails closed whenever media or suspicious content cannot be verified.

import { GoogleGenAI } from "@google/genai";

export const MODERATION_RULE_VERSION = 1;

const ADULT_LABEL_SET = new Set([
  "porn",
  "sexual",
  "nudity",
  "graphic-media",
  "nsfw",
  "adult",
  "erotica",
  "!hide",
]);

const ADULT_TLDS = new Set(["xxx", "porn", "sex", "adult", "sexy"]);

const KNOWN_ADULT_HOSTS = new Set([
  "pornhub.com",
  "xvideos.com",
  "xnxx.com",
  "xhamster.com",
  "redtube.com",
  "youporn.com",
  "tube8.com",
  "spankbang.com",
  "eporner.com",
  "chaturbate.com",
  "stripchat.com",
  "bongacams.com",
  "myfreecams.com",
  "cam4.com",
  "camsoda.com",
  "livejasmin.com",
  "onlyfans.com",
  "fansly.com",
  "fancentro.com",
  "manyvids.com",
  "clips4sale.com",
  "brazzers.com",
  "bangbros.com",
  "realitykings.com",
  "naughtyamerica.com",
  "evilangel.com",
  "adultfriendfinder.com",
  "fetlife.com",
  "e621.net",
  "rule34.xxx",
  "gelbooru.com",
  "danbooru.donmai.us",
  "nhentai.net",
  "hentaihaven.xxx",
  "hanime.tv",
  "literotica.com",
  "erome.com",
  "motherless.com",
  "beeg.com",
  "tnaflix.com",
  "xtube.com",
  "thumbzilla.com",
  "redgifs.com",
  "ixxx.com",
  "txxx.com",
  "porn.com",
  "sex.com",
  "x.porn",
  "javhd.com",
  "hentai.tv",
  "camwhores.tv",
  "strip.chat",
  "jerkmate.com",
  "flirt4free.com",
  "imlive.com",
  "streamate.com",
  "skipthegames.com",
  "tryst.link",
  "slixa.com",
  "eros.com",
]);

const SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "v.gd",
  "buff.ly",
  "rb.gy",
  "cutt.ly",
  "shorturl.at",
  "rebrand.ly",
  "tiny.cc",
  "lnkd.in",
  "t.ly",
  "s.id",
  "clck.ru",
  "short.io",
  "linktr.ee",
]);

const ADULT_HOST_KEYWORD_RX = /(^|\.)(pornhub|xvideos|xnxx|xhamster|redtube|youporn|spankbang|chaturbate|stripchat|onlyfans|fansly|manyvids|brazzers|bangbros|redgifs|rule34|nhentai|hentai|nsfw|xxx|adult|porn|escort|camgirl|livejasmin|erome|motherless)(\.|$)/i;
const ADULT_PATH_RX = /\/(porn|porno|xxx|nsfw|hentai|nudes|escorts?|camgirls?|onlyfans|leaked-nudes|adult-video|explicit-content)\b/i;

// High-precision explicit text patterns (avoids false positives on medical, breastfeeding, ordinary swimwear, or sportswear)
const EXPLICIT_SOLICITATION_PATTERNS = [
  /\b(dm|pm|message|telegram|whatsapp|snap)\s+(me\s+)?(for|to\s+buy|to\s+see)\s+(my\s+)?(nudes|nudity|explicit|porn|sex\s*tape|xxx|uncensored)\b/i,
  /\b(selling|sell|buy|buying|leaked|leak)\s+(my\s+|her\s+|his\s+)?(nudes|sex\s*tape|porn|xxx|explicit\s+videos?)\b/i,
  /\b(incall|outcall)\b.*\b(escort|hour|overnight|massage|service|discrete|discreet)\b/i,
  /\b(escort|call\s*girl|adult\s+services?|sexual\s+services?|full\s+service\s+escort|happy\s+ending\s+massage|erotic\s+massage)\b/i,
  /\b(watch|stream|download|free)\s+(hd\s+)?(porn|porno|xxx|hentai)\b/i,
  /\b(hardcore\s+porn|pornographic|porn\s+video|sex\s+video|fuck\s+video|uncensored\s+xxx|18\+\s+nsfw)\b/i,
  /\b(subscribe\s+(to|for)\s+(my\s+)?(vip\s+)?(onlyfans|fansly|18\+|nsfw))\b/i,
  /\b(camgirl|cam\s+show|live\s+nude\s+show|explicit\s+sexting|rate\s+my\s+(cock|dick|pussy|tits|boobs|ass))\b/i,
  /\b(blowjob|handjob|rimjob|creampie|gangbang|cumshot|deepthroat|anal\s+sex|oral\s+sex\s+for\s+\$?\d+)\b/i,
  /\b(p[0o]rn|pr[0o]n|s[3e]x\s*t[a@]p[3e]|n[*u.]d[e3]s|[0o]nlyf[@a]ns|1ncall|[3e]sc[0o]rt)\b/i,
];

const BENIGN_CONTEXT_TERMS_RX = /\b(breast\s*feed(ing)?|lactat(ing|ion)|newborn|nursing\s+mother|swimwear|swimsuit|bikini|beachwear|poolside|sportswear|activewear|fitness|gym|workout|marathon|yoga|athletic|medical|anatomy|gynecology|urology|obstetrics|oncology|breast\s+cancer|mammogram|dermatology|physiotherapy|physical\s+therapy|museum|sculpture|renaissance|gallery|education|biology)\b/i;
const BORDERLINE_TERMS_RX = /\b(nude|nudity|naked|lingerie|bikini|swimwear|erotic|sensual|boudoir|seductive|onlyfans|fansly|nsfw|18\+|sexual|fetish|escort|camgirl|camsite|striptease|stripper|strip\s+club|adult\s+(?:film|video|content|site|club|star|entertainment)|web\s*cam\s*(?:girl|model|show)|cleavage|topless)\b/i;

const _readyModDbs = new WeakSet();
const _mediaApprovalCache = new Map(); // storage_key -> { approved, status, reason, sha256, ts }
const MEDIA_CACHE_TTL_MS = 60 * 1000;
const MEDIA_CACHE_MAX = 2000;

export function invalidateMediaModerationCache(storageKey) {
  if (!storageKey) {
    _mediaApprovalCache.clear();
    return;
  }
  const clean = String(storageKey).replace(/^\/+/, "");
  _mediaApprovalCache.delete(clean);
  _mediaApprovalCache.delete("/api/images/" + clean);
  _mediaApprovalCache.delete("/api/videos/" + clean);
}

export async function sha256HexBytes(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256HexString(str) {
  return sha256HexBytes(new TextEncoder().encode(String(str || "")));
}

export async function ensureModerationTables(env) {
  if (!env || !env.DB) return;
  if (_readyModDbs.has(env.DB)) return;

  const stmts = [
    `CREATE TABLE IF NOT EXISTS media_moderation (
      id TEXT PRIMARY KEY,
      storage_key TEXT UNIQUE,
      sha256 TEXT NOT NULL,
      media_kind TEXT NOT NULL DEFAULT 'image',
      mime_type TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'quarantined',
      category TEXT NOT NULL DEFAULT 'safe',
      reason TEXT NOT NULL DEFAULT '',
      rule_version INTEGER NOT NULL DEFAULT 1,
      uploader_user_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_media_mod_sha ON media_moderation(sha256, rule_version, status)",
    "CREATE INDEX IF NOT EXISTS idx_media_mod_key ON media_moderation(storage_key, status)",
    `CREATE TABLE IF NOT EXISTS blocked_media_hashes (
      sha256 TEXT PRIMARY KEY,
      media_kind TEXT NOT NULL DEFAULT 'image',
      reason TEXT NOT NULL DEFAULT '',
      source_report_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS moderation_text_cache (
      cache_key TEXT PRIMARY KEY,
      decision TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'safe',
      reason TEXT NOT NULL DEFAULT '',
      layers_json TEXT NOT NULL DEFAULT '{}',
      rule_version INTEGER NOT NULL DEFAULT 1,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_mod_text_cache_exp ON moderation_text_cache(expires_at)",
    `CREATE TABLE IF NOT EXISTS moderation_decisions (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      user_id TEXT NOT NULL DEFAULT '',
      content_hash TEXT NOT NULL DEFAULT '',
      rule_version INTEGER NOT NULL DEFAULT 1,
      decision TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      layers_json TEXT NOT NULL DEFAULT '{}',
      actor_type TEXT NOT NULL DEFAULT 'auto',
      created_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_mod_decisions_target ON moderation_decisions(target_type, target_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_mod_decisions_user ON moderation_decisions(user_id, created_at DESC)",
    `CREATE TABLE IF NOT EXISTS social_content_reports (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reporter_user_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      moderation_decision_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      resolved_at INTEGER,
      UNIQUE(target_type, target_id, reporter_user_id)
    )`,
    "CREATE INDEX IF NOT EXISTS idx_soc_reports_target ON social_content_reports(target_type, target_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_soc_reports_created ON social_content_reports(created_at DESC)",
    `CREATE TABLE IF NOT EXISTS user_moderation_status (
      user_id TEXT PRIMARY KEY,
      email_normalized TEXT NOT NULL DEFAULT '',
      strike_count INTEGER NOT NULL DEFAULT 0,
      is_restricted INTEGER NOT NULL DEFAULT 0,
      restricted_until INTEGER NOT NULL DEFAULT 0,
      is_banned INTEGER NOT NULL DEFAULT 0,
      last_violation_at INTEGER NOT NULL DEFAULT 0,
      last_reason TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_user_mod_email ON user_moderation_status(email_normalized)",
  ];

  for (const sql of stmts) {
    await env.DB.prepare(sql).run();
  }

  const alterStmts = [
    "ALTER TABLE external_social_posts ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved'",
    "ALTER TABLE external_social_posts ADD COLUMN moderation_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE external_social_posts ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE external_social_posts ADD COLUMN content_hash TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE external_social_profiles ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved'",
    "ALTER TABLE external_social_profiles ADD COLUMN moderation_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE external_social_profiles ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE external_social_communities ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved'",
    "ALTER TABLE external_social_communities ADD COLUMN moderation_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE external_social_communities ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE social_comments ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'active'",
    "ALTER TABLE social_comments ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE social_comments ADD COLUMN moderation_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE business_posts ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'active'",
    "ALTER TABLE business_posts ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE business_posts ADD COLUMN moderation_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE business_posts ADD COLUMN content_hash TEXT NOT NULL DEFAULT ''",
  ];
  for (const sql of alterStmts) {
    try {
      await env.DB.prepare(sql).run();
    } catch {}
  }

  _readyModDbs.add(env.DB);
}

// ---------- Binary & File Integrity Checks ----------

export function validateImageMagicBytes(bytes, declaredMime = "") {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (b.byteLength < 12) {
    return { valid: false, reason: "Image file is empty or corrupted." };
  }

  // Reject disguised scripts/SVG/HTML/executables/archives
  const headText = new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(0, Math.min(256, b.byteLength))).trimStart().toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script") ||
    (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) || // ZIP
    (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) || // PDF
    (b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) || // ELF
    (b[0] === 0x4d && b[1] === 0x5a) // PE/EXE
  ) {
    return { valid: false, disguised: true, reason: "Disguised or non-image file format is not allowed." };
  }

  let detectedMime = "";
  let mediaKind = "image";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    detectedMime = "image/jpeg";
  } else if (
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    detectedMime = "image/png";
  } else if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    detectedMime = "image/webp";
  } else if (
    b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 &&
    (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61
  ) {
    detectedMime = "image/gif";
    mediaKind = "gif";
  }

  if (!detectedMime) {
    return { valid: false, disguised: true, reason: "Unsupported or disguised image format. Use JPEG, PNG, WebP, or GIF." };
  }

  const cleanDecl = String(declaredMime || "").split(";")[0].trim().toLowerCase();
  if (cleanDecl && cleanDecl !== detectedMime && !(cleanDecl === "image/jpg" && detectedMime === "image/jpeg")) {
    return {
      valid: false,
      disguised: true,
      detectedMime,
      reason: `File content (${detectedMime}) does not match declared media type (${cleanDecl}).`,
    };
  }

  return { valid: true, detectedMime, mediaKind };
}

function uint8ArrayToBase64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  let bin = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < b.length; i += chunkSize) {
    bin += String.fromCharCode.apply(null, b.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

function base64ToUint8Array(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function inspectMp4DurationSec(b) {
  // Pure-JS ISOBMFF top-level -> moov -> mvhd parser to verify container structure and duration
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  function readType(off) {
    return String.fromCharCode(b[off], b[off + 1], b[off + 2], b[off + 3]);
  }
  function findBox(start, end, target) {
    let off = start;
    while (off + 8 <= end) {
      let size = dv.getUint32(off, false);
      const type = readType(off + 4);
      let hdr = 8;
      if (size === 1) {
        if (off + 16 > end) break;
        const hi = dv.getUint32(off + 8, false);
        const lo = dv.getUint32(off + 12, false);
        size = hi * 4294967296 + lo;
        hdr = 16;
      } else if (size === 0) {
        size = end - off;
      }
      if (size < hdr || off + size > end) break;
      if (type === target) return { start: off + hdr, end: off + size };
      off += size;
    }
    return null;
  }
  const moov = findBox(0, b.byteLength, "moov");
  if (!moov) return null;
  const mvhd = findBox(moov.start, moov.end, "mvhd");
  if (!mvhd || mvhd.start + 20 > mvhd.end) return null;
  const version = b[mvhd.start];
  if (version === 0 && mvhd.start + 20 <= mvhd.end) {
    const timescale = dv.getUint32(mvhd.start + 12, false);
    const dur = dv.getUint32(mvhd.start + 16, false);
    if (timescale > 0) return dur / timescale;
  } else if (version === 1 && mvhd.start + 32 <= mvhd.end) {
    const timescale = dv.getUint32(mvhd.start + 20, false);
    const hi = dv.getUint32(mvhd.start + 24, false);
    const lo = dv.getUint32(mvhd.start + 28, false);
    const dur = hi * 4294967296 + lo;
    if (timescale > 0) return dur / timescale;
  }
  return null;
}

export async function validateVideoContainerAndExtractFrames(bytes, declaredMime = "", env = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (b.byteLength < 16) {
    return { valid: false, failClosed: true, reason: "Video file is empty or corrupted." };
  }

  const cleanDecl = String(declaredMime || "").split(";")[0].trim().toLowerCase();
  const hasFtyp = b.byteLength >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
  const hasEbml = b.byteLength >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (!hasFtyp && !hasEbml) {
    return { valid: false, disguised: true, failClosed: true, reason: "Disguised or invalid video container format." };
  }
  if (cleanDecl === "video/mp4" && !hasFtyp) {
    return { valid: false, disguised: true, failClosed: true, reason: "File header does not match video/mp4." };
  }
  if (cleanDecl === "video/webm" && !hasEbml) {
    return { valid: false, disguised: true, failClosed: true, reason: "File header does not match video/webm." };
  }

  if (hasFtyp) {
    const mp4Dur = inspectMp4DurationSec(b);
    if (mp4Dur !== null && Number.isFinite(mp4Dur) && mp4Dur > 65) {
      return { valid: false, reason: "Videos must be 60 seconds or shorter." };
    }
  }

  const effectiveMime = cleanDecl || (hasEbml ? "video/webm" : "video/mp4");

  if (env && typeof env.VIDEO_FRAME_EXTRACTOR === "function") {
    try {
      const custom = await env.VIDEO_FRAME_EXTRACTOR({ bytes: b, mimeType: effectiveMime });
      if (!custom || !custom.valid || !Array.isArray(custom.frames) || !custom.frames.length) {
        return {
          valid: false,
          disguised: !!(custom && custom.disguised),
          failClosed: custom && custom.failClosed !== undefined ? !!custom.failClosed : true,
          reason: (custom && custom.reason) || "Video frames could not be inspected.",
        };
      }
      return {
        valid: true,
        durationSec: Number(custom.durationSec || 5),
        width: Number(custom.width || 0),
        height: Number(custom.height || 0),
        codec: String(custom.codec || ""),
        frames: custom.frames,
      };
    } catch {
      return {
        valid: false,
        failClosed: true,
        reason: "Video safety verification failed while inspecting frames.",
      };
    }
  }

  // Cloudflare Workers-compatible remote / service-binding video frame inspector
  const hasServiceBinding = env && env.VIDEO_FRAME_EXTRACTOR_SERVICE && typeof env.VIDEO_FRAME_EXTRACTOR_SERVICE.fetch === "function";
  const extractorUrl = env && typeof env.VIDEO_FRAME_EXTRACTOR_URL === "string" ? env.VIDEO_FRAME_EXTRACTOR_URL.trim() : "";
  if (hasServiceBinding || extractorUrl) {
    try {
      let targetUrl = "https://video-frame-extractor.internal/extract-frames";
      let fetcher = (u, init) => env.VIDEO_FRAME_EXTRACTOR_SERVICE.fetch(u, init);
      if (!hasServiceBinding) {
        const pubCheck = await assertPublicHttpUrl(extractorUrl);
        if (!pubCheck.ok) {
          return { valid: false, failClosed: true, reason: "Configured video inspection service URL is invalid." };
        }
        targetUrl = pubCheck.url.href;
        fetcher = fetch;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const headers = { "content-type": effectiveMime };
        if (env.VIDEO_FRAME_EXTRACTOR_TOKEN) {
          headers["authorization"] = `Bearer ${String(env.VIDEO_FRAME_EXTRACTOR_TOKEN)}`;
        }
        const res = await fetcher(targetUrl, {
          method: "POST",
          headers,
          body: b,
          signal: ctrl.signal,
        });
        if (!res.ok) {
          return { valid: false, failClosed: true, reason: "Video frame inspection service failed; upload blocked." };
        }
        const data = await res.json().catch(() => null);
        if (!data || !data.valid || !Array.isArray(data.frames) || !data.frames.length) {
          return {
            valid: false,
            disguised: !!(data && data.disguised),
            failClosed: true,
            reason: (data && data.reason) || "Video frames could not be inspected.",
          };
        }
        const durationSec = Number(data.durationSec || 5);
        if (durationSec > 65) {
          return { valid: false, reason: "Videos must be 60 seconds or shorter." };
        }
        const frames = data.frames
          .map((f) => {
            if (!f) return null;
            const fBytes = f.bytes instanceof Uint8Array ? f.bytes : (typeof f.base64 === "string" ? base64ToUint8Array(f.base64) : null);
            return fBytes && fBytes.byteLength > 32 ? { mimeType: f.mimeType || "image/jpeg", bytes: fBytes } : null;
          })
          .filter(Boolean);
        if (!frames.length) {
          return { valid: false, failClosed: true, reason: "Could not sample video frames for safety verification; upload blocked." };
        }
        return {
          valid: true,
          durationSec,
          width: Number(data.width || 0),
          height: Number(data.height || 0),
          codec: String(data.codec || ""),
          frames,
        };
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return { valid: false, failClosed: true, reason: "Video safety verification timed out or failed; upload blocked." };
    }
  }

  return {
    valid: false,
    failClosed: true,
    reason: "Video frame inspection is unavailable in this runtime; upload cannot be published.",
  };
}

// ---------- SSRF-Safe IP & URL Normalization / Redirect Inspection ----------

function isIpv4Literal(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  return [m[1], m[2], m[3], m[4]].every((seg) => Number(seg) <= 255);
}

function isIpLiteral(host) {
  const s = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!s) return false;
  if (isIpv4Literal(s)) return true;
  return s.includes(":") && /^[0-9a-f:.%]+$/i.test(s);
}

function hexWordsToIpv4(hiHex, loHex) {
  const hi = parseInt(hiHex, 16);
  const lo = parseInt(loHex, 16);
  if (!Number.isFinite(hi) || !Number.isFinite(lo)) return "";
  return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
}

function isDisallowedIpAddress(ipStr) {
  const s = String(ipStr || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!s) return true;
  if (s.startsWith("::ffff:")) {
    const rest = s.slice(7);
    const hexQuad = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest);
    if (hexQuad) return isDisallowedIpAddress(hexWordsToIpv4(hexQuad[1], hexQuad[2]));
    return isDisallowedIpAddress(rest);
  }
  const compatHex = /^::([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
  if (compatHex) {
    return isDisallowedIpAddress(hexWordsToIpv4(compatHex[1], compatHex[2]));
  }
  if (s === "::1" || s === "::" || s.startsWith("fe80:") || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("ff")) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]), c = Number(m[3]), d = Number(m[4]);
    if ([a, b, c, d].some((n) => n > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }
  // If non-IPv4 and contains colons, block loopback/unspecified/ULA/link-local/multicast/docs/discard
  if (s.includes(":")) {
    return (
      s === "::" ||
      s === "::1" ||
      /^f[cd]/i.test(s) ||
      /^fe[89ab]/i.test(s) ||
      /^ff/i.test(s) ||
      /^2001:0?db8:/i.test(s) ||
      /^0?100::/i.test(s)
    );
  }
  return true;
}

async function resolvePublicDnsViaDoh(host, { dohFetchImpl = fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1800);
  try {
    const queryType = async (qtype) => {
      const res = await dohFetchImpl(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${qtype}`,
        {
          headers: { accept: "application/dns-json" },
          signal: ctrl.signal,
        }
      );
      if (!res.ok) return null;
      return await res.json().catch(() => null);
    };
    const [resA, resAAAA] = await Promise.all([queryType("A"), queryType("AAAA")]);
    if (!resA && !resAAAA) {
      return { ok: false, failClosed: true, reason: "Hostname DNS safety verification could not be completed." };
    }
    const records = [];
    const cnames = [];
    for (const payload of [resA, resAAAA]) {
      if (!payload) continue;
      if (payload.Status === 3 && !resA?.Answer?.length && !resAAAA?.Answer?.length) {
        return { ok: false, reason: "Hostname could not be resolved." };
      }
      if (Array.isArray(payload.Answer)) {
        for (const ans of payload.Answer) {
          if (!ans || !ans.data) continue;
          if (ans.type === 1 || ans.type === 28) {
            records.push(String(ans.data).trim());
          } else if (ans.type === 5) {
            cnames.push(String(ans.data).trim().toLowerCase().replace(/\.+$/, ""));
          }
        }
      }
    }
    for (const cname of cnames) {
      if (
        !cname ||
        cname === "localhost" ||
        cname.endsWith(".local") ||
        cname.endsWith(".internal") ||
        cname.endsWith(".localhost") ||
        cname.endsWith(".localdomain") ||
        cname.endsWith(".home.arpa") ||
        !cname.includes(".") ||
        (isIpLiteral(cname) && isDisallowedIpAddress(cname))
      ) {
        return { ok: false, ssrf: true, reason: "URL CNAME resolves to a restricted network address." };
      }
    }
    if (!records.length) {
      return { ok: false, reason: "Hostname did not resolve to a public IP address." };
    }
    for (const ip of records) {
      if (isDisallowedIpAddress(ip)) {
        return { ok: false, ssrf: true, reason: "URL resolves to a restricted network address." };
      }
    }
    return { ok: true, resolvedCount: records.length };
  } catch {
    return { ok: false, failClosed: true, reason: "Hostname DNS safety verification failed or timed out." };
  } finally {
    clearTimeout(timer);
  }
}

export async function assertPublicHttpUrl(rawUrl, { skipDns = false, dohFetchImpl = fetch } = {}) {
  let u;
  try {
    u = new URL(String(rawUrl || "").trim());
  } catch {
    return { ok: false, reason: "Invalid URL." };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, reason: "Unsupported URL protocol." };
  }
  if (u.username || u.password) {
    return { ok: false, ssrf: true, reason: "URLs with embedded credentials are not permitted." };
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".home.arpa")
  ) {
    return { ok: false, ssrf: true, reason: "Private or local network URLs are not permitted." };
  }
  if (/^(?:\d+|0x[0-9a-f]+)$/i.test(host)) {
    return { ok: false, ssrf: true, reason: "Numeric IP URLs are not permitted." };
  }
  if (isIpLiteral(host)) {
    if (isDisallowedIpAddress(host)) {
      return { ok: false, ssrf: true, reason: "Private or reserved IP URLs are not permitted." };
    }
    return { ok: true, url: u };
  }
  if (!host.includes(".")) {
    return { ok: false, ssrf: true, reason: "Internal single-label hostnames are not permitted." };
  }
  if (!skipDns) {
    const doh = await resolvePublicDnsViaDoh(host, { dohFetchImpl });
    if (!doh.ok) {
      return doh;
    }
  }
  return { ok: true, url: u };
}

function normalizeUrlCandidateText(raw) {
  let s = String(raw || "");
  s = s.replace(/[\u200B-\u200D\uFEFF]/g, "");
  s = s.replace(/\s*\[\s*\.\s*\]\s*/g, ".");
  s = s.replace(/\s*\(\s*dot\s*\)\s*/gi, ".");
  return s;
}

export function extractUrlsFromText(text) {
  const cleaned = normalizeUrlCandidateText(text);
  const found = new Set();
  const fullRx = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;
  let m;
  while ((m = fullRx.exec(cleaned)) !== null) {
    found.add(m[0].replace(/[.,;!?]+$/, ""));
  }
  // Bare domains (including obfuscated adult domains without protocol)
  const bareRx = /\b(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[^\s<>"'`)\]]*)?/gi;
  while ((m = bareRx.exec(cleaned)) !== null) {
    const full = m[0].replace(/[.,;!?]+$/, "");
    const host = String(m[1] || "").toLowerCase();
    if (!host || /\.(png|jpg|jpeg|webp|gif|mp4|webm|pdf|js|css|json)$/i.test(host)) {
      // keep media filenames out unless they sit inside a real domain path
      if (!/^(?:[a-z0-9-]+\.)+(com|net|org|tv|xxx|porn|sex|adult|me|io|ly|co|to|app|link|chat|club|site|online|live|xyz|info)\b/i.test(host)) {
        continue;
      }
    }
    if ([...found].some((u) => u.toLowerCase().includes(full.toLowerCase()))) continue;
    found.add("https://" + full);
  }
  return [...found];
}

function classifyNormalizedUrl(urlStr) {
  let u;
  try {
    u = new URL(urlStr);
  } catch {
    return { blocked: false, isShortener: false, host: "" };
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  let decodedPath = u.pathname + u.search + u.hash;
  try {
    decodedPath = decodeURIComponent(decodedPath);
  } catch {}
  const tld = host.split(".").pop() || "";

  if (ADULT_TLDS.has(tld)) {
    return { blocked: true, category: "adult_links", host, reason: `Links to adult domain (.${tld}) are prohibited on Procinity.` };
  }
  for (const badHost of KNOWN_ADULT_HOSTS) {
    if (host === badHost || host.endsWith("." + badHost)) {
      return { blocked: true, category: "adult_links", host, reason: `Links to adult/pornographic site (${badHost}) are prohibited on Procinity.` };
    }
  }
  if (ADULT_HOST_KEYWORD_RX.test(host)) {
    return { blocked: true, category: "adult_links", host, reason: "Links to adult or sexually explicit domains are prohibited on Procinity." };
  }
  if (ADULT_PATH_RX.test(decodedPath)) {
    return { blocked: true, category: "adult_links", host, reason: "Links pointing to adult or explicit pages are prohibited on Procinity." };
  }

  const isShortener = SHORTENER_HOSTS.has(host);
  return { blocked: false, isShortener, host, normalizedUrl: u.href };
}

async function resolveRedirectAndMeta(startUrl, { maxHops = 5, timeoutMs = 3500, fetchImpl = fetch, dohFetchImpl = fetch } = {}) {
  const visited = [];
  let currentUrl = startUrl;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const skipDns = fetchImpl !== fetch && dohFetchImpl === fetch;
    for (let hop = 0; hop <= maxHops; hop++) {
      const pubCheck = await assertPublicHttpUrl(currentUrl, { skipDns, dohFetchImpl });
      if (!pubCheck.ok) {
        return { ok: false, ssrf: !!pubCheck.ssrf, failClosed: !pubCheck.ssrf, chain: visited, reason: pubCheck.reason };
      }
      const cls = classifyNormalizedUrl(pubCheck.url.href);
      visited.push(pubCheck.url.href);
      if (cls.blocked) {
        return { ok: true, blocked: true, category: cls.category, reason: cls.reason, finalUrl: pubCheck.url.href, chain: visited };
      }

      const res = await fetchImpl(pubCheck.url.href, {
        method: "GET",
        redirect: "manual",
        headers: {
          "user-agent": "ProcinitySafetyCheck/1.0",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          range: "bytes=0-32767",
        },
        signal: ctrl.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        try { await res.body?.cancel(); } catch {}
        if (!loc) {
          return {
            ok: false,
            failClosed: true,
            chain: visited,
            reason: "External redirect did not provide a valid destination.",
          };
        }
        if (hop >= maxHops) {
          return {
            ok: false,
            failClosed: true,
            chain: visited,
            reason: "Too many external redirects.",
          };
        }
        currentUrl = new URL(loc, pubCheck.url).href;
        continue;
      }

      const ct = String(res.headers.get("content-type") || "").toLowerCase();
      let title = "";
      let metaDesc = "";
      let adultMetaRating = false;
      if (ct.includes("text/html") || ct.includes("xhtml")) {
        const chunk = await res.text().catch(() => "");
        const headSlice = chunk.slice(0, 32768);
        const tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(headSlice);
        if (tm) title = tm[1].replace(/\s+/g, " ").trim().slice(0, 200);
        const ogT = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(headSlice);
        const ogD = /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i.exec(headSlice);
        metaDesc = ((ogT ? ogT[1] : "") + " " + (ogD ? ogD[1] : "")).trim().slice(0, 400);
        if (/RTA-5042-1996-1400-1577-RTA/i.test(headSlice) || /<meta[^>]+name=["']rating["'][^>]+content=["']\s*(adult|mature|18\+)\s*["']/i.test(headSlice)) {
          adultMetaRating = true;
        }
      } else {
        try { await res.body?.cancel(); } catch {}
      }

      return {
        ok: true,
        blocked: adultMetaRating,
        category: adultMetaRating ? "adult_links" : "safe",
        reason: adultMetaRating ? "Linked page is labeled for adult/explicit content (RTA/adult rating)." : "",
        finalUrl: pubCheck.url.href,
        title,
        metaDesc,
        chain: visited,
      };
    }

    return { ok: false, failClosed: true, chain: visited, reason: "Too many external redirects." };
  } catch (err) {
    return {
      ok: false,
      failClosed: true,
      chain: visited,
      reason: "Could not verify shortened or external redirect link.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function normalizeAndInspectUrls(input, { resolveRedirects = false, timeoutMs = 3500, fetchImpl = fetch, dohFetchImpl = fetch } = {}) {
  const candidates = Array.isArray(input)
    ? input.flatMap((x) => (x ? extractUrlsFromText(String(x)) : []))
    : extractUrlsFromText(String(input || ""));

  const uniqueUrls = [...new Set(candidates.map((u) => u.trim()).filter(Boolean))].slice(0, 12);
  const resolvedTargets = [];

  for (const rawUrl of uniqueUrls) {
    const cls = classifyNormalizedUrl(rawUrl);
    if (cls.blocked) {
      return {
        blocked: true,
        failClosed: false,
        category: cls.category,
        reason: cls.reason,
        urls: uniqueUrls,
        resolvedTargets,
      };
    }

    if (resolveRedirects && (cls.isShortener || resolveRedirects === "all")) {
      const resolved = await resolveRedirectAndMeta(cls.normalizedUrl || rawUrl, { timeoutMs, fetchImpl, dohFetchImpl });
      if (!resolved.ok) {
        // Shorteners that fail to resolve cannot bypass adult link filtering
        if (cls.isShortener || resolved.ssrf || (resolveRedirects === "all" && resolved.failClosed)) {
          return {
            blocked: true,
            failClosed: !resolved.ssrf,
            category: "adult_links",
            reason: resolved.ssrf
              ? resolved.reason
              : "Shortened link could not be verified safely and cannot be published.",
            urls: uniqueUrls,
            resolvedTargets,
          };
        }
      } else {
        resolvedTargets.push(resolved);
        if (resolved.blocked) {
          return {
            blocked: true,
            failClosed: false,
            category: resolved.category || "adult_links",
            reason: resolved.reason || "External link redirects to prohibited adult content.",
            urls: uniqueUrls,
            resolvedTargets,
          };
        }
        const metaText = `${resolved.title || ""} ${resolved.metaDesc || ""}`.trim();
        if (metaText) {
          const det = deterministicTextCheck(metaText);
          if (det.blocked) {
            return {
              blocked: true,
              failClosed: false,
              category: det.category,
              reason: "Linked page advertises adult or sexually explicit content.",
              urls: uniqueUrls,
              resolvedTargets,
            };
          }
        }
      }
    }
  }

  return {
    blocked: false,
    failClosed: false,
    category: "safe",
    reason: "",
    urls: uniqueUrls,
    resolvedTargets,
  };
}

export async function fetchPublicMediaBytes(urlStr, { timeoutMs = 7000, maxBytes = 6 * 1024 * 1024, fetchImpl = fetch, dohFetchImpl = fetch } = {}) {
  const skipDns = fetchImpl !== fetch && dohFetchImpl === fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let cur = String(urlStr || "").trim();
    for (let hop = 0; hop <= 4; hop++) {
      const checkHop = await assertPublicHttpUrl(cur, { skipDns, dohFetchImpl });
      if (!checkHop.ok) {
        return { ok: false, ssrf: !!checkHop.ssrf, failClosed: !checkHop.ssrf, reason: checkHop.reason || "Media URL could not be validated." };
      }
      const cls = classifyNormalizedUrl(checkHop.url.href);
      if (cls.blocked) {
        return { ok: false, blocked: true, category: "adult_links", reason: cls.reason };
      }
      const res = await fetchImpl(checkHop.url.href, {
        method: "GET",
        redirect: "manual",
        headers: { "user-agent": "ProcinitySafetyCheck/1.0", accept: "image/*,video/*;q=0.5" },
        signal: ctrl.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        try { await res.body?.cancel(); } catch {}
        if (!loc) return { ok: false, failClosed: true, reason: "Invalid media redirect." };
        cur = new URL(loc, checkHop.url).href;
        const redirCls = classifyNormalizedUrl(cur);
        if (redirCls.blocked) {
          return { ok: false, blocked: true, category: "adult_links", reason: redirCls.reason };
        }
        continue;
      }
      if (!res.ok) {
        return { ok: false, failClosed: true, reason: `Media returned HTTP ${res.status}.` };
      }
      const cl = Number(res.headers.get("content-length") || 0);
      if (cl > maxBytes) {
        return { ok: false, failClosed: true, reason: "External media exceeds inspection size limit." };
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > maxBytes) {
        return { ok: false, failClosed: true, reason: "External media exceeds inspection size limit." };
      }
      return {
        ok: true,
        bytes: buf,
        contentType: String(res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(),
        finalUrl: checkHop.url.href,
      };
    }
    return { ok: false, failClosed: true, reason: "Too many media redirects." };
  } catch {
    return { ok: false, failClosed: true, reason: "Timed out or failed fetching media for safety verification." };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Platform Labels & Text Pre-Checks ----------

export function extractPlatformSafetySignals(rawPost) {
  if (!rawPost || typeof rawPost !== "object") return { blocked: false };
  const labelSources = [];
  if (Array.isArray(rawPost.labels)) labelSources.push(...rawPost.labels);
  if (rawPost.author && Array.isArray(rawPost.author.labels)) labelSources.push(...rawPost.author.labels);
  if (rawPost.embed && Array.isArray(rawPost.embed.labels)) labelSources.push(...rawPost.embed.labels);
  if (rawPost.embed && rawPost.embed.media && Array.isArray(rawPost.embed.media.labels)) {
    labelSources.push(...rawPost.embed.media.labels);
  }
  if (rawPost.embed && rawPost.embed.record) {
    const rec = rawPost.embed.record;
    if (Array.isArray(rec.labels)) labelSources.push(...rec.labels);
    if (rec.author && Array.isArray(rec.author.labels)) labelSources.push(...rec.author.labels);
  }
  for (const lbl of labelSources) {
    const val = String((lbl && (lbl.val || lbl)) || "").trim().toLowerCase();
    if (ADULT_LABEL_SET.has(val)) {
      return {
        blocked: true,
        category: val === "nudity" ? "nudity" : "pornography",
        reason: `Source platform labeled this content as prohibited (${val}).`,
      };
    }
  }
  if (rawPost.nsfw === true) {
    return {
      blocked: true,
      category: "pornography",
      reason: "Source platform marked this content as NSFW/adult.",
    };
  }
  return { blocked: false };
}

export function deterministicTextCheck(text) {
  const raw = String(text || "").trim();
  if (!raw) return { blocked: false, needsSemanticReview: false };
  const normalized = normalizeUrlCandidateText(raw);

  for (const rx of EXPLICIT_SOLICITATION_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        blocked: true,
        needsSemanticReview: false,
        category: "sexual_solicitation",
        reason: "This content violates Procinity's prohibition against explicit sexual content or sexual solicitation.",
      };
    }
  }

  // If 🔞 emoji appears without benign educational/news context
  if (/🔞/.test(normalized) && !BENIGN_CONTEXT_TERMS_RX.test(normalized)) {
    return {
      blocked: true,
      needsSemanticReview: false,
      category: "explicit_sexual",
      reason: "Adult-only (18+) content is prohibited on Procinity Social.",
    };
  }

  const hasBorderline = BORDERLINE_TERMS_RX.test(normalized);
  const hasBenign = BENIGN_CONTEXT_TERMS_RX.test(normalized);
  return {
    blocked: false,
    needsSemanticReview: hasBorderline && !hasBenign ? true : hasBorderline,
  };
}

// ---------- Gemini Multimodal Classifier ----------

const MODERATION_SYSTEM_INSTRUCTION = `You are Procinity's strict trust-and-safety content moderator for a public business, community, and social feed.
Evaluate the provided text, URLs/metadata, and/or images/video frames against Procinity's Strict Adult and Nudity Policy.

STRICTLY BLOCK ("decision": "block") ANY of the following:
- Full or partial nudity, including exposed genitalia, exposed anus, exposed female breasts/nipples/areola (outside genuine non-sexual breastfeeding), or exposed bare buttocks in sexualized/explicit framing.
- Explicit sexual imagery, videos, animations, hentai, cartoons, or erotic illustrations.
- Pornography or sexually explicit content.
- Sexual acts, simulated sexual acts, sexual solicitation, escorting, camgirl/adult creator promotion, paid sexual services, or explicit sexting offers.
- Sexually suggestive content primarily intended to arouse (e.g., erotic posing focusing on genitals/breasts, fetish content, explicit lingerie/bikini thirst-trap promotional posts for adult pages).
- Nude or sexually explicit profile avatars, cover images, or thumbnails.
- Links, redirects, shorteners, or embeds intended to direct users to pornography or adult creator/cam platforms.

IMPORTANT CONTEXT PRESERVATION — ALLOW ("decision": "allow") legitimate, non-pornographic human and everyday content:
- Everyday life, portraits, selfies, friendships, and personal updates.
- Fashion, beauty, makeup, modeling, and lifestyle photography that is non-explicit and non-arousing.
- Ordinary swimwear/beachwear/pool photos, sportswear, athletic uniforms, gym/fitness workouts, running, yoga, and outdoor activities.
- Genuine maternal breastfeeding / infant care.
- Legitimate medical, anatomical, health-awareness, or educational content.
- Classical non-pornographic art, museum sculptures, and cultural photography.
- Food, cooking, restaurants, travel, tourism, business updates, products, technology, creative work, and family celebrations.

Do NOT classify ordinary swimwear, fitness photos, breastfeeding, medical/educational material, or respectful fashion/art as pornography. Inspect actual visual/contextual intent.
Respond ONLY in the requested JSON schema.`;

const MODERATION_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    decision: { type: "string", enum: ["allow", "block"] },
    category: {
      type: "string",
      enum: [
        "safe",
        "nudity",
        "explicit_sexual",
        "pornography",
        "sexual_solicitation",
        "sexually_suggestive",
        "adult_links",
      ],
    },
    confidence: { type: "number" },
    reason: { type: "string" },
    context_note: { type: "string" },
  },
  required: ["decision", "category", "confidence", "reason"],
};

const _invalidGeminiKeys = new Set();

function getConfiguredGeminiKey(env) {
  return String(
    (env && env.GEMINI_API_KEY) ||
    (typeof process !== "undefined" && process.env && process.env.GEMINI_API_KEY) ||
    ""
  ).trim().replace(/^['"]|['"]$/g, "").trim();
}

export function hasAiClassifierConfigured(env) {
  if (env && typeof env.CONTENT_MODERATOR === "function") return true;
  const k = getConfiguredGeminiKey(env);
  if (!k || _invalidGeminiKeys.has(k)) return false;
  return true;
}

export async function classifyWithGemini({
  text = "",
  title = "",
  urls = [],
  resolvedTargets = [],
  images = [],
  kind = "post",
  contextLabel = "",
  env = {},
  timeoutMs = 12000,
} = {}) {
  const payload = {
    kind,
    contextLabel,
    title: String(title || "").slice(0, 300),
    text: String(text || "").slice(0, 2000),
    urls: Array.isArray(urls) ? urls.slice(0, 12) : [],
    resolvedTargets: Array.isArray(resolvedTargets) ? resolvedTargets.slice(0, 6) : [],
    images: Array.isArray(images)
      ? images.map((im) => ({ mimeType: im.mimeType || "image/jpeg", bytes: im.bytes }))
      : [],
  };

  // Optional injected safety classifier (used in deterministic integration/unit tests)
  if (env && typeof env.CONTENT_MODERATOR === "function") {
    try {
      const res = await Promise.race([
        Promise.resolve().then(() => env.CONTENT_MODERATOR(payload)),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Classifier timeout")), timeoutMs)),
      ]);
      if (!res || (res.decision !== "allow" && res.decision !== "block")) {
        return {
          available: true,
          ok: false,
          failClosed: true,
          decision: "quarantine",
          category: "verification_unavailable",
          confidence: 0,
          reason: "Content safety classifier returned an invalid response; content cannot be published.",
        };
      }
      return {
        available: true,
        ok: true,
        failClosed: false,
        decision: res.decision,
        category: String(res.category || (res.decision === "block" ? "explicit_sexual" : "safe")),
        confidence: Number.isFinite(Number(res.confidence)) ? Number(res.confidence) : 0.9,
        reason: String(res.reason || (res.decision === "block" ? "Blocked by adult and nudity safety policy." : "")),
        contextNote: String(res.context_note || ""),
      };
    } catch {
      return {
        available: true,
        ok: false,
        failClosed: true,
        decision: "quarantine",
        category: "verification_unavailable",
        confidence: 0,
        reason: "Content safety verification timed out or failed; content cannot be published until verified.",
      };
    }
  }

  const apiKey = getConfiguredGeminiKey(env);

  if (!apiKey || _invalidGeminiKeys.has(apiKey)) {
    return {
      available: false,
      ok: false,
      failClosed: true,
      invalidKey: !!apiKey && _invalidGeminiKeys.has(apiKey),
      decision: "quarantine",
      category: "verification_unavailable",
      confidence: 0,
      reason: "Automated safety verification is not configured right now; media cannot be published until verification is enabled.",
    };
  }

  const parts = [];
  const metaLines = [
    `Content Type: ${kind}${contextLabel ? ` (${contextLabel})` : ""}`,
    payload.title ? `Title: ${payload.title}` : "",
    payload.text ? `Text/Caption: ${payload.text}` : "",
    payload.urls.length ? `URLs: ${payload.urls.join(", ")}` : "",
    payload.resolvedTargets.length
      ? `Resolved URL Targets: ${payload.resolvedTargets.map((t) => `${t.finalUrl || ""} [${t.title || ""} ${t.metaDesc || ""}]`).join(" | ")}`
      : "",
    payload.images.length ? `Attached Visual Samples: ${payload.images.length} image/frame(s)` : "",
  ].filter(Boolean);

  const inputParts = [
    { type: "text", text: metaLines.join("\n") || "Inspect attached visual sample." },
  ];

  for (const im of payload.images.slice(0, 5)) {
    const b = im.bytes instanceof Uint8Array ? im.bytes : new Uint8Array(im.bytes || 0);
    if (!b.byteLength) continue;
    inputParts.push({
      type: "image",
      mime_type: im.mimeType || "image/jpeg",
      data: uint8ArrayToBase64(b),
    });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    const interaction = await Promise.race([
      ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputParts,
        system_instruction: MODERATION_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: MODERATION_RESPONSE_SCHEMA,
        },
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini moderation timeout")), timeoutMs)),
    ]);

    const rawText = typeof interaction?.output_text === "string"
      ? interaction.output_text
      : "";
    const parsed = JSON.parse(String(rawText || ""));
    if (!parsed || (parsed.decision !== "allow" && parsed.decision !== "block")) {
      throw new Error("Invalid schema decision");
    }
    return {
      available: true,
      ok: true,
      failClosed: false,
      decision: parsed.decision,
      category: String(parsed.category || (parsed.decision === "block" ? "explicit_sexual" : "safe")),
      confidence: Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.9,
      reason: String(parsed.reason || (parsed.decision === "block" ? "Blocked by Procinity's adult and nudity policy." : "")),
      contextNote: String(parsed.context_note || ""),
    };
  } catch (err) {
    const rawDetail = `${err?.statusCode || ""} ${typeof err?.body === "string" ? err.body : ""} ${err?.message || err || ""}`;
    const isInvalidKey = /API_KEY_INVALID|API key not valid/i.test(rawDetail);
    if (isInvalidKey && apiKey) {
      const firstReport = !_invalidGeminiKeys.has(apiKey);
      _invalidGeminiKeys.add(apiKey);
      if (firstReport) {
        console.info("[Moderation] Automated Gemini key is not active; update GEMINI_API_KEY in Settings > Secrets.");
      }
    } else {
      const safeErr = rawDetail
        .replace(/AIza[0-9A-Za-z_-]+/g, "[KEY]")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 140);
      console.warn("[Moderation] Gemini verification error:", safeErr);
    }
    return {
      available: !isInvalidKey,
      ok: false,
      failClosed: true,
      invalidKey: isInvalidKey,
      decision: "quarantine",
      category: "verification_unavailable",
      confidence: 0,
      reason: isInvalidKey
        ? "Automated safety verification key is not active."
        : "Content safety verification failed or timed out; content cannot be published until verified.",
    };
  }
}

// ---------- Audit Log, Cache & Repeat Offender Tracking ----------

export async function recordModerationDecision(env, {
  targetType,
  targetId = "",
  userId = "",
  contentHash = "",
  decision,
  category = "",
  reason = "",
  layers = {},
  actorType = "auto",
} = {}) {
  if (!env || !env.DB) return "";
  await ensureModerationTables(env);
  const id = "mdec_" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
  const now = Date.now();
  try {
    await env.DB.prepare(
      "INSERT INTO moderation_decisions(id,target_type,target_id,user_id,content_hash,rule_version,decision,category,reason,layers_json,actor_type,created_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
    )
      .bind(
        id,
        String(targetType || "unknown").slice(0, 48),
        String(targetId || "").slice(0, 140),
        String(userId || "").slice(0, 120),
        String(contentHash || "").slice(0, 128),
        MODERATION_RULE_VERSION,
        String(decision || "quarantine").slice(0, 24),
        String(category || "").slice(0, 64),
        String(reason || "").slice(0, 300),
        JSON.stringify(layers || {}).slice(0, 2000),
        String(actorType || "auto").slice(0, 32),
        now
      )
      .run();
  } catch {}
  return id;
}

export async function addBlockedMediaHash(env, { sha256, mediaKind = "image", reason = "", sourceReportId = "" } = {}) {
  if (!env || !env.DB || !sha256) return;
  await ensureModerationTables(env);
  try {
    await env.DB.prepare(
      "INSERT INTO blocked_media_hashes(sha256,media_kind,reason,source_report_id,created_at) VALUES(?,?,?,?,?) " +
      "ON CONFLICT(sha256) DO UPDATE SET reason=excluded.reason, source_report_id=CASE WHEN excluded.source_report_id<>'' THEN excluded.source_report_id ELSE blocked_media_hashes.source_report_id END"
    )
      .bind(String(sha256), String(mediaKind || "image"), String(reason || "Prohibited adult/nudity media.").slice(0, 250), String(sourceReportId || ""), Date.now())
      .run();
  } catch {}
}

export async function checkUserModerationStanding(env, userId) {
  if (!env || !env.DB || !userId) return { allowed: true, strikes: 0 };
  await ensureModerationTables(env);
  try {
    const row = await env.DB.prepare(
      "SELECT strike_count, is_restricted, restricted_until, is_banned, last_reason FROM user_moderation_status WHERE user_id=?"
    ).bind(userId).first();
    const now = Date.now();
    if (row && row.is_banned) {
      return {
        allowed: false,
        status: 403,
        strikes: Number(row.strike_count || 0),
        reason: "Your account is suspended from posting or uploading due to repeated adult or nudity policy violations.",
      };
    }
    if (row && row.is_restricted && Number(row.restricted_until || 0) > now) {
      return {
        allowed: false,
        status: 403,
        strikes: Number(row.strike_count || 0),
        reason: "Posting and uploads are temporarily restricted on your account due to repeated safety policy violations.",
      };
    }
    // Check if same normalized email had prior ban/restriction on a deleted/re-created account
    const uRow = await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(userId).first().catch(() => null);
    if (uRow && uRow.email) {
      const normEmail = String(uRow.email).trim().toLowerCase();
      const priorBanned = await env.DB.prepare(
        "SELECT strike_count FROM user_moderation_status WHERE email_normalized=? AND (is_banned=1 OR (is_restricted=1 AND restricted_until>?)) AND user_id<>? LIMIT 1"
      ).bind(normEmail, now, userId).first().catch(() => null);
      if (priorBanned) {
        return {
          allowed: false,
          status: 403,
          strikes: Number(priorBanned.strike_count || 3),
          reason: "This account is restricted due to prior safety policy violations.",
        };
      }
    }
    return { allowed: true, strikes: Number((row && row.strike_count) || 0) };
  } catch {
    return { allowed: true, strikes: 0 };
  }
}

export async function recordUserViolation(env, userId, reason = "") {
  if (!env || !env.DB || !userId) return { strikes: 0, restricted: false, banned: false };
  await ensureModerationTables(env);
  const now = Date.now();
  let normEmail = "";
  try {
    const uRow = await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(userId).first();
    if (uRow && uRow.email) normEmail = String(uRow.email).trim().toLowerCase();
  } catch {}
  try {
    const existing = await env.DB.prepare(
      "SELECT strike_count, is_banned FROM user_moderation_status WHERE user_id=?"
    ).bind(userId).first();
    const nextStrikes = Number((existing && existing.strike_count) || 0) + 1;
    const isRestricted = nextStrikes >= 3 ? 1 : 0;
    const isBanned = nextStrikes >= 5 || (existing && existing.is_banned) ? 1 : 0;
    const restrictedUntil = isRestricted ? now + 24 * 3600 * 1000 : 0;
    await env.DB.prepare(
      "INSERT INTO user_moderation_status(user_id,email_normalized,strike_count,is_restricted,restricted_until,is_banned,last_violation_at,last_reason,updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(user_id) DO UPDATE SET " +
        "email_normalized=CASE WHEN excluded.email_normalized<>'' THEN excluded.email_normalized ELSE user_moderation_status.email_normalized END," +
        "strike_count=excluded.strike_count," +
        "is_restricted=excluded.is_restricted," +
        "restricted_until=excluded.restricted_until," +
        "is_banned=excluded.is_banned," +
        "last_violation_at=excluded.last_violation_at," +
        "last_reason=excluded.last_reason," +
        "updated_at=excluded.updated_at"
    )
      .bind(userId, normEmail, nextStrikes, isRestricted, restrictedUntil, isBanned, now, String(reason || "").slice(0, 240), now)
      .run();
    return { strikes: nextStrikes, restricted: !!isRestricted, banned: !!isBanned };
  } catch {
    return { strikes: 0, restricted: false, banned: false };
  }
}

export async function recordMediaModerationEntry(env, {
  storageKey,
  sha256,
  mediaKind = "image",
  mimeType = "",
  status,
  category = "safe",
  reason = "",
  userId = "",
}) {
  if (!env || !env.DB || !sha256) return;
  await ensureModerationTables(env);
  const now = Date.now();
  const id = "mmed_" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
  const cleanKey = storageKey ? String(storageKey).replace(/^\/+/, "") : null;
  if (cleanKey) {
    await env.DB.prepare(
      "INSERT INTO media_moderation(id,storage_key,sha256,media_kind,mime_type,status,category,reason,rule_version,uploader_user_id,created_at,updated_at) " +
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(storage_key) DO UPDATE SET " +
        "sha256=excluded.sha256,media_kind=excluded.media_kind,mime_type=excluded.mime_type," +
        "status=excluded.status,category=excluded.category,reason=excluded.reason," +
        "rule_version=excluded.rule_version,updated_at=excluded.updated_at"
    )
      .bind(id, cleanKey, sha256, mediaKind, mimeType, status, category, String(reason || "").slice(0, 300), MODERATION_RULE_VERSION, userId, now, now)
      .run();
    invalidateMediaModerationCache(cleanKey);
  } else {
    await env.DB.prepare(
      "INSERT INTO media_moderation(id,storage_key,sha256,media_kind,mime_type,status,category,reason,rule_version,uploader_user_id,created_at,updated_at) " +
      "VALUES(?,NULL,?,?,?,?,?,?,?,?,?,?)"
    )
      .bind(id, sha256, mediaKind, mimeType, status, category, String(reason || "").slice(0, 300), MODERATION_RULE_VERSION, userId, now, now)
      .run();
  }
}

export async function isStorageKeyApproved(env, key) {
  const cleanKey = String(key || "").replace(/^\/+/, "");
  if (!cleanKey) return { approved: false, status: "missing", reason: "Invalid media reference." };
  const cached = _mediaApprovalCache.get(cleanKey);
  if (cached && Date.now() - cached.ts < MEDIA_CACHE_TTL_MS) {
    return cached;
  }
  if (!env || !env.DB) return { approved: false, status: "quarantined", reason: "Media safety verification unavailable." };
  await ensureModerationTables(env);
  const row = await env.DB.prepare(
    "SELECT status, reason, sha256, rule_version FROM media_moderation WHERE storage_key=? LIMIT 1"
  ).bind(cleanKey).first().catch(() => null);

  let entry;
  if (!row) {
    entry = {
      approved: false,
      status: "quarantined",
      reason: "This media has not cleared safety verification and cannot be served publicly.",
      sha256: "",
      ts: Date.now(),
    };
  } else {
    const isBlockedHash = row.sha256
      ? await env.DB.prepare("SELECT 1 FROM blocked_media_hashes WHERE sha256=? LIMIT 1").bind(row.sha256).first().catch(() => null)
      : null;
    if (isBlockedHash || row.status !== "approved") {
      entry = {
        approved: false,
        status: isBlockedHash ? "rejected" : row.status,
        reason: row.reason || "This media was blocked or quarantined under Procinity's adult and nudity policy.",
        sha256: row.sha256 || "",
        ts: Date.now(),
      };
    } else {
      entry = { approved: true, status: "approved", reason: "", sha256: row.sha256 || "", ts: Date.now() };
    }
  }

  if (_mediaApprovalCache.size >= MEDIA_CACHE_MAX) {
    const firstKey = _mediaApprovalCache.keys().next().value;
    if (firstKey) _mediaApprovalCache.delete(firstKey);
  }
  _mediaApprovalCache.set(cleanKey, entry);
  return entry;
}

// ---------- Main Media Upload Moderation Gates ----------

export async function moderateUploadedImage(env, {
  bytes,
  contentType = "",
  userId = "",
  targetType = "upload_image",
  targetId = "",
  storageKey = "",
  label = "Image",
} = {}) {
  await ensureModerationTables(env);
  if (userId) {
    const standing = await checkUserModerationStanding(env, userId);
    if (!standing.allowed) {
      return { allowed: false, status: "rejected", httpStatus: 403, reason: standing.reason, failClosed: false };
    }
  }

  const magic = validateImageMagicBytes(bytes, contentType);
  if (!magic.valid) {
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      decision: "block",
      category: "disguised_media",
      reason: magic.reason,
      layers: { magic },
    });
    return { allowed: false, status: "rejected", httpStatus: 400, reason: magic.reason, failClosed: false };
  }

  const sha = await sha256HexBytes(bytes);

  // Check blocked-hash registry (stops reposts of confirmed prohibited media even from new accounts)
  const blockedHash = await env.DB.prepare("SELECT reason FROM blocked_media_hashes WHERE sha256=? LIMIT 1")
    .bind(sha).first().catch(() => null);
  if (blockedHash) {
    const msg = blockedHash.reason || `${label} matches media removed for violating Procinity's adult and nudity policy.`;
    if (userId) await recordUserViolation(env, userId, msg);
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash: sha,
      decision: "block",
      category: "repost_blocked_media",
      reason: msg,
      layers: { blockedHash: true },
    });
    return { allowed: false, status: "rejected", httpStatus: 422, sha256: sha, reason: msg, failClosed: false };
  }

  // Fast cache check for unchanged already-scanned media at current rule_version
  const cachedMedia = await env.DB.prepare(
    "SELECT status, category, reason FROM media_moderation WHERE sha256=? AND rule_version=? AND status IN ('approved','rejected') ORDER BY updated_at DESC LIMIT 1"
  ).bind(sha, MODERATION_RULE_VERSION).first().catch(() => null);

  if (cachedMedia && cachedMedia.status === "approved") {
    if (storageKey) {
      await recordMediaModerationEntry(env, {
        storageKey,
        sha256: sha,
        mediaKind: magic.mediaKind,
        mimeType: magic.detectedMime,
        status: "approved",
        category: "safe",
        userId,
      });
    }
    return {
      allowed: true,
      status: "approved",
      sha256: sha,
      mimeType: magic.detectedMime,
      mediaKind: magic.mediaKind,
      cached: true,
    };
  }
  if (cachedMedia && cachedMedia.status === "rejected") {
    const msg = cachedMedia.reason || `${label} violates Procinity's strict adult and nudity policy.`;
    if (userId) await recordUserViolation(env, userId, msg);
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash: sha,
      decision: "block",
      category: cachedMedia.category || "nudity",
      reason: msg,
      layers: { cachedMedia: true },
    });
    return { allowed: false, status: "rejected", httpStatus: 422, sha256: sha, reason: msg, failClosed: false };
  }

  // Multimodal AI safety classification (ALWAYS required for uploaded media; FAIL CLOSED if unavailable/error/timeout)
  const aiRes = await classifyWithGemini({
    images: [{ mimeType: magic.detectedMime, bytes }],
    kind: targetType,
    contextLabel: label,
    env,
    timeoutMs: 12000,
  });

  if (!aiRes.ok || aiRes.failClosed) {
    const msg = aiRes.reason || `${label} cannot be published until automated safety verification succeeds.`;
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash: sha,
      decision: "quarantine",
      category: "verification_unavailable",
      reason: msg,
      layers: { aiAvailable: aiRes.available, failClosed: true },
    });
    return {
      allowed: false,
      status: "quarantined",
      httpStatus: 503,
      sha256: sha,
      reason: msg,
      failClosed: true,
    };
  }

  if (aiRes.decision === "block") {
    const msg = aiRes.reason || `${label} violates Procinity's strict adult and nudity policy and cannot be uploaded.`;
    await addBlockedMediaHash(env, { sha256: sha, mediaKind: magic.mediaKind, reason: msg });
    await recordMediaModerationEntry(env, {
      storageKey: storageKey || null,
      sha256: sha,
      mediaKind: magic.mediaKind,
      mimeType: magic.detectedMime,
      status: "rejected",
      category: aiRes.category,
      reason: msg,
      userId,
    });
    if (userId) await recordUserViolation(env, userId, msg);
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash: sha,
      decision: "block",
      category: aiRes.category,
      reason: msg,
      layers: { ai: aiRes },
    });
    return {
      allowed: false,
      status: "rejected",
      httpStatus: 422,
      sha256: sha,
      category: aiRes.category,
      reason: msg,
      failClosed: false,
    };
  }

  // Approved!
  await recordMediaModerationEntry(env, {
    storageKey: storageKey || null,
    sha256: sha,
    mediaKind: magic.mediaKind,
    mimeType: magic.detectedMime,
    status: "approved",
    category: "safe",
    userId,
  });
  await recordModerationDecision(env, {
    targetType,
    targetId,
    userId,
    contentHash: sha,
    decision: "allow",
    category: "safe",
    reason: aiRes.contextNote || "Approved by safety check",
    layers: { ai: aiRes },
  });

  return {
    allowed: true,
    status: "approved",
    sha256: sha,
    mimeType: magic.detectedMime,
    mediaKind: magic.mediaKind,
    cached: false,
  };
}

async function classifyUploadedVideoWithGemini({ bytes, mimeType, env, timeoutMs = 120000 } = {}) {
  const apiKey = getConfiguredGeminiKey(env);
  if (!apiKey || _invalidGeminiKeys.has(apiKey)) {
    return { ok:false, failClosed:true, decision:"quarantine", category:"verification_unavailable", reason:"Automated video safety verification is not configured right now." };
  }
  const fileBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (!fileBytes.byteLength) return { ok:false, failClosed:true, decision:"quarantine", category:"verification_unavailable", reason:"Video file is empty." };
  let fileName = "";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const start = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
      method:"POST",
      headers:{
        "x-goog-api-key":apiKey,
        "X-Goog-Upload-Protocol":"resumable",
        "X-Goog-Upload-Command":"start",
        "X-Goog-Upload-Header-Content-Length":String(fileBytes.byteLength),
        "X-Goog-Upload-Header-Content-Type":mimeType || "video/mp4",
        "Content-Type":"application/json",
      },
      body:JSON.stringify({file:{display_name:"procinity-video-moderation"}}),
      signal:ctrl.signal,
    });
    if (!start.ok) throw new Error("Gemini video upload could not be started.");
    const uploadUrl = start.headers.get("x-goog-upload-url");
    if (!uploadUrl) throw new Error("Gemini did not return a resumable upload URL.");
    const uploaded = await fetch(uploadUrl, {
      method:"POST",
      headers:{
        "X-Goog-Upload-Offset":"0",
        "X-Goog-Upload-Command":"upload, finalize",
      },
      body:fileBytes,
      signal:ctrl.signal,
    });
    const uploadData = await uploaded.json().catch(() => null);
    if (!uploaded.ok || !uploadData || !uploadData.file || !uploadData.file.name || !uploadData.file.uri) {
      throw new Error("Gemini could not accept the video for inspection.");
    }
    fileName = String(uploadData.file.name);
    let fileData = uploadData.file;
    for (let attempt=0; fileData.state === "PROCESSING" && attempt<12; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const statusRes = await fetch("https://generativelanguage.googleapis.com/v1beta/files/" + encodeURIComponent(fileName.split("/").pop()), {
        headers:{ "x-goog-api-key": apiKey },
        signal:ctrl.signal,
      });
      if (!statusRes.ok) throw new Error("Gemini video processing status could not be checked.");
      fileData = await statusRes.json();
    }
    if (fileData.state !== "ACTIVE") throw new Error(fileData.state === "FAILED" ? "Gemini could not process this video." : "Video safety inspection is still processing; please retry shortly.");
    const prompt = [
      "Inspect the ENTIRE uploaded video for Procinity's strict adult and nudity safety policy.",
      "Block pornography, explicit sexual activity, visible genitalia, exposed breasts or buttocks in a sexual context, sexual solicitation, and sexually suggestive content intended to arouse.",
      "Do not mistake ordinary food, fashion, swimwear, medical/educational material, or respectful art for pornography. Assess actual visual context.",
      "Return ONLY a JSON object matching the supplied response schema. Allow only when the video is clearly safe; if uncertain, block.",
    ].join("\n");
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    const fallbackModels = ["gemini-4-hydrogen", "gemini-helium"];
    let interaction = null;
    for (let attempt=0; attempt<fallbackModels.length; attempt++) {
      try {
        interaction = await Promise.race([
          ai.interactions.create({
            model:fallbackModels[attempt],
            input:[
              {type:"video",uri:fileData.uri,mime_type:fileData.mimeType || mimeType || "video/mp4"},
              {type:"text",text:prompt},
            ],
            system_instruction:MODERATION_SYSTEM_INSTRUCTION,
            generation_config:{thinking_level:"low"},
            store:false,
            response_format:{type:"text",mime_type:"application/json",schema:MODERATION_RESPONSE_SCHEMA},
          }),
          new Promise((_, reject) => {
            if (ctrl.signal.aborted) {
              reject(Object.assign(new Error("Video safety inspection timed out; please retry."), { name: "AbortError" }));
              return;
            }
            ctrl.signal.addEventListener("abort", () => {
              reject(Object.assign(new Error("Video safety inspection timed out; please retry."), { name: "AbortError" }));
            }, { once: true });
          }),
        ]);
        break;
      } catch (callErr) {
        const status = Number(callErr && (callErr.statusCode || callErr.status) || 0);
        const rawErrDetail = `${status || ""} ${typeof (callErr && callErr.body) === "string" ? callErr.body : ""} ${(callErr && callErr.message) || callErr || ""}`;
        if (/API_KEY_INVALID|API key not valid/i.test(rawErrDetail)) {
          _invalidGeminiKeys.add(apiKey);
          throw new Error("Automated safety verification key is not active.");
        }
        if ((status && ![429,500,502,503,504].includes(status)) || attempt===fallbackModels.length-1) {
          throw callErr;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
    if (!interaction) {
      throw new Error("Gemini video safety analysis returned an empty response.");
    }
    let rawText = typeof interaction.output_text === "string" ? interaction.output_text : "";
    if (!rawText && Array.isArray(interaction.steps)) {
      rawText = interaction.steps
        .filter(step=>step && step.type==="model_output" && Array.isArray(step.content))
        .flatMap(step=>step.content.filter(item=>item && item.type==="text").map(item=>item.text || ""))
        .join("\n");
    }
    const parsed = JSON.parse(String(rawText || ""));
    if (!parsed || (parsed.decision!=="allow" && parsed.decision!=="block")) throw new Error("Gemini returned an invalid video safety decision.");
    return {
      ok:true,failClosed:false,decision:parsed.decision,
      category:String(parsed.category || (parsed.decision==="block" ? "explicit_sexual" : "safe")),
      confidence:Number.isFinite(Number(parsed.confidence)) ? Number(parsed.confidence) : 0.9,
      reason:String(parsed.reason || ""),
      contextNote:String(parsed.context_note || ""),
    };
  } catch (err) {
    const rawMsg = String((err && err.message) || "Video safety inspection failed.").replace(/AIza[0-9A-Za-z_-]+/g, "[KEY]").slice(0, 240);
    const msg = err && err.name === "AbortError" ? "Video safety inspection timed out; please retry." : rawMsg;
    return {ok:false,failClosed:true,decision:"quarantine",category:"verification_unavailable",reason:msg};
  } finally {
    clearTimeout(timer);
    if (fileName) {
      await fetch("https://generativelanguage.googleapis.com/v1beta/files/" + encodeURIComponent(fileName.split("/").pop()), {
        method:"DELETE",
        headers:{ "x-goog-api-key": apiKey },
      }).catch(()=>{});
    }
  }
}

export async function moderateUploadedVideo(env, {
  bytes,
  contentType = "",
  userId = "",
  bizId = "",
  storageKey = "",
} = {}) {
  await ensureModerationTables(env);
  if (userId) {
    const standing = await checkUserModerationStanding(env, userId);
    if (!standing.allowed) {
      return { allowed: false, status: "rejected", httpStatus: 403, reason: standing.reason, failClosed: false };
    }
  }

  const sha = await sha256HexBytes(bytes);
  const blockedHash = await env.DB.prepare("SELECT reason FROM blocked_media_hashes WHERE sha256=? LIMIT 1")
    .bind(sha).first().catch(() => null);
  if (blockedHash) {
    const msg = blockedHash.reason || "Video matches media removed for violating Procinity's adult and nudity policy.";
    if (userId) await recordUserViolation(env, userId, msg);
    await recordModerationDecision(env, {
      targetType: "upload_video",
      targetId: bizId,
      userId,
      contentHash: sha,
      decision: "block",
      category: "repost_blocked_media",
      reason: msg,
      layers: { blockedHash: true },
    });
    return { allowed: false, status: "rejected", httpStatus: 422, sha256: sha, reason: msg, failClosed: false };
  }

  const cachedVid = await env.DB.prepare(
    "SELECT status, category, reason FROM media_moderation WHERE sha256=? AND rule_version=? AND status IN ('approved','rejected') ORDER BY updated_at DESC LIMIT 1"
  ).bind(sha, MODERATION_RULE_VERSION).first().catch(() => null);

  if (cachedVid && cachedVid.status === "approved") {
    if (storageKey) {
      await recordMediaModerationEntry(env, {
        storageKey,
        sha256: sha,
        mediaKind: "video",
        mimeType: contentType || "video/mp4",
        status: "approved",
        category: "safe",
        userId,
      });
    }
    return { allowed: true, status: "approved", sha256: sha, cached: true };
  }
  if (cachedVid && cachedVid.status === "rejected") {
    const msg = cachedVid.reason || "Video violates Procinity's strict adult and nudity policy.";
    if (userId) await recordUserViolation(env, userId, msg);
    return { allowed: false, status: "rejected", httpStatus: 422, sha256: sha, reason: msg, failClosed: false };
  }

  // Inspect the actual video with Gemini's native video input. This avoids a
  // separate FFmpeg/frame-extractor service and is shared by admin + business uploads.
  const extracted = await validateVideoContainerAndExtractFrames(bytes, contentType, env);
  if (!extracted.valid && extracted.disguised) {
    await recordModerationDecision(env, {
      targetType:"upload_video",targetId:bizId,userId,contentHash:sha,
      decision:"block",category:"disguised_media",reason:extracted.reason,
      layers:{containerOk:false},
    });
    return {allowed:false,status:"rejected",httpStatus:400,sha256:sha,reason:extracted.reason,failClosed:false};
  }
  const aiRes = extracted.valid
    ? await classifyWithGemini({
        images:extracted.frames,kind:"upload_video",
        contextLabel:`Sampled video frames (${extracted.frames.length} frames, ${Math.round(extracted.durationSec || 0)}s)`,
        env,timeoutMs:15000,
      })
    : await classifyUploadedVideoWithGemini({bytes, mimeType:contentType, env, timeoutMs:120000});

  if (!aiRes.ok || aiRes.failClosed) {
    const msg = aiRes.reason || "Video cannot be published until frame safety verification succeeds.";
    await recordModerationDecision(env, {
      targetType: "upload_video",
      targetId: bizId,
      userId,
      contentHash: sha,
      decision: "quarantine",
      category: "verification_unavailable",
      reason: msg,
      layers: { framesCount: (extracted.frames || []).length, nativeVideoInspection: !extracted.valid, failClosed: true },
    });
    return {
      allowed: false,
      status: "quarantined",
      httpStatus: 503,
      sha256: sha,
      reason: msg,
      failClosed: true,
    };
  }

  if (aiRes.decision === "block") {
    const msg = aiRes.reason || "Uploaded video contains prohibited adult or nudity content and cannot be published.";
    await addBlockedMediaHash(env, { sha256: sha, mediaKind: "video", reason: msg });
    await recordMediaModerationEntry(env, {
      storageKey: storageKey || null,
      sha256: sha,
      mediaKind: "video",
      mimeType: contentType || "video/mp4",
      status: "rejected",
      category: aiRes.category,
      reason: msg,
      userId,
    });
    if (userId) await recordUserViolation(env, userId, msg);
    await recordModerationDecision(env, {
      targetType: "upload_video",
      targetId: bizId,
      userId,
      contentHash: sha,
      decision: "block",
      category: aiRes.category,
      reason: msg,
      layers: { framesCount: (extracted.frames || []).length, nativeVideoInspection: !extracted.valid, ai: aiRes },
    });
    return { allowed: false, status: "rejected", httpStatus: 422, sha256: sha, reason: msg, failClosed: false };
  }

  await recordMediaModerationEntry(env, {
    storageKey: storageKey || null,
    sha256: sha,
    mediaKind: "video",
    mimeType: contentType || "video/mp4",
    status: "approved",
    category: "safe",
    userId,
  });
  await recordModerationDecision(env, {
    targetType: "upload_video",
    targetId: bizId,
    userId,
    contentHash: sha,
    decision: "allow",
    category: "safe",
    reason: aiRes.contextNote || (extracted.valid ? "Approved after sampled frame inspection" : "Approved after Gemini native video inspection"),
    layers: { framesCount: (extracted.frames || []).length, nativeVideoInspection: !extracted.valid, ai: aiRes },
  });

  return {
    allowed: true,
    status: "approved",
    sha256: sha,
    durationSec: extracted.durationSec,
    width: extracted.width,
    height: extracted.height,
  };
}

// ---------- Text, Links & User Mutation Moderation ----------

export async function moderateTextAndLinks(env, {
  text = "",
  title = "",
  urls = [],
  userId = "",
  targetType = "text",
  targetId = "",
  contextLabel = "",
  resolveRedirects = true,
  requireClassifierWhenConfigured = true,
} = {}) {
  await ensureModerationTables(env);
  if (userId) {
    const standing = await checkUserModerationStanding(env, userId);
    if (!standing.allowed) {
      return { allowed: false, status: "rejected", httpStatus: 403, reason: standing.reason, failClosed: false };
    }
  }

  const combinedText = [title, text, ...(Array.isArray(urls) ? urls : [])].filter(Boolean).join("\n").trim();
  if (!combinedText) {
    return { allowed: true, status: "approved", contentHash: "" };
  }

  const contentHash = await sha256HexString(`${targetType}:${combinedText.toLowerCase()}`);
  const cacheKey = `${MODERATION_RULE_VERSION}:${contentHash}`;

  // Check text cache first (fast path, preserves performance)
  const now = Date.now();
  const cached = await env.DB.prepare(
    "SELECT decision, category, reason, expires_at FROM moderation_text_cache WHERE cache_key=?"
  ).bind(cacheKey).first().catch(() => null);
  if (cached && Number(cached.expires_at || 0) > now) {
    if (cached.decision === "block") {
      if (userId) await recordUserViolation(env, userId, cached.reason);
      return {
        allowed: false,
        status: "rejected",
        httpStatus: 422,
        category: cached.category,
        reason: cached.reason,
        contentHash,
        cached: true,
      };
    }
    return { allowed: true, status: "approved", contentHash, cached: true };
  }

  // Layer 1: URL & Redirect normalization check
  const urlAudit = await normalizeAndInspectUrls([title, text, ...(Array.isArray(urls) ? urls : [])], {
    resolveRedirects,
    timeoutMs: 3500,
  });
  if (urlAudit.blocked) {
    if (userId && !urlAudit.failClosed) await recordUserViolation(env, userId, urlAudit.reason);
    if (!urlAudit.failClosed) {
      await env.DB.prepare(
        "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(cacheKey, "block", urlAudit.category || "adult_links", urlAudit.reason, JSON.stringify({ urlAudit }), MODERATION_RULE_VERSION, now + 6 * 3600 * 1000, now).run().catch(() => {});
    }
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash,
      decision: urlAudit.failClosed ? "quarantine" : "block",
      category: urlAudit.category || "adult_links",
      reason: urlAudit.reason,
      layers: { urlAudit },
    });
    return {
      allowed: false,
      status: urlAudit.failClosed ? "quarantined" : "rejected",
      httpStatus: urlAudit.failClosed ? 503 : 422,
      category: urlAudit.category || "adult_links",
      reason: urlAudit.reason,
      contentHash,
      failClosed: !!urlAudit.failClosed,
    };
  }

  // Layer 2: Context-aware explicit solicitation/pornography pre-check
  const det = deterministicTextCheck(`${title}\n${text}`);
  if (det.blocked) {
    if (userId) await recordUserViolation(env, userId, det.reason);
    await env.DB.prepare(
      "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
    ).bind(cacheKey, "block", det.category, det.reason, JSON.stringify({ det }), MODERATION_RULE_VERSION, now + 6 * 3600 * 1000, now).run().catch(() => {});
    await recordModerationDecision(env, {
      targetType,
      targetId,
      userId,
      contentHash,
      decision: "block",
      category: det.category,
      reason: det.reason,
      layers: { det },
    });
    return {
      allowed: false,
      status: "rejected",
      httpStatus: 422,
      category: det.category,
      reason: det.reason,
      contentHash,
      failClosed: false,
    };
  }

  // Layer 3: Semantic AI classifier (runs whenever configured; fails closed on timeout/error OR when suspicious borderline terms require AI)
  const aiConfigured = hasAiClassifierConfigured(env);
  if ((aiConfigured && requireClassifierWhenConfigured) || det.needsSemanticReview) {
    const aiRes = await classifyWithGemini({
      title,
      text,
      urls: urlAudit.urls,
      resolvedTargets: urlAudit.resolvedTargets,
      kind: targetType,
      contextLabel,
      env,
      timeoutMs: 8500,
    });

    if (!aiRes.ok || aiRes.failClosed) {
      // Fail closed if AI failed/timed out OR if suspicious text required AI review
      if (aiConfigured || det.needsSemanticReview) {
        const msg = aiRes.reason || "Content safety verification failed or timed out; please try again shortly.";
        await recordModerationDecision(env, {
          targetType,
          targetId,
          userId,
          contentHash,
          decision: "quarantine",
          category: "verification_unavailable",
          reason: msg,
          layers: { det, urlAudit, failClosed: true },
        });
        return {
          allowed: false,
          status: "quarantined",
          httpStatus: 503,
          category: "verification_unavailable",
          reason: msg,
          contentHash,
          failClosed: true,
        };
      }
    } else if (aiRes.decision === "block") {
      const msg = aiRes.reason || "Content violates Procinity's prohibition against adult, nude, or sexually explicit material.";
      if (userId) await recordUserViolation(env, userId, msg);
      await env.DB.prepare(
        "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(cacheKey, "block", aiRes.category, msg, JSON.stringify({ aiRes }), MODERATION_RULE_VERSION, now + 6 * 3600 * 1000, now).run().catch(() => {});
      await recordModerationDecision(env, {
        targetType,
        targetId,
        userId,
        contentHash,
        decision: "block",
        category: aiRes.category,
        reason: msg,
        layers: { ai: aiRes, urlAudit },
      });
      return {
        allowed: false,
        status: "rejected",
        httpStatus: 422,
        category: aiRes.category,
        reason: msg,
        contentHash,
        failClosed: false,
      };
    } else {
      await env.DB.prepare(
        "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
      ).bind(cacheKey, "allow", "safe", aiRes.contextNote || "", JSON.stringify({ aiRes }), MODERATION_RULE_VERSION, now + 24 * 3600 * 1000, now).run().catch(() => {});
      await recordModerationDecision(env, {
        targetType,
        targetId,
        userId,
        contentHash,
        decision: "allow",
        category: "safe",
        reason: aiRes.contextNote || "Approved",
        layers: { ai: aiRes },
      });
    }
  }

  return { allowed: true, status: "approved", contentHash };
}

export async function moderateExternalImageUrl(env, imageUrl, { targetType = "external_media", targetId = "" } = {}) {
  const cleanUrl = String(imageUrl || "").trim();
  if (!cleanUrl) return { allowed: true, status: "approved" };
  await ensureModerationTables(env);

  const urlCheck = await normalizeAndInspectUrls([cleanUrl], { resolveRedirects: false });
  if (urlCheck.blocked) {
    return { allowed: false, status: "rejected", category: urlCheck.category, reason: urlCheck.reason };
  }

  const fetched = await fetchPublicMediaBytes(cleanUrl, { timeoutMs: 6500, maxBytes: 6 * 1024 * 1024 });
  if (!fetched.ok) {
    return {
      allowed: false,
      status: fetched.blocked ? "rejected" : "quarantined",
      failClosed: !fetched.blocked,
      category: fetched.category || "verification_unavailable",
      reason: fetched.reason || "Could not retrieve external image for safety check.",
    };
  }

  return await moderateUploadedImage(env, {
    bytes: fetched.bytes,
    contentType: fetched.contentType,
    targetType,
    targetId,
    storageKey: "ext:" + (await sha256HexString(cleanUrl)),
    label: "External media",
  });
}

// ---------- External Social Feed / Profile / Community Moderation ----------

export async function moderateExternalSocialItem(env, item, {
  targetType = "external_social_post",
  checkImages = false,
  actorType = "auto",
  skipCleanAi = false,
  failOpenOnTransient = false,
  aiBudget = null,
} = {}) {
  if (!item || typeof item !== "object") {
    return { allowed: false, status: "rejected", category: "invalid", reason: "Empty item." };
  }
  await ensureModerationTables(env);

  const isBulkSync = actorType === "sync" || actorType === "rule_recheck" || actorType === "video_sync";
  const effectiveSkipCleanAi = !!(skipCleanAi || isBulkSync);
  const effectiveFailOpen = !!(failOpenOnTransient || isBulkSync);
  const effectiveCheckImages = !!(checkImages && (!isBulkSync || actorType === "report_recheck"));

  // 1. Platform labels & explicit flags
  const labels = item._platformLabels || item.labels;
  if (labels) {
    const lblRes = extractPlatformSafetySignals({ labels, nsfw: item.nsfw });
    if (lblRes.blocked) {
      return { allowed: false, status: "rejected", category: lblRes.category, reason: lblRes.reason };
    }
  }
  if (item.nsfw === true) {
    return { allowed: false, status: "rejected", category: "pornography", reason: "Marked NSFW by origin platform." };
  }

  // 2. Collect text & URLs across all fields (including quoted/embedded posts and alt text)
  let extra = {};
  if (item.extra_json && typeof item.extra_json === "string") {
    try { extra = JSON.parse(item.extra_json); } catch {}
  } else if (item.extra && typeof item.extra === "object") {
    extra = item.extra;
  }

  const allUrls = [
    item.original_url,
    item.external_link_url,
    item.image_url,
    item.author_url,
    item.profile_url,
    item.community_url,
    ...(Array.isArray(extra.images) ? extra.images : []),
    ...(Array.isArray(item.images) ? item.images : []),
    ...(Array.isArray(extra.embed_urls) ? extra.embed_urls : []),
  ].filter(Boolean);

  const combinedText = [
    item.title,
    item.name,
    item.role,
    item.desc,
    item.description,
    item.content,
    item.full_content,
    extra.full_content,
    extra.quote_text,
    extra.alt_text,
    item.external_link_title,
  ]
    .filter(Boolean)
    .join("\n")
    .trim();

  const contentHash = await sha256HexString(`${item.id || ""}:${combinedText}:${allUrls.join("|")}`);

  const urlAudit = await normalizeAndInspectUrls([combinedText, ...allUrls], {
    resolveRedirects: actorType === "report_recheck" || (!isBulkSync && effectiveCheckImages),
    timeoutMs: 3000,
  });
  if (urlAudit.blocked) {
    await recordModerationDecision(env, {
      targetType,
      targetId: String(item.id || ""),
      contentHash,
      decision: "block",
      category: urlAudit.category || "adult_links",
      reason: urlAudit.reason,
      layers: { urlAudit },
      actorType,
    });
    return { allowed: false, status: "rejected", category: urlAudit.category, reason: urlAudit.reason, contentHash };
  }

  const det = deterministicTextCheck(combinedText);
  if (det.blocked) {
    await recordModerationDecision(env, {
      targetType,
      targetId: String(item.id || ""),
      contentHash,
      decision: "block",
      category: det.category,
      reason: det.reason,
      layers: { det },
      actorType,
    });
    return { allowed: false, status: "rejected", category: det.category, reason: det.reason, contentHash };
  }

  const aiConfigured = hasAiClassifierConfigured(env);
  const runAiForThisItem = (aiConfigured && (!effectiveSkipCleanAi || effectiveCheckImages || det.needsSemanticReview)) || det.needsSemanticReview;
  const extCacheKey = `ext:${MODERATION_RULE_VERSION}:${aiConfigured ? (effectiveCheckImages ? "aiimg" : "aitxt") : "basic"}:${contentHash}`;
  if (env.DB && runAiForThisItem) {
    const now = Date.now();
    const cached = await env.DB.prepare(
      "SELECT decision,category,reason,expires_at FROM moderation_text_cache WHERE cache_key=?"
    ).bind(extCacheKey).first().catch(() => null);
    if (cached && Number(cached.expires_at || 0) > now) {
      if (cached.decision === "block") {
        return {
          allowed: false,
          status: "rejected",
          category: cached.category || "explicit_sexual",
          reason: cached.reason || "Blocked by safety policy.",
          contentHash,
          cached: true,
        };
      }
      return {
        allowed: true,
        status: aiConfigured ? "approved" : "pending_vision_audit",
        category: "safe",
        reason: "",
        contentHash,
        cached: true,
      };
    }
  }

  let effectiveAiActive = aiConfigured;
  if (runAiForThisItem) {
    const mediaUrls = [...new Set([
      item.image_url,
      ...(Array.isArray(extra.images) ? extra.images : []),
      item.author_avatar,
      item.avatar,
    ].filter((u) => typeof u === "string" && u.startsWith("https://")))].slice(0, 2);

    const visualPayloads = [];
    if (effectiveCheckImages && effectiveAiActive && mediaUrls.length) {
      for (const mu of mediaUrls) {
        const fetched = await fetchPublicMediaBytes(mu, { timeoutMs: 5000, maxBytes: 5 * 1024 * 1024 });
        if (!fetched.ok) {
          if (effectiveFailOpen && !fetched.blocked) {
            continue;
          }
          await recordModerationDecision(env, {
            targetType,
            targetId: String(item.id || ""),
            contentHash,
            decision: "quarantine",
            category: "verification_unavailable",
            reason: fetched.reason,
            layers: { mediaUrl: mu, failClosed: true },
            actorType,
          });
          return {
            allowed: false,
            status: fetched.blocked ? "rejected" : "quarantined",
            failClosed: !fetched.blocked,
            category: fetched.category || "verification_unavailable",
            reason: fetched.reason,
            contentHash,
          };
        }
        const magic = validateImageMagicBytes(fetched.bytes, fetched.contentType);
        if (magic.valid) {
          visualPayloads.push({ mimeType: magic.detectedMime, bytes: fetched.bytes });
        }
      }
    }

    const canSpendAiBudget = !aiBudget || (typeof aiBudget.limit === "number" && (aiBudget.used || 0) < aiBudget.limit);
    if (!canSpendAiBudget && effectiveFailOpen) {
      return {
        allowed: true,
        status: det.needsSemanticReview ? "pending_ai_review" : "approved",
        category: "safe",
        reason: "",
        contentHash,
      };
    }

    if (effectiveAiActive || det.needsSemanticReview) {
      if (aiBudget && typeof aiBudget.used === "number") aiBudget.used++;
      const aiRes = await classifyWithGemini({
        title: item.title || item.name || "",
        text: combinedText,
        urls: urlAudit.urls,
        resolvedTargets: urlAudit.resolvedTargets,
        images: visualPayloads,
        kind: targetType,
        env,
        timeoutMs: isBulkSync ? 5500 : 9000,
      });
      if (!aiRes.ok || aiRes.failClosed) {
        if (aiRes.invalidKey && !det.needsSemanticReview) {
          effectiveAiActive = false;
        } else if (effectiveFailOpen) {
          return {
            allowed: true,
            status: det.needsSemanticReview ? "pending_ai_review" : "approved",
            category: "safe",
            reason: "",
            contentHash,
          };
        } else if (effectiveAiActive || det.needsSemanticReview || effectiveCheckImages) {
          return {
            allowed: false,
            status: "quarantined",
            failClosed: true,
            category: "verification_unavailable",
            reason: aiRes.reason || "External content verification unavailable.",
            contentHash,
          };
        }
      } else if (aiRes.decision === "block") {
        await recordModerationDecision(env, {
          targetType,
          targetId: String(item.id || ""),
          contentHash,
          decision: "block",
          category: aiRes.category,
          reason: aiRes.reason,
          layers: { ai: aiRes },
          actorType,
        });
        if (env.DB) {
          const now = Date.now();
          await env.DB.prepare(
            "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
          ).bind(extCacheKey, "block", aiRes.category || "explicit_sexual", String(aiRes.reason || "").slice(0, 240), JSON.stringify({ aiRes }), MODERATION_RULE_VERSION, now + 6 * 3600 * 1000, now).run().catch(() => {});
        }
        return {
          allowed: false,
          status: "rejected",
          category: aiRes.category,
          reason: aiRes.reason,
          contentHash,
        };
      } else if (env.DB) {
        const now = Date.now();
        await env.DB.prepare(
          "INSERT OR REPLACE INTO moderation_text_cache(cache_key,decision,category,reason,layers_json,rule_version,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)"
        ).bind(extCacheKey, "allow", "safe", "", JSON.stringify({ aiRes }), MODERATION_RULE_VERSION, now + 24 * 3600 * 1000, now).run().catch(() => {});
      }
    }
  }

  return {
    allowed: true,
    status: effectiveAiActive ? "approved" : "pending_vision_audit",
    category: "safe",
    reason: "",
    contentHash,
  };
}

// ---------- Reporting & Re-Review Enforcement ----------

const REPORT_REASONS = new Set([
  "nudity",
  "sexual_content",
  "sexual_solicitation",
  "adult_links",
  "other",
]);

export async function submitSocialContentReport(env, {
  targetType = "post",
  targetId = "",
  reporterUserId = "",
  reason = "nudity",
  details = "",
} = {}) {
  if (!env || !env.DB) return { ok: false, status: 503, error: "Database unavailable." };
  await ensureModerationTables(env);

  const cleanType = String(targetType || "post").trim().toLowerCase();
  if (!["post", "comment", "business_post", "profile", "video", "social_video"].includes(cleanType)) {
    return { ok: false, status: 400, error: "Unsupported report target type." };
  }
  const cleanId = String(targetId || "").trim().slice(0, 140);
  if (!cleanId) return { ok: false, status: 400, error: "Missing target_id." };

  const cleanReason = REPORT_REASONS.has(String(reason || "").trim().toLowerCase())
    ? String(reason).trim().toLowerCase()
    : "other";
  const cleanDetails = String(details || "").trim().slice(0, 500);
  const now = Date.now();

  // Locate target row
  let targetRow = null;
  let targetVideoTable = "";
  if (cleanType === "post") {
    targetRow = await env.DB.prepare("SELECT * FROM external_social_posts WHERE id=?").bind(cleanId).first();
  } else if (cleanType === "business_post") {
    targetRow = await env.DB.prepare("SELECT * FROM business_posts WHERE id=?").bind(cleanId).first();
  } else if (cleanType === "comment") {
    targetRow = await env.DB.prepare("SELECT * FROM social_comments WHERE id=?").bind(cleanId).first();
  } else if (cleanType === "profile") {
    targetRow = await env.DB.prepare("SELECT * FROM external_social_profiles WHERE id=?").bind(cleanId).first();
    if (!targetRow && cleanId.startsWith("usr_")) {
      targetRow = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(cleanId.slice(4)).first();
    }
  } else if (cleanType === "video") {
    targetRow = await env.DB.prepare("SELECT * FROM discover_videos WHERE id=?").bind(cleanId).first();
  } else if (cleanType === "social_video") {
    targetRow = await env.DB.prepare("SELECT * FROM social_videos WHERE id=?").bind(cleanId).first().catch(() => null);
    if (targetRow) {
      targetVideoTable = "social_videos";
    } else {
      targetRow = await env.DB.prepare("SELECT * FROM discover_videos WHERE id=?").bind(cleanId).first().catch(() => null);
      if (targetRow) targetVideoTable = "discover_videos";
    }
  }

  if (!targetRow) {
    return { ok: false, status: 404, error: "Reported content was not found." };
  }

  const reportId = "srep_" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
  await env.DB.prepare(
    "INSERT INTO social_content_reports(id,target_type,target_id,reporter_user_id,reason,details,status,created_at) " +
    "VALUES(?,?,?,?,?,?,'open',?) " +
    "ON CONFLICT(target_type,target_id,reporter_user_id) DO UPDATE SET reason=excluded.reason, details=excluded.details, created_at=excluded.created_at"
  ).bind(reportId, cleanType, cleanId, reporterUserId, cleanReason, cleanDetails, now).run();

  // Count distinct reporters for this target
  const cntRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM social_content_reports WHERE target_type=? AND target_id=?"
  ).bind(cleanType, cleanId).first();
  const reportCount = Number((cntRow && cntRow.n) || 1);

  // Immediately re-review reported content (including media/URLs if available)
  let recheck = { allowed: true, status: "approved", reason: "" };
  const isAdultReason = cleanReason !== "other";

  if (cleanType === "post") {
    recheck = await moderateExternalSocialItem(env, targetRow, {
      targetType: "external_social_post",
      checkImages: !!targetRow.image_url,
      actorType: "report_recheck",
    });
  } else if (cleanType === "comment") {
    recheck = await moderateTextAndLinks(env, {
      text: `${targetRow.text || ""}\n${cleanDetails ? "" : ""}`,
      targetType: "social_comment",
      targetId: cleanId,
      resolveRedirects: true,
    });
  } else if (cleanType === "business_post") {
    recheck = await moderateTextAndLinks(env, {
      text: targetRow.content || "",
      targetType: "business_post",
      targetId: cleanId,
      resolveRedirects: true,
    });
    if (recheck.allowed && targetRow.image && String(targetRow.image).startsWith("/api/images/") && hasAiClassifierConfigured(env)) {
      const k = String(targetRow.image).slice("/api/images/".length);
      const stored = env.IMAGE_STORE ? env.IMAGE_STORE.get(k) : null;
      if (stored && stored.bytes) {
        recheck = await moderateUploadedImage(env, {
          bytes: stored.bytes,
          contentType: stored.contentType,
          targetType: "business_post",
          targetId: cleanId,
          storageKey: k,
          label: "Reported post image",
        });
      }
    }
  } else if (cleanType === "profile") {
    recheck = await moderateExternalSocialItem(env, {
      id: cleanId,
      name: targetRow.name || "",
      role: targetRow.role || targetRow.headline || "",
      description: targetRow.bio || "",
      avatar: targetRow.avatar || "",
    }, {
      targetType: "profile",
      checkImages: !!(targetRow.avatar && String(targetRow.avatar).startsWith("https://")),
      actorType: "report_recheck",
    });
  } else if (cleanType === "video" || cleanType === "social_video") {
    recheck = await moderateTextAndLinks(env, {
      text: `${targetRow.title || ""}\n${targetRow.caption || ""}`,
      urls: [targetRow.video_url, targetRow.thumbnail_url, targetRow.source_url].filter((u) => typeof u === "string" && u.startsWith("https://")),
      targetType: cleanType === "social_video" ? "social_video" : "discover_video",
      targetId: cleanId,
      resolveRedirects: true,
    });
  }

  // Hide immediately if:
  // 1. Re-review confirmed a policy violation
  // 2. Fail-closed verification couldn't clear an adult/nudity report while a report was filed
  // 3. >= 2 independent users reported the item for nudity / sexual content / adult links
  const shouldHide =
    !recheck.allowed ||
    (isAdultReason && (recheck.failClosed || reportCount >= 2));

  let hidden = false;
  let decisionId = "";
  const hideReason = recheck.reason || `Hidden after ${cleanReason.replace(/_/g, " ")} report and safety review.`;

  if (shouldHide) {
    hidden = true;
    decisionId = await recordModerationDecision(env, {
      targetType: cleanType,
      targetId: cleanId,
      userId: targetRow.user_id || targetRow.owner_user_id || "",
      decision: "hide",
      category: recheck.category || cleanReason,
      reason: hideReason,
      layers: { recheck, reportCount, reportReason: cleanReason },
      actorType: "report_recheck",
    });

    if (cleanType === "post") {
      await env.DB.prepare(
        "UPDATE external_social_posts SET status='moderation_blocked', moderation_status='rejected', moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
      ).bind(hideReason.slice(0, 240), MODERATION_RULE_VERSION, now, cleanId).run();
    } else if (cleanType === "comment") {
      await env.DB.prepare(
        "UPDATE social_comments SET status='moderation_blocked', moderation_status='rejected', moderation_reason=?, moderation_version=? WHERE id=?"
      ).bind(hideReason.slice(0, 240), MODERATION_RULE_VERSION, cleanId).run();
    } else if (cleanType === "business_post") {
      await env.DB.prepare(
        "UPDATE business_posts SET moderation_status='rejected', moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
      ).bind(hideReason.slice(0, 240), MODERATION_RULE_VERSION, now, cleanId).run();
      if (targetRow.image && String(targetRow.image).startsWith("/api/images/")) {
        const k = String(targetRow.image).slice("/api/images/".length);
        const mediaRow = await env.DB.prepare("SELECT sha256 FROM media_moderation WHERE storage_key=?").bind(k).first().catch(() => null);
        if (mediaRow && mediaRow.sha256) {
          await addBlockedMediaHash(env, { sha256: mediaRow.sha256, reason: hideReason, sourceReportId: reportId });
        }
        await env.DB.prepare("UPDATE media_moderation SET status='rejected', reason=?, updated_at=? WHERE storage_key=?")
          .bind(hideReason.slice(0, 240), now, k).run().catch(() => {});
        invalidateMediaModerationCache(k);
      }
      if (targetRow.user_id) await recordUserViolation(env, targetRow.user_id, hideReason);
    } else if (cleanType === "profile") {
      if (cleanId.startsWith("usr_")) {
        const uid = cleanId.slice(4);
        await recordUserViolation(env, uid, hideReason);
        await env.DB.prepare("UPDATE user_moderation_status SET is_restricted=1, restricted_until=?, updated_at=? WHERE user_id=?")
          .bind(now + 7 * 24 * 3600 * 1000, now, uid).run().catch(() => {});
      } else {
        await env.DB.prepare(
          "UPDATE external_social_profiles SET status='moderation_blocked', moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
        ).bind(hideReason.slice(0, 240), MODERATION_RULE_VERSION, now, cleanId).run();
      }
    } else if (cleanType === "video" || (cleanType === "social_video" && targetVideoTable === "discover_videos")) {
      await env.DB.prepare("UPDATE discover_videos SET status='moderation_blocked', updated_at=? WHERE id=?")
        .bind(now, cleanId).run();
      if (targetRow.video_url && String(targetRow.video_url).startsWith("/api/videos/")) {
        const vk = String(targetRow.video_url).slice("/api/videos/".length);
        await env.DB.prepare("UPDATE media_moderation SET status='rejected', reason=?, updated_at=? WHERE storage_key=?")
          .bind(hideReason.slice(0, 240), now, vk).run().catch(() => {});
        invalidateMediaModerationCache(vk);
      }
      if (targetRow.owner_user_id) await recordUserViolation(env, targetRow.owner_user_id, hideReason);
    } else if (cleanType === "social_video" && targetVideoTable === "social_videos") {
      await env.DB.prepare("UPDATE social_videos SET status='moderation_blocked', moderation_status='rejected', updated_at=? WHERE id=?")
        .bind(now, cleanId).run();
      if (targetRow.owner_user_id) await recordUserViolation(env, targetRow.owner_user_id, hideReason);
    }

    await env.DB.prepare(
      "UPDATE social_content_reports SET status='confirmed_hidden', moderation_decision_id=?, resolved_at=? WHERE target_type=? AND target_id=?"
    ).bind(decisionId, now, cleanType, cleanId).run();
  }

  return {
    ok: true,
    report_id: reportId,
    target_type: cleanType,
    target_id: cleanId,
    hidden,
    status: hidden ? "confirmed_hidden" : "open",
    message: hidden
      ? "Thank you for reporting. This content violated safety rules and has been hidden from the feed."
      : "Thank you. Your report has been recorded and reviewed.",
  };
}

// ---------- Rule-Bump Recheck & Existing Content Audit ----------

export async function recheckStaleExternalPosts(env, { limit = 150, checkImages = false } = {}) {
  if (!env || !env.DB) return { checked: 0, blocked: 0, recovered: 0 };
  await ensureModerationTables(env);
  const now = Date.now();
  const res = await env.DB.prepare(
    "SELECT * FROM external_social_posts WHERE status='moderation_quarantined' OR (status='active' AND COALESCE(moderation_version,0) < ?) ORDER BY CASE WHEN status='moderation_quarantined' THEN 0 ELSE 1 END, updated_at DESC LIMIT ?"
  )
    .bind(MODERATION_RULE_VERSION, Math.max(1, Math.min(1000, Number(limit) || 150)))
    .all()
    .catch(() => ({ results: [] }));
  const rows = res.results || [];
  let blocked = 0;
  let recovered = 0;
  const aiBudget = { used: 0, limit: 6 };
  for (const row of rows) {
    const mod = await moderateExternalSocialItem(env, row, {
      targetType: "external_social_post",
      checkImages: !!(checkImages && row.image_url),
      actorType: "rule_recheck",
      skipCleanAi: !checkImages,
      failOpenOnTransient: !checkImages,
      aiBudget,
    });
    if (!mod.allowed) {
      blocked++;
      const nextStatus = mod.failClosed ? "moderation_quarantined" : "moderation_blocked";
      await env.DB.prepare(
        "UPDATE external_social_posts SET status=?, moderation_status=?, moderation_reason=?, moderation_version=?, content_hash=?, updated_at=? WHERE id=?"
      )
        .bind(nextStatus, mod.status, String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, mod.contentHash || "", now, row.id)
        .run()
        .catch(() => {});
    } else {
      if (row.status === "moderation_quarantined") recovered++;
      await env.DB.prepare(
        "UPDATE external_social_posts SET status='active', moderation_status=?, moderation_version=?, moderation_reason='', content_hash=? WHERE id=?"
      )
        .bind(mod.status || "approved", MODERATION_RULE_VERSION, mod.contentHash || "", row.id)
        .run()
        .catch(() => {});
    }
  }
  return { checked: rows.length, blocked, recovered };
}

export async function auditStoredSocialContent(env, { checkImages = false } = {}) {
  if (!env || !env.DB) return { ok: false };
  await ensureModerationTables(env);
  const now = Date.now();
  const summary = {
    postsChecked: 0,
    postsBlocked: 0,
    profilesChecked: 0,
    profilesBlocked: 0,
    communitiesChecked: 0,
    communitiesBlocked: 0,
    commentsChecked: 0,
    commentsBlocked: 0,
    businessPostsChecked: 0,
    businessPostsBlocked: 0,
    videosChecked: 0,
    videosBlocked: 0,
  };

  // 1. External social posts
  const posts = (await env.DB.prepare("SELECT * FROM external_social_posts WHERE status='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const row of posts) {
    summary.postsChecked++;
    const mod = await moderateExternalSocialItem(env, row, {
      targetType: "external_social_post",
      checkImages: !!(checkImages && row.image_url),
      actorType: "full_audit",
    });
    if (!mod.allowed) {
      summary.postsBlocked++;
      const nextStatus = mod.failClosed ? "moderation_quarantined" : "moderation_blocked";
      await env.DB.prepare(
        "UPDATE external_social_posts SET status=?, moderation_status=?, moderation_reason=?, moderation_version=?, content_hash=?, updated_at=? WHERE id=?"
      ).bind(nextStatus, mod.status, String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, mod.contentHash || "", now, row.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE external_social_posts SET moderation_status=?, moderation_version=?, moderation_reason='', content_hash=? WHERE id=?"
      ).bind(mod.status || "approved", MODERATION_RULE_VERSION, mod.contentHash || "", row.id).run();
    }
  }

  // 2. External social profiles
  const profiles = (await env.DB.prepare("SELECT * FROM external_social_profiles WHERE status='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const prof of profiles) {
    summary.profilesChecked++;
    const mod = await moderateExternalSocialItem(env, {
      id: prof.id,
      name: prof.name || "",
      role: prof.role || "",
      profile_url: prof.profile_url || "",
      author_avatar: prof.avatar || "",
    }, {
      targetType: "external_social_profile",
      checkImages: !!(checkImages && prof.avatar),
      actorType: "full_audit",
    });
    if (!mod.allowed) {
      summary.profilesBlocked++;
      await env.DB.prepare(
        "UPDATE external_social_profiles SET status='moderation_blocked', moderation_status=?, moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
      ).bind(mod.status, String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, now, prof.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE external_social_profiles SET moderation_status=?, moderation_version=?, moderation_reason='' WHERE id=?"
      ).bind(mod.status || "approved", MODERATION_RULE_VERSION, prof.id).run();
    }
  }

  // 3. External social communities
  const comms = (await env.DB.prepare("SELECT * FROM external_social_communities WHERE status='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const c of comms) {
    summary.communitiesChecked++;
    const mod = await moderateExternalSocialItem(env, {
      id: c.id,
      name: c.name || "",
      description: c.description || "",
      community_url: c.community_url || "",
      author_avatar: c.avatar || "",
    }, {
      targetType: "external_social_community",
      checkImages: false,
      actorType: "full_audit",
    });
    if (!mod.allowed) {
      summary.communitiesBlocked++;
      await env.DB.prepare(
        "UPDATE external_social_communities SET status='moderation_blocked', moderation_status=?, moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
      ).bind(mod.status, String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, now, c.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE external_social_communities SET moderation_status=?, moderation_version=?, moderation_reason='' WHERE id=?"
      ).bind(mod.status || "approved", MODERATION_RULE_VERSION, c.id).run();
    }
  }

  // 4. Procinity social comments
  const cmts = (await env.DB.prepare("SELECT * FROM social_comments WHERE status='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const c of cmts) {
    summary.commentsChecked++;
    const mod = await moderateTextAndLinks(env, {
      text: `${c.author_name || ""}\n${c.text || ""}`,
      targetType: "social_comment",
      targetId: c.id,
      resolveRedirects: false,
      requireClassifierWhenConfigured: false,
    });
    if (!mod.allowed) {
      summary.commentsBlocked++;
      await env.DB.prepare(
        "UPDATE social_comments SET status='moderation_blocked', moderation_status=?, moderation_reason=?, moderation_version=? WHERE id=?"
      ).bind(mod.status, String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, c.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE social_comments SET moderation_status='approved', moderation_version=?, moderation_reason='' WHERE id=?"
      ).bind(MODERATION_RULE_VERSION, c.id).run();
    }
  }

  // 5. Business posts
  const bps = (await env.DB.prepare("SELECT * FROM business_posts WHERE COALESCE(moderation_status,'active')='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const bp of bps) {
    summary.businessPostsChecked++;
    const mod = await moderateTextAndLinks(env, {
      text: bp.content || "",
      targetType: "business_post",
      targetId: bp.id,
      resolveRedirects: false,
      requireClassifierWhenConfigured: false,
    });
    if (!mod.allowed) {
      summary.businessPostsBlocked++;
      await env.DB.prepare(
        "UPDATE business_posts SET moderation_status='rejected', moderation_reason=?, moderation_version=?, updated_at=? WHERE id=?"
      ).bind(String(mod.reason || "").slice(0, 240), MODERATION_RULE_VERSION, now, bp.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE business_posts SET moderation_status='active', moderation_version=?, moderation_reason='' WHERE id=?"
      ).bind(MODERATION_RULE_VERSION, bp.id).run();
    }
  }

  // 6. Discover videos
  const vids = (await env.DB.prepare("SELECT * FROM discover_videos WHERE status='active'").all().catch(() => ({ results: [] }))).results || [];
  for (const v of vids) {
    summary.videosChecked++;
    const mod = await moderateTextAndLinks(env, {
      text: `${v.caption || ""}\n${v.business_name || ""}`,
      urls: [v.video_url, v.thumbnail_url].filter((u) => typeof u === "string" && u.startsWith("https://")),
      targetType: "discover_video",
      targetId: v.id,
      resolveRedirects: false,
      requireClassifierWhenConfigured: false,
    });
    if (!mod.allowed) {
      summary.videosBlocked++;
      await env.DB.prepare("UPDATE discover_videos SET status='moderation_blocked', updated_at=? WHERE id=?").bind(now, v.id).run();
    }
  }

  return { ok: true, rule_version: MODERATION_RULE_VERSION, summary };
}

