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
        try { sqlite.exec("ROLLBACK"); } catch {}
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

test("public/index.html inline scripts parse without SyntaxError", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    new vm.Script(match[1], { filename: `public/index.html#script-${count}` });
  }
  assert.ok(count > 0, "Expected at least one inline <script> tag in public/index.html");
});

test("GET /api/businesses/:id/analytics-overview enforces auth, ownership, and Premium gating", async () => {
  const { sqlite, env } = createTestEnv();

  const owner = await apiCall(env, "POST", "auth/signup", {
    email: "owner-ov@example.com",
    password: "Password123!",
    name: "Owner",
  });
  const other = await apiCall(env, "POST", "auth/signup", {
    email: "other-ov@example.com",
    password: "Password123!",
    name: "Other",
  });

  const bizRes = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Mint Roasters", category: "Restaurants", location: "Kampala", description: "Coffee", phone: "+256700111222" },
    owner.cookie
  );
  assert.equal(bizRes.status, 201);
  const bizId = bizRes.data.business.id;

  // 401 unauthenticated
  const unauth = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=30`);
  assert.equal(unauth.status, 401);

  // 403 non-owner (even if Premium)
  sqlite.prepare("UPDATE users SET is_premium=1 WHERE id=?").run(other.data.user.id);
  const nonOwner = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=30`, undefined, other.cookie);
  assert.equal(nonOwner.status, 403);

  // 403 free owner -> premium_required
  const freeOwner = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=30`, undefined, owner.cookie);
  assert.equal(freeOwner.status, 403);
  assert.equal(freeOwner.data.premium_required, true);

  // 404 nonexistent business
  sqlite.prepare("UPDATE users SET is_premium=1 WHERE id=?").run(owner.data.user.id);
  const missing = await apiCall(env, "GET", "businesses/does-not-exist/analytics-overview", undefined, owner.cookie);
  assert.equal(missing.status, 404);
});

test("GET /api/businesses/:id/analytics-overview aggregates every tracked source accurately without double-counting or currency mixing", async () => {
  const { sqlite, env } = createTestEnv();
  const now = Date.now();
  const day = 86400 * 1000;

  const owner = await apiCall(env, "POST", "auth/signup", {
    email: "prem-owner@example.com",
    password: "Password123!",
    name: "Prem Owner",
  });
  const cust1 = await apiCall(env, "POST", "auth/signup", {
    email: "cust1@example.com",
    password: "Password123!",
    name: "Customer One",
  });
  const cust2 = await apiCall(env, "POST", "auth/signup", {
    email: "cust2@example.com",
    password: "Password123!",
    name: "Customer Two",
  });
  sqlite.prepare("UPDATE users SET is_premium=1 WHERE id=?").run(owner.data.user.id);

  const bizRes = await apiCall(
    env,
    "POST",
    "businesses",
    { name: "Procinity Studio", category: "Services", location: "Kampala", description: "Design", phone: "+256700222333" },
    owner.cookie
  );
  assert.equal(bizRes.status, 201);
  const bizId = bizRes.data.business.id;

  // Ensure analytics tables exist by triggering initial call
  const initialRes = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=all`, undefined, owner.cookie);
  assert.equal(initialRes.status, 200);
  assert.equal(initialRes.data.visibility.profile_visits, 0);
  assert.equal(initialRes.data.visibility.comparisons, null);

  // Seed business_analytics_events: 2 recent profile_visits from same viewer_key + 1 from another, 1 prior-period visit (10d ago)
  const insEv = sqlite.prepare(
    "INSERT INTO business_analytics_events (id, business_id, event_type, source, viewer_key, video_id, created_at) VALUES (?,?,?,?,?,?,?)"
  );
  insEv.run("ev-1", bizId, "profile_visit", "discover", "u:c1", "", now - 1 * day);
  insEv.run("ev-2", bizId, "profile_visit", "discover", "u:c1", "", now - 1 * day);
  insEv.run("ev-3", bizId, "profile_visit", "video", "u:c2", "vid-1", now - 2 * day);
  insEv.run("ev-4", bizId, "whatsapp_click", "profile", "u:c1", "", now - 1 * day);
  insEv.run("ev-5", bizId, "phone_click", "search", "u:c2", "", now - 2 * day);
  insEv.run("ev-6", bizId, "website_click", "shopping", "u:c2", "", now - 2 * day);
  insEv.run("ev-7", bizId, "procinity_message", "profile", "u:c1", "", now - 1 * day);
  insEv.run("ev-8", bizId, "inquiry", "profile", "u:c1", "", now - 1 * day);
  // Prior period event (10 days ago -> in 30d window AND in previous 7d window [now-14d, now-7d))
  insEv.run("ev-prev", bizId, "profile_visit", "search", "u:prev", "", now - 10 * day);

  // Seed user_follows & saved_items
  sqlite.prepare("INSERT INTO user_follows (id, user_id, target_type, target_id, target_key, created_at) VALUES (?,?,?,?,?,?)")
    .run("fol-1", cust1.data.user.id, "business", bizId, "biz_" + bizId, now - 2 * day);
  sqlite.prepare("INSERT INTO saved_items (id, user_id, item_type, item_id, item_key, data_json, created_at) VALUES (?,?,?,?,?,?,?)")
    .run("sav-1", cust2.data.user.id, "business", bizId, "biz_" + bizId, "{}", now - 2 * day);

  // Seed discover_videos & discover_video_analytics (ensuring video_profile_visits stays distinct from visibility.profile_visits)
  sqlite.prepare(
    "INSERT INTO discover_videos (id, source_provider, source_url, caption, category, location, thumbnail_url, video_url, mime_type, duration_sec, author, status, procinity_business_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).run("vid-1", "procinity", "https://example.com/v1", "Studio Tour", "Services", "Kampala", "", "/assets/v1.mp4", "video/mp4", 30, "Prem Owner", "active", bizId, now - 3 * day, now - 3 * day);
  sqlite.prepare(
    "INSERT INTO discover_videos (id, source_provider, source_url, caption, category, location, thumbnail_url, video_url, mime_type, duration_sec, author, status, procinity_business_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).run("vid-2", "procinity", "https://example.com/v2", "Paused Clip", "Services", "Kampala", "", "/assets/v2.mp4", "video/mp4", 15, "Prem Owner", "paused", bizId, now - 4 * day, now - 4 * day);
  sqlite.prepare(
    "INSERT INTO discover_video_analytics (video_id, business_id, viewer_key, qualified_view, watch_duration_sec, liked, commented, profile_visit, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)"
  ).run("vid-1", bizId, "u:c1", 1, 24.5, 1, 1, 1, now - 2 * day, now - 2 * day);
  sqlite.prepare(
    "INSERT INTO discover_video_analytics (video_id, business_id, viewer_key, qualified_view, watch_duration_sec, liked, commented, profile_visit, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)"
  ).run("vid-1", bizId, "u:c2", 1, 15.5, 0, 0, 0, now - 2 * day, now - 2 * day);

  // Seed business_posts
  sqlite.prepare("INSERT INTO business_posts (id, business_id, user_id, content, image, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .run("post-1", bizId, owner.data.user.id, "We are open!", "", now - 2 * day, now - 2 * day);

  // Seed products (2 published, 1 draft)
  const insProd = sqlite.prepare("INSERT INTO products (id, business_id, user_id, name, description, price, currency, category, condition, images, published, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)");
  insProd.run("prod-1", bizId, owner.data.user.id, "Logo Pack", "Brand", 50, "USD", "Other", "New", "[]", 1, now - 2 * day, now - 2 * day);
  insProd.run("prod-2", bizId, owner.data.user.id, "Print Set", "Cards", 100000, "UGX", "Other", "New", "[]", 1, now - 40 * day, now - 40 * day);
  insProd.run("prod-3", bizId, owner.data.user.id, "Draft Kit", "WIP", 25, "USD", "Other", "New", "[]", 0, now - 1 * day, now - 1 * day);

  // Seed conversations & direct_messages: 1 business conversation + 1 unrelated personal conversation
  sqlite.prepare("INSERT INTO conversations (id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("conv-biz", cust1.data.user.id, owner.data.user.id, bizId, "Hello!", now - 1 * day, now - 2 * day, now - 1 * day);
  sqlite.prepare("INSERT INTO conversations (id, user1_id, user2_id, business_id, last_message_text, last_message_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)")
    .run("conv-other", cust2.data.user.id, owner.data.user.id, "other-biz-id", "Wrong biz", now - 1 * day, now - 2 * day, now - 1 * day);
  const insDm = sqlite.prepare("INSERT INTO direct_messages (id, conversation_id, sender_id, recipient_id, text, read_at, created_at) VALUES (?,?,?,?,?,?,?)");
  insDm.run("dm-1", "conv-biz", cust1.data.user.id, owner.data.user.id, "Hi there", null, now - 1 * day);
  insDm.run("dm-2", "conv-biz", owner.data.user.id, cust1.data.user.id, "Hello!", now - 1 * day, now - 1 * day);
  // Unrelated DM to owner should NOT be counted for bizId
  insDm.run("dm-3", "conv-other", cust2.data.user.id, owner.data.user.id, "Wrong biz", null, now - 1 * day);

  // Seed business_leads
  const insLead = sqlite.prepare("INSERT INTO business_leads (id, business_id, customer_name, customer_phone, customer_email, inquiry_text, source, status, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
  insLead.run("lead-1", bizId, "Alice", "+256700000001", "", "Quote?", "video", "Converted", "Paid deposit", now - 2 * day, now - 1 * day);
  insLead.run("lead-2", bizId, "Bob", "+256700000002", "", "Hours?", "discover", "New", "", now - 1 * day, now - 1 * day);

  // Seed business_transactions across bookings & products, paid vs pending vs refunded, USD vs UGX
  const insTx = sqlite.prepare(
    "INSERT INTO business_transactions (id, reference, business_id, product_id, buyer_user_id, buyer_name, delivery_mode, item_title, item_type, quantity, unit_amount, total_amount, currency, payment_method, payment_status, order_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  );
  // Confirmed paid product order in USD (qty 2 * 50 = 100 USD)
  insTx.run("tx-1", "REF-1", bizId, "prod-1", cust1.data.user.id, "C1", "Delivery", "Logo Pack", "product", 2, 50, 100, "USD", "card", "paid", "completed", now - 1 * day, now - 1 * day);
  // Confirmed paid booking in UGX
  insTx.run("tx-2", "REF-2", bizId, "svc-1", cust2.data.user.id, "C2", "Pickup", "Consult", "booking", 1, 80000, 80000, "UGX", "mobile_money", "paid", "processing", now - 2 * day, now - 2 * day);
  // Pending payment product order (must NOT count toward confirmed revenue!)
  insTx.run("tx-3", "REF-3", bizId, "prod-1", cust1.data.user.id, "C1", "Delivery", "Logo Pack", "product", 1, 50, 50, "USD", "cash_on_delivery", "pending", "pending", now - 1 * day, now - 1 * day);
  // Refunded product order (must count in refunded, NOT confirmed revenue)
  insTx.run("tx-4", "REF-4", bizId, "prod-1", cust2.data.user.id, "C2", "Delivery", "Logo Pack", "product", 1, 25, 25, "USD", "card", "refunded", "refunded", now - 2 * day, now - 2 * day);

  // Seed business_reviews & review_reports
  sqlite.prepare(
    "INSERT INTO business_reviews (id, business_id, user_id, rating, title, comment, order_id, verified_purchase, owner_reply, owner_reply_at, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).run("rev-1", bizId, cust1.data.user.id, 5, "Top", "Great!", "tx-1", 1, "Thank you!", now - 1 * day, "active", now - 1 * day, now - 1 * day);
  sqlite.prepare(
    "INSERT INTO business_reviews (id, business_id, user_id, rating, title, comment, order_id, verified_purchase, owner_reply, owner_reply_at, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).run("rev-2", bizId, cust2.data.user.id, 3, "Fair", "Okay", "", 0, "", null, "active", now - 2 * day, now - 2 * day);
  sqlite.prepare("INSERT INTO business_review_reports (id, review_id, business_id, reporter_user_id, reason, status, created_at) VALUES (?,?,?,?,?,?,?)")
    .run("rep-1", "rev-2", bizId, owner.data.user.id, "spam", "open", now - 1 * day);

  // Check 7-day window
  const res7 = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=7`, undefined, owner.cookie);
  assert.equal(res7.status, 200);
  const d7 = res7.data;
  assert.equal(d7.timeframe, "7");
  // Profile visits: 3 recent (2 discover + 1 video). ev-prev (10d ago) excluded from 7d count, included in prior comparison!
  assert.equal(d7.visibility.profile_visits, 3);
  assert.equal(d7.visibility.unique_profile_visitors, 2);
  assert.equal(d7.visibility.followers_total, 1);
  assert.equal(d7.visibility.followers_new, 1);
  assert.equal(d7.visibility.saves_total, 1);
  assert.equal(d7.visibility.saves_new, 1);
  assert.deepEqual(d7.visibility.comparisons.profile_visits, { previous: 1, delta: 2, pct: 200 });
  // No prior follows or leads existed -> comparisons for those stay null (never fabricated!)
  assert.equal(d7.visibility.comparisons.followers_new, null);
  assert.equal(d7.contact_leads.comparisons.leads_total, null);

  // Content & videos: video_profile_visits=1 stays separate from visibility.profile_visits=3
  assert.equal(d7.content_videos.videos_total, 2);
  assert.equal(d7.content_videos.videos_active, 1);
  assert.equal(d7.content_videos.videos_paused, 1);
  assert.equal(d7.content_videos.qualified_video_views, 2);
  assert.equal(d7.content_videos.unique_video_viewers, 2);
  assert.equal(d7.content_videos.total_watch_sec, 40);
  assert.equal(d7.content_videos.avg_watch_sec, 20);
  assert.equal(d7.content_videos.video_likes, 1);
  assert.equal(d7.content_videos.video_comments, 1);
  assert.equal(d7.content_videos.video_engagement_actions, 2);
  assert.equal(d7.content_videos.video_profile_visits, 1);
  assert.equal(d7.content_videos.posts_total, 1);
  assert.equal(d7.content_videos.posts_new, 1);
  assert.equal(d7.content_videos.videos.length, 2);

  // Products
  assert.equal(d7.products_shopping.products_total, 3);
  assert.equal(d7.products_shopping.products_published, 2);
  assert.equal(d7.products_shopping.products_draft, 1);
  assert.equal(d7.products_shopping.products_new, 2); // prod-2 is 40d old
  assert.equal(d7.products_shopping.product_orders_total, 3); // tx-1, tx-3, tx-4
  assert.equal(d7.products_shopping.product_orders_paid_or_completed, 1); // tx-1
  assert.equal(d7.products_shopping.product_units_sold_confirmed, 2);
  assert.deepEqual(d7.products_shopping.product_revenue_by_currency, [{ currency: "USD", amount: 100, count: 1, units: 2 }]);

  // Contact, Messaging & Leads
  assert.equal(d7.contact_leads.total_contact_clicks, 4); // whatsapp + phone + website + procinity_message
  assert.equal(d7.contact_leads.unique_contactors, 2);
  assert.equal(d7.contact_leads.inquiry_events_count, 1);
  assert.equal(d7.contact_leads.conversations_total, 1);
  assert.equal(d7.contact_leads.customer_messages_received, 1);
  assert.equal(d7.contact_leads.owner_replies_sent, 1);
  assert.equal(d7.contact_leads.unread_customer_messages, 1);
  assert.equal(d7.contact_leads.leads_total, 2);
  assert.equal(d7.contact_leads.leads_converted, 1);
  assert.equal(d7.contact_leads.lead_conversion_rate, 50);

  // Transactions & Bookings: strict currency separation, paid vs pending vs refunded
  assert.equal(d7.transactions_bookings.bookings_total, 1);
  assert.equal(d7.transactions_bookings.verified_bookings, 1);
  assert.equal(d7.transactions_bookings.product_purchases_verified, 1);
  assert.equal(d7.transactions_bookings.orders_total, 4);
  assert.equal(d7.transactions_bookings.orders_paid, 2);
  assert.equal(d7.transactions_bookings.orders_pending_payment, 1);
  assert.equal(d7.transactions_bookings.orders_refunded, 1);
  assert.equal(d7.transactions_bookings.confirmed_revenue_by_currency.length, 2);
  assert.deepEqual(d7.transactions_bookings.pending_value_by_currency, [{ currency: "USD", amount: 50, count: 1, units: 1 }]);
  assert.deepEqual(d7.transactions_bookings.refunded_value_by_currency, [{ currency: "USD", amount: 25, count: 1, units: 1 }]);

  // Reviews
  assert.equal(d7.reviews_reputation.reviews_in_period, 2);
  assert.equal(d7.reviews_reputation.average_rating_period, 4);
  assert.equal(d7.reviews_reputation.verified_purchase_reviews, 1);
  assert.equal(d7.reviews_reputation.replied_reviews, 1);
  assert.equal(d7.reviews_reputation.unreplied_reviews, 1);
  assert.equal(d7.reviews_reputation.owner_reply_rate, 50);
  assert.equal(d7.reviews_reputation.review_reports_submitted, 1);

  // Not tracked explicitly returned
  assert.ok(Array.isArray(d7.not_tracked) && d7.not_tracked.length >= 4);

  // Check 30d window includes ev-prev (10d ago) -> 4 profile visits, 3 unique visitors
  const res30 = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=30`, undefined, owner.cookie);
  assert.equal(res30.status, 200);
  assert.equal(res30.data.visibility.profile_visits, 4);
  assert.equal(res30.data.visibility.unique_profile_visitors, 3);

  // Check all-time window includes prod-2 (40d ago) -> 3 new products, and null comparisons
  const resAll = await apiCall(env, "GET", `businesses/${bizId}/analytics-overview?days=all`, undefined, owner.cookie);
  assert.equal(resAll.status, 200);
  assert.equal(resAll.data.products_shopping.products_new, 3);
  assert.equal(resAll.data.visibility.comparisons, null);
});

test("public/index.html Overview renders metrics in 2-column grid in exact order with Search Appearances and Direct Searches and no Overview header row", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf-8");

  // Verify the 2-column grid layout exists in bovGrid with 16px gap
  assert.ok(
    html.includes('id="bovGrid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;width:100%;box-sizing:border-box;margin-bottom:16px"'),
    "Expected bovGrid with 2-column grid layout and 16px gap"
  );

  // Extract the metrics array defined in loadBizOverviewInto
  const overviewMetricsMatch = html.match(/var\s+metrics\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(overviewMetricsMatch, "Expected metrics array in loadBizOverviewInto");

  const labelMatches = [...overviewMetricsMatch[1].matchAll(/label:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    labelMatches,
    ["Visitors", "Views", "Followers", "Contact Clicks", "Avg. Watch Time", "Conversion Rate", "Search Appearances", "Direct Searches"],
    "Overview must display these 8 metrics in this exact order"
  );

  // Verify the row containing "Overview" title was removed from loadBizOverviewInto
  const loadBizOverviewFn = html.match(/window\.loadBizOverviewInto\s*=\s*function[\s\S]*?^  \};/m);
  assert.ok(loadBizOverviewFn, "Expected loadBizOverviewInto function");
  assert.ok(
    !loadBizOverviewFn[0].includes('<div class="name" style="font-size:17px">Overview</div>'),
    "Expected the entire row containing overview to be removed"
  );
  assert.ok(
    !loadBizOverviewFn[0].includes('>Overview</div>'),
    "Expected Overview title row to be removed from loadBizOverviewInto"
  );

  // Verify padlock icon on analytics button is removed
  assert.ok(
    html.includes('{ id: "analytics", label: "Analytics", lock: false }'),
    "Expected Analytics button lock to be false (no padlock icon)"
  );

  // Verify anaSubNav row is removed
  assert.ok(
    html.includes('var anaSubNav = "";'),
    "Expected anaSubNav row containing tab buttons to be removed"
  );

  // Verify Upgrade to Premium button is inline with Procinity Premium
  assert.ok(
    html.includes("renderLockedPremiumCard") &&
    html.includes("Upgrade to Premium</button>") &&
    html.includes('border-radius:99px;cursor:pointer">Upgrade to Premium</button>'),
    "Expected Upgrade to Premium button inline on right corner of Procinity Premium"
  );

  // Verify no other sections or accordion groups are rendered on Overview
  assert.ok(!html.includes('id="bovAllSections"'), "Expected bovAllSections to be removed from Overview");
  assert.ok(!html.includes('ovSection("visibility"'), "Expected ovSection visibility to be removed from Overview");
});

