-- Migration 0011: Persistent saved items and blocked entities for authenticated users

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
