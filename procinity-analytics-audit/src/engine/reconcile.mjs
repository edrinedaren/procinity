function deepEqualPrimitive(a, b) {
  if (a === b) return true;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return false;
      if (!deepEqualPrimitive(a[ka[i]], b[kb[i]])) return false;
    }
    return true;
  }
  return false;
}

function compareDomains(sqlDom, jsDom) {
  if (!sqlDom?.available || !jsDom?.available) {
    return {
      available: false,
      parity: false,
      mismatches: [],
      blocked_by: sqlDom?.blocked_by || jsDom?.blocked_by || ["schema_unavailable"],
    };
  }
  const mismatches = [];
  for (const key of Object.keys(sqlDom)) {
    if (key === "available") continue;
    if (!deepEqualPrimitive(sqlDom[key], jsDom[key])) {
      mismatches.push({
        field: key,
        source_b_sql: sqlDom[key],
        source_c_js: jsDom[key],
      });
    }
  }
  return {
    available: true,
    parity: mismatches.length === 0,
    mismatches,
  };
}

export function reconcileAudit({
  schemaCheck,
  sourceB,
  sourceC,
  sourceA,
  mode = "daily",
  cutover_ms = null,
}) {
  const domainNames = [
    "accounts",
    "businesses",
    "registrations",
    "sessions",
    "activity",
    "visits",
    "anomalies",
    "counters",
  ];

  const parity = {};
  const metricStatuses = {};

  for (const name of domainNames) {
    parity[name] = compareDomains(sourceB.domains[name], sourceC.domains[name]);
  }

  const isRecovery = mode === "recovery_missed_day";
  const b = sourceB.domains;

  // Assign transparent per-metric verification statuses
  metricStatuses.registered_accounts = !parity.accounts.available
    ? "unavailable"
    : !parity.accounts.parity || b.accounts.created_at_invalid_or_null_count > 0
      ? "degraded"
      : isRecovery
        ? "estimated"
        : "verified";

  metricStatuses.registered_businesses = !parity.businesses.available
    ? "unavailable"
    : !parity.businesses.parity || b.businesses.orphaned_businesses > 0
      ? "degraded"
      : isRecovery
        ? "estimated"
        : "verified";

  metricStatuses.registrations = !parity.registrations.available
    ? "unavailable"
    : !parity.registrations.parity ||
        b.registrations.post_tracking_missing_reg_event > 0 ||
        b.registrations.orphaned_reg_events > 0 ||
        b.registrations.window_users_total !== b.registrations.window_reg_events_total ||
        cutover_ms === null
      ? "degraded"
      : "verified";

  metricStatuses.auth_sessions = !parity.sessions.available
    ? "unavailable"
    : !parity.sessions.parity ||
        b.sessions.null_or_invalid_expires_at > 0 ||
        b.sessions.valid_unexpired_orphaned_sessions > 0
      ? "degraded"
      : isRecovery
        ? "estimated"
        : "verified";

  metricStatuses.confirmed_pv_activity = !parity.activity.available
    ? "unavailable"
    : !parity.activity.parity || b.anomalies?.pv_events_invalid_ts > 0
      ? "degraded"
      : "verified";

  // Heartbeat-only activity in exact UTC windows cannot be confirmed without an event-level heartbeat ledger
  metricStatuses.heartbeat_confirmed_activity_in_utc_window = "unavailable";

  // Usage sessions in window are overlap/last-seen estimates, and pre-fix point-in-time admin flags are estimated
  metricStatuses.session_usage_overlap = !parity.activity.available
    ? "unavailable"
    : !parity.activity.parity
      ? "degraded"
      : "estimated";

  const pvDrift = b.activity?.drift?.site_page_view_events;
  metricStatuses.admin_role_drift = !parity.activity.available
    ? "unavailable"
    : !parity.activity.parity
      ? "degraded"
      : pvDrift && (pvDrift.event_non_admin_user_now_admin > 0 || pvDrift.event_admin_user_now_non_admin > 0)
        ? "degraded"
        : "estimated";

  // Source A (Dashboard) comparison if available
  const sourceAComparison = {
    status: sourceA?.status || "unavailable",
    reason: sourceA?.reason || "No dashboard snapshot supplied",
    generated_at: sourceA?.data?.generated_at || null,
    discrepancies: [],
  };

  if (sourceA?.status === "available" && sourceA.data) {
    const da = sourceA.data;
    const diffs = [];

    if (b.accounts?.available) {
      const dashTotalUsers = Number(da.totals?.total_users ?? 0);
      if (dashTotalUsers !== b.accounts.total_accounts) {
        diffs.push({
          metric: "totals.total_users",
          dashboard_value: dashTotalUsers,
          verified_value: b.accounts.total_accounts,
          delta: dashTotalUsers - b.accounts.total_accounts,
          severity: "mismatch",
          note: "Dashboard total_users disagrees with direct SQL users row count (check time skew between generated_at and audit).",
        });
      }
      if (b.accounts.admin_accounts > 0 && dashTotalUsers === b.accounts.total_accounts) {
        diffs.push({
          metric: "totals.total_users_includes_admins",
          dashboard_value: dashTotalUsers,
          verified_non_admin_value: b.accounts.non_admin_accounts,
          delta: b.accounts.admin_accounts,
          severity: "definition_mismatch",
          note: "Dashboard total_users and registered_* totals include admin accounts rather than separating non-admin vs admin.",
        });
      }
    }

    if (b.businesses?.available) {
      const dashBiz = Number(da.totals?.businesses_count ?? 0);
      if (dashBiz !== b.businesses.linked_businesses) {
        diffs.push({
          metric: "totals.businesses_count",
          dashboard_value: dashBiz,
          verified_total_businesses: b.businesses.total_businesses,
          verified_linked_businesses: b.businesses.linked_businesses,
          orphaned_businesses: b.businesses.orphaned_businesses,
          delta: dashBiz - b.businesses.linked_businesses,
          severity: dashBiz === b.businesses.total_businesses ? "definition_mismatch" : "mismatch",
          note: "Dashboard counts all rows in businesses without excluding orphaned rows lacking a matching users.id.",
        });
      }
    }

    if (b.sessions?.available && da.visitor_stats && da.visitor_stats.active_sessions !== undefined) {
      const dashActiveSess = Number(da.visitor_stats.active_sessions);
      if (dashActiveSess !== b.sessions.valid_auth_sessions) {
        diffs.push({
          metric: "visitor_stats.active_sessions",
          dashboard_value: dashActiveSess,
          verified_valid_auth_sessions: b.sessions.valid_auth_sessions,
          delta: dashActiveSess - b.sessions.valid_auth_sessions,
          severity: "definition_mismatch",
          note: "Dashboard label 'Active sessions' counts 30-minute non-admin site_visits rather than valid unexpired auth rows in sessions.",
        });
      }
    }

    if (da.conversion && da.conversion.rate_percent === 100 && Number(da.conversion.registrations) > Number(da.conversion.visitors)) {
      diffs.push({
        metric: "conversion.rate_percent",
        dashboard_value: da.conversion.rate_percent,
        severity: "definition_mismatch",
        note: "Dashboard conversion.rate_percent artificially caps rate at 100%.",
      });
    }

    if (b.visits?.available && da.visitor_stats && Number(da.visitor_days ?? 0) === 0) {
      const dashUniqueVisitors = Number(da.visitor_stats.unique_visitors ?? 0);
      if (dashUniqueVisitors !== b.visits.all_time_non_admin_unique_visitors) {
        diffs.push({
          metric: "visitor_stats.unique_visitors",
          dashboard_value: dashUniqueVisitors,
          verified_value: b.visits.all_time_non_admin_unique_visitors,
          delta: dashUniqueVisitors - b.visits.all_time_non_admin_unique_visitors,
          severity: "mismatch",
          note: "All-time non-admin unique_visitors in dashboard disagrees with direct SQL site_visits non-admin distinct visitor_id.",
        });
      }
      const dashAdminVisits = Number(da.visitor_stats.admin_excluded_visits ?? 0);
      if (dashAdminVisits !== b.visits.all_time_admin_excluded_visits) {
        diffs.push({
          metric: "visitor_stats.admin_excluded_visits",
          dashboard_value: dashAdminVisits,
          verified_value: b.visits.all_time_admin_excluded_visits,
          delta: dashAdminVisits - b.visits.all_time_admin_excluded_visits,
          severity: "mismatch",
          note: "Dashboard admin_excluded_visits disagrees with direct SQL admin-excluded site_visits count.",
        });
      }
      const dashAdminVisitors = Number(da.visitor_stats.admin_excluded_visitors ?? 0);
      if (dashAdminVisitors !== b.visits.all_time_admin_excluded_visitors) {
        diffs.push({
          metric: "visitor_stats.admin_excluded_visitors",
          dashboard_value: dashAdminVisitors,
          verified_value: b.visits.all_time_admin_excluded_visitors,
          delta: dashAdminVisitors - b.visits.all_time_admin_excluded_visitors,
          severity: "mismatch",
          note: "Dashboard admin_excluded_visitors disagrees with direct SQL admin-excluded distinct visitor_ids.",
        });
      }
      if (b.anomalies?.available) {
        const dashPv = Number(da.visitor_stats.page_views ?? 0);
        if (dashPv !== b.anomalies.total_pv_events) {
          diffs.push({
            metric: "visitor_stats.page_views",
            dashboard_value: dashPv,
            verified_pv_event_rows: b.anomalies.total_pv_events,
            delta: dashPv - b.anomalies.total_pv_events,
            severity: "definition_mismatch",
            note: "Dashboard sums site_visits.page_views + admin filter rather than discrete site_page_view_events rows (visits without event_id diverge).",
          });
        }
      }
    }

    if (da.diagnostics && da.diagnostics.bot_filtered_requests !== undefined) {
      diffs.push({
        metric: "diagnostics.bot_filtered_requests",
        dashboard_value: Number(da.diagnostics.bot_filtered_requests),
        severity: "incomplete_source",
        note: "POST /api/app/activity drops automated requests without incrementing analytics_counters, so bot_filtered_requests omits heartbeat bots.",
      });
    }

    sourceAComparison.discrepancies = diffs;
    sourceAComparison.mismatch_count = diffs.length;
  }

  return {
    parity,
    all_available_domains_match_between_sql_and_js: Object.values(parity).every((p) => !p.available || p.parity),
    metric_statuses: metricStatuses,
    source_a_comparison: sourceAComparison,
  };
}
