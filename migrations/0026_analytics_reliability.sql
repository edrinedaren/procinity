-- 0026: Analytics Reliability, Registration Attribution & Bot Filtering Counters
-- Backward-compatible and 100% idempotent:
-- - Uses CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS only.
-- - Does NOT drop, reset, truncate, or modify users, accounts, businesses, posts, messages, or historical records.

CREATE TABLE IF NOT EXISTS registration_events (
  user_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL DEFAULT '',
  visit_id TEXT NOT NULL DEFAULT '',
  auth_method TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_registration_events_created ON registration_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_registration_events_visitor ON registration_events(visitor_id);

CREATE TABLE IF NOT EXISTS analytics_counters (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, metric)
);

-- Safe, idempotent backfill of existing accounts into registration_events.
INSERT OR IGNORE INTO registration_events (user_id, visitor_id, visit_id, auth_method, created_at)
SELECT
  u.id,
  '',
  '',
  CASE
    WHEN u.google_sub IS NOT NULL AND trim(u.google_sub) <> '' AND u.pw_hash IS NOT NULL AND trim(u.pw_hash) <> '' THEN 'Google / Password'
    WHEN u.google_sub IS NOT NULL AND trim(u.google_sub) <> '' THEN 'Google'
    WHEN u.pw_hash IS NOT NULL AND trim(u.pw_hash) <> '' THEN 'Password'
    WHEN EXISTS (SELECT 1 FROM passkeys p WHERE p.user_id = u.id) THEN 'Passkey'
    ELSE 'Unknown'
  END,
  CASE
    WHEN u.created_at IS NOT NULL AND u.created_at > 0 AND u.created_at < 100000000000 THEN u.created_at * 1000
    ELSE COALESCE(u.created_at, 0)
  END
FROM users u;
