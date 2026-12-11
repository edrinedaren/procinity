import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import worker from "../src/index.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

function createTestEnv(extra = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.join(ROOT, "schema.sql"), "utf-8"));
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
  return {
    sqlite,
    env: {
      DB,
      GOOGLE_CLIENT_ID: "test-google-client-id",
      ...extra,
    },
  };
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

test("Messaging API: Conversation Lifecycle & Duplicate Prevention", async () => {
  const { env } = createTestEnv();

  const userA = await apiCall(env, "POST", "auth/signup", {
    email: "alice@example.com",
    password: "Password123!",
    name: "Alice",
  });
  assert.equal(userA.status, 200);

  const userB = await apiCall(env, "POST", "auth/signup", {
    email: "bob@example.com",
    password: "Password123!",
    name: "Bob",
  });
  assert.equal(userB.status, 200);

  // Test 1: Alice creates a conversation with Bob
  const res1 = await apiCall(env, "POST", "conversations", {
    recipient_id: userB.data.user.id,
    initial_message: "Hello Bob!",
  }, userA.cookie);

  assert.equal(res1.status, 201, "Conversation created successfully");
  assert.equal(res1.data.ok, true);
  assert.ok(res1.data.conversation.id.startsWith("conv_"));
  assert.equal(res1.data.messages.length, 1);
  assert.equal(res1.data.messages[0].text, "Hello Bob!");
  assert.equal(res1.data.recipient.name, "Bob");

  // Test 2: Alice creates a conversation with Bob again - MUST return existing, NO DUPLICATE
  const res2 = await apiCall(env, "POST", "conversations", {
    recipient_id: userB.data.user.id,
  }, userA.cookie);
  assert.equal(res2.status, 201);
  assert.equal(res2.data.conversation.id, res1.data.conversation.id, "Must return existing conversation without creating duplicate");

  // Test 3: Bob sends a message in the existing conversation
  const res3 = await apiCall(env, "POST", "conversations/" + res1.data.conversation.id + "/messages", {
    text: "Hi Alice, nice to meet you!",
  }, userB.cookie);
  assert.equal(res3.status, 201);
  assert.equal(res3.data.ok, true);
  assert.equal(res3.data.message.text, "Hi Alice, nice to meet you!");

  // Test 4: Alice gets conversation details
  const res4 = await apiCall(env, "GET", "conversations/" + res1.data.conversation.id, undefined, userA.cookie);
  assert.equal(res4.status, 200);
  assert.equal(res4.data.messages.length, 2);
  assert.equal(res4.data.messages[1].text, "Hi Alice, nice to meet you!");

  // Test 5: Cannot message oneself
  const resSelf = await apiCall(env, "POST", "conversations", {
    recipient_id: userA.data.user.id,
  }, userA.cookie);
  assert.equal(resSelf.status, 400, "Self messaging must be blocked");

  // Test 6: Unknown recipient
  const resUnknown = await apiCall(env, "POST", "conversations", {
    recipient_id: "nonexistent",
  }, userA.cookie);
  assert.equal(resUnknown.status, 404, "Unknown recipient returns 404");

  // Test 7: List conversations
  const resList = await apiCall(env, "GET", "conversations", undefined, userA.cookie);
  assert.equal(resList.status, 200);
  assert.equal(resList.data.conversations.length, 1);
  assert.equal(resList.data.conversations[0].id, res1.data.conversation.id);
  assert.equal(resList.data.conversations[0].other_user.name, "Bob");
});

test("Client-side Contact Dispatcher & Helpers (via node:vm sandbox)", () => {
  const domModalCalls = [];
  const toastCalls = [];

  const sandbox = {
    document: {
      createElement: () => ({ style: {}, querySelector: () => null, querySelectorAll: () => [] }),
      body: { appendChild: () => {} },
    },
    location: { origin: "https://procinity.test", href: "https://procinity.test/" },
    toast: (msg) => { toastCalls.push(msg); },
    openModal: (content) => { domModalCalls.push(content); },
    closeModal: () => {},
    authRun: (_msg, fn) => { if (typeof fn === "function") fn(); return true; },
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    socSafeUrl: (url) => {
      if (!url || typeof url !== "string") return "";
      var u = url.trim();
      if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(u)) return u;
      return "";
    },
    socInitials: (name) => {
      var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return "P";
      return ((parts[0][0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] || "" : "")).toUpperCase();
    },
    window: {},
    URL,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    JSON,
    RegExp,
    encodeURIComponent,
    isFinite,
  };
  sandbox.window = sandbox;

  // Extract the contact dispatcher code chunk from index.html
  const startIdx = html.indexOf("function normalizePhoneNumber(");
  const endIdx = html.indexOf("function openBizContact(");
  assert.ok(startIdx > 0 && endIdx > startIdx, "Must find contact dispatcher functions");
  const codeSnippet = html.slice(startIdx, endIdx);
  vm.runInNewContext(codeSnippet, sandbox);

  // 1. normalizePhoneNumber tests
  const norm1 = sandbox.normalizePhoneNumber("+256 701 234 567");
  assert.ok(norm1, "Valid phone should parse");
  assert.equal(norm1.waDigits, "256701234567");
  assert.equal(norm1.smsNumber, "+256701234567");

  const norm2 = sandbox.normalizePhoneNumber("0044 7911 123456");
  assert.ok(norm2);
  assert.equal(norm2.waDigits, "447911123456");

  const normInvalid = sandbox.normalizePhoneNumber("123");
  assert.equal(normInvalid, null, "Short number (<7 digits) must be null");

  // 2. pxParseContactMethods for Procinity Member
  const procTarget = {
    id: "usr_12345",
    name: "Grace Namukasa",
    is_procinity_user: true,
  };
  const procMethods = sandbox.pxParseContactMethods(procTarget);
  assert.ok(procMethods.some(m => m.type === "procinity" && m.uid === "12345"), "Must detect Procinity member");

  // 3. pxParseContactMethods for Bluesky profile
  const bskyTarget = {
    name: "Simon Willison",
    handle: "simonwillison.net",
    profile_url: "https://bsky.app/profile/simonwillison.net",
    platform: "bluesky",
  };
  const bskyMethods = sandbox.pxParseContactMethods(bskyTarget);
  assert.equal(bskyMethods.length, 1);
  assert.equal(bskyMethods[0].type, "external");
  assert.equal(bskyMethods[0].platform, "bluesky");
  assert.equal(bskyMethods[0].url, "https://bsky.app/profile/simonwillison.net");

  // 4. pxParseContactMethods for WhatsApp (explicit)
  const waTarget = {
    name: "Kampala Supplies",
    whatsapp: "+256 772 123 456",
  };
  const waMethods = sandbox.pxParseContactMethods(waTarget);
  assert.ok(waMethods.some(m => m.type === "whatsapp" && m.url === "https://wa.me/256772123456"));

  // 5. pxParseContactMethods for Ordinary Phone
  const phoneTarget = {
    name: "Electrician John",
    phone: "+256 700 987 654",
  };
  const phoneMethods = sandbox.pxParseContactMethods(phoneTarget);
  assert.ok(phoneMethods.some(m => m.type === "sms" && m.url.startsWith("sms:")));
  assert.ok(!phoneMethods.some(m => m.type === "whatsapp"), "Ordinary phone without explicit WhatsApp must NOT be labeled WhatsApp");

  // 6. Business with multiple contact methods (including Procinity owner account)
  const bizTarget = {
    name: "Mega Store",
    user_id: "owner_99",
    is_procinity_user: true,
    phone: "+256 750 111 222",
    whatsapp: "+256 750 111 222",
    email: "contact@megastore.test",
  };
  const bizMethods = sandbox.pxParseContactMethods(bizTarget);
  assert.ok(bizMethods.length >= 3, "Multiple methods parsed for business");
  assert.ok(bizMethods.some(m => m.type === "procinity"));
  assert.ok(bizMethods.some(m => m.type === "whatsapp"));
  assert.ok(bizMethods.some(m => m.type === "sms"));
  assert.ok(bizMethods.some(m => m.type === "email"));

  // 7. Profile with no usable contact info
  const emptyTarget = {
    name: "Unknown Person",
  };
  const emptyMethods = sandbox.pxParseContactMethods(emptyTarget);
  assert.equal(emptyMethods.length, 0, "No methods for empty contact");

  // 8. pxHandleMessageAction with 0 methods shows clean modal notice
  domModalCalls.length = 0;
  sandbox.pxHandleMessageAction(emptyTarget, null);
  assert.equal(domModalCalls.length, 1);
  assert.ok(domModalCalls[0].includes("No contact details available"), "Modal notice must be shown when no contact info is available");
});

test("Frontend Code Verification: openConversation and openMessages exist and are wired", () => {
  assert.ok(html.includes("window.openConversation=function("), "openConversation must be defined on window");
  assert.ok(html.includes("window.openMessages=function("), "openMessages must be defined on window");
  assert.ok(html.includes("fetch(\"/api/conversations\""), "openMessages must fetch /api/conversations");
  assert.ok(html.includes("data-m-proc=\"1\""), "Personnel cards must maintain data-m-proc marker");
  assert.ok(html.includes("data-m-external=\"1\""), "Personnel cards must maintain data-m-external marker");
  assert.ok(html.includes("pxHandleMessageAction(target,b)"), "[data-m] click handler must route to pxHandleMessageAction");
  assert.ok(html.includes("id=\"bpPubMsg\""), "Registered business page must have Message button");
  assert.ok(html.includes("pxHandleMessageAction(b, this)"), "Registered business Message button must route to pxHandleMessageAction");
});
