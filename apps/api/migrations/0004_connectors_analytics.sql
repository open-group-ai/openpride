-- OP-EVO-015 connectors (calendar feed, Web Push) and OP-EVO-017 privacy-safe analytics.
-- Forward-only, idempotent.

-- Private, revocable calendar subscription feed. Only the sha256 of the token is stored;
-- the URL is shown to the member once. One active feed per member (rotation replaces the hash).
CREATE TABLE IF NOT EXISTS calendar_feeds (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz NOT NULL DEFAULT now()
);

-- Standards-based Web Push subscriptions (VAPID). Removed on provider 404/410.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  keys jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  failures int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

-- Aggregate daily counters from an allowlisted taxonomy. No user id, IP, user agent or free text, ever.
CREATE TABLE IF NOT EXISTS analytics_daily (
  day date NOT NULL,
  event text NOT NULL,
  surface text NOT NULL CHECK (surface IN ('web','ios','api')),
  count int NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (day, event, surface)
);
