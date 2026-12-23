import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { getDiscoverFeed } from '../src/discoverProvider.js';
import { discoverSocialLink } from '../src/discoverSocialSources.js';
import { rankDiscoverFeed } from '../src/discoverFeed.js';

const platforms = ['tiktok', 'instagram', 'youtube', 'pinterest'];
const linkFor = (platform, id) => ({
  tiktok: `https://www.tiktok.com/@example/video/${id}`,
  instagram: `https://www.instagram.com/reel/${id}/`,
  youtube: `https://www.youtube.com/watch?v=${id}`,
  pinterest: `https://www.pinterest.com/pin/${id}/`,
})[platform];

function fixture() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0021_discover_approved_social_posts.sql', import.meta.url), 'utf8'));
  const put = sql.prepare('INSERT INTO discover_approved_social_posts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  platforms.forEach((p, pi) => {
    for (let i = 0; i < (pi === 2 ? 250 : 55); i++) {
      const name = `Fixture ${p} ${i}`;
      const ref = (p === 'youtube' ? 'video' : '') + String(100000 + i);
      put.run(p, ref, name, 'Shops', 'Kampala', 'Post', `https://i.pinimg.com/test/${p}/${i}.jpg`, linkFor(p, ref), i, 1);
    }
  });
  put.run('instagram', 'shared', 'Fixture tiktok 50', 'Shops', 'Kampala', 'Second platform', 'https://i.pinimg.com/test/shared.jpg', linkFor('instagram', 'shared'), 1, 1);
  put.run('instagram', 'private', 'Unapproved business', 'Shops', '', 'Unapproved', 'https://i.pinimg.com/test/private.jpg', linkFor('instagram', 'private'), 1, 0);
  put.run('instagram', 'invalid', 'Invalid business', 'Shops', '', 'Invalid', 'https://i.pinimg.com/test/invalid.jpg', 'https://www.instagram.com.example/reel/invalid/', 1, 1);
  const prepare = (query, args = []) => ({
    bind: (...a) => prepare(query, a),
    all: async () => ({ results: sql.prepare(query).all(...args) }),
    run: async () => sql.prepare(query).run(...args),
  });
  return { sql, env: { DISCOVER_CURATED_POSTS: 'off', DB: { prepare, batch: async (stmts) => Promise.all(stmts.map((s) => s.run())) } } };
}

test('Discover excludes TikTok and Instagram embeds while supported platforms paginate', async () => {
  const { sql, env } = fixture();
  try {
    const visiblePlatforms = ['pinterest', 'procinity'];
    const seen = [], seenItems = [], sources = new Set(), seenBusinesses = new Set();
    let firstRepeatAfter = null;
    for (let page = 0; page < 18; page++) {
      const result = await getDiscoverFeed(env, { seed: 42, seen, seenItems, limit: 24 });
      assert.equal(result.pool.businesses, 182);
      assert.ok(result.items.every((it) => ['photo', 'listing'].includes(it.kind)));
      if (!page) {
        assert.deepEqual(Object.keys(result.stats.bySource).sort(), [...visiblePlatforms].sort());
        assert.ok(result.stats.bySource.pinterest > 0, 'remaining supported source appears on the first page');
      }
      for (const item of result.items) {
        assert.ok(!seenItems.includes(item.id));
        if (seenBusinesses.has(item.bizKey) && firstRepeatAfter === null) firstRepeatAfter = seenBusinesses.size;
        seenBusinesses.add(item.bizKey);
        seen.push(item.bizKey);
        seenItems.push(item.id);
        sources.add(item.source || 'procinity');
      }
      if (!result.hasMore) break;
    }
    assert.equal(new Set(seen).size, seenBusinesses.size);
    if (firstRepeatAfter !== null) assert.equal(firstRepeatAfter, seenBusinesses.size, 'new businesses come first');
    assert.deepEqual([...sources].sort(), [...visiblePlatforms].sort());
  } finally { sql.close(); }
});

test('platform mix carries over to the next page', () => {
  const groups = platforms.map((source) => ({ key: source, category: 'Shops', items: [{ id: source, kind: 'photo', source }] }));
  const initial = rankDiscoverFeed({ groups, seed: 8, limit: 1 });
  const first = initial.items[0];
  const more = { ...groups.find((g) => g.key === first.source), key: 'new', items: [{ ...first, id: 'new' }] };
  const next = rankDiscoverFeed({ groups: [...groups, more], seed: 8, limit: 1, seen: [first.bizKey], seenItems: [first.id] });
  assert.notEqual(next.items[0].source, first.source);
});

test('alternate posts let businesses represented on multiple platforms balance the feed', () => {
  const groups = Array.from({ length: 20 }, (_, i) => ({
    key: `biz-${i}`, category: 'Shops', items: platforms.map((source) => ({
      id: `${source}-${i}`, kind: 'photo', source,
    })),
  }));
  const { stats } = rankDiscoverFeed({ groups, seed: 42, limit: 20 });
  assert.equal(stats.distinctBusinesses, 20);
  for (const source of platforms) assert.ok(stats.bySource[source] >= 4);
});

test('approved records only accept matching HTTPS post links', () => {
  const ref = '123456';
  assert.equal(discoverSocialLink('tiktok', linkFor('tiktok', ref) + '?tracking=1', ref), linkFor('tiktok', ref));
  assert.equal(discoverSocialLink('instagram', linkFor('instagram', ref), 'different'), '');
  assert.equal(discoverSocialLink('pinterest', 'https://www.pinterest.com.evil.test/pin/123456/', ref), '');
});