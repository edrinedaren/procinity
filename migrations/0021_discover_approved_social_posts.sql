-- Server-side catalog. Import only business-owned or permissioned posts and previews.
-- New records are private until explicitly approved; revoke by setting approved=0.
CREATE TABLE IF NOT EXISTS discover_approved_social_posts (
  platform TEXT NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube', 'pinterest')),
  post_ref TEXT NOT NULL,
  business_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  preview_url TEXT NOT NULL,
  post_url TEXT NOT NULL,
  published_at INTEGER NOT NULL DEFAULT 0,
  approved INTEGER NOT NULL DEFAULT 0 CHECK (approved IN (0, 1)),
  PRIMARY KEY (platform, post_ref)
);
CREATE INDEX IF NOT EXISTS idx_discover_approved_social_pool
  ON discover_approved_social_posts (platform, business_name COLLATE NOCASE, published_at DESC, post_ref)
  WHERE approved = 1;