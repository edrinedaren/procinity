-- Add optional geographical coordinates for registered businesses
-- Apply to Cloudflare D1 when ready:
--   wrangler d1 execute procinity --remote --file=migrations/0005_business_coordinates.sql

ALTER TABLE businesses ADD COLUMN latitude REAL;
ALTER TABLE businesses ADD COLUMN longitude REAL;
