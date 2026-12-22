const CACHE_TTL_MS = 5 * 60 * 1000;
let cache = { at: 0, rows: [] };

export function clearDiscoverCatalogueCache() {
  cache = { at: 0, rows: [] };
}

function parseJsonArray(raw) {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.map((item) => typeof item === "string" ? item : String(item && item.url || "")).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function rowToBiz(row) {
  if (!row || !row.id || !row.name) return null;
  const imgs = parseJsonArray(row.imgs_json);
  const img = String(row.img || imgs[0] || "").trim();
  if (!img) return null;
  return {
    id: String(row.id),
    n: String(row.name),
    c: String(row.category || "Others"),
    loc: String(row.location || ""),
    img,
    imgs,
    caption: String(row.description || ""),
    website: String(row.website || ""),
    phone: String(row.phone || ""),
    openingHours: String(row.opening_hours || ""),
    lat: row.lat == null ? null : Number(row.lat),
    lon: row.lon == null ? null : Number(row.lon),
    source: "catalogue",
    sourceUrl: String(row.source_url || ""),
    attribution: String(row.attribution || ""),
    mediaScope: String(row.media_scope || "category"),
    mediaNote: String(row.media_note || ""),
    _kind: "photo",
  };
}

export async function loadDiscoverCatalogue(env) {
  const now = Date.now();
  if (cache.rows.length && now - cache.at < CACHE_TTL_MS) return cache.rows;
  if (!env || !env.DB) return [];

  try {
    const result = await env.DB.prepare(
      "SELECT id,name,category,location,lat,lon,description,website,phone,opening_hours,img,imgs_json,media_scope,media_note,source_url,attribution FROM discover_catalogue WHERE active=1 ORDER BY name"
    ).all();
    const rows = (result && Array.isArray(result.results) ? result.results : [])
      .map(rowToBiz)
      .filter(Boolean);
    cache = { at: now, rows };
    return rows;
  } catch (error) {
    console.error("[Discover Catalogue]", error && error.message ? error.message : error);
    return cache.rows;
  }
}
