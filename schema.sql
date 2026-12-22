CREATE TABLE IF NOT EXISTS mutts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  client_request_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_mutts_created_at ON mutts (created_at DESC, id DESC);

-- R5 (idempotent POST). Fresh DBs get the column/index here; existing DBs: run migrations/0002_client_request_id.sql once.
CREATE UNIQUE INDEX IF NOT EXISTS idx_mutts_name_crid ON mutts (name, client_request_id) WHERE client_request_id IS NOT NULL;
