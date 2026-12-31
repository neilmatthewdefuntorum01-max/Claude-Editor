ALTER TABLE projects ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;
CREATE TABLE drop_folders (
  id INTEGER PRIMARY KEY, path TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1,
  options TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE videos (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  folder_id INTEGER REFERENCES drop_folders(id) ON DELETE SET NULL, name TEXT NOT NULL,
  sha256 TEXT NOT NULL UNIQUE, file_path TEXT NOT NULL, metadata TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
CREATE INDEX videos_day ON videos(folder_id, created_at);
CREATE TABLE captions (
  id INTEGER PRIMARY KEY, platform TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT '', text TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('imported','approved','corrected')), before TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 0 CHECK (rating BETWEEN -1 AND 1), url TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  UNIQUE (platform, text)
);
CREATE TABLE post_numbers (
  id INTEGER PRIMARY KEY, platform TEXT NOT NULL, video_id TEXT NOT NULL, day TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, posted_at TEXT NOT NULL,
  views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, minutes REAL, kept REAL, followers INTEGER, taken_at TEXT NOT NULL,
  UNIQUE (platform, video_id, day)
);
CREATE TABLE account_numbers (
  id INTEGER PRIMARY KEY, platform TEXT NOT NULL, day TEXT NOT NULL, followers INTEGER NOT NULL, UNIQUE (platform, day)
);
CREATE TABLE reports (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
