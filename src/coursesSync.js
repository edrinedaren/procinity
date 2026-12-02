// Real external free course catalogue aggregation, normalization, caching, and verification.
// Uses only verified official APIs, CMS feeds, and server-rendered official course catalogs.

export const COURSE_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export const COURSE_CATEGORIES = [
  "Business & Entrepreneurship",
  "Technology & Programming",
  "Marketing & Communication",
  "Finance & Accounting",
  "Design & Creativity",
  "Career & Professional Skills",
  "Personal Development",
  "Education & Science",
  "Leadership & Management",
  "Data Science & Artificial Intelligence",
];

const VALID_CATEGORIES = new Set(COURSE_CATEGORIES);
const VALID_FORMATS = new Set(["video", "interactive", "reading", "mixed"]);
const _readyDbs = new WeakSet();
let _syncPromise = null;

export function isCourseSyncInProgress() {
  return !!_syncPromise;
}

export async function ensureCoursesTables(env) {
  if (!env || !env.DB || _readyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_courses (" +
        "id TEXT PRIMARY KEY," +
        "dedupe_key TEXT NOT NULL UNIQUE," +
        "provider_id TEXT NOT NULL," +
        "provider_name TEXT NOT NULL," +
        "title TEXT NOT NULL," +
        "description TEXT NOT NULL DEFAULT ''," +
        "category TEXT NOT NULL," +
        "url TEXT NOT NULL," +
        "image TEXT NOT NULL DEFAULT ''," +
        "format TEXT NOT NULL DEFAULT 'mixed'," +
        "duration TEXT NOT NULL DEFAULT ''," +
        "level TEXT NOT NULL DEFAULT ''," +
        "access_mode TEXT NOT NULL DEFAULT 'external'," +
        "can_study_inside INTEGER NOT NULL DEFAULT 0," +
        "access_reason TEXT NOT NULL DEFAULT ''," +
        "license_name TEXT NOT NULL DEFAULT ''," +
        "free_access_type TEXT NOT NULL DEFAULT 'free_open'," +
        "free_badge TEXT NOT NULL DEFAULT 'Free'," +
        "certificate_note TEXT NOT NULL DEFAULT ''," +
        "uganda_accessible INTEGER NOT NULL DEFAULT 1," +
        "skills TEXT NOT NULL DEFAULT ''," +
        "is_featured INTEGER NOT NULL DEFAULT 0," +
        "sort_score INTEGER NOT NULL DEFAULT 0," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "verified_at INTEGER NOT NULL DEFAULT 0," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_courses_active ON external_courses(status, is_featured DESC, sort_score DESC, title ASC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_courses_cat ON external_courses(status, category, sort_score DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_courses_provider ON external_courses(provider_id, status)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS course_sync_state (" +
        "provider_id TEXT PRIMARY KEY," +
        "provider_name TEXT NOT NULL," +
        "integration_method TEXT NOT NULL," +
        "status TEXT NOT NULL," +
        "detail TEXT NOT NULL DEFAULT ''," +
        "courses_count INTEGER NOT NULL DEFAULT 0," +
        "last_sync_at INTEGER NOT NULL DEFAULT 0" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS course_lessons_cache (" +
        "course_id TEXT PRIMARY KEY," +
        "lessons_json TEXT NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS course_lesson_content_cache (" +
        "cache_key TEXT PRIMARY KEY," +
        "content_json TEXT NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
  ]);

  const extraCols = [
    "can_study_inside INTEGER NOT NULL DEFAULT 0",
    "access_reason TEXT NOT NULL DEFAULT ''",
    "license_name TEXT NOT NULL DEFAULT ''",
  ];
  for (const col of extraCols) {
    try {
      await env.DB.prepare(`ALTER TABLE external_courses ADD COLUMN ${col}`).run();
    } catch (_) {}
  }

  _readyDbs.add(env.DB);
}

const REQUEST_HEADERS = {
  "user-agent": "ProcinityCoursesSync/1.0 (+https://procinity.app)",
  "accept-language": "en-US,en;q=0.9",
};

function decodeHtmlEntities(s) {
  if (!s) return "";
  const named = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    "#39": "'",
    nbsp: " ",
    ndash: "–",
    mdash: "—",
    rsquo: "’",
    lsquo: "‘",
    rdquo: "”",
    ldquo: "“",
    bull: "•",
    hellip: "…",
  };
  return String(s).replace(/&(#x?[0-9a-f]+|[a-z0-9#]+);/gi, (m, code) => {
    const lc = code.toLowerCase();
    if (lc in named) return named[lc];
    if (lc.startsWith("#x")) {
      const cp = parseInt(lc.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    if (lc.startsWith("#")) {
      const cp = parseInt(lc.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    return m;
  });
}

function cleanText(raw, maxLen = 400) {
  if (raw == null) return "";
  let s = decodeHtmlEntities(String(raw));
  s = s
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  s = decodeHtmlEntities(s).replace(/\s+/g, " ").trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen - 1).trimEnd() + "…";
  }
  return s;
}

function normalizeHttpsUrl(raw, baseOrigin = "") {
  if (typeof raw !== "string") return "";
  let s = decodeHtmlEntities(raw).trim();
  if (!s || s.length > 1000) return "";
  if (s.startsWith("//")) s = "https:" + s;
  try {
    const u = baseOrigin ? new URL(s, baseOrigin) : new URL(s);
    if (u.protocol !== "https:") return "";
    if (u.username || u.password) return "";
    const host = u.hostname.toLowerCase();
    if (
      !host ||
      !host.includes(".") ||
      host === "localhost" ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      host.startsWith("[::1]")
    ) {
      return "";
    }
    return u.href;
  } catch {
    return "";
  }
}

async function fetchJson(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: { ...REQUEST_HEADERS, accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return await res.json();
}

async function fetchText(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: { ...REQUEST_HEADERS, accept: "text/html,application/xhtml+xml,text/plain" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return await res.text();
}

async function runPool(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      try {
        results[cur] = await fn(items[cur], cur);
      } catch {
        results[cur] = null;
      }
    }
  });
  await Promise.all(workers);
  return results.filter(Boolean);
}

function extractMetaTag(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, "i");
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, "i");
  const m = html.match(re1) || html.match(re2);
  return m ? decodeHtmlEntities(m[1]).trim() : "";
}

function inferMitCategory(item) {
  const topics = (item.topics || []).map((t) => String(t.name || "").toLowerCase());
  const title = String(item.title || "").toLowerCase();
  const joined = topics.join(" | ") + " | " + title;

  if (/\b(finance|accounting|financial|corporate finance|valuation|investments)\b/.test(joined)) {
    return "Finance & Accounting";
  }
  if (/\b(ai|artificial intelligence|machine learning|deep learning|data science|analytics|neural|generative ai|statistics)\b/.test(joined)) {
    return "Data Science & Artificial Intelligence";
  }
  if (/\b(entrepreneur|new enterprises|startup|marketing|venture|business plan)\b/.test(joined)) {
    return /\b(marketing|advertising|brand)\b/.test(joined) ? "Marketing & Communication" : "Business & Entrepreneurship";
  }
  if (/\b(leadership|management|operations|organization|supply chain|strategy)\b/.test(joined)) {
    return "Leadership & Management";
  }
  if (/\b(design|architecture|cad|media|visual|urban design|graphic|art)\b/.test(joined)) {
    return "Design & Creativity";
  }
  if (/\b(how to speak|communication|writing|career|negotiation|rhetoric|public speaking)\b/.test(joined)) {
    return /\b(writing|speak|communication|media)\b/.test(joined) ? "Marketing & Communication" : "Career & Professional Skills";
  }
  if (/\b(computer science|programming|software|algorithms|python|databases|cryptography|systems)\b/.test(joined)) {
    return "Technology & Programming";
  }
  if (/\b(psychology|well-being|ethics|philosophy|cognitive)\b/.test(joined)) {
    return "Personal Development";
  }
  return "Education & Science";
}

function inferMitFormat(features) {
  const f = (features || []).map((x) => String(x).toLowerCase());
  const hasVideo = f.some((x) => x.includes("video"));
  const hasText = f.some((x) => x.includes("notes") || x.includes("reading") || x.includes("problem") || x.includes("assignment"));
  if (hasVideo && hasText) return "mixed";
  if (hasVideo) return "video";
  return "reading";
}

async function resolveMitVideoGalleryUrl(courseUrl) {
  const base = String(courseUrl || "").replace(/\/+$/, "");
  if (!base) return "";
  for (const cand of [`${base}/video_galleries/lecture-videos/data.json`, `${base}/video_galleries/video-tutorials/data.json`]) {
    try {
      const j = await fetchJson(cand, 5500);
      if (Array.isArray(j?.videos) && j.videos.some((v) => /^[A-Za-z0-9_-]{11}$/.test(v?.video_metadata?.youtube_id || ""))) {
        return cand;
      }
    } catch {}
  }
  try {
    const html = await fetchText(`${base}/`, 5500);
    const vgLinks = [...new Set([...html.matchAll(/href="(\/courses\/[^"]*video_galleries\/[^"]+)"/gi)].map((m) => m[1]))];
    for (const l of vgLinks.slice(0, 3)) {
      const cand = `https://ocw.mit.edu${l.replace(/\/+$/, "")}/data.json`;
      try {
        const j = await fetchJson(cand, 5500);
        if (Array.isArray(j?.videos) && j.videos.some((v) => /^[A-Za-z0-9_-]{11}$/.test(v?.video_metadata?.youtube_id || ""))) {
          return cand;
        }
      } catch {}
    }
  } catch {}
  return "";
}

async function fetchMitOcwCourses() {
  const urls = [
    "https://api.learn.mit.edu/api/v1/learning_resources/?resource_type=course&offered_by=ocw&free=true&sortby=-views&limit=35",
    "https://api.learn.mit.edu/api/v1/learning_resources/?resource_type=course&offered_by=ocw&free=true&topic=675&sortby=-views&limit=8",
    "https://api.learn.mit.edu/api/v1/learning_resources/?resource_type=course&offered_by=ocw&free=true&topic=684&sortby=-views&limit=14",
    "https://api.learn.mit.edu/api/v1/learning_resources/?resource_type=course&offered_by=ocw&free=true&topic=725&sortby=-views&limit=6",
  ];
  const pages = await Promise.all(urls.map((u) => fetchJson(u, 11000).catch(() => null)));
  const seen = new Set();
  const candidates = [];

  for (const page of pages) {
    if (!page || !Array.isArray(page.results)) continue;
    for (const r of page.results) {
      if (r.free !== true) continue;
      const courseUrl = normalizeHttpsUrl(r.url);
      if (!courseUrl || !courseUrl.includes("ocw.mit.edu")) continue;
      if (seen.has(courseUrl)) continue;
      seen.add(courseUrl);

      const title = cleanText(r.title, 160);
      const description = cleanText(r.description || r.full_description, 320);
      if (!title || !description) continue;

      const image = normalizeHttpsUrl(r.image?.url || "", "https://ocw.mit.edu");
      const category = inferMitCategory(r);
      const format = inferMitFormat(r.course_feature);
      const rawDuration = cleanText(r.duration, 40);
      const duration = rawDuration || (r.min_weeks && r.max_weeks ? `${r.min_weeks}–${r.max_weeks} weeks` : (r.min_weeks ? `${r.min_weeks} weeks` : ""));
      const topics = (r.topics || []).map((t) => cleanText(t.name, 40)).filter(Boolean);
      const hasVideoFeature = (r.course_feature || []).some((f) => String(f).toLowerCase().includes("video"));

      candidates.push({
        id: `mitocw_${r.id}`,
        provider_id: "mit_ocw",
        provider_name: "MIT OpenCourseWare",
        title,
        description,
        category,
        url: courseUrl,
        image,
        format,
        duration,
        level: cleanText(r.runs?.[0]?.level?.[0]?.name || "", 40),
        hasVideoFeature,
        free_access_type: "free_open",
        free_badge: "Free",
        certificate_note: "No certificate awarded. 100% free open courseware without registration (CC BY-NC-SA 4.0).",
        uganda_accessible: 1,
        skills: topics.slice(0, 6).join(", "),
        is_featured: r.id === 13920 || r.id === 22370 ? 1 : 0,
        sort_score: Math.round(Number(r.views || 0) / 1000) + 50,
      });
    }
  }

  const top = candidates.slice(0, 28);
  await runPool(top, 6, async (c) => {
    const gallery = c.hasVideoFeature ? await resolveMitVideoGalleryUrl(c.url) : "";
    c.can_study_inside = gallery ? 1 : 0;
    c.access_mode = gallery ? "inside" : "external";
    c.license_name = "CC BY-NC-SA 4.0";
    c.access_reason = gallery
      ? "Includes licensed MIT OpenCourseWare lecture videos and transcripts you can study inside Procinity."
      : "Learning takes place on MIT OpenCourseWare (readings, syllabus, and problem sets without an embeddable video gallery).";
    delete c.hasVideoFeature;
    return c;
  });
  return top;
}

const OPENSTAX_CATEGORY_BY_SLUG = {
  "entrepreneurship": "Business & Entrepreneurship",
  "introduction-business": "Business & Entrepreneurship",
  "business-ethics": "Business & Entrepreneurship",
  "principles-finance": "Finance & Accounting",
  "principles-financial-accounting": "Finance & Accounting",
  "principles-managerial-accounting": "Finance & Accounting",
  "principles-economics-3e": "Finance & Accounting",
  "principles-marketing": "Marketing & Communication",
  "organizational-behavior": "Leadership & Management",
  "principles-management": "Leadership & Management",
  "introduction-python-programming": "Technology & Programming",
  "principles-data-science": "Data Science & Artificial Intelligence",
  "introductory-statistics-2e": "Data Science & Artificial Intelligence",
  "psychology-2e": "Personal Development",
  "college-success": "Career & Professional Skills",
  "workplace-software-skills": "Career & Professional Skills",
  "biology-2e": "Education & Science",
  "chemistry-2e": "Education & Science",
  "university-physics-volume-1": "Education & Science",
};

async function fetchOpenStaxCourses() {
  const [booksResp, pagesResp] = await Promise.all([
    fetchJson("https://openstax.org/apps/cms/api/books/?format=json", 11000),
    fetchJson("https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&fields=title,slug,description,cover_url&limit=150", 11000),
  ]);

  const descBySlug = new Map();
  for (const item of pagesResp?.items || []) {
    const slug = item?.meta?.slug;
    if (slug) {
      descBySlug.set(slug, cleanText(item.description, 320));
    }
  }

  const out = [];
  for (const b of booksResp?.books || []) {
    if (b.book_state !== "live") continue;
    const rawSlug = String(b.slug || "").replace(/^books\//, "");
    const mappedCategory = OPENSTAX_CATEGORY_BY_SLUG[rawSlug];
    if (!mappedCategory) continue;

    const title = cleanText(b.title, 160);
    const description = descBySlug.get(rawSlug) || cleanText(b.salesforce_name, 260);
    const url = normalizeHttpsUrl(b.webview_rex_link || `https://openstax.org/details/books/${rawSlug}`);
    const image = normalizeHttpsUrl(b.cover_url || "");
    if (!title || !description || !url) continue;

    out.push({
      id: `openstax_${b.id}`,
      provider_id: "openstax",
      provider_name: "OpenStax (Rice University)",
      title,
      description,
      category: mappedCategory,
      url,
      image,
      format: "reading",
      duration: "",
      level: "",
      access_mode: "inside",
      can_study_inside: 1,
      license_name: "CC BY 4.0",
      access_reason: "Includes peer-reviewed CC BY 4.0 chapters you can read directly inside Procinity.",
      free_access_type: "free_open",
      free_badge: "Free",
      certificate_note: "No certificate awarded. 100% free peer-reviewed open textbook without registration (CC BY 4.0).",
      uganda_accessible: 1,
      skills: [...(b.subjects || []), ...(b.subject_categories || [])].slice(0, 5).join(", "),
      is_featured: rawSlug === "entrepreneurship" ? 1 : 0,
      sort_score: 75,
    });
  }
  return out;
}

const CS50_TRACKS = [
  { slug: "x", id: "harvard_cs50_x", category: "Technology & Programming", featured: 1, skills: "C, Python, SQL, HTML, CSS, JavaScript, Algorithms" },
  { slug: "python", id: "harvard_cs50_python", category: "Technology & Programming", featured: 0, skills: "Python, Functions, Unit Tests, File I/O, OOP" },
  { slug: "web", id: "harvard_cs50_web", category: "Technology & Programming", featured: 0, skills: "Python, Django, JavaScript, HTML, CSS, SQL" },
  { slug: "sql", id: "harvard_cs50_sql", category: "Technology & Programming", featured: 0, skills: "SQL, SQLite, PostgreSQL, MySQL, Schema Design" },
  { slug: "ai", id: "harvard_cs50_ai", category: "Data Science & Artificial Intelligence", featured: 0, skills: "Artificial Intelligence, Search, Machine Learning, Neural Networks, Python" },
];

async function fetchHarvardCourses() {
  const out = [];

  // 1. CS50 OpenCourseWare tracks (free CS50 certificate via Harvard/CS50)
  const cs50Results = await runPool(CS50_TRACKS, 3, async (t) => {
    const pageUrl = `https://cs50.harvard.edu/${t.slug}/`;
    const html = await fetchText(pageUrl, 8000);
    const rawTitle = (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || "";
    const title = cleanText(rawTitle.replace(/\s*[-|]\s*CS50.*$/i, "").trim() || rawTitle, 160);
    const desc = cleanText(
      extractMetaTag(html, "property", "og:description") ||
        extractMetaTag(html, "name", "description"),
      320
    );
    const img = normalizeHttpsUrl(extractMetaTag(html, "property", "og:image"), "https://cs50.harvard.edu");
    if (!title || !desc) return null;
    return {
      id: t.id,
      provider_id: "harvard_cs50",
      provider_name: "Harvard University (CS50)",
      title: title === "CS50x 2026" ? "CS50x: Introduction to Computer Science" : title,
      description: desc,
      category: t.category,
      url: pageUrl,
      image: img,
      format: "mixed",
      duration: "",
      level: "",
      access_mode: "inside",
      can_study_inside: 1,
      license_name: "CC BY-NC-SA 4.0",
      access_reason: "Includes licensed CS50 lecture videos plus official notes, slides, and problem set links inside Procinity.",
      free_access_type: "free_with_free_cert",
      free_badge: "Free + Cert",
      certificate_note: "Free CS50 Certificate upon scoring 70%+ on problem sets and final project on cs50.harvard.edu. Optional paid edX verified certificate also available.",
      uganda_accessible: 1,
      skills: t.skills,
      is_featured: t.featured,
      sort_score: 120,
    };
  });
  out.push(...cs50Results);

  // 2. Harvard PLL Free Catalog (Free audit; optional paid edX verified certificates explicitly disclosed)
  const pllSubjects = [
    { slug: "business", fallbackCat: "Business & Entrepreneurship", limit: 6 },
    { slug: "data-science", fallbackCat: "Data Science & Artificial Intelligence", limit: 5 },
    { slug: "education", fallbackCat: "Education & Science", limit: 3 },
  ];

  const seenPll = new Set();
  for (const subj of pllSubjects) {
    try {
      const html = await fetchText(`https://pll.harvard.edu/subject/${subj.slug}/free`, 10000);
      const articles = html.match(/<article[\s\S]*?<\/article>/gi) || [];
      let added = 0;
      for (const art of articles) {
        if (added >= subj.limit) break;
        const price = (art.match(/data-course-price\s*=\s*"([^"]*)"/i) || [])[1] || "";
        if (price !== "0.00") continue;

        const name = cleanText((art.match(/data-course-name\s*=\s*"([^"]*)"/i) || [])[1], 160);
        if (!name || /^CS50/i.test(name)) continue;

        const href = (art.match(/href="(\/course\/[^"]+)"/i) || [])[1] || "";
        const courseUrl = normalizeHttpsUrl(href, "https://pll.harvard.edu");
        if (!courseUrl || seenPll.has(courseUrl)) continue;
        seenPll.add(courseUrl);

        const summaryMatch = art.match(/text-teaser[\s\S]*?<div class="field__item">([\s\S]*?)<\/div>/i);
        const description = cleanText(summaryMatch?.[1] || "", 320);
        if (!description) continue;

        const rawCertPrice = (art.match(/data-course-certificate-price\s*=\s*"([^"]*)"/i) || [])[1] || "";
        const certNum = Number(rawCertPrice);
        const platform = cleanText((art.match(/data-course-platform\s*=\s*"([^"]*)"/i) || [])[1] || "edX", 30);
        const rawLen = cleanText((art.match(/data-course-length\s*=\s*"([^"]*)"/i) || [])[1], 40);
        const duration = rawLen ? rawLen.replace(/(\d)(weeks?|days?|months?|hours?)/i, "$1 $2") : "";
        const diff = cleanText((art.match(/data-course-difficulty\s*=\s*"([^"]*)"/i) || [])[1], 30);
        const level = diff ? diff.charAt(0).toUpperCase() + diff.slice(1) : "";
        const rawImg = (art.match(/<img[^>]+src="([^"]+)"/i) || [])[1] || "";
        const image = normalizeHttpsUrl(rawImg, "https://pll.harvard.edu");

        let cat = subj.fallbackCat;
        if (/leadership|management|remote work/i.test(name)) cat = "Leadership & Management";
        else if (/happiness/i.test(name)) cat = "Personal Development";
        else if (/entrepreneur/i.test(name)) cat = "Business & Entrepreneurship";

        const hasPaidCert = Number.isFinite(certNum) && certNum > 0;
        out.push({
          id: `harvard_pll_${href.split("/").pop().replace(/[^a-z0-9_-]/gi, "_").slice(0, 48)}`,
          provider_id: "harvard_pll",
          provider_name: "Harvard University",
          title: name,
          description,
          category: cat,
          url: courseUrl,
          image,
          format: "mixed",
          duration,
          level,
          access_mode: "external",
          can_study_inside: 0,
          license_name: `${platform} Platform`,
          access_reason: `Learning takes place on ${platform} (provider enrollment and framing restrictions prohibit in-app embedding).`,
          free_access_type: hasPaidCert ? "free_audit_paid_cert" : "free_open",
          free_badge: hasPaidCert ? "Free Audit" : "Free",
          certificate_note: hasPaidCert
            ? `Free to audit learning materials; optional verified certificate costs $${certNum.toFixed(0)} USD on ${platform}.`
            : "No paid certificate required; free course access.",
          uganda_accessible: 1,
          skills: cleanText((art.match(/data-item-category2\s*=\s*"([^"]*)"/i) || [])[1] || subj.slug, 80),
          is_featured: 0,
          sort_score: 90,
        });
        added++;
      }
    } catch {
      // ignore single subject error
    }
  }
  return out;
}

const YALE_CURATED_PATHS = [
  { path: "/economics/econ-252", cat: "Finance & Accounting", featured: 1, skills: "Financial Markets, Risk Management, Behavioral Finance, Banking" },
  { path: "/philosophy/phil-181", cat: "Personal Development", featured: 0, skills: "Moral Psychology, Human Flourishing, Ethics, Decision Making" },
  { path: "/psychology/psyc-123", cat: "Personal Development", featured: 0, skills: "Psychology, Nutrition, Behavior, Public Health" },
  { path: "/economics/econ-159", cat: "Business & Entrepreneurship", featured: 0, skills: "Game Theory, Strategic Thinking, Auctions, Bargaining" },
  { path: "/political-science/plsc-270", cat: "Leadership & Management", featured: 0, skills: "Capitalism, Governance, Globalization, Financial Crises" },
  { path: "/biomedical-engineering/beng-100", cat: "Education & Science", featured: 0, skills: "Biomedical Engineering, Medical Imaging, Biomechanics" },
  { path: "/environmental-studies/evst-255", cat: "Education & Science", featured: 0, skills: "Environmental Policy, Sustainability, Climate Law" },
];

async function fetchYaleOycCourses() {
  const out = await runPool(YALE_CURATED_PATHS, 3, async (item) => {
    const pageUrl = `https://oyc.yale.edu${item.path}`;
    const html = await fetchText(pageUrl, 9000);
    const h1 = cleanText((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "", 160);
    const titleRaw = h1 || cleanText((html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1].replace(/\s*\|\s*Open Yale Courses.*/i, ""), 160);
    const title = titleRaw.replace(/^[A-Z]{3,5}\s*\d+[A-Z]?:\s*/i, "").trim();
    const aboutBlock = (html.match(/About the Course[\s\S]{0,1800}/i) || [])[0] || "";
    const pMatch = aboutBlock.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const desc = cleanText(pMatch?.[1] || aboutBlock.replace(/About the Course/i, ""), 320);
    const rawImg = extractMetaTag(html, "property", "og:image") || (html.match(/<img[^>]+src="(\/sites\/default\/files\/[^"]+)"/i) || [])[1] || "";
    const image = normalizeHttpsUrl(rawImg, "https://oyc.yale.edu");
    if (!title || !desc) return null;

    return {
      id: `yale_${item.path.split("/").pop()}`,
      provider_id: "yale_oyc",
      provider_name: "Yale University (Open Yale Courses)",
      title,
      description: desc,
      category: item.cat,
      url: pageUrl,
      image,
      format: "mixed",
      duration: "",
      level: "",
      access_mode: "inside",
      can_study_inside: 1,
      license_name: "CC BY-NC-SA 3.0",
      access_reason: "Includes licensed Open Yale Courses video lectures and transcripts you can study inside Procinity.",
      free_access_type: "free_open",
      free_badge: "Free",
      certificate_note: "No certificate or academic credit awarded. 100% free video lectures, transcripts, and readings without registration.",
      uganda_accessible: 1,
      skills: item.skills,
      is_featured: item.featured,
      sort_score: 85,
    };
  });
  return out;
}

const SAYLOR_TARGETS = [
  { slug: "bus101", cat: "Business & Entrepreneurship", skills: "Business Fundamentals, Strategy, Operations, Entrepreneurship" },
  { slug: "bus103", cat: "Finance & Accounting", skills: "Financial Accounting, Balance Sheet, Income Statement, Cash Flows" },
  { slug: "bus202", cat: "Finance & Accounting", skills: "Corporate Finance, Valuation, Capital Budgeting, Risk" },
  { slug: "bus203", cat: "Marketing & Communication", skills: "Marketing Strategy, Consumer Behavior, Branding, Pricing" },
  { slug: "bus208", cat: "Leadership & Management", skills: "Management Principles, Planning, Leading Teams, Control" },
  { slug: "bus209", cat: "Leadership & Management", skills: "Organizational Behavior, Team Dynamics, Leadership" },
  { slug: "prdv008", cat: "Marketing & Communication", skills: "Presentations, Public Speaking, Audience Communication" },
  { slug: "prdv002", cat: "Career & Professional Skills", skills: "Professional Writing, Workplace Communication" },
  { slug: "prdv102", cat: "Career & Professional Skills", skills: "Resume Writing, Career Applications, Job Search" },
  { slug: "prdv103", cat: "Career & Professional Skills", skills: "Interviewing Skills, Career Readiness" },
  { slug: "prdv005", cat: "Personal Development", skills: "Time Management, Stress Management, Productivity" },
  { slug: "cs105", cat: "Technology & Programming", skills: "Python Programming, Data Types, Control Flow, Functions" },
  { slug: "cs205", cat: "Data Science & Artificial Intelligence", skills: "Artificial Intelligence, Machine Learning Applications" },
];

async function fetchSaylorCourses() {
  return await runPool(SAYLOR_TARGETS, 4, async (item) => {
    const pageUrl = `https://learn.saylor.org/course/${item.slug}`;
    const html = await fetchText(pageUrl, 9000);
    const rawTitle = cleanText((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || "", 160);
    const title = rawTitle.replace(/\s*\|\s*Saylor Academy.*$/i, "").trim();
    const plain = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    const hoursMatch = plain.match(/Time:\s*(\d+\s*hours?)/i);
    const duration = hoursMatch ? cleanText(hoursMatch[1], 30) : "";

    let desc = "";
    const introIdx = plain.indexOf("Free Certificate");
    if (introIdx !== -1) {
      let rawChunk = plain.slice(introIdx + "Free Certificate".length, introIdx + 800);
      rawChunk = rawChunk
        .replace(/Select activity\s*Enroll me in this course\s*Enroll Me in This Course\s*Confirm on the next page/gi, " ")
        .replace(/Select activity\s*Introduction to Course/gi, " ")
        .replace(/Select activity/gi, " ");
      desc = cleanText(rawChunk.split(/Course Syllabus|Unit 1:|Read more/i)[0], 300);
    }
    if (!desc || desc.length < 40) {
      desc = cleanText(extractMetaTag(html, "name", "description") || extractMetaTag(html, "property", "og:description"), 300);
    }
    const image = normalizeHttpsUrl(extractMetaTag(html, "property", "og:image"), "https://learn.saylor.org");
    if (!title || !desc) return null;

    return {
      id: `saylor_${item.slug}`,
      provider_id: "saylor",
      provider_name: "Saylor Academy",
      title,
      description: desc,
      category: item.cat,
      url: pageUrl,
      image,
      format: "mixed",
      duration,
      level: "",
      access_mode: "external",
      can_study_inside: 0,
      license_name: "Saylor Academy LMS",
      access_reason: "Quizzes, graded exams, and free Certificates of Completion are completed directly on Saylor Academy's learning portal.",
      free_access_type: "free_with_free_cert",
      free_badge: "Free + Cert",
      certificate_note: "Free Certificate of Completion included on Saylor Academy. Optional $5–$25 online proctoring fee applies only if taking an exam for college credit.",
      uganda_accessible: 1,
      skills: item.skills,
      is_featured: 0,
      sort_score: 70,
    };
  });
}

const FCC_TARGETS = [
  { key: "responsive-web-design-v9", cat: "Design & Creativity", featured: 1, skills: "HTML5, CSS3, Flexbox, CSS Grid, Responsive Design, Accessibility" },
  { key: "javascript-v9", cat: "Technology & Programming", featured: 0, skills: "JavaScript, Algorithms, Data Structures, DOM, Functional Programming" },
  { key: "python-v9", cat: "Technology & Programming", featured: 0, skills: "Python, Loops, OOP, Debugging, Software Fundamentals" },
  { key: "relational-databases-v9", cat: "Technology & Programming", featured: 0, skills: "PostgreSQL, SQL, Bash, Git, Linux Command Line" },
  { key: "back-end-development-and-apis-v9", cat: "Technology & Programming", featured: 0, skills: "Node.js, Express, REST APIs, MongoDB" },
  { key: "data-analysis-with-python", cat: "Data Science & Artificial Intelligence", featured: 0, skills: "NumPy, Pandas, Matplotlib, Data Cleaning, Python" },
  { key: "machine-learning-with-python", cat: "Data Science & Artificial Intelligence", featured: 0, skills: "TensorFlow, Neural Networks, NLP, Machine Learning" },
  { key: "foundational-c-sharp-with-microsoft", cat: "Technology & Programming", featured: 0, skills: "C#, .NET, Variables, Methods, Debugging" },
];

async function fetchFreeCodeCampCourses() {
  const intro = await fetchJson("https://raw.githubusercontent.com/freeCodeCamp/freeCodeCamp/main/client/i18n/locales/english/intro.json", 10000);
  const ogImg = "https://cdn.freecodecamp.org/platform/universal/fcc_meta_1920X1080-indigo.png";

  const results = await runPool(FCC_TARGETS, 4, async (t) => {
    const entry = intro?.[t.key];
    if (!entry) return null;
    const url = `https://www.freecodecamp.org/learn/${t.key}/`;
    const head = await fetch(url, { method: "HEAD", headers: REQUEST_HEADERS, signal: AbortSignal.timeout(7000) });
    if (!head.ok) return null;

    const title = cleanText(entry.title, 160);
    const introParts = Array.isArray(entry.intro) ? entry.intro.join(" ") : String(entry.intro || "");
    const description = cleanText(introParts, 320);
    if (!title || !description) return null;

    return {
      id: `fcc_${t.key.replace(/[^a-z0-9]/gi, "_")}`,
      provider_id: "freecodecamp",
      provider_name: "freeCodeCamp",
      title,
      description,
      category: t.cat,
      url,
      image: ogImg,
      format: "interactive",
      duration: "",
      level: "",
      access_mode: "external",
      can_study_inside: 0,
      license_name: "freeCodeCamp Platform",
      access_reason: "Interactive coding challenges and certification projects run directly on freeCodeCamp.org (third-party framing is blocked by provider policy).",
      free_access_type: "free_with_free_cert",
      free_badge: "Free + Cert",
      certificate_note: "100% free interactive coding curriculum and free verified certification upon completing required projects on freeCodeCamp.org.",
      uganda_accessible: 1,
      skills: t.skills,
      is_featured: t.featured,
      sort_score: 95,
    };
  });
  return results;
}

const GOOGLE_TARGETS = [
  { id: "google_mlcc", url: "https://developers.google.com/machine-learning/crash-course", cat: "Data Science & Artificial Intelligence", format: "mixed", featured: 1, skills: "Machine Learning, Linear Regression, Classification, Neural Networks, Embeddings" },
  { id: "google_android", url: "https://developer.android.com/courses/android-basics-compose/course", cat: "Technology & Programming", format: "interactive", featured: 0, skills: "Kotlin, Jetpack Compose, Android Development, Mobile UI" },
  { id: "google_tech_writing", url: "https://developers.google.com/tech-writing", cat: "Career & Professional Skills", format: "reading", featured: 0, skills: "Technical Writing, Engineering Documentation, Clear Editing" },
  { id: "google_web_design", url: "https://web.dev/learn/design", cat: "Design & Creativity", format: "reading", featured: 0, skills: "Responsive Design, Typography, Media Queries, Layouts" },
  { id: "google_web_a11y", url: "https://web.dev/learn/accessibility", cat: "Design & Creativity", format: "reading", featured: 0, skills: "Accessibility, ARIA, Keyboard Navigation, Inclusive UI" },
  { id: "google_web_css", url: "https://web.dev/learn/css", cat: "Design & Creativity", format: "interactive", featured: 0, skills: "CSS, Box Model, Flexbox, Grid, Selectors" },
  { id: "google_web_js", url: "https://web.dev/learn/javascript", cat: "Technology & Programming", format: "interactive", featured: 0, skills: "JavaScript, Functions, Objects, Arrays, Async Programming" },
];

async function fetchGoogleCourses() {
  return await runPool(GOOGLE_TARGETS, 4, async (item) => {
    const html = await fetchText(item.url, 8000);
    const rawTitle = extractMetaTag(html, "property", "og:title") || (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || "";
    const title = cleanText(rawTitle.replace(/\s*\|\s*(Google for Developers|Android Developers|web\.dev).*$/i, "").trim(), 160);
    let description = cleanText(
      extractMetaTag(html, "property", "og:description") || extractMetaTag(html, "name", "description"),
      320
    );
    if (!description) {
      const heroMatch = html.match(/Google['’]s fast-paced, practical introduction[^<."']{10,260}\./i) ||
        html.match(/<div[^>]+class="[^"]*hero[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
      description = cleanText(heroMatch ? (heroMatch[1] || heroMatch[0]) : "", 320);
    }
    let image = normalizeHttpsUrl(extractMetaTag(html, "property", "og:image"), item.url);
    if (image) {
      try {
        const ir = await fetch(image, { method: "HEAD", headers: REQUEST_HEADERS, signal: AbortSignal.timeout(4000) });
        if (!ir.ok) image = "";
      } catch {
        image = "";
      }
    }
    if (!image) {
      const pageImgs = [...html.matchAll(/<img[^>]+src=["']([^"']+\.(?:png|jpg|jpeg|webp))["']/gi)].map((m) => normalizeHttpsUrl(m[1], item.url)).filter(Boolean);
      const preferred = pageImgs.find((u) => /MLCC_Neural_Nets|MLCC_Linear_Regression/i.test(u)) || pageImgs.find((u) => !/_36\.png/i.test(u));
      if (preferred) image = preferred;
    }
    if (!title || !description) return null;

    return {
      id: item.id,
      provider_id: "google_learn",
      provider_name: item.url.includes("web.dev") ? "Google (web.dev)" : item.url.includes("android.com") ? "Google (Android Developers)" : "Google for Developers",
      title: title === "Machine Learning" ? "Machine Learning Crash Course" : title,
      description,
      category: item.cat,
      url: item.url,
      image,
      format: item.format,
      duration: "",
      level: "",
      access_mode: "external",
      can_study_inside: 0,
      license_name: "Google Developers",
      access_reason: "Interactive exercises and lessons take place directly on Google's official learning platform (framing is restricted by provider policy).",
      free_access_type: "free_open",
      free_badge: "Free",
      certificate_note: "100% free official Google developer training without registration payment or paid certificate fees.",
      uganda_accessible: 1,
      skills: item.skills,
      is_featured: item.featured,
      sort_score: 92,
    };
  });
}

async function upsertProviderCourses(env, providerMeta, courses, now) {
  const valid = [];
  const seenKeys = new Set();

  for (const c of courses) {
    if (!c || !c.id || !c.title || !c.description) continue;
    const url = normalizeHttpsUrl(c.url);
    if (!url) continue;
    const category = VALID_CATEGORIES.has(c.category) ? c.category : "Education & Science";
    const format = VALID_FORMATS.has(c.format) ? c.format : "mixed";
    const dedupeKey = url.toLowerCase().replace(/\/+$/, "");
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    valid.push({
      ...c,
      url,
      image: normalizeHttpsUrl(c.image || ""),
      category,
      format,
      dedupe_key: dedupeKey,
    });
  }

  if (valid.length > 0) {
    const stmts = [
      env.DB.prepare("UPDATE external_courses SET status='inactive', updated_at=? WHERE provider_id=?").bind(now, providerMeta.provider_id),
    ];
    for (const c of valid) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO external_courses (" +
            "id, dedupe_key, provider_id, provider_name, title, description, category, url, image," +
            "format, duration, level, access_mode, can_study_inside, access_reason, license_name," +
            "free_access_type, free_badge, certificate_note," +
            "uganda_accessible, skills, is_featured, sort_score, status, verified_at, updated_at" +
          ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?) " +
          "ON CONFLICT(dedupe_key) DO UPDATE SET " +
            "provider_id=excluded.provider_id," +
            "provider_name=excluded.provider_name," +
            "title=excluded.title," +
            "description=excluded.description," +
            "category=excluded.category," +
            "url=excluded.url," +
            "image=excluded.image," +
            "format=excluded.format," +
            "duration=excluded.duration," +
            "level=excluded.level," +
            "access_mode=excluded.access_mode," +
            "can_study_inside=excluded.can_study_inside," +
            "access_reason=excluded.access_reason," +
            "license_name=excluded.license_name," +
            "free_access_type=excluded.free_access_type," +
            "free_badge=excluded.free_badge," +
            "certificate_note=excluded.certificate_note," +
            "uganda_accessible=excluded.uganda_accessible," +
            "skills=excluded.skills," +
            "is_featured=excluded.is_featured," +
            "sort_score=excluded.sort_score," +
            "status='active'," +
            "verified_at=excluded.verified_at," +
            "updated_at=excluded.updated_at"
        ).bind(
          c.id,
          c.dedupe_key,
          c.provider_id,
          c.provider_name,
          c.title,
          c.description,
          c.category,
          c.url,
          c.image,
          c.format,
          c.duration || "",
          c.level || "",
          c.access_mode || (c.can_study_inside ? "inside" : "external"),
          c.can_study_inside ? 1 : 0,
          c.access_reason || "",
          c.license_name || "",
          c.free_access_type,
          c.free_badge,
          c.certificate_note,
          c.uganda_accessible ? 1 : 0,
          c.skills || "",
          c.is_featured ? 1 : 0,
          c.sort_score || 50,
          now,
          now
        )
      );
    }
    await env.DB.batch(stmts);
  }

  await env.DB.prepare(
    "INSERT INTO course_sync_state (provider_id, provider_name, integration_method, status, detail, courses_count, last_sync_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?) " +
    "ON CONFLICT(provider_id) DO UPDATE SET " +
      "provider_name=excluded.provider_name," +
      "integration_method=excluded.integration_method," +
      "status=excluded.status," +
      "detail=excluded.detail," +
      "courses_count=excluded.courses_count," +
      "last_sync_at=excluded.last_sync_at"
  )
    .bind(
      providerMeta.provider_id,
      providerMeta.provider_name,
      providerMeta.integration_method,
      valid.length > 0 ? "connected" : "error",
      valid.length > 0 ? `Synced ${valid.length} verified courses` : (providerMeta.error || "No courses returned"),
      valid.length,
      now
    )
    .run();

  return valid.length;
}

export async function syncCourses(env, { force = false } = {}) {
  if (!env || !env.DB) return { ok: false, skipped: true };
  await ensureCoursesTables(env);

  if (!force) {
    const row = await env.DB.prepare("SELECT MAX(last_sync_at) AS last_sync_at FROM course_sync_state").first();
    const last = Number(row?.last_sync_at || 0);
    if (last && Date.now() - last < COURSE_SYNC_INTERVAL_MS) {
      return { ok: true, cached: true, last_sync_at: last };
    }
  }

  if (_syncPromise) return _syncPromise;

  _syncPromise = (async () => {
    const now = Date.now();
    const providers = [
      { provider_id: "mit_ocw", provider_name: "MIT OpenCourseWare", integration_method: "api", fn: fetchMitOcwCourses },
      { provider_id: "openstax", provider_name: "OpenStax (Rice University)", integration_method: "cms_api", fn: fetchOpenStaxCourses },
      { provider_id: "harvard", provider_name: "Harvard University (CS50 & PLL)", integration_method: "official_catalog", fn: fetchHarvardCourses },
      { provider_id: "yale_oyc", provider_name: "Yale University (Open Yale Courses)", integration_method: "official_catalog", fn: fetchYaleOycCourses },
      { provider_id: "saylor", provider_name: "Saylor Academy", integration_method: "official_catalog", fn: fetchSaylorCourses },
      { provider_id: "freecodecamp", provider_name: "freeCodeCamp", integration_method: "official_repo_json", fn: fetchFreeCodeCampCourses },
      { provider_id: "google_learn", provider_name: "Google Official Learning", integration_method: "official_pages", fn: fetchGoogleCourses },
    ];

    const summary = {};
    await Promise.all(
      providers.map(async (p) => {
        try {
          const items = await p.fn();
          if (p.provider_id === "harvard") {
            const cs50Items = items.filter((x) => x.provider_id === "harvard_cs50");
            const pllItems = items.filter((x) => x.provider_id === "harvard_pll");
            summary.harvard_cs50 = await upsertProviderCourses(
              env,
              { provider_id: "harvard_cs50", provider_name: "Harvard University (CS50)", integration_method: "official_pages" },
              cs50Items,
              now
            );
            summary.harvard_pll = await upsertProviderCourses(
              env,
              { provider_id: "harvard_pll", provider_name: "Harvard University (PLL Free Catalog)", integration_method: "official_catalog" },
              pllItems,
              now
            );
          } else {
            summary[p.provider_id] = await upsertProviderCourses(env, p, items, now);
          }
        } catch (err) {
          summary[p.provider_id] = 0;
          await env.DB.prepare(
            "INSERT INTO course_sync_state (provider_id, provider_name, integration_method, status, detail, courses_count, last_sync_at) " +
            "VALUES (?, ?, ?, 'error', ?, 0, ?) " +
            "ON CONFLICT(provider_id) DO UPDATE SET status='error', detail=excluded.detail, last_sync_at=excluded.last_sync_at"
          )
            .bind(p.provider_id, p.provider_name, p.integration_method, cleanText(err?.message || "Sync failed", 200), now)
            .run();
        }
      })
    );

    // Record honestly investigated providers that cannot be dynamically integrated
    const unavailable = [
      [
        "openlearn",
        "OpenLearn (The Open University)",
        "blocked_bot_protection",
        "unavailable",
        "OpenLearn enforces Cloudflare anti-bot challenge (HTTP 403) on automated server requests.",
      ],
      [
        "khan_academy",
        "Khan Academy",
        "api_deprecated",
        "unavailable",
        "Khan Academy deprecated its public API (HTTP 410 API removed) and uses client-rendered pages without server metadata.",
      ],
    ];
    await env.DB.batch(
      unavailable.map(([pid, pname, method, status, detail]) =>
        env.DB.prepare(
          "INSERT INTO course_sync_state (provider_id, provider_name, integration_method, status, detail, courses_count, last_sync_at) " +
          "VALUES (?, ?, ?, ?, ?, 0, ?) " +
          "ON CONFLICT(provider_id) DO UPDATE SET status=excluded.status, detail=excluded.detail, last_sync_at=excluded.last_sync_at"
        ).bind(pid, pname, method, status, detail, now)
      )
    );

    return { ok: true, synced: true, summary, last_sync_at: now };
  })();

  try {
    return await _syncPromise;
  } finally {
    _syncPromise = null;
  }
}

export async function getPublicCourses(env, { q = "", category = "All", limit = 200 } = {}) {
  await ensureCoursesTables(env);

  const safeLimit = Math.max(1, Math.min(300, Number(limit) || 200));
  const where = ["status='active'"];
  const binds = [];

  if (category && category !== "All" && VALID_CATEGORIES.has(category)) {
    where.push("category=?");
    binds.push(category);
  }

  const trimmedQ = String(q || "").trim().slice(0, 80);
  if (trimmedQ) {
    const like = `%${trimmedQ.toLowerCase()}%`;
    where.push("(LOWER(title) LIKE ? OR LOWER(provider_name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(skills) LIKE ? OR LOWER(category) LIKE ?)");
    binds.push(like, like, like, like, like);
  }

  const sql =
    `SELECT id, provider_id, provider_name, title, description, category, url, image, format, duration, level, ` +
    `access_mode, can_study_inside, access_reason, license_name, free_access_type, free_badge, certificate_note, uganda_accessible, skills, is_featured ` +
    `FROM external_courses WHERE ${where.join(" AND ")} ` +
    `ORDER BY is_featured DESC, sort_score DESC, title ASC LIMIT ?`;

  const [courseRows, sourceRows, lastSyncRow] = await Promise.all([
    env.DB.prepare(sql).bind(...binds, safeLimit).all(),
    env.DB.prepare("SELECT provider_id, provider_name, integration_method, status, detail, courses_count, last_sync_at FROM course_sync_state ORDER BY provider_name ASC").all(),
    env.DB.prepare("SELECT MAX(last_sync_at) AS last_sync_at FROM course_sync_state").first(),
  ]);

  const courses = (courseRows.results || []).map((r) => ({
    id: r.id,
    providerId: r.provider_id,
    provider: r.provider_name,
    title: r.title,
    desc: r.description,
    category: r.category,
    url: r.url,
    image: r.image || "",
    format: r.format || "mixed",
    duration: r.duration || "",
    level: r.level || "",
    access: r.can_study_inside ? "inside" : "external",
    canStudyInside: !!r.can_study_inside,
    accessReason: r.access_reason || "",
    licenseName: r.license_name || "",
    freeAccessType: r.free_access_type,
    freeBadge: r.free_badge,
    certificateNote: r.certificate_note,
    ugandaAccessible: !!r.uganda_accessible,
    skills: r.skills || "",
    featured: !!r.is_featured,
  }));

  return {
    courses,
    sources: sourceRows.results || [],
    last_sync_at: Number(lastSyncRow?.last_sync_at || 0),
  };
}

const LESSONS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function safeYoutubeId(raw) {
  const s = String(raw || "").trim();
  return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : "";
}

function parseOpenStaxHtmlToBlocks(html, maxBlocks = 140) {
  const cleaned = String(html || "")
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ");

  const blocks = [];
  const tagRe = /<(h[1-4]|p|li|figcaption|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = tagRe.exec(cleaned)) !== null && blocks.length < maxBlocks) {
    const tag = m[1].toLowerCase();
    const txt = cleanText(m[2], 1400);
    if (!txt || txt.length < 3) continue;
    if (blocks.length > 0 && blocks[blocks.length - 1].text === txt) continue;
    const kind = tag.startsWith("h") ? "h" : tag === "li" ? "li" : "p";
    blocks.push({ kind, text: txt });
  }
  return blocks;
}

async function extractMitLessons(course) {
  const galleryUrl = await resolveMitVideoGalleryUrl(course.url);
  if (!galleryUrl) return [];
  const data = await fetchJson(galleryUrl, 9000);
  const videos = Array.isArray(data?.videos) ? data.videos : [];
  const lessons = [];
  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    const yt = safeYoutubeId(v?.video_metadata?.youtube_id);
    if (!yt) continue;
    const title = cleanText(v.title || `Lecture ${lessons.length + 1}`, 180);
    const summary = cleanText(v.content || v.video_metadata?.youtube_description || "", 700);
    const transcript = v?.video_files?.video_transcript_resources?.[0]?.file
      ? normalizeHttpsUrl(v.video_files.video_transcript_resources[0].file, "https://ocw.mit.edu")
      : "";
    const resources = [];
    if (transcript) resources.push({ label: "Transcript (PDF)", url: transcript });
    resources.push({ label: "Course on MIT OCW", url: course.url });

    lessons.push({
      id: `mit_l_${lessons.length + 1}`,
      index: lessons.length + 1,
      title,
      type: "video",
      youtubeId: yt,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`,
      summary,
      sourceUrl: course.url,
      resources,
      license: "CC BY-NC-SA 4.0",
      needsContentFetch: false,
    });
  }
  return lessons;
}

async function extractCs50Lessons(course) {
  const base = course.url.replace(/\/+$/, "") + "/";
  const homeHtml = await fetchText(base, 8500);
  const weekPaths = [...new Set([...homeHtml.matchAll(/href="(weeks\/\d+\/?)"/gi)].map((m) => m[1]))]
    .sort((a, b) => parseInt(a.replace(/\D+/g, ""), 10) - parseInt(b.replace(/\D+/g, ""), 10));

  const lessons = await runPool(weekPaths.slice(0, 15), 4, async (wp, idx) => {
    const weekUrl = new URL(wp, base).href;
    const html = await fetchText(weekUrl, 8000);
    const main = (html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
    const h1Raw = (main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "";
    const rawHeading = cleanText(h1Raw, 160);
    const weekNum = wp.replace(/\D+/g, "");
    const title = rawHeading && !/^Week\s+\d+/i.test(rawHeading)
      ? `Week ${weekNum}: ${rawHeading}`
      : (rawHeading || `Week ${weekNum}`);

    const ytMatch = main.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    const yt = safeYoutubeId(ytMatch?.[1] || "");
    const descMatch = main.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const summary = cleanText(descMatch?.[1] || "", 600);

    const resources = [];
    const seenRes = new Set();
    const linkMatches = [...main.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    for (const lm of linkMatches) {
      const label = cleanText(lm[2], 60);
      if (!/^(Notes|Slides|Source Code|Problem Set|Practice Problems|Shorts|Lab|Section)/i.test(label)) continue;
      const absUrl = normalizeHttpsUrl(lm[1], weekUrl);
      if (!absUrl || seenRes.has(absUrl)) continue;
      seenRes.add(absUrl);
      resources.push({ label, url: absUrl });
      if (resources.length >= 6) break;
    }

    return {
      id: `cs50_w_${weekNum || idx}`,
      index: idx + 1,
      title,
      type: yt ? "video" : "reading",
      youtubeId: yt,
      embedUrl: yt ? `https://www.youtube-nocookie.com/embed/${yt}?rel=0` : "",
      summary: summary || "Official Harvard CS50 weekly lecture and materials.",
      sourceUrl: weekUrl,
      resources,
      license: "CC BY-NC-SA 4.0",
      needsContentFetch: false,
    };
  });
  return lessons.filter(Boolean);
}

async function extractYaleLessons(course) {
  const html = await fetchText(course.url, 9000);
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const lessons = [];
  for (const row of rows) {
    const numMatch = row.match(/views-field-field-session-display-number[^>]*>([\s\S]*?)<\/td>/i);
    const titleCell = row.match(/views-field-field-session-display-title[^>]*>([\s\S]*?)<\/td>/i);
    if (!titleCell) continue;
    const hrefMatch = titleCell[1].match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const sourceUrl = normalizeHttpsUrl(hrefMatch[1], "https://oyc.yale.edu");
    if (!sourceUrl) continue;

    const numLabel = cleanText(numMatch?.[1] || `Lecture ${lessons.length + 1}`, 40);
    const lecName = cleanText(titleCell[1], 160);
    if (!lecName) continue;

    lessons.push({
      id: `yale_l_${lessons.length + 1}`,
      index: lessons.length + 1,
      title: `${numLabel}: ${lecName}`,
      type: "video",
      youtubeId: "",
      embedUrl: "",
      summary: "",
      sourceUrl,
      resources: [{ label: "Session & Transcript on Yale OYC", url: sourceUrl }],
      license: "CC BY-NC-SA 3.0",
      needsContentFetch: true,
    });
  }
  return lessons;
}

async function extractOpenStaxLessons(course) {
  const html = await fetchText(course.url, 9500);
  const archMatch = html.match(/"archiveUrl"\s*:\s*"([^"]+)"/i);
  const booksMatch = html.match(/"books"\s*:\s*\{\s*"([a-f0-9-]+)"\s*:\s*\{\s*"defaultVersion"\s*:\s*"([^"]+)"/i);
  if (!archMatch || !booksMatch) return [];

  const archiveBase = archMatch[1].replace(/\/+$/, "");
  const bookKey = `${booksMatch[1]}@${booksMatch[2]}`;
  const tocUrl = `https://openstax.org${archiveBase}/contents/${bookKey}.json`;
  const toc = await fetchJson(tocUrl, 9500);
  const bookSlugMatch = course.url.match(/openstax\.org\/books\/([^/]+)/i);
  const bookSlug = bookSlugMatch?.[1] || "";

  const lessons = [];
  function walk(nodes) {
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
      if (lessons.length >= 60) break;
      const rawId = String(n.id || "").replace(/@.*/, "");
      const title = cleanText(n.title || "", 180);
      const slug = cleanText(n.slug || "", 120);
      const hasChildren = Array.isArray(n.contents) && n.contents.length > 0;

      if (!hasChildren && rawId && title && !/^(Index|References|Answer Key)$/i.test(title)) {
        const pageUrl = bookSlug && slug
          ? normalizeHttpsUrl(`https://openstax.org/books/${bookSlug}/pages/${slug}`)
          : course.url;
        lessons.push({
          id: `os_${lessons.length + 1}_${rawId.slice(0, 8)}`,
          index: lessons.length + 1,
          title,
          type: "reading",
          leafId: rawId,
          archiveBase,
          bookKey,
          sourceUrl: pageUrl,
          resources: [{ label: "Open Chapter on OpenStax", url: pageUrl }],
          license: "CC BY 4.0",
          needsContentFetch: true,
        });
      }
      if (hasChildren) walk(n.contents);
    }
  }
  walk(toc?.tree?.contents || []);
  return lessons;
}

export async function getCourseLessons(env, courseId) {
  await ensureCoursesTables(env);
  const id = String(courseId || "").trim().slice(0, 100);
  if (!id) return null;

  const course = await env.DB.prepare(
    "SELECT id, provider_id, provider_name, title, description, category, url, format, access_mode, can_study_inside, access_reason, license_name, certificate_note " +
    "FROM external_courses WHERE id=? AND status='active'"
  )
    .bind(id)
    .first();

  if (!course) return null;

  if (!course.can_study_inside) {
    return {
      courseId: course.id,
      title: course.title,
      provider: course.provider_name,
      canStudyInside: false,
      reason: course.access_reason || "Learning takes place on the provider's official website.",
      externalUrl: course.url,
      licenseName: course.license_name || "",
      lessons: [],
    };
  }

  const now = Date.now();
  const cached = await env.DB.prepare("SELECT lessons_json, updated_at FROM course_lessons_cache WHERE course_id=?")
    .bind(id)
    .first();

  if (cached && now - Number(cached.updated_at || 0) < LESSONS_CACHE_TTL_MS) {
    try {
      const parsed = JSON.parse(cached.lessons_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          courseId: course.id,
          title: course.title,
          provider: course.provider_name,
          canStudyInside: true,
          licenseName: course.license_name || "",
          externalUrl: course.url,
          certificateNote: course.certificate_note || "",
          lessons: parsed,
        };
      }
    } catch {}
  }

  let lessons = [];
  if (course.provider_id === "mit_ocw") lessons = await extractMitLessons(course);
  else if (course.provider_id === "harvard_cs50") lessons = await extractCs50Lessons(course);
  else if (course.provider_id === "yale_oyc") lessons = await extractYaleLessons(course);
  else if (course.provider_id === "openstax") lessons = await extractOpenStaxLessons(course);

  if (lessons.length > 0) {
    await env.DB.prepare(
      "INSERT INTO course_lessons_cache (course_id, lessons_json, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(course_id) DO UPDATE SET lessons_json=excluded.lessons_json, updated_at=excluded.updated_at"
    )
      .bind(id, JSON.stringify(lessons), now)
      .run();
  }

  return {
    courseId: course.id,
    title: course.title,
    provider: course.provider_name,
    canStudyInside: lessons.length > 0,
    reason: lessons.length > 0 ? "" : "Could not load structured lessons right now. You can study directly on the official provider page.",
    licenseName: course.license_name || "",
    externalUrl: course.url,
    certificateNote: course.certificate_note || "",
    lessons,
  };
}

export async function getCourseLessonContent(env, courseId, lessonId) {
  await ensureCoursesTables(env);
  const cId = String(courseId || "").trim().slice(0, 100);
  const lId = String(lessonId || "").trim().slice(0, 100);
  if (!cId || !lId) return null;

  const pack = await getCourseLessons(env, cId);
  if (!pack || !pack.canStudyInside) return null;

  const lesson = pack.lessons.find((l) => l.id === lId);
  if (!lesson) return null;
  if (!lesson.needsContentFetch) return lesson;

  const cacheKey = `${cId}::${lId}`;
  const now = Date.now();
  const cached = await env.DB.prepare("SELECT content_json, updated_at FROM course_lesson_content_cache WHERE cache_key=?")
    .bind(cacheKey)
    .first();

  if (cached && now - Number(cached.updated_at || 0) < LESSONS_CACHE_TTL_MS) {
    try {
      return JSON.parse(cached.content_json);
    } catch {}
  }

  let enriched = { ...lesson };

  if (cId.startsWith("yale_")) {
    const html = await fetchText(lesson.sourceUrl, 9000);
    const ytMatch = html.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    const yt = safeYoutubeId(ytMatch?.[1] || "");
    const overMatch = html.match(/Lecture Overview[\s\S]{0,1600}/i) || html.match(/<div[^>]+class="[^"]*field--name-body[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const summary = cleanText((overMatch?.[1] || overMatch?.[0] || "").replace(/Lecture Overview/i, ""), 700);
    enriched = {
      ...lesson,
      youtubeId: yt,
      embedUrl: yt ? `https://www.youtube-nocookie.com/embed/${yt}?rel=0` : "",
      summary: summary || "Watch the official Open Yale Courses lecture and access the transcript on oyc.yale.edu.",
      needsContentFetch: false,
    };
  } else if (cId.startsWith("os_") || cId.startsWith("openstax_")) {
    const leafUrl = `https://openstax.org${lesson.archiveBase}/contents/${lesson.bookKey}:${lesson.leafId}.json`;
    const leaf = await fetchJson(leafUrl, 9500);
    const blocks = parseOpenStaxHtmlToBlocks(leaf?.content || "");
    const abstract = cleanText(leaf?.abstract || "", 500);
    enriched = {
      ...lesson,
      summary: abstract,
      blocks,
      needsContentFetch: false,
    };
  }

  await env.DB.prepare(
    "INSERT INTO course_lesson_content_cache (cache_key, content_json, updated_at) VALUES (?, ?, ?) " +
    "ON CONFLICT(cache_key) DO UPDATE SET content_json=excluded.content_json, updated_at=excluded.updated_at"
  )
    .bind(cacheKey, JSON.stringify(enriched), now)
    .run();

  return enriched;
}
