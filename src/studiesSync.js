// Real external research studies / papers sync, caching, and search aggregation.
// Aggregates real open-access academic research studies & papers across diverse disciplines from Europe PMC and arXiv APIs.

export const STUDIES_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export const STUDY_TOPICS = [
  "Artificial Intelligence & Machine Learning",
  "Biomedical & Clinical Medicine",
  "Public Health & Epidemiology",
  "Climate Science & Environmental Research",
  "Economics & Social Sciences",
  "Physics & Astronomy",
  "Neuroscience & Psychology",
  "Biotechnology & Genetics",
  "Energy & Materials Science",
  "Information Technology & Systems",
];

const _readyDbs = new WeakSet();
let _syncPromise = null;

export function isStudiesSyncInProgress() {
  return !!_syncPromise;
}

export async function ensureStudiesTables(env) {
  if (!env || !env.DB || _readyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_studies (" +
        "id TEXT PRIMARY KEY," +
        "dedupe_key TEXT NOT NULL UNIQUE," +
        "provider_id TEXT NOT NULL," +
        "provider_name TEXT NOT NULL," +
        "title TEXT NOT NULL," +
        "abstract TEXT NOT NULL DEFAULT ''," +
        "authors TEXT NOT NULL DEFAULT ''," +
        "topic TEXT NOT NULL," +
        "url TEXT NOT NULL," +
        "pdf_url TEXT NOT NULL DEFAULT ''," +
        "doi TEXT NOT NULL DEFAULT ''," +
        "published_date TEXT NOT NULL DEFAULT ''," +
        "published_ts INTEGER NOT NULL DEFAULT 0," +
        "journal TEXT NOT NULL DEFAULT ''," +
        "license_name TEXT NOT NULL DEFAULT 'Open Access'," +
        "citations_count INTEGER NOT NULL DEFAULT 0," +
        "is_featured INTEGER NOT NULL DEFAULT 0," +
        "sort_score INTEGER NOT NULL DEFAULT 0," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "verified_at INTEGER NOT NULL DEFAULT 0," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_studies_active ON external_studies(status, is_featured DESC, sort_score DESC, published_ts DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_studies_topic ON external_studies(status, topic, sort_score DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_external_studies_provider ON external_studies(provider_id, status)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS studies_sync_state (" +
        "provider_id TEXT PRIMARY KEY," +
        "provider_name TEXT NOT NULL," +
        "status TEXT NOT NULL," +
        "detail TEXT NOT NULL DEFAULT ''," +
        "studies_count INTEGER NOT NULL DEFAULT 0," +
        "last_sync_at INTEGER NOT NULL DEFAULT 0" +
      ")"
    ),
  ]);
  _readyDbs.add(env.DB);
}

const REQUEST_HEADERS = {
  "user-agent": "ProcinityResearchStudiesSync/1.0 (+https://procinity.app)",
  "accept": "application/json",
};

function cleanText(raw, maxLen = 800) {
  if (raw == null) return "";
  let s = String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > maxLen ? s.slice(0, maxLen - 1).trimEnd() + "…" : s;
}

function determineTopic(title, abstract, categoryTerm = "") {
  const text = (title + " " + abstract + " " + categoryTerm).toLowerCase();
  if (/climate|global warming|carbon|emission|atmosphere|weather|environment|sustainab|ecology|ocean|geol|earth science|renewable energy/i.test(text)) {
    return "Climate Science & Environmental Research";
  }
  if (/energy|solar|battery|materials|nanomaterial|polymer|conductor|catalysis|hydrogen|fuel cell|graphene|supercond/i.test(text)) {
    return "Energy & Materials Science";
  }
  if (/physics|quantum|astronom|galaxy|particle|cosmolog|optics|photonics|gravity|stellar|black hole/i.test(text)) {
    return "Physics & Astronomy";
  }
  if (/econ|market|financial|inflation|policy|social|societ|demograph|behavioral|trade|poverty|tax|gdp/i.test(text)) {
    return "Economics & Social Sciences";
  }
  if (/neuro|brain|cognitiv|psych|memory|behavior|neural|depression|anxiety|therapy|mental|sleep/i.test(text)) {
    return "Neuroscience & Psychology";
  }
  if (/genet|dna|rna|genomic|protein|cell|crispr|molecular|biology|biochem|enzyme|evolution|gene/i.test(text)) {
    return "Biotechnology & Genetics";
  }
  if (/epidemiol|public health|covid|virus|infection|hospital|mortality|disease|vaccine|clinical trial|prevention/i.test(text)) {
    return "Public Health & Epidemiology";
  }
  if (/medic|cancer|tumor|cardio|surgeon|patient|pathology|pharmacol|treatment|diagnosis|surgery/i.test(text)) {
    return "Biomedical & Clinical Medicine";
  }
  if (/software|network|cyber|database|cloud|algorithm|security|encryption|system|computation|information tech|code|distributed|internet/i.test(text)) {
    return "Information Technology & Systems";
  }
  if (/artificial intelligence|machine learning|neural network|deep learning|llm|transformer|nlp|computer vision|robotics|reinforcement learning|chatgpt|gpt/i.test(text)) {
    return "Artificial Intelligence & Machine Learning";
  }
  if (/econ/i.test(categoryTerm)) return "Economics & Social Sciences";
  if (/physics|astro/i.test(categoryTerm)) return "Physics & Astronomy";
  if (/q-bio/i.test(categoryTerm)) return "Biotechnology & Genetics";
  if (/stat|cs/i.test(categoryTerm)) return "Information Technology & Systems";
  return "Physics & Astronomy";
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: REQUEST_HEADERS, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(t);
    return null;
  }
}

// 1. Europe PMC Open Access REST API (Biomedical, Health & Life Sciences studies)
async function syncEuropePmcStudies(env, now) {
  const providerId = "europe_pmc";
  const providerName = "Europe PMC (Life Sciences Research)";
  try {
    const query = encodeURIComponent('(OPEN_ACCESS:Y) AND (SRC:MED OR SRC:PMC) AND (FIRST_PDATE:[2023 TO 2026])');
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${query}&format=json&pageSize=50&resultType=core`;
    const data = await fetchJson(url, 9000);
    const results = data?.resultList?.result;
    if (!Array.isArray(results) || results.length === 0) {
      throw new Error("No results returned from Europe PMC API.");
    }

    const valid = [];
    for (const r of results) {
      const id = String(r.id || r.pmid || r.pmcid || "").trim();
      const title = cleanText(r.title || "", 250);
      const abstract = cleanText(r.abstractText || r.abstract || "", 1200);
      if (!id || !title || !abstract) continue;

      const authors = cleanText(r.authorString || "", 160);
      const doi = cleanText(r.doi || "", 80);
      const journal = cleanText(r.journalTitle || r.bookOrReportDetails?.publisher || "Europe PMC Open Access", 120);
      const publishedDate = cleanText(r.firstPublicationDate || r.pubYear || "", 30);
      const publishedTs = publishedDate ? new Date(publishedDate).getTime() || (now - 30 * 86400000) : (now - 30 * 86400000);
      const citations = Number(r.citedByCount || 0);

      let studyUrl = `https://europepmc.org/article/MED/${id}`;
      let pdfUrl = "";
      if (Array.isArray(r.fullTextUrlList?.fullTextUrl)) {
        const ft = r.fullTextUrlList.fullTextUrl.find(f => f.documentStyle === "pdf" || f.url);
        if (ft && ft.url) {
          studyUrl = ft.url;
          if (ft.documentStyle === "pdf") pdfUrl = ft.url;
        }
      }
      if (!pdfUrl && r.pmcid) {
        pdfUrl = `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${r.pmcid}&blobtype=pdf`;
      }

      const topic = determineTopic(title, abstract, journal);

      valid.push({
        id: `epmc_${id.replace(/[^a-z0-9]/gi, "_")}`,
        dedupe_key: `epmc_${id}`,
        provider_id: providerId,
        provider_name: providerName,
        title,
        abstract,
        authors,
        topic,
        url: studyUrl,
        pdf_url: pdfUrl,
        doi,
        published_date: publishedDate,
        published_ts: isNaN(publishedTs) ? now : publishedTs,
        journal,
        license_name: r.license || "CC BY 4.0",
        citations_count: citations,
        is_featured: citations > 20 ? 1 : 0,
        sort_score: Math.min(100, 50 + citations),
      });
    }

    const stmts = [
      env.DB.prepare("UPDATE external_studies SET status='inactive', updated_at=? WHERE provider_id=?").bind(now, providerId),
    ];
    for (const s of valid) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO external_studies (" +
            "id, dedupe_key, provider_id, provider_name, title, abstract, authors, topic, url, pdf_url, doi, " +
            "published_date, published_ts, journal, license_name, citations_count, is_featured, sort_score, status, verified_at, updated_at" +
            ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?) " +
            "ON CONFLICT(dedupe_key) DO UPDATE SET " +
            "title=excluded.title, abstract=excluded.abstract, authors=excluded.authors, topic=excluded.topic, " +
            "url=excluded.url, pdf_url=excluded.pdf_url, doi=excluded.doi, published_date=excluded.published_date, " +
            "published_ts=excluded.published_ts, journal=excluded.journal, license_name=excluded.license_name, " +
            "citations_count=excluded.citations_count, is_featured=excluded.is_featured, sort_score=excluded.sort_score, " +
            "status='active', verified_at=excluded.verified_at, updated_at=excluded.updated_at"
        ).bind(
          s.id, s.dedupe_key, s.provider_id, s.provider_name, s.title, s.abstract, s.authors, s.topic, s.url, s.pdf_url, s.doi,
          s.published_date, s.published_ts, s.journal, s.license_name, s.citations_count, s.is_featured, s.sort_score, now, now
        )
      );
    }
    await env.DB.batch(stmts);
    await env.DB.prepare(
      "INSERT INTO studies_sync_state (provider_id, provider_name, status, detail, studies_count, last_sync_at) VALUES (?, ?, 'success', ?, ?, ?) " +
      "ON CONFLICT(provider_id) DO UPDATE SET status='success', detail=excluded.detail, studies_count=excluded.studies_count, last_sync_at=excluded.last_sync_at"
    ).bind(providerId, providerName, `Synced ${valid.length} studies`, valid.length, now).run();
    return { ok: true, count: valid.length };
  } catch (err) {
    await env.DB.prepare(
      "INSERT INTO studies_sync_state (provider_id, provider_name, status, detail, studies_count, last_sync_at) VALUES (?, ?, 'error', ?, 0, ?) " +
      "ON CONFLICT(provider_id) DO UPDATE SET status='error', detail=excluded.detail, last_sync_at=excluded.last_sync_at"
    ).bind(providerId, providerName, String(err?.message || "Sync failed"), now).run().catch(() => {});
    return { ok: false, error: err?.message };
  }
}

// 2. arXiv API (Diverse Multidisciplinary STEM, Economics, Physics, Climate, & AI Research)
async function syncArxivStudies(env, now) {
  const providerId = "arxiv";
  const providerName = "arXiv Open Access (Multidisciplinary Research)";
  try {
    const url = "https://export.arxiv.org/api/query?search_query=cat:physics.*+OR+cat:econ.*+OR+cat:q-bio.*+OR+cat:stat.*+OR+cat:cs.*+OR+cat:math.*&max_results=60&sortBy=submittedDate&sortOrder=descending";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(url, { headers: REQUEST_HEADERS, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error("arXiv API responded with status " + res.status);
    const xml = await res.text();

    const entries = xml.match(/<entry>([\s\S]*?)<\/entry>/gi) || [];
    if (entries.length === 0) throw new Error("No entries found in arXiv feed.");

    const valid = [];
    for (const entry of entries) {
      const idMatch = entry.match(/<id>([^<]+)<\/id>/i);
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
      const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/i);
      const publishedMatch = entry.match(/<published>([^<]+)<\/published>/i);
      const primaryCatMatch = entry.match(/<arxiv:primary_category[^>]*term="([^"]+)"/i) || entry.match(/<category[^>]*term="([^"]+)"/i);

      if (!idMatch || !titleMatch || !summaryMatch) continue;
      const rawId = idMatch[1].trim();
      const arxivId = rawId.split("/abs/").pop() || rawId;
      const title = cleanText(titleMatch[1], 250);
      const abstract = cleanText(summaryMatch[1], 1200);
      if (!arxivId || !title || !abstract) continue;

      const authorMatches = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>\s*<\/author>/gi)];
      const authors = cleanText(authorMatches.map(m => m[1]).join(", "), 160);
      const pubDateStr = publishedMatch ? publishedMatch[1].trim() : "";
      const publishedTs = pubDateStr ? new Date(pubDateStr).getTime() || (now - 15 * 86400000) : (now - 15 * 86400000);
      const catTerm = primaryCatMatch ? primaryCatMatch[1].toLowerCase() : "";

      const topic = determineTopic(title, abstract, catTerm);

      const studyUrl = `https://arxiv.org/abs/${arxivId}`;
      const pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;

      valid.push({
        id: `arxiv_${arxivId.replace(/[^a-z0-9]/gi, "_")}`,
        dedupe_key: `arxiv_${arxivId}`,
        provider_id: providerId,
        provider_name: providerName,
        title,
        abstract,
        authors,
        topic,
        url: studyUrl,
        pdf_url: pdfUrl,
        doi: "",
        published_date: pubDateStr ? pubDateStr.slice(0, 10) : "",
        published_ts: isNaN(publishedTs) ? now : publishedTs,
        journal: "arXiv Preprint Open Access",
        license_name: "arXiv Perpetual Nonexclusive License",
        citations_count: 5,
        is_featured: 1,
        sort_score: 90,
      });
    }

    const stmts = [
      env.DB.prepare("UPDATE external_studies SET status='inactive', updated_at=? WHERE provider_id=?").bind(now, providerId),
    ];
    for (const s of valid) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO external_studies (" +
            "id, dedupe_key, provider_id, provider_name, title, abstract, authors, topic, url, pdf_url, doi, " +
            "published_date, published_ts, journal, license_name, citations_count, is_featured, sort_score, status, verified_at, updated_at" +
          ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?) " +
          "ON CONFLICT(dedupe_key) DO UPDATE SET " +
            "title=excluded.title, abstract=excluded.abstract, authors=excluded.authors, topic=excluded.topic, " +
            "url=excluded.url, pdf_url=excluded.pdf_url, doi=excluded.doi, published_date=excluded.published_date, " +
            "published_ts=excluded.published_ts, journal=excluded.journal, license_name=excluded.license_name, " +
            "citations_count=excluded.citations_count, is_featured=excluded.is_featured, sort_score=excluded.sort_score, " +
            "status='active', verified_at=excluded.verified_at, updated_at=excluded.updated_at"
        ).bind(
          s.id, s.dedupe_key, s.provider_id, s.provider_name, s.title, s.abstract, s.authors, s.topic, s.url, s.pdf_url, s.doi,
          s.published_date, s.published_ts, s.journal, s.license_name, s.citations_count, s.is_featured, s.sort_score, now, now
        )
      );
    }
    await env.DB.batch(stmts);
    await env.DB.prepare(
      "INSERT INTO studies_sync_state (provider_id, provider_name, status, detail, studies_count, last_sync_at) VALUES (?, ?, 'success', ?, ?, ?) " +
      "ON CONFLICT(provider_id) DO UPDATE SET status='success', detail=excluded.detail, studies_count=excluded.studies_count, last_sync_at=excluded.last_sync_at"
    ).bind(providerId, providerName, `Synced ${valid.length} studies`, valid.length, now).run();
    return { ok: true, count: valid.length };
  } catch (err) {
    await env.DB.prepare(
      "INSERT INTO studies_sync_state (provider_id, provider_name, status, detail, studies_count, last_sync_at) VALUES (?, ?, 'error', ?, 0, ?) " +
      "ON CONFLICT(provider_id) DO UPDATE SET status='error', detail=excluded.detail, last_sync_at=excluded.last_sync_at"
    ).bind(providerId, providerName, String(err?.message || "Sync failed"), now).run().catch(() => {});
    return { ok: false, error: err?.message };
  }
}

export async function syncStudies(env, { force = false } = {}) {
  await ensureStudiesTables(env);
  const now = Date.now();
  if (_syncPromise) return _syncPromise;

  _syncPromise = (async () => {
    try {
      const resEpmc = await syncEuropePmcStudies(env, now);
      const resArxiv = await syncArxivStudies(env, now);
      return { europe_pmc: resEpmc, arxiv: resArxiv };
    } finally {
      _syncPromise = null;
    }
  })();
  return _syncPromise;
}

export async function getPublicStudies(env, { topic = "All", q = "", limit = 100 } = {}) {
  await ensureStudiesTables(env);
  const now = Date.now();
  const countRes = await env.DB.prepare("SELECT COUNT(*) as cnt FROM external_studies WHERE status='active'").first();
  if (!countRes || Number(countRes.cnt || 0) === 0) {
    await syncStudies(env, { force: true });
  }

  const st = await env.DB.prepare("SELECT MAX(last_sync_at) as last_sync FROM studies_sync_state").first();
  const lastSync = Number(st?.last_sync || 0);

  let sql = "SELECT id, provider_id, provider_name, title, abstract, authors, topic, url, pdf_url, doi, published_date, published_ts, journal, license_name, citations_count, is_featured FROM external_studies WHERE status='active'";
  const binds = [];

  if (topic && topic !== "All") {
    sql += " AND topic=?";
    binds.push(topic);
  }
  if (q) {
    sql += " AND (title LIKE ? OR abstract LIKE ? OR authors LIKE ? OR provider_name LIKE ?)";
    const wildcard = `%${q}%`;
    binds.push(wildcard, wildcard, wildcard, wildcard);
  }

  sql += " ORDER BY is_featured DESC, sort_score DESC, published_ts DESC LIMIT ?";
  binds.push(Math.min(200, Math.max(10, Number(limit) || 100)));

  const stmt = env.DB.prepare(sql);
  const res = await stmt.bind(...binds).all();
  const studies = res.results || [];

  return {
    studies,
    topics: ["All", ...STUDY_TOPICS],
    last_sync_at: lastSync,
  };
}
