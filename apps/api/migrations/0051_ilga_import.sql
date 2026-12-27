ALTER TABLE import_batches DROP CONSTRAINT IF EXISTS import_batches_input_kind_check;
ALTER TABLE import_batches ADD CONSTRAINT import_batches_input_kind_check CHECK (input_kind IN ('ics','csv','agendalx','eventbrite','google_calendar','jsonld','ticketmaster','ilga'));
