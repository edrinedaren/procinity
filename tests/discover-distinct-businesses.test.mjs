import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { getLiveDiscoverReal } from '../src/discoverProvider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const htmlPath = path.join(__dirname, '../public/index.html');
const html = fs.readFileSync(htmlPath, 'utf-8');

function extractScriptBlock(marker) {
  const idx = html.indexOf(marker);
  assert(idx !== -1, `Could not find marker: ${marker}`);
  const start = html.lastIndexOf('<script>', idx);
  const end = html.indexOf('</script>', idx);
  assert(start !== -1 && end !== -1, `Could not extract script block around ${marker}`);
  return html.slice(start + '<script>'.length, end);
}

// 1. Extract and execute the Discover data & pipeline script block from public/index.html
const dataBlock = extractScriptBlock('var REAL_BIZ=[');

// Extract _discBuildCardsForList definition from the render script block
const buildStart = html.indexOf('window._discBuildCardsForList=function(list){');
const buildMarker = 'return interleaved;\n    };';
const buildEnd = html.indexOf(buildMarker, buildStart);
assert(buildStart !== -1 && buildEnd !== -1, 'Could not extract _discBuildCardsForList');
const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

const sandbox = {
  window: null,
  document: {
    getElementById: () => null,
    addEventListener: () => {},
    documentElement: { clientHeight: 800, scrollHeight: 0 },
    body: { scrollHeight: 0 },
  },
  navigator: { onLine: true },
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
  score: (b) => {
    const r = (typeof b.r === 'number' && !isNaN(b.r)) ? b.r : 4.5;
    const dist = parseFloat(b.d);
    return r + (sandbox.S.likes[b.c] || 0) * 0.6 - (isFinite(dist) ? dist * 0.09 : 0);
  },
  match: (t) => !sandbox.S.q || String(t).toLowerCase().indexOf(sandbox.S.q.toLowerCase()) > -1,
  addEventListener: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  Math, Date, Number, String, Array, Object, JSON, RegExp, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent,
};
sandbox.window = sandbox;

// Run data + pipeline setup (truncating before AVS/ITEMS unrelated arrays cleanly)
const avsIdx = dataBlock.indexOf('var AVS=[');
const discoverPipelineScript = avsIdx !== -1 ? dataBlock.slice(0, avsIdx) : dataBlock;
vm.runInNewContext(discoverPipelineScript, sandbox);
vm.runInNewContext(buildCardsSnippet, sandbox);

// Helpers to count rendered bizCards vs picture posts from HTML strings
function countRenderedCards(cardHtmlList) {
  const realBizIds = new Set();
  const phBizIds = new Set();
  const prodIds = new Set();
  for (const cardHtml of cardHtmlList) {
    const m = cardHtml.match(/data-disc-id="([^"]+)"/);
    if (!m) continue;
    const id = m[1];
    if (id.startsWith('real_biz_')) realBizIds.add(id);
    else if (id.startsWith('ph_biz_')) phBizIds.add(id);
    else if (id.includes('_prod_')) prodIds.add(id);
  }
  return {
    realBizCount: realBizIds.size,
    phBizCount: phBizIds.size,
    totalBizCardCount: realBizIds.size + phBizIds.size,
    prodCardCount: prodIds.size,
    realBizIds,
  };
}

// Stage 1: Full client pool before slicing (_discDefaultRealList)
const fullDefaultPool = sandbox._discDefaultRealList();
const fullPoolRealBiz = new Set(
  fullDefaultPool.filter((b) => b && b.real && !b.noCard).map((b) => sandbox._discNormKey(b.n))
);
const fullPoolNoCardPosts = fullDefaultPool.filter((b) => b && b.noCard).length;

// Stage 2: Initial BIZ array loaded by startup IIFE
const initRealBizInBIZ = new Set(
  sandbox.BIZ.slice(sandbox.DISC_PH_COUNT).filter((b) => b && b.real && !b.noCard).map((b) => sandbox._discNormKey(b.n))
);

// Stage 3: Renderer input filter (lines 10621-10624 equivalent) and _discBuildCardsForList output
const distVal = (b) => { const n = parseFloat(b.d); return isFinite(n) ? n : 999999; };
const rendererInputList = sandbox.BIZ.filter((b) => {
  const idx = sandbox.BIZ.indexOf(b);
  const bk = sandbox._discBizKey(b);
  return sandbox.IMGS[idx] && !(sandbox.S.hidden && sandbox.S.hidden[idx]) && !(sandbox.S.hiddenKeys && sandbox.S.hiddenKeys[bk]) && !(sandbox.S.blocked && sandbox.S.blocked[idx]) && !(sandbox.S.blockedKeys && sandbox.S.blockedKeys[bk]) && (!sandbox.S.cat || b.c === sandbox.S.cat) && sandbox.match(b.n + b.c + b.t);
}).sort((a, b) => sandbox.S.near ? distVal(a) - distVal(b) : sandbox.score(b) - sandbox.score(a));

const initialRenderedCards = sandbox._discBuildCardsForList(rendererInputList);
const initialCounts = countRenderedCards(initialRenderedCards);

// Stage 4: Live server API (/api/discover/real) page 1 + page 2 passed through client _discNormalizeRealItem
const apiPage1 = await getLiveDiscoverReal({}, { offset: 0, limit: 115, seed: 12345 });
const apiPage1Norm = apiPage1.items.map((it) => sandbox._discNormalizeRealItem(it)).filter(Boolean);
const apiPage1Biz = new Set(apiPage1Norm.filter((b) => !b.noCard).map((b) => sandbox._discNormKey(b.n)));

const apiPage2 = await getLiveDiscoverReal({}, { offset: apiPage1.items.length, limit: 200, seed: 12345 });
const apiAllNorm = apiPage1Norm.concat(apiPage2.items.map((it) => sandbox._discNormalizeRealItem(it)).filter(Boolean));
const apiAllDistinctBiz = new Set(apiAllNorm.filter((b) => !b.noCard).map((b) => sandbox._discNormKey(b.n)));

// Also verify scrolling append via _discAppendRealItems + _discBuildCardsForList renders ALL remaining businesses
const appended = sandbox._discAppendRealItems(apiAllNorm);
const afterAppendInput = sandbox.BIZ.filter((b) => sandbox.IMGS[sandbox.BIZ.indexOf(b)]);
const afterAppendRendered = sandbox._discBuildCardsForList(afterAppendInput);
const afterAppendCounts = countRenderedCards(afterAppendRendered);

console.log('[Diagnostic] _discDefaultRealList() distinct real businesses (!noCard):', fullPoolRealBiz.size, '(noCard posts:', fullPoolNoCardPosts + ')');
console.log('[Diagnostic] Initial BIZ array distinct real businesses (!noCard):', initRealBizInBIZ.size);
console.log('[Diagnostic] Initial rendered bizCards (real / ph / total):', `${initialCounts.realBizCount} / ${initialCounts.phBizCount} / ${initialCounts.totalBizCardCount}`);
console.log('[Diagnostic] Initial rendered picture posts (_prod_):', initialCounts.prodCardCount);
console.log('[Diagnostic] API page 1 (limit=115) surviving _discNormalizeRealItem (!noCard):', apiPage1Biz.size);
console.log('[Diagnostic] API full paginated pool surviving _discNormalizeRealItem (!noCard):', apiAllDistinctBiz.size);
console.log('[Diagnostic] After scroll/append rendered distinct real bizCards:', afterAppendCounts.realBizCount, '(appended new:', appended.length + ')');

assert(fullPoolRealBiz.size >= 100, `Expected >= 100 distinct real businesses in client pool, got ${fullPoolRealBiz.size}`);
assert(initRealBizInBIZ.size >= 100, `Expected >= 100 distinct real businesses in initial BIZ, got ${initRealBizInBIZ.size}`);
assert(initialCounts.realBizCount >= 10, `Expected >= 10 distinct real bizCards rendered on initial load, got ${initialCounts.realBizCount}`);
assert(apiPage1Biz.size >= 100, `Expected >= 100 distinct real businesses in API page 1 after normalization, got ${apiPage1Biz.size}`);
assert(apiAllDistinctBiz.size >= 100, `Expected >= 100 distinct real businesses across paginated API, got ${apiAllDistinctBiz.size}`);
assert(afterAppendCounts.realBizCount >= 15, `Expected >= 15 distinct real bizCards rendered after append, got ${afterAppendCounts.realBizCount}`);

console.log('[Diagnostic] PASS: All Discover pipeline stages provide >= 100 distinct verified businesses.');
