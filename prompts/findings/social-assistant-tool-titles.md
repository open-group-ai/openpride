# The six OpenPride tools for assistants have no title, and most have nothing to answer

REF: OPRIDE-SOC-002
PRIORITY: P3
UPDATED: 2026-12-30T11:32Z
SOURCE: OPENGROUP-SOCIAL-3

Read and run on https://openpride.run/mcp without an account on 30 December 2026.

- None of the six tools has a `title`. The Claude connectors directory asks for a `title` and a read-only or destructive mark on each tool (https://claude.com/docs/connectors/building/submission.md). The read-only mark is there.
- `city.resolve` answers `null` for Lisbon, Lisboa, Porto, Madrid, Berlin, London and New York. `city.search_events` without a city, 30 December to 31 March, answers an empty list. Without a city, `city.search_places` and `city.overview` cannot be used.
- `resources.search` works and gives real support services.

A listing now would give nearly everybody an empty answer. The missing data is the source review in [real-data-lisboa-2026-12-18.md](../tasks/real-data-lisboa-2026-12-18.md).
