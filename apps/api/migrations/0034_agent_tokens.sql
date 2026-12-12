-- Member-issued agent (MCP) access tokens: scoped, expiring, revocable; only the hash is stored.
CREATE TABLE IF NOT EXISTS agent_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  prefix text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['member:read'],
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz,
  use_count integer NOT NULL DEFAULT 0,
  revoked_at timestamptz,
  CONSTRAINT agent_tokens_scopes_check CHECK (scopes <@ ARRAY['public:read','member:read']::text[] AND cardinality(scopes) > 0)
);
CREATE INDEX IF NOT EXISTS agent_tokens_user_idx ON agent_tokens(user_id) WHERE revoked_at IS NULL;
