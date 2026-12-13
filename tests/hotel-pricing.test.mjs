import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractAmadeusHotelNightlyPrice, amadeusHotelSearchUrl, VERIFIED_UGANDA_HOTELS } from '../src/bookingsProvider.js';

test('extractAmadeusHotelNightlyPrice: uses provider total / nights and currency', () => {
  const offer = { hotel: { hotelId: '17007' }, offers: [
    { price: { total: '900.00', currency: 'USD', variations: { average: { base: '450.00' } } } },
    { price: { total: '800.00', currency: 'USD', variations: { average: { base: '400.00' } } } },
  ]};
  assert.deepEqual(extractAmadeusHotelNightlyPrice(offer, 2), { price: 400, currency: 'USD', pricePeriod: 'night' });
});

test('extractAmadeusHotelNightlyPrice: falls back total/nights without variations', () => {
  const offer = { offers: [{ price: { total: '300', currency: 'UGX' } }] };
  assert.deepEqual(extractAmadeusHotelNightlyPrice(offer, 3), { price: 100, currency: 'UGX', pricePeriod: 'night' });
});

test('extractAmadeusHotelNightlyPrice: null when provider gives no usable price', () => {
  assert.equal(extractAmadeusHotelNightlyPrice({ offers: [] }, 2), null);
  assert.equal(extractAmadeusHotelNightlyPrice({ offers: [{ price: { total: '0', currency: 'USD' } }] }, 2), null);
  assert.equal(extractAmadeusHotelNightlyPrice(null, 2), null);
});

test('amadeusHotelSearchUrl: carries dates, adults and ids', () => {
  const u = amadeusHotelSearchUrl('https://test.api.amadeus.com', { hotelIds: ['17007'], checkin: '2026-12-20', checkout: '2026-12-22', guests: '2', currency: '' });
  assert.match(u, /hotel-offers\?hotelIds=17007/);
  assert.match(u, /checkInDate=2026-12-20/);
  assert.match(u, /checkOutDate=2026-12-22/);
  assert.match(u, /adults=2/);
});

test('Serena curated hotel carries verified Amadeus hotelId 17007', () => {
  const serena = VERIFIED_UGANDA_HOTELS.find((h) => h.id === 'stay_1');
  assert.equal(serena.amadeusHotelId, '17007');
});
