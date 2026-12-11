-- Task 2026-12-10 §4: read-only Google Calendar feeds go through the same preview → review → commit → rollback path.
-- The incremental sync cursor advances only when a reviewed batch is committed, so an abandoned preview never skips changes.
ALTER TABLE import_batches DROP CONSTRAINT IF EXISTS import_batches_input_kind_check;
ALTER TABLE import_batches ADD CONSTRAINT import_batches_input_kind_check CHECK (input_kind IN ('ics','csv','agendalx','eventbrite','google_calendar'));
ALTER TABLE import_batches ADD COLUMN IF NOT EXISTS sync_cursor text;
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS sync_cursor text;
