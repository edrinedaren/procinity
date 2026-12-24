import test from "node:test";
import assert from "node:assert/strict";
import { buildAdminEditorialLane, interleaveAdminEditorialLane } from "../src/discoverFeed.js";

test("admin photos and videos enter the editorial lane ahead of ordinary posts by rank", () => {
  const groups = [
    { key: "biz:a", category: "Restaurants", items: [
      { id: "admin-photo-low", kind: "photo", source: "admin_upload", adminRank: 2, createdAt: 500 },
      { id: "normal-photo", kind: "photo", source: "procinity", adminRank: 10, createdAt: 900 },
    ] },
    { key: "biz:b", category: "Shops", items: [
      { id: "admin-video-high", kind: "video", source: "admin_upload", adminRank: 9, createdAt: 100 },
      { id: "admin-photo-high", kind: "photo", source: "admin_upload", adminRank: 9, createdAt: 200 },
    ] },
  ];

  const lane = buildAdminEditorialLane(groups);
  assert.deepEqual(lane.map((item) => item.id), [
    "admin-photo-high",
    "admin-video-high",
    "admin-photo-low",
  ]);
  assert.equal(lane[0].bizKey, "biz:b");
  assert.equal(lane[0].c, "Shops");
});

test("seen admin posts are skipped on subsequent Discover pages", () => {
  const groups = [{ key: "biz:a", category: "Restaurants", items: [
    { id: "admin-photo-1", kind: "photo", source: "admin_upload", adminRank: 10 },
    { id: "admin-video-2", kind: "video", source: "admin_upload", adminRank: 8 },
  ] }];

  const lane = buildAdminEditorialLane(groups, { seenItems: ["admin-photo-1"] });
  assert.deepEqual(lane.map((item) => item.id), ["admin-video-2"]);
});

test("ordinary posts never enter the admin editorial lane", () => {
  const lane = buildAdminEditorialLane([{ key: "biz:a", items: [
    { id: "business-video", kind: "video", source: "procinity" },
    { id: "social-photo", kind: "photo", source: "youtube" },
  ] }]);
  assert.deepEqual(lane, []);
});

test("admin posts are interleaved instead of pinned to the first positions", () => {
  const admins = [
    { id: "admin-a", adminRank: 10 },
    { id: "admin-b", adminRank: 8 },
    { id: "admin-c", adminRank: 5 },
  ];
  const regular = Array.from({ length: 30 }, (_, i) => ({ id: "regular-" + i }));
  const first = interleaveAdminEditorialLane(admins, regular, 123);
  const second = interleaveAdminEditorialLane(admins, regular, 456);
  const firstAdminPositions = first.map((item, i) => item.id.startsWith("admin-") ? i : -1).filter((i) => i >= 0);
  const secondAdminPositions = second.map((item, i) => item.id.startsWith("admin-") ? i : -1).filter((i) => i >= 0);
  assert.equal(first.length, 33);
  assert.ok(firstAdminPositions.some((position) => position >= 3));
  assert.notDeepEqual(firstAdminPositions, secondAdminPositions);
  const gaps = firstAdminPositions.slice(1).map((position, i) => position - firstAdminPositions[i]);
  assert.ok(gaps.every((gap) => gap >= 5), "admin posts should be spaced across their feed sections");
  assert.deepEqual(first.filter((item) => item.id.startsWith("regular-")).map((item) => item.id), regular.map((item) => item.id));
});


test("two admin posts are kept well apart in the Discover feed", () => {
  const admins = [
    { id: "pinterest-a", adminRank: 10 },
    { id: "pinterest-b", adminRank: 8 },
  ];
  const regular = Array.from({ length: 30 }, (_, i) => ({ id: "regular-" + i }));
  for (const seed of [11, 22, 33, 44, 55]) {
    const mixed = interleaveAdminEditorialLane(admins, regular, seed);
    const positions = mixed.map((item, index) =>
      item.id.startsWith("pinterest-") ? index : -1
    ).filter((index) => index >= 0);
    assert.equal(positions.length, 2);
    assert.ok(Math.abs(positions[1] - positions[0]) >= 7,
      "two admin posts should not appear only a few posts apart");
  }
});
