-- OP-EVO-2026-12-06-01 §2.4 partner outcomes: measured detail views (aggregate counts only, no user data),
-- recurring event series and faster org audit lookups.
CREATE TABLE IF NOT EXISTS event_views_daily (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  day date NOT NULL,
  views integer NOT NULL DEFAULT 0 CHECK (views >= 0),
  PRIMARY KEY (event_id, day)
);
ALTER TABLE events ADD COLUMN IF NOT EXISTS series_id uuid;
CREATE INDEX IF NOT EXISTS events_series ON events(series_id) WHERE series_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS events_org_starts ON events(org_id, starts_at) WHERE org_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_target ON audit_events(target_kind, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS corrections_entity ON corrections(entity_kind, entity_id) WHERE status = 'open';
