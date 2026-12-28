-- QA 2026-12-26 O02. A member can ask the organiser to confirm one access detail of an event.
-- The organiser sees the question and never who asked. A row lives until the answer, or until the event starts.
-- Additive: the previous binary never reads this table.
CREATE TABLE IF NOT EXISTS event_access_questions (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  field text NOT NULL CHECK (field IN ('step_free','accessible_toilet','seating','quiet_space','captions','sign_language')),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Only the day is kept, so a question cannot be matched to the time someone opened the page.
  asked_on date NOT NULL DEFAULT current_date,
  PRIMARY KEY (event_id, field, user_id)
);
CREATE INDEX IF NOT EXISTS event_access_questions_user ON event_access_questions(user_id);
