import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  cleanPlainText,
  getPublicSocialFeed,
  parseRssOrAtomXml,
  safeHttpsUrl,
} from "../src/socialSync.js";
import {
  SOCIAL_PLACEHOLDERS_BACKUP,
  SOCIAL_PLACEHOLDER_COUNTS,
} from "../src/socialPlaceholdersBackup.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");

// ---------- 1. Security & Parser Unit Tests ----------
assert.equal(safeHttpsUrl("https://example.com/article?utm_source=x"), "https://example.com/article?utm_source=x");
assert.equal(safeHttpsUrl("http://example.com/article"), "");
assert.equal(safeHttpsUrl("javascript:alert(1)"), "");
assert.equal(safeHttpsUrl("https://localhost:3000/test"), "");
assert.equal(safeHttpsUrl("https://192.168.1.10/admin"), "");
assert.equal(safeHttpsUrl("https://user:pass@example.com/"), "");

const stripped = cleanPlainText("<script>alert(1)</script><p>Hello &amp; <b>world</b></p>", 100);
assert.equal(stripped, "Hello & world");

const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <item>
      <title>Founder Playbook &amp; Growth Tips</title>
      <link>https://example.com/posts/founder-playbook?utm_source=rss</link>
      <dc:creator>Ada Lovelace</dc:creator>
      <pubDate>Wed, 02 Dec 2026 10:00:00 GMT</pubDate>
      <description><![CDATA[<p>Practical <b>cashflow</b> notes.</p><script>evil()</script>]]></description>
      <media:thumbnail url="https://cdn.example.com/thumb.jpg" />
    </item>
    <item>
      <title>Unsafe Link Article</title>
      <link>http://example.com/insecure</link>
      <pubDate>Wed, 02 Dec 2026 09:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const rssPosts = parseRssOrAtomXml(sampleRss, {
  id: "rss_test",
  name: "Example Business",
  topic: "Business",
  feedUrl: "https://example.com/feed.xml",
  siteUrl: "https://example.com",
});
assert.equal(rssPosts.length, 1, "Only valid HTTPS RSS entries should be kept");
assert.equal(rssPosts[0].author_name, "Ada Lovelace");
assert.equal(rssPosts[0].content, "Practical cashflow notes.");
assert.equal(rssPosts[0].image_url, "https://cdn.example.com/thumb.jpg");
assert.equal(rssPosts[0].source_name, "Example Business");

const sampleAtom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Open Education Toolkit</title>
    <link rel="alternate" href="https://edu.example.org/toolkit"/>
    <published>2026-12-01T08:30:00Z</published>
    <summary>Resources for local classrooms.</summary>
  </entry>
</feed>`;
const atomPosts = parseRssOrAtomXml(sampleAtom, {
  id: "atom_test",
  name: "Edu Example",
  topic: "Education",
  feedUrl: "https://edu.example.org/atom.xml",
  siteUrl: "https://edu.example.org",
});
assert.equal(atomPosts.length, 1);
assert.equal(atomPosts[0].author_name, "", "Missing author must stay empty instead of invented");
assert.equal(atomPosts[0].original_url, "https://edu.example.org/toolkit");

// ---------- 2. Placeholder Backup Parity With public/index.html ----------
function extractDecl(varName) {
  const re = new RegExp("\\bvar\\s+" + varName + "\\s*=");
  const m = re.exec(html);
  assert(m, `Missing var ${varName} in public/index.html`);
  const tail = html.slice(m.index + m[0].length);
  const open = tail[0];
  const close = open === "[" ? "]" : "}";
  let depth = 0, inStr = false, q = "", esc = false, end = -1;
  for (let i = 0; i < tail.length; i++) {
    const ch = tail[i];
    if (esc) { esc = false; continue; }
    if (inStr) {
      if (ch === "\\") esc = true;
      else if (ch === q) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; q = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return vm.runInNewContext("(" + tail.slice(0, end) + ")");
}

for (const key of ["AVS", "IMGS", "BIZ", "PEOPLE", "POSTS", "POST_COMMENTS", "FYT", "COMM", "CPOSTS"]) {
  assert.deepEqual(
    JSON.parse(JSON.stringify(extractDecl(key))),
    SOCIAL_PLACEHOLDERS_BACKUP[key],
    `Placeholder backup mismatch for ${key}`
  );
}
assert.equal(SOCIAL_PLACEHOLDER_COUNTS.posts, SOCIAL_PLACEHOLDERS_BACKUP.POSTS.length);
assert.equal(SOCIAL_PLACEHOLDER_COUNTS.communities, SOCIAL_PLACEHOLDERS_BACKUP.COMM.length);

// ---------- 3. Client Social Renderer & Empty-Source Fallback Test ----------
const sandbox = {
  window: null,
  addEventListener: () => {},
  document: { getElementById: () => null, addEventListener: () => {}, documentElement: { clientHeight: 800, scrollHeight: 0 }, body: { scrollHeight: 0 } },
  navigator: {},
  location: { origin: "https://procinity.test", href: "https://procinity.test/" },
  S: { tab: "me", mt: "", ft: 1, q: "", pl: {}, pc: {}, follow: {}, blocked: {} },
  COLORS: ["#111", "#222", "#333", "#444", "#555", "#666"],
  esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
  fmtTextPrice: (s) => String(s ?? ""),
  setTimeout,
  clearTimeout,
  URL,
  Math,
  Date,
  Number,
  String,
  Array,
  Object,
  JSON,
  RegExp,
  encodeURIComponent,
  isFinite,
};
sandbox.window = sandbox;
for (const key of ["AVS", "AVS_POS", "IMGS", "BIZ", "PEOPLE", "POSTS", "POST_COMMENTS", "FYT", "COMM", "CPOSTS"]) {
  sandbox[key] = key === "AVS_POS" ? {} : extractDecl(key);
}

const helpersStart = html.indexOf("function getPostComments(");
const helpersEnd = html.indexOf("function meView(");
assert(helpersStart > 0 && helpersEnd > helpersStart, "Could not locate Social renderer functions");
const socialUiSnippet = html.slice(helpersStart, helpersEnd);
vm.runInNewContext(socialUiSnippet, sandbox);

// External Bluesky card with apostrophe/quote edge case should safely escape via data-* attrs, show real original engagement, and not invent counts when missing
const renderedBsky = sandbox.externalPostCard({
  id: "soc_1",
  source_kind: "bluesky",
  source_name: "Bluesky",
  author_name: "O'Connor \"Tech\" Lab",
  author_handle: "oconnor.bsky.social",
  author_avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:abc/img.jpg",
  author_url: "https://bsky.app/profile/oconnor.bsky.social",
  title: "",
  content: "Founder's checklist for quarterly reviews.",
  original_url: "https://bsky.app/profile/oconnor.bsky.social/post/3abc",
  published_ts: Date.now() - 3600_000,
  topic: "Business",
  orig_likes: 42,
  orig_comments: 5,
});
assert(renderedBsky.includes("Open on Bluesky"), "External Bluesky card must link to original post");
assert(renderedBsky.includes("data-share-title="), "Must use safe data-* share attribute");
assert(renderedBsky.includes("Bluesky: 42 likes · 5 comments"), "External Bluesky card must show original platform likes and comments");

const renderedRssNoEng = sandbox.externalPostCard({
  id: "soc_rss_1",
  source_kind: "rss",
  source_name: "MIT Sloan Management Review",
  title: "Supply chain resilience",
  content: "Key takeaways for operators.",
  original_url: "https://sloanreview.mit.edu/article/test",
  published_ts: Date.now() - 3600_000,
  topic: "Business",
  orig_likes: null,
  orig_comments: null,
});
assert(renderedRssNoEng.includes("Original engagement unavailable"), "Unavailable RSS engagement must show unavailable state instead of zero");
assert(!renderedRssNoEng.includes("0 likes"), "Unavailable RSS engagement must never render 0 likes");

// Personnel profile card tests
const renderedProf = sandbox.persProfileCard({
  id: "bsky_prof_simon",
  name: "Simon Willison",
  handle: "simonwillison.net",
  avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:123/img.jpg",
  role: "Creator of Datasette, co-creator of Django",
  profession: "Designers",
  location: "",
});
assert(renderedProf.includes("data-pers-profile=\"1\""), "Must output Personnel profile card container");
assert(renderedProf.includes("Simon Willison"), "Must display professional's real name");
assert(renderedProf.includes("Creator of Datasette"), "Must display professional's occupation/title");
assert(renderedProf.includes("https://cdn.bsky.app/img/avatar/plain/did:plc:123/img.jpg"), "Must render profile picture");
assert(renderedProf.includes("Message"), "Personnel card must include Message button");
assert(renderedProf.includes("Follow"), "Personnel card must include Follow button");
assert(!renderedProf.includes("Open on Bluesky"), "Personnel card must not display Bluesky social posts");
assert(!renderedProf.includes("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\""), "Must omit location pin when external profile lacks location");

// Communities For You post card tests (actual posts with normal interactions, original vs Procinity counts separated)
const renderedComm = sandbox.externalCommPost({
  id: "soc_comm_1",
  source_kind: "bluesky",
  source_name: "Small Business Community",
  community_id: "smallbiz",
  community_name: "Small Business Community",
  author_name: "Jane Merchant",
  author_handle: "janemerchant.bsky.social",
  author_avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:456/img.jpg",
  author_url: "https://bsky.app/profile/janemerchant.bsky.social",
  content: "Tips for managing inventory during holiday rush.",
  image_url: "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:456/img2.jpg",
  original_url: "https://bsky.app/profile/janemerchant.bsky.social/post/def2",
  published_ts: Date.now() - 3600_000,
  orig_likes: 18,
  orig_comments: 3,
});
assert(renderedComm.includes("data-ext-comm=\"1\""), "Must output community post card");
assert(renderedComm.includes("Small Business Community"), "Must display community identity");
assert(renderedComm.includes("Jane Merchant"), "Must display post author");
assert(renderedComm.includes("Tips for managing inventory during holiday rush."), "Must display post content");
assert(renderedComm.includes("img2.jpg"), "Must display original post image when available");
assert(renderedComm.includes("Bluesky: 18 likes · 3 comments"), "Community post must show original Bluesky engagement");
assert(renderedComm.includes("Procinity: 0 likes · 0 comments"), "Community post must separate Procinity user engagement from platform counts");
assert(renderedComm.includes("Like") && renderedComm.includes("Comment") && renderedComm.includes("Share"), "Must include normal post interactions");
assert(!renderedComm.includes(">Join<") && !renderedComm.includes(">Joined<") && !renderedComm.includes("View Community"), "Community post cards must not display Join or View Community buttons");

// Personnel view rendering tests in live mode
sandbox._soc.persLoaded = true;
sandbox._soc.persProfiles = [{
  id: "bsky_prof_simon",
  name: "Simon Willison",
  handle: "simonwillison.net",
  avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:123/img.jpg",
  role: "Creator of Datasette, co-creator of Django",
  profession: "Designers",
  location: "",
}];
sandbox.S.field = "Main";
const persHtmlMain = sandbox.persView(() => true);
assert(persHtmlMain.includes("data-pers-profile=\"1\""), "Personnel Main tab must display profile cards");
assert(persHtmlMain.includes("Simon Willison"), "Personnel Main tab must display verified professional profile");
assert(!persHtmlMain.includes("data-ext-personnel=\"1\""), "Personnel must not render social post cards");

// Categories without external profiles retain original PEOPLE placeholder profile cards
sandbox.S.field = "Accountants";
const persHtmlAcc = sandbox.persView(() => true);
assert(persHtmlAcc.includes("Jake Miller") && persHtmlAcc.includes("Accountant"), "Categories without external profiles must retain original placeholder profile cards");
assert(persHtmlAcc.includes("Message") && persHtmlAcc.includes("Follow"), "Retained placeholder profiles must include Message and Follow buttons");
sandbox.S.field = "Main";

// Communities For you tab rendering tests in live mode
sandbox._soc.commLoaded = true;
sandbox._soc.commItems = [{
  id: "soc_c_1",
  source_kind: "bluesky",
  source_name: "Small Business Community",
  community_id: "smallbiz",
  community_name: "Small Business Community",
  author_name: "Shopkeeper",
  author_handle: "shop.bsky.social",
  content: "Wholesale deals discussion.",
  original_url: "https://bsky.app/profile/shop.bsky.social/post/111",
  published_ts: Date.now() - 500,
  orig_likes: 9,
  orig_comments: 2,
}];
sandbox.S.cs = 0; // For you
const commHtmlForYou = sandbox.commView();
assert(commHtmlForYou.includes("data-ext-comm=\"1\""), "Communities For You must display actual community posts");
assert(commHtmlForYou.includes("Wholesale deals discussion."), "Communities For You must render post content");
assert(!commHtmlForYou.includes("View Community"), "Communities For You must not render View Community listing cards");

// Empty For you posts shows empty state rather than substituting community cards
sandbox._soc.commItems = [];
const commHtmlEmpty = sandbox.commView();
assert(commHtmlEmpty.includes("No community posts available"), "Empty For You posts must render empty state");
assert(!commHtmlEmpty.includes("Recommended for you"), "Empty For You must not substitute community cards");

// Communities Discover tab renders genuine communities (never COMM placeholders in external mode) with multi-section horizontal layout
sandbox._soc.commCommunities = [
  { id: "ug_visit", name: "Visit Uganda Today", avatar: "https://cdn.bsky.app/img/av1.jpg", desc: "Everything about Uganda", topic: "Uganda & East Africa", members_count: 475, members_label: "followers", is_uganda: 1, source_platform: "Bluesky", community_url: "https://bsky.app/profile/visituganda.bsky.social" },
  { id: "ug_hype", name: "Hype Uganda", avatar: "https://cdn.bsky.app/img/av2.jpg", desc: "Events and marketing in Uganda", topic: "Uganda & East Africa", members_count: 518, members_label: "followers", is_uganda: 1, source_platform: "Bluesky", community_url: "https://bsky.app/profile/hypeuganda.bsky.social" },
  { id: "ug_wakiso", name: "Wakiso Cycling Club Uganda", avatar: "https://cdn.bsky.app/img/av3.jpg", desc: "Cycling community in Uganda", topic: "Uganda & East Africa", members_count: 260, members_label: "followers", is_uganda: 1, source_platform: "Bluesky", community_url: "https://bsky.app/profile/wakisocyclingclub.bsky.social" },
  { id: "lemmy_tech", name: "Technology", avatar: "https://lemmy.world/pictrs/image/tech.png", desc: "Tech news and discussion", topic: "Technology", members_count: 91140, active_week: 9753, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/technology" },
  { id: "lemmy_self", name: "Selfhosted", avatar: "https://lemmy.world/pictrs/image/self.png", desc: "Self-hosted software", topic: "Technology", members_count: 64738, active_week: 1905, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/selfhosted" },
  { id: "lemmy_cook", name: "Cooking", avatar: "https://lemmy.world/pictrs/image/cook.png", desc: "Culinary tips and recipes", topic: "Food & Dining", members_count: 11861, active_week: 956, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/cooking" },
  { id: "lemmy_biz", name: "Business", avatar: "", desc: "Business news and insights", topic: "Business & finance", members_count: 2168, active_week: 24, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/business" },
  { id: "lemmy_gard", name: "Gardening", avatar: "https://lemmy.world/pictrs/image/gard.png", desc: "Gardening guide", topic: "Farming & Gardening", members_count: 7311, active_week: 666, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/gardening" },
  { id: "lemmy_books", name: "Books", avatar: "https://lemmy.world/pictrs/image/books.png", desc: "Books community", topic: "Reading & writing", members_count: 9106, active_week: 163, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/books" },
  { id: "lemmy_web", name: "Web Development", avatar: "https://programming.dev/pictrs/image/web.png", desc: "Web development help", topic: "Web & App Developers", members_count: 6141, active_week: 87, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://programming.dev/c/webdev" },
  { id: "lemmy_photo", name: "Photography", avatar: "https://lemmy.ml/pictrs/image/photo.png", desc: "Amateur and pro photography", topic: "Photography", members_count: 7686, active_week: 90, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.ml/c/photography" },
  { id: "lemmy_art", name: "Art", avatar: "https://lemmy.world/pictrs/image/art.png", desc: "Community for art in any medium", topic: "Design", members_count: 893, active_week: 21, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/art" },
  { id: "lemmy_sci", name: "Science", avatar: "https://lemmy.world/pictrs/image/sci.png", desc: "Scientific articles and discussion", topic: "Science", members_count: 30863, active_week: 2612, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.world/c/science" },
  { id: "lemmy_pf", name: "Personal Finance", avatar: "", desc: "Budgeting, saving, investing", topic: "Business & finance", members_count: 5804, active_week: 88, members_label: "members", is_uganda: 0, source_platform: "Lemmy", community_url: "https://lemmy.ml/c/personalfinance" },
];
sandbox.PX = { u: { id: "u1", name: "Alex" } };
sandbox.S.cj = null;
sandbox.S.cs = 2; // Discover
const commHtmlDiscover = sandbox.commView();
assert(commHtmlDiscover.includes("Explore communities by topic"), "Communities Discover must include Explore communities by topic");
assert(commHtmlDiscover.includes("Recommended for you"), "Communities Discover must include Recommended for you");
assert(commHtmlDiscover.includes("Most popular"), "Communities Discover must include Most popular");
assert(commHtmlDiscover.includes("More like Visit Uganda Today"), "Communities Discover must include More like sections for joined genuine communities");
assert(commHtmlDiscover.includes("Most active this week"), "Communities Discover must include Most active this week");
assert(commHtmlDiscover.includes("grid-auto-flow:column") && commHtmlDiscover.includes("overflow-x:auto"), "Communities Discover sections must scroll horizontally");
assert(commHtmlDiscover.includes("data-ext-comm-card=\"1\""), "Communities Discover must render external genuine community cards");
assert(!commHtmlDiscover.includes("Kampala Chefs Network") && !commHtmlDiscover.includes("Shop Owners Uganda"), "Communities Discover must not display COMM placeholders when genuine communities are loaded");
assert(!commHtmlDiscover.includes("data-ext-comm=\"1\""), "Communities Discover must not show posts as substitute for community listings");
sandbox.S.cs = 0;
sandbox.S.cj = null;
delete sandbox.PX;

// Empty external pool must gracefully fall back to original placeholder cards (zero blank screen)
sandbox._soc.loaded = true;
sandbox._soc.mode = "external";
sandbox._soc.fallbackPlaceholder = false;
sandbox._soc.items = [];
sandbox._soc.userPosts = [];
const fallbackFeedHtml = sandbox.feedView();
assert(fallbackFeedHtml.includes("Closing Q4 books"), "Empty external feed must fall back to preserved placeholder posts");

// Empty D1 mock sanity check on getPublicSocialFeed
const mockDb = {
  prepare(sql) {
    return {
      bind() { return this; },
      async run() { return { success: true }; },
      async first() { return null; },
      async all() { return { results: [] }; },
    };
  },
  async batch() { return []; },
};
const emptyDbFeed = await getPublicSocialFeed({ DB: mockDb }, { limit: 10, offset: 0 });
assert.equal(emptyDbFeed.items.length, 0);
assert.equal(emptyDbFeed.hasMore, false);

// ---------- 4. Live Server Integration Tests on localhost:3000 ----------
const baseUrl = "http://127.0.0.1:3000";

const feedRes1 = await fetch(`${baseUrl}/api/social/feed?limit=15&offset=0`);
assert.equal(feedRes1.status, 200, "Signed-out /api/social/feed must return 200");
const feed1 = await feedRes1.json();
assert.equal(feed1.ok, true);
assert(Array.isArray(feed1.items) && feed1.items.length > 0, "Live external Social feed should return posts");
assert(feed1.total >= 20, `Expected substantial external posts cached, got ${feed1.total}`);

const kindsPresent = new Set(feed1.items.map((x) => x.source_kind));
assert(kindsPresent.has("bluesky"), "Live feed should include real Bluesky posts");
assert(kindsPresent.has("rss"), "Live feed should include real RSS/Atom articles");

for (const item of feed1.items) {
  assert(item.original_url.startsWith("https://"), `Original URL must be HTTPS: ${item.original_url}`);
  assert(item.source_name && item.published_ts > 0, "Every external post must have publisher/source and valid timestamp");
  assert(!("likes" in item) && !("comments_count" in item), "Must not fabricate engagement numbers");
  if (item.source_kind === "bluesky") {
    assert(typeof item.orig_likes === "number" && typeof item.orig_comments === "number", "Bluesky posts must expose genuine orig_likes and orig_comments integers");
  } else {
    assert(item.orig_likes === null && item.orig_comments === null, "RSS feeds must keep orig_likes and orig_comments as null");
  }
}

// Pagination & deduplication across pages
if (feed1.hasMore) {
  const feedRes2 = await fetch(`${baseUrl}/api/social/feed?limit=15&offset=${feed1.nextOffset}`);
  assert.equal(feedRes2.status, 200);
  const feed2 = await feedRes2.json();
  const ids1 = new Set(feed1.items.map((x) => x.id));
  const overlap = feed2.items.filter((x) => ids1.has(x.id));
  assert.equal(overlap.length, 0, "Paginated Social pages must not return duplicate items");
}

// Persistent placeholder backup API check
const bakRes = await fetch(`${baseUrl}/api/social/placeholder-backup`);
assert.equal(bakRes.status, 200);
const bak = await bakRes.json();
assert.equal(bak.ok, true);
assert.equal(bak.counts.posts, 15);
assert.equal(bak.counts.communities, 12);
assert.equal(bak.data.POSTS.length, 15);

// Toggle feed mode to placeholder via cookie & restore back to external
const modePhRes = await fetch(`${baseUrl}/api/social/mode`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ mode: "placeholder" }),
});
assert.equal(modePhRes.status, 200);
const modePhCookie = (modePhRes.headers.get("set-cookie") || "").split(";")[0];
assert(modePhCookie.includes("pc_social_mode=placeholder"), "Placeholder mode should persist in cookie");

const feedPhRes = await fetch(`${baseUrl}/api/social/feed?limit=5`, {
  headers: { cookie: modePhCookie },
});
const feedPh = await feedPhRes.json();
assert.equal(feedPh.mode, "placeholder");
assert.equal(feedPh.fallbackPlaceholder, true);

const modeExtRes = await fetch(`${baseUrl}/api/social/mode`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: modePhCookie },
  body: JSON.stringify({ mode: "external" }),
});
assert.equal(modeExtRes.status, 200);
const modeExtCookie = (modeExtRes.headers.get("set-cookie") || "").split(";")[0];
assert(modeExtCookie.includes("pc_social_mode=external"));

// Invalid mode & unauthenticated mutation boundaries
const badModeRes = await fetch(`${baseUrl}/api/social/mode`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ mode: "invalid" }),
});
assert.equal(badModeRes.status, 400);

const unauthDelRes = await fetch(`${baseUrl}/api/business-posts/soc_fake`, { method: "DELETE" });
assert.equal(unauthDelRes.status, 401, "Signed-out users must not be able to delete posts");

// Unrelated Bookings & Discover sanity check
const [hotRes, discRes] = await Promise.all([
  fetch(`${baseUrl}/api/bookings/hotels`),
  fetch(`${baseUrl}/api/discover/real?limit=10`),
]);
assert.equal(hotRes.status, 200, "Bookings endpoint must remain unaffected and healthy");
assert.equal(discRes.status, 200, "Discover endpoint must remain unaffected and healthy");

// ---------- 5. Live Server Personnel & Communities Profiles/Cards Checks ----------
const persRes = await fetch(`${baseUrl}/api/social/feed?section=personnel&limit=50`);
assert.equal(persRes.status, 200, "Personnel endpoint must return 200");
const persData = await persRes.json();
assert.equal(persData.ok, true);
assert.equal(persData.items.length, 0, "Personnel endpoint must not return social posts");
assert(Array.isArray(persData.profiles) && persData.profiles.length >= 10, "Personnel endpoint must return verified professional profiles");
for (const p of persData.profiles) {
  assert(p.name && p.role && p.profession, "Every professional profile must include real name, occupation, and category");
  assert(p.profile_url.startsWith("https://bsky.app/"), `Professional profile URL must be Bluesky: ${p.profile_url}`);
}

const commRes = await fetch(`${baseUrl}/api/social/feed?section=community&limit=20`);
assert.equal(commRes.status, 200, "Communities endpoint must return 200");
const commData = await commRes.json();
assert.equal(commData.ok, true);
assert(Array.isArray(commData.items) && commData.items.length > 0, "Communities endpoint must return community posts for For You");
for (const c of commData.items) {
  assert(c.original_url.startsWith("https://bsky.app/"), `Community post URL must be Bluesky: ${c.original_url}`);
  assert(c.community_name && c.content, "Community posts must include community identity and post content");
  assert(typeof c.orig_likes === "number" && typeof c.orig_comments === "number", "Community Bluesky posts must include original engagement figures");
}
assert(Array.isArray(commData.communities) && commData.communities.length >= 20, "Communities endpoint must return genuine curated communities");
const commWithMembers = commData.communities.filter((c) => typeof c.members_count === "number" && c.members_count > 0);
const ugandaComms = commData.communities.filter((c) => !!c.is_uganda);
assert(commWithMembers.length >= 18, `Expected >=18 communities with verified member/follower counts, got ${commWithMembers.length}`);
assert(ugandaComms.length >= 5, `Expected >=5 genuine Uganda/East Africa communities, got ${ugandaComms.length}`);
for (const c of commData.communities) {
  assert(!["Kampala Chefs Network", "Local Butchers Guild", "Shop Owners Uganda", "Delivery & Boda Riders"].includes(c.name), `Placeholder community leaked into API: ${c.name}`);
}

console.log(
  JSON.stringify(
    {
      pass: true,
      liveTotalCached: feed1.total,
      page1Count: feed1.items.length,
      sourcesConnected: (feed1.sources || []).filter((s) => s.status === "connected").length,
      sourcesTotal: (feed1.sources || []).length,
      communitiesCount: commData.communities.length,
      communitiesWithVerifiedMembers: commWithMembers.length,
      ugandaCommunities: ugandaComms.length,
      userPostsCount: (feed1.userPosts || []).length,
      placeholderPostsPreserved: bak.counts.posts,
    },
    null,
    2
  )
);
