CREATE TABLE IF NOT EXISTS business_analytics_events (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'profile',
  viewer_key TEXT NOT NULL DEFAULT '',
  video_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_biz_events_biz_created
  ON business_analytics_events(business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_biz_events_type_created
  ON business_analytics_events(business_id, event_type, created_at DESC);
