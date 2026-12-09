-- OP-EVO-2026-12-09-02 §2–3: recurring series identity, explicit price status and private series follows.
-- Additive and backward compatible: existing event ids, slugs, plan references, RSVP limits and source UIDs are kept.

-- 1. Series: an opaque public id distinct from any event/draft id; provider keys namespaced by source.
CREATE TABLE IF NOT EXISTS event_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id text NOT NULL UNIQUE DEFAULT ('s' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)),
  graph_source_id uuid REFERENCES graph_sources(id) ON DELETE SET NULL,
  provider_key text CHECK (provider_key IS NULL OR length(provider_key) BETWEEN 1 AND 300),
  org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  timezone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS event_series_provider ON event_series(graph_source_id, provider_key)
  WHERE graph_source_id IS NOT NULL AND provider_key IS NOT NULL;

-- Collision audit before backfill: legacy repeat-draft series ids become series rows (same uuid, new public id).
INSERT INTO event_series(id, org_id, title, timezone)
SELECT DISTINCT ON (e.series_id) e.series_id, e.org_id, e.title, e.timezone FROM events e
 WHERE e.series_id IS NOT NULL ORDER BY e.series_id, e.starts_at
ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_series_fk') THEN
    ALTER TABLE events ADD CONSTRAINT events_series_fk FOREIGN KEY (series_id) REFERENCES event_series(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2. Slot identity: the ORIGINAL recurrence instant, independent of the mutable start. One row per slot per series.
ALTER TABLE events ADD COLUMN IF NOT EXISTS original_start timestamptz;
ALTER TABLE events ADD COLUMN IF NOT EXISTS all_day boolean NOT NULL DEFAULT false;
-- Ambiguous legacy matches (two rows already claiming one slot) are left NULL for review instead of failing the index.
CREATE UNIQUE INDEX IF NOT EXISTS events_series_slot ON events(series_id, original_start) WHERE series_id IS NOT NULL AND original_start IS NOT NULL;
CREATE INDEX IF NOT EXISTS events_series_starts ON events(series_id, starts_at, id) WHERE series_id IS NOT NULL;

-- 3. Explicit price status. Only affirmative evidence is 'free'. is_free stays a truthful boolean for older clients:
--    unknown → is_free = false with cost_min NULL (older clients show no price rather than "Free").
ALTER TABLE events ADD COLUMN IF NOT EXISTS price_status text CHECK (price_status IN ('free', 'paid', 'unknown'));
-- Backfill only what provenance supports. Imported "free" rows without a reviewed price source become unknown.
UPDATE events e SET price_status = CASE
    WHEN coalesce(e.cost_min, 0) > 0 THEN 'paid'
    WHEN e.is_free AND e.source_kind IS DISTINCT FROM 'import' AND e.source_kind IS DISTINCT FROM 'openparty' THEN 'free'
    WHEN e.is_free AND e.source_kind = 'import' AND EXISTS (SELECT 1 FROM import_batches b WHERE b.id = e.import_batch_id AND b.input_kind = 'agendalx') THEN 'free'
    ELSE 'unknown' END
 WHERE e.price_status IS NULL;
UPDATE events SET is_free = false WHERE price_status = 'unknown' AND is_free;

CREATE OR REPLACE FUNCTION events_price_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Writers that do not know about price_status (organizer form, partner drafts, older code) keep working:
  -- derive it from what they wrote. An explicit price_status wins and the boolean is kept consistent with it.
  IF TG_OP = 'INSERT' AND NEW.price_status IS NULL
     OR TG_OP = 'UPDATE' AND NEW.price_status IS NOT DISTINCT FROM OLD.price_status
        AND (NEW.is_free IS DISTINCT FROM OLD.is_free OR NEW.cost_min IS DISTINCT FROM OLD.cost_min) THEN
    NEW.price_status := CASE WHEN coalesce(NEW.cost_min, 0) > 0 THEN 'paid' WHEN NEW.is_free THEN 'free'
                             WHEN NEW.cost_min = 0 THEN 'free' ELSE 'unknown' END;
  END IF;
  NEW.is_free := (NEW.price_status = 'free');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS events_price_status ON events;
CREATE TRIGGER events_price_status BEFORE INSERT OR UPDATE ON events FOR EACH ROW EXECUTE FUNCTION events_price_status();
ALTER TABLE events ALTER COLUMN price_status SET NOT NULL;

-- 4. Private series follows: member, series, created time and explicit alert choice only. No counts are ever exposed.
CREATE TABLE IF NOT EXISTS series_follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES event_series(id) ON DELETE CASCADE,
  alerts text NOT NULL DEFAULT 'in_app' CHECK (alerts IN ('in_app', 'none')),
  muted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_id)
);
CREATE INDEX IF NOT EXISTS series_follows_series ON series_follows(series_id) WHERE muted_at IS NULL AND alerts <> 'none';

-- 5. Source revision (iCalendar SEQUENCE) per stored slot: an older revision delivered later never overwrites a newer one.
ALTER TABLE events ADD COLUMN IF NOT EXISTS source_sequence integer;
