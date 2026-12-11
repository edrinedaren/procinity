import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');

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

// Extract _discBuildCardsForList definition
const buildStart = html.indexOf('window._discBuildCardsForList=function(list){');
const buildMarker = 'return interleaved;\n    };';
const buildEnd = html.indexOf(buildMarker, buildStart);
assert(buildStart !== -1 && buildEnd !== -1, 'Could not extract _discBuildCardsForList');
const buildCardsSnippet = html.slice(buildStart, buildEnd + buildMarker.length);

console.log('Testing Discover card markup and tap handling...');

// Simple mock DOM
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
          attrVal.split(/\s+/).filter(Boolean).forEach(c => child.classList.add(c));
        }
      }
      if (inner && inner.includes('<')) child.innerHTML = inner;
      this.children.push(child);
    }
  }
  get innerHTML() {
    return this._innerHTML ?? '';
  }
  getAttribute(name) { return this.attributes[name] ?? (name.startsWith('data-') ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] : null); }
  setAttribute(name, val) {
    this.attributes[name] = String(val);
    if (name.startsWith('data-')) {
      const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[prop] = String(val);
    }
  }
  hasAttribute(name) { return name in this.attributes; }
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
  closest(selector) {
    let curr = this;
    while (curr) {
      if (curr.matches && curr.matches(selector)) return curr;
      curr = curr.parentNode;
    }
    return null;
  }
  matches(selector) {
    if (selector.startsWith('#')) {
      const id = selector.slice(1);
      return this.id === id || this.getAttribute('id') === id;
    }
    if (selector.startsWith('.')) {
      const cls = selector.slice(1);
      return this.classList.has(cls);
    }
    if (selector.startsWith('[')) {
      const inside = selector.slice(1, -1);
      if (inside.includes('=')) {
        const eqIdx = inside.indexOf('=');
        const k = inside.slice(0, eqIdx).trim();
        const v = inside.slice(eqIdx + 1).replace(/^["']|["']$/g, '');
        return this.getAttribute(k) === v;
      }
      return this.hasAttribute(inside);
    }
    return this.tagName.toLowerCase() === selector.toLowerCase();
  }
  querySelectorAll(selector) {
    const res = [];
    function walk(node) {
      for (const ch of node.children) {
        if (ch.matches(selector)) res.push(ch);
        walk(ch);
      }
    }
    walk(this);
    return res;
  }
  querySelector(selector) {
    const all = this.querySelectorAll(selector);
    return all[0] || null;
  }
}

const sandbox = {
  window: null,
  document: {
    createElement: (tag) => new MockElement(tag),
    getElementById: () => null,
    addEventListener: () => {},
    documentElement: { clientHeight: 800, scrollHeight: 0 },
    body: new MockElement('body'),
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
  score: () => 1,
  match: () => true,
  addEventListener: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  Math, Date, Number, String, Array, Object, JSON, RegExp, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent,
};
sandbox.window = sandbox;

vm.runInNewContext(discoverPipelineScript, sandbox);
vm.runInNewContext(buildCardsSnippet, sandbox);

const cardsHtml = sandbox._discBuildCardsForList(sandbox.BIZ.slice(0, 10));
assert(cardsHtml.length > 0, 'Generated Discover cards should not be empty');

// Parse cards HTML into basic check
const postCards = cardsHtml.filter(h => h.includes('data-disc-type="post"'));
assert(postCards.length > 0, 'Must generate cards with data-disc-type="post"');

for (const pc of postCards) {
  assert(pc.includes('data-disc-i2='), 'Post card must have data-disc-i2 attribute');
  assert(pc.includes('data-disc-gkey='), 'Post card must have data-disc-gkey attribute');
  assert(pc.includes('disc-biz-name') || pc.includes('data-disc-biz='), 'Post card must mark business name distinctly');
}

console.log('PASS: Post cards properly include data-disc-i2, data-disc-gkey, and disc-biz-name attributes.');

// Test openDiscoverPostModal markup & behavior
const modalStart = html.indexOf('window.openDiscoverPostModal=function(b, gKey, pText, i2){');
const modalMarker = 'document.body.appendChild(o);\n    };';
const modalEnd = html.indexOf(modalMarker, modalStart);
assert(modalStart !== -1 && modalEnd !== -1, 'Could not extract openDiscoverPostModal');
const modalSnippet = html.slice(modalStart, modalEnd + modalMarker.length);

let openedProfileId = null;
sandbox.openProfile = function(id) { openedProfileId = id; };
sandbox.discImgs = function() { return { prod: ['/test.jpg'] }; };
sandbox.galHTML = function() { return '<div>gallery</div>'; };
sandbox.IMGS = [];

vm.runInNewContext(modalSnippet, sandbox);
assert(typeof sandbox.openDiscoverPostModal === 'function', 'openDiscoverPostModal must be a function');

const testBiz = sandbox.BIZ[0] || { n: 'Spotclean Drycleaners', loc: 'Kampala', d: '2.5 km', t: 'Best laundry in town' };
sandbox.openDiscoverPostModal(testBiz, 0, 'Professional dry cleaning and garment care chain', 0);

const modal = sandbox.document.body.children.find(c => c.id === 'discPostModal');
assert(modal, '#discPostModal must be appended to body');

// Must include exactly one three horizontal dots button [data-dm]
const dmButtons = modal.querySelectorAll('[data-dm="0"]');
assert.equal(dmButtons.length, 1, 'Modal must include exactly one three horizontal dots more options button [data-dm="0"]');

// Must include business name with data-disc-biz / #dpmBizName
const bizNameEl = modal.querySelector('#dpmBizName');
assert(bizNameEl, 'Modal must include business name element #dpmBizName');
assert(modal.innerHTML.includes(testBiz.n), 'Modal must render the business name');

// Must NOT include unrequested UI elements
assert(!modal.innerHTML.toLowerCase().includes('posted by'), 'Modal must not contain "Posted by"');
assert(!modal.innerHTML.includes('View Business Profile'), 'Modal must not contain "View Business Profile" button');
assert(!modal.innerHTML.includes('class="cover"'), 'Modal photo must not use .cover class which shrinks photos');

// Tapping business name should open profile
if (bizNameEl.onclick) bizNameEl.onclick();
assert.equal(openedProfileId, 0, 'Tapping business name in post modal must call openProfile(i2)');

console.log('PASS: openDiscoverPostModal includes three dots button, business name, normal photo layout, and no unwanted controls.');
