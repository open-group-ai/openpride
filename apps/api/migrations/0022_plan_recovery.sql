-- OP-EVO-2026-12-08-01 §2.3: change recovery for plans. Additive only.
-- plan_item_views: the event revision each participant last viewed per plan item, so the app can show
-- "what changed since you last looked" from the source revision log (event_revisions), per person.
CREATE TABLE IF NOT EXISTS plan_item_views (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES plan_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_revision integer NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, user_id)
);
CREATE INDEX IF NOT EXISTS plan_item_views_plan_user ON plan_item_views(plan_id, user_id);

-- plan_recoveries: a deterministic revised-plan proposal (reorder, travel buffer, replacements chosen by the
-- organizer). It is confirmed only with the digest of exactly what was shown, against the plan revision it was
-- computed from, before it expires. A retry with the same key returns the original receipt.
CREATE TABLE IF NOT EXISTS plan_recoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  base_revision integer NOT NULL,
  payload jsonb NOT NULL,
  digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed', 'confirmed', 'cancelled')),
  expires_at timestamptz NOT NULL,
  confirm_key text,
  receipt jsonb,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plan_recoveries_plan ON plan_recoveries(plan_id, created_at DESC);
