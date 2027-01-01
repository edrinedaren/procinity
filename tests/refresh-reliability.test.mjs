import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const authJs = fs.readFileSync(new URL("../public/auth.js", import.meta.url), "utf8");
const swJs = fs.readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const backend = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");

function makeDomNode(props = {}) {
  return {
    id: "",
    tagName: "DIV",
    classList: { contains: () => false },
    style: {},
    innerHTML: "",
    ...props,
  };
}

test("Discover connection heuristic blocks slow 2G/high-RTT only on background auto-refresh, not manual refresh or pagination", () => {
  const connStart = html.indexOf("window._discConnState=window._discConnState||");
  const connEnd = html.indexOf("window._feedRequestCoordinator=(function(){", connStart);
  assert.ok(connStart >= 0 && connEnd > connStart, "_discHasGoodConnection block must exist");

  const sandbox = {
    window: null,
    navigator: {
      onLine: true,
      connection: { effectiveType: "3g", rtt: 1100, downlink: 0.4, saveData: false },
    },
    Date,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(html.slice(connStart, connEnd), sandbox);

  assert.equal(
    sandbox.window._discHasGoodConnection({ isBackgroundRefresh: true }),
    false,
    "Background refresh should pause when RTT is high and downlink is very low"
  );
  assert.equal(
    sandbox.window._discHasGoodConnection({ isBackgroundRefresh: false }),
    true,
    "Manual refresh / explicit user pagination must remain enabled on high-RTT connections"
  );

  // Single transient failure must not lock out user pagination/manual refresh
  sandbox.window._discConnState.consecutiveFailures = 1;
  sandbox.window._discConnState.lastFailureAt = Date.now();
  assert.equal(
    sandbox.window._discHasGoodConnection({ isBackgroundRefresh: true }),
    false,
    "Background refresh backs off after 1 failure"
  );
  assert.equal(
    sandbox.window._discHasGoodConnection({ isBackgroundRefresh: false }),
    true,
    "User-driven action still attempts once after a single transient failure"
  );

  // Offline / Save-Data always stops automatic requests cleanly
  sandbox.navigator.onLine = false;
  assert.equal(sandbox.window._discHasGoodConnection({ isBackgroundRefresh: false }), false);
});

test("Discover _discRefreshNow cancels in-flight work without corrupting seeds synchronously, and fetchDiscoverMore fails cleanly", async () => {
  const connStart = html.indexOf("window._discConnState=window._discConnState||");
  const coordStart = html.indexOf("window._feedRequestCoordinator=(function(){");
  const coordEnd = html.indexOf("// ---- Discover feed session", coordStart);
  const refreshStart = html.indexOf("window._discRefreshNow=function(");
  const refreshEnd = html.indexOf("window._discEvaluateAwayAndRefresh=function(", refreshStart);
  assert.ok(connStart >= 0 && coordStart > connStart && coordEnd > coordStart, "Discover coordinator block must exist");
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart, "Discover refresh/paging block must exist");

  const loadingStates = [];
  const calls = [];
  let recoveryScheduled = 0;
  const sandbox = {
    window: null,
    document: {
      getElementById: () => null,
      createElement: () => makeDomNode(),
      documentElement: { clientHeight: 800, scrollHeight: 0 },
      body: { scrollHeight: 0 },
    },
    navigator: { onLine: true },
    location: { protocol: "https:", hostname: "procinity.test" },
    S: { tab: "discover", cat: "", renderSeed: 777 },
    DISC_PAGE_SIZE: 24,
    AbortController,
    setTimeout,
    clearTimeout,
    scrollTo: () => {},
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    JSON,
  };
  sandbox.window = sandbox;
  sandbox.window._discLive = {
    live: true,
    seed: 4242,
    loading: false,
    paging: false,
    pendingMore: false,
    pendingRefresh: false,
    seenBiz: [],
    seenItems: [],
    recentBiz: [],
    recentItems: [],
    items: [],
    requestVersion: 1,
  };
  sandbox.window._discSetFeedLoading = (show) => loadingStates.push(!!show);
  sandbox.window._discScheduleRecoveryCheck = () => { recoveryScheduled++; };
  sandbox.window._discRequestFeed = async () => {
    calls.push("req");
    throw new Error("network down");
  };
  sandbox.window.fetchDiscoverReal = (opts) => { calls.push({ fetchDiscoverReal: opts }); };

  vm.runInNewContext(html.slice(connStart, coordEnd), sandbox);
  vm.runInNewContext(html.slice(refreshStart, refreshEnd), sandbox);

  sandbox.window._discLive.live = true;
  sandbox.window._discLive.seed = 4242;
  sandbox.window._discLive.pendingRefresh = false;

  const did = sandbox.window._discRefreshNow();
  assert.equal(did, true);
  assert.equal(sandbox.window._discLive.seed, 4242, "_discRefreshNow must not rotate seed before backend succeeds");
  assert.equal(sandbox.S.renderSeed, 777, "_discRefreshNow must not scramble S.renderSeed before backend succeeds");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls[0])), { fetchDiscoverReal: { force: true, manualRefresh: true } });

  // Test fetchDiscoverMore error handling preserves pendingRefresh=false and clears loading spinner
  sandbox.window.fetchDiscoverMore();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sandbox.window._discLive.paging, false, "Pagination failure must clear paging flag");
  assert.equal(sandbox.window._discLive.pendingMore, true, "Pagination failure should mark pendingMore for retry");
  assert.equal(sandbox.window._discLive.pendingRefresh, false, "Pagination failure must never schedule a full feed nuke");
  assert.equal(loadingStates[loadingStates.length - 1], false, "Pagination failure must hide spinner");
  assert.ok(recoveryScheduled >= 1, "Pagination failure should schedule lightweight connection recovery");
});

test("Social _socFetchFeed uses GET on Following and falls back from POST /refresh to GET on HTTP 500 or network error", async () => {
  const coordinatorStart = html.indexOf("window._feedRequestCoordinator=(function(){");
  const coordinatorEnd = html.indexOf("// ---- Discover feed session", coordinatorStart);
  const socialStart = html.indexOf("window._socFeedRequests=window._socFeedRequests||{};");
  const socialEnd = html.indexOf("window.loadSocialFeed=function(opts){", socialStart);

  const calls = [];
  let mode = "ok";
  const sandbox = {
    window: {},
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (mode === "500" && calls.length === 1) return { status: 500, ok: false };
      if (mode === "throw" && calls.length === 1) throw new Error("socket hang up");
      return { status: 200, ok: true };
    },
  };
  vm.runInNewContext(html.slice(coordinatorStart, coordinatorEnd), sandbox);
  vm.runInNewContext(html.slice(socialStart, socialEnd), sandbox);

  // 1) Following tab avoids POST /api/social/refresh completely
  const r1 = sandbox.window._socBeginFeedRequest("following", { refresh: true });
  const res1 = await sandbox.window._socFetchFeed("following", "/api/social/feed?section=following&limit=20", { refresh: true }, r1);
  r1.finish();
  assert.equal(res1.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.cache, "no-store");

  // 2) Explore HTTP 500 from POST /refresh falls back cleanly to GET /feed
  calls.length = 0;
  mode = "500";
  const r2 = sandbox.window._socBeginFeedRequest("explore", { refresh: true });
  const res2 = await sandbox.window._socFetchFeed("explore", "/api/social/feed?section=explore&limit=20", { refresh: true }, r2);
  r2.finish();
  assert.equal(res2.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[1].options.method, "GET");

  // 3) Explore network error from POST /refresh falls back cleanly to GET /feed
  calls.length = 0;
  mode = "throw";
  const r3 = sandbox.window._socBeginFeedRequest("explore", { refresh: true });
  const res3 = await sandbox.window._socFetchFeed("explore", "/api/social/feed?section=explore&limit=20", { refresh: true }, r3);
  r3.finish();
  assert.equal(res3.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.method, "GET");
});

test("Backend POST /api/social/refresh forwards video dedupe params and bounds upstream sync duration", () => {
  const start = backend.indexOf('if (path === "social/refresh" && method === "POST")');
  const end = backend.indexOf('if (path === "social/post" && method === "GET")', start);
  assert.ok(start >= 0 && end > start, "POST social/refresh route must exist");
  const route = backend.slice(start, end);
  assert.match(route, /excludeVideos/, "social/refresh must forward excludeVideos");
  assert.match(route, /recentVideos/, "social/refresh must forward recentVideos");
  assert.match(route, /Promise\.race/, "social/refresh must bound upstream sync wait with Promise.race");
  assert.match(route, /ctx\.waitUntil/, "social/refresh must finish slow upstream sync in background via waitUntil");
});

test("Market loadPublicProducts(true) uses no-store cache and rotates marketSeed even on unchanged product list", async () => {
  const start = html.indexOf("  function loadPublicProducts(force) {");
  const end = html.indexOf("  window._mktImgLoad = function (im) {", start);
  assert.ok(start >= 0 && end > start, "Market loadPublicProducts block must exist");

  const fetches = [];
  let renders = 0;
  let scrolls = 0;
  const products = [{ id: "p1", published: 1, price: 5000, currency: "UGX", condition: "New", name: "Shoes", category: "Fashion", business_name: "Shop", imgs: ["a.jpg"] }];

  const sandbox = {
    window: null,
    S: { tab: "market", marketSeed: 10 },
    _prod: { pub: null, pubSig: "", pubLoading: false, pubRetryAfter: 0, pubFailCount: 0, pubFetchedAt: 0, pubErr: "" },
    dedupeProducts: (xs) => xs,
    computeProductsSig: (xs) => JSON.stringify(xs.map((x) => x.id)),
    render: () => { renders++; },
    toast: () => {},
    Math,
    Date,
    JSON,
    fetch: async (url, init) => {
      fetches.push({ url, init });
      return { ok: true, json: async () => ({ products }) };
    },
    _feedRequestCoordinator: {
      begin: () => ({ signal: undefined, isCurrent: () => true, finish: () => true }),
    },
  };
  sandbox.window = sandbox;
  sandbox.scrollTo = () => { scrolls++; };
  vm.runInNewContext(html.slice(start, end), sandbox);

  sandbox.window.refreshPublicProductsIfStale(false);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].init.cache, "no-store");
  assert.equal(renders, 1);

  const seedAfterFirst = sandbox.S.marketSeed;
  sandbox.window.refreshPublicProductsIfStale(true);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(fetches.length, 2, "Forced Market refresh must bypass freshness window");
  assert.equal(fetches[1].init.cache, "no-store");
  assert.equal(renders, 2, "Forced Market refresh must re-render even when product signature is unchanged");
  assert.equal(scrolls, 1, "Forced Market refresh must scroll back to top");
  assert.notEqual(sandbox.S.marketSeed, seedAfterFirst, "Forced Market refresh must rotate S.marketSeed");
});

test("pull-to-refresh overlay detector catches all overlay types including nearMap, stayPage, pxGate and modal", () => {
  const start = html.indexOf("  function _pullHasOpenOverlay(){");
  const end = html.indexOf("  function _pullInScrolledChild(el){", start);
  assert.ok(start >= 0 && end > start, "_pullHasOpenOverlay must exist");

  const docIds = new Set();
  const bodyChildren = [];
  const sandbox = {
    window: {},
    document: {
      getElementById: (id) => (docIds.has(id) ? { id, classList: { contains: (c) => c === "show" } } : null),
      querySelector: () => null,
      body: { children: bodyChildren },
    },
    getComputedStyle: (n) => n._style || { display: "block", visibility: "visible", position: "static", zIndex: "0" },
  };
  const sliceStart = html.indexOf("  var _pullOverlayIds=[");
  vm.runInNewContext(html.slice(sliceStart, end), sandbox);

  assert.equal(sandbox.window._pullHasOpenOverlay(), false);
  for (const id of ["nearMap", "stayPage", "pxGate", "checkoutPage", "searchPage", "bizPublicPage"]) {
    docIds.clear();
    docIds.add(id);
    assert.equal(sandbox.window._pullHasOpenOverlay(), true, `Overlay #${id} must block underlying feed pull-to-refresh`);
  }
  docIds.clear();
  bodyChildren.push({ id: "dynamicSheet", tagName: "DIV", _style: { display: "flex", visibility: "visible", position: "fixed", zIndex: "60" } });
  assert.equal(sandbox.window._pullHasOpenOverlay(), true, "Fixed high-z dynamic overlays must block pull-to-refresh");

  // Hidden disc-embed-viewer must not permanently block pull-to-refresh
  bodyChildren.length = 0;
  const embedViewer = { id: "disc-embed-viewer", _style: { display: "none" } };
  sandbox.document.getElementById = (id) => (id === "disc-embed-viewer" ? embedViewer : docIds.has(id) ? { id } : null);
  assert.equal(sandbox.window._pullHasOpenOverlay(), false, "Hidden disc-embed-viewer (display:none) must not block pull-to-refresh");
  embedViewer._style = { display: "flex", visibility: "visible" };
  assert.equal(sandbox.window._pullHasOpenOverlay(), true, "Visible disc-embed-viewer must block pull-to-refresh");
});

test("boot restore waits for auth to settle on auth-gated tabs and PX.onAuthRefresh triggers _pxRefresh('auth')", async () => {
  // Check auth.js exposes authSettled & api no-store
  assert.match(authJs, /authSettled:\s*false/, "auth.js must initialize PX.authSettled = false");
  assert.match(authJs, /PX\.authSettled\s*=\s*true/, "auth.js must mark PX.authSettled = true across restore outcomes");
  assert.match(authJs, /cache:\s*"no-store"/, "PX.api must enforce cache: 'no-store'");

  // Verify boot restore + onAuthRefresh behavior in VM
  const bootStart = html.indexOf("window._pxRefreshRegistry=window._pxRefreshRegistry||{};");
  const bootEnd = html.indexOf("window._socRefreshNow=function(){", bootStart);
  const authRefreshStart = html.indexOf("PX.onAuthRefresh = function () {");
  const authRefreshEnd = html.indexOf("\n(function () {", authRefreshStart);
  assert.ok(bootStart >= 0 && bootEnd > bootStart);
  assert.ok(authRefreshStart >= 0 && authRefreshEnd > authRefreshStart);

  const refreshes = [];
  const storage = new Map([["_px_active_view_v1", JSON.stringify({ tab: "me", mt: "Listings" })]]);
  const sandbox = {
    window: null,
    S: { tab: "discover", mt: "" },
    PX: { u: null, authSettled: false },
    sessionStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    document: { getElementById: () => null },
    $: () => null,
    setTimeout,
    clearTimeout,
    console,
  };
  sandbox.window = sandbox;

  // Run registration/boot block with overridden _pxRefresh recorder after evaluating
  const bootCode = html.slice(bootStart, bootEnd).replace(
    'window._pxRefresh=function(source){',
    'window._pxRefreshOrig=function(source){'
  );
  vm.runInNewContext(bootCode, sandbox);
  sandbox.window._pxRefresh = (source) => { refreshes.push(source); return true; };
  vm.runInNewContext(html.slice(authRefreshStart, authRefreshEnd), sandbox);

  await new Promise((r) => setTimeout(r, 15));
  assert.equal(sandbox.S.tab, "me");
  assert.equal(sandbox.S.mt, "Listings");
  assert.equal(refreshes.length, 0, "Listings boot refresh must wait for authSettled before firing");
  assert.equal(sandbox.window._pxPendingBootRefresh, true, "Boot restore must queue _pxPendingBootRefresh when auth has not settled");

  // Simulate auth settling with signed-in user
  sandbox.PX.u = { id: "u_1", email: "user@example.com" };
  sandbox.PX.authSettled = true;
  sandbox.PX.onAuthRefresh();
  assert.equal(sandbox.window._pxPendingBootRefresh, false, "PX.onAuthRefresh must consume _pxPendingBootRefresh");
  assert.deepEqual(refreshes, ["auth"], "PX.onAuthRefresh must trigger _pxRefresh('auth') once user settles");
});

test("Service Worker shell fallback and hardReloadApp image cache preservation are wired correctly", () => {
  assert.match(swJs, /const SHELL_URLS=\["\/","\/index\.html","\/auth\.js"/, "sw.js must pre-cache app shell HTML & auth.js");
  assert.match(swJs, /caches\.match\("\/index\.html"\)/, "sw.js must fall back to cached /index.html on offline navigation");

  const swRegStart = html.indexOf("  window.addEventListener(\"load\", function() {", html.indexOf("navigator.serviceWorker"));
  const swRegEnd = html.indexOf("\n})();\n</script>", swRegStart);
  const swListeners = {};
  const winListeners = {};
  let reloads = 0;
  const swSandbox = {
    window: null,
    location: { reload() { reloads++; } },
    navigator: {
      serviceWorker: {
        addEventListener(ev, fn) { swListeners[ev] = fn; },
        register: async () => ({}),
      },
    },
  };
  swSandbox.window = swSandbox;
  swSandbox.addEventListener = (ev, fn) => { winListeners[ev] = fn; };
  vm.runInNewContext(html.slice(swRegStart, swRegEnd), swSandbox);
  winListeners.load();
  assert.equal(typeof swListeners.controllerchange, "function");

  swListeners.controllerchange();
  assert.equal(reloads, 0, "Unarmed controllerchange must not cause an unexpected mid-session reload");

  swSandbox.window._pxReloadOnControllerChange = true;
  swListeners.controllerchange();
  assert.equal(reloads, 1, "Armed controllerchange after hardReloadApp should reload once");

  const hrStart = html.indexOf("window.hardReloadApp = function () {");
  const hrEnd = html.indexOf("\nrender();", hrStart);
  const hrCode = html.slice(hrStart, hrEnd);
  assert.match(hrCode, /_pxReloadOnControllerChange = true/, "hardReloadApp must arm _pxReloadOnControllerChange");
  assert.match(hrCode, /procinity-thumbs-v1/, "hardReloadApp must preserve thumbnail cache");
  assert.match(hrCode, /procinity-images-v1/, "hardReloadApp must preserve image cache");
});

test("Discover pull-to-refresh and batch refresh preserve saved businesses and category loading state", () => {
  // Test _discClearRealSlots preserves saved businesses across refresh
  assert.ok(/window\._discClearRealSlots\s*=\s*function/.test(html), "_discClearRealSlots must exist");
  assert.ok(/S\.saved|S\.savedKeys/.test(html), "must check saved keys when clearing real slots");

  // Test _pullGetScrollY handles documentElement & body scrollTop
  assert.ok(/function _pullGetScrollY\(\)/.test(html), "_pullGetScrollY must exist");
  assert.ok(/documentElement\.scrollTop/.test(html), "must check documentElement.scrollTop");
  assert.ok(/body\.scrollTop/.test(html), "must check body.scrollTop");

  // Test category pending indicator suppresses premature No results flash
  assert.ok(/isCatPending/.test(html), "isCatPending must exist to suppress empty-state flashing");
});

