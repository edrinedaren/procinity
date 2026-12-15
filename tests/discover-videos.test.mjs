import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  APPROVED_DISCOVER_VIDEOS,
  sanitizeVideoRecord,
  deduplicateVideoPool,
  computeDiscoverVideoQuota,
  selectDiscoverVideos,
  ensureDiscoverVideosSeeded,
  getActiveDiscoverVideoPool,
  getDiscoverVideosPayload,
} from "../src/discoverVideos.js";

test("Discover video catalogue enforces HD quality, rights metadata, and verified commercial businesses", () => {
  assert.ok(Array.isArray(APPROVED_DISCOVER_VIDEOS), "APPROVED_DISCOVER_VIDEOS should be an array");
  assert.ok(APPROVED_DISCOVER_VIDEOS.length >= 30, "Should have a robust pool of verified commercial videos");

  const seenBusinesses = new Set();
  for (const raw of APPROVED_DISCOVER_VIDEOS) {
    const item = sanitizeVideoRecord(raw);
    assert.ok(item !== null, `Catalog item ${raw.id} should pass sanitization`);
    assert.strictEqual(item.verificationStatus, "verified", `Item ${item.id} must be verified`);
    assert.ok(item.businessName.length > 0, `Item ${item.id} must have a businessName`);
    assert.ok(/^https:\/\//i.test(item.businessUrl), `Item ${item.id} must have an HTTPS businessUrl`);
    assert.ok(item.rightsBasis.length > 0, `Item ${item.id} must record rightsBasis`);
    assert.ok(item.permittedUsage.length > 0, `Item ${item.id} must record permittedUsage`);
    assert.ok(item.author.length > 0, `Item ${item.id} must record creator attribution`);
    assert.ok(item.licenseName.length > 0, `Item ${item.id} must record licenseName`);
    assert.ok(/^https:\/\//i.test(item.sourceUrl), `Item ${item.id} must record sourceUrl`);
    assert.ok(
      !/[?&]utm_/i.test(item.videoUrl) && !/[?&]utm_/i.test(item.videoUrlLow),
      `Item ${item.id} video URL must not carry utm_* tracking params`
    );
    assert.ok(
      Math.min(item.width, item.height) >= 720,
      `Item ${item.id} (${item.width}x${item.height}) must meet >=720p minimum short-edge resolution`
    );
    assert.ok(
      !/\.(240p|360p|480p)\./i.test(item.videoUrl),
      `Item ${item.id} must not serve a 240p/360p/480p downgraded stream`
    );
    assert.ok(
      !/\.(240p|360p|480p)\./i.test(item.videoUrlLow),
      `Item ${item.id} videoUrlLow must not drop below 720p`
    );
    seenBusinesses.add(item.businessName.toLowerCase());
  }

  assert.ok(seenBusinesses.size >= 30, "Should cover at least 30 distinct commercial businesses");

  const validItem = APPROVED_DISCOVER_VIDEOS[0];

  // Unverified record must be rejected
  assert.strictEqual(
    sanitizeVideoRecord({ ...validItem, id: "test_unverified", verificationStatus: "unverified" }),
    null
  );

  // Missing business metadata must be rejected
  assert.strictEqual(
    sanitizeVideoRecord({ ...validItem, id: "test_no_biz", businessName: "" }),
    null
  );
  assert.strictEqual(
    sanitizeVideoRecord({ ...validItem, id: "test_no_biz_url", businessUrl: "", procinityBusinessId: "" }),
    null
  );

  // Low-resolution (<720p) or 480p/240p Wikimedia transcode URLs must be rejected
  assert.strictEqual(
    sanitizeVideoRecord({ ...validItem, id: "test_480p_dim", width: 854, height: 480 }),
    null
  );
  assert.strictEqual(
    sanitizeVideoRecord({
      ...validItem,
      id: "test_480p_url",
      videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/Example.webm/Example.webm.480p.vp9.webm",
    }),
    null
  );

  const deduped = deduplicateVideoPool([validItem, { ...validItem }]);
  assert.strictEqual(deduped.length, 1);
});

test("Discover video selection follows commercial priority order, category diversity, and business uniqueness", () => {
  const q = computeDiscoverVideoQuota(100);
  assert.ok(q >= 1 && q <= 15, `Quota for 100 items should be between 1 and 15, got ${q}`);

  const { selected } = selectDiscoverVideos({
    pool: APPROVED_DISCOVER_VIDEOS,
    nonVideoCount: 100,
    seed: 12345,
  });

  assert.strictEqual(selected.length, q);
  assert.strictEqual(selected[0].category, "Boutiques", "Priority 1 (Boutiques) should lead the feed");

  // Consecutive videos should not share a category when multiple categories are available
  for (let i = 1; i < selected.length; i++) {
    assert.notStrictEqual(
      selected[i].category,
      selected[i - 1].category,
      `Back-to-back videos at ${i - 1} and ${i} should not repeat category ${selected[i].category}`
    );
  }

  // Businesses should not repeat inside a single feed batch when sufficient unique businesses exist
  const bizNames = selected.map((v) => v.businessName.toLowerCase());
  assert.strictEqual(new Set(bizNames).size, bizNames.length, "Selected batch should contain unique businesses");

  // Boutiques + Restaurants + Bakeries (Tiers 1 & 2) should hold majority over Tier 4 & 5
  const topTierCount = selected.filter((v) => ["Boutiques", "Restaurants", "Bakeries"].includes(v.category)).length;
  assert.ok(topTierCount >= Math.ceil(selected.length * 0.45), "Tier 1 & 2 commercial categories should hold priority share");
});

test("ensureDiscoverVideosSeeded migrates schema, archives stale non-commercial rows, and serves active pool from SQLite", async () => {
  const sqlite = new DatabaseSync(":memory:");
  const migrationSql = fs.readFileSync(path.resolve("migrations/0013_discover_videos.sql"), "utf-8");
  sqlite.exec(migrationSql);

  // Insert a legacy non-curated DIY row that must be archived on seed
  sqlite
    .prepare(
      `INSERT INTO discover_videos (id, source_provider, source_url, caption, thumbnail_url, video_url, status, created_at, updated_at)
       VALUES ('legacy_diy_1', 'wikimedia_commons', 'https://commons.wikimedia.org/wiki/File:Old.webm', 'Old DIY clip', 'https://example.com/t.jpg', 'https://example.com/v.webm', 'active', 1000, 1000)`
    )
    .run();

  const d1 = {
    prepare(sql) {
      let args = [];
      return {
        bind(...a) {
          args = a.map((x) => (x === undefined ? null : x));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...args);
          return row ? (col ? row[col] : row) : null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...args), success: true };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...args);
          return { success: true, meta: { changes: info.changes } };
        },
      };
    },
  };

  const ok = await ensureDiscoverVideosSeeded({ DB: d1 });
  assert.strictEqual(ok, true, "Seeding should succeed cleanly against SQLite");

  const legacy = sqlite.prepare("SELECT status FROM discover_videos WHERE id = 'legacy_diy_1'").get();
  assert.strictEqual(legacy.status, "archived", "Legacy unverified video row must be archived");

  const pool = await getActiveDiscoverVideoPool({ DB: d1 });
  const cleanPool = deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
  assert.strictEqual(pool.length, cleanPool.length, "All curated unique videos should load from DB");

  const payload = await getDiscoverVideosPayload({ DB: d1 }, { nonVideoCount: 100, includePool: true });
  assert.strictEqual(payload.ok, true);
  assert.strictEqual(payload.poolSize, APPROVED_DISCOVER_VIDEOS.length);
  assert.ok(payload.videos.length >= 10);
});
