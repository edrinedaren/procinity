// Discover reads public YouTube/Pinterest feeds and an explicitly approved
// D1 catalog of business posts from TikTok, Instagram, YouTube and Pinterest.
// Posts are cached in D1 and refreshed a few sources at a time (cron + lazily
// from the feed request) so the Worker subrequest budget is never exhausted.
//
// To add a business: append one line to DISCOVER_SOCIAL_SOURCES.
//   youtube   -> ref is the channel id (UC...)
//   pinterest -> ref is the Pinterest username

export const DISCOVER_SOCIAL_SOURCES = [
  { platform: "youtube", ref: "UCkSpILjq7SlAWweh1JKwYkg", name: "MTN Uganda", category: "Technology", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCiMZ2VBtu9Z_ZF_TcslZfeA", name: "Uganda Wildlife Authority", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCoWrVNGHEQHQuw0Kf6HNZ2g", name: "Carrefour Uganda", category: "Supermarkets", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UClldNHIPJ95tnv55L3WXEeg", name: "TotalEnergies Uganda", category: "Energy", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCkB8LkjyT2BymhLnkSRyoHQ", name: "Mestil Hotel", category: "Resorts", loc: "Nsambya, Kampala" },
  { platform: "youtube", ref: "UChXVusCfMokelZBxOj-9g1g", name: "Jiji Uganda", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UC5sf89mP6MwWI7n9Q2RWWfQ", name: "Mukwano Industries", category: "Manufacturing", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCAu8Tm0SJgwW1X52toStTow", name: "JESA Farm Dairy", category: "Agriculture", loc: "Busunju, Uganda" },
  { platform: "youtube", ref: "UCQKZl21eIyWMYqLnYBRwEcQ", name: "Uganda Tourism Board", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCKA5nKMQ9GBT8-zWRdFAejA", name: "Gorilla Highlands Experts", category: "Resorts", loc: "Kabale, Uganda" },
  { platform: "youtube", ref: "UCKfcrfog2XDYEHhwVrMmN2A", name: "Volcanoes Safaris", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "visituganda", name: "Visit Uganda", category: "Resorts", loc: "Uganda" },
  { platform: "pinterest", ref: "gorillahighlands", name: "Gorilla Highlands Experts", category: "Resorts", loc: "Kabale, Uganda" },
  { platform: "pinterest", ref: "jijiuganda", name: "Jiji Uganda", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "mtnuganda", name: "MTN Uganda", category: "Technology", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "nkuringosafaris", name: "Nkuringo Safaris", category: "Resorts", loc: "Entebbe, Uganda" },
  { platform: "pinterest", ref: "kampalafair", name: "Kampala Fair", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "definitionafrica", name: "Definition Africa", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "lakebunyonyi", name: "Lake Bunyonyi Rock Resort", category: "Resorts", loc: "Lake Bunyonyi, Kabale" },
  { platform: "pinterest", ref: "kazingatours", name: "Kazinga Tours", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "journeysuganda", name: "Journeys Uganda", category: "Resorts", loc: "Kampala, Uganda" },
  // --- Curated expansion round 1 (verified Dec 2026): own profiles/channels ---
  { platform: "pinterest", ref: "joanjadefashionsltd", name: "JOAN JADE", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "tugumefaith", name: "OJEN Bags and Accessories", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "pinterest", ref: "fairwayhotel", name: "Fairway Hotel", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCFtykpTQJJ9rLxDDBk-ZdUw", name: "Lavie Boutique", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UCJPixF58XM9XfMd3G1mnr6Q", name: "CN Uganda Tours and Travels", category: "Resorts", loc: "Kampala, Uganda" },
  { platform: "youtube", ref: "UC4PvTVS10U4sqDEMo3Y4kXg", name: "Delight Supplies Limited", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_handle", ref: "@angelsdolls7945", name: "Angels & Dolls", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_handle", ref: "@WhereToDineUganda", name: "Where To Dine Uganda", category: "Restaurants", loc: "Kampala, Uganda" },
  // --- Multi-channel search feeds: each query pulls the latest videos from
  // MANY different business channels at once (hundreds of distinct sources
  // overall). Every post is attributed to the channel that published it, so
  // the per-business diversity rules still apply downstream.
  { platform: "youtube_search", ref: "Kampala restaurant food", name: "Kampala restaurants", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala street food", name: "Kampala street food", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Ugandan food restaurant", name: "Ugandan food", category: "Restaurants", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala cafe coffee shop", name: "Kampala cafes", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala bakery cakes", name: "Kampala bakeries", category: "Bakeries", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala boutique fashion", name: "Kampala boutiques", category: "Boutiques", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda fashion dresses", name: "Uganda fashion", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala hair salon", name: "Kampala salons", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala spa massage", name: "Kampala spas", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Kampala supermarket grocery", name: "Kampala supermarkets", category: "Supermarkets", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda furniture makers", name: "Uganda furniture", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala home decor store", name: "Kampala home decor", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda tour company travel", name: "Uganda tours", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Uganda safari lodge hotel", name: "Uganda safari lodges", category: "Resorts", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala gym fitness", name: "Kampala gyms", category: "Fitness", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda cosmetics skincare products", name: "Uganda cosmetics", category: "Shops", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala jewelry shop", name: "Kampala jewelry", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda agriculture farm produce", name: "Uganda farms", category: "Agriculture", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala electronics phone shop", name: "Kampala electronics", category: "Shops", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda shoes store", name: "Uganda shoe stores", category: "Boutiques", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala wedding events decor", name: "Kampala events decor", category: "Entertainment", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda construction hardware", name: "Uganda hardware", category: "Construction", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala butcher meat shop", name: "Kampala butchers", category: "Butchers", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "Uganda fruits vegetables market", name: "Uganda fresh market", category: "Supermarkets", loc: "Uganda" },
  { platform: "youtube_search", ref: "Kampala bar lounge nightlife", name: "Kampala lounges", category: "Restaurants", loc: "Kampala, Uganda" },
  { platform: "youtube_search", ref: "made in Uganda products business", name: "Made in Uganda", category: "Shops", loc: "Uganda" },
];

export const DISCOVER_SOCIAL_RULES = Object.freeze({
  SOURCE_REFRESH_MS: 3 * 60 * 60 * 1000,
  MAX_POSTS_PER_SOURCE: 40,
  MAX_POSTS_PER_BUSINESS: 20,
  LAZY_SYNC_GAP_MS: 5 * 60 * 1000,
  FETCH_TIMEOUT_MS: 8000,
  // Image validation for Discover social posts: only https URLs whose host is
  // an approved social-platform CDN may pass. Hosts match exactly, or via a
  // `*.` wildcard that requires a non-empty subdomain of the platform CDN.
  ALLOWED_IMAGE_HOSTS: Object.freeze([
    "i.ytimg.com",
    "i9.ytimg.com",
    "*.ggpht.com", // YouTube channel avatars
    "i.pinimg.com", // Pinterest media CDN
    "*.cdninstagram.com", // Instagram media CDN (scontent*.cdninstagram.com)
    "*.fbcdn.net", // Instagram / Meta CDN (scontent*.fbcdn.net)
    "*.tiktokcdn.com", // TikTok photo/media CDN
    "*.tiktokcdn-us.com",
    "*.byteoversea.com", // TikTok regional CDN
  ]),
});

/**
 * True when `url` is an https URL on an approved social-platform CDN host.
 * Applied ONLY to Discover social posts — never to registered-business or
 * listings imagery, which keeps the existing isVerifiedOfficialCoverUrl rules.
 */
export function isDiscoverSocialImageUrl(u) {
  if (typeof u !== "string") return false;
  const s = u.trim();
  if (!/^https:\/\//i.test(s)) return false;
  let host = "";
  try {
    host = new URL(s).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!host || !host.includes(".")) return false;
  for (const raw of DISCOVER_SOCIAL_RULES.ALLOWED_IMAGE_HOSTS) {
    const pat = String(raw).toLowerCase();
    if (pat.startsWith("*.")) {
      const suffix = pat.slice(1); // ".ggpht.com"
      if (host.endsWith(suffix) && host.length > suffix.length) return true;
    } else if (host === pat) {
      return true;
    }
  }
  return false;
}

const UA = "Mozilla/5.0 (compatible; ProcinityDiscover/1.0; +https://procinity.app)";

function decodeEntities(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ""; } })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ""; } })
    .replace(/&amp;/g, "&");
}

function plainText(s, max = 300) {
  const t = decodeEntities(decodeEntities(s)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function tag(block, name) {
  const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return m ? m[1] : "";
}

function httpsUrl(u) {
  const s = decodeEntities(String(u || "")).trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

export function sourceKey(src) {
  return String(src.platform) + ":" + String(src.ref);
}

/** YouTube feed (channel or multi-channel search) -> posts (newest first). */
export function parseYouTubeFeed(xml, src) {
  const out = [];
  const entries = String(xml || "").split(/<entry>/i).slice(1);
  const isSearch = src.platform === "youtube_search";
  for (const e of entries) {
    const vid = tag(e, "yt:videoId").trim();
    if (!/^[\w-]{6,20}$/.test(vid)) continue;
    const caption = plainText(tag(e, "title"));
    if (!caption) continue;
    // Search feeds aggregate many channels: attribute each post to the
    // channel that published it so distinct businesses stay distinct.
    const author = plainText(tag(tag(e, "author"), "name"));
    const name = isSearch && author ? author : src.name;
    out.push({
      id: "youtube_" + vid,
      platform: "youtube",
      sourceRef: isSearch ? "search:" + src.ref : src.ref,
      name,
      category: src.category,
      loc: src.loc || "",
      caption,
      image: "https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg",
      link: "https://www.youtube.com/watch?v=" + vid,
      createdAt: Date.parse(tag(e, "published").trim()) || 0,
    });
  }
  return out;
}

/** Pinterest profile RSS feed -> posts (newest first). */
export function parsePinterestFeed(xml, src) {
  const out = [];
  const items = String(xml || "").split(/<item>/i).slice(1);
  for (const it of items) {
    const link = httpsUrl(tag(it, "link"));
    const pin = (link.match(/\/pin\/([\w-]+)/) || [])[1];
    if (!pin) continue;
    const desc = decodeEntities(tag(it, "description"));
    const img = httpsUrl((desc.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1]);
    if (!img || !/^https:\/\/i\.pinimg\.com\//i.test(img)) continue;
    const caption = plainText(tag(it, "title")) || plainText(desc) || src.name;
    out.push({
      id: "pinterest_" + pin,
      platform: "pinterest",
      sourceRef: src.ref,
      name: src.name,
      category: src.category,
      loc: src.loc || "",
      caption,
      image: img.replace(/\/\d+x\d*\//, "/736x/"),
      link: "https://www.pinterest.com/pin/" + pin + "/",
      createdAt: Date.parse(tag(it, "pubDate").trim()) || 0,
    });
  }
  return out;
}

function feedUrl(src) {
  if (src.platform === "youtube") return "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(src.ref);
  if (src.platform === "youtube_search") return "https://www.youtube.com/feeds/videos.xml?search_query=" + encodeURIComponent(src.ref);
  if (src.platform === "pinterest") return "https://www.pinterest.com/" + encodeURIComponent(src.ref) + "/feed.rss";
  return "";
}

// youtube_handle sources let curators list a business with a plain @handle
// instead of hunting for its UC... channel id. The handle is resolved to a
// channel id once, cached in D1, and reused for every later sync.
let channelCacheReady = false;
async function ensureChannelCacheTable(env) {
  if (channelCacheReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS discover_social_channel_cache (handle TEXT PRIMARY KEY, channel_id TEXT NOT NULL, resolved_at INTEGER NOT NULL DEFAULT 0)"
  ).run();
  channelCacheReady = true;
}

async function resolveYouTubeHandle(handle, env, fetchImpl) {
  const h = String(handle || "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(h)) return "";
  await ensureChannelCacheTable(env);
  try {
    const hit = await env.DB.prepare("SELECT channel_id FROM discover_social_channel_cache WHERE handle=?").bind(h).first();
    if (hit && hit.channel_id) return String(hit.channel_id);
  } catch {}
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_SOCIAL_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl("https://www.youtube.com/@" + encodeURIComponent(h), {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) return "";
    const html = await res.text();
    const m = html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/) || html.match(/channel\/(UC[\w-]{22})/);
    const cid = m ? m[1] : "";
    if (cid) {
      try {
        await env.DB.prepare("INSERT OR REPLACE INTO discover_social_channel_cache (handle, channel_id, resolved_at) VALUES (?,?,?)").bind(h, cid, Date.now()).run();
      } catch {}
    }
    return cid;
  } catch {
    return "";
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchSocialSourcePosts(src, fetchImpl = fetch) {
  const url = feedUrl(src);
  if (!url) return [];
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_SOCIAL_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(url, {
      headers: { "User-Agent": UA, Accept: "application/atom+xml, application/rss+xml, application/xml, text/xml" },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const xml = await res.text();
    const posts = (src.platform === "youtube" || src.platform === "youtube_search") ? parseYouTubeFeed(xml, src) : parsePinterestFeed(xml, src);
    return posts.slice(0, DISCOVER_SOCIAL_RULES.MAX_POSTS_PER_SOURCE);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_social_posts (id TEXT PRIMARY KEY, platform TEXT NOT NULL, source_key TEXT NOT NULL, business_name TEXT NOT NULL, category TEXT, location TEXT, caption TEXT, image TEXT NOT NULL, link TEXT, created_at INTEGER NOT NULL DEFAULT 0, fetched_at INTEGER NOT NULL DEFAULT 0)"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_discover_social_posts_source ON discover_social_posts (source_key, created_at DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS discover_social_sync (source_key TEXT PRIMARY KEY, synced_at INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, posts INTEGER NOT NULL DEFAULT 0, error TEXT)"
    ),
  ]);
  tablesReady = true;
}

let syncRunning = false;
let lastLazySyncAt = 0;

/**
 * Refreshes the `maxSources` sources that were synced longest ago (never
 * synced first). One subrequest per source.
 */
export async function syncDiscoverSocialSources(env, { maxSources = 5, force = false, fetchImpl = fetch } = {}) {
  const report = { synced: 0, posts: 0, failed: 0, skipped: 0 };
  if (!env || !env.DB || syncRunning) return report;
  syncRunning = true;
  try {
    await ensureTables(env);
    const res = await env.DB.prepare("SELECT source_key, synced_at FROM discover_social_sync").all();
    const syncedAt = new Map(((res && res.results) || []).map((r) => [String(r.source_key), Number(r.synced_at) || 0]));
    const now = Date.now();
    const due = DISCOVER_SOCIAL_SOURCES
      .map((src) => ({ src, key: sourceKey(src), at: syncedAt.get(sourceKey(src)) || 0 }))
      .filter((x) => force || now - x.at >= DISCOVER_SOCIAL_RULES.SOURCE_REFRESH_MS)
      .sort((a, b) => a.at - b.at)
      .slice(0, Math.max(1, maxSources));
    report.skipped = DISCOVER_SOCIAL_SOURCES.length - due.length;

    await Promise.all(due.map(async ({ src, key }) => {
      // Resolve @handle sources to a real channel feed before fetching.
      let effSrc = src;
      if (src.platform === "youtube_handle") {
        const cid = await resolveYouTubeHandle(src.ref, env, fetchImpl);
        effSrc = cid ? { ...src, platform: "youtube", ref: cid } : null;
      }
      let posts = [];
      let error = "";
      try {
        if (!effSrc) throw new Error("YouTube handle could not be resolved");
        posts = await fetchSocialSourcePosts(effSrc, fetchImpl);
      } catch (err) {
        error = String((err && err.message) || err).slice(0, 200);
      }
      const stmts = [];
      if (posts.length) {
        // Replace this source's posts so removed posts disappear from Discover.
        stmts.push(env.DB.prepare("DELETE FROM discover_social_posts WHERE source_key=?").bind(key));
        for (const p of posts) {
          stmts.push(env.DB.prepare(
            "INSERT OR REPLACE INTO discover_social_posts (id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
          ).bind(p.id, p.platform, key, p.name, p.category || "", p.loc || "", p.caption, p.image, p.link, p.createdAt, now));
        }
      }
      stmts.push(env.DB.prepare(
        "INSERT INTO discover_social_sync (source_key, synced_at, ok, posts, error) VALUES (?,?,?,?,?) ON CONFLICT(source_key) DO UPDATE SET synced_at=excluded.synced_at, ok=excluded.ok, posts=excluded.posts, error=excluded.error"
      ).bind(key, now, error ? 0 : 1, posts.length, error));
      await env.DB.batch(stmts);
      if (error) report.failed++;
      else { report.synced++; report.posts += posts.length; }
    }));
  } catch (err) {
    console.error("[Discover Social Sync Error]", err && err.message ? err.message : err);
  } finally {
    syncRunning = false;
  }
  return report;
}

/** Background refresh triggered by feed requests, at most once per gap. */
export function maybeLazySyncDiscoverSocial(env, ctx) {
  const now = Date.now();
  if (!env || !env.DB || !ctx || typeof ctx.waitUntil !== "function" || now - lastLazySyncAt < DISCOVER_SOCIAL_RULES.LAZY_SYNC_GAP_MS) return;
  lastLazySyncAt = now;
  ctx.waitUntil(syncDiscoverSocialSources(env, { maxSources: 5 }).catch(() => {}));
}

// Only canonical HTTPS post URLs on known platform domains can be published.
// Return the canonical identity too, so catalog and RSS copies merge.
export function discoverSocialLink(platform, raw, ref) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.port || u.username || u.password) return "";
    const host = u.hostname.replace(/^www\./, "");
    if (platform === "youtube" && host === "youtube.com" && u.pathname === "/watch" && u.searchParams.get("v") === ref && /^[\w-]{11}$/.test(ref)) return `https://www.youtube.com/watch?v=${ref}`;
    if (platform === "instagram" && host === "instagram.com" && /^\/(?:p|reel)\/[\w-]+\/?$/.test(u.pathname) && u.pathname.split("/")[2] === ref) return `https://www.instagram.com${u.pathname.replace(/\/$/, "")}/`;
    if (platform === "tiktok" && host === "tiktok.com" && /^\/@[\w.]+\/(?:video|photo)\/\d+\/?$/.test(u.pathname) && u.pathname.split("/")[3] === ref) return `https://www.tiktok.com${u.pathname.replace(/\/$/, "")}`;
    if (platform === "pinterest" && host === "pinterest.com" && /^\/pin\/\d+\/?$/.test(u.pathname) && u.pathname.split("/")[2] === ref) return `https://www.pinterest.com/pin/${ref}/`;
  } catch {}
  return "";
}

async function getApprovedDiscoverSocialPosts(env) {
  try {
    // Take the best post per account first, then extra posts. Reserve
    // capacity per platform so a large import cannot evict other platforms.
    const { results = [] } = await env.DB.prepare(`
      WITH per_business AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY platform, business_name COLLATE NOCASE ORDER BY published_at DESC, post_ref
        ) AS business_rank
        FROM discover_approved_social_posts WHERE approved = 1
      ), balanced AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY platform ORDER BY business_rank, published_at DESC, post_ref
        ) AS platform_rank
        FROM per_business WHERE business_rank <= 3
      )
      SELECT platform, post_ref, business_name, category, location, caption, preview_url, post_url, published_at
      FROM balanced WHERE platform_rank <= 600 ORDER BY business_rank, platform_rank, platform
    `).all();
    return results.flatMap((r) => {
      const name = plainText(r.business_name, 150);
      const link = discoverSocialLink(r.platform, r.post_url, r.post_ref);
      if (!name || !link || !isDiscoverSocialImageUrl(r.preview_url)) return [];
      return [{
        id: `${r.platform}_${r.post_ref}`, platform: r.platform, name,
        category: r.category, loc: r.location, caption: plainText(r.caption),
        image: r.preview_url.trim(), link, createdAt: Number(r.published_at) || 0,
      }];
    });
  } catch {
    return []; // deployments still applying the migration retain their RSS inventory
  }
}

/** Read curated and cached posts; curated metadata wins a duplicate post ID. */
export async function getDiscoverSocialPosts(env) {
  if (!env || !env.DB) return [];
  const [approved, cached] = await Promise.all([getApprovedDiscoverSocialPosts(env), getCachedDiscoverSocialPosts(env)]);
  const posts = new Map();
  for (const post of [...approved, ...cached]) if (!posts.has(post.id)) posts.set(post.id, post);
  return [...posts.values()];
}

/** Cached social posts, newest first, only for sources still in the list. */
async function getCachedDiscoverSocialPosts(env) {
  if (!env || !env.DB) return [];
  try {
    await ensureTables(env);
    const res = await env.DB.prepare(
      "SELECT id, platform, source_key, business_name, category, location, caption, image, link, created_at FROM discover_social_posts ORDER BY created_at DESC, id DESC LIMIT 2000"
    ).all();
    const active = new Set(DISCOVER_SOCIAL_SOURCES.map(sourceKey));
    const out = [];
    for (const r of (res && res.results) || []) {
      if (!r || !r.id || !r.image || !r.business_name || !active.has(String(r.source_key))) continue;
      out.push({
        id: String(r.id),
        platform: String(r.platform),
        name: String(r.business_name),
        category: String(r.category || ""),
        loc: String(r.location || ""),
        caption: String(r.caption || ""),
        image: String(r.image),
        link: String(r.link || ""),
        createdAt: Number(r.created_at) || 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}
