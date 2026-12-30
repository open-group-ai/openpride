# fix(web): the public pages arrive with their text and one address

STATUS: pending
OWNER: none
UPDATED: 2026-12-30T11:41Z
DONE: All 16 sitemap pages are sent with their own text, heading, title, description and canonical address; tests keep the sitemap, server, router and web build in step.
NEXT: CODING-CREATE: merge PR 588 (head bff14e0) when CI is green and release it. Done when `curl -s https://openpride.run/about` has one h1, `<link rel="canonical" href="https://openpride.run/about">` and the text of the page; the same for the other 15 sitemap pages; `/capture` has its own title; `/nope` is 404 without canonical; the Filters button on /discover opens the filters.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/588

## What was wrong
Of the 16 pages in the sitemap, the server sent 15 without any text or heading. Search engines, link previews and visitors on a slow connection saw nothing until the app had loaded. No page named its own address (canonical), and `/capture` had the title of the home page.

## What changes
- `apps/web/home/build.mjs` now draws all 16 public pages from the live components, not only `/`. The app takes the page over in place. Pages are stored in Portuguese, plus the differences for English and Spanish, themes and the installed app. The build fails when a stored page is not exactly what the app draws.
- The API sends `dist/pages/<page>.html` with the title, description and language it already wrote, and names one address for each public page and for each public event, organisation, group and news item. Private pages and unknown pages name none.
- One list, `PUBLIC_PAGES`, serves the sitemap, the server and the web build. Tests compare them, and the router.
- `/capture` has a title and a description of its own.
- Buttons and fields used before the app is there are handed on, on every ready-made page. Before, only the home page announced that it was ready.
- The holiday note of a helpline is added when the app starts, because it depends on the day.

- The list of time zones on `/discover` is written once the filters are open. Every browser has another list, so it cannot be part of a stored page. The build now also draws each page in another time zone.

Members, and links with a search in them, get the same page as before: the app draws it.

An older web build without `dist/pages` still works: the server then sends the plain page.

## Checks
- Web tests, the new API test `apps/api/test/public-pages.test.ts`, API typecheck, web build with `NODE_ENV=test` as in CI.
- Chromium, WebKit and Firefox in another time zone against the real server: all 16 pages in three languages, dark theme, phone width, trailing slash, search links, a returning member, a button and a field used before the app is there, and the page without scripts. No console errors. Pages move no more than on the live site.

Contains #583, #585, #586 and #587, which touch the same files.

## Release

Normal release, no migration and no server setting. Contains 583, 585, 586 and 587. An older web build keeps working with the new API.
