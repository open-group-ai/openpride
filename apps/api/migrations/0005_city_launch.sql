-- OP-EVO-2026-12-06-01 §2.1: City Launch Studio — source registry, accountable city stewards and
-- claim revocation. Additive and idempotent; no existing data is changed.

/* ------------------------------------------------------------------ */
/* Source registry: every feed/partner/dataset that supplies records   */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS graph_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid REFERENCES cities(id) ON DELETE SET NULL, -- NULL = national/global source
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('official_api','partner_feed','rss','ics','csv','manual','osm','municipal_dataset')),
  owner text NOT NULL,                       -- accountable provider/owner (organization or institution name)
  owner_org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  canonical_url text NOT NULL,
  geography text NOT NULL DEFAULT '',
  language text NOT NULL DEFAULT '',
  allowed_fields text[] NOT NULL DEFAULT '{}',
  license text NOT NULL DEFAULT '',
  license_url text,
  terms_reviewed_at timestamptz,             -- set only by a human reviewer
  terms_reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  refresh_policy text NOT NULL DEFAULT 'manual' CHECK (refresh_policy IN ('manual','daily','weekly','monthly')),
  retention_days integer NOT NULL DEFAULT 365 CHECK (retention_days BETWEEN 1 AND 3650),
  attribution text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,     -- kill switch
  disabled_reason text,
  health text NOT NULL DEFAULT 'unknown' CHECK (health IN ('unknown','ok','degraded','failing')),
  last_success_at timestamptz,
  last_error text,
  is_demo boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS graph_sources_city ON graph_sources(city_id, enabled);

/* ------------------------------------------------------------------ */
/* Accountable local partners / moderators for a city                  */
/* ------------------------------------------------------------------ */
CREATE TABLE IF NOT EXISTS city_stewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('partner','moderator')),
  note text NOT NULL DEFAULT '',
  appointed_by uuid NOT NULL REFERENCES users(id),
  appointed_at timestamptz NOT NULL DEFAULT now(),
  revoked_by uuid REFERENCES users(id),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS city_stewards_active ON city_stewards(city_id, user_id, role) WHERE revoked_at IS NULL;

/* ------------------------------------------------------------------ */
/* Claims can be revoked after approval                                */
/* ------------------------------------------------------------------ */
ALTER TABLE org_claims ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
ALTER TABLE org_claims ADD COLUMN IF NOT EXISTS revoked_by uuid REFERENCES users(id);
ALTER TABLE org_claims DROP CONSTRAINT IF EXISTS org_claims_status_check;
ALTER TABLE org_claims ADD CONSTRAINT org_claims_status_check CHECK (status IN ('open','approved','rejected','revoked'));
