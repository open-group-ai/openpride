-- OP-EVO-2026-12-06-02 B2: organizer review queue with reversible, audited batches.
-- A batch is one organizer action (bulk confirm, or applying a member correction). Each change keeps the exact
-- before/after values so it can be undone, and undo refuses if the listing changed since.
CREATE TABLE IF NOT EXISTS listing_review_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('confirm','correction')),
  correction_id uuid REFERENCES corrections(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  undone_at timestamptz,
  undone_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS listing_review_batches_org ON listing_review_batches(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS listing_review_changes (
  batch_id uuid NOT NULL REFERENCES listing_review_batches(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  before jsonb NOT NULL,
  after jsonb NOT NULL,
  PRIMARY KEY (batch_id, event_id)
);

-- Organizers can dispute a member correction; it then stays open for moderators with the organizer's note.
ALTER TABLE corrections ADD COLUMN IF NOT EXISTS organizer_note text;
ALTER TABLE corrections ADD COLUMN IF NOT EXISTS organizer_noted_at timestamptz;
