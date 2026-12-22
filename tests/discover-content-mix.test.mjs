import test from "node:test";
import assert from "node:assert/strict";
import { rankDiscoverFeed, DISCOVER_FEED_RULES } from "../src/discoverFeed.js";

function mixedGroups(count = 120) {
  const groups = [];
  for (let i = 0; i < count; i++) {
    groups.push({
      key: "business-" + i,
      category: ["Shops", "Restaurants", "Services"][i % 3],
      tier: 0,
      items: [
        { id: "photo-" + i, kind: "photo", source: "procinity", img: "https://img.test/photo-" + i },
        { id: "video-" + i, kind: "video", source: "procinity", img: "https://img.test/video-" + i },
        { id: "listing-" + i, kind: "listing", source: "procinity", img: "https://img.test/listing-" + i }
      ]
    });
  }
  return groups;
}

test("Discover ranking makes photos the largest content type", () => {
  const result = rankDiscoverFeed({ groups: mixedGroups(), seed: 9137, limit: 240 });
  const total = result.items.length;
  const share = (kind) => (result.stats.byKind[kind] || 0) / total;
  assert.ok(share("photo") > share("video"), "photos must outnumber videos: " + JSON.stringify(result.stats.byKind));
  assert.ok(share("photo") > share("listing"), "photos must outnumber listings: " + JSON.stringify(result.stats.byKind));
});

test("content mix is a soft preference when a content type is unavailable", () => {
  const groups = mixedGroups(30).map((group) => ({ ...group, items: group.items.filter((item) => item.kind === "video") }));
  const result = rankDiscoverFeed({ groups, seed: 21, limit: 24 });
  assert.equal(result.items.length, 24);
  assert.ok(result.items.every((item) => item.kind === "video"));
});

test("photo and video candidates from the same businesses remain independently available", () => {
  const groups = Array.from({ length: 4 }, (_, i) => ({
    key: "business-" + i,
    category: "Shops",
    items: [
      { id: "photo-" + i, kind: "photo", source: "procinity" },
      { id: "video-" + i, kind: "video", source: "procinity" }
    ]
  }));
  const first = rankDiscoverFeed({ groups, seed: 4, limit: 4 });
  const next = rankDiscoverFeed({
    groups, seed: 4, limit: 4,
    seen: first.items.map((item) => item.bizKey),
    seenItems: first.items.map((item) => item.id)
  });
  assert.equal(next.items.length, 4);
  assert.ok(next.items.some((item) => item.kind === "video"));
  assert.ok(next.items.every((item) => !first.items.some((shown) => shown.id === item.id)));
});

test("kind targets are guidance rather than a fixed per-page quota", () => {
  assert.deepEqual(DISCOVER_FEED_RULES.KIND_TARGETS, { photo: 0.65, video: 0.275, listing: 0.075 });
  const result = rankDiscoverFeed({
    groups: mixedGroups(8).map((group) => ({ ...group, items: group.items.filter((item) => item.kind === "listing") })),
    seed: 11,
    limit: 24
  });
  assert.ok(result.items.length > 0);
  assert.ok(result.items.every((item) => item.kind === "listing"));
});


test("business listings beyond their page share are deferred behind photos and videos", () => {
  const groups = [
    { key: "photo-a", category: "Shops", items: [{ id: "photo-a", kind: "photo" }] },
    { key: "photo-b", category: "Services", items: [{ id: "photo-b", kind: "photo" }] },
    ...Array.from({ length: 8 }, (_, i) => ({
      key: "listing-" + i,
      category: "Shops",
      items: [{ id: "listing-" + i, kind: "listing" }]
    }))
  ];
  const result = rankDiscoverFeed({ groups, seed: 47, limit: 6 });
  const listingIndexes = result.items.map((item, index) => item.kind === "listing" ? index : -1).filter((index) => index >= 0);
  assert.equal(listingIndexes.length, 4);
  assert.ok(listingIndexes[0] < 2, "one listing may appear within the normal share");
  assert.deepEqual(listingIndexes.slice(1), [3, 4, 5], "overflow listings must be at the bottom after all photo/video options");
});
