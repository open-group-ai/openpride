# openpride.run QA report 2026-12-18

Additions kept apart from [the running report](qa-openpride-2026-12-17.md).


---

## 2026-12-18 Verification & New Findings

### Audit Metadata & Coverage (Wave 27)
- **Active Window:** `2026-12-18T15:30:27Z` → `2026-12-18T15:42:47Z` (Phase 1 non-browser + live Antigravity Browser Passes 1 & 2).
- **Target Staging Build:** `https://dev.openpride.run` — `GET /readyz`: `ok: true`, `env: "development"`, `revision: "ae811ad04ce276f1844513a434205e50d1c66b12"` (PR `#510`), `builtAt: "2026-12-18T11:44:44Z"`, `db: "ok"`. Production (`openpride.run`) untouched.
- **Overnight Repo Activity (since `2026-12-17`):**
  - `openpride@develop` (HEAD `16e0b2f`): PRs `#482`, `#488`, `#490`, `#494`, `#495`, `#499`, `#502`, `#505`, `#507`, `#510` (+ task updates `#492`–`#513`).
  - `openpride-ios@develop` (HEAD `f58ad1e`): PRs `#39`, `#40`, `#41`.
  - `openpride-android@develop` (HEAD `aa3e101`): PRs `#35`, `#36`, `#37`, `#38`, `#39`.
- **Platforms Covered (5/5):**
  - **`homepage` & `web`:** Built-in Antigravity browser only across `https://dev.openpride.run` (Pass 1 unauthenticated across `/`, `/discover`, `/cities`, `/cities/lisboa`, `/cities/porto`, `/places`, `/organizations`, `/community`, `/news`, `/news/sources`, `/concierge`, `/pricing`, `/signin`, `/signup`, `/login`, `/me*`, `/about`, `/support`, `/safety`, `/resources`, `/privacy`, `/terms`, `/agents`, `/404-qa-20261218` at `1440x900`, `768x1024`, `390x844`, `320x568`, Dark/System/Light, EN/PT-PT/ES; Pass 2 authenticated Demo Member flow, Concierge Chat & My needs, `/cities/lisboa` filters/map/modal, `/signin` & `/signup` validation/a11y, and 8-route Light Mode `pt-PT`/`es` sweep at `1280x800` & `375x812`) plus non-browser endpoint/header/API/MCP/CSRF checks.
  - **Reviewer & Demo Accounts (1Password Service Account):** **9/9 PASS (`200 OK`)** on `POST /api/v1/auth/login` with verified RBAC (`OpenPride iOS App Review` + `member`, `organizer`, `creator`, `nonprofit`, `aiMember`, `aiOrganizer` -> `["member"]`, `/admin/*` `403`; `moderator` -> `["member","moderator"]`, `/admin/overview` `200`, `/admin/users` `403`; `admin` -> `["member","admin"]`, both `200`). Dedicated Google Play reviewer login is missing in 1Password (see `QA-OPENPRIDE-AND-20261218-01`).
  - **`ios` (Mac128):** Fresh clone of `openpride-ios@develop` (`f58ad1e`), `xcodegen generate`, `OpenPrideTests` on temporary iOS 27.2 simulator `QA-OpenPride-W27-20261218` (removed via `trap`): **147/147 PASSED (`0` failures, `2.81s`)**. Built & launched `OpenPride.app` (`run.openpride.app -OPEnvironment dev`) with zero crash logs (`simctl io screenshot` timed out with `NSPOSIXErrorDomain code=60: Timeout waiting for screen surfaces` on headless Mac128 while 3 unrelated simulators were booted).
  - **`android` (Mac128):** Fresh clone of `openpride-android@develop` (`aa3e101`) ran `./gradlew testStagingDebugUnitTest --no-daemon` (JDK 21): **68/68 PASSED (8 suites, `0` failures)**. On `emulator-5554` (atomic `/tmp/qa_android.lock`), `run.openpride.app.staging` cold-launched (`848ms`), handled deep link `/events/fx-cancelled-gathering` (`Status: ok`), zero crashes; installed staging APK remains stale (`versionCode=5`, `2026-12-16 09:53:33`).
  - **`chrome-extension` (`v1.15.15`, HEAD `33132c6`):** OpenPride module (`src/apps/openpride/*`) audited; `node --test test/openpride.test.js` **14/14 PASS** (`208ms`); 17/17 `openpride_*` i18n keys present across `en`, `es`, `pt_BR`, `pt_PT`.

### Prior Findings Verification (2026-12-18)

| Original ID | Original Date | Platform | Status (2026-12-18) | Verification Evidence |
|---|---|---|---|---|
| `QA-OPENPRIDE-HOMEPAGE-20261217-01` | 2026-12-17 | `homepage` | `fixed` | Old 549 KB `/lisboa-august-dominus.jpg` removed (`404`); replaced by WebP `/img/hero.webp` (89 KB), `/img/hero-1600.webp` (138 KB), `/img/lisboa.webp` (130 KB), `/img/porto.webp` (65 KB) with `cache-control: public, max-age=86400, stale-while-revalidate=604800`; Browser Pass 1 confirmed all load `200 OK` with visible bounding boxes. |
| `QA-OPENPRIDE-WEB-20261217-01` | 2026-12-17 | `web` | `fixed` | PR `#482` & `#507` deployed (`ae811ad`); Browser Pass 2 verified mobile `375x812` `/concierge` across `pt-PT` & `es` with zero overlap and clean `60px` bottom bar clearance. |
| `QA-OPENPRIDE-WEB-20261217-02` | 2026-12-17 | `web` | `fixed` | PR `#482` deployed (`ae811ad`): `apps/web/src/pages/Inbox.tsx` runs `isPublicLink` / `findPrivateAccess` client-side prior to `POST /api/v1/me/inbox`, blocking private/meeting links before any network request. |
| `QA-OPENPRIDE-WEB-20261217-03` | 2026-12-17 | `web` | `fixed` | PR `#482` deployed (`ae811ad`): `apps/web/src/pages/admin/panels.tsx` renders integration notes in `<p>` / `<dl>` with `[overflow-wrap:anywhere]` instead of `<pre>` with `break-all` and JSON quotes. |
| `QA-OPENPRIDE-WEB-20261217-04` | 2026-12-17 | `web` | `fixed` | Live `POST /api/v1/auth/login` rate limit returns `HTTP 429` with `{"error":"rate_limited"}` + `Retry-After` header; `GET /.well-known/agent-card.json` description now includes member-scoped private inbox and outing-planning tools via OAuth. |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261217-01` | 2026-12-17 | `chrome-extension` | `fixed` | Verified in `v1.15.15` (`33132c6`, commit `e0be784`): `node --test test/openpride.test.js` passes `14/14`, including regression coverage for period-ended contact emails, quoted URLs, and colon fields in invites. |
| `QA-OPENPRIDE-IOS-20261216-02` | 2026-12-16 | `ios` | `fixed` | Fresh build of `openpride-ios@develop` (`f58ad1e`, PR `#41`) passed `147/147` `OpenPrideTests` and launched `run.openpride.app -OPEnvironment dev` cleanly on temp iOS 27.2 simulator `QA-OpenPride-W27-20261218` with zero crash logs. |
| `QA-OPENPRIDE-ANDROID-20261217-01` | 2026-12-17 | `android` | `still_open` | Source fixes in PRs `#35`–`#39` (`aa3e101`) pass `68/68` Gradle staging unit tests, **but** Mac128 `emulator-5554` still runs stale `run.openpride.app.staging` (`versionCode=5`, `lastUpdateTime=2026-12-16 09:53:33`), predating PR `#33` and `#35`–`#39`. |
| `QA-OPENPRIDE-WEB-20261216-01` | 2026-12-16 | `web` | `still_open` | `/api/v1/admin/integrations` still reports `inference: not_configured`; live Browser Pass 2 confirmed `/concierge` `Chat` falls back to `"Basic mode"` and `Step by step` guides stop at `"No inference: basic mode"`. |

*(Summary: **7 prior fixed**, **2 prior still open**.)*

### New Actionable Findings (2026-12-18)

#### QA-OPENPRIDE-HP-20261218-01
- **ID:** QA-OPENPRIDE-HP-20261218-01
- **Timestamp:** 2026-12-18T15:35:00Z
- **Priority:** P1
- **Status:** fixed (2026-12-27): the language file is tried twice, then a reload button appears; the page shell offers a reload link after 8 seconds without scripts
- **Platform:** homepage
- **Location:** `https://dev.openpride.run/` — initial dynamic locale chunk load (`/assets/en-*.js`)
- **Description:** When the initial dynamic locale bundle (`GET /assets/en-DT8_3fyc.js`) fails to load (`status: 0`), the SPA renders an unusable blank dark screen showing only an unstyled `Agents` fallback link, with no error boundary, loading message, or retry action.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/` on a cold load when the locale chunk fetch (`/assets/en-*.js`) is aborted or fails (`status: 0`).
  2. Observe the rendered document.
- **Evidence:** Browser Pass 1 Step 2 recorded `GET https://dev.openpride.run/assets/en-DT8_3fyc.js` failing with `status: 0` (`ok: false`), leaving `/` completely blank dark except for the static `<nav><a href="/agents">Agents</a></nav>` inside `#root`. Reloading resolved the fetch (`200 OK`).
- **Proposed Fix:** Add a top-level React error boundary and automatic retry (with inline English fallback strings or a visible `"Retry loading"` prompt) around dynamic locale chunk imports so transient network failures never strand visitors on an empty dark screen.
- **User Impact:** First-time visitors on flaky mobile connections or immediately after a deploy can hit a dead blank page with no guidance to reload.

#### QA-OPENPRIDE-WEB-20261218-01
- **ID:** QA-OPENPRIDE-WEB-20261218-01
- **Timestamp:** 2026-12-18T15:39:00Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/me/inbox`
- **Description:** The authenticated Private Inbox page renders two nested `<main>` landmarks, violating HTML/WAI-ARIA single-`<main>` landmark semantics.
- **Steps to Reproduce:**
  1. Sign in as Demo Member on `https://dev.openpride.run/signin` and open `https://dev.openpride.run/me/inbox`.
  2. Inspect the DOM for `<main>` elements (`document.querySelectorAll('main').length`).
- **Evidence:** Browser Pass 2 observed 2 nested `<main>` elements on `/me/inbox` (also triggering strict landmark locator ambiguity).
- **Proposed Fix:** Replace the inner `<main>` inside the `/me/inbox` page component with a `<section>` (with `aria-labelledby`) or `<div>`, retaining only the layout's outer `<main>` landmark.
- **User Impact:** Confuses screen-reader landmark navigation and skip-to-content targets for assistive-technology users.

#### QA-OPENPRIDE-WEB-20261218-02
- **ID:** QA-OPENPRIDE-WEB-20261218-02
- **Timestamp:** 2026-12-18T15:39:30Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/concierge` (Desktop top nav & `375x812` mobile bottom nav)
- **Description:** Navigating to `/concierge` marks the `Plan` (`Plano`) nav item (which links to `/me/plans`) as active in both the desktop top navigation bar and the mobile bottom navigation bar, even though Pride Concierge has its own dedicated header trigger.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/concierge` on desktop (`1280x800`) and mobile (`375x812`).
  2. Observe which navigation item displays the active/current state.
- **Evidence:** Browser Pass 2 confirmed `Plan` / `Plano` is highlighted as active while on `/concierge` across both desktop and mobile viewports.
- **Proposed Fix:** Scope `Plan` active-route matching strictly to `/me/plans*` and apply the active state to the dedicated Pride Concierge control when on `/concierge*`.
- **User Impact:** Misleads users about their current location and causes confusion between Pride Concierge and saved personal plans (`/me/plans`).

#### QA-OPENPRIDE-WEB-20261218-03
- **ID:** QA-OPENPRIDE-WEB-20261218-03
- **Timestamp:** 2026-12-18T15:40:00Z
- **Priority:** P2
- **Status:** fixed (2026-12-27): reload and Back restore the search from the browser's own history entry; search words stay out of the address on purpose, for privacy
- **Platform:** web
- **Location:** `https://dev.openpride.run/discover` (Search input)
- **Description:** While city (`?city=Lisboa`) and `free=true` filter pills synchronize to URL query parameters and survive page reloads, text typed into the `/discover` search box does not update URL parameters and is cleared on reload.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/discover`, apply a city/free filter and type a search term into the search box.
  2. Observe the URL bar and reload the page.
- **Evidence:** Browser Pass 2 verified `?city=Lisboa` and `free=true` persisted 5 filtered events across reload, whereas typed search text did not update the URL and was lost on reload.
- **Proposed Fix:** Sync the debounced `/discover` search term to `?q=` in URL search params and hydrate the search input from `?q=` on initial mount.
- **User Impact:** Prevents sharing search URLs and loses user search context on browser refresh or Back navigation.

#### QA-OPENPRIDE-WEB-20261218-04
- **ID:** QA-OPENPRIDE-WEB-20261218-04
- **Timestamp:** 2026-12-18T15:40:20Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/*` (Client-side router transitions)
- **Description:** Navigating between SPA routes after scrolling down preserves the previous page's vertical `scrollY` offset instead of resetting to the top of the new route.
- **Steps to Reproduce:**
  1. Scroll down to the footer on `https://dev.openpride.run/concierge` or `/discover`.
  2. Click a navigation link to another route.
  3. Observe the scroll position of the newly rendered page.
- **Evidence:** Browser Pass 2 confirmed destination routes opened mid-page or near the footer carrying over the previous `scrollY` offset.
- **Proposed Fix:** Add a `ScrollToTop` effect in the root router (`window.scrollTo(0, 0)` on `pathname` change when no hash anchor is targeted, while preserving history Back restoration where supported).
- **User Impact:** Disorients visitors who click navigation or footer links and land halfway down the destination page, missing the page heading and primary actions.

#### QA-OPENPRIDE-WEB-20261218-05
- **ID:** QA-OPENPRIDE-WEB-20261218-05
- **Timestamp:** 2026-12-18T15:36:00Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/404-qa-20261218`, `/.well-known/openid-configuration`, `GET /a2a`
- **Description:** Unknown frontend paths render the `"Page not found"` SPA view with HTTP `200 OK` (soft 404), and unimplemented protocol endpoints (`GET /.well-known/openid-configuration`, `GET /a2a`) also fall through to SPA HTML `200 OK` instead of returning HTTP `404`.
- **Steps to Reproduce:**
  1. Request `GET https://dev.openpride.run/404-qa-20261218`, `GET https://dev.openpride.run/.well-known/openid-configuration`, and `GET https://dev.openpride.run/a2a`.
  2. Inspect HTTP status codes and response content types.
- **Evidence:** Browser Pass 1 observed `/404-qa-20261218` returning HTTP `200 OK` while rendering `"Page not found · OpenPride"`; Phase 1 `curl` verified `GET /.well-known/openid-configuration` and `GET /a2a` return `200 text/html` SPA shell (whereas `POST /a2a` returns `404 {"error":"not_found"}`).
- **Proposed Fix:** Return HTTP `404` for unknown `/.well-known/*` and `/a2a` routes in the API/nginx layer (`application/json` `{"error":"not_found"}`) and return HTTP `404` alongside the `"Page not found"` shell for unmatched HTML routes.
- **User Impact:** Causes soft-404 indexing noise for search engines, monitoring alerts, and automated OAuth/OIDC or A2A discovery clients expecting proper `404` status codes.

#### QA-OPENPRIDE-HP-20261218-02
- **ID:** QA-OPENPRIDE-HP-20261218-02
- **Timestamp:** 2026-12-18T15:35:30Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** homepage
- **Location:** `https://dev.openpride.run/` — Top navigation bar (`Sign in` / `Create account`)
- **Description:** While `GET /api/v1/me` is in flight (or aborted during rapid navigation), the unauthenticated header omits `Sign in` and `Create account` buttons entirely and inserts them only after `/api/v1/me` resolves, causing visible header layout shift.
- **Steps to Reproduce:**
  1. Load `https://dev.openpride.run/` logged out (or navigate rapidly across pages while `/api/v1/me` is pending).
  2. Observe the top-right header controls before and after `/api/v1/me` finishes.
- **Evidence:** Browser Pass 1 observed guest auth CTAs disappearing during pending/aborted `/api/v1/me` requests and shifting the header upon resolution.
- **Proposed Fix:** Reserve fixed-width header skeleton space (or render unauthenticated CTAs optimistically when no session hint is present) so top-bar controls do not jump on load.
- **User Impact:** Creates visual jitter (CLS) and makes `Sign in` / `Create account` momentarily unclickable during page loads.

#### QA-OPENPRIDE-HP-20261218-03
- **ID:** QA-OPENPRIDE-HP-20261218-03
- **Timestamp:** 2026-12-18T15:36:20Z
- **Priority:** P2
- **Status:** open
- **Platform:** homepage
- **Location:** `https://dev.openpride.run/` (`Happening soon`) & `https://dev.openpride.run/news` (`/api/v1/news`)
- **Description:** On staging, the homepage `"Happening soon"` section queries `/api/v1/events?dates=first&limit=6&real=true` and renders `"No events yet."` even though `/discover` displays 10–12 demo/fixture events, and `/api/v1/news` returns `{"news":[]}` across all query variants despite active RSS sources listed on `/news/sources`.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/` and scroll to `"Happening soon"`; inspect `GET /api/v1/events?dates=first&limit=6&real=true`.
  2. Open `https://dev.openpride.run/news` and `GET /api/v1/news`.
- **Evidence:** Phase 1 `curl` confirmed `GET /api/v1/news` (empty, `lang=en`, `lang=pt`, `locale=en`, `locale=pt-PT`, `city=lisboa`) and `lisboa.news` all return `[]`, while `/api/v1/events` has 12 demo/fixture items; Browser Pass 1 confirmed both homepage `"Happening soon"` and `/news` render empty while `/discover` shows 10 events and `/news/sources` lists verified RSS feeds.
- **Proposed Fix:** On development/staging environments (or when `real=true` yields 0 items), surface a clear link to preview demo events on `/discover` and seed at least 2–3 fixture news items (or run the staging RSS ingest job) so PR `#488`/`#499` news strip layouts can be verified end-to-end.
- **User Impact:** Leaves primary landing and news showcases looking empty on staging and prevents QA/reviewers from verifying the landing news strip and event cards in place.

#### QA-OPENPRIDE-AND-20261218-01
- **ID:** QA-OPENPRIDE-AND-20261218-01
- **Timestamp:** 2026-12-18T15:32:57Z
- **Priority:** P3
- **Status:** open
- **Platform:** android
- **Location:** 1Password vault inventory (`Open Group - Production` / `Open Group - Development`) — Google Play reviewer login
- **Description:** While `OpenPride iOS App Review` and all 8 `Development demo` logins exist and authenticate (`200 OK`) on `dev.openpride.run`, no dedicated Google Play / Android reviewer login account exists in 1Password.
- **Steps to Reproduce:**
  1. Query OpenPride items in 1Password (`op item list` / `op_index_20261218.json`).
  2. Inspect reviewer login entries across iOS and Android.
- **Evidence:** Phase 1 `op item list` returned 22 OpenPride items including `OpenPride iOS App Review` (`LOGIN`) and Android upload keystore/passphrase, with zero Android / Google Play reviewer login entries.
- **Proposed Fix:** Provision a dedicated Google Play reviewer account (or explicitly document shared reviewer credential policy in 1Password notes for Play Console App Access) and store it in 1Password alongside `OpenPride iOS App Review`.
- **User Impact:** Risks Google Play review delays or credential reuse ambiguity during Android store submissions and automated QA waves.

#### QA-OPENPRIDE-WEB-20261218-06
- **ID:** QA-OPENPRIDE-WEB-20261218-06
- **Timestamp:** 2026-12-18T15:40:45Z
- **Priority:** P3
- **Status:** fixed (2026-12-27): long placeholders end in an ellipsis; the chip row fade and the translated region name were already in place
- **Platform:** web
- **Location:** `https://dev.openpride.run/` & `/discover` (`320x568` EN, `375x812` `pt-PT`) and `/resources` (`pt-PT`)
- **Description:** On narrow mobile viewports, search input placeholders clip mid-word (`320x568` EN hero `Try “free events this v`, `/discover` `Search by name, cit`; `375x812` `pt-PT` `/discover` `Pesquisar por nome, cidade`), the horizontal `/discover` filter chip strip cuts off the rightmost visible chip without a scroll hint/fade, and `/resources` in `pt-PT` renders the region badge `"EUROPE"` untranslated.
- **Steps to Reproduce:**
  1. View `/` and `/discover` at `320x568` (EN) and `/discover` at `375x812` (`pt-PT`).
  2. Switch locale to `pt-PT` and visit `/resources`.
- **Evidence:** Browser Pass 1 & Pass 2 observed mid-word placeholder clipping on both `/` and `/discover`, hard-clipped rightmost chip in the scrollable filter bar, and untranslated `"EUROPE"` badge on `/resources` in `pt-PT`.
- **Proposed Fix:** Shorten mobile search placeholders (or swap to compact placeholders below `380px`), add a subtle right-edge gradient mask/scroll hint on the `/discover` chip bar, and map `"EUROPE"` through i18n (`Europa` in `pt-PT`/`es`).
- **User Impact:** Minor visual polish and localization inconsistencies on compact phones and Portuguese-speaking visitors.

#### QA-OPENPRIDE-WEB-20261218-07
- **ID:** QA-OPENPRIDE-WEB-20261218-07
- **Timestamp:** 2026-12-18T15:36:52Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/*` footer (`Other Open Group apps`) & `POST https://dev.openpride.run/mcp`
- **Description:** Two minor cross-environment / API ergonomics mismatches:
  1. On staging (`dev.openpride.run`), footer `"Other Open Group apps"` links point to production `https://openparty.run/` and `https://openmedia.run/` instead of staging `dev.*` counterparts.
  2. On `POST /mcp`, `city.overview` and `city.search_places` accept `cityId` (UUID) whereas `city.search_events` requires `city` (string), creating parameter naming asymmetry across sibling city tools.
- **Steps to Reproduce:**
  1. Inspect footer links on `https://dev.openpride.run/`.
  2. Call `POST https://dev.openpride.run/mcp` `tools/call` for `city.overview`, `city.search_places`, and `city.search_events`.
- **Evidence:** Browser Pass 1 confirmed footer links point to `https://openparty.run/` and `https://openmedia.run/`; Phase 1 MCP testing confirmed `city.search_events` rejected `{"cityId": "<uuid>"}` with `invalid_arguments` (`expected string` for `city`), while `city.overview` and `city.search_places` required `cityId`.
- **Proposed Fix:** Derive staging cross-app footer links from environment config (or label production links), and allow `city.search_events` to accept `cityId` as well as `city` (or standardize across `city.*` MCP tools).
- **User Impact:** Testers clicking footer links on staging accidentally jump into production apps, and MCP agent integrators hit avoidable parameter-validation errors when chaining `city.resolve` into `city.search_events`.

#### QA-OPENPRIDE-EXT-20261218-01
- **ID:** QA-OPENPRIDE-EXT-20261218-01
- **Timestamp:** 2026-12-18T15:32:10Z
- **Priority:** P3
- **Status:** open
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.15.15`, `33132c6`) — `src/apps/openpride/transfer.js:1`, `manifest.json`, `_locales/*/messages.json`
- **Description:** In the shared unpacked extension source, `src/apps/openpride/transfer.js` hardcodes `export const origin = "https://openpride.run"` and `manifest.json` `externally_connectable` only allows `https://openpride.run/*` (omitting `https://dev.openpride.run/*` unless rewritten by `package.py`); additionally, `openpride_tabRefused` (`"Paste a public HTTPS event link"`) still omits mentioning invitations and posters added in v1.15.6.
- **Steps to Reproduce:**
  1. Inspect `src/apps/openpride/transfer.js:1`, `manifest.json` (`externally_connectable`), and `_locales/en/messages.json` (`openpride_tabRefused`).
- **Evidence:** Phase 1 static audit confirmed `origin = "https://openpride.run"`, `externally_connectable` excludes `https://dev.openpride.run/*`, and `openpride_tabRefused` reads `"Paste a public HTTPS event link"` while `openpride_paste` reads `"Paste invite or public link"` and `openpride_image` reads `"Or choose a poster"`.
- **Proposed Fix:** Document or expose a clean staging build target for `dev.openpride.run` QA (including `externally_connectable` in dev builds) and update `openpride_tabRefused` across all 4 locales (`en`, `es`, `pt_BR`, `pt_PT`) to mention pasting an invite, link, or choosing a poster.
- **User Impact:** Complicates staging extension handoff testing and gives members incomplete guidance when opening the extension on an unsupported tab.

### New UX & Product Improvement Opportunities (2026-12-18)

1. **Resilient Locale Loading & Header Auth Skeletons (`homepage` / `web`):** Add an error boundary + retry UI for failed i18n chunk loads and reserve header CTA space so `Sign in` / `Create account` never shift while `/api/v1/me` resolves.
2. **Scroll-to-Top Restoration on Route Navigation (`web`):** Reset scroll position to `top: 0` on SPA route changes so visitors navigating from scrolled pages or the footer always land at the new page header.
3. **Shareable Search URLs (`?q=`) & Mobile Chip Scroll Hint on `/discover` (`web`):** Sync typed search text to `?q=` alongside city/free filters, shorten narrow-viewport placeholders, and add a subtle right-edge fade on horizontal filter chip bars.
4. **Dedicated Active State for Pride Concierge & Single-`<main>` Semantics (`web`):** Stop highlighting `Plan` (`/me/plans`) when on `/concierge` and remove the nested `<main>` inside `/me/inbox`.
5. **Staging Showcase Continuity (`homepage` / `web`):** When `real=true` events or `/api/v1/news` are empty on staging, link directly to demo events on `/discover` and seed representative fixture news items so the landing strip can be QA'd end-to-end.
6. **Automated Mac128 Staging APK Refresh & Google Play Reviewer Account (`android` / QA Ops):** Update `run.openpride.app.staging` on `emulator-5554` when `openpride-android@develop` merges new PRs and add a dedicated Play reviewer login item in 1Password.
