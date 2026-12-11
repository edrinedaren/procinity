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

// External Bluesky card with apostrophe/quote edge case should safely escape via data-* attrs and omit invented likes/comments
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
});
assert(renderedBsky.includes("Open on Bluesky"), "External Bluesky card must link to original post");
assert(renderedBsky.includes("data-share-title="), "Must use safe data-* share attribute");
assert(!renderedBsky.includes(" likes"), "External card must not invent fake likes counts");

// Personnel profile card tests (professional profiles, not social posts)
sandbox.S.field = "Main";
const persHtmlMain = sandbox.persView(() => true);
assert(persHtmlMain.includes("Brian Walker"), "Personnel must display genuine professional profiles");
assert(persHtmlMain.includes("Lawyer"), "Must display person's occupation/title");
assert(persHtmlMain.includes("Kampala"), "Must display person's location");
assert(persHtmlMain.includes('data-m="0"'), "Must include Message button for profile");
assert(persHtmlMain.includes('data-f="p0"'), "Must include Follow button for profile");
assert(!persHtmlMain.includes("Open on Bluesky"), "Personnel must not display Bluesky posts as profiles");
assert(!persHtmlMain.includes("data-ext-personnel"), "Personnel must not render external social post cards");

// Personnel category filters
assert(persHtmlMain.includes("Lawyers"), "Personnel must include Lawyers filter chip");
assert(persHtmlMain.includes("Photographers"), "Personnel must include Photographers filter chip");
assert(persHtmlMain.includes("Chefs"), "Personnel must include Chefs filter chip");
assert(persHtmlMain.includes("Butchers"), "Personnel must include Butchers filter chip");
assert(persHtmlMain.includes("Designers"), "Personnel must include Designers filter chip");

// Filtering by category (e.g. Lawyers)
sandbox.S.field = "Lawyers";
const persHtmlLawyers = sandbox.persView(() => true);
assert(persHtmlLawyers.includes("Brian Walker"), "Lawyers category must display Lawyer profile");
assert(!persHtmlLawyers.includes("Ethan Brooks"), "Lawyers category must filter out Photographer profile");
sandbox.S.field = "Main";

// Communities card tests (organized community cards, not individual posts or handles)
sandbox.S.cs = 0; // For you
const commHtmlForYou = sandbox.commView();
assert(commHtmlForYou.includes("Kampala Chefs Network"), "Communities For You must display community name as main heading");
assert(commHtmlForYou.includes("Recipes, sourcing tips and kitchen jobs"), "Must display short relevant description");
assert(commHtmlForYou.includes("1.2k members"), "Must show member count");
assert(commHtmlForYou.includes("toggleCommJoin(0)"), "Must bind join toggle with community index");
assert(!commHtmlForYou.includes("data-ext-comm"), "Communities must not render external social post cards");
assert(!commHtmlForYou.includes("Open on Bluesky"), "Communities must not display external Bluesky posts");
assert(!commHtmlForYou.includes("@"), "Must not display publisher or channel handle underneath community name");

// Communities Joined tab
sandbox.S.cs = 1; // Joined
sandbox.S.cj = { 0: true };
const commHtmlJoined = sandbox.commView();
assert(commHtmlJoined.includes("Kampala Chefs Network"), "Joined tab must display joined communities");
assert(commHtmlJoined.includes("Joined"), "Joined communities must show Joined state button");

// Communities Discover tab
sandbox.S.cs = 2; // Discover
const commHtmlDiscover = sandbox.commView();
assert(commHtmlDiscover.includes("Explore communities by topic"), "Discover tab must show organized topic discovery");
assert(commHtmlDiscover.includes("Recommended for you"), "Discover tab must show recommended section");
assert(commHtmlDiscover.includes("Most popular"), "Discover tab must show most popular section");
sandbox.S.cs = 0;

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

// ---------- 5. Live Server Personnel & Communities Feeds Checks ----------
const persRes = await fetch(`${baseUrl}/api/social/feed?section=personnel&limit=10`);
assert.equal(persRes.status, 200, "Personnel feed must return 200");
const persData = await persRes.json();
assert.equal(persData.ok, true);
assert(persData.items.length > 0, "Personnel feed must return genuine verified professional posts");
for (const p of persData.items) {
  assert(p.original_url.startsWith("https://bsky.app/"), `Professional post original URL must be Bluesky: ${p.original_url}`);
  assert(p.author_name && p.author_handle, "Professional posts must preserve author name and handle");
  assert(p.role, "Professional posts must include verified professional headline/role");
}

const commRes = await fetch(`${baseUrl}/api/social/feed?section=community&limit=10`);
assert.equal(commRes.status, 200, "Communities feed must return 200");
const commData = await commRes.json();
assert.equal(commData.ok, true);
assert(commData.items.length > 0, "Communities feed must return genuine public community discussions");
assert(Array.isArray(commData.communities) && commData.communities.length >= 10, "Communities endpoint must return verified communities list");
for (const c of commData.items) {
  assert(c.original_url.startsWith("https://bsky.app/"), `Community post URL must be Bluesky: ${c.original_url}`);
  assert(c.community_name, "Community posts must preserve community name");
}

console.log(
  JSON.stringify(
    {
      pass: true,
      liveTotalCached: feed1.total,
      page1Count: feed1.items.length,
      sourcesConnected: (feed1.sources || []).filter((s) => s.status === "connected").length,
      sourcesTotal: (feed1.sources || []).length,
      userPostsCount: (feed1.userPosts || []).length,
      placeholderPostsPreserved: bak.counts.posts,
    },
    null,
    2
  )
);
