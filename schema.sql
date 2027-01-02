-- Procinity D1 schema. Run once in the D1 console (or: wrangler d1 execute procinity --remote --file=schema.sql)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  handle TEXT UNIQUE,
  headline TEXT,
  bio TEXT,
  phone TEXT,
  location TEXT,
  avatar TEXT,
  pw_hash TEXT,
  google_sub TEXT UNIQUE,
  state TEXT,
  is_premium INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER,
  expires_at INTEGER,
  ua TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS admin_usage_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Unknown',
  active_seconds INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_usage_user_last ON admin_usage_sessions(user_id,last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_usage_country_last ON admin_usage_sessions(country,last_seen_at DESC);

CREATE TABLE IF NOT EXISTS admin_usage_daily (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id,day)
);

CREATE TABLE IF NOT EXISTS site_visitors (
  visitor_id TEXT PRIMARY KEY,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 1,
  is_admin_seen INTEGER NOT NULL DEFAULT 0,
  last_user_id TEXT NOT NULL DEFAULT '',
  last_device_type TEXT NOT NULL DEFAULT 'unknown'
);
CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen ON site_visitors(last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_visits (
  visit_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_authenticated INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_returning INTEGER NOT NULL DEFAULT 0,
  device_type TEXT NOT NULL DEFAULT 'unknown',
  path TEXT NOT NULL DEFAULT '/',
  referrer TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  page_views INTEGER NOT NULL DEFAULT 1,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits(visitor_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_last_seen ON site_visits(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_visits_admin_seen ON site_visits(is_admin, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_usage_sessions (
  session_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_usage_last_seen ON site_usage_sessions(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_usage_admin_seen ON site_usage_sessions(is_admin, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_usage_daily (
  visitor_id TEXT NOT NULL,
  day TEXT NOT NULL,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(visitor_id, day)
);

CREATE TABLE IF NOT EXISTS site_page_view_events (
  event_id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL DEFAULT '/',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_pv_visit ON site_page_view_events(visit_id, created_at DESC);

CREATE TABLE IF NOT EXISTS registration_events (
  user_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL DEFAULT '',
  visit_id TEXT NOT NULL DEFAULT '',
  auth_method TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_registration_events_created ON registration_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_registration_events_visitor ON registration_events(visitor_id);

CREATE TABLE IF NOT EXISTS analytics_counters (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, metric)
);

CREATE TABLE IF NOT EXISTS passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  alg INTEGER NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  label TEXT,
  created_at INTEGER
);
CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys(user_id);

CREATE TABLE IF NOT EXISTS challenges (
  challenge TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  user_id TEXT,
  expires_at INTEGER
);

CREATE TABLE IF NOT EXISTS reset_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rate (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  latitude REAL,
  longitude REAL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  logo TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_businesses_user ON businesses(user_id);
CREATE INDEX IF NOT EXISTS idx_businesses_created ON businesses(created_at DESC);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  category TEXT NOT NULL,
  condition TEXT NOT NULL,
  images TEXT NOT NULL DEFAULT '[]',
  published INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_business ON products(business_id);
CREATE INDEX IF NOT EXISTS idx_products_user ON products(user_id);
CREATE INDEX IF NOT EXISTS idx_products_pub_created ON products(published, created_at DESC);

CREATE TABLE IF NOT EXISTS business_posts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_business_posts_biz_created ON business_posts(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_posts_user ON business_posts(user_id);

CREATE TABLE IF NOT EXISTS external_jobs (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  region_priority INTEGER NOT NULL DEFAULT 0,
  employment_type TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  application_deadline TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT '',
  published_ts INTEGER NOT NULL DEFAULT 0,
  apply_url TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  is_verified INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  is_freelance INTEGER NOT NULL DEFAULT 0,
  skills TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL DEFAULT '',
  company_logo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_external_jobs_active_sort ON external_jobs(status, region_priority DESC, published_ts DESC);
CREATE INDEX IF NOT EXISTS idx_external_jobs_source ON external_jobs(source_id, status);
CREATE INDEX IF NOT EXISTS idx_external_jobs_freelance ON external_jobs(is_freelance, status, region_priority DESC, published_ts DESC);

CREATE TABLE IF NOT EXISTS job_sync_state (
  source_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  last_sync_at INTEGER NOT NULL DEFAULT 0,
  jobs_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  method TEXT NOT NULL DEFAULT 'airtel_money',
  reference TEXT NOT NULL UNIQUE,
  merchant_code TEXT NOT NULL DEFAULT '7333117',
  merchant_name TEXT NOT NULL DEFAULT 'BONENBIL procinity',
  status TEXT NOT NULL DEFAULT 'pending_verification',
  created_at INTEGER NOT NULL,
  verified_at INTEGER,
  verified_by TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

CREATE TABLE IF NOT EXISTS admin_bootstrap_log (
  email TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  bootstrapped_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS external_social_posts (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  source_kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_name TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '',
  author_handle TEXT NOT NULL DEFAULT '',
  author_avatar TEXT NOT NULL DEFAULT '',
  author_url TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  original_url TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  external_link_url TEXT NOT NULL DEFAULT '',
  external_link_title TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT '',
  published_ts INTEGER NOT NULL DEFAULT 0,
  topic TEXT NOT NULL DEFAULT '',
  feed_section TEXT NOT NULL DEFAULT 'explore',
  extra_json TEXT NOT NULL DEFAULT '{}',
  orig_likes INTEGER DEFAULT NULL,
  orig_comments INTEGER DEFAULT NULL,
  orig_reposts INTEGER DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  fetched_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ext_social_active ON external_social_posts(status, published_ts DESC);
CREATE INDEX IF NOT EXISTS idx_ext_social_source ON external_social_posts(source_kind, source_id, status, published_ts DESC);
CREATE INDEX IF NOT EXISTS idx_ext_social_section ON external_social_posts(feed_section, status, published_ts DESC);

CREATE TABLE IF NOT EXISTS social_sync_state (
  source_id TEXT PRIMARY KEY,
  source_kind TEXT NOT NULL,
  source_name TEXT NOT NULL,
  feed_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  posts_count INTEGER NOT NULL DEFAULT 0,
  last_sync_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS social_placeholder_backup (
  backup_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  item_counts_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS social_feed_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS external_social_profiles (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL UNIQUE,
  actor TEXT NOT NULL,
  did TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  handle TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  profession TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ext_soc_prof_status ON external_social_profiles(status);
CREATE INDEX IF NOT EXISTS idx_ext_soc_prof_profession ON external_social_profiles(profession);

CREATE TABLE IF NOT EXISTS external_social_communities (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL UNIQUE,
  feed_uri TEXT NOT NULL,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  like_count INTEGER NOT NULL DEFAULT 0,
  members_count INTEGER DEFAULT NULL,
  active_week INTEGER DEFAULT NULL,
  members_label TEXT NOT NULL DEFAULT '',
  source_platform TEXT NOT NULL DEFAULT 'Bluesky',
  is_uganda INTEGER NOT NULL DEFAULT 0,
  community_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ext_soc_comm_status ON external_social_communities(status);

CREATE TABLE IF NOT EXISTS social_post_likes (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_soc_post_likes_post ON social_post_likes(post_id);

CREATE TABLE IF NOT EXISTS social_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  parent_comment_id TEXT NOT NULL DEFAULT '',
  parent_source TEXT NOT NULL DEFAULT 'procinity',
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_soc_comments_post ON social_comments(post_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_soc_comments_parent ON social_comments(post_id, parent_comment_id, status);

CREATE TABLE IF NOT EXISTS social_comment_likes (
  comment_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_soc_cmt_likes_post ON social_comment_likes(post_id, comment_id);

CREATE TABLE IF NOT EXISTS user_follows (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_key TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(user_id, target_type, target_id)
);
CREATE INDEX IF NOT EXISTS idx_user_follows_user ON user_follows(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_follows_target ON user_follows(target_type, target_id);

CREATE TABLE IF NOT EXISTS saved_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'business',
  item_id TEXT NOT NULL,
  item_key TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  data_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(user_id, item_type, item_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_items_user ON saved_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_items_user_type ON saved_items(user_id, item_type, item_id);

CREATE TABLE IF NOT EXISTS blocked_entities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'business',
  entity_id TEXT NOT NULL,
  entity_key TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(user_id, entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS idx_blocked_entities_user ON blocked_entities(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blocked_entities_user_type ON blocked_entities(user_id, entity_type, entity_id);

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
  business_name TEXT NOT NULL DEFAULT '',
  business_category TEXT NOT NULL DEFAULT '',
  business_url TEXT NOT NULL DEFAULT '',
  procinity_business_id TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  verification_source TEXT NOT NULL DEFAULT '',
  owner_user_id TEXT,
  product_id TEXT NOT NULL DEFAULT '',
  upstream_platform TEXT NOT NULL DEFAULT '',
  upstream_post_ref TEXT NOT NULL DEFAULT '',
  upstream_video_url TEXT NOT NULL DEFAULT '',
  upstream_video_url_low TEXT NOT NULL DEFAULT '',
  upstream_thumb_url TEXT NOT NULL DEFAULT '',
  upstream_headers TEXT NOT NULL DEFAULT '',
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discover_videos_status_cat ON discover_videos(status, category, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_discover_videos_verification ON discover_videos(verification_status, status);
CREATE INDEX IF NOT EXISTS idx_discover_videos_procinity_biz ON discover_videos(procinity_business_id);

CREATE TABLE IF NOT EXISTS discover_video_history (
  viewer_key TEXT NOT NULL,
  video_id TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (viewer_key, video_id)
);
CREATE INDEX IF NOT EXISTS idx_discover_video_history_seen ON discover_video_history(viewer_key, seen_at DESC);

CREATE TABLE IF NOT EXISTS business_leads (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Valued Customer',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'discover',
  inquiry_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_business_leads_biz ON business_leads(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_leads_status ON business_leads(business_id, status);

CREATE TABLE IF NOT EXISTS business_analytics_events (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'profile',
  viewer_key TEXT NOT NULL DEFAULT '',
  video_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_biz_events_biz_created ON business_analytics_events(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_biz_events_type_created ON business_analytics_events(business_id, event_type, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_business_reviews_biz ON business_reviews(business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_reviews_user ON business_reviews(user_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_business_review_reports_biz ON business_review_reports(business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS business_transactions (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL,
  product_id TEXT NOT NULL DEFAULT '',
  buyer_user_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL DEFAULT '',
  delivery_mode TEXT NOT NULL DEFAULT 'Delivery',
  delivery_address TEXT NOT NULL DEFAULT '',
  item_title TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'product',
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_amount REAL NOT NULL,
  total_amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT NOT NULL DEFAULT 'mobile_money',
  payment_reference TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  order_status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_biz_tx_biz_created ON business_transactions(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_biz_tx_buyer_created ON business_transactions(buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_biz_tx_status ON business_transactions(business_id, payment_status, order_status);

CREATE TABLE IF NOT EXISTS table_bookings (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  viewer_key TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  restaurant_location TEXT NOT NULL DEFAULT '',
  booking_url TEXT NOT NULL DEFAULT '',
  booking_date TEXT NOT NULL,
  booking_time TEXT NOT NULL,
  guests INTEGER NOT NULL DEFAULT 2,
  notes TEXT NOT NULL DEFAULT '',
  guest_name TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  guest_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Confirmed',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_table_bookings_viewer ON table_bookings(viewer_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_table_bookings_user ON table_bookings(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS media_moderation (
  id TEXT PRIMARY KEY,
  storage_key TEXT UNIQUE,
  sha256 TEXT NOT NULL,
  media_kind TEXT NOT NULL DEFAULT 'image',
  mime_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'quarantined',
  category TEXT NOT NULL DEFAULT 'safe',
  reason TEXT NOT NULL DEFAULT '',
  rule_version INTEGER NOT NULL DEFAULT 1,
  uploader_user_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_mod_sha ON media_moderation(sha256, rule_version, status);
CREATE INDEX IF NOT EXISTS idx_media_mod_key ON media_moderation(storage_key, status);

CREATE TABLE IF NOT EXISTS blocked_media_hashes (
  sha256 TEXT PRIMARY KEY,
  media_kind TEXT NOT NULL DEFAULT 'image',
  reason TEXT NOT NULL DEFAULT '',
  source_report_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS moderation_text_cache (
  cache_key TEXT PRIMARY KEY,
  decision TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'safe',
  reason TEXT NOT NULL DEFAULT '',
  layers_json TEXT NOT NULL DEFAULT '{}',
  rule_version INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mod_text_cache_exp ON moderation_text_cache(expires_at);

CREATE TABLE IF NOT EXISTS moderation_decisions (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL DEFAULT '',
  rule_version INTEGER NOT NULL DEFAULT 1,
  decision TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  layers_json TEXT NOT NULL DEFAULT '{}',
  actor_type TEXT NOT NULL DEFAULT 'auto',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mod_decisions_target ON moderation_decisions(target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mod_decisions_user ON moderation_decisions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS social_content_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  moderation_decision_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  UNIQUE(target_type, target_id, reporter_user_id)
);
CREATE INDEX IF NOT EXISTS idx_soc_reports_target ON social_content_reports(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_soc_reports_created ON social_content_reports(created_at DESC);

CREATE TABLE IF NOT EXISTS user_moderation_status (
  user_id TEXT PRIMARY KEY,
  email_normalized TEXT NOT NULL DEFAULT '',
  strike_count INTEGER NOT NULL DEFAULT 0,
  is_restricted INTEGER NOT NULL DEFAULT 0,
  restricted_until INTEGER NOT NULL DEFAULT 0,
  is_banned INTEGER NOT NULL DEFAULT 0,
  last_violation_at INTEGER NOT NULL DEFAULT 0,
  last_reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_mod_email ON user_moderation_status(email_normalized);

CREATE TABLE IF NOT EXISTS shopping_message_destinations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  phone_hash TEXT NOT NULL UNIQUE,
  verified_by_user INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER,
  active INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_shopping_dest_active ON shopping_message_destinations(active, verified_by_user);
CREATE INDEX IF NOT EXISTS idx_shopping_dest_phone_hash ON shopping_message_destinations(phone_hash);

