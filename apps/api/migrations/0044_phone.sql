-- A phone number is one identity regardless of delivery channel.
ALTER TABLE linked_identities DROP CONSTRAINT linked_identities_provider_check,
  ADD CONSTRAINT linked_identities_provider_check CHECK (provider IN ('apple','google','phone'));
