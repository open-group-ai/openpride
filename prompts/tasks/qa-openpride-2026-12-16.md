# QA Report: openpride.run (2026-12-16)

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T13:13:18Z
DONE: All six fixes merged.
NEXT: Track store delivery under OP-EVO-2026-12-16-02. Fortune Comet created the OpenPride record and Publisher accepted bundle 5 into an edit. Verify distribution before closing this report. Release evidence is recorded in the linked task and associated pull request.
BLOCKER: Apple reached Waiting for Review with build 202612160001. Chrome submission remains outstanding.
REF: https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/447 https://github.com/open-group-ai/openpride/pull/416 https://github.com/open-group-ai/openpride-ios/pull/37 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/115 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/120 https://openpride.run/readyz https://dev.openpride.run/readyz https://dev.openpride.run https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-15.md https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/27 https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run https://github.com/open-group-ai/openpride-ios https://github.com/open-group-ai/openpride-android https://github.com/open-group-ai/open-group-ai-chrome-extension

---

## Audit Metadata & Scope

- **Target Domain:** `openpride.run` — **strictly dev/staging tested (`https://dev.openpride.run` @ `51.77.85.58`)**; production (`openpride.run`) untouched. (`app.dev.openpride.run` does not resolve via DNS.)
- **Active Testing Window:** `2026-12-16T07:44:36Z` → `2026-12-16T08:00:10Z` (**934s / 15.6 min** uninterrupted real hands-on testing).
- **Platforms & Builds Tested:**
  - **`homepage` & `web`:** `https://dev.openpride.run` (`GET /readyz` reports `env: "development"`, `revision: "90bece0b12af"`, `builtAt: "2026-12-12T04:12:04Z"`, `db: "ok"`, migrations through `0034_agent_tokens.sql` — 4 days behind `develop` migration `0043`). Tested live in isolated Playwright Chromium (`1440x900`, `1024x768`, `390x844`, `320x568`; Light/Dark; EN/PT-PT/ES; guest + Demo Member + all 9 1Password account login checks; `/`, `/discover`, `/compare`, `/events/*`, `/cities/*`, `/places/*`, `/organizations/*`, `/community`, `/news`, `/news/sources`, `/resources`, `/pricing`, `/support`, `/about`, `/safety`, `/privacy`, `/terms`, `/capture`, `/concierge` Chat / Guided workflows / Shortlist, all 10 `/me/*` tabs, `/me/plans/*`, `/signin`, `/signup`, `/admin`, `POST /mcp`, `/agents`, `/AGENTS.md`, `/llms.txt`, `/openapi.json`, `/.well-known/*`, `/manifest.webmanifest`). Performance on `dev.openpride.run`: `/` TTFB `109ms`, DCL `482ms`, FCP `644ms`; `/discover` TTFB `64ms`, DCL `78ms`, FCP `168ms`.
  - **`ios`:** Freshly built latest `open-group-ai/openpride-ios` `develop` (`b89f7ac`, PR #33–#35) on `mac128` (`xcodegen generate` + `xcodebuild build` **BUILD SUCCEEDED**) and launched live on `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) with `-OPEnvironment dev` across Light, Dark, and `accessibility-extra-large` Dynamic Type, deep link `/events/fx-cancelled-gathering`, zero crash logs, plus `xcodebuild test -only-testing:OpenPrideTests` (`145 passed, 1 failed`). Simulator shut down and `/tmp/qa-openpride-20261216` removed on exit.
  - **`android`:** Freshly built & unit-tested latest `open-group-ai/openpride-android` `develop` (`9d4eda6`, PR #27–#30) on `mac128` (`./gradlew :app:testStagingDebugUnitTest :app:assembleStagingDebug` **BUILD SUCCESSFUL**), installed & launched live on `emulator-5554` (`run.openpride.app.staging/run.openpride.app.MainActivity`, cold start `1390ms`, Light/Dark, `font_scale=1.0` & `2.0`, Account tab inspection, zero `AndroidRuntime` crashes) + live Android Chrome on `https://dev.openpride.run/discover` + `/manifest.webmanifest`, coordinated cleanly via `/tmp/qa_android.lock`.
  - **`chrome-extension`:** Tested ONLY OpenPride-specific features in updated shared `open-group-ai-chrome-extension` (`v1.12.5`, `develop` @ `878679b`, PR #108 & PR #111 `src/apps/openpride/detect.js`, `url.js`, `view.js`): `node --test test/openpride.test.js` (`11/11` pass) + live isolated Chromium persistent profiles (`--load-extension`, temp `/tmp/qa-chrome-openpride-*` cleaned up on exit) across `en-US` Light/Dark, `es-ES`, `pt-PT`, `pt-BR`, shared-text edge cases, Link Policy v2 vectors, and `detect.js` JSON-LD `Event` + Schema.org Event subtypes.

### Apple Reviewer & Demo Account Status (1Password Service Account Audit)

All 9 OpenPride accounts indexed in 1Password were retrieved via 1Password service account (`OP_SERVICE_ACCOUNT_TOKEN`, `OP_BIOMETRIC_UNLOCK_ENABLED=false`) and tested against `https://dev.openpride.run/api/v1/auth/login` (plus live `/signin` UI form submission for `OpenPride iOS App Review`). No credentials were logged or exposed.

| Role / 1Password Item | Account Identifier | `dev.openpride.run` Login Result | Notes |
|---|---|---|---|
| Demo Member (UI button) | 1-click `"Continue as Demo Member"` (`POST /api/v1/auth/demo`) | **PASS (200)** | Only working auth path on dev; member RBAC enforced (`/admin` → `"No access"`). |
| `OpenPride iOS App Review` | `appreview@openpride.run` | **FAIL (401 `invalid_credentials`)** | Verified via API & live `/signin` UI (`"Incorrect email or password."`). Still reproducing (`QA-OPENPRIDE-WEB-20261215-02`). |
| `OpenPride — Development demo — member` | `demo-member@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Not provisioned / password out of sync on dev DB. |
| `OpenPride — Development demo — organizer` | `demo-organizer@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Organizer Studio authenticated QA. |
| `OpenPride — Development demo — nonprofit` | `demo-nonprofit@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Nonprofit role QA. |
| `OpenPride — Development demo — creator` | `demo-creator@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Creator role QA. |
| `OpenPride — Development demo — moderator` | `demo-moderator@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks Moderation queue QA. |
| `OpenPride — Development demo — admin` | `demo-admin@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks `/admin` authenticated QA. |
| `OpenPride — Development demo — aiMember` | `demo-ai-member@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks AI-operated member QA. |
| `OpenPride — Development demo — aiOrganizer` | `demo-ai-organizer@openpride.invalid` | **FAIL (401 `invalid_credentials`)** | Blocks AI-operated organizer QA. |

---

## Prior Findings Verification

| Original ID | Original Date | Platform | Status (2026-12-16) | Verification Evidence |
|---|---|---|---|---|
| `QA-OPENPRIDE-CHROME-EXTENSION-20261215-01` | 2026-12-15 | `chrome-extension` | `verified_fixed` | Tested live in isolated Chromium (`v1.12.5`, `878679b`, PR #108) on `#pride-text`: all 4 prior failing messages (`"Meet at 19.30 https://example.org/pride"`, `"Tickets €5.50 here: https://example.org/pride"`, `"Pride night (e.g. Lisboa) https://example.org/pride"`, `"See v2.0 schedule https://example.org/pride"`) now accept cleanly (`goDisabled: false`, `ariaInvalid: null`, `link: "https://example.org/pride"`). `node --test test/openpride.test.js` passes 11/11. |
| `QA-OPENPRIDE-ANDROID-20261215-01` | 2026-12-15 | `android` | `verified_fixed` | Tested live on `mac128` `emulator-5554` with freshly built `openpride-android` (`9d4eda6`, PR #27) at `font_scale=2.0` (`03_and_apk_2x.png`): all 3 bottom `NavigationBar` labels (`Discover`, `Save a link`, `Account`) now render clearly and unclipped (`Save a link` wraps cleanly across 2 lines). |
| `QA-OPENPRIDE-WEB-20261215-01` | 2026-12-15 | `web` | `still_reproducing` | `GET https://dev.openpride.run/readyz` still reports `revision: "90bece0b12af"`, `builtAt: "2026-12-12T04:12:04Z"` (migrations only through `0034_agent_tokens.sql`, now 4 days behind `develop` migration `0043` / PR #409; release PR #395 still open). |
| `QA-OPENPRIDE-WEB-20261215-02` | 2026-12-15 | `web` | `still_reproducing` | All 9 OpenPride accounts in 1Password (`appreview@openpride.run` + 8 `demo-*@openpride.invalid`) still fail login on `https://dev.openpride.run` with `HTTP 401 {"error":"invalid_credentials"}` (and UI `"Incorrect email or password."`). |
| `QA-OPENPRIDE-WEB-20261215-03` | 2026-12-15 | `web` | `still_reproducing` | Blocked on stale dev deploy (`90bece0b12af`). Signed-in `/concierge` query `"free events in Lisboa"` (`08_concierge_lisboa.png`) still recommends `Fixture: Cancelled gathering`, renders literal `categories.social`, and proposes checkbox `"Save 'Fixture: Cancelled gathering'"`. |
| `QA-OPENPRIDE-WEB-20261215-04` | 2026-12-15 | `web` | `still_reproducing` | Blocked on stale dev deploy (`90bece0b12af`). Desktop `/discover` sidebar `#f-from` and `#f-to` remain `width: 119px` (`clientWidth: 117px`), clipping `dd/mm/yy📅` (`02_discover_desktop.png`). Mobile `390x844` (`15_mobile_discover_filters.png`) renders them at `158px` cleanly unclipped. |
| `QA-OPENPRIDE-WEB-20261213-01` | 2026-12-13 | `web` | `still_reproducing` | Blocked on stale dev deploy (`90bece0b12af`). Signed-in `/capture` UI still accepts `https://service.onion/event` and `https://localhost.localdomain/event` (`HTTP 200` from `/api/v1/captures/check`, creating private drafts `/capture?id=5a347c26-...` and `411b0214-...`). |
| `QA-OPENPRIDE-WEB-20261213-02` | 2026-12-13 | `web` | `still_reproducing` | Blocked on stale dev deploy. `/discover` and `/concierge` cards for `Fixture: Cancelled gathering` still display literal `"categories.social"`. |
| `QA-OPENPRIDE-WEB-20261213-03` | 2026-12-13 | `web` | `still_reproducing` | Blocked on stale dev deploy. `/.well-known/oauth-protected-resource` returns `200 text/html` (SPA fallback), `POST /mcp` invalid Bearer returns `401` with `resource_metadata="https://dev.openpride.run/AGENTS.md"`, and `/.well-known/agent-card.json` still lists read-only discovery only. |
| `QA-OPENPRIDE-WEB-20261213-04` | 2026-12-13 | `web` | `still_reproducing` | Blocked on stale dev deploy. On `/me/privacy` (`09_me_privacy.png`), `<code>https://dev.openpride.run/mcp</code>` still wraps mid-word (`rectsCount: 2`, `https://dev.openpride.run/m` / `cp`). |
| `QA-OPENPRIDE-WEB-20261213-07` | 2026-12-13 | `web` | `still_reproducing` | Blocked on stale dev deploy. On `/events/fx-cancelled-gathering`, `"Add to calendar"` and `"Google Calendar"` remain active links, `"Your plan (private)"` renders when signed in, and literal `"Atmosphere None"` renders on both `fx-cancelled-gathering` and `fx-hybrid-circle-1`. |
| `QA-OPENPRIDE-WEB-20261213-08` | 2026-12-13 | `web` | `still_reproducing` | Partial: `/me` 10-tab tablist has 0 clipping at `1024x768` & `1440x900` (`clipped: []`), and 0 analytics errors across all 10 `/me/*` tabs; however mobile `390x844` header (`04_home_mobile_390.png`) still lacks a visible theme toggle (only present in footer). |
| `QA-OPENPRIDE-HOMEPAGE-20261213-01` | 2026-12-13 | `homepage` | `still_reproducing` | Blocked on stale dev deploy. `<meta name="description">` remains hardcoded in Portuguese across EN and ES on `/` and all 13 secondary routes; SSR `GET /about` with `Accept-Language: en-US` still serves Portuguese `<title>` (`"OpenPride — comunidade, eventos e Pride Concierge"`). |
| `QA-OPENPRIDE-LP-20261211-02` | 2026-12-11 | `homepage` | `still_reproducing` | Homepage DOM still has 0 links to `/agents`, `/AGENTS.md`, or `/llms.txt` (`agentLinks: []`), and `GET /agents` still returns `200 text/markdown; charset=utf-8`. |
| `QA-20261209-OP-LP-003` | 2026-12-09 | `homepage` | `still_reproducing` | At `390x844`, H1 renders without mid-word breaks (`h1Hyphens: "manual"`), while mobile `/concierge` input (`288px`) still houses `"E.g. something free in Porto this Saturday"`. |
| `QA-OPENPRIDE-WEB-20261213-05`, `-06`, `QA-20261209-OP-LP-006`, `QA-OPENPRIDE-LP-20261211-01`, `QA-20261209-OP-EXT-002`, `-004`, `QA-OPENPRIDE-ANDROID-20261213-01` | 2026-12-09 – 2026-12-13 | `web`, `homepage`, `chrome-extension`, `android` | `verified_fixed` | Regression spot-checks all passed live today (`Report` dialog `Escape` close, single `<select>` chevron, honest Porto Concierge reply, mobile 390 footer clearance, extension Link Policy v2 + singular/plural tracking copy, Android `StatusChips` FlowRow at 2.0x). |

---

## New Actionable Findings (2026-12-16)

### QA-OPENPRIDE-IOS-20261216-01
- **ID:** QA-OPENPRIDE-IOS-20261216-01
- **Timestamp:** 2026-12-16T07:51:56Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** ios
- **Location:** `open-group-ai/openpride-ios` (`develop` @ `b89f7ac`): `ios/App/Sources/Core/LinkPolicy.swift:79` & `ios/App/Tests/SharedSessionTests.swift:63`
- **Description:** Running the iOS unit test suite (`OpenPrideTests`) on latest `openpride-ios` `develop` (`b89f7ac`) fails in `SharedSessionTests.testShareLinkFromSharedText` (`145 passed, 1 failed`). `LinkPolicy.swift:79` lists `"dev.openpride.run"`, `"staging.openpride.run"`, and `"qa.openpride.run"` inside the `reserved` non-public hosts list, so `LinkPolicy.captureRefusal("https://dev.openpride.run/events/demo-community-picnic")` returns `"private_url"`, causing `ShareCapture.link(from:)` to return `nil` for staging OpenPride links and breaking the test suite (as well as preventing the iOS Share Extension from sharing staging `dev.openpride.run` event links during staging QA).
- **Steps to Reproduce:**
  1. Check out `open-group-ai/openpride-ios` `develop` (`b89f7ac`) on `mac128` and generate the Xcode project (`xcodegen generate`).
  2. Run `xcodebuild test -project OpenPride.xcodeproj -scheme OpenPride -destination "platform=iOS Simulator,id=<udid>" -only-testing:OpenPrideTests`.
  3. Observe failure in `SharedSessionTests.testShareLinkFromSharedText`.
- **Evidence:** Live `xcodebuild test` output on `mac128`:
  `/tmp/qa-openpride-20261216/ios/ios/App/Tests/SharedSessionTests.swift:63: error: -[OpenPrideTests.SharedSessionTests testShareLinkFromSharedText] : XCTAssertEqual failed: ("nil") is not equal to ("Optional("https://dev.openpride.run/events/demo-community-picnic")")` (`Executed 146 tests, with 1 failure`). Confirmed `LinkPolicy.swift:79` contains `"dev.openpride.run", "staging.openpride.run", "qa.openpride.run"` inside `reserved`.
- **Proposed Fix:** Decide consistently whether staging hosts are rejected by Link Policy v2 in production only or always: either update `SharedSessionTests.testShareLinkFromSharedText` to assert with a public link (`https://openpride.run/events/demo-community-picnic`) plus add an explicit refusal test for `dev.openpride.run`, or allow the active `AppEnvironment` host in `ShareCapture` debug/dev builds while keeping `LinkPolicy` strict in release. Re-verify `OpenPrideTests` 146/146 pass in CI.
- **User Impact:** Keeps the `openpride-ios` unit test suite red on `develop` and blocks Share Extension verification of `dev.openpride.run` URLs during staging QA.

### QA-OPENPRIDE-CHROME-EXTENSION-20261216-01
- **ID:** QA-OPENPRIDE-CHROME-EXTENSION-20261216-01
- **Timestamp:** 2026-12-16T07:47:53Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.12.5`, `878679b`, PR #111): `src/apps/openpride/detect.js:19`
- **Description:** The new `"Find event on this page"` JSON-LD detector (`eventLink()` in `src/apps/openpride/detect.js:19`) only checks for exact `@type` matches `["Event", "https://schema.org/Event", "http://schema.org/Event"]`. It ignores all standard Schema.org `Event` subtypes (`SocialEvent`, `MusicEvent`, `Festival`, `DanceEvent`, `SportsEvent`, `TheaterEvent`, `ScreeningEvent`, `ExhibitionEvent`, `ComedyEvent`, `EducationEvent`, `LiteraryEvent`, `FoodEvent`, `VisualArtsEvent`, `ChildrensEvent`, `BusinessEvent`, `SaleEvent`). Because major event platforms, concerts, pride festivals, theaters, and community sites routinely emit specific Schema.org subtypes like `"SocialEvent"`, `"MusicEvent"`, or `"Festival"`, clicking `"Find event on this page"` fails to detect the event and falls back to manual entry.
- **Steps to Reproduce:**
  1. Load unpacked `open-group-ai-chrome-extension` (`v1.12.5`, `878679b`) in Chromium.
  2. Open an HTTPS page containing valid Schema.org JSON-LD with `"@type": "SocialEvent"`, `"MusicEvent"`, `"Festival"`, `"TheaterEvent"`, `"DanceEvent"`, or `"SportsEvent"` and a same-origin `"url"`.
  3. Open the popup, select OpenPride, and click `"Find event on this page"` (or execute `eventLink(location.href)` in the tab).
- **Evidence:** Live Chromium DOM evaluation (`pass2_ext_report.json` `detectLive.schemaSubtypeDetection`):
  - `@type: "Event"` → `"https://events.example.org/lisboa-pride"` (detected)
  - `@type: "SocialEvent"` → `null`
  - `@type: "MusicEvent"` → `null`
  - `@type: "Festival"` → `null`
  - `@type: "TheaterEvent"` → `null`
  - `@type: "DanceEvent"` → `null`
  - `@type: "SportsEvent"` → `null`
  (Live `dev.openpride.run/events/demo-pride-run-training` uses `@type: "Event"` and detected cleanly.)
- **Proposed Fix:** Support all standard Schema.org `Event` subtypes (matching both bare names and `http(s)://schema.org/<Subtype>` URIs) in `src/apps/openpride/detect.js:19`, and add unit tests in `test/openpride.test.js` covering `SocialEvent`, `MusicEvent`, and `Festival`.
- **User Impact:** Real-world Pride festivals, concerts, club nights, sports events, and community socials marked up with standard Schema.org Event subtypes fail automatic event detection in the Chrome extension.

### QA-OPENPRIDE-CHROME-EXTENSION-20261216-02
- **ID:** QA-OPENPRIDE-CHROME-EXTENSION-20261216-02
- **Timestamp:** 2026-12-16T07:47:53Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.12.5`, `878679b`): `src/apps/openpride/url.js:47-61` (`fromSharedText`)
- **Description:** In the OpenPride popup textarea (`#pride-text`), `fromSharedText()` has two remaining real-world paste defects when users copy event invitations from WhatsApp, Instagram, or email:
  1. Trailing sentence punctuation (`.`, `,`, `!`, `;`, `?`) immediately following an HTTPS URL is NOT stripped before calling `normalize(link)`, so the extension accepts a **corrupted URL** (`https://example.org/pride.`, `https://example.org/pride,`, `https://example.org/pride!`) that produces a 404 or mismatched capture on OpenPride (whereas `openpride-ios` `ShareCapture.swift:17` explicitly strips trailing `).,;!?`).
  2. Messages containing an organizer contact email address alongside a single event link (e.g. `"Questions: hello@community.org — RSVP https://example.org/pride"`) or a missing space after a period (`"Doors open early.Come celebrate https://example.org/pride"`) are falsely rejected as containing multiple links (`"Include one link starting with https://"`), because the bare-domain token regex matches `hello@community.org` and `early.Come`.
- **Steps to Reproduce:**
  1. Load unpacked `open-group-ai-chrome-extension` (`878679b`) in Chromium, open `popup.html`, select `OpenPride`.
  2. Paste `"Join us at https://example.org/pride."`, `"Details at https://example.org/pride, bring friends!"`, and `"Tickets https://example.org/pride!"` into `#pride-text`.
  3. Paste `"Questions: hello@community.org — RSVP https://example.org/pride"` into `#pride-text`.
- **Evidence:** Live isolated Chromium test (`pass2_ext_report.json` `sharedTextUI`):
  - `"Join us at https://example.org/pride."` → `goDisabled: false`, `link: "https://example.org/pride."` (corrupted trailing `.`)
  - `"Details at https://example.org/pride, bring friends!"` → `goDisabled: false`, `link: "https://example.org/pride,"` (corrupted trailing `,`)
  - `"Tickets https://example.org/pride!"` → `goDisabled: false`, `link: "https://example.org/pride!"` (corrupted trailing `!`)
  - `"Questions: hello@community.org — RSVP https://example.org/pride"` → `goDisabled: true`, `ariaInvalid: "true"`, `refused: "Include one link starting with https://"`
- **Proposed Fix:** In `src/apps/openpride/url.js`: (a) strip trailing sentence punctuation (`[.,!?;:]+` plus unmatched closing `)` / `]`) from the extracted `link` before passing to `normalize(link)`, matching iOS `ShareCapture.swift:17`; (b) exclude email-like tokens (`word.includes("@")`) from the bare-host ambiguity check in `fromSharedText()`. Add regression tests in `test/openpride.test.js`.
- **User Impact:** Users pasting normal event messages ending with punctuation send broken URLs to `/capture`, and users pasting invites that include a contact email are blocked from saving valid public event links.

### QA-OPENPRIDE-WEB-20261216-01
- **ID:** QA-OPENPRIDE-WEB-20261216-01
- **Timestamp:** 2026-12-16T07:50:48Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/concierge` — Pride Concierge chat message renderer
- **Description:** Pride Concierge assistant replies containing Markdown bold formatting (`**...**`) render the raw double-asterisk syntax literally in the UI instead of formatting text as `<strong>` or stripping Markdown delimiters.
- **Steps to Reproduce:**
  1. Sign in as Demo Member at `https://dev.openpride.run/signin`.
  2. Navigate to `https://dev.openpride.run/concierge` and submit `"free events in Lisboa"`.
  3. Read the Pride Concierge response text above the event cards.
- **Evidence:** Live Playwright screenshot `08_concierge_lisboa.png` and Pass 3 DOM dump show literal raw Markdown:
  `Both listed events are free and in Lisboa: **Lisboa social evening** on December 18, 2026, and **Cancelled gathering** on December 23, 2026. These are demo examples; the second is marked cancelled.`
- **Proposed Fix:** Either parse a strict safe inline Markdown subset (`**bold**`, line breaks) into React elements in the Concierge message bubble (without `dangerouslySetInnerHTML`) or instruct the Concierge system prompt / output sanitizer to emit plain text without Markdown asterisks.
- **User Impact:** Degrades polish and trust in OpenPride's flagship AI Concierge experience.

### QA-OPENPRIDE-IOS-20261216-02
- **ID:** QA-OPENPRIDE-IOS-20261216-02
- **Timestamp:** 2026-12-16T07:47:19Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** ios
- **Location:** `open-group-ai/openpride-ios` (`develop` @ `b89f7ac`): `EventDetailScreen` top badge row (at `accessibility-extra-large` Dynamic Type)
- **Description:** On `EventDetailScreen` when iOS Dynamic Type is set to `accessibility-extra-large` (`AX XL`), the horizontal row of event pills (`Social`, `Demo`, `Cancelled`) forces each badge into a narrow column, wrapping short words awkwardly mid-word (`"Dem"` / `"o"` and `"Cancell"` / `"ed"`).
- **Steps to Reproduce:**
  1. Launch `OpenPride.app` (`b89f7ac`) on iOS simulator with `-OPEnvironment dev`.
  2. Set Dynamic Type to `accessibility-extra-large` (`xcrun simctl ui <udid> content_size accessibility-extra-large`).
  3. Open `https://dev.openpride.run/events/fx-cancelled-gathering` via universal link or Discover.
  4. Inspect the badge pills above the event title.
- **Evidence:** Live simulator screenshot `04_ios_cancelled_ax_xl.png` on `OpenPride QA iPhone 18 Pro` visibly shows three side-by-side pills: `[Social]`, `[🧪 Dem / o]`, and `[Cancell / ed]`.
- **Proposed Fix:** Replace the rigid horizontal `HStack` for event status/category pills with a wrapping `Layout` (SwiftUI `FlowLayout`, matching Android's `FlowRow` fix for `QA-OPENPRIDE-ANDROID-20261213-01`) with `.fixedSize(horizontal: true, vertical: false)` on pill text labels so badges wrap to a second row cleanly instead of breaking words mid-letter.
- **User Impact:** Makes event status badges (`Demo`, `Cancelled`) difficult to read for low-vision iOS users using large Accessibility Dynamic Type sizes.

### QA-OPENPRIDE-WEB-20261216-02
- **ID:** QA-OPENPRIDE-WEB-20261216-02
- **Timestamp:** 2026-12-16T07:58:07Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/concierge?tab=shortlist` (`"Find options I can attend"`)
- **Description:** When a user selects one or more accessibility requirements (e.g., `Step-free entry`, `Accessible toilet`) in `"Find options I can attend"` and clicks `"Show options"`, every event card with unconfirmed accessibility renders duplicated `"Not confirmed — Not confirmed"` copy per requirement.
- **Steps to Reproduce:**
  1. Navigate to `https://dev.openpride.run/concierge?tab=shortlist`.
  2. Select `"Step-free entry"` and `"Accessible toilet"`, then click `"Show options"`.
  3. Inspect the accessibility requirement rows rendered inside each result card.
- **Evidence:** Live Playwright Pass 9 & Pass 10 DOM captures show repeated text on all 5 returned cards (`Fixture: Lisboa social evening`, `Fixture: Porto meetup`, `Fixture: Hybrid support circle`, `Fixture: Lisboa zine workshop`):
  - `Step-free entry: Not confirmed — Not confirmed`
  - `Accessible toilet: Not confirmed — Not confirmed`
- **Proposed Fix:** Deduplicate the status badge and detail explanation in the shortlist requirement row when the explanation string matches the status label (or omit the `— <detail>` suffix when no organizer/venue note exists).
- **User Impact:** Creates noisy, repetitive copy in an accessibility-focused workflow where clarity and scannability matter most.

---

## UX & Product Improvement Opportunities

1. **Automated Staging Deploy Guard & Revision Banner (`web` / DevOps):** `dev.openpride.run` has now remained stuck on `90bece0b12af` (`2026-12-12`) for 4 days across 35+ merged PRs (migrations `0035`–`0043`). Adding a CI/CD alert when `dev.openpride.run/readyz` lags `develop` HEAD by >2 hours and surfacing a subtle non-production revision footer pill in `env=development` will make stale staging deploys immediately visible.
2. **Scroll Affordance on Mobile Explore Category Bar (`web` / `android` Chrome):** Verified again on real Android Chrome (`07_and_chrome_discover_verified.png`) — the horizontal pill strip (`Events | Cities | Places | Organisations | (`) clips the 5th pill (`Support`) at the viewport edge with no fade or chevron hint. Adding a subtle trailing fade gradient improves discoverability of `Support` and `News`.
3. **Click-to-Call `tel:` Links on `/resources` (`web` / `homepage`):** On `https://dev.openpride.run/resources` (`Support resources`), there are 19 external links and **0 `tel:` links** (`pass5_report.json` `resourcesPage.telLinks: 0`), including in the `"In immediate danger? Call your local emergency number (112 in the European Union)"` banner and helpline cards. Making verified helpline numbers tappable `tel:` links on mobile meaningfully reduces friction for people seeking urgent support.
4. **Client-Side Link Policy Pre-Validation on `/capture` (`web`):** Pre-validating scheme and Link Policy v2 client-side before calling `POST /api/v1/captures/check` avoids noisy 422/429 responses and gives instant feedback consistent with the Chrome extension and iOS/Android apps.
5. **Default Hide Cancelled Events on `/discover` & `/concierge` (`web` & `android`):** Dimming cancelled cards and placing them behind an opt-in `"Include cancelled"` filter keeps default discovery focused on attendable upcoming events.
6. **PWA Installability & Android App Links on Staging (`web` / `android`):** Publish `/.well-known/assetlinks.json` for `dev.openpride.run` (currently `404`) and add `screenshots` + `categories` to `/manifest.webmanifest` to enable full Android App Links verification and Chrome's richer PWA install sheet prior to Play Store release.
