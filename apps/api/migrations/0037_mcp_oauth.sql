-- OAuth 2.1 (authorization code + PKCE S256) for MCP clients. Access tokens are ordinary agent_tokens rows,
-- so they appear in, and are revocable from, the member's Agent access list.
CREATE TABLE IF NOT EXISTS oauth_clients (
  id text PRIMARY KEY,
  name text NOT NULL,
  redirect_uris text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash text PRIMARY KEY,
  client_id text NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  code_challenge text NOT NULL,
  scope text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
ALTER TABLE agent_tokens ADD COLUMN IF NOT EXISTS client_id text REFERENCES oauth_clients(id) ON DELETE SET NULL;
