// Discover feed engine: business-diversity ranking and content-type
// distribution for the Discover feed.
//
// Every candidate item (photo post, video post, or business card listing)
// belongs to exactly one canonical business key. All sources — including
// admin-uploaded photos and videos — participate in the same distribution,
// repeat-gap, category-diversity, source-balance, and image-variety rules.
//
// Ranking uses a weighted random exponential race:
//   score = -Math.log(random) / rankWeight
// where Rank 5 is the neutral baseline (1.00×) and lower scores win.
//
// Content-type targets are soft cumulative targets evaluated across the whole
// session (seenItems + emitted items):
//   photo:   69.5% (target range 60–70%)
//   video:   29.5% (target range 25–30%)
//   listing: 1% (hard ceiling 1% while photos/videos exist)
//
// This file is pure (no I/O) so the same rules can be unit-tested directly.

export const ADMIN_RANK_WEIGHTS = Object.freeze([
  0,
  0.12, // Rank 1
  0.20, // Rank 2
  0.35, // Rank 3
  0.60, // Rank 4
  1.00, // Rank 5 (baseline)
  1.08, // Rank 6
  1.45, // Rank 7
  2.00, // Rank 8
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

function hash32(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

// Stable pseudo-random number in (0, 1) for a (seed, key) pair.
function jitter(seed, key) {
  return hash32(String(seed) + "|" + key) / 4294967296;
}

function exponentialRaceScore(seed, item, salt = "discover-item:", mult = 1) {
  const u = Math.max(1e-9, Math.min(1 - 1e-9, jitter(seed, salt + String(item && item.id))));
  const weight = Math.max(0.01, itemRankWeight(item) * Math.max(0.02, mult));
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

function kindOf(it) {
  const kind = String((it && it.kind) || "photo").toLowerCase();
  return kind === "video" ? "video" : kind === "listing" ? "listing" : "photo";
}

function sourceOf(it) {
  const src = String((it && it.source) || "").toLowerCase();
  // Admin uploads intentionally map into the normal "procinity" source lane:
  // an admin photo is a photo and an admin video is a video, with no separate
  // editorial lane, quota, or diversity exemption.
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
 * recent:      ordered business keys displayed in earlier sessions (oldest first).
 * recentItems: item ids displayed in earlier sessions.
 * itemCounts:  optional Map/object of { itemId: cumulativeExposureCount }.
 * bizCounts:   optional Map/object of { bizKey: cumulativeExposureCount }.
 */
export function rankDiscoverFeed({
  groups = [],
  seed = 1,
  seen = [],
  seenItems = [],
  recent = [],
  recentItems = [],
  itemCounts = null,
  bizCounts = null,
  limit = DISCOVER_FEED_RULES.PAGE_SIZE,
  singleCategory = false,
} = {}) {
  const R = DISCOVER_FEED_RULES;
  const pageSize = Math.min(Math.max(parseInt(limit, 10) || R.PAGE_SIZE, 1), 1000);
  const seenList = cleanKeyList(seen, R.MAX_SESSION_KEYS);
  const seenItemList = cleanKeyList(seenItems, R.MAX_SESSION_KEYS);
  const seenItemSet = new Set(seenItemList);
  const recentList = cleanKeyList(recent, R.MAX_SESSION_KEYS);
  const recentItemSet = new Set(cleanKeyList(recentItems, R.MAX_SESSION_KEYS));
  const itemCountMap = normalizeCountMap(itemCounts, 20000);
  const bizCountMap = normalizeCountMap(bizCounts, 10000);
  const hasExposureCounts = itemCountMap.size > 0 || bizCountMap.size > 0;

  const byKey = new Map();
  for (const g of groups) {
    if (!g || !g.key || !Array.isArray(g.items) || byKey.has(g.key)) continue;
    const items = g.items.filter((item) => item && item.id && !item.adminFrozen);
    if (items.length) byKey.set(g.key, { ...g, items });
  }
  const totalBusinesses = byKey.size;
  const effGap = Math.min(R.REPEAT_GAP, Math.max(5, Math.floor((totalBusinesses - 1) * 0.9)));

  const recentRank = new Map();
  recentList.forEach((k, i) => recentRank.set(k, i));
  const recentLen = Math.max(1, recentList.length);

  const timeline = seenList.slice();
  const seenSet = new Set(timeline);
  const mixKeyOf = (g) => (singleCategory ? String(g.subType || g.category || "") : String(g.category || ""));
  const timelineMix = timeline.map((k) => (byKey.has(k) ? mixKeyOf(byKey.get(k)) : ""));

  const itemKindById = new Map();
  const itemSourceById = new Map();
  for (const g of byKey.values()) {
    for (const it of g.items) {
      itemKindById.set(it.id, kindOf(it));
      itemSourceById.set(it.id, sourceOf(it));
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

  const lastIds = seenItemList.slice(-R.SOURCE_WINDOW);
  const sourceWindow = lastIds.map((id) => itemSourceById.get(id) || "");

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

  // Per-item cumulative exposure helper (falls back to 0 when unrecorded).
  const itemExposureOf = (it) => itemCountMap.get(String(it && it.id)) || 0;
  // Average exposure per item inside a business (prevents 1-post businesses
  // from getting 9x more per-post exposure than 9-post businesses).
  const bizAvgExposureOf = (g, targetKind) => {
    const kItems = targetKind ? g.items.filter((it) => kindOf(it) === targetKind) : g.items;
    if (!kItems.length) return bizCountMap.get(g.key) || 0;
    let sum = 0;
    for (let i = 0; i < kItems.length; i++) sum += itemExposureOf(kItems[i]);
    if (sum > 0) return sum / kItems.length;
    const bc = bizCountMap.get(g.key) || 0;
    return bc > 0 ? bc / kItems.length : 0;
  };

  // Pick one winning candidate per (source, kind) inside a business.
  // When cumulative exposure counts are tracked, strictly prefer the
  // least-exposed item first so multi-post businesses rotate every post
  // fairly; break ties with the rank-weighted exponential race (never age
  // or insertion order).
  function nextItems(g) {
    const choices = new Map();
    for (const it of g.items) {
      if (seenItemSet.has(it.id)) continue;
      const src = sourceOf(it);
      const choiceKey = src + ":" + kindOf(it);
      const existing = choices.get(choiceKey);
      if (!existing) {
        choices.set(choiceKey, it);
        continue;
      }
      if (hasExposureCounts) {
        const expExisting = itemExposureOf(existing);
        const expNext = itemExposureOf(it);
        if (expNext < expExisting) {
          choices.set(choiceKey, it);
          continue;
        }
        if (expNext > expExisting) continue;
      }
      const existingRecent = recentItemSet.has(existing.id);
      const nextRecent = recentItemSet.has(it.id);
      if (existingRecent && !nextRecent) {
        choices.set(choiceKey, it);
      } else if (existingRecent === nextRecent) {
        if (
          exponentialRaceScore(seed, it, "discover-candidate:") <
          exponentialRaceScore(seed, existing, "discover-candidate:")
        ) {
          choices.set(choiceKey, it);
        }
      }
    }
    return [...choices.entries()].map(([key, item]) => [
      key.slice(0, key.lastIndexOf(":")),
      item,
    ]);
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
    let p = excess * 0.35;
    if (n && timelineMix[n - 1] === mk && (numCats === 0 || numCats > 1)) p += 6;
    if (count >= maxInWindow) p += 2.5;
    return p;
  }

  // Smooth multiplicative exposure decay for recently/frequently shown items.
  // - Never reaches 0 (no eligible post is ever permanently excluded).
  // - When cumulative exposure counts are present, uses relative deficit
  //   against the least-exposed eligible items of the same kind so EVERY
  //   eligible post rotates fairly instead of a small subset monopolizing
  //   the feed.
  // - Scales proportionally with adminRank weight so higher-ranked posts
  //   retain their advantage at equal exposure.
  function exposureMultiplier(bizKey, item, g, minItemCount, minBizAvg, targetKind) {
    if (hasExposureCounts) {
      const dItem = Math.max(0, itemExposureOf(item) - minItemCount);
      const dBizAvg = Math.max(0, bizAvgExposureOf(g, targetKind) - minBizAvg);
      let mult = Math.pow(0.40, Math.min(dItem, 6)) * Math.pow(0.85, Math.min(dBizAvg, 4));
      if (recentRank.has(bizKey)) {
        const recency = (recentRank.get(bizKey) + 1) / recentLen;
        mult *= 1 - 0.18 * recency;
      }
      return Math.max(0.02, mult);
    }
    let mult = 1.0;
    if (recentRank.has(bizKey)) {
      const recency = (recentRank.get(bizKey) + 1) / recentLen;
      mult *= 1 - 0.68 * recency;
    }
    if (recentItemSet.has(item.id)) {
      mult *= 0.45;
    }
    return Math.max(0.10, mult);
  }

  function exposureOffset(item, minItemCount) {
    if (!hasExposureCounts) return 0;
    const dItem = Math.max(0, itemExposureOf(item) - minItemCount);
    return Math.min(dItem, 8) * 3.0;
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
      for (const [, item] of candidates.get(g.key) || []) {
        if (!seenItemSet.has(item.id)) found.add(kindOf(item));
      }
    }
    return found;
  }

  function pickBestOfKind(pool, filter, targetKind, preferSourceDiversity) {
    const frequency = new Map();
    for (const src of sourceWindow) frequency.set(src, (frequency.get(src) || 0) + 1);
    const lastSource = sourceWindow[sourceWindow.length - 1];

    // Measure eligible ITEM counts per source and category (plus min exposure)
    // for targetKind so source balancing and category windowing scale
    // proportionally to the real eligible pool rather than letting 1-post
    // businesses or tiny categories monopolize every refresh.
    const kindSourceCounts = new Map();
    const kindCatCounts = new Map();
    let kindPoolTotal = 0;
    let kindCatTotal = 0;
    let minItemCount = Infinity;
    let minBizAvg = Infinity;

    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (filter && !filter(g)) continue;
      const entries = candidates.get(g.key) || [];
      let gHasKind = false;
      for (let j = 0; j < entries.length; j++) {
        const [, item] = entries[j];
        if (seenItemSet.has(item.id)) continue;
        if (targetKind && kindOf(item) !== targetKind) continue;
        gHasKind = true;
        if (hasExposureCounts) {
          const ic = itemExposureOf(item);
          if (ic < minItemCount) minItemCount = ic;
        }
      }
      if (!gHasKind) continue;
      if (hasExposureCounts) {
        const ba = bizAvgExposureOf(g, targetKind);
        if (ba < minBizAvg) minBizAvg = ba;
      }
      const mk = mixKeyOf(g);
      let gItemCountForKind = 0;
      for (let j = 0; j < g.items.length; j++) {
        const it = g.items[j];
        if (seenItemSet.has(it.id)) continue;
        if (targetKind && kindOf(it) !== targetKind) continue;
        gItemCountForKind++;
        if (preferSourceDiversity) {
          const src = sourceOf(it);
          kindSourceCounts.set(src, (kindSourceCounts.get(src) || 0) + 1);
          kindPoolTotal++;
        }
      }
      if (mk && gItemCountForKind > 0) {
        kindCatCounts.set(mk, (kindCatCounts.get(mk) || 0) + gItemCountForKind);
        kindCatTotal += gItemCountForKind;
      }
    }
    if (!Number.isFinite(minItemCount)) minItemCount = 0;
    if (!Number.isFinite(minBizAvg)) minBizAvg = 0;

    let kindWindowLen = 0;
    if (preferSourceDiversity && kindSourceCounts.size > 0) {
      for (const src of sourceWindow) {
        if (kindSourceCounts.has(src)) kindWindowLen++;
      }
    }
    const numCats = kindCatCounts.size;

    let bestIdx = -1;
    let bestItem = null;
    let bestScore = Infinity;

    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (filter && !filter(g)) continue;
      const mk = mixKeyOf(g);
      const catShare = mk && kindCatTotal > 0 ? (kindCatCounts.get(mk) || 0) / kindCatTotal : 0;
      const catPen = mixPenalty(mk, catShare, numCats);
      const entries = candidates.get(g.key) || [];
      for (let j = 0; j < entries.length; j++) {
        const [src, item] = entries[j];
        if (seenItemSet.has(item.id)) continue;
        if (targetKind && kindOf(item) !== targetKind) continue;

        let imagePenalty = 0;
        const iu = imgOf(item);
        if (iu) {
          const pos = recentImgs.lastIndexOf(iu);
          if (pos === recentImgs.length - 1) imagePenalty = 1000;
          else if (pos >= 0) imagePenalty = 2.5 + 0.5 * (recentImgs.length - pos);
        }

        let sourcePenalty = 0;
        if (preferSourceDiversity && kindSourceCounts.size > 1) {
          const srcPoolCount = kindSourceCounts.get(src) || 0;
          const srcShare = kindPoolTotal > 0 ? srcPoolCount / kindPoolTotal : 1;
          const expectedInWindow = kindWindowLen > 0 ? srcShare * kindWindowLen : 0;
          const observed = frequency.get(src) || 0;
          const excess = kindWindowLen > 0 ? Math.max(0, observed - expectedInWindow) : 0;
          const projOver = kindWindowLen > 0 ? Math.max(0, observed + 1 - expectedInWindow) : 0;
          const avoidBackToBack = src === lastSource && srcShare <= 0.45 ? 1.2 : 0;
          sourcePenalty = excess * 2.0 + projOver * 0.3 + avoidBackToBack;
        }

        const score =
          exponentialRaceScore(
            seed,
            item,
            "discover-item:",
            exposureMultiplier(g.key, item, g, minItemCount, minBizAvg, targetKind)
          ) +
          exposureOffset(item, minItemCount) +
          catPen +
          sourcePenalty +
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
    sourceWindow.push(source);
    if (sourceWindow.length > R.SOURCE_WINDOW) sourceWindow.shift();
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
    // fewer than effGap multi-post businesses remain eligible: relax the gap
    // only to the widest achievable separation among remaining businesses so
    // the full eligible pool (including older multi-post entries) is reachable.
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

    if (!eligibleKinds.length) {
      // Fallback safety: if listing was temporarily held only by ceiling,
      // wait — nonListingAvailable is false only if neither photo nor video exists.
      break;
    }

    // Give eligible business cards their exact 1% slot once due so a photo/video
    // deficit never starves them to 0%, while still capping them strictly at 1%.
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

    // Always prefer unseen businesses for the chosen content kind first; only
    // repeat a business (respecting effGap) when no unseen business offers it.
    let pool = unseenKinds.has(chosenKind) ? unseen : repeatable;
    let isRepeat = pool === repeatable;
    let filter = isRepeat ? activeRepeatFilter : null;

    let picked = pickBestOfKind(pool, filter, chosenKind, true);
    if (picked.index < 0 && !isRepeat && repeatKinds.has(chosenKind)) {
      pool = repeatable;
      isRepeat = true;
      filter = activeRepeatFilter;
      picked = pickBestOfKind(pool, filter, chosenKind, true);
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
