# QA Session: openpride.run (2026-12-11)

STATUS: pending
OWNER: none
UPDATED: 2026-12-11T11:59:03Z
DONE: Completed 30-min cross-platform QA on dev.openpride.run (11:32–12:00 UTC): Antigravity Browser Passes 1 & 2 (168 steps), iOS Simulator (21 screenshots, 137/137 tests), Android Emulator API 35 (13 screenshots, 50/50 tests), Chrome Extension static/unit audit (56/56 vitest), and API/MCP security fuzzing.
NEXT: Resolve P1 findings (categories.social raw key across all locales, Concierge/MCP/events Lisbon alias + badge contradiction, soft-404 status, SPA scroll/ERR_ABORTED, /community auth CTA flash, server /captures Link Policy v2, Android price chips & staging App Links) and P2 500s on invalid query params.
BLOCKER: none
REF: https://dev.openpride.run | https://github.com/open-group-ai/openpride/pull/203 | https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run

## Session Metadata
- **Target Dev URL:** `https://dev.openpride.run` (`https://app.dev.openpride.run` NXDOMAIN / unified single-origin app)
- **Session Window:** `2026-12-11T11:32:10Z` – `2026-12-11T12:02:10Z` (30 minutes)
- **Repos Audited:** `open-group-ai/openpride` (`develop` @ `fb540a7e`), `open-group-ai/openpride-ios` (`develop` @ `22ab129`), `open-group-ai/openpride-android` (`develop` @ `57c68d1`), `open-group-ai/openpride-chrome-extension` (`develop` @ `476a42c`)
- **Automated Test Suites Executed:** iOS `OpenPrideTests` **137/137 passed** (`2.437s`); Android `:app:testStagingDebugUnitTest` **50/50 passed, 0 failures**; Chrome Extension `node scripts/check.mjs` (**check ok**) & `vitest` **56/56 passed**.

## Previously Reported Issues Verification Matrix

| Prior Finding ID | Platform | Status (2026-12-11) | Live Verification Evidence |
|---|---|---|---|
| `QA-OPENPRIDE-LP-20261211-01` | HomePage | `still_reproducing` | Live Browser Pass 1 (`390x844`): floating bottom nav has translucent bleed-through in Light/Dark mode and clips near bottom edge of viewport. |
| `QA-OPENPRIDE-LP-20261211-02` | HomePage | `still_reproducing` | Live Browser Pass 1 + HTTP check: `/` has 0 visible links to `/agents`, `/AGENTS.md`, `/llms.txt`, `/api/docs`; `GET /agents` with `Accept: text/html` still returns `200 text/markdown; charset=utf-8`. |
| `QA-20261209-OP-WEB-008` | Web App | `partial_regression` | Demo Member sign-in works on dev (`verified_fixed`), **but** double dropdown arrows (`▼` + custom chevron) still appear on all `<select>` controls (tracked in `QA-OPENPRIDE-WEB-20261211-04`). |
| `QA-20261209-OP-IOS-001` | iOS App | `verified_fixed` | `06_news_en_light.png` + `/api/v1/news?limit=100`: 100/100 unique titles, 0 explicit/adult stories, clean `AI-generated summary` labels. |
| `QA-20261209-OP-IOS-002` | iOS App / API | `still_reproducing` | `07_concierge_en_light.png` + live `POST /api/v1/concierge`: `"Plan my weekend in Lisbon, alcohol-free"` returns `events: []` despite matching Sunday Lisboa event; omitting `locale` replies in Portuguese. |
| `QA-20261209-OP-IOS-003` | iOS App | `still_reproducing` | `LinkPolicy.swift` (`22ab129`) still lacks Link Policy v2 `non_public_host` rules (`.onion`, `.localdomain`, `.home.arpa`). |
| `QA-20261209-OP-IOS-004` | iOS App (iPad) | `still_reproducing` | `15_ipad_home_en_light.png`, `16_ipad_home_en_dark.png`: sidebar `person.3` touches `"Community"`, triple Pride Concierge entry points, dual rainbow bars. |
| `QA-20261210-OP-IOS-001` | iOS App | `still_reproducing` | `AttendOptionsUITests.swift:18` (`22ab129`) still hardcodes deleted slug `openpride://events/porto-hybrid-qaa252a0`. |
| `QA-OPENPRIDE-IOS-20261211-01` | iOS App | `still_reproducing` | `01_home_en_light.png`, `17_discover_en_light.png`: event cards omit Online/Hybrid format chips. |
| `QA-OPENPRIDE-IOS-20261211-02` | iOS App | `not_reproduced_standalone` | `21_notfound_pt_axxxxl.png` (iPhone 18 Pro iOS 27.2 AX-XXXL): folder icon clears nav bar cleanly, but retry button multiline text is left-aligned (see `QA-OPENPRIDE-IOS-20261211-06`). |
| `QA-OPENPRIDE-IOS-20261211-03` | iOS App | `still_reproducing` | `03_cancelled_en_light.png`: `"Calendar"` button remains enabled on cancelled event `fx-cancelled-gathering`. |
| `QA-OPENPRIDE-IOS-20261211-04` | iOS App | `still_reproducing` | `08_place_arco_en_light.png`, `09_place_riverside_en_light.png`: Place Detail renders raw `Languages: pt-PT, en` and `"Demo address, principe-real"` / `"cais-do-sodre"`. |
| `QA-20261209-OP-AND-001` | Android App | `still_reproducing` | `01_discover_light.png`, `02_discover_scrolled.png`, `03_paid_detail_top.png`: paid events (`€5`, `€3`, `€12`) still show only `Demo` with zero price badge on Discover or Event Detail header. |
| `QA-20261209-OP-AND-002` | Android App | `still_reproducing` | `AndroidManifest.xml:42` hardcodes `openpride.run`; `ACTION_VIEW` for `https://dev.openpride.run/events/fx-hybrid-circle-1` fails (`unable to resolve Intent`); bottom CTA still prints `"Open on openpride.run"` (`04_paid_detail_scrolled.png`, `06_hybrid_detail_bottom.png`). |
| `QA-20261209-OP-AND-003` | Android App | `still_reproducing` | `12_share_localdomain.png`: `ACTION_SEND` `https://localhost.localdomain/event` bypasses `Links.kt` and reaches dev API (`"Will send: https://localhost.localdomain/event"`). |
| `QA-20261209-OP-AND-004` | Android App | `still_reproducing` | `01_discover_light.png`, `03_paid_detail_top.png`, `05_hybrid_detail_top.png`: still 3 tabs only, 0 Discover filter chips, duplicate full event title in TopAppBar + body headline. |
| `QA-20261209-OP-AND-005` | Android App | `still_reproducing` | `07_search_typed_no_ime.png`, `08_search_after_enter.png`: Search bar has no Search/Clear icons, no debounced typing filter, and soft keyboard stays open after IME Search. |
| `QA-OPENPRIDE-AND-20261211-01` | Android App | `still_reproducing` | `01_discover_light.png`, `02_discover_scrolled.png`: `Fixture: Online talk` has no `"Online"` chip/location row; `Fixture: Hybrid support circle` has no `"Hybrid"` chip. |
| `QA-OPENPRIDE-AND-20261211-02` | Android App | `still_reproducing` | `13_share_onion.png`: `ACTION_SEND` `https://service.onion/event` bypasses `Links.kt` and reaches dev API (`"Will send: https://service.onion/event"`). |
| `QA-20261209-OP-EXT-001` | Chrome Extension | `still_reproducing` | `src/_locales/` (`476a42c`) contains only `en/`, `es/`, `pt_PT/` (no `pt_BR`, `es_419`, `es_ES`). |
| `QA-20261209-OP-EXT-002` / `QA-OPENPRIDE-EXT-20261211-01` | Chrome Extension | `still_reproducing` | Live `normalize()` still returns `ok: true` for `service.onion`, `localhost.localdomain`, `router.home.arpa`; `popup.js:41` returns early on refused tab without `invalid(true)`. |
| `QA-20261209-OP-EXT-003` | Chrome Extension | `still_reproducing` | `src/lib/config.js` still hardcodes `export const BASE = "https://openpride.run";` with no staging target. |
| `QA-20261209-OP-EXT-004` | Chrome Extension | `still_reproducing` | `en/messages.json` uses `parameter(s)`; bare URL / text+URL fail `normalize()`; IDN renders punycode `xn--mnchen-3ya.de`. |

---

## Findings

### HomePage / LandingPage

#### QA-OPENPRIDE-HP-20261211-01
- **ID:** `QA-OPENPRIDE-HP-20261211-01`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `HomePage/LandingPage`
- **Location:** `https://dev.openpride.run/` & `https://dev.openpride.run/discover` — event card for `Fixture: Cancelled gathering` (`/events/fx-cancelled-gathering`)
- **Description:** Raw i18n translation key `categories.social` is rendered visibly as the category pill on `Fixture: Cancelled gathering` on both `/` and `/discover` across **ALL locales (`en`, `pt-PT`, `es`)** instead of a localized label.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/` or `https://dev.openpride.run/discover` in English.
  2. Inspect the category badge on the `Fixture: Cancelled gathering` card.
- **Evidence:** Live Antigravity built-in browser Pass 1 (97 steps, `dev.openpride.run`) observed raw string `categories.social` rendered on the event card on `/` and `/discover`.
- **Proposed Fix:** Add missing `categories.social` key across all web locale bundles (`en`, `pt-PT`, `es`) and add an i18n completeness test that asserts every backend event category maps to a non-key label.
- **User Impact:** Exposes raw developer translation keys on public landing and discovery cards, undermining polish and trust.

#### QA-OPENPRIDE-HP-20261211-02
- **ID:** `QA-OPENPRIDE-HP-20261211-02`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `HomePage/LandingPage`
- **Location:** `https://dev.openpride.run/` — `<meta name="description">` & language switcher
- **Description:** Homepage `<meta name="description">` is hardcoded in Portuguese even when `<html lang="en">` and English UI are active, and toggling the language switcher updates `<html lang>` synchronously while visible copy updates asynchronously with noticeable lag.
- **Steps to Reproduce:**
  1. Load `https://dev.openpride.run/` with English active and inspect `<meta name="description">`.
  2. Switch language in the footer selector and observe `<html lang>` updating before visible DOM copy switches.
- **Evidence:** Live Antigravity built-in browser Pass 1 verified Portuguese `<meta name="description">` under `<html lang="en">` and delayed copy update after language switch; raw SSR HTML shell also defaults to `<html lang="pt-PT">`.
- **Proposed Fix:** Update `<meta name="description">` dynamically from the active locale (and negotiate SSR `<html lang>` + meta from `Accept-Language`/cookie), and defer updating `document.documentElement.lang` until the target locale bundle finishes loading.
- **User Impact:** Causes mismatched search-engine/social previews in English/Spanish and brief language desync for screen readers during locale switching.

#### QA-OPENPRIDE-HP-20261211-03
- **ID:** `QA-OPENPRIDE-HP-20261211-03`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `HomePage/LandingPage`
- **Location:** `https://dev.openpride.run/` — DOM links, asset loading, copy consistency & mobile CTAs
- **Description:** Multiple polish/hygiene issues on `/` and global shell: 6 invisible empty `<a>` tags in DOM, duplicate `en-*.js` bundle fetch, inconsistent US/UK English (`Organisations`/`Organiser` vs `Organizer Studio`/`Personalize`), `"Lisbon"` vs `"Lisboa"` inconsistency, fixture data shown without a clear staging/dev banner, ambiguous `"Support"` vs `"Support resources"` labels, and unstyled mobile secondary CTAs.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/` at `1440x900` and `390x844`.
  2. Inspect DOM `<a>` tags with empty text/aria-label, Network tab for duplicate `en-*.js` requests, and copy across nav/footer/CTA buttons.
- **Evidence:** Live Antigravity built-in browser Pass 1 recorded 6 invisible empty `<a>` elements, duplicate `en-*.js` fetch, and the copy/styling inconsistencies listed above.
- **Proposed Fix:** Remove empty anchor elements, deduplicate locale chunk imports, standardize English spelling and city naming across UI strings, add a subtle dev-environment banner when running on `dev.openpride.run`, rename `"Support"` vs `"Support resources"` distinctly, and give mobile secondary CTAs clear button borders/padding.
- **User Impact:** Improves accessibility for keyboard/screen-reader tabbing, reduces wasted network bandwidth, and tightens brand consistency.

---

### Web App

#### QA-OPENPRIDE-WEB-20261211-01
- **ID:** `QA-OPENPRIDE-WEB-20261211-01`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `https://dev.openpride.run/concierge`, `POST /api/v1/concierge`, `GET /api/v1/events?city=Lisbon`
- **Description:** Pride Concierge contradicts its own embedded event card badges, leaks wrong-city events, and fails English city-alias queries: (1) asking `"Alcohol-free, family-friendly events in Porto"` returns `Demo: Pride run training` (in Lisboa, ignoring `Fixture: Porto meetup`) and states `"the listing does not say whether it is alcohol-free or family-friendly"` directly above the card displaying `Family-friendly` and `Alcohol-free` badges; (2) `GET /api/v1/events?city=Lisbon` returns `[]` while `city=Lisboa` returns 7 events (despite `MCP city.resolve("Lisbon")` resolving to `lisboa`), causing `"Plan my weekend in Lisbon, alcohol-free"` to return 0 events even though `Demo: Pride run training` matches on `2026-12-13`; (3) omitting `locale` returns Portuguese replies for English prompts.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/concierge` and ask `"Alcohol-free, family-friendly events in Porto"`.
  2. Observe the assistant text vs the rendered `Demo: Pride run training` card badges and city.
  3. Call `GET https://dev.openpride.run/api/v1/events?city=Lisbon` vs `?city=Lisboa`, and `POST /api/v1/concierge` with `{"message":"Plan my weekend in Lisbon, alcohol-free","locale":"en"}`.
- **Evidence:** Confirmed in Live Browser Pass 1 (`dev.openpride.run/concierge`) and direct API checks (`GET /api/v1/events?city=Lisbon` -> `{"events":[],"time_basis":"event_local"}`; `POST /api/v1/concierge` -> `events: []` with `intent.city: "Lisbon"` and `date_to: "2026-12-13"`; MCP `city.search_events({"city":"Lisbon","from":"2026-12-11","to":"2026-12-31"})` also returns `{"events":[]}` whereas `city:"Lisboa"` returns full results).
- **Proposed Fix:** Resolve city aliases (using the same canonical resolver powering `MCP city.resolve`) inside both `/api/v1/events` and Concierge event search; pass `alcohol_free` and `family_friendly` boolean flags into the Concierge LLM summary context; fix `date_to` inclusive end-of-day boundary; infer reply language from prompt text when `locale` is omitted.
- **User Impact:** Breaks the flagship Pride Concierge discovery experience with contradictory answers and false empty results for English queries.

#### QA-OPENPRIDE-WEB-20261211-02
- **ID:** `QA-OPENPRIDE-WEB-20261211-02`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `https://dev.openpride.run/this-page-does-not-exist-qa` (any unknown SPA route)
- **Description:** Requesting a nonexistent path returns HTTP `200 OK` (serving the SPA shell) instead of HTTP `404 Not Found`.
- **Steps to Reproduce:**
  1. Navigate to `https://dev.openpride.run/this-page-does-not-exist-qa` or run `curl -I https://dev.openpride.run/this-page-does-not-exist-qa`.
  2. Inspect HTTP response status code.
- **Evidence:** Live Antigravity built-in browser Pass 1 confirmed HTTP `200` on `/this-page-does-not-exist-qa`; confirmed `/health` also returns `200 text/html` SPA fallback.
- **Proposed Fix:** Match known frontend route prefixes on the server/edge router and return HTTP `404` status (while still rendering the branded Not Found HTML/SPA view) for unknown routes.
- **User Impact:** Creates soft-404s for search crawlers, broken-link monitors, and AI agents navigating URLs.

#### QA-OPENPRIDE-WEB-20261211-03
- **ID:** `QA-OPENPRIDE-WEB-20261211-03`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** SPA router transitions (`/organizations`, `/support`, `POST /api/v1/analytics/events`, `GET /api/v1/events/recovery`)
- **Description:** Client-side SPA navigation triggers repeated `net::ERR_ABORTED` network errors (`POST /api/v1/analytics/events`, `GET /api/v1/events/recovery`), leaves stale loading skeletons on `/organizations`, and fails to reset scroll position to top so navigating to `/support` from a scrolled footer lands on a seemingly blank viewport below the content.
- **Steps to Reproduce:**
  1. Scroll to the bottom of `https://dev.openpride.run/` and click the `/support` footer link; observe the viewport remains scrolled near the bottom showing blank space.
  2. Navigate across `/organizations` and event routes while monitoring DevTools Network for `net::ERR_ABORTED` and stale skeletons.
- **Evidence:** Live Antigravity built-in browser Pass 1 recorded repeated `net::ERR_ABORTED` on `POST /api/v1/analytics/events` & `GET /api/v1/events/recovery`, stale skeletons on `/organizations`, and blank scrolled viewport on `/support`.
- **Proposed Fix:** Add a global scroll-to-top handler on SPA route changes (when no hash target is present), use `navigator.sendBeacon` or `keepalive: true` for analytics events, handle `AbortError` cleanly without leaving loading skeletons stuck, and verify why `/api/v1/events/recovery` is triggered during navigation.
- **User Impact:** Users clicking footer links think `/support` is broken/blank, and aborted fetches leave stale skeleton loaders on directory pages.

#### QA-OPENPRIDE-WEB-20261211-04
- **ID:** `QA-OPENPRIDE-WEB-20261211-04`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** All `<select>` controls across `/discover`, `/places`, `/news`, `/organizations`, `/organize/orgs/new`, `/organize/orgs/<slug>/edit` (`Role`), `/organize/events/new` (`Publish on behalf of`), all 7 `<select>` controls on `/me/profile`, `/community` modal, and Footer language selector
- **Description:** Every `<select>` control renders double dropdown arrows (native browser `▼` plus custom CSS chevron), regressing or leaving incomplete the Pass 20 fix (`QA-20261209-OP-WEB-008`).
- **Steps to Reproduce:**
  1. Open `/discover`, `/places`, `/news`, `/organizations`, `/organize/orgs/new`, or the footer language switcher on `https://dev.openpride.run`.
  2. Inspect the right edge of any `<select>` dropdown.
- **Evidence:** Confirmed across all 8 views in Live Antigravity built-in browser Pass 1 (97 steps).
- **Proposed Fix:** Apply `appearance: none; -webkit-appearance: none; -moz-appearance: none;` consistently on the shared `<select>` CSS rule (or remove the duplicate custom SVG/chevron background).
- **User Impact:** Visually messy duplicate carets across every filter and form dropdown on the site.

#### QA-OPENPRIDE-WEB-20261211-05
- **ID:** `QA-OPENPRIDE-WEB-20261211-05`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** Mobile `390x844` — `/me` tab bar, `/discover` tab bar, `/community` `"Create group"` modal
- **Description:** On mobile `390x844`: (1) horizontal tab bars clip mid-word with no scroll affordance (`/me` has 10 tabs hiding 6 off-screen; `/discover` clips `Organisations` mid-word and hides `Support`/`News`); (2) `"Create group"` modal on `/community` renders nested double scrollbars, clips `"optional"` helper text behind its sticky action bar, and allows bottom nav labels to peek beneath the modal bottom edge.
- **Steps to Reproduce:**
  1. Set viewport to `390x844` and open `/me` (signed in as Demo Member) and `/discover`.
  2. Open `/community` and trigger `"Create group"` modal; scroll the modal form.
- **Evidence:** Confirmed live in Antigravity built-in browser Pass 1 (`390x844`).
- **Proposed Fix:** Add scroll-fade edge indicators / arrow cues (or wrap/dropdown switcher on narrow viewports) for multi-tab bars; give modals `z-index` above the bottom nav with body scroll-lock, a single internal scroll container, and sufficient bottom padding above sticky modal footers.
- **User Impact:** Mobile members miss key `/me` & `/discover` tabs and encounter cramped, clipped modal forms.

#### QA-OPENPRIDE-WEB-20261211-06
- **ID:** `QA-OPENPRIDE-WEB-20261211-06`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `https://dev.openpride.run/news` & `/api/v1/news`
- **Description:** The `/news` feed mixes Spanish articles (`Shangay`) and off-topic viral animal RSS items (PinkNews `"Punch the monkey dies aged one..."`, verified live as item #1 on `/api/v1/news` and in iOS `06_news_en_light.png`) into the English LGBTQ+ news feed with no Language filter.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/news` with English active (or inspect `GET /api/v1/news?limit=10`).
  2. Observe off-topic viral animal story at top of feed and Spanish `Shangay` items mixed in with no language filter control.
- **Evidence:** Live Browser Pass 1 on `/news`, live `/api/v1/news` payload (`Punch the monkey dies aged one...`), and iOS `06_news_en_light.png`.
- **Proposed Fix:** Add a Language filter (defaulting to or prioritizing the user's active locale) on `/news` and tighten RSS relevance filtering to exclude non-LGBTQ+ viral/animal filler articles.
- **User Impact:** Dilutes topical relevance of the LGBTQ+ news feed and forces English readers to scroll past untranslated Spanish items.

#### QA-OPENPRIDE-WEB-20261211-07
- **ID:** `QA-OPENPRIDE-WEB-20261211-07`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `/organize/orgs/new`, `/organize/events/new`, `/community` modal, `/signin`, `/places/demo-arco-books`
- **Description:** Form validation, accessibility label, and data-default issues: (1) `/organize/orgs/new` accepts `"Portugal"` despite a 2-letter ISO country code hint; (2) `/community` Create group displays a generic `"Please check this field."` message instead of specific constraint guidance; (3) `/signin` has `"Password"` matching both the password `<input>` and the `"Show password"` button (`getByLabel("Password")` ambiguity); (4) `/organize/events/new` defaults `Time zone` to `Asia/Jerusalem` instead of `Europe/Lisbon` (or browser/city timezone); (5) `/places/demo-arco-books` displays raw slug `"Demo address, principe-real"`.
- **Steps to Reproduce:**
  1. Open `/organize/orgs/new` and type `"Portugal"` into Country code.
  2. Open `/organize/events/new` and check default `Time zone` value.
  3. Open `/signin` and inspect accessible labels for the password field and visibility toggle.
  4. Open `/places/demo-arco-books` and inspect the address line.
- **Evidence:** Live Antigravity built-in browser Pass 1 (`dev.openpride.run`) + `/api/v1/places` JSON (`"address": "Demo address, principe-real"`).
- **Proposed Fix:** Enforce ISO-2 country validation or a country `<select>` on `/organize/orgs/new`; show field-specific validation copy in Create group; set `aria-label="Show password"` distinctly on the toggle without associating `<label for>` with the button; default event timezone to the selected city's timezone (fallback `Europe/Lisbon` / `Intl.DateTimeFormat().resolvedOptions().timeZone`); humanize seeded demo place addresses.
- **User Impact:** Causes form submission surprises, incorrect event start times for European organizers, and noisy screen-reader labels on sign-in.

#### QA-OPENPRIDE-WEB-20261211-08
- **ID:** `QA-OPENPRIDE-WEB-20261211-08`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `/groups/demo-lisboa-newcomers`, `/events/demo-pride-run-training`, `/me/privacy`
- **Description:** Layout & state hygiene issues: (1) `/groups/demo-lisboa-newcomers` renders an unbalanced desktop grid (100%-width banner above a 60%-width composer/feed leaving an empty right column); (2) `/events/demo-pride-run-training` mounts 2 `<dialog>` nodes simultaneously and concatenates sequential toast messages together; (3) `/me/privacy` accumulates stale Linux Chrome test sessions.
- **Steps to Reproduce:**
  1. Open `/groups/demo-lisboa-newcomers` at `1440x900` and inspect the empty right-hand column below the banner.
  2. Open `/events/demo-pride-run-training`, trigger actions producing toasts, and inspect `<dialog>` elements in DOM.
  3. Sign in as Demo Member and open `/me/privacy` sessions list.
- **Evidence:** Confirmed in Live Antigravity built-in browser Pass 1 (`dev.openpride.run`).
- **Proposed Fix:** Add a right-hand group info/members/rules sidebar (or center/widen the feed column) on `/groups/:slug`; mount dialogs conditionally (single active `<dialog>`) and render toasts as distinct stacked items with clear auto-dismiss timers; expire/prune old Demo Member sessions in `/me/privacy`.
- **User Impact:** Makes group pages look half-finished on desktop and degrades toast readability and dialog accessibility.

#### QA-OPENPRIDE-WEB-20261211-09
- **ID:** `QA-OPENPRIDE-WEB-20261211-09`
- **Timestamp:** `2026-12-11T11:41:50Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `/places`, `/discover`, `/pricing`, `/community`
- **Description:** High-value UX & product improvement opportunities observed during live browser testing: (1) add an interactive map view toggle on `/places` and `/discover`; (2) show a sticky bottom Compare tray immediately when selecting the 1st event for comparison; (3) hide or clearly explain disabled `/pricing` `"Not available yet"` plan cards instead of dead-end grayed CTAs; (4) add an explanatory tooltip/hint on disabled non-member heart buttons in `/community` explaining how to join/sign in to react.
- **Steps to Reproduce:**
  1. Visit `/places`, `/discover`, `/pricing`, and `/community` (as a non-member) on `https://dev.openpride.run`.
- **Evidence:** Live Antigravity built-in browser Pass 1 UX audit.
- **Proposed Fix:** Implement the four UX enhancements iteratively to increase local discovery engagement, comparison clarity, and member conversion.
- **User Impact:** Elevates spatial discovery, reduces dead-end confusion on `/pricing` and `/community`, and makes event comparison discoverable.

#### Pass 2 Verified Web Flows (`2026-12-11`, 168 total live browser steps)
- `/admin` properly blocks authenticated Demo Member (`"No access — This area is only for the OpenPride team."`) — zero RBAC bypass.
- Organiser Studio end-to-end lifecycle: created `QA Test Collective`, saved/updated/published/cancelled `QA Test Pride Meetup` cleanly.
- Community group (`/groups/demo-lisboa-newcomers`): joined (`3->4`), posted, liked (`0->1`), deleted cleanly (`200`).
- All 10 `/me` tabs load cleanly Desktop+Mobile Light+Dark with `0` horizontal overflow; `pt-PT` & `es` render with `0` horizontal overflow and `0` `{{placeholder}}` leaks across 7 routes.

#### QA-OPENPRIDE-WEB-20261211-10
- **ID:** `QA-OPENPRIDE-WEB-20261211-10`
- **Timestamp:** `2026-12-11T11:47:24Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `https://dev.openpride.run/community` (authenticated Demo Member initial render)
- **Description:** A signed-out CTA flashes visibly on `/community` for an already-authenticated Demo Member during initial render before client-side auth state finishes hydrating.
- **Steps to Reproduce:**
  1. Sign in as Demo Member on `https://dev.openpride.run`.
  2. Load or navigate to `/community` and observe the initial paint before auth hydration resolves.
- **Evidence:** Confirmed in Live Antigravity built-in browser Pass 2 (168 total steps, `dev.openpride.run`).
- **Proposed Fix:** Gate the signed-out banner on explicit `authStatus === "signed_out"` (rendering a neutral loading state or reserving space while `authStatus === "loading"`).
- **User Impact:** Jarring layout shift and confusing sign-in prompt flash for authenticated members.

#### QA-OPENPRIDE-WEB-20261211-11
- **ID:** `QA-OPENPRIDE-WEB-20261211-11`
- **Timestamp:** `2026-12-11T11:47:24Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `https://dev.openpride.run/organize/orgs/<slug>` & `https://dev.openpride.run/organize/orgs/new`
- **Description:** Organiser Studio organisation workflow gaps: (1) created organisations have no Delete or Archive option on `/organize/orgs/<slug>`; (2) submitting `/organize/orgs/new` redirects to `/organize` (`My events` tab) instead of the `My organisations` tab (or the newly created org detail page).
- **Steps to Reproduce:**
  1. Sign in as Demo Member, open `/organize/orgs/new`, and create a new organisation (`QA Test Collective`).
  2. Observe the post-submit redirect lands on `/organize` `My events` tab.
  3. Open `/organize/orgs/<slug>` and look for any Delete or Archive action.
- **Evidence:** Confirmed end-to-end in Live Antigravity built-in browser Pass 2 (`QA Test Collective`).
- **Proposed Fix:** Redirect newly created organisations to `/organize?tab=orgs` (or `/organize/orgs/<slug>`) and provide a confirmed Archive/Delete action for org owners with zero active published events.
- **User Impact:** Organisers cannot clean up accidental/test organisations and feel lost after creating an organisation.

#### QA-OPENPRIDE-WEB-20261211-12
- **ID:** `QA-OPENPRIDE-WEB-20261211-12`
- **Timestamp:** `2026-12-11T11:47:24Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `/groups/demo-lisboa-newcomers` (community posts & composer) & `/organize/events/<slug>` (Manage Event toasts & `Event text` textarea)
- **Description:** Three interactive authoring & overlay defects: (1) a member's own community posts show a `"Report content"` flag icon and lack an `"Edit"` option; (2) the `"Posted."` toast overlaps the top of the newly created post, and stacked Manage Event toasts cover form inputs; (3) focusing/scrolling to the `Event text` textarea or group post composer occludes them behind the sticky top header (`scroll-margin-top` missing).
- **Steps to Reproduce:**
  1. Join `/groups/demo-lisboa-newcomers`, publish a post, and observe `"Posted."` toast position, `"Report content"` icon, and missing Edit button on your own post.
  2. Edit an event in Organiser Studio, trigger multiple save toasts, and scroll-focus `Event text` textarea.
- **Evidence:** Confirmed in Live Antigravity built-in browser Pass 2 (168 steps, `dev.openpride.run`).
- **Proposed Fix:** Replace `"Report content"` with `"Edit"`/`"Delete"` controls on the author's own posts; anchor toasts to bottom-right/top-right clear of form inputs with max-stack cap; apply `scroll-margin-top: 5.5rem` on interactive inputs/textareas and form sections.
- **User Impact:** Prevents authors from editing typos, lets toasts block fields they are actively editing, and hides focused form inputs under the sticky header.

#### QA-OPENPRIDE-WEB-20261211-13
- **ID:** `QA-OPENPRIDE-WEB-20261211-13`
- **Timestamp:** `2026-12-11T11:47:24Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** Manage Event, `/compare`, `/resources` (`pt-PT`/`es`), `/concierge` (`es`)
- **Description:** Cross-route polish & localization inconsistencies: (1) Manage Event states `"Real counts: views exclude bots and your team."` without rendering a `Views` metric card; (2) toast punctuation is inconsistent (`"Ways to attend saved"` lacks a period vs `"Posted."`); (3) `/compare` leaves an empty 3rd grid column when comparing 2 events and omits city, category, badges, and Register CTA; (4) `/resources` in `pt-PT` and `es` renders an untranslated uppercase English `EUROPE` badge; (5) Spanish `/concierge` writes `"Oporto"` while `/places` writes `"Porto"`.
- **Steps to Reproduce:**
  1. Inspect Manage Event stats row, `/compare` with 2 events selected, `/resources` in `pt-PT`/`es`, and `/concierge` vs `/places` in `es`.
- **Evidence:** Confirmed in Live Antigravity built-in browser Pass 2 (`dev.openpride.run`).
- **Proposed Fix:** Either render the `Views` card or align the caption; standardize toast punctuation; size `/compare` grid columns to selected event count (`grid-template-columns: repeat(N, minmax(0, 1fr))`) and include city/category/badges/CTA; localize the `EUROPE` region badge (`Europa`); harmonize `"Porto"`/`"Oporto"` across Spanish strings.
- **User Impact:** Tightens visual craft, comparison usefulness, and localization accuracy across English, Portuguese, and Spanish.

#### QA-OPENPRIDE-WEB-20261211-14
- **ID:** `QA-OPENPRIDE-WEB-20261211-14`
- **Timestamp:** `2026-12-11T11:51:50Z`
- **Priority:** `P1`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `POST https://dev.openpride.run/api/v1/captures/check` & `POST https://dev.openpride.run/api/v1/captures`
- **Description:** Server-side capture endpoints still enforce only Capture Contract v1 (`"contract_version": 1`) and accept & persist non-public/SSRF-adjacent hosts (`.onion`, `.localdomain`, `.home.arpa`) with HTTP `200`/`201 Created`, even though `openpride #156` specified Link Policy v2 `non_public_host` rejection (while `meet.google.com` is properly refused with `422 {"error":"meeting_link"}`).
- **Steps to Reproduce:**
  1. Call `POST https://dev.openpride.run/api/v1/captures/check` with `{"url":"https://service.onion/event"}`, `https://localhost.localdomain/event`, and `https://router.home.arpa/event`.
  2. Sign in as Demo Member (`POST /api/v1/auth/demo`) and submit the same URLs to `POST /api/v1/captures` with valid `Origin` and `X-CSRF-Token`.
- **Evidence:** Live API tests on `dev.openpride.run` returned `200` on `/captures/check` and `201 Created` (`state: "manual"`) on `/captures` for all three hosts (`service.onion`, `localhost.localdomain`, `router.home.arpa`). All 3 test captures were cleanly deleted (`DELETE /api/v1/captures/:id -> 204`).
- **Proposed Fix:** Wire Link Policy v2 `non_public_host` validation into the server capture normalizer (`apps/api/src/lib/capture.ts`) before persisting captures, returning `422 {"error":"private_url"}`, and port identical rules to iOS, Android, and Chrome Extension.
- **User Impact:** Allows private/internal/Tor hosts to bypass capture safety policy on the authoritative backend, weakening SSRF/privacy defense-in-depth.

#### QA-OPENPRIDE-WEB-20261211-15
- **ID:** `QA-OPENPRIDE-WEB-20261211-15`
- **Timestamp:** `2026-12-11T11:55:10Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** `GET https://dev.openpride.run/api/v1/events`, `GET https://dev.openpride.run/api/v1/events/fx-online-talk`, `/openapi.json`, `/AGENTS.md`
- **Description:** Online-only events (`fx-online-talk`) are silently omitted from `GET /api/v1/events` (8 events instead of 9) and return HTTP `404 {"error":"not_found"}` on `GET /api/v1/events/fx-online-talk` unless the caller sends an undocumented proprietary header `x-op-geo: optional`. Neither `/openapi.json` nor `/AGENTS.md` documents `x-op-geo`.
- **Steps to Reproduce:**
  1. Call `GET https://dev.openpride.run/api/v1/events?limit=50` and `GET https://dev.openpride.run/api/v1/events/fx-online-talk` without custom headers -> returns 8 events and `404`.
  2. Repeat with header `x-op-geo: optional` -> returns 9 events including `fx-online-talk` and `200` (`Fixture: Online talk`).
  3. Search `/openapi.json` and `/AGENTS.md` for `x-op-geo` -> absent.
- **Evidence:** Direct HTTP verification on `dev.openpride.run` (`2026-12-11T11:55Z`) + `openpride-android/app/src/main/java/run/openpride/app/data/Api.kt:91` (`put("x-op-geo", "optional")`).
- **Proposed Fix:** Either return online-only events by default on public REST endpoints (now that Web, iOS, and Android all support nullable venue/city) or explicitly document the `x-op-geo: optional` header in `/openapi.json` and `/AGENTS.md`.
- **User Impact:** External AI agents and third-party API integrations following `/openapi.json` and `/AGENTS.md` silently miss all online-only LGBTQ+ events and hit false `404` responses.

#### QA-OPENPRIDE-WEB-20261211-16
- **ID:** `QA-OPENPRIDE-WEB-20261211-16`
- **Timestamp:** `2026-12-11T11:57:50Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Web App`
- **Location:** Public REST query parsing — `GET /api/v1/events`, `GET /api/v1/news`, `GET /api/v1/places`
- **Description:** Invalid query parameters trigger unhandled HTTP `500 {"error":"server_error"}` responses (uncaught PostgreSQL negative LIMIT/OFFSET and invalid date-cast errors) instead of `400 Bad Request` or safe clamping: `GET /api/v1/events?limit=-1`, `/api/v1/events?offset=-1`, `/api/v1/events?from=not-a-date`, `/api/v1/events?to=not-a-date`, `/api/v1/news?limit=-1`, `/api/v1/news?offset=-1`, and `/api/v1/places?limit=-1` all return `500 {"error":"server_error"}` (whereas `/api/v1/organizations`, `/api/v1/resources`, and `/api/v1/groups` safely clamp `limit=-1` to `200`).
- **Steps to Reproduce:**
  1. Call `GET https://dev.openpride.run/api/v1/events?limit=-1` or `GET https://dev.openpride.run/api/v1/events?from=not-a-date`.
  2. Call `GET https://dev.openpride.run/api/v1/news?limit=-1`, `GET /api/v1/news?offset=-1`, and `GET /api/v1/places?limit=-1`.
- **Evidence:** Live HTTP checks on `dev.openpride.run` (`2026-12-11T11:57Z–11:58Z`) returned `500 {"error":"server_error"}` for all 7 requests above.
- **Proposed Fix:** Validate and clamp `limit` (`1..100`) and `offset` (`>= 0`) and validate ISO-8601 `from`/`to` dates with Zod before executing SQL queries, returning `400 {"error":"invalid_query"}` on malformed dates.
- **User Impact:** Malformed URLs from third-party clients, crawlers, or AI agents trigger 5xx server errors and noisy error-rate alerts.

---

### iOS App (`openpride-ios` @ `22ab129` on Mac128 Simulators)

- **Environment:** `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) & `OpenPride QA iPad Pro 13` (`21DF5913-9484-4528-A2CB-B78E39E83430`), iOS 27.2 Simulator, `-OPEnvironment dev`, targeting `https://dev.openpride.run`.
- **Unit Tests:** `OpenPrideTests` **137/137 passed, 0 failures** (`2.437s`). **0 new crash logs** in `~/Library/Logs/DiagnosticReports`.
- **Verified Note:** Confirmed `PasteButton` on `openpride://capture` (`10_capture_en_light.png` vs `20_capture_with_clip_en_light.png`) correctly renders vibrant `#6D28D9` when clipboard contains a URL/text and dims only when empty.

#### QA-OPENPRIDE-IOS-20261211-05
- **ID:** `QA-OPENPRIDE-IOS-20261211-05`
- **Timestamp:** `2026-12-11T11:40:15Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `iOS App`
- **Location:** Native iOS Event Detail (`openpride://events/demo-pride-run-training`, `openpride://events/fx-hybrid-circle-1`, `openpride://events/fx-cancelled-gathering`)
- **Description:** Two iOS-vs-Web parity regressions on native Event Detail: (1) when an event's `summary` and `description` are identical (`Demo: Pride run training`), iOS renders both back-to-back verbatim (`"Demo event for testing filters."` in bold immediately followed by `"Demo event for testing filters."` in regular text — Web fixed this in Pass 20 `QA-20261209-OP-WEB-008`); (2) the location line renders raw ISO-3166 country codes (`"Fixture venue, Lisboa, PT"`, `"Demo venue, Lisboa, PT"`) instead of localized country names (`"Portugal"`, which Web fixed in Pass 17 `openpride #186`).
- **Steps to Reproduce:**
  1. Launch `OpenPride.app` with `-OPEnvironment dev -OPInitialLink openpride://events/demo-pride-run-training`.
  2. Inspect the location row (`Demo venue, Lisboa, PT`) and the two consecutive summary/description lines below the action buttons.
  3. Launch with `-OPInitialLink openpride://events/fx-hybrid-circle-1` in EN and PT-PT (`12_hybrid_pt_dark_axxl.png`) and observe `Fixture venue, Lisboa, PT`.
- **Evidence:** Live Simulator screenshots `04_paid_en_light.png` (verbatim duplicate `"Demo event for testing filters."` + `"Lisboa, PT"`), `02_hybrid_en_light.png`, `03_cancelled_en_light.png`, and `12_hybrid_pt_dark_axxl.png`.
- **Proposed Fix:** Deduplicate `event.description` when it equals `event.summary` (trimmed, case-insensitive) in SwiftUI `EventDetailView`, and format ISO country codes via `Locale.current.localizedString(forRegionCode:)`.
- **User Impact:** Eliminates redundant text clutter and raw country abbreviations on every native iOS event page.

#### QA-OPENPRIDE-IOS-20261211-06
- **ID:** `QA-OPENPRIDE-IOS-20261211-06`
- **Timestamp:** `2026-12-11T11:41:30Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `iOS App`
- **Location:** Native iOS Event Not Found empty state (`openpride://events/nonexistent-qa-slug`) at `AX-XL` and `AX-XXXL` Dynamic Type in `pt-PT`
- **Description:** When Dynamic Type is set to `accessibility-extra-large` or `accessibility-extra-extra-extra-large` in Portuguese (`pt-PT`), the `"Tentar de novo"` retry button wraps onto two lines (`"Tentar
de novo"`) with **leading (left) alignment** inside the centered pill button instead of centered text alignment.
- **Steps to Reproduce:**
  1. Set simulator content size to `accessibility-extra-large` or `accessibility-extra-extra-extra-large` and language to `pt-PT`.
  2. Launch `OpenPride.app` with `-OPEnvironment dev -OPInitialLink openpride://events/nonexistent-qa-slug`.
  3. Observe `"Tentar
de novo"` alignment inside the retry pill.
- **Evidence:** Live Simulator screenshots `13_notfound_pt_dark_axxl.png` and `21_notfound_pt_axxxxl.png`.
- **Proposed Fix:** Add `.multilineTextAlignment(.center)` to the empty/error state retry `Button` label in SwiftUI.
- **User Impact:** Minor visual polish defect for low-vision Portuguese/Spanish users using Accessibility Dynamic Type.

---

### Android App (`openpride-android` @ `57c68d1` on Mac128 Emulator)

- **Environment:** `emulator-5554` (Android API 35) on Mac128 under `/tmp/qa-android-emu.lock` (released cleanly after uninstalling staging test APK).
- **Build & Unit Tests:** `./gradlew :app:testStagingDebugUnitTest :app:assembleStagingDebug --no-daemon` — **BUILD SUCCESSFUL**, **50/50 unit tests passed, 0 failures** (`ApiClientTest` 9, `AttendanceTest` 12, `DayPlanTest` 8, `LinkPolicyTest` 5, `LinksTest` 5, `ModelsTest` 4, `PracticalTest` 7).
- **Live Hands-On Walkthrough:** 13 screenshots + `uiautomator` dumps (`01_discover_light.png` – `15_share_valid_utm.png`), **0 AndroidRuntime crashes**, cold launch `780ms`. Verified `"Ways to attend"` (`05_hybrid_detail_top.png`) and `"Before you go"` (`03_paid_detail_top.png`, `04_paid_detail_scrolled.png`) render cleanly, and `ACTION_SEND` `https://meet.google.com/abc-defg-hij` is properly blocked locally (`14_share_meet.png`).

#### QA-OPENPRIDE-AND-20261211-03
- **ID:** `QA-OPENPRIDE-AND-20261211-03`
- **Timestamp:** `2026-12-11T11:46:40Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `Android App`
- **Location:** `openpride-android` (`57c68d1`) — `app/src/main/res/values-pt/strings.xml` (lines 24, 33, 47, 50, 63, 77, 90, 98, 128, 134, 161, 166, 170–172)
- **Description:** Portuguese strings in `values-pt/strings.xml` use formal `você` and Brazilian-style explicit `"só você vê isto"` / `"só você o vê"` (`capture_draft` L33, `attend_private_hint` L170, `attend_my_choice` `"O seu plano"` L166, `account_intro` `"Use a sua conta OpenPride. Novo por aqui? Crie uma em openpride.run."` L63), diverging from Web (Pass 17 standardized PT-PT to informal `tu` across 137 strings) and iOS (`tu`). Additionally, `account_intro` L63 hardcodes `openpride.run` on staging builds.
- **Steps to Reproduce:**
  1. Inspect `app/src/main/res/values-pt/strings.xml` lines 24–172 (or switch emulator locale to `pt-PT` and inspect Save a link, Event Detail Ways to attend, and Account screens).
- **Evidence:** Direct inspection of `values-pt/strings.xml` on `develop` (`57c68d1`): 15+ strings use `você`/`seu`/`sua`/`confirme`/`Escolheu` (note: iOS `Localizable.xcstrings:23533` also still has one residual `"só você vê isto"` string in `pt-PT`).
- **Proposed Fix:** Align `values-pt-rPT/strings.xml` (and iOS `Localizable.xcstrings:23533`) to European Portuguese informal `tu` (matching Web Pass 17), separate `values-pt-rBR` if Brazilian Portuguese is targeted, and inject `BuildConfig.WEB_HOST` into `account_intro`.
- **User Impact:** Produces unnatural mixed PT-BR/formal PT-PT phrasing across Android compared to Web and iOS.

#### QA-OPENPRIDE-AND-20261211-04
- **ID:** `QA-OPENPRIDE-AND-20261211-04`
- **Timestamp:** `2026-12-11T11:53:40Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `Android App`
- **Location:** `openpride-android` (`57c68d1`) — `app/src/main/java/run/openpride/app/ui/OpenPrideApp.kt` (`StatusChips` composable on Discover cards & Event Detail)
- **Description:** Non-interactive status badges (`Demo`, `Free`, `Cancelled`, `Rescheduled`) are rendered using Material 3 `AssistChip(onClick = {}, label = { Text(it) })` with a no-op click lambda. Visually (`01_discover_light.png`, `03_paid_detail_top.png`) and semantically they appear and announce to TalkBack as interactive buttons that do nothing when tapped.
- **Steps to Reproduce:**
  1. Open Discover or any Event Detail screen on Android (`app-staging-debug.apk`).
  2. Tap the `Demo`, `Free`, or `Cancelled` chip (or inspect `StatusChips` in `OpenPrideApp.kt` with TalkBack).
- **Evidence:** Live screenshots `01_discover_light.png`, `02_discover_scrolled.png`, `03_paid_detail_top.png`, `05_hybrid_detail_top.png` and `OpenPrideApp.kt` (`AssistChip(onClick = {}, label = { Text(it) })`).
- **Proposed Fix:** Replace no-op `AssistChip` badges with non-clickable Material 3 `Surface` pill tags (`Modifier.semantics { ... }` without `Role.Button` or click handler).
- **User Impact:** Prevents confusing dead taps and reduces TalkBack accessibility noise on every event card.

---

### Chrome Extension (`openpride-chrome-extension` @ `476a42c` — Static & Unit Audit)

> **Testing Scope Note:** Interactive Chrome Extension runtime testing in Google Chrome was deferred per the strict built-in-browser-only directive (zero external Chrome/Chromium launches on Mac48). Static manifest/CSP inspection, `node scripts/check.mjs` policy audit (**check ok**), `vitest` unit test suite (**56/56 passed**), live Node module execution of `src/lib/url.js` & `src/lib/linkPolicy.js` across 23 edge-case vectors, and full `src/_locales/` + `src/popup.js` audit were executed on Mac128.

#### QA-OPENPRIDE-EXT-20261211-02
- **ID:** `QA-OPENPRIDE-EXT-20261211-02`
- **Timestamp:** `2026-12-11T11:36:20Z`
- **Priority:** `P3`
- **Status:** `open`
- **Platform:** `Chrome Extension`
- **Location:** `openpride-chrome-extension` (`476a42c`) — `src/_locales/pt_PT/messages.json` (`errMeetingLink`, `errAmbiguousLink`)
- **Description:** European Portuguese (`pt_PT`) copy mixes informal `tu` (`popupLead`: `"Revê"`, `privacy`: `"abres"`, `manualHint`: `"podes"`, `errOpen`: `"Tenta"`) with formal `você` imperative in `errMeetingLink` and `errAmbiguousLink` (`"Use a página pública do evento."`), whereas Web Pass 17 standardized all PT-PT strings to `tu` and `es/messages.json` consistently uses `"Usa"`.
- **Steps to Reproduce:**
  1. Inspect `src/_locales/pt_PT/messages.json` keys `popupLead`, `manualHint`, `errOpen`, `errMeetingLink`, and `errAmbiguousLink`.
- **Evidence:** Direct inspection of `src/_locales/pt_PT/messages.json` on `develop` (`476a42c`): `errMeetingLink` and `errAmbiguousLink` read `"Use a página pública do evento."` while all surrounding strings use `tu`.
- **Proposed Fix:** Change `"Use a página pública do evento."` to `"Usa a página pública do evento."` in `errMeetingLink` and `errAmbiguousLink` in `src/_locales/pt_PT/messages.json`.
- **User Impact:** Maintains natural, consistent European Portuguese tone across OpenPride web and extension surfaces.