import test from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeSearchHtml } from "../src/discoverSocialSources.js";

const page = (items) => "<script>var ytInitialData = " + JSON.stringify({ contents: { list: items.map((v) => ({ videoRenderer: v })) } }) + ";</script>";
const src = { platform: "youtube_search", ref: "phones for sale Kampala", name: "Phones for sale", category: "Shops", loc: "Uganda" };

test("seller search posts are credited to the person who posted them", () => {
  const now = Date.UTC(2026, 11, 22);
  const posts = parseYouTubeSearchHtml(page([
    { videoId: "abcdefghijk", title: { runs: [{ text: "iPhone 12 for sale, call 0700" }] }, ownerText: { runs: [{ text: "Sarah Phones" }] }, publishedTimeText: { simpleText: "2w ago" } },
    { videoId: "abcdefghijk", title: { runs: [{ text: "duplicate" }] }, ownerText: { runs: [{ text: "Sarah Phones" }] } },
    { videoId: "zyxwvutsrqp", title: { simpleText: "Sofa sets on offer" }, longBylineText: { runs: [{ text: "Kato Furniture" }] }, publishedTimeText: { simpleText: "3 days ago" } },
    { videoId: "nonameposts", title: { simpleText: "No seller" } },
  ]), src, now);
  assert.equal(posts.length, 2);
  assert.deepEqual(posts.map((p) => p.name), ["Sarah Phones", "Kato Furniture"]);
  assert.equal(posts[0].link, "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(posts[0].category, "Shops");
  assert.equal(posts[0].createdAt, now - 14 * 864e5);
  assert.equal(posts[1].createdAt, now - 3 * 864e5);
});

test("a page without results gives no posts", () => {
  assert.deepEqual(parseYouTubeSearchHtml("<html>blocked</html>", src), []);
});
