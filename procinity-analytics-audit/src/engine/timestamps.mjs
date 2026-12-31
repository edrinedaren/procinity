export const DAY_MS = 86400000;
export const SECONDS_UPPER_BOUND = 100000000000; // 1e11 (roughly year 5138 in sec, 1973 in ms)
export const MS_UPPER_BOUND = 4102444800000; // 2100-01-01T00:00:00.000Z

/**
 * Normalizes epoch timestamps consistently across SQL and JS:
 * - (0, 1e11) -> seconds converted to ms
 * - [1e11, 2100-01-01) -> milliseconds as integer
 * - null, 0, <=0, non-numeric, or >= 2100 -> null (explicitly counted as anomaly)
 */
export function normalizeTsMs(raw) {
  if (raw === null || raw === undefined) return { ms: null, kind: "null" };
  if (typeof raw !== "number" && typeof raw !== "bigint") {
    return { ms: null, kind: "invalid" };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return { ms: null, kind: "invalid" };
  }
  if (num < SECONDS_UPPER_BOUND) {
    return { ms: Math.trunc(num * 1000), kind: "seconds" };
  }
  if (num < MS_UPPER_BOUND) {
    return { ms: Math.trunc(num), kind: "ms" };
  }
  return { ms: null, kind: "invalid" };
}

export function isValidUtcDateString(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateStr;
}

export function utcDayWindow(dateStr) {
  if (!isValidUtcDateString(dateStr)) {
    throw new Error(`Invalid UTC date string "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const win_start_ms = Date.parse(`${dateStr}T00:00:00.000Z`);
  return {
    date: dateStr,
    win_start_ms,
    win_end_ms: win_start_ms + DAY_MS,
  };
}

export function previousCompletedUtcDate(nowMs = Date.now()) {
  const todayUtcStart = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate()
  );
  return new Date(todayUtcStart - DAY_MS).toISOString().slice(0, 10);
}

export function addUtcDays(dateStr, deltaDays) {
  const { win_start_ms } = utcDayWindow(dateStr);
  return new Date(win_start_ms + deltaDays * DAY_MS).toISOString().slice(0, 10);
}
