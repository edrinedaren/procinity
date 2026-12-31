export function normMsExpr(col) {
  return `CASE
    WHEN typeof(${col}) IN ('integer','real') AND ${col} > 0 AND ${col} < 100000000000
      THEN CAST(${col} * 1000 AS INTEGER)
    WHEN typeof(${col}) IN ('integer','real') AND ${col} >= 100000000000 AND ${col} < 4102444800000
      THEN CAST(${col} AS INTEGER)
    ELSE NULL
  END`;
}

export function buildSqlQueries() {
  const normUserCreated = normMsExpr("u.created_at");
  const normUsersCreated = normMsExpr("created_at");
  const normRegCreated = normMsExpr("created_at");
  const normExpires = normMsExpr("s.expires_at");
  const normPvCreated = normMsExpr("pv.created_at");
  const normUsageLast = normMsExpr("us.last_seen_at");
  const normUsageFirst = normMsExpr("us.first_seen_at");
  const normVisitLast = normMsExpr("sv.last_seen_at");

  return {
    Q_SCHEMA_OBJECTS: `
      SELECT name, type, sql
      FROM sqlite_master
      WHERE type IN ('table', 'index')
      ORDER BY type ASC, name ASC
    `,

    // Q1: Registered accounts (total, admin, non-admin, created_at health)
    Q1_ACCOUNTS: `
      SELECT
        COUNT(*) AS total_accounts,
        SUM(CASE WHEN COALESCE(is_admin, 0) = 1 THEN 1 ELSE 0 END) AS admin_accounts,
        SUM(CASE WHEN COALESCE(is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS non_admin_accounts,
        SUM(CASE WHEN COALESCE(is_premium, 0) = 1 THEN 1 ELSE 0 END) AS premium_flag_accounts,
        SUM(CASE WHEN typeof(created_at) IN ('integer','real') AND created_at > 0 AND created_at < 100000000000 THEN 1 ELSE 0 END) AS created_at_seconds_count,
        SUM(CASE WHEN ${normUsersCreated} IS NULL THEN 1 ELSE 0 END) AS created_at_invalid_or_null_count
      FROM users
    `,

    // Q2: Registered businesses (linked vs orphaned + owner role)
    Q2_BUSINESSES: `
      SELECT
        COUNT(*) AS total_businesses,
        SUM(CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END) AS linked_businesses,
        SUM(CASE WHEN u.id IS NULL THEN 1 ELSE 0 END) AS orphaned_businesses,
        SUM(CASE WHEN u.id IS NOT NULL AND COALESCE(u.is_admin, 0) = 1 THEN 1 ELSE 0 END) AS admin_owned_businesses,
        SUM(CASE WHEN u.id IS NOT NULL AND COALESCE(u.is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS non_admin_owned_businesses
      FROM businesses b
      LEFT JOIN users u ON u.id = b.user_id
    `,

    // Q3: Registration events consistency (params: [cutover_ms, cutover_ms, cutover_ms])
    Q3_REGISTRATION_CONSISTENCY: `
      SELECT
        (SELECT COUNT(*) FROM registration_events) AS total_reg_events,
        SUM(CASE WHEN re.user_id IS NULL AND ? IS NOT NULL AND norm_u.norm_ts IS NOT NULL AND norm_u.norm_ts < ? THEN 1 ELSE 0 END) AS pre_tracking_missing_reg_event,
        SUM(CASE WHEN re.user_id IS NULL AND ? IS NOT NULL AND (norm_u.norm_ts IS NULL OR norm_u.norm_ts >= ?) THEN 1 ELSE 0 END) AS post_tracking_missing_reg_event,
        SUM(CASE WHEN re.user_id IS NULL AND ? IS NULL THEN 1 ELSE 0 END) AS missing_reg_event_cutover_unknown,
        (SELECT COUNT(*) FROM registration_events r LEFT JOIN users u2 ON u2.id = r.user_id WHERE u2.id IS NULL) AS orphaned_reg_events
      FROM (
        SELECT id, ${normMsExpr("created_at")} AS norm_ts
        FROM users
      ) norm_u
      LEFT JOIN registration_events re ON re.user_id = norm_u.id
    `,

    // Q4A: Windowed registrations from users.created_at (params: [win_start_ms, win_end_ms])
    Q4_WINDOW_USERS: `
      SELECT
        COUNT(*) AS users_registered_total,
        SUM(CASE WHEN COALESCE(is_admin, 0) = 1 THEN 1 ELSE 0 END) AS users_registered_admin,
        SUM(CASE WHEN COALESCE(is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS users_registered_non_admin
      FROM users
      WHERE ${normUsersCreated} >= ? AND ${normUsersCreated} < ?
    `,

    // Q4B: Windowed registrations from registration_events (params: [win_start_ms, win_end_ms])
    Q4_WINDOW_REG_EVENTS: `
      SELECT
        COUNT(*) AS reg_events_total,
        SUM(CASE WHEN u.id IS NOT NULL AND COALESCE(u.is_admin, 0) = 1 THEN 1 ELSE 0 END) AS reg_events_admin,
        SUM(CASE WHEN u.id IS NOT NULL AND COALESCE(u.is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS reg_events_non_admin,
        SUM(CASE WHEN u.id IS NULL THEN 1 ELSE 0 END) AS reg_events_orphaned_in_window
      FROM registration_events re
      LEFT JOIN users u ON u.id = re.user_id
      WHERE ${normMsExpr("re.created_at")} >= ? AND ${normMsExpr("re.created_at")} < ?
    `,

    // Q5: Authentication sessions normalized against now_ms (params: [now_ms, now_ms, now_ms])
    Q5_SESSIONS: `
      WITH s_norm AS (
        SELECT
          s.id,
          s.user_id,
          s.expires_at AS raw_expires_at,
          ${normExpires} AS norm_expires_ms
        FROM sessions s
      )
      SELECT
        COUNT(*) AS total_sessions,
        SUM(CASE WHEN norm_expires_ms IS NOT NULL AND norm_expires_ms > ? AND u.id IS NOT NULL THEN 1 ELSE 0 END) AS valid_auth_sessions,
        SUM(CASE WHEN norm_expires_ms IS NOT NULL AND norm_expires_ms <= ? THEN 1 ELSE 0 END) AS expired_auth_sessions,
        SUM(CASE WHEN typeof(raw_expires_at) IN ('integer','real') AND raw_expires_at > 0 AND raw_expires_at < 100000000000 THEN 1 ELSE 0 END) AS seconds_format_expires_at,
        SUM(CASE WHEN norm_expires_ms IS NULL THEN 1 ELSE 0 END) AS null_or_invalid_expires_at,
        SUM(CASE WHEN norm_expires_ms IS NOT NULL AND norm_expires_ms > ? AND u.id IS NULL THEN 1 ELSE 0 END) AS valid_unexpired_orphaned_sessions
      FROM s_norm
      LEFT JOIN users u ON u.id = s_norm.user_id
    `,

    // Q6.1: Distinct authenticated non-admin accounts with confirmed PV event in UTC window [start, end)
    Q6_1_ACTIVE_AUTH_NON_ADMIN: `
      SELECT COUNT(DISTINCT pv.user_id) AS confirmed_active_auth_non_admin
      FROM site_page_view_events pv
      LEFT JOIN users u ON u.id = pv.user_id
      WHERE COALESCE(pv.user_id, '') <> ''
        AND COALESCE(pv.is_admin, 0) = 0
        AND COALESCE(u.is_admin, 0) = 0
        AND ${normPvCreated} >= ?
        AND ${normPvCreated} < ?
    `,

    // Q6.2: Distinct anonymous visitor_ids with confirmed PV event in UTC window [start, end)
    Q6_2_ACTIVE_ANON_VISITORS: `
      SELECT COUNT(DISTINCT pv.visitor_id) AS confirmed_active_anon_visitors
      FROM site_page_view_events pv
      WHERE COALESCE(pv.visitor_id, '') <> ''
        AND COALESCE(pv.user_id, '') = ''
        AND COALESCE(pv.is_admin, 0) = 0
        AND ${normPvCreated} >= ?
        AND ${normPvCreated} < ?
    `,

    // Q6.3: Admin accounts with confirmed PV events in window (event flag vs current role)
    Q6_3_ACTIVE_ADMINS: `
      SELECT
        COUNT(DISTINCT CASE WHEN COALESCE(pv.is_admin, 0) = 1 AND COALESCE(pv.user_id, '') <> '' THEN pv.user_id END) AS admin_accounts_by_event_flag,
        COUNT(DISTINCT CASE WHEN COALESCE(u.is_admin, 0) = 1 AND COALESCE(pv.user_id, '') <> '' THEN pv.user_id END) AS admin_accounts_by_current_role
      FROM site_page_view_events pv
      LEFT JOIN users u ON u.id = pv.user_id
      WHERE ${normPvCreated} >= ?
        AND ${normPvCreated} < ?
    `,

    // Q6.4: Usage sessions whose last_seen_at falls in window (unconfirmed discrete events)
    Q6_4_SESSIONS_LAST_SEEN: `
      SELECT COUNT(DISTINCT us.session_id) AS sessions_last_seen_in_window
      FROM site_usage_sessions us
      WHERE ${normUsageLast} >= ?
        AND ${normUsageLast} < ?
    `,

    // Q6.5: Sessions overlapping window WITHOUT confirmed PV event in window (params: [win_end, win_start, win_start, win_end])
    Q6_5_SESSIONS_OVERLAP_UNCONFIRMED: `
      SELECT COUNT(DISTINCT us.session_id) AS overlapping_sessions_without_confirmed_pv_event
      FROM site_usage_sessions us
      WHERE ${normUsageFirst} < ?
        AND ${normUsageLast} >= ?
        AND NOT EXISTS (
          SELECT 1
          FROM site_page_view_events pv
          WHERE pv.visitor_id = us.visitor_id
            AND ${normPvCreated} >= ?
            AND ${normPvCreated} < ?
        )
    `,

    // Q7: Bidirectional admin-role drift across site_page_view_events, site_visits, site_usage_sessions
    Q7_DRIFT_PV: `
      SELECT
        COUNT(*) AS total_rows,
        SUM(CASE WHEN COALESCE(pv.is_admin, 0) = 0 AND COALESCE(u.is_admin, 0) = 1 THEN 1 ELSE 0 END) AS event_non_admin_user_now_admin,
        SUM(CASE WHEN COALESCE(pv.is_admin, 0) = 1 AND u.id IS NOT NULL AND COALESCE(u.is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS event_admin_user_now_non_admin,
        SUM(CASE WHEN COALESCE(pv.user_id, '') <> '' AND u.id IS NULL THEN 1 ELSE 0 END) AS deleted_or_missing_user
      FROM site_page_view_events pv
      LEFT JOIN users u ON u.id = pv.user_id
    `,

    Q7_DRIFT_VISITS: `
      SELECT
        COUNT(*) AS total_rows,
        SUM(CASE WHEN COALESCE(sv.is_admin, 0) = 0 AND COALESCE(u.is_admin, 0) = 1 THEN 1 ELSE 0 END) AS event_non_admin_user_now_admin,
        SUM(CASE WHEN COALESCE(sv.is_admin, 0) = 1 AND u.id IS NOT NULL AND COALESCE(u.is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS event_admin_user_now_non_admin,
        SUM(CASE WHEN COALESCE(sv.user_id, '') <> '' AND u.id IS NULL THEN 1 ELSE 0 END) AS deleted_or_missing_user
      FROM site_visits sv
      LEFT JOIN users u ON u.id = sv.user_id
    `,

    Q7_DRIFT_USAGE_SESSIONS: `
      SELECT
        COUNT(*) AS total_rows,
        SUM(CASE WHEN COALESCE(us.is_admin, 0) = 0 AND COALESCE(u.is_admin, 0) = 1 THEN 1 ELSE 0 END) AS event_non_admin_user_now_admin,
        SUM(CASE WHEN COALESCE(us.is_admin, 0) = 1 AND u.id IS NOT NULL AND COALESCE(u.is_admin, 0) <> 1 THEN 1 ELSE 0 END) AS event_admin_user_now_non_admin,
        SUM(CASE WHEN COALESCE(us.user_id, '') <> '' AND u.id IS NULL THEN 1 ELSE 0 END) AS deleted_or_missing_user
      FROM site_usage_sessions us
      LEFT JOIN users u ON u.id = us.user_id
    `,

    // Q_ANOMALIES: Timestamp integrity, missing PV event rows, visit_count mismatches, duplicate emails
    Q_ANOMALIES_TIMESTAMPS: `
      SELECT
        (SELECT SUM(CASE WHEN ${normMsExpr("created_at")} IS NULL THEN 1 ELSE 0 END) FROM registration_events) AS reg_events_invalid_ts,
        (SELECT SUM(CASE WHEN typeof(created_at) IN ('integer','real') AND created_at > 0 AND created_at < 100000000000 THEN 1 ELSE 0 END) FROM registration_events) AS reg_events_seconds_ts,
        (SELECT SUM(CASE WHEN ${normMsExpr("created_at")} IS NULL THEN 1 ELSE 0 END) FROM site_page_view_events) AS pv_events_invalid_ts,
        (SELECT SUM(CASE WHEN ${normMsExpr("first_seen_at")} IS NULL OR ${normMsExpr("last_seen_at")} IS NULL THEN 1 ELSE 0 END) FROM site_visits) AS visits_invalid_ts,
        (SELECT SUM(CASE WHEN ${normMsExpr("first_seen_at")} IS NULL OR ${normMsExpr("last_seen_at")} IS NULL THEN 1 ELSE 0 END) FROM site_usage_sessions) AS usage_sessions_invalid_ts,
        (SELECT SUM(CASE WHEN ${normMsExpr("first_seen_at")} IS NULL OR ${normMsExpr("last_seen_at")} IS NULL THEN 1 ELSE 0 END) FROM site_visitors) AS visitors_invalid_ts
    `,

    Q_ANOMALIES_INTEGRITY: `
      SELECT
        (SELECT COUNT(*) FROM (SELECT lower(trim(email)) AS norm_email FROM users GROUP BY lower(trim(email)) HAVING COUNT(*) > 1)) AS duplicate_email_groups,
        (SELECT COUNT(*) FROM site_visits sv WHERE COALESCE(sv.page_views, 1) > (SELECT COUNT(*) FROM site_page_view_events pv WHERE pv.visit_id = sv.visit_id)) AS visits_exceeding_pv_event_rows,
        (SELECT COUNT(*) FROM site_visitors v WHERE v.visit_count <> (SELECT COUNT(*) FROM site_visits sv WHERE sv.visitor_id = v.visitor_id)) AS visitors_visit_count_mismatch,
        (SELECT COUNT(*) FROM site_page_view_events) AS total_pv_events,
        (SELECT COALESCE(SUM(COALESCE(page_views, 1)), 0) FROM site_visits) AS total_visit_page_view_counter
    `,

    // Additional raw verification helpers (for optional payments/counters comparison)
    Q_COUNTERS: `
      SELECT day, metric, count
      FROM analytics_counters
      ORDER BY day DESC, metric ASC
    `,

    // Dashboard-equivalent raw visit rollup in UTC window [win_start, win_end)
    Q_VISITS_WINDOW: `
      SELECT
        COUNT(*) AS non_admin_visits,
        COUNT(DISTINCT sv.visitor_id) AS non_admin_unique_visitors,
        COALESCE(SUM(COALESCE(sv.page_views, 1)), 0) AS non_admin_visit_page_views
      FROM site_visits sv
      LEFT JOIN users u ON u.id = sv.user_id
      WHERE COALESCE(sv.is_admin, 0) = 0
        AND (COALESCE(sv.user_id, '') = '' OR COALESCE(u.is_admin, 0) = 0)
        AND ${normVisitLast} >= ?
        AND ${normVisitLast} < ?
    `,

    // All-time visitors and admin-exclusion counts across site_visitors and site_visits
    Q_VISITORS_ALL_TIME: `
      SELECT
        (SELECT COUNT(*) FROM site_visitors) AS total_site_visitors,
        (SELECT SUM(CASE WHEN COALESCE(is_admin_seen, 0) = 1 THEN 1 ELSE 0 END) FROM site_visitors) AS admin_seen_site_visitors,
        (SELECT COUNT(*) FROM site_visits) AS total_site_visits,
        SUM(CASE WHEN COALESCE(sv.is_admin, 0) = 0 AND (COALESCE(sv.user_id, '') = '' OR COALESCE(u.is_admin, 0) = 0) THEN 1 ELSE 0 END) AS all_time_non_admin_visits,
        COUNT(DISTINCT CASE WHEN COALESCE(sv.is_admin, 0) = 0 AND (COALESCE(sv.user_id, '') = '' OR COALESCE(u.is_admin, 0) = 0) THEN sv.visitor_id END) AS all_time_non_admin_unique_visitors,
        COALESCE(SUM(CASE WHEN COALESCE(sv.is_admin, 0) = 0 AND (COALESCE(sv.user_id, '') = '' OR COALESCE(u.is_admin, 0) = 0) THEN COALESCE(sv.page_views, 1) ELSE 0 END), 0) AS all_time_non_admin_visit_page_views,
        SUM(CASE WHEN COALESCE(sv.is_admin, 0) = 1 OR (COALESCE(sv.user_id, '') <> '' AND COALESCE(u.is_admin, 0) = 1) THEN 1 ELSE 0 END) AS all_time_admin_excluded_visits,
        COUNT(DISTINCT CASE WHEN COALESCE(sv.is_admin, 0) = 1 OR (COALESCE(sv.user_id, '') <> '' AND COALESCE(u.is_admin, 0) = 1) THEN sv.visitor_id END) AS all_time_admin_excluded_visitors
      FROM site_visits sv
      LEFT JOIN users u ON u.id = sv.user_id
    `,
  };
}
