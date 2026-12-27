-- QA 2026-12-26 R3-O02. Staff can close a suggested public link, and stop taking links from a site.
-- Additive and tolerated by the previous binary: every new column has a safe default.
ALTER TABLE source_suggestions ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'listed', 'dismissed', 'blocked'));
ALTER TABLE source_suggestions ADD COLUMN IF NOT EXISTS decided_at timestamptz;
ALTER TABLE source_suggestions ADD COLUMN IF NOT EXISTS host text GENERATED ALWAYS AS (split_part(split_part(public_url, '://', 2), '/', 1)) STORED;
CREATE INDEX IF NOT EXISTS source_suggestions_blocked_host ON source_suggestions(host) WHERE status = 'blocked';
-- Only the day is kept, so the time of a suggestion cannot be matched to anyone's activity.
ALTER TABLE source_suggestions ALTER COLUMN submitted_at SET DEFAULT date_trunc('day', now());
UPDATE source_suggestions SET submitted_at = date_trunc('day', submitted_at);
