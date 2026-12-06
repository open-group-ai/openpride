-- OP-EVO-2026-12-06-02 B3: per-user inference budget and an operator kill switch.
-- user_id attributes member-initiated calls only (never content); it is nulled when the account is deleted.
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ai_usage_user_recent ON ai_usage(user_id, created_at DESC) WHERE user_id IS NOT NULL;
-- Kill switch: disabling 'inference' stops every gateway call; 'inference.<purpose>' stops one purpose. Callers degrade to deterministic flows.
INSERT INTO feature_flags(key, enabled, note) VALUES ('inference', true, 'Operator kill switch for the shared inference gateway; off = deterministic fallbacks only')
  ON CONFLICT (key) DO NOTHING;
