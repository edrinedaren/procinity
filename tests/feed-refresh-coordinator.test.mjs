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
  assert.equal(sandbox.window._feedRequestCoordinator.isActive("discover:first"), false, "timed-out requests must not block later refresh attempts");
  assert.equal(request.finish(), true);
});

test("manual Social refresh uses POST/no-store and falls back to a normal read when throttled", async () => {
  const calls = [];
  const sandbox = coordinatorSandbox(async (url, options) => {
    calls.push({ url, options });
    return calls.length === 1 ? { status: 429, ok: false } : { status: 200, ok: true };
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
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "/api/social/refresh?section=community&limit=20");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[1].url, "/api/social/feed?section=community&limit=20");
  assert.equal(calls[1].options.method, "GET");
  assert.equal(calls[1].options.cache, "no-store");
});

test("Discover first-page and pagination requests share coordinator ownership", () => {
  assert.match(html, /begin\("discover:first",30000,/);
  assert.match(html, /begin\("discover:page",30000(?:,|\))/);
  assert.match(html, /requestHandle\.isCurrent\(\)/);
  assert.match(html, /pagingHandle\.isCurrent\(\)/);
  assert.match(html, /cache:"no-store"/);
  const start = html.indexOf("// One refresh entry point for the Discover icon, pull-to-refresh and app resume.");
  const end = html.indexOf("// Next page of the current session.", start);
  const refresh = html.slice(start, end);
  assert.match(refresh, /coord\.cancel\("discover:first","superseded"\)/);
  assert.match(refresh, /(?:window\.)?(?:_feedRequestCoordinator|coord)\.cancel\("discover:page"(?:,"superseded")?\)/);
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
  assert.ok(handler.includes('var activeMainTab=_getActiveMainTab();if(destination===activeMainTab){if(window._refreshActiveFeed)window._refreshActiveFeed("navigation");window.scrollTo(0,0);return}'), "same-main-tab refresh must dispatch without immediately calling render(), including from a subsection");
});

test("navigation, pull-to-refresh and resume use one active-feed entry point", () => {
  assert.match(html, /window\._refreshActiveFeed=function\(source\)/);
  assert.match(html, /_refreshActiveFeed\("navigation"\)/);
  assert.match(html, /_refreshActiveFeed\("pull"\)/);
  assert.match(html, /_refreshActiveFeed\("resume"\)/);
  assert.doesNotMatch(html, /_pxReloading/, "refresh must never lock itself with a permanent reload flag");
  assert.doesNotMatch(html, /if\(st\.requestHandle&&st\.requestHandle\.manualRefresh&&st\.requestHandle\.controller\)return true/, "Discover refresh must not silently ignore user refresh taps");
});


test("site refresh dispatches to real screen data loaders instead of redrawing stale UI", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf('window._pxRegisterRefresh("discover",', start);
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

test("in-app refresh dispatches directly to data loaders while hardReloadApp reloads the page cleanly", () => {
  const start = html.indexOf("window._pxRefresh=function(source){");
  const end = html.indexOf('window._pxRegisterRefresh("discover",', start);
  const dispatcher = html.slice(start, end);
  let reloads = 0;
  let marketRefreshes = 0;
  const sandbox = {
    window: {
      S: { tab: "market", mt: "" },
      location: { reload() { reloads++; } },
      refreshPublicProductsIfStale(force) { if (force) marketRefreshes++; },
      _pxRefreshRegistry: {}
    },
    document: { getElementById() { return null; } },
    console
  };
  vm.runInNewContext(dispatcher, sandbox);
  assert.equal(sandbox.window._pxRefresh("pull"), true);
  assert.equal(marketRefreshes, 1, "manual pull refresh must force the active tab loader");
  assert.equal(reloads, 0, "in-app refresh must not force a full page reload");
  assert.equal(sandbox.window._pxRefresh("navigation"), true);
  assert.equal(marketRefreshes, 2, "subsequent refresh taps must never be blocked");

  const reloadStart = html.indexOf("window.hardReloadApp = function () {");
  const reloadEnd = html.indexOf("\nrender();", reloadStart);
  assert.ok(reloadStart >= 0 && reloadEnd > reloadStart, "hardReloadApp must exist");
  let saved = 0;
  let hardReloads = 0;
  const reloadSandbox = {
    window: {
      _pxSaveActiveView() { saved++; },
      location: { reload() { hardReloads++; } }
    },
    toast() {},
    setTimeout,
    clearTimeout
  };
  vm.runInNewContext(html.slice(reloadStart, reloadEnd), reloadSandbox);
  reloadSandbox.window.hardReloadApp();
  assert.equal(saved, 1, "hardReloadApp must save the active view before reloading");
  assert.equal(hardReloads, 1, "hardReloadApp must perform a standard location.reload()");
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
  const end = html.indexOf('window._pxRegisterRefresh("discover",', start);
  const dispatcher = html.slice(start, end);
  assert.match(dispatcher, /var result=el\._pxRefresh\(\);return result&&typeof result\.then==="function"\?result:result===true;/, "async panel refreshes must be tracked while redraw-only callbacks remain ignored");
  assert.doesNotMatch(dispatcher, /source==="navigation"&&tab==="me"&&mt/, "subsection navigation must not skip open-panel refreshes");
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
