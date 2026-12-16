ALTER TABLE private_inbox ADD COLUMN plan_id uuid REFERENCES plans(id) ON DELETE SET NULL;
CREATE TABLE source_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_url text UNIQUE NOT NULL,
  provenance text NOT NULL DEFAULT 'member_inbox',
  submitted_at timestamptz NOT NULL DEFAULT now()
);
