-- Vastbound Server schema v1
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,                -- Movie, TV, Anime, Manga, Comic, Book, Game, Music, Custom
  title TEXT NOT NULL,
  sort_title TEXT NOT NULL,
  year INTEGER,
  poster TEXT DEFAULT '',
  backdrop TEXT DEFAULT '',
  overview TEXT DEFAULT '',
  genres TEXT NOT NULL DEFAULT '[]',  -- JSON array
  people TEXT NOT NULL DEFAULT '[]',  -- JSON array
  source_provider TEXT,
  source_id TEXT,
  release_date TEXT,
  runtime INTEGER,
  meta TEXT NOT NULL DEFAULT '{}',    -- JSON blob (dossier extras)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_source ON media(source_provider, source_id) WHERE source_provider IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_title ON media(type, sort_title, year) WHERE source_provider IS NULL;
CREATE INDEX IF NOT EXISTS idx_media_type ON media(type);

CREATE TABLE IF NOT EXISTS entries (
  media_id INTEGER PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Planning',  -- Wishlist, Planning, In progress, Completed, On hold, Dropped
  rating REAL,
  progress_current REAL NOT NULL DEFAULT 0,
  progress_total REAL,
  progress_unit TEXT DEFAULT '',
  rewatch_count INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  shelves TEXT NOT NULL DEFAULT '[]',
  queued INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_status ON entries(status);

CREATE TABLE IF NOT EXISTS episodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  watched_at TEXT,
  UNIQUE(media_id, season, episode)
);
CREATE INDEX IF NOT EXISTS idx_episodes_media ON episodes(media_id);

-- Append-only activity spine: powers stats, achievements, taste profile, wraps.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id INTEGER,                   -- nullable for system events
  action TEXT NOT NULL,               -- added, updated, completed, dropped, rated, rewatched, session, watched_episode, unlocked, imported
  at TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}'  -- JSON
);
CREATE INDEX IF NOT EXISTS idx_events_at ON events(at);
CREATE INDEX IF NOT EXISTS idx_events_media ON events(media_id);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  minutes INTEGER NOT NULL,
  at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual'  -- manual, jellyfin, kodi, import
);
CREATE INDEX IF NOT EXISTS idx_sessions_at ON sessions(at);

CREATE TABLE IF NOT EXISTS metadata_cache (
  provider TEXT NOT NULL,
  source_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (provider, source_id)
);

CREATE TABLE IF NOT EXISTS achievement_unlocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  tier TEXT NOT NULL,
  unlocked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rule_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  filters_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_journal (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
