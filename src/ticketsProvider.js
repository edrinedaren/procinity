const TICKET_UA = "ProcinityBookings/1.0 (+https://procinity.app)";
const PROVIDER_FRESH_TTL_MS = 20 * 60 * 1000; // 20 minutes
const PROVIDER_STALE_MAX_MS = 24 * 60 * 60 * 1000; // 24 hours fallback window

const provMemCache = new Map();
const provInFlight = new Map();
let ticketsCacheTableReady = false;

const CITY_PRESETS = {
  uganda: { slug: "kampala", country: "Uganda", lat: 0.3136, lng: 32.5811, label: "Kampala, Uganda", isUg: true, meetupLoc: "ug--Kampala" },
  kampala: { slug: "kampala", country: "Uganda", lat: 0.3136, lng: 32.5811, label: "Kampala, Uganda", isUg: true, meetupLoc: "ug--Kampala" },
  entebbe: { slug: "kampala", country: "Uganda", lat: 0.0512, lng: 32.4637, label: "Entebbe, Uganda", isUg: true, meetupLoc: "ug--Kampala" },
  jinja: { slug: "jinja", country: "Uganda", lat: 0.4244, lng: 33.2041, label: "Jinja, Uganda", isUg: true, meetupLoc: "ug--Kampala" },
  mbarara: { slug: "kampala", country: "Uganda", lat: -0.6072, lng: 30.6545, label: "Mbarara, Uganda", isUg: true },
  gulu: { slug: "kampala", country: "Uganda", lat: 2.7724, lng: 32.2881, label: "Gulu, Uganda", isUg: true },
  mbale: { slug: "kampala", country: "Uganda", lat: 1.0784, lng: 34.1750, label: "Mbale, Uganda", isUg: true },
  "fort portal": { slug: "kampala", country: "Uganda", lat: 0.6710, lng: 30.2750, label: "Fort Portal, Uganda", isUg: true },
  kenya: { slug: "nairobi", country: "Kenya", lat: -1.2864, lng: 36.8172, label: "Nairobi, Kenya", isUg: false, meetupLoc: "ke--Nairobi" },
  nairobi: { slug: "nairobi", country: "Kenya", lat: -1.2864, lng: 36.8172, label: "Nairobi, Kenya", isUg: false, meetupLoc: "ke--Nairobi" },
  mombasa: { slug: "mombasa", country: "Kenya", lat: -4.0435, lng: 39.6682, label: "Mombasa, Kenya", isUg: false },
  rwanda: { slug: "kigali", country: "Rwanda", lat: -1.9441, lng: 30.0619, label: "Kigali, Rwanda", isUg: false, meetupLoc: "rw--Kigali" },
  kigali: { slug: "kigali", country: "Rwanda", lat: -1.9441, lng: 30.0619, label: "Kigali, Rwanda", isUg: false, meetupLoc: "rw--Kigali" },
  tanzania: { slug: "dar-es-salaam", country: "Tanzania", lat: -6.7924, lng: 39.2083, label: "Dar es Salaam, Tanzania", isUg: false },
  "dar es salaam": { slug: "dar-es-salaam", country: "Tanzania", lat: -6.7924, lng: 39.2083, label: "Dar es Salaam, Tanzania", isUg: false },
  "united kingdom": { slug: "london", country: "United Kingdom", lat: 51.5074, lng: -0.1278, label: "London, United Kingdom", isUg: false, skiddleCity: "London", meetupLoc: "gb--London" },
  uk: { slug: "london", country: "United Kingdom", lat: 51.5074, lng: -0.1278, label: "London, United Kingdom", isUg: false, skiddleCity: "London", meetupLoc: "gb--London" },
  london: { slug: "london", country: "United Kingdom", lat: 51.5074, lng: -0.1278, label: "London, United Kingdom", isUg: false, skiddleCity: "London", meetupLoc: "gb--London" },
  manchester: { slug: "manchester", country: "United Kingdom", lat: 53.4808, lng: -2.2426, label: "Manchester, United Kingdom", isUg: false, skiddleCity: "Manchester" },
  birmingham: { slug: "birmingham", country: "United Kingdom", lat: 52.4862, lng: -1.8904, label: "Birmingham, United Kingdom", isUg: false, skiddleCity: "Birmingham" },
  edinburgh: { slug: "edinburgh", country: "United Kingdom", lat: 55.9533, lng: -3.1883, label: "Edinburgh, United Kingdom", isUg: false, skiddleCity: "Edinburgh" },
  dubai: { slug: "dubai", country: "United Arab Emirates", lat: 25.2048, lng: 55.2708, label: "Dubai, United Arab Emirates", isUg: false },
  uae: { slug: "dubai", country: "United Arab Emirates", lat: 25.2048, lng: 55.2708, label: "Dubai, United Arab Emirates", isUg: false },
  "new york": { slug: "new-york", country: "United States", lat: 40.7128, lng: -74.006, label: "New York, United States", isUg: false, meetupLoc: "us--ny--New_York" },
  nyc: { slug: "new-york", country: "United States", lat: 40.7128, lng: -74.006, label: "New York, United States", isUg: false, meetupLoc: "us--ny--New_York" },
  usa: { slug: "new-york", country: "United States", lat: 40.7128, lng: -74.006, label: "New York, United States", isUg: false },
  "united states": { slug: "new-york", country: "United States", lat: 40.7128, lng: -74.006, label: "New York, United States", isUg: false },
  "los angeles": { slug: "los-angeles", country: "United States", lat: 34.0522, lng: -118.2437, label: "Los Angeles, United States", isUg: false, meetupLoc: "us--ca--Los_Angeles" },
  "san francisco": { slug: "san-francisco", country: "United States", lat: 37.7749, lng: -122.4194, label: "San Francisco, United States", isUg: false, meetupLoc: "us--ca--San_Francisco" },
  chicago: { slug: "chicago", country: "United States", lat: 41.8781, lng: -87.6298, label: "Chicago, United States", isUg: false },
  miami: { slug: "miami", country: "United States", lat: 25.7617, lng: -80.1918, label: "Miami, United States", isUg: false },
  austin: { slug: "austin", country: "United States", lat: 30.2672, lng: -97.7431, label: "Austin, United States", isUg: false },
  toronto: { slug: "toronto", country: "Canada", lat: 43.6532, lng: -79.3832, label: "Toronto, Canada", isUg: false, meetupLoc: "ca--on--Toronto" },
  canada: { slug: "toronto", country: "Canada", lat: 43.6532, lng: -79.3832, label: "Toronto, Canada", isUg: false },
  vancouver: { slug: "vancouver", country: "Canada", lat: 49.2827, lng: -123.1207, label: "Vancouver, Canada", isUg: false },
  paris: { slug: "paris", country: "France", lat: 48.8566, lng: 2.3522, label: "Paris, France", isUg: false, meetupLoc: "fr--Paris" },
  france: { slug: "paris", country: "France", lat: 48.8566, lng: 2.3522, label: "Paris, France", isUg: false },
  berlin: { slug: "berlin", country: "Germany", lat: 52.5200, lng: 13.4050, label: "Berlin, Germany", isUg: false, meetupLoc: "de--Berlin" },
  germany: { slug: "berlin", country: "Germany", lat: 52.5200, lng: 13.4050, label: "Berlin, Germany", isUg: false },
  madrid: { slug: "madrid", country: "Spain", lat: 40.4168, lng: -3.7038, label: "Madrid, Spain", isUg: false },
  barcelona: { slug: "barcelona", country: "Spain", lat: 41.3874, lng: 2.1686, label: "Barcelona, Spain", isUg: false },
  spain: { slug: "madrid", country: "Spain", lat: 40.4168, lng: -3.7038, label: "Madrid, Spain", isUg: false },
  rome: { slug: "rome", country: "Italy", lat: 41.9028, lng: 12.4964, label: "Rome, Italy", isUg: false },
  italy: { slug: "rome", country: "Italy", lat: 41.9028, lng: 12.4964, label: "Rome, Italy", isUg: false },
  amsterdam: { slug: "amsterdam", country: "Netherlands", lat: 52.3676, lng: 4.9041, label: "Amsterdam, Netherlands", isUg: false },
  lisbon: { slug: "lisbon", country: "Portugal", lat: 38.7223, lng: -9.1393, label: "Lisbon, Portugal", isUg: false },
  dublin: { slug: "dublin", country: "Ireland", lat: 53.3498, lng: -6.2603, label: "Dublin, Ireland", isUg: false },
  tokyo: { slug: "tokyo", country: "Japan", lat: 35.6762, lng: 139.6503, label: "Tokyo, Japan", isUg: false, meetupLoc: "jp--Tokyo" },
  japan: { slug: "tokyo", country: "Japan", lat: 35.6762, lng: 139.6503, label: "Tokyo, Japan", isUg: false },
  singapore: { slug: "singapore", country: "Singapore", lat: 1.3521, lng: 103.8198, label: "Singapore", isUg: false, meetupLoc: "sg--Singapore" },
  bangkok: { slug: "bangkok", country: "Thailand", lat: 13.7563, lng: 100.5018, label: "Bangkok, Thailand", isUg: false },
  seoul: { slug: "seoul", country: "South Korea", lat: 37.5665, lng: 126.9780, label: "Seoul, South Korea", isUg: false },
  mumbai: { slug: "mumbai", country: "India", lat: 19.0760, lng: 72.8777, label: "Mumbai, India", isUg: false },
  bangalore: { slug: "bangalore", country: "India", lat: 12.9716, lng: 77.5946, label: "Bangalore, India", isUg: false },
  sydney: { slug: "sydney", country: "Australia", lat: -33.8688, lng: 151.2093, label: "Sydney, Australia", isUg: false, meetupLoc: "au--Sydney" },
  australia: { slug: "sydney", country: "Australia", lat: -33.8688, lng: 151.2093, label: "Sydney, Australia", isUg: false },
  melbourne: { slug: "melbourne", country: "Australia", lat: -37.8136, lng: 144.9631, label: "Melbourne, Australia", isUg: false },
  "south africa": { slug: "cape-town", country: "South Africa", lat: -33.9249, lng: 18.4241, label: "Cape Town, South Africa", isUg: false },
  "cape town": { slug: "cape-town", country: "South Africa", lat: -33.9249, lng: 18.4241, label: "Cape Town, South Africa", isUg: false },
  johannesburg: { slug: "johannesburg", country: "South Africa", lat: -26.2041, lng: 28.0473, label: "Johannesburg, South Africa", isUg: false },
  accra: { slug: "accra", country: "Ghana", lat: 5.6037, lng: -0.1870, label: "Accra, Ghana", isUg: false },
  lagos: { slug: "lagos", country: "Nigeria", lat: 6.5244, lng: 3.3792, label: "Lagos, Nigeria", isUg: false },
  cairo: { slug: "cairo", country: "Egypt", lat: 30.0444, lng: 31.2357, label: "Cairo, Egypt", isUg: false },
};

const CLUB_TICKET_URLS = {
  arsenal: "https://www.arsenal.com/tickets",
  chelsea: "https://www.chelseafc.com/en/tickets",
  liverpool: "https://www.liverpoolfc.com/tickets",
  "manchester city": "https://www.mancity.com/tickets",
  "man city": "https://www.mancity.com/tickets",
  "manchester united": "https://www.manutd.com/en/tickets-and-hospitality",
  tottenham: "https://www.tottenhamhotspur.com/tickets/",
  "aston villa": "https://www.avfc.co.uk/tickets",
  newcastle: "https://www.newcastleunited.com/en/tickets",
  barcelona: "https://www.fcbarcelona.com/en/tickets",
  "real madrid": "https://www.realmadrid.com/en-US/tickets",
  "atletico madrid": "https://en.atleticodemadrid.com/tickets",
  "bayern munich": "https://fcbayern.com/en/tickets",
  psg: "https://billetterie.psg.fr/en/",
};

function normStr(v) {
  return String(v || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUnicodeBoldText(str) {
  // Some organizers paste math-bold unicode characters into event titles/venues
  return String(str || "").replace(/[\u{1D400}-\u{1D7FF}]/gu, (ch) => {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1d5d4 && cp <= 0x1d5ed) return String.fromCharCode(65 + (cp - 0x1d5d4));
    if (cp >= 0x1d5ee && cp <= 0x1d607) return String.fromCharCode(97 + (cp - 0x1d5ee));
    if (cp >= 0x1d400 && cp <= 0x1d419) return String.fromCharCode(65 + (cp - 0x1d400));
    if (cp >= 0x1d41a && cp <= 0x1d433) return String.fromCharCode(97 + (cp - 0x1d41a));
    return ch;
  });
}

function cleanEventText(str) {
  return decodeHtmlEntities(normalizeUnicodeBoldText(str))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isDisallowedEventImage(u) {
  if (!u || typeof u !== "string") return true;
  const s = u.trim();
  if (!/^https?:\/\//i.test(s)) return true;
  if (/\.(svg|gif)(\?|$)/i.test(s)) return true;
  if (/(placeholder|fallback|default-event|group-cover-\d|ae-logo|logo|favicon|sprite|avatar|badge|unsplash\.com|pexels\.com|pixabay\.com|shutterstock\.com|istockphoto\.com|gettyimages\.com|freepik\.com|gemini_generated|\/_ipx\/)/i.test(s)) {
    return true;
  }
  return false;
}

function normalizeCanonicalUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    const dropParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref"];
    for (const p of dropParams) u.searchParams.delete(p);
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.protocol}//${u.hostname.replace(/^www\./, "").toLowerCase()}${path}${u.search}`;
  } catch {
    return "";
  }
}

function parseEventTimestamp(raw) {
  if (!raw) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const s = String(raw).trim();
  if (!s || s === "$undefined") return null;
  // Clean formats like "Sat, 26 Dec, 2026 - 10:00 AM" or "Mon 07 Dec 2026 10:00 AM"
  const normalized = s
    .replace(/^[A-Za-z]+,\s*/, "")
    .replace(/,\s*(\d{4})\s*[-–]\s*/, " $1 ")
    .replace(/\s+at\s+/i, " ");
  const ts = Date.parse(normalized);
  if (Number.isFinite(ts)) return ts;
  const rawTs = Date.parse(s);
  return Number.isFinite(rawTs) ? rawTs : null;
}

function isExpiredOrCancelledEvent(ev) {
  if (!ev) return true;
  const titleNorm = normStr(ev.name || "");
  const statusNorm = normStr(ev.availability || "");
  if (/\b(cancelled|canceled|postponed|expired|past event)\b/.test(titleNorm + " " + statusNorm)) {
    return true;
  }
  const now = Date.now();
  // Start of today UTC (minus 3h buffer for ongoing live shows)
  const d = new Date(now);
  const startOfToday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 3 * 3600 * 1000;
  const endTs = parseEventTimestamp(ev.endIso);
  const startTs = parseEventTimestamp(ev.startIso || ev.date);
  if (endTs && endTs < now - 2 * 3600 * 1000) return true;
  if (!endTs && startTs && startTs < startOfToday) return true;
  return false;
}

function formatEventDateLabel(rawIsoOrStr, fallbackStr = "") {
  const ts = parseEventTimestamp(rawIsoOrStr);
  if (!ts) return cleanEventText(fallbackStr || rawIsoOrStr || "Upcoming");
  try {
    const dt = new Date(ts);
    const datePart = dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    const hh = dt.getUTCHours();
    const mm = dt.getUTCMinutes();
    if (hh === 0 && mm === 0 && !/T\d{2}:\d{2}/.test(String(rawIsoOrStr))) {
      return datePart;
    }
    const timePart = dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" });
    return `${datePart} · ${timePart}`;
  } catch {
    return cleanEventText(fallbackStr || rawIsoOrStr || "Upcoming");
  }
}

function inferEventCategory(text) {
  const hay = normStr(text);
  if (/\b(football|soccer|premier league|champions league|afcon|matchday|cranes|fc\b|stadium|vs\b|rugby|basketball|nba|marathon|cup|athletics|golf|boxing|tennis|cricket|motorsport|ufc)\b/.test(hay)) {
    return "Sports";
  }
  if (/\b(festival|nyege|blankets|carnival|afrofest|music fest|weekender|rave|jamhuri)\b/.test(hay)) {
    return "Festival";
  }
  if (/\b(comedy|stand up|standup|improv|laugh|open mic|cabaret)\b/.test(hay)) {
    return "Comedy";
  }
  if (/\b(theatre|theater|drama|play\b|stage|ballet|opera|musical|cinema|film screening|orchestra|symphony)\b/.test(hay)) {
    return "Theatre & Arts";
  }
  if (/\b(conference|summit|expo|forum|symposium|hackathon|workshop|meetup|seminar|tech|ai\b|ml\b|cloud|startup|business|panel|founders)\b/.test(hay)) {
    return "Conference";
  }
  if (/\b(exhibition|gallery|art fair|museum|showcase|vernissage|biennale)\b/.test(hay)) {
    return "Exhibition";
  }
  if (/\b(concert|live music|band|tour\b|dj\b|party|gala|unplugged|acoustic|jazz|reggae|hip hop|amapiano|afrobeat)\b/.test(hay)) {
    return "Concert";
  }
  return "Live Event";
}

function isNonEventListing(item) {
  const hay = normStr(`${item.name || ""} ${item.desc || ""} ${item.bookingUrl || ""}`);
  if (/\b(flight ticket|airline fare|round trip flight|one way flight|hotel booking|guest house|lodge stay|group safari|mega safari|safari tour|gorilla safari|wildlife safari|big 5 safari|game safari|day safari|safari package|national park safari|gorilla trekking|airport transfer|holiday package)\b/.test(hay)) {
    return true;
  }
  return false;
}

function regionScoreForEvent(ev) {
  const hay = normStr(`${ev.location || ""} ${ev.country || ""} ${ev.name || ""}`);
  if (/\b(kampala|entebbe|jinja|uganda|mbarara|gulu|mbale|fort portal|wakiso|nakasero|kololo|lugogo|kiyunga|bugolobi|ntinda|muyenga|namboole)\b/.test(hay)) return 3;
  if (/\b(kenya|nairobi|mombasa|rwanda|kigali|tanzania|dar es salaam|arusha|zanzibar)\b/.test(hay)) return 2;
  return 1;
}

function isStrictUgandaLocation(ev) {
  const loc = normStr(ev.location || "");
  if (/\b(maryland|california|texas|new york|florida|virginia|ohio|illinois|michigan|georgia|pennsylvania|high school|united states|usa|united kingdom|london|manchester|canada|australia|india|germany|france|nigeria|lagos|kenya|nairobi|ghana|accra|south africa)\b/.test(loc)) {
    return false;
  }
  const hay = normStr(`${ev.location || ""} ${ev.country || ""}`);
  return /\b(uganda|kampala|entebbe|jinja|mbarara|gulu|mbale|fort portal|wakiso|kiyunga|lugogo|kololo|nakasero)\b/.test(hay);
}

function sortEventsByLocationPriority(items, preferredLabel = "") {
  const prefToks = normStr(preferredLabel).split(" ").filter((w) => w.length >= 3);
  return (items || []).slice().sort((a, b) => {
    if (prefToks.length) {
      const hayA = normStr(`${a.location || ""} ${a.country || ""} ${a.name || ""}`);
      const hayB = normStr(`${b.location || ""} ${b.country || ""} ${b.name || ""}`);
      const mA = prefToks.some((t) => hayA.includes(t)) ? 1 : 0;
      const mB = prefToks.some((t) => hayB.includes(t)) ? 1 : 0;
      if (mA !== mB) return mB - mA;
    }
    const rDiff = regionScoreForEvent(b) - regionScoreForEvent(a);
    if (rDiff !== 0) return rDiff;
    const tA = parseEventTimestamp(a.startIso || a.date) || Number.MAX_SAFE_INTEGER;
    const tB = parseEventTimestamp(b.startIso || b.date) || Number.MAX_SAFE_INTEGER;
    if (tA !== tB) return tA - tB;
    return (b._sourceRank || 0) - (a._sourceRank || 0);
  });
}

function normalizeEventTitleKey(title) {
  return normStr(title)
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, "")
    .replace(/\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(\s+\d{2,4})?\b/g, "")
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(st|nd|rd|th)?(\s+\d{2,4})?\b/g, "")
    .replace(/\b(edition|session|episode)\s+\d+\b/g, "")
    .replace(/\b\d{1,2}:\d{2}\s*(am|pm)?\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeVerifiedEvents(items) {
  const seenUrls = new Set();
  const seenIds = new Set();
  const seenSig = new Set();
  const seenImages = new Set();
  const seenRuns = [];
  const out = [];

  // Higher rank sources keep precedence if identical event appears in multiple feeds
  const sorted = (items || []).slice().sort((a, b) => (b._sourceRank || 0) - (a._sourceRank || 0));

  for (const ev of sorted) {
    if (!ev || !ev.name || !ev.bookingUrl) continue;
    if (isNonEventListing(ev) || isExpiredOrCancelledEvent(ev)) continue;

    const canonical = normalizeCanonicalUrl(ev.bookingUrl);
    if (!canonical) continue;
    const idKey = ev.id ? String(ev.id).toLowerCase() : "";
    const ts = parseEventTimestamp(ev.startIso || ev.date);
    const dayBucket = ts ? new Date(ts).toISOString().slice(0, 10) : normStr(ev.date || "").slice(0, 14);
    const sigKey = `${normStr(ev.name)}|${dayBucket}|${normStr(ev.location || "").split(" ")[0] || ""}`;

    if (seenUrls.has(canonical)) continue;
    if (idKey && seenIds.has(idKey)) continue;
    if (seenSig.has(sigKey)) continue;

    // Deduplicate recurring runs of the same show / event at the same venue within 7 days
    const titleKey = normalizeEventTitleKey(ev.name);
    const locKey = normStr(ev.location || "").slice(0, 25);
    if (titleKey && titleKey.length >= 4) {
      const isRunDuplicate = seenRuns.some((r) => {
        if (r.titleKey !== titleKey) return false;
        if (r.locKey && locKey && r.locKey !== locKey && !r.locKey.includes(locKey) && !locKey.includes(r.locKey)) return false;
        if (ts && r.ts) {
          const diffDays = Math.abs(ts - r.ts) / (24 * 3600 * 1000);
          return diffDays <= 7;
        }
        return true;
      });
      if (isRunDuplicate) continue;
    }

    // Validate image if present (never allow disallowed or duplicated cross-event stock photos)
    let cleanImages = [];
    if (Array.isArray(ev.images) && ev.images.length) {
      const candidate = String(ev.images[0] || "").trim();
      if (!isDisallowedEventImage(candidate)) {
        const imgKey = candidate.split("#")[0].split("?")[0].toLowerCase();
        if (!seenImages.has(imgKey)) {
          seenImages.add(imgKey);
          cleanImages = [candidate];
        }
      }
    }

    seenUrls.add(canonical);
    if (idKey) seenIds.add(idKey);
    seenSig.add(sigKey);
    if (titleKey && titleKey.length >= 4) {
      seenRuns.push({ titleKey, locKey, ts });
    }

    const { _sourceRank, ...publicEv } = ev;
    out.push({
      ...publicEv,
      images: cleanImages,
    });
  }
  return out;
}

async function ensureTicketsCacheTable(env) {
  if (ticketsCacheTableReady || !env || !env.DB) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS bookings_cache (" +
        "cache_key TEXT PRIMARY KEY, " +
        "payload TEXT NOT NULL, " +
        "fetched_at INTEGER NOT NULL" +
      ")"
    ).run();
    try {
      await env.DB.prepare("DELETE FROM bookings_cache WHERE cache_key LIKE 'tickets_prov_v2|%' OR cache_key LIKE 'tickets_prov_v3|%'").run();
    } catch {}
    ticketsCacheTableReady = true;
  } catch {
    // ignore
  }
}

async function readProviderCache(env, cacheKey) {
  const now = Date.now();
  const mem = provMemCache.get(cacheKey);
  if (mem) {
    const age = now - mem.fetchedAt;
    if (age < PROVIDER_STALE_MAX_MS) {
      return { items: mem.items, fetchedAt: mem.fetchedAt, fresh: age < PROVIDER_FRESH_TTL_MS };
    }
  }
  await ensureTicketsCacheTable(env);
  if (env && env.DB) {
    try {
      const row = await env.DB.prepare("SELECT payload, fetched_at FROM bookings_cache WHERE cache_key=?").bind(cacheKey).first();
      if (row && row.payload) {
        const fetchedAt = Number(row.fetched_at || 0);
        const age = now - fetchedAt;
        if (age < PROVIDER_STALE_MAX_MS) {
          const parsed = JSON.parse(row.payload);
          const rawItems = Array.isArray(parsed && parsed.items) ? parsed.items : [];
          const items = dedupeVerifiedEvents(rawItems);
          provMemCache.set(cacheKey, { items, fetchedAt });
          return { items, fetchedAt, fresh: age < PROVIDER_FRESH_TTL_MS };
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

async function writeProviderCache(env, cacheKey, items) {
  const fetchedAt = Date.now();
  provMemCache.set(cacheKey, { items, fetchedAt });
  if (provMemCache.size > 160) {
    const first = provMemCache.keys().next().value;
    if (first) provMemCache.delete(first);
  }
  await ensureTicketsCacheTable(env);
  if (env && env.DB) {
    try {
      await env.DB.prepare(
        "INSERT INTO bookings_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, fetched_at=excluded.fetched_at"
      ).bind(cacheKey, JSON.stringify({ items }), fetchedAt).run();
    } catch {
      // ignore
    }
  }
  return fetchedAt;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "user-agent": TICKET_UA,
        accept: "application/json,text/html,*/*",
        ...(options.headers || {}),
      },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function runProviderWithCache(env, { id, name, method, scopeKey, timeoutMs = 4000, refresh = false, fetcher }) {
  const cacheKey = `tickets_prov_v4|${id}|${scopeKey}`;
  const t0 = Date.now();
  const cached = await readProviderCache(env, cacheKey);

  if (!refresh && cached && cached.fresh) {
    const valid = (cached.items || []).filter((it) => !isExpiredOrCancelledEvent(it));
    return {
      id,
      name,
      method,
      ok: true,
      fromCache: true,
      staleFallback: false,
      items: valid,
      count: valid.length,
      timingMs: Date.now() - t0,
      cacheTtlMs: PROVIDER_FRESH_TTL_MS,
    };
  }

  const runLive = async () => {
    try {
      const rawItems = await fetcher(timeoutMs);
      const cleanItems = (Array.isArray(rawItems) ? rawItems : []).filter((it) => it && !isExpiredOrCancelledEvent(it));
      await writeProviderCache(env, cacheKey, cleanItems);
      return {
        id,
        name,
        method,
        ok: true,
        fromCache: false,
        staleFallback: false,
        items: cleanItems,
        count: cleanItems.length,
        timingMs: Date.now() - t0,
        cacheTtlMs: PROVIDER_FRESH_TTL_MS,
      };
    } catch (err) {
      const fallbackItems = (cached && Array.isArray(cached.items))
        ? cached.items.filter((it) => !isExpiredOrCancelledEvent(it))
        : [];
      return {
        id,
        name,
        method,
        ok: false,
        fromCache: fallbackItems.length > 0,
        staleFallback: fallbackItems.length > 0,
        items: fallbackItems,
        count: fallbackItems.length,
        timingMs: Date.now() - t0,
        cacheTtlMs: PROVIDER_FRESH_TTL_MS,
        error: err && err.name === "AbortError" ? "Timed out" : (err && err.message ? err.message : "Provider unavailable"),
      };
    }
  };

  if (provInFlight.has(cacheKey)) {
    return provInFlight.get(cacheKey);
  }
  const p = runLive().finally(() => provInFlight.delete(cacheKey));
  provInFlight.set(cacheKey, p);
  return p;
}

// ==================== PROVIDER 1: MOOKH (Uganda & East Africa Ticketing) ====================
async function fetchMookhEvents(timeoutMs = 4500) {
  const res = await fetchWithTimeout("https://mookh.com/", { headers: { accept: "text/html" } }, timeoutMs);
  const html = await res.text();
  const pushes = [...html.matchAll(/self\.__next_f\.push\(\[\d+,"([\s\S]*?)"\]\)/g)];
  let joined = "";
  for (const p of pushes) {
    try {
      joined += JSON.parse(`"${p[1]}"`);
    } catch {}
  }
  if (!joined) return [];

  const out = [];
  const marker = /"id":"[0-9a-f-]{36}","slug":"/g;
  let m;
  while ((m = marker.exec(joined)) !== null) {
    const start = m.index - 1;
    if (joined[start] !== "{") continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
    for (let i = start; i < joined.length && i < start + 6000; i++) {
      const c = joined[i];
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === '"') { inStr = !inStr; continue; }
      if (!inStr) {
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
      }
    }
    if (end <= start) continue;
    try {
      const o = JSON.parse(joined.slice(start, end));
      if (!o || !o.slug || !o.title) continue;
      if (o.isSoldOut === true || o.isClosed === true) continue;
      const rawStatus = o.availabilityStatus && o.availabilityStatus !== "$undefined" ? String(o.availabilityStatus) : "";
      if (/sold\s*out|closed|ended|cancel/i.test(rawStatus)) continue;

      const startIso = o.startDate && o.startDate !== "$undefined" ? String(o.startDate) : "";
      const endIso = o.endDate && o.endDate !== "$undefined" ? String(o.endDate) : "";
      const currency = o.currency && o.currency !== "$undefined" ? String(o.currency).toUpperCase() : "UGX";
      const currencyCountry = ({ UGX: "Uganda", KES: "Kenya", RWF: "Rwanda", TZS: "Tanzania" })[currency] || "";
      const venueParts = [o.venueName, o.venueAddress].filter((v) => v && v !== "$undefined").map((s) => cleanEventText(s)).filter(Boolean);
      const country = (o.venueCountry && o.venueCountry !== "$undefined" ? cleanEventText(String(o.venueCountry)) : "") || currencyCountry;
      if (country && !venueParts.some((p) => p.toLowerCase().includes(country.toLowerCase()))) {
        venueParts.push(country);
      }
      const location = [...new Set(venueParts)].join(", ") || country;
      if (!location) continue;
      const lowest = Number(o.lowestPaidPrice);
      const isFree = o.isFreeEvent === true || o.hasFreeTickets === true;
      const price = isFree ? 0 : (Number.isFinite(lowest) && lowest > 0 ? lowest : null);
      const img = o.featuredImage && o.featuredImage !== "$undefined" && !isDisallowedEventImage(o.featuredImage) ? o.featuredImage : "";

      let availability = "Check Mookh";
      if (o.isComingSoon === true) availability = "Coming Soon";
      else if (isFree) availability = "Free Registration";
      else if (price != null) availability = "Tickets On Sale";

      const title = cleanEventText(o.title);
      const cat = inferEventCategory(`${title} ${location}`);

      out.push({
        id: `tck_mookh_${o.id}`,
        name: title,
        location,
        country,
        date: formatEventDateLabel(startIso),
        startIso,
        endIso,
        price,
        currency,
        category: cat,
        desc: `${title} at ${location}. Official ticketing listed on Mookh.`,
        organizer: "Mookh Official Organizer",
        bookingUrl: `https://mookh.com/event/${encodeURIComponent(o.slug)}`,
        images: img ? [img] : [],
        imageAttribution: img ? "Official Event Poster (mookh.com)" : "",
        verified: true,
        source: "Mookh Ticketing (mookh.com)",
        availability,
        highlights: [cat, country, availability].filter(Boolean),
        _sourceRank: 10,
      });
    } catch {}
  }
  return out;
}

// ==================== PROVIDER 2: TICKETSASA (East Africa Ticketing) ====================
async function fetchTicketsasaEvents(timeoutMs = 4500) {
  const res = await fetchWithTimeout("https://www.ticketsasa.com/events/listing", { headers: { accept: "text/html" } }, timeoutMs);
  const html = await res.text();
  const match = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return [];
  const arr = JSON.parse(match[1]);
  if (!Array.isArray(arr)) return [];

  const resolve = (val, depth = 0) => {
    if (depth > 8 || val == null) return val;
    if (typeof val === "number" && arr[val] !== undefined && depth > 0) return resolve(arr[val], depth + 1);
    if (Array.isArray(val)) return val.map((x) => (typeof x === "number" ? resolve(arr[x], depth + 1) : resolve(x, depth + 1)));
    if (typeof val === "object") {
      const o = {};
      for (const [k, v] of Object.entries(val)) {
        o[k] = typeof v === "number" ? resolve(arr[v], depth + 1) : resolve(v, depth + 1);
      }
      return o;
    }
    return val;
  };

  const out = [];
  for (const rawObj of arr) {
    if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) continue;
    if (!("slug_name" in rawObj && "name" in rawObj && "start_at" in rawObj)) continue;
    const ev = resolve(rawObj, 0);
    if (!ev || !ev.name || !ev.slug_name) continue;

    const title = cleanEventText(ev.name);
    const rawLoc = cleanEventText(ev.loc || "");
    const currency = String(ev.currency || "KES").toUpperCase();
    const country = /uganda|kampala|entebbe|jinja/i.test(rawLoc)
      ? "Uganda"
      : (/kenya|nairobi|mombasa|kilifi|diani|karen|ngong|nakuru|kisumu|eldoret/i.test(rawLoc)
        ? "Kenya"
        : (/tanzania|dar es salaam|arusha|zanzibar/i.test(rawLoc)
          ? "Tanzania"
          : (/rwanda|kigali/i.test(rawLoc)
            ? "Rwanda"
            : (({ KES: "Kenya", UGX: "Uganda", TZS: "Tanzania", RWF: "Rwanda" })[currency] || ""))));
    const loc = rawLoc || country;
    if (!loc) continue;
    const isFree = ev.is_free === 1 || ev.is_free === true;
    const tTypes = Array.isArray(ev.ticket_types) ? ev.ticket_types : [];
    const activeTypes = tTypes.filter((t) => t && !t.sold_out && (t.is_available === 1 || t.is_available === true || t.status === 1));
    const allSoldOut = tTypes.length > 0 && tTypes.every((t) => t && t.sold_out);
    if (allSoldOut) continue;

    let minPrice = isFree ? 0 : null;
    for (const t of activeTypes) {
      const p = Number(t.price);
      if (Number.isFinite(p) && p > 0 && (minPrice === null || p < minPrice)) {
        minPrice = p;
      }
    }

    const startRaw = String(ev.start_at || "").trim();
    const img = ev.main_image && !isDisallowedEventImage(ev.main_image) ? String(ev.main_image).trim() : "";
    const hasOpenTicket = activeTypes.some((t) => t.is_available === 1 || t.is_available === true);
    const availability = isFree ? "Free Entry" : (hasOpenTicket ? "Tickets On Sale" : "Tickets Listed");
    const cat = inferEventCategory(`${title} ${loc}`);

    out.push({
      id: `tck_tsasa_${ev.id || ev.slug_name}`,
      name: title,
      location: loc,
      country,
      date: formatEventDateLabel(startRaw, startRaw),
      startIso: parseEventTimestamp(startRaw) ? new Date(parseEventTimestamp(startRaw)).toISOString() : startRaw,
      price: minPrice,
      currency,
      category: cat,
      desc: `${title} at ${loc}. Official event tickets on Ticketsasa.`,
      organizer: "Ticketsasa Event Organizer",
      bookingUrl: `https://www.ticketsasa.com/events/${encodeURIComponent(String(ev.slug_name))}`,
      images: img ? [img] : [],
      imageAttribution: img ? "Official Event Poster (ticketsasa.com)" : "",
      verified: true,
      source: "Ticketsasa (ticketsasa.com)",
      availability,
      highlights: [cat, availability, currency].filter(Boolean),
      _sourceRank: 9,
    });
  }
  return out;
}

// ==================== PROVIDER 3: ALLEVENTS CITY FEEDS (Uganda Priority + International) ====================
async function fetchAlleventsCity(citySlug, countryHint = "Uganda", timeoutMs = 4000) {
  const res = await fetchWithTimeout(`https://allevents.in/${encodeURIComponent(citySlug)}/all`, { headers: { accept: "text/html" } }, timeoutMs);
  const html = await res.text();
  const blocks = html.split(/<li\s+class="event-card[^"]*"/gi).slice(1, 55);
  const out = [];

  for (const blk of blocks) {
    const eid = (blk.match(/data-eid="([^"]+)"/i) || [])[1] || "";
    const link = (blk.match(/data-link="([^"]+)"/i) || [])[1] || "";
    const rawName = (blk.match(/data-name="([^"]+)"/i) || [])[1] || "";
    if (!link || !rawName || !/^https?:\/\//i.test(link)) continue;

    const imgMatch =
      blk.match(/style="[^"]*background(?:-image)?\s*:\s*url\(([^)]+)\)/i) ||
      blk.match(/data-src="([^"]+)"/i) ||
      blk.match(/data-bg="([^"]+)"/i);
    let img = imgMatch ? imgMatch[1].replace(/^['"]|['"]$/g, "").trim() : "";
    if (img && isDisallowedEventImage(img)) img = "";

    const dateStr = cleanEventText((blk.match(/<div\s+class="date"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "");
    const locStr = cleanEventText((blk.match(/<div\s+class="location[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "");
    const priceBadge = cleanEventText((blk.match(/<span\s+class="[^"]*price[^"]*"[^>]*>([\s\S]*?)<\/span>/i) || [])[1] || "");
    if (!dateStr && !locStr) continue;

    const title = cleanEventText(rawName);
    const cityCap = citySlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const location = locStr || `${cityCap}, ${countryHint}`;
    const startTs = parseEventTimestamp(dateStr);
    const cat = inferEventCategory(`${title} ${location}`);

    let price = null;
    let currency = "";
    if (/^free$/i.test(priceBadge)) {
      price = 0;
    } else if (priceBadge) {
      const pm = priceBadge.match(/(UGX|KES|USD|GBP|EUR|AED|ZAR|RWF|TZS|\$|£|€)\s*([\d,]+(?:\.\d+)?)/i);
      if (pm) {
        const curRaw = pm[1].toUpperCase();
        currency = curRaw === "$" ? "USD" : curRaw === "£" ? "GBP" : curRaw === "€" ? "EUR" : curRaw;
        const val = Number(pm[2].replace(/,/g, ""));
        if (Number.isFinite(val)) price = val;
      }
    }

    const isForeignLoc = /\b(united states|usa|maryland|california|texas|new york|florida|high school|united kingdom|london|canada|australia|india|germany|france)\b/i.test(locStr);
    const resolvedCountry = isForeignLoc ? "" : countryHint;

    out.push({
      id: `tck_ae_${eid || normStr(title).replace(/\s+/g, "_").slice(0, 24)}`,
      name: title,
      location,
      country: resolvedCountry,
      date: dateStr || "Upcoming",
      startIso: startTs ? new Date(startTs).toISOString() : "",
      price,
      currency,
      category: cat,
      desc: `${title} in ${location}. Listed on ${dateStr || "upcoming schedule"}.`,
      organizer: "Official Organizer via Allevents",
      bookingUrl: link,
      images: img ? [img] : [],
      imageAttribution: img ? "Event Poster (allevents.in)" : "",
      verified: true,
      source: "Allevents Discovery (allevents.in)",
      availability: price === 0 ? "Free Entry Listed" : "Event Listing · Check Organizer",
      highlights: [cat, cityCap, countryHint].filter(Boolean),
      _sourceRank: 5,
    });
  }
  return out;
}

// ==================== PROVIDER 4: LUMA OFFICIAL EVENTS API ====================
async function fetchLumaNearby(lat, lng, fallbackCountry = "", timeoutMs = 4000) {
  const url = `https://api.lu.ma/discover/get-paginated-events?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}&pagination_limit=50`;
  const res = await fetchWithTimeout(url, { headers: { accept: "application/json" } }, timeoutMs);
  const data = await res.json();
  const entries = Array.isArray(data && data.entries) ? data.entries : [];
  const out = [];

  for (const ent of entries) {
    const e = ent && ent.event;
    if (!e || !e.name || !e.url) continue;
    const ti = ent.ticket_info || {};
    if (ti.spots_remaining === 0) continue;

    const geo = e.geo_address_info || {};
    const cityState = cleanEventText(geo.city_state || geo.city || "");
    const country = cleanEventText(geo.country || fallbackCountry || "");
    const venue = cleanEventText(geo.address || "");
    const isOnline = e.location_type === "online" || e.virtual === true;
    const physicalLoc = [venue, cityState, country].filter(Boolean).filter((v, idx, arr) => arr.indexOf(v) === idx).join(", ");
    const location = physicalLoc || (isOnline ? "Online Event" : "");
    if (!location) continue;
    const startIso = e.start_at || "";
    const endIso = e.end_at || "";
    const title = cleanEventText(e.name);
    const img = e.cover_url && !isDisallowedEventImage(e.cover_url) ? e.cover_url : "";
    const host = (Array.isArray(ent.hosts) && ent.hosts[0] && cleanEventText(ent.hosts[0].name)) || "Luma Event Host";

    let price = null;
    let currency = "";
    let availability = "Registration Open";
    if (ti.is_free) {
      price = 0;
      availability = ti.require_approval ? "Free · Approval Required" : "Free RSVP Open";
    } else if (ti.price && typeof ti.price === "object") {
      const cur = String(ti.price.currency || "USD").toUpperCase();
      const rawCents = Number(ti.price.cents);
      if (Number.isFinite(rawCents)) {
        currency = cur;
        price = ["UGX", "RWF", "JPY", "KRW"].includes(cur) ? Math.round(rawCents / 100) : Math.round(rawCents) / 100;
      }
      availability = ti.is_near_capacity ? "Selling Fast" : "Tickets On Sale";
    }

    const cat = inferEventCategory(`${title} ${location} ${(e.event_type || "")}`);
    out.push({
      id: `tck_luma_${e.api_id || e.url}`,
      name: title,
      location,
      country: country || fallbackCountry || (isOnline ? "Online" : ""),
      date: formatEventDateLabel(startIso),
      startIso,
      endIso,
      price,
      currency,
      category: cat,
      desc: `${title} hosted by ${host} in ${location}.`,
      organizer: host,
      bookingUrl: `https://lu.ma/${String(e.url).replace(/^\/+/, "")}`,
      images: img ? [img] : [],
      imageAttribution: img ? "Official Event Cover (lu.ma)" : "",
      verified: true,
      source: "Luma Official Events (lu.ma)",
      availability,
      highlights: [cat, host, availability].filter(Boolean),
      _sourceRank: 8,
    });
  }
  return out;
}

// ==================== PROVIDER 5: MEETUP OFFICIAL JSON-LD (Conferences & Meetups) ====================
async function fetchMeetupCity(meetupLoc = "ug--Kampala", countryHint = "Uganda", timeoutMs = 4000) {
  const url = `https://www.meetup.com/find/?location=${encodeURIComponent(meetupLoc)}&source=EVENTS`;
  const res = await fetchWithTimeout(url, { headers: { accept: "text/html" } }, timeoutMs);
  const html = await res.text();
  const ldBlocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const out = [];

  for (const m of ldBlocks) {
    try {
      const parsed = JSON.parse(m[1]);
      const arr = Array.isArray(parsed) ? parsed : (parsed && parsed["@graph"] ? parsed["@graph"] : [parsed]);
      for (const ev of arr) {
        if (!ev || ev["@type"] !== "Event" || !ev.name || !ev.url) continue;
        if (/EventCancelled|EventPostponed/i.test(String(ev.eventStatus || ""))) continue;

        const title = cleanEventText(ev.name);
        const addr = (ev.location && ev.location.address) || {};
        const vName = ev.location && ev.location.name ? cleanEventText(ev.location.name) : "";
        const locParts = [vName, addr.streetAddress, addr.addressLocality, addr.addressCountry || countryHint]
          .map((x) => cleanEventText(x))
          .filter(Boolean);
        const location = [...new Set(locParts)].join(", ") || countryHint;
        const startIso = ev.startDate || "";
        const endIso = ev.endDate || "";
        const organizer = (ev.organizer && cleanEventText(ev.organizer.name)) || "Meetup Organizer";
        let img = typeof ev.image === "string" ? ev.image.trim() : "";
        if (img.startsWith("/")) img = "https://www.meetup.com" + img;
        // Strict: do NOT attach Meetup generic group fallback placeholder artwork
        if (isDisallowedEventImage(img)) img = "";

        const cat = inferEventCategory(`${title} ${ev.description || ""}`);
        out.push({
          id: `tck_mu_${normStr(ev.url).split(" ").slice(-1)[0] || normStr(title).replace(/\s+/g, "_").slice(0, 24)}`,
          name: title,
          location,
          country: cleanEventText(addr.addressCountry || countryHint),
          date: formatEventDateLabel(startIso),
          startIso,
          endIso,
          price: null,
          currency: "",
          category: cat === "Live Event" ? "Conference" : cat,
          desc: cleanEventText(ev.description || `${title} hosted by ${organizer}.`).slice(0, 240),
          organizer,
          bookingUrl: ev.url,
          images: img ? [img] : [],
          imageAttribution: img ? "Event Image (meetup.com)" : "",
          verified: true,
          source: "Meetup Community Events (meetup.com)",
          availability: "RSVP Open on Meetup",
          highlights: [cat === "Live Event" ? "Conference" : cat, organizer].filter(Boolean),
          _sourceRank: 6,
        });
      }
    } catch {}
  }
  return out;
}

// ==================== PROVIDER 6: SKIDDLE UK OFFICIAL TICKETING (JSON-LD) ====================
async function fetchSkiddleCity(cityName = "London", timeoutMs = 4000) {
  const url = `https://www.skiddle.com/whats-on/${encodeURIComponent(cityName)}/`;
  const res = await fetchWithTimeout(url, { headers: { accept: "text/html" } }, timeoutMs);
  const html = await res.text();
  const ldBlocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const out = [];

  for (const m of ldBlocks) {
    try {
      const parsed = JSON.parse(m[1]);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      for (const ev of arr) {
        if (!ev || ev["@type"] !== "Event" || !ev.name || !ev.url) continue;
        const offers = Array.isArray(ev.offers) ? ev.offers : (ev.offers ? [ev.offers] : []);
        const activeOffer = offers.find((o) => !/SoldOut|Discontinued/i.test(String(o && o.availability || "")));
        if (offers.length > 0 && !activeOffer) continue;

        const title = cleanEventText(ev.name);
        const vName = ev.location && ev.location.name ? cleanEventText(ev.location.name) : "";
        const addr = (ev.location && ev.location.address) || {};
        const location = [...new Set([vName, addr.addressLocality || cityName, "United Kingdom"].map(cleanEventText).filter(Boolean))].join(", ");
        const priceVal = activeOffer && activeOffer.price != null ? Number(activeOffer.price) : null;
        const price = Number.isFinite(priceVal) ? priceVal : null;
        const currency = (activeOffer && activeOffer.priceCurrency) || "GBP";
        const availRaw = activeOffer && activeOffer.availability ? String(activeOffer.availability) : "";
        const availability = /InStock/i.test(availRaw) ? "Tickets On Sale" : (/PreOrder/i.test(availRaw) ? "Pre-Sale" : "Check Skiddle");
        const img = typeof ev.image === "string" && !isDisallowedEventImage(ev.image) ? ev.image.trim() : "";
        const cat = inferEventCategory(`${title} ${ev.description || ""}`);

        out.push({
          id: `tck_sk_${(ev.url.match(/\/(\d+)\/?$/) || [])[1] || normStr(title).replace(/\s+/g, "_").slice(0, 24)}`,
          name: title,
          location,
          country: "United Kingdom",
          date: formatEventDateLabel(ev.startDate),
          startIso: ev.startDate || "",
          endIso: ev.endDate || "",
          price,
          currency,
          category: cat,
          desc: cleanEventText(ev.description || `${title} at ${location}. Official ticketed event.`).slice(0, 220),
          organizer: "Skiddle Verified Promoter",
          bookingUrl: ev.url,
          images: img ? [img] : [],
          imageAttribution: img ? "Official Event Poster (skiddle.com)" : "",
          verified: true,
          source: "Skiddle Ticketing (skiddle.com)",
          availability,
          highlights: [cat, cityName, availability].filter(Boolean),
          _sourceRank: 8,
        });
      }
    } catch {}
  }
  return out.slice(0, 30);
}

// ==================== PROVIDER 7: THESPORTSDB & ESPN OFFICIAL FIXTURES ====================
function findClubTicketLink(matchName, defaultUrl) {
  const low = normStr(matchName);
  for (const [club, url] of Object.entries(CLUB_TICKET_URLS)) {
    if (low.includes(club)) return url;
  }
  return defaultUrl;
}

async function fetchSportsFixtures(timeoutMs = 4000) {
  const leagues = [
    { sdbId: "4328", label: "Premier League", espn: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard" },
    { sdbId: "4480", label: "UEFA Champions League", espn: "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard" },
    { sdbId: "4335", label: "La Liga", espn: "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard" },
    { sdbId: "4481", label: "UEFA Europa League", espn: "" },
    { sdbId: "4387", label: "NBA Basketball", espn: "" },
  ];

  const results = await Promise.allSettled([
    ...leagues.map(async (lg) => {
      const r = await fetchWithTimeout(`https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=${lg.sdbId}`, {}, timeoutMs);
      const d = await r.json();
      return (Array.isArray(d && d.events) ? d.events : []).map((ev) => ({ ...ev, _lgLabel: lg.label }));
    }),
    fetchWithTimeout("https://site.api.espn.com/apis/site/v2/sports/soccer/caf.champions/scoreboard", {}, timeoutMs)
      .then((r) => r.json())
      .then((d) => ({ _espn: true, label: "CAF Champions League", events: (d && d.events) || [] })),
  ]);

  if (results.length > 0 && results.every((r) => r.status === "rejected")) {
    const firstReason = results[0].reason;
    throw (firstReason instanceof Error ? firstReason : new Error("Sports fixtures unavailable"));
  }

  const out = [];
  for (const res of results) {
    if (res.status !== "fulfilled" || !res.value) continue;
    if (res.value._espn) {
      for (const ev of res.value.events || []) {
        const comp = ev.competitions && ev.competitions[0];
        const statusDesc = (ev.status && ev.status.type && ev.status.type.description) || "";
        if (!ev.name || /full time|final|cancelled|postponed/i.test(statusDesc)) continue;
        const venueObj = comp && comp.venue;
        const country = (venueObj && venueObj.address && venueObj.address.country) || "";
        const venue = [venueObj && venueObj.fullName, venueObj && venueObj.address && venueObj.address.city, country].filter(Boolean).join(", ");
        if (!venue && !country) continue;
        const espnLink = (Array.isArray(ev.links) && ev.links[0] && ev.links[0].href) || "https://www.espn.com/soccer/";
        out.push({
          id: `tck_espn_${ev.id}`,
          name: cleanEventText(`${ev.name} (${res.value.label})`),
          location: venue || country,
          country,
          date: formatEventDateLabel(ev.date),
          startIso: ev.date || "",
          price: null,
          currency: "",
          category: "Sports",
          desc: `${cleanEventText(ev.name)} official ${res.value.label} matchday fixture${venue ? " at " + venue : ""}.`,
          organizer: res.value.label,
          bookingUrl: findClubTicketLink(ev.name, espnLink),
          images: [],
          imageAttribution: "",
          verified: true,
          source: `ESPN Official Fixtures (${res.value.label})`,
          availability: "Scheduled Match · Check Club",
          highlights: ["Sports", res.value.label, statusDesc || "Scheduled"].filter(Boolean),
          _sourceRank: 6,
        });
      }
      continue;
    }

    for (const ev of res.value) {
      if (!ev || !ev.strEvent || !ev.dateEvent) continue;
      const st = String(ev.strStatus || "");
      if (/match finished|postponed|cancelled|abandoned/i.test(st)) continue;
      const iso = `${ev.dateEvent}T${(ev.strTime || "15:00:00").slice(0, 8)}Z`;
      const leagueCountry = ev.strCountry || ({ "Premier League": "United Kingdom", "La Liga": "Spain", "NBA Basketball": "United States" })[ev._lgLabel] || "";
      const venue = [ev.strVenue, ev.strCity, leagueCountry].filter(Boolean).join(", ");
      if (!venue) continue;
      const img = (ev.strThumb || ev.strPoster || "").trim();
      const validImg = img && !isDisallowedEventImage(img) ? img : "";
      const fallbackUrl = `https://www.thesportsdb.com/event/${encodeURIComponent(String(ev.idEvent))}`;
      const bookingUrl = findClubTicketLink(ev.strEvent, fallbackUrl);

      out.push({
        id: `tck_sdb_${ev.idEvent}`,
        name: cleanEventText(`${ev.strEvent} · ${ev.strLeague || ev._lgLabel}`),
        location: venue,
        country: leagueCountry,
        date: formatEventDateLabel(iso),
        startIso: iso,
        price: null,
        currency: "",
        category: "Sports",
        desc: `${ev.strLeague || ev._lgLabel} fixture${ev.strVenue ? " at " + ev.strVenue : ""}. Check club portal for matchday seat availability.`,
        organizer: ev.strHomeTeam || ev.strLeague || "Official Club",
        bookingUrl,
        images: validImg ? [validImg] : [],
        imageAttribution: validImg ? "Official Match Poster (thesportsdb.com)" : "",
        verified: true,
        source: `Official Fixtures (${ev.strLeague || ev._lgLabel})`,
        availability: "Scheduled Match · Check Club",
        highlights: ["Sports", ev.strLeague || ev._lgLabel, ev.strVenue || ""].filter(Boolean),
        _sourceRank: 7,
      });
    }
  }
  return out;
}

const geoTicketMemCache = new Map();
const EVENT_NON_CITY_WORDS = /\b(concert|festival|comedy|sports|football|soccer|basketball|conference|summit|expo|show|party|dj|tickets|match|league|workshop|meetup|theatre|theater|live|jazz|gala|tech|ai|music|art|exhibition|marathon|club|rave)\b/i;

async function geocodeTicketCity(place) {
  const key = normStr(place);
  if (!key) return null;
  if (geoTicketMemCache.has(key)) return geoTicketMemCache.get(key);
  try {
    const res = await fetchWithTimeout(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(place)}&limit=3`,
      { headers: { accept: "application/json" } },
      2600
    );
    const data = await res.json();
    const feats = Array.isArray(data && data.features) ? data.features : [];
    const pick = feats.find((f) => {
      const p = f && f.properties;
      return p && ["city", "town", "village", "country", "state", "administrative", "borough", "district"].includes(String(p.type || p.osm_value || "").toLowerCase());
    }) || feats[0];
    if (pick && pick.geometry && Array.isArray(pick.geometry.coordinates)) {
      const [lng, lat] = pick.geometry.coordinates;
      const p = pick.properties || {};
      const city = p.city || p.name || String(place).split(",")[0].trim();
      const country = p.country || "";
      const slug = normStr(city).replace(/\s+/g, "-");
      const out = {
        slug,
        country,
        lat: Number(lat),
        lng: Number(lng),
        label: [city, country].filter(Boolean).join(", ") || String(place).trim(),
        isUg: /\buganda\b/i.test(country) || /\bkampala|entebbe|jinja|uganda\b/i.test(key),
        propType: String(p.type || p.osm_value || "").toLowerCase(),
        propName: String(p.name || city || ""),
      };
      geoTicketMemCache.set(key, out);
      if (geoTicketMemCache.size > 120) {
        const first = geoTicketMemCache.keys().next().value;
        if (first) geoTicketMemCache.delete(first);
      }
      return out;
    }
  } catch {
    // ignore geocoding failures
  }
  geoTicketMemCache.set(key, null);
  return null;
}

async function resolveTargetLocationAsync(q = "", location = "", dloc = "", lat = null, lng = null) {
  const locNorm = normStr(location);
  const qNorm = normStr(q);
  const dlocNorm = normStr(dloc);

  if (locNorm && CITY_PRESETS[locNorm]) return { ...CITY_PRESETS[locNorm], isDefaultBrowse: false };
  for (const [k, preset] of Object.entries(CITY_PRESETS)) {
    if (locNorm && locNorm.includes(k)) return { ...preset, isDefaultBrowse: false };
  }
  if (locNorm && locNorm.length >= 2) {
    const geo = await geocodeTicketCity(location);
    if (geo) return { ...geo, isDefaultBrowse: false };
  }

  if (!locNorm && qNorm) {
    if (CITY_PRESETS[qNorm]) return { ...CITY_PRESETS[qNorm], isDefaultBrowse: false, resolvedFromQCity: true };
    for (const [k, preset] of Object.entries(CITY_PRESETS)) {
      if (qNorm.includes(k)) return { ...preset, isDefaultBrowse: false };
    }
    if (qNorm.length >= 3 && qNorm.split(" ").length <= 3 && !EVENT_NON_CITY_WORDS.test(qNorm)) {
      const geo = await geocodeTicketCity(q);
      if (
        geo &&
        ["city", "town", "country", "state", "administrative", "borough"].includes(geo.propType) &&
        (normStr(geo.propName) === qNorm || normStr(geo.country) === qNorm)
      ) {
        return { ...geo, isDefaultBrowse: false, resolvedFromQCity: true };
      }
    }
  }

  if (dlocNorm && CITY_PRESETS[dlocNorm]) return { ...CITY_PRESETS[dlocNorm], isDefaultBrowse: true };
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const nearUg = lat >= -1.8 && lat <= 4.3 && lng >= 29.4 && lng <= 35.1;
    if (nearUg) return { ...CITY_PRESETS.uganda, isDefaultBrowse: true };
    return { slug: "", country: "", lat, lng, label: "", isUg: false, isDefaultBrowse: false };
  }
  return { ...CITY_PRESETS.uganda, isDefaultBrowse: true };
}

const WORLDWIDE_LUMA_HUBS = [
  { id: "kampala", name: "Kampala, Uganda", lat: 0.3136, lng: 32.5811, country: "Uganda" },
  { id: "nairobi", name: "Nairobi, Kenya", lat: -1.2864, lng: 36.8172, country: "Kenya" },
  { id: "london", name: "London, UK", lat: 51.5074, lng: -0.1278, country: "United Kingdom" },
  { id: "new_york", name: "New York, USA", lat: 40.7128, lng: -74.006, country: "United States" },
  { id: "san_francisco", name: "San Francisco, USA", lat: 37.7749, lng: -122.4194, country: "United States" },
  { id: "paris", name: "Paris, France", lat: 48.8566, lng: 2.3522, country: "France" },
  { id: "tokyo", name: "Tokyo, Japan", lat: 35.6762, lng: 139.6503, country: "Japan" },
  { id: "singapore", name: "Singapore", lat: 1.3521, lng: 103.8198, country: "Singapore" },
  { id: "dubai", name: "Dubai, UAE", lat: 25.2048, lng: 55.2708, country: "United Arab Emirates" },
  { id: "lagos", name: "Lagos, Nigeria", lat: 6.5244, lng: 3.3792, country: "Nigeria" },
];

export async function getLiveTickets(env, params = {}) {
  const startedAt = Date.now();
  const q = String(params.q || "").trim().slice(0, 80);
  const location = String(params.location || "").trim().slice(0, 60);
  const dateFilter = String(params.date || "").trim().slice(0, 20);
  const category = String(params.category || "All").trim().slice(0, 40);
  const dloc = String(params.dloc || "").trim().slice(0, 60);
  const lat = params.lat != null && params.lat !== "" ? Number(params.lat) : null;
  const lng = params.lng != null && params.lng !== "" ? Number(params.lng) : null;
  const refresh = params.refresh === true || params.refresh === "1";

  const preset = await resolveTargetLocationAsync(q, location, dloc, lat, lng);
  const explicitLocEntered = Boolean(location.trim());
  const strictUgandaOnly = explicitLocEntered && preset.isUg;
  const qNorm = normStr(q);
  const qIsPureCity = Boolean((qNorm && CITY_PRESETS[qNorm] && !explicitLocEntered) || (preset && preset.resolvedFromQCity && !explicitLocEntered));
  const includeWorldwideHubs = !strictUgandaOnly && !explicitLocEntered && !qIsPureCity;

  const providerTasks = [];
  const includeEastAfrica = preset.isUg || includeWorldwideHubs || /\b(uganda|kampala|entebbe|jinja|kenya|nairobi|mombasa|rwanda|kigali|tanzania|dar es salaam)\b/i.test(`${location} ${q}`);

  // 1. Mookh & 2. Ticketsasa (East Africa & Uganda Ticketing)
  if (includeEastAfrica) {
    providerTasks.push(runProviderWithCache(env, {
      id: "mookh",
      name: "Mookh Ticketing",
      method: "SSR Catalog (mookh.com)",
      scopeKey: "ea",
      timeoutMs: 4200,
      refresh,
      fetcher: fetchMookhEvents,
    }));
    providerTasks.push(runProviderWithCache(env, {
      id: "ticketsasa",
      name: "Ticketsasa",
      method: "Nuxt Event Catalog (ticketsasa.com)",
      scopeKey: "ea",
      timeoutMs: 4200,
      refresh,
      fetcher: fetchTicketsasaEvents,
    }));
  }

  // 3. Allevents City Feeds (Target city + Worldwide hubs)
  const aeCities = new Map();
  if (preset.slug) aeCities.set(preset.slug, preset.country || "Local");
  if (preset.isUg) {
    aeCities.set("kampala", "Uganda");
    aeCities.set("jinja", "Uganda");
  }
  if (includeWorldwideHubs) {
    aeCities.set("kampala", "Uganda");
    aeCities.set("jinja", "Uganda");
    aeCities.set("nairobi", "Kenya");
    aeCities.set("kigali", "Rwanda");
    aeCities.set("london", "United Kingdom");
    aeCities.set("new-york", "United States");
  }
  for (const [slug, cName] of aeCities.entries()) {
    providerTasks.push(runProviderWithCache(env, {
      id: `allevents_${slug}`,
      name: `Allevents (${slug})`,
      method: "HTML Event Feed (allevents.in)",
      scopeKey: slug,
      timeoutMs: 3800,
      refresh,
      fetcher: (ms) => fetchAlleventsCity(slug, cName, ms),
    }));
  }

  // 4. Luma Official Events API (Target coords + 10 global hubs on worldwide browse)
  const seenLumaScopes = new Set();
  const addLumaHub = (id, name, hLat, hLng, country) => {
    if (!Number.isFinite(hLat) || !Number.isFinite(hLng)) return;
    const scopeKey = `${Math.round(hLat * 10)}_${Math.round(hLng * 10)}`;
    if (seenLumaScopes.has(scopeKey)) return;
    seenLumaScopes.add(scopeKey);
    providerTasks.push(runProviderWithCache(env, {
      id: `luma_${id}`,
      name: `Luma (${name})`,
      method: "REST JSON API (api.lu.ma)",
      scopeKey,
      timeoutMs: 3800,
      refresh,
      fetcher: (ms) => fetchLumaNearby(hLat, hLng, country, ms),
    }));
  };
  addLumaHub(preset.slug || "coords", preset.label || "Target", preset.lat, preset.lng, preset.country);
  if (includeWorldwideHubs) {
    for (const hub of WORLDWIDE_LUMA_HUBS) {
      addLumaHub(hub.id, hub.name, hub.lat, hub.lng, hub.country);
    }
  }

  // 5. Meetup Community & Conferences (Kampala/queried city + global tech hub)
  const seenMeetupLocs = new Set();
  const addMeetup = (muLoc, countryLabel) => {
    if (!muLoc || seenMeetupLocs.has(muLoc)) return;
    seenMeetupLocs.add(muLoc);
    providerTasks.push(runProviderWithCache(env, {
      id: `meetup_${muLoc}`,
      name: `Meetup (${countryLabel})`,
      method: "Schema.org JSON-LD (meetup.com)",
      scopeKey: muLoc,
      timeoutMs: 3800,
      refresh,
      fetcher: (ms) => fetchMeetupCity(muLoc, countryLabel, ms),
    }));
  };
  if (preset.meetupLoc || preset.isUg) {
    addMeetup(preset.meetupLoc || "ug--Kampala", preset.country || "Uganda");
  }
  if (includeWorldwideHubs) {
    addMeetup("ug--Kampala", "Uganda");
    addMeetup("gb--London", "United Kingdom");
  }

  // 6. Official Sports Fixtures (TheSportsDB + ESPN)
  if (!strictUgandaOnly || normStr(category) === "sports" || /\b(arsenal|football|soccer|chelsea|liverpool|man|nba|match|league|sports)\b/i.test(q)) {
    providerTasks.push(runProviderWithCache(env, {
      id: "sports_fixtures",
      name: "TheSportsDB & ESPN Fixtures",
      method: "REST JSON APIs (thesportsdb.com + api.espn.com)",
      scopeKey: "global_next",
      timeoutMs: 3800,
      refresh,
      fetcher: fetchSportsFixtures,
    }));
  }

  // 7. Skiddle UK Concerts/Theatre/Comedy
  const skCities = new Set();
  if (preset.skiddleCity) skCities.add(preset.skiddleCity);
  if (includeWorldwideHubs) {
    skCities.add("London");
    skCities.add("Manchester");
  }
  for (const skCity of skCities) {
    providerTasks.push(runProviderWithCache(env, {
      id: `skiddle_${skCity.toLowerCase()}`,
      name: `Skiddle (${skCity})`,
      method: "Schema.org JSON-LD (skiddle.com)",
      scopeKey: skCity.toLowerCase(),
      timeoutMs: 3800,
      refresh,
      fetcher: (ms) => fetchSkiddleCity(skCity, ms),
    }));
  }

  const settled = await Promise.allSettled(providerTasks);
  const rawCollected = [];
  const sources = [];
  const failedSources = [];

  for (const s of settled) {
    if (s.status !== "fulfilled" || !s.value) continue;
    const pr = s.value;
    if (Array.isArray(pr.items) && pr.items.length) {
      rawCollected.push(...pr.items);
    }
    if (!pr.ok) failedSources.push(pr.name);
    sources.push({
      id: pr.id,
      name: pr.name,
      method: pr.method,
      ok: pr.ok,
      fromCache: pr.fromCache,
      staleFallback: pr.staleFallback,
      count: pr.count,
      timingMs: pr.timingMs,
      cacheTtlMs: pr.cacheTtlMs,
      ...(pr.error ? { error: pr.error } : {}),
    });
  }

  let items = dedupeVerifiedEvents(rawCollected);

  // Strict location/query/date/category filters
  const locNorm = normStr(location);
  const catNorm = normStr(category);

  items = items.filter((ev) => {
    if (strictUgandaOnly && !isStrictUgandaLocation(ev)) return false;

    if (explicitLocEntered) {
      const evLocHay = normStr(`${ev.location || ""} ${ev.country || ""}`);
      const locToks = locNorm.split(" ").filter((w) => w.length >= 3);
      if (locToks.length && !locToks.some((t) => evLocHay.includes(t))) return false;
    } else if (qIsPureCity) {
      const evLocHay = normStr(`${ev.location || ""} ${ev.country || ""} ${ev.name || ""}`);
      const cNorm = normStr(preset.country || "");
      if (!evLocHay.includes(qNorm) && (!cNorm || !evLocHay.includes(cNorm))) return false;
    } else if (qNorm) {
      const hay = normStr(`${ev.name} ${ev.location} ${ev.country || ""} ${ev.desc || ""} ${ev.category || ""} ${ev.organizer || ""} ${ev.source || ""}`);
      const toks = qNorm.split(" ").filter(Boolean);
      if (!toks.every((t) => hay.includes(t))) return false;
    }

    if (catNorm && catNorm !== "all") {
      const evCat = normStr(ev.category || "");
      const hay = normStr(`${ev.name} ${ev.desc || ""}`);
      if (!evCat.includes(catNorm) && !hay.includes(catNorm)) return false;
    }

    if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      const evIso = ev.startIso ? String(ev.startIso).slice(0, 10) : "";
      if (evIso && evIso !== dateFilter) return false;
    }

    return true;
  });

  items = sortEventsByLocationPriority(items, explicitLocEntered || qIsPureCity ? preset.label : "");

  const succeededCount = sources.filter((x) => x.ok).length;
  const allSourcesSucceeded = sources.length > 0 && failedSources.length === 0;
  const partialFailure = failedSources.length > 0 && succeededCount > 0;
  const allSourcesFailed = sources.length > 0 && succeededCount === 0 && items.length === 0;

  return {
    ok: !allSourcesFailed,
    category: "tickets",
    provider: "Mookh + Ticketsasa + Allevents + Luma + Meetup + Skiddle + Official Sports",
    areaLabel: includeWorldwideHubs && !explicitLocEntered ? "Worldwide & Uganda" : (preset.label || "Worldwide"),
    items,
    sources,
    allSourcesSucceeded,
    partialFailure,
    failedSources,
    totalTimingMs: Date.now() - startedAt,
    fetchedAt: Date.now(),
    ...(allSourcesFailed ? { error: "Unable to reach ticketing sources right now." } : {}),
  };
}
