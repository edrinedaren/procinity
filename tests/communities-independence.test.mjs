import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { rankCommunityFeedPosts, rankSocialFeedPosts, getPublicSocialFeed } from "../src/socialSync.js";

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
    CREATE TABLE external_social_communities (
      id TEXT PRIMARY KEY,
      source_id TEXT,
      feed_uri TEXT,
      name TEXT,
      emoji TEXT,
      avatar TEXT,
      topic TEXT,
      description TEXT,
      like_count INTEGER,
      members_count INTEGER,
      active_week INTEGER,
      members_label TEXT,
      source_platform TEXT,
      is_uganda INTEGER,
      community_url TEXT,
      status TEXT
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
      email_normalized TEXT,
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
    let args = [];
    const execStmt = () => {
      if (/^\s*(CREATE|ALTER)\s+/i.test(sql)) {
        try { db.exec(sql); } catch {}
        return null;
      }
      return db.prepare(sql);
    };
    const api = {
      bind(...params) {
        args = params;
        return api;
      },
      async all() {
        const stmt = execStmt();
        return { results: stmt ? stmt.all(...args) : [] };
      },
      async first() {
        const stmt = execStmt();
        return stmt ? (stmt.get(...args) || null) : null;
      },
      async run() {
        const stmt = execStmt();
        if (!stmt) return { success: true, meta: { changes: 0 } };
        const res = stmt.run(...args);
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

function seedProductionLikeDb(db, now) {
  const insComm = db.prepare(
    `INSERT INTO external_social_communities(id, source_id, name, topic, description, status) VALUES(?,?,?,?,?,'active')`
  );
  const comms = [
    ["smallbiz", "bsky_feed_smallbiz", "Small Business", "Business & finance", "Owners sharing tips."],
    ["flipboard_biz", "bsky_feed_biz", "Business Flipboard", "Business & finance", "Business news."],
    ["photo", "bsky_feed_photo", "Photography", "Photography", "Photo tips."],
    ["tech", "bsky_feed_tech", "Tech Flipboard", "Technology", "Tech community."],
    ["design", "bsky_feed_design", "Graphic Design", "Design", "Design critiques."],
    ["marketing", "bsky_feed_marketing", "Digital Marketing", "Marketing", "Marketing discussions."],
    ["academic", "bsky_feed_academicsky", "AcademicSky", "Education", "Educators and research."],
  ];
  for (const c of comms) insComm.run(...c);

  const ins = db.prepare(`
    INSERT INTO external_social_posts(
      id, dedupe_key, source_kind, source_id, source_name, author_name, author_handle,
      author_avatar, author_url, title, content, original_url, image_url, external_link_url,
      external_link_title, published_at, published_ts, topic, feed_section, extra_json,
      orig_likes, orig_comments, orig_reposts, status, moderation_status, moderation_version,
      moderation_reason, content_hash, fetched_at, updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  // 60 Explore publisher posts + 15 Personnel posts
  for (let i = 0; i < 60; i++) {
    const isRss = i % 3 === 0;
    const ts = now - (i * 2 + 1) * HOUR;
    ins.run(
      `exp_${i}`, `dk_exp_${i}`,
      isRss ? "rss" : "bluesky",
      isRss ? `rss_pub_${i % 4}` : `bsky_pub_${i % 4}`,
      isRss ? `Publisher ${i % 4}` : `News ${i % 4}`,
      `Editorial ${i % 4}`, isRss ? "" : `pub${i % 4}.com`,
      "", "", isRss ? `Market headline ${i}` : "",
      `General discovery analysis report number ${i} on global market shifts and corporate earnings.`,
      `https://example.org/explore/${i}`, "", "", "",
      new Date(ts).toISOString(), ts,
      ["Technology", "Business & finance", "Education"][i % 3],
      "explore", "{}",
      isRss ? null : 40 + (i % 20) * 5, isRss ? null : (i % 5), isRss ? null : 10,
      "active", "approved", 1, "", `hexp_${i}`, now, now
    );
  }
  for (let i = 0; i < 15; i++) {
    const ts = now - (i * 3 + 2) * HOUR;
    ins.run(
      `pers_${i}`, `dk_pers_${i}`, "bluesky", `bsky_prof_${i % 3}`, `Pro ${i % 3}`,
      `Specialist ${i % 3}`, `spec${i % 3}.com`, "", "", "",
      `What do you think about workflow design tradeoff number ${i}? Sharing my experience.`,
      `https://example.org/pers/${i}`, "", "", "",
      new Date(ts).toISOString(), ts, "Design", "personnel", "{}",
      18 + i, 4 + (i % 3), 2, "active", "approved", 1, "", `hpers_${i}`, now, now
    );
  }

  // 120 Community posts: mix of big communities (flipboard_biz, photo, tech) and small ones (design, marketing, academic, smallbiz)
  // Plus mix of fresh (<24h), older engaged (3-10 days old with high comments), low-exposure, and blocked posts
  const commDist = [
    ...Array(35).fill(comms[1]), // flipboard_biz (large)
    ...Array(35).fill(comms[2]), // photo (large)
    ...Array(25).fill(comms[3]), // tech (medium-large)
    ...Array(8).fill(comms[0]),  // smallbiz (small)
    ...Array(6).fill(comms[4]),  // design (small)
    ...Array(6).fill(comms[5]),  // marketing (small)
    ...Array(5).fill(comms[6]),  // academic (small)
  ];
  for (let i = 0; i < commDist.length; i++) {
    const c = commDist[i];
    const isOlderEngaged = i % 4 === 0;
    const isFresh = i % 4 === 1;
    const isLowExp = i % 4 === 2;
    const ageH = isOlderEngaged ? 72 + (i % 10) * 18 : isFresh ? (i % 16) + 1 : 28 + (i % 30);
    const ts = now - ageH * HOUR;
    const comments = isOlderEngaged ? 8 + (i % 10) : isLowExp ? 0 : (i % 4);
    const likes = isOlderEngaged ? 24 + (i % 15) : isLowExp ? (i % 3) : 6 + (i % 12);
    const text = isOlderEngaged
      ? `Community debate #${i}: how do you handle pricing changes with long-time clients? Lessons learned below.`
      : `Post ${i} inside ${c[2]} sharing practical project notes number ${i} and unique detail alpha_${i * 17}.`;
    ins.run(
      `comm_${i}`, `dk_comm_${i}`, "bluesky", c[1], c[2],
      `Member ${i}`, `member_${i}.bsky.social`, "", "", "",
      text,
      `https://example.org/community/${c[0]}/${i}`, "", "", "",
      new Date(ts).toISOString(), ts, c[3], "community",
      JSON.stringify({ community_id: c[0], community_name: c[2] }),
      likes, comments, Math.floor(comments / 2),
      "active", "approved", 1, "", `hcomm_${i}`, now, now
    );
  }
  // Moderation blocked post in community must never appear
  ins.run(
    "comm_blocked", "dk_comm_blocked", "bluesky", "bsky_feed_smallbiz", "Small Business",
    "Blocked User", "blocked.bsky.social", "", "", "",
    "This blocked community post has huge fake comments and must never appear?",
    "https://example.org/community/blocked", "", "", "",
    new Date(now - HOUR).toISOString(), now - HOUR, "Business & finance", "community",
    JSON.stringify({ community_id: "smallbiz", community_name: "Small Business" }),
    9999, 999, 999, "moderation_blocked", "rejected", 1, "policy", "hbad", now, now
  );
}

test("Explore and Communities -> For You return independent, non-overlapping post collections", async () => {
  const { db, env } = makeSqliteEnv();
  seedProductionLikeDb(db, Date.now());

  const exp = await getPublicSocialFeed(env, { section: "explore", limit: 20, offset: 0, seed: "exp_seed_1" });
  const comm = await getPublicSocialFeed(env, {
    section: "community",
    limit: 20,
    offset: 0,
    seed: "comm_seed_1",
    excludeIds: exp.items.map((x) => x.id),
  });

  assert.equal(exp.items.length, 20);
  assert.equal(comm.items.length, 20);
  assert.equal(comm.fallback_used, false);
  assert.equal(comm.feed_pool, "community");

  const expIds = new Set(exp.items.map((x) => x.id));
  const overlap = comm.items.filter((x) => expIds.has(x.id));
  assert.equal(overlap.length, 0, "Communities -> For You must not duplicate Explore posts");
  assert.ok(exp.items.every((x) => x.feed_section !== "community"), "Explore should stay on editorial/personnel pool when sufficient");
  assert.ok(comm.items.every((x) => x.feed_section === "community"), "Communities -> For You should serve community posts when sufficient");
  assert.ok(!comm.items.some((x) => x.id === "comm_blocked"), "Moderated/blocked posts must stay excluded");
  db.close();
});

test("Refreshing Explore with new seeds does not change Communities -> For You selection", async () => {
  const { db, env } = makeSqliteEnv();
  seedProductionLikeDb(db, Date.now());

  const expA = await getPublicSocialFeed(env, { section: "explore", limit: 20, offset: 0, seed: "exp_alpha" });
  const expB = await getPublicSocialFeed(env, { section: "explore", limit: 20, offset: 0, seed: "exp_beta" });
  assert.notDeepEqual(expA.items.map((x) => x.id), expB.items.map((x) => x.id), "Explore refresh must rotate independently");

  const commA = await getPublicSocialFeed(env, { section: "community", limit: 20, offset: 0, seed: "comm_fixed_seed" });
  const commB = await getPublicSocialFeed(env, { section: "community", limit: 20, offset: 0, seed: "comm_fixed_seed" });
  assert.deepEqual(commA.items.map((x) => x.id), commB.items.map((x) => x.id), "Communities ranking must be driven solely by its own seed");

  const commC = await getPublicSocialFeed(env, {
    section: "community",
    limit: 20,
    offset: 0,
    seed: "comm_new_seed",
    seen: commA.items.map((x) => x.id).join(","),
  });
  const seenSet = new Set(commA.items.map((x) => x.id));
  const unseenCount = commC.items.filter((x) => !seenSet.has(x.id)).length;
  assert.ok(unseenCount >= 15, `Refreshing Communities must surface fresh unseen posts (got ${unseenCount}/20 unseen)`);
  db.close();
});

test("Communities -> For You mixes discussions, older engaged posts, fresh posts, and smaller communities", async () => {
  const { db, env } = makeSqliteEnv();
  const now = Date.now();
  seedProductionLikeDb(db, now);

  const comm = await getPublicSocialFeed(env, {
    section: "community",
    limit: 20,
    offset: 0,
    seed: "comm_diversity_check",
    joinedCommunities: "design,smallbiz",
  });

  const olderCount = comm.items.filter((p) => now - p.published_ts >= 48 * HOUR).length;
  const freshCount = comm.items.filter((p) => now - p.published_ts <= 36 * HOUR).length;
  const commentCount = comm.items.filter((p) => (p.orig_comments || 0) >= 1).length;
  const distinctComms = new Set(comm.items.map((p) => p.community_id)).size;
  const smallerCommPresent = comm.items.some((p) => ["design", "marketing", "academic", "smallbiz"].includes(p.community_id));
  const joinedPresent = comm.items.some((p) => ["design", "smallbiz"].includes(p.community_id));

  assert.ok(olderCount >= 4, `Expected older engaged discussions in page 1 (got ${olderCount})`);
  assert.ok(freshCount >= 3, `Expected fresh community posts in page 1 (got ${freshCount})`);
  assert.ok(commentCount >= 5, `Expected discussion/commented posts in page 1 (got ${commentCount})`);
  assert.ok(distinctComms >= 5, `Expected broad community diversity (got ${distinctComms})`);
  assert.ok(smallerCommPresent, "Smaller/less-discovered communities must receive exposure");
  assert.ok(joinedPresent, "Joined communities should be reflected in For You");
  db.close();
});

test("Communities -> For You pagination loads continuous non-overlapping community posts", async () => {
  const { db, env } = makeSqliteEnv();
  seedProductionLikeDb(db, Date.now());

  const p1 = await getPublicSocialFeed(env, { section: "community", limit: 20, offset: 0, seed: "comm_page_seed" });
  const p2 = await getPublicSocialFeed(env, { section: "community", limit: 20, offset: 20, seed: "comm_page_seed" });
  const p3 = await getPublicSocialFeed(env, { section: "community", limit: 20, offset: 40, seed: "comm_page_seed" });

  assert.equal(p1.items.length, 20);
  assert.equal(p2.items.length, 20);
  assert.equal(p3.items.length, 20);
  const allIds = [...p1.items, ...p2.items, ...p3.items].map((x) => x.id);
  assert.equal(new Set(allIds).size, 60, "Paginating Communities -> For You must not repeat posts across pages");
  db.close();
});

test("Communities -> For You falls back cleanly without immediately duplicating Explore when community pool is sparse", async () => {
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
  // Only 3 community posts
  for (let i = 0; i < 3; i++) {
    ins.run(`c_${i}`, `dk_c_${i}`, "bluesky", "bsky_feed_smallbiz", "Small Business", "M", `m${i}.bsky.social`, "", "", "",
      `Small community post ${i} asking for feedback?`, `https://example.org/c/${i}`, "", "", "",
      new Date(now - i * HOUR).toISOString(), now - i * HOUR, "Business & finance", "community",
      JSON.stringify({ community_id: "smallbiz", community_name: "Small Business" }), 10, 4, 1,
      "active", "approved", 1, "", `hc_${i}`, now, now);
  }
  // 10 explore/personnel posts (first 5 supposedly already shown in Explore)
  for (let i = 0; i < 10; i++) {
    ins.run(`e_${i}`, `dk_e_${i}`, "bluesky", "bsky_prof_a", "Pro A", "Pro", `p${i}.bsky.social`, "", "", "",
      `Fallback discussion ${i} on practical teamwork.`, `https://example.org/e/${i}`, "", "", "",
      new Date(now - i * HOUR).toISOString(), now - i * HOUR, "Design", i < 5 ? "explore" : "personnel",
      "{}", 15, 3, 1, "active", "approved", 1, "", `he_${i}`, now, now);
  }
  const res = await getPublicSocialFeed(env, {
    section: "community",
    limit: 8,
    offset: 0,
    seed: "comm_fb_seed",
    excludeIds: ["e_0", "e_1", "e_2", "e_3", "e_4"],
  });
  assert.equal(res.fallback_used, true);
  assert.equal(res.items.length, 8);
  // First 3 slots must be the primary community posts
  assert.deepEqual(res.items.slice(0, 3).map((x) => x.feed_section), ["community", "community", "community"]);
  // Remaining 5 slots must use non-Explore posts (e_5..e_9) and avoid e_0..e_4
  const excludedSet = new Set(["e_0", "e_1", "e_2", "e_3", "e_4"]);
  assert.equal(res.items.filter((x) => excludedSet.has(x.id)).length, 0, "Fallback must avoid immediately duplicating Explore posts");
  db.close();
});

test("rankCommunityFeedPosts ranks differently from rankSocialFeedPosts by favoring discussions and older engaged threads", () => {
  const now = Date.now();
  const pool = [
    {
      id: "fresh_no_comment", source_kind: "bluesky", source_id: "s1", community_id: "big_comm",
      author_handle: "a1", topic: "News", content: "Breaking headline just posted minutes ago.",
      orig_likes: 30, orig_comments: 0, orig_reposts: 15, published_ts: now - 0.5 * HOUR, status: "active", moderation_status: "approved",
    },
    {
      id: "older_rich_thread", source_kind: "bluesky", source_id: "s2", community_id: "small_comm",
      author_handle: "a2", topic: "Design", content: "What lessons have you learned pricing client retainers? Share your thoughts below!",
      orig_likes: 22, orig_comments: 28, orig_reposts: 4, published_ts: now - 96 * HOUR, status: "active", moderation_status: "approved",
    },
    ...Array.from({ length: 12 }, (_, i) => ({
      id: `filler_${i}`, source_kind: "bluesky", source_id: "s1", community_id: "big_comm",
      author_handle: `f${i}`, topic: "News", content: `Routine brief update number ${i}.`,
      orig_likes: 12, orig_comments: 0, orig_reposts: 1, published_ts: now - (4 + i) * HOUR, status: "active", moderation_status: "approved",
    })),
  ];

  const expRanked = rankSocialFeedPosts(pool, { now, includeDiscoverySlots: false, seed: "same_seed_cmp" });
  const commRanked = rankCommunityFeedPosts(pool, { now, seed: "same_seed_cmp", joinedCommunities: ["small_comm"] });

  assert.equal(expRanked[0].id, "fresh_no_comment", "Explore still prioritizes breaking fresh high-like post");
  assert.equal(commRanked[0].id, "older_rich_thread", "Communities -> For You must prioritize older discussion-rich joined community thread");
});
