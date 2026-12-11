-- Migration 0014: Add verified business association columns and verification status to discover_videos
PRAGMA foreign_keys = ON;

ALTER TABLE discover_videos ADD COLUMN business_name TEXT DEFAULT '';
ALTER TABLE discover_videos ADD COLUMN business_category TEXT DEFAULT '';
ALTER TABLE discover_videos ADD COLUMN business_url TEXT DEFAULT '';
ALTER TABLE discover_videos ADD COLUMN procinity_business_id TEXT DEFAULT '';
ALTER TABLE discover_videos ADD COLUMN verification_status TEXT DEFAULT 'unverified';
ALTER TABLE discover_videos ADD COLUMN verification_source TEXT DEFAULT '';
ALTER TABLE discover_videos ADD COLUMN owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_discover_videos_verification ON discover_videos(verification_status, status);
CREATE INDEX IF NOT EXISTS idx_discover_videos_procinity_biz ON discover_videos(procinity_business_id);
