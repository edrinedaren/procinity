import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";

import worker from "../src/index.js";
import {
  MODERATION_RULE_VERSION,
  ensureModerationTables,
  recordMediaModerationEntry,
} from "../src/contentModeration.js";
import {
  computeSocialVideoRolloutPolicy,
  deduplicateSocialVideoPool,
  selectRecommendedSocialVideos,
  normalizeSocialVideoRecord,
  isPlayableSocialVideoUrl,
  isSafeHttpsStreamUrl,
  classifyMacroRegion,
  normalizeSocialTopic,
} from "../src/socialVideos.js";
import { ensureSocialTables } from "../src/socialSync.js";

function createD1FromSqlite(sqlite) {
  return {
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args.map((a) => (a === undefined ? null : a));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...boundArgs);
          if (!row) return null;
          return col ? row[col] : row;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...boundArgs);
          return { results: results || [], success: true, meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...boundArgs);
          return {
            success: true,
            meta: { changes: meta.changes, last_row_id: Number(meta.lastInsertRowid || 0) },
          };
        },
      };
    },
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };
}

function makeTestDb() {
  const sqlite = new DatabaseSync(":memory:");
  const schema = fs.readFileSync(path.resolve("schema.sql"), "utf8");
  sqlite.exec(schema);
  for (const f of fs.readdirSync(path.resolve("migrations")).sort()) {
    if (!f.endsWith(".sql")) continue;
    try {
      sqlite.exec(fs.readFileSync(path.join(path.resolve("migrations"), f), "utf8"));
    } catch (e) {
      if (!String(e.message).includes("duplicate column") && !String(e.message).includes("already exists")) {
        throw e;
      }
    }
  }
  return sqlite;
}

async function createUserSession(db, userId) {
  const token = `tok_${userId}_${crypto.randomUUID()}`;
  const sid = crypto.createHash("sha256").update(token).digest("hex");
  await db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, ua) VALUES (?,?,?,?,?)")
    .bind(sid, userId, Date.now(), Date.now() + 3600_000, "test")
    .run();
  return `pc_session=${token}`;
}

test("Gradual data-driven rollout transitions cleanly from Phase 1 -> 2 -> 3 without date triggers", () => {
  const p0 = computeSocialVideoRolloutPolicy({ userVideoCount: 0, userEngagementScore: 0 });
  assert.equal(p0.phase, "early_launch");
  assert.equal(p0.targetUserShare, 0);
  assert.equal(p0.targetExternalShare, 1);
  assert.equal(p0.dataDrivenBasis, "uploads_and_engagement_only");

  const p2 = computeSocialVideoRolloutPolicy({ userVideoCount: 2, userEngagementScore: 1 });
  assert.equal(p2.phase, "early_launch");
  assert.ok(p2.targetUserShare > 0 && p2.targetUserShare <= 0.24);

  const pGrowing1 = computeSocialVideoRolloutPolicy({ userVideoCount: 8, userEngagementScore: 6 });
  const pGrowing2 = computeSocialVideoRolloutPolicy({ userVideoCount: 25, userEngagementScore: 20 });
  assert.equal(pGrowing1.phase, "growing_community");
  assert.equal(pGrowing2.phase, "growing_community");
  assert.ok(pGrowing2.targetUserShare > pGrowing1.targetUserShare, "Growing engagement and uploads must increase user video share");
  assert.ok(pGrowing2.targetUserShare < 0.75 && pGrowing1.targetUserShare >= 0.26);

  const pEst1 = computeSocialVideoRolloutPolicy({ userVideoCount: 45, userEngagementScore: 30 });
  const pEst2 = computeSocialVideoRolloutPolicy({ userVideoCount: 150, userEngagementScore: 180 });
  assert.equal(pEst1.phase, "established_community");
  assert.equal(pEst2.phase, "established_community");
  assert.ok(pEst1.targetUserShare >= 0.75 && pEst2.targetUserShare <= 0.85, "Established community keeps user content primary (75-85%) with 15-25% external diversity");
  assert.ok(pEst2.targetUserShare >= pEst1.targetUserShare);
});

test("URL safety, embed rejection, deduplication, and topic/region prioritization", () => {
  // Reject non-HTTPS, embeds, private/SSRF hosts
  assert.equal(isSafeHttpsStreamUrl("http://cdn.example.com/v.mp4"), false);
  assert.equal(isSafeHttpsStreamUrl("https://www.youtube.com/watch?v=123"), false);
  assert.equal(isSafeHttpsStreamUrl("https://youtu.be/123"), false);
  assert.equal(isSafeHttpsStreamUrl("https://www.tiktok.com/@a/video/1"), false);
  assert.equal(isSafeHttpsStreamUrl("https://player.vimeo.com/video/1"), false);
  assert.equal(isSafeHttpsStreamUrl("https://www.instagram.com/reel/abc"), false);
  assert.equal(isPlayableSocialVideoUrl("/api/videos/businesses/b1/videos/clip.mp4"), true);
  assert.equal(isPlayableSocialVideoUrl("https://upload.wikimedia.org/wikipedia/commons/clip.webm"), true);

  assert.equal(normalizeSocialTopic("Restaurants", "Plated meal dinner"), "restaurants_dining");
  assert.equal(normalizeSocialTopic("Fashion", "Lagos boutique lookbook"), "boutiques_fashion");
  assert.equal(normalizeSocialTopic("Hospitality", "Boutique hotel resort lounge"), "hotels_travel");
  assert.equal(classifyMacroRegion("Kampala, Uganda", ""), "africa");
  assert.equal(classifyMacroRegion("Paris, France", ""), "europe");
  assert.equal(classifyMacroRegion("Brooklyn, NY", ""), "north_america");

  // Deduplication removes URL duplicates and same-author+caption duplicates
  const dupPool = [
    {
      id: "ext_a",
      source_provider: "wikimedia_commons",
      video_url: "https://cdn.example.com/a.webm?token=1",
      thumbnail_url: "https://cdn.example.com/a.jpg",
      source_url: "https://commons.wikimedia.org/wiki/File:A.webm",
      author_name: "Studio One",
      caption: "Plated meal inside bistro kitchen",
      topic_category: "restaurants_dining",
    },
    {
      id: "ext_b",
      source_provider: "wikimedia_commons",
      video_url: "https://cdn.example.com/a.webm?token=2",
      thumbnail_url: "https://cdn.example.com/a.jpg",
      source_url: "https://commons.wikimedia.org/wiki/File:A.webm",
      author_name: "Studio One",
      caption: "Plated meal inside bistro kitchen",
      topic_category: "restaurants_dining",
    },
    {
      id: "ext_c",
      source_provider: "peertube",
      video_url: "https://pt.example.org/static/c.mp4",
      thumbnail_url: "https://pt.example.org/static/c.jpg",
      source_url: "https://pt.example.org/w/c",
      author_name: "Studio Two",
      caption: "Boutique showroom interior walk-through",
      location: "Lagos, Nigeria",
      topic_category: "boutiques_fashion",
    },
  ];
  const deduped = deduplicateSocialVideoPool(dupPool);
  assert.equal(deduped.length, 2);

  // Selection mixes user + external videos proportionally and respects recentIds anti-repetition
  const extCandidates = Array.from({ length: 12 }, (_, i) => ({
    id: `ext_${i}`,
    source_provider: i % 2 === 0 ? "wikimedia_commons" : "peertube",
    video_url: `https://cdn.example.com/v${i}.mp4`,
    thumbnail_url: `https://cdn.example.com/t${i}.jpg`,
    source_url: `https://commons.wikimedia.org/wiki/File:V${i}.mp4`,
    author_name: `Creator ${i}`,
    caption: `Commercial showcase clip ${i}`,
    topic_category: ["boutiques_fashion", "restaurants_dining", "hotels_travel", "business_products", "lifestyle_entertainment"][i % 5],
    region_macro: ["africa", "europe", "north_america", "global"][i % 4],
    duration_sec: 22,
  }));
  const userCandidates = Array.from({ length: 8 }, (_, i) => ({
    id: `usr_${i}`,
    source_provider: "procinity_user",
    is_procinity_user: true,
    owner_user_id: `u_${i}`,
    video_url: `/api/videos/businesses/b${i}/videos/clip.mp4`,
    thumbnail_url: `/api/images/businesses/b${i}/thumb.jpg`,
    author_name: `Procinity Biz ${i}`,
    caption: `User showcase video ${i}`,
    topic_category: ["boutiques_fashion", "restaurants_dining"][i % 2],
    region_macro: "africa",
    duration_sec: 18,
    user_engagement_score: 2,
  }));

  const res = selectRecommendedSocialVideos({
    externalPool: extCandidates,
    userPool: userCandidates,
    recentIds: ["ext_0", "ext_1"],
    limit: 10,
    seed: "test-seed",
  });
  assert.equal(res.videos.length, 10);
  assert.ok(res.counts.userReturned >= 2 && res.counts.externalReturned >= 2, "Must blend user and external videos cleanly");
  assert.ok(!res.videos.slice(0, 4).some((v) => v.id === "ext_0"), "Recently seen videos must be deprioritized");
});

test("Worker integration: early_launch -> upload user video -> following, likes, comments, detail, and reports", async () => {
  const sqlite = makeTestDb();
  const db = createD1FromSqlite(sqlite);
  const env = {
    DB: db,
    APP_SECRET: "test-secret",
    MODERATION_ALLOW_NO_EXTERNAL_AI: "1",
  };
  await ensureSocialTables(env);
  await ensureModerationTables(env);

  // Seed a bluesky post so /api/social/feed items stays populated with Bluesky/RSS only
  const now = Date.now();
  await db.prepare(
    `INSERT INTO external_social_posts (
      id, dedupe_key, source_id, source_kind, source_name, author_name, author_handle,
      content, original_url, published_ts, topic, status, moderation_status, moderation_version, fetched_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  )
    .bind(
      "ext_bsky_check_1",
      "bsky:check:1",
      "bsky_1",
      "bluesky",
      "Bluesky",
      "Amina K",
      "amina.bsky.social",
      "Small boutique owners share tips on seasonal merchandising.",
      "https://bsky.app/profile/amina.bsky.social/post/1",
      now - 60_000,
      "Business",
      "active",
      "approved",
      MODERATION_RULE_VERSION,
      now,
      now
    )
    .run();

  // Seed two real Procinity users + one business
  await db.prepare("INSERT INTO users (id, email, name, handle, state, created_at) VALUES (?,?,?,?,?,?)")
    .bind("u_creator", "creator@procinity.test", "Kemi Fashion", "kemifashion", JSON.stringify({ priv: { vis: 0 } }), now)
    .run();
  await db.prepare("INSERT INTO users (id, email, name, handle, state, created_at) VALUES (?,?,?,?,?,?)")
    .bind("u_viewer", "viewer@procinity.test", "Tunde Viewer", "tunde", JSON.stringify({ priv: { vis: 0 } }), now)
    .run();
  await db.prepare("INSERT INTO businesses (id, user_id, name, category, location, description, logo, images, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind("biz_kemi", "u_creator", "Kemi Atelier", "Boutiques", "Lagos, Nigeria", "Luxury bespoke fashion boutique", "/assets/logo.png", "[]", now, now)
    .run();

  // 1. Early Launch phase with 0 Procinity user uploads
  const res1 = await worker.fetch(
    new Request("https://procinity.test/api/social/videos?viewerKey=g_test_1"),
    env,
    { waitUntil() {} }
  );
  assert.equal(res1.status, 200);
  const feed1 = await res1.json();
  assert.equal(feed1.ok, true);
  assert.ok(Array.isArray(feed1.videos) && feed1.videos.length >= 6, "Early launch feed must return verified external videos");
  assert.equal(feed1.rollout.phase, "early_launch");
  assert.equal(feed1.rollout.userVideoCount, 0);
  assert.equal(feed1.rollout.targetUserShare, 0);
  assert.ok(feed1.videos.every((v) => !v.is_procinity_user && isPlayableSocialVideoUrl(v.video_url)));

  // 2. Upload a real Procinity business video via POST /api/businesses/:id/videos
  const creatorCookie = await createUserSession(db, "u_creator");
  const vidKey = "businesses/biz_kemi/videos/lookbook-01.mp4";
  await recordMediaModerationEntry(env, {
    storageKey: vidKey,
    mediaKind: "video",
    sha256: crypto.createHash("sha256").update("lookbook-01").digest("hex"),
    status: "approved",
    reason: "",
    userId: "u_creator",
  });
  const upRes = await worker.fetch(
    new Request("https://procinity.test/api/businesses/biz_kemi/videos", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: creatorCookie,
      },
      body: JSON.stringify({
        caption: "New Lagos silk collection lookbook inside our atelier",
        video_url: `/api/videos/${vidKey}`,
        mime_type: "video/mp4",
        duration_sec: 19,
        location: "Lagos, Nigeria",
        confirm_authorization: true,
      }),
    }),
    env,
    { waitUntil() {} }
  );
  assert.equal(upRes.status, 201);
  const upData = await upRes.json();
  assert.equal(upData.ok, true);
  const userVidId = upData.video.id;

  // 3. Re-query Social videos feed -> must now detect 1 real user upload and include it
  const vidRes2 = await worker.fetch(
    new Request("https://procinity.test/api/social/videos?section=explore&viewerKey=g_test_2&record=1"),
    env,
    { waitUntil() {} }
  );
  assert.equal(vidRes2.status, 200);
  const vidData2 = await vidRes2.json();
  assert.equal(vidData2.rollout.userVideoCount, 1);
  assert.ok(vidData2.rollout.targetUserShare > 0, "User share must increase from 0 when a genuine upload exists");
  const surfacedUserVid = vidData2.videos.find((v) => v.id === userVidId);
  assert.ok(surfacedUserVid, "Newly uploaded Procinity user video must surface in Social feed");
  assert.equal(surfacedUserVid.is_procinity_user, true);

  // 4. Following section: viewer not following -> excludes; after following -> includes
  const viewerCookie = await createUserSession(db, "u_viewer");
  const folBefore = await worker.fetch(
    new Request("https://procinity.test/api/social/videos?section=following", {
      headers: { cookie: viewerCookie },
    }),
    env,
    { waitUntil() {} }
  );
  const folBeforeJson = await folBefore.json();
  assert.equal(folBeforeJson.videos.length, 0, "Following feed must exclude unfollowed creators");

  await db.prepare("INSERT INTO user_follows (id, user_id, target_type, target_id, target_key, created_at) VALUES (?,?,?,?,?,?)")
    .bind("uf_test_1", "u_viewer", "user", "u_creator", "ep_usr_u_creator", now)
    .run();
  const folAfter = await worker.fetch(
    new Request("https://procinity.test/api/social/videos?section=following", {
      headers: { cookie: viewerCookie },
    }),
    env,
    { waitUntil() {} }
  );
  const folAfterJson = await folAfter.json();
  assert.equal(folAfterJson.videos.length, 1);
  assert.equal(folAfterJson.videos[0].id, userVidId);

  // 5. Like, comment, comment like, and detail fetch on an external Social video AND the user video
  const extSampleId = feed1.videos[0].id;
  for (const targetVidId of [extSampleId, userVidId]) {
    const likeRes = await worker.fetch(
      new Request("https://procinity.test/api/social/post/like", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: viewerCookie },
        body: JSON.stringify({ post_id: targetVidId, liked: true }),
      }),
      env,
      { waitUntil() {} }
    );
    assert.equal(likeRes.status, 200);
    const likeJson = await likeRes.json();
    assert.equal(likeJson.procinity_liked, true);
    assert.equal(likeJson.procinity_likes, 1);

    const cmtRes = await worker.fetch(
      new Request("https://procinity.test/api/social/comment", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: viewerCookie },
        body: JSON.stringify({ post_id: targetVidId, text: "Amazing atmosphere and craft!" }),
      }),
      env,
      { waitUntil() {} }
    );
    assert.equal(cmtRes.status, 200);
    const cmtJson = await cmtRes.json();
    assert.equal(cmtJson.found, true);

    const detailRes = await worker.fetch(
      new Request(`https://procinity.test/api/social/post?id=${encodeURIComponent(targetVidId)}`, {
        headers: { cookie: viewerCookie },
      }),
      env,
      { waitUntil() {} }
    );
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.equal(detailJson.ok, true);
    assert.equal(detailJson.post.id, targetVidId);
    assert.equal(detailJson.procinity_likes, 1);
    assert.equal(detailJson.procinity_comments.length, 1);
    assert.equal(detailJson.comments_supported, true);
  }

  // 6. Safety report on external Social video with abusive reason hides it when reported if moderation flags or verify report flow succeeds
  const repRes = await worker.fetch(
    new Request("https://procinity.test/api/social/report", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: viewerCookie },
      body: JSON.stringify({ target_type: "social_video", target_id: extSampleId, reason: "broken", details: "Not relevant" }),
    }),
    env,
    { waitUntil() {} }
  );
  assert.equal(repRes.status, 200);
  const repJson = await repRes.json();
  assert.equal(repJson.ok, true);
});

test("Frontend Social feed cards and native video player match UI & playback requirements", () => {
  const html = fs.readFileSync(path.resolve("public/index.html"), "utf8");

  class MockNode {
    constructor(tagName = "div") {
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this.attributes = {};
      this.classList = {
        _set: new Set(),
        contains: (c) => this.classList._set.has(c),
        add: (c) => this.classList._set.add(c),
        remove: (c) => this.classList._set.delete(c),
      };
      this.style = {};
      this.onclick = null;
      this._listeners = {};
      this._innerHTML = "";
      this.paused = true;
      this.muted = true;
      this.currentTime = 0;
      this.duration = 20;
      this.isConnected = false;
    }
    addEventListener(ev, fn) {
      if (!this._listeners[ev]) this._listeners[ev] = [];
      this._listeners[ev].push(fn);
    }
    dispatchEvent(ev) {
      if (typeof this["on" + ev] === "function") this["on" + ev]({ target: this, type: ev });
      for (const fn of this._listeners[ev] || []) fn({ target: this, type: ev });
    }
    play() {
      if (!this.muted && this._rejectUnmuted) {
        return Promise.reject(new Error("NotAllowedError"));
      }
      this.paused = false;
      this.dispatchEvent("play");
      this.dispatchEvent("playing");
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.dispatchEvent("pause");
    }
    load() {}
    set src(v) { this.setAttribute("src", v); }
    get src() { return this.getAttribute("src") || ""; }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === "id") this.id = String(v);
      if (k.startsWith("data-")) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[prop] = String(v);
      }
    }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
    hasAttribute(k) { return k in this.attributes; }
    removeAttribute(k) { delete this.attributes[k]; }
    appendChild(child) {
      child.parentNode = this;
      child.isConnected = true;
      this.children.push(child);
      return child;
    }
    replaceChild(newChild, oldChild) {
      const idx = this.children.indexOf(oldChild);
      if (idx !== -1) {
        newChild.parentNode = this;
        newChild.isConnected = this.isConnected;
        this.children[idx] = newChild;
      }
      return oldChild;
    }
    remove() {
      this.isConnected = false;
      if (this.parentNode) {
        const idx = this.parentNode.children.indexOf(this);
        if (idx !== -1) this.parentNode.children.splice(idx, 1);
      }
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches && cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    matches(sel) {
      return sel.split(",").map((s) => s.trim()).some((p) => {
        if (p.startsWith("#")) return this.id === p.slice(1);
        if (p.startsWith(".")) return this.classList.contains(p.slice(1));
        return this.tagName.toLowerCase() === p.toLowerCase();
      });
    }
    querySelectorAll(sel) {
      const res = [];
      const walk = (n) => {
        for (const ch of n.children) {
          if (ch.matches(sel)) res.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return res;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    set innerHTML(val) {
      this._innerHTML = String(val || "");
      this.children = [];
      const tagRegex = /<([a-z0-9]+)([^>]*)>(?:([\s\S]*?)<\/\1>)?/gi;
      let m;
      while ((m = tagRegex.exec(this._innerHTML)) !== null) {
        const ch = new MockNode(m[1]);
        ch.parentNode = this;
        ch.isConnected = this.isConnected;
        const attrRegex = /([a-z0-9_-]+)(?:=["']([^"']*)["'])?/gi;
        let am;
        while ((am = attrRegex.exec(m[2])) !== null) {
          ch.setAttribute(am[1], am[2] !== undefined ? am[2] : "");
        }
        if (m[3] && m[3].includes("<")) ch.innerHTML = m[3];
        this.children.push(ch);
      }
    }
    get innerHTML() { return this._innerHTML; }
  }

  const doc = {
    body: new MockNode("body"),
    createElement: (t) => new MockNode(t),
    getElementById: (id) => doc.body.querySelector("#" + id),
    querySelector: (sel) => doc.body.querySelector(sel),
    addEventListener: () => {},
    documentElement: { clientHeight: 800 },
  };
  doc.body.isConnected = true;

  const sampleSocialVideo = {
    id: "svid_test_1",
    kind: "social_video",
    source_provider: "peertube",
    source_kind: "peertube",
    is_procinity_user: false,
    video_url: "https://pt.example.org/videos/high.mp4",
    video_url_low: "https://pt.example.org/videos/low.mp4",
    thumbnail_url: "https://pt.example.org/videos/thumb.jpg",
    source_url: "https://pt.example.org/w/123",
    original_url: "https://pt.example.org/w/123",
    author_name: "Studio Accra",
    author_handle: "studioaccra",
    caption: "Custom African print tailoring showcase in Accra.",
    topic_label: "Boutiques & Fashion",
    location: "Accra, Ghana",
    duration_sec: 22,
    published_ts: Date.now() - 120_000,
    procinity_likes: 3,
    procinity_comments: 1,
    procinity_liked: false,
  };

  const sandbox = {
    window: null,
    addEventListener: () => {},
    document: doc,
    navigator: { onLine: true, connection: { saveData: false, effectiveType: "4g" } },
    location: { origin: "https://procinity.test", href: "https://procinity.test/" },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    S: { tab: "me", mt: "", ft: 1, q: "", pl: {}, pc: {}, follow: {}, blocked: {} },
    $: (id) => doc.getElementById(id),
    authRun: (_m, fn) => { if (typeof fn === "function") fn(); },
    render: () => {},
    toast: () => {},
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    fmtTextPrice: (s) => String(s ?? ""),
    AVS: [], AVS_POS: {}, IMGS: {}, BIZ: [], PEOPLE: [], POSTS: [], POST_COMMENTS: {}, FYT: [], COMM: [], CPOSTS: [],
    requestAnimationFrame: (fn) => fn(),
    scrollTo: () => {},
    scrollY: 0,
    pageYOffset: 0,
    setTimeout,
    clearTimeout,
    URL, Math, Date, Number, String, Array, Object, JSON, RegExp, encodeURIComponent, isFinite,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        post: sampleSocialVideo,
        procinity_likes: 3,
        procinity_liked: false,
        procinity_comments: [],
        comments_supported: true,
        comments_status: "ok",
        comments: [],
        platform_name: "PeerTube",
        open_label: "Open on PeerTube",
        source_attribution: "PeerTube · CC BY",
      }),
    }),
  };
  sandbox.window = sandbox;

  const startIdx = html.indexOf("function getPostComments(");
  const endIdx = html.indexOf("function meView(");
  assert(startIdx > 0 && endIdx > startIdx);
  vm.runInNewContext(html.slice(startIdx, endIdx), sandbox);

  // Render Social Explore feed with external Bluesky + Social video
  sandbox._soc.loaded = true;
  sandbox._soc.mode = "external";
  sandbox._soc.items = [
    {
      id: "ext_bsky_1",
      source_kind: "bluesky",
      source_name: "Bluesky",
      author_name: "Nia Founder",
      author_handle: "nia.bsky.social",
      content: "Storefront inventory update.",
      original_url: "https://bsky.app/profile/nia.bsky.social/post/1",
      published_ts: Date.now() - 60_000,
    },
  ];
  sandbox._soc.videos = [sampleSocialVideo];
  sandbox._socPostMap[sampleSocialVideo.id] = sampleSocialVideo;

  const htmlOut = sandbox.feedView();
  assert(htmlOut.includes('data-soc-video="1"'), "Social Explore feed must render native Social video card");
  assert(htmlOut.includes("class=\"soc-vid-el\""), "Social video card must use native HTML5 <video>");
  assert(!/youtube\.com|youtu\.be|tiktok\.com|instagram\.com|vimeo\.com|<iframe/i.test(htmlOut), "Feed must never embed prohibited third-party iframe players");

  // Data-saver selects low bitrate stream
  sandbox.navigator.connection.saveData = true;
  const lowHtml = sandbox.socVideoCardHTML(sampleSocialVideo);
  assert(lowHtml.includes(sampleSocialVideo.video_url_low), "Data-saver mode must select lower-bitrate stream");
  sandbox.navigator.connection.saveData = false;

  // Open Social video detail player & verify tap-to-pause/play, center play icon, mute, and retry fallback
  sandbox.openSocialPost(sampleSocialVideo.id);
  const overlay = doc.getElementById("socPostPage");
  assert(overlay, "openSocialPost must open detail page");
  const vidEl = overlay.querySelector("#socPostVideoEl");
  const vidWrap = overlay.querySelector("#socPostVideoWrap");
  const centerBtn = overlay.querySelector("#socPostVidPlayBtn");
  const errBox = overlay.querySelector("#socPostVidError");
  const retryBtn = overlay.querySelector("#socPostVidRetry");
  assert(vidEl && vidWrap && centerBtn, "Native detailed video player controls must be mounted");
  assert.equal(vidEl.paused, false, "Video should autoplay in detail player");
  assert.equal(centerBtn.style.display, "none", "Center play icon must stay hidden while playing");

  // Tap video to pause
  vidWrap.onclick({ target: vidWrap, stopPropagation() {} });
  assert.equal(vidEl.paused, true);
  assert.equal(centerBtn.style.display, "flex", "Center play icon must appear when paused");

  // Trigger error & retry -> switches to low-quality fallback
  vidEl.dispatchEvent("error");
  assert.equal(errBox.style.display, "flex");
  retryBtn.onclick({ stopPropagation() {} });
  assert.equal(vidEl.getAttribute("src"), sampleSocialVideo.video_url_low);
  assert.equal(errBox.style.display, "none");

  overlay._navClose();
  assert(!doc.getElementById("socPostPage"));
});
