-- OP-EVO-2026-12-06-01 §2.1: source import pipeline (preview → commit → rollback) with immutable
-- per-record provenance. Additive and idempotent.

ALTER TABLE events ADD COLUMN IF NOT EXISTS graph_source_id uuid REFERENCES graph_sources(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS import_batch_id uuid;
ALTER TABLE events ADD COLUMN IF NOT EXISTS first_seen_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS events_source_record ON events(graph_source_id, source_id) WHERE graph_source_id IS NOT NULL AND source_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES graph_sources(id) ON DELETE CASCADE,
  city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'preview' CHECK (status IN ('preview','committed','rolled_back','expired')),
  input_kind text NOT NULL CHECK (input_kind IN ('ics','csv')),
  rows jsonb NOT NULL DEFAULT '[]',     -- normalized rows with planned action
  results jsonb NOT NULL DEFAULT '[]',  -- per-row outcome after commit (event id, previous snapshot for updates)
  summary jsonb NOT NULL DEFAULT '{}',
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  committed_by uuid REFERENCES users(id),
  committed_at timestamptz,
  rolled_back_by uuid REFERENCES users(id),
  rolled_back_at timestamptz
);
CREATE INDEX IF NOT EXISTS import_batches_source ON import_batches(source_id, created_at DESC);
