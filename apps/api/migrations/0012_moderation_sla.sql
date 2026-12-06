-- OP-EVO-2026-12-06-01 §2.5: review deadlines for reports. Escalation is recorded so moderators are told once.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS escalated_at timestamptz;
CREATE INDEX IF NOT EXISTS reports_open_created ON reports(created_at) WHERE status = 'open';
