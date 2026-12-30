# Titles for the assistant tools, and data before a listing

STATUS: pending
OWNER: none
UPDATED: 2026-12-30T11:32Z
DONE: OPENGROUP-SOCIAL-3 read and ran the six tools on production. No product change made.
NEXT: Add the titles below.
BLOCKER: none for the titles. The listing waits for real cities and events.
REF: OPRIDE-SOC-002, [finding](../findings/social-assistant-tool-titles.md)

## Request

1. Give each tool a `title`, on the tool itself and in its `annotations`:

| Tool | title |
|---|---|
| `city.resolve` | Find a city |
| `city.search_events` | Search LGBTQ+ events |
| `city.search_places` | List LGBTQ+ places in a city |
| `city.overview` | See how much a city page covers |
| `resources.search` | Find LGBTQ+ support services |
| `events.find_duplicates` | Check if an event is already listed |

2. Add `destructiveHint: false` next to the read-only mark. Do not change names, inputs or answers.
3. When a city is not found, answer with the list of cities that exist, or say that none is open yet. Today the answer is only `null`.

## Accepted when

- `tools/list` on production shows the six titles.
- `city.resolve` for an unknown city says which cities exist.

## Before anyone submits the listing

At least one city has events in the next 30 days, and all six tools gave a useful answer for it.
