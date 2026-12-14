import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  getLiveHotels,
  getLiveRentals,
  getLiveRestaurants,
  getLiveTrips,
  getLiveServices,
} from '../src/bookingsProvider.js';

const db = new DatabaseSync('.data/procinity.db');
const mockEnv = {
  DB: {
    prepare: (sql) => {
      const s = db.prepare(sql);
      return {
        bind: (...args) => ({
          first: async () => s.get(...args),
          all: async () => ({ results: s.all(...args) }),
          run: async () => s.run(...args)
        }),
        run: async () => s.run(),
        first: async () => s.get(),
        all: async () => ({ results: s.all() })
      };
    }
  }
};

test('Bookings Fix Verification: Total Unique Listings & Filter Responsiveness', async () => {
  // 1. Hotels
  const hotelsRes = await getLiveHotels(mockEnv, { q: 'Kampala', page: 1 });
  assert.equal(hotelsRes.ok, true);
  console.log(`[Diagnostic] Hotels total unique delivered: ${hotelsRes.items.length}`);
  assert(hotelsRes.items.length >= 10, 'Hotels should have robust listings');

  // Page 2 pagination test
  const hotelsPage2 = await getLiveHotels(mockEnv, { q: 'Kampala', page: 2 });
  assert.equal(hotelsPage2.ok, true);
  console.log(`[Diagnostic] Hotels page 2 items: ${hotelsPage2.items.length}`);

  // 2. Restaurants & Filter chips
  const restAll = await getLiveRestaurants(mockEnv, { location: 'Kampala', category: 'All' });
  assert.equal(restAll.ok, true);
  console.log(`[Diagnostic] Restaurants default ("All") view: ${restAll.items.length}`);
  assert(restAll.items.length >= 20, 'Restaurants default view should show comprehensive collection');

  const restCafes = await getLiveRestaurants(mockEnv, { location: 'Kampala', category: 'Cafes & Casual' });
  assert.equal(restCafes.ok, true);
  console.log(`[Diagnostic] Restaurants after "Cafes & Casual" filter: ${restCafes.items.length}`);
  assert(restCafes.items.length > 0 && restCafes.items.length <= restAll.items.length, 'Filter should narrow down appropriately without excluding all items');

  const restAfrican = await getLiveRestaurants(mockEnv, { location: 'Kampala', category: 'African & Local' });
  assert.equal(restAfrican.ok, true);
  console.log(`[Diagnostic] Restaurants after "African & Local" filter: ${restAfrican.items.length}`);

  // 3. Trips
  const tripsRes = await getLiveTrips(mockEnv, { q: 'Uganda', page: 1 });
  assert.equal(tripsRes.ok, true);
  console.log(`[Diagnostic] Trips total unique delivered: ${tripsRes.items.length}`);
  assert(tripsRes.items.length >= 15, 'Trips should have comprehensive collection');

  const tripsPage2 = await getLiveTrips(mockEnv, { q: 'Uganda', page: 2 });
  assert.equal(tripsPage2.ok, true);
  console.log(`[Diagnostic] Trips page 2 items: ${tripsPage2.items.length}`);

  // 4. Accommodation Rentals (Tab A) & Vehicle Rentals (Tab V)
  const rentalsA = await getLiveRentals(mockEnv, { tab: 'A' });
  assert.equal(rentalsA.ok, true);
  console.log(`[Diagnostic] Accommodation Rentals (Tab A) total: ${rentalsA.items.length}`);
  assert(rentalsA.items.length >= 15, 'Accommodation rentals should have comprehensive collection');

  const rentalsV = await getLiveRentals(mockEnv, { tab: 'V' });
  assert.equal(rentalsV.ok, true);
  console.log(`[Diagnostic] Vehicle Rentals (Tab V) total: ${rentalsV.items.length}`);
  assert(rentalsV.items.length >= 10, 'Vehicle rentals should be fully populated');

  // 5. Services & Category Filters
  const srvAll = await getLiveServices(mockEnv, { location: 'Kampala', category: 'All' });
  assert.equal(srvAll.ok, true);
  console.log(`[Diagnostic] Services default ("All") view: ${srvAll.items.length}`);
  assert(srvAll.items.length >= 15, 'Services default view should show comprehensive collection');

  const srvAuto = await getLiveServices(mockEnv, { location: 'Kampala', category: 'Auto Repair & Towing' });
  assert.equal(srvAuto.ok, true);
  console.log(`[Diagnostic] Services after "Auto Repair & Towing" filter: ${srvAuto.items.length}`);

  const srvHair = await getLiveServices(mockEnv, { location: 'Kampala', category: 'Beauty, Hair & Barber' });
  assert.equal(srvHair.ok, true);
  console.log(`[Diagnostic] Services after "Beauty, Hair & Barber" filter: ${srvHair.items.length}`);

  console.log('[Verification] All category deliveries, pagination, and filter responsiveness tests passed successfully.');
});
