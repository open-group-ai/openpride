-- OP-EVO-2026-12-06-02 C/B2: Agenda Cultural de Lisboa (AgendaLX JSON) as an import format, and per-link
-- field mismatches between a merged source listing and our event (start, venue, price, cancelled). Additive.
ALTER TABLE import_batches DROP CONSTRAINT IF EXISTS import_batches_input_kind_check;
ALTER TABLE import_batches ADD CONSTRAINT import_batches_input_kind_check CHECK (input_kind IN ('ics','csv','agendalx'));
ALTER TABLE event_source_links ADD COLUMN IF NOT EXISTS mismatch jsonb NOT NULL DEFAULT '[]';
ALTER TABLE event_source_links ADD COLUMN IF NOT EXISTS mismatch_checked_at timestamptz;
CREATE INDEX IF NOT EXISTS event_source_links_mismatch ON event_source_links(event_id) WHERE mismatch <> '[]'::jsonb;
