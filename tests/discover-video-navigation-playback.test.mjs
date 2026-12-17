import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');

console.log('--- Testing Procinity Video Post Navigation & Detailed View Playback ---');

// Mock DOM environment
class MockNode {
  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = {};
    this.classList = new Set();
    this.style = {};
    this.onclick = null;
    this._listeners = {};
    this._innerHTML = '';
    this.paused = true;
    this.muted = true;
    this.currentTime = 0;
    this.duration = 15;
    this.readyState = 4;
  }
  addEventListener(event, fn) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(fn);
  }
  removeEventListener(event, fn) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter(cb => cb !== fn);
  }
  dispatchEvent(event) {
    if (typeof this['on' + event] === 'function') this['on' + event]({ target: this, type: event });
    const list = this._listeners[event] || [];
    for (const fn of list) fn({ target: this, type: event });
  }
  play() {
    if (this._playReject) {
      return Promise.reject(new Error('NotAllowedError: play() failed because the user didn\'t interact with the document first'));
    }
    this.paused = false;
    this.dispatchEvent('play');
    this.dispatchEvent('playing');
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent('pause');
  }
  load() {
    this.dispatchEvent('loadstart');
  }
  get src() { return this.getAttribute('src') || ''; }
  set src(val) { this.setAttribute('src', val); }
  getAttribute(name) {
    return this.attributes[name] ?? (name.startsWith('data-') ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] : null);
  }
  setAttribute(name, val) {
    this.attributes[name] = String(val);
    if (name.startsWith('data-')) {
      const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[prop] = String(val);
    }
    if (name === 'id') this.id = String(val);
  }
  hasAttribute(name) { return name in this.attributes; }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name.startsWith('data-')) {
      const prop = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      delete this.dataset[prop];
    }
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
      this.parentNode = null;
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
    const parts = selector.split(',').map(s => s.trim());
    for (const part of parts) {
      const tokens = part.match(/(#[a-z0-9_-]+|\.[a-z0-9_-]+|\[[^\]]+\]|^[a-z0-9]+)/gi);
      if (!tokens || !tokens.length) continue;
      let allMatch = true;
      for (const tok of tokens) {
        if (tok.startsWith('#')) {
          if (this.id !== tok.slice(1) && this.getAttribute('id') !== tok.slice(1)) { allMatch = false; break; }
        } else if (tok.startsWith('.')) {
          if (!this.classList.has(tok.slice(1))) { allMatch = false; break; }
        } else if (tok.startsWith('[')) {
          const inside = tok.slice(1, -1);
          if (inside.includes('=')) {
            const eqIdx = inside.indexOf('=');
            const k = inside.slice(0, eqIdx).trim();
            const v = inside.slice(eqIdx + 1).replace(/^["']|["']$/g, '');
            if (this.getAttribute(k) !== v) { allMatch = false; break; }
          } else if (!this.hasAttribute(inside)) { allMatch = false; break; }
        } else {
          if (this.tagName.toLowerCase() !== tok.toLowerCase()) { allMatch = false; break; }
        }
      }
      if (allMatch) return true;
    }
    return false;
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
    return this.querySelectorAll(selector)[0] || null;
  }
  set innerHTML(val) {
    this._innerHTML = String(val);
    this.children = [];
    const tagRegex = /<([a-z0-9]+)([^>]*)>(?:([\s\S]*?)<\/\1>)?/gi;
    let match;
    while ((match = tagRegex.exec(val)) !== null) {
      const tag = match[1];
      const attrStr = match[2];
      const inner = match[3] || '';
      const child = new MockNode(tag);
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
      else child._innerHTML = inner;
      this.children.push(child);
    }
  }
  get innerHTML() {
    return this._innerHTML;
  }
  get textContent() {
    return this._textContent || this._innerHTML.replace(/<[^>]*>/g, '');
  }
  set textContent(txt) {
    this._textContent = String(txt);
  }
}

// Extract the required functions from index.html
function extractBlock(startMarker, endMarker) {
  const sIdx = html.indexOf(startMarker);
  assert(sIdx !== -1, `Could not find start: ${startMarker}`);
  const eIdx = html.indexOf(endMarker, sIdx);
  assert(eIdx !== -1, `Could not find end: ${endMarker}`);
  return html.slice(sIdx, eIdx + endMarker.length);
}

const mockDoc = {
  createElement: (t) => new MockNode(t),
  getElementById: (id) => {
    function find(n) {
      if (n.id === id) return n;
      for (const ch of n.children) {
        const found = find(ch);
        if (found) return found;
      }
      return null;
    }
    return find(mockDoc.body);
  },
  body: new MockNode('body'),
  addEventListener: () => {},
  removeEventListener: () => {},
  documentElement: { clientHeight: 800, scrollHeight: 0 }
};

let nextTimerId = 1;
const pendingTimers = new Map();
function fakeSetTimeout(fn, ms) {
  const id = nextTimerId++;
  pendingTimers.set(id, { fn, ms: Number(ms) || 0 });
  return id;
}
function fakeClearTimeout(id) {
  pendingTimers.delete(id);
}
function advanceFakeTimers(minMs = 0) {
  for (const [id, entry] of Array.from(pendingTimers.entries())) {
    if (entry.ms >= minMs) {
      pendingTimers.delete(id);
      entry.fn();
    }
  }
}

const sandbox = {
  window: null,
  document: mockDoc,
  navigator: { onLine: true },
  esc: (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  fmtCountdown: (s) => `${Math.floor(s/60)}:${('0'+(s%60)).slice(-2)}`,
  fmtElapsed: (s) => `00:${('0'+s).slice(-2)}`,
  fmtDuration: (s) => `0:${('0'+s).slice(-2)}`,
  setTimeout: fakeSetTimeout,
  clearTimeout: fakeClearTimeout,
  Map, WeakMap, Math, Number, String, Array, Object, RegExp, isFinite, Promise, console
};
sandbox.window = sandbox;

// Run openDiscoverVideoModal
const modalCode = extractBlock('if(!window.openDiscoverVideoModal){', 'window._discBindDiscoverCardHandlers(v);');
vm.runInNewContext(modalCode.replace('window._discBindDiscoverCardHandlers(v);', ''), sandbox);

assert(typeof sandbox.openDiscoverVideoModal === 'function', 'openDiscoverVideoModal must be defined');

// Scenario 1 & 2: Test entire video post clickable (video, thumbnail, caption, location)
console.log('Testing Scenario 1 & 2: Clickable video card targets...');

const sampleVideo1 = {
  id: 'vid_test_1',
  caption: 'Handcrafted leather boots and accessories at Kampala Leather Works',
  businessName: 'Kampala Leather Works',
  category: 'Boutiques',
  location: 'Kampala Road, Plot 14',
  videoUrl: 'https://example.com/video1.mp4',
  videoUrlLow: 'https://example.com/video1_low.mp4',
  thumbnailUrl: 'https://example.com/thumb1.jpg',
  durationSec: 25,
  author: 'Kampala Leather Works',
  sourceUrl: 'https://example.com/src1'
};

const sampleVideo2 = {
  id: 'vid_test_2',
  caption: 'Artisan sourdough pastries and fresh coffee at Cafe Roma',
  businessName: 'Cafe Roma',
  category: 'Restaurants',
  location: 'Kololo Hill Road',
  videoUrl: 'https://example.com/video2.mp4',
  videoUrlLow: 'https://example.com/video2_low.mp4',
  thumbnailUrl: 'https://example.com/thumb2.jpg',
  durationSec: 18,
  author: 'Cafe Roma',
  sourceUrl: 'https://example.com/src2'
};

sandbox._discVideoMgr = {
  getById: (id) => (id === sampleVideo1.id ? sampleVideo1 : (id === sampleVideo2.id ? sampleVideo2 : null)),
  isDataSaver: () => false,
  fmtCountdown: sandbox.fmtCountdown,
  fmtElapsed: sandbox.fmtElapsed,
  fmtDuration: sandbox.fmtDuration
};

sandbox._discVideoPlayback = {
  setModalOpen: (flag) => { sandbox._discVideoPlayback.modalOpen = flag; },
  modalOpen: false
};

// Simulate card DOM element for video 1
function createMockCard(v) {
  const card = new MockNode('div');
  card.className = 'card';
  card.setAttribute('data-disc-type', 'video');
  card.setAttribute('data-disc-video-id', v.id);
  card.setAttribute('data-vid-duration', v.durationSec);

  const cover = new MockNode('div');
  cover.className = 'cover';
  cover.parentNode = card;
  card.children.push(cover);

  const thumb = new MockNode('img');
  thumb.className = 'disc-vid-thumb';
  thumb.parentNode = cover;
  cover.children.push(thumb);

  const vEl = new MockNode('video');
  vEl.className = 'disc-vid-el';
  vEl.parentNode = cover;
  cover.children.push(vEl);

  const muteBtn = new MockNode('button');
  muteBtn.setAttribute('data-vid-mute', '1');
  muteBtn.parentNode = cover;
  cover.children.push(muteBtn);
  muteBtn.onclick = (e) => { e.stopPropagation(); card.dataset.userUnmuted = card.dataset.userUnmuted === '1' ? '0' : '1'; };

  const pad = new MockNode('div');
  pad.className = 'pad';
  pad.parentNode = card;
  card.children.push(pad);

  const captionP = new MockNode('p');
  captionP.textContent = v.caption;
  captionP.parentNode = pad;
  pad.children.push(captionP);

  const dmBtn = new MockNode('button');
  dmBtn.setAttribute('data-vid-dm', v.id);
  dmBtn.parentNode = pad;
  pad.children.push(dmBtn);

  // Wire card.onclick as in index.html
  card.onclick = function(e) {
    if (e.target.closest && e.target.closest('[data-vid-dm], [data-vid-mute], [data-vid-biz], [data-vid-src], a')) return;
    const vidId = card.getAttribute('data-disc-video-id') || '';
    const vObj = sandbox._discVideoMgr ? sandbox._discVideoMgr.getById(vidId) : null;
    if (vObj && sandbox.openDiscoverVideoModal) {
      sandbox.openDiscoverVideoModal(vObj, card.dataset.userUnmuted === '1', 0);
    }
  };

  return { card, cover, thumb, vEl, muteBtn, captionP, dmBtn };
}

let c1 = createMockCard(sampleVideo1);

// Test 1: Tap the video image / thumbnail
let fakeEvtThumb = { target: c1.thumb, stopPropagation: () => {} };
c1.card.onclick(fakeEvtThumb);
let modal1 = mockDoc.getElementById('discPostModal');
assert(modal1, 'Detailed view must open when tapping the video thumbnail');
assert.equal(modal1.getAttribute('data-disc-video-id'), sampleVideo1.id, 'Modal must match video 1 ID');
assert(modal1.innerHTML.includes(sampleVideo1.caption), 'Modal must display video 1 caption');

// Test 2: Tap the video title / caption
modal1.remove(); // close
assert(!mockDoc.getElementById('discPostModal'), 'Modal removed');

let fakeEvtCaption = { target: c1.captionP, stopPropagation: () => {} };
c1.card.onclick(fakeEvtCaption);
let modalAfterCaption = mockDoc.getElementById('discPostModal');
assert(modalAfterCaption, 'Detailed view must open when tapping the post caption');
assert.equal(modalAfterCaption.getAttribute('data-disc-video-id'), sampleVideo1.id);
modalAfterCaption.remove();

// Test dedicated controls don't trigger modal
let fakeEvtMute = { target: c1.muteBtn, stopPropagation: () => {} };
c1.card.onclick(fakeEvtMute);
assert(!mockDoc.getElementById('discPostModal'), 'Tapping mute button must not open modal');

let fakeEvtDm = { target: c1.dmBtn, stopPropagation: () => {} };
c1.card.onclick(fakeEvtDm);
assert(!mockDoc.getElementById('discPostModal'), 'Tapping three dots more button must not open modal');

console.log('PASS: Scenario 1 & 2 - Video image, thumbnail, and caption all open the modal; dedicated controls do not trigger navigation.');

// Scenario 3: Open different videos: each displays the correct video
console.log('Testing Scenario 3: Open different videos...');
let c2 = createMockCard(sampleVideo2);
let fakeEvt2 = { target: c2.thumb, stopPropagation: () => {} };
c2.card.onclick(fakeEvt2);
let modal2 = mockDoc.getElementById('discPostModal');
assert(modal2, 'Modal must open for video 2');
assert.equal(modal2.getAttribute('data-disc-video-id'), sampleVideo2.id);
assert(modal2.innerHTML.includes('Cafe Roma'), 'Modal must feature Cafe Roma');
assert(modal2.innerHTML.includes('Dining & Culinary Showcase'), 'Modal must show Dining showcase for restaurant video');
modal2.remove();
console.log('PASS: Scenario 3 - Each video displays its distinct data and showcase type.');

// Scenario 4: Confirm selected video actually plays in detailed view
console.log('Testing Scenario 4: Autoplay and playback in detailed view...');
sandbox.openDiscoverVideoModal(sampleVideo1, false, 0);
let m = mockDoc.getElementById('discPostModal');
assert(m, 'Modal opened');
let vidEl = m.querySelector('#dpmVideoEl');
assert(vidEl, '#dpmVideoEl exists');
assert.equal(vidEl.getAttribute('src'), sampleVideo1.videoUrl, 'Video element must have correct video URL');
assert.equal(vidEl.paused, false, 'Video must be playing in detailed view');
assert.equal(vidEl.muted, true, 'Video starts muted per mobile policy');

// Verify Tap for sound notice is removed
assert(!m.querySelector('#dpmSoundNotice'), '#dpmSoundNotice prompt must be removed');

// Verify bottom play/pause button is removed
assert(!m.querySelector('#dpmPlayBtn'), '#dpmPlayBtn must be removed');

// Verify time badge is placed below in controls bar
let timeBadge = m.querySelector('#dpmTimeBadge');
assert(timeBadge, '#dpmTimeBadge exists');
let controlsBar = m.querySelector('#dpmControlsBar');
assert(controlsBar && controlsBar.querySelector('#dpmTimeBadge'), '#dpmTimeBadge must be in bottom controls bar');

// Scenario 5: Detailed view opens with playback options visible for 3s then disappears; tap reveals for 3s; second tap hides immediately; pause keeps play button
console.log('Testing Scenario 5: Detailed view 3s auto-hide on open, tap-to-reveal 3s, immediate tap-to-dismiss, persistent play button...');
let centerPlayBtn = m.querySelector('#dpmCenterPlayBtn');
let muteBtn = m.querySelector('#dpmMuteBtn');
let wrapEl = m.querySelector('#dpmVideoWrap');
let settingsBtnInit = m.querySelector('#dpmSettingsBtn');
let progressBarInit = m.querySelector('#dpmProgressBar');
assert(centerPlayBtn, 'Center play/pause button must exist');
assert.equal(centerPlayBtn.style.display, 'flex', 'Center pause button must be visible initially when entering detailed view');
assert.equal(centerPlayBtn.getAttribute('aria-label'), 'Pause video', 'Center button shows Pause video while playing');
assert.equal(controlsBar.style.display, 'flex', 'Controls bar must be visible initially when entering detailed view');
assert.equal(settingsBtnInit.style.display, 'inline-flex', 'Settings button must be visible initially when entering detailed view');
assert.equal(progressBarInit.style.display, 'flex', 'Progress bar must be visible initially when entering detailed view');
assert(Array.from(pendingTimers.values()).some(t => t.ms === 3000), '3000ms auto-hide timer must be scheduled on detailed view entry');

// 5a: After 3 seconds in detailed view, initial playback options disappear automatically
advanceFakeTimers(3000);
assert.equal(vidEl.paused, false, 'Video continues playing after initial controls auto-hide');
assert.equal(centerPlayBtn.style.display, 'none', 'Center button disappears after 3 seconds of entering detailed view');
assert.equal(controlsBar.style.display, 'none', 'Controls bar disappears after 3 seconds of entering detailed view');
assert.equal(settingsBtnInit.style.display, 'none', 'Settings button disappears after 3 seconds of entering detailed view');
assert.equal(progressBarInit.style.display, 'none', 'Progress bar disappears after 3 seconds of entering detailed view');

// 5b: Tapping video screen reveals playback options (including pause button) WITHOUT pausing video
wrapEl.onclick({ target: wrapEl, stopPropagation: () => {} });
assert.equal(vidEl.paused, false, 'Video must NOT pause immediately when tapped');
assert.equal(centerPlayBtn.style.display, 'flex', 'Pause button must appear in the middle of the screen');
assert.equal(centerPlayBtn.getAttribute('aria-label'), 'Pause video', 'Center button must be in pause state while playing');
assert.equal(controlsBar.style.display, 'flex', 'Controls bar must appear on tap');
assert.equal(settingsBtnInit.style.display, 'inline-flex', 'Settings button must appear on tap');
assert.equal(progressBarInit.style.display, 'flex', 'Progress bar must appear on tap');

// 5c: Tapping anywhere on video screen without a button hides playback options immediately (without waiting 3s)
wrapEl.onclick({ target: wrapEl, stopPropagation: () => {} });
assert.equal(vidEl.paused, false, 'Video keeps playing when dismissing playback options');
assert.equal(centerPlayBtn.style.display, 'none', 'Center button disappears immediately on second tap');
assert.equal(controlsBar.style.display, 'none', 'Controls bar disappears immediately on second tap');
assert.equal(settingsBtnInit.style.display, 'none', 'Settings button disappears immediately on second tap');
assert.equal(progressBarInit.style.display, 'none', 'Progress bar disappears immediately on second tap');

// 5d: Tapping video reveals playback options for 3 seconds then they automatically disappear
wrapEl.onclick({ target: wrapEl, stopPropagation: () => {} });
assert.equal(centerPlayBtn.style.display, 'flex', 'Playback options appear on tap');
assert(Array.from(pendingTimers.values()).some(t => t.ms === 3000), '3000ms auto-hide timer must be scheduled');
advanceFakeTimers(3000);
assert.equal(centerPlayBtn.style.display, 'none', 'Center button disappears after 3 seconds');
assert.equal(controlsBar.style.display, 'none', 'Controls bar disappears after 3 seconds');
assert.equal(settingsBtnInit.style.display, 'none', 'Settings button disappears after 3 seconds');
assert.equal(progressBarInit.style.display, 'none', 'Progress bar disappears after 3 seconds');

// 5e: Tap video to show pause button, then tap pause button -> pauses video and play button remains on screen
wrapEl.onclick({ target: wrapEl, stopPropagation: () => {} });
assert.equal(centerPlayBtn.getAttribute('aria-label'), 'Pause video', 'Pause button is shown');
centerPlayBtn.onclick({ stopPropagation: () => {} });
assert.equal(vidEl.paused, true, 'Video pauses when pause button is tapped');
assert.equal(centerPlayBtn.getAttribute('aria-label'), 'Play video', 'Center button switches to Play icon');
assert.equal(centerPlayBtn.style.display, 'flex', 'Play button must remain on the screen when paused');
advanceFakeTimers(3000);
assert.equal(centerPlayBtn.style.display, 'flex', 'Play button must remain on screen even after 3 seconds while paused');

// 5f: Tapping center play button resumes playback and hides playback options
centerPlayBtn.onclick({ stopPropagation: () => {} });
assert.equal(vidEl.paused, false, 'Video must resume playback when center play button tapped');
assert.equal(centerPlayBtn.style.display, 'none', 'Center play button must hide when resumed');

// 5g: Test mute toggle while controls revealed
wrapEl.onclick({ target: wrapEl, stopPropagation: () => {} });
muteBtn.onclick({ stopPropagation: () => {} });
assert.equal(vidEl.muted, false, 'Video unmutes when mute button tapped');
muteBtn.onclick({ stopPropagation: () => {} });
assert.equal(vidEl.muted, true, 'Video mutes when mute button tapped again');

console.log('PASS: Scenario 4 & 5 - Detailed view opens with 3s controls, tap reveals for 3s, immediate second-tap dismisses, pause/play buttons behave as requested.');

// Scenario 6: Navigate back to feed and open another video
console.log('Testing Scenario 6: Back navigation and modal teardown...');
let backBtn = m.querySelector('#dpmBack');
assert(backBtn, 'Back button exists');
backBtn.onclick();
assert(!mockDoc.getElementById('discPostModal'), 'Modal must be removed on back tap');
assert.equal(sandbox._discVideoPlayback.modalOpen, false, 'Modal state resets');

// Now open video 2
sandbox.openDiscoverVideoModal(sampleVideo2, true, 5);
let m2 = mockDoc.getElementById('discPostModal');
assert(m2, 'Second video opens cleanly');
let vidEl2 = m2.querySelector('#dpmVideoEl');
assert.equal(vidEl2.getAttribute('src'), sampleVideo2.videoUrl);
assert.equal(vidEl2.currentTime, 5, 'Resumes from specified startTime');
m2.remove();
console.log('PASS: Scenario 6 - Clean modal teardown and sequential opening of multiple videos.');

// Scenario 7: Test slow connections, autoplay blocking, and playback failures
console.log('Testing Scenario 7: Autoplay restriction fallback and error retry...');

// 7a: Autoplay unmuted restriction test
// When mobile browser rejects unmuted autoplay, attemptPlay must fall back to muted autoplay
const restrictedVideo = new MockNode('video');
restrictedVideo.id = 'dpmVideoEl';
// Mock play failure when unmuted
let originalPlay = MockNode.prototype.play;
MockNode.prototype.play = function() {
  if (!this.muted) {
    return Promise.reject(new Error('NotAllowedError'));
  }
  this.paused = false;
  this.dispatchEvent('playing');
  return Promise.resolve();
};

sandbox.openDiscoverVideoModal(sampleVideo1, true, 0); // Requested unmuted
let mRestricted = mockDoc.getElementById('discPostModal');
let vRestricted = mRestricted.querySelector('#dpmVideoEl');
// After unmuted rejection was caught, it should have fallen back to muted=true and played
await new Promise(r => setTimeout(r, 50));
assert.equal(vRestricted.muted, true, 'Must fall back to muted=true when unmuted autoplay is rejected');
assert.equal(vRestricted.paused, false, 'Video must still play smoothly in muted fallback mode');

// 7b: Error handling & Retry option
let errorOverlay = mRestricted.querySelector('#dpmErrorOverlay');
let retryBtn = mRestricted.querySelector('#dpmRetryBtn');
assert(errorOverlay && retryBtn, 'Error overlay and retry button must be available');

// Trigger video error (e.g. network timeout or buffer failure)
vRestricted.dispatchEvent('error');
assert.equal(errorOverlay.style.display, 'flex', 'Error overlay must display on media error');
assert(mockDoc.getElementById('discPostModal'), 'Modal must NOT be closed on error (allows retry)');

// Tap Retry button
retryBtn.onclick({ stopPropagation: () => {} });
assert.equal(errorOverlay.style.display, 'none', 'Error overlay hides on retry');
assert.equal(vRestricted.getAttribute('src'), sampleVideo1.videoUrlLow, 'Switched to low-quality URL on retry for resilient loading');

// Restore original play
MockNode.prototype.play = originalPlay;
mRestricted.remove();

console.log('PASS: Scenario 7 - Handled mobile autoplay restrictions gracefully and provided error retry without crashing.');

// Scenario 8: YouTube-style progression bar on video screen in detailed view
console.log('Testing Scenario 8: YouTube-style progression bar shows watched progress and supports seeking...');
sandbox.openDiscoverVideoModal(sampleVideo1, false, 0);
let mProg = mockDoc.getElementById('discPostModal');
assert(mProg, 'Modal opened for progression bar test');
let progressBar = mProg.querySelector('#dpmProgressBar');
let progressTrack = mProg.querySelector('#dpmProgressTrack');
let progressWatched = mProg.querySelector('#dpmProgressWatched');
let progressScrubber = mProg.querySelector('#dpmProgressScrubber');
let progVideoEl = mProg.querySelector('#dpmVideoEl');

assert(progressBar, '#dpmProgressBar must exist on video screen');
assert(progressTrack, '#dpmProgressTrack must exist');
assert(progressWatched, '#dpmProgressWatched must exist');
assert(progressScrubber, '#dpmProgressScrubber must exist');

// Verify mint timeline styling
assert(progressWatched.getAttribute('style').includes('background:var(--act,#2effb9)'), 'Watched progress bar must use mint theme color');

// Test progress updates as video plays / time updates
progVideoEl.duration = 50;
progVideoEl.currentTime = 20; // 20 / 50 = 40%
progVideoEl.dispatchEvent('timeupdate');

assert.equal(progressWatched.style.width, '40%', 'Watched progress width must reflect 40% watched');
assert.equal(progressScrubber.style.left, '40%', 'Scrubber knob must align with watched 40% position');

// Test seeking by clicking progress bar
progressBar.getBoundingClientRect = () => ({ left: 0, width: 200 });
progressBar.onclick({ clientX: 150, stopPropagation: () => {} }); // 150 / 200 = 75% -> 0.75 * 50 = 37.5s

assert.equal(progVideoEl.currentTime, 37.5, 'Tapping progress bar must seek video to clicked time');
assert.equal(progressWatched.style.width, '75%', 'Progress bar width must update to 75% after seek');

mProg.remove();
console.log('PASS: Scenario 8 - Progression bar reflects watched video progress and allows seeking.');

// Scenario 9: Video settings icon, menu, playback speed, quality control, captions, and loop
console.log('Testing Scenario 9: Settings icon, menu options (playback speed, quality control, captions, loop)...');
sandbox.openDiscoverVideoModal(sampleVideo1, false, 0);
let mSet = mockDoc.getElementById('discPostModal');
assert(mSet, 'Modal opened for settings test');
let settingsBtn = mSet.querySelector('#dpmSettingsBtn');
let settingsMenu = mSet.querySelector('#dpmSettingsMenu');
let settingsMain = mSet.querySelector('#dpmSettingsMain');
let speedPanel = mSet.querySelector('#dpmSettingsSpeedPanel');
let qualityPanel = mSet.querySelector('#dpmSettingsQualityPanel');
let rowSpeed = mSet.querySelector('#dpmRowSpeed');
let rowQuality = mSet.querySelector('#dpmRowQuality');
let rowCaptions = mSet.querySelector('#dpmRowCaptions');
let rowLoop = mSet.querySelector('#dpmRowLoop');
let speedVal = mSet.querySelector('#dpmSpeedVal');
let qualityVal = mSet.querySelector('#dpmQualityVal');
let captionsVal = mSet.querySelector('#dpmCaptionsVal');
let loopVal = mSet.querySelector('#dpmLoopVal');
let captionsOverlay = mSet.querySelector('#dpmCaptionsOverlay');
let setVideoEl = mSet.querySelector('#dpmVideoEl');
let setWrapEl = mSet.querySelector('#dpmVideoWrap');

assert(settingsBtn, '#dpmSettingsBtn must exist at top right of video screen');
assert(settingsBtn.getAttribute('style').includes('top:10px') && settingsBtn.getAttribute('style').includes('right:10px'), 'Settings button must be placed at top right corner');
assert(settingsMenu, '#dpmSettingsMenu must exist');
assert(rowSpeed, 'Playback speed option row must exist');
assert(rowQuality, 'Quality control option row must exist');
assert(rowCaptions, 'Captions option row must exist');
assert(rowLoop, 'Loop video option row must exist');

// 9a: Toggle settings menu open
settingsBtn.onclick({ stopPropagation: () => {} });
assert.equal(settingsMenu.style.display, 'block', 'Settings menu must open on settings button click');

// 9b: Test Playback speed option
rowSpeed.onclick({ stopPropagation: () => {} });
assert.equal(settingsMain.style.display, 'none', 'Main settings panel hides when opening speed panel');
assert.equal(speedPanel.style.display, 'block', 'Speed panel opens');
// Pick 1.5x speed
let btn15x = speedPanel.querySelector('[data-dpm-speed="1.5"]');
assert(btn15x, '1.5x speed option must exist');
btn15x.onclick({ stopPropagation: () => {} });
assert.equal(setVideoEl.playbackRate, 1.5, 'Video playbackRate must be set to 1.5');
assert.equal(speedVal.textContent, '1.5x', 'Speed value label must update to 1.5x');
assert.equal(settingsMain.style.display, 'block', 'Returns to main panel after selecting speed');

// 9c: Test Quality control option
rowQuality.onclick({ stopPropagation: () => {} });
assert.equal(settingsMain.style.display, 'none', 'Main settings panel hides when opening quality panel');
assert.equal(qualityPanel.style.display, 'block', 'Quality panel opens');
// Pick 720p Data Saver
let btn720p = qualityPanel.querySelector('[data-dpm-quality="720p"]');
assert(btn720p, '720p quality option must exist');
setVideoEl.currentTime = 8;
btn720p.onclick({ stopPropagation: () => {} });
assert.equal(setVideoEl.getAttribute('src'), sampleVideo1.videoUrlLow, 'Video src must switch to low quality stream');
assert.equal(setVideoEl.currentTime, 8, 'Playback position must be preserved across quality switch');
assert.equal(qualityVal.textContent, '720p', 'Quality value label must update');

// 9d: Test Captions option
assert(captionsOverlay.getAttribute('style').includes('display:none') || captionsOverlay.style.display === 'none', 'Captions initially hidden');
rowCaptions.onclick({ stopPropagation: () => {} });
assert.equal(captionsOverlay.style.display, 'flex', 'Captions overlay must display when captions toggled on');
assert.equal(captionsVal.textContent, 'On', 'Captions label must say On');
assert(captionsOverlay.innerHTML.includes(sampleVideo1.caption), 'Captions must show video caption text');
rowCaptions.onclick({ stopPropagation: () => {} });
assert.equal(captionsOverlay.style.display, 'none', 'Captions overlay must hide when captions toggled off');
assert.equal(captionsVal.textContent, 'Off', 'Captions label must say Off');

// 9e: Test Loop video option
assert.equal(loopVal.textContent, 'On', 'Loop initially on');
rowLoop.onclick({ stopPropagation: () => {} });
assert.equal(setVideoEl.loop, false, 'Video loop disabled');
assert.equal(loopVal.textContent, 'Off', 'Loop label says Off');
rowLoop.onclick({ stopPropagation: () => {} });
assert.equal(setVideoEl.loop, true, 'Video loop re-enabled');
assert.equal(loopVal.textContent, 'On', 'Loop label says On');

// 9f: Tapping video outside menu dismisses menu without pausing
assert.equal(settingsMenu.style.display, 'block', 'Menu still open');
let wasPausedBeforeDismiss = setVideoEl.paused;
setWrapEl.onclick({ target: setWrapEl, stopPropagation: () => {} });
assert.equal(settingsMenu.style.display, 'none', 'Tapping video screen must close settings menu');
assert.equal(setVideoEl.paused, wasPausedBeforeDismiss, 'Dismissing settings menu must not toggle play/pause');

mSet.remove();
console.log('PASS: Scenario 9 - Settings icon and all 4 options (speed, quality, captions, loop) work seamlessly.');

// Scenario 10: Personal creator video removes Shared by card and shows link to original creator's video
console.log('Testing Scenario 10: Personal creator video displays original video link and no Shared by card...');
const samplePersonalVideo = {
  id: 'creator_soc_tt_7715582002417716511',
  sourceProvider: 'creator_personal',
  caption: 'A little day trip to Florence from Rome',
  businessName: 'winnie',
  author: 'winnie',
  category: 'Resorts',
  location: 'United States',
  videoUrl: '/api/discover/videos/media/creator_soc_tt_7715582002417716511',
  videoUrlLow: '/api/discover/videos/media/creator_soc_tt_7715582002417716511?q=h264',
  thumbnailUrl: '/api/discover/videos/thumb/creator_soc_tt_7715582002417716511',
  durationSec: 42,
  sourceUrl: 'https://www.tiktok.com/@winniezhu/video/7715582002417716511',
  upstreamPostRef: 'https://www.tiktok.com/@winniezhu/video/7715582002417716511'
};
sandbox.openDiscoverVideoModal(samplePersonalVideo, false, 0);
let mPers = mockDoc.getElementById('discPostModal');
assert(mPers, 'Modal opened for personal creator video');
assert(!mPers.innerHTML.includes('Shared by'), 'Must NOT display Shared by card');
let origLink = mPers.querySelector('#dpmOrigCreatorLink');
assert(origLink, 'Must display original creator video link');
assert.equal(origLink.getAttribute('href'), samplePersonalVideo.sourceUrl, 'Link must point to original creator video URL');
assert(origLink.textContent.includes(samplePersonalVideo.author), 'Link must display original creator name');
assert(!origLink.textContent.includes('Watch original video'), 'Link must not display Watch original video prompt');
mPers.remove();
console.log('PASS: Scenario 10 - Shared by card removed and original creator video link rendered.');

// Scenario 11: Discover initial view keeps pause, unmute, and time visible; tapping video opens Detailed View where playback options disappear after 3s
console.log('Testing Scenario 11: Discover initial view visible controls & 1-tap opening Detailed View with 3s auto-hide...');
const playbackBlock = extractBlock('if(!window._discVideoPlayback){', 'window._discPauseAllVideos=function(){if(window._discVideoPlayback)window._discVideoPlayback.pauseAll();};\n  }');
const cardBindStart = html.indexOf('if(!window._discBindDiscoverCardHandlers){');
const cardBindEnd = html.indexOf('if(!window.openDiscoverPostModal){', cardBindStart);
const cardBindBlock = html.slice(cardBindStart, cardBindEnd);

const discSandbox = {
  window: null,
  document: {
    ...mockDoc,
    visibilityState: 'visible',
    querySelectorAll: () => [],
    addEventListener: () => {},
  },
  navigator: { onLine: true },
  S: { tab: 'discover' },
  BIZ: [],
  esc: sandbox.esc,
  fmtCountdown: sandbox.fmtCountdown,
  setTimeout: fakeSetTimeout,
  clearTimeout: fakeClearTimeout,
  Map, WeakMap, Math, Number, String, Array, Object, RegExp, isFinite, Promise, console,
  openDiscoverVideoModal: (...args) => {
    discSandbox._openedModal = true;
    sandbox.openDiscoverVideoModal(...args);
  },
  _discVideoMgr: sandbox._discVideoMgr
};
discSandbox.window = discSandbox;
vm.runInNewContext(playbackBlock, discSandbox);
vm.runInNewContext(cardBindBlock, discSandbox);

const initCard = new MockNode('div');
initCard.classList.add('card');
initCard.setAttribute('data-disc-id', 'ext_vid_vid_test_1');
initCard.setAttribute('data-disc-type', 'video');
initCard.setAttribute('data-disc-video-id', 'vid_test_1');
initCard.setAttribute('data-vid-duration', '25');

const initCover = new MockNode('div');
initCover.classList.add('cover');
initCard.appendChild(initCover);

const initThumb = new MockNode('img');
initThumb.classList.add('disc-vid-thumb');
initCover.appendChild(initThumb);

const initVid = new MockNode('video');
initVid.classList.add('disc-vid-el');
initVid.setAttribute('data-src', 'https://example.com/video1.mp4');
initCover.appendChild(initVid);

const initGrad = new MockNode('div');
initGrad.classList.add('disc-vid-grad');
initGrad.style.display = 'block';
initCover.appendChild(initGrad);

const initDur = new MockNode('span');
initDur.classList.add('disc-vid-dur');
initDur.style.display = 'block';
initDur.textContent = '0:25';
initCover.appendChild(initDur);

const initPlayBtn = new MockNode('button');
initPlayBtn.setAttribute('data-vid-play', '1');
initPlayBtn.style.display = 'flex';
initCover.appendChild(initPlayBtn);

const initMuteBtn = new MockNode('button');
initMuteBtn.setAttribute('data-vid-mute', '1');
initMuteBtn.style.display = 'flex';
initCover.appendChild(initMuteBtn);

const initPad = new MockNode('div');
initPad.classList.add('pad');
const initCap = new MockNode('p');
initCap.textContent = 'Sample video';
initPad.appendChild(initCap);
initCard.appendChild(initPad);

discSandbox._discBindDiscoverCardHandlers(initCard);

// Simulate card playing in Discover initial view
initCard.dataset.playing = '1';
initVid.paused = false;
discSandbox._discVideoPlayback.syncCardUI(initCard);

assert.equal(initPlayBtn.style.display, 'flex', 'Discover initial view pause/play button must be visible');
assert.equal(initPlayBtn.getAttribute('aria-label'), 'Pause video', 'Discover initial view shows Pause video while playing');
assert.equal(initMuteBtn.style.display, 'flex', 'Discover initial view unmute/mute button must be visible');
assert.equal(initMuteBtn.getAttribute('aria-label'), 'Unmute video', 'Discover initial view shows Unmute video');
assert.equal(initDur.style.display, 'block', 'Discover initial view countdown time must be visible');
assert.equal(initGrad.style.display, 'block', 'Discover initial view gradient scrim must be visible');

// Tapping in-feed pause button pauses video and switches to Play video without opening modal
initPlayBtn.onclick({ stopPropagation: () => {} });
assert.equal(initVid.paused, true, 'Discover card video pauses when pause button tapped');
assert.equal(initPlayBtn.getAttribute('aria-label'), 'Play video', 'Button switches to Play video');
assert.equal(initPlayBtn.style.display, 'flex', 'Play button remains visible when paused');
assert(!discSandbox._openedModal, 'Tapping pause button does not open modal');

// Resume and toggle mute in-feed
initPlayBtn.onclick({ stopPropagation: () => {} });
assert.equal(initVid.paused, false, 'Discover card video resumes when play button tapped');
initMuteBtn.onclick({ stopPropagation: () => {} });
assert.equal(initVid.muted, false, 'Discover card video unmutes when unmute button tapped');
assert.equal(initMuteBtn.getAttribute('aria-label'), 'Mute video', 'Mute button label updates to Mute video');

// Tapping the video in Discover initial view opens Detailed View with playback options visible for 3s then disappearing
initCard.onclick({ target: initVid, stopPropagation: () => {} });
assert.equal(discSandbox._openedModal, true, 'Tapping video in Discover initial view immediately opens Detailed View');
const openedModal = mockDoc.getElementById('discPostModal');
assert(openedModal, 'Detailed View modal must exist after tapping Discover video');
const openedCenterBtn = openedModal.querySelector('#dpmCenterPlayBtn');
const openedControlsBar = openedModal.querySelector('#dpmControlsBar');
const openedSettingsBtn = openedModal.querySelector('#dpmSettingsBtn');
const openedProgressBar = openedModal.querySelector('#dpmProgressBar');
assert.equal(openedCenterBtn.style.display, 'flex', 'Detailed view pause button visible on entry');
assert.equal(openedControlsBar.style.display, 'flex', 'Detailed view mute and time bar visible on entry');
assert.equal(openedSettingsBtn.style.display, 'inline-flex', 'Detailed view settings button visible on entry');
assert.equal(openedProgressBar.style.display, 'flex', 'Detailed view progress bar visible on entry');
advanceFakeTimers(3000);
assert.equal(openedCenterBtn.style.display, 'none', 'Detailed view pause button disappears after 3 seconds');
assert.equal(openedControlsBar.style.display, 'none', 'Detailed view mute and time bar disappear after 3 seconds');
assert.equal(openedSettingsBtn.style.display, 'none', 'Detailed view settings button disappears after 3 seconds');
assert.equal(openedProgressBar.style.display, 'none', 'Detailed view progress bar disappears after 3 seconds');
openedModal.remove();

console.log('PASS: Scenario 11 - Discover initial view shows pause, unmute, and time; tapping opens Detailed View with 3s auto-hide.');
console.log('\nALL 11 VERIFICATION SCENARIOS PASSED SUCCESSFULLY!');


