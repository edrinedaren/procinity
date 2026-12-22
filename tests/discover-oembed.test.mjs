// Discover official oEmbed acquisition: TikTok / Instagram seeds reach the
// feed cache with attribution, dead posts are retired and replaced, client
// failure reports follow retry limits, and the embed endpoint serves the
// official player markup.
import assert from 'node:assert';
import {
  parseOEmbedPostUrl,
  oEmbedPostId,
  oEmbedSourceKey,
  oEmbedPosterPath,
  tiktokPlayerSrc,
  fetchTikTokOEmbed,
  fetchInstagramOEmbed,
  syncDiscoverOEmbedSources,
  reportDiscoverOEmbedUnavailable,
  getDiscoverOEmbedEmbed,
  oEmbedPosterSvg,
} from '../src/discoverOEmbed.js';
import { DISCOVER_SOCIAL_SOURCES, getDiscoverSocialPosts, sourceKey } from '../src/discoverSocialSources.js';

// --- URL parsing -----------------------------------------------------------
const tt = parseOEmbedPostUrl('https://www.tiktok.com/@shop.example/video/7709415808463686933?is_copy=1');
assert.strictEqual(tt.platform, 'tiktok');
assert.strictEqual(tt.ref, '7709415808463686933');
assert.strictEqual(tt.canonical, 'https://www.tiktok.com/@shop.example/video/7709415808463686933/');
const ig = parseOEmbedPostUrl('https://www.instagram.com/reel/DCzR5xxvNcP/');
assert.strictEqual(ig.platform, 'instagram');
assert.strictEqual(ig.ref, 'DCzR5xxvNcP');
assert.ok(!parseOEmbedPostUrl('https://www.tiktok.com/@x/live/123'));
assert.ok(!parseOEmbedPostUrl('javascript:alert(1)'));
assert.strictEqual(oEmbedPostId('tiktok', '123'), 'tiktok_123');
assert.strictEqual(oEmbedSourceKey('instagram', 'ABC'), 'oembed:instagram:ABC');
assert.strictEqual(oEmbedPosterPath('tiktok_123'), '/api/discover/social/poster/tiktok/123');
assert.ok(tiktokPlayerSrc('123').startsWith('https://www.tiktok.com/player/v1/123'));

// --- oEmbed fetchers (fake transport, real response shapes) -----------------
const REAL_TIKTOK_OEMBED = { version: '1.0', type: 'video', width: '325', height: '578', html: '<iframe src="https://www.tiktok.com/player/v1/7709415808463686933"></iframe>', provider_url: 'https://www.tiktok.com', provider_name: 'TikTok', embed_product_id: '7709415808463686933', embed_type: 'video' };
const tok = await fetchTikTokOEmbed('https://www.tiktok.com/@a/video/7709415808463686933', async () => ({ ok: true, status: 200, json: REAL_TIKTOK_OEMBED }));
assert.ok(tok.html.includes('tiktok.com/player/v1/7709415808463686933'));
assert.strictEqual((await fetchTikTokOEmbed('x', async () => ({ ok: false, status: 404, json: null }))).permanent, true);
await assert.rejects(fetchTikTokOEmbed('x', async () => ({ ok: false, status: 500, json: null })));

const igOk = await fetchInstagramOEmbed('https://www.instagram.com/reel/ABC/', '', async (url) => ({ ok: true, status: 200, json: { html: '<blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/reel/ABC/"><img src="https://scontent.cdninstagram.com/v/t123.jpg"></blockquote>', author_name: 'Olives Kampala' } }));
assert.strictEqual(igOk.authorName, 'Olives Kampala');
assert.ok(igOk.html.includes('instagram-media'));
// Authorization problems read as "awaiting authorization", not dead.
assert.strictEqual((await fetchInstagramOEmbed('u', '', async () => ({ ok: false, status: 400, json: { error: { code: 190 } } }))).needsAuth, true);
assert.strictEqual((await fetchInstagramOEmbed('u', '', async () => ({ ok: false, status: 404, json: null }))).permanent, true);

// --- In-memory D1 covering both social tables --------------------------------

// Placeholder-count validator: every bound statement must have exactly as
// many SQL placeholders (outside string literals) as supplied arguments, and
// every INSERT must carry one value per declared column. Added after review
// caught a 6-placeholder/7-arg tombstone INSERT that the fake DB silently
// accepted — real D1 would have rejected it in production.
function validateSqlArgs(sql, args) {
  const noLiterals = String(sql).replace(/'(?:[^']*)'/g, "''");
  const ph = (noLiterals.match(/\?/g) || []).length;
  if (ph !== args.length) throw new Error('placeholder mismatch: ' + ph + ' placeholders vs ' + args.length + ' args :: ' + String(sql).slice(0, 140));
  const ins = noLiterals.match(/INSERT\s+(?:OR\s+\w+\s+INTO|INTO)\s+\w+\s*\(([^)]*)\)\s*(?:[\s\S]*?VALUES\s*\(([^)]*)\))?/i);
  if (ins && ins[2] != null) {
    const cols = ins[1].split(',').length;
    const vals = ins[2].split(',').length;
    if (cols !== vals) throw new Error('INSERT value mismatch: ' + cols + ' columns vs ' + vals + ' values :: ' + String(sql).slice(0, 140));
  }
}

function fakeDb() {
  const oembed = new Map();
  const posts = new Map();
  const stmt = (sql, args = []) => ({
    bind: (...a) => { validateSqlArgs(sql, a); return stmt(sql, a); },
    async run() {
      return apply(sql, args);
    },
    async first() {
      if (/FROM discover_oembed_posts WHERE id=\?/i.test(sql)) return oembed.get(String(args[0])) || null;
      if (/FROM discover_social_posts WHERE id=\?/i.test(sql)) return posts.get(String(args[0])) || null;
      await apply(sql, args);
      return null;
    },
    async all() {
      if (/FROM discover_oembed_posts/i.test(sql) && !/WHERE/i.test(sql)) return { results: [...oembed.values()] };
      if (/FROM discover_social_posts/i.test(sql)) return { results: [...posts.values()].sort((a, b) => b.created_at - a.created_at) };
      throw new Error('no such table: ' + sql.slice(0, 60));
    },
  });
  async function apply(sql, args) {
    if (/^CREATE /i.test(sql)) return {};
    if (/dead=1, ok=0, checked_at=excluded/i.test(sql)) { const [id] = args; const e = oembed.get(id) || { id, platform: '', post_url: '', name: args[3], category: args[4], location: args[5], caption: '', image: '', embed_html: '', author_url: '', ok: 0, fails: 0 }; e.dead = 1; e.checked_at = args[6]; oembed.set(id, e); return {}; }
    if (/INTO discover_oembed_posts/i.test(sql)) {
      const [id, platform, post_url, name, category, location, caption, image, embed_html, author_url, checked_at] = args;
      oembed.set(id, { id, platform, post_url, name, category, location, caption, image, embed_html, author_url, checked_at, ok: 1, fails: 0, dead: 0 });
      return {};
    }
    if (/UPDATE discover_oembed_posts SET checked_at=\?, ok=0, fails=\?/i.test(sql)) { const r = oembed.get(String(args[2])); if (r) { r.checked_at = args[0]; r.ok = 0; r.fails = args[1]; } return {}; }
    if (/UPDATE discover_oembed_posts SET checked_at=\?, ok=0 WHERE/i.test(sql)) { const r = oembed.get(String(args[1])); if (r) { r.checked_at = args[0]; r.ok = 0; } return {}; }
    if (/SET dead=1, ok=\?/i.test(sql)) { const r = oembed.get(String(args[2])); if (r) { r.dead = 1; r.ok = args[0]; r.checked_at = args[1]; } return {}; }
    if (/SET fails=\?, ok=0, checked_at=0/i.test(sql)) { const r = oembed.get(String(args[1])); if (r) { r.fails = args[0]; r.ok = 0; r.checked_at = 0; } return {}; }
    if (/SET embed_html=\?/i.test(sql)) { const r = oembed.get(String(args[2])); if (r) { r.embed_html = args[0]; r.checked_at = args[1]; r.ok = 1; r.fails = 0; } return {}; }
    if (/DELETE FROM discover_social_posts WHERE source_key LIKE/i.test(sql)) {
      for (const [k, v] of [...posts]) if (String(v.source_key || '').startsWith('oembed:') && !args.includes(v.source_key)) posts.delete(k);
      return {};
    }
    if (/DELETE FROM discover_social_posts/i.test(sql)) { posts.delete(String(args[0])); return {}; }
    if (/INTO discover_social_posts/i.test(sql)) {
      const [id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at] = args;
      posts.set(id, { id, platform, source_key, business_name, category, location, caption, image, link, created_at, fetched_at });
      return {};
    }
    if (/INTO discover_social_sync/i.test(sql)) return {};
    throw new Error('unhandled sql: ' + sql.slice(0, 80));
  }
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return []; }, oembed, posts };
}

// Seed-driven transport: TikTok posts validate; one Instagram post is gone.
const DEAD_IG = oEmbedPostId('instagram', 'DelrYPFhcTB');
const fakeFetch = async (url) => {
  if (url.includes('tiktok.com/oembed')) return { ok: true, status: 200, json: REAL_TIKTOK_OEMBED };
  if (url.includes('DelrYPFhcTB')) return { ok: false, status: 404, json: null };
  return { ok: true, status: 200, json: { html: '<blockquote class="instagram-media"><img src="https://scontent.cdninstagram.com/v/t45.jpg"></blockquote>', author_name: 'Airelles' } };
};

const db = fakeDb();
const r1 = await syncDiscoverOEmbedSources({ DB: db, INSTAGRAM_OEMBED_TOKEN: '' }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
assert.strictEqual(r1.checked, 46);
assert.ok(r1.ok >= 44, 'verified posts publish, got ' + r1.ok);
assert.strictEqual(r1.dead, 1, 'the deleted Instagram post is retired');
assert.ok(!db.posts.has(DEAD_IG), 'retired post removed from the feed cache');
const liveTikTok = [...db.posts.values()].find((p) => p.platform === 'tiktok');
assert.ok(liveTikTok, 'a TikTok post reached the feed cache');
assert.ok(liveTikTok.caption === '' || !/Business (?:video|post) on/.test(liveTikTok.caption), 'captions are never invented');
assert.ok(liveTikTok.source_key.startsWith('oembed:'));
assert.ok(liveTikTok.link.startsWith('https://www.tiktok.com/'));
assert.ok(liveTikTok.business_name.startsWith('@'), 'handle attribution preserved');
assert.ok(liveTikTok.image.startsWith('/api/discover/social/poster/'), 'no-thumbnail posts get the first-party poster');

// The full feed merge serves the oEmbed post (name is displayable, image allowed).
const merged = await getDiscoverSocialPosts({ DB: db });
assert.ok(merged.some((p) => p.id === liveTikTok.id), 'oEmbed post survives the feed merge');

// Sync respects the refresh interval instead of rechecking everything.
const r2 = await syncDiscoverOEmbedSources({ DB: db }, { maxSources: 10, fetchImpl: fakeFetch });
assert.strictEqual(r2.checked, 0);

// --- Client failure reports: transient retries, permanent retires -----------
const db2 = fakeDb();
await syncDiscoverOEmbedSources({ DB: db2 }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
const liveId = [...db2.posts.keys()].find((k) => k.startsWith('tiktok_'));
const rep1 = await reportDiscoverOEmbedUnavailable({ DB: db2 }, { id: 'disc_post_soc_' + liveId, reason: 'network_error' });
assert.strictEqual(rep1.retry, true);
assert.ok(db2.posts.has(liveId), 'transient failure keeps the post cached');
for (let i = 0; i < 3; i++) await reportDiscoverOEmbedUnavailable({ DB: db2 }, { id: liveId, reason: 'network_error' });
assert.ok(!db2.posts.has(liveId), 'repeated failures retire the post (retry limit)');
const repDead = await reportDiscoverOEmbedUnavailable({ DB: db2 }, { id: liveId, reason: 'embed_timeout' });
assert.strictEqual(repDead.replaced, true, 'already-dead posts are reported replaced, not retried');

// --- In-app viewer endpoint --------------------------------------------------
const emb = await getDiscoverOEmbedEmbed({ DB: fakeDb() }, { platform: 'tiktok', ref: '7709415808463686933' });
assert.ok(emb.ok && emb.html.includes('tiktok.com/player/v1/7709415808463686933'), 'official TikTok player served');
const bad = await getDiscoverOEmbedEmbed({ DB: fakeDb() }, { platform: 'tiktok', ref: '../etc' });
assert.strictEqual(bad.ok, false);
assert.ok(oEmbedPosterSvg({ platform: 'tiktok', name: '@shop', category: 'Shops' }).includes('@shop'));

// Seeds joined the active source list (so the feed cache serves them).
assert.ok(DISCOVER_SOCIAL_SOURCES.some((s) => s.oembed && s.platform === 'tiktok'));
assert.ok(DISCOVER_SOCIAL_SOURCES.some((s) => s.oembed && s.platform === 'instagram'));

// --- Registered vs unregistered vs obsolete oEmbed source keys --------------
// Removing a seed from the catalog must drop its cached post from Discover
// (read filter) and purge the stale row (growth guard), without touching
// registered oEmbed rows or normal RSS rows.
const db3 = fakeDb();
await syncDiscoverOEmbedSources({ DB: db3 }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
const regId = [...db3.posts.keys()].find((k) => k.startsWith('tiktok_'));
assert.ok(regId, 'a registered oEmbed row exists in the feed cache');
db3.posts.set('legacy_rss_1', { id: 'legacy_rss_1', platform: 'youtube', source_key: sourceKey(DISCOVER_SOCIAL_SOURCES[0]), business_name: 'RSS Biz', category: '', location: '', caption: '', image: 'https://i.ytimg.com/vi/abc/maxresdefault.jpg', link: 'https://www.youtube.com/watch?v=abc', created_at: 1 });
db3.posts.set('instagram_999obsolete', { id: 'instagram_999obsolete', platform: 'instagram', source_key: 'oembed:instagram:999obsolete', business_name: 'Removed Seed', category: '', location: '', caption: '', image: '/api/discover/social/poster/instagram/999obsolete', link: 'https://www.instagram.com/reel/999obsolete/', created_at: 2 });
const merged3 = await getDiscoverSocialPosts({ DB: db3 });
assert.ok(merged3.some((p) => p.id === regId), 'registered oEmbed post still served');
assert.ok(merged3.some((p) => p.id === 'legacy_rss_1'), 'normal RSS behaviour unchanged');
assert.ok(!merged3.some((p) => p.id === 'instagram_999obsolete'), 'unregistered oEmbed key filtered out of the feed');
// The sync purges stale oEmbed cache rows even when nothing was due for re-check.
await syncDiscoverOEmbedSources({ DB: db3 }, { maxSources: 1, fetchImpl: fakeFetch });
assert.ok(!db3.posts.has('instagram_999obsolete'), 'stale oEmbed cache row purged');
assert.ok(db3.posts.has(regId), 'registered oEmbed rows survive the purge');
assert.ok(db3.posts.has('legacy_rss_1'), 'RSS rows survive the purge');

// --- Monitor revival: bot-walled tombstones recover; verified deaths stay dead ----
// A row tombstoned WITHOUT ever verifying (old bot-wall bug) is re-checked and,
// when the platform answers 200 again, returns to the feed cache.
const db4 = fakeDb();
await syncDiscoverOEmbedSources({ DB: db4 }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
const victim = [...db4.oembed.entries()].find(([id, r]) => id.startsWith('tiktok_'));
victim[1].dead = 1; victim[1].ok = 0; db4.posts.delete(victim[0]);
const revived = await syncDiscoverOEmbedSources({ DB: db4 }, { maxSources: 50, force: true, fetchImpl: fakeFetch });
assert.strictEqual(db4.oembed.get(victim[0]).dead, 0, 'bot-walled tombstone is revived by the monitor');
assert.ok(db4.posts.has(victim[0]), 'revived post returns to the feed cache');
assert.ok(revived.dead >= 1, 'permanently gone posts are still counted dead, got ' + revived.dead);
// A post that verified live and then died is never re-checked (stays retired).
const gone = [...db4.oembed.entries()].find(([id, r]) => id.startsWith('tiktok_') && id !== victim[0]);
gone[1].dead = 1; gone[1].ok = 1; db4.posts.delete(gone[0]);
const fetchedUrls = [];
await syncDiscoverOEmbedSources({ DB: db4 }, { maxSources: 50, force: true, fetchImpl: async (u) => { fetchedUrls.push(String(u)); return { ok: false, status: 404, json: null }; } });
assert.ok(!fetchedUrls.some((u) => u.includes(gone[1].post_url)), 'verified-then-dead posts are never re-checked');
assert.strictEqual(db4.oembed.get(gone[0]).dead, 1, 'verified death stays retired');
assert.ok(!db4.posts.has(gone[0]), 'verified-then-dead post stays out of the feed');

console.log('discover-oembed: all assertions passed');
