import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  cleanPlainText,
  getOrderedSocialSources,
  getPublicSocialFeed,
  getSocialSyncStatus,
  parseRssOrAtomXml,
  rankSocialFeedPosts,
  safeHttpsUrl,
  syncSocialFeed,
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
const domById = new Map();
const appendedOverlays = [];
let scrollRestoreLog = [];
let currentScrollY = 0;
function makeMockEl(tag = "div") {
  let _innerHTML = "";
  const attrs = {};
  const listeners = {};
  const el = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    id: "",
    dataset: {},
    style: { cssText: "" },
    scrollTop: 0,
    isConnected: false,
    classList: { contains: () => false },
    setAttribute(k, v) { attrs[k] = String(v); if (k === "id") { el.id = String(v); domById.set(el.id, el); } },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    remove() { el.isConnected = false; if (el.id && domById.get(el.id) === el) domById.delete(el.id); },
    querySelector(sel) {
      if (!sel || !sel.startsWith("#")) return null;
      const targetId = sel.slice(1);
      if (!_innerHTML.includes(`id="${targetId}"`)) return null;
      if (!el._childrenById) el._childrenById = new Map();
      if (!el._childrenById.has(targetId)) {
        const child = makeMockEl("button");
        child.id = targetId;
        el._childrenById.set(targetId, child);
      }
      return el._childrenById.get(targetId);
    },
    get innerHTML() { return _innerHTML; },
    set innerHTML(v) { el._childrenById = new Map(); _innerHTML = String(v || ""); },
    addEventListener(ev, fn) { listeners[ev] = fn; },
  };
  return el;
}
const sandbox = {
  window: null,
  addEventListener: () => {},
  scrollTo: (x, y) => { scrollRestoreLog.push([x, y]); currentScrollY = y; },
  requestAnimationFrame: (fn) => fn(),
  get scrollY() { return currentScrollY; },
  get pageYOffset() { return currentScrollY; },
  document: {
    getElementById: (id) => domById.get(id) || null,
    createElement: (tag) => makeMockEl(tag),
    addEventListener: () => {},
    documentElement: { clientHeight: 800, scrollHeight: 0 },
    body: {
      scrollHeight: 0,
      children: [],
      appendChild(el) {
        el.isConnected = true;
        if (el.id) domById.set(el.id, el);
        appendedOverlays.push(el);
      },
    },
  },
  navigator: {},
  location: { origin: "https://procinity.test", href: "https://procinity.test/" },
  S: { tab: "me", mt: "", ft: 1, q: "", pl: {}, pc: {}, follow: {}, blocked: {} },
  $: (id) => domById.get(id) || null,
  authRun: (_msg, fn) => { if (typeof fn === "function") fn(); return true; },
  render: () => {},
  toast: () => {},
  COLORS: ["#111", "#222", "#333", "#444", "#555", "#666"],
  esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
  fmtTextPrice: (s) => String(s ?? ""),
  fetch: async () => ({ ok: true, json: async () => ({ ok: true, platform_name: "Bluesky", source_attribution: "Bluesky · @oconnor.bsky.social", open_label: "Open on Bluesky", comments_supported: true, comments_status: "ok", comments: [{ id: "c1", depth: 0, author_name: "Reply Author", author_handle: "reply.bsky.social", text: "Great breakdown!", published_ts: Date.now() - 10000, like_count: 3, reply_count: 0 }], hasMore: false, nextOffset: null }) }),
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

// External Bluesky card: clean initial feed card hides platform labels/links while keeping author identity, content, and engagement counts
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
assert(!renderedBsky.includes("Open on Bluesky"), "Initial feed card must hide 'Open on Bluesky' label");
assert(!renderedBsky.includes("Source:"), "Initial feed card must hide 'Source:' indicator");
assert(!renderedBsky.includes(">Bluesky<") && !renderedBsky.includes("Bluesky:"), "Initial feed card must hide platform name badge/prefix");
assert(!renderedBsky.includes('href="https://'), "Initial feed card must not display external source links");
assert(renderedBsky.includes('onclick="openSocialPost('), "Tapping initial post card must open full-page post detail view");
assert(renderedBsky.includes("data-share-title="), "Must use safe data-* share attribute");
assert(renderedBsky.includes("42 likes · 5 comments") || (renderedBsky.includes(">42</b> likes") && renderedBsky.includes(">5</b> comments")), "Initial feed card must show clean likes and comments figures");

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
assert(renderedRssNoEng.includes("Engagement unavailable"), "Unavailable RSS engagement must show unavailable state instead of zero");
assert(!renderedRssNoEng.includes("0 likes"), "Unavailable RSS engagement must never render 0 likes");
assert(!renderedRssNoEng.includes("Read original"), "Initial RSS card must hide 'Read original' external link");
assert(!renderedRssNoEng.includes('href="https://'), "Initial RSS card must not render external links");

// Personnel profile card tests (external Bluesky vs registered Procinity member)
const renderedProf = sandbox.persProfileCard({
  id: "bsky_prof_simon",
  name: "Simon Willison",
  handle: "simonwillison.net",
  profile_url: "https://bsky.app/profile/simonwillison.net",
  avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:123/img.jpg",
  role: "Creator of Datasette, co-creator of Django",
  profession: "Designers",
  location: "",
});
assert(renderedProf.includes("data-pers-profile=\"1\""), "Must output Personnel profile card container");
assert(renderedProf.includes('data-prof-source="external"'), "External Personnel profile must carry external source marker");
assert(renderedProf.includes(">Bluesky<") && renderedProf.includes("@simonwillison.net"), "External Personnel profile must clearly identify external Bluesky source and handle");
assert(renderedProf.includes('data-m-external="1"'), "External Personnel Message button must trigger external-profile notice instead of Procinity inbox");
assert(renderedProf.includes("Simon Willison"), "Must display professional's real name");
assert(renderedProf.includes("Creator of Datasette"), "Must display professional's occupation/title");
assert(renderedProf.includes("https://cdn.bsky.app/img/avatar/plain/did:plc:123/img.jpg"), "Must render profile picture");
assert(renderedProf.includes("Message"), "Personnel card must include Message button");
assert(renderedProf.includes("Follow"), "Personnel card must include Follow button");
assert(!renderedProf.includes("Open on Bluesky"), "Personnel card must not display Bluesky social posts");
assert(!renderedProf.includes("<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\""), "Must omit location pin when external profile lacks location");

const renderedProcMember = sandbox.persProfileCard({
  id: "u_proc_1",
  name: "Grace Namukasa",
  handle: "gracen",
  is_procinity_user: true,
  role: "Brand Strategist",
  profession: "Brand Managers",
  location: "Kampala",
});
assert(renderedProcMember.includes('data-prof-source="procinity"'), "Procinity Personnel profile must carry procinity source marker");
assert(renderedProcMember.includes(">Procinity<"), "Procinity Personnel profile must display Procinity member badge");
assert(renderedProcMember.includes('data-m-proc="1"'), "Procinity Personnel Message button must route to member messaging");

// Communities For You post card tests (clean feed card: hidden platform/source links, original vs Procinity counts separated)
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
assert(renderedComm.includes("18 likes · 3 comments") || (renderedComm.includes(">18</b> likes") && renderedComm.includes(">3</b> comments")), "Community post must show unified engagement figures");
assert(!renderedComm.includes("Bluesky:") && !renderedComm.includes("Open on Bluesky"), "Community post initial card must hide Bluesky platform labels and links");
assert(!renderedComm.includes('href="https://'), "Community post initial card must not render external links");
assert(!renderedComm.includes("Procinity:"), "Community post must not display separate Procinity metrics row");
assert(renderedComm.includes("Like") && renderedComm.includes("Comment") && renderedComm.includes("Repost"), "Must include normal post interactions");
assert(!renderedComm.includes(">Join<") && !renderedComm.includes(">Joined<") && !renderedComm.includes("View Community"), "Community post cards must not display Join or View Community buttons");

// Personnel view rendering tests in live mode (honest pool, pagination, shuffle, no placeholder inflation)
sandbox._soc.persLoaded = true;
sandbox._soc.persHasMore = true;
sandbox._soc.persTotal = 24;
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
assert(!persHtmlMain.includes("Showing 1 of"), "Personnel must not display profile counter text");
assert(!persHtmlMain.includes("socPersShuffle"), "Personnel must not display Shuffle order control");
assert(!persHtmlMain.includes("socPersLoadMore"), "Personnel must not display Load more people button");
assert(!persHtmlMain.includes("data-ext-personnel=\"1\""), "Personnel must not render social post cards");

// External mode categories with 0 verified matches show honest empty state instead of fabricating placeholder people
sandbox.S.field = "Accountants";
const persHtmlAcc = sandbox.persView(() => true);
assert(persHtmlAcc.includes("data-pers-empty=\"1\"") && !persHtmlAcc.includes("Jake Miller"), "External mode must not inflate empty categories with placeholder profiles");

// Explicit placeholder mode still preserves original PEOPLE placeholder cards
sandbox._soc.mode = "placeholder";
const persHtmlPhAcc = sandbox.persView(() => true);
assert(persHtmlPhAcc.includes("Jake Miller") && persHtmlPhAcc.includes("Accountant"), "Placeholder mode must still retain original PEOPLE profile cards");
assert(persHtmlPhAcc.includes("Message") && persHtmlPhAcc.includes("Follow"), "Placeholder profiles must include Message and Follow buttons");
sandbox._soc.mode = "external";
sandbox._soc.persHasMore = false;
sandbox._soc.persTotal = 1;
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
assert(commHtmlDiscover.includes('onclick="openSocialCommunity('), "Tapping Discover community card must open full-page community view");
assert(commHtmlDiscover.includes('onclick="event.stopPropagation();toggleCommJoin('), "Join button on community card must stop propagation");
assert(!commHtmlDiscover.includes("Kampala Chefs Network") && !commHtmlDiscover.includes("Shop Owners Uganda"), "Communities Discover must not display COMM placeholders when genuine communities are loaded");
assert(!commHtmlDiscover.includes("data-ext-comm=\"1\""), "Communities Discover must not show posts as substitute for community listings");

// Signed-out visitors must also see More like [community name] and genuine communities without placeholders
delete sandbox.PX;
sandbox.S.cj = null;
const commHtmlDiscoverAnon = sandbox.commView();
assert(commHtmlDiscoverAnon.includes("More like Visit Uganda Today"), "Signed-out Discover must still display More like [community name]");
assert(!commHtmlDiscoverAnon.includes("Kampala Chefs Network"), "Signed-out Discover must not fall back to placeholder COMM");

sandbox.S.cs = 0;
sandbox.S.cj = null;

// Error state on Communities and Personnel must show Retry without leaking placeholders
sandbox._soc.commErr = "Connection lost";
sandbox.S.cs = 0;
const commErrHtml = sandbox.commView();
assert(commErrHtml.includes('data-comm-err="1"') && commErrHtml.includes("Retry"), "Communities API failure must render Retry error state");
assert(!commErrHtml.includes("Kampala Chefs Network"), "Communities API failure must not leak placeholder communities");
sandbox._soc.commErr = "";

const savedPersProfiles = sandbox._soc.persProfiles;
sandbox._soc.persProfiles = [];
sandbox._soc.persErr = "Directory unavailable";
const persErrHtml = sandbox.persView(() => true);
assert(persErrHtml.includes('data-pers-err="1"') && persErrHtml.includes("Retry"), "Personnel API failure must render Retry error state");
assert(!persErrHtml.includes("Jake Miller"), "Personnel API failure must not leak placeholder profiles");
sandbox._soc.persErr = "";
sandbox._soc.persProfiles = savedPersProfiles;

// Empty external pool must show honest empty state (never silently inject placeholder cards)
sandbox._soc.loaded = true;
sandbox._soc.mode = "external";
sandbox._soc.fallbackPlaceholder = false;
sandbox._soc.items = [];
sandbox._soc.userPosts = [];
sandbox._soc.err = "";
sandbox.S.ft = 1;
const emptyFeedHtml = sandbox.feedView();
assert(emptyFeedHtml.includes('data-explore-empty="1"'), "Empty external Explore feed must render honest empty state");
assert(!emptyFeedHtml.includes("Closing Q4 books"), "Empty external Explore feed must NOT inject fabricated placeholder posts");

// Explore API failure must show Retry error state without falling back to placeholders
sandbox._soc.err = "Social feed request timed out.";
const errFeedHtml = sandbox.feedView();
assert(errFeedHtml.includes('data-explore-err="1"') && errFeedHtml.includes("Retry"), "Explore API failure must render Retry error state");
assert(!errFeedHtml.includes("Closing Q4 books"), "Explore API failure must NOT render placeholder posts");
sandbox._soc.err = "";

// Explicit placeholder mode still preserves original placeholder Explore & Following content
sandbox._soc.mode = "placeholder";
const placeholderExploreHtml = sandbox.feedView();
assert(placeholderExploreHtml.includes("Closing Q4 books"), "Explicit placeholder mode must preserve original POSTS cards");
sandbox.S.ft = 0;
sandbox.PX = { u: { id: "u1", name: "Alex" } };
sandbox.S.follow = { p0: true };
const placeholderFollowingHtml = sandbox.feedView();
assert(placeholderFollowingHtml.includes(sandbox.PEOPLE[0].n), "Explicit placeholder mode must preserve original Following cards");
sandbox.S.follow = {};
delete sandbox.PX;

// External Following tab tests: signed-out, 0 follows empty state, error Retry state, and real followed posts
sandbox._soc.mode = "external";
sandbox.S.ft = 0;
delete sandbox.PX;
sandbox._soc.folLoaded = true;
sandbox._soc.folAuthenticated = false;
sandbox._soc.folFollowingCount = 0;
sandbox._soc.folItems = [];
sandbox._soc.folUserPosts = [];
const folSignedOutHtml = sandbox.feedView();
assert(folSignedOutHtml.includes('data-fol-empty="1"') && folSignedOutHtml.includes("Sign in"), "Signed-out Following tab must prompt sign-in");
assert(!folSignedOutHtml.includes(sandbox.PEOPLE[0].n) && !folSignedOutHtml.includes("Closing Q4 books"), "Signed-out Following must never render placeholder posts");

sandbox.PX = { u: { id: "u1", name: "Alex" } };
sandbox._soc.folAuthenticated = true;
sandbox._soc.folFollowingCount = 0;
const folEmptyHtml = sandbox.feedView();
assert(folEmptyHtml.includes('data-fol-empty="1"') && !folEmptyHtml.includes(">Sign in<"), "Following tab with 0 follows must show genuine empty state");
assert(!folEmptyHtml.includes(sandbox.PEOPLE[0].n), "Empty Following tab must never inject demo posts");

sandbox._soc.folErr = "Could not load following feed.";
const folErrHtml = sandbox.feedView();
assert(folErrHtml.includes('data-fol-err="1"') && folErrHtml.includes("Retry"), "Following API error must render Retry state");
sandbox._soc.folErr = "";

sandbox._soc.folFollowingCount = 2;
sandbox._soc.folUserPosts = [{
  id: "bp_fol_1",
  business_id: "biz_fol_1",
  business_name: "Kampala Roasters",
  business_category: "Coffee",
  user_id: "u_owner_1",
  owner_name: "Sarah K",
  owner_handle: "sarahk",
  content: "Fresh single-origin roast ready today.",
  created_at: Date.now() - 120_000,
  updated_at: Date.now() - 120_000,
}];
sandbox._soc.folItems = [{
  id: "ext_fol_1",
  source_kind: "bluesky",
  source_name: "Bluesky",
  author_name: "Followed Pro",
  author_handle: "followed.bsky.social",
  content: "Design systems notes from our latest build.",
  original_url: "https://bsky.app/profile/followed.bsky.social/post/xyz",
  published_ts: Date.now() - 240_000,
  topic: "Design",
  orig_likes: 11,
  orig_comments: 2,
}];
const folRealHtml = sandbox.feedView();
assert(folRealHtml.includes("Fresh single-origin roast ready today."), "Following tab must render real followed business posts");
assert(folRealHtml.includes("Design systems notes from our latest build."), "Following tab must render real followed profile posts");
sandbox.S.ft = 1;
delete sandbox.PX;

// Full-page Post & Community detail overlays + cardless source/metrics + combined likes & scroll restoration checks
currentScrollY = 420;
scrollRestoreLog = [];
let feedReloadCount = 0;
const origLoadSocialFeed = sandbox.loadSocialFeed;
sandbox.loadSocialFeed = (...args) => { feedReloadCount++; return origLoadSocialFeed(...args); };
sandbox.PX = { u: { id: "u1", name: "Alex" } };
sandbox.S.pl = { ext_soc_1: true };
sandbox._socPostMap.soc_1.topic = "Business & Entrepreneurs";
sandbox.fetch = async (url, init) => {
  if (String(url).includes("/api/social/post/like")) {
    const body = JSON.parse((init && init.body) || "{}");
    const liked = !!body.liked;
    return { ok: true, json: async () => ({ ok: true, post_id: body.post_id, procinity_likes: liked ? 3 : 2, procinity_liked: liked }) };
  }
  if (String(url).includes("/api/social/comment/like")) {
    const body = JSON.parse((init && init.body) || "{}");
    const liked = !!body.liked;
    return { ok: true, json: async () => ({ ok: true, post_id: body.post_id, comment_id: body.comment_id, procinity_likes: liked ? 1 : 0, procinity_liked: liked }) };
  }
  if (String(url).includes("/api/social/comment")) {
    const body = JSON.parse((init && init.body) || "{}");
    return { ok: true, json: async () => ({ ok: true, found: true, comment: { id: "scmt_new_1", post_id: body.post_id, parent_comment_id: body.parent_comment_id || "", parent_source: body.parent_source || "procinity", user_id: "u1", author_name: "Alex", text: body.text, created_at: Date.now(), procinity_likes: 0, procinity_liked: false } }) };
  }
  return {
    ok: true,
    json: async () => ({
      ok: true,
      post: { ...sandbox._socPostMap.soc_1, procinity_likes: 3, procinity_liked: true },
      procinity_likes: 3,
      procinity_liked: true,
      procinity_comments: [
        { id: "scmt_reply_1", post_id: "soc_1", parent_comment_id: "c1", parent_source: "external", user_id: "u2", author_name: "Samira", text: "Agree with this point!", created_at: Date.now() - 5000, procinity_likes: 2, procinity_liked: false },
      ],
      procinity_comments_count: 1,
      platform_name: "Bluesky",
      source_attribution: "Bluesky · @oconnor.bsky.social",
      open_label: "Open on Bluesky",
      comments_supported: true,
      comments_status: "ok",
      comments: [{ id: "c1", parent_id: "", depth: 0, author_name: "Reply Author", author_handle: "reply.bsky.social", text: "Great breakdown!", published_ts: Date.now() - 10000, like_count: 3, reply_count: 0, procinity_likes: 1, procinity_liked: false }],
      hasMore: false,
      nextOffset: null,
    }),
  };
};
sandbox.openSocialPost("soc_1");
await new Promise((r) => setTimeout(r, 20));
const postOverlay = domById.get("socPostPage");
assert(postOverlay && postOverlay.isConnected, "openSocialPost must mount #socPostPage full-page view");
assert(!postOverlay.innerHTML.includes("socPostShareTop"), "Post detail header must NOT contain the duplicate top-right share icon");
assert(postOverlay.innerHTML.includes('id="socPostShareBtn"'), "Post detail lower action row must keep the Share button");
assert(!postOverlay.innerHTML.includes("data-post-source-box="), "Post detail must NOT wrap source info/metrics in a bordered card box");
assert(postOverlay.innerHTML.includes("data-post-source-info=\"1\""), "Post detail must render source attribution directly on the page");
const srcInfoIdx = postOverlay.innerHTML.indexOf('data-post-source-info="1"');
const catIdx = postOverlay.innerHTML.indexOf('data-post-category="1"');
const bodyIdx = postOverlay.innerHTML.indexOf("Founder&#39;s checklist") > -1 ? postOverlay.innerHTML.indexOf("Founder&#39;s checklist") : postOverlay.innerHTML.indexOf("Founder's checklist");
assert(srcInfoIdx > bodyIdx && catIdx > srcInfoIdx, "Category label must appear in the lower metadata line below post content, not near the top author area");
assert(postOverlay.innerHTML.includes("Business &amp; Entrepreneurs"), "Lower metadata line must display the post category label");
assert(/data-post-category="1"[^>]*color:var\(--tx\)/.test(postOverlay.innerHTML), "Category label on post detail must be white (var(--tx)) instead of mint");
assert(postOverlay.innerHTML.includes("Open on Bluesky"), "Full-page post view must include 'Open on Bluesky' link");
assert(/data-open-original="1"[^>]*color:var\(--act\)/.test(postOverlay.innerHTML), "Open on Bluesky link must remain mint (var(--act))");
assert(postOverlay.innerHTML.includes("Bluesky · @oconnor.bsky.social"), "Full-page post view must display original source attribution");
assert(!/data-open-original="1"[^>]*background:var\(--ac\)/.test(postOverlay.innerHTML), "Open on Bluesky link must NOT sit inside a filled button container");
assert(!postOverlay.innerHTML.includes("Bluesky:") && !postOverlay.innerHTML.includes("Procinity:"), "Post detail must NOT display separate platform and Procinity like counters");
assert(postOverlay.innerHTML.includes(">45</b> likes") && postOverlay.innerHTML.includes(">6</b> comments"), "Post detail must display single combined likes (42+3=45) and comments (5+1=6)");
assert(postOverlay.innerHTML.includes("Great breakdown!"), "Full-page post view must display retrieved comments");
assert(postOverlay.innerHTML.includes('data-cmt-like="c1"') && postOverlay.innerHTML.includes('data-cmt-reply="c1"'), "Comments must include Like and Reply actions");
assert(postOverlay.innerHTML.includes('data-cmt-children="c1"') && postOverlay.innerHTML.includes("Agree with this point!"), "Replies must render nested under their parent comment");
assert(postOverlay.innerHTML.includes('data-toggle-replies="c1"'), "Parent comments with replies must include a reply toggle control");
assert(postOverlay.innerHTML.includes("not posted to Bluesky"), "Imported post comments must honestly state interactions save on Procinity only");

// Verify lower Share action triggers postShare with the original URL and title
let shareCall = null;
const origPostShare = sandbox.postShare;
sandbox.postShare = (u, t) => { shareCall = { u, t }; };
const lowerShareBtn = postOverlay._childrenById && postOverlay._childrenById.get("socPostShareBtn");
assert(lowerShareBtn && typeof lowerShareBtn.onclick === "function", "Lower Share button must have an onclick handler");
lowerShareBtn.onclick();
assert(shareCall && shareCall.u === "https://bsky.app/profile/oconnor.bsky.social/post/3abc", "Clicking lower Share button must invoke postShare with original URL");
sandbox.postShare = origPostShare;

// Procinity unlike decrements by 1 (45 -> 44) and re-like increments by 1 (44 -> 45)
sandbox.postLike("ext_soc_1");
await new Promise((r) => setTimeout(r, 20));
assert(postOverlay.innerHTML.includes(">44</b> likes"), "Unliking must decrease combined total by 1 (45 -> 44)");
sandbox.postLike("ext_soc_1");
await new Promise((r) => setTimeout(r, 20));
assert(postOverlay.innerHTML.includes(">45</b> likes"), "Liking must increase combined total by 1 (44 -> 45)");

postOverlay._navClose();
assert(!domById.has("socPostPage"), "Closing post detail view must unmount #socPostPage");
assert(scrollRestoreLog.some(([, y]) => y === 420), "Closing post detail view must restore previous feed scroll position");
assert.equal(feedReloadCount, 0, "Closing post detail view must not reload the feed");

// Unsupported comment source & missing metrics (RSS) honest state inside #socPostPage
sandbox.S.pl = {};
sandbox.fetch = async (url, init) => {
  if (String(url).includes("/api/social/post/like")) {
    const body = JSON.parse((init && init.body) || "{}");
    const liked = !!body.liked;
    return { ok: true, json: async () => ({ ok: true, post_id: body.post_id, procinity_likes: liked ? 1 : 0, procinity_liked: liked }) };
  }
  return {
    ok: true,
    json: async () => ({
      ok: true,
      post: { ...sandbox._socPostMap.soc_rss_1, orig_likes: null, orig_comments: null, procinity_likes: 0, procinity_liked: false },
      procinity_likes: 0,
      procinity_liked: false,
      platform_name: "MIT Sloan Management Review",
      source_attribution: "MIT Sloan Management Review · Article Feed",
      open_label: "Open on MIT Sloan Management Review",
      comments_supported: false,
      comments_status: "unsupported",
      comments_reason: "RSS/Atom publisher feeds do not expose article comments.",
      comments: [],
    }),
  };
};
sandbox.openSocialPost("soc_rss_1");
await new Promise((r) => setTimeout(r, 20));
const rssOverlay = domById.get("socPostPage");
assert(rssOverlay && rssOverlay.innerHTML.includes("Source engagement metrics unavailable"), "Missing source metrics must report unavailability honestly");
assert(!rssOverlay.innerHTML.includes(">0</b> likes") && !rssOverlay.innerHTML.includes(">0</b> comments"), "Missing source metrics must NEVER invent 0 likes or 0 comments");
assert(rssOverlay.innerHTML.includes("data-orig-cmt-unavailable=\"1\""), "Unsupported comment source must render explicit unavailability explanation");
assert(rssOverlay.innerHTML.includes("Open on MIT Sloan Management Review"), "Unsupported comment source must offer Open on publisher link");
sandbox.postLike("ext_soc_rss_1");
await new Promise((r) => setTimeout(r, 20));
assert(rssOverlay.innerHTML.includes(">1</b> like") && rssOverlay.innerHTML.includes("Source metrics unavailable"), "Liking an RSS post must increment likes to 1 while honestly keeping source metrics unavailable");
rssOverlay._navClose();
delete sandbox.PX;

// Full-page Community detail view + scroll restoration check
currentScrollY = 310;
scrollRestoreLog = [];
sandbox.fetch = async () => ({ ok: true, json: async () => ({ ok: true, community: sandbox._soc.commCommunities[3], posts: [{ id: "lemmy_p1", source_kind: "lemmy", source_name: "Technology", community_id: "lemmy_tech", community_name: "Technology", author_name: "alice", content: "Open hardware benchmark.", original_url: "https://lemmy.world/post/123", published_ts: Date.now() - 3600_000, orig_likes: 31, orig_comments: 4 }], hasMore: false, nextOffset: null }) });
sandbox.openSocialCommunity("lemmy_tech");
await new Promise((r) => setTimeout(r, 20));
const commOverlay = domById.get("socCommPage");
assert(commOverlay && commOverlay.isConnected, "openSocialCommunity must mount #socCommPage full-page view");
assert((commOverlay.innerHTML.includes("91.1k members") || commOverlay.innerHTML.includes(">91.1k</b> members")) && (commOverlay.innerHTML.includes("9.8k active this week") || commOverlay.innerHTML.includes(">9.8k</b> active this week")), "Full-page community view must display verified member and weekly activity counts");
assert(commOverlay.innerHTML.includes("Open on Lemmy"), "Full-page community view must include Open on Lemmy link");
assert(commOverlay.innerHTML.includes("Open hardware benchmark."), "Full-page community view must display retrieved community posts");
commOverlay._navClose();
assert(!domById.has("socCommPage"), "Closing community detail view must unmount #socCommPage");
assert(scrollRestoreLog.some(([, y]) => y === 310), "Closing community detail view must restore previous scroll position");
sandbox.loadSocialFeed = origLoadSocialFeed;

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

// ---------- 3b. Social Feed Ranking Unit Tests ----------
const rankNow = 1_765_000_000_000;
const H = 3600_000;
const basicPool = [
  { id: "zero_old", source_kind: "bluesky", author_handle: "a1", source_id: "s1", topic: "Business", orig_likes: 0, orig_comments: 0, procinity_likes: 0, published_ts: rankNow - 20 * H },
  { id: "low_2", source_kind: "bluesky", author_handle: "a2", source_id: "s2", topic: "Design", orig_likes: 2, orig_comments: 2, procinity_likes: 0, published_ts: rankNow - 3 * H },
  { id: "gt2_likes", source_kind: "bluesky", author_handle: "a3", source_id: "s3", topic: "Technology", orig_likes: 4, orig_comments: 0, procinity_likes: 0, published_ts: rankNow - 4 * H },
  { id: "gt2_cmts", source_kind: "bluesky", author_handle: "a4", source_id: "s4", topic: "Marketing", orig_likes: 0, orig_comments: 3, procinity_likes: 0, published_ts: rankNow - 4 * H },
  { id: "high_eng", source_kind: "lemmy", author_handle: "a5", source_id: "s5", topic: "Science", orig_likes: 240, orig_comments: 32, procinity_likes: 0, published_ts: rankNow - 4 * H },
  { id: "proc_combined", source_kind: "rss", author_handle: "a6", source_id: "s6", topic: "Farming", orig_likes: null, orig_comments: null, procinity_likes: 4, _latest_proc_like_ts: rankNow - 0.5 * H, published_ts: rankNow - 10 * H },
];
const rankedBasic = rankSocialFeedPosts(basicPool, { now: rankNow, includeDiscoverySlots: false });
assert.equal(rankedBasic.length, basicPool.length, "Low-engagement posts must remain in feed, not be removed");
assert.equal(rankedBasic[0].id, "high_eng", "Strongly engaged post must receive highest priority");
const gt2LikeIdx = rankedBasic.findIndex((p) => p.id === "gt2_likes");
const gt2CmtIdx = rankedBasic.findIndex((p) => p.id === "gt2_cmts");
const procCombinedIdx = rankedBasic.findIndex((p) => p.id === "proc_combined");
const low2Idx = rankedBasic.findIndex((p) => p.id === "low_2");
const zeroOldIdx = rankedBasic.findIndex((p) => p.id === "zero_old");
assert(gt2LikeIdx < low2Idx && gt2CmtIdx < low2Idx && procCombinedIdx < low2Idx, "Posts with >2 likes or >2 comments (original or Procinity) must rank above <=2 engagement posts");
assert(low2Idx < zeroOldIdx, "Zero-engagement old posts must appear lower than engaged posts");

// Recent engagement lifts active discussion above older equal-engagement post
const recencyRanked = rankSocialFeedPosts([
  { id: "stale_eng", source_kind: "bluesky", author_handle: "b1", source_id: "sb1", topic: "Tech", orig_likes: 12, orig_comments: 4, procinity_likes: 0, published_ts: rankNow - 90 * H },
  { id: "active_recent", source_kind: "bluesky", author_handle: "b2", source_id: "sb2", topic: "Design", orig_likes: 10, orig_comments: 4, procinity_likes: 2, _latest_proc_like_ts: rankNow - 0.2 * H, published_ts: rankNow - 48 * H },
], { now: rankNow, includeDiscoverySlots: false });
assert.equal(recencyRanked[0].id, "active_recent", "Recent engagement must lift active discussions ahead of older static posts");

// Diversity + new-post discovery slot checks
const divPool = [];
for (let i = 0; i < 8; i++) {
  divPool.push({
    id: `dom_biz_${i}`,
    source_kind: "bluesky",
    author_handle: "same_author",
    community_id: "same_comm",
    source_id: "same_src",
    topic: "Business & finance",
    orig_likes: 600 - i * 10,
    orig_comments: 40,
    published_ts: rankNow - 5 * H,
  });
}
divPool.push(
  { id: "div_tech", source_kind: "lemmy", author_handle: "tech_a", community_id: "lemmy_tech", source_id: "s_tech", topic: "Technology", orig_likes: 320, orig_comments: 25, published_ts: rankNow - 5 * H },
  { id: "div_design", source_kind: "bluesky", author_handle: "des_a", community_id: "c_des", source_id: "s_des", topic: "Design", orig_likes: 280, orig_comments: 20, published_ts: rankNow - 5 * H },
  { id: "div_food", source_kind: "bluesky", author_handle: "food_a", community_id: "c_food", source_id: "s_food", topic: "Food & Dining", orig_likes: 250, orig_comments: 18, published_ts: rankNow - 5 * H },
  { id: "div_sci", source_kind: "lemmy", author_handle: "sci_a", community_id: "c_sci", source_id: "s_sci", topic: "Science", orig_likes: 210, orig_comments: 15, published_ts: rankNow - 5 * H },
  { id: "brand_new_zero", source_kind: "rss", author_handle: "new_writer", community_id: "c_new", source_id: "s_new", topic: "Farming", orig_likes: null, orig_comments: null, published_ts: rankNow - 0.3 * H }
);
const divRanked = rankSocialFeedPosts(divPool, { now: rankNow, includeDiscoverySlots: true });
assert.equal(divRanked[0].id, "dom_biz_0", "Top engaged post should still lead");
assert(divRanked[1].author_handle !== "same_author" && divRanked[1].topic !== "Business & finance", "Diversity penalty must prevent same author/community/topic from monopolizing consecutive top slots");
const newPostPos = divRanked.findIndex((p) => p.id === "brand_new_zero");
assert(newPostPos >= 4 && newPostPos <= 8, `Brand-new posts must still get a chance to appear near page 1 instead of being buried (got index ${newPostPos})`);

// Explore feedView preserves server-ranked order instead of scrambling via mixTypes
sandbox._soc.loaded = true;
sandbox._soc.mode = "external";
sandbox._soc.fallbackPlaceholder = false;
sandbox._soc.userPosts = [];
sandbox._soc.items = [
  { id: "ord_1", source_kind: "bluesky", source_name: "Bluesky", author_name: "Engaged One", author_handle: "e1.bsky.social", content: "Top engaged post", original_url: "https://bsky.app/profile/e1/post/1", published_ts: rankNow - 2 * H, orig_likes: 120, orig_comments: 10 },
  { id: "ord_2", source_kind: "bluesky", source_name: "Bluesky", author_name: "Engaged Two", author_handle: "e2.bsky.social", content: "Second engaged post", original_url: "https://bsky.app/profile/e2/post/2", published_ts: rankNow - 3 * H, orig_likes: 60, orig_comments: 5 },
  { id: "ord_3", source_kind: "rss", source_name: "News Feed", title: "Fresh Editorial", content: "Editorial summary", original_url: "https://example.org/news/1", published_ts: rankNow - H, orig_likes: null, orig_comments: null },
];
const orderedFeedHtml = sandbox.feedView();
const p1 = orderedFeedHtml.indexOf("Top engaged post");
const p2 = orderedFeedHtml.indexOf("Second engaged post");
const p3 = orderedFeedHtml.indexOf("Fresh Editorial");
assert(p1 > 0 && p2 > p1 && p3 > p2, "Explore feedView must preserve backend engagement ranking order");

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
const engagedPage1Count = feed1.items.filter((x) => (Number(x.orig_likes || 0) + Number(x.procinity_likes || 0) > 2) || (Number(x.orig_comments || 0) > 2)).length;
assert(engagedPage1Count >= Math.ceil(feed1.items.length * 0.6), `Live page 1 must prioritize posts with >2 genuine likes/comments (got ${engagedPage1Count}/${feed1.items.length})`);
const uniqueAuthorsPage1 = new Set(feed1.items.map((x) => x.author_handle || x.author_name || x.source_name));
const uniqueTopicsPage1 = new Set(feed1.items.map((x) => x.topic).filter(Boolean));
assert(uniqueAuthorsPage1.size >= 8, `Expected author diversity on page 1, got ${uniqueAuthorsPage1.size}`);
assert(uniqueTopicsPage1.size >= 4, `Expected topic diversity on page 1, got ${uniqueTopicsPage1.size}`);

for (const item of feed1.items) {
  assert(item.original_url.startsWith("https://"), `Original URL must be HTTPS: ${item.original_url}`);
  assert(item.source_name && item.published_ts > 0, "Every external post must have publisher/source and valid timestamp");
  assert(!("likes" in item) && !("comments_count" in item), "Must not fabricate engagement numbers");
  assert(!("_latest_proc_like_ts" in item), "Internal ranking timestamps must not leak in API response");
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
const persPage1Res = await fetch(`${baseUrl}/api/social/feed?section=personnel&limit=15&offset=0&seed=seed_alpha`);
assert.equal(persPage1Res.status, 200, "Personnel endpoint must return 200");
const persPage1 = await persPage1Res.json();
assert.equal(persPage1.ok, true);
assert.equal(persPage1.items.length, 0, "Personnel endpoint must not return social posts");
assert(persPage1.total >= 30, `Personnel pool must be expanded with real profiles, got total=${persPage1.total}`);
assert.equal(persPage1.profiles.length, 15, "Personnel page 1 must return 15 profiles");
assert.equal(persPage1.hasMore, true, "Personnel page 1 must expose hasMore=true for progressive scrolling");
assert.equal(persPage1.nextOffset, 15, "Personnel page 1 must return nextOffset=15");
for (const p of persPage1.profiles) {
  assert(p.name && p.role && p.profession, "Every professional profile must include real name, occupation, and category");
  assert(p.is_procinity_user || p.profile_url.startsWith("https://bsky.app/"), `Professional profile URL must be genuine: ${p.profile_url}`);
}

const persPage2Res = await fetch(`${baseUrl}/api/social/feed?section=personnel&limit=15&offset=15&seed=seed_alpha`);
assert.equal(persPage2Res.status, 200);
const persPage2 = await persPage2Res.json();
assert.equal(persPage2.profiles.length, 15, "Personnel page 2 must load additional 15 profiles");
const persPage1Ids = new Set(persPage1.profiles.map((p) => p.id));
const persOverlap = persPage2.profiles.filter((p) => persPage1Ids.has(p.id));
assert.equal(persOverlap.length, 0, "Personnel pagination must not duplicate profiles across pages");

const persRotatedRes = await fetch(`${baseUrl}/api/social/feed?section=personnel&limit=15&offset=0&seed=seed_beta`);
const persRotated = await persRotatedRes.json();
const orderA = persPage1.profiles.map((p) => p.id).join(",");
const orderB = persRotated.profiles.map((p) => p.id).join(",");
assert.notEqual(orderA, orderB, "Refreshing/reopening Personnel with a new seed must rotate profile order");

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

// ---------- 6. Live Post Detail, Live Comment Retrieval & Community Detail Endpoints ----------
const feedBigRes = await fetch(`${baseUrl}/api/social/feed?limit=50&offset=0`);
const feedBig = await feedBigRes.json();
const bskySample = feedBig.items.find((x) => x.source_kind === "bluesky" && (x.orig_comments || 0) > 0)
  || feed1.items.find((x) => x.source_kind === "bluesky");
assert(bskySample, "Expected a Bluesky post in live feed for detail check");
const bskyDetailRes = await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(bskySample.id)}&limit=15&offset=0`);
assert.equal(bskyDetailRes.status, 200, "Bluesky /api/social/post must return 200");
const bskyDetail = await bskyDetailRes.json();
assert.equal(bskyDetail.ok, true);
assert.equal(bskyDetail.platform_name, "Bluesky");
assert.equal(bskyDetail.open_label, "Open on Bluesky");
assert(bskyDetail.post && bskyDetail.post.original_url.startsWith("https://bsky.app/"), "Detail endpoint must return full post metadata internally");
assert(
  bskyDetail.comments_supported === true || ["restricted", "unavailable"].includes(bskyDetail.comments_status),
  "Bluesky post detail must either return supported replies or explicit restricted/unavailable status"
);
if ((bskySample.orig_comments || 0) > 0 && bskyDetail.comments_supported) {
  assert(bskyDetail.comments.length > 0, "Bluesky post with replies must retrieve live comments");
}

// Per-user Procinity like persistence, deduplication, unlike, and non-double-counting on live server
const unauthLikeRes = await fetch(`${baseUrl}/api/social/post/like`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ post_id: bskySample.id, liked: true }),
});
assert.equal(unauthLikeRes.status, 401, "Signed-out users must authenticate to like posts");

const testEmail = `soctest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;
const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: testEmail, password: "Password123!", name: "Social Tester" }),
});
assert.equal(signupRes.status, 200, "Signup for social like test should succeed");
const userCookie = (signupRes.headers.get("set-cookie") || "").split(";")[0];
assert(userCookie, "Signup should return session cookie");

const beforeLikeDetail = await (await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(bskySample.id)}`, {
  headers: { cookie: userCookie },
})).json();
const baseOrigLikes = beforeLikeDetail.post.orig_likes;
const baseProcLikes = Number(beforeLikeDetail.procinity_likes || 0);
assert.equal(beforeLikeDetail.procinity_liked, false);

const like1Res = await fetch(`${baseUrl}/api/social/post/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, liked: true }),
});
assert.equal(like1Res.status, 200);
const like1 = await like1Res.json();
assert.equal(like1.procinity_likes, baseProcLikes + 1, "Liking must increase Procinity likes by 1");
assert.equal(like1.procinity_liked, true);

// Same user attempting a duplicate like must NOT increase count again
const likeDupRes = await fetch(`${baseUrl}/api/social/post/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, liked: true }),
});
assert.equal(likeDupRes.status, 200);
const likeDup = await likeDupRes.json();
assert.equal(likeDup.procinity_likes, baseProcLikes + 1, "Same user must not contribute multiple likes to the same post");

// Detail refresh must keep orig_likes pure (not polluted by procinity_likes)
const afterLikeDetail = await (await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(bskySample.id)}`, {
  headers: { cookie: userCookie },
})).json();
assert.equal(afterLikeDetail.procinity_likes, baseProcLikes + 1);
assert.equal(afterLikeDetail.procinity_liked, true);
assert(afterLikeDetail.post.orig_likes >= baseOrigLikes, "orig_likes remains pure external platform count");

// Live Comment creation, nested replies, comment likes, deduplication & persistence checks
const unauthCmtRes = await fetch(`${baseUrl}/api/social/comment`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ post_id: bskySample.id, text: "Unauthenticated test" }),
});
assert.equal(unauthCmtRes.status, 401, "Signed-out users must authenticate to comment");

const unauthCmtLikeRes = await fetch(`${baseUrl}/api/social/comment/like`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ post_id: bskySample.id, comment_id: "c_any", liked: true }),
});
assert.equal(unauthCmtLikeRes.status, 401, "Signed-out users must authenticate to like comments");

const rootCmtRes = await fetch(`${baseUrl}/api/social/comment`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, text: "Helpful post — testing persisted root comment." }),
});
assert.equal(rootCmtRes.status, 200);
const rootCmt = await rootCmtRes.json();
assert(rootCmt.ok && rootCmt.comment && rootCmt.comment.id, "Root comment must persist and return comment record");

const replyProcRes = await fetch(`${baseUrl}/api/social/comment`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({
    post_id: bskySample.id,
    text: "Persisted reply to Procinity comment.",
    parent_comment_id: rootCmt.comment.id,
    parent_source: "procinity",
  }),
});
assert.equal(replyProcRes.status, 200);
const replyProc = await replyProcRes.json();
assert.equal(replyProc.comment.parent_comment_id, rootCmt.comment.id);

const firstOrigCmt = (bskyDetail.comments && bskyDetail.comments[0]) || null;
if (firstOrigCmt) {
  const replyExtRes = await fetch(`${baseUrl}/api/social/comment`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: userCookie },
    body: JSON.stringify({
      post_id: bskySample.id,
      text: "Persisted reply to imported Bluesky comment.",
      parent_comment_id: firstOrigCmt.id,
      parent_source: "external",
    }),
  });
  assert.equal(replyExtRes.status, 200);
  const replyExt = await replyExtRes.json();
  assert.equal(replyExt.comment.parent_comment_id, firstOrigCmt.id);
  assert.equal(replyExt.comment.parent_source, "external");
}

const cmtLike1 = await (await fetch(`${baseUrl}/api/social/comment/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, comment_id: rootCmt.comment.id, liked: true }),
})).json();
assert.equal(cmtLike1.procinity_likes, 1, "Comment like must increment to 1");
assert.equal(cmtLike1.procinity_liked, true);

// Duplicate comment like must be deduplicated per user
const cmtLikeDup = await (await fetch(`${baseUrl}/api/social/comment/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, comment_id: rootCmt.comment.id, liked: true }),
})).json();
assert.equal(cmtLikeDup.procinity_likes, 1, "Duplicate comment like must not inflate count");

// Re-fetch post detail and confirm comments, replies, and comment likes persisted
const persistedPostDetail = await (await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(bskySample.id)}`, {
  headers: { cookie: userCookie },
})).json();
const loadedRoot = (persistedPostDetail.procinity_comments || []).find((c) => c.id === rootCmt.comment.id);
const loadedReply = (persistedPostDetail.procinity_comments || []).find((c) => c.id === replyProc.comment.id);
assert(loadedRoot && loadedRoot.procinity_likes === 1 && loadedRoot.procinity_liked === true, "Liked Procinity comment must persist across reload");
assert(loadedReply && loadedReply.parent_comment_id === rootCmt.comment.id, "Persisted reply must remain linked to parent comment across reload");

// Unlike restores 0
const cmtUnlike = await (await fetch(`${baseUrl}/api/social/comment/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, comment_id: rootCmt.comment.id, liked: false }),
})).json();
assert.equal(cmtUnlike.procinity_likes, 0, "Unliking comment must restore count to 0");
assert.equal(cmtUnlike.procinity_liked, false);

const unlikeRes = await fetch(`${baseUrl}/api/social/post/like`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: userCookie },
  body: JSON.stringify({ post_id: bskySample.id, liked: false }),
});
assert.equal(unlikeRes.status, 200);
const unlikeData = await unlikeRes.json();
assert.equal(unlikeData.procinity_likes, baseProcLikes, "Unliking must decrease Procinity likes back by 1");
assert.equal(unlikeData.procinity_liked, false);

const rssSample = feed1.items.find((x) => x.source_kind === "rss");
assert(rssSample, "Expected an RSS post in live feed for detail check");
const rssDetailRes = await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(rssSample.id)}`);
assert.equal(rssDetailRes.status, 200, "RSS /api/social/post must return 200");
const rssDetail = await rssDetailRes.json();
assert.equal(rssDetail.ok, true);
assert.equal(rssDetail.comments_supported, false, "RSS/Atom feed must honestly report comments_supported=false");
assert.equal(rssDetail.comments_status, "unsupported");
assert(rssDetail.comments_reason && rssDetail.comments_reason.length > 10, "Unsupported comment source must explain why comments cannot be loaded");

// Community detail endpoints (Lemmy + Bluesky Uganda org)
const lemmyTechRes = await fetch(`${baseUrl}/api/social/community?id=lemmy_technology&limit=10`);
assert.equal(lemmyTechRes.status, 200, "Lemmy community detail must return 200");
const lemmyTech = await lemmyTechRes.json();
assert.equal(lemmyTech.ok, true);
assert(lemmyTech.community && lemmyTech.community.name === "Technology" && lemmyTech.community.members_count > 1000, "Lemmy community detail must include verified community metadata");
assert(Array.isArray(lemmyTech.posts) && lemmyTech.posts.length > 0, "Lemmy community detail must retrieve community posts");

const lemmyWithCmt = lemmyTech.posts.find((p) => (p.orig_comments || 0) > 0) || lemmyTech.posts[0];
const lemmyPostDetailRes = await fetch(`${baseUrl}/api/social/post?id=${encodeURIComponent(lemmyWithCmt.id)}&limit=10`);
assert.equal(lemmyPostDetailRes.status, 200, "Lemmy post detail must return 200");
const lemmyPostDetail = await lemmyPostDetailRes.json();
assert.equal(lemmyPostDetail.ok, true);
assert.equal(lemmyPostDetail.platform_name, "Lemmy");
assert.equal(lemmyPostDetail.open_label, "Open on Lemmy");
if ((lemmyWithCmt.orig_comments || 0) > 0) {
  assert.equal(lemmyPostDetail.comments_supported, true, "Lemmy posts with discussions must retrieve real comments");
  assert(lemmyPostDetail.comments.length > 0, "Expected retrieved comments from Lemmy thread");
}

const ugHypeRes = await fetch(`${baseUrl}/api/social/community?id=ug_hype&limit=10`);
assert.equal(ugHypeRes.status, 200, "Uganda community detail must return 200");
const ugHype = await ugHypeRes.json();
assert.equal(ugHype.ok, true);
assert(ugHype.community && /Uganda/i.test(ugHype.community.name));
assert(Array.isArray(ugHype.posts) && ugHype.posts.length > 0, "Uganda Bluesky org community detail must load live posts");

// ---------- 7. Caching Config & Batched Cloudflare-Safe Sync Unit Tests ----------
const swText = fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8");
assert(swText.includes('const V="procinity-v24"'), "Service worker cache version must be bumped to procinity-v24");
assert(!swText.includes("procinity-v20"), "Old procinity-v20 cache tag must be removed");
assert(swText.includes('/api/') && swText.includes('cache:"no-store"'), "Service worker must bypass API caching and revalidate HTML with no-store");
assert(swText.includes('"/index.html"') && swText.includes('"/auth.js"') && swText.includes('caches.match("/index.html")'), "Service worker must pre-cache app shell for offline navigation fallback");

const headersText = fs.readFileSync(path.join(__dirname, "../public/_headers"), "utf8");
assert(headersText.includes("no-cache, no-store, must-revalidate"), "_headers must configure no-cache/revalidation for HTML and sw.js");
assert(headersText.includes("/images/*") && headersText.includes("immutable"), "_headers must preserve long-lived caching for static images");
assert(headersText.includes("/api/*") && headersText.includes("no-store"), "_headers must prevent caching personalized API feeds");

const orderedSources = getOrderedSocialSources();
assert.equal(orderedSources.length, 43, `Expected 43 ordered external feeds, got ${orderedSources.length}`);
assert(new Set(orderedSources.map((s) => s.id)).size === 43, "Ordered sources must be unique");

// Batched sync cursor + subrequest cap + D1 lock + failure logging + existing post retention check
{
  const settingsMap = new Map();
  const persistedPosts = new Map();
  persistedPosts.set("existing_keep_1", {
    id: "existing_keep_1",
    dedupe_key: "existing_keep_1",
    published_ts: Date.now() - 86400_000,
    feed_section: "explore",
    status: "active",
  });
  let fetchCalls = 0;
  const origGlobalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    fetchCalls++;
    if (String(url).includes("bsky.app")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          feed: [{
            post: {
              uri: `at://did:plc:test${fetchCalls}/app.bsky.feed.post/p${fetchCalls}`,
              record: { text: `Batched Bluesky item ${fetchCalls}`, createdAt: new Date().toISOString() },
              author: { handle: `author${fetchCalls}.bsky.social`, displayName: `Author ${fetchCalls}` },
              likeCount: 5,
              replyCount: 1,
              repostCount: 0,
            },
          }],
        }),
      };
    }
    if (fetchCalls % 4 === 0) {
      return { ok: false, status: 503, text: async () => "Upstream error" };
    }
    return {
      ok: true,
      status: 200,
      text: async () => `<?xml version="1.0"?><rss version="2.0"><channel><item><title>RSS Item ${fetchCalls}</title><link>https://example.org/rss/${fetchCalls}</link><pubDate>${new Date().toUTCString()}</pubDate><description>Valid summary.</description></item></channel></rss>`,
    };
  };

  const batchDb = {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...b) { args = b; return stmt; },
        async run() {
          if (sql.startsWith("INSERT INTO social_feed_settings")) {
            settingsMap.set(args[0], args[1]);
          } else if (sql.startsWith("INSERT INTO external_social_posts")) {
            persistedPosts.set(args[0], { id: args[0], dedupe_key: args[1], published_ts: args[16], feed_section: args[18], status: "active" });
          }
          return { success: true };
        },
        async first() {
          if (sql.includes("COUNT(*) AS n FROM external_social_posts")) return { n: persistedPosts.size };
          if (sql.includes("MAX(last_sync_at)")) return { last_sync: 0 };
          return null;
        },
        async all() {
          if (sql.includes("FROM social_feed_settings")) {
            return { results: Array.from(settingsMap.entries()).map(([setting_key, setting_value]) => ({ setting_key, setting_value })) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
    async batch(stmts) {
      for (const s of stmts) await s.run();
      return [];
    },
  };

  try {
    const syncRun1 = await syncSocialFeed({ DB: batchDb }, { force: true, maxSources: 8, maxSubrequests: 10, retries: 1 });
    assert.equal(syncRun1.partial, true);
    assert(syncRun1.subrequestsUsed <= 10, `Subrequests must stay within cap <=10 (got ${syncRun1.subrequestsUsed})`);
    assert(fetchCalls <= 10, `Actual HTTP fetch calls must stay <=10 (got ${fetchCalls})`);
    assert(syncRun1.cursor > 0, `Sync cursor must advance after batch 1 (got ${syncRun1.cursor})`);
    assert(syncRun1.lastSuccessfulSyncAt > 0, "Successful batch must record lastSuccessfulSyncAt");
    assert(persistedPosts.has("existing_keep_1"), "Previously cached posts must remain intact across partial batch syncs");

    const syncStatus1 = await getSocialSyncStatus({ DB: batchDb });
    assert.equal(syncStatus1.sync_cursor, syncRun1.cursor);
    assert(syncStatus1.last_successful_sync_at > 0);
    assert(Array.isArray(syncStatus1.last_sync_errors));

    // Active D1 lock prevents overlapping sync execution
    settingsMap.set("sync_lock_until", String(Date.now() + 60_000));
    const beforeLockedFetches = fetchCalls;
    const lockedRes = await syncSocialFeed({ DB: batchDb }, { force: true, maxSources: 8, maxSubrequests: 10 });
    assert.equal(lockedRes.skipped, true);
    assert.equal(lockedRes.locked, true);
    assert.equal(fetchCalls, beforeLockedFetches, "Locked sync must not issue external subrequests");
  } finally {
    globalThis.fetch = origGlobalFetch;
  }
}

// ---------- 8. Live Server Following, Privacy, Blocks, Headers & Status Tests ----------
const feedCacheHeader = String(feedRes1.headers.get("cache-control") || "").toLowerCase();
assert(feedCacheHeader.includes("no-store"), `Personalized /api/social/feed must set Cache-Control no-store (got "${feedCacheHeader}")`);
assert.equal(feed1.fallbackPlaceholder, false, "Live Explore must not set fallbackPlaceholder=true");
assert(Array.isArray(feed1.communities) && feed1.communities.length === 0, "Explore must not return community cards inside Explore response");

const syncStatusRes = await fetch(`${baseUrl}/api/social/status`);
assert.equal(syncStatusRes.status, 200, "/api/social/status must return 200");
const syncStatusData = await syncStatusRes.json();
assert.equal(syncStatusData.ok, true);
assert.equal(typeof syncStatusData.sync_cursor, "number");
assert(syncStatusData.last_successful_sync_at > 0, "/api/social/status must track last_successful_sync_at");
assert(Array.isArray(syncStatusData.last_sync_errors));

// Signed-out Following must return empty list + authenticated=false (never demo posts)
const folAnonRes = await fetch(`${baseUrl}/api/social/feed?section=following&limit=10`);
assert.equal(folAnonRes.status, 200);
const folAnon = await folAnonRes.json();
assert.equal(folAnon.authenticated, false);
assert.equal(folAnon.followingCount, 0);
assert.deepEqual(folAnon.items, []);
assert.deepEqual(folAnon.userPosts, []);

const unauthFollowsRes = await fetch(`${baseUrl}/api/social/follows`);
assert.equal(unauthFollowsRes.status, 401, "Signed-out GET /api/social/follows must return 401");
const unauthFollowMutRes = await fetch(`${baseUrl}/api/social/follow`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ target_key: "biz_test", follow: true }),
});
assert.equal(unauthFollowMutRes.status, 401, "Signed-out POST /api/social/follow must return 401");

// Authenticated Following workflow reusing follower session + one owner account (cleaned up in finally)
const ownerEmail = `folowner_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;
let ownerCookie = "";
const followerCookie = userCookie;

try {
  const ownSignup = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: ownerEmail, password: "Password123!", name: "Follow Owner" }),
  });
  assert.equal(ownSignup.status, 200);
  ownerCookie = (ownSignup.headers.get("set-cookie") || "").split(";")[0];

  // Viewer initially follows 0 accounts -> Following returns empty
  const folEmptyRes = await fetch(`${baseUrl}/api/social/feed?section=following&limit=10`, {
    headers: { cookie: followerCookie },
  });
  const folEmpty = await folEmptyRes.json();
  assert.equal(folEmpty.authenticated, true);
  assert.equal(folEmpty.followingCount, 0);
  assert.deepEqual(folEmpty.userPosts, []);

  // Owner registers a real business + publishes a real business post
  const createBizRes = await fetch(`${baseUrl}/api/businesses`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: ownerCookie },
    body: JSON.stringify({
      name: "Kampala Test Bakery",
      category: "Bakeries",
      location: "Kampala, Uganda",
      latitude: 0.3476,
      longitude: 32.5825,
      description: "Temporary bakery for Following feed verification.",
      phone: "+256700000111",
    }),
  });
  assert.equal(createBizRes.status, 201, `Creating test business failed (${createBizRes.status})`);
  const createdBiz = (await createBizRes.json()).business;

  const createPostRes = await fetch(`${baseUrl}/api/business-posts`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: ownerCookie },
    body: JSON.stringify({
      business_id: createdBiz.id,
      content: "Fresh sourdough loaves baked for Following integration test.",
    }),
  });
  assert.equal(createPostRes.status, 201);
  const createdPost = (await createPostRes.json()).post;

  // Before following: viewer's Following feed must NOT contain owner's post
  const beforeFollowData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert(!beforeFollowData.userPosts.some((p) => p.id === createdPost.id), "Unfollowed account posts must not appear in Following");

  // Viewer follows owner's business + first Personnel profile
  const sampleProf = persPage1.profiles[0];
  const followBizRes = await fetch(`${baseUrl}/api/social/follow`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: followerCookie },
    body: JSON.stringify({ target_key: `biz_${createdBiz.id}`, follow: true }),
  });
  assert.equal(followBizRes.status, 200);
  const followBizData = await followBizRes.json();
  assert.equal(followBizData.following, true, "POST /api/social/follow must persist business follow");
  assert.equal(followBizData.target_key, `biz_${createdBiz.id}`);

  if (sampleProf) {
    const followProfRes = await fetch(`${baseUrl}/api/social/follow`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: followerCookie },
      body: JSON.stringify({ target_key: `ep_${sampleProf.id}`, follow: true }),
    });
    assert.equal(followProfRes.status, 200);
  }

  // Reloading GET /api/social/follows confirms DB persistence
  const followsList = await (await fetch(`${baseUrl}/api/social/follows`, {
    headers: { cookie: followerCookie },
  })).json();
  assert.equal(followsList.keys[`biz_${createdBiz.id}`], true, "GET /api/social/follows must return persisted follow keys");

  // After following: viewer's Following feed returns owner's post
  const afterFollowData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert.equal(afterFollowData.authenticated, true);
  assert(afterFollowData.followingCount >= 1);
  assert(afterFollowData.userPosts.some((p) => p.id === createdPost.id), "Followed business post must appear in Following feed");

  // Owner sets privacy to Private (vis: 2) -> followers can no longer see owner's posts
  const privPrivateRes = await fetch(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: ownerCookie },
    body: JSON.stringify({ state: { priv: { vis: 2 } } }),
  });
  assert.equal(privPrivateRes.status, 200);
  const privateFollowData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert(!privateFollowData.userPosts.some((p) => p.id === createdPost.id), "Private (vis=2) owner posts must be hidden from followers");

  // Owner sets privacy to Followers only (vis: 1) -> followed viewer sees it again
  await fetch(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: ownerCookie },
    body: JSON.stringify({ state: { priv: { vis: 1 } } }),
  });
  const followersOnlyData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert(followersOnlyData.userPosts.some((p) => p.id === createdPost.id), "Followers-only (vis=1) posts must be visible to followers");

  // Unfollowing removes follow from DB and excludes posts from Following feed
  const unfollowBizRes = await fetch(`${baseUrl}/api/social/follow`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: followerCookie },
    body: JSON.stringify({ target_key: `biz_${createdBiz.id}`, follow: false }),
  });
  assert.equal(unfollowBizRes.status, 200);
  assert.equal((await unfollowBizRes.json()).following, false, "Unfollow must return following=false");
  const afterUnfollowData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert(!afterUnfollowData.userPosts.some((p) => p.id === createdPost.id), "Unfollowed business posts must be removed from Following feed");

  // Re-follow then test blocking removes follow and hides posts
  await fetch(`${baseUrl}/api/social/follow`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: followerCookie },
    body: JSON.stringify({ target_key: `biz_${createdBiz.id}`, follow: true }),
  });
  const blkRes = await fetch(`${baseUrl}/api/blocks`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: followerCookie },
    body: JSON.stringify({ entity_type: "business", entity_id: createdBiz.id, entity_key: `biz_${createdBiz.id}`, name: createdBiz.name }),
  });
  assert.equal(blkRes.status, 201);
  const afterBlockFollowData = await (await fetch(`${baseUrl}/api/social/feed?section=following&limit=20`, {
    headers: { cookie: followerCookie },
  })).json();
  assert(!afterBlockFollowData.userPosts.some((p) => p.id === createdPost.id), "Blocked business posts must be excluded from Following feed");
} finally {
  // Clean up test accounts & test user cleanly so production/dev DB stays clean
  for (const c of new Set([ownerCookie, userCookie])) {
    if (!c) continue;
    await fetch(`${baseUrl}/api/me`, {
      method: "DELETE",
      headers: { "content-type": "application/json", cookie: c },
      body: JSON.stringify({ password: "Password123!" }),
    }).catch(() => {});
  }
}

console.log(
  JSON.stringify(
    {
      pass: true,
      liveTotalCached: feed1.total,
      page1Count: feed1.items.length,
      personnelTotalProfiles: persPage1.total,
      personnelPage1Count: persPage1.profiles.length,
      personnelPage2Count: persPage2.profiles.length,
      sourcesConnected: (feed1.sources || []).filter((s) => s.status === "connected").length,
      sourcesTotal: (feed1.sources || []).length,
      lastSuccessfulSyncAt: syncStatusData.last_successful_sync_at,
      communitiesCount: commData.communities.length,
      communitiesWithVerifiedMembers: commWithMembers.length,
      ugandaCommunities: ugandaComms.length,
      bskyDetailComments: bskyDetail.comments.length,
      lemmyTechPosts: lemmyTech.posts.length,
      lemmyDetailComments: lemmyPostDetail.comments.length,
      rssCommentsStatus: rssDetail.comments_status,
      userPostsCount: (feed1.userPosts || []).length,
      placeholderPostsPreserved: bak.counts.posts,
    },
    null,
    2
  )
);

// ---------- 9. EnsureSocialTables Failure & Retry Behavior Tests ----------
import { ensureSocialTables } from "../src/socialSync.js";
{
  let initCalls = 0;
  const failingDb = {
    prepare(sql) {
      return {
        bind() { return this; },
        async run() {
          if (sql.includes("social_placeholder_backup")) {
            initCalls++;
            throw new Error("Simulated database failure during placeholder backup init");
          }
          return { success: true };
        },
        async first() { return null; },
        async all() { return { results: [] }; },
      };
    },
    async batch() { return []; },
  };

  const failingEnv = { DB: failingDb };
  let threw = false;
  try {
    await ensureSocialTables(failingEnv);
  } catch (err) {
    threw = true;
    assert(err.message.includes("Simulated database failure"), "Must throw expected initialization error");
  }
  assert.equal(threw, true, "ensureSocialTables must reject when default initialization fails");
  assert.equal(initCalls, 1, "Initialization attempted once");

  // Subsequent call should retry because database was not marked ready in _readyDbs
  let threwSecond = false;
  try {
    await ensureSocialTables(failingEnv);
  } catch {
    threwSecond = true;
  }
  assert.equal(threwSecond, true, "Failed DB must not be marked ready, allowing retry on subsequent request");
}
