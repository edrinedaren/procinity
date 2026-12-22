// Discover social sources: YouTube + Pinterest posts and bookings inventory
// must reach the Discover feed as extra businesses and posts.
import assert from 'node:assert';
import {
  DISCOVER_SOCIAL_SOURCES,
  parseYouTubeFeed,
  parsePinterestFeed,
  syncDiscoverSocialSources,
  sourceKey,
} from '../src/discoverSocialSources.js';
import { buildDiscoverBusinessGroups, getDiscoverFeed } from '../src/discoverProvider.js';

const ytXml = (n) => '<feed><title>Chan</title>' + Array.from({ length: n }, (_, i) =>
  `<entry><id>yt:video:vid${i}abcdefg</id><yt:videoId>vid${i}abcdefg</yt:videoId><title>Promo &amp; offer ${i}</title><published>2026-12-${String(10 + i).padStart(2, '0')}T10:00:00+00:00</published></entry>`).join('') + '</feed>';
const pinXml = (user, n) => '<rss><channel><title>P</title>' + Array.from({ length: n }, (_, i) =>
  `<item><title>Pin ${i}</title><link>https://www.pinterest.com/pin/${user}${i}99/</link><description>&lt;a href="x"&gt;&lt;img src="https://i.pinimg.com/236x/aa/bb/${user}${i}.jpg"&gt;&lt;/a&gt;</description><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate></item>`).join('') + '</channel></rss>';

// Parsers
const yt = parseYouTubeFeed(ytXml(3), { ref: 'UCx', name: 'Biz A', category: 'Shops' });
assert.strictEqual(yt.length, 3);
assert.strictEqual(yt[0].image, 'https://i.ytimg.com/vi/vid0abcdefg/maxresdefault.jpg');
assert.strictEqual(yt[0].caption, 'Promo & offer 0');
assert.ok(yt[0].createdAt > 0);
const pins = parsePinterestFeed(pinXml('user', 2), { ref: 'user', name: 'Biz B', category: 'Boutiques' });
assert.strictEqual(pins.length, 2);
assert.ok(pins[0].image.startsWith('https://i.pinimg.com/originals/'), 'pin image upgraded to large size');
assert.ok(pins[0].link.includes('/pin/'));

// Minimal in-memory D1 for the two social tables; every other table fails
// (the provider treats that as "no rows").
function fakeDb() {
  const posts = new Map();
  const sync = new Map();
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async run() {
      if (/^CREATE /i.test(sql)) return {};
      if (/^DELETE FROM discover_social_posts/i.test(sql)) { for (const [k, v] of posts) if (v.source_key === args[0]) posts.delete(k); return {}; }
      if (/INTO discover_social_posts/i.test(sql)) {
        const [id, platform, source_key, business_name, category, location, caption, image, link, created_at] = args;
        posts.set(id, { id, platform, source_key, business_name, category, location, caption, image, link, created_at });
        return {};
      }
      if (/INTO discover_social_sync/i.test(sql)) { sync.set(args[0], { source_key: args[0], synced_at: args[1] }); return {}; }
      throw new Error('no such table');
    },
    async all() {
      if (/FROM discover_social_posts/i.test(sql)) return { results: [...posts.values()].sort((a, b) => b.created_at - a.created_at) };
      if (/FROM discover_social_sync/i.test(sql)) return { results: [...sync.values()] };
      throw new Error('no such table');
    },
    async first() { throw new Error('no such table'); },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return []; }, posts, sync };
}

const calls = [];
const fakeFetch = async (url) => {
  calls.push(url);
  const body = url.includes('youtube.com') ? ytXml(15).replace(/vid(\d+)abcdefg/g, (_, i) => `v${calls.length}x${i}abcdefg`) : pinXml('u' + calls.length, 10);
  return { ok: true, status: 200, text: async () => body };
};

const env = { DB: fakeDb() };
const before = await buildDiscoverBusinessGroups({}, {});
assert.ok(before.report.bookingsListings >= 30, 'bookings inventory adds businesses, got ' + before.report.bookingsListings);
assert.ok(before.groups.length >= before.report.directoryListings + 30);

// Each sync run only touches a few sources (subrequest budget).
const r1 = await syncDiscoverSocialSources(env, { maxSources: 4, fetchImpl: fakeFetch });
assert.strictEqual(r1.synced, 4);
assert.strictEqual(calls.length, 4);
// The next run moves on to sources that were not synced yet.
const rssSources = DISCOVER_SOCIAL_SOURCES.filter((s) => !s.oembed);
await syncDiscoverSocialSources(env, { maxSources: DISCOVER_SOCIAL_SOURCES.length, fetchImpl: fakeFetch });
assert.strictEqual(calls.length, rssSources.length, 'fresh sources are not refetched');
assert.strictEqual(new Set(calls).size, calls.length);
assert.strictEqual(env.DB.sync.size, rssSources.length);

const after = await buildDiscoverBusinessGroups(env, {});
assert.ok(after.report.socialPosts >= 150, 'social posts reach Discover, got ' + after.report.socialPosts);
assert.ok(after.report.socialBusinesses >= 10, 'social businesses reach Discover, got ' + after.report.socialBusinesses);
const mtn = after.groups.find((g) => g.name === 'MTN Uganda');
assert.ok(mtn && mtn.items.length > 1, 'a business carries several social posts');
assert.ok(mtn.items.every((it) => it.kind === 'photo' && it.img && it.contact.website), 'social posts render as photo posts linking to the source');
assert.ok(mtn.items.some((it) => it.source === 'youtube') && mtn.items.some((it) => it.source === 'pinterest'), 'one business merges its YouTube and Pinterest posts');

// A failing source keeps its previously cached posts.
const kept = env.DB.posts.size;
await syncDiscoverSocialSources(env, { maxSources: 2, force: true, fetchImpl: async () => ({ ok: false, status: 500, text: async () => '' }) });
assert.strictEqual(env.DB.posts.size, kept);

const feed = await getDiscoverFeed(env, { seed: 7, limit: 60 });
assert.ok(feed.ok && feed.items.length === 60, 'feed fills a full page');
assert.ok(feed.items.some((it) => String(it.id).startsWith('disc_post_soc_')), 'feed page includes social posts');
assert.ok(feed.pool.businesses >= 90, 'Discover pool has many businesses, got ' + feed.pool.businesses);

console.log('discover-social-sources: ok', after.report, 'businesses', feed.pool.businesses);

// Business-relevance: generic entertainment captions are dropped from search feeds.
import { parseYouTubeSearchHtml as pYSH } from '../src/discoverSocialSources.js';
const mixedHtml = '<scr' + 'ipt>var ytInitialData = ' + JSON.stringify({
  contents: [{ videoRenderer: { videoId: 'biz1234567', title: { runs: [{ text: 'New menu launch at our Kampala restaurant' }] }, ownerText: { runs: [{ text: 'Kampala Kitchen' }] } } },
              { videoRenderer: { videoId: 'vlog1234567', title: { runs: [{ text: 'MY DAILY VLOG #12 funny moments' }] }, ownerText: { runs: [{ text: 'Random Blogger' }] } } }]
}) + ';<\/scr' + 'ipt>';
const mixed = pYSH(mixedHtml, { platform: 'youtube_search', ref: 'Kampala restaurant food', name: 'x', category: 'Restaurants', loc: 'Kampala' });
assert.strictEqual(mixed.length, 1, 'entertainment caption filtered, business caption kept: ' + JSON.stringify(mixed.map((m2) => m2.caption)));
assert.strictEqual(mixed[0].id, 'youtube_biz1234567');
console.log('discover-social-sources: relevance filter ok');
