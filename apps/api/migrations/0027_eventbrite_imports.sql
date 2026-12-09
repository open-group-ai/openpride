-- OP-EVO-2026-12-09-03 §4 (batch C): Eventbrite organization listings go through the same preview → review → commit path.
ALTER TABLE import_batches DROP CONSTRAINT IF EXISTS import_batches_input_kind_check;
ALTER TABLE import_batches ADD CONSTRAINT import_batches_input_kind_check CHECK (input_kind IN ('ics','csv','agendalx','eventbrite'));
