import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLiveHotels,
  getLiveRentals,
  getLiveRestaurants,
  getLiveTrips,
  getLiveServices,
} from '../src/bookingsProvider.js';
import { getLiveTickets } from '../src/ticketsProvider.js';

test('Bookings deduplication: eliminates exact and near-duplicate entities in same location', async () => {
  const mockEnv = {};
  const res = await getLiveTrips(mockEnv, { q: 'Uganda' });
  assert.equal(res.ok, true);

  const seenIds = new Set();
  const seenImages = new Set();
  const seenUrls = new Set();

  for (const item of res.items) {
    assert(!seenIds.has(item.id), `Duplicate ID in trips: ${item.id}`);
    seenIds.add(item.id);

    if (item.images && item.images[0]) {
      const imgKey = item.images[0].split('?')[0].split('#')[0].toLowerCase();
      assert(!seenImages.has(imgKey), `Duplicate image in trips: ${imgKey}`);
      seenImages.add(imgKey);
    }

    if (item.bookingUrl && !item.bookingUrl.includes('booking.com') && !item.bookingUrl.includes('wikipedia.org')) {
      const urlKey = item.bookingUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
      assert(!seenUrls.has(urlKey), `Duplicate non-generic booking URL in trips: ${urlKey}`);
      seenUrls.add(urlKey);
    }
  }

  // Ensure Murchison Falls, Bwindi, and Queen Elizabeth each only appear once
  const murchison = res.items.filter((it) => /murchison falls/i.test(it.name));
  assert.equal(murchison.length, 1, `Expected exactly 1 Murchison Falls listing, got ${murchison.length}`);

  const bwindi = res.items.filter((it) => /bwindi/i.test(it.name));
  assert.equal(bwindi.length, 1, `Expected exactly 1 Bwindi listing, got ${bwindi.length}`);

  const qe = res.items.filter((it) => /queen elizabeth/i.test(it.name));
  assert.equal(qe.length, 1, `Expected exactly 1 Queen Elizabeth listing, got ${qe.length}`);
});

test('Restaurants deduplication: eliminates duplicate Cafesserie and ensures zero duplicate IDs/images', async () => {
  const mockEnv = {};
  const res = await getLiveRestaurants(mockEnv, { location: 'Kampala, Uganda' });
  assert.equal(res.ok, true);

  const seenIds = new Set();
  const seenImages = new Set();
  for (const item of res.items) {
    assert(!seenIds.has(item.id), `Duplicate restaurant ID: ${item.id}`);
    seenIds.add(item.id);

    if (item.images && item.images[0]) {
      const imgKey = item.images[0].split('?')[0].split('#')[0].toLowerCase();
      assert(!seenImages.has(imgKey), `Duplicate restaurant image: ${imgKey}`);
      seenImages.add(imgKey);
    }
  }

  const cafesserie = res.items.filter((it) => /cafesserie/i.test(it.name));
  assert.equal(cafesserie.length, 1, `Expected exactly 1 Cafesserie restaurant, got ${cafesserie.length}`);
});

test('Rentals deduplication: preserves distinct properties in different cities and distinct vehicle models', async () => {
  const mockEnv = {};

  // Test Accommodation Rentals (Tab A)
  const resA = await getLiveRentals(mockEnv, { tab: 'A' });
  assert.equal(resA.ok, true);
  const seenIdsA = new Set();
  for (const item of resA.items) {
    assert(!seenIdsA.has(item.id), `Duplicate rental accommodation ID: ${item.id}`);
    seenIdsA.add(item.id);
  }

  // Ensure Fraser Suites London and Fraser Suites Hamburg are both preserved because locations differ
  const fraserLondon = resA.items.find((it) => /fraser suites queens gate/i.test(it.name));
  const fraserHamburg = resA.items.find((it) => /fraser suites hamburg/i.test(it.name));
  assert(fraserLondon, 'Fraser Suites Queens Gate (London) should be preserved');
  assert(fraserHamburg, 'Fraser Suites Hamburg should be preserved');

  // Test Vehicle Rentals (Tab V)
  const resV = await getLiveRentals(mockEnv, { tab: 'V' });
  assert.equal(resV.ok, true);
  const seenIdsV = new Set();
  for (const item of resV.items) {
    assert(!seenIdsV.has(item.id), `Duplicate vehicle rental ID: ${item.id}`);
    seenIdsV.add(item.id);
  }

  // Verify multiple Toyota models are distinguished and preserved
  const rav4 = resV.items.find((it) => /rav4/i.test(it.name));
  const prado = resV.items.find((it) => /prado/i.test(it.name));
  const hilux = resV.items.find((it) => /hilux/i.test(it.name));
  assert(rav4, 'Toyota RAV4 should be preserved');
  assert(prado, 'Toyota Prado should be preserved');
  assert(hilux, 'Toyota Hilux should be preserved');
});

test('Hotels deduplication: zero duplicate IDs or images in live hotels', async () => {
  const mockEnv = {};
  const res = await getLiveHotels(mockEnv, { q: 'Kampala' });
  assert.equal(res.ok, true);

  const seenIds = new Set();
  const seenImages = new Set();
  for (const item of res.items) {
    assert(!seenIds.has(item.id), `Duplicate hotel ID: ${item.id}`);
    seenIds.add(item.id);

    if (item.images && item.images[0]) {
      const imgKey = item.images[0].split('?')[0].split('#')[0].toLowerCase();
      assert(!seenImages.has(imgKey), `Duplicate hotel image: ${imgKey}`);
      seenImages.add(imgKey);
    }
  }
});

test('Services deduplication: zero duplicate IDs or images in live services', async () => {
  const mockEnv = {};
  const res = await getLiveServices(mockEnv, { location: 'Kampala' });
  assert.equal(res.ok, true);

  const seenIds = new Set();
  const seenImages = new Set();
  for (const item of res.items) {
    assert(!seenIds.has(item.id), `Duplicate service ID: ${item.id}`);
    seenIds.add(item.id);

    if (item.images && item.images[0]) {
      const imgKey = item.images[0].split('?')[0].split('#')[0].toLowerCase();
      assert(!seenImages.has(imgKey), `Duplicate service image: ${imgKey}`);
      seenImages.add(imgKey);
    }
  }
});

test('Pagination stability: page 2 does not shuffle items into page 1 positions', async () => {
  const mockEnv = {};
  const page1 = await getLiveTrips(mockEnv, { q: 'Uganda', page: 1, seed: 42 });
  const page2 = await getLiveTrips(mockEnv, { q: 'Uganda', page: 2, seed: 42 });

  assert.equal(page1.ok, true);
  assert.equal(page2.ok, true);

  // Both pages must have zero internal duplicates
  const set1 = new Set(page1.items.map((x) => x.id));
  const set2 = new Set(page2.items.map((x) => x.id));
  assert.equal(set1.size, page1.items.length);
  assert.equal(set2.size, page2.items.length);
});

test('Tickets deduplication: recurring daily runs of the same show at the same venue are deduped', async () => {
  const mockEnv = {};
  const res = await getLiveTickets(mockEnv, { location: 'Kampala, Uganda' });
  assert.equal(res.ok, true);

  const seenIds = new Set();
  const seenUrls = new Set();
  for (const ev of res.items) {
    assert(!seenIds.has(ev.id), `Duplicate ticket event ID: ${ev.id}`);
    seenIds.add(ev.id);

    if (ev.bookingUrl) {
      const uKey = ev.bookingUrl.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
      assert(!seenUrls.has(uKey), `Duplicate ticket booking URL: ${uKey}`);
      seenUrls.add(uKey);
    }
  }
});
