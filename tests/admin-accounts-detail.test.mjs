import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function createTestEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.join(ROOT, "schema.sql"), "utf-8"));
  const migrationsDir = path.join(ROOT, "migrations");
  if (fs.existsSync(migrationsDir)) {
    for (const f of fs.readdirSync(migrationsDir).sort()) {
      if (!f.endsWith(".sql")) continue;
      try {
        sqlite.exec(fs.readFileSync(path.join(migrationsDir, f), "utf-8"));
      } catch {}
    }
  }

  const DB = {
    prepare(sql) {
      let bound = [];
      return {
        bind(...args) {
          bound = args.map((a) => (a === undefined ? null : a));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...bound);
          return row ? (col ? row[col] : row) : null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bound) || [], success: true, meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...bound);
          return {
            success: true,
            meta: { changes: meta.changes, last_row_id: Number(meta.lastInsertRowid || 0) },
          };
        },
      };
    },
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        try {
          sqlite.exec("ROLLBACK");
        } catch {}
        throw err;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };

  return { sqlite, env: { DB } };
}

async function apiCall(env, method, apiPath, body, cookie) {
  const headers = { origin: "https://test.local" };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await worker.fetch(
    new Request("https://test.local/api/" + apiPath, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    env
  );
  const sc = res.headers.get("set-cookie");
  const nextCookie = sc ? sc.split(";")[0] : cookie;
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data, cookie: nextCookie };
}

async function createAdminUser(sqlite, env, email = "admin-test@example.com") {
  const signup = await apiCall(env, "POST", "auth/signup", {
    email,
    password: "AdminPassword123!",
    name: "Platform Admin",
    handle: "platformadmin",
  });
  assert.equal(signup.status, 200);
  sqlite.prepare("UPDATE users SET is_admin=1 WHERE id=?").run(signup.data.user.id);
  return { id: signup.data.user.id, cookie: signup.cookie };
}

test("public/index.html inline scripts parse cleanly and contain upgraded Registered Accounts UI", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    new vm.Script(match[1], { filename: `public/index.html#script-${count}` });
  }
  assert.ok(count > 0);
  assert.ok(html.includes("function adminAccountDetailView()"), "Expected adminAccountDetailView");
  assert.ok(html.includes("window.openAdminAccountPostModal"), "Expected openAdminAccountPostModal");
  assert.ok(html.includes("window.openAdminAccountActionConfirm"), "Expected openAdminAccountActionConfirm");
  assert.ok(html.includes("Published Posts"), "Expected Published Posts section");
  assert.ok(html.includes("Business Account Information"), "Expected conditional Business Account Information section");
  assert.ok(html.includes("window.openRegisteredBusiness"), "Expected direct View profile link to registered business");
  assert.ok(html.includes('aria-label="Account options"'), "Expected 3-dot Account options menu");
  assert.ok(html.includes("Search name, username or email"), "Expected search input in adminAccountsView");
});

test("Admin account endpoints strictly enforce authentication, admin role, and redact sensitive credentials", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);
  const member = await apiCall(env, "POST", "auth/signup", {
    email: "member-sec@example.com",
    password: "Password123!",
    name: "Regular Member",
    handle: "regmember",
  });
  assert.equal(member.status, 200);
  const targetId = member.data.user.id;

  const endpoints = [
    ["GET", "admin/accounts"],
    ["GET", `admin/accounts/${targetId}`],
    ["GET", `admin/accounts/${targetId}/posts`],
    ["POST", `admin/accounts/${targetId}/status`, { action: "suspend" }],
    ["POST", `admin/accounts/${targetId}/delete`, { confirm: "DELETE" }],
    ["DELETE", `admin/accounts/${targetId}`, { confirm: "DELETE" }],
  ];

  for (const [m, p, b] of endpoints) {
    const unauth = await apiCall(env, m, p, b);
    assert.equal(unauth.status, 401, `Expected 401 unauthenticated for ${m} ${p}`);
    const nonAdmin = await apiCall(env, m, p, b, member.cookie);
    assert.equal(nonAdmin.status, 403, `Expected 403 non-admin for ${m} ${p}`);
  }

  const detail = await apiCall(env, "GET", `admin/accounts/${targetId}`, undefined, admin.cookie);
  assert.equal(detail.status, 200);
  const raw = JSON.stringify(detail.data);
  assert.ok(!raw.includes("pw_hash"), "Must never leak pw_hash");
  assert.ok(!raw.includes("google_sub"), "Must never leak google_sub");
  assert.ok(!raw.includes("code_hash"), "Must never leak reset code hashes");
});

test("Account with no posts and no registered business returns clean empty state and 'Not recorded' last active when unvisited", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);

  const member = await apiCall(env, "POST", "auth/signup", {
    email: "quiet-user@example.com",
    password: "Password123!",
    name: "Quiet User",
    handle: "quietuser",
  });
  assert.equal(member.status, 200);
  const uid = member.data.user.id;

  const list = await apiCall(env, "GET", "admin/accounts?q=quietuser", undefined, admin.cookie);
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 1);
  assert.equal(list.data.accounts[0].id, uid);
  assert.equal(list.data.accounts[0].posts_count, 0);
  assert.equal(list.data.accounts[0].status, "active");
  assert.equal(list.data.accounts[0].registered_method, "Password");

  const detail = await apiCall(env, "GET", `admin/accounts/${uid}`, undefined, admin.cookie);
  assert.equal(detail.status, 200);
  const acc = detail.data.account;
  assert.equal(acc.id, uid);
  assert.equal(acc.handle, "quietuser");
  assert.equal(acc.businesses_count, 0);
  assert.deepEqual(acc.businesses, []);
  assert.equal(acc.activity.total_posts, 0);
  assert.equal(acc.activity.photo_posts, 0);
  assert.equal(acc.activity.video_posts, 0);
  assert.equal(acc.activity.business_posts, 0);
  assert.equal(acc.activity.likes_received, 0);
  assert.equal(acc.activity.comments_received, 0);
  assert.equal(acc.activity.most_recent_activity, "Registered account");
  assert.equal(acc.activity.last_active_at, null);
  assert.deepEqual(acc.posts, []);
  assert.equal(acc.posts_total, 0);
});

test("Account with photo posts, video posts, business, likes, comments, and another user's posts isolates strictly and deduplicates videos", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);
  const now = Date.now();
  const hour = 3600 * 1000;

  const alice = await apiCall(env, "POST", "auth/signup", {
    email: "alice@example.com",
    password: "Password123!",
    name: "Alice Nakato",
    handle: "alicenakato",
  });
  const bob = await apiCall(env, "POST", "auth/signup", {
    email: "bob@example.com",
    password: "Password123!",
    name: "Bob Okello",
    handle: "bobokello",
  });
  assert.equal(alice.status, 200);
  assert.equal(bob.status, 200);
  const aliceId = alice.data.user.id;
  const bobId = bob.data.user.id;

  sqlite.prepare("UPDATE users SET headline=?, bio=?, location=?, avatar=? WHERE id=?")
    .run("Specialty Roaster", "Craft coffee & design in Kampala.", "Kampala, Uganda", "/api/images/users/alice/avatar.jpg", aliceId);

  // Alice owns a business + product
  const bizRes = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Nakato Coffee Co", category: "Restaurants", location: "Kololo", description: "Fresh roasts daily.", phone: "+256700123456" },
    alice.cookie
  );
  assert.equal(bizRes.status, 201);
  const aliceBizId = bizRes.data.business.id;
  sqlite.prepare("UPDATE businesses SET logo=?, images=? WHERE id=?")
    .run("/api/images/businesses/alice/logo.jpg", JSON.stringify(["/api/images/businesses/alice/g1.jpg", "/api/images/businesses/alice/g2.jpg"]), aliceBizId);

  // Bob owns a separate business & post that must NEVER leak into Alice's account details
  const bobBizRes = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Bob Motors", category: "Services", location: "Entebbe", description: "Car care", phone: "+256700999888" },
    bob.cookie
  );
  assert.equal(bobBizRes.status, 201);
  const bobBizId = bobBizRes.data.business.id;

  // Trigger schema initialization via initial GET so optional tables exist before inserts
  const initDetail = await apiCall(env, "GET", `admin/accounts/${aliceId}`, undefined, admin.cookie);
  assert.equal(initDetail.status, 200);

  // Product for Alice's business
  sqlite.prepare("INSERT INTO products (id, business_id, user_id, name, description, price, currency, category, condition, images, published, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("prod-alice-1", aliceBizId, aliceId, "Bugisu Single Origin", "250g pack", "35000", "UGX", "Food & Drinks", "New", JSON.stringify(["/api/images/products/alice/coffee.jpg"]), 1, now - 10 * hour, now - 10 * hour);

  // 1. Alice photo business post
  sqlite.prepare("INSERT INTO business_posts (id, business_id, user_id, content, image, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .run("bp-a-photo", aliceBizId, aliceId, "Fresh morning batch!", "/api/images/businesses/alice/batch.jpg", now - 5 * hour, now - 5 * hour);
  // 2. Alice text business post
  sqlite.prepare("INSERT INTO business_posts (id, business_id, user_id, content, image, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .run("bp-a-text", aliceBizId, aliceId, "Open today until 8pm.", "", now - 4 * hour, now - 4 * hour);
  // 3. Alice admin_discover_posts photo
  sqlite.prepare("INSERT INTO admin_discover_posts (id, user_id, caption, image_url, business_name, business_id, category, location, created_at, status) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("adp-a-1", aliceId, "Latte art close-up", "/api/images/discover/admin/latte.jpg", "Nakato Coffee Co", aliceBizId, "Restaurants", "Kampala", now - 3 * hour, "active");
  // 4. Alice discover_video tagged with product + duplicate mirror row in social_videos (should be deduplicated!)
  sqlite.prepare("INSERT INTO discover_videos (id, owner_user_id, source_provider, source_url, source_title, caption, category, location, thumbnail_url, video_url, mime_type, duration_sec, status, procinity_business_id, product_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("vid-a-1", aliceId, "procinity_business", "https://procinity.test/v1", "Roasting Tour", "Behind the roaster", "Restaurants", "Kampala", "/api/images/thumbs/roast.jpg", "/api/videos/alice-roast.mp4", "video/mp4", 22, "active", aliceBizId, "prod-alice-1", now - 2 * hour, now - 2 * hour);
  sqlite.prepare("INSERT INTO social_videos (id, dedupe_key, canonical_video_url, owner_user_id, source_provider, source_url, title, caption, topic_category, location, thumbnail_url, video_url, mime_type, duration_sec, status, procinity_business_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("vid-a-1-dup", "dk-vid-a-1-dup", "https://procinity.test/alice-roast.mp4", aliceId, "procinity_user", "https://procinity.test/v1", "Roasting Tour", "Behind the roaster", "Restaurants", "Kampala", "/api/images/thumbs/roast.jpg", "/api/videos/alice-roast.mp4", "video/mp4", 22, "active", aliceBizId, now - 2 * hour, now - 2 * hour);
  // 5. Standalone social_videos post by Alice
  sqlite.prepare("INSERT INTO social_videos (id, dedupe_key, canonical_video_url, owner_user_id, source_provider, source_url, title, caption, topic_category, location, thumbnail_url, video_url, mime_type, duration_sec, status, procinity_business_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("sv-a-2", "dk-sv-a-2", "https://procinity.test/alice-v60.mp4", aliceId, "procinity_user", "https://procinity.test/v2", "Pour Over Guide", "3-minute V60 recipe", "Restaurants", "Kampala", "/api/images/thumbs/v60.jpg", "/api/videos/alice-v60.mp4", "video/mp4", 41, "active", "", now - 1 * hour, now - 1 * hour);

  // Bob's post (must NEVER show up in Alice's details or count)
  sqlite.prepare("INSERT INTO business_posts (id, business_id, user_id, content, image, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .run("bp-bob-1", bobBizId, bobId, "Bob engine tuneup", "/api/images/posts/bob.jpg", now - 1 * hour, now - 1 * hour);

  // Engagement + visits for Alice
  sqlite.prepare("INSERT INTO social_post_likes (post_id, user_id, created_at) VALUES (?,?,?)")
    .run("bp_bp-a-photo", bobId, now - 4 * hour);
  sqlite.prepare("INSERT INTO social_comments (id, post_id, user_id, author_name, text, created_at, status) VALUES (?,?,?,?,?,?,?)")
    .run("sc-1", "bp_bp-a-photo", bobId, "Bob", "Looks delicious!", now - 4 * hour, "active");
  sqlite.prepare("INSERT INTO discover_video_analytics (video_id, business_id, viewer_key, qualified_view, watch_duration_sec, liked, commented, profile_visit, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("vid-a-1", aliceBizId, "u:" + bobId, 5, 19, 3, 2, 1, now - 1 * hour, now - 1 * hour);
  const insVisit = sqlite.prepare("INSERT INTO site_visits (visit_id, visitor_id, user_id, is_authenticated, is_admin, is_returning, device_type, first_seen_at, last_seen_at, page_views) VALUES (?,?,?,?,?,?,?,?,?,?)");
  insVisit.run("vis-a-1", "v-alice", aliceId, 1, 0, 0, "mobile", now - 20 * hour, now - 19 * hour, 4);
  insVisit.run("vis-a-2", "v-alice", aliceId, 1, 0, 1, "mobile", now - 10 * hour, now - 9 * hour, 5);
  insVisit.run("vis-a-3", "v-alice", aliceId, 1, 0, 1, "mobile", now - 5 * hour, now - 4 * hour, 6);
  insVisit.run("vis-a-4", "v-alice", aliceId, 1, 0, 1, "mobile", now - 1 * hour, now + 5000, 3);

  // Search accounts list by handle/name/email (case-insensitive)
  const searchRes = await apiCall(env, "GET", "admin/accounts?q=NAKATO", undefined, admin.cookie);
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.total, 1);
  assert.equal(searchRes.data.accounts[0].avatar, "/api/images/users/alice/avatar.jpg");
  assert.equal(searchRes.data.accounts[0].posts_count, 5); // 2 bp + 1 adp + 1 dv + 1 non-dup sv

  // Account detail checks
  const detailRes = await apiCall(env, "GET", `admin/accounts/${aliceId}`, undefined, admin.cookie);
  assert.equal(detailRes.status, 200);
  const acc = detailRes.data.account;
  assert.equal(acc.name, "Alice Nakato");
  assert.equal(acc.handle, "alicenakato");
  assert.equal(acc.headline, "Specialty Roaster");
  assert.equal(acc.bio, "Craft coffee & design in Kampala.");
  assert.equal(acc.location, "Kampala, Uganda");
  assert.equal(acc.avatar, "/api/images/users/alice/avatar.jpg");

  // Activity breakdown
  assert.equal(acc.activity.total_posts, 5);
  assert.equal(acc.activity.photo_posts, 2);
  assert.equal(acc.activity.video_posts, 2);
  assert.equal(acc.activity.business_posts, 4);
  assert.equal(acc.activity.text_posts, 1);
  assert.equal(acc.activity.likes_received, 4); // 1 on photo + 3 on video
  assert.equal(acc.activity.comments_received, 3); // 1 on photo + 2 on video
  assert.equal(acc.activity.most_recent_activity, "Visited Procinity");
  assert.ok(acc.activity.last_active_at >= now - 31 * 60 * 1000);
  assert.equal(acc.visits, 4);
  assert.equal(acc.page_views, 18);

  // Owned business details + strictly isolated posts
  assert.equal(acc.businesses_count, 1);
  assert.equal(acc.businesses[0].name, "Nakato Coffee Co");
  assert.equal(acc.businesses[0].products_count, 1);
  assert.equal(acc.businesses[0].products[0].name, "Bugisu Single Origin");
  assert.equal(acc.businesses[0].posts_count, 4);
  assert.equal(acc.businesses[0].videos_count, 1);
  assert.equal(acc.businesses[0].photos_count, 5); // 2 gallery + 1 logo + 2 business photos

  // Posts verification & isolation
  const captions = acc.posts.map((p) => p.caption);
  assert.ok(captions.includes("Fresh morning batch!"));
  assert.ok(captions.includes("Latte art close-up"));
  assert.ok(captions.includes("Behind the roaster"));
  assert.ok(captions.includes("3-minute V60 recipe"));
  assert.ok(!captions.includes("Bob engine tuneup"), "Bob's post must never leak into Alice's account");
  const vidPost = acc.posts.find((p) => p.id === "vid-a-1");
  assert.equal(vidPost.product_name, "Bugisu Single Origin");
  assert.equal(vidPost.views_count, 5);

  // Paginated & filtered /posts endpoint
  const photosOnly = await apiCall(env, "GET", `admin/accounts/${aliceId}/posts?filter=photos`, undefined, admin.cookie);
  assert.equal(photosOnly.status, 200);
  assert.equal(photosOnly.data.total, 2);
  assert.ok(photosOnly.data.posts.every((p) => p.media_type === "photo"));

  const videosOnly = await apiCall(env, "GET", `admin/accounts/${aliceId}/posts?filter=videos`, undefined, admin.cookie);
  assert.equal(videosOnly.status, 200);
  assert.equal(videosOnly.data.total, 2);
  assert.ok(videosOnly.data.posts.every((p) => p.media_type === "video"));
});

test("Account with >24 posts paginates cleanly across GET /admin/accounts/:id and /posts?page=2", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);

  const creator = await apiCall(env, "POST", "auth/signup", {
    email: "prolific@example.com",
    password: "Password123!",
    name: "Prolific Creator",
    handle: "prolific",
  });
  assert.equal(creator.status, 200);
  const uid = creator.data.user.id;

  const init = await apiCall(env, "GET", `admin/accounts/${uid}`, undefined, admin.cookie);
  assert.equal(init.status, 200);

  const now = Date.now();
  const ins = sqlite.prepare("INSERT INTO admin_discover_posts (id, user_id, caption, image_url, category, location, created_at, status) VALUES (?,?,?,?,?,?,?,?)");
  for (let i = 1; i <= 30; i++) {
    ins.run(`p-many-${i}`, uid, `Photo #${i}`, `/api/images/many/${i}.jpg`, "Community", "Kampala", now - (31 - i) * 1000, "active");
  }

  const page1 = await apiCall(env, "GET", `admin/accounts/${uid}`, undefined, admin.cookie);
  assert.equal(page1.status, 200);
  assert.equal(page1.data.account.activity.total_posts, 30);
  assert.equal(page1.data.account.posts.length, 24);
  assert.equal(page1.data.account.posts_has_more, true);

  const page2 = await apiCall(env, "GET", `admin/accounts/${uid}/posts?page=2&page_size=24`, undefined, admin.cookie);
  assert.equal(page2.status, 200);
  assert.equal(page2.data.total, 30);
  assert.equal(page2.data.posts.length, 6);
  assert.equal(page2.data.has_more, false);
  const seen = new Set([...page1.data.account.posts.map((p) => p.id), ...page2.data.posts.map((p) => p.id)]);
  assert.equal(seen.size, 30, "All 30 posts should be reachable without duplicates");
});

test("Admin can suspend and restore an account (revoking sessions & blocking login), and cannot suspend self or other admins", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);
  const otherAdmin = await createAdminUser(sqlite, env, "admin2@example.com");

  const member = await apiCall(env, "POST", "auth/signup", {
    email: "suspend-me@example.com",
    password: "Password123!",
    name: "Suspend Target",
    handle: "suspendme",
  });
  assert.equal(member.status, 200);
  const uid = member.data.user.id;

  // Guard: cannot suspend self or another admin
  const selfSusp = await apiCall(env, "POST", `admin/accounts/${admin.id}/status`, { action: "suspend" }, admin.cookie);
  assert.equal(selfSusp.status, 400);
  const otherAdmSusp = await apiCall(env, "POST", `admin/accounts/${otherAdmin.id}/status`, { action: "suspend" }, admin.cookie);
  assert.equal(otherAdmSusp.status, 403);

  // Suspend target member
  const suspRes = await apiCall(env, "POST", `admin/accounts/${uid}/status`, { action: "suspend", reason: "Policy breach" }, admin.cookie);
  assert.equal(suspRes.status, 200);
  assert.equal(suspRes.data.status, "suspended");
  assert.equal(suspRes.data.is_suspended, true);

  // Existing session is immediately invalidated & new login is blocked
  const meAfter = await apiCall(env, "GET", "me", undefined, member.cookie);
  assert.equal(meAfter.status, 401);
  const loginBlocked = await apiCall(env, "POST", "auth/login", { email: "suspend-me@example.com", password: "Password123!" });
  assert.equal(loginBlocked.status, 403);

  // Status reflects Suspended in list & detail
  const detailSusp = await apiCall(env, "GET", `admin/accounts/${uid}`, undefined, admin.cookie);
  assert.equal(detailSusp.status, 200);
  assert.equal(detailSusp.data.account.status_label, "Suspended");
  assert.equal(detailSusp.data.account.moderation.last_reason, "Policy breach");

  // Restore account
  const restRes = await apiCall(env, "POST", `admin/accounts/${uid}/status`, { action: "restore" }, admin.cookie);
  assert.equal(restRes.status, 200);
  assert.equal(restRes.data.status, "active");

  const loginRestored = await apiCall(env, "POST", "auth/login", { email: "suspend-me@example.com", password: "Password123!" });
  assert.equal(loginRestored.status, 200);
});

test("Admin can permanently delete a non-admin account with confirmation, removing owned businesses/posts and blocking unconfirmed/admin deletion", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);
  const otherAdmin = await createAdminUser(sqlite, env, "admin-del@example.com");

  const member = await apiCall(env, "POST", "auth/signup", {
    email: "delete-me@example.com",
    password: "Password123!",
    name: "Delete Target",
    handle: "deleteme",
  });
  assert.equal(member.status, 200);
  const uid = member.data.user.id;

  const bizRes = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Temp Biz", category: "Services", location: "Kampala", description: "Temp", phone: "+256700444555" },
    member.cookie
  );
  assert.equal(bizRes.status, 201);
  const bizId = bizRes.data.business.id;

  // Missing confirmation rejected
  const unconfirmed = await apiCall(env, "POST", `admin/accounts/${uid}/delete`, { confirm: "NO" }, admin.cookie);
  assert.equal(unconfirmed.status, 400);

  // Admin/self deletion rejected
  const selfDel = await apiCall(env, "POST", `admin/accounts/${admin.id}/delete`, { confirm: "DELETE" }, admin.cookie);
  assert.equal(selfDel.status, 400);
  const otherAdmDel = await apiCall(env, "POST", `admin/accounts/${otherAdmin.id}/delete`, { confirm: "DELETE" }, admin.cookie);
  assert.equal(otherAdmDel.status, 403);

  // Confirmed deletion succeeds and removes user + owned business
  const delRes = await apiCall(env, "POST", `admin/accounts/${uid}/delete`, { confirm: "DELETE" }, admin.cookie);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.deleted, true);

  const afterDetail = await apiCall(env, "GET", `admin/accounts/${uid}`, undefined, admin.cookie);
  assert.equal(afterDetail.status, 404);
  const bizRow = sqlite.prepare("SELECT id FROM businesses WHERE id=?").get(bizId);
  assert.equal(bizRow, undefined);
});

test("Account details UI is mobile-responsive and preserves full vertical scrolling without scroll traps", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");

  // Responsive layout & touch-scroll rules present in CSS
  assert.ok(html.includes(".adm-acc-page{"), "Expected .adm-acc-page container rules");
  assert.ok(html.includes("touch-action:pan-y"), "Expected vertical touch scrolling enabled on account details page");
  assert.ok(html.includes("touch-action:pan-x pan-y"), "Expected .adminTopNav to allow vertical pan-y swipe scrolling");
  assert.ok(html.includes(".adm-acc-topbar{position:sticky;top:0"), "Expected sticky accessible header");
  assert.ok(html.includes(".adm-stat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"), "Expected 2-column mobile stat grid");
  assert.ok(html.includes(".adm-biz-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"), "Expected 2-column mobile business stat grid");
  assert.ok(html.includes(".adm-photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"), "Expected 2-column mobile photo grid");
  assert.ok(html.includes(".adm-video-grid{display:grid;grid-template-columns:minmax(0,1fr)"), "Expected 1-column mobile video stack");
  assert.ok(html.includes("max-height:90dvh"), "Expected scrollable dvh modal container");
  assert.ok(html.includes("padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))"), "Expected bottom clearance above fixed navigation bar");
  assert.ok(html.includes('(window.S.tab==="me"&&window.S.mt==="Admin")'), "Expected pull-to-refresh touchmove hook disabled on Admin views");

  // Execute adminAccountDetailView in VM with long emails/handles, posts, and business info
  const startIdx = html.indexOf("function adminAccountDetailView(){");
  const endIdx = html.indexOf("function adminAccountsView(){");
  assert.ok(startIdx > 0 && endIdx > startIdx);
  const fnSource = html.slice(startIdx, endIdx);

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sandbox = {
    PX: { e: esc },
    window: {
      _adminAccountDetail: {
        id: "u1",
        name: "VeryLongFirstAndLastNameThatShouldWrapCleanlyOn360pxScreens",
        handle: "super_long_username_for_mobile_layout_testing",
        email: "extremely.long.email.address.testing.wrapping@sub.procinity.example.com",
        bio: "Bio text with https://procinity.example.com/very/long/unbroken/url/path/for/wrapping",
        location: "Kampala, Central Region, Uganda",
        created_at: Date.now(),
        registered_method: "Google",
        auth_methods: ["Google", "Password"],
        status_label: "Active",
        is_suspended: false,
        is_restricted: false,
        is_admin: false,
        is_premium: true,
        activity: {
          total_posts: 3,
          photo_posts: 1,
          video_posts: 1,
          business_posts: 2,
          likes_received: 42,
          comments_received: 9,
          most_recent_activity: "Published a post",
          most_recent_activity_at: Date.now(),
          last_active_at: Date.now(),
        },
        businesses: [
          {
            id: "b1",
            name: "Kampala Wellness & Therapeutic Lounge",
            category: "Spa & Wellness",
            location: "Kololo",
            description: "Full body therapeutic massage sessions.",
            posts_count: 2,
            products_count: 1,
            photos_count: 2,
            videos_count: 1,
            images: ["/img/1.jpg"],
            products: [{ id: "pr1", name: "Deep Tissue 60m", category: "Massage", price: 120000, currency: "UGX", images: ["/img/p1.jpg"] }],
          },
        ],
        posts: [
          { id: "p1", media_type: "photo", image_url: "/img/1.jpg", caption: "Photo caption", likes_count: 5, comments_count: 1, created_at: Date.now(), business_name: "Kampala Wellness" },
          { id: "p2", media_type: "video", video_url: "/vid/1.mp4", thumbnail_url: "/img/v1.jpg", caption: "Video caption", likes_count: 8, comments_count: 2, created_at: Date.now(), business_name: "Kampala Wellness" },
          { id: "p3", media_type: "text", caption: "Business update text", likes_count: 2, comments_count: 0, created_at: Date.now(), business_name: "Kampala Wellness" },
        ],
      },
      _adminAccountPosts: [
        { id: "p1", media_type: "photo", image_url: "/img/1.jpg", caption: "Photo caption", likes_count: 5, comments_count: 1, created_at: Date.now(), business_name: "Kampala Wellness" },
        { id: "p2", media_type: "video", video_url: "/vid/1.mp4", thumbnail_url: "/img/v1.jpg", caption: "Video caption", likes_count: 8, comments_count: 2, created_at: Date.now(), business_name: "Kampala Wellness" },
        { id: "p3", media_type: "text", caption: "Business update text", likes_count: 2, comments_count: 0, created_at: Date.now(), business_name: "Kampala Wellness" },
      ],
      _adminAccountPostsTotal: 30,
      _adminAccountPostsHasMore: true,
      _adminAccountPostsFilter: "all",
    },
  };

  vm.createContext(sandbox);
  const rendered = vm.runInContext(fnSource + "; adminAccountDetailView();", sandbox);

  assert.ok(rendered.includes('id="adminAccountDetailPage" class="adm-acc-page"'));
  assert.ok(rendered.includes('class="adm-acc-topbar"'));
  assert.ok(rendered.includes('class="adm-stat-grid"'));
  assert.ok(rendered.includes('class="adm-biz-stats"'));
  assert.ok(rendered.includes('class="adm-photo-grid"'));
  assert.ok(rendered.includes('class="adm-video-grid"'));
  assert.ok(rendered.includes('class="adm-kv-row bd"'));
  assert.ok(rendered.includes('id="adminAccountPublishedPosts"'));
  assert.ok(rendered.includes('id="adminAccountBusinessSection"'));
  assert.ok(rendered.includes('id="adminAccountProfileActions"'));
  assert.ok(rendered.includes('id="adminAccountFollowBtn"'));
  assert.ok(rendered.includes('id="adminAccountMessageBtn"'));
  assert.ok(rendered.includes(">Follow<"));
  assert.ok(rendered.includes(">Message<"));
  assert.ok(rendered.includes("Load more posts"));
  assert.ok(!rendered.includes("height:100vh"), "Account details markup must never lock container height to 100vh");
});

test("Admin account detail exposes real follow status, updates follow relationship, and reuses existing direct conversations", async () => {
  const { sqlite, env } = createTestEnv();
  const admin = await createAdminUser(sqlite, env);

  const member = await apiCall(env, "POST", "auth/signup", {
    email: "follow-msg-target@example.com",
    password: "Password123!",
    name: "Grace Namono",
    handle: "gracenamono",
  });
  assert.equal(member.status, 200);
  const targetId = member.data.user.id;

  // Initial admin account detail shows is_following: false
  const initialDetail = await apiCall(env, "GET", `admin/accounts/${targetId}`, undefined, admin.cookie);
  assert.equal(initialDetail.status, 200);
  assert.equal(initialDetail.data.account.is_following, false);

  // Follow user via existing social/follow system
  const followRes = await apiCall(
    env,
    "POST",
    "social/follow",
    {
      target_key: "ep_usr_" + targetId,
      target_type: "user",
      target_id: targetId,
      follow: true,
    },
    admin.cookie
  );
  assert.equal(followRes.status, 200);
  assert.equal(followRes.data.ok, true);
  assert.equal(followRes.data.following, true);

  const afterFollowDetail = await apiCall(env, "GET", `admin/accounts/${targetId}`, undefined, admin.cookie);
  assert.equal(afterFollowDetail.status, 200);
  assert.equal(afterFollowDetail.data.account.is_following, true);

  // Unfollow user via existing social/follow system
  const unfollowRes = await apiCall(
    env,
    "POST",
    "social/follow",
    {
      target_key: "ep_usr_" + targetId,
      target_type: "user",
      target_id: targetId,
      follow: false,
    },
    admin.cookie
  );
  assert.equal(unfollowRes.status, 200);
  assert.equal(unfollowRes.data.ok, true);
  assert.equal(unfollowRes.data.following, false);

  const afterUnfollowDetail = await apiCall(env, "GET", `admin/accounts/${targetId}`, undefined, admin.cookie);
  assert.equal(afterUnfollowDetail.status, 200);
  assert.equal(afterUnfollowDetail.data.account.is_following, false);

  // Messaging via existing conversations API creates one thread and reuses it without duplicates
  const conv1 = await apiCall(env, "POST", "conversations", { recipient_id: targetId }, admin.cookie);
  assert.equal(conv1.status, 201);
  assert.equal(conv1.data.ok, true);
  assert.ok(conv1.data.conversation && conv1.data.conversation.id);

  const conv2 = await apiCall(env, "POST", "conversations", { recipient_id: targetId }, admin.cookie);
  assert.equal(conv2.status, 201);
  assert.equal(conv2.data.conversation.id, conv1.data.conversation.id);

  const convCount = sqlite.prepare("SELECT COUNT(*) AS c FROM conversations").get().c;
  assert.equal(convCount, 1, "Existing conversation must be reused without duplicates");
});

test("Admin account detail UI handlers toggle Follow state (with rollback) and open existing Messaging flow", async () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");

  const viewStart = html.indexOf("function adminAccountDetailView(){");
  const viewEnd = html.indexOf("function adminAccountsView(){");
  const followStart = html.indexOf("window.toggleAdminAccountFollow = function(ev){");
  const followEnd = html.indexOf("window.loadMoreAdminAccountPosts = function");
  assert.ok(viewStart > 0 && viewEnd > viewStart);
  assert.ok(followStart > 0 && followEnd > followStart);

  const fnSource = html.slice(viewStart, viewEnd) + "\n" + html.slice(followStart, followEnd);

  const calls = [];
  const openedConversations = [];
  const toasts = [];
  let followShouldFail = false;

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const sandbox = {
    PX: { e: esc, u: { id: "admin-self" } },
    S: { follow: {} },
    render() {},
    toast(msg) { toasts.push(msg); },
    _premRequest(method, pathArg, body) {
      calls.push({ method, pathArg, body: JSON.parse(JSON.stringify(body)) });
      if (followShouldFail) {
        return Promise.resolve({ ok: false, d: { ok: false, error: "Follow failed" } });
      }
      return Promise.resolve({ ok: true, d: { ok: true, following: !!body.follow } });
    },
    window: {
      PX: { e: esc, u: { id: "admin-self" } },
      _soc: { folLoaded: true },
      _adminAccountFollowPending: false,
      _adminAccountDetail: {
        id: "usr_target42",
        name: "Grace Namono",
        handle: "gracenamono",
        email: "grace@example.com",
        avatar: "/api/images/users/grace.jpg",
        is_following: false,
        status_label: "Active",
        activity: {},
        businesses: [],
        posts: [],
      },
      _adminAccountPosts: [],
      openConversation(uid, opts) {
        openedConversations.push({ uid, opts: JSON.parse(JSON.stringify(opts)) });
      },
    },
  };
  sandbox.window.PX = sandbox.PX;
  vm.createContext(sandbox);
  vm.runInContext(fnSource, sandbox);

  // Initial state: Follow
  const htmlInitial = vm.runInContext("adminAccountDetailView()", sandbox);
  assert.ok(htmlInitial.includes('id="adminAccountFollowBtn" class="pri" aria-pressed="false"'));
  assert.ok(htmlInitial.includes(">Follow<"));
  assert.ok(htmlInitial.includes('id="adminAccountMessageBtn" class="sec"'));

  // Toggle follow -> Following
  await sandbox.window.toggleAdminAccountFollow();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].pathArg, "social/follow");
  assert.deepEqual(calls[0].body, {
    target_key: "ep_usr_target42",
    target_type: "user",
    target_id: "target42",
    follow: true,
  });
  assert.equal(sandbox.window._adminAccountDetail.is_following, true);
  assert.equal(sandbox.S.follow.ep_usr_target42, true);
  assert.equal(sandbox.window._soc.folLoaded, false);

  const htmlFollowing = vm.runInContext("adminAccountDetailView()", sandbox);
  assert.ok(htmlFollowing.includes('id="adminAccountFollowBtn" class="sec" aria-pressed="true"'));
  assert.ok(htmlFollowing.includes(">Following<"));

  // Failed unfollow rolls back cleanly
  followShouldFail = true;
  await sandbox.window.toggleAdminAccountFollow();
  assert.equal(sandbox.window._adminAccountDetail.is_following, true);
  assert.equal(sandbox.S.follow.ep_usr_target42, true);
  assert.equal(toasts[toasts.length - 1], "Follow failed");

  // Message opens existing messaging flow with clean user ID and metadata
  sandbox.window.messageAdminAccount();
  assert.equal(openedConversations.length, 1);
  assert.deepEqual(openedConversations[0], {
    uid: "target42",
    opts: {
      name: "Grace Namono",
      handle: "gracenamono",
      avatar: "/api/images/users/grace.jpg",
      userId: "target42",
    },
  });

  // Self account hides Follow/Message buttons
  sandbox.window._adminAccountDetail.id = "admin-self";
  const htmlSelf = vm.runInContext("adminAccountDetailView()", sandbox);
  assert.ok(!htmlSelf.includes('id="adminAccountFollowBtn"'));
  assert.ok(!htmlSelf.includes('id="adminAccountMessageBtn"'));
  assert.ok(htmlSelf.includes("Signed in as this account"));
});

