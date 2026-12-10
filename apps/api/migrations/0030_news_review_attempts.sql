-- OP-EVO-2026-12-10-01 §2: classifier failures (gateway 422/5xx) proved transient, so items retry with a bounded counter
-- instead of being held on the first failure. Items wrongly held as classifier_rejected:http_* go back to 'pending'.
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS review_attempts integer NOT NULL DEFAULT 0;
WITH requeued AS (
  UPDATE news_items SET status = 'pending', hold_reason = NULL, reviewed_at = NULL
   WHERE status = 'review' AND hold_reason LIKE 'classifier_rejected:http_%' RETURNING id
)
INSERT INTO news_decisions(item_id, decision, reason, actor, prior_status)
SELECT id, 'pending', 'requeued_transient_classifier_error', 'migration_0030', 'review' FROM requeued;
