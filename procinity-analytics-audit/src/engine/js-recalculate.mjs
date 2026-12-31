import { normalizeTsMs } from "./timestamps.mjs";

function isAdminUser(u) {
  return Number(u?.is_admin || 0) === 1;
}

function computeDrift(rows, userById) {
  let event_non_admin_user_now_admin = 0;
  let event_admin_user_now_non_admin = 0;
  let deleted_or_missing_user = 0;

  for (const row of rows) {
    const uid = String(row.user_id || "");
    const evAdmin = Number(row.is_admin || 0) === 1;
    const u = uid ? userById.get(uid) : null;
    if (uid && !u) {
      deleted_or_missing_user += 1;
    } else if (!evAdmin && u && isAdminUser(u)) {
      event_non_admin_user_now_admin += 1;
    } else if (evAdmin && u && !isAdminUser(u)) {
      event_admin_user_now_non_admin += 1;
    }
  }

  return {
    total_rows: rows.length,
    event_non_admin_user_now_admin,
    event_admin_user_now_non_admin,
    deleted_or_missing_user,
  };
}

export async function runSourceCJs(readClient, { win_start_ms, win_end_ms, now_ms, cutover_ms = null, schemaCheck }) {
  const avail = schemaCheck?.domain_availability || {};
  const can = (domain) => (avail[domain] ? avail[domain].available : true);

  const out = {
    source: "source_c_js_raw_recalculation",
    domains: {},
  };

  let users = [];
  const userById = new Map();
  if (can("accounts")) {
    users = await readClient.fetchAllRows("users", ["id", "email", "is_admin", "is_premium", "created_at"], "id ASC");
    for (const u of users) userById.set(String(u.id), u);

    let admin_accounts = 0;
    let non_admin_accounts = 0;
    let premium_flag_accounts = 0;
    let created_at_seconds_count = 0;
    let created_at_invalid_or_null_count = 0;

    for (const u of users) {
      if (isAdminUser(u)) admin_accounts += 1;
      else non_admin_accounts += 1;
      if (Number(u.is_premium || 0) === 1) premium_flag_accounts += 1;
      const norm = normalizeTsMs(u.created_at);
      if (norm.kind === "seconds") created_at_seconds_count += 1;
      if (norm.ms === null) created_at_invalid_or_null_count += 1;
    }

    out.domains.accounts = {
      available: true,
      total_accounts: users.length,
      admin_accounts,
      non_admin_accounts,
      premium_flag_accounts,
      created_at_seconds_count,
      created_at_invalid_or_null_count,
    };
  } else {
    out.domains.accounts = { available: false, blocked_by: avail.accounts?.blocked_by || [] };
  }

  let businesses = [];
  if (can("businesses")) {
    businesses = await readClient.fetchAllRows("businesses", ["id", "user_id"], "id ASC");
    let linked_businesses = 0;
    let orphaned_businesses = 0;
    let admin_owned_businesses = 0;
    let non_admin_owned_businesses = 0;

    for (const b of businesses) {
      const owner = userById.get(String(b.user_id || ""));
      if (!owner) {
        orphaned_businesses += 1;
      } else {
        linked_businesses += 1;
        if (isAdminUser(owner)) admin_owned_businesses += 1;
        else non_admin_owned_businesses += 1;
      }
    }

    out.domains.businesses = {
      available: true,
      total_businesses: businesses.length,
      linked_businesses,
      orphaned_businesses,
      admin_owned_businesses,
      non_admin_owned_businesses,
    };
  } else {
    out.domains.businesses = { available: false, blocked_by: avail.businesses?.blocked_by || [] };
  }

  let regEvents = [];
  if (can("registrations")) {
    regEvents = await readClient.fetchAllRows("registration_events", ["user_id", "visitor_id", "visit_id", "auth_method", "created_at"], "user_id ASC");
    const regByUserId = new Map();
    for (const re of regEvents) regByUserId.set(String(re.user_id), re);

    const cut = cutover_ms === null || cutover_ms === undefined ? null : Number(cutover_ms);
    let pre_tracking_missing_reg_event = 0;
    let post_tracking_missing_reg_event = 0;
    let missing_reg_event_cutover_unknown = 0;

    let window_users_total = 0;
    let window_users_admin = 0;
    let window_users_non_admin = 0;

    for (const u of users) {
      const normU = normalizeTsMs(u.created_at);
      if (!regByUserId.has(String(u.id))) {
        if (cut === null) {
          missing_reg_event_cutover_unknown += 1;
        } else if (normU.ms !== null && normU.ms < cut) {
          pre_tracking_missing_reg_event += 1;
        } else {
          post_tracking_missing_reg_event += 1;
        }
      }
      if (normU.ms !== null && normU.ms >= win_start_ms && normU.ms < win_end_ms) {
        window_users_total += 1;
        if (isAdminUser(u)) window_users_admin += 1;
        else window_users_non_admin += 1;
      }
    }

    let orphaned_reg_events = 0;
    let window_reg_events_total = 0;
    let window_reg_events_admin = 0;
    let window_reg_events_non_admin = 0;
    let window_reg_events_orphaned = 0;

    for (const re of regEvents) {
      const u = userById.get(String(re.user_id));
      if (!u) orphaned_reg_events += 1;
      const normR = normalizeTsMs(re.created_at);
      if (normR.ms !== null && normR.ms >= win_start_ms && normR.ms < win_end_ms) {
        window_reg_events_total += 1;
        if (!u) window_reg_events_orphaned += 1;
        else if (isAdminUser(u)) window_reg_events_admin += 1;
        else window_reg_events_non_admin += 1;
      }
    }

    out.domains.registrations = {
      available: true,
      total_reg_events: regEvents.length,
      pre_tracking_missing_reg_event,
      post_tracking_missing_reg_event,
      missing_reg_event_cutover_unknown,
      orphaned_reg_events,
      window_users_total,
      window_users_admin,
      window_users_non_admin,
      window_reg_events_total,
      window_reg_events_admin,
      window_reg_events_non_admin,
      window_reg_events_orphaned,
    };
  } else {
    out.domains.registrations = { available: false, blocked_by: avail.registrations?.blocked_by || [] };
  }

  let sessions = [];
  if (can("sessions")) {
    sessions = await readClient.fetchAllRows("sessions", ["id", "user_id", "expires_at"], "id ASC");
    let valid_auth_sessions = 0;
    let expired_auth_sessions = 0;
    let seconds_format_expires_at = 0;
    let null_or_invalid_expires_at = 0;
    let valid_unexpired_orphaned_sessions = 0;

    for (const s of sessions) {
      const norm = normalizeTsMs(s.expires_at);
      if (norm.kind === "seconds") seconds_format_expires_at += 1;
      if (norm.ms === null) {
        null_or_invalid_expires_at += 1;
      } else if (norm.ms <= now_ms) {
        expired_auth_sessions += 1;
      } else {
        if (userById.has(String(s.user_id || ""))) valid_auth_sessions += 1;
        else valid_unexpired_orphaned_sessions += 1;
      }
    }

    out.domains.sessions = {
      available: true,
      total_sessions: sessions.length,
      valid_auth_sessions,
      expired_auth_sessions,
      seconds_format_expires_at,
      null_or_invalid_expires_at,
      valid_unexpired_orphaned_sessions,
    };
  } else {
    out.domains.sessions = { available: false, blocked_by: avail.sessions?.blocked_by || [] };
  }

  let pvEvents = [];
  let usageSessions = [];
  let siteVisits = [];
  let siteVisitors = [];

  if (can("visits")) {
    siteVisits = await readClient.fetchAllRows(
      "site_visits",
      ["visit_id", "visitor_id", "user_id", "is_admin", "page_views", "first_seen_at", "last_seen_at"],
      "visit_id ASC"
    );
    siteVisitors = await readClient.fetchAllRows(
      "site_visitors",
      ["visitor_id", "visit_count", "is_admin_seen", "first_seen_at", "last_seen_at"],
      "visitor_id ASC"
    );
  }

  if (can("activity")) {
    pvEvents = await readClient.fetchAllRows(
      "site_page_view_events",
      ["event_id", "visit_id", "visitor_id", "user_id", "is_admin", "created_at"],
      "event_id ASC"
    );
    usageSessions = await readClient.fetchAllRows(
      "site_usage_sessions",
      ["session_id", "visitor_id", "user_id", "is_admin", "first_seen_at", "last_seen_at"],
      "session_id ASC"
    );

    const activeAuthNonAdmin = new Set();
    const activeAnonVisitors = new Set();
    const activeAdminsByEventFlag = new Set();
    const activeAdminsByCurrentRole = new Set();
    const visitorsWithConfirmedPvInWindow = new Set();

    for (const pv of pvEvents) {
      const norm = normalizeTsMs(pv.created_at);
      if (norm.ms === null || norm.ms < win_start_ms || norm.ms >= win_end_ms) continue;

      const uid = String(pv.user_id || "");
      const vid = String(pv.visitor_id || "");
      const evAdmin = Number(pv.is_admin || 0) === 1;
      const u = uid ? userById.get(uid) : null;
      const currAdmin = !!(u && isAdminUser(u));

      if (vid) visitorsWithConfirmedPvInWindow.add(vid);
      if (uid !== "" && !evAdmin && !currAdmin) activeAuthNonAdmin.add(uid);
      if (vid !== "" && uid === "" && !evAdmin) activeAnonVisitors.add(vid);
      if (uid !== "" && evAdmin) activeAdminsByEventFlag.add(uid);
      if (uid !== "" && currAdmin) activeAdminsByCurrentRole.add(uid);
    }

    const sessionsLastSeenInWindow = new Set();
    const overlappingSessionsWithoutConfirmedPv = new Set();

    for (const us of usageSessions) {
      const normFirst = normalizeTsMs(us.first_seen_at);
      const normLast = normalizeTsMs(us.last_seen_at);
      const sid = String(us.session_id);
      const vid = String(us.visitor_id || "");

      if (normLast.ms !== null && normLast.ms >= win_start_ms && normLast.ms < win_end_ms) {
        sessionsLastSeenInWindow.add(sid);
      }
      if (
        normFirst.ms !== null &&
        normFirst.ms < win_end_ms &&
        normLast.ms !== null &&
        normLast.ms >= win_start_ms &&
        !visitorsWithConfirmedPvInWindow.has(vid)
      ) {
        overlappingSessionsWithoutConfirmedPv.add(sid);
      }
    }

    out.domains.activity = {
      available: true,
      confirmed_active_auth_non_admin: activeAuthNonAdmin.size,
      confirmed_active_anon_visitors: activeAnonVisitors.size,
      admin_accounts_by_event_flag: activeAdminsByEventFlag.size,
      admin_accounts_by_current_role: activeAdminsByCurrentRole.size,
      sessions_last_seen_in_window: sessionsLastSeenInWindow.size,
      overlapping_sessions_without_confirmed_pv_event: overlappingSessionsWithoutConfirmedPv.size,
      drift: {
        site_page_view_events: computeDrift(pvEvents, userById),
        site_usage_sessions: computeDrift(usageSessions, userById),
        site_visits: can("visits") ? computeDrift(siteVisits, userById) : null,
      },
    };
  } else {
    out.domains.activity = { available: false, blocked_by: avail.activity?.blocked_by || [] };
  }

  if (can("visits")) {
    let window_non_admin_visits = 0;
    const windowVisitors = new Set();
    let window_non_admin_visit_page_views = 0;

    let admin_seen_site_visitors = 0;
    for (const v of siteVisitors) {
      if (Number(v.is_admin_seen || 0) === 1) admin_seen_site_visitors += 1;
    }

    let all_time_non_admin_visits = 0;
    const allTimeNonAdminVisitors = new Set();
    let all_time_non_admin_visit_page_views = 0;
    let all_time_admin_excluded_visits = 0;
    const allTimeAdminExcludedVisitors = new Set();

    for (const sv of siteVisits) {
      const uid = String(sv.user_id || "");
      const u = uid ? userById.get(uid) : null;
      const isExcludedAdmin = Number(sv.is_admin || 0) === 1 || (uid !== "" && !!(u && isAdminUser(u)));

      if (isExcludedAdmin) {
        all_time_admin_excluded_visits += 1;
        if (sv.visitor_id !== null && sv.visitor_id !== undefined) {
          allTimeAdminExcludedVisitors.add(String(sv.visitor_id));
        }
        continue;
      }

      all_time_non_admin_visits += 1;
      if (sv.visitor_id !== null && sv.visitor_id !== undefined) {
        allTimeNonAdminVisitors.add(String(sv.visitor_id));
      }
      const pvs = Number(sv.page_views ?? 1);
      all_time_non_admin_visit_page_views += pvs;

      const normLast = normalizeTsMs(sv.last_seen_at);
      if (normLast.ms !== null && normLast.ms >= win_start_ms && normLast.ms < win_end_ms) {
        window_non_admin_visits += 1;
        if (sv.visitor_id !== null && sv.visitor_id !== undefined) {
          windowVisitors.add(String(sv.visitor_id));
        }
        window_non_admin_visit_page_views += pvs;
      }
    }

    out.domains.visits = {
      available: true,
      window_non_admin_visits,
      window_non_admin_unique_visitors: windowVisitors.size,
      window_non_admin_visit_page_views,
      total_site_visitors: siteVisitors.length,
      admin_seen_site_visitors,
      total_site_visits: siteVisits.length,
      all_time_non_admin_visits,
      all_time_non_admin_unique_visitors: allTimeNonAdminVisitors.size,
      all_time_non_admin_visit_page_views,
      all_time_admin_excluded_visits,
      all_time_admin_excluded_visitors: allTimeAdminExcludedVisitors.size,
    };
  } else {
    out.domains.visits = { available: false, blocked_by: avail.visits?.blocked_by || [] };
  }

  if (can("anomalies")) {
    let reg_events_invalid_ts = 0;
    let reg_events_seconds_ts = 0;
    for (const re of regEvents) {
      const n = normalizeTsMs(re.created_at);
      if (n.kind === "seconds") reg_events_seconds_ts += 1;
      if (n.ms === null) reg_events_invalid_ts += 1;
    }

    let pv_events_invalid_ts = 0;
    const pvCountByVisit = new Map();
    for (const pv of pvEvents) {
      if (normalizeTsMs(pv.created_at).ms === null) pv_events_invalid_ts += 1;
      const vid = String(pv.visit_id);
      pvCountByVisit.set(vid, (pvCountByVisit.get(vid) || 0) + 1);
    }

    let visits_invalid_ts = 0;
    let visits_exceeding_pv_event_rows = 0;
    let total_visit_page_view_counter = 0;
    const visitCountByVisitor = new Map();
    for (const sv of siteVisits) {
      if (normalizeTsMs(sv.first_seen_at).ms === null || normalizeTsMs(sv.last_seen_at).ms === null) {
        visits_invalid_ts += 1;
      }
      const pvs = Number(sv.page_views ?? 1);
      total_visit_page_view_counter += pvs;
      if (pvs > (pvCountByVisit.get(String(sv.visit_id)) || 0)) {
        visits_exceeding_pv_event_rows += 1;
      }
      const vtid = String(sv.visitor_id);
      visitCountByVisitor.set(vtid, (visitCountByVisitor.get(vtid) || 0) + 1);
    }

    let usage_sessions_invalid_ts = 0;
    for (const us of usageSessions) {
      if (normalizeTsMs(us.first_seen_at).ms === null || normalizeTsMs(us.last_seen_at).ms === null) {
        usage_sessions_invalid_ts += 1;
      }
    }

    let visitors_invalid_ts = 0;
    let visitors_visit_count_mismatch = 0;
    for (const v of siteVisitors) {
      if (normalizeTsMs(v.first_seen_at).ms === null || normalizeTsMs(v.last_seen_at).ms === null) {
        visitors_invalid_ts += 1;
      }
      if (Number(v.visit_count) !== (visitCountByVisitor.get(String(v.visitor_id)) || 0)) {
        visitors_visit_count_mismatch += 1;
      }
    }

    const emailCounts = new Map();
    for (const u of users) {
      const k = String(u.email || "").trim().toLowerCase();
      emailCounts.set(k, (emailCounts.get(k) || 0) + 1);
    }
    let duplicate_email_groups = 0;
    for (const c of emailCounts.values()) {
      if (c > 1) duplicate_email_groups += 1;
    }

    out.domains.anomalies = {
      available: true,
      reg_events_invalid_ts,
      reg_events_seconds_ts,
      pv_events_invalid_ts,
      visits_invalid_ts,
      usage_sessions_invalid_ts,
      visitors_invalid_ts,
      duplicate_email_groups,
      visits_exceeding_pv_event_rows,
      visitors_visit_count_mismatch,
      total_pv_events: pvEvents.length,
      total_visit_page_view_counter,
    };
  } else {
    out.domains.anomalies = { available: false, blocked_by: avail.anomalies?.blocked_by || [] };
  }

  if (can("counters")) {
    const counters = await readClient.fetchAllRows("analytics_counters", ["day", "metric", "count"], "day DESC, metric ASC");
    const windowDateStr = new Date(win_start_ms).toISOString().slice(0, 10);
    let bot_filtered_requests_total = 0;
    let bot_filtered_requests_window_day = 0;
    for (const row of counters) {
      if (row.metric === "bot_filtered_requests") {
        bot_filtered_requests_total += Number(row.count || 0);
        if (row.day === windowDateStr) bot_filtered_requests_window_day += Number(row.count || 0);
      }
    }
    out.domains.counters = {
      available: true,
      bot_filtered_requests_total,
      bot_filtered_requests_window_day,
    };
  } else {
    out.domains.counters = { available: false, blocked_by: avail.counters?.blocked_by || [] };
  }

  return out;
}
