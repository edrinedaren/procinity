-- Real freelance & contract opportunities extension
-- Apply to Cloudflare D1 when ready:
--   wrangler d1 execute procinity --remote --file=migrations/0007_freelance_listings.sql

ALTER TABLE external_jobs ADD COLUMN is_freelance INTEGER NOT NULL DEFAULT 0;
ALTER TABLE external_jobs ADD COLUMN skills TEXT NOT NULL DEFAULT '';
ALTER TABLE external_jobs ADD COLUMN budget TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_external_jobs_freelance
  ON external_jobs(is_freelance, status, region_priority DESC, published_ts DESC);
