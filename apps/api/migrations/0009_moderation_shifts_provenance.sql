-- OP-EVO-2026-12-06-01 third pass: moderation gaps (§2.5), volunteer shift limits (§2.4),
-- cross-source provenance and stale auto-hide (§2.1). Additive and idempotent.

-- §2.5 Groups and organizations can be hidden by a moderator (reversible on appeal).
ALTER TABLE groups ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
-- State before a moderation action, so an overturned appeal restores it exactly.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS restore jsonb;
-- One appeal per decision per member; one open report per reporter and target.
CREATE UNIQUE INDEX IF NOT EXISTS appeals_one_per_user ON appeals(report_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS reports_one_open_per_reporter ON reports(reporter_id, target_kind, target_id)
  WHERE status = 'open' AND reporter_id IS NOT NULL;

-- §2.4 Per-event cap on shifts per volunteer (NULL = no cap). Overlapping shifts are always refused.
ALTER TABLE events ADD COLUMN IF NOT EXISTS volunteer_shift_cap smallint CHECK (volunteer_shift_cap IS NULL OR volunteer_shift_cap BETWEEN 1 AND 20);

-- §2.1 Other sources that list the same event: merged without losing their provenance.
CREATE TABLE IF NOT EXISTS event_source_links (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  graph_source_id uuid NOT NULL REFERENCES graph_sources(id) ON DELETE CASCADE,
  source_record_id text NOT NULL,
  source_url text,
  import_batch_id uuid,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (graph_source_id, source_record_id)
);
CREATE INDEX IF NOT EXISTS event_source_links_event ON event_source_links(event_id);

-- §2.1 Imported events no longer confirmed by an enabled source are unlisted, not deleted.
ALTER TABLE events ADD COLUMN IF NOT EXISTS stale_hidden_at timestamptz;
