-- When an occurrence first became published. Saved-search delivery uses it as its cursor, so a draft created before
-- a search was saved and published afterwards still produces one private update. Additive and backfilled.
ALTER TABLE events ADD COLUMN IF NOT EXISTS published_at timestamptz;
UPDATE events SET published_at = created_at WHERE published_at IS NULL AND status IN ('published', 'cancelled');

CREATE OR REPLACE FUNCTION events_track_published() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.published_at IS NULL
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS events_track_published ON events;
CREATE TRIGGER events_track_published BEFORE INSERT OR UPDATE OF status ON events FOR EACH ROW EXECUTE FUNCTION events_track_published();
CREATE INDEX IF NOT EXISTS events_published_at ON events(published_at) WHERE status = 'published';
