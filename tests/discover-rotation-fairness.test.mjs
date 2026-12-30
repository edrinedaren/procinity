import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  ADMIN_RANK_WEIGHTS,
  DISCOVER_FEED_RULES,
  itemRankWeight,
  rankDiscoverFeed,
} from "../src/discoverFeed.js";
import {
  getDiscoverFeed,
  invalidateDiscoverGroupsCache,
} from "../src/discoverProvider.js";

function makeMixedPool() {
  const groups = [];
  const cats = ["Restaurants", "Boutiques", "Resorts", "Technology", "Shops", "Fitness", "Bakeries", "Supermarkets"];
  // 1-post businesses (like newly added Studio official photo posts)
  for (let i = 0; i < 40; i++) {
    groups.push({
      key: `biz:single-${i}`,
      name: `Single Biz ${i}`,
      category: cats[i % cats.length],
      tier: 0,
      items: [{
        id: `single-photo-${i}`,
        kind: "photo",
        source: "procinity",
        adminRank: 5,
        createdAt: 1800000000000 + i * 1000, // brand new timestamps
        img: `https://img.test/single-${i}.jpg`,
      }],
    });
  }
  // Multi-post older businesses (like Zaitun / Antonio's / Pinterest accounts)
  for (let i = 0; i < 12; i++) {
    const items = [];
    for (let j = 0; j < 8; j++) {
      items.push({
        id: `multi-${i}-photo-${j}`,
        kind: "photo",
        source: i < 6 ? "pinterest" : "procinity",
        adminRank: 5,
        createdAt: 1600000000000 - (i * 10000 + j * 1000), // much older timestamps
        img: `https://img.test/multi-${i}-${j}.jpg`,
      });
    }
    groups.push({
      key: `biz:multi-${i}`,
      name: `Multi Biz ${i}`,
      category: i < 6 ? "Resorts" : "Restaurants",
      tier: 2,
      items,
    });
  }
  // Videos (various ages & sources)
  for (let i = 0; i < 80; i++) {
    groups.push({
      key: `biz:vid-${i}`,
      name: `Video Biz ${i}`,
      category: cats[i % cats.length],
      tier: 2,
      items: [{
        id: `video-${i}`,
        kind: "video",
        source: i % 3 === 0 ? "creator_personal" : "wikimedia_commons",
        adminRank: 5,
        createdAt: 1700000000000 - i * 5000,
        img: `https://img.test/vid-${i}.jpg`,
      }],
    });
  }
  // Listings
  for (let i = 0; i < 30; i++) {
    groups.push({
      key: `biz:list-${i}`,
      name: `Listing Biz ${i}`,
      category: cats[i % cats.length],
      tier: 2,
      items: [{
        id: `listing-${i}`,
        kind: "listing",
        source: "procinity",
        adminRank: 5,
        createdAt: 1650000000000 - i * 5000,
        img: `https://img.test/list-${i}.jpg`,
      }],
    });
  }
  return groups;
}

test("1-2. Rank-5 posts have equal priority regardless of age, source, admin_upload or insertion order", () => {
  const newStudio = {
    key: "biz:new-studio",
    category: "Shops",
    items: [{ id: "new-studio", kind: "photo", source: "admin_upload", adminRank: 5, createdAt: Date.now() }],
  };
  const oldRegular = {
    key: "biz:old-regular",
    category: "Restaurants",
    items: [{ id: "old-regular", kind: "photo", source: "procinity", adminRank: 5, createdAt: 1000000000 }],
  };
  const trials = 4000;
  let studioWinsA = 0;
  let studioWinsB = 0;
  for (let seed = 1; seed <= trials; seed++) {
    if (rankDiscoverFeed({ groups: [newStudio, oldRegular], seed, limit: 1 }).items[0].id === "new-studio") studioWinsA++;
    if (rankDiscoverFeed({ groups: [oldRegular, newStudio], seed, limit: 1 }).items[0].id === "new-studio") studioWinsB++;
  }
  // Exact invariance to insertion order
  assert.equal(studioWinsA, studioWinsB, "insertion order must not change rank-5 outcomes");
  // Fair ~50/50 odds regardless of age or admin_upload source
  const rate = studioWinsA / trials;
  assert.ok(rate > 0.47 && rate < 0.53, `expected ~0.50 win rate for rank-5 studio vs older regular, got ${rate}`);
  assert.equal(itemRankWeight(newStudio.items[0]), 1.00);
  assert.equal(itemRankWeight(oldRegular.items[0]), 1.00);
});

test("3-6. Cumulative exposure tracking rotates full pool fairly and prevents small subset monopoly", () => {
  const groups = makeMixedPool();
  const itemCounts = new Map();
  const appearances = new Map();
  const top5Appearances = new Map();
  const recent = [];
  const recentItems = [];
  const pushU = (arr, v, max) => {
    const i = arr.indexOf(v);
    if (i !== -1) arr.splice(i, 1);
    arr.push(v);
    if (arr.length > max) arr.splice(0, arr.length - max);
  };

  const photoIds = groups.flatMap((g) => g.items.filter((it) => it.kind === "photo").map((it) => it.id));
  const totalPhotos = photoIds.length; // 136 photos (40 single + 96 multi)

  // Simulate 25 refreshes (25 * 24 = 600 slots, ~420 photo slots)
  for (let r = 0; r < 25; r++) {
    const seed = 900000 + r * 7919;
    const res = rankDiscoverFeed({ groups, seed, recent, recentItems, itemCounts, limit: 24 });
    res.items.forEach((it, idx) => {
      itemCounts.set(it.id, (itemCounts.get(it.id) || 0) + 1);
      appearances.set(it.id, (appearances.get(it.id) || 0) + 1);
      if (idx < 5) top5Appearances.set(it.id, (top5Appearances.get(it.id) || 0) + 1);
      pushU(recent, it.bizKey, 1200);
      pushU(recentItems, it.id, 1200);
    });
  }

  const photoApps = photoIds.map((id) => appearances.get(id) || 0);
  const unseenPhotos = photoApps.filter((x) => x === 0).length;
  const maxPhotoApp = Math.max(...photoApps);
  const minPhotoApp = Math.min(...photoApps);
  const maxTop5 = Math.max(...top5Appearances.values());

  assert.equal(unseenPhotos, 0, `all ${totalPhotos} eligible photos must be exposed across 25 refreshes`);
  assert.ok(maxPhotoApp - minPhotoApp <= 5, `exposure spread too wide: min=${minPhotoApp}, max=${maxPhotoApp}`);
  assert.ok(maxTop5 <= 3, `no single item should monopolize top 5 across 25 refreshes, maxTop5=${maxTop5}`);

  // Older multi-post businesses must receive comparable per-post exposure to newer 1-post businesses
  const singleAvg = groups
    .filter((g) => g.key.startsWith("biz:single-"))
    .flatMap((g) => g.items)
    .reduce((s, it) => s + (appearances.get(it.id) || 0), 0) / 40;
  const multiAvg = groups
    .filter((g) => g.key.startsWith("biz:multi-"))
    .flatMap((g) => g.items)
    .reduce((s, it) => s + (appearances.get(it.id) || 0), 0) / 96;
  const ratio = singleAvg / Math.max(0.01, multiAvg);
  assert.ok(ratio >= 0.6 && ratio <= 1.75, `1-post vs multi-post per-item ratio should be balanced, got single=${singleAvg.toFixed(2)}, multi=${multiAvg.toFixed(2)}, ratio=${ratio.toFixed(2)}`);
});

test("4. Same seed and exposure state yields identical order (no arbitrary jumps)", () => {
  const groups = makeMixedPool();
  const itemCounts = { "single-photo-0": 3, "multi-0-photo-0": 2, "video-0": 1 };
  const a = rankDiscoverFeed({ groups, seed: 424242, itemCounts, limit: 24 }).items.map((i) => i.id);
  const b = rankDiscoverFeed({ groups, seed: 424242, itemCounts, limit: 24 }).items.map((i) => i.id);
  assert.deepEqual(a, b);
});

test("7-8. Pagination exposes full eligible pool while preserving photo/video/listing targets", () => {
  const groups = makeMixedPool();
  const totalEligible = groups.reduce((s, g) => s + g.items.length, 0);
  const seen = [];
  const seenItems = [];
  const counts = { photo: 0, video: 0, listing: 0 };

  for (let p = 0; p < 30; p++) {
    const res = rankDiscoverFeed({ groups, seed: 314159, seen, seenItems, limit: 24 });
    for (const it of res.items) {
      assert.ok(!seenItems.includes(it.id), `duplicate item ${it.id}`);
      seen.push(it.bizKey);
      seenItems.push(it.id);
      counts[it.kind]++;
    }
    // Check targets on first 2 pages (48 items, while all 52 photo businesses still have unseen slots).
    // Before item #100 (first 1% listing slot), 69.5%/(69.5%+29.5%) = 70.2% photo, 29.8% video.
    if (p === 1) {
      const n = seenItems.length;
      assert.ok(counts.photo / n >= 0.60 && counts.photo / n <= 0.72, `photo share ${counts.photo / n}`);
      assert.ok(counts.video / n >= 0.25 && counts.video / n <= 0.30, `video share ${counts.video / n}`);
      assert.ok(counts.listing / n <= DISCOVER_FEED_RULES.MAX_LISTING_SHARE, `listing share ${counts.listing / n}`);
    }
    if (!res.hasMore) break;
  }

  assert.equal(seenItems.length, totalEligible, `pagination must reach all ${totalEligible} eligible items`);
  assert.equal(new Set(seenItems).size, totalEligible);
});

test("9. Higher Admin Algorithm ranks preserve advantage at equal exposure while yielding after heavy exposure", () => {
  assert.deepEqual(ADMIN_RANK_WEIGHTS.slice(1), [0.12, 0.20, 0.35, 0.60, 1.00, 1.08, 1.45, 2.00, 3.00, 4.50]);
  const hi = { key: "biz:hi", category: "Restaurants", items: [{ id: "hi-10", kind: "photo", adminRank: 10 }] };
  const base = { key: "biz:base", category: "Shops", items: [{ id: "base-5", kind: "photo", adminRank: 5 }] };

  // Equal exposure -> rank 10 wins ~81.8%
  let hiEqualWins = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    if (rankDiscoverFeed({ groups: [hi, base], seed, itemCounts: { "hi-10": 1, "base-5": 1 }, limit: 1 }).items[0].id === "hi-10") {
      hiEqualWins++;
    }
  }
  assert.ok(hiEqualWins / 3000 > 0.79 && hiEqualWins / 3000 < 0.85, `equal-exposure rank-10 rate ${hiEqualWins / 3000}`);

  // Heavily exposed rank 10 (shown 5 more times than unseen rank 5) yields fairly
  let hiOverexposedWins = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    if (rankDiscoverFeed({ groups: [hi, base], seed, itemCounts: { "hi-10": 5, "base-5": 0 }, limit: 1 }).items[0].id === "hi-10") {
      hiOverexposedWins++;
    }
  }
  assert.ok(hiOverexposedWins / 3000 < 0.25, `overexposed rank-10 should yield to unseen rank-5, got ${hiOverexposedWins / 3000}`);
});

test("Server D1 exposure table persists impressions per viewerKey and rotates Discover refreshes", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
    CREATE TABLE discover_admin_overrides (
      item_id TEXT PRIMARY KEY,
      rank INTEGER NOT NULL DEFAULT 5,
      frozen INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
  `);
  const prepare = (query, args = []) => ({
    bind: (...a) => prepare(query, a),
    all: async () => ({ results: sql.prepare(query).all(...args) }),
    first: async () => sql.prepare(query).get(...args) || null,
    run: async () => sql.prepare(query).run(...args),
  });
  const env = {
    DISCOVER_CURATED_POSTS: "off",
    DB: { prepare, batch: async (stmts) => Promise.all(stmts.map((s) => s.run())) },
  };
  try {
    invalidateDiscoverGroupsCache();
    const seenAcrossRefreshes = new Set();
    let totalDrawn = 0;
    for (let r = 0; r < 6; r++) {
      const feed = await getDiscoverFeed(env, {
        seed: 7000 + r * 997,
        limit: 20,
        viewerKey: "g_fairness_viewer",
      });
      assert.equal(feed.ok, true);
      assert.equal(feed.items.length, 20);
      totalDrawn += feed.items.length;
      for (const it of feed.items) seenAcrossRefreshes.add(it.id);
    }
    // 6 refreshes x 20 items = 120 slots; with 116 official photo posts across 63 businesses
    // (including 8–9 post restaurants capped to 1 per page), exposure rotation must surface >= 100 unique items.
    assert.ok(seenAcrossRefreshes.size >= 100, `expected broad rotation across 6 refreshes, got ${seenAcrossRefreshes.size}/${totalDrawn}`);

    const rowCount = sql.prepare("SELECT COUNT(*) AS n FROM discover_item_exposure WHERE viewer_key=?").get("g_fairness_viewer").n;
    assert.equal(rowCount, seenAcrossRefreshes.size);
  } finally {
    invalidateDiscoverGroupsCache();
    sql.close();
  }
});
