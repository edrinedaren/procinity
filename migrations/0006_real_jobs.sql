-- Real external job listings cache & source sync state
-- Apply to Cloudflare D1 when ready:
--   wrangler d1 execute procinity --remote --file=migrations/0006_real_jobs.sql

CREATE TABLE IF NOT EXISTS external_jobs (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  region_priority INTEGER NOT NULL DEFAULT 0,
  employment_type TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  application_deadline TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT '',
  published_ts INTEGER NOT NULL DEFAULT 0,
  apply_url TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  is_verified INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_external_jobs_active_sort
  ON external_jobs(status, region_priority DESC, published_ts DESC);
CREATE INDEX IF NOT EXISTS idx_external_jobs_source
  ON external_jobs(source_id, status);

CREATE TABLE IF NOT EXISTS job_sync_state (
  source_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  last_sync_at INTEGER NOT NULL DEFAULT 0,
  jobs_count INTEGER NOT NULL DEFAULT 0
);
