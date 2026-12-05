-- OP-EVO-2026-12-06-01 §2.2: member activation — topic follows (city/category), idempotent alert
-- delivery log for reminders and digests, and a per-member unsubscribe token. Additive and idempotent.

CREATE TABLE IF NOT EXISTS topic_follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('city','category')),
  key text NOT NULL,                       -- city slug or event category
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, key)
);
CREATE INDEX IF NOT EXISTS topic_follows_key ON topic_follows(kind, key);

-- One row per alert actually produced, so a reminder or digest is never sent twice.
CREATE TABLE IF NOT EXISTS alert_deliveries (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('event.reminder','digest')),
  ref text NOT NULL,                       -- event id, or the digest period (e.g. 2027-W23 / 2027-06-07)
  items integer NOT NULL DEFAULT 0,        -- events included (0 = nothing relevant, nothing sent)
  channels text[] NOT NULL DEFAULT '{}',   -- in_app / email actually queued
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, ref)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribe_token text;
CREATE UNIQUE INDEX IF NOT EXISTS users_unsubscribe_token ON users(unsubscribe_token) WHERE unsubscribe_token IS NOT NULL;
