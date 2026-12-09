-- OP-EVO-2026-12-09-03 §3 Geography: an online-only occurrence has no physical destination. City and country become
-- nullable instead of carrying a placeholder or a false host city. Physical fields must be absent together with the city,
-- and city/country are set or cleared together. Existing rows are untouched (all have both). Old clients that assume a
-- venue never receive these rows: the API withholds them unless the client sends `x-op-geo: optional`.
ALTER TABLE events ALTER COLUMN city DROP NOT NULL;
ALTER TABLE events ALTER COLUMN country DROP NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_geo_pair') THEN
    ALTER TABLE events ADD CONSTRAINT events_geo_pair CHECK ((city IS NULL) = (country IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_online_no_place') THEN
    ALTER TABLE events ADD CONSTRAINT events_online_no_place CHECK (city IS NOT NULL OR (venue_name IS NULL AND lat IS NULL AND lng IS NULL AND address_private IS NULL AND city_id IS NULL));
  END IF;
END $$;
