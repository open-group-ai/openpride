-- QA 2026-12-26. Additive and tolerated by the previous binary: both columns have safe defaults.
-- real_only keeps the "real listings only" choice of a saved search, so its matches never include demo listings.
ALTER TABLE saved_searches ADD COLUMN IF NOT EXISTS real_only boolean NOT NULL DEFAULT false;
-- Venue and time zone of a stop that is not a public event or place (from the private inbox or a saved link).
ALTER TABLE plan_items ADD COLUMN IF NOT EXISTS venue text CHECK (venue IS NULL OR length(venue) <= 300);
ALTER TABLE plan_items ADD COLUMN IF NOT EXISTS timezone text CHECK (timezone IS NULL OR length(timezone) <= 64);
