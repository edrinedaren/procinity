-- Add employer/company logo URL column to external_jobs
-- Apply to Cloudflare D1 when ready:
--   wrangler d1 execute procinity --remote --file=migrations/0008_company_logo.sql

ALTER TABLE external_jobs ADD COLUMN company_logo TEXT NOT NULL DEFAULT '';
UPDATE job_sync_state SET last_sync_at = 0;
