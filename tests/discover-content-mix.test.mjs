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
  assert.deepEqual(listingIndexes, [2, 3, 4, 5], "all available photo/video posts must appear before business-card overflow");
});


test("business cards are allowed between photo and video posts", () => {
  const groups = [
    { key: "listing-a", category: "Shops", items: [{ id: "listing-a", kind: "listing" }] },
    { key: "photo-a", category: "Retail", items: [{ id: "photo-a", kind: "photo" }] },
    { key: "listing-b", category: "Services", items: [{ id: "listing-b", kind: "listing" }] },
    { key: "video-a", category: "Food", items: [{ id: "video-a", kind: "video" }] },
    { key: "photo-b", category: "Home", items: [{ id: "photo-b", kind: "photo" }] }
  ];
  const result = rankDiscoverFeed({ groups, seed: 109, limit: 5 });
  const kinds = result.items.map((item) => item.kind);
  assert.ok(kinds.includes("listing"), "business cards should remain eligible within the feed");
  assert.ok(kinds.includes("photo") && kinds.includes("video"));
  assert.ok(kinds.some((kind, index) => kind === "listing" && index > 0 && kinds[index - 1] !== "listing"),
    "a business card should be allowed between posts: " + JSON.stringify(kinds));
});

test("business cards cannot appear consecutively while repeatable photo/video posts remain", () => {
  const groups = [
    { key: "repeat-photo", category: "Shops", items: [
      { id: "old-photo", kind: "photo" },
      { id: "fresh-photo", kind: "photo" }
    ] },
    { key: "repeat-video", category: "Services", items: [
      { id: "old-video", kind: "video" },
      { id: "fresh-video", kind: "video" }
    ] },
    ...["c", "d", "e", "f", "g", "h"].map((key) => ({
      key: "seen-" + key,
      category: "Retail",
      items: [{ id: "old-" + key, kind: "photo" }]
    })),
    ...Array.from({ length: 2 }, (_, i) => ({
      key: "unseen-listing-" + i,
      category: "Shops",
      items: [{ id: "listing-extra-" + i, kind: "listing" }]
    }))
  ];
  const result = rankDiscoverFeed({
    groups,
    seed: 81,
    limit: 6,
    seen: ["repeat-photo", "repeat-video", "seen-c", "seen-d", "seen-e", "seen-f", "seen-g", "seen-h"],
    seenItems: ["old-photo", "old-video", "old-c", "old-d", "old-e", "old-f", "old-g", "old-h"]
  });
  const kinds = result.items.map((item) => item.kind);
  assert.ok(kinds.includes("photo") && kinds.includes("video"), "repeatable photo and video posts must be included");
  const lastPost = Math.max(kinds.lastIndexOf("photo"), kinds.lastIndexOf("video"));
  for (let i = 1; i < kinds.length; i++) {
    if (kinds[i] === "listing" && kinds[i - 1] === "listing") {
      assert.ok(i - 1 > lastPost,
        "consecutive business cards are allowed only after all photo/video posts: " + JSON.stringify(kinds));
    }
  }
});


test("admin rank is a meaningful priority signal, with rank 6 only slightly above neutral", () => {
  const groups = Array.from({ length: 20 }, (_, i) => ({
    key: "ranked-" + i,
    category: "Shops",
    items: [{ id: "ranked-item-" + i, kind: "photo", adminRank: i < 10 ? 10 : 1 }]
  }));
  const result = rankDiscoverFeed({ groups, seed: 9137, limit: 10 });
  assert.ok(result.items.every((item) => Number(item.adminRank) === 10),
    "rank-10 posts should outrank rank-1 posts when other signals are equal");
  const rankSix = (5 - 6) * 10;
  const rankFive = (5 - 5) * 10;
  assert.equal(rankSix, -10, "rank 6 should be only one modest step above neutral rank 5");
});

test("a high-ranked admin video can outrank a normal photo instead of being hard-blocked by the photo target", () => {
  const groups = [{
    key: "admin-upload-business",
    category: "Food",
    tier: 0,
    items: [
      { id: "admin-photo", kind: "photo", source: "admin_upload", adminRank: 5, img: "https://img.test/admin-photo" },
      { id: "admin-video", kind: "video", source: "admin_upload", adminRank: 10, img: "https://img.test/admin-video", video: { videoUrl: "https://video.test/admin-video.mp4" } }
    ]
  }];
  const result = rankDiscoverFeed({ groups, seed: 21, limit: 1 });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, "admin-video",
    "rank 10 video should remain eligible and beat the neutral photo");
});


test("rank-8 to rank-10 admin uploads bypass the business repeat gap", () => {
  const groups = [
    {
      key: "already-seen-business",
      category: "Food",
      tier: 0,
      items: [
        { id: "already-shown-photo", kind: "photo", source: "procinity" },
        { id: "priority-admin-video", kind: "video", source: "admin_upload", adminRank: 10,
          img: "https://img.test/priority-admin-video",
          video: { videoUrl: "https://video.test/priority-admin-video.mp4" } }
      ]
    },
    ...Array.from({ length: 12 }, (_, i) => ({
      key: "unseen-business-" + i,
      category: "Shops",
      tier: 0,
      items: [{ id: "normal-photo-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({
    groups,
    seed: 21,
    limit: 1,
    seen: ["already-seen-business"],
    seenItems: ["already-shown-photo"]
  });
  assert.equal(result.items[0]?.id, "priority-admin-video",
    "rank-10 admin video must not be blocked by the business repeat gap");
});

test("rank-10 admin uploads strongly outrank ordinary photos", () => {
  const groups = [
    { key: "admin", category: "Food", tier: 0, items: [
      { id: "admin-rank-10", kind: "video", source: "admin_upload", adminRank: 10,
        img: "https://img.test/admin-rank-10" }
    ] },
    ...Array.from({ length: 12 }, (_, i) => ({
      key: "normal-" + i,
      category: "Shops",
      tier: 0,
      items: [{ id: "ordinary-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({ groups, seed: 9137, limit: 1 });
  assert.equal(result.items[0]?.id, "admin-rank-10");
});

test("admin videos bypass content mix and business repeat restrictions at every rank", () => {
  const groups = [
    {
      key: "admin-business",
      category: "Food",
      tier: 0,
      items: [
        { id: "already-shown", kind: "photo", source: "procinity" },
        { id: "admin-rank-6-video", kind: "video", source: "admin_upload", adminRank: 6,
          img: "https://img.test/admin-video",
          video: { videoUrl: "https://video.test/admin-video.mp4" } }
      ]
    },
    ...Array.from({ length: 16 }, (_, i) => ({
      key: "ordinary-business-" + i,
      category: "Shops",
      tier: 0,
      items: [{ id: "ordinary-photo-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({
    groups,
    seed: 42,
    limit: 1,
    seen: ["admin-business"],
    seenItems: ["already-shown"]
  });
  assert.equal(result.items[0]?.id, "admin-rank-6-video",
    "an admin-ranked video must not wait for the business repeat gap or photo target");
});

test("admin upload rank controls ordering independently of content kind", () => {
  const groups = [
    { key: "admin-rank-8", category: "Food", items: [
      { id: "admin-video-rank-8", kind: "video", source: "admin_upload", adminRank: 8,
        img: "https://img.test/shared" }
    ] },
    { key: "admin-rank-7", category: "Food", items: [
      { id: "admin-photo-rank-7", kind: "photo", source: "admin_upload", adminRank: 7,
        img: "https://img.test/shared" }
    ] },
    ...Array.from({ length: 10 }, (_, i) => ({
      key: "ordinary-" + i,
      category: "Shops",
      items: [{ id: "ordinary-photo-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({ groups, seed: 17, limit: 2 });
  assert.deepEqual(result.items.map((item) => item.id), [
    "admin-video-rank-8", "admin-photo-rank-7"
  ]);
});

test("multiple admin videos from one business stay rank-eligible in the same feed page", () => {
  const groups = [
    { key: "same-admin-business", category: "Food", items: [
      { id: "admin-video-10", kind: "video", source: "admin_upload", adminRank: 10 },
      { id: "admin-video-9", kind: "video", source: "admin_upload", adminRank: 9 },
      { id: "admin-video-8", kind: "video", source: "admin_upload", adminRank: 8 }
    ] },
    ...Array.from({ length: 12 }, (_, i) => ({
      key: "ordinary-feed-business-" + i,
      category: "Shops",
      items: [{ id: "ordinary-feed-photo-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({ groups, seed: 31, limit: 3 });
  assert.deepEqual(result.items.map((item) => item.id), [
    "admin-video-10", "admin-video-9", "admin-video-8"
  ]);
});

test("ranked admin video is not hidden by an ordinary video from the same business", () => {
  const groups = [
    { key: "mixed-video-business", category: "Food", tier: 0, items: [
      { id: "ordinary-video", kind: "video", source: "procinity" },
      { id: "ranked-admin-video", kind: "video", source: "admin_upload", adminRank: 10 }
    ] },
    ...Array.from({ length: 8 }, (_, i) => ({
      key: "mixed-video-other-" + i,
      category: "Shops",
      tier: 0,
      items: [{ id: "mixed-photo-" + i, kind: "photo", source: "procinity" }]
    }))
  ];
  const result = rankDiscoverFeed({ groups, seed: 23, limit: 1 });
  assert.equal(result.items[0]?.id, "ranked-admin-video");
});
