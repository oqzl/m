CREATE TABLE IF NOT EXISTS mutts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mutts_created_at ON mutts (created_at DESC, id DESC);

-- R5 (idempotent POST). Existing DBs: run migrations/0002_client_request_id.sql once.
