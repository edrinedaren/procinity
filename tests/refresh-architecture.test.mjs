import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const authJs = fs.readFileSync(new URL("../public/auth.js", import.meta.url), "utf8");
const swJs = fs.readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

function makeCoordinatorSandbox(extra = {}) {
  const coordStart = html.indexOf("window._feedRequestCoordinator=(function(){");
  const coordEnd = html.indexOf("// ---- Discover feed session", coordStart);
  assert.ok(coordStart >= 0 && coordEnd > coordStart, "coordinator + indicator block must exist");
  const docNodes = new Map();
  const makeNode = (id = "") => ({
    id,
    attributes: new Map(),
    style: {},
    innerHTML: "",
    firstChild: null,
    parentNode: null,
    setAttribute(k, v) { this.attributes.set(k, String(v)); },
    insertBefore(child) {
      this.firstChild = child;
      child.parentNode = this;
    },
    removeChild(child) {
      if (this.firstChild === child) this.firstChild = null;
      child.parentNode = null;
      if (child.id) docNodes.delete(child.id);
    },
  });
  const viewNode = makeNode("view");
  docNodes.set("view", viewNode);

  const sandbox = {
    window: null,
    document: {
      getElementById: (id) => docNodes.get(id) || null,
      createElement: () => {
        const n = makeNode();
        return n;
      },
    },
    AbortController,
    setTimeout,
    clearTimeout,
    Promise,
    Date,
    Math,
    Object,
    Array,
    String,
    Number,
    JSON,
    console,
    encodeURIComponent,
    ...extra,
  };
  sandbox.window = sandbox;
  const originalCreate = sandbox.document.createElement;
  sandbox.document.createElement = () => {
    const n = originalCreate();
    return new Proxy(n, {
      set(target, prop, val) {
        target[prop] = val;
        if (prop === "id" && val) docNodes.set(String(val), target);
        return true;
      },
    });
  };
  vm.runInNewContext(html.slice(coordStart, coordEnd), sandbox);
  return { sandbox, docNodes };
}

test("_feedRequestCoordinator supports onCancel hooks, timeout, track/whenIdle, and ref-counted indicators", async () => {
  const { sandbox, docNodes } = makeCoordinatorSandbox();
  const coord = sandbox.window._feedRequestCoordinator;

  let cancelCount = 0;
  let timeoutCount = 0;
  const r1 = coord.begin("work:jobs", 200, { onCancel: () => { cancelCount++; } });
  const r2 = coord.begin("work:jobs", 200);
  assert.equal(cancelCount, 1, "superseding must fire previous request onCancel once");
  assert.equal(r1.signal.aborted, true);
  assert.equal(r1.isCurrent(), false);
  assert.equal(r2.isCurrent(), true);

  // Late handle.onCancel after superseding doesn't re-run cancel on r2
  let r2Cancelled = 0;
  r2.onCancel = () => { r2Cancelled++; };
  r2.finish(true);
  assert.equal(r2Cancelled, 0, "finish(true) must not trigger onCancel");
  assert.equal(coord.getState("work:jobs").status, "success");

  // Timeout sets isTimedOut and fires onTimeout
  const rTimeout = coord.begin("slow:key", 15, { onTimeout: () => { timeoutCount++; } });
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(rTimeout.signal.aborted, true);
  assert.equal(rTimeout.isTimedOut(), true);
  assert.equal(timeoutCount, 1);
  assert.equal(coord.getState("slow:key").status, "timeout");

  // track + whenIdle (including 2-arg and 3-arg compatibility)
  let resolved = false;
  const pTracked = coord.track("panel:a", new Promise((r) => setTimeout(() => { resolved = true; r("ok"); }, 20)));
  await coord.whenIdle(["panel:a"]);
  assert.equal(resolved, true);
  assert.equal(await pTracked, "ok");

  // cancelPrefix cancels matching keys only
  coord.begin("biz:panel:posts:1", 5000);
  coord.begin("biz:panel:reviews:1", 5000);
  coord.begin("other:key", 5000);
  assert.equal(coord.cancelPrefix("biz:panel:"), 2);
  assert.equal(coord.isActive("biz:panel:posts:1"), false);
  assert.equal(coord.isActive("other:key"), true);
  coord.cancelAll();

  // Ref-counted status indicator stays alive until final token ends
  sandbox.window._pxIndicatorBegin("t1", "Step 1");
  sandbox.window._pxIndicatorBegin("t2", "Step 2");
  assert.ok(docNodes.get("pxRefreshStatus"), "indicator banner should appear");
  sandbox.window._pxIndicatorEnd("t1");
  assert.ok(docNodes.get("pxRefreshStatus"), "indicator must remain while t2 is active");
  sandbox.window._pxIndicatorEnd("t2");
  assert.equal(docNodes.get("pxRefreshStatus"), undefined, "indicator hides after final token ends");
});

test("auth.js enforces no-store API calls, handles AbortError cleanly, clears failed config promise, and revalidates offline boot on online", async () => {
  const storage = new Map([["px_user", JSON.stringify({ id: "u1", email: "user@example.com", name: "User" })]]);
  const listeners = {};
  let configCalls = 0;
  let meCalls = 0;
  let authRefreshCount = 0;
  let failConfigOnce = true;

  const doc = {
    readyState: "complete",
    visibilityState: "visible",
    head: { appendChild() {} },
    body: { appendChild() {}, removeAttribute() {} },
    documentElement: { appendChild() {} },
    getElementById: () => null,
    createElement: () => ({
      id: "",
      textContent: "",
      setAttribute() {},
      removeAttribute() {},
      remove() {},
      isConnected: true,
    }),
    addEventListener() {},
  };

  const sandbox = {
    window: null,
    document: doc,
    navigator: { onLine: true, userAgent: "Test" },
    location: { reload() {}, hostname: "procinity.test" },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Promise,
    Date,
    Object,
    Array,
    String,
    Number,
    JSON,
    console,
    fetch: async (url, init) => {
      assert.equal(init.cache, "no-store", `fetch ${url} must use cache: no-store`);
      if (url === "/api/config") {
        configCalls++;
        if (failConfigOnce) {
          failConfigOnce = false;
          throw new Error("temporary config error");
        }
        return { ok: true, status: 200, json: async () => ({ googleClientId: "gid-1" }) };
      }
      if (url === "/api/me") {
        meCalls++;
        if (meCalls === 1) {
          return { ok: false, status: 0, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => ({ user: { id: "u1", email: "user@example.com", name: "User" }, state: {} }) };
      }
      if (url === "/api/slow") {
        return new Promise((_, reject) => {
          if (init && init.signal) {
            init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
          }
        });
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    render() {},
    toast() {},
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = (ev, fn) => {
    listeners[ev] = listeners[ev] || [];
    listeners[ev].push(fn);
  };
  sandbox.removeEventListener = (ev, fn) => {
    listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn);
  };

  vm.runInNewContext(authJs, sandbox);
  sandbox.PX.onAuthRefresh = () => { authRefreshCount++; };
  await new Promise((r) => setTimeout(r, 320));

  // Initial boot used fallback offline user and scheduled online listener
  assert.equal(sandbox.PX.authSettled, true);
  assert.equal(sandbox.PX.offline, true);
  assert.equal(typeof sandbox.PX.revalidateSession, "function");
  assert.ok(listeners.online && listeners.online.length >= 1, "online listener should be registered for offline boot recovery");

  // Triggering online event revalidates /api/me and clears PX.offline
  for (const fn of [...listeners.online]) await fn();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sandbox.PX.offline, false, "revalidateSession must clear PX.offline when /api/me succeeds");
  assert.ok(authRefreshCount >= 1, "successful revalidation triggers signedIn -> PX.onAuthRefresh");

  // PX.api handles AbortSignal cleanly
  const ctrl = new AbortController();
  const pendingAbort = sandbox.PX.api("GET", "slow", null, { signal: ctrl.signal });
  ctrl.abort();
  const abortedRes = await pendingAbort;
  assert.equal(abortedRes.ok, false);
  assert.equal(abortedRes.aborted, true);
  assert.equal(configCalls >= 2, true, "loadConfig retries cleanly after failure");
});

test("Service Worker uses valid procinity cache version and portable fetchWithTimeout", () => {
  assert.match(swJs, /const V="procinity-v\d+";/);
  assert.match(swJs, /function fetchWithTimeout\(req,opts,ms\)/);
  assert.doesNotMatch(swJs, /AbortSignal\.timeout/, "must not rely on non-universal AbortSignal.timeout");
  assert.match(swJs, /u\.pathname\.startsWith\("\/api\/"\)\)return;/);
});

test("Work loadWorkJobs and loadWorkFreelance supersede hung requests when force=true and clean up on slow/error/abort", async () => {
  const { sandbox } = makeCoordinatorSandbox({
    S: { tab: "me", mt: "Work", wt: 0 },
    $: () => null,
    render: () => {},
    toast: () => {},
  });
  const wkStart = html.indexOf("var _wk={loaded:false");
  const wkFrEnd = html.indexOf("function frCardsHTML", wkStart);
  const wkJobsStart = html.indexOf("window.loadWorkJobs=function(force){");
  const wkJobsEnd = html.indexOf("window.wkSetRegion=function", wkJobsStart);
  assert.ok(wkStart >= 0 && wkFrEnd > wkStart && wkJobsStart >= 0 && wkJobsEnd > wkJobsStart);

  let mode = "hang";
  let resolveHung;
  const calls = [];
  sandbox.window.fetch = (url, init) => {
    calls.push({ url, init });
    if (mode === "hang") {
      return new Promise((resolve, reject) => {
        resolveHung = () => resolve({ ok: true, json: async () => ({ jobs: [{ id: "stale" }] }) });
        if (init && init.signal) {
          init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        }
      });
    }
    return Promise.resolve({ ok: true, json: async () => ({ jobs: [{ id: "fresh-job" }], sources: [], last_sync_at: 99 }) });
  };

  vm.runInNewContext(html.slice(wkStart, wkFrEnd) + "\n" + html.slice(wkJobsStart, wkJobsEnd), sandbox);

  // Start initial request that hangs
  const p1 = sandbox.window.loadWorkJobs(false);
  assert.equal(sandbox._wk.loading, true);
  assert.equal(p1._pxStarted, true);

  // Forced refresh must supersede the stuck loading flag and abort old signal
  mode = "fresh";
  const p2 = sandbox.window.loadWorkJobs(true);
  assert.equal(calls[0].init.signal.aborted, true, "loadWorkJobs(true) must abort hung in-flight request");
  assert.equal(p2._pxStarted, true);
  await p2;
  assert.equal(sandbox._wk.loading, false);
  assert.equal(sandbox._wk.jobs[0].id, "fresh-job");

  // Even if the hung resolver tried resolving later, stale owner is rejected
  resolveHung();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sandbox._wk.jobs[0].id, "fresh-job", "late stale Work response must never overwrite newer jobs");

  // Repeat for Freelance
  mode = "hang";
  const pf1 = sandbox.window.loadWorkFreelance(false);
  assert.equal(sandbox._fr.loading, true);
  assert.equal(pf1._pxStarted, true);
  mode = "fresh";
  const pf2 = sandbox.window.loadWorkFreelance(true);
  assert.equal(pf2._pxStarted, true);
  await pf2;
  assert.equal(sandbox._fr.loading, false);
  assert.equal(sandbox._fr.jobs[0].id, "fresh-job");
});

test("Bookings loadTableBookings & Premium/Admin loaders supersede stuck loading flags cleanly", async () => {
  const { sandbox } = makeCoordinatorSandbox({
    S: { tab: "me", mt: "Bookings", myTableBookings: [] },
    PX: { u: { id: "u1", is_admin: true } },
    $: () => null,
    render: () => {},
    toast: () => {},
    _tableViewerKey: () => "u:u1",
  });

  const tbStart = html.indexOf("window._tableBookingsLoaded = false;");
  const tbEnd = html.indexOf("window.openTableConfirmPage = function", tbStart);
  const premStart = html.indexOf("function _premRequest(method, path, body, reqOpts){");
  const premEnd = html.indexOf("window.openAdminAccounts = function(){", premStart);
  assert.ok(tbStart >= 0 && tbEnd > tbStart && premStart >= 0 && premEnd > premStart);

  let hangMode = true;
  const abortedSignals = [];
  sandbox.window.fetch = (url, init) => {
    if (hangMode) {
      return new Promise((_, reject) => {
        if (init && init.signal) {
          init.signal.addEventListener("abort", () => {
            abortedSignals.push(url);
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }
      });
    }
    if (url.includes("bookings/tables")) {
      return Promise.resolve({ ok: true, json: async () => ({ bookings: [{ id: "b1", restaurant_name: "Cafe", guests: 2, booking_date: "2026-12-30", booking_time: "19:00" }] }) });
    }
    if (url.includes("premium/info")) {
      return Promise.resolve({ ok: true, json: async () => ({ is_premium: true, is_admin: true }) });
    }
    return Promise.resolve({ ok: true, json: async () => ({ ok: true, items: [], videos: [], accounts: [], payments: [] }) });
  };

  vm.runInNewContext(html.slice(tbStart, tbEnd) + "\n" + html.slice(premStart, premEnd), sandbox);

  // Stuck Bookings table request superseded by force=true
  sandbox.window.loadTableBookings(false);
  assert.equal(sandbox.window._tableBookingsLoading, true);
  hangMode = false;
  const pTbl = sandbox.window.loadTableBookings(true);
  assert.ok(abortedSignals.some((u) => u.includes("bookings/tables")), "forced table bookings refresh must abort hung request");
  await pTbl;
  assert.equal(sandbox.window._tableBookingsLoading, false);
  assert.equal(sandbox.window.S.myTableBookings[0].id, "b1");

  // Stuck _premLoading superseded during _pxRefreshing / force
  hangMode = true;
  sandbox.window.loadPremInfo({ fromRender: true });
  assert.equal(sandbox.window._premLoading, true);
  assert.equal(sandbox.window.loadPremInfo({ fromRender: true }), false, "non-forced duplicate premInfo skips when active");
  hangMode = false;
  sandbox.window._pxRefreshing = true;
  const pPrem = sandbox.window.loadPremInfo({ fromRender: true });
  sandbox.window._pxRefreshing = false;
  assert.equal(pPrem._pxStarted, true);
  await pPrem;
  assert.equal(sandbox.window._premLoading, false);
  assert.equal(sandbox.window._premInfo.is_premium, true);

  // Admin loaders supersede stuck flags when force=true
  for (const [fn, flag] of [
    [() => sandbox.window.loadAdminAlgorithm(true), "_adminAlgorithmLoading"],
    [() => sandbox.window.loadAdminPosts(true), "_adminPostsLoading"],
    [() => sandbox.window.loadAdminVideos(true), "_adminVideosLoading"],
    [() => sandbox.window.loadAdminDashboard(true), "_adminDashLoading"],
    [() => sandbox.window.loadAdminAccounts(1, "", true), "_adminAccountsLoading"],
  ]) {
    sandbox.window[flag] = true; // simulate stuck loading flag
    const p = fn();
    assert.equal(p._pxStarted, true, `${flag} must not block forced refresh`);
    await p;
    assert.equal(sandbox.window[flag], false, `${flag} must clear after completion`);
  }
});

test("Central _pxRefresh reports false when nothing starts, holds batch indicator across concurrent loaders, and handles overlays", async () => {
  const { sandbox, docNodes } = makeCoordinatorSandbox({
    S: { tab: "me", mt: "Admin" },
    _adminPostsOpen: true,
    _pxRefreshRegistry: {},
  });

  const dispStart = html.indexOf("window._pxRefreshRegistry=window._pxRefreshRegistry||{};");
  const dispEnd = html.indexOf('window._pxRegisterRefresh("discover",', dispStart);
  assert.ok(dispStart >= 0 && dispEnd > dispStart);
  vm.runInNewContext(html.slice(dispStart, dispEnd), sandbox);

  let rPosts, rVideos, rAlgo;
  sandbox.window.loadAdminPosts = () => { const p = new Promise((r) => { rPosts = r; }); p._pxStarted = true; return p; };
  sandbox.window.loadAdminVideos = () => { const p = new Promise((r) => { rVideos = r; }); p._pxStarted = true; return p; };
  sandbox.window.loadAdminAlgorithm = () => { const p = new Promise((r) => { rAlgo = r; }); p._pxStarted = true; return p; };

  assert.equal(sandbox.window._pxRefresh("pull"), true);
  assert.ok(docNodes.get("pxRefreshStatus"), "batch indicator starts immediately");
  rPosts(true);
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(docNodes.get("pxRefreshStatus"), "indicator remains visible while Admin Videos and Algorithm are still running");
  rVideos(true);
  rAlgo(true);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(docNodes.get("pxRefreshStatus"), undefined, "indicator closes cleanly once all batch promises settle");

  // Returns false when loader declines to start (e.g. guest Following tab / unavailable loader)
  sandbox.window.S = { tab: "people", mt: "" };
  sandbox.window.loadSocialPersonnel = () => false;
  assert.equal(sandbox.window._pxRefresh("pull"), false, "_pxRefresh must return false when loader skips or cannot start");

  // Newly wired overlay panel (e.g. socPostPage) triggers panel refresh and reports true
  let detailRefreshed = 0;
  docNodes.set("socPostPage", {
    id: "socPostPage",
    _pxRefresh() { detailRefreshed++; return true; },
  });
  sandbox.window.S = { tab: "videos", mt: "" };
  assert.equal(sandbox.window._pxRefresh("manual"), true);
  assert.equal(detailRefreshed, 1);
});

test("Exchange Rates, Learning, Businesses, Listings and Social abort/supersede cleanly on forced refresh", async () => {
  const { sandbox } = makeCoordinatorSandbox({
    S: { tab: "me", mt: "ShopCur" },
    PX: { u: { id: "u1" } },
    CUR_MAP: { USD: 1, UGX: 1, EUR: 1, GBP: 1 },
    $: () => null,
    render: () => {},
    toast: () => {},
    localStorage: { getItem: () => null, setItem: () => {} },
    refreshPriceViews: () => {},
    dedupeProducts: (x) => x,
    refreshLearningUI: () => {},
  });

  // Load Exchange Rates + Businesses + Products + Learning
  const fxStart = html.indexOf("function loadExchangeRates(force){");
  const fxEnd = html.indexOf("function canConvertCur(", fxStart);
  const bizStart = html.indexOf("  function loadPublicBusinesses(force) {");
  const bizEnd = html.indexOf("  function renderDirListHTML()", bizStart);
  const prodStart = html.indexOf("  function loadMyProducts(force) {");
  const prodEnd = html.indexOf("  window.marketGridHTML = function ()", prodStart);
  const lrnStudiesStart = html.indexOf("window._std = window._std ||");
  const lrnStudiesEnd = html.indexOf("window.setStudyTopic = function", lrnStudiesStart);
  assert.ok(fxStart >= 0 && fxEnd > fxStart);
  assert.ok(bizStart >= 0 && bizEnd > bizStart);
  assert.ok(prodStart >= 0 && prodEnd > prodStart);
  assert.ok(lrnStudiesStart >= 0 && lrnStudiesEnd > lrnStudiesStart);

  sandbox._fx = { loading: false, rates: null, updatedAt: 0, err: "" };
  sandbox._biz = { dir: null, dirKey: "", dirTime: 0, dirLoading: false, dirErr: "", my: null, myUid: null, myLoading: false, myErr: "", cat: "All", q: "" };
  sandbox._prod = { my: null, myUid: null, myLoading: false, myErr: "", biz: null, bizUid: null, bizLoading: false, bizErr: "" };

  const abortedUrls = [];
  let hang = true;
  sandbox.window.fetch = (url, init) => {
    if (hang) {
      return new Promise((_, reject) => {
        if (init && init.signal) {
          init.signal.addEventListener("abort", () => {
            abortedUrls.push(url);
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }
      });
    }
    return Promise.resolve({
      ok: true,
      json: async () => ({ rates: Object.fromEntries(Array.from({ length: 55 }, (_, i) => [i === 0 ? "USD" : `C${i}`, 1])), businesses: [{ id: "biz1" }], products: [{ id: "prod1" }], studies: [{ id: "study1" }] }),
    });
  };
  sandbox.window.PX.api = (m, path, b, opts) => {
    return sandbox.window.fetch("/api/" + path, { signal: opts && opts.signal }).then((r) => r.json().then((d) => ({ ok: r.ok, d })));
  };

  vm.runInNewContext(
    html.slice(fxStart, fxEnd) + "\n" +
    html.slice(bizStart, bizEnd) + "\nwindow._loadedProds=(function(){" + html.slice(prodStart, prodEnd) + "\nwindow.loadMyProducts=loadMyProducts;window.loadOwnerBusinesses=loadOwnerBusinesses;})();\n" +
    html.slice(lrnStudiesStart, lrnStudiesEnd),
    sandbox
  );

  // Forced Exchange Rate supersedes hung call
  sandbox.window.loadExchangeRates(false);
  sandbox.window.loadPublicBusinesses(false);
  sandbox.window.loadMyBusinesses(false);
  sandbox.window.loadMyProducts(false);
  sandbox.window.loadStudies(false);
  assert.equal(sandbox._fx.loading, true);
  assert.equal(sandbox._biz.dirLoading, true);
  assert.equal(sandbox._prod.myLoading, true);
  assert.equal(sandbox._std.loading, true);

  hang = false;
  await Promise.all([
    sandbox.window.loadExchangeRates(true),
    sandbox.window.loadPublicBusinesses(true),
    sandbox.window.loadMyBusinesses(true),
    sandbox.window.loadMyProducts(true),
    sandbox.window.loadStudies(true),
  ]);

  assert.equal(abortedUrls.length, 5, "all 5 hung screen requests must be aborted when superseded");
  assert.equal(sandbox._fx.loading, false);
  assert.equal(sandbox._biz.dirLoading, false);
  assert.equal(sandbox._biz.myLoading, false);
  assert.equal(sandbox._prod.myLoading, false);
  assert.equal(sandbox._std.loading, false);
});
