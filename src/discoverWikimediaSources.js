// Discover photo source: Wikimedia Commons — freely licensed, high-resolution
// photos contributed by the public (CC0 / CC BY / CC BY-SA; NC and ND are
// filtered out so commercial display stays safe). This is the same open
// content pipeline the app already uses for Wikimedia video material.
//
// Commons media is hotlinkable from upload.wikimedia.org per Wikimedia policy;
// every post keeps attribution (photographer + license in the caption) and a
// link to the file page. No credentials needed; one API request per source.
//
// To add a source: append a line with a Commons search expression.

export const DISCOVER_WIKIMEDIA_SOURCES = [
  { ref: '"Kampala" restaurant OR market filetype:bitmap', name: "Kampala food & markets", category: "Restaurants", loc: "Kampala, Uganda" },
  { ref: '"Uganda" hotel filetype:bitmap', name: "Hotels of Uganda", category: "Resorts", loc: "Uganda" },
  { ref: '"Uganda" shop OR boutique filetype:bitmap', name: "Uganda shops", category: "Shops", loc: "Uganda" },
  { ref: '"Nairobi" restaurant OR cafe filetype:bitmap', name: "Nairobi dining", category: "Restaurants", loc: "Nairobi, Kenya" },
  { ref: '"Lagos" market OR shop filetype:bitmap', name: "Lagos markets", category: "Supermarkets", loc: "Lagos, Nigeria" },
  { ref: '"Johannesburg" restaurant OR cafe filetype:bitmap', name: "Johannesburg dining", category: "Restaurants", loc: "Johannesburg, South Africa" },
  { ref: '"Dubai" restaurant luxury filetype:bitmap', name: "Dubai dining", category: "Restaurants", loc: "Dubai, UAE" },
  { ref: '"Paris" cafe OR restaurant filetype:bitmap', name: "Paris cafes", category: "Restaurants", loc: "Paris, France" },
  { ref: '"London" restaurant interior filetype:bitmap', name: "London restaurants", category: "Restaurants", loc: "London, United Kingdom" },
  { ref: '"New York" restaurant interior filetype:bitmap', name: "New York restaurants", category: "Restaurants", loc: "New York, United States" },
  { ref: '"Tokyo" restaurant food filetype:bitmap', name: "Tokyo dining", category: "Restaurants", loc: "Tokyo, Japan" },
  { ref: 'bakery OR patisserie interior filetype:bitmap', name: "Bakeries", category: "Bakeries", loc: "International" },
  { ref: 'boutique clothing store interior filetype:bitmap', name: "Fashion boutiques", category: "Boutiques", loc: "International" },
  { ref: 'barbershop OR "hair salon" interior filetype:bitmap', name: "Salons & barbers", category: "Fitness", loc: "International" },
  { ref: '"coffee shop" OR barista filetype:bitmap', name: "Coffee shops", category: "Restaurants", loc: "International" },
  { ref: 'supermarket aisle OR interior filetype:bitmap', name: "Supermarkets", category: "Supermarkets", loc: "International" },
  { ref: 'food presentation gourmet filetype:bitmap', name: "Gourmet food", category: "Restaurants", loc: "International" },
  { ref: 'luxury hotel room OR lobby filetype:bitmap', name: "Luxury hotels", category: "Resorts", loc: "International" },
  { ref: '"car dealership" OR showroom filetype:bitmap', name: "Car showrooms", category: "Shops", loc: "International" },
  { ref: 'electronics store OR "phone shop" filetype:bitmap', name: "Electronics stores", category: "Shops", loc: "International" },
  { ref: '"spa" interior massage filetype:bitmap', name: "Spas & wellness", category: "Fitness", loc: "International" },
  { ref: 'jewelry shop display filetype:bitmap', name: "Jewelry stores", category: "Shops", loc: "International" },
  { ref: 'safari lodge OR "game reserve" filetype:bitmap', name: "Safari lodges", category: "Resorts", loc: "Africa" },
  { ref: 'street food vendor africa filetype:bitmap', name: "Street food Africa", category: "Restaurants", loc: "Africa" },
  // Focused, small batches: only the strongest relevant Commons matches are surfaced.
  { ref: '"Ugandan food" OR "Lusaniya" OR "matooke" OR "rolex" filetype:bitmap', name: "Ugandan food & Lusaniya", category: "Restaurants", loc: "Uganda", maxPosts: 8 },
  { ref: '"grilled chicken" OR "roast chicken" food platter filetype:bitmap', name: "Chicken & restaurant dishes", category: "Restaurants", loc: "International", maxPosts: 8 },
  { ref: 'smartphone OR laptop OR electronics product photography filetype:bitmap', name: "Electronics & gadgets", category: "Shops", loc: "International", maxPosts: 8 },
  { ref: '"football match" OR "soccer match" action filetype:bitmap', name: "Football & soccer action", category: "Entertainment", loc: "International", maxPosts: 8 },
  {"ref":"\"Fried chicken in serving tray\" filetype:bitmap","name":"Ugandan fried chicken photography","category":"Restaurants","loc":"Uganda","maxPosts":6},
  {"ref":"\"Roasted chicken leg on a stick\" filetype:bitmap","name":"Ugandan roasted chicken","category":"Restaurants","loc":"Uganda","maxPosts":6},
  {"ref":"\"Local food in Uganda\" OR \"Ugandan food buffet\" filetype:bitmap","name":"Ugandan food plates & buffets","category":"Restaurants","loc":"Uganda","maxPosts":6},
  {"ref":"smartphone product photography OR laptop product photography filetype:bitmap","name":"Modern electronics product photography","category":"Shops","loc":"International","maxPosts":6},
  {"ref":"\"football match\" OR \"soccer match\" action stadium filetype:bitmap","name":"Football match action photography","category":"Entertainment","loc":"International","maxPosts":6},
];

export const DISCOVER_WIKIMEDIA_RULES = Object.freeze({
  SOURCE_REFRESH_MS: 12 * 60 * 60 * 1000,
  FETCH_TIMEOUT_MS: 8000,
  MAX_POSTS_PER_SOURCE: 40,
  MIN_WIDTH: 1200,
  API: "https://commons.wikimedia.org/w/api.php",
});

const UA = "Mozilla/5.0 (compatible; ProcinityDiscover/1.0; +https://procinity.app)";

function stripHtml(s) {
  return String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

/** Parse one Commons API search response into feed posts. */
export function parseWikimediaResponse(json, src) {
  const out = [];
  const pages = (json && json.query && json.query.pages) || {};
  for (const page of Object.values(pages)) {
    const info = page.imageinfo && page.imageinfo[0];
    if (!info || !info.url || !info.thumburl) continue;
    const mime = String(info.mime || "");
    if (mime !== "image/jpeg" && mime !== "image/png") continue;
    if (Number(info.width) < DISCOVER_WIKIMEDIA_RULES.MIN_WIDTH) continue;
    const meta = info.extmetadata || {};
    const license = stripHtml((meta.LicenseShortName || {}).value || "");
    if (/NC|ND|Non-free|Fair use/i.test(license)) continue;
    const author = stripHtml((meta.Artist || {}).value || "").slice(0, 120) || src.name;
    const file = String(page.title || "").replace(/^File:/, "");
    if (!file) continue;
    const base = file.replace(/\.\w+$/, "");
    const title = stripHtml((meta.ObjectName || {}).value || base).slice(0, 200);
    // Keep Discover imagery contemporary and photographic; reject scans and promotional artwork.
    if (/\b(postcard|poster|flyer|brochure|menu|advertisement|collage)\b/i.test(file + " " + title)) continue;
    out.push({
      id: "wikimedia_" + String(page.pageid || base).replace(/[^\w-]/g, "_"),
      platform: "wikimedia",
      sourceKey: "wikimedia:" + src.ref,
      // Group the photo under the source/category rather than the
      // individual photographer; attribution remains in the caption.
      name: src.name,
      category: src.category,
      loc: src.loc || "",
      caption: (title + " — " + author + (license ? " · " + license : "")).slice(0, 300),
      image: info.thumburl, // high-resolution render (>=1200 px wide)
      link: info.descriptionurl || "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file),
      createdAt: Date.now(),
    });
  }
  return out.slice(0, Math.min(DISCOVER_WIKIMEDIA_RULES.MAX_POSTS_PER_SOURCE, Math.max(1, Number(src && src.maxPosts) || DISCOVER_WIKIMEDIA_RULES.MAX_POSTS_PER_SOURCE)));
}

export function wikimediaSourceKey(src) {
  return "wikimedia:" + src.ref;
}

async function fetchSource(src, fetchImpl) {
  const url = DISCOVER_WIKIMEDIA_RULES.API + "?action=query&format=json&generator=search" +
    "&gsrnamespace=6&gsrlimit=50&prop=imageinfo" +
    "&iiprop=url|mime|size|extmetadata&iiurlwidth=1400&gsrsearch=" +
    encodeURIComponent(src.ref);
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), DISCOVER_WIKIMEDIA_RULES.FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctrl ? ctrl.signal : undefined });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return parseWikimediaResponse(await res.json(), src);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let wmTablesReady = false;
async function ensureTables(env) {
  if (wmTablesReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS discover_wikimedia_sync (source_key TEXT PRIMARY KEY, synced_at INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, posts INTEGER NOT NULL DEFAULT 0, error TEXT)"
  ).run();
  wmTablesReady = true;
}

/**
 * Refreshes the Commons sources synced longest ago. One subrequest per
 * source; failing sources keep their previously cached posts.
 */
export async function syncWikimediaSources(env, { maxSources = 5, force = false, fetchImpl = fetch } = {}) {
  const report = { synced: 0, posts: 0, failed: 0 };
  if (!env || !env.DB) return report;
  try {
    await ensureTables(env);
    const res = await env.DB.prepare("SELECT source_key, synced_at FROM discover_wikimedia_sync").all();
    const syncedAt = new Map(((res && res.results) || []).map((r) => [String(r.source_key), Number(r.synced_at) || 0]));
    const now = Date.now();
    const due = DISCOVER_WIKIMEDIA_SOURCES
      .map((src) => ({ src, key: wikimediaSourceKey(src), at: syncedAt.get(wikimediaSourceKey(src)) || 0 }))
      .filter((x) => force || now - x.at >= DISCOVER_WIKIMEDIA_RULES.SOURCE_REFRESH_MS)
      .sort((a, b) => a.at - b.at)
      .slice(0, Math.max(1, maxSources));
    await Promise.all(due.map(async ({ src, key }) => {
      let posts = [];
      let error = "";
      try {
        posts = await fetchSource(src, fetchImpl);
      } catch (err) {
        error = String((err && err.message) || err).slice(0, 200);
      }
      const stmts = [];
      if (posts.length) {
        stmts.push(env.DB.prepare("DELETE FROM discover_social_posts WHERE source_key=?").bind(key));
        for (const p of posts) {
          stmts.push(env.DB.prepare(
            "INSERT OR REPLACE INTO discover_social_posts (id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
          ).bind(p.id, p.platform, key, p.name, p.category, p.loc, p.caption, p.image, p.link, p.createdAt, now));
        }
      }
      stmts.push(env.DB.prepare(
        "INSERT INTO discover_wikimedia_sync (source_key, synced_at, ok, posts, error) VALUES (?,?,?,?,?) ON CONFLICT(source_key) DO UPDATE SET synced_at=excluded.synced_at, ok=excluded.ok, posts=excluded.posts, error=excluded.error"
      ).bind(key, now, error ? 0 : 1, posts.length, error));
      await env.DB.batch(stmts);
      if (error) report.failed++;
      else { report.synced++; report.posts += posts.length; }
    }));
    return report;
  } catch (err) {
    console.error("[Discover Wikimedia Sync Error]", err && err.message ? err.message : err);
    return report;
  }
}

/** True while any Commons source still has never-synced content pending. */
export function wikimediaBootstrapPending(env) {
  if (!env || !env.DB) return Promise.resolve(false);
  return env.DB.prepare("SELECT COUNT(*) AS n FROM discover_wikimedia_sync").first()
    .then((r) => !r || Number(r.n) < DISCOVER_WIKIMEDIA_SOURCES.length)
    .catch(() => false);
}