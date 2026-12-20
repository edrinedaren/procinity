import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import {
  APPROVED_DISCOVER_VIDEOS,
  proxyDiscoverVideoMedia,
  ensureDiscoverVideosSeeded,
  reportUnavailableDiscoverVideo,
} from "../src/discoverVideos.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(rootDir, "public/index.html"), "utf-8");
const discoverJs = fs.readFileSync(path.join(rootDir, "src/discoverVideos.js"), "utf-8");

test("Discover Video Resilience: Zero fabricated SVG thumbnails remain in backend or frontend", () => {
  assert.ok(!discoverJs.includes("generateDiscoverVideoFallbackThumbnailSvg"), "Must remove SVG fallback generator");
  assert.ok(!discoverJs.includes("buildFallbackThumbResponse"), "Must remove fake SVG response builder");
  assert.ok(!discoverJs.includes("x-procinity-fallback-thumb"), "Must remove fake SVG header");
  assert.ok(!discoverJs.includes("image/svg+xml"), "Backend media proxy must not emit SVG placeholders");
  assert.ok(!html.includes("disc-vid-fallback-box"), "Must remove .disc-vid-fallback-box placeholder element");
  assert.ok(!html.includes("disc-vid-autoplay-btn"), "Must not render any play button overlay on Discover initial video view");
  assert.ok(!html.includes("showAutoplayBlockedBtn"), "Must not define showAutoplayBlockedBtn overlay");
  assert.ok(!html.includes("PROCINITY VIDEO"), "Must remove fabricated PROCINITY VIDEO SVG text");
  assert.ok(!html.includes('thEl.src="data:image/svg+xml'), "Must not replace failed thumbnails with SVG data URIs");
});

test("Discover Video Resilience: Proxy returns honest non-200 no-store errors on upstream failure and never deactivates valid posts", async () => {
  const db = new DatabaseSync(":memory:");
  const migrationSql = fs.readFileSync(path.join(rootDir, "migrations/0013_discover_videos.sql"), "utf-8");
  db.exec(migrationSql);

  const env = {
    DB: {
      prepare(sql) {
        let args = [];
        return {
          bind(...a) {
            args = a.map((x) => (x === undefined ? null : x));
            return this;
          },
          async first(col) {
            const row = db.prepare(sql).get(...args);
            return row ? (col ? row[col] : row) : null;
          },
          async all() {
            return { results: db.prepare(sql).all(...args), success: true };
          },
          async run() {
            const info = db.prepare(sql).run(...args);
            return { success: true, meta: { changes: info.changes } };
          },
        };
      },
    },
  };

  await ensureDiscoverVideosSeeded(env);

  // Stub fetch to simulate unreachable upstream CDN
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("Not found", { status: 404 });
  try {
    const mockReq = new Request("https://procinity.app/api/discover/videos/thumb/wm_96853986");
    const res = await proxyDiscoverVideoMedia(env, mockReq, "wm_96853986", { kind: "thumb" });

    assert.ok(res.status >= 400, `Thumbnail proxy must return error status on upstream failure, got ${res.status}`);
    assert.strictEqual(res.headers.get("cache-control"), "no-store", "Failed thumbnail response must not be cached");
    assert.strictEqual(res.headers.get("x-procinity-media-unavailable"), "1", "Must flag unavailable media honestly");
    assert.ok(!(res.headers.get("content-type") || "").includes("image/svg"), "Must never return fabricated SVG");

    // Reject HTML or SVG masquerading as genuine thumbnail
    globalThis.fetch = async () =>
      new Response("<svg></svg>", { status: 200, headers: { "content-type": "image/svg+xml" } });
    const svgReq = new Request("https://procinity.app/api/discover/videos/thumb/wm_96853986?_r=1");
    const svgRes = await proxyDiscoverVideoMedia(env, svgReq, "wm_96853986", { kind: "thumb" });
    assert.strictEqual(svgRes.status, 502, "Proxy must reject upstream SVG placeholder as invalid thumbnail");
  } finally {
    globalThis.fetch = origFetch;
  }

  // Verify reportUnavailableDiscoverVideo does NOT deactivate valid post on thumbnail/playback error
  const repThumb = await reportUnavailableDiscoverVideo(env, { id: "wm_96853986", reason: "thumb_error" });
  assert.strictEqual(repThumb.deactivated, false, "Must not deactivate on thumb_error");

  const repMedia = await reportUnavailableDiscoverVideo(env, { id: "wm_96853986", reason: "media_error" });
  assert.strictEqual(repMedia.deactivated, false, "Must not deactivate on media_error");

  // Deactivation is strictly reserved for explicit moderation / takedowns
  const repTakedown = await reportUnavailableDiscoverVideo(env, { id: "wm_96853986", reason: "moderation_removed" });
  assert.strictEqual(repTakedown.deactivated, true, "Moderation removal should deactivate");
});

test("Discover Video Resilience & Autoplay: 25+ posts retain cards without fake thumbnails and autoplay/pause/resume properly", async () => {
  const idx = html.indexOf("var REAL_BIZ=[");
  const start = html.lastIndexOf("<script>", idx) + "<script>".length;
  const avsIdx = html.indexOf("var AVS=[", idx);
  const pipelineScript = html.slice(start, avsIdx);

  const buildStart = html.indexOf("window._discBuildCardsForList=function(list){");
  const buildMarker = "return interleaved;\n    };";
  const buildEnd = html.indexOf(buildMarker, buildStart);
  const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

  const pbStart = html.indexOf("if(!window._discVideoPlayback){");
  const pbEnd = html.indexOf("if(!window._discBindDiscoverCardHandlers){", pbStart);
  assert.ok(pbStart > 0 && pbEnd > pbStart, "Must locate _discVideoPlayback block");
  const playbackSnippet = html.slice(pbStart, pbEnd);

  let playCalls = [];
  let pendingTimers = [];
  let mockRectByCard = new Map();

  class MockElement {
    constructor(tag, attrs = {}) {
      this.tagName = tag.toUpperCase();
      this.attrs = { ...attrs };
      this.dataset = {};
      this.style = {};
      this.children = [];
      this.parentNode = null;
      this.isConnected = true;
      this.textContent = "";
      this._listeners = {};
      this.paused = true;
      this.muted = true;
      this.defaultMuted = true;
      this.playsInline = true;
      this.readyState = 0;
      this.naturalWidth = 0;
      this.complete = false;

      for (const k in attrs) {
        if (k.startsWith("data-")) {
          const prop = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          this.dataset[prop] = attrs[k];
        }
      }
    }
    get className() { return this.attrs.class || ""; }
    set className(val) { this.attrs.class = String(val || ""); }
    getAttribute(name) { return this.attrs[name] ?? null; }
    setAttribute(name, val) {
      this.attrs[name] = String(val);
      if (name.startsWith("data-")) {
        const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[prop] = String(val);
      }
      if (name === "src" && this.tagName === "IMG") {
        this.src = String(val);
      }
    }
    removeAttribute(name) {
      delete this.attrs[name];
      if (name === "src") this.src = "";
      if (name.startsWith("data-")) {
        const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        delete this.dataset[prop];
      }
    }
    getBoundingClientRect() {
      return mockRectByCard.get(this) || { top: 2000, bottom: 2600, height: 600, left: 0, right: 390, width: 390 };
    }
    appendChild(child) {
      child.parentNode = this;
      child.isConnected = this.isConnected;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) {
        this.children.splice(i, 1);
        child.parentNode = null;
        child.isConnected = false;
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
      this.isConnected = false;
    }
    querySelector(sel) {
      const all = this.querySelectorAll(sel);
      return all.length ? all[0] : null;
    }
    querySelectorAll(sel) {
      const res = [];
      const match = (el) => {
        const cls = el.attrs.class || "";
        if (sel === ".card" && cls.includes("card")) return true;
        if ((sel === '.card[data-disc-type="video"]' || sel === '#view .card[data-disc-type="video"]') && cls.includes("card") && el.attrs["data-disc-type"] === "video") return true;
        if (sel === '#view .card[data-disc-type="video"][data-autoplay-blocked="1"]' && cls.includes("card") && el.attrs["data-disc-type"] === "video" && el.dataset.autoplayBlocked === "1") return true;
        if (sel === ".cover" && cls.includes("cover")) return true;
        if (sel === "img.disc-vid-thumb" && el.tagName === "IMG" && cls.includes("disc-vid-thumb")) return true;
        if (sel === "video.disc-vid-el" && el.tagName === "VIDEO" && cls.includes("disc-vid-el")) return true;
        if (sel === ".disc-vid-dur" && cls.includes("disc-vid-dur")) return true;
        if (sel === ".disc-vid-grad" && cls.includes("disc-vid-grad")) return true;
        if (sel === ".disc-vid-retry-overlay" && cls.includes("disc-vid-retry-overlay")) return true;
        if (sel === ".disc-vid-autoplay-btn" && cls.includes("disc-vid-autoplay-btn")) return true;
        if (sel === "[data-vid-play]" && el.attrs["data-vid-play"] != null) return true;
        if (sel === "[data-vid-mute]" && el.attrs["data-vid-mute"] != null) return true;
        if (sel === "[data-vid-src]" && el.attrs["data-vid-src"] != null) return true;
        if (sel.startsWith('.card[data-disc-video-id="')) {
          const mId = sel.slice('.card[data-disc-video-id="'.length, -2);
          return el.attrs["data-disc-video-id"] === mId;
        }
        if (sel === ".card[data-disc-id]") return el.attrs["data-disc-id"] != null;
        return false;
      };
      const recurse = (node) => {
        if (match(node)) res.push(node);
        for (const ch of node.children) recurse(ch);
      };
      for (const ch of this.children) recurse(ch);
      return res;
    }
    addEventListener(ev, fn) {
      if (!this._listeners[ev]) this._listeners[ev] = [];
      this._listeners[ev].push(fn);
    }
    removeEventListener(ev, fn) {
      if (!this._listeners[ev]) return;
      this._listeners[ev] = this._listeners[ev].filter((cb) => cb !== fn);
    }
  }

  let nextPlayReject = null;
  function parseCardHtmlsToDom(cardHtmls) {
    const cards = [];
    for (const full of cardHtmls) {
      if (!full) continue;
      const openTagMatch = full.match(/^<div class="card"([^>]*)>/i);
      if (!openTagMatch) continue;
      if (openTagMatch[1].includes('data-disc-type="video"')) {
        assert.ok(!full.includes("disc-vid-fallback-box"), "Card HTML must not contain fabricated fallback box");
        assert.ok(full.includes("autoplay"), "Video element must have autoplay attribute");
        assert.ok(full.includes("playsinline"), "Video element must have playsinline attribute");
        assert.ok(full.includes("webkit-playsinline"), "Video element must have webkit-playsinline attribute");
        assert.ok(full.includes("muted"), "Video element must have muted attribute");
      }
      const cardEl = new MockElement("div", { class: "card" });
      const attrRe = /(data-[a-z0-9-]+)="([^"]*)"/gi;
      let am;
      while ((am = attrRe.exec(openTagMatch[1])) !== null) {
        cardEl.setAttribute(am[1], am[2]);
      }
      const coverEl = new MockElement("div", { class: "cover" });
      cardEl.appendChild(coverEl);

      const thumbMatch = full.match(/<img class="disc-vid-thumb"[^>]*src="([^"]*)"/i);
      if (thumbMatch) {
        const thImg = new MockElement("img", { class: "disc-vid-thumb", src: thumbMatch[1] });
        coverEl.appendChild(thImg);
      }
      const vidMatch = full.match(/<video class="disc-vid-el"[^>]*data-src="([^"]*)"/i);
      if (vidMatch) {
        const vEl = new MockElement("video", { class: "disc-vid-el", "data-src": vidMatch[1] });
        const lowMatch = full.match(/<video class="disc-vid-el"[^>]*data-src-low="([^"]*)"/i);
        if (lowMatch) vEl.setAttribute("data-src-low", lowMatch[1]);
        const posterMatch = full.match(/<video class="disc-vid-el"[^>]*poster="([^"]*)"/i);
        if (posterMatch) vEl.setAttribute("poster", posterMatch[1]);
        vEl.pause = () => { vEl.paused = true; if (vEl.onpause) vEl.onpause(); };
        vEl.load = () => { vEl._loaded = (vEl._loaded || 0) + 1; };
        vEl.play = () => {
          playCalls.push({ id: cardEl.getAttribute("data-disc-video-id"), muted: vEl.muted, src: vEl.getAttribute("src") });
          if (nextPlayReject) {
            const err = nextPlayReject;
            nextPlayReject = null;
            return Promise.reject(err);
          }
          vEl.paused = false;
          vEl.readyState = 4;
          if (vEl.onplaying) vEl.onplaying();
          return Promise.resolve();
        };
        coverEl.appendChild(vEl);
      }
      const durMatch = full.match(/<span class="disc-vid-dur"[^>]*>([^<]*)<\/span>/i);
      if (durMatch) {
        const durEl = new MockElement("span", { class: "disc-vid-dur" });
        durEl.textContent = durMatch[1];
        coverEl.appendChild(durEl);
      }
      const muteMatch = full.match(/<button[^>]*data-vid-mute="([^"]*)"/i);
      if (muteMatch) {
        const mBtn = new MockElement("button", { "data-vid-mute": muteMatch[1] });
        coverEl.appendChild(mBtn);
      }
      cards.push(cardEl);
    }
    return cards;
  }

  const docListeners = {};
  const mockView = new MockElement("div", { id: "view" });
  const sandbox = {
    window: null,
    innerHeight: 844,
    document: {
      getElementById: (id) => (id === "view" ? mockView : null),
      querySelectorAll: (sel) => mockView.querySelectorAll(sel),
      createElement: (tag) => new MockElement(tag),
      addEventListener: (ev, fn) => {
        if (!docListeners[ev]) docListeners[ev] = [];
        docListeners[ev].push(fn);
      },
      removeEventListener: (ev, fn) => {
        if (docListeners[ev]) docListeners[ev] = docListeners[ev].filter((cb) => cb !== fn);
      },
      visibilityState: "visible",
    },
    navigator: { onLine: true },
    fetch: () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }),
    localStorage: {
      _m: new Map(),
      getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
      setItem(k, v) { this._m.set(k, String(v)); },
      removeItem(k) { this._m.delete(k); },
    },
    S: { tab: "discover", cat: null, q: "", near: false, likes: {}, hidden: {}, hiddenKeys: {}, blocked: {}, blockedKeys: {}, seed: 1337 },
    esc: (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
    fmtTextPrice: (s) => String(s ?? ""),
    score: () => 4.8,
    match: () => true,
    addEventListener: () => {},
    setTimeout: (fn) => { pendingTimers.push(fn); return pendingTimers.length; },
    clearTimeout: () => {},
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    Map, Math, Date, Number, String, Array, Object, JSON, RegExp, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent,
  };
  sandbox.window = sandbox;

  const flushTimers = () => {
    const batch = pendingTimers.splice(0, pendingTimers.length);
    for (const fn of batch) fn();
  };

  vm.runInNewContext(pipelineScript, sandbox);
  vm.runInNewContext(buildCardsSnippet, sandbox);
  vm.runInNewContext(playbackSnippet, sandbox);

  const testVideos = [];
  for (let i = 0; i < 12; i++) {
    const base = APPROVED_DISCOVER_VIDEOS[i % APPROVED_DISCOVER_VIDEOS.length];
    testVideos.push({
      ...base,
      id: `test_wm_${i + 1}`,
      sourceProvider: "wikimedia_commons",
      caption: `Artisan Kampala Food & Craft #${i + 1}`,
      category: i % 2 === 0 ? "Restaurants" : "Boutiques",
      location: "Kampala, Uganda",
      thumbnailUrl: base.thumbnailUrl,
      videoUrl: `https://upload.wikimedia.org/test_${i + 1}.mp4`,
      videoUrlLow: `https://upload.wikimedia.org/test_${i + 1}.mp4`,
    });
  }
  for (let j = 0; j < 13; j++) {
    testVideos.push({
      id: `creator_soc_tt_9990${j}`,
      sourceProvider: "creator_personal",
      caption: `Ugandan Chicken and Pilao Dish Special #${j + 1}`,
      category: j % 2 === 0 ? "Restaurants" : "Bakeries",
      location: "Kampala, Uganda",
      thumbnailUrl: `/api/discover/videos/thumb/creator_soc_tt_9990${j}`,
      videoUrl: `/api/discover/videos/media/creator_soc_tt_9990${j}`,
      author: `Chef Maker #${j + 1}`,
      businessName: `Maker Foods #${j + 1}`,
      durationSec: 25,
      verificationStatus: "verified",
      status: "active",
    });
  }

  sandbox._discVideoMgr.setPool(testVideos);
  const extraBiz = Array.from({ length: 160 }, (_, k) => ({
    n: `Resilience Biz ${k}`,
    c: k % 2 === 0 ? "Restaurants" : "Boutiques",
    r: 4.7,
    d: "1.5 km",
    loc: "Kampala",
    t: "Fresh local goods",
    e: "🏪",
    img: `/assets/aistudio/1795954689380_4b8ed054.jpg`,
    logo: `/assets/aistudio/1795954689380_4b8ed054.jpg`,
    registered: true,
    real: true,
  }));
  const initList = sandbox._discAppendRealItems(extraBiz);
  sandbox._discVideoMgr.startRenderPass("|||1337|" + initList.length + "|0|0");
  const cardHtmls = sandbox._discBuildCardsForList(initList);
  const domCards = parseCardHtmlsToDom(cardHtmls);
  for (const c of domCards) mockView.appendChild(c);

  const videoCards = mockView.querySelectorAll('.card[data-disc-type="video"]');
  assert.ok(videoCards.length >= 20, `Must render at least 20 video cards, got ${videoCards.length}`);

  for (const c of videoCards) sandbox._discVideoPlayback.bindCard(c);

  // 1. Test muted inline autoplay: card 0 enters viewport -> autoplays muted, card 1 off-screen stays paused
  const c0 = videoCards[0];
  const c1 = videoCards[1];
  mockRectByCard.set(c0, { top: 100, bottom: 730, height: 630, left: 0, right: 390, width: 390 });
  mockRectByCard.set(c1, { top: 1400, bottom: 2030, height: 630, left: 0, right: 390, width: 390 });
  sandbox._discVideoPlayback.evaluateVisible();
  flushTimers();
  await Promise.resolve();
  assert.strictEqual(c0.dataset.playing, "1", "Visible card 0 must autoplay");
  assert.strictEqual(c0.querySelector("video.disc-vid-el").muted, true, "Autoplay must be muted");
  assert.strictEqual(c0.querySelector("video.disc-vid-el").style.opacity, "1", "Playing video must be visible");
  assert.strictEqual(c1.dataset.playing, "0", "Off-screen card 1 must stay paused");

  // 2. Scroll to card 1 -> card 0 pauses, card 1 plays (only one active video)
  mockRectByCard.set(c0, { top: -800, bottom: -170, height: 630, left: 0, right: 390, width: 390 });
  mockRectByCard.set(c1, { top: 100, bottom: 730, height: 630, left: 0, right: 390, width: 390 });
  sandbox._discVideoPlayback.evaluateVisible();
  flushTimers();
  await Promise.resolve();
  assert.strictEqual(c0.dataset.playing, "0", "Card 0 must pause when scrolled out of view");
  assert.strictEqual(c1.dataset.playing, "1", "Card 1 must autoplay when scrolled into view");

  // 3. Scroll back to card 0 -> card 0 resumes, card 1 pauses
  mockRectByCard.set(c0, { top: 100, bottom: 730, height: 630, left: 0, right: 390, width: 390 });
  mockRectByCard.set(c1, { top: 1400, bottom: 2030, height: 630, left: 0, right: 390, width: 390 });
  sandbox._discVideoPlayback.evaluateVisible();
  flushTimers();
  await Promise.resolve();
  assert.strictEqual(c0.dataset.playing, "1", "Card 0 must resume when scrolled back into view");
  assert.strictEqual(c1.dataset.playing, "0", "Card 1 must pause when scrolled away");

  // 4. Handle genuine browser NotAllowedError without putting any play button on the card;
  // automatically resume playback on first user gesture.
  const c2 = videoCards[2];
  mockRectByCard.set(c0, { top: -900, bottom: -270, height: 630, left: 0, right: 390, width: 390 });
  mockRectByCard.set(c2, { top: 100, bottom: 730, height: 630, left: 0, right: 390, width: 390 });
  const blockedErr = new Error("play() blocked");
  blockedErr.name = "NotAllowedError";
  nextPlayReject = blockedErr;
  sandbox._discVideoPlayback.evaluateVisible();
  flushTimers();
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(c2.querySelector(".disc-vid-autoplay-btn"), null, "Must NEVER show a play button overlay on Discover initial video view");
  assert.strictEqual(c2.dataset.autoplayBlocked, "1", "Card must record autoplayBlocked state");

  // First passive user gesture unlocks and auto-starts playback
  const unlockFns = (docListeners.pointerdown || []).slice();
  assert.ok(unlockFns.length > 0, "Must register one-time unlock listener on NotAllowedError");
  for (const fn of unlockFns) fn();
  flushTimers();
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(c2.dataset.autoplayBlocked, "", "Unlock must clear autoplayBlocked state");
  assert.strictEqual(c2.dataset.playing, "1", "Video must autoplay automatically once unlocked");

  // 5. Verify genuine thumbnail success vs unavailable thumbnail (NO SVG replacement!) & post retention
  let loadedThumbs = 0;
  let unavailThumbs = 0;
  let playableVideos = 0;
  let failedVideos = 0;
  for (let i = 0; i < videoCards.length; i++) {
    const card = videoCards[i];
    const thEl = card.querySelector("img.disc-vid-thumb");
    const vEl = card.querySelector("video.disc-vid-el");
    if (i % 2 === 0) {
      thEl.naturalWidth = 720;
      thEl.onload();
      loadedThumbs++;
      vEl.onplaying();
      playableVideos++;
    } else {
      thEl.onerror();
      assert.strictEqual(card.isConnected, true, "Card must stay visible on thumbnail error");
      assert.strictEqual(thEl.style.display, "none", "Broken thumbnail must be hidden, not replaced with fake SVG");
      assert.ok(!String(thEl.src || "").includes("data:image/svg+xml"), "Must NEVER inject SVG data URI");
      assert.strictEqual(vEl.getAttribute("poster"), null, "Broken poster must be cleared");
      unavailThumbs++;

      vEl.setAttribute("src", "/broken/stream.mp4");
      vEl.onerror();
      if (vEl.dataset.triedLowFallback === "1") vEl.onerror();
      if (vEl.dataset.triedCacheBust === "1") vEl.onerror();
      assert.strictEqual(card.isConnected, true, "Card must stay visible on video error");
      assert.ok(card.querySelector(".disc-vid-retry-overlay"), "Must show understated retry state when media fails");
      failedVideos++;
    }
  }

  assert.strictEqual(mockView.querySelectorAll('.card[data-disc-type="video"]').length, videoCards.length, "Zero video cards may disappear");

  const metrics = sandbox._discVideoMgr.getMediaMetrics();
  assert.strictEqual(metrics.validVideoPosts, videoCards.length);
  assert.strictEqual(metrics.successfullyLoadedThumbnails, loadedThumbs);
  assert.strictEqual(metrics.fallbackThumbnails, unavailThumbs);
  assert.strictEqual(metrics.details.thumbFailures, unavailThumbs);
  assert.strictEqual(metrics.details.playbackFailures, failedVideos);

  // markUnavailable with thumb_error or media_error must never remove cards or pool entries
  const poolBefore = sandbox._discVideoMgr.getPool().length;
  sandbox._discVideoMgr.markUnavailable(c0.getAttribute("data-disc-video-id"), "thumb_error");
  sandbox._discVideoMgr.markUnavailable(c0.getAttribute("data-disc-video-id"), "media_error");
  assert.strictEqual(sandbox._discVideoMgr.getPool().length, poolBefore);
  assert.strictEqual(mockView.querySelectorAll('.card[data-disc-type="video"]').length, videoCards.length);
});

test("Discover Video Thumbnail Cache: backend SQLite persists genuine images, serves ETag/304, serves stale on expiry/failure, and never caches SVG", async () => {
  const db = new DatabaseSync(":memory:");
  const migrationSql = fs.readFileSync(path.join(rootDir, "migrations/0013_discover_videos.sql"), "utf-8");
  db.exec(migrationSql);

  const env = {
    DB: {
      prepare(sql) {
        let args = [];
        return {
          bind(...a) {
            args = a.map((x) => (x === undefined ? null : x));
            return this;
          },
          async first(col) {
            const row = db.prepare(sql).get(...args);
            return row ? (col ? row[col] : row) : null;
          },
          async all() {
            return { results: db.prepare(sql).all(...args), success: true };
          },
          async run() {
            const info = db.prepare(sql).run(...args);
            return { success: true, meta: { changes: info.changes } };
          },
        };
      },
    },
  };

  await ensureDiscoverVideosSeeded(env);

  const cacheVid = APPROVED_DISCOVER_VIDEOS[1]?.id || "wm_120312141";
  // Valid minimal 1x1 JPEG bytes
  const fakeJpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
  ]);
  let upstreamCalls = 0;
  const origFetch = globalThis.fetch;

  try {
    // 1. First request misses cache, fetches upstream, stores genuine image
    globalThis.fetch = async () => {
      upstreamCalls++;
      return new Response(fakeJpeg, { status: 200, headers: { "content-type": "image/jpeg" } });
    };
    const r1 = await proxyDiscoverVideoMedia(
      env,
      new Request(`https://procinity.app/api/discover/videos/thumb/${cacheVid}`),
      cacheVid,
      { kind: "thumb" }
    );
    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r1.headers.get("x-procinity-thumb-cache"), "miss");
    assert.strictEqual(r1.headers.get("content-type"), "image/jpeg");
    const etag = r1.headers.get("etag");
    assert.ok(etag, "Cached thumbnail must emit ETag");
    assert.strictEqual(upstreamCalls, 1);

    // 2. Second request serves immediately from SQLite cache without calling upstream
    const r2 = await proxyDiscoverVideoMedia(
      env,
      new Request(`https://procinity.app/api/discover/videos/thumb/${cacheVid}`),
      cacheVid,
      { kind: "thumb" }
    );
    assert.strictEqual(r2.status, 200);
    assert.strictEqual(r2.headers.get("x-procinity-thumb-cache"), "hit");
    assert.strictEqual(upstreamCalls, 1, "Fresh cache hit must avoid upstream fetch");
    const bytes2 = new Uint8Array(await r2.arrayBuffer());
    assert.deepStrictEqual(bytes2, fakeJpeg);

    // 3. Conditional request with matching ETag returns 304 Not Modified
    const r3 = await proxyDiscoverVideoMedia(
      env,
      new Request(`https://procinity.app/api/discover/videos/thumb/${cacheVid}`, {
        headers: { "if-none-match": etag },
      }),
      cacheVid,
      { kind: "thumb" }
    );
    assert.strictEqual(r3.status, 304);

    // 4. Expire cached row and simulate expired upstream URL returning 404 -> proxy serves stale genuine image!
    const pastTs = Date.now() - 24 * 60 * 60 * 1000;
    db.prepare("UPDATE discover_video_thumb_cache SET fetched_at = ?, expires_at = ? WHERE video_id = ?").run(
      pastTs,
      pastTs,
      cacheVid
    );
    globalThis.fetch = async () => {
      upstreamCalls++;
      return new Response("Expired", { status: 404 });
    };
    const r4 = await proxyDiscoverVideoMedia(
      env,
      new Request(`https://procinity.app/api/discover/videos/thumb/${cacheVid}`),
      cacheVid,
      { kind: "thumb" }
    );
    assert.strictEqual(r4.status, 200, "Expired upstream failure must serve stale genuine cached thumbnail");
    assert.strictEqual(r4.headers.get("x-procinity-thumb-cache"), "stale");
    assert.strictEqual(r4.headers.get("content-type"), "image/jpeg");
    assert.deepStrictEqual(new Uint8Array(await r4.arrayBuffer()), fakeJpeg);

    // 5. Simulate upstream returning SVG -> must reject and still serve stale genuine cached image
    globalThis.fetch = async () => new Response("<svg></svg>", { status: 200, headers: { "content-type": "image/svg+xml" } });
    const r5 = await proxyDiscoverVideoMedia(
      env,
      new Request(`https://procinity.app/api/discover/videos/thumb/${cacheVid}?_r=99`),
      cacheVid,
      { kind: "thumb" }
    );
    assert.strictEqual(r5.status, 200);
    assert.strictEqual(r5.headers.get("x-procinity-thumb-cache"), "stale");
    assert.strictEqual(r5.headers.get("content-type"), "image/jpeg");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Service Worker & Client Cache: preserves persistent thumbnail cache, defers video on poor networks, and shows compact non-obscuring retry pill", async () => {
  const swJs = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf-8");
  assert.ok(swJs.includes("procinity-thumbs-v1"), "SW must define dedicated persistent thumbnail cache");
  assert.ok(swJs.includes("/api/discover/videos/thumb/"), "SW must handle Discover video thumbnail route cache-first");
  assert.ok(swJs.includes("svg"), "SW must reject SVG responses from thumbnail cache");

  assert.ok(html.includes("procinity_thumb_cache"), "Client must use persistent IndexedDB thumbnail cache");
  assert.ok(html.includes("captureFirstFrame"), "Client must support genuine canvas first-frame extraction");
  assert.ok(html.includes("window._discThumbCache"), "Client must expose _discThumbCache");
  assert.ok(html.includes("data-orig-src"), "videoCardHTML must preserve canonical source thumbnail URL");
  assert.ok(html.includes('fetchpriority="high"'), "Top video cards must prioritize genuine thumbnail loading");
  assert.ok(html.includes('retryBadge.dataset.compact=thumbVisible?"1":"0"'), "Failed video with genuine thumbnail must render compact non-obscuring retry pill");
});

test("Discover Video Pool: excludes unresolved/placeholder rows with no real media when resolved media exists, preventing black screens", async () => {
  const { getActiveDiscoverVideoPool } = await import("../src/discoverVideos.js");
  const db = new DatabaseSync(":memory:");
  const migrationSql = fs.readFileSync(path.join(rootDir, "migrations/0013_discover_videos.sql"), "utf-8");
  db.exec(migrationSql);

  const env = {
    DB: {
      prepare(sql) {
        let args = [];
        return {
          bind(...a) {
            args = a.map((x) => (x === undefined ? null : x));
            return this;
          },
          async first(col) {
            const row = db.prepare(sql).get(...args);
            return row ? (col ? row[col] : row) : null;
          },
          async all() {
            return { results: db.prepare(sql).all(...args), success: true };
          },
          async run() {
            const info = db.prepare(sql).run(...args);
            return { success: true, meta: { changes: info.changes } };
          },
        };
      },
    },
  };

  await ensureDiscoverVideosSeeded(env);
  const now = Date.now();
  // Insert one resolved creator_personal video AND one unresolved placeholder (Earth & Fire Ceramics)
  db.prepare(
    `INSERT INTO discover_videos
      (id, source_provider, source_title, source_url, caption, category, location,
       thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec,
       author, license_name, license_url, status, business_name, business_category, business_url,
       procinity_business_id, verification_status, verification_source,
       upstream_platform, upstream_post_ref, upstream_video_url, upstream_video_url_low, upstream_thumb_url, upstream_headers,
       failure_count, last_verified_at, created_at, updated_at)
     VALUES
      ('creator_soc_tt_real_ok', 'creator_personal', 'Real', 'https://www.tiktok.com/@ok/video/1', 'Real video', 'Restaurants', 'Kampala',
       '/api/discover/videos/thumb/creator_soc_tt_real_ok', '/api/discover/videos/media/creator_soc_tt_real_ok', '/api/discover/videos/media/creator_soc_tt_real_ok?q=h264', 'video/mp4', 1080, 1920, 20,
       'Real Creator', 'Creator Feed', 'https://procinity.app/discover', 'active', 'Real Creator', 'Restaurants', 'https://procinity.app/discover',
       '', 'verified', 'creator_personal_feed',
       'tiktok', 'https://www.tiktok.com/@ok/video/1', 'https://cdn.example.com/v.mp4', 'https://cdn.example.com/v.mp4', 'https://cdn.example.com/t.jpg', '',
       0, ?1, ?1, ?1),
      ('creator_soc_tt_7740202122232425260', 'creator_personal', 'Placeholder', 'https://www.tiktok.com/@earthandfire_clay/video/7740202122232425260', 'Hand-thrown speckled stoneware mugs', 'Shops', 'Kyoto, Japan',
       '/api/discover/videos/thumb/creator_soc_tt_7740202122232425260', '/api/discover/videos/media/creator_soc_tt_7740202122232425260', '/api/discover/videos/media/creator_soc_tt_7740202122232425260?q=h264', 'video/mp4', 1080, 1920, 37,
       'Earth & Fire Ceramics', 'Creator Feed', 'https://procinity.app/discover', 'active', 'Earth & Fire Ceramics', 'Shops', 'https://procinity.app/discover',
       '', 'verified', 'creator_personal_feed',
       'tiktok', 'https://www.tiktok.com/@earthandfire_clay/video/7740202122232425260', '', '', '', '',
       0, 0, ?1, ?1)`
  ).run(now);

  const pool = await getActiveDiscoverVideoPool(env);
  assert.ok(pool.some((v) => v.id === "creator_soc_tt_real_ok"), "Resolved real video must be served");
  assert.ok(!pool.some((v) => v.id === "creator_soc_tt_7740202122232425260"), "Unresolved placeholder video with zero media must be excluded from Discover feed");
  assert.ok(pool.every((v) => !("_raw_up_thumb" in v) && !("_raw_up_video" in v) && !("_raw_post_ref" in v)), "Must never leak internal upstream fields");

  // Confirm the unresolved row stays intact in DB (not deleted or deactivated)
  const dbRow = db.prepare("SELECT status FROM discover_videos WHERE id = ?").get("creator_soc_tt_7740202122232425260");
  assert.strictEqual(dbRow.status, "active", "Unresolved row must not be deleted or deactivated");

  // Confirm POOL_CACHE_KEY was bumped to invalidate poisoned mobile caches
  assert.ok(html.includes('var POOL_CACHE_KEY="procinity_disc_vid_pool_v12"'), "POOL_CACHE_KEY must be bumped to v12");
});


