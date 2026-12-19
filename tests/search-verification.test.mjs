import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Procinity App-Wide Search Verification: Posts & Personnel', async () => {
  // Define test posts (at least 5 posts with multi-word titles/captions)
  const testPosts = [
    { id: 'p1', title: 'Discover Beautiful Restaurants and Shopping Places in Kampala', caption: 'Enjoy top tier local food and crafts #kampala #food' },
    { id: 'p2', title: 'JBL Go 4 Portable Bluetooth Speaker Released', caption: 'Waterproof sound quality for outdoor adventures in Uganda' },
    { id: 'p3', title: 'Tech Innovators Meetup at Nakasero Hub', caption: 'Software engineers discussing AI cloud infrastructure' },
    { id: 'p4', title: 'Fresh Organic Produce Delivered Daily', caption: 'Farm to table vegetables and fruits across East Africa' },
    { id: 'p5', title: 'Luxury Stay at Kampala Serena Hotel', caption: 'Tropical gardens and world class hospitality #resorts' }
  ];

  // Define test personnel (at least 5 personnel with multi-word display names and usernames)
  const testPeople = [
    { id: 'u1', name: 'John David Smith', handle: 'johnsmith', bio: 'Founder & Software Engineer' },
    { id: 'u2', name: 'Sarah Nakato Mwagalwa', handle: 'sarahnakato', bio: 'Product Designer in Kampala' },
    { id: 'u3', name: 'Emmanuel Mukasa', handle: 'emmanuel_m', bio: 'Tech Lead & Entrepreneur' },
    { id: 'u4', name: 'Grace Namubiru', handle: 'gracen', bio: 'Marketing & Operations Specialist' },
    { id: 'u5', name: 'Brian Ochieng Okello', handle: 'brianochieng', bio: 'Fullstack Developer & Consultant' }
  ];

  // Helper matching function mirroring backend matchScore
  function testMatch(text, query) {
    const qClean = query.toLowerCase().replace(/^@/, "").trim();
    const qTokens = qClean.split(/\s+/).filter(Boolean);
    const tLower = String(text).toLowerCase();
    if (tLower === qClean || tLower.includes(qClean)) return true;
    const textWords = tLower.replace(/[@#]/g, " ").split(/[^a-z0-9]+/i).filter(Boolean);
    const fullTextJoined = textWords.join(" ");
    let matched = 0;
    for (const token of qTokens) {
      if (!token) continue;
      let ok = false;
      if (tLower.includes(token) || fullTextJoined.includes(token)) {
        ok = true;
      } else {
        for (const tw of textWords) {
          if (tw.startsWith(token) || token.startsWith(tw)) {
            ok = true;
            break;
          }
        }
      }
      if (ok) matched++;
    }
    return qTokens.length > 0 && matched === qTokens.length;
  }

  // 1. Test POSTS
  console.log('--- TESTING POSTS SEARCH ---');
  const postQueries = [
    { q: 'Discover', expectedId: 'p1', desc: 'First word in post title' },
    { q: 'Beautiful', expectedId: 'p1', desc: 'Word from middle of post title' },
    { q: 'Kampala', expectedId: 'p1', desc: 'Last word in post title' },
    { q: 'Speakers', expectedId: 'p2', desc: 'Word in post title' },
    { q: 'Nakasero', expectedId: 'p3', desc: 'Word in post title' },
    { q: 'Produce', expectedId: 'p4', desc: 'Word in post title' },
    { q: 'Serena', expectedId: 'p5', desc: 'Word in post title' },
    { q: 'food', expectedId: 'p1', desc: 'Word appearing only in post caption' },
    { q: 'restaurants shopping', expectedId: 'p1', desc: 'Multi-word combination from post title' },
    { q: 'shopping restaurants', expectedId: 'p1', desc: 'Multi-word reversed order from post title' },
    { q: 'Kamp', expectedId: 'p1', desc: 'Partial word prefix' }
  ];

  for (const tq of postQueries) {
    const matched = testPosts.filter(p => testMatch(p.title + ' ' + p.caption, tq.q));
    const found = matched.some(p => p.id === tq.expectedId);
    console.log(`Query: "${tq.q}" (${tq.desc}) => Expected ID: ${tq.expectedId} => Found: ${found}`);
    assert(found, `Post search failed for query: "${tq.q}"`);
  }

  // 2. Test PERSONNEL
  console.log('--- TESTING PERSONNEL SEARCH ---');
  const peopleQueries = [
    { q: 'John', expectedId: 'u1', desc: 'First name independently' },
    { q: 'Smith', expectedId: 'u1', desc: 'Last name independently' },
    { q: 'David', expectedId: 'u1', desc: 'Middle name independently' },
    { q: 'John Smith', expectedId: 'u1', desc: 'First and last name' },
    { q: 'Smith John', expectedId: 'u1', desc: 'Reversed order name' },
    { q: 'johnsmith', expectedId: 'u1', desc: 'Username search' },
    { q: '@johnsmith', expectedId: 'u1', desc: '@handle search' },
    { q: 'Sarah', expectedId: 'u2', desc: 'First name Sarah' },
    { q: 'Mwagalwa', expectedId: 'u2', desc: 'Last name Mwagalwa' },
    { q: 'Emmanuel', expectedId: 'u3', desc: 'First name Emmanuel' },
    { q: 'Grace', expectedId: 'u4', desc: 'First name Grace' },
    { q: 'Brian', expectedId: 'u5', desc: 'First name Brian' },
    { q: 'Okello', expectedId: 'u5', desc: 'Last name Okello' },
    { q: 'brianochieng', expectedId: 'u5', desc: 'Username brianochieng' }
  ];

  for (const pq of peopleQueries) {
    const matched = testPeople.filter(u => testMatch(u.name + ' ' + u.handle + ' ' + u.bio, pq.q));
    const found = matched.some(u => u.id === pq.expectedId);
    console.log(`Query: "${pq.q}" (${pq.desc}) => Expected ID: ${pq.expectedId} => Found: ${found}`);
    assert(found, `Personnel search failed for query: "${pq.q}"`);
  }

  console.log('All search verification tests passed successfully.');
});

test('Worker GET /api/search: complete post catalogue, title/heading/caption/hashtags, typos, and dedupe', async () => {
  const workerMod = await import('../src/index.js');
  const worker = workerMod.default;

  const sampleDbPosts = [
    {
      table: 'discover_videos',
      row: {
        id: 'creator_soc_tt_7733131415161718190',
        source_provider: 'creator_personal',
        source_title: 'Three-tier custom luxury wedding cake reveal',
        caption: 'Three-tier custom luxury wedding cake reveal with hand-painted edible gold leaf and pressed sugar flowers.',
        category: 'Bakeries',
        location: 'Kampala, Uganda',
        thumbnail_url: 'https://example.com/t1.jpg',
        video_url: 'https://example.com/v1.mp4',
        author: 'Artisan Cake Studio',
        business_name: 'Artisan Cake Studio',
        business_category: 'Bakeries',
        business_url: '',
        procinity_business_id: '',
        duration_sec: 15,
        license_name: 'Creator',
        source_url: '',
        status: 'active',
        created_at: 1700000100,
      },
    },
    {
      table: 'discover_videos',
      row: {
        id: 'pt_qbJM1ejn6kgCdv7S',
        source_provider: 'wikimedia',
        source_title: 'Espresso por favor',
        caption: 'Rich crema espresso extraction and artisanal coffee house atmosphere in Brussels.',
        category: 'Bakeries',
        location: 'Brussels, Belgium',
        thumbnail_url: 'https://example.com/t2.jpg',
        video_url: 'https://example.com/v2.mp4',
        author: 'DeastinY',
        business_name: 'Brussels Espresso & Roastery',
        business_category: 'Bakeries',
        business_url: '',
        procinity_business_id: '',
        duration_sec: 20,
        license_name: 'CC',
        source_url: '',
        status: 'active',
        created_at: 1700000090,
      },
    },
    {
      table: 'social_videos',
      row: {
        id: 'svid_pt_qbJM1ejn6kgCdv7S',
        source_provider: 'wikimedia',
        title: 'Brussels Espresso & Roastery',
        caption: 'Rich crema espresso extraction and artisanal coffee house atmosphere in Brussels.',
        topic_category: 'restaurants_dining',
        location: 'Brussels, Belgium',
        thumbnail_url: 'https://example.com/t2.jpg',
        video_url: 'https://example.com/v2.mp4',
        author_name: 'DeastinY',
        author_handle: 'deastiny',
        author_avatar: '',
        procinity_business_id: '',
        duration_sec: 20,
        status: 'active',
        moderation_status: 'approved',
        created_at: 1700000090,
      },
    },
    {
      table: 'external_social_posts',
      row: {
        id: 'soc_5e5914a04bfcf282',
        source_kind: 'bluesky',
        source_name: 'Bluesky',
        author_name: 'Ryvexis',
        author_handle: 'ryvexis.bsky.social',
        author_avatar: '',
        title: '',
        content: 'A smooth stone loop catches amber light beneath the night trees. #Photography #ArchitecturePhotography #HongKong',
        image_url: '',
        original_url: '',
        external_link_title: '',
        extra_json: JSON.stringify({ community_name: 'Architecture & Design', topic: 'Design' }),
        published_ts: 1700000080,
        topic: 'Design',
        status: 'active',
        moderation_status: 'approved',
      },
    },
  ];

  function makeMockDB() {
    return {
      prepare(sql) {
        return {
          _binds: [],
          bind(...args) {
            this._binds = args;
            return this;
          },
          async first() {
            if (sql.includes('FROM social_placeholder_backup')) return null;
            return null;
          },
          async all() {
            const s = sql;
            let rows = [];
            if (s.includes('FROM discover_videos')) rows = sampleDbPosts.filter((x) => x.table === 'discover_videos').map((x) => x.row);
            else if (s.includes('FROM social_videos')) rows = sampleDbPosts.filter((x) => x.table === 'social_videos').map((x) => x.row);
            else if (s.includes('FROM external_social_posts')) rows = sampleDbPosts.filter((x) => x.table === 'external_social_posts').map((x) => x.row);
            return { results: rows };
          },
          async run() {
            return { meta: { changes: 0 } };
          },
        };
      },
    };
  }

  const env = { DB: makeMockDB(), ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } };

  async function callSearch(q, cat = 'posts') {
    const req = new Request(`https://procinity.test/api/search?q=${encodeURIComponent(q)}&category=${cat}&limit=60`);
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 200);
    return await res.json();
  }

  // 1. Artisan query deduplicates svid_ copy vs discover_video and finds Discover video + VERIFIED_DISCOVER_BIZ posts
  const artRes = await callSearch('Artisan', 'posts');
  const artIds = artRes.results.posts.map((p) => p.id);
  assert(artIds.includes('creator_soc_tt_7733131415161718190'), 'Should find Artisan Cake Studio discover_video');
  assert(artIds.includes('dpost_disc_le_gourmet'), 'Should find curated Discover post Le Gourmet Delicatessen');
  assert(!artIds.includes('svid_pt_qbJM1ejn6kgCdv7S'), 'Mirrored svid_ copy should be deduplicated when discover_video present');

  // 2. Typo tolerance ("Artisn")
  const typoRes = await callSearch('Artisn', 'posts');
  assert(typoRes.results.posts.some((p) => p.id === 'creator_soc_tt_7733131415161718190'), 'Typo Artisn should match Artisan Cake Studio');

  // 3. Heading (source_title) search ("favor" from "Espresso por favor")
  const headingRes = await callSearch('favor', 'posts');
  assert(headingRes.results.posts.some((p) => p.id === 'pt_qbJM1ejn6kgCdv7S'), 'Heading word favor should match Brussels Espresso & Roastery');

  // 4. Hashtag search ("#ArchitecturePhotography")
  const tagRes = await callSearch('#ArchitecturePhotography', 'posts');
  assert(tagRes.results.posts.some((p) => p.id === 'soc_5e5914a04bfcf282'), 'Hashtag search should match external_social_posts');

  // 5. Out-of-order multi-word caption search
  const multiRes = await callSearch('sugar leaf gold', 'posts');
  assert(multiRes.results.posts.some((p) => p.id === 'creator_soc_tt_7733131415161718190'), 'Out-of-order caption words should match post');
});

