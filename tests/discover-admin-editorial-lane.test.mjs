import test from "node:test";
import assert from "node:assert/strict";
import { rankDiscoverFeed } from "../src/discoverFeed.js";

function twoCandidates(rank, seed) {
  return rankDiscoverFeed({
    seed,
    limit: 1,
    groups: [
      { key: "biz:admin", category: "Restaurants", tier: 0, items: [
        { id: "admin-post", kind: "photo", source: "admin_upload", adminRank: rank },
      ] },
      { key: "biz:ordinary", category: "Shops", tier: 0, items: [
        { id: "ordinary-post", kind: "photo", source: "procinity" },
      ] },
    ],
  }).items[0]?.id;
}

test("rank 5 is neutral baseline (1.00x) and odds increase monotonically from 1 to 10", () => {
  const wins = {};
  const trials = 12000;
  for (const rank of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    let count = 0;
    for (let seed = 1; seed <= trials; seed++) {
      if (twoCandidates(rank, seed) === "admin-post") count++;
    }
    wins[rank] = count;
  }
  for (let r = 1; r < 10; r++) {
    assert.ok(wins[r] < wins[r + 1], `rank ${r} (${wins[r]}) must be below rank ${r + 1} (${wins[r + 1]}): ${JSON.stringify(wins)}`);
  }
  // Rank 5 vs baseline should be ~50%.
  assert.ok(Math.abs(wins[5] / trials - 0.5) < 0.025, `rank 5 expected ~0.50, got ${wins[5] / trials}`);
});

test("admin posts do not bypass unseen-business or repeat-gap distribution", () => {
  const result = rankDiscoverFeed({
    seed: 123,
    limit: 1,
    seen: ["biz:admin"],
    groups: [
      { key: "biz:admin", category: "Restaurants", tier: 0, items: [
        { id: "admin-post", kind: "photo", source: "admin_upload", adminRank: 10 },
      ] },
      { key: "biz:ordinary", category: "Shops", tier: 0, items: [
        { id: "ordinary-post", kind: "photo", source: "procinity" },
      ] },
    ],
  });
  assert.equal(result.items[0]?.id, "ordinary-post");
  assert.equal(result.items[0]?.repeat, false);
});

test("admin photos and videos share the same lane and obey normal content mix and pagination", () => {
  const groups = [
    { key: "biz:admin", category: "Restaurants", tier: 2, items: [
      { id: "admin-photo", kind: "photo", source: "admin_upload", adminRank: 10 },
      { id: "admin-video", kind: "video", source: "admin_upload", adminRank: 8 },
    ] },
    { key: "biz:ordinary", category: "Shops", tier: 2, items: [
      { id: "ordinary-photo", kind: "photo", source: "procinity" },
      { id: "ordinary-video", kind: "video", source: "procinity" },
    ] },
  ];
  const first = rankDiscoverFeed({ groups, seed: 42, limit: 2 });
  assert.equal(first.items.length, 2);
  assert.equal(new Set(first.items.map((item) => item.id)).size, 2);
  assert.equal(new Set(first.items.map((item) => item.bizKey)).size, 2);
  const second = rankDiscoverFeed({
    groups,
    seed: 42,
    limit: 2,
    seen: first.items.map((item) => item.bizKey),
    seenItems: first.items.map((item) => item.id),
  });
  assert.ok(second.items.every((item) => !first.items.some((prior) => prior.id === item.id)));
});

test("rank weights candidate choice inside the same business and content type", () => {
  let highRankWins = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    const result = rankDiscoverFeed({
      seed,
      limit: 1,
      groups: [{ key: "biz:admin", category: "Restaurants", tier: 0, items: [
        { id: "admin-low", kind: "photo", source: "admin_upload", adminRank: 1 },
        { id: "admin-high", kind: "photo", source: "admin_upload", adminRank: 10 },
      ] }],
    });
    if (result.items[0]?.id === "admin-high") highRankWins++;
  }
  assert.ok(highRankWins > 2800, `High-rank post expected ~2922/3000, got ${highRankWins}/3000`);
});
