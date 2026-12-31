// Discover feed engine: fair, account-normalized randomization, business
// diversity, exposure rotation, and post-specific admin ranking for Discover.
//
// Core fairness guarantees:
//   1. Account-size neutrality: a business/creator with 20 normal (Rank 5)
//      posts has the SAME baseline selection weight (1.00×) as a business
//      with 1 normal post. No account dominates by posting volume.
//   2. Post-specific admin ranking: Rank 5 is the neutral baseline (1.00×).
//      Explicitly assigning Rank 6/7/8/9/10 boosts ONLY that individual post;
//      sibling posts from the same owner receive zero automatic boost.
//   3. No source/provider bias: procinity, pinterest, wikimedia, peertube,
//      creator_personal, admin_upload, etc. all compete equally with zero
//      editorial lane or small-provider quota boost.
//   4. Genuine randomization & refresh rotation: weighted exponential race
//      using a strong seed hash, combined with item-level cumulative exposure
//      decay and business-level recent-display cooldown so consecutive
//      refreshes explore the entire eligible catalogue.
//   5. Strictly bounded freshness/engagement nudges: mild tie-breaking signals
//      that never starve older/unengaged posts or let popularity dominate.
//   6. Business repeat-gap & content-type mix preserved across pagination:
//      photo 69.5%, video 29.5%, listing 1% (hard ceiling 1%).
//
// This file is pure (no I/O) so the same rules can be unit-tested directly.

export const ADMIN_RANK_WEIGHTS = Object.freeze([
  0,
  0.12, // Rank 1
  0.20, // Rank 2
  0.35, // Rank 3
  0.60, // Rank 4
  1.00, // Rank 5 (baseline)
  1.08, // Rank 6 (slightly increased probability)
  1.45, // Rank 7 (significantly increased probability)
  2.00, // Rank 8 (very high probability)
  3.00, // Rank 9
  4.50, // Rank 10
]);

export const DISCOVER_FEED_RULES = Object.freeze({
  PAGE_SIZE: 24,
  MAX_PAGE_SIZE: 60,
  // Distinct other businesses that must appear before a business may repeat
  // with another eligible post.
  REPEAT_GAP: 45,
  SOURCE_WINDOW: 8,
  // Soft cumulative content mix targets across the feed as a whole.
  KIND_TARGETS: Object.freeze({ photo: 0.695, video: 0.295, listing: 0.01 }),
  // Hard ceiling for business cards while photo/video content remains eligible.
  MAX_LISTING_SHARE: 0.01,
  // Category mix: look-back window and max items of one category inside it.
  CATEGORY_WINDOW: 8,
  CATEGORY_WINDOW_MAX: 2,
  MAX_SESSION_KEYS: 5000,
});

function normalizeCountMap(raw, maxEntries = 10000) {
  const map = new Map();
  if (!raw) return map;
  const entries = raw instanceof Map ? raw.entries() : Object.entries(raw);
  for (const [k, v] of entries) {
    const key = String(k == null ? "" : k).trim().slice(0, 160);
    const n = Number(v);
    if (key && Number.isFinite(n) && n > 0) {
      map.set(key, Math.min(100000, Math.floor(n)));
      if (map.size >= maxEntries) break;
    }
  }
  return map;
}

export function itemRankWeight(item) {
  const raw = item && item.adminRank;
  const parsed = Number(raw);
  const rank = Number.isFinite(parsed)
    ? Math.min(10, Math.max(1, Math.round(parsed)))
    : 5;
  return ADMIN_RANK_WEIGHTS[rank];
}

export function discoverNormKey(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// Name identity for a business: ignores trailing place / legal-form words so
// "Java House" and "Java House Kampala", or "Fresh Cuts" and
// "Fresh Cuts (U) Limited", resolve to the same business.
export function discoverNameKey(name) {
  let k = discoverNormKey(name);
  if (!k) return "";
  for (let i = 0; i < 4; i++) {
    const next = k.replace(/_(kampala|uganda|ltd|limited|u|ug)$/, "");
    if (!next || next === k) break;
    k = next;
  }
  return k;
}

// Canonical business key shared by posts, videos and listings.
export function discoverBusinessKey({ registeredId = "", name = "" } = {}) {
  const rid = String(registeredId || "").trim();
  if (rid) return "biz:" + rid.toLowerCase();
  const nk = discoverNameKey(name);
  return nk ? "name:" + nk : "";
}

function mix32(h) {
  h |= 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function hash32(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return mix32(h);
}

// Uniform pseudo-random number in (0, 1) for a (seed, key) pair.
// Pre-mixes the seed so adjacent integer seeds produce uncorrelated streams.
function jitter(seed, key) {
  const seedMix = mix32(hash32("seed:" + String(seed)));
  return hash32(seedMix.toString(36) + "|" + key) / 4294967296;
}

// Neutral freshness factor (1.00) so older posts and recently active accounts
// compete strictly on equal terms with zero automatic recency advantage.
function freshnessMultiplier() {
  return 1.0;
}

// Strictly bounded gentle engagement nudge in [1.00, 1.04].
// Popularity never dominates or overrides fairness/account diversity.
function engagementMultiplier(item) {
  if (!item) return 1.0;
  const likes = Math.max(0, Number(item.likes || item.likeCount || 0) || 0);
  const comments = Math.max(0, Number(item.comments || item.commentCount || 0) || 0);
  const views = Math.max(0, Number(item.views || item.viewCount || 0) || 0);
  const raw = likes + comments * 1.5 + views * 0.05;
  if (raw <= 0) return 1.0;
  return 1.0 + Math.min(0.04, Math.log1p(raw) * 0.008);
}

function exponentialRaceScore(seed, item, effectiveWeight, salt = "discover-item:") {
  const u = Math.max(1e-9, Math.min(1 - 1e-9, jitter(seed, salt + String(item && item.id))));
  const weight = Math.max(0.0005, Number(effectiveWeight) || 0.0005);
  return -Math.log(u) / weight;
}

function cleanKeyList(list, max) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const raw of list) {
    const k = String(raw == null ? "" : raw).trim().slice(0, 160);
    if (k) out.push(k);
    if (out.length >= max) break;
  }
  return out;
}

function dedupeKeepLast(list, max) {
  const cleaned = cleanKeyList(list, max * 2);
  const seen = new Set();
  const rev = [];
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const k = cleaned[i];
    if (!seen.has(k)) {
      seen.add(k);
      rev.push(k);
      if (rev.length >= max) break;
    }
  }
  rev.reverse();
  return rev;
}

function kindOf(it) {
  const kind = String((it && it.kind) || "photo").toLowerCase();
  return kind === "video" ? "video" : kind === "listing" ? "listing" : "photo";
}

function sourceOf(it) {
  const src = String((it && it.source) || "").toLowerCase();
  // Admin uploads map into the normal "procinity" lane with no special priority.
  return [
    "tiktok",
    "instagram",
    "youtube",
    "pinterest",
    "wikimedia",
    "creator_personal",
    "peertube",
    "wikimedia_commons",
  ].includes(src)
    ? src
    : "procinity";
}

/**
 * groups: [{ key, name, category, subType, tier, items: [{ id, kind, adminRank, createdAt, ... }] }]
 * seen:        ordered business keys already displayed in this session.
 * seenItems:   item ids already displayed in this session.
 * recent:       ordered business keys displayed in earlier sessions (oldest first, newest last).
 * recentItems:  item ids displayed in earlier sessions (oldest first, newest last).
 * prevTopItems: item ids from the previous refresh in top-first display order (index 0 = #1).
 * prevTopBiz:   business keys from the previous refresh in top-first display order.
 * itemCounts:   optional Map/object of { itemId: cumulativeExposureCount }.
 * bizCounts:    optional Map/object of { bizKey: cumulativeExposureCount }.
 */
export function rankDiscoverFeed({
  groups = [],
  seed = 1,
  seen = [],
  seenItems = [],
  recent = [],
  recentItems = [],
  prevTopItems = [],
  prevTopBiz = [],
  itemCounts = null,
  bizCounts = null,
  limit = DISCOVER_FEED_RULES.PAGE_SIZE,
  singleCategory = false,
  now = Date.now(),
} = {}) {
  const R = DISCOVER_FEED_RULES;
  const pageSize = Math.min(Math.max(parseInt(limit, 10) || R.PAGE_SIZE, 1), 1000);
  const nowMs = Number.isFinite(Number(now)) && Number(now) > 0 ? Number(now) : Date.now();
  const seenList = cleanKeyList(seen, R.MAX_SESSION_KEYS);
  const seenItemList = cleanKeyList(seenItems, R.MAX_SESSION_KEYS);
  const seenItemSet = new Set(seenItemList);
  const recentList = dedupeKeepLast(recent, R.MAX_SESSION_KEYS);
  const recentItemList = dedupeKeepLast(recentItems, R.MAX_SESSION_KEYS);
  const recentItemSet = new Set(recentItemList);
  const itemCountMap = normalizeCountMap(itemCounts, 20000);
  const bizCountMap = normalizeCountMap(bizCounts, 10000);
  const hasExposureCounts = itemCountMap.size > 0;
  const hasBizCounts = bizCountMap.size > 0;

  const byKey = new Map();
  for (const g of groups) {
    if (!g || !g.key || !Array.isArray(g.items) || byKey.has(g.key)) continue;
    const items = g.items.filter((item) => item && item.id && !item.adminFrozen);
    if (items.length) byKey.set(g.key, { ...g, items });
  }
  const totalBusinesses = byKey.size;
  const effGap = Math.min(R.REPEAT_GAP, Math.max(5, Math.floor((totalBusinesses - 1) * 0.9)));

  // Build recent business cooldown map focused on the most recently shown
  // businesses (tail of recentList). This keeps consecutive refreshes fresh
  // even after a user has visited the entire catalogue.
  const cooldownWindow = Math.max(24, Math.min(totalBusinesses > 0 ? Math.floor(totalBusinesses * 0.45) : 120, 180));
  const recentBizTail = recentList.slice(-cooldownWindow);
  const recentBizRank = new Map();
  for (let i = 0; i < recentBizTail.length; i++) {
    recentBizRank.set(recentBizTail[i], i);
  }
  const recentBizTailLen = Math.max(1, recentBizTail.length);

  // Recent item recency (oldest = 0 .. newest = recentItemTailLen - 1).
  const itemCooldownWindow = Math.max(48, Math.min(recentItemList.length, 400));
  const recentItemTail = recentItemList.slice(-itemCooldownWindow);
  const recentItemRank = new Map();
  for (let i = 0; i < recentItemTail.length; i++) {
    recentItemRank.set(recentItemTail[i], i);
  }
  const recentItemTailLen = Math.max(1, recentItemTail.length);

  // Position-aware deep demotion map from the immediately preceding refresh
  // (index 0 = the very top post #1). Posts that appeared higher move far down
  // toward the tail of the eligible feed instead of shifting a couple of spots.
  const prevTopItemList = cleanKeyList(prevTopItems, 240);
  const prevTopItemPos = new Map();
  for (let i = 0; i < prevTopItemList.length; i++) {
    const id = prevTopItemList[i];
    if (!prevTopItemPos.has(id)) prevTopItemPos.set(id, i);
  }
  const prevTopBizList = cleanKeyList(prevTopBiz, 240);
  const prevTopBizPos = new Map();
  for (let i = 0; i < prevTopBizList.length; i++) {
    const bk = prevTopBizList[i];
    if (!prevTopBizPos.has(bk)) prevTopBizPos.set(bk, i);
  }
  let totalEligibleItemCount = 0;
  for (const g of byKey.values()) totalEligibleItemCount += g.items.length;
  // Top zone scales smoothly with pool size (12..100 items) so both small
  // category feeds and the full catalogue push previous top posts deep down.
  const demotionZone = Math.min(100, Math.max(12, Math.floor(totalEligibleItemCount * 0.55)));

  const timeline = seenList.slice();
  const seenSet = new Set(timeline);
  const mixKeyOf = (g) => (singleCategory ? String(g.subType || g.category || "") : String(g.category || ""));
  const timelineMix = timeline.map((k) => (byKey.has(k) ? mixKeyOf(byKey.get(k)) : ""));

  const itemKindById = new Map();
  for (const g of byKey.values()) {
    for (const it of g.items) {
      itemKindById.set(it.id, kindOf(it));
    }
  }

  const kindCounts = { photo: 0, video: 0, listing: 0 };
  let totalShown = 0;
  for (const id of seenItemList) {
    const kind = itemKindById.get(id);
    if (kind) {
      kindCounts[kind]++;
      totalShown++;
    }
  }

  const IMAGE_WINDOW = 8;
  const imgOf = (it) =>
    String(it.img || it.cardImg || it.imgUrl || (it.video && it.video.videoUrl) || "")
      .trim()
      .toLowerCase();
  const recentImgs = [];
  for (const id of seenItemList.slice(-IMAGE_WINDOW)) {
    for (const g of byKey.values()) {
      const hit = g.items.find((x) => x.id === id);
      if (hit) {
        const iu = imgOf(hit);
        if (iu) recentImgs.push(iu);
        break;
      }
    }
  }

  const itemExposureOf = (it) => itemCountMap.get(String(it && it.id)) || 0;
  const bizExposureOf = (bizKey) => bizCountMap.get(String(bizKey || "")) || 0;

  // Keep every eligible post inside each business group so older posts and
  // zero-engagement posts remain continuously reachable across refreshes.
  function nextItems(g) {
    return g.items.filter((it) => it && it.id && !seenItemSet.has(it.id));
  }

  function distinctSinceLast(key) {
    const s = new Set();
    for (let i = timeline.length - 1; i >= 0; i--) {
      if (timeline[i] === key) return s.size;
      s.add(timeline[i]);
    }
    return Infinity;
  }

  function mixPenalty(mk, catShare = 0, numCats = 0) {
    if (!mk) return 0;
    const n = timelineMix.length;
    let count = 0;
    for (let i = Math.max(0, n - R.CATEGORY_WINDOW); i < n; i++) {
      if (timelineMix[i] === mk) count++;
    }
    const maxInWindow = catShare > 0
      ? Math.max(R.CATEGORY_WINDOW_MAX, Math.ceil(catShare * R.CATEGORY_WINDOW))
      : R.CATEGORY_WINDOW_MAX;
    const expected = catShare > 0 ? catShare * Math.min(n, R.CATEGORY_WINDOW) : 0;
    const excess = catShare > 0 ? Math.max(0, count - expected) : count;
    let p = excess * 0.30;
    if (n && timelineMix[n - 1] === mk && (numCats === 0 || numCats > 1)) p += 3.0;
    if (count >= maxInWindow) p += 1.5;
    return p;
  }

  // Smooth, strictly multiplicative exposure & cooldown factor.
  // - Uses ONLY relative deficits so no eligible post is ever permanently starved.
  // - Applies business-level recency cooldown equally to 1-post and 20-post
  //   businesses so recently featured businesses rotate out immediately on refresh.
  // - Preserves exact ADMIN_RANK_WEIGHTS ratios at equal exposure levels.
  function exposureMultiplier(bizKey, item, minItemCount, minBizCount) {
    let mult = 1.0;
    if (hasExposureCounts) {
      const dItem = Math.max(0, itemExposureOf(item) - minItemCount);
      mult *= Math.pow(0.32, Math.min(dItem, 6));
    }
    if (hasBizCounts) {
      const dBiz = Math.max(0, bizExposureOf(bizKey) - minBizCount);
      mult *= Math.pow(0.85, Math.min(dBiz, 5));
    }
    if (recentBizRank.has(bizKey)) {
      // Oldest in tail -> ~0.78×, most recent refresh -> ~0.22×.
      const recency = (recentBizRank.get(bizKey) + 1) / recentBizTailLen;
      mult *= 1 - 0.78 * recency;
    }
    if (recentItemRank.has(item.id)) {
      const itemRecency = (recentItemRank.get(item.id) + 1) / recentItemTailLen;
      mult *= 1 - 0.65 * itemRecency;
    } else if (recentItemSet.has(item.id)) {
      mult *= 0.65;
    }
    return Math.max(0.004, mult);
  }

  function positionDemotion(bizKey, item) {
    if (!prevTopItemPos.size && !prevTopBizPos.size) return { mult: 1.0, offset: 0 };
    let mult = 1.0;
    let offset = 0;
    if (prevTopItemPos.has(item.id)) {
      const pos = prevTopItemPos.get(item.id);
      if (pos < demotionZone) {
        // prom = 1.0 for previous #1, decaying smoothly to 0.0 at demotionZone.
        const prom = 1 - pos / demotionZone;
        mult *= Math.max(0.025, Math.pow(0.03, prom));
        // Additive depth floor guarantees top posts drop far below all fresh
        // unseen items (and into the bottom tier of the feed) instead of
        // switching places a couple of spots down.
        offset += Math.pow(prom, 1.15) * 60;
      }
    }
    if (prevTopBizPos.has(bizKey)) {
      const bPos = prevTopBizPos.get(bizKey);
      const bizZone = Math.min(60, Math.max(8, Math.floor(totalBusinesses * 0.40)));
      if (bPos < bizZone) {
        const bProm = 1 - bPos / bizZone;
        mult *= Math.max(0.08, Math.pow(0.10, bProm));
        // Milder business-level floor keeps the same top account's OTHER posts
        // from immediately jumping back to #1 while still allowing deeper variety.
        offset += Math.pow(bProm, 1.25) * 18;
      }
    }
    return { mult, offset };
  }

  function exposureOffset(item, minItemCount) {
    if (!hasExposureCounts) return 0;
    const dItem = Math.max(0, itemExposureOf(item) - minItemCount);
    return dItem >= 2 ? Math.min(dItem, 8) * 3.0 : 0;
  }

  const unseen = [];
  const repeatable = [];
  const candidates = new Map();
  for (const g of byKey.values()) {
    const choices = nextItems(g);
    if (!choices.length) continue;
    candidates.set(g.key, choices);
    if (!seenSet.has(g.key)) unseen.push(g);
    else repeatable.push(g);
  }

  const repeatEligible = (g) => distinctSinceLast(g.key) >= effGap;

  function availableKindsIn(pool, filter) {
    const found = new Set();
    for (const g of pool) {
      if (filter && !filter(g)) continue;
      const entries = candidates.get(g.key) || [];
      for (let j = 0; j < entries.length; j++) {
        const item = entries[j];
        if (!seenItemSet.has(item.id)) found.add(kindOf(item));
      }
    }
    return found;
  }

  // Account-size-neutral, post-specific exponential race picker.
  //
  // Inside each eligible business `g` for `targetKind`:
  //   - Non-boosted posts (adminRank <= 5) are normalized so their combined
  //     baseline weight across all of `g`'s eligible posts is AT MOST
  //     max(min(1, w_rank(p))) <= 1.00.
  //     => A 20-post business with all Rank-5 posts gets total weight 1.00,
  //        EXACTLY equal to a 1-post business with one Rank-5 post (1.00).
  //     => A 5-post business with all Rank-3 posts gets total weight 0.35,
  //        EXACTLY equal to a 1-post business with one Rank-3 post (0.35).
  //   - Explicitly boosted posts (adminRank > 5) keep their own full rank
  //     weight (e.g. Rank 6 = 1.25×, Rank 7 = 1.90×, Rank 8 = 3.00×) purely
  //     on that INDIVIDUAL post — sibling posts receive zero boost.
  //   - Zero source/provider bias: all sources compete strictly on equal terms.
  function pickBestOfKind(pool, filter, targetKind) {
    const kindCatCounts = new Map();
    let kindCatTotal = 0;
    let minItemCount = Infinity;
    let minBizCount = Infinity;

    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (filter && !filter(g)) continue;
      const entries = candidates.get(g.key) || [];
      let gCount = 0;
      for (let j = 0; j < entries.length; j++) {
        const item = entries[j];
        if (seenItemSet.has(item.id)) continue;
        if (targetKind && kindOf(item) !== targetKind) continue;
        gCount++;
        if (hasExposureCounts) {
          const ic = itemExposureOf(item);
          if (ic < minItemCount) minItemCount = ic;
        }
      }
      if (!gCount) continue;
      if (hasBizCounts) {
        const bc = bizExposureOf(g.key);
        if (bc < minBizCount) minBizCount = bc;
      }
      const mk = mixKeyOf(g);
      if (mk) {
        // Count business presence (1 per business), not raw item count, so
        // category share reflects distinct accounts rather than catalogue bloat.
        kindCatCounts.set(mk, (kindCatCounts.get(mk) || 0) + 1);
        kindCatTotal += 1;
      }
    }
    if (!Number.isFinite(minItemCount)) minItemCount = 0;
    if (!Number.isFinite(minBizCount)) minBizCount = 0;
    const numCats = kindCatCounts.size;

    let bestIdx = -1;
    let bestItem = null;
    let bestScore = Infinity;

    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (filter && !filter(g)) continue;
      const rawEntries = candidates.get(g.key) || [];
      const eligible = [];
      let baseSum = 0;
      let maxBase = 0;
      for (let j = 0; j < rawEntries.length; j++) {
        const item = rawEntries[j];
        if (seenItemSet.has(item.id)) continue;
        if (targetKind && kindOf(item) !== targetKind) continue;
        const rw = itemRankWeight(item);
        const base = Math.min(1, rw);
        baseSum += base;
        if (base > maxBase) maxBase = base;
        eligible.push({ item, rw, base });
      }
      if (!eligible.length) continue;

      const baseScale = baseSum > 0 ? Math.min(1, maxBase / baseSum) : 1;
      const mk = mixKeyOf(g);
      const catShare = mk && kindCatTotal > 0 ? (kindCatCounts.get(mk) || 0) / kindCatTotal : 0;
      const catPen = mixPenalty(mk, catShare, numCats);

      for (let j = 0; j < eligible.length; j++) {
        const { item, rw, base } = eligible[j];
        const normRankWeight = rw > 1 ? rw : base * baseScale;
        const expMult = exposureMultiplier(g.key, item, minItemCount, minBizCount);
        const freshMult = freshnessMultiplier(item, nowMs);
        const engMult = engagementMultiplier(item);
        const posDem = positionDemotion(g.key, item);
        const effectiveWeight = normRankWeight * expMult * freshMult * engMult * posDem.mult;

        let imagePenalty = 0;
        const iu = imgOf(item);
        if (iu) {
          const pos = recentImgs.lastIndexOf(iu);
          if (pos === recentImgs.length - 1) imagePenalty = 1000;
          else if (pos >= 0) imagePenalty = 2.5 + 0.5 * (recentImgs.length - pos);
        }

        const score =
          exponentialRaceScore(seed, item, effectiveWeight, "discover-item:") +
          posDem.offset +
          exposureOffset(item, minItemCount) +
          catPen +
          imagePenalty;

        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
          bestItem = item;
        }
      }
    }

    return { index: bestIdx, item: bestItem };
  }

  const out = [];
  const stats = {
    items: 0,
    distinctBusinesses: 0,
    newBusinesses: 0,
    repeats: 0,
    byCategory: Object.create(null),
    byKind: Object.create(null),
    bySource: {},
  };
  const pageBiz = new Set();
  let lastEmittedKind = seenItemList.length
    ? itemKindById.get(seenItemList[seenItemList.length - 1]) || ""
    : "";

  function emit(g, item, isRepeat) {
    out.push({ ...item, bizKey: g.key, c: item.c || g.category, repeat: isRepeat });
    const emittedImg = imgOf(item);
    if (emittedImg) {
      recentImgs.push(emittedImg);
      if (recentImgs.length > IMAGE_WINDOW) recentImgs.shift();
    }
    seenItemSet.add(item.id);
    const emittedKind = kindOf(item);
    kindCounts[emittedKind]++;
    totalShown++;
    lastEmittedKind = emittedKind;
    const source = sourceOf(item);
    stats.bySource[source] = (stats.bySource[source] || 0) + 1;
    timeline.push(g.key);
    timelineMix.push(mixKeyOf(g));
    seenSet.add(g.key);
    pageBiz.add(g.key);
    stats.items++;
    if (isRepeat) stats.repeats++;
    else stats.newBusinesses++;
    const cat = String(g.category || "Others");
    stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;
    stats.byKind[emittedKind] = (stats.byKind[emittedKind] || 0) + 1;
  }

  while (out.length < pageSize) {
    const unseenKinds = availableKindsIn(unseen, null);
    let repeatKinds = availableKindsIn(repeatable, repeatEligible);
    let activeRepeatFilter = repeatEligible;
    // Never deadlock tail pagination when unseen businesses are exhausted and
    // fewer than effGap multi-post businesses remain eligible.
    if (!unseenKinds.size && !repeatKinds.size && repeatable.length > 0) {
      let maxDist = -1;
      for (let ri = 0; ri < repeatable.length; ri++) {
        const d = distinctSinceLast(repeatable[ri].key);
        if (d > maxDist) maxDist = d;
      }
      const tailFilter = (g) => distinctSinceLast(g.key) >= maxDist;
      const tailKinds = availableKindsIn(repeatable, tailFilter);
      if (tailKinds.size > 0) {
        repeatKinds = tailKinds;
        activeRepeatFilter = tailFilter;
      }
    }

    const hasPhoto = unseenKinds.has("photo") || repeatKinds.has("photo");
    const hasVideo = unseenKinds.has("video") || repeatKinds.has("video");
    const hasListing = unseenKinds.has("listing") || repeatKinds.has("listing");
    const nonListingAvailable = hasPhoto || hasVideo;

    if (!hasPhoto && !hasVideo && !hasListing) break;

    const listingWithinCeiling =
      lastEmittedKind !== "listing" &&
      kindCounts.listing + 1 <= Math.floor((totalShown + 1) * R.MAX_LISTING_SHARE + 1e-9);

    const eligibleKinds = [];
    if (hasPhoto) eligibleKinds.push("photo");
    if (hasVideo) eligibleKinds.push("video");
    if (hasListing && (!nonListingAvailable || listingWithinCeiling)) {
      eligibleKinds.push("listing");
    }
    if (!eligibleKinds.length) break;

    let chosenKind;
    if (hasListing && (!nonListingAvailable || listingWithinCeiling)) {
      chosenKind = "listing";
    } else {
      const targetSum = eligibleKinds.reduce((sum, k) => sum + R.KIND_TARGETS[k], 0);
      chosenKind = eligibleKinds[0];
      let bestNeed = -Infinity;
      for (const k of eligibleKinds) {
        const normalizedTarget = R.KIND_TARGETS[k] / Math.max(0.0001, targetSum);
        const need = normalizedTarget * (totalShown + 1) - kindCounts[k];
        if (need > bestNeed) {
          bestNeed = need;
          chosenKind = k;
        }
      }
    }

    let pool = unseenKinds.has(chosenKind) ? unseen : repeatable;
    let isRepeat = pool === repeatable;
    let filter = isRepeat ? activeRepeatFilter : null;

    let picked = pickBestOfKind(pool, filter, chosenKind);
    if (picked.index < 0 && !isRepeat && repeatKinds.has(chosenKind)) {
      pool = repeatable;
      isRepeat = true;
      filter = activeRepeatFilter;
      picked = pickBestOfKind(pool, filter, chosenKind);
    }
    if (picked.index < 0) break;

    const g = pool.splice(picked.index, 1)[0];
    emit(g, picked.item, isRepeat);

    const next = nextItems(g);
    if (next.length) {
      candidates.set(g.key, next);
      repeatable.push(g);
    } else {
      candidates.delete(g.key);
    }
  }

  stats.distinctBusinesses = pageBiz.size;
  const hasMore = unseen.length > 0 || repeatable.length > 0;

  return {
    items: out,
    stats,
    hasMore,
    unseenBusinessesLeft: unseen.length,
    totalBusinesses,
    repeatGap: effGap,
  };
}
