// Real external Social feed aggregation (Bluesky public API + official RSS/Atom feeds)
// with persistent D1 caching, deduplication, safe URL/text sanitization, and preserved placeholder backup.

import {
  SOCIAL_PLACEHOLDER_BACKUP_KEY,
  SOCIAL_PLACEHOLDERS_BACKUP,
  SOCIAL_PLACEHOLDER_COUNTS,
} from "./socialPlaceholdersBackup.js";
import {
  MODERATION_RULE_VERSION,
  hasAiClassifierConfigured,
  ensureModerationTables,
  extractPlatformSafetySignals,
  deterministicTextCheck,
  normalizeAndInspectUrls,
  moderateExternalSocialItem,
  recheckStaleExternalPosts,
} from "./contentModeration.js";
import {
  getSocialVideosFeed,
  getSocialVideoById,
  syncSocialVideos,
} from "./socialVideos.js";

export const SOCIAL_SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
export const MAX_POST_RETENTION_MS = 72 * 3600 * 1000; // 72 hours preferred fresh window (3 days)
export const MAX_ARCHIVE_RETENTION_MS = 14 * 24 * 3600 * 1000; // 14 days DB retention cap so low-frequency topics & sparse DBs stay populated
const MAX_ACTIVE_POSTS_KEPT = 1800;
const MAX_COMMUNITY_POSTS_KEPT = 900;
const MAX_COMMUNITY_DETAIL_KEPT = 300;
const MAX_FEED_CANDIDATE_POOL = 1500;
const FEED_RECENCY_POOL_LIMIT = 800;
const FEED_POPULAR_POOL_LIMIT = 550;
const FEED_ARCHIVE_POOL_LIMIT = 400;
const ELIGIBLE_POST_MODERATION_SQL =
  "status='active' AND COALESCE(moderation_status,'') NOT IN ('rejected','quarantined','blocked','removed','flagged')";
const DISALLOWED_MOD_STATUSES = new Set(["rejected", "quarantined", "blocked", "removed", "flagged"]);
const DISALLOWED_POST_STATUSES = new Set([
  "moderation_blocked",
  "moderation_quarantined",
  "blocked",
  "removed",
  "inactive",
  "deleted",
  "hidden",
]);
const REQUEST_HEADERS = {
  "user-agent": "ProcinitySocialSync/1.0 (+https://procinity.app)",
  "accept-language": "en-US,en;q=0.9",
};

// Curated public Bluesky accounts & feed generators relevant to business, entrepreneurship,
// technology, professional development, and education.
export const COMMUNITY_LIST = [
  {
    id: "smallbiz",
    source_id: "bsky_feed_smallbiz",
    feed_uri: "at://did:plc:3g7ts53ig22cpwqca2ur6ewf/app.bsky.feed.generator/aaaco6n35p2mo",
    name: "Small Business Community",
    topic: "Business & finance",
    desc: "Small business owners, retail shopkeepers, and independent merchants sharing tips and stock updates.",
  },
  {
    id: "flipboard_biz",
    source_id: "bsky_feed_biz",
    feed_uri: "at://did:plc:cndfx4udwgvpjaakvxvh7wm5/app.bsky.feed.generator/flipboard-biz",
    name: "Business by Flipboard",
    topic: "Business & finance",
    desc: "Curated business, commerce, and industry news and discussions from active business leaders.",
  },
  {
    id: "founders",
    source_id: "bsky_feed_founders",
    feed_uri: "at://did:plc:3de7p3yicqz3nu3ca6pgulqu/app.bsky.feed.generator/aaacxw3eh2sjs",
    name: "Business & Entrepreneurs",
    topic: "Business & finance",
    desc: "Community of startup founders, solo entrepreneurs, and business builders sharing operational insights.",
  },
  {
    id: "design",
    source_id: "bsky_feed_design",
    feed_uri: "at://did:plc:fyal4ypom4hpb35m5wrtkg5l/app.bsky.feed.generator/aaacramas6xd4",
    name: "Graphic Design",
    topic: "Design",
    desc: "Visual design, branding, packaging, typography, and creative projects.",
  },
  {
    id: "marketing",
    source_id: "bsky_feed_marketing",
    feed_uri: "at://did:plc:5fezrezwgacemycc7zl33wgm/app.bsky.feed.generator/aaakqruzvjp32",
    name: "Digital Marketing",
    topic: "Marketing",
    desc: "Customer acquisition, digital campaigns, content strategy, and business growth ideas.",
  },
  {
    id: "legal",
    source_id: "bsky_feed_legal",
    feed_uri: "at://did:plc:wxesy5dxtsjsdc6pra5fwnhc/app.bsky.feed.generator/aaabpmwhwbpiy",
    name: "LawSky Legal Community",
    topic: "Lawyers & Legal",
    desc: "Legal professionals, attorneys, and law specialists discussing contracts, compliance, and policy.",
  },
  {
    id: "photo",
    source_id: "bsky_feed_photo",
    feed_uri: "at://did:plc:ojisdwhv5b7tzitkipo3yx3f/app.bsky.feed.generator/aaao3rw3oxwku",
    name: "Photography Community",
    topic: "Photography",
    desc: "Professional photographers, camera techniques, lighting, portfolio work, and photo shoots.",
  },
  {
    id: "arch",
    source_id: "bsky_feed_arch",
    feed_uri: "at://did:plc:vh47ujvk4v5tlix3c7tgjihk/app.bsky.feed.generator/aaacf5pqpkr74",
    name: "Architecture & Design",
    topic: "Design",
    desc: "Architects, spatial planners, interior concepts, and structural trades discussing projects.",
  },
  {
    id: "academic",
    source_id: "bsky_feed_academicsky",
    feed_uri: "at://did:plc:4jb3re5tvklsvhuc3lkerj5q/app.bsky.feed.generator/aaak6p5s2f3cu",
    name: "AcademicSky Education",
    topic: "Education & Research",
    desc: "Educators, academic researchers, curriculum leads, and university scholars.",
  },
  {
    id: "tech",
    source_id: "bsky_feed_tech",
    feed_uri: "at://did:plc:cndfx4udwgvpjaakvxvh7wm5/app.bsky.feed.generator/flipboard-tech",
    name: "Tech by Flipboard",
    topic: "Technology",
    desc: "Software engineers, app builders, developer tools, and technology infrastructure.",
  },
];

// Curated genuine Uganda, East Africa, and international communities verified via Bluesky Public API.
export const BSKY_ORG_COMMUNITIES = [
  {
    id: "ug_visit",
    source_id: "bsky_org_visituganda",
    actor: "visituganda.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
    include_posts: true,
  },
  {
    id: "ug_hype",
    source_id: "bsky_org_hypeuganda",
    actor: "hypeuganda.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
  },
  {
    id: "ug_wakiso_cycling",
    source_id: "bsky_org_wakisocycling",
    actor: "wakisocyclingclub.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
  },
  {
    id: "ug_gorilla_safaris",
    source_id: "bsky_org_katlandsafaris",
    actor: "katlandsafaris.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
  },
  {
    id: "ea_cordio",
    source_id: "bsky_org_cordioea",
    actor: "cordioea.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
  },
  {
    id: "af_econ_history",
    source_id: "bsky_org_africaneconhist",
    actor: "africaneconhist.bsky.social",
    topic: "Business & finance",
    is_uganda: true,
  },
  {
    id: "af_country",
    source_id: "bsky_org_africasacountry",
    actor: "africasacountry.bsky.social",
    topic: "Uganda & East Africa",
    is_uganda: true,
  },
  {
    id: "af_lifespring",
    source_id: "bsky_org_lisaidefender",
    actor: "lisaidefender.bsky.social",
    topic: "Farming & Gardening",
    is_uganda: true,
  },
  {
    id: "bsky_devto",
    source_id: "bsky_org_devto",
    actor: "dev.to",
    topic: "Web & App Developers",
    is_uganda: false,
    include_posts: true,
  },
  {
    id: "bsky_atmosphere",
    source_id: "bsky_org_atmosphere",
    actor: "atmosphere.community",
    topic: "Technology",
    is_uganda: false,
    include_posts: true,
  },
  {
    id: "bsky_restofworld",
    source_id: "bsky_org_restofworld",
    actor: "restofworld.org",
    topic: "Technology",
    is_uganda: false,
  },
];

// Curated genuine international and African communities verified via public Lemmy API v3.
export const LEMMY_COMMUNITIES = [
  { id: "lemmy_africa_baraza", slug: "africa", host: "baraza.africa", topic: "Uganda & East Africa", is_uganda: true },
  { id: "lemmy_technology", slug: "technology", host: "lemmy.world", topic: "Technology" },
  { id: "lemmy_selfhosted", slug: "selfhosted", host: "lemmy.world", topic: "Technology" },
  { id: "lemmy_science", slug: "science", host: "lemmy.world", topic: "Science" },
  { id: "lemmy_cooking", slug: "cooking", host: "lemmy.world", topic: "Food & Dining" },
  { id: "lemmy_books", slug: "books", host: "lemmy.world", topic: "Reading & writing" },
  { id: "lemmy_food_beehaw", slug: "food", host: "beehaw.org", topic: "Food & Dining" },
  { id: "lemmy_photography", slug: "photography", host: "lemmy.ml", topic: "Photography" },
  { id: "lemmy_gardening", slug: "gardening", host: "lemmy.world", topic: "Farming & Gardening" },
  { id: "lemmy_frugal", slug: "frugal", host: "lemmy.world", topic: "Business & finance" },
  { id: "lemmy_webdev", slug: "webdev", host: "programming.dev", topic: "Web & App Developers" },
  { id: "lemmy_personalfinance", slug: "personalfinance", host: "lemmy.ml", topic: "Business & finance" },
  { id: "lemmy_wildlife_photo", slug: "wildlifephotography", host: "lemmy.world", topic: "Photography" },
  { id: "lemmy_film_photo", slug: "analog", host: "lemmy.world", topic: "Photography" },
  { id: "lemmy_business", slug: "business", host: "lemmy.world", topic: "Business & finance" },
  { id: "lemmy_permaculture", slug: "permaculture", host: "lemmy.world", topic: "Farming & Gardening" },
  { id: "lemmy_art", slug: "art", host: "lemmy.world", topic: "Design" },
];

export const BSKY_PUBLISHER_SOURCES = [
  {
    id: "bsky_techreview",
    kind: "bluesky",
    method: "author",
    actor: "technologyreview.com",
    name: "MIT Technology Review",
    section: "explore",
    topic: "Technology",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=technologyreview.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_techcrunch",
    kind: "bluesky",
    method: "author",
    actor: "techcrunch.com",
    name: "TechCrunch",
    section: "explore",
    topic: "Entrepreneurship & Tech",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=techcrunch.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_fastcompany",
    kind: "bluesky",
    method: "author",
    actor: "fastcompany.com",
    name: "Fast Company",
    section: "explore",
    topic: "Business & Innovation",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=fastcompany.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_inc",
    kind: "bluesky",
    method: "author",
    actor: "inc.com",
    name: "Inc. Magazine",
    section: "explore",
    topic: "Entrepreneurship",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=inc.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_edsurge",
    kind: "bluesky",
    method: "author",
    actor: "edsurge.com",
    name: "EdSurge",
    section: "explore",
    topic: "Education",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=edsurge.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_khanacademy",
    kind: "bluesky",
    method: "author",
    actor: "khanacademy.org",
    name: "Khan Academy",
    section: "explore",
    topic: "Education",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=khanacademy.org&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_economist",
    kind: "bluesky",
    method: "author",
    actor: "economist.com",
    name: "The Economist",
    section: "explore",
    topic: "Business",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=economist.com&filter=posts_no_replies&limit=35",
  },
  {
    id: "bsky_arstechnica",
    kind: "bluesky",
    method: "author",
    actor: "arstechnica.com",
    name: "Ars Technica",
    section: "explore",
    topic: "Technology",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=arstechnica.com&filter=posts_no_replies&limit=35",
  },
];

export const BSKY_PROFESSIONAL_SOURCES = [
  {
    id: "bsky_prof_simon",
    kind: "bluesky",
    method: "author",
    actor: "simonwillison.net",
    name: "Simon Willison",
    section: "personnel",
    profession: "Designers",
    role: "AI Researcher & Open Source Founder",
    topic: "Technology & Software Design",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=simonwillison.net&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_galloway",
    kind: "bluesky",
    method: "author",
    actor: "profgalloway.com",
    name: "Scott Galloway",
    section: "personnel",
    profession: "Marketing",
    role: "NYU Stern Professor & Serial Entrepreneur",
    topic: "Marketing & Strategy",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=profgalloway.com&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_masnick",
    kind: "bluesky",
    method: "author",
    actor: "masnick.com",
    name: "Mike Masnick",
    section: "personnel",
    profession: "Lawyers",
    role: "Techdirt Founder & IP / Tech Policy Lead",
    topic: "Lawyers & Tech Policy",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=masnick.com&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_jerry",
    kind: "bluesky",
    method: "author",
    actor: "jerrylevine.com",
    name: "Jerry Levine",
    section: "personnel",
    profession: "Lawyers",
    role: "Commercial Attorney & Legal Tech Evangelist",
    topic: "Lawyers & Commercial Legal",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=jerrylevine.com&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_edzitron",
    kind: "bluesky",
    method: "author",
    actor: "edzitron.com",
    name: "Ed Zitron",
    section: "personnel",
    profession: "Brand Managers",
    role: "CEO at EZPR & Brand Strategist",
    topic: "Brand Strategy & Communications",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=edzitron.com&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_casey",
    kind: "bluesky",
    method: "author",
    actor: "caseynewton.bsky.social",
    name: "Casey Newton",
    section: "personnel",
    profession: "Marketing",
    role: "Founder & Editor at Platformer",
    topic: "Digital Media & Growth",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=caseynewton.bsky.social&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_rand",
    kind: "bluesky",
    method: "author",
    actor: "randfish.bsky.social",
    name: "Rand Fishkin",
    section: "personnel",
    profession: "Marketing",
    role: "Co-founder of SparkToro & Business Author",
    topic: "Audience Research & Marketing",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=randfish.bsky.social&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_tim",
    kind: "bluesky",
    method: "author",
    actor: "timoreilly.bsky.social",
    name: "Tim O'Reilly",
    section: "personnel",
    profession: "Brand Managers",
    role: "Founder & CEO at O'Reilly Media",
    topic: "Brand Leadership & Publishing",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=timoreilly.bsky.social&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_reid",
    kind: "bluesky",
    method: "author",
    actor: "reidhoffman.bsky.social",
    name: "Reid Hoffman",
    section: "personnel",
    profession: "Main",
    role: "Co-Founder of LinkedIn & Entrepreneur",
    topic: "Entrepreneurship & Scaling",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=reidhoffman.bsky.social&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_gabriella",
    kind: "bluesky",
    method: "author",
    actor: "gabriellanonino.com",
    name: "Gabriella Nonino",
    section: "personnel",
    profession: "Photographers",
    role: "Professional Photographer & Visual Creator",
    topic: "Photographers & Visuals",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=gabriellanonino.com&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_kyle",
    kind: "bluesky",
    method: "author",
    actor: "photosbykyle.bsky.social",
    name: "Kyle",
    section: "personnel",
    profession: "Photographers",
    role: "Street & Film Photographer",
    topic: "Photographers & Visuals",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=photosbykyle.bsky.social&filter=posts_no_replies&limit=20",
  },
  {
    id: "bsky_prof_dominik",
    kind: "bluesky",
    method: "author",
    actor: "dominik-wilkowski.com",
    name: "Dominik Wilkowski",
    section: "personnel",
    profession: "Designers",
    role: "CTO & Design Systems Lead",
    topic: "Designers & UX Architecture",
    feedUrl: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=dominik-wilkowski.com&filter=posts_no_replies&limit=20",
  },
];

export const BSKY_COMMUNITY_SOURCES = [
  ...COMMUNITY_LIST.map((c) => ({
    id: c.source_id,
    kind: "bluesky",
    method: "feed",
    section: "community",
    community_id: c.id,
    community_name: c.name,
    community_emoji: "",
    community_desc: c.desc,
    name: c.name,
    topic: c.topic,
    feedUrl: `https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=${encodeURIComponent(c.feed_uri)}&limit=45`,
  })),
  ...BSKY_ORG_COMMUNITIES.filter((c) => c.include_posts).map((c) => ({
    id: c.source_id + "_posts",
    kind: "bluesky",
    method: "author",
    section: "community",
    community_id: c.id,
    community_name: "",
    community_emoji: "",
    community_desc: "",
    name: c.actor,
    topic: c.topic,
    feedUrl: `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(c.actor)}&filter=posts_no_replies&limit=25`,
  })),
];

export const BSKY_SOURCES = [
  ...BSKY_PUBLISHER_SOURCES,
  ...BSKY_PROFESSIONAL_SOURCES,
  ...BSKY_COMMUNITY_SOURCES,
];

// Official RSS & Atom feeds from reputable business, technology, entrepreneurship, and education publishers.
export const RSS_SOURCES = [
  {
    id: "rss_mit_techreview",
    kind: "rss",
    name: "MIT Technology Review",
    topic: "Technology",
    feedUrl: "https://www.technologyreview.com/feed/",
    siteUrl: "https://www.technologyreview.com",
  },
  {
    id: "rss_mit_sloan",
    kind: "rss",
    name: "MIT Sloan Management Review",
    topic: "Business & Leadership",
    feedUrl: "https://sloanreview.mit.edu/feed/",
    siteUrl: "https://sloanreview.mit.edu",
  },
  {
    id: "rss_techcrunch",
    kind: "rss",
    name: "TechCrunch",
    topic: "Entrepreneurship & Tech",
    feedUrl: "https://techcrunch.com/feed/",
    siteUrl: "https://techcrunch.com",
  },
  {
    id: "rss_entrepreneur",
    kind: "rss",
    name: "Entrepreneur",
    topic: "Entrepreneurship",
    feedUrl: "https://www.entrepreneur.com/latest.rss",
    siteUrl: "https://www.entrepreneur.com",
  },
  {
    id: "rss_fastcompany",
    kind: "rss",
    name: "Fast Company",
    topic: "Business & Design",
    feedUrl: "https://www.fastcompany.com/latest/rss",
    siteUrl: "https://www.fastcompany.com",
  },
  {
    id: "rss_arstechnica",
    kind: "rss",
    name: "Ars Technica",
    topic: "Technology",
    feedUrl: "https://feeds.arstechnica.com/arstechnica/technology-lab",
    siteUrl: "https://arstechnica.com",
  },
  {
    id: "rss_edsurge",
    kind: "rss",
    name: "EdSurge",
    topic: "Education",
    feedUrl: "https://www.edsurge.com/articles_rss",
    siteUrl: "https://www.edsurge.com",
  },
  {
    id: "rss_mit_ai",
    kind: "rss",
    name: "MIT News",
    topic: "Technology & Education",
    feedUrl: "https://news.mit.edu/rss/topic/artificial-intelligence2",
    siteUrl: "https://news.mit.edu",
  },
  {
    id: "rss_verge_atom",
    kind: "rss",
    name: "The Verge",
    topic: "Technology",
    feedUrl: "https://www.theverge.com/rss/index.xml",
    siteUrl: "https://www.theverge.com",
  },
  {
    id: "rss_insidehighered",
    kind: "rss",
    name: "Inside Higher Ed",
    topic: "Education & Career",
    feedUrl: "https://insidehighered.com/rss.xml",
    siteUrl: "https://www.insidehighered.com",
  },
];

const _readyDbs = new WeakSet();
let _syncPromise = null;
let _profilesSyncPromise = null;
let _communitiesSyncPromise = null;

export function isSocialSyncInProgress() {
  return !!_syncPromise;
}

export async function ensureSocialTables(env) {
  if (!env || !env.DB || _readyDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_social_posts (" +
        "id TEXT PRIMARY KEY," +
        "dedupe_key TEXT NOT NULL UNIQUE," +
        "source_kind TEXT NOT NULL," +
        "source_id TEXT NOT NULL," +
        "source_name TEXT NOT NULL," +
        "author_name TEXT NOT NULL DEFAULT ''," +
        "author_handle TEXT NOT NULL DEFAULT ''," +
        "author_avatar TEXT NOT NULL DEFAULT ''," +
        "author_url TEXT NOT NULL DEFAULT ''," +
        "title TEXT NOT NULL DEFAULT ''," +
        "content TEXT NOT NULL DEFAULT ''," +
        "original_url TEXT NOT NULL," +
        "image_url TEXT NOT NULL DEFAULT ''," +
        "external_link_url TEXT NOT NULL DEFAULT ''," +
        "external_link_title TEXT NOT NULL DEFAULT ''," +
        "published_at TEXT NOT NULL DEFAULT ''," +
        "published_ts INTEGER NOT NULL DEFAULT 0," +
        "topic TEXT NOT NULL DEFAULT ''," +
        "feed_section TEXT NOT NULL DEFAULT 'explore'," +
        "extra_json TEXT NOT NULL DEFAULT '{}'," +
        "orig_likes INTEGER DEFAULT NULL," +
        "orig_comments INTEGER DEFAULT NULL," +
        "orig_reposts INTEGER DEFAULT NULL," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "fetched_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ext_social_active ON external_social_posts(status, published_ts DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ext_social_source ON external_social_posts(source_kind, source_id, status, published_ts DESC)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_sync_state (" +
        "source_id TEXT PRIMARY KEY," +
        "source_kind TEXT NOT NULL," +
        "source_name TEXT NOT NULL," +
        "feed_url TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL," +
        "detail TEXT NOT NULL DEFAULT ''," +
        "posts_count INTEGER NOT NULL DEFAULT 0," +
        "last_sync_at INTEGER NOT NULL DEFAULT 0" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_placeholder_backup (" +
        "backup_key TEXT PRIMARY KEY," +
        "payload_json TEXT NOT NULL," +
        "item_counts_json TEXT NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_feed_settings (" +
        "setting_key TEXT PRIMARY KEY," +
        "setting_value TEXT NOT NULL," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_social_profiles (" +
        "id TEXT PRIMARY KEY," +
        "source_id TEXT NOT NULL UNIQUE," +
        "actor TEXT NOT NULL," +
        "did TEXT NOT NULL DEFAULT ''," +
        "name TEXT NOT NULL," +
        "handle TEXT NOT NULL DEFAULT ''," +
        "avatar TEXT NOT NULL DEFAULT ''," +
        "profession TEXT NOT NULL DEFAULT ''," +
        "role TEXT NOT NULL DEFAULT ''," +
        "location TEXT NOT NULL DEFAULT ''," +
        "profile_url TEXT NOT NULL," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS external_social_communities (" +
        "id TEXT PRIMARY KEY," +
        "source_id TEXT NOT NULL UNIQUE," +
        "feed_uri TEXT NOT NULL," +
        "name TEXT NOT NULL," +
        "emoji TEXT NOT NULL DEFAULT ''," +
        "avatar TEXT NOT NULL DEFAULT ''," +
        "topic TEXT NOT NULL DEFAULT ''," +
        "description TEXT NOT NULL DEFAULT ''," +
        "like_count INTEGER NOT NULL DEFAULT 0," +
        "members_count INTEGER DEFAULT NULL," +
        "active_week INTEGER DEFAULT NULL," +
        "members_label TEXT NOT NULL DEFAULT ''," +
        "source_platform TEXT NOT NULL DEFAULT 'Bluesky'," +
        "is_uganda INTEGER NOT NULL DEFAULT 0," +
        "community_url TEXT NOT NULL DEFAULT ''," +
        "status TEXT NOT NULL DEFAULT 'active'," +
        "updated_at INTEGER NOT NULL" +
      ")"
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_post_likes (" +
        "post_id TEXT NOT NULL," +
        "user_id TEXT NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "PRIMARY KEY (post_id, user_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_soc_post_likes_post ON social_post_likes(post_id)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_comments (" +
        "id TEXT PRIMARY KEY," +
        "post_id TEXT NOT NULL," +
        "parent_comment_id TEXT NOT NULL DEFAULT ''," +
        "parent_source TEXT NOT NULL DEFAULT 'procinity'," +
        "user_id TEXT NOT NULL," +
        "author_name TEXT NOT NULL DEFAULT ''," +
        "text TEXT NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "status TEXT NOT NULL DEFAULT 'active'" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_soc_comments_post ON social_comments(post_id, status, created_at ASC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_soc_comments_parent ON social_comments(post_id, parent_comment_id, status)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS social_comment_likes (" +
        "comment_id TEXT NOT NULL," +
        "post_id TEXT NOT NULL," +
        "user_id TEXT NOT NULL," +
        "created_at INTEGER NOT NULL," +
        "PRIMARY KEY (comment_id, post_id, user_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_soc_cmt_likes_post ON social_comment_likes(post_id, comment_id)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS user_follows (" +
        "id TEXT PRIMARY KEY," +
        "user_id TEXT NOT NULL," +
        "target_type TEXT NOT NULL," +
        "target_id TEXT NOT NULL," +
        "target_key TEXT NOT NULL DEFAULT ''," +
        "created_at INTEGER NOT NULL," +
        "UNIQUE(user_id, target_type, target_id)" +
      ")"
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_user_follows_user ON user_follows(user_id, created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_user_follows_target ON user_follows(target_type, target_id)"),
  ]);

  const alterStmts = [
    { table: "external_social_posts", sql: "ALTER TABLE external_social_posts ADD COLUMN feed_section TEXT NOT NULL DEFAULT 'explore'" },
    { table: "external_social_posts", sql: "ALTER TABLE external_social_posts ADD COLUMN extra_json TEXT NOT NULL DEFAULT '{}'" },
    { table: "external_social_posts", sql: "ALTER TABLE external_social_posts ADD COLUMN orig_likes INTEGER DEFAULT NULL" },
    { table: "external_social_posts", sql: "ALTER TABLE external_social_posts ADD COLUMN orig_comments INTEGER DEFAULT NULL" },
    { table: "external_social_posts", sql: "ALTER TABLE external_social_posts ADD COLUMN orig_reposts INTEGER DEFAULT NULL" },
    { table: "external_social_communities", sql: "ALTER TABLE external_social_communities ADD COLUMN members_count INTEGER DEFAULT NULL" },
    { table: "external_social_communities", sql: "ALTER TABLE external_social_communities ADD COLUMN active_week INTEGER DEFAULT NULL" },
    { table: "external_social_communities", sql: "ALTER TABLE external_social_communities ADD COLUMN members_label TEXT NOT NULL DEFAULT ''" },
    { table: "external_social_communities", sql: "ALTER TABLE external_social_communities ADD COLUMN source_platform TEXT NOT NULL DEFAULT 'Bluesky'" },
    { table: "external_social_communities", sql: "ALTER TABLE external_social_communities ADD COLUMN is_uganda INTEGER NOT NULL DEFAULT 0" },
    { table: "user_follows", sql: "ALTER TABLE user_follows ADD COLUMN target_key TEXT NOT NULL DEFAULT ''" },
    { table: "user_follows", sql: "CREATE UNIQUE INDEX IF NOT EXISTS idx_user_follows_unique ON user_follows(user_id, target_type, target_id)" },
    { table: "external_social_posts", sql: "CREATE INDEX IF NOT EXISTS idx_ext_social_section ON external_social_posts(feed_section, status, published_ts DESC)" },
  ];
  for (const item of alterStmts) {
    try {
      await env.DB.prepare(item.sql).run();
    } catch (e) {
      const msg = String(e && e.message ? e.message : e).toLowerCase();
      const isExpectedDuplicate = msg.includes("duplicate column") || msg.includes("already exists") || msg.includes("index");
      if (!isExpectedDuplicate) {
        console.error("[Schema Initialization Warning] Table:", item.table, "Operation:", item.sql, "Error:", e && e.message ? e.message : e);
      }
    }
  }

  await ensureModerationTables(env);

  const now = Date.now();
  try {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO social_placeholder_backup(backup_key,payload_json,item_counts_json,created_at,updated_at) VALUES(?,?,?,?,?)"
    )
      .bind(
        SOCIAL_PLACEHOLDER_BACKUP_KEY,
        JSON.stringify(SOCIAL_PLACEHOLDERS_BACKUP),
        JSON.stringify(SOCIAL_PLACEHOLDER_COUNTS),
        now,
        now
      )
      .run();

    await env.DB.prepare(
      "INSERT OR IGNORE INTO social_feed_settings(setting_key,setting_value,updated_at) VALUES('feed_mode','external',?)"
    )
      .bind(now)
      .run();
  } catch (e) {
    console.error("[Schema Initialization Error] Failed inserting defaults:", e && e.message ? e.message : e);
    throw e;
  }

  _readyDbs.add(env.DB);
}

function isDisallowedHost(hostname) {
  const h = String(hostname || "").trim().toLowerCase();
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" || h === "[::1]") return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return true;
  return false;
}

export function safeHttpsUrl(raw, baseOrigin = "") {
  if (typeof raw !== "string") return "";
  let s = decodeHtmlEntities(raw).trim();
  if (!s) return "";
  if (s.startsWith("//")) s = "https:" + s;
  try {
    const u = baseOrigin ? new URL(s, baseOrigin) : new URL(s);
    if (u.protocol !== "https:") return "";
    if (u.username || u.password) return "";
    if (isDisallowedHost(u.hostname)) return "";
    return u.href;
  } catch {
    return "";
  }
}

export function decodeHtmlEntities(s) {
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
    laquo: "«",
    raquo: "»",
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

export function cleanPlainText(raw, maxLen = 500) {
  if (raw == null) return "";
  let s = String(raw);
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");
  s = decodeHtmlEntities(s);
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

function unwrapCdata(raw) {
  if (!raw) return "";
  return String(raw).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1").trim();
}

function extractTag(block, tagName) {
  const escTag = tagName.replace(/[:]/g, "\\:");
  const re = new RegExp(`<${escTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escTag}>`, "i");
  const m = block.match(re);
  return m ? unwrapCdata(m[1]) : "";
}

function extractAtomLink(block) {
  const linkTags = block.match(/<link\b[^>]*>/gi) || [];
  let alt = "";
  let first = "";
  for (const tag of linkTags) {
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (!hrefMatch) continue;
    const href = hrefMatch[1] || hrefMatch[2] || "";
    const relMatch = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const rel = (relMatch ? (relMatch[1] || relMatch[2] || "") : "alternate").toLowerCase();
    if (!first) first = href;
    if (rel === "alternate" && !alt) alt = href;
  }
  return alt || first || "";
}

function extractRssThumbnail(block, baseOrigin) {
  const attrPatterns = [
    /<media:content\b[^>]*\burl\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi,
    /<media:thumbnail\b[^>]*\burl\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi,
    /<enclosure\b[^>]*\burl\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi,
  ];
  for (const re of attrPatterns) {
    let m;
    while ((m = re.exec(block)) !== null) {
      const tag = m[0];
      const urlVal = m[1] || m[2] || "";
      if (/<enclosure/i.test(tag)) {
        const typeMatch = tag.match(/\btype\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
        const mime = (typeMatch ? (typeMatch[1] || typeMatch[2] || "") : "").toLowerCase();
        if (mime && !mime.startsWith("image/")) continue;
      }
      const clean = safeHttpsUrl(urlVal, baseOrigin);
      if (clean && !/\.(mp3|mp4|m4a|pdf|wav|ogg)(\?|$)/i.test(clean)) return clean;
    }
  }
  const descRaw = unwrapCdata(extractTag(block, "content:encoded") || extractTag(block, "description") || extractTag(block, "content") || "");
  const decodedDesc = decodeHtmlEntities(descRaw);
  const imgMatch = decodedDesc.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
  if (imgMatch) {
    const clean = safeHttpsUrl(imgMatch[1] || imgMatch[2] || "", baseOrigin);
    if (clean && !/1x1|pixel|spacer|feedburner|doubleclick/i.test(clean)) return clean;
  }
  return "";
}

function parseTimestamp(rawDate) {
  if (!rawDate) return { iso: "", ts: 0 };
  const s = cleanPlainText(rawDate, 80);
  const t = Date.parse(s);
  if (!Number.isFinite(t) || t <= 0) return { iso: "", ts: 0 };
  const now = Date.now();
  const clamped = t > now + 24 * 3600 * 1000 ? now : t;
  return { iso: new Date(clamped).toISOString(), ts: clamped };
}

function canonicalDedupeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref|source)$/i.test(k)) u.searchParams.delete(k);
    }
    return u.href;
  } catch {
    return url;
  }
}

export function parseRssOrAtomXml(xmlText, source) {
  const xml = String(xmlText || "");
  if (!xml.trim()) return [];
  const baseOrigin = source.siteUrl || source.feedUrl;
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const blocks = isAtom
    ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || []
    : xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  const posts = [];
  for (const block of blocks.slice(0, 40)) {
    const rawTitle = extractTag(block, "title");
    const title = cleanPlainText(rawTitle, 240);
    if (!title) continue;

    const rawLink = isAtom
      ? extractAtomLink(block) || extractTag(block, "id")
      : extractTag(block, "link") || extractAtomLink(block);
    const originalUrl = safeHttpsUrl(unwrapCdata(rawLink), baseOrigin);
    if (!originalUrl) continue;

    let authorName = "";
    let authorUrl = "";
    if (isAtom) {
      const authorBlock = extractTag(block, "author");
      if (authorBlock) {
        authorName = cleanPlainText(extractTag(authorBlock, "name") || authorBlock, 80);
        authorUrl = safeHttpsUrl(extractTag(authorBlock, "uri"), baseOrigin);
      }
    } else {
      authorName = cleanPlainText(extractTag(block, "dc:creator") || extractTag(block, "author"), 80);
      if (authorName && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorName)) {
        authorName = "";
      }
    }

    const rawDate = isAtom
      ? extractTag(block, "published") || extractTag(block, "updated")
      : extractTag(block, "pubDate") || extractTag(block, "dc:date") || extractTag(block, "published");
    const parsedDate = parseTimestamp(rawDate);
    if (!parsedDate.ts) continue;

    const rawSummary = isAtom
      ? extractTag(block, "summary") || extractTag(block, "content")
      : extractTag(block, "description") || extractTag(block, "content:encoded");
    const fullRawSummary = isAtom
      ? extractTag(block, "content") || extractTag(block, "summary")
      : extractTag(block, "content:encoded") || extractTag(block, "description");
    let excerpt = cleanPlainText(rawSummary, 320);
    if (excerpt.toLowerCase() === title.toLowerCase()) excerpt = "";
    let fullContent = cleanPlainText(fullRawSummary, 2400);
    if (fullContent.toLowerCase() === title.toLowerCase()) fullContent = "";

    const imageUrl = extractRssThumbnail(block, baseOrigin);
    const canonical = canonicalDedupeUrl(originalUrl);
    const dedupeKey = "rss:" + canonical;

    const extra = {
      profession: source.profession || "",
      role: source.role || "",
      community_id: source.community_id || "",
      community_name: source.community_name || "",
      community_emoji: "",
      community_desc: source.community_desc || "",
      community_members: source.community_members || "",
      topic: source.topic || "",
      full_content: fullContent && fullContent.length > excerpt.length ? fullContent : "",
      orig_likes: null,
      orig_comments: null,
      orig_reposts: null,
    };

    posts.push({
      id: "soc_" + hashString(dedupeKey),
      dedupe_key: dedupeKey,
      source_kind: "rss",
      source_id: source.id,
      source_name: source.name,
      author_name: authorName,
      author_handle: "",
      author_avatar: "",
      author_url: authorUrl || safeHttpsUrl(source.siteUrl),
      title,
      content: excerpt,
      original_url: originalUrl,
      image_url: imageUrl,
      external_link_url: "",
      external_link_title: "",
      published_at: parsedDate.iso,
      published_ts: parsedDate.ts,
      topic: source.topic || "Business & Technology",
      feed_section: "explore",
      extra_json: JSON.stringify(extra),
      orig_likes: null,
      orig_comments: null,
      orig_reposts: null,
    });
  }
  return posts;
}

function hashString(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function parseBlueskyFeedResponse(data, source) {
  const feed = Array.isArray(data && data.feed) ? data.feed : [];
  const posts = [];
  for (const item of feed) {
    if (!item || !item.post) continue;
    // For author feeds, skip reposts of unrelated third parties to preserve clean curated provenance.
    if (source.method === "author" && item.reason) continue;

    const p = item.post;
    const rec = p.record || {};
    if (source.method === "author" && rec.reply) continue;

    // Platform safety labels (author, post, embed, quoted record)
    const sig = extractPlatformSafetySignals(p);
    if (sig.blocked) continue;

    const rawText = cleanPlainText(rec.text || "", 1500);
    if (!rawText) continue;

    const uri = String(p.uri || "").trim();
    const parts = uri.match(/^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/);
    const author = p.author || {};
    const handle = cleanPlainText(author.handle || "", 120).replace(/^@/, "");
    const didOrHandle = handle || (parts ? parts[1] : "");
    const rkey = parts ? parts[2] : "";
    if (!didOrHandle || !rkey) continue;

    const originalUrl = safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(didOrHandle)}/post/${encodeURIComponent(rkey)}`);
    if (!originalUrl) continue;

    const authorUrl = safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(didOrHandle)}`);
    const authorName = cleanPlainText(author.displayName || handle || source.name, 100);
    const authorAvatar = safeHttpsUrl(author.avatar || "");
    const parsedDate = parseTimestamp(rec.createdAt || p.indexedAt || "");
    if (!parsedDate.ts) continue;

    let imageUrl = "";
    const images = [];
    let extUrl = "";
    let extTitle = "";
    const altTexts = [];
    let quoteText = "";
    const embed = p.embed || {};
    if (Array.isArray(embed.images) && embed.images.length) {
      for (const im of embed.images.slice(0, 4)) {
        const u = safeHttpsUrl((im && (im.fullsize || im.thumb)) || "");
        if (u) images.push(u);
        if (im && im.alt) altTexts.push(cleanPlainText(im.alt, 200));
      }
      imageUrl = images[0] || "";
    } else if (embed.video) {
      const vt = safeHttpsUrl(embed.video.thumbnail || "");
      if (vt) {
        imageUrl = vt;
        images.push(vt);
      }
      if (embed.video.alt) altTexts.push(cleanPlainText(embed.video.alt, 200));
    } else if (embed.external) {
      imageUrl = safeHttpsUrl(embed.external.thumb || "");
      if (imageUrl) images.push(imageUrl);
      extUrl = safeHttpsUrl(embed.external.uri || "");
      extTitle = cleanPlainText(embed.external.title || "", 200);
    } else if (embed.media) {
      if (Array.isArray(embed.media.images) && embed.media.images.length) {
        for (const im of embed.media.images.slice(0, 4)) {
          const u = safeHttpsUrl((im && (im.fullsize || im.thumb)) || "");
          if (u) images.push(u);
          if (im && im.alt) altTexts.push(cleanPlainText(im.alt, 200));
        }
        imageUrl = images[0] || "";
      } else if (embed.media.video) {
        const vt = safeHttpsUrl(embed.media.video.thumbnail || "");
        if (vt) {
          imageUrl = vt;
          images.push(vt);
        }
        if (embed.media.video.alt) altTexts.push(cleanPlainText(embed.media.video.alt, 200));
      } else if (embed.media.external) {
        imageUrl = safeHttpsUrl(embed.media.external.thumb || "");
        if (imageUrl) images.push(imageUrl);
        extUrl = safeHttpsUrl(embed.media.external.uri || "");
        extTitle = cleanPlainText(embed.media.external.title || "", 200);
      }
    }
    if (embed.record && embed.record.value && embed.record.value.text) {
      quoteText = cleanPlainText(embed.record.value.text, 500);
    } else if (embed.record && embed.record.record && embed.record.record.value && embed.record.record.value.text) {
      quoteText = cleanPlainText(embed.record.record.value.text, 500);
    }

    const origLikes = Number.isInteger(p.likeCount) && p.likeCount >= 0 ? p.likeCount : null;
    const origComments = Number.isInteger(p.replyCount) && p.replyCount >= 0 ? p.replyCount : null;
    const origReposts = Number.isInteger(p.repostCount) && p.repostCount >= 0 ? p.repostCount : null;

    const feedSection = source.section || (source.method === "feed" ? "community" : "explore");
    const extra = {
      profession: source.profession || "",
      role: source.role || "",
      community_id: source.community_id || "",
      community_name: source.community_name || (source.section === "community" ? authorName : ""),
      community_emoji: "",
      community_desc: source.community_desc || "",
      community_members: source.community_members || "",
      topic: source.topic || "",
      images: images.length > 1 ? images : undefined,
      alt_text: altTexts.length ? altTexts.join(" ") : undefined,
      quote_text: quoteText || undefined,
      orig_likes: origLikes,
      orig_comments: origComments,
      orig_reposts: origReposts,
    };

    const dedupeKey = "bsky:" + uri;
    const sourceDisplayName = source.section === "community"
      ? (source.community_name || authorName || source.name)
      : (source.section === "personnel" && source.role)
        ? `Professional · ${source.profession || "Business"}`
        : (source.method === "feed" ? `Bluesky · ${source.name}` : "Bluesky");

    const platformLabels = [];
    if (Array.isArray(p.labels)) platformLabels.push(...p.labels);
    if (Array.isArray(author.labels)) platformLabels.push(...author.labels);
    if (Array.isArray(embed.labels)) platformLabels.push(...embed.labels);

    posts.push({
      id: "soc_" + hashString(dedupeKey),
      dedupe_key: dedupeKey,
      source_kind: "bluesky",
      source_id: source.id,
      source_name: sourceDisplayName,
      author_name: authorName,
      author_handle: handle,
      author_avatar: authorAvatar,
      author_url: authorUrl,
      title: "",
      content: rawText,
      original_url: originalUrl,
      image_url: imageUrl,
      external_link_url: extUrl,
      external_link_title: extTitle,
      published_at: parsedDate.iso,
      published_ts: parsedDate.ts,
      topic: source.topic || "Business & Technology",
      feed_section: feedSection,
      extra_json: JSON.stringify(extra),
      orig_likes: origLikes,
      orig_comments: origComments,
      orig_reposts: origReposts,
      _platformLabels: platformLabels,
    });
  }
  return posts;
}

export function getOrderedSocialSources() {
  const buckets = [
    BSKY_PUBLISHER_SOURCES,
    BSKY_COMMUNITY_SOURCES,
    RSS_SOURCES,
    BSKY_PROFESSIONAL_SOURCES,
  ];
  const ordered = [];
  const maxLen = Math.max(...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (i < bucket.length) ordered.push(bucket[i]);
    }
  }
  return ordered;
}

const SYNC_SETTING_UPSERT_SQL =
  "INSERT INTO social_feed_settings(setting_key,setting_value,updated_at) VALUES(?,?,?) " +
  "ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=excluded.updated_at";

async function readSyncSettings(env) {
  if (!env || !env.DB) return {};
  try {
    const r = await env.DB.prepare("SELECT setting_key, setting_value FROM social_feed_settings").all();
    const out = {};
    for (const row of r.results || []) {
      if (row && row.setting_key) out[row.setting_key] = String(row.setting_value || "");
    }
    return out;
  } catch {
    return {};
  }
}

async function writeSyncSettings(env, entries, now = Date.now()) {
  if (!env || !env.DB || !entries || typeof entries !== "object") return;
  const stmts = [];
  for (const [k, v] of Object.entries(entries)) {
    if (!k) continue;
    stmts.push(env.DB.prepare(SYNC_SETTING_UPSERT_SQL).bind(k, String(v == null ? "" : v), now));
  }
  if (!stmts.length) return;
  try {
    for (let i = 0; i < stmts.length; i += 20) {
      await env.DB.batch(stmts.slice(i, i + 20));
    }
  } catch (err) {
    console.warn("[writeSyncSettings Error]", err && err.message ? err.message : err);
  }
}

export async function getSocialSyncStatus(env) {
  if (!env || !env.DB) {
    return {
      sync_cursor: 0,
      last_sync_attempt_at: 0,
      last_successful_sync_at: 0,
      last_full_sync_at: 0,
      sync_in_progress: false,
      last_sync_errors: [],
      sync_stats: null,
    };
  }
  await ensureSocialTables(env);
  const s = await readSyncSettings(env);
  const now = Date.now();
  const lockUntil = Number(s.sync_lock_until || 0) || 0;
  let errors = [];
  let stats = null;
  try {
    const parsedErr = JSON.parse(s.last_sync_errors || "[]");
    if (Array.isArray(parsedErr)) errors = parsedErr;
  } catch {}
  try {
    const parsedStats = JSON.parse(s.sync_stats || "null");
    if (parsedStats && typeof parsedStats === "object") stats = parsedStats;
  } catch {}
  return {
    sync_cursor: Math.max(0, Number(s.sync_cursor || 0) || 0),
    last_sync_attempt_at: Number(s.last_sync_attempt_at || 0) || 0,
    last_successful_sync_at: Number(s.last_successful_sync_at || 0) || 0,
    last_full_sync_at: Number(s.last_full_sync_at || 0) || 0,
    sync_in_progress: !!_syncPromise || lockUntil > now,
    last_sync_errors: errors,
    sync_stats: stats,
  };
}

function shouldRetryFeedStatus(status) {
  return status === 429 || status === 408 || (status >= 500 && status <= 599);
}

async function fetchSourcePosts(source, { retries = 1, timeoutMs = 6500, budget = null } = {}) {
  const maxAttempts = Math.max(1, Number(retries || 0) + 1);
  let lastOutcome = { source, ok: false, status: 0, posts: [], detail: "Fetch failed" };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (budget && budget.used >= budget.limit) {
      return {
        source,
        ok: false,
        skippedBudget: true,
        status: 0,
        posts: [],
        detail: "Deferred to next scheduled batch (subrequest budget reached)",
      };
    }
    if (budget) budget.used++;

    const attemptTimeoutMs = attempt === 1
      ? timeoutMs
      : Math.max(timeoutMs + 4000, Math.round(timeoutMs * 1.5));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), attemptTimeoutMs);
    let canRetry = false;
    try {
      const res = await fetch(source.feedUrl, {
        method: "GET",
        headers: {
          ...REQUEST_HEADERS,
          accept: source.kind === "bluesky" ? "application/json" : "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
        },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        lastOutcome = { source, ok: false, status: res.status, posts: [], detail: `HTTP ${res.status}` };
        canRetry = shouldRetryFeedStatus(res.status);
      } else if (source.kind === "bluesky") {
        const data = await res.json().catch(() => null);
        const posts = parseBlueskyFeedResponse(data, source);
        return { source, ok: true, status: res.status, posts, detail: `Fetched ${posts.length} posts` };
      } else {
        const text = await res.text();
        const posts = parseRssOrAtomXml(text, source);
        return { source, ok: true, status: res.status, posts, detail: `Parsed ${posts.length} articles` };
      }
    } catch (err) {
      const isTimeout = err && (err.name === "AbortError" || err.name === "TimeoutError");
      lastOutcome = {
        source,
        ok: false,
        status: 0,
        posts: [],
        detail: isTimeout
          ? `Timed out after ${attemptTimeoutMs}ms`
          : String((err && err.message) || "Fetch failed").slice(0, 140),
      };
      canRetry = true;
    } finally {
      clearTimeout(timer);
    }

    if (!canRetry || attempt >= maxAttempts) break;
    if (budget && budget.used >= budget.limit) break;
    const jitterMs = Math.floor(Math.random() * 200);
    await new Promise((r) => setTimeout(r, 350 * attempt + jitterMs));
  }

  console.warn(`[Social Sync] Failed feed ${source.id} (${source.name}): ${lastOutcome.detail}`);
  return lastOutcome;
}

export async function syncSocialFeed(env, {
  force = false,
  maxSources = 6,
  fullSync = false,
  includeProfiles = false,
  includeCommunities = false,
  maxSubrequests = 10,
  retries = 1,
} = {}) {
  if (!env || !env.DB) return { skipped: true, reason: "no_db" };
  await ensureSocialTables(env);
  if (_syncPromise) return _syncPromise;

  const settings = await readSyncSettings(env);
  const nowCheck = Date.now();

  if (!force && !fullSync) {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section<>'community_detail'`).first();
    const lastFull = Number(settings.last_full_sync_at || 0) || 0;
    const lastSucc = Number(settings.last_successful_sync_at || 0) || 0;
    const row = await env.DB.prepare("SELECT MAX(last_sync_at) AS last_sync FROM social_sync_state").first();
    const lastSync = Math.max(lastFull, Number(row && row.last_sync) || 0);
    const count = Number(countRow && countRow.n) || 0;
    const syncCooldownMs = count >= 250 ? SOCIAL_SYNC_INTERVAL_MS : 10_000;
    if (count > 0 && lastSync && nowCheck - lastSync < syncCooldownMs) {
      return {
        skipped: true,
        cached: true,
        count,
        last_sync_at: lastSync,
        last_successful_sync_at: lastSucc || lastSync,
      };
    }
  }

  const lockUntil = Number(settings.sync_lock_until || 0) || 0;
  if (lockUntil > nowCheck) {
    return {
      skipped: true,
      locked: true,
      reason: "sync_in_progress",
      lock_until: lockUntil,
    };
  }

  _syncPromise = (async () => {
    const now = Date.now();
    await writeSyncSettings(env, {
      sync_lock_until: String(now + 90_000),
      last_sync_attempt_at: String(now),
    }, now);

    const allSources = getOrderedSocialSources();
    const startCursor = fullSync ? 0 : (Math.max(0, Number(settings.sync_cursor || 0) || 0) % allSources.length);
    const batchCount = fullSync
      ? allSources.length
      : Math.max(1, Math.min(allSources.length, Number(maxSources) || 6));

    const selectedSources = [];
    for (let k = 0; k < batchCount; k++) {
      selectedSources.push(allSources[(startCursor + k) % allSources.length]);
    }

    const budget = fullSync ? null : { used: 0, limit: Math.max(1, Number(maxSubrequests) || 18) };
    const chunkSize = fullSync ? 4 : 3;
    const results = [];
    for (let s = 0; s < selectedSources.length; s += chunkSize) {
      const slice = selectedSources.slice(s, s + chunkSize);
      const chunkRes = await Promise.allSettled(
        slice.map((src) => fetchSourcePosts(src, { retries, timeoutMs: fullSync ? 10000 : 8500, budget }))
      );
      results.push(...chunkRes);
    }

    const upsertSql =
      "INSERT INTO external_social_posts(" +
        "id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,author_avatar,author_url," +
        "title,content,original_url,image_url,external_link_url,external_link_title,published_at,published_ts,topic,feed_section,extra_json,orig_likes,orig_comments,orig_reposts,status,moderation_status,moderation_version,moderation_reason,content_hash,fetched_at,updated_at" +
      ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(dedupe_key) DO UPDATE SET " +
        "source_name=excluded.source_name," +
        "author_name=CASE WHEN excluded.author_name<>'' THEN excluded.author_name ELSE external_social_posts.author_name END," +
        "author_handle=CASE WHEN excluded.author_handle<>'' THEN excluded.author_handle ELSE external_social_posts.author_handle END," +
        "author_avatar=CASE WHEN excluded.author_avatar<>'' THEN excluded.author_avatar ELSE external_social_posts.author_avatar END," +
        "author_url=CASE WHEN excluded.author_url<>'' THEN excluded.author_url ELSE external_social_posts.author_url END," +
        "title=CASE WHEN excluded.title<>'' THEN excluded.title ELSE external_social_posts.title END," +
        "content=CASE WHEN excluded.content<>'' THEN excluded.content ELSE external_social_posts.content END," +
        "image_url=CASE WHEN excluded.image_url<>'' THEN excluded.image_url ELSE external_social_posts.image_url END," +
        "external_link_url=CASE WHEN excluded.external_link_url<>'' THEN excluded.external_link_url ELSE external_social_posts.external_link_url END," +
        "external_link_title=CASE WHEN excluded.external_link_title<>'' THEN excluded.external_link_title ELSE external_social_posts.external_link_title END," +
        "published_at=excluded.published_at," +
        "published_ts=excluded.published_ts," +
        "feed_section=excluded.feed_section," +
        "extra_json=excluded.extra_json," +
        "orig_likes=excluded.orig_likes," +
        "orig_comments=excluded.orig_comments," +
        "orig_reposts=excluded.orig_reposts," +
        "status=CASE WHEN external_social_posts.status='moderation_blocked' THEN 'moderation_blocked' WHEN excluded.status='moderation_quarantined' AND external_social_posts.status='active' THEN 'active' ELSE excluded.status END," +
        "moderation_status=CASE WHEN external_social_posts.status='moderation_blocked' THEN external_social_posts.moderation_status ELSE excluded.moderation_status END," +
        "moderation_version=excluded.moderation_version," +
        "moderation_reason=CASE WHEN external_social_posts.status='moderation_blocked' THEN external_social_posts.moderation_reason ELSE excluded.moderation_reason END," +
        "content_hash=excluded.content_hash," +
        "updated_at=excluded.updated_at";

    const stateSql =
      "INSERT INTO social_sync_state(source_id,source_kind,source_name,feed_url,status,detail,posts_count,last_sync_at) " +
      "VALUES(?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(source_id) DO UPDATE SET " +
        "source_kind=excluded.source_kind," +
        "source_name=excluded.source_name," +
        "feed_url=excluded.feed_url," +
        "status=excluded.status," +
        "detail=excluded.detail," +
        "posts_count=excluded.posts_count," +
        "last_sync_at=excluded.last_sync_at";

    const batchStmts = [];
    const seenDedupe = new Set();
    let totalFetched = 0;
    let connectedSources = 0;
    let attemptedSources = 0;
    const failedErrors = [];
    const syncAiBudget = { used: 0, limit: 6 };

    for (let i = 0; i < selectedSources.length; i++) {
      const src = selectedSources[i];
      const settled = results[i];
      const outcome = settled && settled.status === "fulfilled"
        ? settled.value
        : { source: src, ok: false, posts: [], detail: "Sync error" };

      if (outcome.skippedBudget) {
        continue;
      }
      attemptedSources++;

      const uniquePosts = [];
      for (const p of outcome.posts || []) {
        if (seenDedupe.has(p.dedupe_key)) continue;
        seenDedupe.add(p.dedupe_key);
        uniquePosts.push(p);
      }

      if (outcome.ok) {
        connectedSources++;
      } else {
        failedErrors.push({
          source_id: src.id,
          source_name: src.name,
          detail: outcome.detail || "Unavailable",
          at: now,
        });
      }

      let safePostsCount = 0;
      for (const p of uniquePosts) {
        const mod = await moderateExternalSocialItem(env, p, {
          targetType: "external_social_post",
          checkImages: false,
          actorType: "sync",
          skipCleanAi: true,
          failOpenOnTransient: true,
          aiBudget: syncAiBudget,
        });
        const rowStatus = mod.allowed ? "active" : (mod.failClosed ? "moderation_quarantined" : "moderation_blocked");
        if (mod.allowed) safePostsCount++;
        batchStmts.push(
          env.DB.prepare(upsertSql).bind(
            p.id,
            p.dedupe_key,
            p.source_kind,
            p.source_id,
            p.source_name,
            p.author_name,
            p.author_handle,
            p.author_avatar,
            p.author_url,
            p.title,
            p.content,
            p.original_url,
            p.image_url,
            p.external_link_url,
            p.external_link_title,
            p.published_at,
            p.published_ts,
            p.topic,
            p.feed_section || "explore",
            p.extra_json || "{}",
            p.orig_likes != null ? p.orig_likes : null,
            p.orig_comments != null ? p.orig_comments : null,
            p.orig_reposts != null ? p.orig_reposts : null,
            rowStatus,
            mod.status || (mod.allowed ? "approved" : "rejected"),
            MODERATION_RULE_VERSION,
            String(mod.reason || "").slice(0, 240),
            mod.contentHash || "",
            now,
            now
          )
        );
      }
      totalFetched += safePostsCount;

      batchStmts.push(
        env.DB.prepare(stateSql).bind(
          src.id,
          src.kind,
          src.name,
          src.feedUrl,
          outcome.ok ? "connected" : "unavailable",
          outcome.detail || "",
          safePostsCount,
          now
        )
      );
    }

    // Write in bounded chunks so D1 batch stays well under statement limits
    for (let j = 0; j < batchStmts.length; j += 40) {
      await env.DB.batch(batchStmts.slice(j, j + 40));
    }

    if (totalFetched > 0) {
      // Prune truly old posts beyond the 14-day retention cap only when we have a healthy active feed,
      // so lower-frequency sources stay represented and failed syncs never wipe out the feed.
      const archiveCutoff = now - MAX_ARCHIVE_RETENTION_MS;
      const freshCountRow = await env.DB.prepare(
        `SELECT COUNT(*) AS n FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND published_ts >= ?`
      ).bind(archiveCutoff).first().catch(() => null);
      if (Number(freshCountRow && freshCountRow.n) >= 60) {
        await env.DB.prepare(
          `DELETE FROM external_social_posts WHERE published_ts < ?`
        ).bind(archiveCutoff).run().catch(() => {});
      }

      const keepRecentExplore = Math.floor(MAX_ACTIVE_POSTS_KEPT * 0.70);
      const keepPopularExplore = MAX_ACTIVE_POSTS_KEPT - keepRecentExplore;
      await env.DB.prepare(
        `DELETE FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section IN ('explore','personnel') AND id NOT IN (` +
          `SELECT id FROM (SELECT id FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section IN ('explore','personnel') ORDER BY published_ts DESC LIMIT ?) ` +
          `UNION ` +
          `SELECT id FROM (SELECT id FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section IN ('explore','personnel') ORDER BY (COALESCE(orig_likes,0) + COALESCE(orig_comments,0)*2.8 + COALESCE(orig_reposts,0)*1.4) DESC, published_ts DESC LIMIT ?)` +
        ")"
      )
        .bind(keepRecentExplore, keepPopularExplore)
        .run().catch(() => {});
      const keepRecentComm = Math.floor(MAX_COMMUNITY_POSTS_KEPT * 0.70);
      const keepPopularComm = MAX_COMMUNITY_POSTS_KEPT - keepRecentComm;
      await env.DB.prepare(
        `DELETE FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section='community' AND id NOT IN (` +
          `SELECT id FROM (SELECT id FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section='community' ORDER BY published_ts DESC LIMIT ?) ` +
          `UNION ` +
          `SELECT id FROM (SELECT id FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section='community' ORDER BY (COALESCE(orig_likes,0) + COALESCE(orig_comments,0)*2.8 + COALESCE(orig_reposts,0)*1.4) DESC, published_ts DESC LIMIT ?)` +
        ")"
      )
        .bind(keepRecentComm, keepPopularComm)
        .run().catch(() => {});
      await env.DB.prepare(
        `DELETE FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section='community_detail' AND id NOT IN (` +
          `SELECT id FROM external_social_posts WHERE ${ELIGIBLE_POST_MODERATION_SQL} AND feed_section='community_detail' ORDER BY updated_at DESC LIMIT ?` +
        ")"
      )
        .bind(MAX_COMMUNITY_DETAIL_KEPT)
        .run().catch(() => {});
    }
    const nextCursor = fullSync ? 0 : ((startCursor + attemptedSources) % allSources.length);
    const completedCycle = fullSync || (attemptedSources > 0 && startCursor + attemptedSources >= allSources.length);

    let prevErrors = [];
    try {
      const parsed = JSON.parse(settings.last_sync_errors || "[]");
      if (Array.isArray(parsed)) prevErrors = parsed;
    } catch {}
    const succeededIds = new Set(selectedSources.filter((_, idx) => {
      const st = results[idx];
      return st && st.status === "fulfilled" && st.value && st.value.ok;
    }).map((s) => s.id));
    const mergedErrors = failedErrors
      .concat(prevErrors.filter((e) => e && !succeededIds.has(e.source_id) && !failedErrors.some((fe) => fe.source_id === e.source_id)))
      .slice(0, 15);

    const nextSettings = {
      sync_cursor: String(nextCursor),
      last_sync_errors: JSON.stringify(mergedErrors),
      sync_stats: JSON.stringify({
        cursor: nextCursor,
        totalSources: allSources.length,
        batchSources: attemptedSources,
        connectedSources,
        fetchedPosts: totalFetched,
        subrequestsUsed: budget ? budget.used : attemptedSources,
        fullSync: !!fullSync,
        syncedAt: now,
      }),
    };
    if (connectedSources > 0) {
      nextSettings.last_successful_sync_at = String(now);
    }
    if (completedCycle && connectedSources > 0) {
      nextSettings.last_full_sync_at = String(now);
    }
    await writeSyncSettings(env, nextSettings, now);

    // Run heavier post-sync maintenance only on full scheduled cron cycles, keeping interactive refreshes lightweight
    if (fullSync) {
      await recheckStaleExternalPosts(env, { limit: 40, checkImages: false }).catch(() => {});
      await syncSocialVideos(env, { force: true }).catch(() => {});
    }

    if (includeProfiles || includeCommunities) {
      const extraTasks = [];
      if (includeProfiles) extraTasks.push(syncSocialProfiles(env));
      if (includeCommunities) extraTasks.push(syncSocialCommunities(env));
      await Promise.allSettled(extraTasks);
    }

    return {
      ok: connectedSources > 0 || attemptedSources === 0,
      partial: !fullSync && attemptedSources < allSources.length,
      batchSources: attemptedSources,
      connectedSources,
      totalSources: allSources.length,
      fetchedPosts: totalFetched,
      cursor: nextCursor,
      subrequestsUsed: budget ? budget.used : attemptedSources,
      failedSources: failedErrors,
      syncedAt: now,
      lastSuccessfulSyncAt: connectedSources > 0 ? now : (Number(settings.last_successful_sync_at || 0) || 0),
    };
  })();

  try {
    return await _syncPromise;
  } finally {
    _syncPromise = null;
    await writeSyncSettings(env, { sync_lock_until: "0" }, Date.now());
  }
}

const BSKY_PERSONNEL_DISCOVERY_QUERIES = [
  { q: "attorney lawyer legal", profession: "Lawyers", rx: /\b(lawyer|attorney|advocate|counsel|solicitor|barrister|legal)\b/i },
  { q: "photographer photography", profession: "Photographers", rx: /\b(photographer|photography|photojournalist)\b/i },
  { q: "CPA accountant bookkeeper", profession: "Accountants", rx: /\b(accountant|cpa|bookkeeper|auditor|chartered|tax)\b/i },
  { q: "executive assistant", profession: "Secretaries", rx: /\b(executive assistant|administrative assistant|admin assistant|office manager|company secretary|virtual assistant)\b/i },
  { q: "brand strategist manager", profession: "Brand Managers", rx: /\b(brand|branding|brand strategist|brand manager|communications)\b/i },
  { q: "UX UI product designer", profession: "Designers", rx: /\b(designer|ux|ui|creative director|graphic design|product design)\b/i },
  { q: "digital marketing", profession: "Marketing", rx: /\b(marketing|seo|growth|content strategist|digital marketing)\b/i },
  { q: "founder entrepreneur uganda kampala", profession: "Main", rx: /\b(founder|entrepreneur|ceo|consultant|director|uganda|kampala|owner|architect|engineer|writer)\b/i },
  { q: "startup founder entrepreneur", profession: "Main", rx: /\b(founder|entrepreneur|ceo|co-founder|business owner)\b/i },
];

function summarizeProfileRole(desc, fallback = "") {
  const firstLine = String(desc || "")
    .split(/\r?\n/)
    .map((l) => cleanPlainText(l, 160))
    .find((l) => l.length >= 8);
  const raw = firstLine || cleanPlainText(desc || "", 160) || String(fallback || "");
  if (!raw) return "";
  if (raw.length <= 92) return raw;
  const cut = raw.slice(0, 91);
  const sp = cut.lastIndexOf(" ");
  return (sp > 48 ? cut.slice(0, sp) : cut).trim() + "…";
}

function inferProfessionFromText(text) {
  const s = String(text || "");
  if (/\b(lawyer|attorney|advocate|legal counsel|solicitor|barrister)\b/i.test(s)) return "Lawyers";
  if (/\b(photographer|photography|photojournalist)\b/i.test(s)) return "Photographers";
  if (/\b(accountant|cpa|bookkeeper|auditor|chartered accountant|tax)\b/i.test(s)) return "Accountants";
  if (/\b(executive assistant|administrative assistant|secretary|office manager|virtual assistant)\b/i.test(s)) return "Secretaries";
  if (/\b(brand manager|brand strategist|branding)\b/i.test(s)) return "Brand Managers";
  if (/\b(designer|ux|ui|creative director|graphic design)\b/i.test(s)) return "Designers";
  if (/\b(marketing|seo|growth|digital marketing)\b/i.test(s)) return "Marketing";
  return "Main";
}

export async function syncSocialProfiles(env) {
  if (!env || !env.DB) return [];
  await ensureSocialTables(env);
  if (_profilesSyncPromise) return _profilesSyncPromise;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 11000);
  _profilesSyncPromise = (async () => {
  try {
    const actorsQuery = BSKY_PROFESSIONAL_SOURCES.map((s) => `actors=${encodeURIComponent(s.actor)}`).join("&");
    const [curatedRes, ...searchResults] = await Promise.allSettled([
      fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?${actorsQuery}`, {
        method: "GET",
        headers: { ...REQUEST_HEADERS, accept: "application/json" },
        signal: ctrl.signal,
      }).then((r) => (r.ok ? r.json() : null)),
      ...BSKY_PERSONNEL_DISCOVERY_QUERIES.map((dq) =>
        fetch(
          `https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?q=${encodeURIComponent(dq.q)}&limit=25`,
          {
            method: "GET",
            headers: { ...REQUEST_HEADERS, accept: "application/json" },
            signal: ctrl.signal,
          }
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => ({ dq, actors: Array.isArray(data && data.actors) ? data.actors : [] }))
      ),
    ]);

    const curatedData = curatedRes.status === "fulfilled" ? curatedRes.value : null;
    const profiles = Array.isArray(curatedData && curatedData.profiles) ? curatedData.profiles : [];
    const byHandle = new Map();
    for (const p of profiles) {
      if (p && p.handle) byHandle.set(String(p.handle).toLowerCase(), p);
      if (p && p.did) byHandle.set(String(p.did).toLowerCase(), p);
    }

    const now = Date.now();
    const stmts = [];
    const synced = [];
    const seenHandles = new Set();
    const upsertSql =
      "INSERT INTO external_social_profiles(" +
        "id,source_id,actor,did,name,handle,avatar,profession,role,location,profile_url,status,moderation_status,moderation_version,moderation_reason,updated_at" +
      ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(source_id) DO UPDATE SET " +
        "actor=excluded.actor,did=excluded.did,name=excluded.name,handle=excluded.handle," +
        "avatar=excluded.avatar,profession=excluded.profession,role=excluded.role," +
        "location=excluded.location,profile_url=excluded.profile_url," +
        "status=CASE WHEN external_social_profiles.status='moderation_blocked' AND external_social_profiles.moderation_status<>'quarantined' THEN 'moderation_blocked' ELSE excluded.status END," +
        "moderation_status=CASE WHEN external_social_profiles.status='moderation_blocked' AND external_social_profiles.moderation_status<>'quarantined' THEN external_social_profiles.moderation_status ELSE excluded.moderation_status END," +
        "moderation_version=excluded.moderation_version," +
        "moderation_reason=CASE WHEN external_social_profiles.status='moderation_blocked' AND external_social_profiles.moderation_status<>'quarantined' THEN external_social_profiles.moderation_reason ELSE excluded.moderation_reason END," +
        "updated_at=excluded.updated_at";

    const pushRow = async (row, bioDesc = "", labels = []) => {
      const mod = await moderateExternalSocialItem(env, {
        id: row.id,
        name: row.name,
        role: row.role,
        description: bioDesc,
        profile_url: row.profile_url,
        author_avatar: row.avatar,
        _platformLabels: labels,
      }, {
        targetType: "external_social_profile",
        checkImages: false,
        actorType: "sync",
      });
      const rowStatus = mod.allowed ? "active" : (mod.failClosed ? "moderation_quarantined" : "moderation_blocked");
      stmts.push(
        env.DB.prepare(upsertSql).bind(
          row.id,
          row.source_id,
          row.actor,
          row.did,
          row.name,
          row.handle,
          row.avatar,
          row.profession,
          row.role,
          row.location,
          row.profile_url,
          rowStatus,
          mod.status || (mod.allowed ? "approved" : "rejected"),
          MODERATION_RULE_VERSION,
          String(mod.reason || "").slice(0, 240),
          now
        )
      );
      if (mod.allowed) synced.push(row);
    };

    for (const src of BSKY_PROFESSIONAL_SOURCES) {
      const p = byHandle.get(src.actor.toLowerCase());
      if (!p) continue;
      if (extractPlatformSafetySignals(p).blocked) continue;
      const handle = cleanPlainText(p.handle || src.actor, 120).replace(/^@/, "");
      const name = cleanPlainText(p.displayName || src.name, 100);
      const avatar = safeHttpsUrl(p.avatar || "");
      const profileUrl = safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(handle || src.actor)}`);
      if (!name || !profileUrl) continue;
      seenHandles.add(handle.toLowerCase());
      await pushRow({
        id: "prof_" + src.id,
        source_id: src.id,
        actor: src.actor,
        did: String(p.did || ""),
        name,
        handle,
        avatar,
        profession: src.profession || "Main",
        role: src.role || "",
        location: "",
        profile_url: profileUrl,
      }, p.description || "", p.labels || []);
    }

    const badBioRx = /\b(nsfw|onlyfans|porn|erotic|nude|18\+|minors dni|parody|fan account|vtuber|pngtuber|roleplay|cosplay|shipper|crypto giveaway)\b/i;

    for (const sr of searchResults) {
      if (sr.status !== "fulfilled" || !sr.value) continue;
      const { dq, actors } = sr.value;
      for (const p of actors) {
        if (!p || !p.handle || !p.displayName || !p.avatar || !p.description) continue;
        if (extractPlatformSafetySignals(p).blocked) continue;
        const handle = cleanPlainText(p.handle, 120).replace(/^@/, "");
        const hLower = handle.toLowerCase();
        if (!handle || seenHandles.has(hLower)) continue;
        const name = cleanPlainText(p.displayName, 100);
        const descClean = cleanPlainText(p.description, 240);
        if (!name || descClean.length < 12) continue;
        const combined = `${name} ${descClean}`;
        if (badBioRx.test(combined) || /🔞/.test(p.displayName + p.description)) continue;
        if (!dq.rx.test(combined)) continue;
        const avatar = safeHttpsUrl(p.avatar || "");
        const profileUrl = safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(handle)}`);
        if (!avatar || !profileUrl) continue;
        const role = summarizeProfileRole(p.description);
        if (!role) continue;
        seenHandles.add(hLower);
        const hKey = hashString(hLower);
        await pushRow({
          id: "prof_bsky_" + hKey,
          source_id: "bsky_actor_" + hKey,
          actor: handle,
          did: String(p.did || ""),
          name,
          handle,
          avatar,
          profession: dq.profession || "Main",
          role,
          location: "",
          profile_url: profileUrl,
        }, p.description || "", p.labels || []);
      }
    }

    if (stmts.length) {
      for (let j = 0; j < stmts.length; j += 20) {
        await env.DB.batch(stmts.slice(j, j + 20));
      }
      await writeSyncSettings(env, { last_profiles_sync_at: String(now) }, now);
    }
    return synced;
  } catch (err) {
    console.warn("[Social Sync] Profiles sync failed:", err && err.message ? err.message : err);
    return [];
  } finally {
    clearTimeout(timer);
    _profilesSyncPromise = null;
  }
  })();
  return _profilesSyncPromise;
}

export function cleanCommunityDescription(raw, maxLen = 200) {
  if (!raw) return "";
  let s = String(raw);
  // Remove markdown images/badges & HTML tags
  s = s.replace(/!\[[^\]]*\]\([^)]+\)/g, " ");
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  s = decodeHtmlEntities(s);
  s = s.replace(/<[^>]+>/g, " ");
  // Trim trailing rules/footer boilerplate when preceded by descriptive text
  const rulesIdx = s.search(/(?:\n|\r|^)\s*(?:#{1,6}\s*)?(?:\*\*)?rules(?:\*\*)?(?:\s|$|:)/i);
  if (rulesIdx > 24) {
    s = s.slice(0, rulesIdx);
  }
  const hrIdx = s.search(/(?:\n|\r)\s*(?:---+|\*\*\*+|___+)\s*(?:\n|\r|$)/);
  if (hrIdx > 24) {
    s = s.slice(0, hrIdx);
  }
  s = s
    .replace(/(?:^|\n)\s*#{1,6}\s*/g, " ")
    .replace(/[*_`~]{1,3}/g, "")
    .replace(/dart board;;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen - 1).trimEnd() + "…";
  }
  return s;
}

export async function syncSocialCommunities(env) {
  if (!env || !env.DB) return [];
  await ensureSocialTables(env);
  if (_communitiesSyncPromise) return _communitiesSyncPromise;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  _communitiesSyncPromise = (async () => {
  try {
    const feedsQuery = COMMUNITY_LIST.map((c) => `feeds=${encodeURIComponent(c.feed_uri)}`).join("&");
    const actorsQuery = BSKY_ORG_COMMUNITIES.map((c) => `actors=${encodeURIComponent(c.actor)}`).join("&");

    const [feedGenRes, orgProfRes, ...lemmyResults] = await Promise.allSettled([
      fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getFeedGenerators?${feedsQuery}`, {
        method: "GET",
        headers: { ...REQUEST_HEADERS, accept: "application/json" },
        signal: ctrl.signal,
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?${actorsQuery}`, {
        method: "GET",
        headers: { ...REQUEST_HEADERS, accept: "application/json" },
        signal: ctrl.signal,
      }).then((r) => (r.ok ? r.json() : null)),
      ...LEMMY_COMMUNITIES.map((lc) => {
        const subCtrl = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(2200) : ctrl.signal;
        return fetch(`https://${lc.host}/api/v3/community?name=${encodeURIComponent(lc.slug)}`, {
          method: "GET",
          headers: { ...REQUEST_HEADERS, accept: "application/json" },
          signal: subCtrl,
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      }),
    ]);

    const feedData = feedGenRes.status === "fulfilled" ? feedGenRes.value : null;
    const feeds = Array.isArray(feedData && feedData.feeds) ? feedData.feeds : [];
    const byUri = new Map();
    for (const fg of feeds) {
      if (fg && fg.uri) byUri.set(String(fg.uri), fg);
    }

    const orgData = orgProfRes.status === "fulfilled" ? orgProfRes.value : null;
    const orgProfiles = Array.isArray(orgData && orgData.profiles) ? orgData.profiles : [];
    const byActor = new Map();
    for (const p of orgProfiles) {
      if (p && p.handle) byActor.set(String(p.handle).toLowerCase(), p);
    }

    const now = Date.now();
    const synced = [];

    // 1. Verified Bluesky Uganda, East Africa & international organization communities (with genuine followersCount)
    for (const c of BSKY_ORG_COMMUNITIES) {
      const p = byActor.get(c.actor.toLowerCase());
      if (!p) continue;
      const handle = cleanPlainText(p.handle || c.actor, 120).replace(/^@/, "");
      const name = cleanPlainText(p.displayName || handle, 100);
      if (!name) continue;
      const avatar = safeHttpsUrl(p.avatar || "");
      const desc = cleanCommunityDescription(p.description || "", 200);
      const followers = Number.isInteger(p.followersCount) && p.followersCount >= 0 ? p.followersCount : null;
      const communityUrl = safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(handle)}`);
      if (!communityUrl) continue;
      synced.push({
        id: c.id,
        source_id: c.source_id,
        feed_uri: communityUrl,
        name,
        emoji: "",
        avatar,
        topic: c.topic,
        desc,
        like_count: 0,
        members_count: followers,
        active_week: null,
        members_label: followers != null ? "followers" : "",
        source_platform: "Bluesky",
        is_uganda: c.is_uganda ? 1 : 0,
        community_url: communityUrl,
      });
    }

    // 2. Verified Lemmy communities (with genuine subscribers + active_week + official icons)
    for (let idx = 0; idx < LEMMY_COMMUNITIES.length; idx++) {
      const lc = LEMMY_COMMUNITIES[idx];
      const settled = lemmyResults[idx];
      const data = settled && settled.status === "fulfilled" ? settled.value : null;
      const cv = data && data.community_view;
      const comm = cv && cv.community;
      const cnt = cv && cv.counts;
      if (!comm || comm.nsfw || comm.removed || comm.deleted || !cnt) continue;
      let name = cleanPlainText(comm.title || comm.name || "", 100);
      if (name && name[0] === name[0].toLowerCase() && /^[a-z]/.test(name)) {
        name = name[0].toUpperCase() + name.slice(1);
      }
      if (!name) continue;
      const communityUrl = safeHttpsUrl(comm.actor_id || `https://${lc.host}/c/${encodeURIComponent(lc.slug)}`);
      if (!communityUrl) continue;
      const avatar = safeHttpsUrl(comm.icon || "");
      const desc = cleanCommunityDescription(comm.description || "", 200);
      const subs = Number.isInteger(cnt.subscribers) && cnt.subscribers >= 0 ? cnt.subscribers : null;
      const activeWk = Number.isInteger(cnt.users_active_week) && cnt.users_active_week >= 0 ? cnt.users_active_week : null;
      synced.push({
        id: lc.id,
        source_id: `lemmy_${lc.host}_${lc.slug}`,
        feed_uri: communityUrl,
        name,
        emoji: "",
        avatar,
        topic: lc.topic,
        desc,
        like_count: 0,
        members_count: subs,
        active_week: activeWk,
        members_label: subs != null ? "members" : "",
        source_platform: "Lemmy",
        is_uganda: lc.is_uganda ? 1 : 0,
        community_url: communityUrl,
      });
    }

    // 3. Curated Bluesky Feed Generator communities (that also supply posts in For you / Joined)
    for (const c of COMMUNITY_LIST) {
      const fg = byUri.get(c.feed_uri);
      if (!fg) continue;
      const parts = String(c.feed_uri).match(/^at:\/\/([^/]+)\/app\.bsky\.feed\.generator\/([^/]+)$/);
      const creatorId = (fg.creator && (fg.creator.handle || fg.creator.did)) || (parts ? parts[1] : "");
      const rkey = parts ? parts[2] : "";
      const communityUrl = creatorId && rkey
        ? safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(creatorId)}/feed/${encodeURIComponent(rkey)}`)
        : "";
      const avatar = safeHttpsUrl(fg.avatar || "");
      const name = c.name || cleanPlainText(fg.displayName || "", 100);
      const desc = c.desc || cleanCommunityDescription(fg.description || "", 200);
      const likeCount = Number(fg.likeCount || 0) || 0;
      synced.push({
        id: c.id,
        source_id: c.source_id,
        feed_uri: c.feed_uri,
        name,
        emoji: "",
        avatar,
        topic: c.topic,
        desc,
        like_count: likeCount,
        members_count: null,
        active_week: null,
        members_label: "",
        source_platform: "Bluesky",
        is_uganda: 0,
        community_url: communityUrl,
      });
    }

    // Filter communities through platform labels & text/link moderation
    const moderatedSynced = [];
    for (const row of synced) {
      const cMod = await moderateExternalSocialItem(env, {
        id: row.id,
        name: row.name,
        description: row.desc,
        community_url: row.community_url,
        author_avatar: row.avatar,
      }, {
        targetType: "external_social_community",
        checkImages: false,
        actorType: "sync",
      });
      moderatedSynced.push({
        ...row,
        _status: cMod.allowed ? "active" : (cMod.failClosed ? "moderation_quarantined" : "moderation_blocked"),
        _mod_status: cMod.status || (cMod.allowed ? "approved" : "rejected"),
        _mod_reason: String(cMod.reason || "").slice(0, 240),
      });
    }

    const upsertSql =
      "INSERT INTO external_social_communities(" +
        "id,source_id,feed_uri,name,emoji,avatar,topic,description,like_count,members_count,active_week,members_label,source_platform,is_uganda,community_url,status,moderation_status,moderation_version,moderation_reason,updated_at" +
      ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(id) DO UPDATE SET " +
        "source_id=excluded.source_id,feed_uri=excluded.feed_uri,name=excluded.name,emoji=excluded.emoji," +
        "avatar=excluded.avatar,topic=excluded.topic,description=excluded.description," +
        "like_count=excluded.like_count,members_count=excluded.members_count,active_week=excluded.active_week," +
        "members_label=excluded.members_label,source_platform=excluded.source_platform,is_uganda=excluded.is_uganda," +
        "community_url=excluded.community_url," +
        "status=CASE WHEN external_social_communities.status='moderation_blocked' AND external_social_communities.moderation_status<>'quarantined' THEN 'moderation_blocked' ELSE excluded.status END," +
        "moderation_status=CASE WHEN external_social_communities.status='moderation_blocked' AND external_social_communities.moderation_status<>'quarantined' THEN external_social_communities.moderation_status ELSE excluded.moderation_status END," +
        "moderation_version=excluded.moderation_version," +
        "moderation_reason=CASE WHEN external_social_communities.status='moderation_blocked' AND external_social_communities.moderation_status<>'quarantined' THEN external_social_communities.moderation_reason ELSE excluded.moderation_reason END," +
        "updated_at=excluded.updated_at";

    const stmts = [];
    if (moderatedSynced.length) {
      const keepIds = moderatedSynced.map((r) => r.id);
      const placeholders = keepIds.map(() => "?").join(",");
      stmts.push(
        env.DB.prepare(`UPDATE external_social_communities SET status='inactive', updated_at=? WHERE status='active' AND id NOT IN (${placeholders})`).bind(now, ...keepIds)
      );
      for (const row of moderatedSynced) {
        stmts.push(
          env.DB.prepare(upsertSql).bind(
            row.id,
            row.source_id,
            row.feed_uri,
            row.name,
            row.emoji,
            row.avatar,
            row.topic,
            row.desc,
            row.like_count,
            row.members_count,
            row.active_week,
            row.members_label,
            row.source_platform,
            row.is_uganda,
            row.community_url,
            row._status,
            row._mod_status,
            MODERATION_RULE_VERSION,
            row._mod_reason,
            now
          )
        );
      }
      for (let j = 0; j < stmts.length; j += 20) {
        await env.DB.batch(stmts.slice(j, j + 20));
      }
      await writeSyncSettings(env, { last_communities_sync_at: String(now) }, now);
    }
    return synced;
  } catch (err) {
    console.warn("[Social Sync] Communities sync failed:", err && err.message ? err.message : err);
    return [];
  } finally {
    clearTimeout(timer);
    _communitiesSyncPromise = null;
  }
  })();
  return _communitiesSyncPromise;
}

// Normalize creator/publisher identity across platforms (e.g. techcrunch.com vs TechCrunch RSS).
function normalizeCreatorIdentity(post) {
  const rawHandle = String(post && post.author_handle || "").trim().toLowerCase().replace(/^@/, "");
  const rawName = String(post && post.author_name || "").trim().toLowerCase();
  const rawSource = String(post && post.source_name || "").trim().toLowerCase();
  const primary = rawHandle || rawName || rawSource;
  if (!primary) return "";
  const stripped = primary
    .replace(/^www\./, "")
    .replace(/\.(bsky\.social|com|org|net|io|co|ai|africa|world|ml|dev)$/, "")
    .replace(/^the\s+/, "")
    .replace(/\s+(magazine|news|management review|review)$/, "")
    .replace(/[^a-z0-9]+/g, "");
  return stripped.length >= 3 ? stripped : primary;
}

function readPostViewCount(post) {
  if (!post || typeof post !== "object") return 0;
  const candidates = [post.orig_views, post.views_count, post.view_count, post.views, post.impressions];
  for (const v of candidates) {
    const n = Number(v);
    if (isFinite(n) && n > 0) return n;
  }
  return 0;
}

const SIMILARITY_STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "have", "more", "what",
  "when", "where", "how", "why", "into", "over", "after", "about", "been", "were", "will",
  "they", "their", "just", "than", "then", "also", "here", "there", "could", "would", "should",
  "https", "http", "www", "com", "org", "net", "amp", "new", "now", "out", "all", "are", "was",
]);

function normalizeUrlForSimilarity(u) {
  const s = String(u || "").trim().toLowerCase();
  if (!s) return "";
  return s.replace(/^https?:\/\//, "").replace(/^www\./, "").split("#")[0].split("?")[0].replace(/\/+$/, "");
}

function computeContentFingerprint(post) {
  const title = String((post && post.title) || "").trim();
  const content = String((post && post.content) || "").trim();
  const combined = `${title} ${content}`
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const prefix = combined.slice(0, 56);
  const tokens = new Set();
  if (combined) {
    for (const w of combined.split(" ")) {
      if (w.length >= 3 && !SIMILARITY_STOP_WORDS.has(w)) tokens.add(w);
      if (tokens.size >= 24) break;
    }
  }
  const linkKey = normalizeUrlForSimilarity(post && (post.external_link_url || post.original_url || ""));
  return { prefix, tokens, linkKey };
}

function arePostsNearDuplicate(a, b) {
  if (!a || !b) return false;
  if (a.linkKey && b.linkKey && a.linkKey === b.linkKey) return true;
  if (a.prefix && b.prefix && a.prefix.length >= 32 && b.prefix.length >= 32) {
    const minLen = Math.min(a.prefix.length, b.prefix.length);
    if (minLen >= 32 && a.prefix.slice(0, minLen) === b.prefix.slice(0, minLen)) return true;
  }
  if (!a.tokens || !b.tokens || a.tokens.size < 4 || b.tokens.size < 4) return false;
  let shared = 0;
  for (const t of a.tokens) {
    if (b.tokens.has(t)) shared++;
  }
  if (shared < 4) return false;
  const union = a.tokens.size + b.tokens.size - shared;
  return union > 0 && shared / union >= 0.56;
}

function isPostEligibleForDistribution(post) {
  if (!post || typeof post !== "object") return false;
  const mod = String(post.moderation_status || "").trim().toLowerCase();
  if (mod && DISALLOWED_MOD_STATUSES.has(mod)) return false;
  const st = String(post.status || "").trim().toLowerCase();
  if (st && (st !== "active" || DISALLOWED_POST_STATUSES.has(st))) return false;
  return true;
}

function buildPageBucketPlan(pageSize, pageIdx, seedStr, hasRefreshContext) {
  // Natural, non-rigid mixture targeting roughly ~1/3 New, ~1/3 Popular, ~1/3 Random Discovery
  // without repeating the exact same fixed pattern every page or every refresh.
  const baseBuckets = [];
  const baseThird = Math.floor(pageSize / 3);
  const rem = pageSize - baseThird * 3;
  // Slightly vary the remainder across refreshes/pages so quotas feel organic
  const remHash = parseInt(hashString(`${seedStr}:rem:${pageIdx}`).slice(0, 4), 16) || 0;
  const order = ["new", "popular", "discovery"];
  const nNew = baseThird + (rem > 0 && order[remHash % 3] === "new" ? 1 : 0) + (rem > 1 && order[(remHash + 1) % 3] === "new" ? 1 : 0);
  const nPop = baseThird + (rem > 0 && order[remHash % 3] === "popular" ? 1 : 0) + (rem > 1 && order[(remHash + 1) % 3] === "popular" ? 1 : 0);
  const nDisc = pageSize - nNew - nPop;

  for (let i = 0; i < nNew; i++) baseBuckets.push("new");
  for (let i = 0; i < nPop; i++) baseBuckets.push("popular");
  for (let i = 0; i < nDisc; i++) baseBuckets.push("discovery");

  // Seeded Fisher-Yates shuffle
  const shuffled = baseBuckets.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const h = parseInt(hashString(`${seedStr}:b:${pageIdx}:${i}`).slice(0, 8), 16) || 0;
    const j = h % (i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  // Softly break runs of 3+ identical buckets in a row so the mixture feels natural
  for (let i = 2; i < shuffled.length; i++) {
    if (shuffled[i] === shuffled[i - 1] && shuffled[i] === shuffled[i - 2]) {
      for (let k = i + 1; k < shuffled.length; k++) {
        if (shuffled[k] !== shuffled[i]) {
          const tmp = shuffled[i];
          shuffled[i] = shuffled[k];
          shuffled[k] = tmp;
          break;
        }
      }
    }
  }

  // Preserve unseeded page 0 opening slot as popular for deterministic initial leader
  if (!hasRefreshContext && pageIdx === 0 && shuffled.length > 0 && shuffled[0] !== "popular") {
    const pIdx = shuffled.indexOf("popular");
    if (pIdx > 0) {
      shuffled[pIdx] = shuffled[0];
      shuffled[0] = "popular";
    }
  }

  return shuffled;
}

// Balanced, diverse, non-popularity-dominated Social feed distribution.
// Naturally blends three categories over eligible, moderation-approved posts only:
//   - New: recently published posts (including low/zero-engagement posts)
//   - Popular: meaningfully engaged posts (weighted by likes, comments, shares, velocity, views/rate, quality, follows)
//   - Random discovery: varied eligible posts regardless of popularity or age (including older posts resurfacing)
// Enforces cross-platform creator normalization, near-duplicate suppression, post-type & topic variety,
// smaller-account opportunity, and soft seen-ID rotation (never permanent exclusion).
export function rankSocialFeedPosts(posts, {
  now = Date.now(),
  includeDiscoverySlots = true,
  seed = "",
  seenIds = null,
  followedKeys = null,
  pageSize = 20,
  maxItems = 0,
} = {}) {
  if (!Array.isArray(posts) || posts.length === 0) return [];
  // Strict safety gate: never distribute rejected, quarantined, blocked, removed, or flagged posts.
  const eligiblePosts = posts.filter(isPostEligibleForDistribution);
  if (eligiblePosts.length <= 1) return eligiblePosts.slice();

  const HOUR_MS = 3600_000;
  const DAY_MS = 24 * HOUR_MS;
  const NEW_POST_WINDOW_MS = 24 * HOUR_MS;
  const VERY_FRESH_WINDOW_MS = 12 * HOUR_MS;
  const OLDER_ARCHIVE_WINDOW_MS = 7 * DAY_MS;
  const EMERGING_WINDOW_MS = 30 * HOUR_MS;
  const cleanPageSize = Math.max(10, Math.min(50, Number(pageSize) || 20));
  const cleanSeed = String(seed || "").trim().slice(0, 64);
  const effectiveSeed = cleanSeed || "default_mix_v1";
  const seenSet = seenIds instanceof Set
    ? seenIds
    : (Array.isArray(seenIds) && seenIds.length ? new Set(seenIds.map((x) => String(x || "").trim()).filter(Boolean)) : null);
  const followSet = followedKeys instanceof Set
    ? followedKeys
    : (Array.isArray(followedKeys) && followedKeys.length ? new Set(followedKeys.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)) : null);
  const hasRefreshContext = !!(cleanSeed || (seenSet && seenSet.size > 0));

  const seedUnit = (salt, id) => {
    const h = hashString(`${effectiveSeed}:${salt}:${String(id || "")}`);
    const n = parseInt(h.slice(0, 8), 16);
    return isFinite(n) ? (n % 10000) / 10000 : 0.5;
  };

  // Measure pool-level platform mix and author frequency (so smaller/less-frequent accounts get fairer reach)
  const availablePlatforms = new Set();
  const poolAuthorCount = new Map();
  for (const p of eligiblePosts) {
    const pk = String((p && p.source_kind) || "").trim().toLowerCase();
    if (pk) availablePlatforms.add(pk);
    const ak = normalizeCreatorIdentity(p);
    if (ak) poolAuthorCount.set(ak, (poolAuthorCount.get(ak) || 0) + 1);
  }
  const hasMultiPlatform = availablePlatforms.size >= 2;

  const meta = eligiblePosts.map((p, idx) => {
    const origLikes = typeof p.orig_likes === "number" && isFinite(p.orig_likes) && p.orig_likes >= 0 ? p.orig_likes : 0;
    const origComments = typeof p.orig_comments === "number" && isFinite(p.orig_comments) && p.orig_comments >= 0 ? p.orig_comments : 0;
    const origReposts = typeof p.orig_reposts === "number" && isFinite(p.orig_reposts) && p.orig_reposts >= 0 ? p.orig_reposts : 0;
    const procLikes = typeof p.procinity_likes === "number" && isFinite(p.procinity_likes) && p.procinity_likes >= 0 ? p.procinity_likes : 0;
    const procComments = typeof p.procinity_comments === "number" && isFinite(p.procinity_comments) && p.procinity_comments >= 0 ? p.procinity_comments : 0;
    const views = readPostViewCount(p);

    const totalLikes = origLikes + procLikes;
    const totalComments = origComments + procComments;
    const totalShares = origReposts;
    const isMeaningfullyEngaged = totalLikes > 2 || totalComments > 2 || totalShares >= 3;
    const hasAnyEngagement = totalLikes > 0 || totalComments > 0 || totalShares > 0;

    // Weighted engagement volume combining reactions, meaningful discussions, and shares/reposts
    const weightedVolume =
      totalLikes +
      totalComments * 2.8 +
      Math.min(totalShares, 3000) * 1.4 +
      procLikes * 1.6 +
      procComments * 2.8;

    let engScore = 0;
    if (isMeaningfullyEngaged) {
      engScore = 44 + 14.5 * Math.log1p(weightedVolume);
    } else if (hasAnyEngagement) {
      engScore = 6 * Math.log1p(weightedVolume);
    }

    // Views and engagement-relative-to-views quality signal (applied only when view metrics exist)
    let viewScore = 0;
    if (views > 0) {
      const reachBonus = Math.min(10, 2.2 * Math.log1p(views / 100));
      const engRate = (totalLikes + totalComments * 2 + totalShares) / Math.max(views, 100);
      const rateBonus = hasAnyEngagement ? Math.min(14, engRate * 140) : 0;
      viewScore = reachBonus + rateBonus;
    }

    const parsedPub = Number(p.published_ts || 0) || (p.published_at ? Date.parse(String(p.published_at)) : 0) || 0;
    const safePublishedTs = isFinite(parsedPub) && parsedPub > 0 ? parsedPub : 0;
    const ageMs = safePublishedTs > 0 ? Math.max(0, now - safePublishedTs) : 999 * HOUR_MS;
    const ageHours = ageMs / HOUR_MS;

    const procActivityTs = Math.max(
      Number(p._latest_proc_like_ts || 0) || 0,
      Number(p._latest_proc_cmt_ts || 0) || 0
    );
    const activeEngTs = Math.max(isMeaningfullyEngaged && safePublishedTs > 0 ? safePublishedTs : 0, procActivityTs);
    const engAgeHours = activeEngTs > 0 ? Math.max(0, (now - activeEngTs) / HOUR_MS) : 999;

    const velocity = weightedVolume / Math.pow(Math.max(0.5, ageHours) + 2, 0.82);
    const velocityBonus = hasAnyEngagement ? Math.min(28, 7.2 * Math.log1p(velocity)) : 0;
    const isNew = safePublishedTs > 0 && ageMs <= NEW_POST_WINDOW_MS;
    const isVeryFresh = safePublishedTs > 0 && ageMs <= VERY_FRESH_WINDOW_MS;
    const isOlderArchive = safePublishedTs > 0 && ageMs >= OLDER_ARCHIVE_WINDOW_MS;
    const isEmerging = safePublishedTs > 0 && ageMs <= EMERGING_WINDOW_MS && (velocity >= 2.5 || weightedVolume >= 10);
    const isHighPopularity = weightedVolume >= 100;

    const recentEngagementBonus =
      (isMeaningfullyEngaged || procActivityTs > 0) && engAgeHours < 168
        ? 22 / (1 + engAgeHours / 16)
        : 0;
    const procRecencyBonus =
      procActivityTs > 0 && now - procActivityTs < 7 * DAY_MS
        ? 20 / (1 + Math.max(0, (now - procActivityTs) / HOUR_MS) / 10)
        : 0;
    const discussionBonus = totalComments > 2 && engAgeHours < 168 ? 10 / (1 + engAgeHours / 20) : 0;

    const freshnessBonus = ageHours < 3 ? 75 :
                           ageHours < 6 ? 55 :
                           ageHours < 12 ? 35 :
                           ageHours < 24 ? 18 : 0;
    const agePenalty = 14 * Math.log1p(ageHours / 10) + (ageHours > 48 ? (ageHours - 48) * 1.8 : 0);

    // Content quality / format completeness signals (independent of popularity or account size)
    const hasImage = !!(p.image_url && String(p.image_url).trim());
    const hasLink = !!(p.external_link_url && String(p.external_link_url).trim());
    const contentLen = String(p.content || "").trim().length;
    const titleLen = String(p.title || "").trim().length;
    let qualityBonus = 0;
    if (hasImage) qualityBonus += 6;
    if (hasLink) qualityBonus += 3;
    if (contentLen >= 180) qualityBonus += 5;
    else if (contentLen >= 60) qualityBonus += 3;
    else if (contentLen < 20 && titleLen < 12 && !hasImage && !hasLink) qualityBonus -= 6;

    const authorKey = normalizeCreatorIdentity(p);
    const rawHandle = String(p.author_handle || "").trim().toLowerCase().replace(/^@/, "");
    const rawSourceId = String(p.source_id || "").trim().toLowerCase();
    const isFollowed = !!(
      followSet &&
      ((rawHandle && followSet.has(rawHandle)) ||
        (rawSourceId && followSet.has(rawSourceId)) ||
        (authorKey && followSet.has(authorKey)))
    );
    const followBonus = isFollowed ? 26 : 0;

    const authorFreq = authorKey ? (poolAuthorCount.get(authorKey) || 1) : 1;
    const smallerAccountBoost = authorFreq <= 2 ? 12 : authorFreq <= 4 ? 6 : 0;

    // Seen demotion: rotates unseen items forward so seen items do not repeatedly linger
    const isSeen = !!(seenSet && p.id && seenSet.has(String(p.id)));
    const uPop = seedUnit("pop", p.id || idx);
    const uNew = seedUnit("new", p.id || idx);
    const uDisc = seedUnit("disc", p.id || idx);
    const seedJitter = cleanSeed ? (uPop - 0.5) * (isSeen ? 18 : 34) : 0;
    const seenPenalty = isSeen ? (isHighPopularity ? 165 : 175) : 0;
    const refreshFreshBoost = hasRefreshContext && !isSeen && ageHours < 12 ? ((12 - ageHours) / 12) * 36 : 0;

    const baseScore =
      engScore +
      viewScore +
      velocityBonus +
      recentEngagementBonus +
      procRecencyBonus +
      discussionBonus +
      freshnessBonus +
      qualityBonus +
      followBonus +
      refreshFreshBoost +
      seedJitter -
      agePenalty -
      seenPenalty;

    const communityKey = String(p.community_id || p.source_id || p.source_name || "").trim().toLowerCase();
    const topicKey = String(p.topic || "").trim().toLowerCase();
    const platformKey = String(p.source_kind || "").trim().toLowerCase();
    const formatKey = hasImage ? `${platformKey}:img` : (hasLink ? `${platformKey}:link` : `${platformKey}:txt`);
    const fingerprint = computeContentFingerprint(p);

    return {
      post: p,
      idx,
      baseScore,
      weightedVolume,
      velocity,
      isMeaningfullyEngaged,
      isNew,
      isVeryFresh,
      isOlderArchive,
      isEmerging,
      isHighPopularity,
      isFollowed,
      isSeen,
      hasImage,
      hasLink,
      smallerAccountBoost,
      uPop,
      uNew,
      uDisc,
      safePublishedTs,
      ageHours,
      authorKey,
      communityKey,
      topicKey,
      platformKey,
      formatKey,
      fingerprint,
    };
  });

  meta.sort((a, b) => (b.baseScore - a.baseScore) || (b.safePublishedTs - a.safePublishedTs) || (a.idx - b.idx));

  // Assign post-sort indices and build exact inverted indexes for near-duplicate detection
  // so diversityPenalty runs in O(1) instead of scanning Set fingerprints O(N^2 * 10) times.
  const linkBuckets = new Map();
  const prefixBuckets = new Map();
  const tokenBuckets = new Map();
  const addBucket = (map, key, val) => {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    arr.push(val);
  };
  for (let i = 0; i < meta.length; i++) {
    const m = meta[i];
    m.metaIdx = i;
    const fp = m.fingerprint;
    if (fp) {
      if (fp.linkKey) addBucket(linkBuckets, fp.linkKey, i);
      if (fp.prefix && fp.prefix.length >= 32) addBucket(prefixBuckets, fp.prefix.slice(0, 32), i);
      if (fp.tokens && fp.tokens.size >= 4) {
        for (const tok of fp.tokens) addBucket(tokenBuckets, tok, i);
      }
    }
  }

  const selected = [];
  const used = new Uint8Array(meta.length);
  const dupPosByCand = new Array(meta.length);
  const tokHits = new Int32Array(meta.length);
  const dupCheckedStamp = new Int32Array(meta.length);
  let tokStamp = 0;
  let dupCheckGen = 0;

  const recentAuthorPen = new Map();
  const recentCommPen = new Map();
  const recentTopicPen = new Map();
  const authorTotal = new Map();
  let pageAuthor = new Map();
  let pageComm = new Map();
  let pageTopic = new Map();
  let pagePlatform = new Map();
  let pageFormat = new Map();

  const loopLimit = maxItems > 0 ? Math.min(meta.length, maxItems) : meta.length;

  function recordChosen(chosen, chosenIdx, pos) {
    used[chosenIdx] = 1;
    selected.push(chosen);
    if (chosen.authorKey) {
      authorTotal.set(chosen.authorKey, (authorTotal.get(chosen.authorKey) || 0) + 1);
      pageAuthor.set(chosen.authorKey, (pageAuthor.get(chosen.authorKey) || 0) + 1);
    }
    if (chosen.communityKey) pageComm.set(chosen.communityKey, (pageComm.get(chosen.communityKey) || 0) + 1);
    if (chosen.topicKey) pageTopic.set(chosen.topicKey, (pageTopic.get(chosen.topicKey) || 0) + 1);
    if (chosen.platformKey) pagePlatform.set(chosen.platformKey, (pagePlatform.get(chosen.platformKey) || 0) + 1);
    if (chosen.formatKey) pageFormat.set(chosen.formatKey, (pageFormat.get(chosen.formatKey) || 0) + 1);

    // Mark near-duplicate candidates once when this item is selected (skip if we won't run another step).
    if (pos + 1 >= loopLimit) return;
    const fp = chosen.fingerprint;
    if (!fp) return;
    dupCheckGen++;
    const gen = dupCheckGen;
    const markDup = (j) => {
      if (used[j] || dupCheckedStamp[j] === gen) return;
      dupCheckedStamp[j] = gen;
      if (arePostsNearDuplicate(meta[j].fingerprint, fp)) {
        let hist = dupPosByCand[j];
        if (!hist) { hist = []; dupPosByCand[j] = hist; }
        hist.push(pos);
      }
    };
    if (fp.linkKey) {
      const b = linkBuckets.get(fp.linkKey);
      if (b && b.length > 1) for (let k = 0; k < b.length; k++) markDup(b[k]);
    }
    if (fp.prefix && fp.prefix.length >= 32) {
      const b = prefixBuckets.get(fp.prefix.slice(0, 32));
      if (b && b.length > 1) for (let k = 0; k < b.length; k++) markDup(b[k]);
    }
    if (fp.tokens && fp.tokens.size >= 4) {
      tokStamp++;
      const stamp = tokStamp;
      const seenTokCandidates = [];
      for (const tok of fp.tokens) {
        const b = tokenBuckets.get(tok);
        if (!b || b.length <= 1) continue;
        for (let k = 0; k < b.length; k++) {
          const j = b[k];
          if (used[j] || dupCheckedStamp[j] === gen) continue;
          const prev = tokHits[j];
          if ((prev >> 12) !== stamp) {
            tokHits[j] = (stamp << 12) | 1;
            seenTokCandidates.push(j);
          } else {
            tokHits[j] = prev + 1;
          }
        }
      }
      for (let k = 0; k < seenTokCandidates.length; k++) {
        const j = seenTokCandidates[k];
        if ((tokHits[j] & 0xfff) >= 4) markDup(j);
      }
    }
  }

  function refreshRecentWindow() {
    recentAuthorPen.clear();
    recentCommPen.clear();
    recentTopicPen.clear();
    const selLen = selected.length;
    const winStart = Math.max(0, selLen - 10);
    for (let i = winStart; i < selLen; i++) {
      const prev = selected[i];
      const dist = selLen - i;
      if (prev.authorKey) {
        recentAuthorPen.set(prev.authorKey, (recentAuthorPen.get(prev.authorKey) || 0) + (dist === 1 ? 150 : dist <= 3 ? 95 : dist <= 6 ? 56 : 28));
      }
      if (prev.communityKey) {
        recentCommPen.set(prev.communityKey, (recentCommPen.get(prev.communityKey) || 0) + (dist === 1 ? 56 : dist <= 3 ? 34 : 16));
      }
      if (prev.topicKey) {
        recentTopicPen.set(prev.topicKey, (recentTopicPen.get(prev.topicKey) || 0) + (dist === 1 ? 42 : dist <= 3 ? 24 : 10));
      }
    }
  }

  const lastPlatform1 = () => (selected.length >= 1 ? selected[selected.length - 1].platformKey : "");
  const lastPlatform2 = () => (selected.length >= 2 ? selected[selected.length - 2].platformKey : "");
  const lastPlatform3 = () => (selected.length >= 3 ? selected[selected.length - 3].platformKey : "");
  const lastFormat1 = () => (selected.length >= 1 ? selected[selected.length - 1].formatKey : "");
  const lastFormat2 = () => (selected.length >= 2 ? selected[selected.length - 2].formatKey : "");

  function diversityPenalty(cand, f1, f2, p1, p2, p3, softCap) {
    let pen = 0;
    const selLen = selected.length;
    if (cand.authorKey) {
      const rap = recentAuthorPen.get(cand.authorKey);
      if (rap) pen += rap;
    }
    if (cand.communityKey) {
      const rcp = recentCommPen.get(cand.communityKey);
      if (rcp) pen += rcp;
    }
    if (cand.topicKey) {
      const rtp = recentTopicPen.get(cand.topicKey);
      if (rtp) pen += rtp;
    }
    const dupHist = dupPosByCand[cand.metaIdx];
    if (dupHist) {
      for (let k = dupHist.length - 1; k >= 0; k--) {
        const dist = selLen - dupHist[k];
        if (dist > 10) break;
        pen += dist === 1 ? 320 : dist <= 5 ? 210 : 120;
      }
    }
    if (cand.formatKey && f1 && f1 === cand.formatKey && f2 === cand.formatKey) {
      pen += 22;
    }
    if (cand.platformKey && p1 && p1 === cand.platformKey && p2 === cand.platformKey) {
      pen += p3 === cand.platformKey ? 46 : 26;
    }
    if (cand.authorKey) {
      const pa = pageAuthor.get(cand.authorKey) || 0;
      if (pa === 1) pen += 68;
      else if (pa === 2) pen += 165;
      else if (pa >= 3) pen += 280 * (pa - 1);
      pen += Math.min(5, authorTotal.get(cand.authorKey) || 0) * 18;
    }
    if (cand.communityKey) {
      const pc = pageComm.get(cand.communityKey) || 0;
      pen += pc * 14 + (pc >= 3 ? (pc - 2) * 20 : 0);
    }
    if (cand.topicKey) {
      const pt = pageTopic.get(cand.topicKey) || 0;
      pen += pt * 11 + (pt >= 3 ? (pt - 2) * 14 : 0);
    }
    if (hasMultiPlatform && cand.platformKey) {
      const pCnt = pagePlatform.get(cand.platformKey) || 0;
      if (pCnt >= softCap) pen += (pCnt - softCap + 1) * 18;
    }
    return pen;
  }

  const softPlatformCap = Math.max(5, Math.round(cleanPageSize * 0.55));

  function pickFrom(predicate, scoreFn) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    const f1 = lastFormat1();
    const f2 = lastFormat2();
    const p1 = lastPlatform1();
    const p2 = lastPlatform2();
    const p3 = lastPlatform3();
    for (let i = 0; i < meta.length; i++) {
      if (used[i]) continue;
      const c = meta[i];
      if (!predicate(c)) continue;
      const sc = scoreFn(c, f1, f2, p1, p2, p3);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // Deterministic mode (used by pure-ranking unit tests) keeps score ordering + diversity only
  if (!includeDiscoverySlots) {
    for (let pos = 0; pos < loopLimit; pos++) {
      const posInPage = pos % cleanPageSize;
      if (pos > 0 && posInPage === 0) {
        pageAuthor = new Map();
        pageComm = new Map();
        pageTopic = new Map();
        pagePlatform = new Map();
        pageFormat = new Map();
      }
      refreshRecentWindow();
      const bestIdx = pickFrom(
        () => true,
        (c, f1, f2, p1, p2, p3) => c.baseScore - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap)
      );
      if (bestIdx === -1) break;
      recordChosen(meta[bestIdx], bestIdx, pos);
    }
    return selected.map((m) => m.post);
  }

  // Natural 3-bucket balanced distribution mode (New + Popular + Random Discovery)
  let bucketPlan = buildPageBucketPlan(cleanPageSize, 0, effectiveSeed, hasRefreshContext);
  let pageOlderCount = 0;
  let pageNewLowEngCount = 0;

  for (let pos = 0; pos < loopLimit; pos++) {
    const pageIdx = Math.floor(pos / cleanPageSize);
    const posInPage = pos % cleanPageSize;
    if (pos > 0 && posInPage === 0) {
      pageAuthor = new Map();
      pageComm = new Map();
      pageTopic = new Map();
      pagePlatform = new Map();
      pageFormat = new Map();
      pageOlderCount = 0;
      pageNewLowEngCount = 0;
      bucketPlan = buildPageBucketPlan(cleanPageSize, pageIdx, effectiveSeed, hasRefreshContext);
    }
    refreshRecentWindow();

    const bucket = bucketPlan[posInPage] || "discovery";
    let bestIdx = -1;

    // Gentle followed-account presence inside Explore when signed in
    const allowFollowBoostSlot = followSet && followSet.size > 0 && (posInPage === 4 || posInPage === 13);
    if (allowFollowBoostSlot) {
      bestIdx = pickFrom(
        (c) => c.isFollowed && !c.isSeen,
        (c, f1, f2, p1, p2, p3) => c.baseScore - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap)
      );
    }

    // For unseeded page 0 slot 5, ensure brand-new posts (<=12h) always get an early opportunity
    if (bestIdx === -1 && !hasRefreshContext && pos === 5) {
      bestIdx = pickFrom(
        (c) => c.isVeryFresh,
        (c, f1, f2, p1, p2, p3) =>
          (12 - c.ageHours) * 4 +
          c.smallerAccountBoost +
          (c.uNew - 0.5) * 28 -
          diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap) * 0.7
      );
    }

    if (bestIdx === -1 && bucket === "new") {
      bestIdx = pickFrom(
        (c) => c.isNew,
        (c, f1, f2, p1, p2, p3) => {
          const recency = (24 - Math.min(24, c.ageHours)) * 3.2;
          const rand = (c.uNew - 0.5) * (cleanSeed ? 68 : 28);
          const lowEngLift = !c.isMeaningfullyEngaged && pageNewLowEngCount < 4 ? 22 : 0;
          const seenPen = c.isSeen ? 160 : 0;
          const follow = c.isFollowed ? 14 : 0;
          return recency + rand + lowEngLift + c.smallerAccountBoost + follow - seenPen - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap);
        }
      );
    }

    if (bestIdx === -1 && bucket === "popular") {
      bestIdx = pickFrom(
        (c) => c.isMeaningfullyEngaged,
        (c, f1, f2, p1, p2, p3) => {
          const popJitter = cleanSeed ? (c.uPop - 0.5) * 56 : 0;
          return c.baseScore + popJitter - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap);
        }
      );
    }

    if (bestIdx === -1 && bucket === "discovery") {
      bestIdx = pickFrom(
        () => true,
        (c, f1, f2, p1, p2, p3) => {
          const rand = c.uDisc * 120;
          const recencyBonus = c.ageHours < 24 ? (24 - c.ageHours) * 1.5 : 0;
          const underRepPlatform = hasMultiPlatform && (pagePlatform.get(c.platformKey) || 0) <= 2 ? 22 : 0;
          const seenPen = c.isSeen ? 140 : 0;
          const follow = c.isFollowed ? 10 : 0;
          return rand + recencyBonus + underRepPlatform + c.smallerAccountBoost + follow - seenPen - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap);
        }
      );
    }

    // Fallback if a bucket has no remaining unused posts
    if (bestIdx === -1) {
      bestIdx = pickFrom(
        () => true,
        (c, f1, f2, p1, p2, p3) => (c.uDisc * 50) + (c.baseScore * 0.35) - diversityPenalty(c, f1, f2, p1, p2, p3, softPlatformCap)
      );
    }

    if (bestIdx === -1) break;
    const chosen = meta[bestIdx];
    recordChosen(chosen, bestIdx, pos);
    if (chosen.isOlderArchive) pageOlderCount++;
    if (chosen.isNew && !chosen.isMeaningfullyEngaged) pageNewLowEngCount++;
  }

  return selected.map((m) => m.post);
}

const COMMUNITY_DISCUSSION_CUE_RE = /\?|(^|\s)(thoughts|what do you|anyone else|how do you|advice|recommend|tips?|lessons?|experience|opinion|debate|feedback|help|struggling|question|community|agree|disagree|favorite|favourite)(\b|[?!.,])/i;

function isCommunityDiscussionPost(post) {
  if (!post || typeof post !== "object") return false;
  const origComments = typeof post.orig_comments === "number" && isFinite(post.orig_comments) ? post.orig_comments : 0;
  const procComments = typeof post.procinity_comments === "number" && isFinite(post.procinity_comments) ? post.procinity_comments : 0;
  if (origComments + procComments >= 1) return true;
  const text = `${String(post.title || "")} ${String(post.content || "")}`.trim();
  return text.length >= 24 && COMMUNITY_DISCUSSION_CUE_RE.test(text);
}

function buildCommunityBucketPlan(pageSize, pageIdx, seedStr) {
  // Independent 4-bucket community discovery blend:
  //   - discussion (~30%): reply/comment threads & conversation starters
  //   - older_engaged (~25%): older posts (>= 48h) with meaningful engagement/discussion
  //   - underexposed (~25%): smaller/less-discovered communities, smaller authors, low-exposure posts
  //   - fresh (~20%): newer community posts & joined-community updates
  const plan = [];
  const counts = {
    discussion: Math.max(1, Math.round(pageSize * 0.30)),
    older_engaged: Math.max(1, Math.round(pageSize * 0.25)),
    underexposed: Math.max(1, Math.round(pageSize * 0.25)),
    fresh: Math.max(1, pageSize - Math.max(1, Math.round(pageSize * 0.30)) - Math.max(1, Math.round(pageSize * 0.25)) - Math.max(1, Math.round(pageSize * 0.25))),
  };
  let total = counts.discussion + counts.older_engaged + counts.underexposed + counts.fresh;
  const order = ["discussion", "older_engaged", "underexposed", "fresh"];
  let adj = parseInt(hashString(`${seedStr}:crem:${pageIdx}`).slice(0, 4), 16) || 0;
  while (total > pageSize) {
    const k = order[adj % order.length];
    if (counts[k] > 1) { counts[k]--; total--; }
    adj++;
  }
  while (total < pageSize) {
    counts[order[adj % order.length]]++;
    total++;
    adj++;
  }
  for (const k of order) {
    for (let i = 0; i < counts[k]; i++) plan.push(k);
  }
  for (let i = plan.length - 1; i > 0; i--) {
    const h = parseInt(hashString(`${seedStr}:cb:${pageIdx}:${i}`).slice(0, 8), 16) || 0;
    const j = h % (i + 1);
    const tmp = plan[i];
    plan[i] = plan[j];
    plan[j] = tmp;
  }
  // Softly prevent 3+ identical bucket types consecutively
  for (let i = 2; i < plan.length; i++) {
    if (plan[i] === plan[i - 1] && plan[i] === plan[i - 2]) {
      for (let k = i + 1; k < plan.length; k++) {
        if (plan[k] !== plan[i]) {
          const tmp = plan[i];
          plan[i] = plan[k];
          plan[k] = tmp;
          break;
        }
      }
    }
  }
  return plan;
}

// Independent ranking and continuous rotation engine for Communities -> For You.
// Prioritizes community discussions, shared interests/joined communities, topic diversity,
// older meaningfully engaged threads, and less-discovered/smaller communities rather than
// mirroring Explore's recency-heavy general publisher ranking.
export function rankCommunityFeedPosts(posts, {
  now = Date.now(),
  seed = "",
  seenIds = null,
  excludeIds = null,
  joinedCommunities = null,
  joinedTopics = null,
  followedKeys = null,
  pageSize = 20,
  maxItems = 0,
} = {}) {
  if (!Array.isArray(posts) || posts.length === 0) return [];
  const eligiblePosts = posts.filter(isPostEligibleForDistribution);
  if (eligiblePosts.length <= 1) return eligiblePosts.slice();

  const HOUR_MS = 3600_000;
  const DAY_MS = 24 * HOUR_MS;
  const cleanPageSize = Math.max(10, Math.min(50, Number(pageSize) || 20));
  const cleanSeed = String(seed || "").trim().slice(0, 64);
  const effectiveSeed = cleanSeed || "community_for_you_v1";

  const toLowerSet = (val) => {
    if (val instanceof Set) {
      const s = new Set();
      for (const x of val) {
        const v = String(x || "").trim().toLowerCase();
        if (v) s.add(v);
      }
      return s.size ? s : null;
    }
    if (Array.isArray(val) && val.length) {
      const s = new Set(val.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean));
      return s.size ? s : null;
    }
    return null;
  };
  const seenSet = seenIds instanceof Set
    ? seenIds
    : (Array.isArray(seenIds) && seenIds.length ? new Set(seenIds.map((x) => String(x || "").trim()).filter(Boolean)) : null);
  const excludeSet = excludeIds instanceof Set
    ? excludeIds
    : (Array.isArray(excludeIds) && excludeIds.length ? new Set(excludeIds.map((x) => String(x || "").trim()).filter(Boolean)) : null);
  const joinedSet = toLowerSet(joinedCommunities);
  const joinedTopicSet = toLowerSet(joinedTopics);
  const followSet = toLowerSet(followedKeys);

  const seedUnit = (salt, id) => {
    const h = hashString(`comm:${effectiveSeed}:${salt}:${String(id || "")}`);
    const n = parseInt(h.slice(0, 8), 16);
    return isFinite(n) ? (n % 10000) / 10000 : 0.5;
  };

  // Pool-level community and author frequencies to elevate smaller/less-discovered communities
  const poolCommCount = new Map();
  const poolAuthorCount = new Map();
  const inferredJoinedTopics = new Set(joinedTopicSet || []);
  for (const p of eligiblePosts) {
    const ck = String(p.community_id || p.source_id || p.source_name || "").trim().toLowerCase();
    if (ck) poolCommCount.set(ck, (poolCommCount.get(ck) || 0) + 1);
    const ak = normalizeCreatorIdentity(p);
    if (ak) poolAuthorCount.set(ak, (poolAuthorCount.get(ak) || 0) + 1);
    if (joinedSet && ck && joinedSet.has(ck) && p.topic) {
      inferredJoinedTopics.add(String(p.topic).trim().toLowerCase());
    }
  }
  const hasInferredTopics = inferredJoinedTopics.size > 0;

  // Compute median community size so we can objectively identify smaller/less-discovered communities
  const commSizes = [...poolCommCount.values()].sort((a, b) => a - b);
  const medianCommSize = commSizes.length ? commSizes[Math.floor(commSizes.length / 2)] : 20;

  const meta = eligiblePosts.map((p, idx) => {
    const origLikes = typeof p.orig_likes === "number" && isFinite(p.orig_likes) && p.orig_likes >= 0 ? p.orig_likes : 0;
    const origComments = typeof p.orig_comments === "number" && isFinite(p.orig_comments) && p.orig_comments >= 0 ? p.orig_comments : 0;
    const origReposts = typeof p.orig_reposts === "number" && isFinite(p.orig_reposts) && p.orig_reposts >= 0 ? p.orig_reposts : 0;
    const procLikes = typeof p.procinity_likes === "number" && isFinite(p.procinity_likes) && p.procinity_likes >= 0 ? p.procinity_likes : 0;
    const procComments = typeof p.procinity_comments === "number" && isFinite(p.procinity_comments) && p.procinity_comments >= 0 ? p.procinity_comments : 0;

    const totalLikes = origLikes + procLikes;
    const totalComments = origComments + procComments;
    const totalShares = origReposts;
    const hasComments = totalComments >= 1;
    const isDiscussionCue = isCommunityDiscussionPost(p);
    const isDiscussion = totalComments >= 1 || (procComments >= 1) || isDiscussionCue;
    const isMeaningfullyEngaged = totalComments >= 2 || totalLikes >= 5 || totalShares >= 3 || (procLikes + procComments) >= 1;
    const isLowExposure = totalLikes <= 4 && totalComments <= 1 && totalShares <= 1;

    // Community-centric weighting: replies/discussions weigh far more than passive likes
    const commWeightedEng =
      totalComments * 5.2 +
      procComments * 5.5 +
      totalLikes * 0.9 +
      procLikes * 1.8 +
      Math.min(totalShares, 1500) * 1.1;

    let engScore = 0;
    if (hasComments) {
      engScore = 24 + 13.5 * Math.log1p(commWeightedEng);
    } else if (isMeaningfullyEngaged) {
      engScore = 16 + 10.5 * Math.log1p(commWeightedEng);
    } else if (commWeightedEng > 0) {
      engScore = 5 * Math.log1p(commWeightedEng);
    }
    if (isDiscussionCue) engScore += 14;
    if (procComments >= 1) engScore += 18;

    const parsedPub = Number(p.published_ts || 0) || (p.published_at ? Date.parse(String(p.published_at)) : 0) || 0;
    const safePublishedTs = isFinite(parsedPub) && parsedPub > 0 ? parsedPub : 0;
    const ageMs = safePublishedTs > 0 ? Math.max(0, now - safePublishedTs) : 999 * HOUR_MS;
    const ageHours = ageMs / HOUR_MS;

    const isFresh = safePublishedTs > 0 && ageHours <= 36;
    const isOlder = safePublishedTs > 0 && ageHours >= 48;
    const isOlderEngaged = isOlder && (isMeaningfullyEngaged || hasComments);

    // Deliberately gentle age decay so older community discussions remain competitive
    const freshnessLift = ageHours < 6 ? 22 : ageHours < 18 ? 16 : ageHours < 36 ? 10 : ageHours < 72 ? 5 : 0;
    const gentleAgeDecay = 7.5 * Math.log1p(ageHours / 24);

    // Procinity community activity keeps active discussions bubbling up regardless of post age
    const procActivityTs = Math.max(
      Number(p._latest_proc_like_ts || 0) || 0,
      Number(p._latest_proc_cmt_ts || 0) || 0
    );
    const procRecencyBonus =
      procActivityTs > 0 && now - procActivityTs < 14 * DAY_MS
        ? 24 / (1 + Math.max(0, (now - procActivityTs) / HOUR_MS) / 18)
        : 0;

    // Content quality signals tailored to community discussions (substantive text + visual context)
    const hasImage = !!(p.image_url && String(p.image_url).trim());
    const contentLen = String(p.content || "").trim().length;
    let qualityBonus = 0;
    if (hasImage) qualityBonus += 4;
    if (contentLen >= 160) qualityBonus += 8;
    else if (contentLen >= 60) qualityBonus += 5;
    else if (contentLen < 20 && !hasImage) qualityBonus -= 8;

    const communityKey = String(p.community_id || p.source_id || p.source_name || "").trim().toLowerCase();
    const topicKey = String(p.topic || "").trim().toLowerCase();
    const authorKey = normalizeCreatorIdentity(p);
    const rawHandle = String(p.author_handle || "").trim().toLowerCase().replace(/^@/, "");
    const rawSourceId = String(p.source_id || "").trim().toLowerCase();

    const isJoinedComm = !!(joinedSet && communityKey && joinedSet.has(communityKey));
    const isJoinedTopic = !!(hasInferredTopics && topicKey && inferredJoinedTopics.has(topicKey));
    const isFollowed = !!(
      followSet &&
      ((rawHandle && followSet.has(rawHandle)) ||
        (rawSourceId && followSet.has(rawSourceId)) ||
        (authorKey && followSet.has(authorKey)))
    );

    const relevanceBonus = (isJoinedComm ? 30 : 0) + (!isJoinedComm && isJoinedTopic ? 13 : 0) + (isFollowed ? 20 : 0);

    // Smaller/less-discovered community & author boost
    const commFreq = communityKey ? (poolCommCount.get(communityKey) || 1) : 1;
    const isSmallerCommunity = commFreq <= Math.max(25, medianCommSize);
    const underexposedCommBoost = commFreq <= 15 ? 20 : commFreq <= 35 ? 12 : commFreq <= 70 ? 6 : 0;
    const authorFreq = authorKey ? (poolAuthorCount.get(authorKey) || 1) : 1;
    const smallerAuthorBoost = authorFreq <= 1 ? 10 : authorFreq <= 3 ? 5 : 0;

    // Tier awareness: primary community posts (0) always lead fallback posts (1) and last-resort excluded (2)
    const commTier = Number(p._commTier || 0) || 0;
    const isExcluded = !!(excludeSet && p.id && excludeSet.has(String(p.id)));
    const isSeen = !!(seenSet && p.id && seenSet.has(String(p.id)));
    const isUnderexposed = isSmallerCommunity || isLowExposure || !isMeaningfullyEngaged;

    const uDisc = seedUnit("disc", p.id || idx);
    const uThread = seedUnit("thr", p.id || idx);
    const uUnder = seedUnit("und", p.id || idx);
    const uOld = seedUnit("old", p.id || idx);
    const seedJitter = (uDisc - 0.5) * (isSeen ? 20 : 38);

    const tierPenalty = commTier === 2 ? 2500 : commTier === 1 ? 900 : 0;
    const excludePenalty = isExcluded ? 1800 : 0;
    const seenPenalty = isSeen ? 220 : 0;

    const baseScore =
      engScore +
      freshnessLift +
      procRecencyBonus +
      qualityBonus +
      relevanceBonus +
      underexposedCommBoost +
      smallerAuthorBoost +
      seedJitter -
      gentleAgeDecay -
      seenPenalty -
      tierPenalty -
      excludePenalty;

    return {
      post: p,
      idx,
      baseScore,
      commTier,
      isExcluded,
      isSeen,
      isFresh,
      isOlder,
      isOlderEngaged,
      isDiscussion,
      hasComments,
      isMeaningfullyEngaged,
      isUnderexposed,
      isJoinedComm,
      isJoinedTopic,
      isFollowed,
      isSmallerCommunity,
      underexposedCommBoost,
      smallerAuthorBoost,
      totalComments,
      uDisc,
      uThread,
      uUnder,
      uOld,
      safePublishedTs,
      ageHours,
      authorKey,
      communityKey,
      topicKey,
      platformKey: String(p.source_kind || "").trim().toLowerCase(),
      fingerprint: computeContentFingerprint(p),
    };
  });

  meta.sort((a, b) => (b.baseScore - a.baseScore) || (b.safePublishedTs - a.safePublishedTs) || (a.idx - b.idx));

  // Build inverted index for fast near-duplicate suppression
  const linkBuckets = new Map();
  const prefixBuckets = new Map();
  const tokenBuckets = new Map();
  const addBucket = (map, key, val) => {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    arr.push(val);
  };
  for (let i = 0; i < meta.length; i++) {
    const m = meta[i];
    m.metaIdx = i;
    const fp = m.fingerprint;
    if (fp) {
      if (fp.linkKey) addBucket(linkBuckets, fp.linkKey, i);
      if (fp.prefix && fp.prefix.length >= 32) addBucket(prefixBuckets, fp.prefix.slice(0, 32), i);
      if (fp.tokens && fp.tokens.size >= 4) {
        for (const tok of fp.tokens) addBucket(tokenBuckets, tok, i);
      }
    }
  }

  const selected = [];
  const used = new Uint8Array(meta.length);
  const dupPosByCand = new Array(meta.length);
  const tokHits = new Int32Array(meta.length);
  const dupCheckedStamp = new Int32Array(meta.length);
  let tokStamp = 0;
  let dupCheckGen = 0;

  const recentAuthorPen = new Map();
  const recentCommPen = new Map();
  const recentTopicPen = new Map();
  let pageAuthor = new Map();
  let pageComm = new Map();
  let pageTopic = new Map();

  const loopLimit = maxItems > 0 ? Math.min(meta.length, maxItems) : meta.length;

  function recordChosen(chosen, chosenIdx, pos) {
    used[chosenIdx] = 1;
    selected.push(chosen);
    if (chosen.authorKey) pageAuthor.set(chosen.authorKey, (pageAuthor.get(chosen.authorKey) || 0) + 1);
    if (chosen.communityKey) pageComm.set(chosen.communityKey, (pageComm.get(chosen.communityKey) || 0) + 1);
    if (chosen.topicKey) pageTopic.set(chosen.topicKey, (pageTopic.get(chosen.topicKey) || 0) + 1);

    if (pos + 1 >= loopLimit) return;
    const fp = chosen.fingerprint;
    if (!fp) return;
    dupCheckGen++;
    const gen = dupCheckGen;
    const markDup = (j) => {
      if (used[j] || dupCheckedStamp[j] === gen) return;
      dupCheckedStamp[j] = gen;
      if (arePostsNearDuplicate(meta[j].fingerprint, fp)) {
        let hist = dupPosByCand[j];
        if (!hist) { hist = []; dupPosByCand[j] = hist; }
        hist.push(pos);
      }
    };
    if (fp.linkKey) {
      const b = linkBuckets.get(fp.linkKey);
      if (b && b.length > 1) for (let k = 0; k < b.length; k++) markDup(b[k]);
    }
    if (fp.prefix && fp.prefix.length >= 32) {
      const b = prefixBuckets.get(fp.prefix.slice(0, 32));
      if (b && b.length > 1) for (let k = 0; k < b.length; k++) markDup(b[k]);
    }
    if (fp.tokens && fp.tokens.size >= 4) {
      tokStamp++;
      const stamp = tokStamp;
      const seenTokCandidates = [];
      for (const tok of fp.tokens) {
        const b = tokenBuckets.get(tok);
        if (!b || b.length <= 1) continue;
        for (let k = 0; k < b.length; k++) {
          const j = b[k];
          if (used[j] || dupCheckedStamp[j] === gen) continue;
          const prev = tokHits[j];
          if ((prev >> 12) !== stamp) {
            tokHits[j] = (stamp << 12) | 1;
            seenTokCandidates.push(j);
          } else {
            tokHits[j] = prev + 1;
          }
        }
      }
      for (let k = 0; k < seenTokCandidates.length; k++) {
        const j = seenTokCandidates[k];
        if ((tokHits[j] & 0xfff) >= 4) markDup(j);
      }
    }
  }

  function refreshRecentWindow() {
    recentAuthorPen.clear();
    recentCommPen.clear();
    recentTopicPen.clear();
    const selLen = selected.length;
    const winStart = Math.max(0, selLen - 8);
    for (let i = winStart; i < selLen; i++) {
      const prev = selected[i];
      const dist = selLen - i;
      if (prev.authorKey) {
        recentAuthorPen.set(prev.authorKey, (recentAuthorPen.get(prev.authorKey) || 0) + (dist === 1 ? 160 : dist <= 3 ? 95 : 42));
      }
      if (prev.communityKey) {
        recentCommPen.set(prev.communityKey, (recentCommPen.get(prev.communityKey) || 0) + (dist === 1 ? 95 : dist <= 3 ? 52 : dist <= 5 ? 24 : 10));
      }
      if (prev.topicKey) {
        recentTopicPen.set(prev.topicKey, (recentTopicPen.get(prev.topicKey) || 0) + (dist === 1 ? 44 : dist <= 3 ? 22 : 10));
      }
    }
  }

  function diversityPenalty(cand) {
    let pen = 0;
    const selLen = selected.length;
    if (cand.authorKey) {
      const rap = recentAuthorPen.get(cand.authorKey);
      if (rap) pen += rap;
      const pa = pageAuthor.get(cand.authorKey) || 0;
      if (pa >= 1) pen += pa * 120;
    }
    if (cand.communityKey) {
      const rcp = recentCommPen.get(cand.communityKey);
      if (rcp) pen += rcp;
      const pc = pageComm.get(cand.communityKey) || 0;
      if (pc >= 2) pen += (pc - 1) * 38;
      else if (pc === 1) pen += 16;
    }
    if (cand.topicKey) {
      const rtp = recentTopicPen.get(cand.topicKey);
      if (rtp) pen += rtp;
      const pt = pageTopic.get(cand.topicKey) || 0;
      if (pt >= 3) pen += (pt - 2) * 20;
      else if (pt >= 1) pen += pt * 8;
    }
    const dupHist = dupPosByCand[cand.metaIdx];
    if (dupHist) {
      for (let k = dupHist.length - 1; k >= 0; k--) {
        const dist = selLen - dupHist[k];
        if (dist > 10) break;
        pen += dist === 1 ? 320 : dist <= 5 ? 210 : 120;
      }
    }
    return pen;
  }

  function pickFrom(predicate, scoreFn) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < meta.length; i++) {
      if (used[i]) continue;
      const c = meta[i];
      if (!predicate(c)) continue;
      const sc = scoreFn(c);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  let bucketPlan = buildCommunityBucketPlan(cleanPageSize, 0, effectiveSeed);
  for (let pos = 0; pos < loopLimit; pos++) {
    const pageIdx = Math.floor(pos / cleanPageSize);
    const posInPage = pos % cleanPageSize;
    if (pos > 0 && posInPage === 0) {
      pageAuthor = new Map();
      pageComm = new Map();
      pageTopic = new Map();
      bucketPlan = buildCommunityBucketPlan(cleanPageSize, pageIdx, effectiveSeed);
    }
    refreshRecentWindow();
    const bucket = bucketPlan[posInPage] || "discussion";
    let bestIdx = -1;

    // Gentle joined-community relevance slot inside For You
    const allowJoinedSlot = joinedSet && joinedSet.size > 0 && (posInPage === 1 || posInPage === 8 || posInPage === 15);
    if (allowJoinedSlot) {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded && c.isJoinedComm && !c.isSeen,
        (c) => c.baseScore + (c.uThread - 0.5) * 45 - diversityPenalty(c)
      );
    }

    if (bestIdx === -1 && bucket === "discussion") {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded && c.isDiscussion,
        (c) => c.baseScore + (c.hasComments ? 26 : 8) + Math.min(20, c.totalComments * 2.5) + (c.uThread - 0.5) * 52 - diversityPenalty(c)
      );
    }

    if (bestIdx === -1 && bucket === "older_engaged") {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded && c.isOlderEngaged,
        (c) => c.baseScore + Math.min(26, (c.ageHours / 24) * 2.2) + (c.uOld - 0.5) * 60 - diversityPenalty(c)
      );
    }

    if (bestIdx === -1 && bucket === "underexposed") {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded && c.isUnderexposed,
        (c) => (c.uUnder * 95) + c.underexposedCommBoost + c.smallerAuthorBoost + (c.isJoinedTopic ? 16 : 0) + (c.isSeen ? -220 : 0) - diversityPenalty(c)
      );
    }

    if (bestIdx === -1 && bucket === "fresh") {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded && c.isFresh,
        (c) => c.baseScore + (c.uDisc - 0.5) * 56 - diversityPenalty(c)
      );
    }

    // Fallback order:
    // 1) Any remaining non-excluded Tier 0 community post
    // 2) Non-excluded Tier 1 cross-section fallback post (personnel / explore)
    // 3) Last-resort Tier 2 / excluded post (only when all alternatives exhausted)
    if (bestIdx === -1) {
      bestIdx = pickFrom(
        (c) => c.commTier === 0 && !c.isExcluded,
        (c) => c.baseScore + (c.uDisc - 0.5) * 60 - diversityPenalty(c)
      );
    }
    if (bestIdx === -1) {
      bestIdx = pickFrom(
        (c) => c.commTier === 1 && !c.isExcluded,
        (c) => c.baseScore + (c.uDisc - 0.5) * 48 - diversityPenalty(c)
      );
    }
    if (bestIdx === -1) {
      bestIdx = pickFrom(
        () => true,
        (c) => c.baseScore + (c.uDisc - 0.5) * 40 - diversityPenalty(c)
      );
    }
    if (bestIdx === -1) break;
    recordChosen(meta[bestIdx], bestIdx, pos);
  }

  return selected.map((m) => m.post);
}

function stripInternalPostFields(posts) {
  if (!Array.isArray(posts)) return posts;
  for (const p of posts) {
    if (p && typeof p === "object") {
      if ("_latest_proc_like_ts" in p) delete p._latest_proc_like_ts;
      if ("_latest_proc_cmt_ts" in p) delete p._latest_proc_cmt_ts;
      if ("_platformLabels" in p) delete p._platformLabels;
      if ("_commTier" in p) delete p._commTier;
      if ("status" in p) delete p.status;
      if ("moderation_status" in p) delete p.moderation_status;
    }
  }
  return posts;
}

export async function getSocialFeedMode(env, user = null, cookieMode = "") {
  await ensureSocialTables(env);
  if (cookieMode === "placeholder" || cookieMode === "external") {
    return cookieMode;
  }
  if (user && user.state) {
    try {
      const st = JSON.parse(user.state || "{}");
      if (st && (st.socialMode === "placeholder" || st.socialMode === "external")) {
        return st.socialMode;
      }
    } catch {}
  }
  const row = await env.DB.prepare("SELECT setting_value FROM social_feed_settings WHERE setting_key='feed_mode'").first();
  const val = row && row.setting_value ? String(row.setting_value).trim().toLowerCase() : "external";
  return val === "placeholder" ? "placeholder" : "external";
}

export async function setSocialFeedMode(env, mode, user = null) {
  await ensureSocialTables(env);
  const cleanMode = mode === "placeholder" ? "placeholder" : "external";
  const now = Date.now();
  if (user && user.id) {
    let st = {};
    try {
      st = JSON.parse(user.state || "{}");
      if (!st || typeof st !== "object" || Array.isArray(st)) st = {};
    } catch {
      st = {};
    }
    st.socialMode = cleanMode;
    await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?")
      .bind(JSON.stringify(st), now, user.id)
      .run();
    if (user.is_admin) {
      await env.DB.prepare(
        "INSERT INTO social_feed_settings(setting_key,setting_value,updated_at) VALUES('feed_mode',?,?) " +
        "ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=excluded.updated_at"
      )
        .bind(cleanMode, now)
        .run();
    }
  }
  return cleanMode;
}

export async function getSocialPlaceholderBackup(env) {
  await ensureSocialTables(env);
  const row = await env.DB.prepare(
    "SELECT backup_key, payload_json, item_counts_json, created_at, updated_at FROM social_placeholder_backup WHERE backup_key=?"
  )
    .bind(SOCIAL_PLACEHOLDER_BACKUP_KEY)
    .first();
  if (!row) {
    return {
      backup_key: SOCIAL_PLACEHOLDER_BACKUP_KEY,
      counts: SOCIAL_PLACEHOLDER_COUNTS,
      locations: SOCIAL_PLACEHOLDERS_BACKUP.locations,
      data: SOCIAL_PLACEHOLDERS_BACKUP,
    };
  }
  let counts = SOCIAL_PLACEHOLDER_COUNTS;
  let data = SOCIAL_PLACEHOLDERS_BACKUP;
  try { counts = JSON.parse(row.item_counts_json); } catch {}
  try { data = JSON.parse(row.payload_json); } catch {}
  return {
    backup_key: row.backup_key,
    counts,
    locations: data.locations || SOCIAL_PLACEHOLDERS_BACKUP.locations,
    created_at: row.created_at,
    updated_at: row.updated_at,
    data,
  };
}

function isOwnerVisibleToViewer(ownerStateJson, { isSelf = false, viewerFollows = false } = {}) {
  if (isSelf) return true;
  if (!ownerStateJson) return true;
  let st = null;
  try {
    st = typeof ownerStateJson === "string" ? JSON.parse(ownerStateJson || "{}") : ownerStateJson;
  } catch {
    st = null;
  }
  if (!st || typeof st !== "object") return true;
  if (st.priv === true) return false;
  if (st.priv && typeof st.priv === "object") {
    const vis = Number(st.priv.vis);
    if (vis === 2) return false;
    if (vis === 1) return Boolean(viewerFollows);
  }
  return true;
}

export function parseFollowTarget(rawKey = "", explicitType = "", explicitId = "") {
  const cleanKey = String(rawKey || "").trim().slice(0, 140);
  let targetType = String(explicitType || "").trim().toLowerCase().slice(0, 32);
  let targetId = String(explicitId || "").trim().slice(0, 120);

  if (!targetType || !targetId) {
    if (cleanKey.startsWith("ep_usr_")) {
      targetType = "user";
      targetId = cleanKey.slice("ep_usr_".length);
    } else if (cleanKey.startsWith("ep_")) {
      targetType = "profile";
      targetId = cleanKey.slice("ep_".length);
    } else if (cleanKey.startsWith("biz_")) {
      targetType = "business";
      targetId = cleanKey.slice("biz_".length);
    } else if (cleanKey.startsWith("u_")) {
      targetType = "user";
      targetId = cleanKey.slice("u_".length);
    } else if (/^b\d+$/.test(cleanKey)) {
      targetType = "legacy_biz";
      targetId = cleanKey;
    } else if (cleanKey) {
      targetType = targetType || "profile";
      targetId = targetId || cleanKey;
    }
  }

  let resolvedKey = cleanKey;
  if (!resolvedKey && targetType && targetId) {
    if (targetType === "user") resolvedKey = "ep_usr_" + targetId;
    else if (targetType === "business") resolvedKey = "biz_" + targetId;
    else if (targetType === "profile") resolvedKey = "ep_" + targetId;
    else resolvedKey = targetId;
  }

  return {
    targetType,
    targetId,
    targetKey: resolvedKey,
  };
}

async function getViewerBlocks(env, viewerId = "") {
  const blockedIds = new Set();
  const blockedKeys = new Set();
  const cleanViewer = String(viewerId || "").trim();
  if (!env || !env.DB || !cleanViewer) return { blockedIds, blockedKeys };

  try {
    const bRes = await env.DB.prepare(
      "SELECT entity_type, entity_id, entity_key FROM blocked_entities WHERE user_id=?"
    )
      .bind(cleanViewer)
      .all();
    for (const r of bRes.results || []) {
      if (r.entity_id) {
        blockedIds.add(String(r.entity_id));
        if (r.entity_type === "user") blockedIds.add("usr_" + String(r.entity_id));
      }
      if (r.entity_key) blockedKeys.add(String(r.entity_key));
    }
  } catch {}

  try {
    const uRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(cleanViewer).first();
    if (uRow && uRow.state) {
      const st = JSON.parse(uRow.state || "{}");
      if (st && st.blocked && typeof st.blocked === "object") {
        for (const [k, v] of Object.entries(st.blocked)) {
          if (v) blockedIds.add(String(k));
        }
      }
      if (st && st.blockedKeys && typeof st.blockedKeys === "object") {
        for (const [k, v] of Object.entries(st.blockedKeys)) {
          if (v) blockedKeys.add(String(k));
        }
      }
    }
  } catch {}

  return { blockedIds, blockedKeys };
}

export async function getUserFollows(env, userId, stateJson = "") {
  await ensureSocialTables(env);
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) {
    return {
      follows: [],
      keys: {},
      followedUserIds: [],
      followedProfileIds: [],
      followedBusinessIds: [],
    };
  }

  const keys = {};
  const userSet = new Set();
  const profileSet = new Set();
  const businessSet = new Set();
  const follows = [];
  const seenTarget = new Set();

  const addEntry = (targetType, targetId, targetKey, createdAt = 0) => {
    if (!targetType || !targetId) return;
    const dedupe = `${targetType}:${targetId}`;
    if (seenTarget.has(dedupe)) return;
    seenTarget.add(dedupe);
    const key = targetKey || (
      targetType === "user"
        ? "ep_usr_" + targetId
        : targetType === "business"
          ? "biz_" + targetId
          : targetType === "profile"
            ? "ep_" + targetId
            : targetId
    );
    keys[key] = true;
    follows.push({ target_type: targetType, target_id: targetId, target_key: key, created_at: Number(createdAt) || 0 });
    if (targetType === "user") userSet.add(targetId);
    else if (targetType === "profile") profileSet.add(targetId);
    else if (targetType === "business") businessSet.add(targetId);
  };

  try {
    const r = await env.DB.prepare(
      "SELECT target_type, target_id, target_key, created_at FROM user_follows WHERE user_id=? ORDER BY created_at DESC"
    )
      .bind(cleanUserId)
      .all();
    for (const row of r.results || []) {
      addEntry(String(row.target_type || ""), String(row.target_id || ""), String(row.target_key || ""), row.created_at);
    }
  } catch {}

  let rawState = stateJson;
  if (!rawState) {
    try {
      const uRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(cleanUserId).first();
      rawState = (uRow && uRow.state) || "";
    } catch {
      rawState = "";
    }
  }
  if (rawState) {
    try {
      const st = typeof rawState === "string" ? JSON.parse(rawState || "{}") : rawState;
      const fl = st && st.follow && typeof st.follow === "object" ? st.follow : null;
      if (fl) {
        for (const [k, v] of Object.entries(fl)) {
          if (!v) continue;
          if (/^b\d+$/.test(k)) continue; // Ignore numbered demo placeholders from state.follow
          const parsed = parseFollowTarget(k);
          if (parsed.targetType && parsed.targetId && parsed.targetType !== "legacy_biz") {
            addEntry(parsed.targetType, parsed.targetId, parsed.targetKey, 0);
          }
        }
      }
    } catch {}
  }

  return {
    follows,
    keys,
    followedUserIds: [...userSet],
    followedProfileIds: [...profileSet],
    followedBusinessIds: [...businessSet],
  };
}

export async function setUserFollow(env, { userId = "", targetType = "", targetId = "", targetKey = "", follow = true } = {}) {
  await ensureSocialTables(env);
  const cleanUserId = String(userId || "").trim();
  const parsed = parseFollowTarget(targetKey, targetType, targetId);
  if (!cleanUserId || !parsed.targetType || !parsed.targetId) {
    return { ok: false, error: "Invalid follow target." };
  }
  const now = Date.now();
  const shouldFollow = Boolean(follow);

  if (shouldFollow) {
    const followId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${cleanUserId}_${parsed.targetType}_${parsed.targetId}_${now}`;
    try {
      await env.DB.prepare(
        "INSERT INTO user_follows(id, user_id, target_type, target_id, target_key, created_at) VALUES(?,?,?,?,?,?) " +
        "ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET target_key=excluded.target_key"
      )
        .bind(followId, cleanUserId, parsed.targetType, parsed.targetId, parsed.targetKey, now)
        .run();
    } catch (err) {
      if (!/no column named id/i.test(String((err && err.message) || ""))) throw err;
      await env.DB.prepare(
        "INSERT INTO user_follows(user_id, target_type, target_id, target_key, created_at) VALUES(?,?,?,?,?) " +
        "ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET target_key=excluded.target_key"
      )
        .bind(cleanUserId, parsed.targetType, parsed.targetId, parsed.targetKey, now)
        .run();
    }
  } else {
    await env.DB.prepare(
      "DELETE FROM user_follows WHERE user_id=? AND ((target_type=? AND target_id=?) OR (target_key<>'' AND target_key=?))"
    )
      .bind(cleanUserId, parsed.targetType, parsed.targetId, parsed.targetKey)
      .run();
  }

  // Keep users.state.follow synchronized with real follow keys
  try {
    const uRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(cleanUserId).first();
    let st = {};
    try { st = JSON.parse((uRow && uRow.state) || "{}"); } catch { st = {}; }
    if (!st || typeof st !== "object" || Array.isArray(st)) st = {};
    if (!st.follow || typeof st.follow !== "object" || Array.isArray(st.follow)) st.follow = {};
    if (shouldFollow) {
      st.follow[parsed.targetKey] = true;
    } else {
      delete st.follow[parsed.targetKey];
    }
    await env.DB.prepare("UPDATE users SET state=?, updated_at=? WHERE id=?").bind(JSON.stringify(st), now, cleanUserId).run();
  } catch {}

  return {
    ok: true,
    following: shouldFollow,
    target_type: parsed.targetType,
    target_id: parsed.targetId,
    target_key: parsed.targetKey,
  };
}

export async function getPublicSocialFeed(env, {
  q = "",
  source = "all",
  section = "all",
  profession = "",
  community = "",
  limit = 20,
  offset = 0,
  viewerId = "",
  viewerKey = "",
  seed = "",
  seen = "",
  excludeIds = "",
  joinedCommunities = "",
  excludeVideos = "",
  recentVideos = "",
} = {}) {
  await ensureSocialTables(env);
  const cleanViewerId = String(viewerId || "").trim();

  const cleanLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const cleanOffset = Math.max(0, Number(offset) || 0);
  const cleanSource = ["all", "bluesky", "rss"].includes(String(source || "").toLowerCase())
    ? String(source).toLowerCase()
    : "all";
  const cleanSection = ["all", "explore", "following", "personnel", "community"].includes(String(section || "").toLowerCase())
    ? String(section).toLowerCase()
    : "all";
  const cleanProfession = String(profession || "").trim();
  const cleanCommunity = String(community || "").trim().toLowerCase();
  const cleanQ = String(q || "").trim().toLowerCase().slice(0, 80);
  const cleanSeed = String(seed || "").trim().slice(0, 64);
  const seenSet = new Set(
    String(seen || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 150)
  );
  const excludeSet = new Set(
    String(Array.isArray(excludeIds) ? excludeIds.join(",") : (excludeIds || ""))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 150)
  );
  const joinedCommSet = new Set(
    String(Array.isArray(joinedCommunities) ? joinedCommunities.join(",") : (joinedCommunities || ""))
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 80)
  );

  const [syncRes, syncStatus, viewerBlocks] = await Promise.all([
    env.DB.prepare(
      "SELECT source_id, source_kind, source_name, status, detail, posts_count, last_sync_at FROM social_sync_state ORDER BY source_kind ASC, source_name ASC"
    ).all(),
    getSocialSyncStatus(env),
    getViewerBlocks(env, cleanViewerId),
  ]);
  const sources = syncRes.results || [];
  let lastSyncAt = 0;
  for (const s of sources) {
    const t = Number(s.last_sync_at) || 0;
    if (t > lastSyncAt) lastSyncAt = t;
  }

  const lastSuccessfulSyncAt = syncStatus.last_successful_sync_at || lastSyncAt;
  const { blockedIds, blockedKeys } = viewerBlocks;

  const isPostBlocked = (row) => {
    if (!row || (!blockedIds.size && !blockedKeys.size)) return false;
    const candidates = [
      row.id,
      row.author_handle,
      row.source_id,
      row.business_id,
      row.user_id,
      row.business_id ? "biz_" + row.business_id : "",
      row.user_id ? "usr_" + row.user_id : "",
      row.user_id ? "ep_usr_" + row.user_id : "",
    ];
    for (const c of candidates) {
      if (!c) continue;
      const sc = String(c);
      if (blockedIds.has(sc) || blockedKeys.has(sc)) return true;
    }
    return false;
  };

  if (cleanSection === "following") {
    if (!cleanViewerId) {
      return {
        authenticated: false,
        followingCount: 0,
        profiles: [],
        items: [],
        userPosts: [],
        videos: [],
        videoRollout: null,
        communities: [],
        total: 0,
        hasMore: false,
        nextOffset: null,
        sources,
        last_sync_at: lastSyncAt,
        last_successful_sync_at: lastSuccessfulSyncAt,
        sync_status: syncStatus,
      };
    }

    let viewerStateJson = "";
    try {
      const vRow = await env.DB.prepare("SELECT state FROM users WHERE id=?").bind(cleanViewerId).first();
      viewerStateJson = (vRow && vRow.state) || "";
    } catch {}

    const followData = await getUserFollows(env, cleanViewerId, viewerStateJson);
    const followedUserIds = followData.followedUserIds.filter((id) => !blockedIds.has(id) && !blockedKeys.has("ep_usr_" + id));
    const followedProfileIds = followData.followedProfileIds.filter((id) => !blockedIds.has(id) && !blockedKeys.has("ep_" + id));
    const followedBusinessIds = followData.followedBusinessIds.filter((id) => !blockedIds.has(id) && !blockedKeys.has("biz_" + id));
    const followingCount = followedUserIds.length + followedProfileIds.length + followedBusinessIds.length;

    if (followingCount === 0) {
      return {
        authenticated: true,
        followingCount: 0,
        profiles: [],
        items: [],
        userPosts: [],
        videos: [],
        videoRollout: null,
        communities: [],
        total: 0,
        hasMore: false,
        nextOffset: null,
        sources,
        last_sync_at: lastSyncAt,
        last_successful_sync_at: lastSuccessfulSyncAt,
        sync_status: syncStatus,
      };
    }

    const followedUserSet = new Set(followedUserIds);
    const followedBizSet = new Set(followedBusinessIds);

    // 1. Genuine Procinity business_posts from followed accounts or followed registered businesses
    let allUserPosts = [];
    if (followedUserIds.length || followedBusinessIds.length) {
      try {
        const matchParts = [];
        const bpBinds = [];
        if (followedBusinessIds.length) {
          matchParts.push(`bp.business_id IN (${followedBusinessIds.map(() => "?").join(",")})`);
          bpBinds.push(...followedBusinessIds);
        }
        if (followedUserIds.length) {
          matchParts.push(`bp.user_id IN (${followedUserIds.map(() => "?").join(",")})`);
          bpBinds.push(...followedUserIds);
        }
        const bpWhere = ["(" + matchParts.join(" OR ") + ")", "COALESCE(bp.moderation_status,'active')='active'", "COALESCE(ums.is_banned,0)=0"];
        if (cleanQ) {
          const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
          bpWhere.push("(LOWER(bp.content) LIKE ? ESCAPE '!' OR LOWER(b.name) LIKE ? ESCAPE '!' OR LOWER(b.category) LIKE ? ESCAPE '!' OR LOWER(b.location) LIKE ? ESCAPE '!')");
          bpBinds.push(pat, pat, pat, pat);
        }
        const bpSql =
          "SELECT bp.id, bp.business_id, bp.user_id, bp.content, bp.image, bp.created_at, " +
          "b.name AS business_name, b.category AS business_category, b.location AS business_location, b.logo AS business_logo, " +
          "u.state AS owner_state " +
          "FROM business_posts bp INNER JOIN businesses b ON b.id=bp.business_id " +
          "LEFT JOIN users u ON u.id=bp.user_id " +
          "LEFT JOIN user_moderation_status ums ON ums.user_id=bp.user_id " +
          "WHERE " + bpWhere.join(" AND ") + " ORDER BY bp.created_at DESC LIMIT 40";
        const bpRes = await env.DB.prepare(bpSql).bind(...bpBinds).all();
        for (const row of bpRes.results || []) {
          if (isPostBlocked(row)) continue;
          const viewerFollowsOwner = followedUserSet.has(String(row.user_id || "")) || followedBizSet.has(String(row.business_id || ""));
          if (!isOwnerVisibleToViewer(row.owner_state, { isSelf: row.user_id === cleanViewerId, viewerFollows: viewerFollowsOwner })) {
            continue;
          }
          allUserPosts.push({
            id: row.id,
            kind: "procinity_business_post",
            business_id: row.business_id,
            user_id: row.user_id,
            business_name: row.business_name,
            business_category: row.business_category,
            business_location: row.business_location,
            business_logo: row.business_logo,
            content: row.content,
            image: row.image,
            created_at: row.created_at,
          });
        }
      } catch {
        allUserPosts = [];
      }
    }

    // 2. External posts from followed Personnel profiles (matched by handle / actor / source_id)
    let followedExtPosts = [];
    if (followedProfileIds.length) {
      try {
        const handleSet = new Set();
        const sourceIdSet = new Set();
        for (let i = 0; i < followedProfileIds.length; i += 40) {
          const chunk = followedProfileIds.slice(i, i + 40);
          const ph = chunk.map(() => "?").join(",");
          const pRes = await env.DB.prepare(
            `SELECT id, source_id, actor, handle FROM external_social_profiles WHERE id IN (${ph})`
          )
            .bind(...chunk)
            .all();
          for (const p of pRes.results || []) {
            if (p.source_id) sourceIdSet.add(String(p.source_id));
            if (p.handle) handleSet.add(String(p.handle).trim().toLowerCase().replace(/^@/, ""));
            if (p.actor) handleSet.add(String(p.actor).trim().toLowerCase().replace(/^@/, ""));
          }
        }
        // Fallback: if followedProfileIds contains prof_<source_id> style keys
        for (const pid of followedProfileIds) {
          if (pid.startsWith("prof_")) {
            sourceIdSet.add("bsky_prof_" + pid.slice(5));
          } else if (pid) {
            sourceIdSet.add(pid);
          }
        }

        const sourceIds = [...sourceIdSet].filter(Boolean);
        const handles = [...handleSet].filter(Boolean);
        if (sourceIds.length || handles.length) {
          const matchClauses = [];
          const pBinds = [];
          if (sourceIds.length) {
            matchClauses.push(`source_id IN (${sourceIds.map(() => "?").join(",")})`);
            pBinds.push(...sourceIds);
          }
          if (handles.length) {
            matchClauses.push(`LOWER(author_handle) IN (${handles.map(() => "?").join(",")})`);
            pBinds.push(...handles);
          }
          const eWhere = [ELIGIBLE_POST_MODERATION_SQL, "feed_section<>'community_detail'", "(" + matchClauses.join(" OR ") + ")"];
          if (cleanQ) {
            const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
            eWhere.push("(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(content) LIKE ? ESCAPE '!' OR LOWER(author_name) LIKE ? ESCAPE '!' OR LOWER(author_handle) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(topic) LIKE ? ESCAPE '!')");
            pBinds.push(pat, pat, pat, pat, pat, pat);
          }
          const eSql =
            "SELECT id, source_kind, source_id, source_name, author_name, author_handle, author_avatar, author_url, " +
            "title, content, original_url, image_url, external_link_url, external_link_title, published_at, published_ts, topic, feed_section, extra_json, " +
            "orig_likes, orig_comments, orig_reposts " +
            "FROM external_social_posts WHERE " + eWhere.join(" AND ") + " ORDER BY published_ts DESC LIMIT ?";
          const extRes = await env.DB.prepare(eSql).bind(...pBinds, MAX_FEED_CANDIDATE_POOL).all();
          followedExtPosts = (extRes.results || []).filter((r) => !isPostBlocked(r)).map((r) => {
            let extra = {};
            try { extra = JSON.parse(r.extra_json || "{}"); } catch {}
            const origLikes = r.orig_likes != null ? Number(r.orig_likes) : (typeof extra.orig_likes === "number" ? extra.orig_likes : null);
            const origComments = r.orig_comments != null ? Number(r.orig_comments) : (typeof extra.orig_comments === "number" ? extra.orig_comments : null);
            const origReposts = r.orig_reposts != null ? Number(r.orig_reposts) : (typeof extra.orig_reposts === "number" ? extra.orig_reposts : null);
            return {
              ...r,
              role: extra.role || "",
              profession: extra.profession || "",
              community_id: extra.community_id || "",
              community_name: extra.community_name || "",
              community_emoji: "",
              community_desc: extra.community_desc || "",
              community_members: extra.community_members || "",
              orig_likes: origLikes,
              orig_comments: origComments,
              orig_reposts: origReposts,
            };
          });
          await attachProcinityLikes(env, followedExtPosts, cleanViewerId);
        }
      } catch {
        followedExtPosts = [];
      }
    }

    const folVidRes = await getSocialVideosFeed(env, {
      q: cleanQ,
      section: "following",
      limit: cleanLimit,
      offset: cleanOffset,
      viewerId: cleanViewerId,
      followedUserIds,
      followedBusinessIds,
      blockedIds,
      blockedKeys,
    }).catch(() => ({ videos: [], rollout: null }));
    const pageFolVideos = Array.isArray(folVidRes.videos) ? folVidRes.videos : [];

    const totalExternal = followedExtPosts.length;
    const pageItems = stripInternalPostFields(followedExtPosts.slice(cleanOffset, cleanOffset + cleanLimit));
    const hasMore = cleanOffset + pageItems.length < totalExternal || !!folVidRes.hasMore;
    const pageUserPosts = cleanOffset === 0 ? allUserPosts : [];

    return {
      authenticated: true,
      followingCount,
      profiles: [],
      items: pageItems,
      userPosts: pageUserPosts,
      videos: pageFolVideos,
      videoRollout: folVidRes.rollout || null,
      communities: [],
      total: totalExternal + allUserPosts.length + Number(folVidRes.total || pageFolVideos.length),
      hasMore,
      nextOffset: hasMore ? cleanOffset + Math.max(pageItems.length, pageFolVideos.length) : null,
      sources,
      last_sync_at: lastSyncAt,
      last_successful_sync_at: lastSuccessfulSyncAt,
      sync_status: syncStatus,
    };
  }

  if (cleanSection === "personnel") {
    let viewerFollowUserSet = new Set();
    if (cleanViewerId) {
      try {
        const followData = await getUserFollows(env, cleanViewerId);
        viewerFollowUserSet = new Set(followData.followedUserIds);
      } catch {}
    }

    let profRows = [];
    try {
      const existing = await env.DB.prepare(
        "SELECT id, source_id, actor, did, name, handle, avatar, profession, role, location, profile_url FROM external_social_profiles WHERE status='active' ORDER BY rowid ASC"
      ).all();
      profRows = existing.results || [];
    } catch {
      profRows = [];
    }

    // Include eligible genuine registered Procinity users (excluding automated test accounts, private accounts, blocked/moderated users, and self)
    let regUsers = [];
    try {
      const uRes = await env.DB.prepare(
        "SELECT u.id, u.name, u.handle, u.headline, u.bio, u.location, u.avatar, u.state " +
        "FROM users u LEFT JOIN user_moderation_status ums ON ums.user_id=u.id " +
        "WHERE TRIM(COALESCE(u.name,'')) <> '' AND LOWER(COALESCE(u.email,'')) NOT LIKE '%@example.com' " +
        "AND COALESCE(ums.is_banned,0)=0 AND u.id <> ? ORDER BY u.created_at DESC LIMIT 200"
      )
        .bind(cleanViewerId || "")
        .all();
      for (const u of uRes.results || []) {
        const uid = String(u.id);
        if (blockedIds.has(uid) || blockedIds.has("usr_" + uid) || blockedKeys.has("ep_usr_" + uid)) continue;
        if (!isOwnerVisibleToViewer(u.state, { isSelf: false, viewerFollows: viewerFollowUserSet.has(uid) })) continue;
        const headline = cleanPlainText(u.headline || "", 90);
        const bioSummary = summarizeProfileRole(u.bio || "", "");
        const roleText = headline || bioSummary || "Procinity Member";
        const rawCombined = `${u.name || ""}\n${u.headline || ""}\n${u.bio || ""}\n${u.location || ""}`;
        if (deterministicTextCheck(rawCombined).blocked) continue;
        const urlChk = await normalizeAndInspectUrls([rawCombined], { resolveRedirects: false });
        if (urlChk.blocked) continue;
        const prof = inferProfessionFromText(`${headline} ${u.bio || ""}`);
        regUsers.push({
          id: "usr_" + uid,
          source_id: "procinity_user_" + uid,
          actor: u.handle || "",
          did: "",
          name: cleanPlainText(u.name || "", 100),
          handle: cleanPlainText(u.handle || "", 80),
          avatar: typeof u.avatar === "string" && (u.avatar.startsWith("/api/images/") || safeHttpsUrl(u.avatar)) ? u.avatar : "",
          profession: prof,
          role: roleText,
          location: cleanPlainText(u.location || "", 80),
          profile_url: "",
          is_procinity_user: true,
        });
      }
    } catch {
      regUsers = [];
    }

    const dedupedPool = [];
    const seenKeys = new Set();
    for (const p of regUsers.concat(profRows)) {
      if (!p || !p.id || !p.name) continue;
      if (blockedIds.has(String(p.id)) || blockedKeys.has("ep_" + String(p.id))) continue;
      const key = p.handle ? "h:" + String(p.handle).toLowerCase() : "id:" + String(p.id).toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      dedupedPool.push(p);
    }

    const filteredProfiles = dedupedPool.filter((p) => {
      if (cleanProfession && cleanProfession !== "Main" && cleanProfession !== "All") {
        if (String(p.profession || "").toLowerCase() !== cleanProfession.toLowerCase()) return false;
      }
      if (cleanQ) {
        const hay = `${p.name || ""} ${p.handle || ""} ${p.role || ""} ${p.profession || ""} ${p.location || ""}`.toLowerCase();
        if (!hay.includes(cleanQ)) return false;
      }
      return true;
    });

    const activeSeed = String(seed || "").trim().slice(0, 64) || (Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8));
    const rotated = filteredProfiles
      .map((p) => ({
        p,
        k: hashString(`${activeSeed}:${p.id}`),
      }))
      .sort((a, b) => a.k.localeCompare(b.k) || String(a.p.id).localeCompare(String(b.p.id)))
      .map((x) => x.p);

    const persLimit = Math.max(1, Math.min(50, Number(limit) || 15));
    const pageProfiles = rotated.slice(cleanOffset, cleanOffset + persLimit);
    const hasMorePers = cleanOffset + pageProfiles.length < rotated.length;

    return {
      profiles: pageProfiles,
      items: [],
      userPosts: [],
      communities: [],
      total: rotated.length,
      hasMore: hasMorePers,
      nextOffset: hasMorePers ? cleanOffset + pageProfiles.length : null,
      seed: activeSeed,
      sources,
      last_sync_at: lastSyncAt,
      last_successful_sync_at: lastSuccessfulSyncAt,
      sync_status: syncStatus,
    };
  }

  if (cleanSection === "community") {
    const selectCommSql =
      "SELECT id, source_id, feed_uri, name, emoji, avatar, topic, description AS desc, like_count, " +
      "members_count, active_week, members_label, source_platform, is_uganda, community_url " +
      "FROM external_social_communities WHERE status='active' ORDER BY rowid ASC";

    const cWhere = [ELIGIBLE_POST_MODERATION_SQL, "feed_section='community'"];
    const cBinds = [];
    if (cleanQ) {
      const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
      cWhere.push(
        "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(content) LIKE ? ESCAPE '!' OR LOWER(author_name) LIKE ? ESCAPE '!' OR LOWER(author_handle) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(topic) LIKE ? ESCAPE '!' OR LOWER(extra_json) LIKE ? ESCAPE '!')"
      );
      cBinds.push(pat, pat, pat, pat, pat, pat, pat);
    }

    const cSelectCols =
      "id, source_kind, source_id, source_name, author_name, author_handle, author_avatar, author_url, " +
      "title, content, original_url, image_url, external_link_url, external_link_title, published_at, published_ts, topic, feed_section, extra_json, " +
      "orig_likes, orig_comments, orig_reposts, status, moderation_status";
    const cWhereSql = cWhere.join(" AND ");
    // Pull 3 independent community slices: recent, discussion/engaged, and older archive discussions
    // so older valuable community threads and smaller communities always remain eligible.
    const cSql =
      `SELECT * FROM (SELECT ${cSelectCols} FROM external_social_posts WHERE ${cWhereSql} ORDER BY published_ts DESC LIMIT ?) ` +
      `UNION ALL ` +
      `SELECT * FROM (SELECT ${cSelectCols} FROM external_social_posts WHERE ${cWhereSql} ORDER BY (COALESCE(orig_comments,0)*5.2 + COALESCE(orig_likes,0) + COALESCE(orig_reposts,0)*1.1) DESC, published_ts DESC LIMIT ?) ` +
      `UNION ALL ` +
      `SELECT * FROM (SELECT ${cSelectCols} FROM external_social_posts WHERE ${cWhereSql} ORDER BY (CASE WHEN COALESCE(orig_comments,0)>0 THEN 1 ELSE 0 END) DESC, published_ts ASC LIMIT ?)`;

    const [commQueryRes, cRes] = await Promise.all([
      env.DB.prepare(selectCommSql).all().catch(() => ({ results: [] })),
      env.DB.prepare(cSql).bind(
        ...cBinds, FEED_RECENCY_POOL_LIMIT,
        ...cBinds, FEED_POPULAR_POOL_LIMIT,
        ...cBinds, FEED_ARCHIVE_POOL_LIMIT
      ).all(),
    ]);
    const commRows = (commQueryRes && commQueryRes.results) || [];
    const filteredComms = commRows.filter((c) => {
      if (cleanCommunity && cleanCommunity !== "all" && String(c.id || "").toLowerCase() !== cleanCommunity) return false;
      if (cleanQ) {
        const hay = `${c.name || ""} ${c.desc || ""} ${c.topic || ""} ${c.source_platform || ""}`.toLowerCase();
        if (!hay.includes(cleanQ)) return false;
      }
      return true;
    });

    // Resolve topics for any joined communities so related community discussions get relevance boosts
    const joinedTopics = new Set();
    if (joinedCommSet.size) {
      for (const c of commRows) {
        const cid = String(c && c.id || "").trim().toLowerCase();
        if (cid && joinedCommSet.has(cid) && c.topic) {
          joinedTopics.add(String(c.topic).trim().toLowerCase());
        }
      }
    }

    const mapCommRow = (r, tier = 0) => {
      let extra = {};
      try { extra = JSON.parse(r.extra_json || "{}"); } catch {}
      const origLikes = r.orig_likes != null ? Number(r.orig_likes) : (typeof extra.orig_likes === "number" ? extra.orig_likes : null);
      const origComments = r.orig_comments != null ? Number(r.orig_comments) : (typeof extra.orig_comments === "number" ? extra.orig_comments : null);
      const origReposts = r.orig_reposts != null ? Number(r.orig_reposts) : (typeof extra.orig_reposts === "number" ? extra.orig_reposts : null);
      return {
        ...r,
        role: extra.role || "",
        profession: extra.profession || "",
        community_id: extra.community_id || "",
        community_name: extra.community_name || (r.feed_section === "community" ? r.source_name : ""),
        community_emoji: "",
        community_desc: extra.community_desc || "",
        orig_likes: origLikes,
        orig_comments: origComments,
        orig_reposts: origReposts,
        _commTier: tier,
      };
    };

    const seenCommRowIds = new Set();
    let primaryCommPosts = [];
    let excludedCommPosts = [];
    for (const r of cRes.results || []) {
      if (!r || !r.id || seenCommRowIds.has(r.id)) continue;
      seenCommRowIds.add(r.id);
      if (isPostBlocked(r)) continue;
      const mapped = mapCommRow(r, 0);
      if (cleanCommunity && cleanCommunity !== "all" && String(mapped.community_id || "").toLowerCase() !== cleanCommunity) {
        continue;
      }
      if (excludeSet.size && excludeSet.has(String(mapped.id))) {
        mapped._commTier = 2;
        excludedCommPosts.push(mapped);
      } else {
        primaryCommPosts.push(mapped);
      }
    }

    // Fallback handling: only pull non-community sources when community-specific content
    // is insufficient to satisfy the requested page/depth, always excluding Explore IDs first.
    let fallbackUsed = false;
    let fallbackPosts = [];
    const targetDepth = Math.max(cleanOffset + cleanLimit, cleanLimit * 2);
    const shouldTryFallback = !(cleanCommunity && cleanCommunity !== "all") && primaryCommPosts.length < targetDepth;
    if (shouldTryFallback) {
      try {
        const fWhere = [ELIGIBLE_POST_MODERATION_SQL, "feed_section IN ('personnel','explore')"];
        const fBinds = [];
        if (cleanQ) {
          const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
          fWhere.push(
            "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(content) LIKE ? ESCAPE '!' OR LOWER(author_name) LIKE ? ESCAPE '!' OR LOWER(author_handle) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(topic) LIKE ? ESCAPE '!')"
          );
          fBinds.push(pat, pat, pat, pat, pat, pat);
        }
        const fSql =
          `SELECT ${cSelectCols} FROM external_social_posts WHERE ${fWhere.join(" AND ")} ` +
          `ORDER BY (CASE WHEN feed_section='personnel' THEN 1 ELSE 0 END) DESC, ` +
          `(COALESCE(orig_comments,0)*4 + COALESCE(orig_likes,0)) DESC, published_ts DESC LIMIT ?`;
        const fRes = await env.DB.prepare(fSql).bind(...fBinds, Math.min(200, Math.max(60, targetDepth * 2))).all();
        for (const r of fRes.results || []) {
          if (!r || !r.id || seenCommRowIds.has(r.id)) continue;
          if (isPostBlocked(r)) continue;
          if (excludeSet.size && excludeSet.has(String(r.id))) continue;
          seenCommRowIds.add(r.id);
          fallbackPosts.push(mapCommRow(r, 1));
        }
        if (fallbackPosts.length) fallbackUsed = true;
      } catch {
        fallbackPosts = [];
      }
    }

    // Only re-introduce Explore-excluded community posts as a last resort if non-excluded content is insufficient.
    let commPosts = primaryCommPosts.concat(fallbackPosts);
    if (commPosts.length < cleanOffset + cleanLimit && excludedCommPosts.length) {
      commPosts = commPosts.concat(excludedCommPosts);
      fallbackUsed = true;
    }

    // Resolve viewer follows once for mild community personalization
    const followedKeys = new Set();
    if (cleanViewerId) {
      try {
        const fData = await getUserFollows(env, cleanViewerId);
        if (fData.followedProfileIds.length) {
          for (let i = 0; i < fData.followedProfileIds.length; i += 40) {
            const chunk = fData.followedProfileIds.slice(i, i + 40);
            const ph = chunk.map(() => "?").join(",");
            const pRes = await env.DB.prepare(
              `SELECT source_id, actor, handle FROM external_social_profiles WHERE id IN (${ph})`
            ).bind(...chunk).all();
            for (const p of pRes.results || []) {
              if (p.source_id) followedKeys.add(String(p.source_id).trim().toLowerCase());
              if (p.handle) followedKeys.add(String(p.handle).trim().toLowerCase().replace(/^@/, ""));
              if (p.actor) followedKeys.add(String(p.actor).trim().toLowerCase().replace(/^@/, ""));
            }
          }
        }
      } catch {}
    }

    await attachProcinityLikes(env, commPosts, cleanViewerId, { includeViewerLiked: false });
    const totalCommPosts = commPosts.reduce((n, p) => n + (isPostEligibleForDistribution(p) ? 1 : 0), 0);
    const rankedComm = rankCommunityFeedPosts(commPosts, {
      seed: cleanSeed,
      seenIds: seenSet,
      excludeIds: excludeSet.size ? excludeSet : null,
      joinedCommunities: joinedCommSet.size ? joinedCommSet : null,
      joinedTopics: joinedTopics.size ? joinedTopics : null,
      followedKeys: followedKeys.size ? followedKeys : null,
      pageSize: cleanLimit,
      maxItems: cleanOffset + cleanLimit,
    });
    const pageCommPosts = rankedComm.slice(cleanOffset, cleanOffset + cleanLimit);
    if (cleanViewerId && pageCommPosts.length) {
      await attachViewerLikedOnly(env, pageCommPosts, cleanViewerId);
    }
    stripInternalPostFields(pageCommPosts);
    const hasMoreComm = cleanOffset + pageCommPosts.length < totalCommPosts;

    return {
      communities: filteredComms,
      profiles: [],
      items: pageCommPosts,
      userPosts: [],
      total: totalCommPosts,
      hasMore: hasMoreComm,
      nextOffset: hasMoreComm ? cleanOffset + pageCommPosts.length : null,
      seed: cleanSeed,
      feed_pool: "community",
      fallback_used: fallbackUsed,
      sources,
      last_sync_at: lastSyncAt,
      last_successful_sync_at: lastSuccessfulSyncAt,
      sync_status: syncStatus,
    };
  }

  // Explore subtab primary pool: general discovery (editorial/publishers/professional accounts).
  // Kept separate from feed_section='community' so Communities -> For You delivers its own unique feed.
  // Legacy section='all' preserves the full combined pool (excluding community_detail).
  // Sparse DBs or narrow search queries gracefully fall back to community posts only when primary pool is small.
  const isolateExplorePool = cleanSection === "explore";
  const where = [
    ELIGIBLE_POST_MODERATION_SQL,
    isolateExplorePool ? "feed_section IN ('explore','personnel')" : "feed_section<>'community_detail'",
  ];
  const binds = [];
  if (cleanSource !== "all") {
    where.push("source_kind=?");
    binds.push(cleanSource);
  }
  if (cleanQ) {
    const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
    where.push(
      "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(content) LIKE ? ESCAPE '!' OR LOWER(author_name) LIKE ? ESCAPE '!' OR LOWER(author_handle) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(topic) LIKE ? ESCAPE '!')"
    );
    binds.push(pat, pat, pat, pat, pat, pat);
  }

  const selectCols =
    "id, source_kind, source_id, source_name, author_name, author_handle, author_avatar, author_url, " +
    "title, content, original_url, image_url, external_link_url, external_link_title, published_at, published_ts, topic, feed_section, extra_json, " +
    "orig_likes, orig_comments, orig_reposts, status, moderation_status";
  const whereSql = where.join(" AND ");
  const sql =
    `SELECT * FROM (SELECT ${selectCols} FROM external_social_posts WHERE ${whereSql} ORDER BY published_ts DESC LIMIT ?) ` +
    `UNION ALL ` +
    `SELECT * FROM (SELECT ${selectCols} FROM external_social_posts WHERE ${whereSql} ORDER BY (COALESCE(orig_likes,0) + COALESCE(orig_comments,0)*2.8 + COALESCE(orig_reposts,0)*1.4) DESC, published_ts DESC LIMIT ?)`;
  const extRes = await env.DB.prepare(sql)
    .bind(...binds, FEED_RECENCY_POOL_LIMIT, ...binds, FEED_POPULAR_POOL_LIMIT)
    .all();
  let combinedExploreRows = extRes.results || [];
  if (isolateExplorePool) {
    const primaryIdSet = new Set();
    for (const r of combinedExploreRows) {
      if (r && r.id) primaryIdSet.add(r.id);
    }
    const minExplorePrimary = Math.max(cleanLimit * 2, 30);
    if (primaryIdSet.size < minExplorePrimary) {
      try {
        const fbWhere = [ELIGIBLE_POST_MODERATION_SQL, "feed_section='community'"];
        const fbBinds = [];
        if (cleanSource !== "all") {
          fbWhere.push("source_kind=?");
          fbBinds.push(cleanSource);
        }
        if (cleanQ) {
          const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
          fbWhere.push(
            "(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(content) LIKE ? ESCAPE '!' OR LOWER(author_name) LIKE ? ESCAPE '!' OR LOWER(author_handle) LIKE ? ESCAPE '!' OR LOWER(source_name) LIKE ? ESCAPE '!' OR LOWER(topic) LIKE ? ESCAPE '!')"
          );
          fbBinds.push(pat, pat, pat, pat, pat, pat);
        }
        const fbSql =
          `SELECT ${selectCols} FROM external_social_posts WHERE ${fbWhere.join(" AND ")} ` +
          `ORDER BY published_ts DESC LIMIT ?`;
        const fbRes = await env.DB.prepare(fbSql).bind(...fbBinds, Math.max(40, minExplorePrimary)).all();
        if (fbRes.results && fbRes.results.length) {
          combinedExploreRows = combinedExploreRows.concat(fbRes.results);
        }
      } catch {}
    }
  }
  const seenExtRowIds = new Set();
  const rawExternal = [];
  for (const r of combinedExploreRows) {
    if (!r || !r.id || seenExtRowIds.has(r.id)) continue;
    seenExtRowIds.add(r.id);
    if (isPostBlocked(r)) continue;
    let extra = {};
    try { extra = JSON.parse(r.extra_json || "{}"); } catch {}
    const origLikes = r.orig_likes != null ? Number(r.orig_likes) : (typeof extra.orig_likes === "number" ? extra.orig_likes : null);
    const origComments = r.orig_comments != null ? Number(r.orig_comments) : (typeof extra.orig_comments === "number" ? extra.orig_comments : null);
    const origReposts = r.orig_reposts != null ? Number(r.orig_reposts) : (typeof extra.orig_reposts === "number" ? extra.orig_reposts : null);
    const origViews = r.orig_views != null ? Number(r.orig_views) : (typeof extra.orig_views === "number" ? extra.orig_views : null);
    rawExternal.push({
      ...r,
      role: extra.role || "",
      profession: extra.profession || "",
      community_id: extra.community_id || "",
      community_name: extra.community_name || "",
      community_emoji: "",
      community_desc: extra.community_desc || "",
      community_members: extra.community_members || "",
      orig_likes: origLikes,
      orig_comments: origComments,
      orig_reposts: origReposts,
      orig_views: origViews,
    });
  }

  // Resolve viewer follows once so Explore can mildly personalize followed accounts and reuse for business_posts privacy
  let viewerFollowUsers = new Set();
  let viewerFollowBizs = new Set();
  const followedKeys = new Set();
  if (cleanViewerId) {
    try {
      const fData = await getUserFollows(env, cleanViewerId);
      viewerFollowUsers = new Set(fData.followedUserIds);
      viewerFollowBizs = new Set(fData.followedBusinessIds);
      if (fData.followedProfileIds.length) {
        for (let i = 0; i < fData.followedProfileIds.length; i += 40) {
          const chunk = fData.followedProfileIds.slice(i, i + 40);
          const ph = chunk.map(() => "?").join(",");
          const pRes = await env.DB.prepare(
            `SELECT source_id, actor, handle FROM external_social_profiles WHERE id IN (${ph})`
          )
            .bind(...chunk)
            .all();
          for (const p of pRes.results || []) {
            if (p.source_id) followedKeys.add(String(p.source_id).trim().toLowerCase());
            if (p.handle) {
              const h = String(p.handle).trim().toLowerCase().replace(/^@/, "");
              if (h) followedKeys.add(h);
            }
            if (p.actor) {
              const a = String(p.actor).trim().toLowerCase().replace(/^@/, "");
              if (a) followedKeys.add(a);
            }
          }
        }
        for (const pid of fData.followedProfileIds) {
          if (pid.startsWith("prof_")) followedKeys.add(("bsky_prof_" + pid.slice(5)).toLowerCase());
          else if (pid) followedKeys.add(String(pid).toLowerCase());
        }
      }
    } catch {}
  }

  await attachProcinityLikes(env, rawExternal, cleanViewerId, { includeViewerLiked: false });
  const totalExternal = rawExternal.reduce((n, p) => n + (isPostEligibleForDistribution(p) ? 1 : 0), 0);
  const rankedExternal = rankSocialFeedPosts(rawExternal, {
    seed: cleanSeed,
    seenIds: seenSet,
    followedKeys: followedKeys.size ? followedKeys : null,
    pageSize: cleanLimit,
    maxItems: cleanOffset + cleanLimit,
  });
  const pageItems = rankedExternal.slice(cleanOffset, cleanOffset + cleanLimit);
  if (cleanViewerId && pageItems.length) {
    await attachViewerLikedOnly(env, pageItems, cleanViewerId);
  }
  stripInternalPostFields(pageItems);
  const hasMore = cleanOffset + pageItems.length < totalExternal;
  const formattedItems = pageItems;

  // Also include real registered Procinity business posts (respecting privacy and blocks)
  let userPosts = [];
  if (cleanOffset === 0 && (cleanSource === "all" || cleanSource === "bluesky")) {
    try {
      const bpWhere = ["COALESCE(bp.moderation_status,'active')='active'", "COALESCE(ums.is_banned,0)=0"];
      const bpBinds = [];
      if (cleanQ) {
        const pat = "%" + cleanQ.replace(/[!%_]/g, "!$&") + "%";
        bpWhere.push("(LOWER(bp.content) LIKE ? ESCAPE '!' OR LOWER(b.name) LIKE ? ESCAPE '!' OR LOWER(b.category) LIKE ? ESCAPE '!' OR LOWER(b.location) LIKE ? ESCAPE '!')");
        bpBinds.push(pat, pat, pat, pat);
      }
      const bpSql =
        "SELECT bp.id, bp.business_id, bp.user_id, bp.content, bp.image, bp.created_at, " +
        "b.name AS business_name, b.category AS business_category, b.location AS business_location, b.logo AS business_logo, " +
        "u.state AS owner_state " +
        "FROM business_posts bp INNER JOIN businesses b ON b.id=bp.business_id " +
        "LEFT JOIN users u ON u.id=bp.user_id " +
        "LEFT JOIN user_moderation_status ums ON ums.user_id=bp.user_id " +
        "WHERE " + bpWhere.join(" AND ") + " " +
        "ORDER BY bp.created_at DESC LIMIT 20";
      const bpRes = await env.DB.prepare(bpSql).bind(...bpBinds).all();
      for (const row of bpRes.results || []) {
        if (isPostBlocked(row)) continue;
        const viewerFollowsOwner = viewerFollowUsers.has(String(row.user_id || "")) || viewerFollowBizs.has(String(row.business_id || ""));
        if (!isOwnerVisibleToViewer(row.owner_state, { isSelf: !!cleanViewerId && row.user_id === cleanViewerId, viewerFollows: viewerFollowsOwner })) {
          continue;
        }
        userPosts.push({
          id: row.id,
          kind: "procinity_business_post",
          business_id: row.business_id,
          user_id: row.user_id,
          business_name: row.business_name,
          business_category: row.business_category,
          business_location: row.business_location,
          business_logo: row.business_logo,
          content: row.content,
          image: row.image,
          created_at: row.created_at,
        });
      }
    } catch {
      userPosts = [];
    }
  }

  return {
    items: formattedItems,
    userPosts,
    profiles: [],
    communities: [],
    total: totalExternal,
    hasMore,
    nextOffset: hasMore ? cleanOffset + pageItems.length : null,
    seed: cleanSeed,
    sources,
    last_sync_at: lastSyncAt,
    last_successful_sync_at: lastSuccessfulSyncAt,
    sync_status: syncStatus,
  };
}

const POST_UPSERT_SQL =
  "INSERT INTO external_social_posts(" +
    "id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,author_avatar,author_url," +
    "title,content,original_url,image_url,external_link_url,external_link_title,published_at,published_ts,topic,feed_section,extra_json,orig_likes,orig_comments,orig_reposts,status,moderation_status,moderation_version,moderation_reason,content_hash,fetched_at,updated_at" +
  ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
  "ON CONFLICT(dedupe_key) DO UPDATE SET " +
    "source_name=excluded.source_name," +
    "author_name=CASE WHEN excluded.author_name<>'' THEN excluded.author_name ELSE external_social_posts.author_name END," +
    "author_handle=CASE WHEN excluded.author_handle<>'' THEN excluded.author_handle ELSE external_social_posts.author_handle END," +
    "author_avatar=CASE WHEN excluded.author_avatar<>'' THEN excluded.author_avatar ELSE external_social_posts.author_avatar END," +
    "author_url=CASE WHEN excluded.author_url<>'' THEN excluded.author_url ELSE external_social_posts.author_url END," +
    "title=CASE WHEN excluded.title<>'' THEN excluded.title ELSE external_social_posts.title END," +
    "content=CASE WHEN excluded.content<>'' THEN excluded.content ELSE external_social_posts.content END," +
    "image_url=CASE WHEN excluded.image_url<>'' THEN excluded.image_url ELSE external_social_posts.image_url END," +
    "external_link_url=CASE WHEN excluded.external_link_url<>'' THEN excluded.external_link_url ELSE external_social_posts.external_link_url END," +
    "external_link_title=CASE WHEN excluded.external_link_title<>'' THEN excluded.external_link_title ELSE external_social_posts.external_link_title END," +
    "published_at=excluded.published_at," +
    "published_ts=excluded.published_ts," +
    "feed_section=CASE WHEN external_social_posts.feed_section IN ('explore','community','personnel') THEN external_social_posts.feed_section ELSE excluded.feed_section END," +
    "extra_json=excluded.extra_json," +
    "orig_likes=excluded.orig_likes," +
    "orig_comments=excluded.orig_comments," +
    "orig_reposts=excluded.orig_reposts," +
    "status=CASE WHEN external_social_posts.status='moderation_blocked' THEN 'moderation_blocked' ELSE excluded.status END," +
    "moderation_status=CASE WHEN external_social_posts.status='moderation_blocked' THEN external_social_posts.moderation_status ELSE excluded.moderation_status END," +
    "moderation_version=excluded.moderation_version," +
    "moderation_reason=CASE WHEN external_social_posts.status='moderation_blocked' THEN external_social_posts.moderation_reason ELSE excluded.moderation_reason END," +
    "content_hash=excluded.content_hash," +
    "updated_at=excluded.updated_at";

async function persistCommunityDetailPosts(env, posts) {
  if (!env || !env.DB || !Array.isArray(posts) || !posts.length) return;
  const now = Date.now();
  const checkImages = hasAiClassifierConfigured(env);
  const stmts = [];
  for (const p of posts) {
    const mod = await moderateExternalSocialItem(env, p, {
      targetType: "external_social_post",
      checkImages: !!(checkImages && p.image_url),
      actorType: "community_sync",
    });
    const rowStatus = mod.allowed ? "active" : (mod.failClosed ? "moderation_quarantined" : "moderation_blocked");
    stmts.push(
      env.DB.prepare(POST_UPSERT_SQL).bind(
        p.id,
        p.dedupe_key,
        p.source_kind,
        p.source_id,
        p.source_name,
        p.author_name || "",
        p.author_handle || "",
        p.author_avatar || "",
        p.author_url || "",
        p.title || "",
        p.content || "",
        p.original_url,
        p.image_url || "",
        p.external_link_url || "",
        p.external_link_title || "",
        p.published_at || "",
        p.published_ts || 0,
        p.topic || "",
        p.feed_section || "community_detail",
        p.extra_json || "{}",
        p.orig_likes != null ? p.orig_likes : null,
        p.orig_comments != null ? p.orig_comments : null,
        p.orig_reposts != null ? p.orig_reposts : null,
        rowStatus,
        mod.status || (mod.allowed ? "approved" : "rejected"),
        MODERATION_RULE_VERSION,
        String(mod.reason || "").slice(0, 240),
        mod.contentHash || "",
        now,
        now
      )
    );
  }
  for (let i = 0; i < stmts.length; i += 25) {
    await env.DB.batch(stmts.slice(i, i + 25));
  }
}

function formatSocialPostRow(r) {
  let extra = {};
  try { extra = JSON.parse(r.extra_json || "{}"); } catch {}
  const origLikes = r.orig_likes != null ? Number(r.orig_likes) : (typeof extra.orig_likes === "number" ? extra.orig_likes : null);
  const origComments = r.orig_comments != null ? Number(r.orig_comments) : (typeof extra.orig_comments === "number" ? extra.orig_comments : null);
  const origReposts = r.orig_reposts != null ? Number(r.orig_reposts) : (typeof extra.orig_reposts === "number" ? extra.orig_reposts : null);
  const images = Array.isArray(extra.images) && extra.images.length
    ? extra.images.filter((u) => !!safeHttpsUrl(u))
    : (r.image_url ? [r.image_url] : []);
  return {
    id: r.id,
    source_kind: r.source_kind,
    source_id: r.source_id,
    source_name: r.source_name,
    author_name: r.author_name,
    author_handle: r.author_handle,
    author_avatar: r.author_avatar,
    author_url: r.author_url,
    title: r.title,
    content: r.content,
    full_content: extra.full_content || r.content,
    original_url: r.original_url,
    image_url: r.image_url,
    images,
    external_link_url: r.external_link_url,
    external_link_title: r.external_link_title,
    published_at: r.published_at,
    published_ts: r.published_ts,
    topic: r.topic,
    feed_section: r.feed_section,
    role: extra.role || "",
    profession: extra.profession || "",
    community_id: extra.community_id || "",
    community_name: extra.community_name || (r.feed_section === "community" ? r.source_name : ""),
    community_emoji: "",
    community_desc: extra.community_desc || "",
    lemmy_host: extra.lemmy_host || "",
    orig_likes: origLikes,
    orig_comments: origComments,
    orig_reposts: origReposts,
  };
}

async function flattenBlueskyReplies(replies, out, depth = 0, parentId = "") {
  if (!Array.isArray(replies) || depth > 3 || out.length >= 160) return;
  for (const node of replies) {
    if (!node || !node.post || node.$type === "app.bsky.feed.defs#blockedPost" || node.$type === "app.bsky.feed.defs#notFoundPost") continue;
    const cp = node.post;
    if (extractPlatformSafetySignals(cp).blocked) continue;
    const rec = cp.record || {};
    const text = cleanPlainText(rec.text || "", 1500);
    const author = cp.author || {};
    const handle = cleanPlainText(author.handle || "", 120).replace(/^@/, "");
    const parsedDate = parseTimestamp(rec.createdAt || cp.indexedAt || "");
    const cid = String(cp.uri || `bsky_cmt_${out.length}`);
    let safeReply = true;
    if (text) {
      if (deterministicTextCheck(text).blocked) safeReply = false;
      else {
        const uChk = await normalizeAndInspectUrls([text], { resolveRedirects: false });
        if (uChk.blocked) safeReply = false;
      }
    }
    if (text && safeReply) {
      out.push({
        id: cid,
        parent_id: parentId || "",
        depth,
        author_name: cleanPlainText(author.displayName || handle || "Bluesky user", 100),
        author_handle: handle,
        author_avatar: safeHttpsUrl(author.avatar || ""),
        author_url: handle ? safeHttpsUrl(`https://bsky.app/profile/${encodeURIComponent(handle)}`) : "",
        text,
        published_at: parsedDate.iso,
        published_ts: parsedDate.ts,
        like_count: Number.isInteger(cp.likeCount) && cp.likeCount >= 0 ? cp.likeCount : null,
        reply_count: Number.isInteger(cp.replyCount) && cp.replyCount >= 0 ? cp.replyCount : null,
      });
    }
    if (Array.isArray(node.replies) && node.replies.length) {
      await flattenBlueskyReplies(node.replies, out, depth + 1, text && safeReply ? cid : parentId);
    }
  }
}

async function attachViewerLikedOnly(env, posts, viewerId = "") {
  const cleanViewer = String(viewerId || "").trim();
  if (!env || !env.DB || !cleanViewer || !Array.isArray(posts) || !posts.length) return posts;
  const ids = [];
  const seen = new Set();
  for (const p of posts) {
    const pid = String((p && p.id) || "").trim();
    if (pid && !seen.has(pid)) {
      seen.add(pid);
      ids.push(pid);
    }
  }
  if (!ids.length) return posts;
  const likedSet = new Set();
  try {
    const stmts = [];
    for (let i = 0; i < ids.length; i += 80) {
      const chunk = ids.slice(i, i + 80);
      const ph = chunk.map(() => "?").join(",");
      stmts.push(
        env.DB.prepare(`SELECT post_id FROM social_post_likes WHERE user_id=? AND post_id IN (${ph})`).bind(cleanViewer, ...chunk)
      );
    }
    const results = typeof env.DB.batch === "function" && stmts.length > 1
      ? await env.DB.batch(stmts)
      : await Promise.all(stmts.map((s) => s.all()));
    for (const res of results) {
      for (const r of (res && res.results) || []) likedSet.add(String(r.post_id));
    }
  } catch {}
  for (const p of posts) {
    if (p && p.id) p.procinity_liked = likedSet.has(String(p.id));
  }
  return posts;
}

async function attachProcinityLikes(env, posts, viewerId = "", { includeViewerLiked = true } = {}) {
  if (!env || !env.DB || !Array.isArray(posts) || !posts.length) return posts;
  const ids = [];
  const seen = new Set();
  for (const p of posts) {
    const pid = String((p && p.id) || "").trim();
    if (pid && !seen.has(pid)) {
      seen.add(pid);
      ids.push(pid);
    }
  }
  if (!ids.length) return posts;
  const countMap = new Map();
  const lastAtMap = new Map();
  const cmtCountMap = new Map();
  const cmtLastAtMap = new Map();
  const likedSet = new Set();
  const cleanViewer = includeViewerLiked ? String(viewerId || "").trim() : "";
  try {
    const stmts = [];
    const meta = [];
    for (let i = 0; i < ids.length; i += 80) {
      const chunk = ids.slice(i, i + 80);
      const ph = chunk.map(() => "?").join(",");
      stmts.push(
        env.DB.prepare(
          `SELECT post_id, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM social_post_likes WHERE post_id IN (${ph}) GROUP BY post_id`
        ).bind(...chunk)
      );
      meta.push("like");
      stmts.push(
        env.DB.prepare(
          `SELECT post_id, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM social_comments WHERE status='active' AND post_id IN (${ph}) GROUP BY post_id`
        ).bind(...chunk)
      );
      meta.push("cmt");
      if (cleanViewer) {
        stmts.push(
          env.DB.prepare(
            `SELECT post_id FROM social_post_likes WHERE user_id=? AND post_id IN (${ph})`
          ).bind(cleanViewer, ...chunk)
        );
        meta.push("viewer");
      }
    }
    const results = typeof env.DB.batch === "function"
      ? await env.DB.batch(stmts)
      : await Promise.all(stmts.map((s) => s.all()));
    for (let k = 0; k < results.length; k++) {
      const rows = (results[k] && results[k].results) || [];
      const kind = meta[k];
      if (kind === "like") {
        for (const r of rows) {
          const pidKey = String(r.post_id);
          countMap.set(pidKey, Number(r.cnt) || 0);
          lastAtMap.set(pidKey, Number(r.last_at) || 0);
        }
      } else if (kind === "cmt") {
        for (const r of rows) {
          const pidKey = String(r.post_id);
          cmtCountMap.set(pidKey, Number(r.cnt) || 0);
          cmtLastAtMap.set(pidKey, Number(r.last_at) || 0);
        }
      } else {
        for (const r of rows) {
          likedSet.add(String(r.post_id));
        }
      }
    }
  } catch {}
  for (const p of posts) {
    if (!p || !p.id) continue;
    const pid = String(p.id);
    p.procinity_likes = countMap.get(pid) || 0;
    p.procinity_comments = cmtCountMap.get(pid) || 0;
    p.procinity_liked = cleanViewer ? likedSet.has(pid) : false;
    p._latest_proc_like_ts = lastAtMap.get(pid) || 0;
    p._latest_proc_cmt_ts = cmtLastAtMap.get(pid) || 0;
  }
  return posts;
}

async function attachCommentLikes(env, postId, comments, viewerId = "") {
  if (!env || !env.DB || !Array.isArray(comments) || !comments.length) return comments;
  const countMap = new Map();
  const likedSet = new Set();
  const cleanViewer = String(viewerId || "").trim();
  try {
    const cntRes = await env.DB.prepare(
      "SELECT comment_id, COUNT(*) AS cnt FROM social_comment_likes WHERE post_id=? GROUP BY comment_id"
    )
      .bind(postId)
      .all();
    for (const r of cntRes.results || []) {
      countMap.set(String(r.comment_id), Number(r.cnt) || 0);
    }
    if (cleanViewer) {
      const likedRes = await env.DB.prepare(
        "SELECT comment_id FROM social_comment_likes WHERE post_id=? AND user_id=?"
      )
        .bind(postId, cleanViewer)
        .all();
      for (const r of likedRes.results || []) {
        likedSet.add(String(r.comment_id));
      }
    }
  } catch {}
  for (const c of comments) {
    if (!c || !c.id) continue;
    const cid = String(c.id);
    c.procinity_likes = countMap.get(cid) || 0;
    c.procinity_liked = cleanViewer ? likedSet.has(cid) : false;
  }
  return comments;
}

async function socialTargetExists(env, targetId) {
  if (!env || !env.DB || !targetId) return false;
  const cleanId = String(targetId).trim();
  if (!cleanId) return false;
  const ext = await env.DB.prepare("SELECT id FROM external_social_posts WHERE id=? AND status='active'")
    .bind(cleanId)
    .first()
    .catch(() => null);
  if (ext) return true;
  const sv = await env.DB.prepare("SELECT id FROM social_videos WHERE id=? AND status='active'")
    .bind(cleanId)
    .first()
    .catch(() => null);
  if (sv) return true;
  const uv = await env.DB.prepare(
    "SELECT id FROM discover_videos WHERE id=? AND status='active' AND source_provider IN ('procinity_business','procinity_user')"
  )
    .bind(cleanId)
    .first()
    .catch(() => null);
  return !!uv;
}

export async function createSocialComment(env, {
  postId = "",
  userId = "",
  authorName = "",
  text = "",
  parentCommentId = "",
  parentSource = "procinity",
} = {}) {
  if (!env || !env.DB) return { found: false };
  await ensureSocialTables(env);
  const cleanPostId = String(postId || "").trim().slice(0, 120);
  const cleanUserId = String(userId || "").trim().slice(0, 120);
  const cleanText = cleanPlainText(text || "", 1000);
  const cleanParentId = String(parentCommentId || "").trim().slice(0, 300);
  const cleanParentSrc = cleanParentId
    ? (String(parentSource || "").toLowerCase() === "external" ? "external" : "procinity")
    : "procinity";
  const cleanAuthor = cleanPlainText(authorName || "Procinity Member", 80) || "Procinity Member";

  if (!cleanPostId || !cleanUserId || !cleanText) return { invalid: true };

  const exists = await socialTargetExists(env, cleanPostId);
  if (!exists) return { found: false };

  if (cleanParentId && cleanParentSrc === "procinity") {
    const parentRow = await env.DB.prepare(
      "SELECT id FROM social_comments WHERE id=? AND post_id=? AND status='active'"
    )
      .bind(cleanParentId, cleanPostId)
      .first();
    if (!parentRow) return { invalidParent: true };
  }

  const now = Date.now();
  const id = "scmt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  await env.DB.prepare(
    "INSERT INTO social_comments(id, post_id, parent_comment_id, parent_source, user_id, author_name, text, created_at, status, moderation_status, moderation_version) " +
    "VALUES(?,?,?,?,?,?,?,?,'active','approved',?)"
  )
    .bind(id, cleanPostId, cleanParentId, cleanParentSrc, cleanUserId, cleanAuthor, cleanText, now, MODERATION_RULE_VERSION)
    .run();

  return {
    ok: true,
    found: true,
    comment: {
      id,
      post_id: cleanPostId,
      parent_comment_id: cleanParentId,
      parent_source: cleanParentSrc,
      user_id: cleanUserId,
      author_name: cleanAuthor,
      text: cleanText,
      created_at: now,
      procinity_likes: 0,
      procinity_liked: false,
    },
  };
}

export async function toggleSocialCommentLike(env, {
  postId = "",
  commentId = "",
  userId = "",
  liked = true,
} = {}) {
  if (!env || !env.DB) return { found: false };
  await ensureSocialTables(env);
  const cleanPostId = String(postId || "").trim().slice(0, 120);
  const cleanCommentId = String(commentId || "").trim().slice(0, 300);
  const cleanUserId = String(userId || "").trim().slice(0, 120);
  if (!cleanPostId || !cleanCommentId || !cleanUserId) return { found: false };

  const exists = await socialTargetExists(env, cleanPostId);
  if (!exists) return { found: false };

  if (cleanCommentId.startsWith("scmt_")) {
    const cmtExists = await env.DB.prepare(
      "SELECT id FROM social_comments WHERE id=? AND post_id=? AND status='active'"
    )
      .bind(cleanCommentId, cleanPostId)
      .first();
    if (!cmtExists) return { found: false };
  }

  if (liked) {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO social_comment_likes(comment_id, post_id, user_id, created_at) VALUES(?,?,?,?)"
    )
      .bind(cleanCommentId, cleanPostId, cleanUserId, Date.now())
      .run();
  } else {
    await env.DB.prepare(
      "DELETE FROM social_comment_likes WHERE comment_id=? AND post_id=? AND user_id=?"
    )
      .bind(cleanCommentId, cleanPostId, cleanUserId)
      .run();
  }

  const cntRow = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM social_comment_likes WHERE comment_id=? AND post_id=?"
  )
    .bind(cleanCommentId, cleanPostId)
    .first();
  const likedRow = await env.DB.prepare(
    "SELECT 1 AS ok FROM social_comment_likes WHERE comment_id=? AND post_id=? AND user_id=?"
  )
    .bind(cleanCommentId, cleanPostId, cleanUserId)
    .first();

  return {
    ok: true,
    found: true,
    post_id: cleanPostId,
    comment_id: cleanCommentId,
    procinity_likes: Number((cntRow && cntRow.cnt) || 0),
    procinity_liked: !!likedRow,
  };
}

export async function toggleSocialPostLike(env, { postId = "", userId = "", liked = true } = {}) {
  if (!env || !env.DB) return { found: false };
  await ensureSocialTables(env);
  const cleanPostId = String(postId || "").trim();
  const cleanUserId = String(userId || "").trim();
  if (!cleanPostId || !cleanUserId) return { found: false };

  const exists = await socialTargetExists(env, cleanPostId);
  if (!exists) return { found: false };

  if (liked) {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO social_post_likes(post_id, user_id, created_at) VALUES(?, ?, ?)"
    )
      .bind(cleanPostId, cleanUserId, Date.now())
      .run();
  } else {
    await env.DB.prepare("DELETE FROM social_post_likes WHERE post_id=? AND user_id=?")
      .bind(cleanPostId, cleanUserId)
      .run();
  }

  const cntRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM social_post_likes WHERE post_id=?")
    .bind(cleanPostId)
    .first();
  const likedRow = await env.DB.prepare("SELECT 1 AS ok FROM social_post_likes WHERE post_id=? AND user_id=?")
    .bind(cleanPostId, cleanUserId)
    .first();

  return {
    ok: true,
    found: true,
    post_id: cleanPostId,
    procinity_likes: Number((cntRow && cntRow.cnt) || 0),
    procinity_liked: !!likedRow,
  };
}

export async function getSocialPostDetail(env, { id = "", offset = 0, limit = 15, viewerId = "" } = {}) {
  if (!env || !env.DB) return { found: false };
  await ensureSocialTables(env);
  const cleanId = String(id || "").trim();
  if (!cleanId) return { found: false };
  const cleanViewerId = String(viewerId || "").trim();
  const cleanOffset = Math.max(0, Number(offset) || 0);
  const cleanLimit = Math.max(1, Math.min(30, Number(limit) || 15));

  const row = await env.DB.prepare(
    "SELECT id, dedupe_key, source_kind, source_id, source_name, author_name, author_handle, author_avatar, author_url, " +
      "title, content, original_url, image_url, external_link_url, external_link_title, published_at, published_ts, " +
      "topic, feed_section, extra_json, orig_likes, orig_comments, orig_reposts " +
      "FROM external_social_posts WHERE id=? AND status='active'"
  )
    .bind(cleanId)
    .first();

  if (!row) {
    const vid = await getSocialVideoById(env, cleanId, cleanViewerId).catch(() => null);
    if (!vid) return { found: false };

    let procComments = [];
    try {
      const pcRes = await env.DB.prepare(
        "SELECT id, post_id, parent_comment_id, parent_source, user_id, author_name, text, created_at " +
        "FROM social_comments WHERE post_id=? AND status='active' ORDER BY created_at ASC LIMIT 200"
      )
        .bind(cleanId)
        .all();
      procComments = (pcRes.results || []).map((r) => ({
        id: r.id,
        post_id: r.post_id,
        parent_comment_id: r.parent_comment_id || "",
        parent_source: r.parent_source || "procinity",
        user_id: r.user_id,
        author_name: r.author_name,
        text: r.text,
        created_at: Number(r.created_at) || 0,
        procinity_likes: 0,
        procinity_liked: false,
      }));
    } catch {
      procComments = [];
    }
    await attachCommentLikes(env, cleanId, procComments, cleanViewerId);

    const providerLabel = vid.is_procinity_user
      ? "Procinity Creator"
      : (vid.source_provider === "peertube" ? "PeerTube" : "Wikimedia Commons");
    const vidPost = {
      ...vid,
      content: vid.caption || vid.title || "",
      full_content: vid.caption || vid.title || "",
      topic: vid.topic_label || "",
      source_name: providerLabel,
      published_at: vid.published_ts ? new Date(vid.published_ts).toISOString() : "",
    };
    return {
      found: true,
      post: vidPost,
      procinity_likes: Number(vid.procinity_likes || 0),
      procinity_liked: !!vid.procinity_liked,
      procinity_comments: procComments,
      procinity_comments_count: procComments.length,
      platform_name: providerLabel,
      source_attribution: vid.is_procinity_user
        ? `Procinity${vid.location ? " · " + vid.location : ""}`
        : `${providerLabel}${vid.license_name ? " · " + vid.license_name : ""}`,
      open_label: vid.is_procinity_user ? "Explore Business" : `View source on ${providerLabel}`,
      comments_supported: true,
      comments_status: procComments.length ? "ok" : "empty",
      comments_reason: "",
      comments: [],
      total_comments_loaded: 0,
      hasMore: false,
      nextOffset: null,
    };
  }

  let extra = {};
  try { extra = JSON.parse(row.extra_json || "{}"); } catch {}

  const post = formatSocialPostRow(row);
  const isBsky = row.source_kind === "bluesky";
  const isLemmy = row.source_kind === "lemmy";

  const platformName = isBsky ? "Bluesky" : isLemmy ? "Lemmy" : (row.source_name || "Publisher");
  const openLabel = isBsky
    ? "Open on Bluesky"
    : isLemmy
      ? "Open on Lemmy"
      : ("Open on " + (row.source_name || "Original Site"));
  const sourceAttribution = isBsky
    ? (post.community_name ? `Bluesky · ${post.community_name}` : (post.author_handle ? `Bluesky · @${post.author_handle}` : "Bluesky"))
    : isLemmy
      ? `Lemmy · ${post.community_name || extra.lemmy_host || "Community"}`
      : `${row.source_name || "Publisher"} · Article Feed`;

  let comments = [];
  let totalCommentsLoaded = 0;
  let hasMore = false;
  let nextOffset = null;
  let commentsSupported = false;
  let commentsStatus = "unsupported";
  let commentsReason = "";

  if (isBsky) {
    let atUri = "";
    const dk = String(row.dedupe_key || "");
    if (dk.startsWith("bsky:at://")) {
      atUri = dk.slice(5);
    } else {
      const m = String(row.original_url || "").match(/^https:\/\/bsky\.app\/profile\/([^/]+)\/post\/([^/?#]+)/);
      if (m) atUri = `at://${decodeURIComponent(m[1])}/app.bsky.feed.post/${decodeURIComponent(m[2])}`;
    }

    if (atUri) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const res = await fetch(
          `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(atUri)}&depth=6&parentHeight=0`,
          { method: "GET", headers: { ...REQUEST_HEADERS, accept: "application/json" }, signal: ctrl.signal }
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const th = data && data.thread;
          if (!th || th.$type === "app.bsky.feed.defs#notFoundPost" || th.$type === "app.bsky.feed.defs#blockedPost") {
            commentsSupported = false;
            commentsStatus = "unavailable";
            commentsReason = "This post or its replies could not be retrieved from Bluesky.";
          } else {
            if (th.post) {
              const tp = th.post;
              if (extractPlatformSafetySignals(tp).blocked) {
                await env.DB.prepare(
                  "UPDATE external_social_posts SET status='moderation_blocked', moderation_status='rejected', moderation_reason='Source labeled adult/nudity', moderation_version=?, updated_at=? WHERE id=?"
                ).bind(MODERATION_RULE_VERSION, Date.now(), post.id).run().catch(() => {});
                return { found: false };
              }
              const rec = tp.record || {};
              const freshText = cleanPlainText(rec.text || "", 2000);
              if (freshText) {
                if (deterministicTextCheck(freshText).blocked) {
                  await env.DB.prepare(
                    "UPDATE external_social_posts SET status='moderation_blocked', moderation_status='rejected', moderation_reason='Explicit sexual content', moderation_version=?, updated_at=? WHERE id=?"
                  ).bind(MODERATION_RULE_VERSION, Date.now(), post.id).run().catch(() => {});
                  return { found: false };
                }
                post.content = freshText;
                post.full_content = freshText;
              }
              const tpEmbed = tp.embed || {};
              const freshImgs = [];
              const imgArr = Array.isArray(tpEmbed.images)
                ? tpEmbed.images
                : (tpEmbed.media && Array.isArray(tpEmbed.media.images) ? tpEmbed.media.images : null);
              if (imgArr) {
                for (const im of imgArr.slice(0, 4)) {
                  const u = safeHttpsUrl((im && (im.fullsize || im.thumb)) || "");
                  if (u) freshImgs.push(u);
                }
              }
              if (tpEmbed.video && tpEmbed.video.thumbnail) {
                const vt = safeHttpsUrl(tpEmbed.video.thumbnail);
                if (vt) freshImgs.push(vt);
              }
              if (freshImgs.length) {
                post.images = freshImgs;
                post.image_url = freshImgs[0];
              }
              if (Number.isInteger(tp.likeCount) && tp.likeCount >= 0) post.orig_likes = tp.likeCount;
              if (Number.isInteger(tp.replyCount) && tp.replyCount >= 0) post.orig_comments = tp.replyCount;
              if (Number.isInteger(tp.repostCount) && tp.repostCount >= 0) post.orig_reposts = tp.repostCount;
              try {
                await env.DB.prepare(
                  "UPDATE external_social_posts SET orig_likes=?, orig_comments=?, orig_reposts=?, updated_at=? WHERE id=?"
                )
                  .bind(post.orig_likes, post.orig_comments, post.orig_reposts, Date.now(), post.id)
                  .run();
              } catch {}
            }

            const allReplies = [];
            await flattenBlueskyReplies(th.replies || [], allReplies, 0);
            if (allReplies.length === 0 && (post.orig_comments || 0) > 0) {
              commentsSupported = false;
              commentsStatus = "restricted";
              commentsReason = "Replies on Bluesky are restricted or could not be retrieved for this thread.";
            } else {
              commentsSupported = true;
              commentsStatus = allReplies.length ? "ok" : "empty";
              totalCommentsLoaded = allReplies.length;
              comments = allReplies.slice(cleanOffset, cleanOffset + cleanLimit);
              hasMore = cleanOffset + comments.length < totalCommentsLoaded;
              nextOffset = hasMore ? cleanOffset + comments.length : null;
            }
          }
        } else {
          commentsSupported = false;
          commentsStatus = "unavailable";
          commentsReason = "Could not load replies from Bluesky right now.";
        }
      } catch {
        commentsSupported = false;
        commentsStatus = "unavailable";
        commentsReason = "Could not reach Bluesky to load replies right now.";
      } finally {
        clearTimeout(timer);
      }
    } else {
      commentsSupported = false;
      commentsStatus = "unavailable";
      commentsReason = "Missing original Bluesky post identifier.";
    }
  } else if (isLemmy) {
    const allowedHosts = new Set(LEMMY_COMMUNITIES.map((c) => c.host));
    const lemmyHost = String(extra.lemmy_host || "").trim().toLowerCase();
    const lemmyPostId = Number(extra.lemmy_post_id || 0);
    if (allowedHosts.has(lemmyHost) && Number.isInteger(lemmyPostId) && lemmyPostId > 0) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const [postRes, cmtRes] = await Promise.allSettled([
          fetch(`https://${lemmyHost}/api/v3/post?id=${lemmyPostId}`, {
            method: "GET",
            headers: { ...REQUEST_HEADERS, accept: "application/json" },
            signal: ctrl.signal,
          }).then((r) => (r.ok ? r.json() : null)),
          fetch(`https://${lemmyHost}/api/v3/comment/list?post_id=${lemmyPostId}&sort=Top&max_depth=4&limit=80`, {
            method: "GET",
            headers: { ...REQUEST_HEADERS, accept: "application/json" },
            signal: ctrl.signal,
          }).then((r) => (r.ok ? r.json() : null)),
        ]);

        const postData = postRes.status === "fulfilled" ? postRes.value : null;
        const pv = postData && postData.post_view;
        if (pv && pv.post) {
          if (pv.post.nsfw || pv.post.removed || pv.post.deleted || deterministicTextCheck(`${pv.post.name || ""}\n${pv.post.body || ""}`).blocked) {
            await env.DB.prepare(
              "UPDATE external_social_posts SET status='moderation_blocked', moderation_status='rejected', moderation_reason='Post flagged NSFW or explicit', moderation_version=?, updated_at=? WHERE id=?"
            ).bind(MODERATION_RULE_VERSION, Date.now(), post.id).run().catch(() => {});
            return { found: false };
          }
          const bodyFull = cleanPlainText(pv.post.body || "", 2400);
          if (bodyFull) {
            post.content = bodyFull;
            post.full_content = bodyFull;
          }
          if (pv.counts) {
            if (Number.isInteger(pv.counts.upvotes) && pv.counts.upvotes >= 0) post.orig_likes = pv.counts.upvotes;
            if (Number.isInteger(pv.counts.comments) && pv.counts.comments >= 0) post.orig_comments = pv.counts.comments;
            try {
              await env.DB.prepare("UPDATE external_social_posts SET orig_likes=?, orig_comments=?, updated_at=? WHERE id=?")
                .bind(post.orig_likes, post.orig_comments, Date.now(), post.id)
                .run();
            } catch {}
          }
        }

        const cmtData = cmtRes.status === "fulfilled" ? cmtRes.value : null;
        if (cmtData && Array.isArray(cmtData.comments)) {
          const allCmts = [];
          for (const item of cmtData.comments) {
            const c = item && item.comment;
            const cr = item && item.creator;
            const cnt = item && item.counts;
            if (!c || c.deleted || c.removed) continue;
            const txt = cleanPlainText(c.content || "", 1500);
            if (!txt) continue;
            if (deterministicTextCheck(txt).blocked) continue;
            const cUrlChk = await normalizeAndInspectUrls([txt], { resolveRedirects: false });
            if (cUrlChk.blocked) continue;
            const parts = String(c.path || "").split(".").filter(Boolean);
            const depth = Math.max(0, Math.min(3, parts.length - 2));
            const parentRawId = parts.length >= 3 ? parts[parts.length - 2] : "";
            const parentId = parentRawId && parentRawId !== "0" ? `lemmy_cmt_${parentRawId}` : "";
            const handleRaw = cleanPlainText((cr && cr.name) || "", 80);
            const parsedDate = parseTimestamp(c.published || "");
            allCmts.push({
              id: `lemmy_cmt_${c.id}`,
              parent_id: parentId,
              depth,
              author_name: cleanPlainText((cr && (cr.display_name || cr.name)) || "Lemmy member", 100),
              author_handle: handleRaw ? `${handleRaw}@${lemmyHost}` : "",
              author_avatar: safeHttpsUrl((cr && cr.avatar) || ""),
              author_url: safeHttpsUrl((cr && cr.actor_id) || ""),
              text: txt,
              published_at: parsedDate.iso,
              published_ts: parsedDate.ts,
              like_count: cnt && Number.isInteger(cnt.score) ? cnt.score : null,
              reply_count: cnt && Number.isInteger(cnt.child_count) && cnt.child_count >= 0 ? cnt.child_count : null,
            });
          }
          commentsSupported = true;
          commentsStatus = allCmts.length ? "ok" : "empty";
          totalCommentsLoaded = allCmts.length;
          comments = allCmts.slice(cleanOffset, cleanOffset + cleanLimit);
          hasMore = cleanOffset + comments.length < totalCommentsLoaded;
          nextOffset = hasMore ? cleanOffset + comments.length : null;
        } else {
          commentsSupported = false;
          commentsStatus = "unavailable";
          commentsReason = "Could not retrieve comments from Lemmy right now.";
        }
      } catch {
        commentsSupported = false;
        commentsStatus = "unavailable";
        commentsReason = "Could not reach Lemmy to load comments right now.";
      } finally {
        clearTimeout(timer);
      }
    } else {
      commentsSupported = false;
      commentsStatus = "unavailable";
      commentsReason = "Invalid Lemmy community reference.";
    }
  } else {
    commentsSupported = false;
    commentsStatus = "unsupported";
    commentsReason =
      `${row.source_name || "This publisher"} distributes articles via RSS/Atom, which does not expose comments. ` +
      "Open the original article to view reader discussions there.";
  }

  let procComments = [];
  try {
    const pcRes = await env.DB.prepare(
      "SELECT id, post_id, parent_comment_id, parent_source, user_id, author_name, text, created_at " +
      "FROM social_comments WHERE post_id=? AND status='active' ORDER BY created_at ASC LIMIT 200"
    )
      .bind(cleanId)
      .all();
    procComments = (pcRes.results || []).map((r) => ({
      id: r.id,
      post_id: r.post_id,
      parent_comment_id: r.parent_comment_id || "",
      parent_source: r.parent_source || "procinity",
      user_id: r.user_id,
      author_name: r.author_name,
      text: r.text,
      created_at: Number(r.created_at) || 0,
      procinity_likes: 0,
      procinity_liked: false,
    }));
  } catch {
    procComments = [];
  }

  await attachProcinityLikes(env, [post], cleanViewerId);
  stripInternalPostFields([post]);
  await attachCommentLikes(env, cleanId, comments.concat(procComments), cleanViewerId);

  return {
    found: true,
    post,
    procinity_likes: Number(post.procinity_likes || 0),
    procinity_liked: !!post.procinity_liked,
    procinity_comments: procComments,
    procinity_comments_count: procComments.length,
    platform_name: platformName,
    source_attribution: sourceAttribution,
    open_label: openLabel,
    comments_supported: commentsSupported,
    comments_status: commentsStatus,
    comments_reason: commentsReason,
    comments,
    total_comments_loaded: totalCommentsLoaded,
    hasMore,
    nextOffset,
  };
}

function parseLemmyPostsResponse(data, lemmyCfg, communityRow) {
  const rawPosts = Array.isArray(data && data.posts) ? data.posts : [];
  const posts = [];
  for (const item of rawPosts) {
    const p = item && item.post;
    const cr = item && item.creator;
    const cnt = item && item.counts;
    if (!p || p.removed || p.deleted || p.nsfw) continue;
    const title = cleanPlainText(p.name || "", 240);
    const body = cleanPlainText(p.body || "", 1500);
    if (!title && !body) continue;

    const discussionUrl = safeHttpsUrl(`https://${lemmyCfg.host}/post/${p.id}`) || safeHttpsUrl(p.ap_id || "");
    if (!discussionUrl) continue;

    const extUrl = p.url && safeHttpsUrl(p.url) && p.url !== discussionUrl ? safeHttpsUrl(p.url) : "";
    let imageUrl = safeHttpsUrl(p.thumbnail_url || "");
    if (!imageUrl && extUrl && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(extUrl)) {
      imageUrl = extUrl;
    }

    const parsedDate = parseTimestamp(p.published || p.updated || "");
    if (!parsedDate.ts) continue;

    const authorHandle = cleanPlainText((cr && cr.name) || "", 80);
    const authorName = cleanPlainText((cr && (cr.display_name || cr.name)) || communityRow.name, 100);
    const authorAvatar = safeHttpsUrl((cr && cr.avatar) || "");
    const authorUrl = safeHttpsUrl((cr && cr.actor_id) || "");
    const origLikes = cnt && Number.isInteger(cnt.upvotes) && cnt.upvotes >= 0 ? cnt.upvotes : null;
    const origComments = cnt && Number.isInteger(cnt.comments) && cnt.comments >= 0 ? cnt.comments : null;

    const dedupeKey = `lemmy:${lemmyCfg.host}:${p.id}`;
    const extra = {
      community_id: communityRow.id,
      community_name: communityRow.name,
      community_emoji: "",
      community_desc: communityRow.desc || communityRow.description || "",
      topic: communityRow.topic || lemmyCfg.topic || "",
      lemmy_host: lemmyCfg.host,
      lemmy_post_id: p.id,
      full_content: body,
      orig_likes: origLikes,
      orig_comments: origComments,
      orig_reposts: null,
    };

    posts.push({
      id: "soc_" + hashString(dedupeKey),
      dedupe_key: dedupeKey,
      source_kind: "lemmy",
      source_id: communityRow.source_id,
      source_name: communityRow.name,
      author_name: authorName,
      author_handle: authorHandle ? `${authorHandle}@${lemmyCfg.host}` : "",
      author_avatar: authorAvatar,
      author_url: authorUrl,
      title,
      content: body.length > 360 ? body.slice(0, 359).trimEnd() + "…" : body,
      original_url: discussionUrl,
      image_url: imageUrl,
      external_link_url: extUrl,
      external_link_title: cleanPlainText(p.embed_title || "", 200),
      published_at: parsedDate.iso,
      published_ts: parsedDate.ts,
      topic: communityRow.topic || lemmyCfg.topic || "",
      feed_section: "community_detail",
      extra_json: JSON.stringify(extra),
      orig_likes: origLikes,
      orig_comments: origComments,
      orig_reposts: null,
    });
  }
  return posts;
}

export async function getSocialCommunityDetail(env, { id = "", limit = 20, offset = 0, viewerId = "" } = {}) {
  if (!env || !env.DB) return { found: false };
  await ensureSocialTables(env);
  const cleanId = String(id || "").trim();
  if (!cleanId) return { found: false };
  const cleanViewerId = String(viewerId || "").trim();
  const cleanLimit = Math.max(1, Math.min(40, Number(limit) || 20));
  const cleanOffset = Math.max(0, Number(offset) || 0);

  let comm = await env.DB.prepare(
    "SELECT id, source_id, feed_uri, name, emoji, avatar, topic, description AS desc, like_count, " +
      "members_count, active_week, members_label, source_platform, is_uganda, community_url " +
      "FROM external_social_communities WHERE id=? AND status='active'"
  )
    .bind(cleanId)
    .first();

  if (!comm) {
    await syncSocialCommunities(env);
    comm = await env.DB.prepare(
      "SELECT id, source_id, feed_uri, name, emoji, avatar, topic, description AS desc, like_count, " +
        "members_count, active_week, members_label, source_platform, is_uganda, community_url " +
        "FROM external_social_communities WHERE id=? AND status='active'"
    )
      .bind(cleanId)
      .first();
  }
  if (!comm) return { found: false };

  const lemmyCfg = LEMMY_COMMUNITIES.find((c) => c.id === comm.id);
  const bskyOrgCfg = BSKY_ORG_COMMUNITIES.find((c) => c.id === comm.id);
  const bskyFeedCfg = COMMUNITY_LIST.find((c) => c.id === comm.id);

  let postsUnavailableReason = "";

  if (cleanOffset === 0) {
    if (lemmyCfg) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const res = await fetch(
          `https://${lemmyCfg.host}/api/v3/post/list?community_name=${encodeURIComponent(lemmyCfg.slug)}&sort=Hot&limit=25`,
          { method: "GET", headers: { ...REQUEST_HEADERS, accept: "application/json" }, signal: ctrl.signal }
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const parsed = parseLemmyPostsResponse(data, lemmyCfg, comm);
          if (parsed.length) await persistCommunityDetailPosts(env, parsed);
        } else {
          postsUnavailableReason = `Could not refresh posts from ${lemmyCfg.host} right now.`;
        }
      } catch {
        postsUnavailableReason = `Could not reach ${lemmyCfg.host} to load recent posts.`;
      } finally {
        clearTimeout(timer);
      }
    } else if (bskyOrgCfg) {
      const targetSourceId = bskyOrgCfg.include_posts ? (bskyOrgCfg.source_id + "_posts") : (bskyOrgCfg.source_id + "_detail");
      const existing = await env.DB.prepare(
        "SELECT COUNT(*) AS n, MAX(updated_at) AS last_up FROM external_social_posts WHERE status='active' AND source_id=?"
      )
        .bind(targetSourceId)
        .first();
      const stale = !existing || !existing.n || (Date.now() - Number(existing.last_up || 0) > 15 * 60 * 1000);
      if (stale) {
        const outcome = await fetchSourcePosts({
          id: targetSourceId,
          kind: "bluesky",
          method: "author",
          section: bskyOrgCfg.include_posts ? "community" : "community_detail",
          community_id: comm.id,
          community_name: comm.name,
          community_desc: comm.desc || "",
          name: comm.name,
          topic: comm.topic || "",
          feedUrl: `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(bskyOrgCfg.actor)}&filter=posts_no_replies&limit=20`,
        });
        if (outcome.ok && outcome.posts.length) {
          await persistCommunityDetailPosts(env, outcome.posts);
        } else if (!outcome.ok) {
          postsUnavailableReason = "Could not load recent posts from Bluesky right now.";
        }
      }
    } else if (bskyFeedCfg) {
      const existing = await env.DB.prepare(
        "SELECT COUNT(*) AS n, MAX(updated_at) AS last_up FROM external_social_posts WHERE status='active' AND source_id=?"
      )
        .bind(bskyFeedCfg.source_id)
        .first();
      const stale = !existing || !existing.n || (Date.now() - Number(existing.last_up || 0) > 15 * 60 * 1000);
      if (stale) {
        const outcome = await fetchSourcePosts({
          id: bskyFeedCfg.source_id,
          kind: "bluesky",
          method: "feed",
          section: "community",
          community_id: comm.id,
          community_name: comm.name,
          community_desc: comm.desc || "",
          name: comm.name,
          topic: comm.topic || "",
          feedUrl: `https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=${encodeURIComponent(bskyFeedCfg.feed_uri)}&limit=20`,
        });
        if (outcome.ok && outcome.posts.length) {
          await persistCommunityDetailPosts(env, outcome.posts);
        } else if (!outcome.ok) {
          postsUnavailableReason = "Could not refresh community feed right now.";
        }
      }
    }
  }

  let postRows = [];
  const srcMatches = [comm.source_id, comm.source_id + "_posts", comm.source_id + "_detail"];
  const ph = srcMatches.map(() => "?").join(",");
  const res = await env.DB.prepare(
    "SELECT id, source_kind, source_id, source_name, author_name, author_handle, author_avatar, author_url, " +
      "title, content, original_url, image_url, external_link_url, external_link_title, published_at, published_ts, " +
      "topic, feed_section, extra_json, orig_likes, orig_comments, orig_reposts " +
      `FROM external_social_posts WHERE status='active' AND source_id IN (${ph}) ORDER BY published_ts DESC LIMIT 80`
  )
    .bind(...srcMatches)
    .all();

  postRows = (res.results || []).map(formatSocialPostRow);
  const total = postRows.length;
  const pagePosts = postRows.slice(cleanOffset, cleanOffset + cleanLimit);
  const hasMore = cleanOffset + pagePosts.length < total;
  await attachProcinityLikes(env, pagePosts, cleanViewerId);
  stripInternalPostFields(pagePosts);

  return {
    found: true,
    community: comm,
    posts: pagePosts,
    total,
    hasMore,
    nextOffset: hasMore ? cleanOffset + pagePosts.length : null,
    posts_unavailable_reason: !total ? postsUnavailableReason : "",
  };
}
