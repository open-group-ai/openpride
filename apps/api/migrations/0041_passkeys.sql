CREATE TABLE passkeys (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  credential_id text UNIQUE NOT NULL,
  public_key bytea NOT NULL,
  counter bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE passkey_challenges (
  digest text PRIMARY KEY,
  challenge text NOT NULL,
  session_id text REFERENCES sessions ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX passkey_expiry ON passkey_challenges(expires_at);
