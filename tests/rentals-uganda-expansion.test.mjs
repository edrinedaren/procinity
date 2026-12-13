import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  VERIFIED_UGANDA_ACCOMMODATION_RENTALS,
  VERIFIED_UGANDA_RENTAL_APARTMENTS,
} from '../src/bookingsProvider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

function isDisallowedBookingImageUrl(u) {
  if (!u || !/^https?:\/\//i.test(u)) return true;
  if (/\.(svg|gif)(\?|$)/i.test(u)) return true;
  if (/(logo|favicon|icon|sprite|avatar|badge|tripadvisor|air-bnb|airbnb|map\.|flag|christmas|promo|placeholder|banner-ad|paypal|stripe|visa|mastercard|payment|wp-content\/plugins|\/plugins\/|w_1\d{2},h_\d{1,2}|w_\d{2},h_\d{2}|gemini_generated|coat-of-arms|cropped-favicon|top-site-white|150x150|300x139|bank\.jpg)/i.test(u)) return true;
  if (/unsplash\.com|pexels\.com|pixabay\.com|shutterstock\.com|istockphoto\.com|gettyimages\.com|freepik\.com/i.test(u)) return true;
  return false;
}

test('Rentals Uganda Expansion - Curated Listings & Deduplication', () => {
  assert.equal(VERIFIED_UGANDA_ACCOMMODATION_RENTALS.length, 20, 'Existing VERIFIED_UGANDA_ACCOMMODATION_RENTALS must remain untouched');
  assert.equal(VERIFIED_UGANDA_RENTAL_APARTMENTS.length, 40, 'Should include 40 verified Uganda rental apartment listings');

  const ids = new Set();
  const names = new Set();
  const imgs = new Set();

  for (const r of VERIFIED_UGANDA_RENTAL_APARTMENTS) {
    assert(r.id && r.id.startsWith('ug_rnt_'), `Listing ${r.id} must have ug_rnt_ ID`);
    assert(!ids.has(r.id), `Duplicate ID: ${r.id}`);
    ids.add(r.id);

    const nKey = r.name.toLowerCase().trim();
    assert(!names.has(nKey), `Duplicate name: ${r.name}`);
    names.add(nKey);

    assert(!/hotel|resort|lodge/i.test(r.type || ''), `Type "${r.type}" on ${r.id} must not collide with hotels filter`);
    assert(/uganda/i.test(r.destination), `Destination must mention Uganda: ${r.destination}`);
    assert(Array.isArray(r.images) && r.images.length === 1, `Must have primary property image: ${r.id}`);
    assert(!isDisallowedBookingImageUrl(r.images[0]), `Disallowed image URL on ${r.id}: ${r.images[0]}`);
    const normImg = r.images[0].split('#')[0].split('?')[0].toLowerCase();
    assert(!imgs.has(normImg), `Duplicate image URL on ${r.id}: ${normImg}`);
    imgs.add(normImg);
    assert(r.bookingUrl && /^https:\/\//i.test(r.bookingUrl), `Must have valid HTTPS bookingUrl: ${r.id}`);
  }
});

test('Rentals Uganda Expansion - Offline PRO_STAYS & Price Formatting', () => {
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf-8');
  const scriptMatch = html.match(/window\.PRO_STAYS\s*=\s*\[[\s\S]*?\];/);
  assert(scriptMatch, 'window.PRO_STAYS definition must exist');

  const staysSandbox = { window: {} };
  vm.createContext(staysSandbox);
  vm.runInContext(scriptMatch[0], staysSandbox);
  const proStays = staysSandbox.window.PRO_STAYS;
  assert(Array.isArray(proStays) && proStays.length >= 100);

  const hotelsCount = proStays.filter((s) => s && /hotel|resort|lodge/i.test(s.type || '')).length;
  const rentalsCount = proStays.filter((s) => s && !/hotel|resort|lodge/i.test(s.type || '')).length;
  assert(rentalsCount >= 45, `Offline rentals in PRO_STAYS should include expanded Uganda properties (got ${rentalsCount})`);
  assert(hotelsCount >= 40, 'Hotels entries in PRO_STAYS must remain intact');

  for (const r of VERIFIED_UGANDA_RENTAL_APARTMENTS) {
    assert(proStays.some((s) => s.id === r.id), `Offline PRO_STAYS missing ${r.id}`);
  }

  // Verify stayCardHTML formats UGX/USD and month/night cleanly without breaking default USD/night
  assert(html.includes("var curPrefix = s.currency === 'UGX' ? 'UGX ' : '$';"));
  assert(html.includes("var periodLabel = s.pricePeriod ? String(s.pricePeriod) : 'night';"));
});

test('Rentals Uganda Expansion - Directory Balance & Zero Duplicates', () => {
  const raw = execFileSync('python3', [
    '-c',
    'import sqlite3; con = sqlite3.connect(".data/procinity.db"); print(con.execute("SELECT items FROM bookings_directory WHERE bucket=?", ("rentals_A",)).fetchone()[0])'
  ], { cwd: rootDir, encoding: 'utf8' });

  const pool = JSON.parse(raw);
  assert.equal(pool.length, 304, 'rentals_A pool should have 304 verified items (264 + 40)');

  const ids = new Set();
  const names = new Set();
  const imgs = new Set();
  let ugCount = 0;

  for (const it of pool) {
    const idKey = String(it.id || '').toLowerCase();
    const nameKey = String(it.name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const imgKey = String((it.images && it.images[0]) || '').split('#')[0].split('?')[0].toLowerCase().trim();
    assert(!ids.has(idKey), `Duplicate pool ID: ${idKey}`);
    assert(!names.has(nameKey), `Duplicate pool name: ${nameKey}`);
    assert(!imgs.has(imgKey), `Duplicate pool image: ${imgKey}`);
    assert(!isDisallowedBookingImageUrl(imgKey), `Disallowed pool image: ${imgKey}`);
    ids.add(idKey);
    names.add(nameKey);
    imgs.add(imgKey);
    if (/uganda/i.test(`${it.destination || ''} ${it.region || ''} ${it.country || ''}`)) {
      ugCount++;
    }
  }

  assert.equal(ugCount, 67, 'Uganda rental count must be 67 (27 before + 40 added)');
  assert.equal(pool.length - ugCount, 237, 'All 237 international listings must remain intact');
});
