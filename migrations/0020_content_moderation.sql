-- Strict Adult & Nudity Content Moderation, Audit Log, Reporting, and Repeat-Offender Enforcement

CREATE TABLE IF NOT EXISTS media_moderation (
  id TEXT PRIMARY KEY,
  storage_key TEXT UNIQUE,
  sha256 TEXT NOT NULL,
  media_kind TEXT NOT NULL DEFAULT 'image',
  mime_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'quarantined',
  category TEXT NOT NULL DEFAULT 'safe',
  reason TEXT NOT NULL DEFAULT '',
  rule_version INTEGER NOT NULL DEFAULT 1,
  uploader_user_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_mod_sha ON media_moderation(sha256, rule_version, status);
CREATE INDEX IF NOT EXISTS idx_media_mod_key ON media_moderation(storage_key, status);

CREATE TABLE IF NOT EXISTS blocked_media_hashes (
  sha256 TEXT PRIMARY KEY,
  media_kind TEXT NOT NULL DEFAULT 'image',
  reason TEXT NOT NULL DEFAULT '',
  source_report_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS moderation_text_cache (
  cache_key TEXT PRIMARY KEY,
  decision TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'safe',
  reason TEXT NOT NULL DEFAULT '',
  layers_json TEXT NOT NULL DEFAULT '{}',
  rule_version INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mod_text_cache_exp ON moderation_text_cache(expires_at);

CREATE TABLE IF NOT EXISTS moderation_decisions (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL DEFAULT '',
  rule_version INTEGER NOT NULL DEFAULT 1,
  decision TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  layers_json TEXT NOT NULL DEFAULT '{}',
  actor_type TEXT NOT NULL DEFAULT 'auto',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mod_decisions_target ON moderation_decisions(target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mod_decisions_user ON moderation_decisions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS social_content_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  moderation_decision_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  UNIQUE(target_type, target_id, reporter_user_id)
);
CREATE INDEX IF NOT EXISTS idx_soc_reports_target ON social_content_reports(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_soc_reports_created ON social_content_reports(created_at DESC);

CREATE TABLE IF NOT EXISTS user_moderation_status (
  user_id TEXT PRIMARY KEY,
  email_normalized TEXT NOT NULL DEFAULT '',
  strike_count INTEGER NOT NULL DEFAULT 0,
  is_restricted INTEGER NOT NULL DEFAULT 0,
  restricted_until INTEGER NOT NULL DEFAULT 0,
  is_banned INTEGER NOT NULL DEFAULT 0,
  last_violation_at INTEGER NOT NULL DEFAULT 0,
  last_reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_mod_email ON user_moderation_status(email_normalized);
