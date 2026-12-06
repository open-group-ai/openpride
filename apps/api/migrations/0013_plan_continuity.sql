-- OP-EVO-2026-12-06-02 B1: plan continuity.
-- Every material change to an event's published facts bumps events.revision and records a
-- revision row (public fields only). Plan items remember the last revision the plan owner
-- acknowledged, so a plan can show what changed and offer a replacement without losing notes or votes.
-- Additive only: existing rows keep working with revision 1.

ALTER TABLE events ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS event_revisions (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  -- {"field": [before, after]} for public material fields only (never address_private).
  changes jsonb NOT NULL,
  PRIMARY KEY (event_id, revision)
);

CREATE OR REPLACE FUNCTION events_track_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ch jsonb := '{}'::jsonb;
BEGIN
  IF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN ch := ch || jsonb_build_object('starts_at', jsonb_build_array(OLD.starts_at, NEW.starts_at)); END IF;
  IF NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN ch := ch || jsonb_build_object('ends_at', jsonb_build_array(OLD.ends_at, NEW.ends_at)); END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status <> 'draft' THEN ch := ch || jsonb_build_object('status', jsonb_build_array(OLD.status, NEW.status)); END IF;
  IF NEW.venue_name IS DISTINCT FROM OLD.venue_name THEN ch := ch || jsonb_build_object('venue_name', jsonb_build_array(OLD.venue_name, NEW.venue_name)); END IF;
  IF NEW.city IS DISTINCT FROM OLD.city THEN ch := ch || jsonb_build_object('city', jsonb_build_array(OLD.city, NEW.city)); END IF;
  IF (NEW.lat IS DISTINCT FROM OLD.lat OR NEW.lng IS DISTINCT FROM OLD.lng) AND NOT (ch ? 'venue_name') THEN ch := ch || jsonb_build_object('location', jsonb_build_array(null, null)); END IF;
  IF NEW.is_free IS DISTINCT FROM OLD.is_free OR NEW.cost_min IS DISTINCT FROM OLD.cost_min THEN
    ch := ch || jsonb_build_object('cost', jsonb_build_array(CASE WHEN OLD.is_free THEN 0 ELSE OLD.cost_min END, CASE WHEN NEW.is_free THEN 0 ELSE NEW.cost_min END));
  END IF;
  IF ch <> '{}'::jsonb THEN
    NEW.revision := OLD.revision + 1;
    INSERT INTO event_revisions(event_id, revision, changes) VALUES (NEW.id, NEW.revision, ch) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS events_track_revision ON events;
CREATE TRIGGER events_track_revision BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION events_track_revision();

ALTER TABLE plan_items ADD COLUMN IF NOT EXISTS ack_revision integer;
ALTER TABLE plan_items ADD COLUMN IF NOT EXISTS ack_at timestamptz;
UPDATE plan_items i SET ack_revision = e.revision, ack_at = now() FROM events e WHERE i.kind = 'event' AND e.id = i.ref_id AND i.ack_revision IS NULL;

ALTER TABLE plans ADD COLUMN IF NOT EXISTS travel_buffer_min smallint NOT NULL DEFAULT 15 CHECK (travel_buffer_min BETWEEN 0 AND 240);

-- Opt-in change alerts per plan and participant (absence = off; deleting the row is the per-plan mute).
CREATE TABLE IF NOT EXISTS plan_alert_subs (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id)
);

-- Deduplicate plan change notices through the existing delivery ledger.
ALTER TABLE alert_deliveries DROP CONSTRAINT IF EXISTS alert_deliveries_kind_check;
ALTER TABLE alert_deliveries ADD CONSTRAINT alert_deliveries_kind_check CHECK (kind IN ('event.reminder','digest','plan.event_changed'));
