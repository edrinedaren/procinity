import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

test("all inline frontend scripts remain syntactically valid", () => {
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  const inline = scripts.filter((m) => !/\\bsrc\\s*=/.test(m[1]) && m[2].trim());
  assert.ok(inline.length >= 5, "expected the page's inline JavaScript bundles");
  inline.forEach((m, i) => {
    assert.doesNotThrow(() => new vm.Script(m[2], { filename: `public/index.html:inline-${i + 1}` }));
  });
});

test("Social refresh requests cancel superseded work and reject stale owners", () => {
  const start = html.indexOf("window._socFeedRequests=window._socFeedRequests||{};");
  const end = html.indexOf("window.loadSocialFeed=function(opts){", start);
  assert.ok(start >= 0 && end > start, "shared Social request coordinator must exist");
  const sandbox = { window: {}, AbortController, setTimeout, clearTimeout, fetch: async () => ({ ok: true }) };
  vm.runInNewContext(html.slice(start, end), sandbox);
  const first = sandbox.window._socBeginFeedRequest("explore");
  const firstController = first.controller;
  const second = sandbox.window._socBeginFeedRequest("explore");
  assert.equal(firstController.signal.aborted, true, "new refresh must abort the older request");
  assert.equal(first.isCurrent(), false, "older response must no longer own the feed");
  assert.equal(second.isCurrent(), true, "newest request must own the feed");
  second.finish();
  assert.equal(second.isCurrent(), true, "finishing does not invalidate the current result");
});

test("manual Social refresh uses the dedicated server refresh endpoint with no-store", async () => {
  const start = html.indexOf("window._socFeedRequests=window._socFeedRequests||{};");
  const end = html.indexOf("window.loadSocialFeed=function(opts){", start);
  const calls = [];
  const sandbox = {
    window: {},
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async (url, options) => { calls.push({ url, options }); return { ok: true }; }
  };
  vm.runInNewContext(html.slice(start, end), sandbox);
  const request = sandbox.window._socBeginFeedRequest("community");
  await sandbox.window._socFetchFeed("community", "/api/social/feed?section=community&limit=20", { refresh: true }, request);
  request.finish();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/social/refresh?section=community&limit=20");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.cache, "no-store");
});

test("Discover refresh cancels stale first-page and pagination requests", () => {
  const start = html.indexOf("window._discRefreshNow=function(){");
  const end = html.indexOf("// Next page of the current session.", start);
  assert.ok(start >= 0 && end > start);
  const refresh = html.slice(start, end);
  assert.match(refresh, /st\\.requestController\\.abort/);
  assert.match(refresh, /st\\.pagingController\\.abort/);
  assert.match(refresh, /st\\.loading=false/);
  assert.match(refresh, /st\\.paging=false/);
  assert.match(html, /window\\._socRefreshNow=function\\(\\)/);
  assert.match(html, /window\\._socRefreshNow\\(\\)/);
});
