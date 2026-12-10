import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { getLiveDiscoverReal } from '../src/discoverProvider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');
const schemaSql = fs.readFileSync(path.join(rootDir, 'schema.sql'), 'utf-8');

function createSqliteD1(sqlite) {
  return {
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args.map((arg) => (arg === undefined ? null : arg));
          return this;
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...boundArgs);
          if (!row) return null;
          return col ? row[col] : row;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...boundArgs);
          return { results: results || [], success: true, meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...boundArgs);
          return { success: true, meta: { changes: meta.changes, last_row_id: Number(meta.lastInsertRowid || 0) } };
        },
      };
    },
  };
}

function extractScriptBlock(marker) {
  const idx = html.indexOf(marker);
  assert(idx !== -1, `Could not find marker: ${marker}`);
  const start = html.lastIndexOf('<script>', idx);
  const end = html.indexOf('</script>', idx);
  assert(start !== -1 && end !== -1, `Could not extract script block around ${marker}`);
  return html.slice(start + '<script>'.length, end);
}

const dataBlock = extractScriptBlock('var REAL_BIZ=[');
const avsIdx = dataBlock.indexOf('var AVS=[');
const discoverPipelineScript = avsIdx !== -1 ? dataBlock.slice(0, avsIdx) : dataBlock;

const buildStart = html.indexOf('window._discBuildCardsForList=function(list){');
const buildMarker = 'return interleaved;\n    };';
const buildEnd = html.indexOf(buildMarker, buildStart);
assert(buildStart !== -1 && buildEnd !== -1, 'Could not extract _discBuildCardsForList');
const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

// Set up an actual Procinity SQLite database with 1 registered business (with logo) and 1 registered business (without logo)
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(schemaSql);

const now = Date.now();
const regBizId = 'biz_reg_test_001';
const regBizLogo = '/api/images/businesses/biz_reg_test_001/logo/brand.png';
const regBizCover = '/api/images/businesses/biz_reg_test_001/gallery/interior.jpg';

sqlite.prepare(
  'INSERT INTO businesses(id,user_id,name,category,location,phone,email,description,logo,images,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'
).run(
  regBizId,
  'user_test_001',
  'Kampala Registered Roastery',
  'Restaurants',
  'Kololo, Kampala',
  '+256 700 123456',
  'hello@roastery.ug',
  'Specialty Ugandan coffee roastery registered on Procinity.',
  regBizLogo,
  JSON.stringify([regBizCover]),
  now,
  now
);

const sandbox = {
  window: null,
  fetch: async (url) => {
    if (String(url).startsWith('/api/businesses')) {
      const rows = sqlite.prepare('SELECT id, name, category, location, logo, images FROM businesses ORDER BY created_at DESC LIMIT 200').all();
      return {
        ok: true,
        json: async () => ({ businesses: rows }),
      };
    }
    return { ok: false, json: async () => ({}) };
  },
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

vm.runInNewContext(discoverPipelineScript, sandbox);
vm.runInNewContext(buildCardsSnippet, sandbox);

const env = { DB: createSqliteD1(sqlite) };

// 1. Live provider call against SQLite DB
const apiRes = await getLiveDiscoverReal(env, { offset: 0, limit: 250, seed: 42 });
const regItem = apiRes.items.find((it) => it.id === `disc_db_${regBizId}`);
const unregWithExternalLogo = apiRes.items.find((it) => it.n === "Café Javas (CJ's)");

assert(regItem, 'Expected registered DB business in /api/discover/real response');
assert.equal(regItem.registered, true, 'Registered business must have registered=true');
assert.equal(regItem.logo, regBizLogo, 'Registered business must keep its own Procinity logo');
assert.equal(regItem.img, regBizCover, 'Registered business must keep its genuine cover photo');

assert(unregWithExternalLogo, "Expected unregistered external business Café Javas (CJ's) in /api/discover/real response");
assert.equal(unregWithExternalLogo.registered, false, 'Unregistered external business must have registered=false');
assert.equal(unregWithExternalLogo.logo, '', 'Unregistered external business must not expose external logo from API');
assert.equal(
  unregWithExternalLogo.img,
  'https://cafejavas.co.ug/root-assets/images/banner-3.jpg',
  'Unregistered business must preserve its genuine cover photo'
);

// 2. Sync live /api/businesses lookup in client VM
const synced = await sandbox._discSyncRegLookup(true);
assert.equal(synced, true, 'Expected _discSyncRegLookup to sync from /api/businesses');

// 3. Normalize both + static REAL_BIZ item with external real-world logo + legacy placeholder BIZ[1]
const normReg = sandbox._discNormalizeRealItem(regItem);
const staticUnregRaw = sandbox.REAL_BIZ.find((x) => x.id === 'disc_quality_cuts');
assert(staticUnregRaw && staticUnregRaw.logo, 'Expected static REAL_BIZ Quality Cuts entry with external real-world logo');
const normUnregStatic = sandbox._discNormalizeRealItem(staticUnregRaw);

assert.equal(normReg.registered, true);
assert.equal(normUnregStatic.registered, false, 'External static business with real-world logo must NOT be treated as registered');

sandbox._discAppendRealItems([normReg, normUnregStatic]);
const regBizObj = sandbox.BIZ.find((b) => b && b.id === regItem.id);
const unregBizObj = sandbox.BIZ.find((b) => b && b.id === staticUnregRaw.id);
const placeholderUnregObj = sandbox.BIZ[1]; // Thread & Style Boutique (unregistered mock)
assert(regBizObj && unregBizObj && placeholderUnregObj);

const regCardHtml = sandbox._discBuildCardsForList([regBizObj]).find((h) => h.includes('real_biz_'));
const unregCardHtml = sandbox._discBuildCardsForList([unregBizObj]).find((h) => h.includes('real_biz_'));
const phCardHtml = sandbox._discBuildCardsForList([placeholderUnregObj, sandbox.BIZ[2]]).find((h) => h.includes('ph_biz_'));

assert(regCardHtml, 'Expected rendered bizCard HTML for registered business');
assert(unregCardHtml, 'Expected rendered bizCard HTML for unregistered business');
assert(phCardHtml, 'Expected rendered bizCard HTML for unregistered placeholder business');

const regLogoMatch = regCardHtml.match(/class="disc-biz-logo"[^>]*><img[^>]*src="([^"]+)"/);
const regCoverMatch = regCardHtml.match(/class="cover"[^>]*><img[^>]*src="([^"]+)"/);
const unregLogoMatch = unregCardHtml.match(/class="disc-biz-logo"[^>]*><img[^>]*src="([^"]+)"/);
const unregCoverMatch = unregCardHtml.match(/class="cover"[^>]*><img[^>]*src="([^"]+)"/);
const phLogoMatch = phCardHtml.match(/class="disc-biz-logo"[^>]*><img[^>]*src="([^"]+)"/);

assert(regLogoMatch && regLogoMatch[1] === regBizLogo, `Expected registered business logo ${regBizLogo}, got ${regLogoMatch && regLogoMatch[1]}`);
assert(regCoverMatch && regCoverMatch[1] === regBizCover, 'Registered business cover photo altered');
assert(
  unregLogoMatch && unregLogoMatch[1] === '/assets/aistudio/icon-maskable-512_ea8ee004.png',
  `Expected Procinity app logo for unregistered business, got ${unregLogoMatch && unregLogoMatch[1]}`
);
assert(
  unregCoverMatch && unregCoverMatch[1] === staticUnregRaw.img,
  'Unregistered business cover photo altered'
);
assert(
  phLogoMatch && phLogoMatch[1] === '/assets/aistudio/icon-maskable-512_ea8ee004.png',
  `Expected Procinity app logo for unregistered placeholder business, got ${phLogoMatch && phLogoMatch[1]}`
);

console.log('PASS: Discover business-logo rule verified with actual DB + /api/businesses + client renderer:');
console.log(' - Registered business:', regItem.n, '-> logo:', regLogoMatch[1], '| cover:', regCoverMatch[1]);
console.log(' - Unregistered external business (had external logo):', staticUnregRaw.n, '-> logo:', unregLogoMatch[1], '| cover:', unregCoverMatch[1]);
console.log(' - Unregistered placeholder business:', placeholderUnregObj.n, '-> logo:', phLogoMatch[1]);
