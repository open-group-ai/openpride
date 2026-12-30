# fix(search): find names with accents when they are typed without them

STATUS: completed
OWNER: none
UPDATED: 2026-12-29T20:42:21Z
DONE: Released on 2026-12-29: dev 3ed816b83cf7a073062f6366c511a854484acf64, production 6de9870137d7 (rollback 814d6a7c5fb6).
NEXT: None.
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
