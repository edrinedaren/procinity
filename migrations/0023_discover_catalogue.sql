CREATE TABLE IF NOT EXISTS discover_catalogue (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Others',
 country TEXT NOT NULL DEFAULT '', town TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
 lat REAL, lon REAL, description TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '', opening_hours TEXT NOT NULL DEFAULT '', img TEXT NOT NULL DEFAULT '',
 imgs_json TEXT NOT NULL DEFAULT '[]', media_scope TEXT NOT NULL DEFAULT 'category',
 media_note TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '', attribution TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discover_catalogue_active ON discover_catalogue(active, name);
CREATE INDEX IF NOT EXISTS idx_discover_catalogue_cat ON discover_catalogue(category);
CREATE INDEX IF NOT EXISTS idx_discover_catalogue_town ON discover_catalogue(town);
