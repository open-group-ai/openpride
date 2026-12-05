-- OP-EVO-2026-12-06-01 §2.1: scheduled source refresh. Sources with a daily/weekly/monthly refresh policy are
-- re-fetched automatically; unchanged records are confirmed (freshness), changes wait for human review. Additive.
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS last_refresh_at timestamptz;
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS last_refresh jsonb;
