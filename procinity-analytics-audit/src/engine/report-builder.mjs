import crypto from "node:crypto";
import { addUtcDays, utcDayWindow } from "./timestamps.mjs";
import { sealSnapshotEnvelope } from "./canonical-json.mjs";

const ALLOWED_MODES = new Set(["baseline", "daily", "recovery_missed_day", "rerun_correction"]);

export function buildSnapshotReport({
  environment,
  databaseId,
  auditDate,
  nowMs = Date.now(),
  mode = "daily",
  runId = crypto.randomUUID(),
  cutoverMs = null,
  schemaCheck,
  sourceB,
  sourceC,
  sourceA,
  reconciliation,
  chainContext = {},
}) {
  if (!["production_d1", "local_dev"].includes(environment)) {
    throw new Error(`Invalid audit environment "${environment}".`);
  }
  if (!ALLOWED_MODES.has(mode)) {
    throw new Error(`Invalid run mode "${mode}".`);
  }

  const window = utcDayWindow(auditDate);
  const expectedLogicalPrevDate = addUtcDays(auditDate, -1);

  const prevPhysicalSha = chainContext.prev_snapshot_sha256 || null;
  const prevPhysicalKey = chainContext.prev_snapshot_key || null;
  const logicalPrevDateSha = chainContext.logical_prev_date_sha256 || null;
  const gapDates = Array.isArray(chainContext.gap_dates) ? [...chainContext.gap_dates].sort() : [];
  const supersedesSha = mode === "rerun_correction" ? chainContext.supersedes_snapshot_sha256 || null : null;

  const core = {
    report_version: "1.0.0",
    environment,
    database_id: databaseId,
    run_id: runId,
    run_type: mode,
    audit_date: auditDate,
    generated_at_ms: nowMs,
    generated_at_utc: new Date(nowMs).toISOString(),
    utc_window: window,
    cutover: {
      migration_0026_cutover_ms: cutoverMs,
      status: cutoverMs === null ? "UNKNOWN" : "CONFIRMED",
    },
    schema_check: schemaCheck,
    metric_statuses: reconciliation.metric_statuses,
    parity: reconciliation.parity,
    all_available_domains_match_between_sql_and_js: reconciliation.all_available_domains_match_between_sql_and_js,
    source_b_direct_sql: sourceB,
    source_c_js_recalculation: sourceC,
    source_a_dashboard_comparison: reconciliation.source_a_comparison,
    unestablishable_from_current_schema: [
      "heartbeat_confirmed_activity_in_utc_window (site_usage_sessions/daily update in place without per-event timestamp log)",
      "historical_deleted_accounts_prior_to_remediation (no account_deletions ledger exists in Procinity yet)",
      "heartbeat_endpoint_bot_filtered_requests (app/activity currently drops bots without incrementing analytics_counters)",
      ...(cutoverMs === null ? ["exact_0026_registration_events_live_cutover_timestamp"] : []),
    ],
    integrity: {
      canonicalization: "sorted-keys-utf8-v1",
      prev_snapshot_sha256: prevPhysicalSha,
      prev_snapshot_key: prevPhysicalKey,
      expected_logical_prev_date: expectedLogicalPrevDate,
      logical_prev_date_sha256: logicalPrevDateSha,
      gap_dates: gapDates,
      gap_reason: gapDates.length > 0 ? "Missing daily snapshot(s) prior to this run; physical chain linked to latest existing snapshot." : null,
      supersedes_snapshot_sha256: supersedesSha,
    },
  };

  const sealed = sealSnapshotEnvelope(core);
  const objectKey = `${environment}/daily/${auditDate.slice(0, 4)}/${auditDate.slice(5, 7)}/${auditDate.slice(8, 10)}/${mode}_${runId}.json`;

  return {
    ...sealed,
    objectKey,
    markdownSummary: renderMarkdownSummary(sealed.envelope, objectKey),
  };
}

export function renderMarkdownSummary(report, objectKey = "") {
  const b = report.source_b_direct_sql?.domains || {};
  const lines = [
    `# Procinity Independent Analytics Audit (${report.audit_date})`,
    `- **Environment**: \`${report.environment}\` (\`${report.database_id}\`)`,
    `- **Run Type**: \`${report.run_type}\` | **Run ID**: \`${report.run_id}\``,
    `- **UTC Window**: \`[${report.utc_window.win_start_ms}, ${report.utc_window.win_end_ms})\``,
    `- **Schema Check**: ${report.schema_check?.ok ? "PASS" : "DRIFT DETECTED"} (\`sha256:${report.schema_check?.schema_sha256?.slice(0, 12)}\`)`,
    `- **SQL vs JS Parity**: ${report.all_available_domains_match_between_sql_and_js ? "EXACT MATCH" : "MISMATCH DETECTED"}`,
    `- **Snapshot SHA-256**: \`${report.integrity.report_sha256}\``,
    objectKey ? `- **Target Key**: \`${objectKey}\`` : null,
    "",
    "## Metric Summary (Verified Read-Only SQL & JS)",
    b.accounts?.available
      ? `- **Accounts**: total=${b.accounts.total_accounts}, non_admin=${b.accounts.non_admin_accounts}, admin=${b.accounts.admin_accounts}, invalid_ts=${b.accounts.created_at_invalid_or_null_count}`
      : "- **Accounts**: unavailable",
    b.businesses?.available
      ? `- **Businesses**: total=${b.businesses.total_businesses}, linked=${b.businesses.linked_businesses}, orphaned=${b.businesses.orphaned_businesses}`
      : "- **Businesses**: unavailable",
    b.registrations?.available
      ? `- **Registrations (Window)**: users=${b.registrations.window_users_total} (non_admin=${b.registrations.window_users_non_admin}), reg_events=${b.registrations.window_reg_events_total}, missing_cutover_unknown=${b.registrations.missing_reg_event_cutover_unknown}, orphaned=${b.registrations.orphaned_reg_events}`
      : "- **Registrations**: unavailable",
    b.sessions?.available
      ? `- **Auth Sessions**: total=${b.sessions.total_sessions}, valid=${b.sessions.valid_auth_sessions}, expired=${b.sessions.expired_auth_sessions}, sec_fmt=${b.sessions.seconds_format_expires_at}, null_or_invalid=${b.sessions.null_or_invalid_expires_at}, unexpired_orphans=${b.sessions.valid_unexpired_orphaned_sessions}`
      : "- **Auth Sessions**: unavailable",
    b.activity?.available
      ? `- **Confirmed PV Activity (Window)**: auth_non_admin=${b.activity.confirmed_active_auth_non_admin}, anon_visitors=${b.activity.confirmed_active_anon_visitors}, admins(event=${b.activity.admin_accounts_by_event_flag}, current=${b.activity.admin_accounts_by_current_role}); **Usage Overlap**: last_seen=${b.activity.sessions_last_seen_in_window}, unconfirmed_overlap=${b.activity.overlapping_sessions_without_confirmed_pv_event}`
      : "- **Activity**: unavailable",
    b.visits?.available
      ? `- **Visitors & Admin Exclusion**: site_visitors=${b.visits.total_site_visitors} (admin_seen=${b.visits.admin_seen_site_visitors}), all_time_non_admin_visits=${b.visits.all_time_non_admin_visits} (unique=${b.visits.all_time_non_admin_unique_visitors}), admin_excluded_visits=${b.visits.all_time_admin_excluded_visits} (unique=${b.visits.all_time_admin_excluded_visitors}), window_non_admin_visits=${b.visits.window_non_admin_visits}`
      : "- **Visitors & Admin Exclusion**: unavailable",
    b.activity?.available && b.activity.drift?.site_page_view_events
      ? `- **Admin Role Drift (PV Events)**: non_admin->admin=${b.activity.drift.site_page_view_events.event_non_admin_user_now_admin}, admin->non_admin=${b.activity.drift.site_page_view_events.event_admin_user_now_non_admin}, deleted_user=${b.activity.drift.site_page_view_events.deleted_or_missing_user}`
      : null,
    b.anomalies?.available
      ? `- **Data-Quality Anomalies**: dup_emails=${b.anomalies.duplicate_email_groups}, visits_gt_pv_rows=${b.anomalies.visits_exceeding_pv_event_rows}, visitor_count_mismatch=${b.anomalies.visitors_visit_count_mismatch}, pv_invalid_ts=${b.anomalies.pv_events_invalid_ts}`
      : "- **Data-Quality Anomalies**: unavailable",
    "",
    `## Source A (Dashboard API Comparison): \`${report.source_a_dashboard_comparison?.status}\``,
    report.source_a_dashboard_comparison?.discrepancies?.length
      ? report.source_a_dashboard_comparison.discrepancies
          .map((d) => `- \`${d.metric}\`: dashboard=${d.dashboard_value}, note="${d.note}"`)
          .join("\n")
      : `- ${report.source_a_dashboard_comparison?.reason || "No discrepancies recorded."}`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}
