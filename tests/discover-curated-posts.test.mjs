import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISCOVER_CURATED_POSTS } from '../src/discoverCuratedPosts.js';
import { getCuratedDiscoverSocialPosts, isDiscoverSocialImageUrl } from '../src/discoverSocialSources.js';

test('curated list holds 100+ unique posts, each with a valid link and preview', () => {
  const posts = getCuratedDiscoverSocialPosts();
  assert.equal(posts.length, DISCOVER_CURATED_POSTS.length, 'no entry is dropped as invalid or duplicate');
  assert.ok(posts.length >= 100);
  assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);
  for (const p of posts) {
    assert.match(p.link, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    assert.ok(isDiscoverSocialImageUrl(p.image));
    assert.ok(p.name && p.caption);
  }
});

test('invalid, unsupported and duplicate entries are skipped', () => {
  const ok = { platform: 'youtube', ref: 'abcdefghijk', name: 'Shop', caption: 'Promo' };
  const posts = getCuratedDiscoverSocialPosts([
    ok, ok,
    { ...ok, ref: 'short' },
    { ...ok, ref: 'abcdefghijl', name: '' },
    { platform: 'tiktok', ref: '123', name: 'Shop', caption: 'Promo' },
  ]);
  assert.deepEqual(posts.map((p) => p.id), ['youtube_abcdefghijk']);
});

test('curated posts reach the feed and can be switched off', async () => {
  const { getDiscoverSocialPosts } = await import('../src/discoverSocialSources.js');
  const DB = { prepare: () => ({ all: async () => ({ results: [] }), run: async () => ({}) }), batch: async () => [] };
  assert.equal((await getDiscoverSocialPosts({ DB })).length, DISCOVER_CURATED_POSTS.length);
  assert.equal((await getDiscoverSocialPosts({ DB, DISCOVER_CURATED_POSTS: 'off' })).length, 0);
});
