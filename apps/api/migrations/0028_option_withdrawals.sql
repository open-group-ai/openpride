-- OP-EVO-2026-12-09-03 §3 Attendance/Evidence: an option's withdrawal history is kept apart from its current
-- availability, so "withdrawn" is distinguishable from "never supplied" and a re-added option continues its revision
-- (a member who chose it sees the change instead of the field silently reappearing). Public facts only: no room link,
-- credential, seat or member choice is ever stored here.
CREATE TABLE IF NOT EXISTS event_option_withdrawals (
  id bigserial PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('in_person', 'online')),
  prior jsonb NOT NULL DEFAULT '{}'::jsonb,
  prior_revision integer NOT NULL,
  source text NOT NULL CHECK (source IN ('organizer', 'import', 'staff')),
  withdrawn_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS event_option_withdrawals_event ON event_option_withdrawals(event_id, mode, withdrawn_at DESC);
