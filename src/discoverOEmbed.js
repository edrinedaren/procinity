// Official oEmbed-based acquisition of public TikTok and Instagram business
// posts for the Discover feed. The catalog lives in discoverOEmbedSeeds.js.
//
// Routes used, in line with each platform's developer terms:
//   TikTok    GET https://www.tiktok.com/oembed?url=<post>   (public, no credentials)
//   Instagram GET https://graph.facebook.com/v27.0/instagram_oembed?url=<post>
//             (Meta app token via the INSTAGRAM_OEMBED_TOKEN variable when the
//             endpoint requires one; without it the module reports the source
//             as "awaiting authorization" instead of counting it as dead)
//
// Nothing is re-hosted: posts stay on their platform. Discover keeps the
// official embed, the creator's attribution and a link to the original
// publication. The monitor re-validates every post on a rolling schedule;
// posts whose original is deleted/private/embeds-disabled are removed from
// the feed cache and the feed engine promotes replacement content, so
// broken links and black cards never accumulate.
//
// Client playback failures can be reported to the unavailable endpoint,
// which applies the same retirement logic with retry limits and backoff.

import { DISCOVER_OEMBED_SEEDS } from "./discoverOEmbedSeeds.js";

export const DISCOVER_OEMBED_RULES = Object.freeze({
  SOURCE_REFRESH_MS: 6 * 60 * 60 * 1000, // re-validation cadence per post
  FETCH_TIMEOUT_MS: 8000,
  MAX_CONSECUTIVE_FAILS: 4, // then the post is treated as permanently gone
});

const UA = "Mozilla/5.0 (compatible; ProcinityDiscover/1.0; +https://procinity.app)";

const TIKTOK_RE = /^https:\/\/(?:www\.)?tiktok\.com\/@([\w.]+)\/((?:video|photo))\/(\d+)\/?$/i;
const INSTA_RE = /^https:\/\/(?:www\.)?instagram\.com\/((?:p|reel))\/([\w-]+)\/?$/i;

export function parseOEmbedPostUrl(url) {
  let s = String(url || "").trim();
  if (!s) return null;
  s = s.split(/[?#]/)[0];
  if (!s.endsWith("/")) s += "/";
  let m = s.match(TIKTOK_RE);
  if (m) return { platform: "tiktok", ref: m[3], handle: m[1], canonical: `https://www.tiktok.com/@${m[1]}/${m[2]}/${m[3]}/` };
  m = s.match(INSTA_RE);
  if (m) return { platform: "instagram", ref: m[2], handle: "", canonical: `https://www.instagram.com/${m[1]}/${m[2]}/` };
  return null;
}

export function oEmbedPostId(platform, ref) {
  return `${platform}_${ref}`;
}

/** Feed-cache source key (kept distinct from the RSS feeds' keys). */
export function oEmbedSourceKey(platform, ref) {
  return `oembed:${platform}:${ref}`;
}

/**
 * Source keys of the oEmbed posts currently registered in the seed catalog.
 * Used to validate cached feed rows: a row whose key is not registered here
 * (seed removed from the catalog) must leave the feed and be purged.
 */
export function registeredOEmbedSourceKeys() {
  const out = new Set();
  for (const seed of DISCOVER_OEMBED_SEEDS) {
    const parsed = parseOEmbedPostUrl(seed.url);
    if (parsed) out.add(oEmbedSourceKey(parsed.platform, parsed.ref));
  }
  return out;
}

/** Official TikTok embedded player URL for a post's video id. */
export function tiktokPlayerSrc(ref) {
  return "https://www.tiktok.com/player/v1/" + encodeURIComponent(String(ref || "")) + "?music_info=1&description=1&rel=0&autoplay=1";
}

/** First-party branded poster path for posts with no platform thumbnail. */
export function oEmbedPosterPath(id) {
  const m = String(id || "").match(/^(tiktok|instagram)_([\w-]+)$/);
  return m ? "/api/discover/social/poster/" + m[1] + "/" + m[2] : "";
}

function isSocialImageUrl(u) {
  try {
    const h = new URL(String(u || "")).hostname.toLowerCase();
    return h === "i.ytimg.com" || h === "i.pinimg.com" ||
      /^(?:[^.]+\.)?(?:cdninstagram\.com|fbcdn\.net|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|byteoversea\.com)$/.test(h);
  } catch {
    return false;
  }
}

function instaImageFromHtml(html) {
  // The HTML image is often a larger rendition than the small thumbnail_url
  // returned alongside Instagram oEmbed. Collect all CDN image URLs and prefer
  // an explicitly sized rendition with the largest advertised dimensions.
  const matches = String(html || "").match(/https:\/\/[^"'\\\s]+scontent[^"'\\\s]+\.(?:jpg|jpeg|png|webp)[^"'\\\s]*/gi) || [];
  let best = "";
  let bestSize = -1;
  for (const raw of matches) {
    try {
      const u = new URL(raw.replace(/&amp;/g, "&"));
      const candidate = "https://" + u.host + u.pathname + u.search;
      const sizeMatches = [...candidate.matchAll(/(?:s|p)(\d{2,4})x(\d{2,4})|(?:[?&])w=(\d{2,4})/gi)];
      let size = 0;
      for (const m of sizeMatches) {
        const width = Number(m[1] || m[3]) || 0;
        const height = Number(m[2] || m[3]) || width;
        size = Math.max(size, Math.min(width, height));
      }
      if (size > bestSize) {
        best = candidate;
        bestSize = size;
      }
    } catch {}
  }
  return best;
}

async function oEmbedFetch(url, fetchImpl) {
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_OEMBED_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctrl ? ctrl.signal : undefined });
    let json = null;
    if (typeof res.json === "function") { try { json = await res.json(); } catch {} }
    else if (res.json != null) json = res.json;
    return { ok: res.ok, status: res.status, json };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * TikTok oEmbed. Returns { html, authorName?, title?, thumbnailUrl? },
 * { permanent: true } for deleted/invalid posts, or throws for transient
 * errors. (Current responses carry only the embed player markup; the
 * thumbnail field is honored when TikTok returns it.)
 */
export async function fetchTikTokOEmbed(postUrl, fetchImpl = fetch) {
  const r = await oEmbedFetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent(postUrl), fetchImpl);
  // 404 = the post is really gone. 400/403/429 are usually TikTok bot-walling
// the Worker IP: transient, so seeds are retried — never tombstoned by a block.
  if (r.status === 404) return { permanent: true };
  if (r.status === 400 || r.status === 403 || r.status === 429) throw new Error("TikTok oEmbed HTTP " + r.status + " (blocked or rate-limited)");
  if (!r.ok || !r.json || !r.json.html) throw new Error("TikTok oEmbed HTTP " + r.status);
  return {
    html: String(r.json.html),
    authorName: String(r.json.author_name || ""),
    title: String(r.json.title || ""),
    thumbnailUrl: String(r.json.thumbnail_url || ""),
  };
}

/**
 * Instagram oEmbed. Token-less responses are accepted when the endpoint
 * serves them; authorization errors map to { needsAuth } so the source is
 * reported as awaiting authorization instead of being retired.
 */
export async function fetchInstagramOEmbed(postUrl, token = "", fetchImpl = fetch) {
  let url = "https://graph.facebook.com/v27.0/instagram_oembed?omitscript=1&url=" + encodeURIComponent(postUrl);
  if (token) url += "&access_token=" + encodeURIComponent(token) + "&fields=html,author_name,thumbnail_url";
  const r = await oEmbedFetch(url, fetchImpl);
  if (r.status === 404) return { permanent: true };
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    const err = (r.json && r.json.error) || {};
    const code = Number(err.code) || 0;
    const sub = Number(err.error_subcode) || 0;
    // Missing/expired app authorization, or a rate-limited window: the post
    // itself may be fine, so flag for authorization rather than retire.
    if (code === 104 || code === 15 || code === 190 || code === 200 || code === 4 || code === 32 || sub === 1234567) return { needsAuth: true };
    // Unrecognized body = likely bot-walling or a transient block: retry.
    throw new Error("Instagram oEmbed HTTP " + r.status + " (blocked or rate-limited)");
  }
  if (!r.ok || !r.json || !r.json.html) throw new Error("Instagram oEmbed HTTP " + r.status);
  return {
    html: String(r.json.html),
    authorName: String(r.json.author_name || ""),
    thumbnailUrl: String(r.json.thumbnail_url || ""),
  };
}

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    // The feed cache must exist before seed publication. The feed endpoint
    // seeds oEmbed posts before its background social sync is guaranteed to
    // have created this shared table, so relying on that sync creates a
    // first-request race and silently drops every initial seed.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS discover_social_posts (
      id TEXT PRIMARY KEY, platform TEXT NOT NULL, source_key TEXT NOT NULL,
      business_name TEXT NOT NULL, category TEXT, location TEXT, caption TEXT,
      image TEXT NOT NULL, link TEXT, created_at INTEGER NOT NULL DEFAULT 0,
      fetched_at INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_discover_social_posts_source ON discover_social_posts (source_key, created_at DESC)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS discover_oembed_posts (
      id TEXT PRIMARY KEY, platform TEXT NOT NULL, post_url TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', embed_html TEXT NOT NULL DEFAULT '',
      author_url TEXT NOT NULL DEFAULT '', checked_at INTEGER NOT NULL DEFAULT 0,
      ok INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, dead INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_discover_oembed_checked ON discover_oembed_posts (dead, checked_at)"),
  ]);
  tablesReady = true;
}

async function markDead(env, id, keepOk = 0, parsed = null, seed = null) {
  const postUrl = parsed ? parsed.canonical : id;
  const platform = parsed ? parsed.platform : String(id).split("_")[0];
  await env.DB.batch([
    // Tombstone row so unavailable seeds are not re-checked needlessly. keepOk
    // preserves the row's verification history: a post that verified live and
    // then disappeared (ok=1) is finally gone, while a row that died without
    // ever verifying (ok=0 — e.g. a bot-wall victim of earlier code) can be
    // re-checked and revived by the monitor.
    env.DB.prepare(`INSERT INTO discover_oembed_posts (id, platform, post_url, name, category, location, caption, image, embed_html, author_url, checked_at, ok, fails, dead)
      VALUES (?,?,?,?,?,?,'','','','',?,0,0,1)
      ON CONFLICT(id) DO UPDATE SET dead=1, ok=0, checked_at=excluded.checked_at, fails=0`)
      .bind(id, platform, postUrl, (seed && seed.name) || "", (seed && seed.category) || "", (seed && seed.loc) || "", Date.now()),
    env.DB.prepare("UPDATE discover_oembed_posts SET dead=1, ok=?, checked_at=? WHERE id=?").bind(keepOk ? 1 : 0, Date.now(), id),
    // Retire the post from the feed cache; the feed engine immediately
    // promotes other content in its place.
    env.DB.prepare("DELETE FROM discover_social_posts WHERE id=?").bind(id),
  ]);
}

async function checkOne(env, { seed, parsed, id, row }, now, report, fetchImpl) {
  let result;
  try {
    result = parsed.platform === "tiktok"
      ? await fetchTikTokOEmbed(parsed.canonical, fetchImpl)
      : await fetchInstagramOEmbed(parsed.canonical, env.INSTAGRAM_OEMBED_TOKEN || "", fetchImpl);
  } catch (err) {
    result = { error: String((err && err.message) || err).slice(0, 200) };
  }

  if (result.error) {
    // Transient failure: keep the cached copy, retry on the next pass
    // (the long refresh interval already acts as natural backoff).
    await env.DB.prepare("UPDATE discover_oembed_posts SET checked_at=?, ok=0, fails=? WHERE id=?")
      .bind(now, Math.min(((Number(row && row.fails) || 0) + 1), 99), id).run();
    report.checked++; report.failed++;
    return;
  }
  if (result.needsAuth) {
    await env.DB.prepare("UPDATE discover_oembed_posts SET checked_at=?, ok=0 WHERE id=?").bind(now, id).run();
    report.checked++; report.awaitingAuth++;
    return;
  }
  if (result.permanent || ((Number(row && row.fails) || 0) + 1 >= DISCOVER_OEMBED_RULES.MAX_CONSECUTIVE_FAILS)) {
    await markDead(env, id, row ? Number(row.ok) === 1 : 0, parsed, seed);
    report.checked++; report.dead++;
    return;
  }

  // Verified live: refresh the catalog row and republish to the feed cache.
  const fallbackName = seed.name || (parsed.platform === "tiktok" ? "@" + parsed.handle : parsed.ref);
  const name = String(result.authorName || fallbackName).trim().slice(0, 150) || fallbackName;
  const caption = String(result.title || seed.caption || String(seed.caption || "")).trim().slice(0, 300);
  const htmlImage = parsed.platform === "instagram" ? instaImageFromHtml(result.html) : "";
  const thumbnail = result.thumbnailUrl && isSocialImageUrl(result.thumbnailUrl) ? result.thumbnailUrl : "";
  // Prefer Instagram's embedded media URL when available; oEmbed thumbnail_url
  // can be a very small preview. TikTok continues to use its official thumbnail.
  const image = (htmlImage && isSocialImageUrl(htmlImage)) ? htmlImage : thumbnail;
  const authorUrl = parsed.platform === "tiktok" ? "https://www.tiktok.com/@" + parsed.handle : "https://www.instagram.com/";
  await env.DB.prepare(`INSERT INTO discover_oembed_posts (id, platform, post_url, name, category, location, caption, image, embed_html, author_url, checked_at, ok, fails, dead)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0,0)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, caption=excluded.caption,
      image=CASE WHEN excluded.image != '' THEN excluded.image ELSE discover_oembed_posts.image END,
      embed_html=excluded.embed_html, author_url=excluded.author_url, checked_at=excluded.checked_at, ok=1, fails=0, dead=0`)
    .bind(id, parsed.platform, parsed.canonical, name, seed.category || "", seed.loc || "", caption, image, result.html.slice(0, 4000), authorUrl, now).run();
  // Publish to the feed cache. Posts whose platform returns no thumbnail get
  // a first-party branded poster so a card is never an empty box.
  const img = image || oEmbedPosterPath(id);
  await env.DB.prepare("INSERT OR REPLACE INTO discover_social_posts (id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, parsed.platform, oEmbedSourceKey(parsed.platform, parsed.ref), name, seed.category || "", seed.loc || "", caption, img, parsed.canonical, now, now).run();
  report.checked++; report.ok++;
}

/**
 * Re-validates the oEmbed seed posts that were checked longest ago (or never
 * checked). One subrequest per post; failed sources keep their cached copy.
 */
/**
 * Publishes the seed catalog to the caches WITHOUT any network calls.
 * Seeds are hand-verified against the official oEmbed endpoints when added
 * (dates recorded in the file header), so Discover shows them immediately on
 * first load; the scheduled monitor re-validates each one on its normal
 * cadence and retires any that die later. Idempotent: existing rows win.
 */
export async function ensureDiscoverOEmbedSeeded(env) {
  if (!env || !env.DB) return { seeded: 0 };
  try {
    await ensureTables(env);
    const now = Date.now();
    let seeded = 0;
    for (const seed of DISCOVER_OEMBED_SEEDS) {
      const parsed = parseOEmbedPostUrl(seed.url);
      if (!parsed) continue;
      const id = oEmbedPostId(parsed.platform, parsed.ref);
      const row = await env.DB.prepare(
        "SELECT id, name, category, location, caption, image, checked_at, ok, dead FROM discover_oembed_posts WHERE id=?"
      ).bind(id).first();
      // Never re-publish a tombstone from the seed cache path. The monitor
      // may re-check unverified tombstones and revive them after a fresh 200.
      if (row && Number(row.dead)) continue;

      const fallbackName = seed.name || (parsed.platform === "tiktok" ? "@" + parsed.handle : parsed.ref);
      const name = String((row && row.name) || fallbackName).trim().slice(0, 150);
      const category = (row && row.category) || seed.category || "";
      const location = (row && row.location) || seed.loc || "";
      const caption = (row && row.caption) || String(seed.caption || "");
      const authorUrl = parsed.platform === "tiktok" ? "https://www.tiktok.com/@" + parsed.handle : "https://www.instagram.com/";

      if (!row) {
        await env.DB.prepare(`INSERT INTO discover_oembed_posts (id, platform, post_url, name, category, location, caption, image, embed_html, author_url, checked_at, ok, fails, dead)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,1,0,0)
        ON CONFLICT(id) DO UPDATE SET dead=0, ok=1, fails=0, checked_at=excluded.checked_at`)
          .bind(id, parsed.platform, parsed.canonical, name, category, location, caption, "", "", authorUrl, now).run();
      }

      // Repair the feed cache even when the catalog row already exists.
      // An earlier first-request race could create the catalog row, fail to
      // insert into discover_social_posts, and then be skipped forever.
      const image = (row && row.image) || oEmbedPosterPath(id);
      const createdAt = Number((row && row.checked_at) || now) || now;
      const result = await env.DB.prepare("INSERT OR IGNORE INTO discover_social_posts (id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .bind(id, parsed.platform, oEmbedSourceKey(parsed.platform, parsed.ref), name, category, location, caption, image, parsed.canonical, createdAt, now).run();
      if (!row || Number(result && result.meta && result.meta.changes) > 0) seeded++;
    }
    return { seeded };
  } catch (err) {
    console.error("[Discover oEmbed Seed Error]", err && err.message ? err.message : err);
    return { seeded: 0 };
  }
}

export async function syncDiscoverOEmbedSources(env, { maxSources = 8, force = false, fetchImpl = fetch } = {}) {
  const report = { checked: 0, ok: 0, dead: 0, awaitingAuth: 0, failed: 0 };
  if (!env || !env.DB) return report;
  try {
    await ensureTables(env);
    const res = await env.DB.prepare("SELECT id, platform, post_url, name, category, location, caption, image, embed_html, checked_at, ok, fails, dead FROM discover_oembed_posts").all();
    const state = new Map(((res && res.results) || []).map((r) => [String(r.id), r]));
    const now = Date.now();
    const due = [];
    for (const seed of DISCOVER_OEMBED_SEEDS) {
      const parsed = parseOEmbedPostUrl(seed.url);
      if (!parsed) continue;
      const id = oEmbedPostId(parsed.platform, parsed.ref);
      const row = state.get(id);
      // Verified-then-gone posts stay retired; unverified tombstones are retried.
      if (row && Number(row.dead) && Number(row.ok) === 1) continue;
      if (!force && row && now - (Number(row.checked_at) || 0) < DISCOVER_OEMBED_RULES.SOURCE_REFRESH_MS) continue;
      due.push({ seed, parsed, id, row });
    }
    due.sort((a, b) => (Number(a.row && a.row.checked_at) || 0) - (Number(b.row && b.row.checked_at) || 0));
    const batch = due.slice(0, Math.max(1, maxSources));
    await Promise.all(batch.map((item) => checkOne(env, item, now, report, fetchImpl)));
    // Purge feed-cache rows whose oEmbed source is no longer registered in
    // the seed catalog. Without this, removing a seed would leave its cached
    // post in Discover forever and grow the table. Registered and RSS rows
    // are untouched.
    const regKeys = [...registeredOEmbedSourceKeys()];
    // With the external embed catalog disabled, leave legacy rows untouched in
    // D1; the Discover provider filters them out before rendering. This avoids
    // a bulk delete and unnecessary rows-written usage on the free tier.
    if (regKeys.length) {
      await env.DB.prepare(
        "DELETE FROM discover_social_posts WHERE source_key LIKE 'oembed:%' AND source_key NOT IN (" + regKeys.map(() => "?").join(",") + ")"
      ).bind(...regKeys).run();
    }
    return report;
  } catch (err) {
    console.error("[Discover oEmbed Sync Error]", err && err.message ? err.message : err);
    return report;
  }
}

/** Client-reported embed failure: retry with a limit, then retire + replace. */
export async function reportDiscoverOEmbedUnavailable(env, { id = "", reason = "" } = {}) {
  if (!env || !env.DB) return { ok: false };
  const pid = String(id || "").trim().replace(/^disc_post_soc_/, "");
  if (!/^(?:tiktok|instagram)_[\w-]+$/.test(pid)) return { ok: false };
  try {
    await ensureTables(env);
    const row = await env.DB.prepare("SELECT id, fails, ok, dead FROM discover_oembed_posts WHERE id=?").bind(pid).first();
    if (!row) return { ok: true, noted: false };
    if (Number(row.dead)) return { ok: true, replaced: true };
    const fails = (Number(row.fails) || 0) + 1;
    const permanent = /404|deleted|removed|private|unavailable|gone|not_found/.test(String(reason || "").toLowerCase()) ||
      fails >= DISCOVER_OEMBED_RULES.MAX_CONSECUTIVE_FAILS;
    if (permanent) {
      await markDead(env, pid, Number(row.ok) === 1);
      return { ok: true, replaced: true, permanent: true };
    }
    // Transient: clear checked_at so the next sync pass re-validates at once.
    await env.DB.prepare("UPDATE discover_oembed_posts SET fails=?, ok=0, checked_at=0 WHERE id=?").bind(fails, pid).run();
    return { ok: true, retry: true };
  } catch (err) {
    console.error("[Discover oEmbed Report Error]", err && err.message ? err.message : err);
    return { ok: false };
  }
}

/**
 * Official embed markup for the in-app viewer. TikTok returns the official
 * player iframe (deterministic, no fetch needed). Instagram returns the
 * official oEmbed blockquote from the endpoint or the verified cache.
 */
export async function getDiscoverOEmbedEmbed(env, { platform = "", ref = "" } = {}) {
  const p = String(platform || "").toLowerCase();
  const r = String(ref || "").trim();
  if ((p !== "tiktok" && p !== "instagram") || !/^[\w.-]+$/.test(r)) return { ok: false, error: "bad_request" };
  if (p === "tiktok") {
    return {
      ok: true, platform: "tiktok", ref: r,
      html: `<iframe src="${tiktokPlayerSrc(r)}" style="border:0;background:#000;width:100%;height:100%" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" title="TikTok video"></iframe>`,
    };
  }
  try {
    await ensureTables(env);
    const id = oEmbedPostId("instagram", r);
    const row = await env.DB.prepare("SELECT id, post_url, embed_html, dead FROM discover_oembed_posts WHERE id=?").bind(id).first();
    if (row && Number(row.dead)) return { ok: false, error: "unavailable", permanent: true };
    const postUrl = row && row.post_url ? String(row.post_url) : "https://www.instagram.com/reel/" + r + "/";
    const result = await fetchInstagramOEmbed(postUrl, env.INSTAGRAM_OEMBED_TOKEN || "", fetch);
    if (result.needsAuth) return { ok: false, error: "awaiting_authorization" };
    if (result.permanent) {
      if (row) await markDead(env, id);
      return { ok: false, error: "unavailable", permanent: true };
    }
    if (result.html) {
      if (row) await env.DB.prepare("UPDATE discover_oembed_posts SET embed_html=?, checked_at=?, ok=1, fails=0 WHERE id=?").bind(result.html.slice(0, 4000), Date.now(), id).run();
      return { ok: true, platform: "instagram", ref: r, html: result.html, needsScript: true };
    }
    return { ok: false, error: "unavailable" };
  } catch {
    return { ok: false, error: "temporary" };
  }
}

/** First-party branded poster (no third-party media involved). */
export function oEmbedPosterSvg(row) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const platform = row && row.platform === "instagram" ? "Instagram" : "TikTok";
  const name = String((row && row.name) || "Business").slice(0, 42);
  const cat = String((row && row.category) || "").slice(0, 30);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720" role="img">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#101014"/><stop offset="1" stop-color="#17171c"/></linearGradient></defs>`
    + `<rect width="720" height="720" fill="url(#g)"/>`
    + `<circle cx="360" cy="300" r="86" fill="none" stroke="#5ce8a9" stroke-width="6" opacity="0.9"/>`
    + `<path d="M332 258 L332 342 L412 300 Z" fill="#5ce8a9"/>`
    + `<text x="360" y="470" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#ffffff">${esc(name)}</text>`
    + `<text x="360" y="516" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" fill="#5ce8a9">${esc(platform + (cat ? " · " + cat : ""))}</text>`
    + `<text x="360" y="560" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#9a9aa2">Tap Watch to play the original post</text>`
    + `</svg>`;
}

