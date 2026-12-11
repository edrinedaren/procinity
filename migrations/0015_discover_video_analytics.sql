-- Migration 0015: Add discover_video_analytics table for qualified views, unique viewers, watch time, and profile visits
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS discover_video_analytics (
  video_id TEXT NOT NULL,
  business_id TEXT NOT NULL,
  viewer_key TEXT NOT NULL,
  qualified_view INTEGER NOT NULL DEFAULT 0,
  watch_duration_sec REAL NOT NULL DEFAULT 0,
  liked INTEGER NOT NULL DEFAULT 0,
  commented INTEGER NOT NULL DEFAULT 0,
  profile_visit INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (video_id, viewer_key)
);

CREATE INDEX IF NOT EXISTS idx_disc_vid_analytics_biz ON discover_video_analytics(business_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_disc_vid_analytics_vid ON discover_video_analytics(video_id, updated_at DESC);
