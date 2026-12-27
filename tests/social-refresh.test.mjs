import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

function makeDomNode(tag = "div", byId = new Map()) {
  let _innerHTML = "";
  const children = [];
  const attrs = new Map();
  let proxy;
  const node = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    id: "",
    dataset: {},
    style: { cssText: "" },
    scrollTop: 0,
    offsetHeight: 49,
    children,
    classList: { contains: () => false },
    get firstChild() { return children[0] || null; },
    setAttribute(k, v) {
      attrs.set(String(k), String(v));
      if (k === "id") {
        node.id = String(v);
        byId.set(node.id, proxy);
      }
    },
    getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
    appendChild(child) {
      if (child && child.parentNode && child.parentNode !== proxy && typeof child.parentNode.removeChild === "function") {
        child.parentNode.removeChild(child);
      }
      if (child && child.id) byId.set(String(child.id), child);
      children.push(child);
      if (child) child.parentNode = proxy;
      return child;
    },
    insertBefore(child, ref) {
      if (child && child.parentNode && child.parentNode !== proxy && typeof child.parentNode.removeChild === "function") {
        child.parentNode.removeChild(child);
      }
      if (child && child.id) byId.set(String(child.id), child);
      const idx = ref ? children.indexOf(ref) : 0;
      if (idx >= 0) children.splice(idx, 0, child);
      else children.unshift(child);
      if (child) child.parentNode = proxy;
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      if (child && child.id && byId.get(child.id) === child) byId.delete(child.id);
      if (child) child.parentNode = null;
      return child;
    },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    get innerHTML() {
      if (children.length) return children.map((c) => c.innerHTML || c._rawHtml || "").join("");
      return _innerHTML;
    },
    set innerHTML(v) {
      const s = String(v || "");
      _innerHTML = s;
      for (const oldChild of children) {
        if (oldChild && oldChild.id && byId.get(oldChild.id) === oldChild) byId.delete(oldChild.id);
      }
      children.length = 0;
      if (s) {
        children.push({
          tagName: "DIV",
          nodeType: 1,
          parentNode: proxy,
          get innerHTML() { return s; },
        });
      }
    },
  };
  proxy = new Proxy(node, {
    set(target, prop, val) {
      target[prop] = val;
      if (prop === "id" && val) byId.set(String(val), proxy);
      return true;
    },
  });
  return proxy;
}

function buildSocialHarness(fetchImpl) {
  const byId = new Map();
  const makeNode = (id, tag = "div") => {
    const n = makeDomNode(tag, byId);
    if (id) { n.id = id; byId.set(id, n); }
    return n;
  };
  const viewEl = makeNode("view");
  const appEl = makeNode("app");
  const navEl = makeNode("nav");
  makeNode("chips");
  const qEl = makeNode("q", "input");
  qEl.value = "";
  makeNode("cartBtn", "button");
  makeNode("cartChip", "div");
  navEl.children.push(
    Object.assign(makeNode("", "button"), { dataset: { t: "discover" }, onclick: null }),
    Object.assign(makeNode("", "button"), { dataset: { t: "market" }, onclick: null }),
    Object.assign(makeNode("", "button"), { dataset: { t: "me" }, onclick: null }),
    Object.assign(makeNode("", "button"), { dataset: { t: "profile" }, onclick: null }),
  );

  const docListeners = {};
  const winListeners = {};
  const toasts = [];
  const scrolls = [];
  let fakeNow = Date.now();

  const doc = {
    visibilityState: "visible",
    documentElement: { clientHeight: 800, scrollHeight: 0 },
    body: Object.assign(makeNode("body"), { children: [appEl, navEl] }),
    getElementById: (id) => byId.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeDomNode(tag, byId),
    addEventListener: (ev, fn) => {
      docListeners[ev] = docListeners[ev] || [];
      docListeners[ev].push(fn);
    },
  };

  const coordStart = html.indexOf("window._feedRequestCoordinator=(function(){");
  const coordEnd = html.indexOf("// ---- Discover feed session", coordStart);
  const resumeStart = html.indexOf("  function _pxResumeActiveTab(elapsedMs){");
  const resumeEnd = html.indexOf("  var _discScrollTimer=null;", resumeStart);
  const postTabStart = html.indexOf("function newPersSeed(){");
  const postTabEnd = html.indexOf("function postIc(d){", postTabStart);
  const socStateStart = html.indexOf("window._soc={");
  const socStateEnd = html.indexOf("function socVideoCardHTML(v){", socStateStart);
  const socIndStart = html.indexOf("window._socRefreshTokens=window._socRefreshTokens||{};");
  const socDispEnd = html.indexOf("// Preserve active navigation state across real browser reloads", socIndStart);
  const socRefreshStart = html.indexOf("window._socRefreshNow=function(){");
  const socRefreshEnd = html.indexOf("window.setSocialFeedMode=function(", socRefreshStart);
  const commViewStart = html.indexOf("function commList(){");
  const commViewEnd = html.indexOf("var CTOP=[", commViewStart);
  const pickFieldStart = html.indexOf("function pickField(x,el){");
  const persViewEnd = html.indexOf("function buildPlaceholderExploreHTML(", pickFieldStart);
  const feedViewStart = html.indexOf("function feedView(){");
  const meViewEnd = html.indexOf("\n(function(){\n  function getVisitorId()", feedViewStart);
  const navStart = html.indexOf("var RAT=[");
  const navEnd = html.indexOf("window.hasValidCoords=function", navStart);

  const socRenderKeyStart = html.indexOf('  var _socSkipRebuild=false,_curSocKey=""');
  const socRenderKeyEnd = html.indexOf("  if(!_discSkipRebuild&&window._discPauseAllVideos)", socRenderKeyStart);
  const socRenderApplyStart = html.indexOf("  }else if(onSocialNow){");
  const socRenderApplyEnd = html.indexOf("  }else if(onBizNow&&_bizSkipRebuild){", socRenderApplyStart);

  for (const [name, idx] of [
    ["coord", coordStart], ["coordEnd", coordEnd],
    ["resume", resumeStart], ["resumeEnd", resumeEnd],
    ["postTab", postTabStart], ["postTabEnd", postTabEnd],
    ["socState", socStateStart], ["socStateEnd", socStateEnd],
    ["socInd", socIndStart], ["socDispEnd", socDispEnd],
    ["socRefresh", socRefreshStart], ["socRefreshEnd", socRefreshEnd],
    ["commView", commViewStart], ["commViewEnd", commViewEnd],
    ["pickField", pickFieldStart], ["persViewEnd", persViewEnd],
    ["feedView", feedViewStart], ["meViewEnd", meViewEnd],
    ["nav", navStart], ["navEnd", navEnd],
    ["socRenderKey", socRenderKeyStart], ["socRenderKeyEnd", socRenderKeyEnd],
    ["socRenderApply", socRenderApplyStart], ["socRenderApplyEnd", socRenderApplyEnd],
  ]) {
    assert.ok(idx >= 0, `Missing code marker: ${name}`);
  }

  class FakeDate extends Date {
    static now() { return fakeNow; }
  }
  const sandbox = {
    window: null,
    document: doc,
    navigator: { onLine: true },
    location: { reload() {} },
    localStorage: { getItem: () => null, setItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    AbortController,
    setTimeout,
    clearTimeout,
    Promise,
    Date: FakeDate,
    Math,
    Object,
    Array,
    String,
    Number,
    JSON,
    console,
    encodeURIComponent,
    isFinite,
    $: (id) => byId.get(id) || null,
    S: { tab: "me", mt: "", ft: 1, q: "", cq: "", field: null, follow: {}, liked: {}, pl: {}, pc: {}, blocked: {} },
    PX: { u: { id: "u_1", name: "Tester" }, authSettled: true },
    COLORS: ["#111", "#222", "#333", "#444", "#555", "#666"],
    toast: (m) => toasts.push(String(m)),
    scrollTo: (x, y) => scrolls.push([x, y]),
    scrollY: 0,
    pageYOffset: 0,
    esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    readCJ: () => ({}),
    externalPostCard: (x) => `<article class="soc-ext-card" data-id="${x.id}"><b>${x.author_name || ""}</b><p>${x.content || x.title || ""}</p><span>${x.orig_likes || 0}</span></article>`,
    mapProcinityBusinessPost: (u) => `<article class="soc-proc-card" data-id="${u.id}"><p>${u.content || ""}</p></article>`,
    socVideoCardHTML: (v) => `<article class="soc-vid-card" data-id="${v.id}"><p>${v.title || ""}</p></article>`,
    externalCommPost: (x) => `<article class="soc-comm-card" data-id="${x.id}"><b>${x.community_name || ""}</b><p>${x.content || x.title || ""}</p></article>`,
    persProfileCard: (p) => `<article class="soc-pers-card" data-id="${p.id}"><b>${p.name}</b></article>`,
    commDiscover: () => ((sandbox._soc.commCommunities || []).map((c) => `<div class="comm-dir-card" data-id="${c.id}">${c.name}</div>`).join("") || "<div>No communities</div>"),
    dCardExt: (c) => `<div>${c.name}</div>`,
    socSafeUrl: (u) => u || "",
    socInitials: (n) => String(n || "P")[0] || "P",
    _discEvaluateAwayAndRefresh: () => false,
    _discPauseAllVideos: () => {},
    _discSetBgAt: () => {},
    fetch: fetchImpl,
    addEventListener: (ev, fn) => {
      winListeners[ev] = winListeners[ev] || [];
      winListeners[ev].push(fn);
    },
  };
  sandbox.window = sandbox;

  const renderWrapper = `
function render(){
  var v=$("view"),h="";
  var onSocialNow=S.tab==="me"&&!S.mt;
  var _discSkipRebuild=true,_mktSkipRebuild=false,_curMktKey="";
${html.slice(socRenderKeyStart, socRenderKeyEnd)}
  if(!_socSkipRebuild)h=meView();
  if(false){
${html.slice(socRenderApplyStart, socRenderApplyEnd)}
  }else{v.innerHTML=h;}
}
window.render=render;
`;

  const navClickStart = html.indexOf('Array.prototype.forEach.call($("nav").children,function(b){b.onclick=') + 66;
  const navClickEnd = html.indexOf("});\nwindow.hasValidCoords", navStart);
  assert.ok(navClickStart > 66 && navClickEnd > navClickStart);

  vm.runInNewContext(
    html.slice(coordStart, coordEnd) + "\n" +
    html.slice(socStateStart, socStateEnd) + "\n" +
    html.slice(socIndStart, socDispEnd) + "\n" +
    html.slice(socRefreshStart, socRefreshEnd) + "\n" +
    html.slice(postTabStart, postTabEnd) + "\n" +
    html.slice(commViewStart, commViewEnd) + "\n" +
    html.slice(pickFieldStart, persViewEnd) + "\n" +
    html.slice(feedViewStart, meViewEnd) + "\n" +
    renderWrapper + "\n" +
    html.slice(resumeStart, resumeEnd) + "\n" +
    `Array.prototype.forEach.call($("nav").children,function(b){b.onclick=${html.slice(navClickStart, navClickEnd)}});`,
    sandbox
  );

  return {
    sandbox,
    byId,
    viewEl,
    navEl,
    doc,
    docListeners,
    winListeners,
    toasts,
    scrolls,
    advanceTime: (ms) => { fakeNow += ms; },
  };
}

test("Social manual, pull-to-refresh, nav re-tap, and subtab re-tap refresh Explore, Following, Communities & Personnel and update #view even with matching boundary IDs", async () => {
  const calls = [];
  let version = 1;
  const { sandbox, byId, viewEl, navEl, docListeners } = buildSocialHarness(async (url, init) => {
    calls.push({ url, method: (init && init.method) || "GET", cache: init && init.cache, signal: init && init.signal });
    const u = String(url);
    if (u.includes("section=following")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          mode: "external",
          authenticated: true,
          followingCount: 1,
          items: [{ id: "fol_1", author_name: "Followed Biz", content: `Following post v${version}`, published_ts: 1000 }],
          userPosts: [],
          videos: [],
          hasMore: false,
          nextOffset: 1,
          total: 1,
        }),
      };
    }
    if (u.includes("section=community")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          mode: "external",
          items: [{ id: "cpost_1", community_id: "c1", community_name: "Founders", content: `Community update v${version}` }],
          communities: [{ id: "c1", name: `Founders Hub v${version}`, members_count: 50 }],
          hasMore: false,
          nextOffset: 1,
          total: 1,
        }),
      };
    }
    if (u.includes("section=personnel")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          mode: "external",
          profiles: [{ id: "pers_1", name: `Sarah K v${version}`, profession: "Design" }],
          seed: `seed_v${version}`,
          hasMore: false,
          nextOffset: 1,
          total: 1,
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        mode: "external",
        items: [
          { id: "exp_top", author_name: "Top Co", content: `Top post v${version}`, orig_likes: 10 + version },
          { id: "exp_bot", author_name: "Bot Co", content: `Bottom post v${version}`, orig_likes: 5 },
        ],
        userPosts: [],
        videos: [],
        hasMore: true,
        nextOffset: 2,
        total: 10,
        last_sync_at: 1000 * version,
      }),
    };
  });

  await sandbox.window.loadSocialFeed({ q: "" });
  assert.match(viewEl.innerHTML, /Top post v1/);
  assert.equal(sandbox._soc.loading, false);

  version = 2;
  const startedManual = sandbox.window._pxRefresh("manual");
  assert.equal(startedManual, true);
  assert.ok(byId.get("socRefreshStatus"), "#socRefreshStatus must appear while refreshing Social");
  sandbox.window.render();
  assert.ok(byId.get("socRefreshStatus"), "#socRefreshStatus must survive mid-refresh render()");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(byId.get("socRefreshStatus"), undefined, "#socRefreshStatus must disappear when refresh completes");
  assert.match(viewEl.innerHTML, /Top post v2/, "Visible Social DOM must update even when first/last IDs match");
  assert.equal(calls.at(-1).method, "POST");
  assert.match(calls.at(-1).url, /^\/api\/social\/refresh\?/);

  version = 3;
  docListeners.touchstart.forEach((fn) => fn({ touches: [{ clientY: 10, clientX: 50 }], target: viewEl }));
  docListeners.touchmove.forEach((fn) => fn({ touches: [{ clientY: 95, clientX: 52 }], cancelable: true, preventDefault() {} }));
  docListeners.touchend.forEach((fn) => fn({}));
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.match(viewEl.innerHTML, /Top post v3/, "Pull-to-refresh on Social must fetch and render v3");

  version = 4;
  navEl.children[2].onclick();
  assert.ok(byId.get("socRefreshStatus"), "Nav re-tap must keep #socRefreshStatus visible");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.match(viewEl.innerHTML, /Top post v4/, "Nav re-tap on Social must fetch and render v4");

  version = 5;
  sandbox.window.postTab(1);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.match(viewEl.innerHTML, /Top post v5/, "Subtab re-tap on Explore must fetch and render v5");

  sandbox.window.S.ft = 0;
  version = 6;
  assert.equal(sandbox.window._pxRefresh("pull"), true);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:following"]);
  assert.match(viewEl.innerHTML, /Following post v6/);

  sandbox.window.S.ft = 2;
  version = 7;
  assert.equal(sandbox.window._pxRefresh("pull"), true);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:community"]);
  assert.match(viewEl.innerHTML, /Community update v7/);

  sandbox.window.S.ft = 3;
  version = 8;
  assert.equal(sandbox.window._pxRefresh("pull"), true);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:personnel"]);
  assert.match(viewEl.innerHTML, /Sarah K v8/);
});

test("Returning to app refreshes Social after 30s away without a 5-minute lockout", async () => {
  let reqCount = 0;
  const { sandbox, doc, docListeners, winListeners, advanceTime } = buildSocialHarness(async () => {
    reqCount++;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        mode: "external",
        items: [{ id: `p_${reqCount}`, author_name: "Author", content: `Resume item ${reqCount}` }],
        userPosts: [],
        videos: [],
        hasMore: false,
        nextOffset: 1,
        total: 1,
      }),
    };
  });

  await sandbox.window.loadSocialFeed({ q: "" });
  assert.equal(reqCount, 1);

  doc.visibilityState = "hidden";
  docListeners.visibilitychange.forEach((fn) => fn());
  advanceTime(2000);
  doc.visibilityState = "visible";
  docListeners.visibilitychange.forEach((fn) => fn());
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(reqCount, 1);

  doc.visibilityState = "hidden";
  docListeners.visibilitychange.forEach((fn) => fn());
  advanceTime(35000);
  doc.visibilityState = "visible";
  docListeners.visibilitychange.forEach((fn) => fn());
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(reqCount, 2, "Social must refresh when returning after 35s away");

  doc.visibilityState = "hidden";
  docListeners.visibilitychange.forEach((fn) => fn());
  advanceTime(45000);
  doc.visibilityState = "visible";
  docListeners.visibilitychange.forEach((fn) => fn());
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(reqCount, 3, "Social must not be locked out for 5 minutes between resume refreshes");

  advanceTime(10000);
  winListeners.pageshow.forEach((fn) => fn({ persisted: true }));
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(reqCount, 4, "Persisted pageshow resume must refresh Social");
});

test("Superseding running or hung Social requests keeps new loading state intact, aborts old signals, and blocks stale out-of-order responses", async () => {
  let reqIdx = 0;
  let resolveReq1, resolveReq2;
  const abortedSignals = [];
  const { sandbox, byId, viewEl } = buildSocialHarness((url, init) => {
    const idx = ++reqIdx;
    return new Promise((resolve, reject) => {
      if (init && init.signal) {
        init.signal.addEventListener("abort", () => {
          abortedSignals.push(idx);
          if (idx === 1) return;
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        });
      }
      if (idx === 1) resolveReq1 = () => resolve({ ok: true, status: 200, json: async () => ({ ok: true, mode: "external", items: [{ id: "stale_1", content: "STALE RESPONSE 1" }], userPosts: [], videos: [], hasMore: false }) });
      if (idx === 2) resolveReq2 = () => resolve({ ok: true, status: 200, json: async () => ({ ok: true, mode: "external", items: [{ id: "fresh_2", content: "FRESH RESPONSE 2" }], userPosts: [], videos: [], hasMore: false }) });
    });
  });

  const p1 = sandbox.window.loadSocialFeed({ q: "" });
  assert.equal(sandbox._soc.loading, true);

  const p2 = sandbox.window._pxRefresh("manual");
  assert.equal(p2, true);
  assert.deepEqual(abortedSignals, [1], "Manual refresh must abort the older hung Social request");
  assert.equal(sandbox._soc.loading, true, "Previous request onCancel MUST NOT clobber the new request's _soc.loading flag!");
  assert.ok(byId.get("socRefreshStatus"), "Indicator must stay visible for the new refresh");

  assert.equal(sandbox.window.loadSocialFeed({ q: "" }), false);
  assert.equal(reqIdx, 2, "Duplicate non-forced load must not abort active refresh");

  resolveReq2();
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(sandbox._soc.loading, false);
  assert.equal(byId.get("socRefreshStatus"), undefined);
  assert.match(viewEl.innerHTML, /FRESH RESPONSE 2/);

  resolveReq1();
  await p1;
  await new Promise((r) => setTimeout(r, 15));
  assert.match(viewEl.innerHTML, /FRESH RESPONSE 2/);
  assert.doesNotMatch(viewEl.innerHTML, /STALE RESPONSE 1/);
  assert.equal(sandbox._soc.loading, false);
});

test("Failed POST /api/social/refresh falls back to GET /api/social/feed and failures preserve cached content without locking Social", async () => {
  let scenario = "post_fail_get_ok";
  const seenUrls = [];
  const { sandbox, byId, viewEl, toasts } = buildSocialHarness(async (url, init) => {
    const method = (init && init.method) || "GET";
    seenUrls.push(`${method} ${url}`);
    if (scenario === "post_fail_get_ok") {
      if (method === "POST") return { ok: false, status: 503, json: async () => ({ error: "upstream down" }) };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          mode: "external",
          items: [{ id: "cached_1", author_name: "Saved", content: "Stored feed after fallback", orig_likes: 3 }],
          userPosts: [],
          videos: [],
          hasMore: true,
          nextOffset: 1,
          total: 5,
        }),
      };
    }
    throw new Error("offline");
  });

  assert.equal(sandbox.window._pxRefresh("manual"), true);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(seenUrls.length, 2);
  assert.match(seenUrls[0], /^POST \/api\/social\/refresh\?/);
  assert.match(seenUrls[1], /^GET \/api\/social\/feed\?/);
  assert.match(viewEl.innerHTML, /Stored feed after fallback/);
  assert.equal(sandbox._soc.loading, false);
  assert.equal(byId.get("socRefreshStatus"), undefined);

  scenario = "all_fail";
  sandbox._soc.loaded = false;
  sandbox.window.render();
  assert.match(viewEl.innerHTML, /Loading social feed/);

  sandbox.window._pxRefresh("pull");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(sandbox._soc.loading, false);
  assert.equal(sandbox._soc.loaded, true);
  assert.equal(byId.get("socRefreshStatus"), undefined);
  assert.match(viewEl.innerHTML, /Stored feed after fallback/, "Failed refresh must restore existing posts out of Loading state");
  assert.ok(toasts.some((t) => /Could not refresh Social feed/i.test(t)));
});

test("Pagination continues working after refresh and failed pagination resets loadingMore without losing items", async () => {
  let pageFail = false;
  const { sandbox, viewEl } = buildSocialHarness(async (url) => {
    const u = String(url);
    const m = u.match(/offset=(\d+)/);
    const offset = m ? Number(m[1]) : 0;
    if (offset > 0 && pageFail) {
      return { ok: false, status: 500, json: async () => ({ error: "page fail" }) };
    }
    if (offset === 0) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          mode: "external",
          items: [{ id: "p0", content: "Page 0 item" }],
          userPosts: [],
          videos: [],
          hasMore: true,
          nextOffset: 1,
          total: 2,
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        mode: "external",
        items: [{ id: "p1", content: "Page 1 item" }],
        userPosts: [],
        videos: [],
        hasMore: false,
        nextOffset: 2,
        total: 2,
      }),
    };
  });

  sandbox.window._pxRefresh("manual");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.match(viewEl.innerHTML, /Page 0 item/);
  assert.match(viewEl.innerHTML, /Load more posts/);

  pageFail = true;
  await sandbox.window.loadSocialFeed({ append: true });
  assert.equal(sandbox._soc.loadingMore, false);
  assert.equal(sandbox._soc.hasMore, true);
  assert.match(viewEl.innerHTML, /Page 0 item/);

  pageFail = false;
  await sandbox.window.loadSocialFeed({ append: true });
  assert.equal(sandbox._soc.loadingMore, false);
  assert.match(viewEl.innerHTML, /Page 0 item/);
  assert.match(viewEl.innerHTML, /Page 1 item/);
});

test("Timeout aborts hung Social request, clears indicator/loading flags, and allows immediate subsequent refresh", async () => {
  let reqCount = 0;
  const { sandbox, byId, viewEl } = buildSocialHarness((url, init) => {
    reqCount++;
    if (reqCount === 1) {
      return new Promise((_, reject) => {
        if (init && init.signal) {
          init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        }
      });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, mode: "external", items: [{ id: "rec_1", content: "Recovered after timeout" }], userPosts: [], videos: [], hasMore: false }),
    });
  });

  const origBegin = sandbox.window._feedRequestCoordinator.begin;
  sandbox.window._feedRequestCoordinator.begin = (key, _ms, opts) => origBegin(key, 25, opts);
  sandbox.window._pxRefresh("manual");
  await new Promise((r) => setTimeout(r, 60));
  sandbox.window._feedRequestCoordinator.begin = origBegin;

  assert.equal(sandbox._soc.loading, false, "Timeout must clear _soc.loading");
  assert.equal(byId.get("socRefreshStatus"), undefined, "Timeout must hide #socRefreshStatus");
  assert.match(viewEl.innerHTML, /timed out/i, "Initial timed-out load must surface Retry UI");

  assert.equal(sandbox.window._pxRefresh("manual"), true);
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  assert.equal(sandbox._soc.loading, false);
  assert.match(viewEl.innerHTML, /Recovered after timeout/);
});

test("Explore and Communities refresh rotate seed + seen IDs while pagination preserves the active refresh snapshot", async () => {
  const requests = [];
  let batch = 0;
  const { sandbox } = buildSocialHarness(async (url, init) => {
    const u = new URL(String(url), "https://example.test");
    requests.push({
      path: u.pathname,
      method: (init && init.method) || "GET",
      section: u.searchParams.get("section") || "explore",
      seed: u.searchParams.get("seed") || "",
      seen: u.searchParams.get("seen") || "",
      offset: Number(u.searchParams.get("offset") || 0),
    });
    batch++;
    const isComm = u.searchParams.get("section") === "community";
    const id = (isComm ? "cm_" : "ex_") + batch;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        mode: "external",
        items: [{ id, content: "Item " + id }],
        communities: isComm ? [{ id: "c1", name: "Comm 1" }] : [],
        userPosts: [],
        videos: [],
        hasMore: true,
        nextOffset: 20,
        seed: u.searchParams.get("seed") || "",
      }),
    };
  });

  // Initial Explore load -> manual refresh -> pagination append
  sandbox.window.loadSocialFeed();
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  const expInitReq = requests[0];
  assert.equal(expInitReq.method, "GET");
  assert.equal(expInitReq.seed, "");

  sandbox.window._pxRefresh("navigation");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  const expRefreshReq = requests[1];
  assert.equal(expRefreshReq.method, "POST");
  assert.ok(expRefreshReq.seed, "Explore manual refresh must send a fresh seed");
  assert.ok(expRefreshReq.seen.includes("ex_1"), "Explore manual refresh must send previously seen post IDs");

  sandbox.window.loadSocialFeed({ append: true });
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:explore"]);
  const expPageReq = requests[2];
  assert.equal(expPageReq.method, "GET");
  assert.equal(expPageReq.seed, expRefreshReq.seed, "Pagination must preserve the active Explore refresh seed");
  assert.equal(expPageReq.seen, expRefreshReq.seen, "Pagination must preserve the active Explore seen snapshot");

  // Communities For you -> refresh -> pagination append
  sandbox.S.ft = 2;
  sandbox.S.cs = 0;
  sandbox.window.loadSocialCommunities();
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:community"]);
  const commInitReq = requests[3];
  assert.equal(commInitReq.section, "community");
  assert.equal(commInitReq.seed, "");

  sandbox.window._pxRefresh("pull");
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:community"]);
  const commRefreshReq = requests[4];
  assert.equal(commRefreshReq.method, "POST");
  assert.ok(commRefreshReq.seed, "Communities refresh must send a fresh seed");
  assert.ok(commRefreshReq.seen.includes("cm_4"), "Communities refresh must send previously seen post IDs");

  sandbox.window.loadSocialCommunities({ append: true });
  await sandbox.window._feedRequestCoordinator.whenIdle(["social:community"]);
  const commPageReq = requests[5];
  assert.equal(commPageReq.seed, commRefreshReq.seed, "Pagination must preserve the active Communities refresh seed");
  assert.equal(commPageReq.seen, commRefreshReq.seen, "Pagination must preserve the active Communities seen snapshot");
});

test("rankSocialFeedPosts keeps default order unseeded and surfaces unseen fresh posts when refreshed with seed + seenIds", async () => {
  const { rankSocialFeedPosts } = await import("../src/socialSync.js");
  const nowSec = Math.floor(Date.now() / 1000);
  const posts = [
    { id: "viral_seen", source_id: "s1", orig_likes: 9000, orig_reposts: 500, orig_comments: 300, published_ts: nowSec - 7200 },
    { id: "unseen_a", source_id: "s2", orig_likes: 4, orig_reposts: 1, orig_comments: 0, published_ts: nowSec - 1800 },
    { id: "unseen_b", source_id: "s3", orig_likes: 3, orig_reposts: 0, orig_comments: 1, published_ts: nowSec - 900 },
  ];
  const unseeded = rankSocialFeedPosts(posts, { now: nowSec });
  assert.equal(unseeded[0].id, "viral_seen", "Unseeded ranking keeps default deterministic order");

  const refreshed = rankSocialFeedPosts(posts, {
    now: nowSec,
    seed: "refresh_seed_1",
    seenIds: new Set(["viral_seen"]),
  });
  assert.notEqual(refreshed[0].id, "viral_seen", "Seeded refresh with seenIds must demote already-seen viral posts");
  assert.ok(["unseen_a", "unseen_b"].includes(refreshed[0].id));
});

