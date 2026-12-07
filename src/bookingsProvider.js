import { listRestaurantMenusMeta } from "./restaurantMenus.js";

const CACHE_TTL_MS = 5 * 60 * 1000;
const GEO_TTL_MS = 24 * 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 7000;
const UA = "ProcinityBookings/1.0 (+https://procinity.app)";

const memCache = new Map();
const geoCache = new Map();
const inFlight = new Map();
let cacheTableReady = false;
let amadeusTokenCache = { token: "", expiresAt: 0, baseUrl: "" };

const DEFAULT_AREAS = {
  uganda: { label: "Kampala, Uganda", lat: 0.3136, lng: 32.5811, viewbox: [32.45, 0.43, 32.72, 0.18], countryCode: "ug" },
  kenya: { label: "Nairobi, Kenya", lat: -1.2864, lng: 36.8172, viewbox: [36.66, -1.16, 37.05, -1.44], countryCode: "ke" },
  rwanda: { label: "Kigali, Rwanda", lat: -1.9441, lng: 30.0619, viewbox: [29.95, -1.85, 30.20, -2.06], countryCode: "rw" },
  tanzania: { label: "Dar es Salaam, Tanzania", lat: -6.7924, lng: 39.2083, viewbox: [39.12, -6.65, 39.35, -6.95], countryCode: "tz" },
  "united kingdom": { label: "London, United Kingdom", lat: 51.5074, lng: -0.1278, viewbox: [-0.35, 51.65, 0.15, 51.35], countryCode: "gb" },
  "united states": { label: "New York, United States", lat: 40.7128, lng: -74.006, viewbox: [-74.12, 40.85, -73.85, 40.60], countryCode: "us" },
  france: { label: "Paris, France", lat: 48.8566, lng: 2.3522, viewbox: [2.20, 48.92, 2.48, 48.79], countryCode: "fr" },
  "south africa": { label: "Cape Town, South Africa", lat: -33.9249, lng: 18.4241, viewbox: [18.30, -33.80, 18.60, -34.08], countryCode: "za" },
};

const GENERIC_PLACE_NAMES = new Set([
  "hotel", "motel", "hostel", "guest house", "guesthouse", "apartment", "apartments",
  "restaurant", "cafe", "café", "bar", "food", "shop", "salon", "saloon", "beauty",
  "pharmacy", "clinic", "hospital", "parking", "fuel", "bank", "atm", "unknown",
  "car rental", "attraction", "park", "office", "supermarket",
]);

function normStr(v) {
  return String(v || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return "https://" + s;
  return "";
}

function osmLink(item) {
  if (item && item.osm_type && item.osm_id) {
    const t = item.osm_type === "R" ? "relation" : item.osm_type === "W" ? "way" : item.osm_type === "N" ? "node" : item.osm_type;
    return `https://www.openstreetmap.org/${encodeURIComponent(t)}/${encodeURIComponent(String(item.osm_id))}`;
  }
  return "https://www.openstreetmap.org/";
}

function formatOsmAddress(item) {
  const a = (item && item.address) || {};
  const parts = [];
  const road = [a.house_number, a.road || a.pedestrian || a.street].filter(Boolean).join(" ").trim();
  if (road) parts.push(road);
  const area = a.suburb || a.neighbourhood || a.quarter || a.village || a.town;
  if (area && !parts.includes(area)) parts.push(area);
  const city = a.city || a.municipality || a.county || a.state_district;
  if (city && !parts.includes(city)) parts.push(city);
  const country = a.country;
  if (country && !parts.includes(country)) parts.push(country);
  if (parts.length) return parts.join(", ");
  const dn = String((item && item.display_name) || "").split(",").map((x) => x.trim()).filter(Boolean);
  return dn.slice(1, 5).join(", ") || dn.slice(0, 3).join(", ");
}

function isNamedRealPoi(item) {
  const rawName = String((item && (item.name || (item.namedetails && item.namedetails.name))) || "").trim();
  if (!rawName || rawName.length < 2) return false;
  if (GENERIC_PLACE_NAMES.has(rawName.toLowerCase())) return false;
  return true;
}

function titleCase(s) {
  return String(s || "")
    .split(/[;,_/]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(", ");
}

async function ensureCacheTable(env) {
  if (cacheTableReady || !env || !env.DB) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS bookings_cache (" +
        "cache_key TEXT PRIMARY KEY, " +
        "payload TEXT NOT NULL, " +
        "fetched_at INTEGER NOT NULL" +
      ")"
    ).run();
    cacheTableReady = true;
  } catch (err) {
    console.warn("[bookingsProvider] cache table init warning:", err && err.message ? err.message : err);
  }
}

async function readCache(env, key) {
  const now = Date.now();
  const mem = memCache.get(key);
  if (mem && now - mem.fetchedAt < CACHE_TTL_MS) {
    return { ...mem.payload, cached: true };
  }
  await ensureCacheTable(env);
  if (env && env.DB) {
    try {
      const row = await env.DB.prepare("SELECT payload, fetched_at FROM bookings_cache WHERE cache_key=?").bind(key).first();
      if (row && row.payload && now - Number(row.fetched_at || 0) < CACHE_TTL_MS) {
        const parsed = JSON.parse(row.payload);
        memCache.set(key, { payload: parsed, fetchedAt: Number(row.fetched_at) });
        return { ...parsed, cached: true };
      }
    } catch {
      // ignore cache read error
    }
  }
  return null;
}

async function writeCache(env, key, payload) {
  const now = Date.now();
  memCache.set(key, { payload, fetchedAt: now });
  if (memCache.size > 200) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  await ensureCacheTable(env);
  if (env && env.DB) {
    try {
      await env.DB.prepare(
        "INSERT INTO bookings_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, fetched_at=excluded.fetched_at"
      ).bind(key, JSON.stringify(payload), now).run();
    } catch {
      // ignore cache write error
    }
  }
}

async function fetchJson(url, options = {}, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "user-agent": UA,
        accept: "application/json",
        ...(options.headers || {}),
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function viewboxFromCoords(lat, lng, deltaLat = 0.14, deltaLon = 0.16) {
  return [
    Math.round((lng - deltaLon) * 10000) / 10000,
    Math.round((lat + deltaLat) * 10000) / 10000,
    Math.round((lng + deltaLon) * 10000) / 10000,
    Math.round((lat - deltaLat) * 10000) / 10000,
  ];
}

function nominatimBboxToViewbox(bb) {
  // Nominatim boundingbox is [southLat, northLat, westLon, eastLon]
  if (!Array.isArray(bb) || bb.length !== 4) return null;
  const s = Number(bb[0]);
  const n = Number(bb[1]);
  const w = Number(bb[2]);
  const e = Number(bb[3]);
  if (![s, n, w, e].every(Number.isFinite)) return null;
  // Clamp overly huge country boxes around center (~40km) so POI search stays dense
  const latSpan = Math.abs(n - s);
  const lonSpan = Math.abs(e - w);
  if (latSpan > 1.2 || lonSpan > 1.2) {
    const cLat = (s + n) / 2;
    const cLon = (w + e) / 2;
    return viewboxFromCoords(cLat, cLon, 0.25, 0.28);
  }
  return [w, n, e, s];
}

async function geocodePlace(placeText, { treatAnyAsPlace = true } = {}) {
  const q = String(placeText || "").trim();
  if (!q) return null;
  const low = normStr(q);
  if (DEFAULT_AREAS[low]) {
    return DEFAULT_AREAS[low];
  }
  const cacheKey = low + "|" + (treatAnyAsPlace ? "1" : "0");
  const hit = geoCache.get(cacheKey);
  if (hit && Date.now() - hit.at < GEO_TTL_MS) {
    return hit.val;
  }

  const url =
    "https://nominatim.openstreetmap.org/search?q=" +
    encodeURIComponent(q) +
    "&format=jsonv2&addressdetails=1&limit=3";
  const rows = await fetchJson(url).catch(() => null);
  if (!Array.isArray(rows) || !rows.length) {
    geoCache.set(cacheKey, { val: null, at: Date.now() });
    return null;
  }

  const placeRow = rows.find((r) => {
    const cls = String(r.class || r.category || "").toLowerCase();
    const at = String(r.addresstype || r.type || "").toLowerCase();
    return (
      cls === "boundary" ||
      cls === "place" ||
      ["country", "state", "city", "town", "village", "suburb", "municipality", "county", "island", "administrative"].includes(at)
    );
  }) || (treatAnyAsPlace ? rows[0] : null);

  if (!placeRow) {
    geoCache.set(cacheKey, { val: null, at: Date.now() });
    return null;
  }

  const lat = Number(placeRow.lat);
  const lng = Number(placeRow.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const vb = nominatimBboxToViewbox(placeRow.boundingbox) || viewboxFromCoords(lat, lng);
  const shortParts = String(placeRow.display_name || q).split(",").map((x) => x.trim()).filter(Boolean);
  const addr = placeRow.address || {};
  const label = [addr.city || addr.town || addr.village || shortParts[0], addr.country || (shortParts.length > 1 ? shortParts[shortParts.length - 1] : "")]
    .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
    .join(", ");

  const val = {
    label: label || q,
    lat,
    lng,
    viewbox: vb,
    countryCode: addr.country_code ? String(addr.country_code).toLowerCase() : "",
  };
  geoCache.set(cacheKey, { val, at: Date.now() });
  return val;
}

async function resolveArea({ location = "", q = "", lat = null, lng = null, dloc = "", singleQueryBox = false } = {}) {
  const locStr = String(location || "").trim();
  if (locStr) {
    const geo = await geocodePlace(locStr, { treatAnyAsPlace: true });
    if (geo) return { ...geo, explicitLocation: locStr, keywordQuery: String(q || "").trim() };
  }

  const qStr = String(q || "").trim();
  if (singleQueryBox && qStr) {
    // Handle phrases like "hotels in Kigali" or "Nairobi"
    const inMatch = qStr.match(/^(.+?)\s+in\s+(.+)$/i);
    if (inMatch) {
      const geo = await geocodePlace(inMatch[2].trim(), { treatAnyAsPlace: true });
      if (geo) return { ...geo, explicitLocation: inMatch[2].trim(), keywordQuery: inMatch[1].trim() };
    }
    const geo = await geocodePlace(qStr, { treatAnyAsPlace: false });
    if (geo) return { ...geo, explicitLocation: qStr, keywordQuery: "" };
  }

  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return {
      label: locStr || "Nearby",
      lat,
      lng,
      viewbox: viewboxFromCoords(lat, lng, 0.16, 0.18),
      countryCode: "",
      explicitLocation: "",
      keywordQuery: qStr,
    };
  }

  const dlocKey = normStr(dloc);
  if (dlocKey && DEFAULT_AREAS[dlocKey]) {
    return { ...DEFAULT_AREAS[dlocKey], explicitLocation: "", keywordQuery: qStr };
  }
  if (dloc) {
    const geo = await geocodePlace(dloc, { treatAnyAsPlace: true });
    if (geo) return { ...geo, explicitLocation: "", keywordQuery: qStr };
  }

  return { ...DEFAULT_AREAS.uganda, explicitLocation: "", keywordQuery: qStr };
}

async function nominatimSearch(q, { viewbox = null, bounded = false, limit = 18 } = {}) {
  let url =
    "https://nominatim.openstreetmap.org/search?q=" +
    encodeURIComponent(q) +
    "&format=jsonv2&addressdetails=1&extratags=1&namedetails=1&limit=" +
    Math.min(Math.max(Number(limit) || 15, 1), 30);
  if (Array.isArray(viewbox) && viewbox.length === 4) {
    url += "&viewbox=" + viewbox.join(",");
    if (bounded) url += "&bounded=1";
  }
  const rows = await fetchJson(url);
  return Array.isArray(rows) ? rows : [];
}

async function enrichWithWikipediaImages(items) {
  const byTitle = new Map();
  for (const it of items) {
    const wp = it.extratags && it.extratags.wikipedia;
    if (!wp || typeof wp !== "string") continue;
    const m = wp.match(/^(?:([a-z]{2,3}):)?(.+)$/i);
    if (!m) continue;
    const lang = (m[1] || "en").toLowerCase();
    if (lang !== "en") continue;
    const title = m[2].trim();
    if (!title) continue;
    byTitle.set(title, it);
    if (byTitle.size >= 15) break;
  }
  if (!byTitle.size) return;

  const titlesParam = [...byTitle.keys()].join("|");
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&prop=pageimages|extracts&pithumbsize=800&exintro=1&explaintext=1&exsentences=2&redirects=1&format=json&titles=" +
    encodeURIComponent(titlesParam);
  try {
    const data = await fetchJson(url, {}, 4500);
    const pages = (data && data.query && data.query.pages) || {};
    const normMap = new Map();
    for (const n of (data && data.query && data.query.normalized) || []) {
      normMap.set(n.to, n.from);
    }
    for (const p of Object.values(pages)) {
      if (!p || p.missing) continue;
      const orig = normMap.get(p.title) || p.title;
      const target = byTitle.get(orig) || byTitle.get(p.title);
      if (!target) continue;
      if (p.thumbnail && p.thumbnail.source) {
        target._wikiImage = p.thumbnail.source;
      }
      if (p.extract) {
        target._wikiExtract = String(p.extract).trim();
      }
    }
  } catch {
    // optional enrichment failure does not block live OSM results
  }
}

function dedupeByKey(list, getKey) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const k = getKey(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

async function queryDbBusinesses(env, { categories = [], q = "", location = "" } = {}) {
  if (!env || !env.DB) return [];
  try {
    const where = [];
    const binds = [];
    if (categories.length) {
      where.push(`b.category IN (${categories.map(() => "?").join(",")})`);
      binds.push(...categories);
    }
    if (q) {
      const pat = "%" + q.toLowerCase().replace(/[!%_]/g, "!$&") + "%";
      where.push("(LOWER(b.name) LIKE ? ESCAPE '!' OR LOWER(b.description) LIKE ? ESCAPE '!' OR LOWER(b.location) LIKE ? ESCAPE '!')");
      binds.push(pat, pat, pat);
    }
    if (location) {
      const lpat = "%" + location.toLowerCase().replace(/[!%_]/g, "!$&") + "%";
      where.push("LOWER(b.location) LIKE ? ESCAPE '!'");
      binds.push(lpat);
    }
    const sql =
      "SELECT b.* FROM businesses b" +
      (where.length ? " WHERE " + where.join(" AND ") : "") +
      " ORDER BY b.created_at DESC LIMIT 20";
    const r = await env.DB.prepare(sql).bind(...binds).all();
    return r.results || [];
  } catch {
    return [];
  }
}

function parseDbBizImages(b) {
  const imgs = [];
  try {
    const parsed = JSON.parse(b.images || "[]");
    if (Array.isArray(parsed)) {
      for (const x of parsed) if (typeof x === "string" && x) imgs.push(x);
    }
  } catch {}
  if (!imgs.length && b.logo && typeof b.logo === "string") imgs.push(b.logo);
  return imgs;
}

async function withCache(env, cacheKey, refresh, fn) {
  if (!refresh) {
    const hit = await readCache(env, cacheKey);
    if (hit) return hit;
  }
  if (inFlight.has(cacheKey)) {
    return inFlight.get(cacheKey);
  }
  const promise = (async () => {
    const res = await fn();
    if (res && res.ok !== false && Array.isArray(res.items)) {
      await writeCache(env, cacheKey, res);
    }
    return { ...res, cached: false };
  })();
  inFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(cacheKey);
  }
}

function bookingComSearchUrl(name, destination, { checkin = "", checkout = "", guests = "" } = {}) {
  let u = "https://www.booking.com/searchresults.html?ss=" + encodeURIComponent([name, destination].filter(Boolean).join(", "));
  if (checkin) u += "&checkin=" + encodeURIComponent(checkin);
  if (checkout) u += "&checkout=" + encodeURIComponent(checkout);
  if (guests) u += "&group_adults=" + encodeURIComponent(guests);
  return u;
}

function buildPlaceDesc(ext, fallbackParts) {
  if (ext && ext.description) return String(ext.description).trim();
  const bits = fallbackParts.filter(Boolean);
  return bits.join(" · ");
}

// ==================== HOTELS ====================
export async function getLiveHotels(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const checkin = String(params.checkin || "").trim();
  const checkout = String(params.checkout || "").trim();
  const guests = String(params.guests || "").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ q, lat, lng, dloc, singleQueryBox: true });
  const cacheKey = `hotels|${normStr(area.label)}|${normStr(area.keywordQuery)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    const rawOsm = [];
    if (area.keywordQuery) {
      const kwRows = await nominatimSearch(`${area.keywordQuery} hotel`, { viewbox: area.viewbox, bounded: false, limit: 15 });
      rawOsm.push(...kwRows);
      const tagged = await nominatimSearch("[tourism=hotel]", { viewbox: area.viewbox, bounded: true, limit: 25 });
      const nq = normStr(area.keywordQuery);
      rawOsm.push(...tagged.filter((x) => normStr((x.name || "") + " " + (x.display_name || "")).includes(nq)));
    } else {
      const hotels = await nominatimSearch("[tourism=hotel]", { viewbox: area.viewbox, bounded: true, limit: 25 });
      rawOsm.push(...hotels);
      if (hotels.length < 10) {
        const motels = await nominatimSearch("[tourism=motel]", { viewbox: area.viewbox, bounded: true, limit: 10 });
        rawOsm.push(...motels);
      }
    }

    const named = dedupeByKey(
      rawOsm.filter((x) => {
        if (!isNamedRealPoi(x)) return false;
        const cls = String(x.class || x.category || "").toLowerCase();
        const tp = String(x.type || "").toLowerCase();
        return cls === "tourism" || ["hotel", "motel", "resort", "hostel", "guest_house"].includes(tp);
      }),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 20);

    await enrichWithWikipediaImages(named);

    const dbBiz = await queryDbBusinesses(env, { categories: ["Resorts"], q: area.keywordQuery, location: area.explicitLocation });

    const items = [];
    for (const b of dbBiz) {
      items.push({
        id: `db_${b.id}`,
        name: b.name,
        type: b.category || "Resort",
        destination: b.location,
        price: null,
        rating: null,
        reviews: null,
        desc: b.description || "Registered Procinity hospitality property.",
        amenities: [b.phone ? "Phone: " + b.phone : "", b.email ? "Email available" : "", "Procinity Business"].filter(Boolean),
        images: parseDbBizImages(b),
        imageAttribution: "Procinity Registered Business",
        bookingUrl: bookingComSearchUrl(b.name, b.location, { checkin, checkout, guests }),
        isDirect: false,
        verified: true,
        source: "Procinity Business Directory",
      });
    }

    for (const r of named) {
      const ext = r.extratags || {};
      const dest = formatOsmAddress(r) || area.label;
      const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
      const stars = ext.stars ? `${ext.stars}★` : "";
      const amenities = [];
      if (stars) amenities.push(`${ext.stars}-Star Property`);
      if (ext.internet_access) amenities.push("Internet: " + titleCase(ext.internet_access));
      if (ext.swimming_pool === "yes") amenities.push("Swimming Pool");
      if (ext.air_conditioning === "yes") amenities.push("Air Conditioning");
      if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());
      if (ext.opening_hours) amenities.push(String(ext.opening_hours));
      if (!amenities.length) amenities.push(titleCase(r.type || "Hotel"));

      const img = r._wikiImage || cleanHttpUrl(ext.image) || "";
      items.push({
        id: `osm_${r.osm_type}_${r.osm_id}`,
        name: r.name,
        type: titleCase(r.type || "Hotel"),
        destination: dest,
        lat: Number(r.lat),
        lng: Number(r.lon),
        price: null,
        rating: null,
        reviews: null,
        stars: ext.stars ? Number(ext.stars) || null : null,
        desc: r._wikiExtract || buildPlaceDesc(ext, [titleCase(r.type || "Hotel"), dest, ext.phone || ext["contact:phone"]]),
        amenities,
        images: img ? [img] : [],
        imageAttribution: r._wikiImage ? "Wikimedia Commons" : (img ? "OpenStreetMap" : ""),
        bookingUrl: officialSite || bookingComSearchUrl(r.name, dest, { checkin, checkout, guests }),
        osmUrl: osmLink(r),
        isDirect: !!officialSite,
        verified: true,
        source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim · Booking.com Search",
      });
    }

    return {
      ok: true,
      category: "hotels",
      provider: "OpenStreetMap Nominatim + Procinity Business Directory",
      areaLabel: area.label,
      items,
      fetchedAt: Date.now(),
    };
  });

  // Apply dynamic Booking.com date parameters even when served from cache
  const enrichedItems = (data.items || []).map((it) => {
    if (!it.isDirect && String(it.bookingUrl || "").includes("booking.com")) {
      return { ...it, bookingUrl: bookingComSearchUrl(it.name, it.destination, { checkin, checkout, guests }) };
    }
    return it;
  });

  return { ...data, items: enrichedItems };
}

// ==================== RENTALS (ACCOMMODATION & VEHICLES) ====================
export async function getLiveRentals(env, params = {}) {
  const tab = String(params.tab || "A").toUpperCase() === "V" ? "V" : "A";
  const q = String(params.q || "").trim().slice(0, 80);
  const vtype = String(params.vtype || "").trim().slice(0, 60);
  const checkin = String(params.checkin || "").trim();
  const checkout = String(params.checkout || "").trim();
  const guests = String(params.guests || "").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ q, lat, lng, dloc, singleQueryBox: true });
  const cacheKey = `rentals_${tab}|${normStr(area.label)}|${normStr(area.keywordQuery)}|${normStr(vtype)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    if (tab === "V") {
      // Expand search box slightly for car rentals so airport hubs (e.g., Entebbe near Kampala) appear cleanly
      const vb = area.viewbox ? [area.viewbox[0] - 0.12, area.viewbox[1] + 0.12, area.viewbox[2] + 0.12, area.viewbox[3] - 0.12] : null;
      const raw = await nominatimSearch("[amenity=car_rental]", { viewbox: vb, bounded: true, limit: 25 });
      if (area.keywordQuery) {
        const kw = await nominatimSearch(`${area.keywordQuery} car rental`, { viewbox: vb, bounded: false, limit: 10 });
        raw.push(...kw);
      }

      const named = dedupeByKey(
        raw.filter((x) => isNamedRealPoi(x) && (x.type === "car_rental" || x.category === "amenity" || /car|rent|auto|cab|fleet/i.test(x.name || ""))),
        (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
      );

      const vtNorm = normStr(vtype);
      const kwNorm = normStr(area.keywordQuery);

      const filtered = named.filter((r) => {
        const ext = r.extratags || {};
        const hay = normStr([r.name, r.display_name, ext.description, ext.brand, ext.operator].filter(Boolean).join(" "));
        if (kwNorm && !hay.includes(kwNorm)) return false;
        if (vtNorm && !hay.includes(vtNorm)) return false;
        return true;
      }).slice(0, 20);

      await enrichWithWikipediaImages(filtered);

      const items = filtered.map((r) => {
        const ext = r.extratags || {};
        const loc = formatOsmAddress(r) || area.label;
        const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
        const specs = [
          ext.brand ? "Brand: " + ext.brand : "Car Rental Agency",
          ext.opening_hours ? String(ext.opening_hours) : "",
          ext.phone || ext["contact:phone"] ? "Phone: " + String(ext.phone || ext["contact:phone"]).trim() : "",
        ].filter(Boolean);
        const img = r._wikiImage || cleanHttpUrl(ext.image) || "";
        return {
          id: `veh_osm_${r.osm_type}_${r.osm_id}`,
          name: r.name,
          category: "Car Rental Agency",
          location: loc,
          lat: Number(r.lat),
          lng: Number(r.lon),
          price: null,
          rentalTerms: ext.opening_hours ? `Hours: ${ext.opening_hours}` : "Live provider pricing via agency link",
          desc: r._wikiExtract || buildPlaceDesc(ext, ["Verified OpenStreetMap car rental location", loc, ext.phone || ext["contact:phone"]]),
          specs,
          images: img ? [img] : [],
          imageAttribution: r._wikiImage ? "Wikimedia Commons" : "",
          bookingUrl: officialSite || osmLink(r),
          isDirect: !!officialSite,
          verified: true,
          source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
        };
      });

      return {
        ok: true,
        category: "rentals",
        tab: "V",
        provider: "OpenStreetMap Nominatim",
        areaLabel: area.label,
        items,
        fetchedAt: Date.now(),
      };
    }

    // Accommodation rentals: Apartments & Guest Houses
    const raw = [];
    const apts = await nominatimSearch("[tourism=apartment]", { viewbox: area.viewbox, bounded: true, limit: 15 });
    raw.push(...apts);
    const ghs = await nominatimSearch("[tourism=guest_house]", { viewbox: area.viewbox, bounded: true, limit: 15 });
    raw.push(...ghs);

    if (area.keywordQuery) {
      const kw = await nominatimSearch(`${area.keywordQuery} apartment`, { viewbox: area.viewbox, bounded: false, limit: 10 });
      raw.push(...kw);
    }

    const kwNorm = normStr(area.keywordQuery);
    const named = dedupeByKey(
      raw.filter((x) => {
        if (!isNamedRealPoi(x)) return false;
        if (kwNorm) {
          const hay = normStr((x.name || "") + " " + (x.display_name || ""));
          if (!hay.includes(kwNorm)) return false;
        }
        return true;
      }),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 20);

    await enrichWithWikipediaImages(named);

    const items = named.map((r) => {
      const ext = r.extratags || {};
      const dest = formatOsmAddress(r) || area.label;
      const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
      const tLabel = r.type === "guest_house" ? "Guest House" : r.type === "hostel" ? "Hostel" : "Apartment";
      const amenities = [tLabel];
      if (ext.internet_access) amenities.push("Internet: " + titleCase(ext.internet_access));
      if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());
      if (ext.opening_hours) amenities.push(String(ext.opening_hours));
      const img = r._wikiImage || cleanHttpUrl(ext.image) || "";
      return {
        id: `osm_${r.osm_type}_${r.osm_id}`,
        name: r.name,
        type: tLabel,
        destination: dest,
        lat: Number(r.lat),
        lng: Number(r.lon),
        price: null,
        rating: null,
        reviews: null,
        desc: r._wikiExtract || buildPlaceDesc(ext, [tLabel, dest, ext.phone || ext["contact:phone"]]),
        amenities,
        images: img ? [img] : [],
        imageAttribution: r._wikiImage ? "Wikimedia Commons" : "",
        bookingUrl: officialSite || bookingComSearchUrl(r.name, dest, { checkin, checkout, guests }),
        osmUrl: osmLink(r),
        isDirect: !!officialSite,
        verified: true,
        source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim · Booking.com Search",
      };
    });

    return {
      ok: true,
      category: "rentals",
      tab: "A",
      provider: "OpenStreetMap Nominatim",
      areaLabel: area.label,
      items,
      fetchedAt: Date.now(),
    };
  });

  if (tab === "A") {
    const items = (data.items || []).map((it) => {
      if (!it.isDirect && String(it.bookingUrl || "").includes("booking.com")) {
        return { ...it, bookingUrl: bookingComSearchUrl(it.name, it.destination, { checkin, checkout, guests }) };
      }
      return it;
    });
    return { ...data, items };
  }
  return data;
}

// ==================== RESTAURANTS ====================
const REST_CATEGORY_MAP = {
  All: ["[amenity=restaurant]", "[amenity=cafe]"],
  "African & Local": ["[amenity=restaurant]"],
  "Continental & Grill": ["[amenity=restaurant]"],
  "Asian & Sushi": ["[amenity=restaurant]"],
  "Fine Dining": ["[amenity=restaurant]"],
  "Cafes & Casual": ["[amenity=cafe]", "[amenity=fast_food]"],
};

function matchesRestaurantCategory(item, cat) {
  if (!cat || cat === "All") return true;
  const hay = normStr([
    item.name,
    item.cuisine,
    item.type,
    item.desc,
  ].filter(Boolean).join(" "));
  if (cat === "Cafes & Casual") {
    return item._osmType === "cafe" || item._osmType === "fast_food" || /\b(cafe|coffee|bakery|bistro|roast|latte|tea|casual|burger|pizza)\b/.test(hay);
  }
  if (cat === "Asian & Sushi") {
    return /\b(asian|sushi|japanese|chinese|indian|thai|korean|ramen|izakaya|noodle|wok|biryani|tandoor|curry)\b/.test(hay);
  }
  if (cat === "African & Local") {
    return /\b(african|ugandan|ethiopian|kenyan|rwandan|local|luwombo|nyama|choma|tilapia|matooke|rolex|swahili|regional)\b/.test(hay);
  }
  if (cat === "Continental & Grill") {
    return /\b(steak|grill|bbq|continental|italian|french|mediterranean|burger|european|american|brasserie)\b/.test(hay);
  }
  if (cat === "Fine Dining") {
    return /\b(fine|bistro|lounge|wine|gourmet|chateau|terrace|steakhouse|tasting)\b/.test(hay);
  }
  return true;
}

export async function getLiveRestaurants(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const location = String(params.location || "").trim().slice(0, 80);
  const category = String(params.category || "All").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ location, q, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `restaurants|${normStr(area.label)}|${normStr(q)}|${normStr(category)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  return await withCache(env, cacheKey, refresh, async () => {
    const rawOsm = [];
    if (q) {
      const kwRows = await nominatimSearch(`${q} restaurant`, { viewbox: area.viewbox, bounded: false, limit: 15 });
      rawOsm.push(...kwRows);
      const tagged = await nominatimSearch("[amenity=restaurant]", { viewbox: area.viewbox, bounded: true, limit: 25 });
      const nq = normStr(q);
      rawOsm.push(...tagged.filter((x) => {
        const ext = x.extratags || {};
        return normStr([x.name, ext.cuisine, x.display_name].filter(Boolean).join(" ")).includes(nq);
      }));
    } else {
      const tags = REST_CATEGORY_MAP[category] || ["[amenity=restaurant]"];
      for (const tag of tags) {
        const rows = await nominatimSearch(tag, { viewbox: area.viewbox, bounded: true, limit: 25 });
        rawOsm.push(...rows);
      }
    }

    const menuMeta = listRestaurantMenusMeta();
    const menuByNorm = menuMeta.map((m) => ({
      ...m,
      norm: normStr(m.name).replace(/\b(restaurant|bar|bistro|izakaya|coffee)\b/g, "").trim(),
    }));

    const named = dedupeByKey(
      rawOsm.filter((x) => {
        if (!isNamedRealPoi(x)) return false;
        const tp = String(x.type || "").toLowerCase();
        const cls = String(x.class || x.category || "").toLowerCase();
        return cls === "amenity" || ["restaurant", "cafe", "fast_food", "food_court", "pub"].includes(tp);
      }),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 30);

    await enrichWithWikipediaImages(named);

    const dbBiz = await queryDbBusinesses(env, { categories: ["Restaurants"], q, location: area.explicitLocation });

    const items = [];
    for (const b of dbBiz) {
      const normB = normStr(b.name);
      const matchedMenu = menuByNorm.find((m) => normB && (normB.includes(m.norm) || m.norm.includes(normB)));
      const item = {
        id: `db_${b.id}`,
        menuId: matchedMenu ? matchedMenu.id : null,
        name: b.name,
        cuisine: b.category || "Restaurant",
        category: b.category || "Restaurants",
        destination: b.location,
        hours: "",
        price: null,
        priceTier: "",
        rating: null,
        reviews: null,
        icon: "🍽️",
        desc: b.description || "Registered Procinity restaurant.",
        dishes: [],
        images: parseDbBizImages(b),
        imageAttribution: "Procinity Business Directory",
        bookingUrl: "",
        verified: true,
        source: "Procinity Business Directory",
      };
      if (matchesRestaurantCategory(item, category)) items.push(item);
    }

    for (const r of named) {
      const ext = r.extratags || {};
      const dest = formatOsmAddress(r) || area.label;
      const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
      const cuisineStr = ext.cuisine ? titleCase(ext.cuisine) : (r.type === "cafe" ? "Cafe & Coffee" : "Restaurant");
      const normName = normStr(r.name);
      const matchedMenu = menuByNorm.find((m) => m.norm && normName && (normName.includes(m.norm) || m.norm.includes(normName)));
      const img = r._wikiImage || cleanHttpUrl(ext.image) || "";
      const dishes = ext.cuisine ? String(ext.cuisine).split(/[;,]+/).map((s) => titleCase(s.trim())).filter(Boolean) : [];
      const item = {
        id: matchedMenu ? matchedMenu.id : `osm_${r.osm_type}_${r.osm_id}`,
        menuId: matchedMenu ? matchedMenu.id : null,
        _osmType: r.type,
        name: r.name,
        cuisine: cuisineStr,
        category: cuisineStr,
        destination: dest,
        lat: Number(r.lat),
        lng: Number(r.lon),
        hours: ext.opening_hours ? String(ext.opening_hours) : "",
        price: null,
        priceTier: "",
        rating: null,
        reviews: null,
        icon: r.type === "cafe" ? "☕" : "🍽️",
        desc: r._wikiExtract || buildPlaceDesc(ext, [cuisineStr, dest, ext.phone || ext["contact:phone"]]),
        dishes,
        images: img ? [img] : [],
        imageAttribution: r._wikiImage ? "Wikimedia Commons" : "",
        bookingUrl: officialSite || (matchedMenu && matchedMenu.menuUrl) || osmLink(r),
        verified: true,
        source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
      };
      if (matchesRestaurantCategory(item, category)) {
        items.push(item);
      }
    }

    return {
      ok: true,
      category: "restaurants",
      provider: "OpenStreetMap Nominatim + Procinity Menus & Businesses",
      areaLabel: area.label,
      items: items.slice(0, 24),
      fetchedAt: Date.now(),
    };
  });
}

// ==================== TRIPS ====================
async function fetchWikivoyageGuides(query) {
  const url =
    "https://en.wikivoyage.org/w/api.php?action=query&generator=search&gsrsearch=" +
    encodeURIComponent(query) +
    "&gsrlimit=12&prop=extracts|pageimages|info&inprop=url&pithumbsize=800&exintro=1&explaintext=1&exsentences=3&format=json";
  const data = await fetchJson(url, {}, 5500).catch(() => null);
  const pages = (data && data.query && data.query.pages) || {};
  return Object.values(pages)
    .filter((p) => p && p.title && !/^(talk:|category:|file:|template:|user:)/i.test(p.title))
    .sort((a, b) => (a.index || 0) - (b.index || 0));
}

export async function getLiveTrips(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const refresh = params.refresh === true || params.refresh === "1";

  const targetQuery = q || dloc || "Uganda";
  const area = await resolveArea({ location: targetQuery, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `trips|${normStr(targetQuery)}|${normStr(area.label)}`;

  return await withCache(env, cacheKey, refresh, async () => {
    const [wvPages, osmAttractions] = await Promise.all([
      fetchWikivoyageGuides(targetQuery),
      nominatimSearch("[tourism=attraction]", { viewbox: area.viewbox, bounded: true, limit: 15 }).catch(() => []),
    ]);

    const items = [];

    for (const p of wvPages) {
      const thumb = p.thumbnail && p.thumbnail.source ? p.thumbnail.source : "";
      const extract = String(p.extract || "").trim();
      items.push({
        id: `wv_${p.pageid}`,
        name: p.title,
        location: area.label && !normStr(p.title).includes(normStr(area.label.split(",")[0])) ? `${p.title} · ${area.label}` : p.title,
        country: area.label,
        duration: "Destination Guide",
        price: null,
        desc: extract || `Live Wikivoyage travel destination guide for ${p.title}.`,
        highlights: ["Wikivoyage Travel Guide", "Attractions & Routes"],
        images: thumb ? [thumb] : [],
        bookingUrl: p.fullurl || `https://en.wikivoyage.org/wiki/${encodeURIComponent(p.title.replace(/\s+/g, "_"))}`,
        verified: true,
        source: "Wikivoyage Travel API",
      });
    }

    const namedAttr = dedupeByKey(
      (osmAttractions || []).filter((x) => isNamedRealPoi(x) && (x.category === "tourism" || ["attraction", "museum", "viewpoint", "zoo", "theme_park"].includes(x.type))),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 12);

    await enrichWithWikipediaImages(namedAttr);

    for (const r of namedAttr) {
      const ext = r.extratags || {};
      const dest = formatOsmAddress(r) || area.label;
      const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
      const img = r._wikiImage || cleanHttpUrl(ext.image) || "";
      items.push({
        id: `trip_osm_${r.osm_type}_${r.osm_id}`,
        name: r.name,
        location: dest,
        country: area.label,
        duration: titleCase(r.type || "Attraction"),
        price: null,
        desc: r._wikiExtract || buildPlaceDesc(ext, [titleCase(r.type || "Attraction"), dest]),
        highlights: [titleCase(r.type || "Attraction"), ext.opening_hours || "OpenStreetMap Verified"].filter(Boolean),
        images: img ? [img] : [],
        bookingUrl: officialSite || osmLink(r),
        verified: true,
        source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
      });
    }

    return {
      ok: true,
      category: "trips",
      provider: "Wikivoyage Travel API + OpenStreetMap Nominatim",
      areaLabel: area.label,
      items: items.slice(0, 24),
      fetchedAt: Date.now(),
    };
  });
}

// ==================== SERVICES ====================
const SRV_CATEGORY_TAGS = {
  "Tattoos & Piercing": ["[shop=tattoo]"],
  "Pest Control": ["pest control"],
  "Plumbing & Electrical": ["[craft=plumber]", "[craft=electrician]"],
  "Cleaning & Laundry": ["[shop=laundry]", "[shop=dry_cleaning]"],
  "Locksmiths & Keys": ["[craft=locksmith]", "locksmith"],
  "Auto Repair & Towing": ["[shop=car_repair]"],
  "Phone & Laptop Repair": ["[shop=electronics_repair]", "[shop=mobile_phone]"],
  "CCTV & Solar": ["solar", "cctv"],
  "Moving & Junk Removal": ["moving", "logistics"],
  "Appliance & AC Repair": ["[craft=hvac]", "appliance repair"],
  "Painting & Pool Care": ["[craft=painter]"],
  "Landscaping & Tree Care": ["[craft=gardener]", "landscaping"],
  "Septic & Drain": ["septic", "drain"],
  "Pet Care & Vet": ["[amenity=veterinary]", "[shop=pet]"],
  "Tailoring & Shoe Repair": ["[craft=tailor]", "[shop=tailor]", "[craft=shoemaker]"],
  "Private Chefs & Catering": ["catering"],
  "Bakers & Florists": ["[shop=bakery]", "[shop=florist]"],
  "Massage & Spa": ["[leisure=spa]", "[shop=massage]"],
  "Beauty, Hair & Barber": ["[shop=hairdresser]", "[shop=beauty]"],
  "Physio & Home Nurse": ["[amenity=clinic]", "physiotherapy"],
  "Dental & Home Lab": ["[amenity=dentist]"],
  "Childcare & Elder Care": ["[amenity=kindergarten]", "childcare"],
  "Photography & Video": ["[craft=photographer]", "photography"],
  "DJs, Sound & Decor": ["sound", "events"],
  "Bodyguards & Security": ["security"],
  "Personal Training": ["[leisure=fitness_centre]"],
  "Tutoring & Music": ["[shop=music]", "tutoring"],
  "Driving Schools": ["[amenity=driving_school]"],
  "Courier & Delivery": ["courier"],
  "Mobile Notary & Legal": ["[office=lawyer]", "[office=notary]"],
};

const ALL_SERVICE_TAGS = [
  "[shop=car_repair]",
  "[shop=hairdresser]",
  "[craft=electrician]",
  "[amenity=veterinary]",
  "[shop=laundry]",
];

export async function getLiveServices(env, params = {}) {
  const q = String(params.q || "").trim().slice(0, 80);
  const location = String(params.location || "").trim().slice(0, 80);
  const category = String(params.category || "All").trim();
  const minRatingRaw = String(params.minRating || "Any rating").trim();
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const refresh = params.refresh === true || params.refresh === "1";

  const area = await resolveArea({ location, q, lat, lng, dloc, singleQueryBox: false });
  const cacheKey = `services|${normStr(area.label)}|${normStr(q)}|${normStr(category)}|${Math.round(area.lat * 100)}|${Math.round(area.lng * 100)}`;

  const data = await withCache(env, cacheKey, refresh, async () => {
    const rawOsm = [];
    if (q) {
      const textRows = await nominatimSearch(`${q} ${area.label.split(",")[0]}`, { viewbox: area.viewbox, bounded: false, limit: 18 });
      rawOsm.push(...textRows);
      // Also search exact tag if category selected or keyword matches common trade
      const kwLow = normStr(q);
      const extraTag =
        /tattoo/.test(kwLow) ? "[shop=tattoo]" :
        /plumb/.test(kwLow) ? "[craft=plumber]" :
        /electr/.test(kwLow) ? "[craft=electrician]" :
        /lock/.test(kwLow) ? "[craft=locksmith]" :
        /auto|car|mechanic|garage/.test(kwLow) ? "[shop=car_repair]" :
        /hair|barber|salon|beauty/.test(kwLow) ? "[shop=hairdresser]" :
        /vet|pet/.test(kwLow) ? "[amenity=veterinary]" :
        /dent/.test(kwLow) ? "[amenity=dentist]" :
        /laundry|clean/.test(kwLow) ? "[shop=laundry]" : "";
      if (extraTag) {
        const tagRows = await nominatimSearch(extraTag, { viewbox: area.viewbox, bounded: true, limit: 15 });
        rawOsm.push(...tagRows);
      }
    } else if (category && category !== "All" && SRV_CATEGORY_TAGS[category]) {
      for (const spec of SRV_CATEGORY_TAGS[category]) {
        const query = spec.startsWith("[") ? spec : `${spec} ${area.label.split(",")[0]}`;
        const rows = await nominatimSearch(query, { viewbox: area.viewbox, bounded: spec.startsWith("["), limit: 15 });
        rawOsm.push(...rows);
      }
    } else {
      for (const tag of ALL_SERVICE_TAGS) {
        const rows = await nominatimSearch(tag, { viewbox: area.viewbox, bounded: true, limit: 8 });
        rawOsm.push(...rows);
      }
    }

    const named = dedupeByKey(
      rawOsm.filter((x) => isNamedRealPoi(x)),
      (x) => `${x.osm_type}:${x.osm_id}|${normStr(x.name)}`
    ).slice(0, 28);

    await enrichWithWikipediaImages(named);

    const dbBiz = await queryDbBusinesses(env, { categories: ["Services"], q, location: area.explicitLocation });
    const items = [];

    for (const b of dbBiz) {
      items.push({
        id: `srv_db_${b.id}`,
        name: b.name,
        provider: b.name,
        type: b.category || "Service",
        category: category !== "All" ? category : (b.category || "Services"),
        destination: b.location,
        price: null,
        rating: null,
        reviews: null,
        icon: "🛠️",
        desc: b.description || "Registered Procinity service provider.",
        amenities: [b.phone ? "Phone: " + b.phone : "", b.email ? "Email available" : "", "Procinity Business"].filter(Boolean),
        images: parseDbBizImages(b),
        imageAttribution: "Procinity Business Directory",
        bookingUrl: "",
        verified: true,
        source: "Procinity Business Directory",
      });
    }

    for (const r of named) {
      const ext = r.extratags || {};
      const dest = formatOsmAddress(r) || area.label;
      const officialSite = cleanHttpUrl(ext.website || ext["contact:website"] || ext.url);
      const tpLabel = titleCase(r.type || r.category || "Local Service");
      const amenities = [tpLabel];
      if (ext.opening_hours) amenities.push(String(ext.opening_hours));
      if (ext.phone || ext["contact:phone"]) amenities.push("Phone: " + String(ext.phone || ext["contact:phone"]).trim());
      const img = r._wikiImage || cleanHttpUrl(ext.image) || "";

      items.push({
        id: `srv_osm_${r.osm_type}_${r.osm_id}`,
        name: r.name,
        provider: ext.operator || ext.brand || r.name,
        type: tpLabel,
        category: category !== "All" ? category : tpLabel,
        destination: dest,
        lat: Number(r.lat),
        lng: Number(r.lon),
        price: null,
        rating: null,
        reviews: null,
        icon: "🛠️",
        desc: r._wikiExtract || buildPlaceDesc(ext, [tpLabel, dest, ext.phone || ext["contact:phone"]]),
        amenities,
        images: img ? [img] : [],
        imageAttribution: r._wikiImage ? "Wikimedia Commons" : "",
        bookingUrl: officialSite || osmLink(r),
        isDirect: !!officialSite,
        verified: true,
        source: officialSite ? `OpenStreetMap · ${new URL(officialSite).hostname.replace(/^www\./, "")}` : "OpenStreetMap Nominatim",
      });
    }

    return {
      ok: true,
      category: "services",
      provider: "OpenStreetMap Nominatim + Procinity Business Directory",
      areaLabel: area.label,
      items,
      fetchedAt: Date.now(),
    };
  });

  // Honest handling when a consumer star-rating threshold is requested but upstream OSM has no ratings
  if (minRatingRaw && minRatingRaw !== "Any rating") {
    const rated = (data.items || []).filter((it) => typeof it.rating === "number" && it.rating > 0);
    return {
      ...data,
      items: rated,
      ratingNotice: rated.length
        ? ""
        : "OpenStreetMap directory listings do not include verified consumer star ratings. Choose 'Any rating' to view all live local service providers.",
    };
  }

  return data;
}

// ==================== FLIGHTS (AMADEUS FLIGHT OFFERS API WHEN CONFIGURED) ====================
function extractIata(val) {
  const s = String(val || "").trim().toUpperCase();
  const paren = s.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  if (/^[A-Z]{3}$/.test(s)) return s;
  return "";
}

async function getAmadeusToken(env) {
  const baseUrl = String(env.AMADEUS_BASE_URL || "https://test.api.amadeus.com").replace(/\/+$/, "");
  if (amadeusTokenCache.token && amadeusTokenCache.baseUrl === baseUrl && Date.now() < amadeusTokenCache.expiresAt - 15000) {
    return { token: amadeusTokenCache.token, baseUrl };
  }
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.AMADEUS_CLIENT_ID,
    client_secret: env.AMADEUS_CLIENT_SECRET,
  });
  const res = await fetch(`${baseUrl}/v1/security/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`Amadeus auth failed (HTTP ${res.status})`);
  }
  const tok = await res.json();
  amadeusTokenCache = {
    token: tok.access_token,
    expiresAt: Date.now() + Number(tok.expires_in || 1700) * 1000,
    baseUrl,
  };
  return { token: amadeusTokenCache.token, baseUrl };
}

export async function getLiveFlights(env, params = {}) {
  const from = String(params.from || "").trim();
  const to = String(params.to || "").trim();
  const depart = String(params.depart || "").trim();
  const ret = String(params.ret || "").trim();
  const travelers = Math.min(Math.max(parseInt(params.travelers || "1", 10) || 1, 1), 9);
  const cabin = String(params.cabin || "ECONOMY").trim().toUpperCase().replace(/\s+/g, "_");
  const refresh = params.refresh === true || params.refresh === "1";

  const hasCreds = Boolean(env && env.AMADEUS_CLIENT_ID && env.AMADEUS_CLIENT_SECRET);
  if (!hasCreds) {
    return {
      ok: false,
      configured: false,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      requiredEnv: ["AMADEUS_CLIENT_ID", "AMADEUS_CLIENT_SECRET"],
      error: "Live airline schedules and ticket fares require server-side Amadeus Flight Offers API credentials (AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET).",
      flights: [],
      fetchedAt: Date.now(),
    };
  }

  const originCode = extractIata(from) || "EBB";
  const destCode = extractIata(to);
  if (!destCode) {
    return {
      ok: true,
      configured: true,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      flights: [],
      message: "Enter a destination city or 3-letter IATA airport code (e.g., Nairobi (NBO)) and depart date to search live flights.",
      fetchedAt: Date.now(),
    };
  }

  const depDate = /^\d{4}-\d{2}-\d{2}$/.test(depart)
    ? depart
    : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const cacheKey = `flights|${originCode}|${destCode}|${depDate}|${ret}|${travelers}|${cabin}`;
  return await withCache(env, cacheKey, refresh, async () => {
    const { token, baseUrl } = await getAmadeusToken(env);
    const qs = new URLSearchParams({
      originLocationCode: originCode,
      destinationLocationCode: destCode,
      departureDate: depDate,
      adults: String(travelers),
      max: "10",
    });
    if (ret && /^\d{4}-\d{2}-\d{2}$/.test(ret)) qs.set("returnDate", ret);
    if (["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"].includes(cabin)) qs.set("travelClass", cabin);

    const data = await fetchJson(`${baseUrl}/v2/shopping/flight-offers?${qs.toString()}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const carriers = (data && data.dictionaries && data.dictionaries.carriers) || {};
    const offers = Array.isArray(data && data.data) ? data.data : [];

    const flights = offers.map((offer) => {
      const it0 = offer.itineraries && offer.itineraries[0];
      const segs = (it0 && it0.segments) || [];
      const firstSeg = segs[0] || {};
      const lastSeg = segs[segs.length - 1] || firstSeg;
      const carrierCode = firstSeg.carrierCode || "";
      const stops = Math.max(segs.length - 1, 0);
      const dur = String((it0 && it0.duration) || "").replace(/^PT/, "").toLowerCase();
      return {
        id: `fl_${offer.id}`,
        fromCode: (firstSeg.departure && firstSeg.departure.iataCode) || originCode,
        toCode: (lastSeg.arrival && lastSeg.arrival.iataCode) || destCode,
        departAt: (firstSeg.departure && firstSeg.departure.at) || "",
        arriveAt: (lastSeg.arrival && lastSeg.arrival.at) || "",
        duration: dur,
        stops: stops === 0 ? "Direct" : `${stops} ${stops === 1 ? "stop" : "stops"}`,
        airline: carriers[carrierCode] || carrierCode || "Carrier",
        priceTotal: offer.price && offer.price.grandTotal ? Number(offer.price.grandTotal) : null,
        currency: (offer.price && offer.price.currency) || "USD",
        url: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${destCode} from ${originCode} on ${depDate}`)}`,
      };
    });

    return {
      ok: true,
      configured: true,
      category: "flights",
      provider: "Amadeus Flight Offers API",
      flights,
      items: flights,
      fetchedAt: Date.now(),
    };
  });
}
