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

test("admin rank 5 is neutral and higher ranks progressively improve selection odds", () => {
  const wins = {};
  for (const rank of [1, 5, 6, 7, 8, 10]) {
    let count = 0;
    for (let seed = 1; seed <= 30000; seed++) {
      if (twoCandidates(rank, seed) === "admin-post") count++;
    }
    wins[rank] = count;
  }
  assert.ok(wins[1] < wins[5], JSON.stringify(wins));
  assert.ok(wins[5] < wins[7], JSON.stringify(wins));
  assert.ok(wins[7] < wins[8], JSON.stringify(wins));
  assert.ok(wins[8] < wins[10], JSON.stringify(wins));
  // Rank 6 is intentionally only a small improvement over rank 5.
  assert.ok(wins[6] >= wins[5] - 25, JSON.stringify(wins));
});

test("low-ranked admin posts do not bypass the unseen-business distribution", () => {
  const result = rankDiscoverFeed({
    seed: 123,
    limit: 1,
    seen: ["biz:admin"],
    groups: [
      { key: "biz:admin", category: "Restaurants", tier: 0, items: [
        { id: "admin-post", kind: "photo", source: "admin_upload", adminRank: 1 },
      ] },
      { key: "biz:ordinary", category: "Shops", tier: 0, items: [
        { id: "ordinary-post", kind: "photo", source: "procinity" },
      ] },
    ],
  });
  assert.equal(result.items[0]?.id, "ordinary-post");
  assert.equal(result.items[0]?.repeat, false);
});

test("admin photos and videos obey the same kind distribution and repeat-gap rules", () => {
  const groups = [
    { key: "biz:admin", category: "Restaurants", tier: 0, items: [
      { id: "admin-photo", kind: "photo", source: "admin_upload", adminRank: 10 },
      { id: "admin-video", kind: "video", source: "admin_upload", adminRank: 8 },
    ] },
    { key: "biz:ordinary", category: "Shops", tier: 0, items: [
      { id: "ordinary-photo", kind: "photo", source: "procinity" },
      { id: "ordinary-video", kind: "video", source: "procinity" },
    ] },
  ];
  const first = rankDiscoverFeed({ groups, seed: 42, limit: 2 });
  assert.equal(first.items.length, 2);
  assert.equal(new Set(first.items.map((item) => item.id)).size, 2);
  const second = rankDiscoverFeed({
    groups,
    seed: 42,
    limit: 2,
    seen: first.items.map((item) => item.bizKey),
    seenItems: first.items.map((item) => item.id),
  });
  assert.ok(second.items.every((item) => !first.items.some((prior) => prior.id === item.id)));
});

test("rank also weights the choice between admin posts of the same business and type", () => {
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
  assert.ok(highRankWins > 2500, `High-rank admin post only won ${highRankWins}/3000 draws`);
});
