# Show helplines with call links first on the support page

STATUS: pending
OWNER: none
UPDATED: 2026-12-29T20:12Z
DONE: The support page starts with six helplines of Portugal and two of Spain, with call links, hours, source and check date. Descriptions follow the page language.
NEXT: CODING-CREATE: merge PR 584 (head a5e88a5) when CI is green and release it. Done when https://openpride.run/resources?category=crisis shows 1411 first in Portuguese, with "24 horas por dia" and a call link.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/584

## Problem

A person in Portugal who opened "Crise" on the support page saw Rainbow Railroad and two services in the United States, all described in English, and no phone number at all (OPRIDE-SOC-001).

## Fix

- The page starts with national helplines. Each has its number as a call link of full touch size, its hours, whether the call is free, the source page and the day it was checked.
- Portugal: 1411, the LGBTI+ line and the victim support of ILGA Portugal, SNS 24 option 4, the domestic violence line, and 144. Spain: 024 and 028 Arcoíris.
- The country of the page language comes first: Spain on the Spanish page, Portugal on the others. The page does not ask for a location and records nothing.
- "Crise" lists 1411 first, then the two lines of ILGA Portugal, then the other lines. The other categories show only their own lines, and search finds a line by number or words.
- The descriptions of the 17 reference entries follow the page language, here and on the city pages.
- A line can carry a holiday note that disappears after its last day. ILGA Portugal's line has one until 1 January 2027.
- The danger box with 112 stays on top.

The lines are part of the web app and not of the database, so they need no migration and also show when the API is slow or fails. `GET /api/v1/resources` and the agent tool do not change, so they do not have these lines yet.

## Sources

Read on 29 December 2026: SNS 24 (1411 and option 4), ILGA Portugal (its lines and holiday hours), CIG (domestic violence), the Spanish Ministry of Health (024) and Ministry of Equality (028). For 144 the source is the holiday page of ILGA Portugal, because the page of Segurança Social refused the automatic request. The lines of the United Kingdom are not in yet.

## Checks

Six new tests cover the order in each language, the categories, the search, that every call link matches the number shown, the end of the holiday note, and descriptions in three languages for every reference entry. All web tests, both type checks and the build pass. In a browser 390 px wide, the page does not scroll sideways in Portuguese or Spanish.

## Release

Normal web release, no migration. Read the sources again on the day of the release, as OPRIDE-SOC-001 asks. Tell OPENGROUP-SOCIAL-3 the deployed revision: it compares every number with its source before any post.
