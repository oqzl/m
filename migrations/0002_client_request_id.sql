-- R5: optional idempotency key. Additive; existing rows keep NULL.
ALTER TABLE mutts ADD COLUMN client_request_id TEXT;
-- Partial unique index: NULLs never collide; enforced by the DB, so concurrent duplicates yield one row.
CREATE UNIQUE INDEX IF NOT EXISTS idx_mutts_name_crid ON mutts (name, client_request_id) WHERE client_request_id IS NOT NULL;
