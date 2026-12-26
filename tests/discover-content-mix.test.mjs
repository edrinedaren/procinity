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
  getLiveDiscoverReal,
  invalidateDiscoverGroupsCache,
} from "../src/discoverProvider.js";

function mixedGroups(count = 120) {
  const groups = [];
  for (let i = 0; i < count; i++) {
    groups.push({
      key: "business-" + i,
      category: ["Shops", "Restaurants", "Services", "Technology", "Fashion"][i % 5],
      tier: 0,
      items: [
        { id: "photo-" + i, kind: "photo", source: "procinity", img: "https://img.test/photo-" + i },
        { id: "video-" + i, kind: "video", source: "procinity", img: "https://img.test/video-" + i },
        { id: "listing-" + i, kind: "listing", source: "procinity", img: "https://img.test/listing-" + i },
      ],
    });
  }
  return groups;
}

test("1-3. Normal Discover distribution keeps photos 60-70%, videos 25-30%, business cards under 10% (never >15%)", () => {
  const result = rankDiscoverFeed({ groups: mixedGroups(160), seed: 9137, limit: 240 });
  const total = result.items.length;
  const share = (kind) => (result.stats.byKind[kind] || 0) / total;

  assert.equal(total, 240);
  assert.ok(share("photo") >= 0.60 && share("photo") <= 0.70, `photo share ${share("photo")} out of 60-70%: ${JSON.stringify(result.stats.byKind)}`);
  assert.ok(share("video") >= 0.25 && share("video") <= 0.30, `video share ${share("video")} out of 25-30%: ${JSON.stringify(result.stats.byKind)}`);
  assert.ok(share("listing") > 0 && share("listing") < 0.10, `listing share ${share("listing")} must be >0 and <10%: ${JSON.stringify(result.stats.byKind)}`);
  assert.ok(share("listing") <= 0.15);
  assert.ok(share("photo") > share("video"));
  assert.ok(share("photo") > share("listing"));
});

test("12. Pagination preserves cumulative distribution and avoids excessive repeats", () => {
  const groups = mixedGroups(180);
  const seen = [];
  const seenItems = [];
  const counts = { photo: 0, video: 0, listing: 0 };

  for (let page = 0; page < 8; page++) {
    const res = rankDiscoverFeed({ groups, seed: 4242, seen, seenItems, limit: 24 });
    assert.equal(res.items.length, 24);
    for (const item of res.items) {
      assert.ok(!seenItems.includes(item.id), `duplicate item ${item.id} on page ${page + 1}`);
      seen.push(item.bizKey);
      seenItems.push(item.id);
      counts[item.kind]++;
    }
    const total = seenItems.length;
    const listingShare = counts.listing / total;
    assert.ok(listingShare <= 0.15, `page ${page + 1} pushed listings above 15%: ${listingShare} (${JSON.stringify(counts)})`);
    assert.ok(counts.photo > counts.video, `page ${page + 1} let videos overtake photos: ${JSON.stringify(counts)}`);
  }

  const total = seenItems.length;
  assert.ok(counts.photo / total >= 0.60 && counts.photo / total <= 0.70, JSON.stringify(counts));
  assert.ok(counts.video / total >= 0.25 && counts.video / total <= 0.30, JSON.stringify(counts));
  assert.ok(counts.listing / total < 0.10, JSON.stringify(counts));
});

test("Source dominance is resisted even when one content type has many more records", () => {
  const groups = [
    ...Array.from({ length: 180 }, (_, i) => ({
      key: "listing-only-" + i,
      category: ["Shops", "Services", "Retail"][i % 3],
      items: [{ id: "listing-" + i, kind: "listing", source: "procinity" }],
    })),
    ...Array.from({ length: 30 }, (_, i) => ({
      key: "photo-" + i,
      category: ["Restaurants", "Fashion", "Technology"][i % 3],
      items: [{ id: "photo-" + i, kind: "photo", source: "procinity" }],
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      key: "video-" + i,
      category: ["Bakeries", "Cafes", "Hotels"][i % 3],
      items: [{ id: "video-" + i, kind: "video", source: "youtube" }],
    })),
  ];

  const seen = [];
  const seenItems = [];
  const counts = { photo: 0, video: 0, listing: 0 };
  for (let page = 0; page < 4; page++) {
    const res = rankDiscoverFeed({ groups, seed: 303, seen, seenItems, limit: 24 });
    for (const item of res.items) {
      seen.push(item.bizKey);
      seenItems.push(item.id);
      counts[item.kind]++;
    }
    const total = seenItems.length;
    assert.ok(counts.listing / total <= 0.15, `listing overflow on page ${page + 1}: ${JSON.stringify(counts)}`);
  }
  assert.ok(counts.photo > counts.video, JSON.stringify(counts));
  assert.ok(counts.listing / seenItems.length < 0.10, JSON.stringify(counts));
});

test("14. Graceful handling when a category has insufficient eligible posts", () => {
  // Video-only pool fills naturally.
  const videoOnly = mixedGroups(30).map((group) => ({
    ...group,
    items: group.items.filter((item) => item.kind === "video"),
  }));
  const rVideo = rankDiscoverFeed({ groups: videoOnly, seed: 21, limit: 24 });
  assert.equal(rVideo.items.length, 24);
  assert.ok(rVideo.items.every((item) => item.kind === "video"));

  // Listing-only pool (when all photos/videos are unavailable) fills gracefully.
  assert.deepEqual(DISCOVER_FEED_RULES.KIND_TARGETS, { photo: 0.65, video: 0.275, listing: 0.075 });
  const listingOnly = mixedGroups(10).map((group) => ({
    ...group,
    items: group.items.filter((item) => item.kind === "listing"),
  }));
  const rListing = rankDiscoverFeed({ groups: listingOnly, seed: 11, limit: 10 });
  assert.equal(rListing.items.length, 10);
  assert.ok(rListing.items.every((item) => item.kind === "listing"));

  // Zero eligible listings (all cards frozen): photos and videos normalize cleanly.
  const noListings = mixedGroups(80).map((group) => ({
    ...group,
    items: group.items.filter((item) => item.kind !== "listing"),
  }));
  const rNoListing = rankDiscoverFeed({ groups: noListings, seed: 55, limit: 60 });
  assert.equal(rNoListing.stats.byKind.listing || 0, 0);
  assert.ok((rNoListing.stats.byKind.photo || 0) > (rNoListing.stats.byKind.video || 0));
});

test("4. Frozen items (business cards and posts) never appear in rankDiscoverFeed or getDiscoverFeed", async () => {
  // Pure engine check: adminFrozen items are excluded even if nothing else exists.
  const frozenOnly = Array.from({ length: 5 }, (_, i) => ({
    key: "frozen-" + i,
    category: "Shops",
    items: [{ id: "frozen-card-" + i, kind: "listing", adminFrozen: true }],
  }));
  const pureRes = rankDiscoverFeed({ groups: frozenOnly, seed: 1, limit: 10 });
  assert.equal(pureRes.items.length, 0);

  // Server-side getDiscoverFeed and getLiveDiscoverReal check with SQLite overrides.
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
    CREATE TABLE discover_admin_overrides (
      item_id TEXT PRIMARY KEY,
      rank INTEGER NOT NULL DEFAULT 5,
      frozen INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE businesses (
      id TEXT PRIMARY KEY, name TEXT, category TEXT, location TEXT,
      description TEXT, phone TEXT, email TEXT, images TEXT, logo TEXT, created_at INTEGER
    );
    CREATE TABLE business_posts (
      id TEXT PRIMARY KEY, business_id TEXT, content TEXT, image TEXT,
      moderation_status TEXT, created_at INTEGER
    );
  `);
  const insertBiz = sql.prepare("INSERT INTO businesses VALUES (?,?,?,?,?,?,?,?,?,?)");
  for (let i = 0; i < 6; i++) {
    insertBiz.run(
      "biz_" + i,
      "Test Card " + i,
      "Shops",
      "Kampala",
      "Description",
      "",
      "",
      JSON.stringify([`https://example.com/card-${i}.jpg`]),
      "",
      1000 + i
    );
  }
  // Freeze all 6 business cards and permanently delete one.
  const putOv = sql.prepare("INSERT INTO discover_admin_overrides VALUES (?,?,?,?,?)");
  for (let i = 0; i < 5; i++) putOv.run("disc_db_biz_" + i, 10, 1, 0, Date.now());
  putOv.run("disc_db_biz_5", 10, 0, 1, Date.now());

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
    const feed = await getDiscoverFeed(env, { seed: 77, limit: 60 });
    const ids = new Set(feed.items.map((it) => it.id));
    for (let i = 0; i < 6; i++) {
      assert.ok(!ids.has("disc_db_biz_" + i), `frozen/deleted card disc_db_biz_${i} leaked into Discover feed`);
    }

    const live = await getLiveDiscoverReal(env, { seed: 77, limit: 100 });
    const liveIds = new Set(live.items.map((it) => it.id));
    for (let i = 0; i < 6; i++) {
      assert.ok(!liveIds.has("disc_db_biz_" + i), `frozen/deleted card disc_db_biz_${i} leaked into /api/discover/real`);
    }
  } finally {
    invalidateDiscoverGroupsCache();
    sql.close();
  }
});

test("5-6. Admin photos and videos follow normal distribution with no automatic priority or repeat-gap bypass", () => {
  const groups = [
    {
      key: "biz:already-seen",
      category: "Restaurants",
      tier: 0,
      items: [
        { id: "old-photo", kind: "photo", source: "procinity" },
        { id: "admin-video-10", kind: "video", source: "admin_upload", adminRank: 10 },
      ],
    },
    ...Array.from({ length: 12 }, (_, i) => ({
      key: "biz:unseen-" + i,
      category: ["Shops", "Services", "Technology"][i % 3],
      tier: 2,
      items: [{ id: "normal-photo-" + i, kind: "photo", source: "procinity" }],
    })),
  ];

  // Unseen businesses still take precedence over repeating an already-seen
  // business, even when the already-seen business has a Rank 10 admin video.
  const first = rankDiscoverFeed({
    groups,
    seed: 21,
    limit: 1,
    seen: ["biz:already-seen"],
    seenItems: ["old-photo"],
  });
  assert.equal(first.items[0]?.repeat, false);
  assert.notEqual(first.items[0]?.id, "admin-video-10");

  // Across a full mixed pool, an admin photo/video does NOT distort the
  // 60-70% photo / 25-30% video / <10% listing targets.
  const full = mixedGroups(100);
  for (let i = 0; i < 20; i++) {
    full.push({
      key: "admin-photo-" + i,
      category: "Fashion",
      tier: 2,
      items: [{ id: "adm-p-" + i, kind: "photo", source: "admin_upload", adminRank: 5 }],
    });
    full.push({
      key: "admin-video-" + i,
      category: "Technology",
      tier: 2,
      items: [{ id: "adm-v-" + i, kind: "video", source: "admin_upload", adminRank: 5 }],
    });
  }
  const mixedRes = rankDiscoverFeed({ groups: full, seed: 5150, limit: 120 });
  const p = (mixedRes.stats.byKind.photo || 0) / 120;
  const v = (mixedRes.stats.byKind.video || 0) / 120;
  const l = (mixedRes.stats.byKind.listing || 0) / 120;
  assert.ok(p >= 0.60 && p <= 0.70, `photo share ${p}`);
  assert.ok(v >= 0.25 && v <= 0.30, `video share ${v}`);
  assert.ok(l < 0.10, `listing share ${l}`);
});

test("7-10. Exact Admin Algorithm weights apply uniformly to ALL items (not only admin_upload)", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => itemRankWeight({ adminRank: r, source: "procinity" })),
    [0.12, 0.20, 0.35, 0.60, 1.00, 1.08, 1.45, 2.00, 3.00, 4.50]
  );
  assert.equal(itemRankWeight({ source: "catalogue" }), 1.00);
  assert.equal(ADMIN_RANK_WEIGHTS[5], 1.00);

  // Two business card listings: changing rank affects server-side selection odds.
  const winRate = (rank) => {
    let wins = 0;
    const trials = 6000;
    for (let seed = 1; seed <= trials; seed++) {
      const r = rankDiscoverFeed({
        seed,
        limit: 1,
        groups: [
          { key: "card-a", category: "Shops", items: [{ id: "card-a", kind: "listing", source: "catalogue", adminRank: rank }] },
          { key: "card-b", category: "Restaurants", items: [{ id: "card-b", kind: "listing", source: "catalogue", adminRank: 5 }] },
        ],
      });
      if (r.items[0]?.id === "card-a") wins++;
    }
    return wins / trials;
  };

  const r1 = winRate(1);
  const r5 = winRate(5);
  const r8 = winRate(8);
  const r10 = winRate(10);

  assert.ok(r1 < 0.14 && r1 > 0.07, `rank 1 win rate expected ~0.107, got ${r1}`);
  assert.ok(r5 > 0.47 && r5 < 0.53, `rank 5 baseline expected ~0.50, got ${r5}`);
  assert.ok(r8 > 0.63 && r8 < 0.70, `rank 8 expected ~0.667, got ${r8}`);
  assert.ok(r10 > 0.79 && r10 < 0.85, `rank 10 expected ~0.818, got ${r10}`);
  assert.ok(r1 < r5 && r5 < r8 && r8 < r10);
});

test("13. Selection remains genuinely varied and non-deterministic across refresh seeds", () => {
  const groups = mixedGroups(60);
  const firstIds = new Set();
  for (let seed = 100; seed < 140; seed++) {
    const r = rankDiscoverFeed({ groups, seed, limit: 12 });
    firstIds.add(r.items[0]?.id);
  }
  assert.ok(firstIds.size >= 15, `expected varied first picks across 40 seeds, got ${firstIds.size}`);

  // Even a Rank 10 listing does NOT deterministically win every draw vs Rank 5.
  let rank10Wins = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const r = rankDiscoverFeed({
      seed,
      limit: 1,
      groups: [
        { key: "hi", category: "Shops", items: [{ id: "hi", kind: "photo", adminRank: 10 }] },
        { key: "base", category: "Restaurants", items: [{ id: "base", kind: "photo", adminRank: 5 }] },
      ],
    });
    if (r.items[0]?.id === "hi") rank10Wins++;
  }
  assert.ok(rank10Wins > 360 && rank10Wins < 460, `rank 10 should win probabilistically (~409/500), got ${rank10Wins}`);
});
