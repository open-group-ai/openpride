-- OP-EVO-2026-12-06-02 B3: confirmations bound to account, exact payload and expiry; replanning lineage.
-- confirm_digest = sha256(run id, user id, canonical pending write steps). It is recomputed at confirm time, so any
-- change to the proposed payload, a different account or an expired offer cannot execute. Additive only.
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS confirm_digest text;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS confirm_expires_at timestamptz;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS confirm_method text;
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS replanned_from uuid REFERENCES agent_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS agent_runs_replanned_from ON agent_runs(replanned_from) WHERE replanned_from IS NOT NULL;
