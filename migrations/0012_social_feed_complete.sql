-- Migration 0012: Ensure all Social tables, indexes, and user_follows exist idempotently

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
