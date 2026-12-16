ALTER TABLE agent_tokens ADD COLUMN inbox_hook uuid UNIQUE, ADD COLUMN inbox_target text;
