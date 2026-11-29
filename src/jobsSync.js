// Real external job listings aggregation, normalization, deduplication, expiration, and verification.
// Uses only official career page APIs and permitted public job board APIs (Web-standard fetch/crypto).

export const SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const STALE_SOURCE_TTL_MS = 48 * 60 * 60 * 1000; // 48h fallback expiry if a feed temporarily errors
const MAX_JOB_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days max age for undated aggregator feeds
const VERIFY_STALE_MS = 6 * 60 * 60 * 1000; // Re-verify active links every 6h

const _readyDbs = new WeakSet();
const _logoColDbs = new WeakSet();
let _syncPromise = null;

export function isSyncInProgress() {
  return !!_syncPromise;
}

async function hasCompanyLogoColumn(env) {
  if (!env || !env.DB) return false;
  if (_logoColDbs.has(env.DB)) return true;
  try {
    const res = await env.DB.prepare("PRAGMA table_info(external_jobs)").all();
    const found = (res.results || []).some((r) => String(r?.name || "").toLowerCase() === "company_logo");
    if (found) _logoColDbs.add(env.DB);
    return found;
  } catch {
    return false;
  }
}

export async function ensureJobsTables(env) {
  if (!env || !env.DB || _readyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_jobs (" +
        "id TEXT PRIMARY KEY," +
        "dedupe_key TEXT NOT NULL UNIQUE," +
        "source_id TEXT NOT NULL," +
        "source_name TEXT NOT NULL," +
        "source_type TEXT NOT NULL," +
        "external_id TEXT NOT NULL," +
        "title TEXT NOT NULL," +
        "company TEXT NOT NULL," +
        "description TEXT NOT NULL DEFAULT ''," +
        "location TEXT NOT NULL DEFAULT ''," +
        "region_priority INTEGER NOT NULL DEFAULT 0," +
        "employment_type TEXT NOT NULL DEFAULT ''," +
        "experience TEXT NOT NULL DEFAULT ''," +
        "application_deadline TEXT NOT NULL DEFAULT ''," +
        "published_at TEXT NOT NULL DEFAULT ''," +
        "published_ts INTEGER NOT NULL DEFAULT 0," +
        "apply_url TEXT NOT NULL," +
        "source_url TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "is_verified INTEGER NOT NULL DEFAULT 0," +
        "verified_at INTEGER NOT NULL DEFAULT 0," +
        "first_seen_at INTEGER NOT NULL," +
        "last_seen_at INTEGER NOT NULL," +
        "expires_ts INTEGER NOT NULL DEFAULT 0," +
        "updated_at INTEGER NOT NULL," +
        "is_freelance INTEGER NOT NULL DEFAULT 0," +
        "skills TEXT NOT NULL DEFAULT ''," +
        "budget TEXT NOT NULL DEFAULT ''" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_jobs_active_sort ON external_jobs(status, region_priority DESC, published_ts DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_jobs_source ON external_jobs(source_id, status)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_jobs_freelance ON external_jobs(is_freelance, status, region_priority DESC, published_ts DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS job_sync_state (" +
        "source_id TEXT PRIMARY KEY," +
        "source_name TEXT NOT NULL," +
        "source_type TEXT NOT NULL," +
        "status TEXT NOT NULL," +
        "detail TEXT NOT NULL DEFAULT ''," +
        "last_sync_at INTEGER NOT NULL DEFAULT 0," +
        "jobs_count INTEGER NOT NULL DEFAULT 0" +
      ")"
    ),
  ]);

  // Defensively ensure pre-0008 columns exist for older databases; company_logo is managed by migration 0008
  const extraCols = [
    "is_freelance INTEGER NOT NULL DEFAULT 0",
    "skills TEXT NOT NULL DEFAULT ''",
    "budget TEXT NOT NULL DEFAULT ''",
  ];
  for (const c of extraCols) {
    try {
      await env.DB.prepare(`ALTER TABLE external_jobs ADD COLUMN ${c}`).run();
    } catch (_) {}
  }
  try {
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_jobs_freelance ON external_jobs(is_freelance, status, region_priority DESC, published_ts DESC)").run();
  } catch (_) {}

  _readyDbs.add(env.DB);
}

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

function htmlToPlainText(raw, maxLen = 4000) {
  if (!raw) return "";
  // Decode once upfront because ATS feeds like Greenhouse HTML-encode tags (&lt;p&gt;)
  let s = decodeHtmlEntities(String(raw));
  s = s
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeHtmlEntities(s)
    .replace(/\r/g, "")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen - 1).trimEnd() + "…";
  }
  return s;
}

function cleanField(v, maxLen = 240) {
  if (v == null) return "";
  const s = decodeHtmlEntities(String(v)).replace(/\s+/g, " ").trim();
  return s.length > maxLen ? s.slice(0, maxLen - 1).trimEnd() + "…" : s;
}

function normalizeHttpUrl(raw) {
  if (typeof raw !== "string") return "";
  const s = raw.trim();
  if (!s || s.length > 1000) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    if (u.username || u.password) return "";
    const host = u.hostname.toLowerCase();
    if (!host || !host.includes(".") || host === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) {
      return "";
    }
    return u.href;
  } catch {
    return "";
  }
}

const GENERIC_LOGO_URL_RE = /(?:^https?:\/\/(?:www\.)?workable\.com\/assets\/|^https?:\/\/og-images\.arbeitnow\.com\/|^https?:\/\/(?:www\.)?arbeitnow\.com\/images\/logo|greenhouse\.io\/assets\/)/i;

function normalizeLogoUrl(raw) {
  const u = normalizeHttpUrl(raw);
  if (!u) return "";
  if (GENERIC_LOGO_URL_RE.test(u)) return "";
  return u;
}

const ARBEITNOW_ALLOWED_HOSTS = ["arbeitnow.com", "arbeitnow.co.uk", "arbeitnow.ch", "arbeitnow.nl", "arbeitnow.de", "arbeitnow.fr", "arbeitnow.at"];

async function extractArbeitnowCompanyLogo(applyUrl) {
  if (!applyUrl || !isRecognizedApplyHost(applyUrl, ARBEITNOW_ALLOWED_HOSTS)) return "";
  try {
    const r = await fetch(applyUrl, {
      headers: { accept: "text/html", "user-agent": "ProcinityJobsSync/1.0 (+https://procinity.app)" },
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return "";
    const html = await r.text();
    const ldScripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
    for (const block of ldScripts) {
      const inner = block.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
      try {
        const parsed = JSON.parse(inner);
        const nodes = Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [parsed];
        for (const n of nodes) {
          const logoRaw = n?.hiringOrganization?.logo?.url || n?.hiringOrganization?.logo;
          const safe = normalizeLogoUrl(logoRaw);
          if (safe) return safe;
        }
      } catch {}
    }
  } catch {}
  return "";
}

function hostMatches(hostname, allowedHosts) {
  const h = String(hostname || "").toLowerCase();
  return allowedHosts.some((a) => h === a || h.endsWith("." + a));
}

function isRecognizedApplyHost(applyUrl, allowedHosts) {
  try {
    const u = new URL(applyUrl);
    return hostMatches(u.hostname, allowedHosts);
  } catch {
    return false;
  }
}

function normalizeEmploymentType(raw) {
  if (Array.isArray(raw)) raw = raw.filter(Boolean).join(", ");
  const s = cleanField(raw, 60);
  if (!s) return "";
  const map = {
    fulltime: "Full-time",
    full_time: "Full-time",
    "full-time": "Full-time",
    "full time": "Full-time",
    parttime: "Part-time",
    part_time: "Part-time",
    "part-time": "Part-time",
    "part time": "Part-time",
    contract: "Contract",
    contractor: "Contract",
    freelance: "Freelance",
    intern: "Internship",
    internship: "Internship",
    temporary: "Temporary",
    permanent: "Permanent",
  };
  const key = s.toLowerCase();
  return map[key] || s;
}

function parseDateValue(raw) {
  if (raw == null || raw === "") return { iso: "", ts: 0 };
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    if (Number.isFinite(d.getTime())) return { iso: d.toISOString(), ts: d.getTime() };
    return { iso: "", ts: 0 };
  }
  const s = String(raw).trim();
  if (!s) return { iso: "", ts: 0 };
  if (/^\d{9,13}$/.test(s)) {
    const n = Number(s);
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    if (Number.isFinite(d.getTime())) return { iso: d.toISOString(), ts: d.getTime() };
  }
  const ts = Date.parse(s);
  if (!Number.isFinite(ts)) return { iso: "", ts: 0 };
  return { iso: new Date(ts).toISOString(), ts };
}

// Region priority: 3 = Uganda, 2 = East Africa, 1 = Remote / Africa / EMEA / Worldwide, 0 = International
function classifyRegionPriority(location, title, isRemoteFlag) {
  const hay = `${location || ""} ${title || ""}`.toLowerCase();
  if (/\b(uganda|kampala|entebbe|jinja|gulu|mbarara|mbale|lira|fort portal|mukono|wakiso|arua|masaka|hoima|soroti|kasese)\b/.test(hay)) {
    return 3;
  }
  if (/\b(kenya|nairobi|mombasa|kisumu|eldoret|nakuru|rwanda|kigali|tanzania|dar es salaam|arusha|dodoma|mwanza|burundi|bujumbura|south sudan|juba|ethiopia|addis ababa|east africa|eac)\b/.test(hay)) {
    return 2;
  }
  if (
    isRemoteFlag ||
    /\b(remote|anywhere|worldwide|global|africa|sub-saharan|emea|flexible,\s*countries of operations)\b/.test(hay)
  ) {
    return 1;
  }
  return 0;
}

async function sha256Hex(s) {
  const buf = new TextEncoder().encode(String(s));
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function normKeyPart(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\b(inc\.?|ltd\.?|llc|plc|corp\.?|limited|foundation|gmbh)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pickGreenhouseMeta(meta, names) {
  if (!Array.isArray(meta)) return "";
  for (const m of meta) {
    const label = String(m?.name || "").toLowerCase();
    if (names.some((n) => label.includes(n))) {
      const v = m?.value;
      if (typeof v === "string" && v.trim()) return cleanField(v, 80);
      if (Array.isArray(v) && v.length) return cleanField(v.filter((x) => typeof x === "string").join(", "), 80);
    }
  }
  return "";
}

async function fetchJson(url, init = {}) {
  const headers = {
    accept: "application/json",
    "user-agent": "ProcinityJobsSync/1.0 (+https://procinity.app)",
    ...(init.headers || {}),
  };
  const r = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) {
    throw new Error(`HTTP ${r.status}`);
  }
  return r.json();
}

function normalizeGreenhouseJobs(data, cfg) {
  const raw = Array.isArray(data?.jobs) ? data.jobs : [];
  const mapped = [];
  for (const j of raw) {
    const title = cleanField(j.title, 180);
    const applyUrl = normalizeHttpUrl(j.absolute_url);
    if (!title || !applyUrl) continue;
    const company = cleanField(j.company_name || cfg.company, 120) || cfg.company;
    const loc = cleanField(j.location?.name || "", 160);
    const empType = normalizeEmploymentType(
      pickGreenhouseMeta(j.metadata, ["employment type", "job type", "work type", "contract type"])
    );
    const exp = cleanField(
      pickGreenhouseMeta(j.metadata, ["experience", "seniority", "career level", "job level"]),
      80
    );
    const pub = parseDateValue(j.first_published || j.updated_at);
    const dl = parseDateValue(j.application_deadline);
    const region = classifyRegionPriority(loc, title, false);
    const isContract = /contract|consult|freelance|fellow|temporary/i.test(empType + " " + title);
    mapped.push({
      source_id: cfg.sourceId,
      source_name: cfg.sourceName,
      source_type: "employer_career_page",
      allowed_hosts: cfg.allowedHosts,
      external_id: String(j.id || applyUrl),
      title,
      company,
      description: htmlToPlainText(j.content || "", 4000),
      location: loc,
      region_priority: region,
      employment_type: empType,
      experience: exp,
      application_deadline: dl.iso,
      published_at: pub.iso,
      published_ts: pub.ts,
      expires_ts: dl.ts,
      apply_url: applyUrl,
      source_url: applyUrl,
      is_freelance: isContract ? 1 : 0,
      skills: "",
      budget: "",
      company_logo: normalizeLogoUrl(j.company_logo || cfg.logoUrl || ""),
    });
  }
  if (cfg.maxItems && mapped.length > cfg.maxItems) {
    mapped.sort((a, b) => (b.region_priority - a.region_priority) || (b.published_ts - a.published_ts));
    const pinned = mapped.filter((x) => x.region_priority >= 2);
    const rest = mapped.filter((x) => x.region_priority < 2).slice(0, Math.max(0, cfg.maxItems - pinned.length));
    return pinned.concat(rest);
  }
  return mapped;
}

function normalizeAshbyJobs(data, cfg) {
  const raw = Array.isArray(data?.jobs) ? data.jobs : [];
  const out = [];
  for (const j of raw) {
    if (j.isListed === false) continue;
    const title = cleanField(j.title, 180);
    const applyUrl = normalizeHttpUrl(j.applyUrl || j.jobUrl);
    const sourceUrl = normalizeHttpUrl(j.jobUrl || j.applyUrl);
    if (!title || !applyUrl) continue;
    const postal = j.address?.postalAddress || {};
    const locParts = [j.location, postal.addressCountry].map((x) => cleanField(x, 80)).filter(Boolean);
    const dedupLoc = [];
    for (const p of locParts) {
      if (!dedupLoc.some((x) => x.toLowerCase() === p.toLowerCase())) dedupLoc.push(p);
    }
    let loc = dedupLoc.join(", ");
    if (!loc && j.isRemote) loc = "Remote";
    const pub = parseDateValue(j.publishedAt);
    const region = classifyRegionPriority(loc, title, !!j.isRemote);
    const empType = normalizeEmploymentType(j.employmentType);
    const isContract = /contract|consult|freelance|fellow|temporary/i.test(empType + " " + title);
    out.push({
      source_id: cfg.sourceId,
      source_name: cfg.sourceName,
      source_type: "employer_career_page",
      allowed_hosts: cfg.allowedHosts,
      external_id: String(j.id || applyUrl),
      title,
      company: cfg.company,
      description: j.descriptionPlain ? htmlToPlainText(j.descriptionPlain, 4000) : htmlToPlainText(j.descriptionHtml || "", 4000),
      location: loc,
      region_priority: region,
      employment_type: empType,
      experience: "",
      application_deadline: "",
      published_at: pub.iso,
      published_ts: pub.ts,
      expires_ts: 0,
      apply_url: applyUrl,
      source_url: sourceUrl,
      is_freelance: isContract ? 1 : 0,
      skills: "",
      budget: "",
      company_logo: normalizeLogoUrl(j.company_logo || cfg.logoUrl || ""),
    });
  }
  return out;
}

function normalizeWorkableJobs(data, cfg) {
  const raw = Array.isArray(data?.jobs) ? data.jobs : [];
  const out = [];
  for (const j of raw) {
    const title = cleanField(j.title, 180);
    const applyUrl = normalizeHttpUrl(j.application_url || j.url || j.shortlink);
    const sourceUrl = normalizeHttpUrl(j.url || j.shortlink || j.application_url);
    if (!title || !applyUrl) continue;
    const locParts = [j.city, j.state, j.country].map((x) => cleanField(x, 60)).filter(Boolean);
    let loc = locParts.join(", ");
    if (!loc && j.telecommuting) loc = "Remote";
    const pub = parseDateValue(j.published_on || j.created_at);
    const region = classifyRegionPriority(loc, title, !!j.telecommuting);
    const empType = normalizeEmploymentType(j.employment_type);
    const isContract = /contract|consult|freelance|fellow|temporary/i.test(empType + " " + title);
    out.push({
      source_id: cfg.sourceId,
      source_name: cfg.sourceName,
      source_type: "employer_career_page",
      allowed_hosts: cfg.allowedHosts,
      external_id: String(j.shortcode || j.id || applyUrl),
      title,
      company: cfg.company,
      description: htmlToPlainText(j.description || "", 4000),
      location: loc,
      region_priority: region,
      employment_type: empType,
      experience: cleanField(j.experience || "", 80),
      application_deadline: "",
      published_at: pub.iso,
      published_ts: pub.ts,
      expires_ts: 0,
      apply_url: applyUrl,
      source_url: sourceUrl,
      is_freelance: isContract ? 1 : 0,
      skills: "",
      budget: "",
      company_logo: normalizeLogoUrl(j.company_logo || cfg.logoUrl || ""),
    });
  }
  return out;
}

function buildSourceDefinitions(env, opts = {}) {
  const cachedArbeitnowLogos = opts.cachedArbeitnowLogos instanceof Map ? opts.cachedArbeitnowLogos : new Map();
  const ghEmployers = [
    {
      sourceId: "gh_oneacrefund",
      sourceName: "One Acre Fund Careers",
      company: "One Acre Fund",
      url: "https://boards-api.greenhouse.io/v1/boards/oneacrefund/jobs?content=true",
      allowedHosts: ["oneacrefund.org", "greenhouse.io"],
      logoUrl: "https://oneacrefund.org/themes/custom/oaf/assets/favicon/apple-touch-icon.png",
    },
    {
      sourceId: "gh_givedirectly",
      sourceName: "GiveDirectly Careers",
      company: "GiveDirectly",
      url: "https://boards-api.greenhouse.io/v1/boards/givedirectly/jobs?content=true",
      allowedHosts: ["givedirectly.org", "greenhouse.io"],
      logoUrl: "https://s5-recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/400/328/900/original/HIRING_THUMBNAIL.jpg?1665164995",
    },
    {
      sourceId: "gh_educate",
      sourceName: "Educate! Careers",
      company: "Educate!",
      url: "https://boards-api.greenhouse.io/v1/boards/educate/jobs?content=true",
      allowedHosts: ["experienceeducate.org", "greenhouse.io"],
      logoUrl: "https://recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/000/005/744/original/Educate-logo-horizontal-notag.jpg?1472492331",
    },
    {
      sourceId: "gh_wikimedia",
      sourceName: "Wikimedia Foundation Careers",
      company: "Wikimedia Foundation",
      url: "https://boards-api.greenhouse.io/v1/boards/wikimedia/jobs?content=true",
      allowedHosts: ["wikimedia.org", "wikimediafoundation.org", "greenhouse.io"],
      logoUrl: "https://recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/000/000/342/original/200px-Wikimedia_Foundation_logo_-_vertical.svg.png?1654716141",
    },
    {
      sourceId: "gh_canonical",
      sourceName: "Canonical Careers",
      company: "Canonical",
      url: "https://boards-api.greenhouse.io/v1/boards/canonical/jobs?content=true",
      allowedHosts: ["canonical.com", "greenhouse.io"],
      logoUrl: "https://recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/000/010/182/original/_Canonical.png?1689184570",
      maxItems: 18,
    },
    {
      sourceId: "gh_gitlab",
      sourceName: "GitLab Careers",
      company: "GitLab",
      url: "https://boards-api.greenhouse.io/v1/boards/gitlab/jobs?content=true",
      allowedHosts: ["gitlab.com", "greenhouse.io"],
      logoUrl: "https://s2-recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/400/254/300/original/Tanuki_white_square.png?1651072661",
      maxItems: 18,
    },
  ];

  const ashbyEmployers = [
    {
      sourceId: "ashby_mkopa",
      sourceName: "M-KOPA Careers",
      company: "M-KOPA",
      url: "https://api.ashbyhq.com/posting-api/job-board/m-kopa",
      allowedHosts: ["ashbyhq.com", "m-kopa.com"],
      logoUrl: "https://app.ashbyhq.com/api/images/org-theme-logo/1d985516-2a99-43c0-b591-957f5adaceb9/7eca1d67-6c52-4aca-97b3-406e353d7990/c762f190-003f-430f-b54d-7bb3120ace22.png",
    },
  ];

  const workableEmployers = [
    {
      sourceId: "workable_tugende",
      sourceName: "Tugende Careers",
      company: "Tugende",
      url: "https://apply.workable.com/api/v1/widget/accounts/tugende?details=true",
      allowedHosts: ["workable.com", "gotugende.com"],
      logoUrl: "https://workablehr.s3.amazonaws.com/uploads/account/open_graph_logo/162738/social?1719413516000",
    },
    {
      sourceId: "workable_livinggoods",
      sourceName: "Living Goods Careers",
      company: "Living Goods",
      url: "https://apply.workable.com/api/v1/widget/accounts/livinggoods?details=true",
      allowedHosts: ["workable.com", "livinggoods.org"],
      logoUrl: "https://livinggoods.org/wp-content/uploads/2024/11/cropped-LG-Logo-blue-favicon-192x192.png",
    },
    {
      sourceId: "workable_villageenterprise",
      sourceName: "Village Enterprise Careers",
      company: "Village Enterprise",
      url: "https://apply.workable.com/api/v1/widget/accounts/village-enterprise?details=true",
      allowedHosts: ["workable.com", "villageenterprise.org"],
      logoUrl: "https://villageenterprise.org/wp-content/uploads/2021/03/cropped-logo-16-173x173.png",
    },
  ];

  const sources = [];

  for (const cfg of ghEmployers) {
    sources.push({
      id: cfg.sourceId,
      name: cfg.sourceName,
      type: "employer_career_page",
      configured: true,
      async fetchJobs() {
        const data = await fetchJson(cfg.url);
        return normalizeGreenhouseJobs(data, cfg);
      },
    });
  }

  for (const cfg of ashbyEmployers) {
    sources.push({
      id: cfg.sourceId,
      name: cfg.sourceName,
      type: "employer_career_page",
      configured: true,
      async fetchJobs() {
        const data = await fetchJson(cfg.url);
        return normalizeAshbyJobs(data, cfg);
      },
    });
  }

  for (const cfg of workableEmployers) {
    sources.push({
      id: cfg.sourceId,
      name: cfg.sourceName,
      type: "employer_career_page",
      configured: true,
      async fetchJobs() {
        const data = await fetchJson(cfg.url);
        return normalizeWorkableJobs(data, cfg);
      },
    });
  }

  // Freelance Marketplaces & Permitted Public Boards
  sources.push({
    id: "freelancer_api",
    name: "Freelancer.com",
    type: "freelance_marketplace",
    configured: true,
    async fetchJobs() {
      const data = await fetchJson(
        "https://www.freelancer.com/api/projects/0.1/projects/active/?limit=40&compact=true&project_details=true&job_details=true&user_details=true&user_avatar=true"
      );
      const list = Array.isArray(data?.result?.projects) ? data.result.projects : [];
      const users = data?.result?.users && typeof data.result.users === "object" ? data.result.users : {};
      return list
        .map((p) => {
          if (!p || p.deleted || p.nonpublic) return null;
          const title = cleanField(p.title, 180);
          if (!title) return null;
          const seoUrl = cleanField(p.seo_url, 300);
          const applyUrl = seoUrl ? normalizeHttpUrl(`https://www.freelancer.com/projects/${seoUrl}`) : "";
          if (!applyUrl) return null;

          // Format client budget accurately ONLY when explicitly disclosed with numbers
          let budgetStr = "";
          if (p.budget && (p.budget.minimum || p.budget.maximum)) {
            const curSign = cleanField(p.currency?.sign || (p.currency?.code ? p.currency.code + " " : "$"), 10);
            const curCode = cleanField(p.currency?.code || "", 10);
            const min = p.budget.minimum;
            const max = p.budget.maximum;
            if (min && max && min !== max) {
              budgetStr = `${curSign}${min} – ${curSign}${max}${curCode ? " " + curCode : ""}`;
            } else if (min) {
              budgetStr = `From ${curSign}${min}${curCode ? " " + curCode : ""}`;
            } else if (max) {
              budgetStr = `Up to ${curSign}${max}${curCode ? " " + curCode : ""}`;
            }
            if (budgetStr) {
              if (p.type === "hourly") budgetStr += " / hr";
              else if (p.type === "fixed") budgetStr += " (fixed)";
            }
          }

          // Required skills
          const skillNames = Array.isArray(p.jobs)
            ? p.jobs.map((j) => cleanField(j?.name || "", 40)).filter(Boolean).slice(0, 8).join(", ")
            : "";

          const submitTs = p.time_submitted || p.submitdate;
          const pub = parseDateValue(submitTs);
          const expireTs = p.time_free_bids_expire ? Number(p.time_free_bids_expire) * 1000 : 0;
          const dl = expireTs ? parseDateValue(expireTs) : { iso: "", ts: 0 };

          const desc = cleanField(p.preview_description || "", 4000);
          const empType = p.type === "hourly" ? "Hourly contract" : "Fixed-price project";
          const loc = cleanField(p.location?.city ? `${p.location.city}, ${p.location.country?.name || ""}` : (p.location?.country?.name || "Remote"), 100);
          const owner = (p.owner_id != null ? users[String(p.owner_id)] : null) || p.owner_info || null;
          const ownerLogo = normalizeLogoUrl(
            owner?.avatar_large_cdn || owner?.avatar_cdn || owner?.avatar || owner?.logo_url || ""
          );

          return {
            source_id: "freelancer_api",
            source_name: "Freelancer.com",
            source_type: "freelance_marketplace",
            allowed_hosts: ["freelancer.com"],
            external_id: String(p.id || applyUrl),
            title,
            company: "Client Project",
            description: desc,
            location: loc,
            region_priority: classifyRegionPriority(loc, title, true),
            employment_type: empType,
            experience: "",
            application_deadline: dl.iso,
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: dl.ts,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: 1,
            skills: skillNames,
            budget: budgetStr,
            company_logo: ownerLogo,
          };
        })
        .filter(Boolean);
    },
  });

  sources.push({
    id: "remotive",
    name: "Remotive",
    type: "job_board_api",
    configured: true,
    async fetchJobs() {
      const data = await fetchJson("https://remotive.com/api/remote-jobs?limit=40");
      const list = Array.isArray(data?.jobs) ? data.jobs : [];
      return list
        .map((j) => {
          const title = cleanField(j.title, 180);
          const company = cleanField(j.company_name, 120);
          const applyUrl = normalizeHttpUrl(j.url);
          if (!title || !company || !applyUrl) return null;
          const loc = cleanField(j.candidate_required_location || "Remote", 160);
          const pub = parseDateValue(j.publication_date);
          const empType = normalizeEmploymentType(j.job_type);
          const isContract = /contract|freelance|consult/i.test(empType + " " + title);
          const skills = cleanField(j.category || (Array.isArray(j.tags) ? j.tags.join(", ") : ""), 80);
          const budget = cleanField(j.salary || "", 80);
          return {
            source_id: "remotive",
            source_name: "Remotive",
            source_type: "job_board_api",
            allowed_hosts: ["remotive.com"],
            external_id: String(j.id || applyUrl),
            title,
            company,
            description: htmlToPlainText(j.description || "", 4000),
            location: loc,
            region_priority: classifyRegionPriority(loc, title, true),
            employment_type: empType,
            experience: "",
            application_deadline: "",
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: 0,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: isContract ? 1 : 0,
            skills,
            budget,
            company_logo: normalizeLogoUrl(j.company_logo_url || j.company_logo || ""),
          };
        })
        .filter(Boolean);
    },
  });

  sources.push({
    id: "jobicy",
    name: "Jobicy",
    type: "job_board_api",
    configured: true,
    async fetchJobs() {
      const data = await fetchJson("https://jobicy.com/api/v2/remote-jobs?count=40");
      const list = Array.isArray(data?.jobs) ? data.jobs : [];
      return list
        .map((j) => {
          const title = cleanField(j.jobTitle, 180);
          const company = cleanField(j.companyName, 120);
          const applyUrl = normalizeHttpUrl(j.url);
          if (!title || !company || !applyUrl) return null;
          const geo = cleanField(j.jobGeo || "", 160);
          const loc = geo ? (/remote|anywhere/i.test(geo) ? geo : `Remote (${geo})`) : "Remote";
          const pub = parseDateValue(j.pubDate);
          const exp = cleanField(j.jobLevel && j.jobLevel !== "Any" ? j.jobLevel : "", 60);
          const empTypeRaw = Array.isArray(j.jobType) ? j.jobType.join(", ") : String(j.jobType || "");
          const isContract = /contract|freelance|consult|temporary/i.test(empTypeRaw + " " + title);

          let budget = "";
          if (j.annualSalaryMin && j.annualSalaryMax && Number(j.annualSalaryMin) > 0) {
            const cur = cleanField(j.salaryCurrency || "$", 10);
            budget = `${cur}${Number(j.annualSalaryMin).toLocaleString()} – ${cur}${Number(j.annualSalaryMax).toLocaleString()}`;
          }

          const cat = cleanField(Array.isArray(j.jobCategory) ? j.jobCategory.join(", ") : (j.jobCategory || ""), 100);

          return {
            source_id: "jobicy",
            source_name: "Jobicy",
            source_type: "job_board_api",
            allowed_hosts: ["jobicy.com"],
            external_id: String(j.id || applyUrl),
            title,
            company,
            description: htmlToPlainText(j.jobDescription || j.jobExcerpt || "", 4000),
            location: loc,
            region_priority: classifyRegionPriority(loc, title, true),
            employment_type: normalizeEmploymentType(empTypeRaw),
            experience: exp,
            application_deadline: "",
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: 0,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: isContract ? 1 : 0,
            skills: cat,
            budget,
            company_logo: normalizeLogoUrl(j.companyLogo || j.company_logo || ""),
          };
        })
        .filter(Boolean);
    },
  });

  sources.push({
    id: "himalayas",
    name: "Himalayas",
    type: "job_board_api",
    configured: true,
    async fetchJobs() {
      const data = await fetchJson("https://himalayas.app/jobs/api?limit=30");
      const list = Array.isArray(data?.jobs) ? data.jobs : [];
      return list
        .map((j) => {
          const title = cleanField(j.title, 180);
          const company = cleanField(j.companyName, 120);
          const rawUrl = j.guid || j.applicationLink;
          const applyUrl = normalizeHttpUrl(rawUrl);
          if (!title || !company || !applyUrl) return null;
          const restrictions = Array.isArray(j.locationRestrictions) ? j.locationRestrictions.filter(Boolean) : [];
          const loc = restrictions.length ? `Remote (${cleanField(restrictions.join(", "), 120)})` : "Remote (Worldwide)";
          const pub = parseDateValue(j.pubDate);
          const expDate = parseDateValue(j.expiryDate);
          const sen = Array.isArray(j.seniority) ? j.seniority.filter(Boolean).join(", ") : j.seniority;
          const empType = normalizeEmploymentType(j.employmentType);
          const isContract = /contract|freelance|consult/i.test(empType + " " + title);
          const skills = cleanField(Array.isArray(j.categories) ? j.categories.join(", ") : (j.categories || ""), 80);
          return {
            source_id: "himalayas",
            source_name: "Himalayas",
            source_type: "job_board_api",
            allowed_hosts: ["himalayas.app"],
            external_id: String(j.guid || applyUrl),
            title,
            company,
            description: htmlToPlainText(j.description || j.excerpt || "", 4000),
            location: loc,
            region_priority: classifyRegionPriority(loc, title, true),
            employment_type: empType,
            experience: cleanField(sen || "", 80),
            application_deadline: expDate.iso,
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: expDate.ts,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: isContract ? 1 : 0,
            skills,
            budget: "",
            company_logo: normalizeLogoUrl(j.companyLogo || j.company_logo || ""),
          };
        })
        .filter(Boolean);
    },
  });

  sources.push({
    id: "arbeitnow",
    name: "Arbeitnow",
    type: "job_board_api",
    configured: true,
    async fetchJobs() {
      const data = await fetchJson("https://www.arbeitnow.com/api/job-board-api");
      const list = Array.isArray(data?.data) ? data.data : [];
      const mapped = [];
      for (const j of list) {
        const title = cleanField(j.title, 180);
        const company = cleanField(j.company_name, 120);
        const applyUrl = normalizeHttpUrl(j.url);
        if (!title || !company || !applyUrl) continue;
        const loc = cleanField(j.location || (j.remote ? "Remote" : ""), 140);
        const pub = parseDateValue(j.created_at);
        const jobTypes = Array.isArray(j.job_types) ? j.job_types.filter(Boolean).join(", ") : "";
        const isContract = /contract|freelance|consult|temporary/i.test(jobTypes + " " + title);
        const skills = Array.isArray(j.tags) ? j.tags.filter(Boolean).slice(0, 6).join(", ") : "";
        mapped.push({
          source_id: "arbeitnow",
          source_name: "Arbeitnow",
          source_type: "job_board_api",
          allowed_hosts: ["arbeitnow.com"],
          external_id: String(j.slug || applyUrl),
          title,
          company,
          description: htmlToPlainText(j.description || "", 4000),
          location: j.remote && !/remote/i.test(loc) ? (loc ? `${loc} (Remote)` : "Remote") : loc,
          region_priority: classifyRegionPriority(loc, title, !!j.remote),
          employment_type: normalizeEmploymentType(jobTypes),
          experience: "",
          application_deadline: "",
          published_at: pub.iso,
          published_ts: pub.ts,
          expires_ts: 0,
          apply_url: applyUrl,
          source_url: applyUrl,
          is_freelance: isContract ? 1 : 0,
          skills,
          budget: "",
          company_logo: normalizeLogoUrl(j.company_logo || j.companyLogo || ""),
        });
      }
      mapped.sort((a, b) => (b.is_freelance - a.is_freelance) || (b.region_priority - a.region_priority) || (b.published_ts - a.published_ts));
      const selected = mapped.slice(0, 30);

      // Arbeitnow's list API omits company_logo; reuse stored employer logos first, then fetch up to 8 new companies' JSON-LD
      const companyUrls = new Map();
      for (const item of selected) {
        const ck = normKeyPart(item.company);
        if (!item.company_logo && ck && cachedArbeitnowLogos.has(ck)) {
          item.company_logo = cachedArbeitnowLogos.get(ck);
        }
        if (item.company_logo) continue;
        if (ck && !companyUrls.has(ck) && companyUrls.size < 8) {
          companyUrls.set(ck, item.apply_url);
        }
      }
      const companyLogos = new Map();
      await Promise.allSettled(
        [...companyUrls.entries()].map(async ([ck, pageUrl]) => {
          const logo = await extractArbeitnowCompanyLogo(pageUrl);
          if (logo) companyLogos.set(ck, logo);
        })
      );
      for (const item of selected) {
        if (!item.company_logo) {
          const ck = normKeyPart(item.company);
          if (ck && companyLogos.has(ck)) item.company_logo = companyLogos.get(ck);
        }
      }
      return selected;
    },
  });

  // Credential-gated official API integrations (only active when credentials/app approval are provided)
  const upworkToken = String(env?.UPWORK_ACCESS_TOKEN || "").trim();
  sources.push({
    id: "upwork",
    name: "Upwork API",
    type: "freelance_marketplace",
    configured: !!upworkToken,
    configDetail: "Requires UPWORK_ACCESS_TOKEN via an approved Upwork Developer account. Automated scraping without official API credentials is strictly prohibited.",
    async fetchJobs() {
      return [];
    },
  });

  const fiverrKey = String(env?.FIVERR_API_KEY || "").trim();
  sources.push({
    id: "fiverr",
    name: "Fiverr Business API",
    type: "freelance_marketplace",
    configured: !!fiverrKey,
    configDetail: "Requires FIVERR_API_KEY with approved access to Fiverr Pro / Enterprise API.",
    async fetchJobs() {
      return [];
    },
  });

  const reliefWebApp = String(env?.RELIEFWEB_APPNAME || "").trim();
  sources.push({
    id: "reliefweb",
    name: "ReliefWeb (UN OCHA)",
    type: "recruitment_platform",
    configured: !!reliefWebApp,
    configDetail: "Requires an approved RELIEFWEB_APPNAME registered with UN OCHA ReliefWeb API v2.",
    async fetchJobs() {
      const endpoint =
        "https://api.reliefweb.int/v2/jobs?appname=" +
        encodeURIComponent(reliefWebApp) +
        "&limit=40&preset=latest" +
        "&filter[field]=country.name&filter[value][]=Uganda&filter[value][]=Kenya&filter[value][]=Rwanda&filter[value][]=Tanzania" +
        "&filter[operator]=OR" +
        "&fields[include][]=title&fields[include][]=url&fields[include][]=date&fields[include][]=source&fields[include][]=country&fields[include][]=type&fields[include][]=experience&fields[include][]=how_to_apply&fields[include][]=body";
      const data = await fetchJson(endpoint);
      const list = Array.isArray(data?.data) ? data.data : [];
      return list
        .map((item) => {
          const f = item.fields || {};
          const title = cleanField(f.title, 180);
          const company = cleanField((f.source && f.source[0]?.name) || "", 120);
          const applyUrl = normalizeHttpUrl(f.url);
          if (!title || !company || !applyUrl) return null;
          const loc = cleanField((f.country || []).map((c) => c.name).filter(Boolean).join(", "), 140);
          const pub = parseDateValue(f.date?.created);
          const dl = parseDateValue(f.date?.closing);
          const empType = normalizeEmploymentType((f.type || []).map((t) => t.name).filter(Boolean).join(", "));
          const isContract = /contract|consult/i.test(empType + " " + title);
          const exp = cleanField((f.experience || []).map((e) => e.name).filter(Boolean).join(", "), 80);
          return {
            source_id: "reliefweb",
            source_name: "ReliefWeb",
            source_type: "recruitment_platform",
            allowed_hosts: ["reliefweb.int"],
            external_id: String(item.id || applyUrl),
            title,
            company,
            description: htmlToPlainText(f.body || "", 4000),
            location: loc,
            region_priority: classifyRegionPriority(loc, title, false),
            employment_type: empType,
            experience: exp,
            application_deadline: dl.iso,
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: dl.ts,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: isContract ? 1 : 0,
            skills: "",
            budget: "",
            company_logo: normalizeLogoUrl(f.source?.[0]?.logo?.url || ""),
          };
        })
        .filter(Boolean);
    },
  });

  const adzunaId = String(env?.ADZUNA_APP_ID || "").trim();
  const adzunaKey = String(env?.ADZUNA_APP_KEY || "").trim();
  sources.push({
    id: "adzuna",
    name: "Adzuna Jobs API",
    type: "job_board_api",
    configured: !!(adzunaId && adzunaKey),
    configDetail: "Requires ADZUNA_APP_ID and ADZUNA_APP_KEY from developer.adzuna.com.",
    async fetchJobs() {
      const endpoint =
        "https://api.adzuna.com/v1/api/jobs/gb/search/1?app_id=" +
        encodeURIComponent(adzunaId) +
        "&app_key=" +
        encodeURIComponent(adzunaKey) +
        "&results_per_page=20&what=remote";
      const data = await fetchJson(endpoint);
      const list = Array.isArray(data?.results) ? data.results : [];
      return list
        .map((j) => {
          const title = cleanField(j.title, 180);
          const company = cleanField(j.company?.display_name || "", 120);
          const applyUrl = normalizeHttpUrl(j.redirect_url);
          if (!title || !company || !applyUrl) return null;
          const loc = cleanField(j.location?.display_name || "", 140);
          const pub = parseDateValue(j.created);
          const empType = normalizeEmploymentType(j.contract_time || j.contract_type || "");
          const isContract = /contract|freelance/i.test(empType + " " + title);
          return {
            source_id: "adzuna",
            source_name: "Adzuna",
            source_type: "job_board_api",
            allowed_hosts: ["adzuna.com", "adzuna.co.uk"],
            external_id: String(j.id || applyUrl),
            title,
            company,
            description: htmlToPlainText(j.description || "", 4000),
            location: loc,
            region_priority: classifyRegionPriority(loc, title, /remote/i.test(title + " " + loc)),
            employment_type: empType,
            experience: "",
            application_deadline: "",
            published_at: pub.iso,
            published_ts: pub.ts,
            expires_ts: 0,
            apply_url: applyUrl,
            source_url: applyUrl,
            is_freelance: isContract ? 1 : 0,
            skills: cleanField(j.category?.label || "", 80),
            budget: "",
            company_logo: normalizeLogoUrl(j.company?.logo_url || ""),
          };
        })
        .filter(Boolean);
    },
  });

  sources.push({
    id: "linkedin",
    name: "LinkedIn Jobs API",
    type: "recruitment_platform",
    configured: false,
    configDetail: "Requires an officially authorized LinkedIn Partner/Talent API integration (LINKEDIN_ACCESS_TOKEN). Scraping is not permitted.",
    async fetchJobs() {
      return [];
    },
  });

  return sources;
}

async function verifyUrlLive(url) {
  try {
    let r = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      headers: { "user-agent": "ProcinityJobsVerifier/1.0" },
      signal: AbortSignal.timeout(3500),
    });
    if (r.status === 405 || r.status === 501) {
      r = await fetch(url, {
        method: "GET",
        redirect: "follow",
        headers: { "user-agent": "ProcinityJobsVerifier/1.0", range: "bytes=0-512" },
        signal: AbortSignal.timeout(3500),
      });
    }
    if (r.status === 404 || r.status === 410) {
      return { alive: false, verified: false };
    }
    return { alive: true, verified: r.ok };
  } catch {
    return { alive: true, verified: false };
  }
}

const SOURCE_RANK = {
  employer_career_page: 4,
  freelance_marketplace: 3,
  recruitment_platform: 2,
  job_board_api: 1,
};

export async function syncJobs(env, { force = false, verify = true } = {}) {
  if (!env || !env.DB) return { synced: false, reason: "no_db" };
  await ensureJobsTables(env);

  if (_syncPromise) return _syncPromise;

  const now = Date.now();
  if (!force) {
    const meta = await env.DB.prepare("SELECT MAX(last_sync_at) AS last FROM job_sync_state WHERE status='connected'").first();
    const activeRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM external_jobs WHERE status='active'").first();
    if (meta && meta.last && now - Number(meta.last) < SYNC_INTERVAL_MS && Number(activeRow?.n || 0) > 0) {
      return { synced: false, reason: "fresh", last_sync_at: Number(meta.last) };
    }
  }

  _syncPromise = (async () => {
    const startedAt = Date.now();
    const includeLogoCol = await hasCompanyLogoColumn(env);
    const cachedArbeitnowLogos = new Map();
    if (includeLogoCol) {
      try {
        const cachedRows = await env.DB.prepare(
          "SELECT company, company_logo FROM external_jobs WHERE source_id='arbeitnow' AND status='active' AND company_logo != ''"
        ).all();
        for (const r of cachedRows.results || []) {
          const ck = normKeyPart(r.company);
          const safeLogo = normalizeLogoUrl(r.company_logo);
          if (ck && safeLogo && !cachedArbeitnowLogos.has(ck)) {
            cachedArbeitnowLogos.set(ck, safeLogo);
          }
        }
      } catch {}
    }
    const sources = buildSourceDefinitions(env, { cachedArbeitnowLogos });
    const deduped = new Map();
    const succeededSources = [];

    const results = await Promise.allSettled(
      sources.map(async (src) => {
        if (!src.configured) {
          await env.DB.prepare(
            "INSERT OR REPLACE INTO job_sync_state(source_id,source_name,source_type,status,detail,last_sync_at,jobs_count) VALUES(?,?,?,?,?,?,?)"
          )
            .bind(src.id, src.name, src.type, "requires_config", src.configDetail || "", startedAt, 0)
            .run();
          return { src, jobs: [], skipped: true };
        }
        try {
          const jobs = await src.fetchJobs();
          await env.DB.prepare(
            "INSERT OR REPLACE INTO job_sync_state(source_id,source_name,source_type,status,detail,last_sync_at,jobs_count) VALUES(?,?,?,?,?,?,?)"
          )
            .bind(src.id, src.name, src.type, "connected", "", startedAt, jobs.length)
            .run();
          return { src, jobs, ok: true };
        } catch (err) {
          const msg = cleanField(err?.message || "Sync failed", 180);
          await env.DB.prepare(
            "INSERT OR REPLACE INTO job_sync_state(source_id,source_name,source_type,status,detail,last_sync_at,jobs_count) VALUES(?,?,?,?,?,?,?)"
          )
            .bind(src.id, src.name, src.type, "error", msg, startedAt, 0)
            .run();
          return { src, jobs: [], ok: false };
        }
      })
    );

    const checkNow = Date.now();
    for (const r of results) {
      if (r.status !== "fulfilled") continue;
      const { src, jobs, ok } = r.value;
      if (!ok) continue;
      succeededSources.push(src.id);

      for (const job of jobs) {
        if (!job.title || !job.company || !job.apply_url) continue;
        if (job.expires_ts && job.expires_ts < checkNow) continue;
        if (!job.expires_ts && job.published_ts && checkNow - job.published_ts > MAX_JOB_AGE_MS && src.type !== "employer_career_page") {
          continue;
        }
        const compPart = normKeyPart(job.company);
        const isGenericClient = !compPart || compPart === "client" || compPart === "client project" || compPart === "freelancer com client";
        const dkRaw = isGenericClient
          ? `${job.source_id}|${job.external_id}|${normKeyPart(job.title)}`
          : `${normKeyPart(job.title)}|${compPart}`;
        const dedupeKey = await sha256Hex(dkRaw || job.apply_url);
        const existing = deduped.get(dedupeKey);
        if (existing) {
          const rNew = SOURCE_RANK[job.source_type] || 0;
          const rOld = SOURCE_RANK[existing.source_type] || 0;
          if (rNew > rOld || (rNew === rOld && job.published_ts > existing.published_ts)) {
            deduped.set(dedupeKey, { ...job, dedupeKey });
          }
        } else {
          deduped.set(dedupeKey, { ...job, dedupeKey });
        }
      }
    }

    // Validate logo URLs and ensure consistent employer logo across all listings from the same employer
    const canonicalLogos = new Map(); // normKeyPart(company) -> { logo, rank, ts }
    for (const job of deduped.values()) {
      const validLogo = normalizeLogoUrl(job.company_logo);
      job.company_logo = validLogo;
      if (!validLogo) continue;
      const compPart = normKeyPart(job.company);
      if (!compPart || compPart === "client" || compPart === "client project" || compPart === "freelancer com client") continue;
      const rank = SOURCE_RANK[job.source_type] || 0;
      const prev = canonicalLogos.get(compPart);
      if (!prev || rank > prev.rank || (rank === prev.rank && (job.published_ts || 0) > prev.ts)) {
        canonicalLogos.set(compPart, { logo: validLogo, rank, ts: job.published_ts || 0 });
      }
    }
    for (const job of deduped.values()) {
      const compPart = normKeyPart(job.company);
      if (compPart && canonicalLogos.has(compPart)) {
        job.company_logo = canonicalLogos.get(compPart).logo;
      }
    }

    // Expire jobs from sources that succeeded this round if they are no longer listed in the live feed
    const seenKeysBySource = new Map();
    for (const job of deduped.values()) {
      if (!seenKeysBySource.has(job.source_id)) seenKeysBySource.set(job.source_id, new Set());
      seenKeysBySource.get(job.source_id).add(job.dedupeKey);
    }

    for (const srcId of succeededSources) {
      const existingRows = await env.DB.prepare(
        "SELECT id, dedupe_key FROM external_jobs WHERE source_id=? AND status='active'"
      )
        .bind(srcId)
        .all();
      const liveSet = seenKeysBySource.get(srcId) || new Set();
      const staleIds = (existingRows.results || []).filter((x) => !liveSet.has(x.dedupe_key)).map((x) => x.id);
      for (const sid of staleIds) {
        await env.DB.prepare("UPDATE external_jobs SET status='expired', updated_at=? WHERE id=?").bind(checkNow, sid).run();
      }
    }

    // Expire any rows past explicit deadline or unrefreshed past 48h TTL
    await env.DB.prepare(
      "UPDATE external_jobs SET status='expired', updated_at=? WHERE status='active' AND ((expires_ts > 0 AND expires_ts < ?) OR last_seen_at < ?)"
    )
      .bind(checkNow, checkNow, checkNow - STALE_SOURCE_TTL_MS)
      .run();

    // Upsert active deduplicated jobs (omit company_logo if migration 0008 has not been applied yet)
    const batch = [];
    for (const job of deduped.values()) {
      const id = job.dedupeKey.slice(0, 24);
      const trustedHost = isRecognizedApplyHost(job.apply_url, job.allowed_hosts || []);
      const baseBinds = [
        id,
        job.dedupeKey,
        job.source_id,
        job.source_name,
        job.source_type,
        job.external_id,
        job.title,
        job.company,
        job.description,
        job.location,
        job.region_priority,
        job.employment_type,
        job.experience,
        job.application_deadline,
        job.published_at,
        job.published_ts,
        job.apply_url,
        job.source_url,
        "active",
        0,
        0,
        checkNow,
        checkNow,
        job.expires_ts || 0,
        checkNow,
        job.is_freelance ? 1 : 0,
        job.skills || "",
        job.budget || "",
      ];
      const logoSqlCol = includeLogoCol ? ",company_logo" : "";
      const logoSqlVal = includeLogoCol ? ",?" : "";
      const logoSqlUpdate = includeLogoCol ? ",company_logo=excluded.company_logo" : "";
      if (includeLogoCol) baseBinds.push(job.company_logo || "");
      baseBinds.push(trustedHost ? 1 : 0, checkNow - VERIFY_STALE_MS);

      batch.push(
        env.DB.prepare(
          "INSERT INTO external_jobs (" +
            "id,dedupe_key,source_id,source_name,source_type,external_id,title,company,description,location," +
            "region_priority,employment_type,experience,application_deadline,published_at,published_ts," +
            "apply_url,source_url,status,is_verified,verified_at,first_seen_at,last_seen_at,expires_ts,updated_at," +
            "is_freelance,skills,budget" + logoSqlCol +
          ") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?" + logoSqlVal + ") " +
          "ON CONFLICT(dedupe_key) DO UPDATE SET " +
            "source_id=excluded.source_id," +
            "source_name=excluded.source_name," +
            "source_type=excluded.source_type," +
            "external_id=excluded.external_id," +
            "title=excluded.title," +
            "company=excluded.company," +
            "description=excluded.description," +
            "location=excluded.location," +
            "region_priority=excluded.region_priority," +
            "employment_type=excluded.employment_type," +
            "experience=excluded.experience," +
            "application_deadline=excluded.application_deadline," +
            "published_at=excluded.published_at," +
            "published_ts=excluded.published_ts," +
            "apply_url=excluded.apply_url," +
            "source_url=excluded.source_url," +
            "status='active'," +
            "is_verified=CASE WHEN ? = 1 AND external_jobs.verified_at > ? THEN external_jobs.is_verified ELSE 0 END," +
            "last_seen_at=excluded.last_seen_at," +
            "expires_ts=excluded.expires_ts," +
            "updated_at=excluded.updated_at," +
            "is_freelance=excluded.is_freelance," +
            "skills=excluded.skills," +
            "budget=excluded.budget" +
            logoSqlUpdate
        ).bind(...baseBinds)
      );
    }

    // Run in chunks of 40 so D1 batch limits are respected cleanly
    for (let i = 0; i < batch.length; i += 40) {
      await env.DB.batch(batch.slice(i, i + 40));
    }

    // Live-verify top prioritized listings that haven't been checked recently (capped to fit Free-tier Worker subrequest limits)
    if (verify) {
      const toVerify = await env.DB.prepare(
        "SELECT id, apply_url, source_id FROM external_jobs " +
          "WHERE status='active' AND verified_at < ? " +
          "ORDER BY region_priority DESC, published_ts DESC LIMIT 10"
      )
        .bind(checkNow - VERIFY_STALE_MS)
        .all();

      const allowedBySource = new Map();
      for (const j of deduped.values()) {
        if (!allowedBySource.has(j.source_id)) allowedBySource.set(j.source_id, j.allowed_hosts || []);
      }

      const verifyRows = toVerify.results || [];
      await Promise.allSettled(
        verifyRows.map(async (row) => {
          const allowedHosts = allowedBySource.get(row.source_id);
          const hostOk = allowedHosts ? isRecognizedApplyHost(row.apply_url, allowedHosts) : /^https?:\/\//i.test(row.apply_url);
          const res = await verifyUrlLive(row.apply_url);
          if (!res.alive) {
            await env.DB.prepare("UPDATE external_jobs SET status='expired', is_verified=0, updated_at=? WHERE id=?")
              .bind(Date.now(), row.id)
              .run();
          } else {
            await env.DB.prepare("UPDATE external_jobs SET is_verified=?, verified_at=?, updated_at=? WHERE id=?")
              .bind(res.verified && hostOk ? 1 : 0, Date.now(), Date.now(), row.id)
              .run();
          }
        })
      );
    }

    return {
      synced: true,
      last_sync_at: checkNow,
      upserted: batch.length,
      succeeded_sources: succeededSources,
    };
  })();

  try {
    return await _syncPromise;
  } finally {
    _syncPromise = null;
  }
}

export async function getPublicJobs(env, { region = "all", q = "", limit = 100, type = "job" } = {}) {
  await ensureJobsTables(env);
  const now = Date.now();
  const where = ["status='active'", "(expires_ts = 0 OR expires_ts > ?)"];
  const binds = [now];

  if (type === "freelance") {
    where.push("is_freelance = 1");
  } else if (type === "job") {
    where.push("is_freelance = 0");
  }

  if (region === "uganda") {
    where.push("region_priority = 3");
  } else if (region === "east_africa") {
    where.push("region_priority >= 2");
  } else if (region === "remote") {
    where.push("region_priority = 1");
  }

  const query = String(q || "").trim().toLowerCase().slice(0, 80);
  if (query) {
    const pat = "%" + query.replace(/[!%_]/g, "!$&") + "%";
    where.push(
      "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(company) LIKE ? ESCAPE '!' OR LOWER(location) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(description) LIKE ? ESCAPE '!' OR LOWER(skills) LIKE ? ESCAPE '!')"
    );
    binds.push(pat, pat, pat, pat, pat, pat);
  }

  const safeLimit = Math.max(1, Math.min(300, Number(limit) || 250));
  const includeLogoCol = await hasCompanyLogoColumn(env);
  const orderBy =
    region === "latest"
      ? " ORDER BY published_ts DESC, CASE source_type WHEN 'employer_career_page' THEN 4 WHEN 'freelance_marketplace' THEN 3 WHEN 'recruitment_platform' THEN 2 ELSE 1 END DESC, region_priority DESC, last_seen_at DESC LIMIT ?"
      : " ORDER BY region_priority DESC, CASE source_type WHEN 'employer_career_page' THEN 4 WHEN 'freelance_marketplace' THEN 3 WHEN 'recruitment_platform' THEN 2 ELSE 1 END DESC, published_ts DESC, last_seen_at DESC LIMIT ?";
  const sql =
    "SELECT id,source_id,source_name,source_type,title,company,description,location,region_priority," +
    "employment_type,experience,application_deadline,published_at,published_ts,apply_url,source_url," +
    "is_verified,verified_at,last_seen_at,is_freelance,skills,budget" + (includeLogoCol ? ",company_logo" : "") + " " +
    "FROM external_jobs WHERE " +
    where.join(" AND ") +
    orderBy;

  binds.push(safeLimit);

  const rows = await env.DB.prepare(sql).bind(...binds).all();
  const srcRows = await env.DB.prepare(
    "SELECT source_id,source_name,source_type,status,detail,last_sync_at,jobs_count FROM job_sync_state ORDER BY CASE source_type WHEN 'employer_career_page' THEN 1 WHEN 'freelance_marketplace' THEN 2 WHEN 'recruitment_platform' THEN 3 ELSE 4 END, source_name"
  ).all();

  let lastSyncAt = 0;
  for (const s of srcRows.results || []) {
    if (s.last_sync_at && Number(s.last_sync_at) > lastSyncAt) lastSyncAt = Number(s.last_sync_at);
  }

  const jobs = (rows.results || []).map((r) => {
    const safeApplyUrl = normalizeHttpUrl(r.apply_url);
    if (!safeApplyUrl) return null;
    const safeSourceUrl = normalizeHttpUrl(r.source_url) || safeApplyUrl;
    let sourceHost = "";
    try {
      sourceHost = new URL(safeApplyUrl).hostname.replace(/^www\./, "");
    } catch {}
    return {
      id: r.id,
      source_id: r.source_id,
      source_name: r.source_name,
      source_type: r.source_type,
      source_host: sourceHost,
      title: r.title,
      company: r.company,
      description: r.description || "",
      location: r.location || "",
      region_priority: Number(r.region_priority || 0),
      employment_type: r.employment_type || "",
      experience: r.experience || "",
      application_deadline: r.application_deadline || "",
      published_at: r.published_at || "",
      published_ts: Number(r.published_ts || 0),
      apply_url: safeApplyUrl,
      source_url: safeSourceUrl,
      is_verified: !!r.is_verified,
      verified_at: Number(r.verified_at || 0),
      is_freelance: Number(r.is_freelance || 0),
      skills: r.skills || "",
      budget: r.budget || "",
      company_logo: normalizeLogoUrl(r.company_logo || ""),
    };
  }).filter(Boolean);

  // Ensure consistent employer logo across all returned listings for the same employer
  const logoByEmployer = new Map();
  for (const j of jobs) {
    if (!j.company_logo) continue;
    const ck = normKeyPart(j.company);
    if (!ck || ck === "client" || ck === "client project" || ck === "freelancer com client") continue;
    if (!logoByEmployer.has(ck)) logoByEmployer.set(ck, j.company_logo);
  }
  for (const j of jobs) {
    const ck = normKeyPart(j.company);
    if (ck && logoByEmployer.has(ck)) j.company_logo = logoByEmployer.get(ck);
  }

  return {
    jobs,
    sources: srcRows.results || [],
    last_sync_at: lastSyncAt,
  };
}
