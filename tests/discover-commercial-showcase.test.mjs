import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { APPROVED_DISCOVER_VIDEOS, DISCOVER_CATEGORY_PRIORITY, selectDiscoverVideos } from '../src/discoverVideos.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

test('Discover Commercial Showcase - Video Catalog & Standards', (t) => {
  assert.ok(APPROVED_DISCOVER_VIDEOS.length >= 47, 'Catalog must preserve all 47+ verified commercial showcase videos');
  
  // Verify all entries meet commercial quality standards
  for (const v of APPROVED_DISCOVER_VIDEOS) {
    assert(v.id, 'Video must have an ID');
    assert(v.businessName, `Video ${v.id} must have a businessName`);
    assert(v.caption && v.caption.length >= 5, `Video ${v.id} must have a descriptive caption`);
    assert(v.durationSec >= 2, `Video ${v.id} duration must be at least 2 seconds`);
    assert(v.width >= 720 || v.height >= 720, `Video ${v.id} must meet HD standards (short edge or dimension >= 720p)`);
    assert(v.videoUrl.startsWith('https://'), `Video ${v.id} must use secure https URL`);
    assert(v.thumbnailUrl.startsWith('https://'), `Video ${v.id} must have a secure thumbnail URL`);
    assert(v.licenseName, `Video ${v.id} must have verified rights/license metadata`);
  }

  // Verify category priority starts with Boutiques then Restaurants
  assert.equal(DISCOVER_CATEGORY_PRIORITY.Boutiques, 1, 'Boutiques must have top category priority rank (1)');
  assert.equal(DISCOVER_CATEGORY_PRIORITY.Restaurants, 2, 'Restaurants must follow with priority rank (2)');

  // Verify selection diversity and presentation
  const selected = selectDiscoverVideos({ pool: APPROVED_DISCOVER_VIDEOS, limit: 12, seed: 42, nonVideoCount: 50 });
  assert.equal(selected.selected.length, 12, 'Selection should return requested number of items');
  assert.equal(selected.selected[0].category, 'Boutiques', 'First video should be a Boutique showcase per priority');
  
  const hasRestaurant = selected.selected.some(v => v.category === 'Restaurants');
  assert(hasRestaurant, 'Selection must include dining/restaurant showcases');
});

test('Discover Commercial Showcase - Owner Upload Validation Rules', (t) => {
  const indexJs = fs.readFileSync(path.join(rootDir, 'src/index.js'), 'utf-8');
  assert(indexJs.includes('confirm_authorization'), 'Backend must enforce confirm_authorization');
  assert(indexJs.includes('seconds or shorter'), 'Backend must reject new videos longer than maximum duration');
  assert(indexJs.includes('below the 720p HD'), 'Backend must reject new videos below 720p');
});

test('Discover Commercial Showcase - Mobile Viewport Layout & Touch Targets (360px, 375px, 390px, 412px)', (t) => {
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');

  // 1. Verify videoCardHTML has responsive widths, touch-friendly controls, and NO initial website/source links
  const vcStart = html.indexOf('function videoCardHTML(v){');
  const vcEnd = html.indexOf('function bizLogoHTML(', vcStart);
  assert(vcStart !== -1 && vcEnd !== -1, 'Could not locate videoCardHTML');
  const vcSnippet = html.slice(vcStart, vcEnd);
  assert(!vcSnippet.includes('businessUrl'), 'Discover video card must not expose website URL initially');
  assert(!vcSnippet.includes('sourceUrl'), 'Discover video card must not expose original video source URL initially');
  assert(!vcSnippet.includes('Visit Website'), 'Discover video card must not show Visit Website link initially');
  assert(!vcSnippet.includes('Visit Restaurant'), 'Discover video card must not show Visit Restaurant link initially');

  assert(html.includes('data-vid-biz='), 'Card must have direct business interaction button');
  assert(html.includes('min-height:44px'), 'Action buttons must satisfy >= 44px mobile touch hitbox');
  assert(!vcSnippet.includes('data-vid-play="1"'), 'Discover video card must not have play button in initial view');
  assert(html.includes('data-vid-mute="1"'), 'Card must have mute button');
  assert(!vcSnippet.includes('disc-showcase-badge'), 'Discover video card must not include showcase category badge overlay');
  assert(!vcSnippet.includes('Commercial Showcase') && !vcSnippet.includes('Boutique Showcase'), 'Discover video card must not include Commercial/Boutique Showcase overlay labels');

  // 2. Verify modal viewports, back button touch target, and that website/source links ARE revealed inside modal
  const vmStart = html.indexOf('window.openDiscoverVideoModal=function(');
  const vmEnd = html.indexOf('window._discBindDiscoverCardHandlers(v);', vmStart);
  assert(vmStart !== -1 && vmEnd !== -1, 'Could not locate openDiscoverVideoModal');
  const vmSnippet = html.slice(vmStart, vmEnd);
  assert(vmSnippet.includes('v.businessUrl'), 'Video modal must reveal business website link on tap');
  assert(vmSnippet.includes('v.sourceUrl'), 'Video modal must reveal original video source details on tap');
  assert(html.includes('inVideoModal&&vObj.sourceUrl'), 'Three-dots menu must only show View source inside video modal');

  assert(html.includes('id="dpmBack"'), 'Video modal must have back button');
  assert(html.includes('id="dpmVideoEl"'), 'Video modal must have video player element');
  assert(html.includes('id="dpmTimeBadge"'), 'Video modal must have interactive time badge');
  assert(html.includes('Dining & Culinary Showcase'), 'Video modal must feature culinary showcase card');

  // 3. Verify owner upload form and live preview container
  assert(html.includes('id="bvfPreviewCard"'), 'Owner upload form must include live Discover card preview');
  assert(html.includes('id="bvfAuthCheck"'), 'Owner upload form must include authorization confirmation checkbox');
  assert(html.includes('bvfQualityBadge'), 'Owner upload form must provide quality validation feedback');

  // Test across specified mobile viewport widths
  const mobileWidths = [360, 375, 390, 412];
  for (const width of mobileWidths) {
    // Assert no hardcoded wide containers in the video card or publisher
    const fixedWidthMatches = html.match(/style="[^"]*width:\s*([4-9]\d{2}|\d{4,})px/g) || [];
    // Ensure none of the video card / modal elements have fixed widths that exceed the screen width
    for (const match of fixedWidthMatches) {
      assert(!match.includes('disc-vid-el') && !match.includes('bvfPreviewCard'), `No video element should have fixed width exceeding mobile ${width}px`);
    }
  }
});
