# fix(search): find names with accents when they are typed without them

STATUS: pending
OWNER: none
UPDATED: 2026-12-29T17:28Z
DONE: The search of organisations, groups, places, the combined search and the admin user list ignores accents, in the stored text and in the typed words.
NEXT: CODING-CREATE: merge PR 581 (head 688edf4) when CI is green and release it. Done when a group or organisation search gives the same rows with and without accents.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/581

## Problem

Many people type Portuguese words without accents. The search of organisations, groups, places, the combined search and the admin user list compared the letters exactly (`ILIKE` ignores case, not accents), so "Evora" did not find "Évora" and "Joao" did not find "João".

## Fix

It now uses `op_fold`, the database function that the event search already uses. A search typed with accents also finds a name stored without them. Case, `%` and `_` behave as before.

## Checks

`cd apps/api && DATABASE_URL=postgres://postgres@127.0.0.1:55471/openpride_test node --experimental-strip-types --test test/group-membership.db.test.ts` and the type check pass locally.

## Release

Normal release, no migration and no new settings.
