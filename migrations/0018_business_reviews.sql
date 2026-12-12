CREATE TABLE IF NOT EXISTS business_reviews (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL,
  order_id TEXT NOT NULL DEFAULT '',
  verified_purchase INTEGER NOT NULL DEFAULT 0,
  owner_reply TEXT NOT NULL DEFAULT '',
  owner_reply_at INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(business_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_reviews_biz
  ON business_reviews(business_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_business_reviews_user
  ON business_reviews(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS business_review_reports (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL,
  business_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  UNIQUE(review_id, reporter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_review_reports_biz
  ON business_review_reports(business_id, created_at DESC);
