# QA Report: openpride.run (2026-12-15)

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T13:13:17Z
DONE: Resolved development drift and demo access, deployed the discovery and Concierge fixes, and verified the production reviewer login.
NEXT: Track store delivery under OP-EVO-2026-12-16-02. Fortune Comet created the OpenPride record and Publisher accepted bundle 5 into an edit. Verify distribution before closing this report.
BLOCKER: Apple reached Waiting for Review with build 202612160001. Chrome submission remains outstanding. Play denied validation and commit with HTTP 403. No internal release confirmed.
REF: https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/447 https://dev.openpride.run https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-13.md https://github.com/open-group-ai/openpride/pull/27 https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run https://github.com/open-group-ai/openpride/pull/372 https://github.com/open-group-ai/openpride/pull/373 https://github.com/open-group-ai/openpride/pull/374 https://github.com/open-group-ai/prompts/pull/35 https://github.com/open-group-ai/openpride/pull/375 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/108 https://github.com/open-group-ai/openpride-android/pull/27 https://github.com/open-group-ai/openpride/pull/376 https://github.com/open-group-ai/openpride/pull/377 https://github.com/open-group-ai/openpride/pull/378 https://github.com/open-group-ai/openpride/pull/379 https://github.com/open-group-ai/openpride/pull/381 https://github.com/open-group-ai/openpride/pull/382 https://github.com/open-group-ai/openpride/pull/383 https://github.com/open-group-ai/openpride/pull/384 https://github.com/open-group-ai/openpride/pull/385 https://github.com/open-group-ai/openpride/pull/386 https://github.com/open-group-ai/openpride/pull/387 https://github.com/open-group-ai/openpride-ios/pull/33 https://github.com/open-group-ai/openpride-android/pull/28 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/111 https://github.com/open-group-ai/prompts/pull/39 https://github.com/open-group-ai/openpride/pull/389 https://github.com/open-group-ai/openpride/pull/390 https://github.com/open-group-ai/openpride/pull/391 https://github.com/open-group-ai/openpride/pull/392 https://github.com/open-group-ai/openpride/pull/393 https://github.com/open-group-ai/openpride/pull/394 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/396 https://github.com/open-group-ai/openpride/actions/runs/49747241959 https://github.com/open-group-ai/openpride/pull/410 https://github.com/open-group-ai/openpride/pull/411 https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/120

---

## Audit Metadata & Scope

- **Target Domain:** `openpride.run` — **strictly dev/staging tested (`https://dev.openpride.run` @ `51.77.85.58`)**; production (`openpride.run` @ `51.79.96.92`) untouched. (`app.dev.openpride.run` does not resolve via DNS.)
- **Active Testing Window:** `2026-12-15T18:30:15Z` → `2026-12-15T18:45:15Z` (**900s / 15.0 min** continuous hands-on testing).
- **Platforms & Builds Tested:**
  - **`homepage` & `web`:** `https://dev.openpride.run` (`readyz` reports `env: "development"`, `revision: "90bece0b12af"`, `builtAt: "2026-12-12T04:12:04Z"`, `db: "ok"`). Tested live in isolated Playwright Chromium (`1440x900`, `1024x768`, `390x844`, `320x568`; Light/Dark; EN/PT-PT/ES; guest + Demo Member + all 9 1Password role login attempts; MCP `POST /mcp`, `/capture`, `/concierge`, `/discover`, `/events/*`, `/places/*`, `/cities/*`, `/me/*`, `/signup`, `/signin`, static pages, discovery & PWA endpoints).
  - **`ios`:** Tested BOTH prebuilt simulator binary (`Dec 9`, `/Users/mc/openpride-ios-build/dd/.../OpenPride.app`) AND freshly compiled latest `open-group-ai/openpride-ios` `develop` (`ad93a6d`, PR #31) live on `mac128` simulator `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) with `-OPEnvironment dev`, Light/Dark, Default & `accessibility-extra-large` Dynamic Type; simulator shut down and temp files cleaned on exit.
  - **`android`:** Tested BOTH mobile Android Chrome on `mac128` `emulator-5554` (`dev.openpride.run`, `/discover`, `/events/fx-cancelled-gathering`, PWA `/manifest.webmanifest`) AND freshly built native staging debug APK from latest `open-group-ai/openpride-android` `develop` (`1694692`, PR #25, `./gradlew :app:testStagingDebugUnitTest :app:assembleStagingDebug` BUILD SUCCESSFUL) installed & launched live (`run.openpride.app.staging/run.openpride.app.MainActivity`, cold start `721ms`, `font_scale=1.0` & `2.0`, Light/Dark, zero `AndroidRuntime` crashes) coordinated with `/tmp/qa_android.lock`.
  - **`chrome-extension`:** Tested OpenPride-specific features in shared `open-group-ai-chrome-extension` (`develop` @ `1659027`, v1.12.3, `src/apps/openpride/`): `node --test test/openpride.test.js` (8/8 pass) + live isolated Chromium persistent profiles (`--load-extension`, cleaned up on exit) across `en-US`, `es-ES`, `es-419`, `pt-PT`, `pt-BR`, dark mode, Link Policy v2 vectors, and `fromSharedText` edge cases.

### Apple Reviewer & Demo Account Status (1Password Service Account Audit)

All 9 OpenPride accounts indexed in 1Password were tested against `https://dev.openpride.run/api/v1/auth/login` (and verified via real UI form submission at `https://dev.openpride.run/signin` for `ios_app_review`, `organizer`, and `admin`). No credentials were logged or exposed.

| Role / 1Password Item | Account Identifier | `dev.openpride.run` Login Result | Notes |
|---|---|---|---|
| Demo Member (UI button) | 1-click `"Continue as Demo Member"` (`POST /api/v1/auth/demo`) | **PASS (200)** | Only working auth path on dev; member RBAC enforced (`/admin` → `"No access"`). |
| `OpenPride iOS App Review` | `appreview@openpride.run` | **FAIL (401 `invalid_credentials`)** | Verified via API & `/signin` UI (`"Incorrect email or password."`). **Filed as P1 (`QA-OPENPRIDE-WEB-20261215-02`).** |
| `OpenPride — Development demo — member` | `demo-member@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Not provisioned or password out of sync on dev DB. |
| `OpenPride — Development demo — organizer` | `demo-organizer@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Verified via API & `/signin` UI. Blocks Organizer Studio QA. |
| `OpenPride — Development demo — nonprofit` | `demo-nonprofit@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Nonprofit role QA. |
| `OpenPride — Development demo — creator` | `demo-creator@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Creator role QA. |
| `OpenPride — Development demo — moderator` | `demo-moderator@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Moderation queue QA. |
| `OpenPride — Development demo — admin` | `demo-admin@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Verified via API & `/signin` UI. Blocks `/admin` QA. |
| `OpenPride — Development demo — aiMember` | `demo-ai-member@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks AI-operated member QA. |
| `OpenPride — Development demo — aiOrganizer` | `demo-ai-organizer@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks AI-operated organizer QA. |

---

## Prior Findings Verification

| Original ID | Original Date | Platform | Status (2026-12-15) | Verification Evidence |
|---|---|---|---|---|
| `QA-OPENPRIDE-WEB-20261213-01` | 2026-12-13 | `web` | `still_reproducing` | On `dev.openpride.run` (`90bece0b12af`), BOTH guest `/capture` check and signed-in `POST /api/v1/captures` still return `HTTP 200` for `https://service.onion/event` and `https://localhost.localdomain/event`, creating private drafts (`/capture?id=...`). Blocked on stale dev deploy (`QA-OPENPRIDE-WEB-20261215-01`). |
| `QA-OPENPRIDE-WEB-20261213-02` | 2026-12-13 | `web` | `still_reproducing` | `/discover` and `/concierge` cards for `fx-cancelled-gathering` still display literal `"categories.social"` on `dev.openpride.run`. |
| `QA-OPENPRIDE-WEB-20261213-03` | 2026-12-13 | `web` | `still_reproducing` | `/.well-known/agent-card.json` still declares `"schemes":["none"]` and 6 `public:read` skills only; `/.well-known/oauth-protected-resource` returns `200 text/html` (SPA fallback); `POST /mcp` invalid Bearer returns `401` with `resource_metadata="https://dev.openpride.run/AGENTS.md"` (Markdown). |
| `QA-OPENPRIDE-WEB-20261213-04` | 2026-12-13 | `web` | `still_reproducing` | On `/me/privacy`, newly created `QA-20261215-Agent` token row still renders `"End session"` button instead of `"Revoke token"`, and `<code>https://dev.openpride.run/mcp</code>` still wraps mid-word (`rectsCount: 2`, `https://dev.openpride.run/m` / `cp`). |
| `QA-OPENPRIDE-WEB-20261213-05` | 2026-12-13 | `web` | `verified_fixed` | On `/events/demo-pride-run-training`, clicking `Report` opened `<dialog open>` and pressing `Escape` dismissed it cleanly (`openBeforeEsc: true`, `openAfterEsc: false`). |
| `QA-OPENPRIDE-WEB-20261213-06` | 2026-12-13 | `web` | `verified_fixed` | In Chromium 1254 desktop (`02_discover_desktop.png`, `08_me_privacy.png`) and mobile (`16_mobile_390_footer.png`), `<select>` elements show a single clean chevron (`appearance: none` + gradient chevron; no double caret). |
| `QA-OPENPRIDE-WEB-20261213-07` | 2026-12-13 | `web` | `still_reproducing` | On `/events/fx-cancelled-gathering`, `"Add to calendar"` and `"Google Calendar"` remain clickable, empty `"Your plan (private)"` card renders when signed in, and literal `"Atmosphere None"` renders on both `fx-cancelled-gathering` and `fx-hybrid-circle-1`. |
| `QA-OPENPRIDE-WEB-20261213-08` | 2026-12-13 | `web` | `still_reproducing` | Partial: `/me` 10-tab tablist no longer clips at `1440x900` or `1024x768` (`clipped: []` in EN & PT-PT), and `POST /api/v1/analytics/events` had 0 aborted errors; however mobile `390x844` header still lacks a theme toggle (only in footer). |
| `QA-OPENPRIDE-HOMEPAGE-20261213-01` | 2026-12-13 | `homepage` | `still_reproducing` | `<meta name="description">` remains hardcoded in Portuguese across English & Spanish on `/` and all 7 static routes; SSR `GET /about` with `Accept-Language: en-US` still serves Portuguese `<title>` (`"OpenPride — comunidade, eventos e Pride Concierge"`), though client JS updates `<title>` post-hydration. |
| `QA-OPENPRIDE-LP-20261211-02` | 2026-12-11 | `homepage` | `still_reproducing` | Homepage DOM has 0 links to `/agents`, `/AGENTS.md`, or `/llms.txt` (`agentLinks: []`), and `GET /agents` still returns `200 text/markdown; charset=utf-8`. |
| `QA-20261209-OP-LP-003` | 2026-12-09 | `homepage` | `still_reproducing` | At `390x844` (`06_home_mobile_390.png`), H1 no longer breaks `"community"` mid-word (though `hyphens: auto` remains set), and Concierge input placeholder (`"E.g. something free in Porto this Saturday"`) still sits inside `width: 316px` (`clientWidth: 286px`). |
| `QA-20261209-OP-LP-006` | 2026-12-09 | `web` | `verified_fixed` | Live `/concierge` query `"alcohol-free family-friendly events in Porto"` honestly replied `"There are no published events matching this request yet."` instead of returning Lisboa events or contradicting event badges. |
| `QA-OPENPRIDE-LP-20261211-01` | 2026-12-11 | `homepage` | `verified_fixed` | At `390x844` (`16_mobile_390_footer.png`), footer copyright (`bottom: 732.3px`) cleanly clears the floating bottom nav bar with zero text overlap. |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261213-01` | 2026-12-13 | `chrome-extension` | `verified_fixed` | OpenPride is now integrated into shared `open-group-ai-chrome-extension` (`v1.12.3` `1659027`, `#app-openpride`, `src/apps/openpride/`), 8/8 unit tests pass, regional catalog loader (`messages.js`) handles `es` / `pt_BR` / `pt_PT`, and `OP-CHR-001` remains only a shared-store publication gate. |
| `QA-20261209-OP-EXT-002` / `QA-OPENPRIDE-EXT-20261211-01` | 2026-12-09 / 2026-12-11 | `chrome-extension` | `verified_fixed` | Verified live in isolated Chromium: `https://service.onion/event`, `https://localhost.localdomain/event`, `https://router.home.arpa/event`, `https://us02web.zoom.us/j/123456789`, `http://192.168.1.1/event`, `javascript:alert(1)`, secret tokens, userinfo, and non-443 ports are all refused with `aria-invalid="true"` and `goDisabled: true`. |
| `QA-20261209-OP-EXT-004` | 2026-12-09 | `chrome-extension` | `verified_fixed` | Tracking parameter copy properly distinguishes singular (`"One tracking parameter removed"`) vs plural (`"3 tracking parameters removed"`). |
| `QA-OPENPRIDE-ANDROID-20261213-01` | 2026-12-13 | `android` | `verified_fixed` | Verified live on `emulator-5554` with freshly built `openpride-android` (`1694692`): `StatusChips` uses `FlowRow` + non-interactive `Surface` pill badges (`OpenPrideApp.kt:373-379`), wrapping cleanly across 3 rows at `font_scale=2.0` (`03_op_apk_2x.png`) with zero clipping. |
| `QA-OPENPRIDE-AND-20261211-01` / `-02` / `QA-20261209-OP-AND-001..005` | 2026-12-09 / 2026-12-11 | `android` | `verified_fixed` | Verified live on `emulator-5554` (`01_op_apk_1x.png`, `02_op_apk_scrolled_1x.png`) & source: cards show `From €5.00`/`From €3.00`, `Online`/`In person and online`, `No physical venue`, `Part of a series`; `AndroidManifest.xml` uses `${appLinkHost}`; `Links.kt` enforces shared Link Policy v2 (`:app:testStagingDebugUnitTest` passed). Note: `dev.openpride.run/.well-known/assetlinks.json` still returns `404` (`OP-AND-B01`). |
| `QA-OPENPRIDE-IOS-20261213-01` | 2026-12-13 | `ios` | `verified_fixed` | Reproduced on cached Dec 9 binary (`06_not_found_ax_xl.png` descenders clipped), then verified fixed in freshly built Dec 14 `openpride-ios` (`ad93a6d`): `ErrorStateView` (`Components.swift:295-315`) applies `.lineLimit(nil).fixedSize(horizontal: false, vertical: true)` and `.buttonStyle(.opSecondary)` without fixed height; `OpenPride.app` built & ran cleanly at AX XL Dynamic Type (`01_home_light_new.png`). |
| `QA-OPENPRIDE-IOS-20261211-03` / `-04` | 2026-12-11 | `ios` | `verified_fixed` | Reproduced on cached Dec 9 binary (`03_cancelled_event.png`, `05_place_detail.png`), then verified fixed in freshly built Dec 14 `openpride-ios` (`ad93a6d`): `EventDetailScreen.swift:226,231` hides `calendarMenu` when `e.isCancelled`, and `CityScreens.swift:426-438` maps `neighborhoodSlug` to localized neighborhood name and formats languages via `L10n.languages(langs)`. |

---

## New Actionable Findings (2026-12-15)

### QA-OPENPRIDE-WEB-20261215-01
- **ID:** QA-OPENPRIDE-WEB-20261215-01
- **Timestamp:** 2026-12-15T18:30:16Z
- **Priority:** P1
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/readyz` (staging deployment pipeline for `open-group-ai/openpride` `develop`)
- **Description:** The `dev.openpride.run` staging server is stuck on a 3-day-old build (`revision: "90bece0b12af"`, `builtAt: "2026-12-12T04:12:04Z"`), despite dozens of PRs merged to `develop` on 2026-12-13 and 2026-12-14 (including PRs #213, #214, #215, #216, #217, #221, and #369). Consequently, every web/homepage fix delivered on Dec 13–14 (capture Link Policy v2 `.onion`/`localhost.localdomain` blocking, `categories.social` localization, MCP discovery sync, `"Revoke token"` button label, cancelled event calendar guard, localized SSR `<meta name="description">`) is still broken live on `dev.openpride.run`.
- **Steps to Reproduce:**
  1. Run `curl -sS https://dev.openpride.run/readyz`.
  2. Compare `revision` (`90bece0b12af`) and `builtAt` (`2026-12-12T04:12:04Z`) against `open-group-ai/openpride` `develop` HEAD (`d2b1c8c`, `2026-12-14T02:07:44Z`).
- **Evidence:** `GET https://dev.openpride.run/readyz` returned `HTTP 200` with `{"ok":true,"revision":"90bece0b12af","builtAt":"2026-12-12T04:12:04Z","env":"development","db":"ok",...}` while `dig +short dev.openpride.run` resolved to isolated staging IP `51.77.85.58` (distinct from prod `51.79.96.92`).
- **Proposed Fix:** Trigger and repair automated `develop` → `dev.openpride.run` deployment workflow (and verify CI/CD deploy health checks alert when `dev` lags `develop` HEAD by >1 hour). Re-run smoke verification on `dev.openpride.run` once `readyz` reflects latest `develop`.
- **User Impact:** Staging QA and pre-release validation cannot verify any fixes merged since Dec 12, creating high regression risk between `develop`, `dev.openpride.run`, and production.

### QA-OPENPRIDE-WEB-20261215-02
- **ID:** QA-OPENPRIDE-WEB-20261215-02
- **Timestamp:** 2026-12-15T18:33:51Z
- **Priority:** P1
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/signin` & `POST /api/v1/auth/login` (1Password demo & Apple reviewer accounts)
- **Description:** All 9 OpenPride accounts stored in 1Password fail authentication on `https://dev.openpride.run` with `HTTP 401 {"error":"invalid_credentials"}`: this includes the Apple App Review account (`appreview@openpride.run`, item `"OpenPride iOS App Review"`) and all 8 role-specific development demo accounts (`demo-member@openpride.invalid`, `demo-organizer@openpride.invalid`, `demo-nonprofit@openpride.invalid`, `demo-creator@openpride.invalid`, `demo-moderator@openpride.invalid`, `demo-admin@openpride.invalid`, `demo-ai-member@openpride.invalid`, `demo-ai-organizer@openpride.invalid`). Only the 1-click `"Continue as Demo Member"` button works on dev.
- **Steps to Reproduce:**
  1. Retrieve credentials from 1Password via service account for `appreview@openpride.run` or any `OpenPride — Development demo — <role>` item.
  2. Navigate to `https://dev.openpride.run/signin`, enter email & password, and click `Sign in` (or `POST /api/v1/auth/login`).
  3. Observe authentication failure.
- **Evidence:** Both direct `POST https://dev.openpride.run/api/v1/auth/login` (9/9 roles) and live Playwright UI form submissions at `https://dev.openpride.run/signin` (`appreview@openpride.run`, `demo-organizer@openpride.invalid`, `demo-admin@openpride.invalid`) returned `HTTP 401 {"error":"invalid_credentials"}` and rendered `"Incorrect email or password."` in the UI.
- **Proposed Fix:** Run the development demo & reviewer seed/provisioning script against the `dev.openpride.run` database to synchronize all 8 `demo-*@openpride.invalid` role accounts and a staging Apple reviewer account with 1Password (and ensure nightly dev DB resets re-seed those exact identities automatically).
- **User Impact:** Completely blocks authenticated QA and Apple App Review testing for Organizer Studio, Nonprofit, Creator, Moderation, Admin, and AI-operated roles on `dev.openpride.run`.

### QA-OPENPRIDE-CHROME-EXTENSION-20261215-01
- **ID:** QA-OPENPRIDE-CHROME-EXTENSION-20261215-01
- **Timestamp:** 2026-12-15T18:38:04Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`1659027`, v1.12.3): `src/apps/openpride/url.js:45-47` (`fromSharedText`)
- **Description:** When a user pastes shared event text into the OpenPride Chrome extension popup (`#pride-text`), `fromSharedText()` detects links using `tokens.filter(word => word.includes("://") || /[\p{L}\d]\.[\p{L}\d]/u.test(word))`. Because `/[\p{L}\d]\.[\p{L}\d]/u` matches ANY dot between two letters or digits, normal real-world event text containing a single valid HTTPS URL alongside a European time (`19.30`), decimal price (`€5.50`), abbreviation (`e.g.`), or version number (`v2.0`) is counted as having `>= 2` links and falsely rejected with `"Include one link starting with https://"`.
- **Steps to Reproduce:**
  1. Load unpacked `open-group-ai-chrome-extension` (`1659027`) in Chromium and open `popup.html`, selecting `OpenPride`.
  2. Paste `"Meet at 19.30 https://example.org/pride"` or `"Tickets €5.50 here: https://example.org/pride"` or `"Pride night (e.g. Lisboa) https://example.org/pride"` into `#pride-text`.
  3. Observe `#pride-go` disabled state and `#pride-refused` status text.
- **Evidence:** Live isolated Chromium test (`qa_ext_edge.mjs`, `extId: moofghpenphelcjdbenldebafabmdpfn`): all 4 valid messages (`"Meet at 19.30 ..."`, `"Tickets €5.50 ..."`, `"Pride night (e.g. Lisboa) ..."`, `"See v2.0 schedule ..."`) returned `accepted: false`, `refused: "Include one link starting with https://"`, whereas `"Clean text https://example.org/pride"` returned `accepted: true`.
- **Proposed Fix:** Tighten the bare-domain heuristic in `src/apps/openpride/url.js:46` so it only treats tokens as bare links when they contain a plausible TLD (`\.[a-z]{2,}` after non-numeric host labels, excluding pure numbers like `19.30`/`5.50` and common abbreviations like `e.g.`/`i.e.`/`v2.0`), while keeping strict single-URL enforcement. Add regression tests in `test/openpride.test.js`.
- **User Impact:** Users pasting event invitations copied from WhatsApp, Instagram, or email that include prices (`€5.50`) or times (`19.30`) are blocked from saving valid public event links.

### QA-OPENPRIDE-WEB-20261215-03
- **ID:** QA-OPENPRIDE-WEB-20261215-03
- **Timestamp:** 2026-12-15T18:38:05Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/concierge` & `POST /api/v1/concierge`
- **Description:** When a signed-in member asks Pride Concierge for `"free events in Lisboa"`, Concierge recommends the cancelled event `Fixture: Cancelled gathering` (`status: cancelled`) alongside active events AND surfaces an interactive confirmation checklist offering `"Save 'Fixture: Cancelled gathering'"` (while also rendering literal `"categories.social"` on the embedded card).
- **Steps to Reproduce:**
  1. Sign in as Demo Member on `https://dev.openpride.run/signin`.
  2. Open `https://dev.openpride.run/concierge` and submit `"free events in Lisboa"`.
  3. Inspect the assistant reply, event cards, and `"Want me to do this for you?"` confirmation checklist.
- **Evidence:** Live Playwright Pass 3 (`pass3_deep.json` `conciergeLisboa`): Concierge replied `"Both listed events are free and in Lisboa. They are demo examples: 'Lisboa social evening' on Dec 17, 2026, and 'Cancelled gathering' on Dec 22, 2026."`, rendered `Cancelled` + `categories.social` on the card, and offered checkbox action `"Save 'Fixture: Cancelled gathering'"`.
- **Proposed Fix:** Filter `status != 'cancelled'` by default in Concierge event search queries (unless the user explicitly asks about cancellations/past events) and never propose `"Save"` confirmation actions for cancelled events.
- **User Impact:** Misleads users searching for events to attend by promoting cancelled events and prompting them to save them to their plans.

### QA-OPENPRIDE-WEB-20261215-04
- **ID:** QA-OPENPRIDE-WEB-20261215-04
- **Timestamp:** 2026-12-15T18:32:09Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/discover` — Desktop filter sidebar `Dates` (`#f-from`, `#f-to`) and `Start time` (`#f-after`, `#f-before`)
- **Description:** In the desktop `/discover` filter sidebar at `1440x900`, the paired `From` / `To` date inputs (`width: 119px`, `clientWidth: 117px`) are too narrow to display the localized native date mask (`dd/mm/yyyy`) plus calendar picker icon, causing the year segment to clip to `dd/mm/yy` with the calendar icon colliding directly over the text.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/discover` at `1440x900` desktop viewport.
  2. Inspect the `Dates` (`From` / `To`) and `Start time` (`Starts after` / `Starts before`) fields in the left filter sidebar.
- **Evidence:** Live screenshot `02_discover_desktop.png` and Pass 4 DOM metrics (`f-from`/`f-to`: `width: 119px, clientWidth: 117px`) visibly show `dd/mm/yy📅` clipped inside both inputs.
- **Proposed Fix:** Stack `From` and `To` vertically in the narrow filter column (or widen the filter sidebar from ~280px to ~320px / reduce horizontal input padding on `input[type="date"]`) so full `dd/mm/yyyy` dates and picker icons render without clipping.
- **User Impact:** Makes selecting and reading date range filters awkward on desktop browsers.

### QA-OPENPRIDE-ANDROID-20261215-01
- **ID:** QA-OPENPRIDE-ANDROID-20261215-01
- **Timestamp:** 2026-12-15T18:43:43Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** android
- **Location:** `open-group-ai/openpride-android` (`1694692`): `app/src/main/java/run/openpride/app/ui/OpenPrideApp.kt` (`NavigationBar` / `NavigationBarItem`)
- **Description:** At Android accessibility `font_scale=2.0`, the bottom `NavigationBar` renders the three destination icons (`Discover`, `Save a link`, `Account`) while their text labels clip completely off the bottom edge of the navigation bar, leaving bare unlabeled icons visually on screen.
- **Steps to Reproduce:**
  1. Install `app-staging-debug.apk` (`openpride-android` `1694692`, `run.openpride.app.staging`) on Android API 35 emulator (`emulator-5554`).
  2. Set `adb shell settings put system font_scale 2.0`.
  3. Launch `run.openpride.app.staging/run.openpride.app.MainActivity` and inspect the bottom navigation bar.
- **Evidence:** Captured live on `mac128` `emulator-5554` (`03_op_apk_2x.png`): all 4 `StatusChips` wrap cleanly across 3 rows with zero clipping, while the bottom `NavigationBar` displays only the 3 icons (`Discover`, `Save a link`, `Account` text labels completely clipped/invisible).
- **Proposed Fix:** Allow `NavigationBar` height to expand smoothly at `fontScale > 1.3` (or apply `maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis` with compact vertical padding / `ShortNavigationBar`) so destination labels remain visible at `2.0x` accessibility scale.
- **User Impact:** Reduces navigation clarity for low-vision Android users relying on large system font scaling.

---

## UX & Product Improvement Opportunities

1. **Client-Side Pre-Validation on `/capture` (`web`):** Submitting invalid/non-HTTPS URLs (`http://127.0.0.1/admin`, `javascript:alert(1)`) currently fires `POST /api/v1/captures/check`, logging two `HTTP 422` console/network errors before displaying `"Use a public link that starts with https://."`. Validating scheme and Link Policy v2 client-side before sending the request gives instant inline feedback and eliminates noisy 422 console errors.
2. **Visible Scroll Affordance on Mobile Explore Category Bar (`web` / `android` Chrome):** On mobile (`02_android_chrome_discover.png`), the horizontal sub-nav pills (`Events | Cities | Places | Organisations | Su...`) clip `"Support"` abruptly at the viewport edge. Adding a subtle trailing gradient fade or scroll-hint padding improves discoverability of `Support` and `News`.
3. **Clearer Cancelled-Event Visual Hierarchy (`web` & `android`):** In addition to hiding calendar/save CTAs on cancelled events, dimming cancelled event cards on `/discover` and defaulting `/discover` to hide cancelled events behind an opt-in `"Include cancelled"` toggle reduces clutter for people planning their week.
4. **Role-Switcher / Provisioned Demo Accounts Banner in Dev (`web`):** On `dev.openpride.run/signin`, once the 8 role demo accounts are re-seeded, offering an explicit dev-only role guide (or documenting the dev roles cleanly) speeds up cross-role QA (Organizer, Moderator, Admin) and Apple reviewer onboarding.
5. **Android Chrome & Native Deep-Link Parity (`android`):** Publishing `/.well-known/assetlinks.json` for `dev.openpride.run` (currently `404`) will allow end-to-end Android App Links testing for `/events/*` and `/capture/r/*` on staging before Google Play launch.
6. **PWA Installability Polish (`web` / `android`):** `/manifest.webmanifest` is already well-structured (`standalone`, `share_target`, `shortcuts`, `maskable` icon); adding `screenshots` and `categories` fields unlocks Chrome Android's richer install bottom sheet for users before the Play Store listing goes live.
