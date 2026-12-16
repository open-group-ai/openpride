-- Existing and imported events have no organizer confirmation of an outdoor venue.
ALTER TABLE events ADD COLUMN outdoor boolean NOT NULL DEFAULT false;
