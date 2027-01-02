-- Procinity Founding Membership (Limited to first 50 confirmed members, $25 USD one-time)
-- Compatible with Cloudflare D1 and local SQLite.

CREATE TABLE IF NOT EXISTS founding_memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  member_number INTEGER NOT NULL UNIQUE CHECK (member_number >= 1 AND member_number <= 50),
  amount_cents INTEGER NOT NULL DEFAULT 2500,
  currency TEXT NOT NULL DEFAULT 'USD',
  provider TEXT NOT NULL,
  provider_session_id TEXT,
  provider_payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed, refunded, revoked
  confirmed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_founding_memberships_psess
  ON founding_memberships(provider_session_id)
  WHERE provider_session_id IS NOT NULL AND provider_session_id <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_founding_memberships_pref
  ON founding_memberships(provider_payment_ref)
  WHERE provider_payment_ref IS NOT NULL AND provider_payment_ref <> '';

CREATE INDEX IF NOT EXISTS idx_founding_memberships_status
  ON founding_memberships(status, member_number ASC);

CREATE TABLE IF NOT EXISTS founding_checkout_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 2500,
  currency TEXT NOT NULL DEFAULT 'USD',
  provider TEXT NOT NULL,
  provider_session_id TEXT,
  checkout_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, confirmed, failed, expired
  verified_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, idempotency_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_founding_checkout_user
  ON founding_checkout_sessions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_founding_checkout_psess
  ON founding_checkout_sessions(provider_session_id);

CREATE TABLE IF NOT EXISTS founding_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT,
  processed_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_founding_wh_provider
  ON founding_webhook_events(provider, processed_at DESC);

ALTER TABLE users ADD COLUMN is_founding_member INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN founding_member_number INTEGER;
