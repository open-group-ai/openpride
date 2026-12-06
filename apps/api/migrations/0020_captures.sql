-- OP-EVO-2026-12-07-01 §2: capture and continuation contract (v1).
-- A capture is a member's private, short-lived intake of one public event link. The server is the source of truth.
CREATE TABLE IF NOT EXISTS captures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contract_version int NOT NULL DEFAULT 1,
  url text NOT NULL,
  url_host text NOT NULL,
  state text NOT NULL CHECK (state IN ('matched', 'draft', 'manual', 'confirmed')),
  event_id uuid REFERENCES events(id) ON DELETE SET NULL,
  draft jsonb NOT NULL DEFAULT '{}',
  missing text[] NOT NULL DEFAULT '{}',
  evidence jsonb NOT NULL DEFAULT '[]',
  revision int NOT NULL DEFAULT 1,
  resume_hash text UNIQUE,
  resume_expires_at timestamptz,
  confirm_key text,
  receipt jsonb,
  source_surface text NOT NULL DEFAULT 'web' CHECK (source_surface IN ('web', 'ios', 'android', 'chrome', 'share_target', 'concierge')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS captures_owner ON captures(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS captures_expiry ON captures(expires_at);
