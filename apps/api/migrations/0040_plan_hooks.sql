ALTER TABLE agent_tokens ADD COLUMN plan_hook uuid UNIQUE, ADD COLUMN hook_target text;
