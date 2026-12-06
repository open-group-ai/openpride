-- OP-EVO-2026-12-06-02 D: persisted worker job health and operator "run now" requests (additive).
CREATE TABLE IF NOT EXISTS job_runs (
  name text PRIMARY KEY,
  last_started_at timestamptz,
  last_ok_at timestamptz,
  last_failed_at timestamptz,
  last_error text,
  last_ms integer,
  consecutive_failures integer NOT NULL DEFAULT 0,
  runs integer NOT NULL DEFAULT 0,
  failures integer NOT NULL DEFAULT 0,
  run_requested_at timestamptz,
  run_requested_by uuid REFERENCES users(id) ON DELETE SET NULL
);
