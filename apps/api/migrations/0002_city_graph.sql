-- OP-EVO-2026-12-05-01: Pride City Graph, provenance, Pride Passport, shared group plans,
-- integration capability registry and durable agent workflows. Additive and idempotent.

/* ------------------------------------------------------------------ */
/* Cities and neighbourhoods                                           */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}', -- other spellings used by events.city (e.g. 'Lisbon')
  country text NOT NULL CHECK (length(country) = 2),
  timezone text NOT NULL,
  locale text NOT NULL,
  currency text NOT NULL CHECK (length(currency) = 3),
  lat double precision,
  lng double precision,
  launch_status text NOT NULL DEFAULT 'development' CHECK (launch_status IN ('development','pilot','live')),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS neighborhoods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name text NOT NULL,
  lat double precision,
  lng double precision,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (city_id, slug)
);

/* ------------------------------------------------------------------ */
/* Places: public venues, businesses and cultural places only          */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('venue','bar','cafe','restaurant','club','cultural','bookshop','shop','community_center','health','park','other')),
  description text NOT NULL DEFAULT '',
  city_id uuid NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
  neighborhood_id uuid REFERENCES neighborhoods(id) ON DELETE SET NULL,
  org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  address text,               -- public venue address only
  lat double precision,       -- public venue coordinates only; never member locations
  lng double precision,
  website text,
  languages text[] NOT NULL DEFAULT '{}',
  accessibility jsonb NOT NULL DEFAULT '{}', -- only evidence-backed attributes: {"step_free":{"value":true,"evidence":"...","checked_at":"..."}}
  queer_owned boolean NOT NULL DEFAULT false,
  owner_consent_at timestamptz, -- queer-owned listing requires the owner's consent
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','closed','hidden')),
  -- provenance
  source_provider text NOT NULL DEFAULT 'openpride',
  source_id text,
  canonical_url text,
  source_attribution text,
  data_license text,
  trust_status text NOT NULL DEFAULT 'unverified' CHECK (trust_status IN ('source_verified','org_claimed','community_reported','unverified')),
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  last_checked_at timestamptz,
  next_review_at timestamptz,
  consent_status text NOT NULL DEFAULT 'not_required' CHECK (consent_status IN ('not_required','pending','granted','withdrawn')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT places_queer_owned_consent CHECK (NOT queer_owned OR owner_consent_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS places_city ON places(city_id, status);
CREATE INDEX IF NOT EXISTS places_name_trgm ON places USING gin (name gin_trgm_ops);

/* ------------------------------------------------------------------ */
/* Provenance on existing public entities (reuse equivalent columns)   */
/*  events: source_kind = provider, source_url = canonical URL,        */
/*          last_verified_at = last checked                            */
/*  resources: source_url = canonical URL, last_verified_at = checked  */
/*  organizations: website = canonical URL                             */
/* ------------------------------------------------------------------ */
ALTER TABLE events ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES cities(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS place_id uuid REFERENCES places(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS source_id text;
ALTER TABLE events ADD COLUMN IF NOT EXISTS source_attribution text;
ALTER TABLE events ADD COLUMN IF NOT EXISTS data_license text;
ALTER TABLE events ADD COLUMN IF NOT EXISTS trust_status text NOT NULL DEFAULT 'unverified';
ALTER TABLE events ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE events ADD COLUMN IF NOT EXISTS next_review_at timestamptz;
ALTER TABLE events ADD COLUMN IF NOT EXISTS consent_status text NOT NULL DEFAULT 'not_required';

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES cities(id) ON DELETE SET NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS source_provider text NOT NULL DEFAULT 'openpride';
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS source_id text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS source_attribution text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS data_license text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS trust_status text NOT NULL DEFAULT 'unverified';
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS last_checked_at timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS next_review_at timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS consent_status text NOT NULL DEFAULT 'not_required';

ALTER TABLE resources ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES cities(id) ON DELETE SET NULL;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS source_provider text NOT NULL DEFAULT 'openpride';
ALTER TABLE resources ADD COLUMN IF NOT EXISTS source_id text;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS source_attribution text;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS data_license text;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS trust_status text NOT NULL DEFAULT 'unverified';
ALTER TABLE resources ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS next_review_at timestamptz;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS consent_status text NOT NULL DEFAULT 'not_required';

DO $$ BEGIN
  ALTER TABLE events ADD CONSTRAINT events_trust_status_check CHECK (trust_status IN ('source_verified','org_claimed','community_reported','unverified'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE organizations ADD CONSTRAINT organizations_trust_status_check CHECK (trust_status IN ('source_verified','org_claimed','community_reported','unverified'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE resources ADD CONSTRAINT resources_trust_status_check CHECK (trust_status IN ('source_verified','org_claimed','community_reported','unverified'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE events ADD CONSTRAINT events_consent_status_check CHECK (consent_status IN ('not_required','pending','granted','withdrawn'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE organizations ADD CONSTRAINT organizations_consent_status_check CHECK (consent_status IN ('not_required','pending','granted','withdrawn'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE resources ADD CONSTRAINT resources_consent_status_check CHECK (consent_status IN ('not_required','pending','granted','withdrawn'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Backfill provenance from what is already known (no new claims are made).
UPDATE events SET source_id = substring(slug FROM 4), source_attribution = 'OpenParty public events API',
  trust_status = 'source_verified'
  WHERE source_kind = 'openparty' AND source_id IS NULL AND slug LIKE 'op-%';
UPDATE events SET trust_status = 'org_claimed' WHERE source_kind = 'organizer' AND org_id IS NOT NULL AND trust_status = 'unverified';
UPDATE organizations SET trust_status = CASE verification WHEN 'verified' THEN 'source_verified' WHEN 'owner_claimed' THEN 'org_claimed'
  WHEN 'community_submitted' THEN 'community_reported' ELSE 'unverified' END WHERE trust_status = 'unverified';
-- Reference resources were checked against the provider's own public website.
UPDATE resources SET trust_status = 'source_verified', source_attribution = coalesce(source_attribution, provider)
  WHERE is_demo = false AND trust_status = 'unverified';

-- One-off data fix: canonical OpenParty host is .run.
UPDATE events SET ticket_url = replace(ticket_url, 'app.openparty.fun', 'app.openparty.run') WHERE ticket_url LIKE '%app.openparty.fun%';
UPDATE events SET source_url = replace(source_url, 'app.openparty.fun', 'app.openparty.run') WHERE source_url LIKE '%app.openparty.fun%';

/* ------------------------------------------------------------------ */
/* Public graph edges (public entities only)                           */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS graph_edges (
  id bigserial PRIMARY KEY,
  from_kind text NOT NULL CHECK (from_kind IN ('city','neighborhood','place','event','organization','resource','news')),
  from_id uuid NOT NULL,
  rel text NOT NULL CHECK (rel IN ('located_in','hosted_by','organized_by','part_of','curated_by','relevant_to','supports','partner_of','public_nearby')),
  to_kind text NOT NULL CHECK (to_kind IN ('city','neighborhood','place','event','organization','resource','news')),
  to_id uuid NOT NULL,
  source text NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','import','derived','seed')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_kind, from_id, rel, to_kind, to_id)
);
CREATE INDEX IF NOT EXISTS graph_edges_to ON graph_edges(to_kind, to_id);

/* ------------------------------------------------------------------ */
/* Corrections, duplicate and stale-data reports (human review)        */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind text NOT NULL CHECK (entity_kind IN ('city','place','event','organization','resource')),
  entity_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('correction','duplicate','stale')),
  body text NOT NULL,
  duplicate_of uuid,
  reporter_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected','duplicate')),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS corrections_open ON corrections(status, created_at);

/* ------------------------------------------------------------------ */
/* Pride Passport — private by default                                 */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS passport_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  paused boolean NOT NULL DEFAULT false,
  retention_days integer CHECK (retention_days IS NULL OR retention_days BETWEEN 30 AND 3650),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS passport_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('saved','experience','note','checkin_self','milestone')),
  ref_kind text CHECK (ref_kind IN ('event','place','organization','resource','group','plan','news')),
  ref_id text,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  occurred_on date,
  -- An explicit member action; provider-verified check-ins can only come from an authenticated provider contract.
  attestation text NOT NULL DEFAULT 'self_reported' CHECK (attestation IN ('self_reported','provider_verified')),
  share_token_hash text UNIQUE,
  shared_at timestamptz,
  share_revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT passport_self_checkin CHECK (kind <> 'checkin_self' OR attestation = 'self_reported')
);
CREATE INDEX IF NOT EXISTS passport_user ON passport_entries(user_id, created_at DESC);

/* ------------------------------------------------------------------ */
/* Shared group plans (extend plans / plan_members)                    */
/* ------------------------------------------------------------------ */
ALTER TABLE plans ADD COLUMN IF NOT EXISTS ends_on date;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES cities(id) ON DELETE SET NULL;
ALTER TABLE plan_members ADD COLUMN IF NOT EXISTS show_profile boolean NOT NULL DEFAULT false;
ALTER TABLE plan_members ADD COLUMN IF NOT EXISTS show_attendance boolean NOT NULL DEFAULT false;
ALTER TABLE plan_members ADD COLUMN IF NOT EXISTS joined_via text NOT NULL DEFAULT 'account_invite';
ALTER TABLE plan_members ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('event','place','note')),
  ref_id uuid,
  note text NOT NULL DEFAULT '',
  starts_at timestamptz,
  ends_at timestamptz,
  position integer NOT NULL DEFAULT 0,
  added_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plan_items_ref CHECK ((kind = 'note') OR ref_id IS NOT NULL),
  CONSTRAINT plan_items_time CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS plan_items_plan ON plan_items(plan_id, position);

CREATE TABLE IF NOT EXISTS plan_votes (
  plan_item_id uuid NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_item_id, user_id)
);

CREATE TABLE IF NOT EXISTS plan_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL, -- sha256 of the link token; raw token is never stored
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  max_uses integer NOT NULL DEFAULT 10 CHECK (max_uses BETWEEN 1 AND 50),
  uses integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

/* ------------------------------------------------------------------ */
/* Integration capability registry                                     */
/* ------------------------------------------------------------------ */
ALTER TABLE integrations DROP CONSTRAINT IF EXISTS integrations_status_check;
ALTER TABLE integrations ADD CONSTRAINT integrations_status_check CHECK (status IN ('available','partial','unavailable','not_configured','degraded'));

CREATE TABLE IF NOT EXISTS integration_capabilities (
  app text NOT NULL,
  capability text NOT NULL,
  status text NOT NULL CHECK (status IN ('available','partial','unavailable','not_configured','degraded')),
  detail text NOT NULL DEFAULT '',
  last_success_at timestamptz,
  last_error text,
  contract_url text,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app, capability)
);

/* ------------------------------------------------------------------ */
/* Durable agent workflows                                             */
/* ------------------------------------------------------------------ */
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS workflow text;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS input jsonb NOT NULL DEFAULT '{}';
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS output jsonb NOT NULL DEFAULT '{}';
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS idempotency_key text;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 3;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS budget jsonb NOT NULL DEFAULT '{"maxAiCalls":2,"maxToolCalls":20}';
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS usage jsonb NOT NULL DEFAULT '{"aiCalls":0,"toolCalls":0}';
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS lease_until timestamptz; -- execution lease; expired lease means the run can be resumed
DO $$ BEGIN
  ALTER TABLE agent_runs ADD CONSTRAINT agent_runs_state_check CHECK (state IS NULL OR state IN ('planning','awaiting_confirmation','executing','verifying','completed','failed','cancelled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS agent_runs_idem ON agent_runs(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS agent_steps (
  id bigserial PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  seq integer NOT NULL,
  phase text NOT NULL CHECK (phase IN ('plan','execute','verify')),
  tool text NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','succeeded','failed','skipped')),
  requires_confirmation boolean NOT NULL DEFAULT false,
  input jsonb NOT NULL DEFAULT '{}',
  output jsonb,
  idempotency_key text UNIQUE,
  attempts integer NOT NULL DEFAULT 0,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  UNIQUE (run_id, seq)
);
