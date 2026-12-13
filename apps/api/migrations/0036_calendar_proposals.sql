-- Organizer-submitted sources start disabled and require an independent human terms review.
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS rights_until timestamptz;
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS withdrawal_url text;
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;
ALTER TABLE graph_sources ADD COLUMN IF NOT EXISTS calendar_etag text;
CREATE UNIQUE INDEX IF NOT EXISTS graph_sources_current_proposal ON graph_sources(owner_org_id,canonical_url)
  WHERE rights_until IS NOT NULL AND withdrawn_at IS NULL;
