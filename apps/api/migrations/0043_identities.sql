CREATE TABLE linked_identities (
  user_id uuid REFERENCES users ON DELETE CASCADE,
  provider text CHECK (provider IN ('apple','google')),
  subject_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,provider),
  UNIQUE (provider,subject_hash)
);
CREATE TABLE identity_requests (
  digest text PRIMARY KEY,
  provider text NOT NULL,
  session_id text REFERENCES sessions ON DELETE CASCADE,
  nonce text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX identity_expiry ON identity_requests(expires_at);
