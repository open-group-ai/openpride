ALTER TABLE agent_tokens DROP CONSTRAINT agent_tokens_scopes_check;
ALTER TABLE agent_tokens ADD CONSTRAINT agent_tokens_scopes_check CHECK (
  scopes <@ ARRAY['public:read','member:read','inbox:read','inbox:write']::text[] AND cardinality(scopes)>0
);
CREATE TABLE private_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  digest text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('link','invite','ics','poster')),
  source_url text,
  facts jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  check_after timestamptz,
  UNIQUE(user_id,request_id)
);
CREATE INDEX private_inbox_owner ON private_inbox(user_id,created_at DESC);
CREATE INDEX private_inbox_watch ON private_inbox(check_after) WHERE check_after IS NOT NULL;
