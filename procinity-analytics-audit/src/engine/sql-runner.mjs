import { buildSqlQueries } from "../d1/sql-queries.mjs";

function num(v) {
  return Number(v ?? 0);
}

export async function runSourceBSql(readClient, { win_start_ms, win_end_ms, now_ms, cutover_ms = null, schemaCheck }) {
  const q = buildSqlQueries();
  const avail = schemaCheck?.domain_availability || {};
  const can = (domain) => (avail[domain] ? avail[domain].available : true);

  const out = {
    source: "source_b_direct_sql",
    domains: {},
  };

  if (can("accounts")) {
    const r = await readClient.first(q.Q1_ACCOUNTS);
    out.domains.accounts = {
      available: true,
      total_accounts: num(r?.total_accounts),
      admin_accounts: num(r?.admin_accounts),
      non_admin_accounts: num(r?.non_admin_accounts),
      premium_flag_accounts: num(r?.premium_flag_accounts),
      created_at_seconds_count: num(r?.created_at_seconds_count),
      created_at_invalid_or_null_count: num(r?.created_at_invalid_or_null_count),
    };
  } else {
    out.domains.accounts = { available: false, blocked_by: avail.accounts?.blocked_by || [] };
  }

  if (can("businesses")) {
    const r = await readClient.first(q.Q2_BUSINESSES);
    out.domains.businesses = {
      available: true,
      total_businesses: num(r?.total_businesses),
      linked_businesses: num(r?.linked_businesses),
      orphaned_businesses: num(r?.orphaned_businesses),
      admin_owned_businesses: num(r?.admin_owned_businesses),
      non_admin_owned_businesses: num(r?.non_admin_owned_businesses),
    };
  } else {
    out.domains.businesses = { available: false, blocked_by: avail.businesses?.blocked_by || [] };
  }

  if (can("registrations")) {
    const cVal = cutover_ms === null || cutover_ms === undefined ? null : Number(cutover_ms);
    const cons = await readClient.first(q.Q3_REGISTRATION_CONSISTENCY, [cVal, cVal, cVal, cVal, cVal]);
    const winU = await readClient.first(q.Q4_WINDOW_USERS, [win_start_ms, win_end_ms]);
    const winR = await readClient.first(q.Q4_WINDOW_REG_EVENTS, [win_start_ms, win_end_ms]);
    out.domains.registrations = {
      available: true,
      total_reg_events: num(cons?.total_reg_events),
      pre_tracking_missing_reg_event: num(cons?.pre_tracking_missing_reg_event),
      post_tracking_missing_reg_event: num(cons?.post_tracking_missing_reg_event),
      missing_reg_event_cutover_unknown: num(cons?.missing_reg_event_cutover_unknown),
      orphaned_reg_events: num(cons?.orphaned_reg_events),
      window_users_total: num(winU?.users_registered_total),
      window_users_admin: num(winU?.users_registered_admin),
      window_users_non_admin: num(winU?.users_registered_non_admin),
      window_reg_events_total: num(winR?.reg_events_total),
      window_reg_events_admin: num(winR?.reg_events_admin),
      window_reg_events_non_admin: num(winR?.reg_events_non_admin),
      window_reg_events_orphaned: num(winR?.reg_events_orphaned_in_window),
    };
  } else {
    out.domains.registrations = { available: false, blocked_by: avail.registrations?.blocked_by || [] };
  }

  if (can("sessions")) {
    const r = await readClient.first(q.Q5_SESSIONS, [now_ms, now_ms, now_ms]);
    out.domains.sessions = {
      available: true,
      total_sessions: num(r?.total_sessions),
      valid_auth_sessions: num(r?.valid_auth_sessions),
      expired_auth_sessions: num(r?.expired_auth_sessions),
      seconds_format_expires_at: num(r?.seconds_format_expires_at),
      null_or_invalid_expires_at: num(r?.null_or_invalid_expires_at),
      valid_unexpired_orphaned_sessions: num(r?.valid_unexpired_orphaned_sessions),
    };
  } else {
    out.domains.sessions = { available: false, blocked_by: avail.sessions?.blocked_by || [] };
  }

  if (can("activity")) {
    const q61 = await readClient.first(q.Q6_1_ACTIVE_AUTH_NON_ADMIN, [win_start_ms, win_end_ms]);
    const q62 = await readClient.first(q.Q6_2_ACTIVE_ANON_VISITORS, [win_start_ms, win_end_ms]);
    const q63 = await readClient.first(q.Q6_3_ACTIVE_ADMINS, [win_start_ms, win_end_ms]);
    const q64 = await readClient.first(q.Q6_4_SESSIONS_LAST_SEEN, [win_start_ms, win_end_ms]);
    const q65 = await readClient.first(q.Q6_5_SESSIONS_OVERLAP_UNCONFIRMED, [win_end_ms, win_start_ms, win_start_ms, win_end_ms]);
    const dUsage = await readClient.first(q.Q7_DRIFT_USAGE_SESSIONS);
    const dPv = await readClient.first(q.Q7_DRIFT_PV);

    let dVisits = null;
    if (can("visits")) {
      dVisits = await readClient.first(q.Q7_DRIFT_VISITS);
    }

    out.domains.activity = {
      available: true,
      confirmed_active_auth_non_admin: num(q61?.confirmed_active_auth_non_admin),
      confirmed_active_anon_visitors: num(q62?.confirmed_active_anon_visitors),
      admin_accounts_by_event_flag: num(q63?.admin_accounts_by_event_flag),
      admin_accounts_by_current_role: num(q63?.admin_accounts_by_current_role),
      sessions_last_seen_in_window: num(q64?.sessions_last_seen_in_window),
      overlapping_sessions_without_confirmed_pv_event: num(q65?.overlapping_sessions_without_confirmed_pv_event),
      drift: {
        site_page_view_events: {
          total_rows: num(dPv?.total_rows),
          event_non_admin_user_now_admin: num(dPv?.event_non_admin_user_now_admin),
          event_admin_user_now_non_admin: num(dPv?.event_admin_user_now_non_admin),
          deleted_or_missing_user: num(dPv?.deleted_or_missing_user),
        },
        site_usage_sessions: {
          total_rows: num(dUsage?.total_rows),
          event_non_admin_user_now_admin: num(dUsage?.event_non_admin_user_now_admin),
          event_admin_user_now_non_admin: num(dUsage?.event_admin_user_now_non_admin),
          deleted_or_missing_user: num(dUsage?.deleted_or_missing_user),
        },
        site_visits: dVisits
          ? {
              total_rows: num(dVisits?.total_rows),
              event_non_admin_user_now_admin: num(dVisits?.event_non_admin_user_now_admin),
              event_admin_user_now_non_admin: num(dVisits?.event_admin_user_now_non_admin),
              deleted_or_missing_user: num(dVisits?.deleted_or_missing_user),
            }
          : null,
      },
    };
  } else {
    out.domains.activity = { available: false, blocked_by: avail.activity?.blocked_by || [] };
  }

  if (can("visits")) {
    const vWin = await readClient.first(q.Q_VISITS_WINDOW, [win_start_ms, win_end_ms]);
    const vAll = await readClient.first(q.Q_VISITORS_ALL_TIME);
    out.domains.visits = {
      available: true,
      window_non_admin_visits: num(vWin?.non_admin_visits),
      window_non_admin_unique_visitors: num(vWin?.non_admin_unique_visitors),
      window_non_admin_visit_page_views: num(vWin?.non_admin_visit_page_views),
      total_site_visitors: num(vAll?.total_site_visitors),
      admin_seen_site_visitors: num(vAll?.admin_seen_site_visitors),
      total_site_visits: num(vAll?.total_site_visits),
      all_time_non_admin_visits: num(vAll?.all_time_non_admin_visits),
      all_time_non_admin_unique_visitors: num(vAll?.all_time_non_admin_unique_visitors),
      all_time_non_admin_visit_page_views: num(vAll?.all_time_non_admin_visit_page_views),
      all_time_admin_excluded_visits: num(vAll?.all_time_admin_excluded_visits),
      all_time_admin_excluded_visitors: num(vAll?.all_time_admin_excluded_visitors),
    };
  } else {
    out.domains.visits = { available: false, blocked_by: avail.visits?.blocked_by || [] };
  }

  if (can("anomalies")) {
    const tsAnom = await readClient.first(q.Q_ANOMALIES_TIMESTAMPS);
    const intAnom = await readClient.first(q.Q_ANOMALIES_INTEGRITY);
    out.domains.anomalies = {
      available: true,
      reg_events_invalid_ts: num(tsAnom?.reg_events_invalid_ts),
      reg_events_seconds_ts: num(tsAnom?.reg_events_seconds_ts),
      pv_events_invalid_ts: num(tsAnom?.pv_events_invalid_ts),
      visits_invalid_ts: num(tsAnom?.visits_invalid_ts),
      usage_sessions_invalid_ts: num(tsAnom?.usage_sessions_invalid_ts),
      visitors_invalid_ts: num(tsAnom?.visitors_invalid_ts),
      duplicate_email_groups: num(intAnom?.duplicate_email_groups),
      visits_exceeding_pv_event_rows: num(intAnom?.visits_exceeding_pv_event_rows),
      visitors_visit_count_mismatch: num(intAnom?.visitors_visit_count_mismatch),
      total_pv_events: num(intAnom?.total_pv_events),
      total_visit_page_view_counter: num(intAnom?.total_visit_page_view_counter),
    };
  } else {
    out.domains.anomalies = { available: false, blocked_by: avail.anomalies?.blocked_by || [] };
  }

  if (can("counters")) {
    const rows = await readClient.query(q.Q_COUNTERS);
    let botFilteredTotal = 0;
    const windowDateStr = new Date(win_start_ms).toISOString().slice(0, 10);
    let botFilteredWindow = 0;
    for (const row of rows) {
      if (row.metric === "bot_filtered_requests") {
        botFilteredTotal += num(row.count);
        if (row.day === windowDateStr) botFilteredWindow += num(row.count);
      }
    }
    out.domains.counters = {
      available: true,
      bot_filtered_requests_total: botFilteredTotal,
      bot_filtered_requests_window_day: botFilteredWindow,
    };
  } else {
    out.domains.counters = { available: false, blocked_by: avail.counters?.blocked_by || [] };
  }

  return out;
}
