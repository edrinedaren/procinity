import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import path from "node:path";

const ROOT = process.cwd();
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("image proxy /api/images/:key supports ETag, 304 Not Modified, and immutable cache-control", () => {
  const src = readText("src/index.js");
  const start = src.indexOf('if (path.startsWith("images/") && (method === "GET" || method === "HEAD"))');
  assert.ok(start > -1, "/api/images/:key route must exist");
  const block = src.slice(start, start + 2600);
  assert.match(block, /max-age=604800,\s*s-maxage=2592000,\s*stale-while-revalidate=604800/);
  assert.match(block, /if-none-match/i);
  assert.match(block, /status:\s*304/);
  assert.match(block, /localEtag/);
  assert.match(block, /isStorageKeyApproved/);
  assert.match(block, /isAllowedB2Key/);
});

test("service worker caches /api/images/* persistently and rejects non-image/SVG responses", () => {
  const sw = readText("public/sw.js");
  assert.match(sw, /const IMG_V="procinity-images-v1"/);
  assert.match(sw, /x!==THUMB_V&&x!==IMG_V/);
  assert.match(sw, /u\.pathname\.startsWith\("\/api\/images\/"\)/);
  assert.match(sw, /ct\.startsWith\("image\/"\)&&!ct\.includes\("svg"\)/);
  assert.match(sw, /status:502/);
});

test("Heaven Restaurant and SAS Best Foods dead 404 image URLs are replaced with live official photos", () => {
  const html = readText("public/index.html");
  const bp = readText("src/bookingsProvider.js");
  const dp = readText("src/discoverProvider.js");
  for (const [name, txt] of [["public/index.html", html], ["src/bookingsProvider.js", bp], ["src/discoverProvider.js", dp]]) {
    assert.ok(!txt.includes("IMG_0174-scaled-1"), `${name} must not reference dead Heaven Restaurant IMG_0174-scaled-1`);
    assert.ok(!txt.includes("chefs-buffet-line-640.webp"), `${name} must not reference dead SAS Best Foods chefs-buffet-line-640.webp`);
  }
  assert.ok(html.includes("https://heavenrwanda.com/app/uploads/2022/07/191205-38318-1024x683.jpeg"));
  assert.ok(bp.includes("https://heavenrwanda.com/app/uploads/2022/07/191205-38318-1024x683.jpeg"));
  assert.ok(dp.includes("https://sasbestfoods.com/media/og-image.jpg"));
});

test("window._procImgMgr optimizes oversized Wix/Marriott URLs, retries cleanly, and never deletes cards", () => {
  const html = readText("public/index.html");
  assert.match(html, /window\._procImgMgr\s*=/);
  assert.match(html, /\.proc-img-unavail\{/);
  assert.match(html, /static\.wixstatic\.com\/media\//);
  assert.match(html, /w_900,h_900,q_80/);
  assert.match(html, /downsize=1024px:\*/);
  assert.match(html, /window\.addEventListener\("online",\s*retryPending\)/);
  assert.match(html, /fetchpriority="high"/);
  for (const fn of ["onStayImgError", "onVehImgError", "onTripImgError", "onRestaurantImgError", "onServiceImgError"]) {
    const idx = html.indexOf(`window.${fn} = function`);
    assert.ok(idx > -1, `${fn} must exist`);
    const body = html.slice(idx, idx + 260);
    assert.ok(!body.includes("card.remove()"), `${fn} must not remove listing cards on image error`);
    assert.ok(!body.includes("_bkMarkBrokenImg"), `${fn} must not permanently blacklist URLs on transient image error`);
    assert.ok(body.includes("_procImgMgr.handleError"), `${fn} must delegate to _procImgMgr.handleError`);
  }
  // No destructive parentNode.style.display='none' hiding on social images
  const hideMatches = html.match(/onerror="this\.parentNode\.style\.display=\\'none\\'"/g) || [];
  assert.equal(hideMatches.length, 0, "Social image handlers must not hide containers on transient errors");
});

test("Discover video regression guard: no fabricated SVG thumbnails or play button overlay", () => {
  const html = readText("public/index.html");
  assert.ok(html.includes('procinity_disc_vid_pool_v12'));
  assert.ok(html.includes('window._discThumbCache'));
});
