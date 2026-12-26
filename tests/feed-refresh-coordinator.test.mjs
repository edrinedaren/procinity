import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const backend = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const coordinatorStart = html.indexOf("window._feedRequestCoordinator=(function(){");
const coordinatorEnd = html.indexOf("// ---- Discover feed session", coordinatorStart);
const socialStart = html.indexOf("window._socFeedRequests=window._socFeedRequests||{};");
const socialEnd = html.indexOf("window.loadSocialFeed=function(opts){", socialStart);
assert.ok(coordinatorStart >= 0 && coordinatorEnd > coordinatorStart, "shared feed coordinator must exist");
assert.ok(socialStart >= 0 && socialEnd > socialStart, "Social must use the shared coordinator");

function coordinatorSandbox(fetchImpl = async () => ({ ok: true })) {
  const sandbox = { window: {}, AbortController, setTimeout, clearTimeout, fetch: fetchImpl };
  vm.runInNewContext(html.slice(coordinatorStart, coordinatorEnd), sandbox);
  return sandbox;
}

test("all inline frontend scripts remain syntactically valid", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const inline = scripts.filter((m) => !/\bsrc\s*=/.test(m[1]) && m[2].trim());
  assert.ok(inline.length >= 5, "expected the page's inline JavaScript bundles");
  inline.forEach((m, i) => {
    assert.doesNotThrow(() => new vm.Script(m[2], { filename: `public/index.html:inline-${i + 1}` }));
  });
});

test("shared coordinator aborts superseded work and rejects stale owners", () => {
  const sandbox = coordinatorSandbox();
  const coordinator = sandbox.window._feedRequestCoordinator;
  const first = coordinator.begin("social:explore", 1000);
  const second = coordinator.begin("social:explore", 1000);
  assert.equal(first.signal.aborted, true, "new request must abort the older request");
  assert.equal(first.isCurrent(), false, "older response must lose ownership");
  assert.equal(second.isCurrent(), true, "newest request must own the feed");
  assert.equal(first.finish(), false, "stale request must not finish the current request");
  assert.equal(second.finish(), true);
  assert.equal(second.controller, null, "finishing clears the active controller");
  assert.equal(second.isCurrent(), true, "finishing keeps the completed result current");
});

test("coordinator timeout aborts a stalled request and remains safely finishable", async () => {
  const sandbox = coordinatorSandbox();
  const request = sandbox.window._feedRequestCoordinator.begin("discover:first", 10);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(request.signal.aborted, true, "timeout must abort the stalled request");
  assert.equal(request.isCurrent(), true, "timeout must not allow an old response to take ownership");
  assert.equal(request.finish(), true);
});

test("manual Social refresh makes one uncached refresh request without a throttled GET downgrade", async () => {
  const calls = [];
  const sandbox = coordinatorSandbox(async (url, options) => {
    calls.push({ url, options });
    return { status: 429, ok: false };
  });
  vm.runInNewContext(html.slice(socialStart, socialEnd), sandbox);
  const request = sandbox.window._socBeginFeedRequest("community", { refresh: true });
  const response = await sandbox.window._socFetchFeed(
    "community",
    "/api/social/feed?section=community&limit=20",
    { refresh: true },
    request
  );
  request.finish();
  assert.equal(response.status, 429);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/social/refresh?section=community&limit=20");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.cache, "no-store");
  assert.doesNotMatch(backend, /limit\(env,\s*"social_refresh:/, "manual Social refresh must not be blocked by a per-IP cooldown");
});

test("Discover manual refresh has no failure cooldown or delayed retry timer", () => {
  assert.doesNotMatch(html, /_discScheduleRecoveryCheck/);
  assert.doesNotMatch(html, /lastFailureAt<30000|lastSlowAt<30000|lastAttemptAt\)<15000/);
  const start = html.indexOf("window._discNoteFailure=function(opts){");
  const end = html.indexOf("// Starts a NEW feed session", start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(html.slice(start, end), /setTimeout|ScheduleRecovery/);
});

test("pull gesture blocks visible modals and scrolled inner panels but not an inner panel at its top", () => {
  const start = html.indexOf("window._pxPullGestureBlocked=function(target){");
  const end = html.indexOf("  document.addEventListener(\"touchstart\"", start);
  assert.ok(start >= 0 && end > start, "pull gesture guard must be available");
  const guard = html.slice(start, end);
  const sandbox = {
    window: { getComputedStyle(el) { return el.style || { overflowY: "visible", display: "block", visibility: "visible" }; } },
    document: { body: {}, querySelector() { return null; } }
  };
  vm.runInNewContext(guard, sandbox);
  const panel = { parentElement: sandbox.document.body, scrollHeight: 500, clientHeight: 200, scrollTop: 0, style: { overflowY: "auto" } };
  assert.equal(sandbox.window._pxPullGestureBlocked(panel), false, "an inner panel at its top may start a downward refresh");
  panel.scrollTop = 40;
  assert.equal(sandbox.window._pxPullGestureBlocked(panel), true, "a scrolled inner panel keeps its own scroll gesture");
  panel.scrollTop = 0;
  sandbox.document.querySelector = () => ({ hidden: false, getAttribute: () => null, style: { display: "block", visibility: "visible" } });
  assert.equal(sandbox.window._pxPullGestureBlocked(panel), true, "an open modal blocks page refresh");
});

test("app resume refreshes immediately after returning from the background", () => {
  assert.match(html, /else if\(window\._pxHiddenAt\)\{/);
  assert.match(html, /if\(ev&&ev\.persisted&&window\._pxHiddenAt\)\{/);
  assert.doesNotMatch(html, /_pxHiddenAt&&Date\.now\(\)-window\._pxHiddenAt>=30000/);
});

test("Reload app saves the active screen and performs a standard reload without changing the URL", () => {
  const start = html.indexOf("window.hardReloadApp = function () {");
  const end = html.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start);
  const body = html.slice(start, end + 3);
  let saved = 0, reloaded = 0;
  const sandbox = { window: { _pxSaveActiveView() { saved++; } }, location: { reload() { reloaded++; } } };
  vm.runInNewContext(body, sandbox);
  sandbox.window.hardReloadApp();
  assert.equal(saved, 1);
  assert.equal(reloaded, 1);
  assert.doesNotMatch(body, /searchParams|location\.replace|location\.href/);
  const swStart = html.indexOf("if (isDevPreview || isFramed)");
  const swEnd = html.indexOf('window.addEventListener("load"', swStart);
  assert.ok(swStart >= 0 && swEnd > swStart);
  assert.doesNotMatch(html.slice(swStart, swEnd), /searchParams\.set\("_r"/);
});

test("Discover first-page and pagination requests share coordinator ownership", () => {
  assert.match(html, /begin\("discover:first",30000\)/);
  assert.match(html, /begin\("discover:page",30000\)/);
  assert.match(html, /requestHandle\.isCurrent\(\)/);
  assert.match(html, /pagingHandle\.isCurrent\(\)/);
  assert.match(html, /cache:"no-store"/);
  const start = html.indexOf("window._discRefreshNow=function(){");
  const end = html.indexOf("// Next page of the current session.", start);
  const refresh = html.slice(start, end);
  assert.match(refresh, /_feedRequestCoordinator\.cancel\("discover:first"\)/);
  assert.match(refresh, /_feedRequestCoordinator\.cancel\("discover:page"\)/);
});

test("Social GET fallback returns the same video fields as manual refresh", () => {
  const start = backend.indexOf('if (path === "social/feed" && method === "GET")');
  const end = backend.indexOf('if (path === "social/status" && method === "GET")', start);
  assert.ok(start >= 0 && end > start, "Social GET route must be present");
  const route = backend.slice(start, end);
  assert.match(route, /videos: data\.videos \|\| \[\]/);
  assert.match(route, /videoRollout: data\.videoRollout \|\| null/);
  assert.match(route, /videoHasMore: !!data\.videoHasMore/);
});

test("re-tapping the active Discover or Social nav starts refresh without immediately re-rendering away its indicator", () => {
  const navStart = html.indexOf('$("nav").innerHTML=');
  const navEnd = html.indexOf("window.hasValidCoords=function", navStart);
  assert.ok(navStart >= 0 && navEnd > navStart, "navigation handler must be present");
  const handler = html.slice(navStart, navEnd);
  assert.ok(handler.includes('destination===S.tab&&window._refreshActiveFeed&&window._refreshActiveFeed("navigation")){window.scrollTo(0,0);return}'), "same-tab refresh must not immediately call render()");
});

test("navigation, pull-to-refresh and resume use one active-feed entry point", () => {
  assert.match(html, /window\._refreshActiveFeed=function\(source\)/);
  assert.match(html, /_refreshActiveFeed\("navigation"\)/);
  assert.match(html, /_refreshActiveFeed\("pull"\)/);
  assert.match(html, /_refreshActiveFeed\("resume"\)/);
  assert.match(html, /requestHandle\.manualRefresh=!!opts\.manualRefresh/);
  assert.match(html, /requestHandle\.controller/);
});


test("site refresh dispatches to real screen data loaders instead of redrawing stale UI", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf("window._pxRegisterRefresh("discover"", start);
  assert.ok(start >= 0 && end > start, "central refresh dispatcher must exist");
  const dispatcher = html.slice(start, end);
  assert.doesNotMatch(dispatcher, /render\(\)\s*;\s*return true/, "render-only fallback must never report a successful refresh");
  assert.match(dispatcher, /refreshPublicProductsIfStale\(true\)/, "Market refresh must force a fresh product request");
  assert.match(dispatcher, /loadPremInfo\(\{fromRender:true\}\)/, "Profile refresh must reload account status");
  assert.match(dispatcher, /fetchBkCategory\(bucket,\{manual:true\}\)/, "Bookings refresh must force the active category");
  assert.match(dispatcher, /loadWorkJobs\(true\)/, "Work refresh must force jobs");
  assert.match(dispatcher, /loadWorkFreelance\(true\)/, "Freelance refresh must force freelance jobs");
  assert.match(dispatcher, /loadStudies\(true\)/, "Learning studies refresh must force new data");
  assert.match(dispatcher, /loadLearnCourses\(true\)/, "Learning courses refresh must force new data");
  assert.match(dispatcher, /loadAdminDashboard/, "Admin overview must reload analytics");
  assert.match(dispatcher, /loadAdminAlgorithm/, "Admin algorithm and Cards must reload their source data");
  assert.match(dispatcher, /loadTableBookings\(true\)/, "Bookings must reload the user's current bookings");
  assert.match(dispatcher, /_adminVideosOpen/, "Admin Videos must have its own refresh route");
  assert.match(dispatcher, /loadAdminVideos\(\)/, "Admin Videos must reload its source data");
  assert.match(dispatcher, /loadExchangeRates\(true\)/, "Shopping currency must reload exchange rates");
  assert.match(dispatcher, /_prodRetryMy\(\)/, "Listings must reload owned products and businesses");
  assert.match(dispatcher, /_bizRetryMy\(\)/, "Business management must reload owned businesses");
  assert.match(dispatcher, /loadCourseLessonContent\(state\.learnCourseId,state\.learnLessonId,true\)/, "Learning classroom must reload the active lesson content");
  assert.match(dispatcher, /refreshOpenPanels/, "Open detail panels must refresh their own data");
  assert.match(dispatcher, /if\(state\.learnCourseId\)/, "Learning course detail must be distinguished from the catalogue");
  assert.match(dispatcher, /if\(state\.learnSection==="studies"\)/, "Learning studies must use the studies section value used by the UI");

});

test("manual refresh dispatches to the active screen loader without reloading the document", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf("window._pxRegisterRefresh("discover"", start);
  const dispatcher = html.slice(start, end);
  assert.equal(dispatcher.includes("location.reload("), false, "manual refresh must not bypass screen data loaders");
  for (const tab of ["discover", "me"]) {
    let calls = 0;
    let reloads = 0;
    const sandbox = {
      window: {
        S: { tab, mt: "" },
        location: { reload() { reloads++; } },
        _pxRefreshRegistry: { [tab]() { calls++; return true; } }
      },
      document: { getElementById() { return null; } },
      console
    };
    vm.runInNewContext(dispatcher, sandbox);
    assert.equal(sandbox.window._pxRefresh("pull"), true, tab + " pull refresh should dispatch successfully");
    assert.equal(calls, 1, tab + " must invoke its registered data loader");
    assert.equal(reloads, 0, tab + " refresh must not reload the document");
  }
});

test("manual Market refresh forces a fresh product request", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf("window._pxRegisterRefresh("discover"", start);
  const dispatcher = html.slice(start, end);
  let calls = 0;
  const sandbox = {
    window: {
      S: { tab: "market", mt: "" },
      _pxRefreshRegistry: {},
      refreshPublicProductsIfStale(force) { assert.equal(force, true); calls++; }
    },
    document: { getElementById() { return null; } },
    console
  };
  vm.runInNewContext(dispatcher, sandbox);
  assert.equal(sandbox.window._pxRefresh("pull"), true);
  assert.equal(calls, 1, "Market must bypass its ordinary freshness window");
});

test("Market manual refresh bypasses the normal freshness window", () => {
  const start = html.indexOf("window.refreshPublicProductsIfStale = function (force)");
  const end = html.indexOf("window._mktImgLoad", start);
  assert.ok(start >= 0 && end > start, "Market freshness handler must support forced refresh");
  const handler = html.slice(start, end);
  assert.match(handler, /if \(force \|\|/);
  assert.match(handler, /loadPublicProducts\(true\)/);
});

test("open panels count as refreshed only when their callback starts a real data reload", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf("window._pxRegisterRefresh("discover"", start);
  const dispatcher = html.slice(start, end);
  assert.match(dispatcher, /return el\._pxRefresh\(\)===true/, "redraw-only panel callbacks must not count as a refresh");
  const productStart = html.indexOf('o._pxRefresh=function(){', html.indexOf('function openItem('));
  const productEnd = html.indexOf('};', productStart);
  assert.ok(productStart >= 0 && productEnd > productStart);
  assert.doesNotMatch(html.slice(productStart, productEnd), /fetch\(/, "product detail's local price/heart redraw is not a data refresh");
  const businessStart = html.indexOf('o._pxRefresh = function () {', html.indexOf('window.openRegisteredBusiness = function'));
  const businessEnd = html.indexOf("\n    };", businessStart);
  assert.ok(businessStart >= 0 && businessEnd > businessStart);
  assert.match(html.slice(businessStart, businessEnd), /cache: "no-store"/, "public business detail must bypass cached reads");
  assert.match(html.slice(businessStart, businessEnd), /return true;/, "network-backed business detail refresh must report that it started");
});
