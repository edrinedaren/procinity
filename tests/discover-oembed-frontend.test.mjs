// Frontend integration sanity for the Discover oEmbed viewer: the inline
// scripts parse (npm run lint does NOT check public/index.html — the original
// production outage was a string-concatenation bug invisible to lint), the
// socEmbed concatenation is a real JS operator, and the embed watchdog
// covers every render outcome.
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

// 1. The production bug class: socEmbed inside a string literal.
assert.ok(!/">\s*\+\s*socEmbed/.test(html), 'socEmbed must never sit inside a string literal');
assert.strictEqual(
  (html.match(/\+\(pi\.length>1\?'':socEmbed\)\+'<\/div>/g) || []).length,
  1,
  'postCard concatenates socEmbed as a JS operator exactly once'
);
assert.ok(html.includes("var socEmbed=window._discOEmbedBadge?window._discOEmbedBadge(b):'';"), 'socEmbed variable defined in postCard');

// 2. Every inline <script> block must parse.
const tmp = mkdtempSync(join(tmpdir(), 'procinity-fe-'));
let count = 0;
const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html))) {
  const f = join(tmp, 'inline_' + (++count) + '.js');
  writeFileSync(f, m[1]);
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'inline script #' + count + ' fails node --check: ' + r.stderr);
}
assert.ok(count >= 5, 'expected several inline scripts, found ' + count);

// 3. Watchdog: every render outcome covered; the old dead-code condition gone.
assert.ok(!html.includes('f === null'), 'dead-code iframe detection removed');
assert.ok(html.includes('var nothing = !bq && !f'), 'nothing-rendered branch present');
assert.ok(html.includes('var stalled = !bq && !!f'), 'stalled-iframe branch present');
assert.ok(html.includes('var igGone = !!bq && !f'), 'Instagram-unavailable branch present');
assert.ok(html.includes('post_unavailable'), 'unavailable posts reported to the availability endpoint');
// Instagram embed.js completing must NOT stop the watchdog: process()
// proves nothing about playability.
assert.ok(!/Embeds\.process\(\); \} catch \(e\) \{\} if \(watchdog\)/.test(html), 'watchdog no longer cleared on process() alone');
// The fallback screen must own the viewer (no watchdog re-fire loop).
assert.ok(/function fallback\(c, msg\) \{\s*\n\s*if \(watchdog\) \{ clearTimeout\(watchdog\)/.test(html), 'fallback clears the watchdog');

// 5. BEHAVIORAL test of the autoplay manager with a minimal fake DOM:
// muted autoplay on visible, unmount on scroll-away, one player at a time,
// viewer tap stops inline playback, Instagram embed URL, no-IO safety.
{
  const start = html.indexOf('window._discOEmbedAuto = (function () {');
  assert.ok(start > 0, 'autoplay manager source present');
  const end = html.indexOf('})();', start);
  const mgrSrc = html.slice(start, end + 5);
  class FakeIO { constructor(cb){ FakeIO.last = this; this.cb = cb; this.observed = []; } observe(t){ this.observed.push(t); } unobserve(){} disconnect(){} }
  FakeIO.last = null;
  class FakeEl {
    constructor(tag){ this.tagName = tag || 'div'; this.children = []; this.attrs = {}; this._html = ''; this.style = { cssText: '' }; }
    setAttribute(k, v){ this.attrs[k] = v; }
    getAttribute(k){ return (k in this.attrs) ? this.attrs[k] : null; }
    appendChild(c){ this.children.push(c); }
    get firstChild(){ return this.children[0] || null; }
    set innerHTML(v){ this.children = []; this._html = v; }
    get innerHTML(){ return this._html; }
    querySelector(sel){ if (sel === "[data-oe-mount]" && this.mountEl) return this.mountEl; if (sel === "iframe") return this.children.find(c => c.tagName === "iframe") || null; return null; }
  }
  globalThis.window = {};
  globalThis.IntersectionObserver = FakeIO;
  globalThis.MutationObserver = class { constructor(cb){ this.cb = cb; } observe(){} };
  const docHandlers = {};
  globalThis.document = {
    addEventListener(type, fn){ docHandlers[type] = fn; },
    getElementById(){ return null; },
    createElement(tag){ return new FakeEl(tag); },
  };
  const dyn = eval; dyn(mgrSrc); // indirect eval: runs the manager in global scope
  const mgr = globalThis.window._discOEmbedAuto;
  assert.ok(mgr && mgr.watch && mgr.stopAll, 'manager exports watch/stopAll');
  // TikTok card: visible -> muted player mounted.
  const ttCard = new FakeEl('div'); const ttMount = new FakeEl('div');
  ttMount.attrs['data-oe-platform'] = 'tiktok'; ttMount.attrs['data-oe-ref'] = '7712345';
  ttMount.appendChild(new FakeEl('div'));
  ttCard.mountEl = ttMount;
  mgr.watch(ttCard);
  const io = FakeIO.last;
  assert.ok(io, 'IntersectionObserver created');
  assert.ok(io.observed.includes(ttCard), 'watch registers the card');
  io.cb([{ target: ttCard, isIntersecting: true, intersectionRatio: 0.8 }]);
  assert.strictEqual(ttMount.children.length, 1, 'player mounted when visible');
  assert.ok(ttMount.children[0].src.includes('autoplay=1&muted=1'), 'inline playback is muted autoplay');
  assert.ok(ttMount.children[0].src.includes('tiktok.com/player/v1/7712345'), 'official TikTok player URL');
  // Scroll away -> unmounted (playback + data usage stop).
  io.cb([{ target: ttCard, isIntersecting: false, intersectionRatio: 0 }]);
  assert.strictEqual(ttMount.children.length, 0, 'player unmounted when the card leaves the screen');
  // One player at a time: a more visible Instagram card takes over.
  const igCard = new FakeEl('div'); const igMount = new FakeEl('div');
  igMount.attrs['data-oe-platform'] = 'instagram'; igMount.attrs['data-oe-ref'] = 'DhG_VqBh5tQ';
  igMount.appendChild(new FakeEl('div'));
  igCard.mountEl = igMount;
  mgr.watch(igCard);
  io.cb([
    { target: ttCard, isIntersecting: true, intersectionRatio: 0.9 },
    { target: igCard, isIntersecting: true, intersectionRatio: 0.95 },
  ]);
  assert.strictEqual(ttMount.children.length, 0, 'previous player stopped');
  assert.strictEqual(igMount.children.length, 1, 'new player mounted');
  assert.ok(igMount.children[0].src.includes('instagram.com/reel/DhG_VqBh5tQ/embed/'), 'official Instagram embed URL');
  // Tapping the video (viewer button) stops inline playback: no two players.
  assert.ok(docHandlers.click, 'viewer-tap listener registered');
  docHandlers.click({ target: { closest: (sel) => (sel === '[data-disc-embed-btn]' ? {} : null) } });
  assert.strictEqual(igMount.children.length, 0, 'inline playback stops when the viewer opens');
  // Platforms without IntersectionObserver: watch() must be a safe no-op.
  delete globalThis.IntersectionObserver;
  const dyn2 = eval; dyn2(html.slice(html.indexOf('window._discOEmbedAuto = (function () {'), html.indexOf('})();', html.indexOf('window._discOEmbedAuto = (function () {')) + 5));
  assert.doesNotThrow(() => globalThis.window._discOEmbedAuto.watch(new FakeEl('div')), 'watch is a safe no-op without IntersectionObserver');
}

console.log('discover-oembed-frontend: all assertions passed (' + count + ' inline scripts checked)');
