-- OP-EVO-2026-12-06-01 §2.1/§2.4: partner team invitations. A teammate is never added without accepting,
-- and inviting reveals nothing about whether an email has an account. Additive.
CREATE TABLE IF NOT EXISTS org_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','editor','volunteer_lead')),
  invited_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  accepted_at timestamptz,
  declined_at timestamptz,
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS org_invites_one_open ON org_invites(org_id, email) WHERE accepted_at IS NULL AND declined_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS org_invites_email ON org_invites(email) WHERE accepted_at IS NULL AND declined_at IS NULL AND revoked_at IS NULL;
