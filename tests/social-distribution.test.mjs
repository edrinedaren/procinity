import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { rankSocialFeedPosts, getPublicSocialFeed } from "../src/socialSync.js";

const HOUR = 3600_000;

function makeSqliteEnv() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE external_social_posts (
      id TEXT PRIMARY KEY,
      dedupe_key TEXT UNIQUE,
      source_kind TEXT,
      source_id TEXT,
      source_name TEXT,
      author_name TEXT,
      author_handle TEXT,
      author_avatar TEXT,
      author_url TEXT,
      title TEXT,
      content TEXT,
      original_url TEXT,
      image_url TEXT,
      external_link_url TEXT,
      external_link_title TEXT,
      published_at TEXT,
      published_ts INTEGER,
      topic TEXT,
      feed_section TEXT,
      extra_json TEXT,
      orig_likes INTEGER,
      orig_comments INTEGER,
      orig_reposts INTEGER,
      status TEXT,
      moderation_status TEXT,
      moderation_version INTEGER,
      moderation_reason TEXT,
      content_hash TEXT,
      fetched_at INTEGER,
      updated_at INTEGER
    );
    CREATE TABLE social_sync_state (
      source_id TEXT PRIMARY KEY,
      source_kind TEXT,
      source_name TEXT,
      feed_url TEXT,
      status TEXT,
      detail TEXT,
      posts_count INTEGER,
      last_sync_at INTEGER
    );
    CREATE TABLE social_feed_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT,
      updated_at INTEGER
    );
    CREATE TABLE social_post_likes (
      post_id TEXT,
      user_id TEXT,
      created_at INTEGER
    );
    CREATE TABLE social_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT,
      user_id TEXT,
      parent_comment_id TEXT,
      status TEXT,
      created_at INTEGER
    );
    CREATE TABLE social_comment_likes (
      post_id TEXT,
      comment_id TEXT,
      user_id TEXT,
      created_at INTEGER
    );
    CREATE TABLE user_follows (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      target_type TEXT,
      target_id TEXT,
      target_key TEXT,
      created_at INTEGER
    );
    CREATE TABLE external_social_profiles (
      id TEXT PRIMARY KEY,
      source_id TEXT,
      actor TEXT,
      handle TEXT,
      status TEXT
    );
    CREATE TABLE blocked_entities (
      user_id TEXT,
      entity_type TEXT,
      entity_id TEXT,
      entity_key TEXT
    );
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      state TEXT
    );
    CREATE TABLE businesses (
      id TEXT PRIMARY KEY,
      name TEXT,
      category TEXT,
      location TEXT,
      logo TEXT
    );
    CREATE TABLE business_posts (
      id TEXT PRIMARY KEY,
      business_id TEXT,
      user_id TEXT,
      content TEXT,
      image TEXT,
      created_at INTEGER,
      moderation_status TEXT
    );
    CREATE TABLE user_moderation_status (
      user_id TEXT PRIMARY KEY,
      is_banned INTEGER
    );
  `);

  const wrapStmt = (sql) => {
    let bound = [];
    const execStmt = () => {
      if (/^\s*(CREATE|ALTER)\s+/i.test(sql)) {
        try { db.exec(sql); } catch {}
        return null;
      }
      return db.prepare(sql);
    };
    const api = {
      bind(...args) {
        bound = args;
        return api;
      },
      async first() {
        const stmt = execStmt();
        return stmt ? (stmt.get(...bound) || null) : null;
      },
      async all() {
        const stmt = execStmt();
        return { results: stmt ? stmt.all(...bound) : [] };
      },
      async run() {
        const stmt = execStmt();
        if (!stmt) return { success: true, meta: { changes: 0 } };
        const res = stmt.run(...bound);
        return { success: true, meta: { changes: Number(res.changes || 0) } };
      },
    };
    return api;
  };

  return {
    db,
    env: {
      DB: {
        prepare: wrapStmt,
        async batch(stmts) {
          const out = [];
          for (const s of stmts) out.push(await s.run());
          return out;
        },
      },
    },
  };
}

test("getPublicSocialFeed retrieves full pool beyond old 320 cap and includes older viral posts", async () => {
  const { db, env } = makeSqliteEnv();
  const now = Date.now();
  const ins = db.prepare(`
    INSERT INTO external_social_posts(
      id, dedupe_key, source_kind, source_id, source_name, author_name, author_handle,
      author_avatar, author_url, title, content, original_url, image_url, external_link_url,
      external_link_title, published_at, published_ts, topic, feed_section, extra_json,
      orig_likes, orig_comments, orig_reposts, status, moderation_status, moderation_version,
      moderation_reason, content_hash, fetched_at, updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  // Insert 420 recent low-engagement posts + 1 older viral post that used to be dropped by LIMIT 320
  for (let i = 0; i < 420; i++) {
    const ts = now - i * 60_000;
    const isRss = i % 4 === 0;
    ins.run(
      `post_${i}`, `dk_${i}`,
      isRss ? "rss" : "bluesky",
      isRss ? `rss_s${i % 6}` : `bsky_s${i % 8}`,
      isRss ? `Pub ${i % 6}` : `Feed ${i % 8}`,
      `Author ${i % 30}`, isRss ? "" : `author${i % 30}.bsky.social`,
      "", "", isRss ? `Headline ${i}` : "", `Substantive body text describing insight number ${i} in detail.`,
      `https://example.org/p/${i}`, "", isRss ? `https://example.org/p/${i}` : "", "",
      new Date(ts).toISOString(), ts,
      ["Technology", "Business & finance", "Design", "Marketing", "Education"][i % 5],
      "explore", "{}",
      isRss ? null : (i % 5 === 0 ? 4 : 0),
      isRss ? null : 0,
      isRss ? null : 0,
      "active", "approved", 1, "", `h_${i}`, now, now
    );
  }
  const viralTs = now - 50 * HOUR;
  ins.run(
    "viral_old_beyond_320", "dk_viral_old", "bluesky", "bsky_founders", "Founders Feed",
    "Viral Founder", "viralfounder.bsky.social", "", "", "",
    "Breakthrough operational lessons from scaling past ten thousand customers globally.",
    "https://example.org/viral", "https://example.org/viral.jpg", "", "",
    new Date(viralTs).toISOString(), viralTs, "Business & finance", "community", "{}",
    10539, 117, 2316, "active", "approved", 1, "", "h_viral", now, now
  );

  const page0 = await getPublicSocialFeed(env, { limit: 20, offset: 0 });
  assert.equal(page0.total, 421, "All 421 eligible posts must be included (not truncated to 320)");
  assert.equal(page0.items[0].id, "viral_old_beyond_320", "Older viral post beyond 320 newest must surface at the top");

  // Pagination across first 5 pages must yield 100 unique posts with zero duplicates
  const seen = new Set();
  for (let offset = 0; offset < 100; offset += 20) {
    const p = await getPublicSocialFeed(env, { limit: 20, offset });
    assert.equal(p.items.length, 20);
    for (const it of p.items) {
      assert.equal(seen.has(it.id), false, `Duplicate item ${it.id} at offset=${offset}`);
      seen.add(it.id);
    }
  }
  assert.equal(seen.size, 100);
  db.close();
});

test("rankSocialFeedPosts balances velocity, views/engagement-rate, quality, and follows", () => {
  const now = 1_765_000_000_000;

  // 1. Velocity: fast-rising 2h post competes strongly against older stagnant post with slightly more total likes
  const velRanked = rankSocialFeedPosts([
    { id: "old_slow", source_kind: "bluesky", author_handle: "a1.bsky.social", source_id: "s1", topic: "Tech", orig_likes: 60, orig_comments: 3, orig_reposts: 4, published_ts: now - 120 * HOUR },
    { id: "new_fast", source_kind: "bluesky", author_handle: "a2.bsky.social", source_id: "s2", topic: "Design", orig_likes: 45, orig_comments: 8, orig_reposts: 12, published_ts: now - 1.5 * HOUR },
  ], { now, includeDiscoverySlots: false });
  assert.equal(velRanked[0].id, "new_fast", "High-velocity recent post must outrank stagnant older post");

  // 2. Engagement rate relative to views lifts resonant post over high-impression low-engagement post
  const rateRanked = rankSocialFeedPosts([
    { id: "low_rate", source_kind: "bluesky", author_handle: "v1.bsky.social", source_id: "s1", topic: "Tech", orig_likes: 10, orig_comments: 1, orig_reposts: 0, orig_views: 50000, published_ts: now - 5 * HOUR },
    { id: "high_rate", source_kind: "bluesky", author_handle: "v2.bsky.social", source_id: "s2", topic: "Design", orig_likes: 10, orig_comments: 1, orig_reposts: 0, orig_views: 150, published_ts: now - 5 * HOUR },
  ], { now, includeDiscoverySlots: false });
  assert.equal(rateRanked[0].id, "high_rate", "Higher engagement-to-view ratio must rank higher for equal raw engagement");

  // 3. Quality completeness favors rich media + substantive copy over bare thin text
  const qualRanked = rankSocialFeedPosts([
    { id: "thin", source_kind: "bluesky", author_handle: "q1.bsky.social", source_id: "s1", topic: "Tech", content: "hi", orig_likes: 10, orig_comments: 0, orig_reposts: 0, published_ts: now - 6 * HOUR },
    { id: "rich", source_kind: "bluesky", author_handle: "q2.bsky.social", source_id: "s2", topic: "Design", content: "Detailed breakdown of how modern small businesses improve conversion and retention with fast mobile discovery experiences.".repeat(2), image_url: "https://example.org/img.jpg", external_link_url: "https://example.org/article", orig_likes: 10, orig_comments: 0, orig_reposts: 0, published_ts: now - 6 * HOUR },
  ], { now, includeDiscoverySlots: false });
  assert.equal(qualRanked[0].id, "rich", "Rich post with image, link, and substantive copy must outrank bare thin text");

  // 4. Followed-account boost elevates followed creator in Explore
  const followRanked = rankSocialFeedPosts([
    { id: "stranger", source_kind: "bluesky", author_handle: "stranger.bsky.social", source_id: "s1", topic: "Tech", orig_likes: 12, orig_comments: 1, orig_reposts: 0, published_ts: now - 4 * HOUR },
    { id: "followed", source_kind: "bluesky", author_handle: "mycreator.bsky.social", source_id: "s2", topic: "Design", orig_likes: 12, orig_comments: 1, orig_reposts: 0, published_ts: now - 4 * HOUR },
  ], { now, includeDiscoverySlots: false, followedKeys: new Set(["mycreator.bsky.social"]) });
  assert.equal(followRanked[0].id, "followed", "Followed creator must receive boost in Explore");
});

test("rankSocialFeedPosts normalizes cross-platform outlets and keeps seen viral posts above filler", () => {
  const now = 1_765_000_000_000;

  // Cross-platform TechCrunch normalization: techcrunch.com (Bluesky) and TechCrunch (RSS) must not appear back-to-back
  const outletPool = [
    { id: "tc_bsky", source_kind: "bluesky", author_name: "TechCrunch", author_handle: "techcrunch.com", source_id: "bsky_techcrunch", topic: "Tech", orig_likes: 300, orig_comments: 20, orig_reposts: 50, published_ts: now - 2 * HOUR },
    { id: "tc_rss", source_kind: "rss", author_name: "TechCrunch", author_handle: "", source_id: "rss_techcrunch", topic: "Tech", title: "Startup Raises Series B", content: "Detailed funding report for enterprise AI tooling.", external_link_url: "https://techcrunch.com/1", orig_likes: null, orig_comments: null, published_ts: now - 0.5 * HOUR },
    { id: "other_1", source_kind: "bluesky", author_name: "Economist", author_handle: "economist.com", source_id: "bsky_economist", topic: "Business", orig_likes: 120, orig_comments: 12, orig_reposts: 20, published_ts: now - 3 * HOUR },
    { id: "other_2", source_kind: "lemmy", author_name: "Alice", author_handle: "alice@lemmy.world", source_id: "lemmy_tech", topic: "Science", orig_likes: 90, orig_comments: 15, orig_reposts: 10, published_ts: now - 3 * HOUR },
    { id: "other_3", source_kind: "bluesky", author_name: "Design Lead", author_handle: "designlead.bsky.social", source_id: "bsky_design", topic: "Design", orig_likes: 85, orig_comments: 8, orig_reposts: 12, published_ts: now - 2.5 * HOUR },
  ];
  const outletRanked = rankSocialFeedPosts(outletPool, { now, includeDiscoverySlots: false });
  const tcBskyIdx = outletRanked.findIndex((p) => p.id === "tc_bsky");
  const tcRssIdx = outletRanked.findIndex((p) => p.id === "tc_rss");
  assert.ok(Math.abs(tcBskyIdx - tcRssIdx) >= 2, `Expected normalized TechCrunch posts spaced apart, got indices ${tcBskyIdx} and ${tcRssIdx}`);

  // Soft seen demotion: seen viral post rotates behind unseen strong posts, NOT behind stale 0-like filler
  const seenPool = [
    { id: "viral_seen", source_kind: "bluesky", author_handle: "v1.bsky.social", source_id: "s1", topic: "Business", orig_likes: 9000, orig_comments: 200, orig_reposts: 1500, published_ts: now - 6 * HOUR },
    { id: "unseen_good", source_kind: "bluesky", author_handle: "u1.bsky.social", source_id: "s2", topic: "Tech", orig_likes: 50, orig_comments: 6, orig_reposts: 10, published_ts: now - 4 * HOUR },
    { id: "stale_filler", source_kind: "bluesky", author_handle: "f1.bsky.social", source_id: "s3", topic: "Marketing", orig_likes: 0, orig_comments: 0, orig_reposts: 0, published_ts: now - 90 * HOUR },
  ];
  const rotated = rankSocialFeedPosts(seenPool, {
    now,
    seed: "refresh_soft_1",
    seenIds: new Set(["viral_seen"]),
    includeDiscoverySlots: false,
  });
  assert.equal(rotated[0].id, "unseen_good", "Unseen engaged post rotates ahead on refresh");
  assert.equal(rotated[1].id, "viral_seen", "Seen viral post remains eligible ahead of stale 0-like filler");
  assert.equal(rotated[2].id, "stale_filler");
});

test("rankSocialFeedPosts prevents single creator dominance and mixes platforms cleanly across pages", () => {
  const now = 1_765_000_000_000;
  const pool = [];
  for (let i = 0; i < 12; i++) {
    pool.push({
      id: `spammer_${i}`, source_kind: "bluesky", author_handle: "spammer.bsky.social", source_id: "bsky_spam",
      topic: "Business & finance", orig_likes: 500 - i * 5, orig_comments: 20, orig_reposts: 40,
      published_ts: now - (2 + i) * HOUR,
    });
  }
  const distinctBlurbs = [
    "Shipping small weekly improvements beats waiting six months for a monolithic product overhaul.",
    "Field notes from photographing alpine architecture under shifting overcast coastal winter skies.",
    "How independent cafes structure wholesale roasting partnerships to stabilize seasonal cash flow.",
    "Accessible contrast ratios and generous line height dramatically reduce reader fatigue on mobile.",
    "Practical inventory forecasting tactics for boutique hardware makers managing lead times.",
    "Lessons learned migrating regional clinic scheduling workflows to offline-first web forms.",
    "Why technical mentorship programs thrive when paired with real code review ownership.",
    "Designing calm notification hierarchies that respect deep work and asynchronous teams.",
    "Solar microgrid maintenance benchmarks gathered across twelve rural community cooperatives.",
    "Balancing handmade ceramic glaze variation with predictable packaging and freight safety.",
    "Comparative latency benchmarks between edge-cached JSON feeds and streaming SQL queries.",
    "Building trustworthy customer onboarding emails without aggressive countdown urgency tactics.",
    "Urban timber retrofit economics across mid-century office buildings entering residential use.",
    "Acoustic dampening strategies that preserve open studio sightlines in coworking spaces.",
    "Evaluating supplier resilience beyond lowest unit cost for specialty textile workshops.",
    "Practical accessibility audits for interactive data tables and keyboard-only workflows.",
    "Field observations on soil moisture retention after switching orchards to cover crops.",
    "Clear API versioning policies reduce partner churn during major platform transitions.",
  ];
  for (let i = 0; i < 18; i++) {
    const kind = i % 5 === 0 ? "rss" : (i % 5 === 1 ? "lemmy" : "bluesky");
    pool.push({
      id: `div_${i}`, source_kind: kind, author_handle: kind === "rss" ? "" : `creator${i}.bsky.social`,
      author_name: `Creator ${i}`, source_id: `src_${i}`,
      topic: ["Technology", "Design", "Marketing", "Education", "Photography", "Science"][i % 6],
      title: kind === "rss" ? `Editorial ${i}: ${distinctBlurbs[i].slice(0, 36)}` : "",
      content: distinctBlurbs[i],
      external_link_url: kind === "rss" ? `https://example.org/ed/${i}` : "",
      orig_likes: kind === "rss" ? null : 180 - i * 4,
      orig_comments: kind === "rss" ? null : 12,
      orig_reposts: kind === "rss" ? null : 20,
      published_ts: now - (1 + (i % 10)) * HOUR,
    });
  }
  const ranked = rankSocialFeedPosts(pool, { now, includeDiscoverySlots: true, pageSize: 20 });
  const page1 = ranked.slice(0, 20);
  const spammerCount = page1.filter((p) => p.author_handle === "spammer.bsky.social").length;
  assert.ok(spammerCount <= 3, `Expected dominating creator capped on page 1, got ${spammerCount}/20`);
  for (let i = 1; i < page1.length; i++) {
    const prevA = page1[i - 1].author_handle || page1[i - 1].author_name;
    const curA = page1[i].author_handle || page1[i].author_name;
    assert.notEqual(curA, prevA, `Consecutive duplicate creator ${curA} at indices ${i - 1},${i}`);
  }
  const kinds = new Set(page1.map((p) => p.source_kind));
  assert.ok(kinds.has("bluesky") && (kinds.has("rss") || kinds.has("lemmy")), `Expected multi-platform mix on page 1, got ${[...kinds].join(",")}`);
});

test("rankSocialFeedPosts and getPublicSocialFeed strictly exclude moderated/blocked posts from all buckets including random discovery", async () => {
  const now = 1_765_000_000_000;
  const badModStatuses = ["rejected", "quarantined", "blocked", "removed", "flagged"];
  const badPostStatuses = ["moderation_blocked", "moderation_quarantined", "deleted", "removed", "hidden"];

  const directPool = [
    { id: "safe_approved", source_kind: "bluesky", author_handle: "safe1.bsky.social", source_id: "s1", topic: "Tech", content: "Clean safe approved post about web engineering best practices.", orig_likes: 5, published_ts: now - 3 * HOUR, status: "active", moderation_status: "approved" },
    { id: "safe_pending", source_kind: "bluesky", author_handle: "safe2.bsky.social", source_id: "s2", topic: "Design", content: "Clean safe pending audit post about accessibility and typography.", orig_likes: 0, published_ts: now - 2 * HOUR, status: "active", moderation_status: "pending_vision_audit" },
    ...badModStatuses.map((ms, idx) => ({
      id: `bad_mod_${ms}`, source_kind: "bluesky", author_handle: `badm${idx}.bsky.social`, source_id: `bm${idx}`,
      topic: "Tech", content: `Disallowed viral post with moderation_status ${ms}`, orig_likes: 99999,
      published_ts: now - (idx + 1) * HOUR, status: "active", moderation_status: ms,
    })),
    ...badPostStatuses.map((st, idx) => ({
      id: `bad_st_${st}`, source_kind: "bluesky", author_handle: `bads${idx}.bsky.social`, source_id: `bs${idx}`,
      topic: "Tech", content: `Disallowed post with status ${st}`, orig_likes: 88888,
      published_ts: now - (idx + 10) * HOUR, status: st, moderation_status: "approved",
    })),
  ];

  const ranked = rankSocialFeedPosts(directPool, { now, seed: "mod_audit_seed", includeDiscoverySlots: true, pageSize: 20 });
  const rankedIds = new Set(ranked.map((p) => p.id));
  assert.deepEqual([...rankedIds].sort(), ["safe_approved", "safe_pending"]);

  // Verify SQL gate + stripInternalPostFields in getPublicSocialFeed
  const { db, env } = makeSqliteEnv();
  const realNow = Date.now();
  const ins = db.prepare(`
    INSERT INTO external_social_posts(
      id, dedupe_key, source_kind, source_id, source_name, author_name, author_handle,
      author_avatar, author_url, title, content, original_url, image_url, external_link_url,
      external_link_title, published_at, published_ts, topic, feed_section, extra_json,
      orig_likes, orig_comments, orig_reposts, status, moderation_status, moderation_version,
      moderation_reason, content_hash, fetched_at, updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  for (const p of directPool) {
    const ts = realNow - 2 * HOUR;
    ins.run(
      p.id, `dk_${p.id}`, p.source_kind, p.source_id, p.source_id, p.author_handle, p.author_handle,
      "", "", "", p.content, `https://example.org/${p.id}`, "", "", "",
      new Date(ts).toISOString(), ts, p.topic, "explore", "{}",
      p.orig_likes, 0, 0, p.status, p.moderation_status, 1, "", `h_${p.id}`, realNow, realNow
    );
  }
  const feed = await getPublicSocialFeed(env, { limit: 20, offset: 0, seed: "sql_mod_check" });
  assert.equal(feed.total, 2);
  const feedIds = feed.items.map((x) => x.id).sort();
  assert.deepEqual(feedIds, ["safe_approved", "safe_pending"]);
  for (const it of feed.items) {
    assert.equal("status" in it, false, "Internal status field must be stripped from public API response");
    assert.equal("moderation_status" in it, false, "Internal moderation_status field must be stripped from public API response");
  }
  db.close();
});

test("rankSocialFeedPosts mixes new (including low-engagement), popular, and older random discovery posts naturally", () => {
  const now = 1_765_000_000_000;
  const pool = [];
  // 25 popular posts (medium age, high engagement)
  for (let i = 0; i < 25; i++) {
    pool.push({
      id: `pop_${i}`, source_kind: "bluesky", author_handle: `popcreator${i}.bsky.social`,
      source_id: `pop_s${i % 6}`, topic: ["Technology", "Business", "Design", "Marketing", "Science"][i % 5],
      content: `Popular industry insight number ${i} discussing product strategy and customer retention metrics.`,
      image_url: i % 2 === 0 ? `https://example.org/pop${i}.jpg` : "",
      orig_likes: 300 + i * 25, orig_comments: 20 + i, orig_reposts: 40 + i,
      published_ts: now - (30 + i * 2) * HOUR, status: "active", moderation_status: "approved",
    });
  }
  // 25 new low/zero-engagement posts (<=20h old)
  for (let i = 0; i < 25; i++) {
    pool.push({
      id: `new_low_${i}`, source_kind: "bluesky", author_handle: `smallcreator${i}.bsky.social`,
      source_id: `new_s${i % 5}`, topic: ["Photography", "Education", "Health", "Finance", "Art"][i % 5],
      content: `Fresh perspective ${i} from an emerging studio sharing behind-the-scenes craft and lessons learned.`,
      image_url: i % 3 === 0 ? `https://example.org/new${i}.jpg` : "",
      orig_likes: i % 4 === 0 ? 1 : 0, orig_comments: 0, orig_reposts: 0,
      published_ts: now - (0.5 + i * 0.6) * HOUR, status: "active", moderation_status: "approved",
    });
  }
  // 25 older archive posts (8-20 days old, modest engagement, mixed RSS/Bluesky)
  for (let i = 0; i < 25; i++) {
    const isRss = i % 2 === 0;
    pool.push({
      id: `arch_${i}`, source_kind: isRss ? "rss" : "bluesky",
      author_name: `Archive Writer ${i}`, author_handle: isRss ? "" : `arch${i}.bsky.social`,
      source_id: isRss ? `rss_a${i % 4}` : `bsky_a${i % 4}`,
      topic: ["Architecture", "History", "Travel", "Culinary", "Music"][i % 5],
      title: isRss ? `Evergreen Archive Essay ${i}: Craftsmanship Over Time` : "",
      content: `Timeless evergreen story ${i} exploring durable design patterns and regional maker communities.`,
      external_link_url: isRss ? `https://archive.example.org/essay/${i}` : "",
      orig_likes: isRss ? null : (i % 3 === 0 ? 2 : 0), orig_comments: isRss ? null : 0, orig_reposts: isRss ? null : 0,
      published_ts: now - (8 * 24 + i * 10) * HOUR, status: "active", moderation_status: "approved",
    });
  }

  const p1 = rankSocialFeedPosts(pool, { now, seed: "mix_seed_alpha", includeDiscoverySlots: true, pageSize: 20 }).slice(0, 20);
  const p2 = rankSocialFeedPosts(pool, { now, seed: "mix_seed_beta", includeDiscoverySlots: true, pageSize: 20 }).slice(0, 20);

  const countCats = (page) => ({
    popular: page.filter((p) => p.id.startsWith("pop_")).length,
    newLow: page.filter((p) => p.id.startsWith("new_low_")).length,
    archive: page.filter((p) => p.id.startsWith("arch_")).length,
  });
  const c1 = countCats(p1);
  const c2 = countCats(p2);

  assert.ok(c1.popular >= 4 && c1.popular <= 12, `Popular should be represented without dominating (got ${c1.popular}/20)`);
  assert.ok(c1.newLow >= 4, `New low-engagement posts should have meaningful representation (got ${c1.newLow}/20)`);
  assert.ok(c1.archive >= 2, `Older archive posts should resurface via random discovery (got ${c1.archive}/20)`);

  // Non-rigid, genuinely varied ordering across refresh seeds
  const order1 = p1.map((p) => p.id).join(",");
  const order2 = p2.map((p) => p.id).join(",");
  assert.notEqual(order1, order2, "Different refresh seeds must produce varied feed orders");
  const catSeq1 = p1.map((p) => p.id.split("_")[0]).join(",");
  const catSeq2 = p2.map((p) => p.id.split("_")[0]).join(",");
  assert.notEqual(catSeq1, catSeq2, "Category sequence must vary naturally instead of following a rigid repeating pattern");
  assert.ok(c2.newLow >= 4 && c2.archive >= 2, `Second refresh must keep all categories represented: ${JSON.stringify(c2)}`);
});

test("rankSocialFeedPosts prevents near-duplicate stories from appearing consecutively", () => {
  const now = 1_765_000_000_000;
  const dupPool = [
    { id: "dup_url_1", source_kind: "rss", author_name: "Outlet One", source_id: "s1", topic: "Business", title: "Vodafone says cyberattack exposed internal billing portal records", external_link_url: "https://news.example.org/vodafone-cyberattack?utm_source=rss", published_ts: now - 2 * HOUR, orig_likes: 50, status: "active", moderation_status: "approved" },
    { id: "dup_url_2", source_kind: "bluesky", author_handle: "reporter2.bsky.social", source_id: "s2", topic: "Tech", content: "Vodafone says cyberattack exposed internal billing portal records earlier today", external_link_url: "https://news.example.org/vodafone-cyberattack?ref=bsky", published_ts: now - 2.1 * HOUR, orig_likes: 48, status: "active", moderation_status: "approved" },
    { id: "dup_title_1", source_kind: "bluesky", author_handle: "vc1.bsky.social", source_id: "s3", topic: "Business", content: "The 38 top biotech, pharma, health, and wellness startups from the latest cohort", published_ts: now - 3 * HOUR, orig_likes: 45, status: "active", moderation_status: "approved" },
    { id: "dup_title_2", source_kind: "bluesky", author_handle: "vc2.bsky.social", source_id: "s4", topic: "Health", content: "The 38 top biotech, pharma, health, and wellness startups from the latest cohort announced", published_ts: now - 3.1 * HOUR, orig_likes: 44, status: "active", moderation_status: "approved" },
    { id: "unique_1", source_kind: "bluesky", author_handle: "u1.bsky.social", source_id: "s5", topic: "Design", content: "How typographic rhythm shapes reading speed on handheld editorial screens.", published_ts: now - 4 * HOUR, orig_likes: 20, status: "active", moderation_status: "approved" },
    { id: "unique_2", source_kind: "rss", author_name: "Craft Mag", source_id: "s6", topic: "Architecture", title: "Adaptive reuse transforms historic timber warehouses into civic libraries", external_link_url: "https://craft.example.org/timber-libraries", published_ts: now - 5 * HOUR, status: "active", moderation_status: "approved" },
    { id: "unique_3", source_kind: "bluesky", author_handle: "u3.bsky.social", source_id: "s7", topic: "Photography", content: "Long exposure coastal twilight studies photographed along the Oregon coast.", published_ts: now - 6 * HOUR, orig_likes: 18, status: "active", moderation_status: "approved" },
    { id: "unique_4", source_kind: "bluesky", author_handle: "u4.bsky.social", source_id: "s8", topic: "Culinary", content: "Sourdough hydration experiments comparing heritage spelt and hard red winter wheat.", published_ts: now - 7 * HOUR, orig_likes: 15, status: "active", moderation_status: "approved" },
  ];

  const ranked = rankSocialFeedPosts(dupPool, { now, includeDiscoverySlots: true, pageSize: 8 });
  const pos = Object.fromEntries(ranked.map((p, i) => [p.id, i]));
  assert.ok(Math.abs(pos.dup_url_1 - pos.dup_url_2) >= 2, `Near-duplicate URL/headline posts must be spaced apart, got ${pos.dup_url_1} and ${pos.dup_url_2}`);
  assert.ok(Math.abs(pos.dup_title_1 - pos.dup_title_2) >= 2, `Near-duplicate title/prefix posts must be spaced apart, got ${pos.dup_title_1} and ${pos.dup_title_2}`);
});

