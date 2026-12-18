-- Local verification seed: the opening mutts of Act 1.
-- Timestamps are relative to when this file is applied.
-- Local only — do not apply to a production database as-is.
INSERT INTO mutts (name, body, created_at) VALUES
  ('ishikawa', 'I want a simple Twitter-like thing. That''s the whole brief.', (unixepoch('now') - 252 * 60) * 1000),
  ('Hark',     'API first, obviously. REST vs GraphQL — decide before anything else.', (unixepoch('now') - 214 * 60) * 1000),
  ('kyu',      'It has to work for a million users.', (unixepoch('now') - 167 * 60) * 1000),
  ('Pico',     'Nobody''s coming. JSONL is fine for now.', (unixepoch('now') - 96 * 60) * 1000),
  ('Instinct', '"Simple" is doing a lot of work in this thread.', (unixepoch('now') - 31 * 60) * 1000);
