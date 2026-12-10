-- OP-EVO-2026-12-10-01 §2 Publication controls: editorial eligibility is separated from summarisation.
-- New and changed items enter 'pending' and only reach public surfaces after an explicit publish decision.
-- Syndicated copies point at one lead (duplicate_of) so feeds show one card per story while alternative sources stay reachable.
-- Every decision is kept in news_decisions (reversible, auditable). Additive: existing rows keep their status until the
-- bounded backfill (scripts/news-backfill) re-reviews them.
ALTER TABLE news_items DROP CONSTRAINT IF EXISTS news_items_status_check;
ALTER TABLE news_items ADD CONSTRAINT news_items_status_check CHECK (status IN ('pending','published','review','retracted'));
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS canonical_url text;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS duplicate_of uuid REFERENCES news_items(id) ON DELETE SET NULL;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS hold_reason text;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
CREATE INDEX IF NOT EXISTS news_items_pending ON news_items(published_at DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS news_items_canonical ON news_items(canonical_url);
CREATE INDEX IF NOT EXISTS news_items_duplicate_of ON news_items(duplicate_of) WHERE duplicate_of IS NOT NULL;
CREATE TABLE IF NOT EXISTS news_decisions (
  id bigserial PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES news_items(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('publish','hold','duplicate','restore','retract','pending')),
  reason text NOT NULL,
  actor text NOT NULL DEFAULT 'system',
  prior_status text,
  run_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS news_decisions_item ON news_decisions(item_id, created_at DESC);
