-- OP-EVO-2026-12-09-03 §3 (batch B): one event, distinct ways to attend, and a private per-member choice.
-- Additive and backward compatible: an event without option rows keeps behaving exactly as before (derived format
-- `in_person` when it has a venue, else `unknown`). No room link, credential or seat is ever stored here.

CREATE TABLE IF NOT EXISTS event_attendance_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('in_person', 'online')),
  -- Registration as the host states it. `walk_in` only makes sense in person; unknown stays unknown.
  registration text NOT NULL DEFAULT 'unknown' CHECK (registration IN ('required', 'optional', 'walk_in', 'unknown')),
  -- Public page where the host takes registrations (validated by the meeting-link policy; never a join link).
  action_url text CHECK (action_url IS NULL OR (action_url ~ '^https://' AND length(action_url) <= 2048)),
  cutoff_at timestamptz,
  cutoff_tz text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled', 'full', 'closed')),
  price_status text NOT NULL DEFAULT 'unknown' CHECK (price_status IN ('free', 'paid', 'unknown')),
  cost_min numeric(10,2) CHECK (cost_min IS NULL OR cost_min >= 0),
  currency text CHECK (currency IS NULL OR length(currency) = 3),
  language text CHECK (language IS NULL OR length(language) BETWEEN 2 AND 12),
  accessibility text[] NOT NULL DEFAULT '{}',
  -- Host-verified access or region limits, stated exactly (never inferred from IP, language or identity).
  access_note text CHECK (access_note IS NULL OR length(access_note) <= 280),
  source text NOT NULL DEFAULT 'organizer' CHECK (source IN ('organizer', 'import', 'staff')),
  checked_at timestamptz,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, mode),
  CHECK (registration <> 'walk_in' OR mode = 'in_person'),
  CHECK (cutoff_at IS NULL OR registration IN ('required', 'optional')),
  CHECK (cutoff_tz IS NULL OR cutoff_at IS NOT NULL),
  CHECK (price_status = 'paid' OR cost_min IS NULL)
);
CREATE INDEX IF NOT EXISTS event_attendance_options_mode ON event_attendance_options(mode, status, event_id);

-- A member's private note of which option they intend to use. Owner-only: never shown to hosts, other members,
-- counts, analytics or exports of anyone else. `seen` keeps the option facts the member last saw, so a later change
-- (cancelled online option, moved cutoff) can be described exactly.
CREATE TABLE IF NOT EXISTS event_option_choices (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('in_person', 'online')),
  seen jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id)
);
