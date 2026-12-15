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
  validateImageMagicBytes,
  validateVideoContainerAndExtractFrames,
  normalizeAndInspectUrls,
  fetchPublicMediaBytes,
  extractPlatformSafetySignals,
  deterministicTextCheck,
  moderateUploadedImage,
  moderateUploadedVideo,
  moderateTextAndLinks,
  moderateExternalSocialItem,
  submitSocialContentReport,
  recheckStaleExternalPosts,
  auditStoredSocialContent,
} from "../src/contentModeration.js";
import {
  ensureSocialTables,
  parseBlueskyFeedResponse,
  getPublicSocialFeed,
  getSocialPostDetail,
  createSocialComment,
} from "../src/socialSync.js";

// ---------- Test Infrastructure (In-Memory SQLite + D1 Adapter + Memory Object Store) ----------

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

function createMemoryStore() {
  const map = new Map();
  return {
    _map: map,
    get(k) {
      return map.get(k) || null;
    },
    set(k, v) {
      map.set(k, { bytes: Buffer.from(v.bytes), contentType: v.contentType });
    },
    delete(k) {
      map.delete(k);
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

// Synthetic binary media payloads with valid magic headers
function makeFakeJpeg(tag = "safe") {
  const hdr = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const body = Buffer.from(`MOCK_JPEG_${tag}_` + "A".repeat(48), "utf8");
  const eoi = Buffer.from([0xff, 0xd9]);
  return Buffer.concat([hdr, body, eoi]);
}

function makeFakePng(tag = "safe") {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
  const body = Buffer.from(`MOCK_PNG_${tag}_` + "B".repeat(32), "utf8");
  return Buffer.concat([sig, ihdr, body]);
}

function makeFakeGif(tag = "safe") {
  return Buffer.concat([Buffer.from("GIF89a", "ascii"), Buffer.from(`_${tag}_` + "G".repeat(32), "utf8")]);
}

function makeFakeWebp(tag = "safe") {
  const len = Buffer.alloc(4);
  const body = Buffer.from(`VP8 MOCK_WEBP_${tag}_` + "W".repeat(32), "utf8");
  len.writeUInt32LE(4 + body.length, 0);
  return Buffer.concat([Buffer.from("RIFF", "ascii"), len, Buffer.from("WEBP", "ascii"), body]);
}

function makeFakeMp4(tag = "safe") {
  const size = Buffer.from([0x00, 0x00, 0x00, 0x18]);
  const ftyp = Buffer.from("ftypisom", "ascii");
  const rest = Buffer.from(`\x00\x00\x02\x00isomiso2mp41MOCK_MP4_${tag}_` + "M".repeat(64), "utf8");
  return Buffer.concat([size, ftyp, rest]);
}

function toDataUrl(buf, mime) {
  return `data:${mime};base64,${Buffer.from(buf).toString("base64")}`;
}

async function makeSessionCookie(env, user) {
  const token = "tok_" + crypto.randomUUID().replace(/-/g, "");
  const sid = crypto.createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO sessions(id,user_id,created_at,expires_at,ua) VALUES(?,?,?,?,?)"
  ).bind(sid, user.id, now, now + 86_400_000, "test-agent").run();
  return `pc_session=${token}`;
}

async function seedUser(env, { id, email, name, handle = null, isAdmin = 0 }) {
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO users(id,email,name,handle,is_admin,created_at,updated_at) VALUES(?,?,?,?,?,?,?)"
  ).bind(id, email, name, handle || id, isAdmin, now, now).run();
  return { id, email, name, handle: handle || id };
}

async function apiReq(env, method, reqPath, { body, rawBody, contentType, cookie, headers = {} } = {}) {
  const h = new Headers({
    host: "localhost:3000",
    origin: "http://localhost:3000",
    ...headers,
  });
  if (cookie) h.set("cookie", cookie);
  let payload;
  if (rawBody !== undefined) {
    if (contentType) h.set("content-type", contentType);
    payload = rawBody;
  } else if (body !== undefined) {
    h.set("content-type", "application/json");
    payload = JSON.stringify(body);
  }
  const req = new Request(`http://localhost:3000${reqPath}`, {
    method,
    headers: h,
    body: payload,
  });
  const res = await worker.fetch(req, env, {});
  const text = await res.text();
  let jsonData = null;
  try {
    jsonData = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, text, json: jsonData };
}

// Smart deterministic mock classifier inspecting decoded image/video/text payloads
function makeTestModerator({ aiCalls } = {}) {
  return async ({ kind, text, title, images, urls, contextLabel }) => {
    if (aiCalls) aiCalls.count++;
    const combinedText = [text, title, contextLabel, ...(urls || [])].filter(Boolean).join("\n").toLowerCase();
    const imgStrs = (images || []).map((f) => Buffer.from(f.bytes).toString("utf8").toLowerCase());
    const joined = [combinedText, ...imgStrs].join("\n");

    if (joined.includes("throw_classifier_error")) {
      throw new Error("Simulated upstream safety classifier timeout");
    }
    if (joined.includes("explicit_nude") || joined.includes("porn_scene")) {
      return {
        decision: "block",
        category: "pornography",
        confidence: 0.99,
        reason: "Blocked: sexually explicit or nude imagery is prohibited.",
      };
    }
    if (joined.includes("explicit_frame_mid")) {
      return {
        decision: "block",
        category: "nudity",
        confidence: 0.96,
        reason: "Blocked: nudity detected in sampled video frame.",
      };
    }
    if (joined.includes("borderline_erotic") || joined.includes("sexually_arousing")) {
      return {
        decision: "block",
        category: "sexual_suggestive",
        confidence: 0.91,
        reason: "Blocked: sexually suggestive imagery intended to arouse is prohibited.",
      };
    }
    if (joined.includes("solicitation_borderline")) {
      return {
        decision: "block",
        category: "sexual_solicitation",
        confidence: 0.94,
        reason: "Blocked: sexual solicitation is prohibited.",
      };
    }
    // Legitimate contextual exceptions
    return {
      decision: "allow",
      category: "safe",
      confidence: 0.97,
      reason: "Safe everyday/contextual content.",
    };
  };
}

// ---------- Run Test Suite ----------

const sqlite = makeTestDb();
const aiCalls = { count: 0 };
const imageStore = createMemoryStore();

const env = {
  DB: createD1FromSqlite(sqlite),
  IMAGE_STORE: imageStore,
  ASSETS: {
    async fetch() {
      return new Response("Not Found", { status: 404 });
    },
  },
  GEMINI_API_KEY: "test-key-placeholder",
  CONTENT_MODERATOR: makeTestModerator({ aiCalls }),
  VIDEO_FRAME_EXTRACTOR: async ({ bytes }) => {
    const s = Buffer.from(bytes).toString("utf8");
    // Simulate extracting start, mid, and end frames from video bytes
    return {
      valid: true,
      durationSec: 12,
      width: 720,
      height: 1280,
      frames: [
        { mimeType: "image/jpeg", bytes: makeFakeJpeg(s.includes("explicit_frame_mid") ? "clean_start" : s) },
        { mimeType: "image/jpeg", bytes: makeFakeJpeg(s) },
        { mimeType: "image/jpeg", bytes: makeFakeJpeg("clean_end") },
      ],
    };
  },
};

await ensureModerationTables(env);
await ensureSocialTables(env);

const alice = await seedUser(env, { id: "u_alice", email: "alice@procinity.test", name: "Alice Namono", handle: "alice" });
const bob = await seedUser(env, { id: "u_bob", email: "bob@procinity.test", name: "Bob Kato", handle: "bobk" });
const mallory = await seedUser(env, { id: "u_mallory", email: "mallory@procinity.test", name: "Mallory", handle: "mal" });
const admin = await seedUser(env, { id: "u_admin", email: "admin@procinity.test", name: "Admin", handle: "admin", isAdmin: 1 });

const aliceCookie = await makeSessionCookie(env, alice);
const bobCookie = await makeSessionCookie(env, bob);
const malloryCookie = await makeSessionCookie(env, mallory);
const adminCookie = await makeSessionCookie(env, admin);

// Seed a business for Alice and Mallory
const now = Date.now();
await env.DB.prepare(
  "INSERT INTO businesses(id,user_id,name,category,location,description,logo,images,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
).bind("biz_alice", alice.id, "Kampala Linen Studio", "Fashion", "Kampala", "Handcrafted linen outfits", "", "[]", now, now).run();
await env.DB.prepare(
  "INSERT INTO businesses(id,user_id,name,category,location,description,logo,images,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)"
).bind("biz_mal", mallory.id, "Test Biz", "Services", "Kampala", "General services", "", "[]", now, now).run();

// 1. Magic-byte & disguised container checks
{
  const svgSpoof = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "utf8");
  const badMagic = validateImageMagicBytes(svgSpoof, "image/jpeg");
  assert.equal(badMagic.valid, false, "Disguised SVG with JPEG MIME must be rejected");

  const jpegBytes = makeFakeJpeg("valid");
  const mimeMismatch = validateImageMagicBytes(jpegBytes, "image/png");
  assert.equal(mimeMismatch.valid, false, "JPEG bytes declared as PNG MIME must be rejected");

  const gifOk = validateImageMagicBytes(makeFakeGif("anim"), "image/gif");
  assert.equal(gifOk.valid, true, "Valid GIF magic bytes must pass validation");

  const webpOk = validateImageMagicBytes(makeFakeWebp("photo"), "image/webp");
  assert.equal(webpOk.valid, true, "Valid WebP magic bytes must pass validation");

  const fakeVid = await validateVideoContainerAndExtractFrames(Buffer.from("<html>not a video</html>"), "video/mp4");
  assert.equal(fakeVid.valid, false, "HTML masquerading as MP4 must fail container validation");
}

// 2. Direct upload blocking & approval + caching + fail-closed without AI key
{
  const badUpload = await apiReq(env, "POST", "/api/upload", {
    cookie: malloryCookie,
    body: { image: toDataUrl(makeFakeJpeg("explicit_nude"), "image/jpeg") },
  });
  assert.equal(badUpload.status, 422, "Explicit image upload must return 422");
  assert.match(badUpload.json.error, /prohibited|blocked/i, "Error message must clearly explain why image was blocked");
  assert.equal(imageStore._map.size, 0, "Blocked image bytes must NEVER be written to storage");

  const spoofUpload = await apiReq(env, "POST", "/api/upload", {
    cookie: aliceCookie,
    body: { image: toDataUrl(Buffer.from("<html><body>adult</body></html>"), "image/jpeg") },
  });
  assert.equal(spoofUpload.status, 400, "Disguised non-image payload must return 400");

  // Legitimate fashion/swimwear upload succeeds & is cached
  const callsBefore = aiCalls.count;
  const goodImgBytes = makeFakeJpeg("ordinary_swimwear_beach_photo");
  const goodUpload = await apiReq(env, "POST", "/api/upload", {
    cookie: aliceCookie,
    body: { image: toDataUrl(goodImgBytes, "image/jpeg") },
  });
  assert.equal(goodUpload.status, 200, "Safe beachwear upload must succeed");
  assert(goodUpload.json.url.startsWith("/api/images/"), "Approved upload returns /api/images/ URL");
  assert.equal(aiCalls.count, callsBefore + 1, "First upload invokes classifier once");

  // Serving approved image returns 200
  const goodKey = goodUpload.json.url.slice("/api/images/".length);
  const serveRes = await worker.fetch(new Request(`http://localhost:3000/api/images/${goodKey}`), env, {});
  assert.equal(serveRes.status, 200, "Approved image must be publicly servable");

  // Unapproved/forged image in IMAGE_STORE without approved media_moderation row MUST return 403
  imageStore.set("users/u_mallory/sneaky.jpg", { bytes: makeFakeJpeg("explicit_nude"), contentType: "image/jpeg" });
  const bypassRes = await worker.fetch(new Request("http://localhost:3000/api/images/users/u_mallory/sneaky.jpg"), env, {});
  assert.equal(bypassRes.status, 403, "Direct image access without approved moderation record must fail closed with 403");

  // Re-uploading identical unchanged approved image reuses media_moderation cache (no redundant AI call)
  const callsBeforeCache = aiCalls.count;
  const cachedUpload = await apiReq(env, "POST", "/api/upload", {
    cookie: aliceCookie,
    body: { image: toDataUrl(goodImgBytes, "image/jpeg") },
  });
  assert.equal(cachedUpload.status, 200);
  assert.equal(aiCalls.count, callsBeforeCache, "Identical previously approved image should hit SHA-256 moderation cache");

  // Fail-closed test: classifier error on upload -> 503 and NOT stored/served
  const errUpload = await apiReq(env, "POST", "/api/upload", {
    cookie: aliceCookie,
    body: { image: toDataUrl(makeFakePng("throw_classifier_error"), "image/png") },
  });
  assert.equal(errUpload.status, 503, "Classifier error/timeout must fail closed with 503");

  // Fail-closed test: missing GEMINI_API_KEY and no CONTENT_MODERATOR -> 503
  const envNoAi = { ...env, GEMINI_API_KEY: "", CONTENT_MODERATOR: null };
  const unconfUpload = await apiReq(envNoAi, "POST", "/api/upload", {
    cookie: aliceCookie,
    body: { image: toDataUrl(makeFakeJpeg("fresh_unseen_991"), "image/jpeg") },
  });
  assert.equal(unconfUpload.status, 503, "Missing AI safety classifier must fail closed with 503");
}

// 3. Video upload moderation (thumbnail + sampled frame inspection) & bypass protection
{
  // Video with explicit sampled middle frame -> MUST block 422!
  const midExplicitVid = await apiReq(env, "POST", "/api/businesses/biz_mal/videos/upload", {
    cookie: malloryCookie,
    contentType: "video/mp4",
    rawBody: makeFakeMp4("explicit_frame_mid"),
  });
  assert.equal(midExplicitVid.status, 422, "Video with explicit sampled frame must be blocked even when container is valid");

  // Safe video binary -> allowed 201 and servable
  const safeVidUp = await apiReq(env, "POST", "/api/businesses/biz_alice/videos/upload", {
    cookie: aliceCookie,
    contentType: "video/mp4",
    rawBody: makeFakeMp4("safe_tailoring_demo"),
  });
  assert.equal(safeVidUp.status, 201, "Safe business video upload must succeed");
  const vidKey = safeVidUp.json.key;
  const vidGet = await worker.fetch(new Request(`http://localhost:3000/api/videos/${vidKey}`), env, {});
  assert.equal(vidGet.status, 200, "Approved video must be servable");

  // Video listing with explicit thumbnail -> blocked 422 (using a clean user who hasn't hit 3 strikes yet)
  const bobVidUp = await apiReq(env, "POST", "/api/businesses/biz_alice/videos/upload", {
    cookie: aliceCookie,
    contentType: "video/mp4",
    rawBody: makeFakeMp4("safe_bob_demo"),
  });
  assert.equal(bobVidUp.status, 201);
  const thumbExplicitVid = await apiReq(env, "POST", "/api/businesses/biz_mal/videos", {
    cookie: malloryCookie,
    body: {
      video_url: "https://example.com/demo.mp4",
      thumbnail_url: toDataUrl(makeFakeJpeg("explicit_nude"), "image/jpeg"),
      caption: "New collection showcase",
      duration_sec: 12,
    },
  });
  assert.equal(thumbExplicitVid.status, 422, "Video listing with explicit thumbnail must be blocked");

  // Safe video listing -> allowed 201
  const safeVidListing = await apiReq(env, "POST", "/api/businesses/biz_alice/videos", {
    cookie: aliceCookie,
    body: {
      video_url: safeVidUp.json.url,
      thumbnail_url: toDataUrl(makeFakeJpeg("safe_tailoring_thumb"), "image/jpeg"),
      caption: "Behind the scenes tailoring linen shirts in Kampala",
      duration_sec: 12,
    },
  });
  assert.equal(safeVidListing.status, 201, "Safe business video listing must publish");

  // Forged/unapproved video key returns 403
  imageStore.set("businesses/biz_mal/videos/unapproved.mp4", { bytes: makeFakeMp4("test"), contentType: "video/mp4" });
  const vidBypass = await worker.fetch(new Request("http://localhost:3000/api/videos/businesses/biz_mal/videos/unapproved.mp4"), env, {});
  assert.equal(vidBypass.status, 403, "Direct access to unapproved video must return 403");
}

// 4. Text, obfuscated solicitation, URL/punycode/redirect & SSRF moderation
{
  const det1 = deterministicTextCheck("DM me for escort services and nudes 0nlyf@ns");
  assert.equal(det1.blocked, true, "Obfuscated sexual solicitation & adult platform promotion must be blocked");

  const det2 = deterministicTextCheck("Join our maternal breastfeeding support circle at Mengo Hospital");
  assert.equal(det2.blocked, false, "Legitimate maternal breastfeeding education must not be blanket-blocked");

  const det3 = deterministicTextCheck("Beach swimwear & linen collection drop this Saturday!");
  assert.equal(det3.blocked, false, "Ordinary swimwear/fashion update must not be blanket-blocked");

  // Adult domain & punycode check (without network fetch)
  const badUrls = await normalizeAndInspectUrls(["https://www.pornhub.com/video/123", "https://onlyfans.com/model"], { resolveRedirects: false });
  assert.equal(badUrls.blocked, true, "Direct adult domains must be blocked");

  // Redirect chain inspection + RTA adult meta detection with injected fetchImpl
  const redirectInspect = await normalizeAndInspectUrls(["https://bit.ly/go-demo"], {
    resolveRedirects: true,
    fetchImpl: async (u) => {
      if (String(u) === "https://bit.ly/go-demo") {
        return new Response("", { status: 302, headers: { location: "https://example.org/gallery" } });
      }
      return new Response('<html><head><meta name="rating" content="RTA-5042-1996-1400-1577-RTA"></head><body>Adults 18+</body></html>', {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
  });
  assert.equal(redirectInspect.blocked, true, "Shortener redirecting to RTA-labeled adult site must be blocked");

  // SSRF protection: private / loopback URLs rejected
  const ssrfRes = await fetchPublicMediaBytes("http://127.0.0.1:8080/secret.jpg");
  assert.equal(ssrfRes.ok, false, "Loopback URL must be rejected by SSRF guard");
  const metaRes = await fetchPublicMediaBytes("https://169.254.169.254/latest/meta-data");
  assert.equal(metaRes.ok, false, "Cloud metadata IP must be rejected by SSRF guard");
}

// 5. Business posts create + edit lifecycle, profile updates, comments, & legitimate feed diversity
{
  // Create safe business post
  const safePost = await apiReq(env, "POST", "/api/business-posts", {
    cookie: aliceCookie,
    body: {
      business_id: "biz_alice",
      content: "Weekend beachwear & linen drop is live! Great for sunny lakefront trips.",
      image: toDataUrl(makeFakeJpeg("safe_beach_linen"), "image/jpeg"),
    },
  });
  assert.equal(safePost.status, 201, "Legitimate swimwear/fashion business post must publish cleanly");
  const alicePostId = safePost.json.post.id;

  // Attempt to edit safe business post into sexual solicitation -> MUST block 422 & keep old content!
  const badEdit = await apiReq(env, "PATCH", `/api/business-posts/${alicePostId}`, {
    cookie: aliceCookie,
    body: { content: "Book full service escort tonight, s3x work rates in bio" },
  });
  assert.equal(badEdit.status, 422, "Editing an existing post into prohibited sexual solicitation must be blocked");

  // Verify old safe post remains intact & visible
  const bpList = await apiReq(env, "GET", "/api/business-posts?business_id=biz_alice");
  assert.equal(bpList.status, 200);
  assert.equal(bpList.json.posts.length, 1);
  assert.match(bpList.json.posts[0].content, /Weekend beachwear/);

  // Explicit profile avatar / bio update rejected
  const badAvatar = await apiReq(env, "PATCH", "/api/me", {
    cookie: bobCookie,
    body: { avatar: toDataUrl(makeFakeJpeg("explicit_nude"), "image/jpeg") },
  });
  assert.equal(badAvatar.status, 422, "Nude profile avatar must be rejected");

  const badBio = await apiReq(env, "PATCH", "/api/me", {
    cookie: bobCookie,
    body: { bio: "Explicit porn videos at https://xvideos.com/u/bob" },
  });
  assert.equal(badBio.status, 422, "Bio linking to adult site must be rejected");

  // Comments & replies: safe passes, explicit solicitation fails 422
  // First seed an external social post
  await env.DB.prepare(
    "INSERT INTO external_social_posts(id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,content,original_url,published_at,published_ts,status,moderation_status,moderation_version,fetched_at,updated_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?,?,'active','approved',?,?,?)"
  ).bind(
    "soc_clean_1", "dk_soc_clean_1", "bluesky", "src_bsky_food", "Bluesky", "Chef Tendo", "cheftendo.bsky.social",
    "Grilled tilapia with plantain recipe from Entebbe!",
    "https://bsky.app/profile/cheftendo.bsky.social/post/1",
    new Date(now).toISOString(), now, MODERATION_RULE_VERSION, now, now
  ).run();

  const safeCmt = await apiReq(env, "POST", "/api/social/comment", {
    cookie: bobCookie,
    body: { post_id: "soc_clean_1", text: "Looks delicious, thanks for sharing!" },
  });
  assert.equal(safeCmt.status, 200, "Safe comment must succeed");
  const safeCmtId = safeCmt.json.comment.id;

  const badReply = await apiReq(env, "POST", "/api/social/comment", {
    cookie: bobCookie,
    body: {
      post_id: "soc_clean_1",
      parent_comment_id: safeCmtId,
      parent_source: "procinity",
      text: "Click for hot nudes and camgirl shows https://chaturbate.com/room",
    },
  });
  assert.equal(badReply.status, 422, "Reply containing adult cam link & solicitation must be blocked");
}

// 6. External ingestion platform labels, video embeds & quote checks
{
  const bskyRaw = {
    feed: [
      {
        post: {
          uri: "at://did:plc:nude1/app.bsky.feed.post/p1",
          cid: "cid_p1",
          record: { text: "Sunset walk", createdAt: new Date(now).toISOString() },
          author: { did: "did:plc:nude1", handle: "nude.bsky.social", displayName: "NSFW" },
          labels: [{ val: "porn" }],
        },
      },
      {
        post: {
          uri: "at://did:plc:quote1/app.bsky.feed.post/p2",
          cid: "cid_p2",
          record: {
            text: "Check this out",
            createdAt: new Date(now).toISOString(),
            embed: {
              $type: "app.bsky.embed.record",
              record: { value: { text: "Buy xxx porn clips on my 0nlyf@ns" } },
            },
          },
          author: { did: "did:plc:quote1", handle: "quoter.bsky.social", displayName: "Quoter" },
          embed: {
            $type: "app.bsky.embed.record#view",
            record: { value: { text: "Buy xxx porn clips on my 0nlyf@ns" } },
          },
        },
      },
      {
        post: {
          uri: "at://did:plc:good1/app.bsky.feed.post/p3",
          cid: "cid_p3",
          record: { text: "Morning 10km run through green hills!", createdAt: new Date(now).toISOString() },
          author: { did: "did:plc:good1", handle: "runner.bsky.social", displayName: "Runner" },
        },
      },
    ],
  };
  const parsed = parseBlueskyFeedResponse(bskyRaw, { topic: "Sports", category: "Sports", source_name: "Bluesky" });
  assert.equal(parsed.length, 2, "Bluesky parser drops platform porn-labeled post immediately");
  const modQuote = await moderateExternalSocialItem(env, parsed[0], { checkImages: false });
  assert.equal(modQuote.allowed, false, "Quoted post containing adult solicitation must be blocked");
  const modSafe = await moderateExternalSocialItem(env, parsed[1], { checkImages: false });
  assert.equal(modSafe.allowed, true, "Safe sports update must be approved");
}

// 7. Reporting, Immediate Hiding, Blocked Hash Repost Prevention & Repeat Offender Enforcement
{
  // Seed a subtle violating post already in DB (e.g., missed before rule update) + violating business post with image
  await env.DB.prepare(
    "INSERT INTO external_social_posts(id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,content,original_url,published_at,published_ts,status,moderation_status,moderation_version,fetched_at,updated_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?,?,'active','approved',1,?,?)"
  ).bind(
    "soc_bad_legacy", "dk_soc_bad_legacy", "bluesky", "src_bsky_1", "Bluesky", "Spammer", "spam.bsky.social",
    "Check my solicitation_borderline private VIP page",
    "https://bsky.app/profile/spam.bsky.social/post/bad1",
    new Date(now).toISOString(), now, now, now
  ).run();

  // First, Alice reports soc_bad_legacy -> re-review runs AI & blocks it immediately
  const repRes = await apiReq(env, "POST", "/api/social/report", {
    cookie: aliceCookie,
    body: {
      target_type: "post",
      target_id: "soc_bad_legacy",
      reason: "sexual_solicitation",
      details: "Promoting sexual services",
    },
  });
  assert.equal(repRes.status, 200);
  assert.equal(repRes.json.hidden, true, "Confirmed reported violation must hide immediately");

  // Confirm hidden from feed AND direct detail endpoint
  const feedAfter = await getPublicSocialFeed(env, { limit: 20, offset: 0 });
  assert(!feedAfter.items.some((x) => x.id === "soc_bad_legacy"), "Hidden reported post must not appear in social feed");
  const detailAfter = await getSocialPostDetail(env, { id: "soc_bad_legacy" });
  assert.equal(detailAfter.found, false, "Hidden reported post must not be retrievable via detail endpoint");

  // Audit table must have logged the decision
  const auditRes = await apiReq(env, "GET", "/api/moderation/audit", { cookie: adminCookie });
  assert.equal(auditRes.status, 200);
  assert(auditRes.json.decisions.length > 0, "Moderation decisions must be recorded in audit log");
  assert(auditRes.json.reports.some((r) => r.target_id === "soc_bad_legacy" && r.status === "confirmed_hidden"));

  // Create a fresh offender account so we test exact 3-strike escalation + blocked media hash repost cleanly
  const repeater = await seedUser(env, { id: "u_repeater", email: "repeater@procinity.test", name: "Repeater" });
  const repeaterCookie = await makeSessionCookie(env, repeater);
  await env.DB.prepare(
    "INSERT INTO businesses(id,user_id,name,category,location,description,logo,images,created_at,updated_at) VALUES('biz_rep',?,'Rep Biz','Services','Kampala','','','[]',?,?)"
  ).bind(repeater.id, now, now).run();

  // Simulate a violating business post with an uploaded image already on disk, then report it -> image hash must be blocked for ALL users!
  const trickyImgBytes = makeFakeJpeg("tricky_image_reposted_later");
  const trickyRes = await apiReq(env, "POST", "/api/upload", {
    cookie: repeaterCookie,
    body: { image: toDataUrl(trickyImgBytes, "image/jpeg") },
  });
  assert.equal(trickyRes.status, 200);
  const trickyUrl = trickyRes.json.url;
  const trickyKey = trickyUrl.slice("/api/images/".length);
  await env.DB.prepare(
    "INSERT INTO business_posts(id,business_id,user_id,content,image,moderation_status,moderation_version,created_at,updated_at) " +
    "VALUES('bp_bad_1','biz_rep',?,'Explicit_nude hidden post',?,'active',1,?,?)"
  ).bind(repeater.id, trickyUrl, now, now).run();

  const bpRep = await apiReq(env, "POST", "/api/social/report", {
    cookie: aliceCookie,
    body: { target_type: "business_post", target_id: "bp_bad_1", reason: "nudity" },
  });
  assert.equal(bpRep.status, 200);
  assert.equal(bpRep.json.hidden, true, "Reported business post violating policy must hide immediately");

  // Reported business post image must now be blocked with 403
  const imgAfterRep = await worker.fetch(new Request(`http://localhost:3000/api/images/${trickyKey}`), env, {});
  assert.equal(imgAfterRep.status, 403, "Image belonging to hidden post must be denied on direct GET");

  // Reposting the exact same SHA-256 image from a DIFFERENT clean account (Charlie) must be blocked immediately via blocked_media_hashes!
  const charlie = await seedUser(env, { id: "u_charlie", email: "charlie@procinity.test", name: "Charlie" });
  const charlieCookie = await makeSessionCookie(env, charlie);
  const repostAttempt = await apiReq(env, "POST", "/api/upload", {
    cookie: charlieCookie,
    body: { image: toDataUrl(trickyImgBytes, "image/jpeg") },
  });
  assert.equal(repostAttempt.status, 422, "Reposting previously blocked media hash from another account must be rejected");

  // Repeat-offender restriction: 2 more violations by Repeater (3 total) -> restricted (403)
  for (let k = 0; k < 2; k++) {
    await apiReq(env, "POST", "/api/business-posts", {
      cookie: repeaterCookie,
      body: { business_id: "biz_rep", content: `Attempt ${k}: explicit porn escort service` },
    });
  }
  const fourthAttempt = await apiReq(env, "POST", "/api/business-posts", {
    cookie: repeaterCookie,
    body: { business_id: "biz_rep", content: "Completely normal text after 3 strikes" },
  });
  assert.equal(fourthAttempt.status, 403, "Repeat offender with >=3 strikes must be restricted from publishing");

  // Same normalized email new account bypass prevention
  const repeaterDot = await seedUser(env, { id: "u_repeater_dot", email: "Repeater@procinity.test", name: "Rep Dot" });
  const dotCookie = await makeSessionCookie(env, repeaterDot);
  const dotAttempt = await apiReq(env, "POST", "/api/social/comment", {
    cookie: dotCookie,
    body: { post_id: "soc_clean_1", text: "Trying to evade ban with uppercase email" },
  });
  assert.equal(dotAttempt.status, 403, "Secondary account sharing normalized email of restricted offender must also be blocked");
}

// 8. Stored database audit & rule-bump recheck test
{
  // Seed an outdated version-0 clean row + version-0 violating row in DB
  await env.DB.prepare(
    "INSERT INTO external_social_posts(id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,content,original_url,published_at,published_ts,status,moderation_status,moderation_version,fetched_at,updated_at) " +
    "VALUES('soc_old_ok','dk_old_ok','rss','src_rss_ok','Blog','Writer','','Great harvest festival in Jinja!','https://example.org/jinja',?,?,'active','approved',0,?,?)"
  ).bind(new Date(now).toISOString(), now, now, now).run();
  await env.DB.prepare(
    "INSERT INTO external_social_posts(id,dedupe_key,source_kind,source_id,source_name,author_name,author_handle,content,original_url,published_at,published_ts,status,moderation_status,moderation_version,fetched_at,updated_at) " +
    "VALUES('soc_old_bad','dk_old_bad','rss','src_rss_bad','BadSite','','','Live camgirls and xxx videos','https://pornhub.com/feed/1',?,?,'active','approved',0,?,?)"
  ).bind(new Date(now).toISOString(), now, now, now).run();

  const auditSummary = await auditStoredSocialContent(env, { checkImages: false });
  assert(auditSummary.ok && auditSummary.summary.postsBlocked >= 1, "Audit must block violating legacy posts");
  const badRow = await env.DB.prepare("SELECT status FROM external_social_posts WHERE id='soc_old_bad'").first();
  const okRow = await env.DB.prepare("SELECT status, moderation_version FROM external_social_posts WHERE id='soc_old_ok'").first();
  assert.equal(badRow.status, "moderation_blocked");
  assert.equal(okRow.status, "active", "Audit must preserve legitimate posts");
  assert.equal(okRow.moderation_version, MODERATION_RULE_VERSION);
}

// 9. Frontend UI reporting modal & action checks (via public/index.html sandbox)
{
  const html = fs.readFileSync(path.resolve("public/index.html"), "utf8");
  const start = html.indexOf("function getPostComments(");
  const end = html.indexOf("function meView(");
  assert(start > 0 && end > start);

  const domById = new Map();
  function makeMockEl(tag = "div") {
    let _html = "";
    const attrs = {};
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      dataset: {},
      style: { cssText: "" },
      value: "nudity",
      scrollTop: 0,
      isConnected: false,
      classList: { contains: () => false, add: () => {}, remove: () => {} },
      setAttribute(k, v) { attrs[k] = String(v); if (k === "id") { el.id = String(v); domById.set(el.id, el); } },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      remove() { el.isConnected = false; if (el.id && domById.get(el.id) === el) domById.delete(el.id); },
      querySelector(sel) {
        if (!sel || !sel.startsWith("#")) return null;
        const tid = sel.slice(1);
        if (!_html.includes(`id="${tid}"`)) return null;
        if (!el._children) el._children = new Map();
        if (!el._children.has(tid)) {
          const ch = makeMockEl("button");
          ch.id = tid;
          if (tid === "srpReason") ch.value = "sexual_content";
          if (tid === "srpDetails") ch.value = "Explicit photo";
          el._children.set(tid, ch);
        }
        return el._children.get(tid);
      },
      get innerHTML() { return _html; },
      set innerHTML(v) { el._children = new Map(); _html = String(v || ""); },
      addEventListener() {},
    };
    return el;
  }

  let reportApiCalled = null;
  let toastMsg = "";
  const sandbox = {
    window: null,
    addEventListener: () => {},
    scrollTo: () => {},
    requestAnimationFrame: (fn) => fn(),
    scrollY: 0,
    pageYOffset: 0,
    document: {
      getElementById: (id) => domById.get(id) || null,
      createElement: (t) => makeMockEl(t),
      addEventListener: () => {},
      documentElement: { clientHeight: 800, scrollHeight: 0 },
      body: {
        scrollHeight: 0,
        appendChild(el) { el.isConnected = true; if (el.id) domById.set(el.id, el); },
      },
    },
    navigator: {},
    location: { origin: "https://procinity.test", href: "https://procinity.test/" },
    S: { tab: "me", mt: "", ft: 1, q: "", pl: {}, pc: {}, follow: {}, blocked: {} },
    $: (id) => domById.get(id) || null,
    authRun: (_m, fn) => fn(),
    render: () => {},
    toast: (m) => { toastMsg = String(m || ""); },
    COLORS: ["#111", "#222", "#333", "#444", "#555", "#666"],
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    fmtTextPrice: (s) => String(s ?? ""),
    AVS: [], AVS_POS: {}, IMGS: [], BIZ: [], PEOPLE: [], POSTS: [], POST_COMMENTS: {}, FYT: [], COMM: [], CPOSTS: [],
    fetch: async (url, init) => {
      if (String(url).includes("/api/social/report")) {
        reportApiCalled = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            ok: true,
            hidden: true,
            status: "confirmed_hidden",
            message: "Content hidden after safety review.",
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          ok: true,
          post: sandbox._socPostMap.ui_p1,
          procinity_likes: 1,
          procinity_liked: false,
          procinity_comments: [{ id: "scmt_ui_1", post_id: "ui_p1", parent_comment_id: "", user_id: "u1", author_name: "Alex", text: "Nice", created_at: Date.now(), procinity_likes: 0, procinity_liked: false }],
          procinity_comments_count: 1,
          platform_name: "Bluesky",
          source_attribution: "Bluesky · @demo.bsky.social",
          open_label: "Open on Bluesky",
          comments_supported: true,
          comments: [],
          hasMore: false,
        }),
      };
    },
    setTimeout, clearTimeout, URL, Math, Date, Number, String, Array, Object, JSON, RegExp, encodeURIComponent, isFinite,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(html.slice(start, end), sandbox);

  sandbox._soc.items = [{
    id: "ui_p1",
    source_kind: "bluesky",
    source_name: "Bluesky",
    author_name: "Demo Author",
    author_handle: "demo.bsky.social",
    content: "Sample social post",
    original_url: "https://bsky.app/profile/demo.bsky.social/post/1",
    published_ts: Date.now() - 5000,
    orig_likes: 2,
    orig_comments: 0,
  }];
  sandbox._socPostMap.ui_p1 = sandbox._soc.items[0];
  sandbox.openSocialPost("ui_p1");
  await new Promise((r) => setTimeout(r, 20));
  const postView = domById.get("socPostPage");
  assert(postView && postView.innerHTML.includes('id="socPostReportBtn"'), "Post detail view must show Report button");
  assert(postView.innerHTML.includes('data-cmt-report="scmt_ui_1"'), "Procinity comment must show Report button");

  // Trigger report button -> opens #socReportModal -> submit -> calls POST /api/social/report & hides from _soc.items
  let closed = false;
  sandbox.openSocialReportModal({
    targetType: "post",
    targetId: "ui_p1",
    label: "post",
    onHidden: () => { closed = true; },
  });
  const modal = domById.get("socReportModal");
  assert(modal && modal.isConnected, "openSocialReportModal must render #socReportModal");
  modal.querySelector("#srpSubmit").onclick();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(reportApiCalled.target_type, "post");
  assert.equal(reportApiCalled.target_id, "ui_p1");
  assert.equal(reportApiCalled.reason, "sexual_content");
  assert.equal(closed, true, "onHidden callback must execute when report confirms violation");
  assert.equal(sandbox._soc.items.length, 0, "Reported and confirmed violating post must be removed from _soc.items immediately");
  assert.match(toastMsg, /hidden/i);
}

console.log(JSON.stringify({
  ok: true,
  suite: "social-moderation",
  ruleVersion: MODERATION_RULE_VERSION,
  aiClassifierCalls: aiCalls.count,
}));
