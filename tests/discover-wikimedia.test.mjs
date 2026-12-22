// Discover Wikimedia Commons photo source: parsing/filtering (open licenses
// only, high resolution only), cache writes, feed-merge integration, and the
// instant oEmbed seed bootstrap.
import assert from 'node:assert';
import {
  parseWikimediaResponse,
  wikimediaSourceKey,
  syncWikimediaSources,
} from '../src/discoverWikimediaSources.js';
import { ensureDiscoverOEmbedSeeded } from '../src/discoverOEmbed.js';
import { getDiscoverSocialPosts } from '../src/discoverSocialSources.js';

const SRC = { ref: '"Kampala" market filetype:bitmap', name: 'Kampala food & markets', category: 'Restaurants', loc: 'Kampala, Uganda' };

function commonsJson(n, overrides = {}, base = 1000) {
  const pages = {};
  for (let i = 0; i < n; i++) {
    const o = typeof overrides === 'function' ? (overrides(i) || {}) : overrides;
    pages['p' + i] = {
      pageid: base + i,
      title: 'File:Kampala market ' + i + '.jpg',
      imageinfo: [{
        url: 'https://upload.wikimedia.org/wikipedia/commons/full_' + i + '.jpg',
        thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb_' + i + '.jpg',
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:Kampala_market_' + i + '.jpg',
        mime: 'image/jpeg', width: 1600, height: 1067,
        extmetadata: {
          Artist: { value: 'Photographer ' + i },
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          ObjectName: { value: 'Fresh produce stall' },
        },
        ...o,
      }],
    };
  }
  return { query: { pages } };
}

// --- Parsing: open licenses, high resolution, attribution preserved ---------
const posts = parseWikimediaResponse(commonsJson(3), SRC);
assert.strictEqual(posts.length, 3);
assert.ok(posts[0].image.startsWith('https://upload.wikimedia.org/'));
assert.strictEqual(posts[0].platform, 'wikimedia');
assert.strictEqual(posts[0].name, SRC.name, 'photo is grouped under its Discover source');
assert.ok(posts[0].caption.includes('Photographer 0'), 'photographer attribution preserved in caption');
assert.ok(posts[0].caption.includes('CC BY-SA 4.0'), 'license preserved in caption');
assert.ok(posts[0].link.includes('commons.wikimedia.org'));
assert.strictEqual(posts[0].sourceKey, wikimediaSourceKey(SRC));

// Non-commercial / no-derivative licenses are excluded (commercial app safety).
const filtered = parseWikimediaResponse(commonsJson(3, (i) => i === 0
  ? { extmetadata: { Artist: { value: 'X' }, LicenseShortName: { value: 'CC BY-NC 4.0' } } }
  : i === 1
    ? { extmetadata: { Artist: { value: 'Y' }, LicenseShortName: { value: 'CC BY-ND 4.0' } } }
    : { width: 500 }), SRC);
assert.strictEqual(filtered.length, 0, 'NC/ND/small images filtered out');

// --- Sync writes into the shared feed cache ----------------------------------
function fakeDb() {
  const posts = new Map(); const wmSync = new Map();
  const oembedIds = new Set();
  const stmt = (sql, args = []) => ({
    bind: (...a) => { 
      const noLit = String(sql).replace(/'(?:[^']*)'/g, "''");
      const ph = (noLit.match(/\?/g) || []).length;
      if (ph !== a.length) throw new Error('placeholder mismatch: ' + ph + ' vs ' + a.length);
      return stmt(sql, a);
    },
    async run() { return apply(sql, args); },
    async first() {
      if (/COUNT\(\*\)/i.test(sql)) return { n: wmSync.size };
      if (/FROM discover_oembed_posts WHERE id=\?/i.test(sql)) return oembedIds.has(String(args[0])) ? { id: String(args[0]) } : null;
      return null;
    },
    async all() {
      if (/FROM discover_wikimedia_sync/i.test(sql)) return { results: [...wmSync.values()] };
      if (/FROM discover_social_posts/i.test(sql)) return { results: [...posts.values()].sort((a, b) => b.created_at - a.created_at) };
      throw new Error('no such table');
    },
  });
  async function apply(sql, args) {
    if (/^CREATE /i.test(sql)) return {};
    if (/DELETE FROM discover_social_posts WHERE source_key=\?/i.test(sql)) { for (const [k, v] of [...posts]) if (v.source_key === args[0]) posts.delete(k); return {}; }
    if (/INTO discover_wikimedia_sync/i.test(sql)) { wmSync.set(args[0], { source_key: args[0] }); return {}; }
    if (/INTO discover_oembed_posts/i.test(sql)) { oembedIds.add(String(args[0])); return {}; }
    if (/INTO discover_social_posts/i.test(sql)) {
      const [id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at] = args;
      posts.set(id, { id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at });
      return {};
    }
    throw new Error('unhandled sql: ' + String(sql).slice(0, 80));
  }
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return []; }, posts, wmSync };
}

const db = fakeDb();
let fetchCall = 0;
const fakeFetch = async () => ({ ok: true, status: 200, json: async () => commonsJson(12, {}, ++fetchCall * 10000) });
const rep = await syncWikimediaSources({ DB: db }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
assert.strictEqual(rep.synced, 24, 'all 24 sources sync under force, got ' + rep.synced);
assert.strictEqual(rep.posts, 288, '24 sources x 12 posts, got ' + rep.posts);
assert.ok(db.posts.size === 288, 'commons posts cached');

// The merged feed serves them alongside YouTube/Pinterest/oEmbed rows.
const merged = await getDiscoverSocialPosts({ DB: db });
assert.strictEqual(merged.filter((p) => p.platform === 'wikimedia').length, 288);

// --- Instant oEmbed bootstrap: no network, idempotent ------------------------
const db2 = fakeDb();
const s1 = await ensureDiscoverOEmbedSeeded({ DB: db2 });
assert.strictEqual(s1.seeded, 46, 'all seeds published instantly, got ' + s1.seeded);
const s2 = await ensureDiscoverOEmbedSeeded({ DB: db2 });
assert.strictEqual(s2.seeded, 0, 'bootstrap is idempotent');
assert.ok(db2.posts.size === 46, 'oEmbed posts reached the feed cache');
const again = await getDiscoverSocialPosts({ DB: db2 });
assert.strictEqual(again.filter((p) => p.platform === 'tiktok' || p.platform === 'instagram').length, 46);

console.log('discover-wikimedia: all assertions passed');