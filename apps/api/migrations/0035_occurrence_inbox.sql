-- One private in-app receipt across plan changes, series updates and overlapping saved searches.
-- Additive: an older worker may continue using its own ledgers during rollback.
CREATE TABLE IF NOT EXISTS occurrence_inbox (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id, revision)
);
CREATE INDEX IF NOT EXISTS occurrence_inbox_event ON occurrence_inbox(event_id);
INSERT INTO occurrence_inbox (user_id, event_id, revision, delivered_at)
SELECT s.user_id, d.event_id, d.event_revision, d.created_at
  FROM saved_search_deliveries d JOIN saved_searches s ON s.id = d.search_id
  WHERE d.outcome = 'delivered'
ON CONFLICT DO NOTHING;
