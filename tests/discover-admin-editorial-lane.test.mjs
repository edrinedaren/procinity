import test from "node:test";
import assert from "node:assert/strict";
import { buildAdminEditorialLane } from "../src/discoverFeed.js";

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
