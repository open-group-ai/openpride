-- OP-EVO-2026-12-06-02 E2: dated snapshots of aggregate pilot metrics, used as pre-release baselines.
-- Aggregates only (counts, ratios, durations). No user ids, queries, locations or free text.
CREATE TABLE IF NOT EXISTS metric_baselines (
  id bigserial PRIMARY KEY,
  captured_at timestamptz NOT NULL DEFAULT now(),
  window_days int NOT NULL CHECK (window_days BETWEEN 1 AND 365),
  label text NOT NULL CHECK (length(label) BETWEEN 2 AND 120),
  revision text,
  metrics jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS metric_baselines_recent ON metric_baselines(captured_at DESC);
