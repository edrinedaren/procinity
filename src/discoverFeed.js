// Discover feed engine: business-diversity ranking for the Discover feed.
//
// The feed is ranked per BUSINESS, not per post. Every candidate item (a photo
// post, a video post or a business listing) belongs to exactly one canonical
// business key. A feed session keeps an ordered record of the businesses that
// were already displayed, and the engine:
//   1. introduces businesses that have not appeared in the session first,
//   2. keeps categories mixed (no back-to-back category, capped share per window),
//   3. balances sources, and only repeats a business with a different post
//      after every eligible business was offered and the repeat gap is met,
//   4. on refresh, ranks businesses shown in earlier sessions behind the ones
//      the viewer has never been shown.
//
// This file is pure (no I/O) so the same rules can be unit-tested directly.

export const DISCOVER_FEED_RULES = Object.freeze({
  PAGE_SIZE: 24,
  MAX_PAGE_SIZE: 60,
  // Distinct other businesses that must be introduced before a business may
  // appear again with another post. Raised from 20 so the same business is
  // held back even longer now that the content pool is much larger.
  REPEAT_GAP: 45,
  SOURCE_WINDOW: 8,
  // Soft content mix, evaluated over a rolling window. These are ranking
  // preferences, not quotas: unavailable content types never block the feed.
  KIND_TARGETS: Object.freeze({ photo: 0.65, video: 0.275, listing: 0.075 }),
  // Category mix: look-back window and max items of one category inside it.
  CATEGORY_WINDOW: 8,
  CATEGORY_WINDOW_MAX: 2,
  MAX_SESSION_KEYS: 3000,
});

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

// Stable pseudo-random number in [0,1) for a (seed, key) pair. It does not
// depend on what was already shown, so paging within a session is consistent
// while a new seed (refresh) produces a different order.
function jitter(seed, key) {
  return hash32(String(seed) + "|" + key) / 4294967296;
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

/**
 * Editorial admin posts are a first-class Discover lane. They are not subject
 * to business-repeat, category, source, or content-mix suppression. The caller
 * supplies only active, unfrozen, non-deleted groups and applies category
 * filtering before calling this helper.
 */
export function buildAdminEditorialLane(groups = [], { seenItems = [] } = {}) {
  const seen = new Set((Array.isArray(seenItems) ? seenItems : []).map((id) => String(id)));
  return (Array.isArray(groups) ? groups : [])
    .flatMap((group) => (Array.isArray(group && group.items) ? group.items : [])
      .filter((item) => item && item.id && String(item.source || "").toLowerCase() === "admin_upload" && !seen.has(String(item.id)))
      .map((item) => ({
        ...item,
        bizKey: group.key,
        c: item.c || group.category,
        repeat: false,
      })))
    .sort((a, b) =>
      (Number(b.adminRank) || 5) - (Number(a.adminRank) || 5) ||
      (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) ||
      String(a.id).localeCompare(String(b.id))
    );
}

/**
 * Mix admin editorial posts into the ordinary ranked feed. Ordinary item order
 * remains intact; each refresh seed gives admin posts new positions. Higher
 * admin ranks bias placement toward the front without pinning posts to the top.
 */
export function interleaveAdminEditorialLane(adminItems = [], regularItems = [], seed = 1) {
  const regular = Array.isArray(regularItems) ? regularItems : [];
  const admins = Array.isArray(adminItems) ? adminItems : [];
  const count = admins.length;
  if (!count) return regular.slice();

  const span = Math.max(1, regular.length);
  const spacing = span / count;
  const entries = regular.map((item, index) => ({ item, position: index + 0.5, order: index }));

  // Give each admin post its own section of the feed. Random jitter stays
  // inside the middle half of that section, guaranteeing meaningful distance
  // between admin posts while still changing their positions on refresh.
  // Higher-ranked posts receive earlier sections; rank never pins them to the top.
  const rankedAdmins = admins.slice().sort((a, b) =>
    (Number(b && b.adminRank) || 5) - (Number(a && a.adminRank) || 5) ||
    String(a && a.id).localeCompare(String(b && b.id))
  );
  rankedAdmins.forEach((item, index) => {
    const rank = Math.min(10, Math.max(1, Number(item && item.adminRank) || 5));
    const rankBias = (10 - rank) / 9;
    const center = (index + 0.5) * spacing;
    const jitterRange = spacing * 0.25;
    const random = jitter(seed, "admin:" + String(item && item.id));
    const randomOffset = (random * 2 - 1) * jitterRange;
    const rankOffset = rankBias * Math.min(spacing * 0.08, span * 0.04);
    const position = Math.max(0, Math.min(span, center + randomOffset + rankOffset));
    entries.push({ item, position, order: regular.length + index });
  });

  entries.sort((a, b) => a.position - b.position || a.order - b.order);
  return entries.map((entry) => entry.item);
}

/**
 * groups: [{ key, name, category, subType, tier, items: [{ id, kind, createdAt, ... }] }]
 *   tier 0 = registered business with posts, 1 = registered business listing,
 *   2 = verified directory business.
 *   items are that business's content, best first (newest post first).
 * seen:        ordered business keys already displayed in this session.
 * seenItems:   item ids already displayed in this session.
 * recent:      ordered business keys displayed in earlier sessions (oldest first).
 * recentItems: item ids displayed in earlier sessions.
 */
export function rankDiscoverFeed({
  groups = [],
  seed = 1,
  seen = [],
  seenItems = [],
  recent = [],
  recentItems = [],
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

  const byKey = new Map();
  for (const g of groups) {
    if (!g || !g.key || !Array.isArray(g.items) || byKey.has(g.key)) continue;
    const items = g.items.filter((item) => item && item.id);
    if (items.length) byKey.set(g.key, { ...g, items });
  }
  const totalBusinesses = byKey.size;
  const effGap = Math.min(R.REPEAT_GAP, Math.max(5, Math.floor((totalBusinesses - 1) * 0.9)));

  // Rank of each business in earlier-session history: 0 = longest ago.
  const recentRank = new Map();
  recentList.forEach((k, i) => recentRank.set(k, i));
  const recentLen = Math.max(1, recentList.length);

  // Session timeline of business keys, oldest first.
  const timeline = seenList.slice();
  const seenSet = new Set(timeline);
  const mixKeyOf = (g) => (singleCategory ? String(g.subType || g.category || "") : String(g.category || ""));
  const timelineMix = timeline.map((k) => (byKey.has(k) ? mixKeyOf(byKey.get(k)) : ""));

  const sourceOf = (it) => {
    const src = String(it.source || "").toLowerCase();
    // Keep editorial admin uploads in their own candidate lane. Folding
    // them into "procinity" can let an ordinary video from the same business
    // occupy the source/kind slot and hide the ranked admin video.
    return src === "admin_upload" || ["tiktok", "instagram", "youtube", "pinterest", "wikimedia"].includes(src)
      ? src
      : "procinity";
  };
  const itemKindById = new Map();
  for (const g of byKey.values()) for (const it of g.items) itemKindById.set(it.id, kindOf(it));
  const kindWindow = seenItemList.map((id) => itemKindById.get(id)).filter(Boolean);
  const kindCounts = { photo: 0, video: 0, listing: 0 };
  for (const kind of kindWindow) kindCounts[kind]++;

  const lastIds = seenItemList.slice(-R.SOURCE_WINDOW);
  const lastIdSet = new Set(lastIds);
  const lastSources = new Map();
  for (const g of byKey.values()) {
    for (const it of g.items) if (lastIdSet.has(it.id)) lastSources.set(it.id, sourceOf(it));
  }
  const sourceWindow = lastIds.map((id) => lastSources.get(id) || "");

  function kindOf(it) {
    const kind = String(it && it.kind || "photo").toLowerCase();
    return kind === "video" ? "video" : kind === "listing" ? "listing" : "photo";
  }

  function nextItems(g) {
    const choices = new Map();
    for (const it of g.items) {
      if (seenItemSet.has(it.id)) continue;
      const isAdminUpload = String(it.source || "").toLowerCase() === "admin_upload";
      // Every admin upload remains an independent candidate. Do not collapse
      // multiple editorial posts from one business into a single source/kind
      // slot; ordinary source balancing must never hide an admin post.
      if (isAdminUpload) {
        choices.set("admin_upload:" + String(it.id), it);
        continue;
      }
      const source = sourceOf(it);
      // Keep photo and video candidates from the same source independently
      // available; otherwise the first photo could hide every video for that
      // business until the business-repeat phase.
      const choiceKey = source + ":" + kindOf(it);
      const existing = choices.get(choiceKey);
      if (!existing || (recentItemSet.has(existing.id) && !recentItemSet.has(it.id))) choices.set(choiceKey, it);
    }
    return [...choices.entries()].map(([key, item]) => [
      key.startsWith("admin_upload:") ? "admin_upload" : key.slice(0, key.lastIndexOf(":")),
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

  function mixPenalty(mk) {
    if (!mk) return 0;
    const n = timelineMix.length;
    let count = 0;
    for (let i = Math.max(0, n - R.CATEGORY_WINDOW); i < n; i++) {
      if (timelineMix[i] === mk) count++;
    }
    let p = count * 8;
    if (n && timelineMix[n - 1] === mk) p += 100;
    if (count >= R.CATEGORY_WINDOW_MAX) p += 40;
    return p;
  }

  const unseen = [];
  const repeatable = [];
  const candidates = new Map();
  for (const g of byKey.values()) {
    const choices = nextItems(g);
    if (!choices.length) continue;
    candidates.set(g.key, choices);
    // High-ranked admin uploads are explicit editorial priorities. Do not
    // make them wait behind the business repeat gap just because another post
    // from the same business was already shown in this feed session.
    // Every admin upload is an explicit editorial candidate. Its rank, not
    // the business repeat gap, decides when it competes with ordinary posts.
    const hasAdminUpload = choices.some(([, item]) =>
      String(item.source || "").toLowerCase() === "admin_upload" &&
      !seenItemSet.has(item.id)
    );
    if (!seenSet.has(g.key) || hasAdminUpload) unseen.push(g);
    else repeatable.push(g);
  }

  const tierWeight = [0, 5, 10];
  const SHUFFLE_WEIGHT = 8;
  const RECENT_PENALTY_MAX = 160;
  function baseScore(g) {
    let s = tierWeight[Math.min(2, Math.max(0, g.tier | 0))] + jitter(seed, g.key) * SHUFFLE_WEIGHT;
    if (recentRank.has(g.key)) s += RECENT_PENALTY_MAX * ((recentRank.get(g.key) + 1) / recentLen);
    return s;
  }
  const base = new Map();
  for (const g of unseen) base.set(g.key, baseScore(g));
  for (const g of repeatable) base.set(g.key, baseScore(g));

  const IMAGE_WINDOW = 8;
  const imgOf = (it) => String(it.img || it.cardImg || it.imgUrl || (it.video && it.video.videoUrl) || "").trim().toLowerCase();
  const recentImgs = [];

  function pickBest(pool, filter, deferListingsGlobally = false) {
    let bestIdx = -1;
    let bestItem = null;
    let bestScore = Infinity;
    const frequency = new Map();
    for (const source of sourceWindow) frequency.set(source, (frequency.get(source) || 0) + 1);
    const lastSource = sourceWindow[sourceWindow.length - 1];
    // Select the currently most underrepresented kind among candidates that
    // are actually eligible in this pool. This is a rolling preference, not a
    // quota: missing kinds are skipped and the remaining targets are normalized.
    const availableInPool = new Set();
    let nonListingAvailable = false;
    for (const g of pool) {
      if (filter && !filter(g)) continue;
      for (const [, item] of candidates.get(g.key) || []) {
        if (seenItemSet.has(item.id)) continue;
        if (kindOf(item) === "listing") continue;
        nonListingAvailable = true;
      }
    }
    const deferListings = deferListingsGlobally || (pageListingCount >= listingCap && nonListingAvailable);
    for (const g of pool) {
      if (filter && !filter(g)) continue;
      for (const [, item] of candidates.get(g.key) || []) {
        if (seenItemSet.has(item.id)) continue;
        const kind = kindOf(item);
        if (deferListings && kind === "listing") continue;
        availableInPool.add(kind);
      }
    }
    const availablePoolTargetTotal = [...availableInPool].reduce((sum, kind) => sum + R.KIND_TARGETS[kind], 0);
    const kindNeedByType = Object.create(null);
    let bestKindNeed = -Infinity;
    for (const kind of ["photo", "video", "listing"]) {
      if (!availableInPool.has(kind)) continue;
      const activeTarget = R.KIND_TARGETS[kind] / Math.max(0.0001, availablePoolTargetTotal);
      const need = activeTarget * (kindWindow.length + 1) - kindCounts[kind];
      kindNeedByType[kind] = need;
      if (need > bestKindNeed) bestKindNeed = need;
    }
    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (filter && !filter(g)) continue;
      const bizScore = base.get(g.key) + mixPenalty(mixKeyOf(g));
      const entries = candidates.get(g.key);
      for (let j = 0; j < entries.length; j++) {
        const [src, item] = entries[j];
        if (seenItemSet.has(item.id)) continue;
        const isAdminUpload = String(item.source || "").toLowerCase() === "admin_upload";
        let imagePenalty = 0;
        // Editorial uploads must not be suppressed by thumbnail repetition.
        const iu = isAdminUpload ? "" : imgOf(item);
        if (iu) {
          const pos = recentImgs.lastIndexOf(iu);
          if (pos === recentImgs.length - 1) imagePenalty = 4000;
          else if (pos >= 0) imagePenalty = 60 + 20 * (recentImgs.length - pos);
        }
        const kind = kindOf(item);
        if (kind === "listing" && deferListings && !isAdminUpload) continue;
        // Admin uploads bypass ordinary distribution pressure entirely:
        // business/category repetition, source balancing, content mix,
        // thumbnail repetition, and earlier-session recency. Their Admin
        // Algorithm rank is the only ordering score applied to them.
        const adminRank = Math.max(1, Math.min(10, Number(item.adminRank) || 5));
        const sc = isAdminUpload
          ? (5 - adminRank) * 100 + jitter(seed, item.id) * 0.01
          : bizScore + j * 2 + (frequency.get(src) || 0) * 12 + imagePenalty +
            (src === lastSource ? 20 : 0) + (recentItemSet.has(item.id) ? 25 : 0) +
            Math.max(0, bestKindNeed - (kindNeedByType[kind] === undefined ? 0 : kindNeedByType[kind])) * 10;
        if (sc < bestScore) {
          bestScore = sc;
          bestIdx = i;
          bestItem = item;
        }
      }
    }
    return { index: bestIdx, item: bestItem };
  }

  const out = [];
  const stats = { items: 0, distinctBusinesses: 0, newBusinesses: 0, repeats: 0, byCategory: Object.create(null), byKind: Object.create(null), bySource: {} };
  const pageBiz = new Set();
  // Keep business cards occasional: allow roughly the configured share of a
  // page, then defer excess listings until all available photo/video content
  // has been used. A listing-only pool can still fill the feed as a fallback.
  const listingCap = Math.max(1, Math.ceil(pageSize * R.KIND_TARGETS.listing));
  let pageListingCount = 0;

  function emit(g, item, isRepeat) {
    out.push({ ...item, bizKey: g.key, c: item.c || g.category, repeat: isRepeat });
    const emittedImg = imgOf(item);
    if (emittedImg) { recentImgs.push(emittedImg); if (recentImgs.length > IMAGE_WINDOW) recentImgs.shift(); }
    seenItemSet.add(item.id);
    const emittedKind = kindOf(item);
    if (emittedKind === "listing") pageListingCount++;
    kindCounts[emittedKind]++;
    kindWindow.push(emittedKind);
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
    const kind = String(item.kind || "listing");
    stats.byKind[kind] = (stats.byKind[kind] || 0) + 1;
  }

  const repeatEligible = (g) => distinctSinceLast(g.key) >= effGap;

  while (out.length < pageSize) {
    const isRepeat = unseen.length === 0;
    let pool = isRepeat ? repeatable : unseen;
    let filter = isRepeat ? repeatEligible : null;
    // Listing eligibility is global, not limited to the currently preferred
    // unseen/repeat pool. Otherwise an unseen listing can jump ahead of photo
    // or video posts waiting in the repeatable pool.
    const hasNonListing = (candidatePool, candidateFilter) => candidatePool.some((candidate) =>
      (!candidateFilter || candidateFilter(candidate)) &&
      (candidates.get(candidate.key) || []).some(([, candidateItem]) =>
        !seenItemSet.has(candidateItem.id) && kindOf(candidateItem) !== "listing"
      )
    );
    const nonListingAvailable = hasNonListing(unseen, null) || hasNonListing(repeatable, repeatEligible);
    const previousWasListing = out.length > 0 && kindOf(out[out.length - 1]) === "listing";
    // Keep every business listing card behind all eligible photo and video
    // posts, including posts waiting in the repeatable-business pool.
    const deferListingsGlobally = nonListingAvailable;
    let picked = pickBest(pool, filter, deferListingsGlobally);
    if (picked.index < 0 && deferListingsGlobally) {
      const alternatePool = isRepeat ? unseen : repeatable;
      const alternateFilter = isRepeat ? null : repeatEligible;
      const alternate = pickBest(alternatePool, alternateFilter, true);
      if (alternate.index >= 0) {
        pool = alternatePool;
        picked = alternate;
      }
    }
    const { index, item } = picked;
    if (index < 0) break;
    const g = pool.splice(index, 1)[0];
    emit(g, item, isRepeat);
    const next = nextItems(g);
    if (next.length) {
      candidates.set(g.key, next);
      // Keep a business in the editorial-priority pool while it still has
      // unseen admin uploads, so multiple ranked uploads are not separated
      // by the ordinary business repeat gap.
      if (next.some(([, nextItem]) => String(nextItem.source || "").toLowerCase() === "admin_upload")) {
        unseen.push(g);
      } else {
        repeatable.push(g);
      }
    } else {
      candidates.delete(g.key);
    }
  }

  stats.distinctBusinesses = pageBiz.size;
  const hasMore = unseen.length > 0 || repeatable.some(repeatEligible);
  // Preserve ranked interleaving: business cards may appear between posts,
  // while pickBest defers consecutive listings whenever photo/video remains.
  return {
    items: out,
    stats,
    hasMore,
    unseenBusinessesLeft: unseen.length,
    totalBusinesses,
    repeatGap: effGap,
  };
}
