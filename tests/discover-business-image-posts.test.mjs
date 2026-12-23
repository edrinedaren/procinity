import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISCOVER_BUSINESS_IMAGE_POSTS } from '../src/discoverBusinessImagePosts.js';
import { buildDiscoverBusinessGroups } from '../src/discoverProvider.js';
import { discoverNameKey } from '../src/discoverFeed.js';

test('official business photo sources contain distinct businesses and photo assets', () => {
  assert.equal(DISCOVER_BUSINESS_IMAGE_POSTS.length, 12);
  const businessNames = DISCOVER_BUSINESS_IMAGE_POSTS.map((biz) => discoverNameKey(biz.n));
  assert.equal(new Set(businessNames).size, businessNames.length);
  const postIds = DISCOVER_BUSINESS_IMAGE_POSTS.flatMap((biz) => biz.posts.map((post) => post.id));
  const imageUrls = DISCOVER_BUSINESS_IMAGE_POSTS.flatMap((biz) => biz.posts.map((post) => post.img));
  assert.equal(postIds.length, 44);
  assert.equal(new Set(postIds).size, postIds.length);
  assert.equal(new Set(imageUrls).size, imageUrls.length);
  for (const biz of DISCOVER_BUSINESS_IMAGE_POSTS) {
    assert.match(biz.website, /^https:\/\//);
    assert.ok(biz.posts.length > 0);
    for (const post of biz.posts) {
      assert.match(post.img, /^https:\/\//);
      assert.ok(post.caption);
    }
  }
});

test('official photo posts enter Discover as photo items without D1 writes', async () => {
  const emptyDb = {
    prepare() {
      return {
        bind() { return this; },
        all: async () => ({ results: [] }),
        run: async () => ({ success: true }),
        first: async () => null,
      };
    },
    batch: async () => [],
  };
  const { groups, report } = await buildDiscoverBusinessGroups({ DB: emptyDb }, { origin: 'official-photo-posts-test' });
  for (const biz of DISCOVER_BUSINESS_IMAGE_POSTS) {
    const group = groups.find((candidate) => discoverNameKey(candidate.name) === discoverNameKey(biz.n));
    assert.ok(group, `missing Discover business: ${biz.n}`);
    const posts = group.items.filter((item) => item.id.startsWith('disc_post_official_'));
    assert.equal(posts.length, biz.posts.length, `missing photo posts for ${biz.n}`);
    assert.ok(posts.every((item) => item.kind === 'photo' && item.noCard && item.sourceUrl === biz.website));
  }
  assert.equal(report.businessPhotoBusinesses, 12);
  assert.equal(report.businessPhotoPosts, 44);
});
