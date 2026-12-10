-- OP-EVO-2026-12-10-01 §3.2: private saved searches, distinct from series follows. Additive.
-- Stored filters are structured and coarse only: city, time window, category, attendance mode and optional budget.
-- No free text, identity traits, precise location, personal needs, group membership or private notes are stored.
CREATE TABLE IF NOT EXISTS saved_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city text CHECK (city IS NULL OR length(city) BETWEEN 1 AND 80),
  window_days integer NOT NULL DEFAULT 30 CHECK (window_days IN (7, 14, 30, 60)),
  category text CHECK (category IS NULL OR length(category) <= 40),
  attend text CHECK (attend IS NULL OR attend IN ('online', 'in_person', 'hybrid')),
  free boolean NOT NULL DEFAULT false,
  max_cost numeric(10,2) CHECK (max_cost IS NULL OR max_cost >= 0),
  locale text NOT NULL DEFAULT 'en' CHECK (length(locale) BETWEEN 2 AND 12),
  timezone text NOT NULL DEFAULT 'Europe/Lisbon' CHECK (length(timezone) BETWEEN 1 AND 64),
  alerts text NOT NULL DEFAULT 'in_app' CHECK (alerts IN ('in_app', 'none')),
  paused_at timestamptz,
  expires_at timestamptz NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- A search needs a place unless it is online-only; free and a budget cap are mutually exclusive.
  CHECK (city IS NOT NULL OR attend = 'online'),
  CHECK (NOT (free AND max_cost IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS saved_searches_user ON saved_searches(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS saved_searches_active ON saved_searches(expires_at) WHERE paused_at IS NULL AND alerts <> 'none';

-- Minimal, auditable delivery result: one row per search, occurrence and meaningful revision. The unique key makes
-- retries and concurrent workers deliver at most once. No member-level demand export reads this table.
CREATE TABLE IF NOT EXISTS saved_search_deliveries (
  delivery_key text PRIMARY KEY,
  search_id uuid NOT NULL REFERENCES saved_searches(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  event_revision integer NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('delivered', 'skipped')),
  reason text CHECK (reason IS NULL OR length(reason) <= 40),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_search_deliveries_search ON saved_search_deliveries(search_id, created_at DESC);
