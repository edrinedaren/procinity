-- 0025: Persistent Admin Analytics (Visitors, Visits/Sessions, Page Views, Usage)
-- Backward-compatible and 100% idempotent:
-- - Uses CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS only.
-- - Does NOT drop, reset, truncate, or modify users, accounts, passkeys, payments, businesses, or historical rows.
-- - Any missing columns on pre-existing site_visitors / site_usage_sessions / site_usage_daily tables are safely added at runtime by ensureAdminAnalyticsTables() in src/index.js (after PRAGMA table_info checks), so this file can be re-run safely in any order.

CREATE TABLE IF NOT EXISTS site_visitors (
  visitor_id TEXT PRIMARY KEY,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 1,
  is_admin_seen INTEGER NOT NULL DEFAULT 0,
  last_user_id TEXT NOT NULL DEFAULT '',
  last_device_type TEXT NOT NULL DEFAULT 'unknown'
);
CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen ON site_visitors(last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_visits (
  visit_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_authenticated INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_returning INTEGER NOT NULL DEFAULT 0,
  device_type TEXT NOT NULL DEFAULT 'unknown',
  path TEXT NOT NULL DEFAULT '/',
  referrer TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  page_views INTEGER NOT NULL DEFAULT 1,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits(visitor_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_last_seen ON site_visits(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_admin_seen ON site_visits(is_admin, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_usage_sessions (
  session_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_usage_last_seen ON site_usage_sessions(last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_usage_daily (
  visitor_id TEXT NOT NULL,
  day TEXT NOT NULL,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(visitor_id, day)
);

CREATE TABLE IF NOT EXISTS site_page_view_events (
  event_id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL DEFAULT '/',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_pv_visit ON site_page_view_events(visit_id, created_at DESC);

-- Safe, idempotent backfill of legacy site_visitors rows (uses only original 3 columns so it works on pre-migration D1 tables).
INSERT OR IGNORE INTO site_visits (
  visit_id, visitor_id, user_id, is_authenticated, is_admin, is_returning,
  device_type, path, referrer, user_agent, page_views, first_seen_at, last_seen_at
)
SELECT
  'legacy_' || visitor_id,
  visitor_id,
  '',
  0,
  0,
  0,
  'unknown',
  '/',
  '',
  '',
  1,
  COALESCE(first_seen_at, 0),
  COALESCE(last_seen_at, COALESCE(first_seen_at, 0))
FROM site_visitors
WHERE NOT EXISTS (
  SELECT 1 FROM site_visits sv WHERE sv.visitor_id = site_visitors.visitor_id
);
