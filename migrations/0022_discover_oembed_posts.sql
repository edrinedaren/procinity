-- Discover: official TikTok / Instagram oEmbed-managed business posts.
-- The Worker also creates these with CREATE TABLE IF NOT EXISTS at runtime;
-- applying this migration explicitly documents the schema in production D1.
CREATE TABLE IF NOT EXISTS discover_oembed_posts (
  id TEXT PRIMARY KEY, platform TEXT NOT NULL, post_url TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', embed_html TEXT NOT NULL DEFAULT '',
  author_url TEXT NOT NULL DEFAULT '', checked_at INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, dead INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_discover_oembed_checked ON discover_oembed_posts (dead, checked_at);
