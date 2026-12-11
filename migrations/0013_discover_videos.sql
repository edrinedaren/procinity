CREATE TABLE IF NOT EXISTS discover_videos (
  id TEXT PRIMARY KEY,
  source_provider TEXT NOT NULL DEFAULT 'wikimedia_commons',
  page_id INTEGER,
  source_title TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL,
  caption TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Shops',
  location TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL,
  video_url TEXT NOT NULL,
  video_url_low TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT 'video/webm',
  width INTEGER NOT NULL DEFAULT 640,
  height INTEGER NOT NULL DEFAULT 360,
  duration_sec INTEGER NOT NULL DEFAULT 15,
  author TEXT NOT NULL DEFAULT '',
  license_name TEXT NOT NULL DEFAULT '',
  license_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discover_videos_status_cat ON discover_videos(status, category, updated_at DESC);

CREATE TABLE IF NOT EXISTS discover_video_history (
  viewer_key TEXT NOT NULL,
  video_id TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (viewer_key, video_id)
);
CREATE INDEX IF NOT EXISTS idx_discover_video_history_seen ON discover_video_history(viewer_key, seen_at DESC);
