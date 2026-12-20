import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import {
  APPROVED_DISCOVER_VIDEOS,
  PERSONAL_CREATOR_SEEDS,
  PERSONAL_CHALLENGE_TAGS,
  sanitizeVideoRecord,
  deduplicateVideoPool,
  computeDiscoverVideoQuota,
  selectDiscoverVideos,
  ensureDiscoverVideosSeeded,
  getActiveDiscoverVideoPool,
  getDiscoverVideosPayload,
  isPlatformLeakText,
  cleanPersonalCreatorCaption,
  cleanPersonalCreatorName,
  isCorporateOrAdVideo,
  meetsHighQualityStandard,
  proxyDiscoverVideoMedia,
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
  const ratio = q / (100 + q);
  assert.ok(q >= 1 && ratio >= 0.10 && ratio <= 0.20 + 1e-12, `Quota for 100 items should target ~15% (max 20%), got ${q} (${(ratio * 100).toFixed(2)}%)`);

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

test("Personal creator filters reject corporate/ad posts and blurry/low-res streams while scrubbing platform references", () => {
  // Corporate & ad rejection
  assert.strictEqual(isCorporateOrAdVideo({ isAd: true, caption: "Morning walk" }), true);
  assert.strictEqual(isCorporateOrAdVideo({ commercialInfo: "brand", caption: "Coffee" }), true);
  assert.strictEqual(isCorporateOrAdVideo({ commerceInfo: { adv_promotable: true } }), true);
  assert.strictEqual(isCorporateOrAdVideo({ caption: "Use promo code SAVE20 for 20% off #sponsored" }), true);
  assert.strictEqual(isCorporateOrAdVideo({ authorName: "Acme Holdings LLC", handle: "acme_official" }), true);
  assert.strictEqual(
    isCorporateOrAdVideo({
      isAd: false,
      caption: "Sunday morning pour-over coffee and pastry walk in Brooklyn",
      authorName: "Marie",
      handle: "mariehilbertt",
    }),
    false
  );

  // Strict HD & bitrate anti-blurry quality floor
  assert.strictEqual(meetsHighQualityStandard({ width: 576, height: 1024, durationSec: 20, sizeBytes: 4000000 }), false);
  assert.strictEqual(meetsHighQualityStandard({ width: 720, height: 1280, durationSec: 3, sizeBytes: 1500000 }), false);
  assert.strictEqual(meetsHighQualityStandard({ width: 1080, height: 1920, durationSec: 20, hdSizeBytes: 1000000 }), false); // 50 KB/s blurry stream
  assert.strictEqual(meetsHighQualityStandard({ width: 1080, height: 1920, durationSec: 20, hdSizeBytes: 4200000 }), true);

  // Platform leak scrubbing
  assert.strictEqual(isPlatformLeakText("Watch on TikTok"), true);
  assert.strictEqual(isPlatformLeakText("Via Instagram Reels"), true);
  assert.strictEqual(isPlatformLeakText("Morning espresso bar in Kyoto"), false);

  const cleanedCaption = cleanPersonalCreatorCaption(
    "Weekend coffee stop on TikTok! https://www.tiktok.com/@marie #coffeevlog #fyp #tiktok #instagram",
    "Personal creator moment"
  );
  assert.strictEqual(isPlatformLeakText(cleanedCaption), false);
  assert.ok(cleanedCaption.includes("Weekend coffee stop"), `Expected clean caption text, got: ${cleanedCaption}`);

  assert.strictEqual(cleanPersonalCreatorName("@Instagram Creator Official"), "Creator");

  // creator_personal sanitization allows Procinity proxy media paths and blocks leaked upstream URLs
  const cleanCreatorRec = sanitizeVideoRecord({
    id: "creator_soc_tt_999001",
    sourceProvider: "creator_personal",
    caption: "Making homemade sourdough bread on Sunday morning",
    category: "Bakeries",
    location: "Chicago, USA",
    thumbnailUrl: "/api/discover/videos/thumb/creator_soc_tt_999001",
    videoUrl: "/api/discover/videos/media/creator_soc_tt_999001",
    videoUrlLow: "/api/discover/videos/media/creator_soc_tt_999001?q=h264",
    width: 1080,
    height: 1920,
    durationSec: 22,
    author: "Elena",
    verificationStatus: "verified",
    status: "active",
  });
  assert.ok(cleanCreatorRec !== null);
  assert.strictEqual(cleanCreatorRec.sourceUrl, "https://procinity.app/discover");
  assert.strictEqual(cleanCreatorRec.businessUrl, "https://procinity.app/discover");

  const leakedCreatorRec = sanitizeVideoRecord({
    id: "creator_soc_tt_999002",
    sourceProvider: "creator_personal",
    caption: "Homemade pasta",
    category: "Restaurants",
    thumbnailUrl: "https://p16-sign.tiktokcdn-us.com/cover.jpg",
    videoUrl: "/api/discover/videos/media/creator_soc_tt_999002",
    width: 1080,
    height: 1920,
    durationSec: 20,
    author: "Chef",
    verificationStatus: "verified",
    status: "active",
  });
  assert.strictEqual(leakedCreatorRec, null, "Leaked CDN thumbnail URL must be rejected");
});

test("Personal creator videos mix alongside existing sources with zero leaked fields or upstream headers", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.resolve("migrations/0013_discover_videos.sql"), "utf-8"));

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

  await ensureDiscoverVideosSeeded({ DB: d1 });

  // Insert a personal creator row as synced from an external personal creator feed
  const now = Date.now();
  sqlite
    .prepare(
      `INSERT INTO discover_videos
        (id, source_provider, source_title, source_url, caption, category, location,
         thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
         author, license_name, license_url, status, business_name, business_category, business_url,
         procinity_business_id, verification_status, verification_source,
         upstream_platform, upstream_post_ref, upstream_video_url, upstream_video_url_low, upstream_thumb_url,
         created_at, updated_at)
       VALUES ('creator_soc_tt_123456', 'creator_personal', 'Handmade ceramic mug glaze', 'https://procinity.app/discover',
               'Hand-glazing stoneware mugs in the studio', 'Shops', 'Brooklyn, USA',
               '/api/discover/videos/thumb/creator_soc_tt_123456', '/api/discover/videos/media/creator_soc_tt_123456',
               '/api/discover/videos/media/creator_soc_tt_123456?q=h264', 'video/mp4', 1080, 1920, 18,
               'Emme', 'Creator Feed', 'https://procinity.app/discover', 'active', 'Emme', 'Shops',
               'https://procinity.app/discover', '', 'verified', 'creator_personal_feed',
               'tiktok', 'https://www.tiktok.com/@emme/video/123456',
               'https://cdn.example-upstream.invalid/hd.mp4', 'https://cdn.example-upstream.invalid/h264.mp4',
               'https://cdn.example-upstream.invalid/thumb.jpg', ?, ?)`
    )
    .run(now, now);

  const payload = await getDiscoverVideosPayload({ DB: d1 }, { nonVideoCount: 100, includePool: true });
  assert.strictEqual(payload.ok, true);
  assert.strictEqual(payload.poolSize, APPROVED_DISCOVER_VIDEOS.length + 1);

  const serialized = JSON.stringify(payload);
  assert.strictEqual(isPlatformLeakText(serialized), false, "API JSON must not leak TikTok or Instagram anywhere");
  assert.ok(!serialized.includes("upstream_"), "API JSON must never expose private upstream columns");
  assert.ok(!serialized.includes("example-upstream.invalid"), "API JSON must never expose upstream CDN URLs");

  const hasPersonal = payload.pool.some((v) => v.sourceProvider === "creator_personal");
  const hasExisting = payload.pool.some((v) => v.sourceProvider === "wikimedia_commons");
  assert.strictEqual(hasPersonal, true, "Mixed pool must contain personal creator videos");
  assert.strictEqual(hasExisting, true, "Mixed pool must keep existing Discover video sources");

  // Verify media proxy scrubs upstream headers and enforces capped 206 byte-range streaming
  const origFetch = globalThis.fetch;
  let capturedFetchUrl = "";
  let capturedRange = "";
  globalThis.fetch = async (u, init = {}) => {
    capturedFetchUrl = String(u);
    capturedRange = (init.headers && init.headers.Range) || "";
    return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), {
      status: 206,
      headers: {
        "content-type": "video/mp4",
        "content-length": "8",
        "content-range": "bytes 0-7/1000",
        "x-tiktok-trace": "secret-trace",
        "server": "upstream-cdn",
      },
    });
  };
  try {
    const reqHd = new Request("https://procinity.app/api/discover/videos/media/creator_soc_tt_123456", {
      headers: { Range: "bytes=0-" },
    });
    const resHd = await proxyDiscoverVideoMedia({ DB: d1 }, reqHd, "creator_soc_tt_123456", { kind: "video" });
    assert.strictEqual(resHd.status, 206);
    assert.strictEqual(capturedFetchUrl, "https://cdn.example-upstream.invalid/hd.mp4");
    assert.strictEqual(capturedRange, "bytes=0-2097151", "Open-ended Range should cap at 2MB for fast playback startup");
    assert.strictEqual(resHd.headers.get("x-tiktok-trace"), null, "Upstream platform headers must be stripped");
    assert.strictEqual(resHd.headers.get("server"), null, "Upstream server header must be stripped");

    const reqH264 = new Request("https://procinity.app/api/discover/videos/media/creator_soc_tt_123456?q=h264");
    const resH264 = await proxyDiscoverVideoMedia({ DB: d1 }, reqH264, "creator_soc_tt_123456", { kind: "video" });
    assert.strictEqual(resH264.status, 206);
    assert.strictEqual(capturedFetchUrl, "https://cdn.example-upstream.invalid/h264.mp4");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Cold fresh DB immediately seeds personal creator videos without blocking and selects them alongside existing sources", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.resolve("migrations/0013_discover_videos.sql"), "utf-8"));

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

  const t0 = Date.now();
  const payload = await getDiscoverVideosPayload(
    { DB: d1 },
    { nonVideoCount: 100, includePool: true, syncPersonal: true, origin: "https://procinity.app" }
  );
  const elapsed = Date.now() - t0;

  assert.strictEqual(payload.ok, true);
  assert.ok(elapsed < 1500, `Cold fresh DB response should return quickly without blocking (${elapsed}ms)`);
  const personalInPool = payload.pool.filter((v) => v.sourceProvider === "creator_personal");
  const personalInBatch = payload.videos.filter((v) => v.sourceProvider === "creator_personal");
  assert.ok(personalInPool.length >= 10, `Expected >=10 personal creator videos in fresh DB pool, got ${personalInPool.length}`);
  assert.ok(personalInBatch.length >= 2, `Expected >=2 personal creator videos in feed batch, got ${personalInBatch.length}`);
  assert.ok(
    personalInPool.every((v) => /^https:\/\/procinity\.app\/api\/discover\/videos\/media\//.test(v.videoUrl)),
    "Personal creator videoUrl must stay proxied through Procinity"
  );
});

test("Ugandan pilao, lusaniya, and grilled chicken additions preserve all existing categories and uniqueness", () => {
  const deduped = deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
  assert.strictEqual(
    deduped.length,
    APPROVED_DISCOVER_VIDEOS.length,
    "Every curated catalog video must have a unique id, videoUrl, sourceUrl, and pageId"
  );

  const cats = new Set(APPROVED_DISCOVER_VIDEOS.map((v) => v.category));
  for (const requiredCat of ["Boutiques", "Restaurants", "Bakeries", "Shops", "Resorts", "Supermarkets", "Services"]) {
    assert.ok(cats.has(requiredCat), `Existing category ${requiredCat} must remain in catalog`);
  }

  const ugFoodMatches = APPROVED_DISCOVER_VIDEOS.filter((v) =>
    /uganda|kampala|pilao|chicken|chapati/i.test(`${v.caption} ${v.location} ${v.businessName}`)
  );
  assert.ok(ugFoodMatches.length >= 6, `Expected Ugandan/pilao/chicken catalog additions, found ${ugFoodMatches.length}`);

  const creatorFoodSeeds = PERSONAL_CREATOR_SEEDS.filter(
    (s) => s.category === "Restaurants" && /lusaniya|pilao|rolex|grilled chicken|fried chicken|muchomo|katogo|ugandan|kampala/i.test(`${s.fallbackCaption} ${s.location} ${s.fallbackAuthor}`)
  );
  assert.ok(creatorFoodSeeds.length >= 40, `Expected >=40 Ugandan/pilao/lusaniya/grilled-chicken creator seeds, found ${creatorFoodSeeds.length}`);

  const seedRefs = PERSONAL_CREATOR_SEEDS.map((s) => s.postRef);
  assert.strictEqual(new Set(seedRefs).size, seedRefs.length, "All PERSONAL_CREATOR_SEEDS postRefs must be unique");

  const tagNames = new Set(PERSONAL_CHALLENGE_TAGS.map((t) => t.tag));
  assert.ok(
    tagNames.has("lusaniya") && tagNames.has("pilao") && tagNames.has("ugandanstreetfood"),
    "Challenge discovery tags must include lusaniya, pilao, and ugandanstreetfood"
  );
});

test("Discover video quota enforces ~15% target and max 20% range at all sizes, ~60% TikTok dominance with other sources preserved, and no padding when eligible videos are scarce", () => {
  for (let n = 0; n <= 1000; n++) {
    const q = computeDiscoverVideoQuota(n);
    const total = n + q;
    const ratio = total > 0 ? q / total : 0;
    assert.ok(ratio <= 0.20 + 1e-12 && q * 4 <= n + 1e-12, `Ratio must never exceed 20% (n=${n}, q=${q}, ratio=${(ratio * 100).toFixed(2)}%)`);
    if (n >= 5) {
      assert.ok(ratio >= 0.10 - 1e-12, `Ratio must be at least 10% for n=${n} (q=${q}, ratio=${(ratio * 100).toFixed(2)}%)`);
    } else if (n < 3) {
      assert.strictEqual(q, 0, `Small batch n=${n} must have 0 videos to avoid exceeding 20%`);
    }
  }

  for (const largeN of [50, 100, 150, 200, 500]) {
    const q = computeDiscoverVideoQuota(largeN);
    const ratio = q / (largeN + q);
    assert.ok(
      ratio >= 0.10 && ratio <= 0.20 + 1e-12,
      `Large sample n=${largeN} should stay between 10% and 20%, got ${(ratio * 100).toFixed(2)}%`
    );
    assert.ok(
      Math.abs(ratio - 0.15) <= 0.05,
      `Large sample n=${largeN} should target ~15%, got ${(ratio * 100).toFixed(2)}%`
    );
  }

  // Scarce eligible videos: never pad with duplicates, broken, or unverified entries
  const smallPool = [
    APPROVED_DISCOVER_VIDEOS[0],
    APPROVED_DISCOVER_VIDEOS[1],
    { ...APPROVED_DISCOVER_VIDEOS[0] }, // duplicate id/url
    { ...APPROVED_DISCOVER_VIDEOS[2], verificationStatus: "unverified" },
    { ...APPROVED_DISCOVER_VIDEOS[3], status: "archived" },
  ];
  const scarceRes = selectDiscoverVideos({ pool: smallPool, nonVideoCount: 100, seed: 42 });
  assert.strictEqual(scarceRes.selected.length, 2, "Must only show the 2 unique eligible verified videos");
  assert.strictEqual(new Set(scarceRes.selected.map((v) => v.id)).size, 2);

  // Mixed pool with TikTok (creator_personal) + Wikimedia/other sources -> ~60% TikTok while preserving other sources
  const mockTikTokPool = Array.from({ length: 45 }, (_, k) => ({
    id: `creator_soc_tt_${700000 + k}`,
    sourceProvider: "creator_personal",
    caption: `Kampala fast food grill & pilao showcase #${k}`,
    category: k === 0 ? "Boutiques" : (k % 5 === 0 ? "Bakeries" : "Restaurants"),
    location: "Kampala, Uganda",
    thumbnailUrl: `/api/discover/videos/thumb/creator_soc_tt_${700000 + k}`,
    videoUrl: `/api/discover/videos/media/creator_soc_tt_${700000 + k}`,
    videoUrlLow: `/api/discover/videos/media/creator_soc_tt_${700000 + k}?q=h264`,
    mimeType: "video/mp4",
    width: 1080,
    height: 1920,
    durationSec: 20,
    author: `Creator ${k}`,
    businessName: `Creator ${k}`,
    verificationStatus: "verified",
    status: "active",
  }));
  const mixedPool = APPROVED_DISCOVER_VIDEOS.concat(mockTikTokPool);
  const mixedSel = selectDiscoverVideos({ pool: mixedPool, nonVideoCount: 100, seed: 777 });
  const ttCount = mixedSel.selected.filter((v) => v.sourceProvider === "creator_personal").length;
  const otCount = mixedSel.selected.length - ttCount;
  const ttPct = (ttCount / mixedSel.selected.length) * 100;
  assert.ok(ttPct >= 55 && ttPct <= 65, `TikTok share should be ~60%, got ${ttCount}/${mixedSel.selected.length} (${ttPct.toFixed(1)}%)`);
  assert.ok(otCount >= 5, `Other verified sources must not be abandoned, got ${otCount}`);
});

test("Client Discover pagination, scrolling, refreshes, and background updates maintain distinct posts at ~15% target (max 20%) and ~60% TikTok share", () => {
  const html = fs.readFileSync(path.resolve("public/index.html"), "utf-8");
  const idx = html.indexOf("var REAL_BIZ=[");
  const start = html.lastIndexOf("<script>", idx) + "<script>".length;
  const avsIdx = html.indexOf("var AVS=[", idx);
  const pipelineScript = html.slice(start, avsIdx);

  const buildStart = html.indexOf("window._discBuildCardsForList=function(list){");
  const buildMarker = "return interleaved;\n    };";
  const buildEnd = html.indexOf(buildMarker, buildStart);
  const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

  class MiniCard {
    constructor(htmlStr) {
      this.parentNode = null;
      this.attrs = {};
      const attrRe = /(data-[a-z0-9-]+)="([^"]*)"/gi;
      let m;
      while ((m = attrRe.exec(htmlStr)) !== null) {
        this.attrs[m[1]] = m[2];
      }
    }
    getAttribute(name) { return this.attrs[name] ?? null; }
    querySelector() { return null; }
  }
  class MiniView {
    constructor() {
      this.children = [];
      this.dataset = {};
    }
    setHtmlCards(cardHtmls) {
      this.children = [];
      this.appendHtmlCards(cardHtmls);
    }
    appendHtmlCards(cardHtmls) {
      for (const h of cardHtmls) {
        if (!h) continue;
        const c = new MiniCard(h);
        c.parentNode = this;
        this.children.push(c);
      }
    }
    querySelectorAll(sel) {
      if (sel === ".card[data-disc-id]") {
        return this.children.filter((c) => c.getAttribute("data-disc-id") != null);
      }
      if (sel.startsWith('.card[data-disc-video-id="')) {
        const id = sel.slice('.card[data-disc-video-id="'.length, -2);
        return this.children.filter((c) => c.getAttribute("data-disc-video-id") === id);
      }
      return [];
    }
    removeChild(node) {
      const idx = this.children.indexOf(node);
      if (idx >= 0) this.children.splice(idx, 1);
      node.parentNode = null;
    }
  }

  const miniView = new MiniView();
  const sandbox = {
    window: null,
    document: {
      getElementById: (id) => (id === "view" ? miniView : null),
      addEventListener: () => {},
      documentElement: { clientHeight: 800, scrollHeight: 0 },
      body: { scrollHeight: 0 },
    },
    navigator: { onLine: true },
    localStorage: {
      _m: new Map(),
      getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
      setItem(k, v) { this._m.set(k, String(v)); },
      removeItem(k) { this._m.delete(k); },
    },
    S: { tab: "discover", cat: null, q: "", near: false, likes: {}, hidden: {}, hiddenKeys: {}, blocked: {}, blockedKeys: {}, seed: 9101 },
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    fmtTextPrice: (s) => String(s ?? ""),
    score: (b) => (typeof b.r === "number" ? b.r : 4.5),
    match: () => true,
    addEventListener: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    Math, Date, Number, String, Array, Object, JSON, RegExp, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent,
  };
  sandbox.window = sandbox;

  vm.runInNewContext(pipelineScript, sandbox);
  vm.runInNewContext(buildCardsSnippet, sandbox);

  const mockTikTokPool = Array.from({ length: 60 }, (_, k) => ({
    id: `creator_soc_tt_${800000 + k}`,
    sourceProvider: "creator_personal",
    caption: `Ugandan street food pilao & lusaniya #${k}`,
    category: k % 8 === 0 ? "Boutiques" : (k % 6 === 0 ? "Bakeries" : "Restaurants"),
    location: "Kampala, Uganda",
    thumbnailUrl: `/api/discover/videos/thumb/creator_soc_tt_${800000 + k}`,
    videoUrl: `/api/discover/videos/media/creator_soc_tt_${800000 + k}`,
    videoUrlLow: `/api/discover/videos/media/creator_soc_tt_${800000 + k}?q=h264`,
    mimeType: "video/mp4",
    width: 1080,
    height: 1920,
    durationSec: 22,
    author: `Creator ${k}`,
    businessName: `Creator ${k}`,
    verificationStatus: "verified",
    status: "active",
  }));
  sandbox._discVideoMgr.setPool(APPROVED_DISCOVER_VIDEOS.concat(mockTikTokPool));

  function measureDom() {
    const cards = miniView.querySelectorAll(".card[data-disc-id]");
    const discIds = new Set();
    const vidIds = new Set();
    let nonVid = 0;
    let vid = 0;
    let ttVid = 0;
    for (const c of cards) {
      const did = c.getAttribute("data-disc-id");
      assert.ok(!discIds.has(did), `Duplicate distinct post card found in Discover feed: ${did}`);
      discIds.add(did);
      if (c.getAttribute("data-disc-type") === "video") {
        const vidId = c.getAttribute("data-disc-video-id");
        assert.ok(!vidIds.has(vidId), `Duplicate video ID found in Discover feed: ${vidId}`);
        vidIds.add(vidId);
        const vo = sandbox._discVideoMgr.getById(vidId);
        if (vo && vo.sourceProvider === "creator_personal") ttVid++;
        vid++;
      } else {
        nonVid++;
      }
    }
    const total = nonVid + vid;
    const pct = total > 0 ? (vid / total) * 100 : 0;
    const ttPct = vid > 0 ? (ttVid / vid) * 100 : 0;
    return { nonVid, vid, ttVid, total, pct, ttPct, vidIds };
  }

  // Page 1: initial render
  const initList = sandbox.BIZ.filter((b, i) => b && b.real && sandbox.IMGS[i]).slice(0, 60);
  sandbox._discVideoMgr.startRenderPass("|||9101|" + initList.length + "|0|0");
  const page1Html = sandbox._discBuildCardsForList(initList);
  miniView.setHtmlCards(page1Html);
  sandbox._discEnforceFeedVideoCap();
  const m1 = measureDom();
  assert.ok(m1.pct >= 10 && m1.pct <= 20 + 1e-12, `Page 1 out of 10%-20% range: ${m1.pct.toFixed(2)}%`);
  assert.ok(m1.ttPct >= 55 && m1.ttPct <= 65, `Page 1 TikTok share off ~60%: ${m1.ttPct.toFixed(2)}%`);

  // Pages 2..4: infinite scroll pagination batches
  const extraBatches = [
    Array.from({ length: 25 }, (_, k) => ({ n: `Scroll Biz A${k}`, c: "Restaurants", r: 4.7, d: "1.2 km", loc: "Kampala", t: "Fresh grill platter", e: "🍽️", img: `/assets/aistudio/1795954689380_4b8ed054.jpg`, logo: `/assets/aistudio/1795954689380_4b8ed054.jpg`, registered: true, real: true })),
    Array.from({ length: 25 }, (_, k) => ({ n: `Scroll Biz B${k}`, c: "Boutiques", r: 4.8, d: "2.0 km", loc: "Nairobi", t: "Curated boutique look", e: "👗", img: `/assets/aistudio/1795955620669_46ebd304.jpg`, logo: `/assets/aistudio/1795955620669_46ebd304.jpg`, registered: true, real: true })),
    Array.from({ length: 4 }, (_, k) => ({ n: `Scroll Biz Short${k}`, c: "Bakeries", r: 4.6, d: "0.8 km", loc: "Kampala", t: "Morning pastries", e: "🥐", img: `/assets/aistudio/1795955973441_e43cee66.jpg`, logo: `/assets/aistudio/1795955973441_e43cee66.jpg`, registered: true, real: true })),
  ];
  for (let bi = 0; bi < extraBatches.length; bi++) {
    const appended = sandbox._discAppendRealItems(extraBatches[bi]);
    const batchHtml = sandbox._discBuildCardsForList(appended, { isAppend: true });
    miniView.appendHtmlCards(batchHtml);
    sandbox._discEnforceFeedVideoCap();
    const mb = measureDom();
    assert.ok(mb.pct >= 10 && mb.pct <= 20 + 1e-12, `After scroll page ${bi + 2}, video ratio out of 10%-20%: ${mb.pct.toFixed(2)}%`);
    assert.ok(mb.ttPct >= 55 && mb.ttPct <= 65, `After scroll page ${bi + 2}, TikTok share off ~60%: ${mb.ttPct.toFixed(2)}%`);
  }

  // Simulate background cover-image load failures removing non-video cards -> cap enforcement keeps videos <= 20%
  const toDrop = miniView.children.filter((c) => c.getAttribute("data-disc-type") !== "video").slice(0, 30);
  for (const c of toDrop) miniView.removeChild(c);
  sandbox._discEnforceFeedVideoCap();
  const mAfterDrop = measureDom();
  assert.ok(mAfterDrop.pct <= 20 + 1e-12, `After non-video removals, video ratio exceeded 20%: ${mAfterDrop.pct.toFixed(2)}%`);

  // Simulate feed refresh (resetRotation + fresh seed pass)
  sandbox.S.seed = 424242;
  sandbox._discVideoMgr.resetRotation();
  const refreshList = sandbox.BIZ.filter((b, i) => b && b.real && sandbox.IMGS[i]).slice(0, 100);
  sandbox._discVideoMgr.startRenderPass("|||424242|" + refreshList.length + "|0|0");
  const refreshHtml = sandbox._discBuildCardsForList(refreshList);
  miniView.setHtmlCards(refreshHtml);
  sandbox._discEnforceFeedVideoCap();
  const mRefresh = measureDom();
  assert.ok(mRefresh.pct >= 10 && mRefresh.pct <= 20 + 1e-12, `After refresh, video ratio out of 10%-20%: ${mRefresh.pct.toFixed(2)}%`);
  assert.ok(mRefresh.ttPct >= 55 && mRefresh.ttPct <= 65, `After refresh, TikTok share off ~60%: ${mRefresh.ttPct.toFixed(2)}%`);
});



