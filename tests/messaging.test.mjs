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
  assert.ok(html.includes("window.openCompose=function("), "openCompose must be defined on window");
  assert.ok(html.includes("window.pxOpenShoppingMessage=function("), "pxOpenShoppingMessage must be defined on window");
  assert.ok(html.includes("fetch(\"/api/conversations\""), "openMessages must fetch /api/conversations");
  assert.ok(html.includes("/api/users/lookup"), "openMessages compose must query /api/users/lookup");
  assert.ok(html.includes("data-m-proc=\"1\""), "Personnel cards must maintain data-m-proc marker");
  assert.ok(html.includes("data-m-external=\"1\""), "Personnel cards must maintain data-m-external marker");
  assert.ok(html.includes("pxHandleMessageAction(target,b)"), "[data-m] click handler must route to pxHandleMessageAction");
  assert.ok(html.includes("id=\"bpPubMsg\""), "Registered business page must have Message button");
  assert.ok(html.includes("pxHandleMessageAction(b, this)"), "Contact Business action must remain wired");
  assert.ok(html.includes("pxOpenShoppingMessage(b)"), "Registered business Message button must route to pxOpenShoppingMessage");
  assert.ok(html.includes("pxOpenShoppingMessage(target)"), "Product Message buttons must route to pxOpenShoppingMessage");
});

test("Messaging API: User Lookup, @handle Resolution, Privacy/Block Guards, and Product Owner Exposure", async () => {
  const { env } = createTestEnv();

  const alice = await apiCall(env, "POST", "auth/signup", {
    email: "alice2@example.com",
    password: "Password123!",
    name: "Alice Two",
  });
  const bob = await apiCall(env, "POST", "auth/signup", {
    email: "bob2@example.com",
    password: "Password123!",
    name: "Bob Seller",
  });
  const charlie = await apiCall(env, "POST", "auth/signup", {
    email: "charlie2@example.com",
    password: "Password123!",
    name: "Charlie Private",
  });
  assert.equal(alice.status, 200);
  assert.equal(bob.status, 200);
  assert.equal(charlie.status, 200);

  // Set distinct handles
  await apiCall(env, "PATCH", "me", { handle: "bobseller" }, bob.cookie);
  await apiCall(env, "PATCH", "me", { handle: "charliepriv" }, charlie.cookie);

  // 1. Unauthenticated lookup rejected
  const unauthLookup = await apiCall(env, "GET", "users/lookup?q=bob");
  assert.equal(unauthLookup.status, 401);

  // 2. Lookup finds Bob by handle/name and does NOT leak private fields (email, phone, pw_hash, state)
  const lookupBob = await apiCall(env, "GET", "users/lookup?q=@bobseller", undefined, alice.cookie);
  assert.equal(lookupBob.status, 200);
  assert.equal(lookupBob.data.ok, true);
  assert.equal(lookupBob.data.users.length, 1);
  assert.equal(lookupBob.data.users[0].id, bob.data.user.id);
  assert.equal(lookupBob.data.users[0].handle, "bobseller");
  assert.equal(lookupBob.data.users[0].email, undefined);
  assert.equal(lookupBob.data.users[0].phone, undefined);
  assert.equal(lookupBob.data.users[0].state, undefined);

  // 3. Create conversation by @handle & deduplicate with user ID
  const byHandle = await apiCall(env, "POST", "conversations", { recipient_id: "@bobseller" }, alice.cookie);
  assert.equal(byHandle.status, 201);
  assert.equal(byHandle.data.recipient.id, bob.data.user.id);
  assert.equal(byHandle.data.recipient.email, undefined);

  const byId = await apiCall(env, "POST", "conversations", { recipient_id: bob.data.user.id }, alice.cookie);
  assert.equal(byId.status, 201);
  assert.equal(byId.data.conversation.id, byHandle.data.conversation.id, "Handle and ID lookups must resolve to the same conversation");

  // 4. Privacy: Charlie sets priv.msg = 2 (No one) -> lookup hides Charlie and POST /api/conversations returns 403
  await apiCall(env, "PUT", "state", { state: { priv: { vis: 0, msg: 2 } } }, charlie.cookie);
  const lookupPrivate = await apiCall(env, "GET", "users/lookup?q=charlie", undefined, alice.cookie);
  assert.equal(lookupPrivate.status, 200);
  assert.equal(lookupPrivate.data.users.length, 0, "Users with priv.msg=2 must be excluded from suggestions");

  const msgPrivate = await apiCall(env, "POST", "conversations", { recipient_id: "@charliepriv" }, alice.cookie);
  assert.equal(msgPrivate.status, 403, "Messaging user with priv.msg=2 must be blocked");

  // 5. Privacy: Charlie sets priv.msg = 1 (Followers) -> 403 until Alice follows Charlie
  await apiCall(env, "PUT", "state", { state: { priv: { vis: 0, msg: 1 } } }, charlie.cookie);
  const msgFollowersOnly = await apiCall(env, "POST", "conversations", { recipient_id: charlie.data.user.id }, alice.cookie);
  assert.equal(msgFollowersOnly.status, 403, "Followers-only user rejects non-follower");

  await apiCall(env, "POST", "social/follow", {
    target_key: "ep_usr_" + charlie.data.user.id,
    target_type: "person",
    target_id: charlie.data.user.id,
    follow: true,
  }, alice.cookie);
  const msgFollowerAllowed = await apiCall(env, "POST", "conversations", { recipient_id: charlie.data.user.id }, alice.cookie);
  assert.equal(msgFollowerAllowed.status, 201, "Follower can start conversation");

  // 6. Blocking prevents creating/sending messages
  await apiCall(env, "POST", "blocks", {
    entity_type: "user",
    entity_id: alice.data.user.id,
    name: "Alice Two",
  }, charlie.cookie);
  const sendBlocked = await apiCall(env, "POST", "conversations/" + msgFollowerAllowed.data.conversation.id + "/messages", {
    text: "Should be blocked",
  }, alice.cookie);
  assert.equal(sendBlocked.status, 403, "Blocked user cannot send message");

  // 7. Business with NO phone/email + product exposes owner user_id, owner_name, owner_handle
  await env.DB.prepare(
    "INSERT INTO businesses(id, user_id, name, category, location, phone, email, description, images, created_at, updated_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind("biz_mint_1", bob.data.user.id, "Mint Goods Co", "Shops", "Kampala", "", "", "No phone needed.", "[]", Date.now(), Date.now()).run();

  const bizGet = await apiCall(env, "GET", "businesses/biz_mint_1");
  assert.equal(bizGet.status, 200);
  assert.equal(bizGet.data.business.user_id, bob.data.user.id);
  assert.equal(bizGet.data.business.phone, "");
  assert.equal(bizGet.data.business.email, "");

  // Direct D1 product insert to verify publicProduct & GET /api/products/:id return owner_name & owner_handle
  await env.DB.prepare(
    "INSERT INTO products(id, business_id, user_id, name, description, price, currency, category, condition, images, published, created_at, updated_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind("prod_mint_1", "biz_mint_1", bob.data.user.id, "Mint Bag", "Handmade", 45, "USD", "Apparel", "New", "[]", 1, Date.now(), Date.now()).run();

  const prodGet = await apiCall(env, "GET", "products/prod_mint_1");
  assert.equal(prodGet.status, 200);
  assert.equal(prodGet.data.product.user_id, bob.data.user.id);
  assert.equal(prodGet.data.product.owner_handle, "bobseller");
});

test("Messaging UI & Navigation (node:vm): Compose in Messages, Shopping Message Routing, Missing Owner Notice, Back Navigation & Mobile Layout", async () => {
  function createMockDom() {
    class MockEl {
      constructor(tag, doc) {
        this.tagName = String(tag || "div").toUpperCase();
        this.nodeType = 1;
        this._doc = doc;
        this.id = "";
        this.className = "";
        this.classList = {
          add: (...c) => {
            const cur = new Set(this.className.split(/\s+/).filter(Boolean));
            c.forEach((x) => cur.add(x));
            this.className = Array.from(cur).join(" ");
          },
          remove: (...c) => {
            const rm = new Set(c);
            this.className = this.className.split(/\s+/).filter((x) => x && !rm.has(x)).join(" ");
          },
          contains: (c) => this.className.split(/\s+/).filter(Boolean).includes(c),
        };
        this.children = [];
        this.parentNode = null;
        this.dataset = {};
        this._attrs = {};
        this._styleText = "";
        this.style = { cssText: "" };
        this._innerHTML = "";
        this._text = "";
        this.value = "";
        this.disabled = false;
        this.scrollTop = 0;
        this.scrollHeight = 100;
        this.clientHeight = 100;
        this.onclick = null;
        this.oninput = null;
        this.onkeydown = null;
        this.onsubmit = null;
        this._listeners = {};
      }
      get textContent() {
        if (!this.children.length) return this._text;
        return this._text + this.children.map((c) => c.textContent).join("");
      }
      set textContent(v) {
        this._text = String(v ?? "");
      }
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === this._doc.body) return true;
          cur = cur.parentNode;
        }
        return false;
      }
      contains(el) {
        let cur = el;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentNode;
        }
        return false;
      }
      setAttribute(k, v) {
        this._attrs[k] = String(v);
        if (k === "id") this.id = String(v);
        if (k.startsWith("data-")) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          this.dataset[camel] = String(v);
        }
      }
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; }
      addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
      dispatchEvent(evObj) {
        const list = this._listeners[evObj.type] || [];
        for (const fn of list) fn(evObj);
      }
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.children.push(child);
        this._doc._onDomMutate(this);
        return child;
      }
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i > -1) {
          this.children.splice(i, 1);
          child.parentNode = null;
          this._doc._onDomMutate(this);
        }
      }
      remove() {
        if (this.parentNode) this.parentNode.removeChild(this);
      }
      focus() {}
      getBoundingClientRect() { return { top: 0, bottom: 40, left: 0, right: 320, width: 320, height: 40 }; }
      set innerHTML(str) {
        this._innerHTML = String(str || "");
        this.children = [];
        parseHtmlInto(this._innerHTML, this, this._doc);
      }
      get innerHTML() { return this._innerHTML; }
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
      querySelectorAll(sel) {
        const out = [];
        const match = (el) => {
          if (sel.startsWith("#")) return el.id === sel.slice(1);
          const mAttr = sel.match(/^\[([a-z0-9_-]+)(?:="([^"]*)")?\]$/i);
          if (mAttr) {
            const val = el.getAttribute(mAttr[1]);
            return mAttr[2] !== undefined ? val === mAttr[2] : val !== null;
          }
          return el.tagName === sel.toUpperCase();
        };
        const walk = (node) => {
          for (const ch of node.children) {
            if (match(ch)) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      }
    }

    function decodeEntities(s) {
      return String(s || "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    }

    function parseHtmlInto(raw, parent, doc) {
      // Lightweight HTML tree parser sufficient for element structure, IDs, data-* attrs, style, value, placeholder, text
      const tagRe = /<\/?([a-z0-9-]+)([^>]*)>/gi;
      const stack = [parent];
      let lastIdx = 0;
      let m;
      const voidTags = new Set(["input", "img", "br", "hr", "path", "circle", "rect", "polygon", "line", "polyline"]);
      while ((m = tagRe.exec(raw))) {
        const txt = raw.slice(lastIdx, m.index);
        if (txt && stack.length) stack[stack.length - 1].textContent += decodeEntities(txt);
        lastIdx = tagRe.lastIndex;
        const isClose = m[0][1] === "/";
        const tag = m[1].toLowerCase();
        const attrsStr = m[2] || "";
        const selfClose = attrsStr.trim().endsWith("/") || voidTags.has(tag);
        if (isClose) {
          for (let i = stack.length - 1; i >= 1; i--) {
            if (stack[i].tagName.toLowerCase() === tag) { stack.length = i; break; }
          }
          continue;
        }
        const el = new MockEl(tag, doc);
        const attrRe = /([a-z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gi;
        let am;
        while ((am = attrRe.exec(attrsStr))) {
          const k = am[1];
          const v = decodeEntities(am[2] ?? am[3] ?? am[4] ?? "");
          if (k === "id") el.id = v;
          else if (k === "class") el.className = v;
          else if (k === "style") el.style.cssText = v;
          else if (k === "value") el.value = v;
          else el.setAttribute(k, v);
        }
        const curParent = stack[stack.length - 1];
        el.parentNode = curParent;
        curParent.children.push(el);
        if (!selfClose) stack.push(el);
      }
      const tail = raw.slice(lastIdx);
      if (tail && stack.length) stack[stack.length - 1].textContent += decodeEntities(tail);
    }

    const observers = [];
    const doc = {
      body: null,
      _observers: observers,
      _onDomMutate: (target) => {
        for (const obs of observers) {
          if (obs.target === target && obs.opts && obs.opts.childList) obs.cb([{ target }]);
        }
      },
      createElement: (tag) => new MockEl(tag, doc),
      getElementById: (id) => doc.body.querySelector("#" + id),
      querySelector: (sel) => doc.body.querySelector(sel),
      querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    };
    doc.body = new MockEl("body", doc);
    const modal = new MockEl("div", doc);
    modal.id = "modal";
    const sheet = new MockEl("div", doc);
    sheet.id = "sheet";
    modal.appendChild(sheet);
    doc.body.appendChild(modal);
    return { doc, observers };
  }

  const { doc, observers } = createMockDom();
  const winListeners = {};
  const histEntries = [{ _pxDepth: 0 }];
  let histIdx = 0;
  const fetchCalls = [];
  const toastCalls = [];
  let signedIn = true;
  let pendingAuthCb = null;

  const sandbox = {
    document: doc,
    window: null,
    $: (id) => doc.getElementById(id),
    S: { tab: "me", mt: "", from: "", likes: {}, cart: [], follow: {}, blocked: {} },
    render: () => {},
    history: {
      get state() { return histEntries[histIdx]; },
      replaceState: (st) => { histEntries[histIdx] = st; },
      pushState: (st) => {
        histEntries.splice(histIdx + 1);
        histEntries.push(st);
        histIdx = histEntries.length - 1;
      },
      go: (delta) => {
        const nextIdx = Math.max(0, Math.min(histEntries.length - 1, histIdx + delta));
        if (nextIdx !== histIdx) {
          histIdx = nextIdx;
          const st = histEntries[histIdx];
          (winListeners.popstate || []).forEach((fn) => fn({ state: st }));
        }
      },
      back: () => { sandbox.history.go(-1); },
    },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; }
      observe(target, opts) { this.target = target; this.opts = opts; observers.push(this); }
    },
    addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    scrollTo: () => {},
    location: { origin: "https://procinity.test", href: "https://procinity.test/", pathname: "/", search: "", hash: "" },
    PX: {
      get u() { return signedIn ? { id: "alice_1", name: "Alice", handle: "alice" } : null; },
    },
    authRun: (_msg, fn) => {
      if (signedIn) { if (typeof fn === "function") fn(); return true; }
      pendingAuthCb = fn;
      return false;
    },
    openModal: (h) => {
      const sh = doc.getElementById("sheet");
      const md = doc.getElementById("modal");
      sh.innerHTML = h;
      md.className = "show";
      if (sandbox.window._nav) sandbox.window._nav.sync();
    },
    closeModal: () => { doc.getElementById("modal").className = ""; },
    toast: (m) => { toastCalls.push(m); },
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    socAgo: () => "1m",
    _soc: {
      persProfiles: [
        { id: "usr_bob_1", user_id: "bob_1", name: "Bob Maker", handle: "bobmaker", role: "Designer", is_procinity_user: true },
      ],
    },
    _biz: {
      dir: [
        { id: "biz_1", user_id: "owner_1", name: "Kampala Tech Shop", owner_name: "Sarah K", owner_handle: "sarahk", logo: "" },
      ],
    },
    _bizTrackEvent: () => {},
    fetch: (url, opts) => {
      fetchCalls.push({ url, opts });
      if (url.startsWith("/api/users/lookup")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, users: [{ id: "dave_1", name: "Dave Craft", handle: "davecraft", headline: "Tailor" }] }),
        });
      }
      if (url === "/api/conversations" && opts && opts.method === "POST") {
        const body = JSON.parse(opts.body || "{}");
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            ok: true,
            conversation: { id: "conv_" + body.recipient_id, user1_id: "alice_1", user2_id: body.recipient_id, business_id: body.business_id || null },
            recipient: { id: body.recipient_id, name: body.recipient_id === "owner_1" ? "Sarah K" : "Bob Maker", handle: "" },
            messages: [],
          }),
        });
      }
      if (url === "/api/conversations") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, conversations: [] }) });
      }
      return Promise.resolve({ ok: false, json: () => Promise.resolve({ ok: false }) });
    },
    openPrivacy: () => {},
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    queueMicrotask: (fn) => Promise.resolve().then(fn),
    URL, Math, Date, Number, String, Array, Object, JSON, RegExp, Promise, encodeURIComponent, isFinite,
  };
  sandbox.window = sandbox;

  // Evaluate window._nav and messaging/compose functions directly from public/index.html
  const navStart = html.indexOf("(function(){\n  var H=window.history;");
  const navEnd = html.indexOf("// simple “algorithm”");
  assert.ok(navStart > 0 && navEnd > navStart, "Must locate window._nav block");
  vm.runInNewContext(html.slice(navStart, navEnd), sandbox);

  const msgStart = html.indexOf("window.openConversation=function(");
  const msgEnd = html.indexOf("window.listItem=function(");
  assert.ok(msgStart > 0 && msgEnd > msgStart, "Must locate messaging block");
  vm.runInNewContext(html.slice(msgStart, msgEnd), sandbox);

  const flush = () => new Promise((r) => setTimeout(r, 0));

  // TEST 1: Me -> openMessages() -> Compose (#mgNew) renders INSIDE #msgPage (no modal overlay)
  sandbox.S.tab = "me";
  sandbox.openMessages();
  await flush();
  const msgPage = doc.getElementById("msgPage");
  assert.ok(msgPage && msgPage.isConnected, "#msgPage should open");
  assert.equal(doc.getElementById("modal").className, "", "Modal must NOT open for Messages");

  // Mobile & layering assertions
  assert.ok(msgPage.style.cssText.includes("z-index:52"), "#msgPage z-index must render above Shopping product/business overlays");
  assert.ok(msgPage.innerHTML.includes("max-width:520px;width:100%"), "#msgPage wrapper must be responsive on mobile & desktop");

  doc.getElementById("mgNew").onclick();
  await flush();
  assert.equal(doc.getElementById("modal").className, "", "Compose must NOT open a modal overlay over Me/Messages");
  assert.ok(doc.getElementById("mgCompose"), "New Message UI must render inside #msgPage");
  assert.ok(doc.getElementById("newMsgTarget"), "Compose recipient input must exist inside #msgPage");
  assert.ok(doc.getElementById("newMsgTarget").style.cssText.includes("min-width:0"), "Compose input must not overflow mobile");
  assert.ok(doc.getElementById("newMsgGo"), "Start Chat button must exist inside #msgPage");
  assert.ok(msgPage.querySelectorAll("[data-new-uid]").length >= 1, "Suggested members must render inside #msgPage");

  // Browser Back from Compose returns to #msgPage Inbox (still inside #msgPage)
  sandbox.history.back();
  await flush();
  assert.ok(doc.getElementById("msgPage") && doc.getElementById("msgPage").isConnected, "#msgPage stays open when backing out of Compose");
  assert.equal(doc.getElementById("mgCompose"), null, "Compose closes back to Inbox");
  assert.ok(doc.getElementById("mgNew"), "Inbox New Message button restored");

  // Re-open Compose and start a chat -> opens #convPage while keeping #msgPage Inbox underneath
  doc.getElementById("mgNew").onclick();
  await flush();
  doc.getElementById("newMsgTarget").value = "@bobmaker";
  doc.getElementById("newMsgGo").onclick();
  await flush();
  const convPage = doc.getElementById("convPage");
  assert.ok(convPage && convPage.isConnected, "#convPage should open");
  assert.ok(convPage.style.cssText.includes("z-index:56"), "#convPage z-index must render above #msgPage");
  assert.ok(doc.getElementById("cvInput").style.cssText.includes("min-width:0"), "#cvInput must prevent mobile overflow");
  assert.ok(doc.getElementById("msgPage") && doc.getElementById("msgPage").isConnected, "#msgPage must remain underneath #convPage for Back navigation");

  // Browser Back closes #convPage -> #msgPage -> Me
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("convPage"), null, "First Back closes #convPage");
  assert.ok(doc.getElementById("msgPage") && doc.getElementById("msgPage").isConnected, "Lands back on #msgPage Inbox");
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("msgPage"), null, "Second Back returns cleanly to Me");

  // TEST 2 & 3: Shopping business/product WITH Procinity owner (no phone/WhatsApp) navigates to internal chat & preserves recipient
  fetchCalls.length = 0;
  sandbox.S.tab = "market";
  const shopOverlay = doc.createElement("div");
  shopOverlay.id = "itemPage";
  doc.body.appendChild(shopOverlay);
  await flush();

  // Pass BOTH id="prod_999" and user_id="owner_1" to verify openConversation doesn't let prod/biz id override owner user_id
  sandbox.pxOpenShoppingMessage({
    id: "prod_999",
    business_id: "biz_1",
    user_id: "owner_1",
    name: "Kampala Tech Shop",
    product_name: "USB-C Hub",
  });
  await flush();
  assert.equal(doc.getElementById("modal").className, "", "Shopping Message must NOT show popup modal over Shopping");
  assert.ok(doc.getElementById("msgPage") && doc.getElementById("convPage"), "Shopping Message opens #msgPage and #convPage");
  const createCall = fetchCalls.find((c) => c.url === "/api/conversations" && c.opts && c.opts.method === "POST");
  assert.ok(createCall, "Must call POST /api/conversations");
  assert.equal(JSON.parse(createCall.opts.body).recipient_id, "owner_1", "Must target owner_1 rather than listing/business ID");

  // Clean back navigation: #convPage -> #msgPage -> #itemPage
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("convPage"), null);
  assert.ok(doc.getElementById("msgPage"));
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("msgPage"), null);
  assert.ok(doc.getElementById("itemPage"), "Back returns to #itemPage on Shopping");
  shopOverlay.remove();
  await flush();

  // TEST 3b: Signed-out Shopping Message preserves recipient across login
  signedIn = false;
  pendingAuthCb = null;
  sandbox.pxOpenShoppingMessage({ business_id: "biz_1", user_id: "owner_1", name: "Kampala Tech Shop" });
  await flush();
  assert.ok(doc.getElementById("mgShopSignIn"), "Signed-out state shows preserved recipient sign-in card inside #msgPage");
  assert.ok(typeof pendingAuthCb === "function", "authRun captures callback");
  signedIn = true;
  pendingAuthCb();
  await flush();
  assert.ok(doc.getElementById("convPage"), "Signing in immediately opens conversation with preserved Shopping recipient");
  doc.getElementById("convPage")._navClose();
  doc.getElementById("msgPage")._navClose();
  await flush();

  // TEST 4: Shopping business/product with NO identifiable owner shows inline explanation inside #msgPage (not modal over Shopping)
  sandbox.pxOpenShoppingMessage({ name: "Unclaimed Corner Stall", product_name: "Handmade Basket" });
  await flush();
  assert.equal(doc.getElementById("modal").className, "", "No contact details modal must NOT open");
  assert.ok(doc.getElementById("msgPage") && doc.getElementById("mgUnavailCard"), "Unavailable notice must render inside #msgPage");
  assert.ok(doc.getElementById("mgUnavailCard").textContent.includes("Unclaimed Corner Stall"), "Explanation names the business/listing");
  doc.getElementById("msgPage")._navClose();
  await flush();

  // TEST 5: Global Shopping Placeholder routes through POST /api/shopping/message regardless of category or placeholder owner
  fetchCalls.length = 0;
  let origFetch = sandbox.fetch;
  sandbox.fetch = (url, opts) => {
    fetchCalls.push({ url, opts });
    if (url === "/api/shopping/message" && opts && opts.method === "POST") {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          ok: true,
          reused: false,
          conversation: { id: "conv_shop_global", user1_id: "alice_1", user2_id: "store_owner_1", business_id: null },
          recipient: { id: "store_owner_1", name: "Darren Store", handle: "darrenstore", avatar: "" },
          messages: [],
        }),
      });
    }
    return origFetch(url, opts);
  };
  const itemOverlay = doc.createElement("div");
  itemOverlay.id = "itemPage";
  doc.body.appendChild(itemOverlay);
  sandbox.pxOpenShoppingMessage({
    is_shopping_placeholder: true,
    item_id: "it_3",
    item_category: "Tech",
    placeholder_owner: "Lumen Accessories",
    name: "Lumen Accessories",
    product_name: "Louis Vuitton Monogram Wireless Headphones",
  });
  await flush();
  const shopCall = fetchCalls.find((c) => c.url === "/api/shopping/message");
  assert.ok(shopCall, "Shopping placeholder must call POST /api/shopping/message");
  assert.ok(doc.getElementById("convPage"), "Shopping placeholder must open #convPage");
  assert.equal(doc.getElementById("cvName").textContent, "Darren Store");
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("convPage"), null, "Back closes #convPage");
  sandbox.history.back();
  await flush();
  assert.equal(doc.getElementById("msgPage"), null, "Back closes #msgPage");
  assert.ok(doc.getElementById("itemPage"), "Back returns reliably to #itemPage");
  itemOverlay.remove();
});

test("Global Shopping Messaging Destination: Verification, Privacy, Reuse & Permissions", async () => {
  const testPhoneLocal = "0700123456";
  const testPhoneIntl = "+256 700 123 456";
  const ownerEmail = "store.owner@example.com";
  const { env, sqlite } = createTestEnv({
    ADMIN_BOOTSTRAP_EMAIL: ownerEmail,
    SHOPPING_MESSAGE_PHONE: testPhoneLocal,
  });

  // 1. Register store owner (without verifying phone yet) and two separate buyer accounts
  const ownerRes = await apiCall(env, "POST", "auth/signup", {
    email: ownerEmail,
    password: "OwnerPassword123!",
    name: "Store Owner",
  });
  assert.equal(ownerRes.status, 200);
  const ownerId = ownerRes.data.user.id;

  const buyer1Res = await apiCall(env, "POST", "auth/signup", {
    email: "buyer1@example.com",
    password: "BuyerPassword123!",
    name: "Buyer One",
  });
  assert.equal(buyer1Res.status, 200);

  const buyer2Res = await apiCall(env, "POST", "auth/signup", {
    email: "buyer2@example.com",
    password: "BuyerPassword123!",
    name: "Buyer Two",
  });
  assert.equal(buyer2Res.status, 200);

  // 2. Unauthenticated Shopping message must require sign-in (401)
  const unauthRes = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_0",
    item_name: "Milano Puffer",
    item_category: "Apparel",
    placeholder_owner: "Threadline Boutique",
  });
  assert.equal(unauthRes.status, 401);

  // 3. Before verification, Shopping routing MUST NOT activate and MUST NOT leak phone number
  const preVerifyRes = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_0",
    item_name: "Milano Puffer",
    item_category: "Apparel",
    placeholder_owner: "Threadline Boutique",
  }, buyer1Res.cookie);
  assert.equal(preVerifyRes.status, 409);
  assert.equal(preVerifyRes.data.verification_required, true);
  assert.ok(!JSON.stringify(preVerifyRes.data).includes(testPhoneLocal));
  assert.ok(!JSON.stringify(preVerifyRes.data).includes("700123456"));

  // 4. Unauthorized non-owner account MUST NOT be allowed to claim/verify the destination phone
  const hijackAttempt = await apiCall(env, "POST", "me/shopping-destination/verify", {
    phone: testPhoneLocal,
  }, buyer1Res.cookie);
  assert.equal(hijackAttempt.status, 403);

  // 5. Wrong phone number on owner account MUST be rejected
  const wrongPhoneRes = await apiCall(env, "POST", "me/shopping-destination/verify", {
    phone: "0799888777",
  }, ownerRes.cookie);
  assert.equal(wrongPhoneRes.status, 403);

  // 6. Owner verifies with equivalent normalized format (+256 700 123 456 -> matches 0700123456)
  const verifyRes = await apiCall(env, "POST", "me/shopping-destination/verify", {
    phone: testPhoneIntl,
  }, ownerRes.cookie);
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.ok, true);
  assert.equal(verifyRes.data.verified, true);
  assert.equal(verifyRes.data.active, true);
  assert.ok(!JSON.stringify(verifyRes.data).includes(testPhoneLocal), "Verify response must not echo phone");

  // Confirm NO duplicate account was created (exact same 3 users)
  const userCountRow = sqlite.prepare("SELECT COUNT(*) AS c FROM users").get();
  assert.equal(userCountRow.c, 3, "Verification must associate with existing user ID without creating duplicate accounts");

  // Confirm destination table stores only hashed phone identifier, not plaintext
  const destRow = sqlite.prepare("SELECT user_id, phone_hash, verified_by_user, active FROM shopping_message_destinations").get();
  assert.equal(destRow.user_id, ownerId);
  assert.equal(destRow.verified_by_user, 1);
  assert.equal(destRow.active, 1);
  assert.ok(!destRow.phone_hash.includes("700123456"), "phone_hash must never store plaintext digits");

  // 7. Buyer1 taps Message on placeholder #1 (Threadline Boutique / Apparel) -> creates conversation with owner
  const chat1 = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_0",
    item_name: "Milano Corduroy-Yoke Puffer Jacket",
    item_category: "Apparel",
    placeholder_owner: "Threadline Boutique",
  }, buyer1Res.cookie);
  assert.equal(chat1.status, 201);
  assert.equal(chat1.data.ok, true);
  assert.equal(chat1.data.reused, false);
  assert.equal(chat1.data.recipient.id, ownerId);
  assert.equal(chat1.data.recipient.phone, undefined, "Recipient object must NEVER expose phone");
  assert.equal(chat1.data.recipient.email, undefined, "Recipient object must NEVER expose email");
  assert.ok(!JSON.stringify(chat1.data).includes("700123456"));

  // 8. Buyer1 taps Message on placeholder #2 (Spark Electric Repairs / Vehicles) -> REUSES same conversation
  const chat2 = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_55",
    item_name: "Silver Sports Coupe",
    item_category: "Vehicles",
    placeholder_owner: "Spark Electric Repairs",
  }, buyer1Res.cookie);
  assert.equal(chat2.status, 200);
  assert.equal(chat2.data.ok, true);
  assert.equal(chat2.data.reused, true);
  assert.equal(chat2.data.conversation.id, chat1.data.conversation.id, "Must reuse existing conversation");

  // 9. Buyer1 sends message and Owner receives + replies cleanly
  const send1 = await apiCall(env, "POST", `conversations/${chat1.data.conversation.id}/messages`, {
    text: "Is the Milano jacket still available?",
  }, buyer1Res.cookie);
  assert.equal(send1.status, 201);

  const ownerInbox = await apiCall(env, "GET", "conversations", undefined, ownerRes.cookie);
  assert.equal(ownerInbox.status, 200);
  assert.equal(ownerInbox.data.conversations.length, 1);
  assert.equal(ownerInbox.data.conversations[0].id, chat1.data.conversation.id);
  assert.ok(!JSON.stringify(ownerInbox.data).includes("700123456"));

  // 10. Buyer2 gets a SEPARATE conversation with Owner and NEVER sees Buyer1's conversation
  const b2Chat = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_3",
    item_name: "Headphones",
    item_category: "Tech",
    placeholder_owner: "Lumen Accessories",
  }, buyer2Res.cookie);
  assert.equal(b2Chat.status, 201);
  assert.notEqual(b2Chat.data.conversation.id, chat1.data.conversation.id);

  const b2ReadB1 = await apiCall(env, "GET", `conversations/${chat1.data.conversation.id}`, undefined, buyer2Res.cookie);
  assert.equal(b2ReadB1.status, 403, "Buyer2 must never access Buyer1's conversation");

  // 11. Owner messaging own Shopping placeholder returns safe self_recipient error (400)
  const selfChat = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_0",
    placeholder_owner: "Threadline Boutique",
  }, ownerRes.cookie);
  assert.equal(selfChat.status, 400);
  assert.equal(selfChat.data.self_recipient, true);

  // 12. Search, lookup, and public products/businesses NEVER expose user phone numbers
  const lookupRes = await apiCall(env, "GET", "users/lookup?q=Store", undefined, buyer1Res.cookie);
  assert.equal(lookupRes.status, 200);
  assert.ok(!JSON.stringify(lookupRes.data).includes("700123456"));

  const searchRes = await apiCall(env, "GET", "search?q=Store", undefined, buyer1Res.cookie);
  assert.equal(searchRes.status, 200);
  assert.ok(!JSON.stringify(searchRes.data).includes("700123456"));

  // 13. Privacy: Blocked buyer cannot message verified store owner via Shopping endpoint
  const blockRes = await apiCall(env, "POST", "blocks", {
    entity_type: "user",
    entity_id: buyer2Res.data.user.id,
    name: "Buyer Two",
  }, ownerRes.cookie);
  assert.equal(blockRes.status, 201);
  const blockedAttempt = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_4",
  }, buyer2Res.cookie);
  assert.equal(blockedAttempt.status, 403);

  // 14. Changing owner's phone on profile away from verified number deactivates routing until re-verified
  const changePhone = await apiCall(env, "PATCH", "me", { phone: "+256700999888" }, ownerRes.cookie);
  assert.equal(changePhone.status, 200);
  const postChangeAttempt = await apiCall(env, "POST", "shopping/message", {
    item_id: "it_0",
  }, buyer1Res.cookie);
  assert.equal(postChangeAttempt.status, 409);
  assert.equal(postChangeAttempt.data.verification_required, true);
});

