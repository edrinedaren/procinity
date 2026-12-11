import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  APPROVED_DISCOVER_VIDEOS,
  DEFAULT_RECENT_WINDOW,
  DISCOVER_VIDEO_MAX_RATIO,
  computeDiscoverVideoQuota,
  deduplicateVideoPool,
  ensureDiscoverVideosSeeded,
  getActiveDiscoverVideoPool,
  getDiscoverVideosPayload,
  getRecentVideoHistory,
  recordSeenVideos,
  reportUnavailableDiscoverVideo,
  selectDiscoverVideos,
} from '../src/discoverVideos.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');

// Helper: minimal D1-compatible wrapper around node:sqlite for unit testing DB persistence
function makeD1(sqlite) {
  return {
    prepare(sql) {
      let bound = [];
      return {
        bind(...args) {
          bound = args.map((a) => (a === undefined ? null : a));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...bound);
          if (!row) return null;
          return col ? row[col] : row;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...bound);
          return { results, success: true, meta: {} };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...bound);
          return { success: true, meta: { changes: info.changes, last_row_id: info.lastInsertRowid } };
        },
      };
    },
  };
}

class MockElement {
  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = {};
    this.classList = new Set();
    this.style = {};
    this.onclick = null;
    this._innerHTML = '';
  }
  set innerHTML(htmlStr) {
    this._innerHTML = String(htmlStr);
    this.children = [];
    const tagRegex = /<([a-z0-9]+)([^>]*)>(?:([\s\S]*?)<\/\1>)?/gi;
    let match;
    while ((match = tagRegex.exec(htmlStr)) !== null) {
      const tag = match[1];
      const attrStr = match[2];
      const inner = match[3] || '';
      const child = new MockElement(tag);
      child.parentNode = this;
      const attrRegex = /([a-z0-9_-]+)(?:=["']([^"']*)["'])?/gi;
      let attrMatch;
      while ((attrMatch = attrRegex.exec(attrStr)) !== null) {
        const attrName = attrMatch[1];
        const attrVal = attrMatch[2] !== undefined ? attrMatch[2] : '';
        child.setAttribute(attrName, attrVal);
        if (attrName === 'id') child.id = attrVal;
        if (attrName === 'class') {
          attrVal.split(/\s+/).filter(Boolean).forEach((c) => child.classList.add(c));
        }
      }
      if (inner && inner.includes('<')) child.innerHTML = inner;
      this.children.push(child);
    }
  }
  get innerHTML() {
    return this._innerHTML ?? '';
  }
  getAttribute(name) {
    return this.attributes[name] ?? (name.startsWith('data-') ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] : null);
  }
  setAttribute(name, val) {
    this.attributes[name] = String(val);
    if (name.startsWith('data-')) {
      const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[prop] = String(val);
    }
  }
  hasAttribute(name) {
    return name in this.attributes;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx !== -1) this.parentNode.children.splice(idx, 1);
    }
  }
  querySelectorAll(selector) {
    const res = [];
    const matchSel = (node) => {
      if (selector.startsWith('#')) return node.id === selector.slice(1) || node.getAttribute('id') === selector.slice(1);
      if (selector.startsWith('.')) return node.classList.has(selector.slice(1));
      if (selector.startsWith('[')) {
        const inside = selector.slice(1, -1);
        if (inside.includes('=')) {
          const eqIdx = inside.indexOf('=');
          const k = inside.slice(0, eqIdx).trim();
          const v = inside.slice(eqIdx + 1).replace(/^["']|["']$/g, '');
          return node.getAttribute(k) === v;
        }
        return node.hasAttribute(inside);
      }
      return node.tagName.toLowerCase() === selector.toLowerCase();
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (matchSel(ch)) res.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return res;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function extractScriptBlock(marker) {
  const idx = html.indexOf(marker);
  assert(idx !== -1, `Could not find marker: ${marker}`);
  const start = html.lastIndexOf('<script>', idx);
  const end = html.indexOf('</script>', idx);
  assert(start !== -1 && end !== -1, `Could not extract script block around ${marker}`);
  return html.slice(start + '<script>'.length, end);
}

console.log('1. Checking curated seed pool integrity & deduplication...');
const dedupedSeed = deduplicateVideoPool(APPROVED_DISCOVER_VIDEOS);
assert(dedupedSeed.length >= 95, `Expected >= 95 curated active videos, got ${dedupedSeed.length}`);
const allowedCats = new Set(['Shops', 'Boutiques', 'Bakeries', 'Restaurants', 'Resorts', 'Supermarkets', 'Butchers', 'Services']);
const seenUrls = new Set();
const seenSources = new Set();
for (const v of dedupedSeed) {
  assert(v.thumbnailUrl.startsWith('https://'), `Thumbnail must be HTTPS: ${v.id}`);
  assert(v.videoUrl.startsWith('https://'), `Video URL must be HTTPS: ${v.id}`);
  assert(v.sourceUrl.startsWith('https://commons.wikimedia.org/wiki/File:'), `Source URL must be canonical File URL: ${v.id}`);
  assert(allowedCats.has(v.category), `Category must match Discover filter tab: ${v.id} -> ${v.category}`);
  assert(v.author && v.licenseName, `Attribution & license must be preserved: ${v.id}`);
  assert(!seenUrls.has(v.videoUrl), `Duplicate videoUrl in seed: ${v.videoUrl}`);
  assert(!seenSources.has(v.sourceUrl), `Duplicate sourceUrl in seed: ${v.sourceUrl}`);
  seenUrls.add(v.videoUrl);
  seenSources.add(v.sourceUrl);
}

// Duplicate & invalid records must be filtered out automatically
const noisyPool = dedupedSeed.slice(0, 3).concat([
  dedupedSeed[0], // exact duplicate
  { ...dedupedSeed[1], id: 'dup_url_clone' }, // same videoUrl
  { id: 'bad_http', sourceUrl: 'http://example.com', thumbnailUrl: 'http://example.com/t.jpg', videoUrl: 'http://example.com/v.webm' },
  { id: 'inactive_clip', status: 'unavailable', sourceUrl: 'https://commons.wikimedia.org/wiki/File:X.webm', thumbnailUrl: 'https://thumb.wikimedia.org/x.jpg', videoUrl: 'https://upload.wikimedia.org/x.webm' },
]);
const cleanedNoisy = deduplicateVideoPool(noisyPool);
assert.equal(cleanedNoisy.length, 3, 'Deduplication must reject duplicate URLs, non-HTTPS URLs, and unavailable items');

console.log('2. Testing target 10-15% ratio & minimum non-video thresholds...');
assert.equal(computeDiscoverVideoQuota(0), 0);
assert.equal(computeDiscoverVideoQuota(6), 0, 'Tiny lists (< 7 items) must show 0 videos');
for (const n of [10, 12, 15, 20, 40, 80, 120]) {
  const q = computeDiscoverVideoQuota(n);
  const ratio = q / (n + q);
  assert(q >= 1, `Expected at least 1 video for ${n} items, got ${q}`);
  assert(ratio <= DISCOVER_VIDEO_MAX_RATIO, `Video ratio ${(ratio * 100).toFixed(1)}% exceeded 15% cap for ${n} items`);
}

console.log('3. Testing SQLite seeding, growing pool, recent history & broken clip deactivation...');
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(fs.readFileSync(path.join(rootDir, 'migrations/0013_discover_videos.sql'), 'utf-8'));
const env = { DB: makeD1(sqlite) };

const seededOk = await ensureDiscoverVideosSeeded(env);
assert.equal(seededOk, true, 'DB seed should succeed');
const dbPoolInitial = await getActiveDiscoverVideoPool(env);
assert.equal(dbPoolInitial.length, dedupedSeed.length, 'DB pool should match deduped seed size');

// Simulate 5 consecutive Discover sessions against DB pool with per-user history persistence
const viewerKey = 'u_test_rotation_1';
const sessionResults = [];
for (let s = 1; s <= 5; s++) {
  const payload = await getDiscoverVideosPayload(env, {
    viewerKey,
    seed: 1000 + s * 137,
    nonVideoCount: 25,
    record: true,
  });
  const totalRendered = 25 + payload.videos.length;
  const pct = (payload.videos.length / totalRendered) * 100;
  assert(payload.videos.length > 0 && pct <= 15, `Session ${s} ratio out of range: ${pct.toFixed(1)}%`);
  const ids = payload.videos.map((v) => v.id);
  assert.equal(new Set(ids).size, ids.length, `Session ${s} must contain zero duplicate videos`);
  sessionResults.push({ session: s, nonVideoCount: 25, videoCount: payload.videos.length, pct: pct.toFixed(1), ids });
}
const session1Set = new Set(sessionResults[0].ids);
const session2Set = new Set(sessionResults[1].ids);
for (const id of session2Set) {
  assert(!session1Set.has(id), `Video ${id} repeated immediately from session 1 to session 2`);
}
console.log('[Backend 5-Session Rotation Results]', JSON.stringify(sessionResults));

// Test growing pool: inserting a brand new approved active video makes it immediately eligible
const now = Date.now();
sqlite.prepare(
  `INSERT INTO discover_videos
   (id, source_provider, page_id, source_title, source_url, caption, category, location, thumbnail_url, video_url, video_url_low, mime_type, width, height, duration_sec, author, license_name, license_url, status, failure_count, last_verified_at, created_at, updated_at)
   VALUES ('wm_new_999', 'wikimedia_commons', 99999999, 'File:New.webm', 'https://commons.wikimedia.org/wiki/File:New.webm', 'New artisan roaster batch.', 'Restaurants', 'Kampala', 'https://thumb.wikimedia.org/new.jpg', 'https://upload.wikimedia.org/new.480p.vp9.webm', 'https://upload.wikimedia.org/new.240p.vp9.webm', 'video/webm', 854, 480, 15, 'Tester', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', 'active', 0, ?, ?, ?)`
).run(now, now, now);
const grownPool = await getActiveDiscoverVideoPool(env);
assert.equal(grownPool.length, dbPoolInitial.length + 1, 'Growing DB pool must automatically include newly added approved video');
assert(grownPool.some((v) => v.id === 'wm_new_999'), 'Newly added video must appear in active pool');

// Test small pool non-repetition: pool of 4 items over 4 refreshes must NOT fall back & repeat clips
const smallPool = dedupedSeed.slice(0, 4);
const smallHistory = [];
const smallSessions = [];
for (let r = 1; r <= 4; r++) {
  const sel = selectDiscoverVideos({
    pool: smallPool,
    nonVideoCount: 15, // target quota would be 2
    recentIds: smallHistory,
    seed: 500 + r * 77,
    recentWindowLimit: DEFAULT_RECENT_WINDOW,
  });
  const ids = sel.selected.map((v) => v.id);
  for (const id of ids) {
    assert(!smallHistory.includes(id), `Small pool repeated recently shown clip ${id} on refresh ${r}`);
    smallHistory.push(id);
  }
  smallSessions.push({ refresh: r, nonVideoCount: 15, quotaWanted: sel.quota, videoCount: sel.selected.length, ids });
}
assert.equal(smallSessions[0].videoCount, 2);
assert.equal(smallSessions[1].videoCount, 2);
assert.equal(smallSessions[2].videoCount, 0, 'Exhausted small pool must show 0 videos rather than repeating same clips');
assert.equal(smallSessions[3].videoCount, 0);
console.log('[Small Pool (4 videos) Refreshes]', JSON.stringify(smallSessions));

// Test unavailable/broken clip reporting removes clip from active DB pool
const targetBrokenId = dedupedSeed[0].id;
const unavailRes = await reportUnavailableDiscoverVideo(env, { id: targetBrokenId, reason: 'media_error' });
assert.equal(unavailRes.ok, true);
assert.equal(unavailRes.deactivated, true, 'Media error report should deactivate unavailable video');
const afterUnavailPool = await getActiveDiscoverVideoPool(env);
assert(!afterUnavailPool.some((v) => v.id === targetBrokenId), 'Deactivated clip must not remain in active feed pool');

console.log('4. Testing frontend _discVideoMgr + _discBuildCardsForList + DOM structure across refreshes...');
const dataBlock = extractScriptBlock('var REAL_BIZ=[');
const avsIdx = dataBlock.indexOf('var AVS=[');
const discoverPipelineScript = avsIdx !== -1 ? dataBlock.slice(0, avsIdx) : dataBlock;

const buildStart = html.indexOf('window._discBuildCardsForList=function(list){');
const buildMarker = 'return interleaved;\n    };';
const buildEnd = html.indexOf(buildMarker, buildStart);
assert(buildStart !== -1 && buildEnd !== -1);
const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

// Validate full inline script syntax in public/index.html
const renderScriptBlock = extractScriptBlock('window._discBuildCardsForList=function(list){');
new vm.Script(dataBlock);
new vm.Script(renderScriptBlock);

const modalStart = html.indexOf('window.openDiscoverVideoModal=function(v,startUnmuted){');
const videoModalMarker = 'document.body.appendChild(o);\n    };';
const videoModalEnd = html.indexOf(videoModalMarker, modalStart);
const postModalStart = html.indexOf('window.openDiscoverPostModal=function(b, gKey, pText, i2){');
assert(modalStart !== -1 && postModalStart < modalStart && videoModalEnd !== -1, 'openDiscoverVideoModal must sit after openDiscoverPostModal');
const videoModalSnippet = html.slice(modalStart, videoModalEnd + videoModalMarker.length);

const sandbox = {
  window: null,
  document: {
    createElement: (tag) => new MockElement(tag),
    getElementById: (id) => sandbox.document.body.children.find((c) => c.id === id) || null,
    addEventListener: () => {},
    querySelectorAll: () => [],
    documentElement: { clientHeight: 800, scrollHeight: 0 },
    body: new MockElement('body'),
  },
  navigator: { onLine: true, connection: { saveData: false, effectiveType: '4g' } },
  localStorage: {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
    removeItem(k) { this._m.delete(k); },
  },
  S: {
    tab: 'discover',
    cat: null,
    q: '',
    near: false,
    likes: {},
    hidden: {},
    hiddenKeys: {},
    blocked: {},
    blockedKeys: {},
    seed: 1,
  },
  esc: (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  fmtTextPrice: (s) => String(s ?? ''),
  score: () => 1,
  match: () => true,
  addEventListener: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  Math, Date, Number, String, Array, Object, JSON, RegExp, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, Promise,
};
sandbox.window = sandbox;
vm.runInNewContext(discoverPipelineScript, sandbox);
vm.runInNewContext(buildCardsSnippet, sandbox);
vm.runInNewContext(videoModalSnippet, sandbox);

// Verify Saved category produces 0 videos even with large list
const savedCards = sandbox._discBuildCardsForList(sandbox.BIZ.slice(0, 30), { noVideos: true });
const savedVidCount = savedCards.filter((h) => h.includes('data-disc-type="video"')).length;
assert.equal(savedVidCount, 0, 'Saved category must not inject external videos');

// Simulate 4 frontend Discover sessions/refreshes with full card interleaving
const feSessions = [];
const allFeVideoIds = new Set();
const sessionCardLists = [];
for (let r = 1; r <= 4; r++) {
  sandbox._discVideoMgr.startRenderPass(`||${r}`);
  const cards = sandbox._discBuildCardsForList(sandbox.BIZ.slice(0, 45));
  const vidCards = cards.filter((c) => c.includes('data-disc-type="video"'));
  const vidIds = vidCards.map((c) => {
    const m = c.match(/data-disc-video-id="([^"]+)"/);
    return m ? m[1] : '';
  });
  assert(vidIds.length >= 2, `Session ${r} should render videos inside interleaved Discover cards`);
  assert.equal(new Set(vidIds).size, vidIds.length, `Frontend session ${r} must have 0 duplicate videos`);
  // Verify never placed at index 0 and never adjacent
  assert(!cards[0].includes('data-disc-type="video"'), 'First card in Discover should stay non-video content');
  for (let i = 1; i < cards.length; i++) {
    assert(!(cards[i - 1].includes('data-disc-type="video"') && cards[i].includes('data-disc-type="video"')), 'Two video cards must never appear back-to-back');
  }
  const pct = (vidCards.length / cards.length) * 100;
  assert(pct <= 15, `Frontend session ${r} video share ${pct.toFixed(1)}% exceeded 15%`);

  // Inspect markup rules on first video card
  const sampleCard = vidCards[0];
  assert(sampleCard.includes('class="disc-vid-thumb"'), 'Video card must render thumbnail img first');
  assert(sampleCard.includes('preload="none"'), 'Video element must default to preload="none"');
  assert(sampleCard.includes('muted loop'), 'Video element must default to muted autoplay state');
  assert(!/\ssrc="https:\/\/upload\.wikimedia\.org/.test(sampleCard), 'Video element must NOT set active src before approaching viewport');
  assert(sampleCard.includes('data-src="https://'), 'Video element must store lazy data-src');
  assert(sampleCard.includes('data-vid-play="1"') && sampleCard.includes('data-vid-mute="1"'), 'Video card must include visible play/pause and mute/unmute controls');
  assert(sampleCard.includes('data-vid-dm="'), 'Video card must preserve three-dots menu control');
  assert(sampleCard.includes('target="_blank" rel="noopener noreferrer"'), 'Video card must preserve external Wikimedia Commons attribution link');

  for (const id of vidIds) {
    assert(!allFeVideoIds.has(id), `Frontend video ${id} repeated inside recent-history window`);
    allFeVideoIds.add(id);
  }
  feSessions.push({ session: r, totalCards: cards.length, videoCount: vidCards.length, videoPct: pct.toFixed(1), vidIds });
  sessionCardLists.push(vidCards);
}
console.log('[Frontend 4-Session Interleaved Feed Results]', JSON.stringify(feSessions));

// Verify Data Saver detection
sandbox.navigator.connection.saveData = true;
assert.equal(sandbox._discVideoMgr.isDataSaver(), true, 'Data Saver flag must be respected');
sandbox.navigator.connection.saveData = false;
sandbox.navigator.connection.effectiveType = '3g';
assert.equal(sandbox._discVideoMgr.isModerateNetwork(), true, 'Moderate network flag must select low-bitrate variant');

// Verify openDiscoverVideoModal opens inside #discPostModal preserving existing post-detail UX
const sampleVidObj = sandbox._discVideoMgr.getById(feSessions[0].vidIds[0]);
assert(sampleVidObj, 'Sample video must be retrievable via getById');
sandbox.openDiscoverVideoModal(sampleVidObj, false);
const openModal = sandbox.document.body.children.find((c) => c.id === 'discPostModal');
assert(openModal, 'openDiscoverVideoModal must reuse #discPostModal (no separate TikTok fullscreen player)');
assert(openModal.innerHTML.includes('id="dpmVideoEl"'), 'Video modal must include video player element');
assert(openModal.innerHTML.includes(sampleVidObj.author), 'Video modal must preserve author attribution');
assert(openModal.innerHTML.includes(sampleVidObj.sourceUrl), 'Video modal must preserve Wikimedia Commons source link');

// Verify nav bar remains untouched (still 4 tabs, NO Videos tab)
const navMatch = html.match(/\$\("nav"\)\.innerHTML=\[(.*?)\]\.map/);
assert(navMatch && !navMatch[1].includes('"videos"'), 'Fixed bottom nav bar must NOT contain a Videos tab');

console.log('PASS: All Discover Video backend, DB, rotation, small-pool, ratio, lazy-load, and UI checks succeeded.');
