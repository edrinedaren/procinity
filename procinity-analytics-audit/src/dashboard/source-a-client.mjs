import fs from "node:fs";

/**
 * Loads an optional admin-exported JSON snapshot of GET /api/admin/analytics.
 * Never automates admin password/cookie login in CI and never requires Worker edits.
 */
export function loadSourceASnapshot({ filePath = null, rawPayload = null } = {}) {
  let payload = rawPayload;
  if (!payload && filePath) {
    try {
      const rawText = fs.readFileSync(filePath, "utf8");
      payload = JSON.parse(rawText);
    } catch (err) {
      return {
        status: "unavailable",
        reason: `Failed to read/parse Source A export (${filePath}): ${err.message}`,
        data: null,
      };
    }
  }

  if (!payload || typeof payload !== "object") {
    return {
      status: "unavailable",
      reason: "No admin dashboard export (--source-a-file) provided for this run.",
      data: null,
    };
  }

  if (!payload.totals || typeof payload.totals !== "object") {
    return {
      status: "unavailable",
      reason: "Source A payload missing expected 'totals' object from GET /api/admin/analytics.",
      data: null,
    };
  }

  return {
    status: "available",
    reason: filePath ? `Loaded exported dashboard JSON from ${filePath}` : "Loaded supplied dashboard JSON object",
    data: {
      generated_at: Number(payload.generated_at || 0) || null,
      timezone: payload.timezone || "UTC",
      registration_days: Number(payload.registration_days ?? 0),
      visitor_days: Number(payload.visitor_days ?? 0),
      daily_usage_days: Number(payload.daily_usage_days ?? 7),
      totals: payload.totals,
      visitor_stats: payload.visitor_stats || null,
      conversion: payload.conversion || null,
      activity: payload.activity || null,
      daily_usage: payload.daily_usage || null,
      diagnostics: payload.diagnostics || null,
      metric_errors: payload.metric_errors || {},
    },
  };
}
