-- OP-EVO-2026-12-09-01 §3/§4: field-level "Before you go" evidence for a specific event.
-- Venue-level claims stay on places.accessibility and are never copied here: a venue's general
-- accessibility cannot establish how a particular event is set up. Forward-only, idempotent.
CREATE TABLE IF NOT EXISTS event_practical_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  field text NOT NULL CHECK (field IN ('step_free','accessible_toilet','seating','quiet_space','captions','sign_language')),
  value text NOT NULL CHECK (value IN ('yes','no','partial')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  -- 'organizer' = attestation by an authorized event editor; otherwise an approved source registry provider key.
  provider text NOT NULL DEFAULT 'organizer',
  record_id text,
  source_label text NOT NULL,
  source_url text,
  observed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  review_state text NOT NULL DEFAULT 'approved' CHECK (review_state IN ('pending','approved','disputed','withdrawn')),
  revision integer NOT NULL DEFAULT 1,
  -- Set when a moderator decides; an organizer edit can then no longer self-approve (it goes back to review).
  moderated_at timestamptz,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, field, provider)
);
CREATE INDEX IF NOT EXISTS event_practical_facts_event ON event_practical_facts(event_id);
CREATE INDEX IF NOT EXISTS event_practical_facts_review ON event_practical_facts(review_state) WHERE review_state <> 'approved';
-- Rollback switch (existing operator flags): off hides practical evidence and the shortlist on every surface.
INSERT INTO feature_flags(key, enabled, note) VALUES ('practical_facts', true, 'Before-you-go evidence, compare and shortlist; off = hidden everywhere')
  ON CONFLICT (key) DO NOTHING;
