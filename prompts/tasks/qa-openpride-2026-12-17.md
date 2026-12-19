# QA Report: openpride.run (2026-12-17)

STATUS: completed
OWNER: claude
UPDATED: 2026-12-18T10:30:00Z
DONE: Completed 937s multi-platform QA audit across homepage, web (all 9 1Password roles), ios, android, and chrome-extension (v1.13.5). Verified 15 prior findings fixed on freshly deployed dev.openpride.run (0ae9d79520a3, migration 0049) and filed 7 new actionable findings (4 P2, 3 P3) plus 6 UX/product improvement opportunities. 2026-12-18: all 7 findings fixed (web #482, extension #208 v1.15.2, Android #35).
NEXT: Independent QA re-verifies the 7 fixes on dev/prod after openpride#482 deploys and the Android staging build from openpride-android#35.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/482 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/208 https://github.com/open-group-ai/openpride-android/pull/35 https://dev.openpride.run https://dev.openpride.run/readyz https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-16.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-15.md https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run https://github.com/open-group-ai/openpride-ios https://github.com/open-group-ai/openpride-android https://github.com/open-group-ai/open-group-ai-chrome-extension

---

## Audit Metadata & Scope

- **Target Domain:** `openpride.run` — **strictly dev/staging tested (`https://dev.openpride.run`)**; production (`openpride.run`) untouched.
- **Active Testing Window:** `2026-12-17T07:12:17Z` → `2026-12-17T07:27:54Z` (**937s / 15.6 min** uninterrupted real hands-on testing).
- **Platforms & Builds Tested:**
  - **`homepage` & `web`:** `https://dev.openpride.run` (`GET /readyz`: `ok: true`, `env: "development"`, `revision: "0ae9d79520a3148c1c6a81a5f7eb6c1d723792f5"`, `builtAt: "2026-12-16T17:52:55Z"`, `db: "ok"`, migrations `0001`–`0049_openidentity.sql`). Tested interactively via isolated `Google Chrome for Testing` CDP (`1440x900`, `390x844`, `320x568`; Light/Dark; EN/ES/PT; guest + Demo Member + all 9 1Password accounts across `/`, `/discover`, `/events/*`, `/cities`, `/cities/lisboa`, `/places`, `/organizations`, `/compare`, `/community`, `/news`, `/resources`, `/pricing`, `/support`, `/about`, `/safety`, `/privacy`, `/terms`, `/capture`, `/concierge` Chat / Guided workflows / Shortlist, `/me`, `/me/inbox`, `/me/plans`, `/me/profile`, `/me/privacy`, `/me/notifications`, `/signin` + OpenIdentity PKCE redirect, `/signup`, `/admin`, `POST /mcp`, `/agents`, `/AGENTS.md`, `/llms.txt`, `/openapi.json`, `/.well-known/*`, `/manifest.webmanifest`, `/robots.txt`).
  - **`ios`:** Live run on `mac128` simulator `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) with installed `run.openpride.app` (`1.0.0`, build `202612160001`, PR #38 `694c18a`) launched with `-OPEnvironment dev` across Light, Dark, and `accessibility-extra-large` Dynamic Type + Universal Link check + iOS Simulator Safari on `https://dev.openpride.run/discover`; zero crash logs; simulator shut down cleanly on exit.
  - **`android`:** Live run on `mac128` `emulator-5554` (coordinated via atomic `/tmp/qa_android.lock`) with `run.openpride.app.staging` (`0.1.0-staging`, `versionCode=5`, `lastUpdateTime=2026-12-16 09:53:33`; cold start `2281ms`, hot resume `872ms`), inspecting `Discover`, `Save a link`, and `Account` tabs, Light/Dark, `font_scale=1.0` & `2.0`, `uiautomator dump`, zero `AndroidRuntime`/`FATAL` crashes, plus live Android Chrome on `https://dev.openpride.run/discover` and `/.well-known/assetlinks.json` (`200 OK` for `run.openpride.app.staging`).
  - **`chrome-extension`:** Tested ONLY OpenPride-specific features in shared `open-group-ai-chrome-extension` (`v1.13.5`, `f28d9c7`, `src/apps/openpride/*`): `node --test test/openpride.test.js` (`13/13` pass) + live isolated `Google Chrome for Testing` (`--load-extension`, temp profile cleaned up on exit) across `src/popup.html` Light/Dark, 16 real-world paste & Link Policy v2 cases in `#pride-text`, and live Schema.org Event subtype detection in `detect.js`.

---

### Apple Reviewer & Demo Account Status (1Password Service Account Audit)

All 9 OpenPride accounts indexed in 1Password were retrieved in-memory via the 1Password service account (`OP_BIOMETRIC_UNLOCK_ENABLED=false`, zero secrets logged or written) and tested against `https://dev.openpride.run/api/v1/auth/login` plus live `/signin` UI journeys:

| 1Password Item | Account | Login Result on `dev.openpride.run` | Roles / Verified UI Access |
|---|---|---|---|
| `OpenPride iOS App Review` | `appreview@openpride.run` | **PASS (`200 OK`)** | `["member"]` — signed in via `/signin`, verified `/me`, `/me/inbox`, `/me/profile`, `/me/privacy`, `/capture`, `/concierge`, and confirmed `/admin` blocked (`No access`). |
| `OpenPride — Development demo — member` | `demo-member@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me/inbox` save & remove, `/me/plans` + New Plan form, `/concierge`. |
| `OpenPride — Development demo — organizer` | `demo-organizer@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me`, confirmed `/admin` blocked (`No access`). |
| `OpenPride — Development demo — creator` | `demo-creator@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me` (`Hi, Demo Creator Partner`) & `/organizations`. |
| `OpenPride — Development demo — nonprofit` | `demo-nonprofit@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me` & `/organizations`. |
| `OpenPride — Development demo — moderator` | `demo-moderator@openpride.invalid` | **PASS (`200 OK`)** | `["member", "moderator"]` — verified scoped `/admin` (9 moderation/editorial tabs; no `Users`/`Audit`/`Jobs`). |
| `OpenPride — Development demo — admin` | `demo-admin@openpride.invalid` | **PASS (`200 OK`)** | `["member", "admin"]` — verified full `/admin` (23 tabs including `Users`, `City launch`, `Integrations`, `Audit`, `Jobs`, `Outbox`). |
| `OpenPride — Development demo — aiMember` | `demo-ai-member@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me` (`Hi, Demo AI-operated Member`) & `/organizations`. |
| `OpenPride — Development demo — aiOrganizer` | `demo-ai-organizer@openpride.invalid` | **PASS (`200 OK`)** | `["member"]` — verified `/me` (`Hi, Demo AI-operated Organizer`) & `/organizations`. |

*(Note: rapid sequential password logins from a single IP trigger `POST /api/v1/auth/login` rate limiting `HTTP 429`; all 9 accounts pass cleanly when paced — see `QA-OPENPRIDE-WEB-20261217-04` regarding the `429` error body.)*

---

## Prior Findings Verification

| Original ID | Original Date | Platform | Status (2026-12-17) | Verification Evidence |
|---|---|---|---|---|
| `QA-OPENPRIDE-WEB-20261215-01` | 2026-12-15 | `web` | `verified_fixed` | `GET https://dev.openpride.run/readyz` now serves `revision: "0ae9d79520a3148c1c6a81a5f7eb6c1d723792f5"`, `builtAt: "2026-12-16T17:52:55Z"`, migrations through `0049_openidentity.sql`. |
| `QA-OPENPRIDE-WEB-20261215-02` | 2026-12-15 | `web` | `verified_fixed` | All 9 OpenPride accounts in 1Password (`appreview@openpride.run` + 8 `demo-*@openpride.invalid`) now authenticate (`200 OK`) and sign in cleanly on `dev.openpride.run`. |
| `QA-OPENPRIDE-WEB-20261215-03` | 2026-12-15 | `web` | `verified_fixed` | Signed-in `/concierge` query `"free events in Lisboa"` (`12_concierge_lisboa.png`) excludes `Fixture: Cancelled gathering`, shows clean categories (`Community`, `Culture`), and proposes saving only active events. |
| `QA-OPENPRIDE-WEB-20261215-04` | 2026-12-15 | `web` | `verified_fixed` | Desktop `/discover` sidebar date inputs `#f-from` and `#f-to` are now `231px` wide (`clientW: 229, scrollW: 229`), stacked cleanly with unclipped `dd/mm/yyyy` and picker icons (`03_discover_desktop.png`). |
| `QA-OPENPRIDE-WEB-20261213-01` | 2026-12-13 | `web` | `verified_fixed` | Signed-in `/capture` blocks `https://service.onion/event` client-side (`httpErrors: []`) with red inline message `"This link looks private or contains credentials, so we will not send it."` (`19_capture_onion.png`). |
| `QA-OPENPRIDE-WEB-20261213-02` | 2026-12-13 | `web` | `verified_fixed` | Zero literal `categories.*` strings on `/discover`, `/concierge`, or `/events/fx-cancelled-gathering`. |
| `QA-OPENPRIDE-WEB-20261213-03` | 2026-12-13 | `web` | `verified_fixed` | `/.well-known/oauth-protected-resource` returns `200 application/json` (`scopes_supported: ["public:read","member:read","inbox:read","inbox:write"]`); `POST /mcp` invalid Bearer returns `401` with `resource_metadata="https://dev.openpride.run/.well-known/oauth-protected-resource"`; `/.well-known/agent-card.json` advertises OAuth PKCE, `memberToken`, `inbox.add`, `inbox.list`, `plan_outing`; anonymous `POST /mcp` `tools/list` returns `200` with JSON-RPC schemas. |
| `QA-OPENPRIDE-WEB-20261213-04` | 2026-12-13 | `web` | `verified_fixed` | On `/me/privacy`, `<code>https://dev.openpride.run/mcp</code>` renders on a single line (`rectsCount: 1`, `w: 279`, `overflow: false`). |
| `QA-OPENPRIDE-WEB-20261213-07` | 2026-12-13 | `web` | `verified_fixed` | `/events/fx-cancelled-gathering` (guest & signed in) omits `"Add to calendar"`, `"Google Calendar"`, `"Your plan (private)"`, and literal `"Atmosphere None"` (`04_cancelled_event.png`). |
| `QA-OPENPRIDE-WEB-20261213-08` | 2026-12-13 | `web` | `verified_fixed` | Mobile `390x844` header now exposes the theme toggle button (`06_home_mobile_390.png`, `21_me_inbox_mobile_390.png`, `22_discover_mobile_390.png`). |
| `QA-OPENPRIDE-LP-20261211-02` | 2026-12-11 | `homepage` | `verified_fixed` | Homepage hero and footer both link visibly to `/agents` (`"Agents – Start here!"`), and `GET /agents` serves `200 text/html; charset=utf-8`. |
| `QA-OPENPRIDE-WEB-20261216-02` | 2026-12-16 | `web` | `verified_fixed` | `/concierge?tab=shortlist` no longer duplicates `"Not confirmed — Not confirmed"` (`05_concierge_shortlist.png`). |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261216-01` | 2026-12-16 | `chrome-extension` | `verified_fixed` | `v1.13.5` (`f28d9c7`) `detect.js` live-verified across `Event`, `SocialEvent`, `MusicEvent`, `Festival`, `DanceEvent`, `SportsEvent`, `TheaterEvent` (all detected) and `NotAnEvent` (`null`). |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261216-02` | 2026-12-16 | `chrome-extension` | `verified_fixed` | `v1.13.5` (`f28d9c7`) popup live-verified: trailing `.`, `,`, `!`, parenthesized URLs, and `"Questions: hello@community.org — RSVP https://example.org/pride"` all accept cleanly; `node --test test/openpride.test.js` passes `13/13`. |
| `QA-OPENPRIDE-IOS-20261216-01` | 2026-12-16 | `ios` | `verified_fixed` | `openpride-ios` PR #37 (`694c18a`) updated `SharedSessionTests.testShareLinkFromSharedText` to assert `https://openpride.run/...` and explicitly assert refusal for `dev`/`staging`/`qa`. |
| `QA-OPENPRIDE-HOMEPAGE-20261213-01` | 2026-12-13 | `homepage` | `partially_fixed` | SSR `GET /about` (`Accept-Language: en-US`) and English `/` now serve English `<title>` and `<meta name="description">`. However, switching language client-side on `/me/privacy` (`en` → `es`) updates `<html lang="es">` and `<title>` (`"Privacidad · OpenPride"`) while `<meta name="description">` remains stuck in English. |
| `QA-20261209-OP-LP-003` | 2026-12-09 | `homepage` / `web` | `still_reproducing` | Homepage H1 at `390x844` renders cleanly (`hyphens: none`), but mobile `/concierge` composer input (`width: 288px`) still clips placeholder `"E.g. something free in Porto this Satu"` (`07_concierge_mobile_390.png`). |
| `QA-OPENPRIDE-WEB-20261216-01` | 2026-12-16 | `web` | `blocked_inference_off` | Could not re-verify AI Markdown rendering on `dev.openpride.run` because the `inference` integration is `not_configured` (Concierge falls back to Basic mode). |
| `QA-OPENPRIDE-IOS-20261216-02` | 2026-12-16 | `ios` | `merged_pending_verify` | PR #37 merged in build `202612160001`; native Home launches cleanly (`ios_01_light.png`, zero crashes), while `simctl openurl https://dev.openpride.run/events/fx-cancelled-gathering` opened Mobile Safari instead of intercepting directly into the simulator app (`ios_02_cancelled_dark_axxl.png`). |

---

## New Actionable Findings (2026-12-17)

### QA-OPENPRIDE-WEB-20261217-01
- **ID:** QA-OPENPRIDE-WEB-20261217-01
- **Timestamp:** 2026-12-17T07:14:25Z
- **Priority:** P2
- **Status:** fixed (openpride#482, 2026-12-18)
- **Platform:** web
- **Location:** `https://dev.openpride.run/concierge` (Mobile viewport `390x844`)
- **Description:** On mobile viewports (`390x844`), the Pride Concierge chat composer form (`position: sticky; bottom: 96px`) floats directly on top of the `"Pick three to draft a plan"` chips and slices across the `"Try asking:"` heading and prompt suggestions, while content also bleeds underneath the floating bottom navigation bar (`Discover | Inbox | Plan | Me`).
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/concierge` at viewport `390x844` (Light or Dark mode).
  2. Observe the lower half of the initial viewport above the floating bottom navigation bar.
- **Evidence:** Live screenshot `07_concierge_mobile_390.png` visibly shows the sticky composer (`"E.g. something free in Porto this Satu"`) overlapping the bottom chip row and bisecting `"Try asking:"`, with `"Alcohol-free, family-friendly events in..."` peeking below the floating tab bar. Computed style inspection (`pass7_report.json` `mobileConciergeOverlap`): composer has `position: sticky; bottom: 96px; z-index: auto` (`top: 686, bottom: 748, height: 62`).
- **Proposed Fix:** Give the `/concierge` chat composer a solid opaque backdrop wrapper seated cleanly above the mobile bottom navigation bar with sufficient `padding-bottom` on the main scroll container (or render the composer in normal document flow below the starter prompts until a conversation starts) so starter chips and `"Try asking:"` suggestions are never obscured. Also shorten the mobile placeholder (e.g. `"Ask about events or plans…"`) to eliminate clipping inside the `288px` input.
- **User Impact:** Obscures primary Concierge onboarding prompts and makes mobile `/concierge` look visually broken on iPhone-sized screens.

### QA-OPENPRIDE-WEB-20261217-02
- **ID:** QA-OPENPRIDE-WEB-20261217-02
- **Timestamp:** 2026-12-17T07:24:35Z
- **Priority:** P2
- **Status:** fixed (openpride#482, 2026-12-18)
- **Platform:** web
- **Location:** `https://dev.openpride.run/me/inbox` (Private Inbox submission form)
- **Description:** Unlike `/capture` (which validates Link Policy v2 client-side with zero network calls), `/me/inbox` transmits rejected private/non-public URLs (e.g. `https://service.onion/event`) to `POST https://dev.openpride.run/api/v1/me/inbox`, receiving `HTTP 400` and logging a console error before displaying the contradictory message `"This link looks private or contains credentials, so we will not send it."`
- **Steps to Reproduce:**
  1. Sign in at `https://dev.openpride.run/signin` and navigate to `https://dev.openpride.run/me/inbox`.
  2. Paste `https://service.onion/event` into the `"Paste a public link or invitation"` textarea and click `"Save privately"`.
  3. Inspect the Network tab and browser console alongside the UI error toast.
- **Evidence:** Live CDP pass (`pass7_report.json` `inboxOnionTest` & `inboxOnionLogs`): recorded `HTTP 400 https://dev.openpride.run/api/v1/me/inbox` and console error `Failed to load resource: the server responded with a status of 400 (Bad Request)`, followed by UI copy `"This link looks private or contains credentials, so we will not send it."` By contrast, `/capture` (`pass6_report.json` `captureLive`) blocked the identical URL client-side with `httpErrors: []`.
- **Proposed Fix:** Run the shared client-side Link Policy v2 validator (already used on `/capture`) inside `/me/inbox` before issuing `POST /api/v1/me/inbox` so private, meeting, or credential-bearing URLs truly never leave the browser.
- **User Impact:** Contradicts OpenPride's explicit privacy promise (`"so we will not send it"`) by transmitting private/credential URLs over the network to the API before rejecting them.

### QA-OPENPRIDE-CHROME-EXTENSION-20261217-01
- **ID:** QA-OPENPRIDE-CHROME-EXTENSION-20261217-01
- **Timestamp:** 2026-12-17T07:18:45Z
- **Priority:** P2
- **Status:** fixed (open-group-ai-chrome-extension#208 (merged, v1.15.2), 2026-12-18)
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.13.5`, `f28d9c7`): `src/apps/openpride/url.js:53,61-65,73` (`fromSharedText` & `fromPaste`)
- **Description:** Three remaining real-world paste edge cases in `#pride-text` falsely reject valid public event shares or plain-text invitations:
  1. **Period-terminated contact email (`url.js:53`):** The email exclusion regex `/^[\w.+%-]+@[\p{L}\d.-]+\.[\p{L}]{2,}[,;!?]?$/u` omits `.` (period), so `"Questions: hello@community.org. RSVP https://example.org/pride"` counts `hello@community.org.` as a second domain and rejects the paste.
  2. **Quoted URLs (`url.js:61-65`):** Surrounding `<...>` and `(...)` are stripped, but `"..."` / `'...'` / smart quotes are not, so `'Link: "https://example.org/pride"'` is rejected.
  3. **Colon-separated fields in plain-text invites (`url.js:73`):** `fromPaste()` rejects any token matching `\w+:\S` (intending to catch non-HTTPS schemes), so normal invites containing `cost:free`, `Doors:18:00`, or `Price:€10` are rejected with the misleading error `"Include one link starting with https://"`.
- **Steps to Reproduce:**
  1. Load unpacked `open-group-ai-chrome-extension` (`v1.13.5`, `f28d9c7`), open `src/popup.html`, and select `OpenPride`.
  2. Paste each of the following into `#pride-text`:
     - `"Questions: hello@community.org. RSVP https://example.org/pride"`
     - `'Link: "https://example.org/pride"'`
     - `"Pride Picnic Saturday 18:00 at Eduardo VII Park, cost:free, bring snacks!"`
  3. Observe `#pride-go` disabled state and `#pride-refused` alert text.
- **Evidence:** Live isolated Chromium popup audit (`pass3_ext_report.json`, `extId: kmpdiaoaliegijmekljbdfajnlbdcelb`): all 3 cases returned `goDisabled: true`, `ariaInvalid: "true"`, `refused: "Include one link starting with https://"`, whereas `"Questions: hello@community.org — RSVP https://example.org/pride"` and `"Pride Picnic Saturday 18:00 at Eduardo VII Park. Bring snacks!"` were accepted cleanly.
- **Proposed Fix:** In `src/apps/openpride/url.js`: (a) include `.` in the trailing punctuation character class on line 53 (`[.,;!?]?$`); (b) strip matching surrounding ASCII/typographic quotes (`"..."`, `'...'`, `“...”`) on lines 63–64; (c) narrow the scheme check in `fromPaste()` (line 73) to explicit URL schemes (e.g. `https?:|mailto:|ftp:|javascript:|data:|file:|chrome:`) instead of generic `\w+:\S`. Add regression tests to `test/openpride.test.js`.
- **User Impact:** Causes frustrating false rejections when members copy event announcements from emails, newsletters, or messaging apps into the Chrome extension.

### QA-OPENPRIDE-HOMEPAGE-20261217-01
- **ID:** QA-OPENPRIDE-HOMEPAGE-20261217-01
- **Timestamp:** 2026-12-17T07:13:55Z
- **Priority:** P2
- **Status:** fixed (openpride#482, 2026-12-18)
- **Platform:** homepage
- **Location:** `https://dev.openpride.run/` — Hero photo card (`https://dev.openpride.run/lisboa-august-dominus.jpg`)
- **Description:** The above-the-fold desktop homepage hero photo (`lisboa-august-dominus.jpg`) is an oversized **549 KB** (`549,331` bytes) portrait JPEG (`960x1280`) rendered inside a `549x241` landscape container with only `cache-control: public, max-age=300`. It exceeds the entire historical 264 KB homepage asset budget by >2x and remained unfinished (`complete: false`) >2.5s after navigation, leaving a blank white hero box with only the dark attribution pill floating inside it.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/` with a cold cache at Desktop `1440x900`.
  2. Observe the right-hand hero photo card during initial paint and inspect `GET /lisboa-august-dominus.jpg` response headers.
- **Evidence:** Live screenshot `01_home_desktop_light.png` shows an empty white card containing only `"Lisboa · August Dominus · Wikimedia Commons · CC0"`. Pass 2 DOM audit (`pass2_report.json` `heroCheck.imgs[0]`): `complete: false` after 2.5s, `naturalWidth: 960, naturalHeight: 1280`, rendered `rect: 549x241`. `curl -sI https://dev.openpride.run/lisboa-august-dominus.jpg`: `Content-Type: image/jpeg`, `Content-Length: 549331`, `cache-control: public, max-age=300`.
- **Proposed Fix:** Pre-crop and compress the hero image to landscape responsive AVIF/WebP (`~1100x480` @ 2x, target `<= 55 KB`), serve via `<picture>` with JPEG fallback, fingerprint the filename with `cache-control: public, max-age=31536000, immutable`, and set a subtle background placeholder color on the hero frame.
- **User Impact:** Degrades first-impression visual quality and mobile/desktop LCP performance on the primary landing page.

### QA-OPENPRIDE-WEB-20261217-03
- **ID:** QA-OPENPRIDE-WEB-20261217-03
- **Timestamp:** 2026-12-17T07:17:30Z
- **Priority:** P3
- **Status:** fixed (openpride#482, 2026-12-18)
- **Platform:** web
- **Location:** `https://dev.openpride.run/admin` — Overview → `Integrations` cards
- **Description:** Each card in the `/admin` `Integrations` grid renders its human-readable status note inside a `<pre>` element with `word-break: break-all` and JSON-stringified quotes (`"..."`), breaking normal English words mid-letter across lines.
- **Steps to Reproduce:**
  1. Sign in as Admin (`demo-admin@openpride.invalid`) or Moderator (`demo-moderator@openpride.invalid`).
  2. Navigate to `https://dev.openpride.run/admin` and scroll to the `Integrations` section.
- **Evidence:** Live screenshot `15_admin_dashboard.png` visibly splits `"subsc / ription"`, `"n / eed"`, `"sour / ce"`, `"eve / nts"`, `"selecte / d."`, `"dedica / ted"`, `"pe / r day."`, `"linki / ng"`, `"profil / es"`, and wraps each paragraph in literal quotes. Computed styles (`pass6_report.json` `adminIntegrationsStyle`): `tag: "PRE"`, `wordBreak: "break-all"`, `overflowWrap: "normal"`, `whiteSpace: "pre-wrap"`.
- **Proposed Fix:** Render plain string integration notes in a normal `<p>` element with `overflow-wrap: break-word` (without `JSON.stringify` quotes or `word-break: break-all`), reserving `<pre>` only for structured JSON objects.
- **User Impact:** Reduces readability for operators and moderators reviewing live integration health on `/admin`.

### QA-OPENPRIDE-ANDROID-20261217-01
- **ID:** QA-OPENPRIDE-ANDROID-20261217-01
- **Timestamp:** 2026-12-17T07:23:10Z
- **Priority:** P3
- **Status:** fixed (openpride-android#35, 2026-12-18)
- **Platform:** android
- **Location:** `open-group-ai/openpride-android` (`run.openpride.app.staging` v0.1.0-staging, `versionCode=5`) — Discover top bar at `font_scale=2.0` & stale staging APK on Mac128
- **Description:** Two Android staging findings observed live on `mac128` `emulator-5554`:
  1. At `font_scale=2.0` (`and_04_dark_2x.png`), the Discover top bar places the brand title `"OpenPride Dev"` beside `"More on the web"` in a constrained horizontal row, forcing `"OpenPride"` to break mid-word as `"OpenPrid / e Dev"`.
  2. The installed staging APK (`lastUpdateTime=2026-12-16 09:53:33`, `versionCode=5`) predates `develop` PR #33 (`e470a00`, merged `2026-12-16T12:46:58Z`, Private Inbox & Share Target) and still shows the previous 3-tab navigation (`Discover | Save a link | Account`) without the Private Inbox tab.
- **Steps to Reproduce:**
  1. On `mac128` `emulator-5554`, set `adb shell settings put system font_scale 2.0` and launch `run.openpride.app.staging/run.openpride.app.MainActivity`.
  2. Observe the top header `"OpenPrid / e Dev"` and check `dumpsys package run.openpride.app.staging`.
- **Evidence:** Live emulator screenshot `and_04_dark_2x.png` clearly shows `"OpenPrid"` on line 1 and `"e Dev"` on line 2 beside `"More on the web"`. `dumpsys package` confirms `versionCode=5`, `lastUpdateTime=2026-12-16 09:53:33`.
- **Proposed Fix:** Allow the Discover header title and `"More on the web"` action to stack vertically (`FlowRow` or `Column` fallback when `fontScale >= 1.5f`) or use `softWrap = false` with `autoSize`/responsive layout so `"OpenPride"` never breaks mid-word; also update the Mac128 staging APK to include PR #33 (`e470a00`) for QA parity.
- **User Impact:** Breaks brand legibility for low-vision Android users using 200% font scaling and leaves staging emulator QA behind latest `develop` Private Inbox features.

### QA-OPENPRIDE-WEB-20261217-04
- **ID:** QA-OPENPRIDE-WEB-20261217-04
- **Timestamp:** 2026-12-17T07:14:28Z
- **Priority:** P3
- **Status:** fixed (openpride#482, 2026-12-18)
- **Platform:** web
- **Location:** `POST https://dev.openpride.run/api/v1/auth/login` (`HTTP 429`) & `GET https://dev.openpride.run/.well-known/agent-card.json`
- **Description:** Two minor API/discovery contract mismatches:
  1. When `POST /api/v1/auth/login` rate-limits a client with `HTTP 429 Too Many Requests`, the JSON response body returns `{"error":"bad_request"}` instead of a rate-limit error code (e.g. `{"error":"rate_limited"}`).
  2. `GET /.well-known/agent-card.json` still has top-level `"description": "Public LGBTQIA+ events, places and resources discovery (read-only)."` even though its own `skills` array now includes write capability `inbox.add` (`tags: ["inbox:write"]`).
- **Steps to Reproduce:**
  1. Trigger rate limiting on `POST https://dev.openpride.run/api/v1/auth/login` and inspect the `HTTP 429` JSON body.
  2. Fetch `GET https://dev.openpride.run/.well-known/agent-card.json` and compare top-level `description` with `skills[].tags`.
- **Evidence:** Live Pass 2 login burst returned `httpStatus: 429` with `{"error":"bad_request"}`; live `curl https://dev.openpride.run/.well-known/agent-card.json` returned `"description":"Public LGBTQIA+ events, places and resources discovery (read-only)."` alongside `{"id":"inbox.add","tags":["inbox:write"]}`.
- **Proposed Fix:** Return `{"error":"rate_limited"}` (plus `Retry-After` header) on `HTTP 429` responses from `/api/v1/auth/login`, and update the `agent-card.json` top-level `description` to reflect public read-only discovery plus scoped member planning and private inbox tools.
- **User Impact:** Helps mobile/web clients distinguish transient login throttling from malformed input and keeps external AI agent discovery metadata accurate.

---

## UX & Product Improvement Opportunities

1. **Unify Client-Side Link Policy v2 Across `/capture` and `/me/inbox` (`web`):** Reuse `/capture`'s zero-network client-side Link Policy v2 guard inside `/me/inbox` so users get instant inline validation and private/credential links never hit the server.
2. **Optimize Homepage Hero Media Pipeline (`homepage`):** Replace the 549 KB portrait JPEG (`lisboa-august-dominus.jpg`) with a landscape AVIF/WebP `<picture>` (~45 KB) and immutable cache headers to eliminate the >2s blank white hero frame on first visit.
3. **Polish Mobile `/concierge` Layout & Placeholder (`web`):** Seat the composer above the floating bottom tab bar with proper scroll clearance so starter chips and `"Try asking:"` never get overlapped, and shorten the placeholder to fit `288px` cleanly.
4. **Update Chrome Extension Refused-Tab Copy (`chrome-extension`):** Align `"Paste a public HTTPS event link"` in `src/popup.html` with the expanded `"Paste invite or public link"` and `"Or choose a poster"` workflows so members know invitations and posters are accepted immediately.
5. **Standardize City Name Localization (`ios` vs `web`/`android`):** Align `"Plan my weekend in Lisbon"` on iOS Home (`ios_01_light.png`) with `"Plan my weekend · Lisboa"` used consistently across Web and Android.
6. **Configure Non-Prod `inference` Gateway on `dev.openpride.run` (`web` / DevOps):** `/admin` shows `inference: not_configured`, leaving Concierge and `"Draft an event"` in Basic fallback mode on staging; enabling a low-budget dev inference project allows full pre-release AI QA (including verifying `QA-OPENPRIDE-WEB-20261216-01`).

---

## 2026-12-19 Core Product Opportunity & Functional QA Discovery

- **Audit Window & Target:** `2026-12-19T11:12Z` → `2026-12-19T11:36Z` against `https://dev.openpride.run` (`GET /readyz`: `env: "development"`, `revision: "ae811ad04ce276f1844513a434205e50d1c66b12"`, `builtAt: "2026-12-18T11:44:44Z"`, `db: "ok"`, migrations `0001_init.sql`..`0049_openidentity.sql`). Production (`openpride.run`) untouched.
- **Platforms Covered:**
  - **`homepage` & `web` / `api`:** 3 active browser passes (15 min total across `1440x900`, `390x844`, `320x568`; Light & Dark; EN/PT/ES; Guest + Demo Member + Organise/Plans/Compare/Concierge/Inbox/Privacy flows) + full 9-account 1Password API auth, RBAC, privacy isolation, and Link Policy v2 suite.
  - **`chrome-extension`:** Shared `open-group-ai-chrome-extension` (`v1.15.21`, `src/apps/openpride/*`, `node --test test/openpride.test.js` `14/14` pass + live `fromPaste()` edge-case audit).
  - **`ios`:** `open-group-ai/openpride-ios@develop` (`f58ad1e`), built & tested on `mac128` temporary simulator `QA-OpenPride-20261219` (iOS 27.2; `OpenPrideTests` `147/147` pass; launched with `-OPEnvironment dev`, 0 crashes; simulator deleted on exit).
  - **`android`:** `open-group-ai/openpride-android@develop` (`aa3e101`), built & tested on `mac128` (`testStagingDebugUnitTest` `68/68` pass; `assembleStagingDebug` installed on `-s emulator-5554` via atomic `/tmp/qa_android.lock`, cold launch `2326ms`, live UI dump of `Discover` & `Account`, 0 crashes; APK uninstalled & lock released).

---

### Pre-Timer Competitive Comparison

*Epistemic labels: **[Observed]** = directly verified from dated public sources or live product testing on 2026-12-19; **[Claim]** = vendor-stated capability/pricing; **[Forecast]** = analytical projection with falsifiable signal.*

| Category | Product / Workaround | Dated Source URLs (checked 2026-12-19) | Core Role in LGBTQ+ Event & Safe-Space Workflow |
|---|---|---|---|
| **Strongest Competitor (Queer Social/Events)** | **Lex** & **HER** | `https://lex.lgbt/` · `https://weareher.com/` · App Store / Google Play (2025–2026) | **[Observed/Claim]** Lex offers a text-first queer feed with a dedicated `Events` filter, Interest Groups, and local RSVPs. HER spans 30+ queer/trans/NB communities, city parties/mixers, Incognito Mode, profile verification, and explicit anti-transphobia moderation, though dating-adjacent visibility deters partnered or discreet users. |
| **Strongest Competitor (Generalist Events)** | **Eventbrite** & **Meetup** | `https://www.eventbrite.com/` · `https://www.meetup.com/` (2025–2026) | **[Claim]** Eventbrite is $0 for free tickets (paid: ~3.7% + $1.79 + 2.9% processing). Meetup caps free Starter at 1 group / 2 events per month / 10 attendees; Standard runs ~$29.99–$44.99/mo and Pro $55/group/mo. Open public listings expose queer events to trolling and doxxing. |
| **Emerging Challenger** | **Partiful** · **Luma** · **Everywhere Is Queer (EIQ)** | `https://partiful.com/` · `https://luma.com/` · `https://www.everywhereisqueer.com/` (2025–2026) | **[Observed/Claim]** Partiful and Luma (`"Restrict Location to Guests"` + host-approval RSVP queues) are rapidly becoming the default for DIY/underground queer nights because exact addresses stay hidden until the host vets the guest. EIQ provides a free global map/directory of queer-owned and affirming spaces, but lacks day-of planning and cross-source inbox tools. |
| **Adjacent Services** | **Stonewall Inn Gives Back (SIGBI)** · **Rainbow Railroad** · **Grindr Safety Center** | `https://www.stonewallinitiative.org/` · `https://www.rainbowrailroad.org/` · `https://www.grindr.com/` · `https://www.eff.org/` (2025–2026) | **[Observed]** SIGBI runs Safe Space Certifications for venues; Rainbow Railroad handles encrypted high-risk intake/relocation; Grindr shipped a unified Safety & Privacy Center and disabled Olympic Village distance/roam geofences at Milano-Cortina 2026, yet faces ongoing EFF/EPIC/UK scrutiny over AI (`gAI`) and ad-tech data sharing. |
| **Best Real Workaround** | **Private Instagram (Close Friends) + WhatsApp/Signal Groups + Google Maps Lists + Partiful/Luma** | Grassroots queer organizing safety guides (2025–2026) | **[Observed]** Organizers post area-only flyers on private Instagram accounts, vet attendees via DM or sponsor vouching, reveal street addresses via Close Friends / Signal / Luma approval, while attendees maintain personal Google Maps safety lists and coordinate arrival/departure in WhatsApp or Signal. |

#### Concrete Job & Realistic Exception
- **Concrete Job:** Discover, verify practical safety/accessibility facts for, and attend an affirming LGBTQ+ gathering (e.g., trans/queer community night, sober book club, or Pride workshop) in a city where outing or venue disruption carries real risk — either solo or with a partner/small group.
- **Realistic Exception:** Three days before the event, the grassroots collective **withholds or moves the exact venue address** until guests are vetted (or shifts hours/doors due to harassment threats or rain), while one attendee refuses to expose their phone number in a WhatsApp group and another needs confirmed step-free entry and an alcohol-free quiet space before leaving home.

#### Effort / Cost / Reliability / Result Benchmark

| Approach | Attendee Effort | Organizer Cost | Privacy & Safety Reliability | Result Under Exception |
|---|---|---|---|---|
| **IG + WhatsApp/Signal + Google Maps + Partiful/Luma** *(Best Real Workaround)* | High (15–30 min/week across 4 apps; manual calendar entry & DM vetting) | $0 (high manual DM/moderation labor) | **High for address hiding** (Close Friends / Luma approval); **Low on WhatsApp** (phone numbers exposed unless Community sub-groups used) | Fragile: last-minute venue/door updates vanish inside 24h IG Stories or busy chats; zero structured accessibility metadata or offline day-of itinerary. |
| **Meetup / Eventbrite** | Low–Medium (2 min search + RSVP) | $0 free (Eventbrite) to $30–$55+/mo (Meetup) | **Low for sensitive queer events** (open search indexing invites disruption; no native host-vetted address reveal on standard listings) | Reliable ticketing/calendar sync, but weak safety boundary and prohibitive recurring Meetup cost for volunteer collectives. |
| **Lex / HER** | Medium (social feed browsing amid dating/personal posts) | $0 | Medium (moderation + HER Incognito Mode, but dating-app social graph deters platonic/closeted attendees) | Authentic community signal, weak structured logistics (no cross-source private inbox, accessibility compare, or offline day-of plan). |
| **OpenPride (`dev.openpride.run`)** | Low for public listings (Private Inbox + Link Policy v2 + Compare + Private Plans + Concierge) | $0 for community listings | **Very High for link hygiene & private plans** (zero ad-tech, Link Policy v2 strips trackers & blocks meeting rooms/credentials, strict cross-user isolation) | **Strong for vetted public listings**, but **still loses sensitive grassroots events** because `Exact address (private)` has no host-approval gate, unconfirmed accessibility details hit a dead-end `Contact the organiser` page, and production/dev pilot supply awaits human admin commit (`real-data-lisboa-2026-12-18.md`). |

#### Plausible Future Entrant / Platform Shift & Signal
- **[Forecast]** **Approval-gated social event platforms (Luma / Partiful) paired with phone-numberless encrypted messaging (Signal / WhatsApp username communities)** — plus OS-native AI calendar capture (Apple Intelligence / Google Gemini ingesting flyers/emails directly) — are the sharpest competitive threats to OpenPride's private inbox and local planning loop.
- **Falsifiable Signal (6–12 months):** (1) Share of Lisboa/European Pride and grassroots queer events using `lu.ma` or `partiful.com` with `"Register to See Address"` vs public Eventbrite/Meetup; (2) rollout of username-only WhatsApp community groups eliminating the phone-number leak that currently pushes privacy-conscious attendees away from WhatsApp.

---

### 1. Verified Capabilities

| Section | Role | Platform | Scenario | Status | Proof |
|---|---|---|---|---|---|
| **Auth & Reviewer Access** | All 9 1Password roles (`App Review`, `member`, `organizer`, `creator`, `nonprofit`, `moderator`, `admin`, `aiMember`, `aiOrganizer`) + one-click Demo | `web` / `api` | Login via `POST /api/v1/auth/login` & `POST /api/v1/auth/demo` on `dev.openpride.run` | `passed` | All 10/10 returned `HTTP 200` with expected roles (`member`, `moderator`, `admin`) and `account_type` (`demo` / `ai`); `GET /api/v1/auth/methods` verified (`password`, `demo`, `openidentity`, `passkeys` active). |
| **Multi-Role RBAC Isolation** | Anonymous, `App Review`, `member`, `organizer`, `moderator`, `admin` | `api` | Access matrix across `/api/v1/admin/{overview,users,audit,jobs,reports,integrations}` | `passed` | `anon`=`401` on all 6; `appreview`/`member`/`organizer`=`403` on all 6; `moderator`=`200` on `overview`/`reports` & `403` on `users`/`audit`/`jobs`/`integrations`; `admin`=`200` on all 6. |
| **Cross-User Privacy Isolation** | `member` vs `anon`/`organizer`/`moderator`/`admin`/`App Review` | `api` | Private Plan (`GET`, `/day`, `/calendar.ics`, `PATCH`, `DELETE`) & Private Inbox (`GET`, `DELETE`) cross-tenant probe | `passed` | `anon`=`401`; all other authenticated roles received `404` on Plan reads/patches and `leaked=False` on Inbox list; owner-scoped `DELETE` no-op left owner data intact; synthetic records cleaned up (`HTTP 200`/`204`). |
| **Link Policy v2 (Client & Server)** | `member` (`Demo Member`) | `web` & `api` | Submit `.onion`, `zoom.us/j/...`, `127.0.0.1`, `?token=...`, `dev.openpride.run` to `/me/inbox` & `/api/v1/captures/check` | `passed` | Server rejected all 5 (`400` on `/me/inbox`, `422` on `/captures/check`). Live Browser Pass 2 confirmed **0 network requests** fired for `.onion` & Zoom join URL on `/me/inbox`. |
| **Event Discovery, RSVP, Save & Cancelled Guard** | `Demo Member` | `web` & `api` | Filter `/discover`, autocomplete (`"por"` → Porto, `"drag brunch"` → Concierge), register/save/reload/cancel on `demo-community-picnic`, probe `fx-cancelled-gathering` | `passed` | Spots incremented `0/40 → 1/40`, `You're going` + `Saved` persisted across `page.reload()` and reverted to `0/40` on cancel. `fx-cancelled-gathering` hid Register/Calendar/Plan/Compare CTAs and rejected API RSVP with `HTTP 409 {"error":"not_open"}`. |
| **Places, Compare & Plans Lifecycle** | `Demo Member` | `web` | Inspect venue accessibility provenance (`/places/demo-community-centre-arroios`), `/compare?ids=...`, create/add stop/toggle `Change alerts`/reload/delete synthetic plan | `passed` | Site-visit dates (`Oct 2, 2026`) & verification tiers rendered; `/compare?ids=...` showed side-by-side matrix; synthetic `Pass2 Synthetic Plan` persisted stop + `Change alerts` across reload and deleted cleanly (`0` remaining). |
| **Safety, Blocks & Consents** | `Demo Member` | `web` & `api` | Block/unblock lifecycle (`PUT`/`GET`/`DELETE /api/v1/me/blocks/:id`), self-block guard, `AI personalisation` consent toggle + reload, JSON download button | `passed` | Block lifecycle `200`/`200`/`200` cleaned up; self-block rejected `400 invalid`; consent persisted across `page.reload()` and restored; `/me/privacy` downloaded `openpride-export-2026-12-19.json` (`12,466` bytes; see omission defect `QA-OPENPRIDE-WEB-20261219-01`). |
| **Mobile Responsive Grid & Modal Escape** | `Demo Member` | `web` | `390x844` & `320x568` Light/Dark checks across `/`, `/places`, `/events/*`, `/me`, `/me/plans`, `/organize/events/new`; `Escape` dismissal on Account menu & New plan modal | `passed` | Zero horizontal page overflow (`bodyW=375` at `390px`, `bodyW=305` at `320px`); `390x844` `/concierge` composer sits `33px` above bottom nav; Account menu & New plan modal dismiss cleanly on `Escape`. |
| **Shared Chrome Extension (`v1.15.21`)** | Extension user | `chrome-extension` | `node --test test/openpride.test.js`, manifest & service worker wiring (`src/apps/openpride/*`) | `partial` | `14/14` unit tests passed (`90.3ms`); `opentravel/worker.js` imports `openpride/worker.js`; zero host permissions; `externally_connectable` scoped to `openpride.run`. Partial due to `fromPaste()` email/period bug (`QA-OPENPRIDE-CHROME-EXTENSION-20261219-01`) and signed-out web hash drop (`QA-OPENPRIDE-WEB-20261219-02`). |
| **Native iOS App (`openpride-ios@develop` `f58ad1e`)** | Guest / Member | `ios` | `xcodegen`, signed `OpenPrideTests`, launch `-OPEnvironment dev` on temp sim `QA-OpenPride-20261219` (iOS 27.2), in-app Delete Account audit | `passed` | `147/147` unit tests passed (`2.734s`, 0 failures); app launched cleanly (PID `23404`, 0 crash logs); native in-app Delete Account verified (`ProfileAndPrivacy.swift:145-202`: typed `DELETE` → `POST /api/v1/me/delete` + Keychain & Share Extension wipe). |
| **Native Android App (`openpride-android@develop` `aa3e101`)** | Guest / Member | `android` | Gradle `testStagingDebugUnitTest`, `assembleStagingDebug`, install & launch on `mac128` `-s emulator-5554`, live UI hierarchy & Delete Account audit | `partial` | `68/68` unit tests passed across 8 suites; cold start `2326ms`, 0 crashes; live `Discover` events & `Account` screen verified. Partial/failed on Delete Account parity (`QA-OPENPRIDE-ANDROID-20261219-01`). |
| **AI Inference Concierge & Event Drafting** | `Demo Member` | `web` / `api` | Live LLM-backed Concierge responses on `dev.openpride.run` | `untested` | `GET /api/v1/admin/integrations` confirms `inference` is `not_configured` on dev; Concierge falls back to Basic keyword mode (see `QA-OPENPRIDE-WEB-20261219-04`). |

---

### 2. Functional Defects

#### Verified Fixes Since Prior Run (2026-12-17 → 2026-12-19)

| Prior ID | Platform | 2026-12-19 Status | Verification Evidence |
|---|---|---|---|
| `QA-OPENPRIDE-HOMEPAGE-20261217-01` | `homepage` | `verified_fixed` | Legacy 549 KB `/lisboa-august-dominus.jpg` removed (`404`); landing serves `/img/hero-1600.webp` (`1265x600`, HTTP `200`, verified visually in Light & Dark) and `/img/hero.webp` (`89,314` bytes, `cache-control: public, max-age=86400, stale-while-revalidate=604800`). |
| `QA-OPENPRIDE-WEB-20261217-02` | `web` | `verified_fixed` | Live Pass 2 on `/me/inbox` confirmed submitting `https://service.onion/event` and `https://zoom.us/j/12345678901` blocks client-side (`Inbox.tsx:67-70`) with **0 `POST /api/v1/me/inbox` requests**. |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261217-01` | `chrome-extension` | `verified_fixed` | `open-group-ai-chrome-extension` `v1.15.21` passes `14/14` unit tests including email-with-period, quoted URLs, and colon fields in `fromSharedText()` / `fromPaste()`. *(Distinct new URL-less `fromPaste()` email/period gap filed separately as `QA-OPENPRIDE-CHROME-EXTENSION-20261219-01`.)* |
| `QA-OPENPRIDE-WEB-20261217-01` | `web` | `partial` | Fixed at `390x844` (sticky composer sits `33px` above bottom nav), but still breaks at `320x568` active Chat (`QA-OPENPRIDE-WEB-20261219-05`). |

#### New Functional Defects (2026-12-19 — Deduplicated, Non-Cosmetic)

### QA-OPENPRIDE-ANDROID-20261219-01
- **ID:** `QA-OPENPRIDE-ANDROID-20261219-01`
- **Timestamp:** `2026-12-19T11:21:34Z`
- **Priority:** P1
- **Status:** open
- **Platform:** `android`
- **Location:** `open-group-ai/openpride-android@develop` (`aa3e101`): `app/src/main/java/run/openpride/app/ui/OpenPrideApp.kt:817,968-1022` & `data/Api.kt:203`
- **Scenario:** Member creates an account in the Android app and later attempts to delete their account in-app.
- **Expected:** Because the Android app supports native in-app account creation (`POST /api/v1/auth/signup`), it must provide a native in-app account deletion path calling `POST /api/v1/me/delete` (matching `openpride-ios` `ProfileAndPrivacy.swift:145-202`) and wiping local encrypted session state, satisfying both Google Play's Account Deletion policy and OpenPride's no-browser-history safety commitment.
- **Actual:** Signed-in `AccountScreen` (`OpenPrideApp.kt:817`) offers **no in-app Delete Account flow** — only a `TextButton` (`"Privacy and account deletion on the web"`) that launches `BuildConfig.API_BASE + "/me/privacy"` in an external browser where the user is signed out and leaves browser history.
- **Steps to Reproduce:**
  1. Launch `run.openpride.app.staging` (`aa3e101`) on Android emulator (`emulator-5554`), open `Account`, observe `Create an account` (`AccountMode.REGISTER`).
  2. Sign in and inspect `AccountScreen` options and `Api.kt` endpoints.
- **Evidence:** Live `uiautomator dump` on `emulator-5554` confirmed `Create an account` + `"The app keeps your session encrypted on this device and stores no browsing history."`; code grep across `app/src/main/` confirmed `POST /auth/signup` exists (`Api.kt:205`) while `/me/delete` has zero references.
- **Impact:** Google Play policy rejection risk for apps offering in-app account creation without in-app deletion; forces vulnerable LGBTQ+ users into an external browser (re-authenticating and creating browser history) to erase their account.
- **Proposed Fix:** Add `deleteAccount()` (`POST /api/v1/me/delete` with `{"confirm":"DELETE"}`) in `Api.kt` and a typed-`DELETE` confirmation dialog in `AccountScreen` that clears local encrypted session storage on success, retaining the web link as a secondary option.

### QA-OPENPRIDE-WEB-20261219-01
- **ID:** `QA-OPENPRIDE-WEB-20261219-01`
- **Timestamp:** `2026-12-19T11:17:23Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `web` / `api`
- **Location:** `open-group-ai/openpride@develop`: `apps/api/src/routes/auth.ts:216-252` (`GET /api/v1/me/export`)
- **Scenario:** Signed-in member downloads their personal data archive from `/me/privacy` (`openpride-export.json`).
- **Expected:** The GDPR/data-portability export includes all personal records stored for the member, including saved Private Inbox items (`private_inbox`), link captures (`captures`), passkey metadata (`passkeys`), and linked identity providers (`linked_identities`).
- **Actual:** `GET /api/v1/me/export` returns 26 keys (`profile`, `plans`, `passport_entries`, `saved`, etc.) and completely omits `private_inbox` (migration `0046`), `captures` (`0020`), `passkeys` (`0041`), and `linked_identities` (`0043`/`0044`).
- **Steps to Reproduce:**
  1. Sign in as a member on `https://dev.openpride.run`, save an item to `/me/inbox`, and request `GET /api/v1/me/export` (or click `"Download my data"` on `/me/privacy`).
  2. Inspect top-level keys of the downloaded `openpride-export.json`.
- **Evidence:** Live API response from `GET https://dev.openpride.run/api/v1/me/export` (`HTTP 200`, also downloaded as `openpride-export-2026-12-19.json`, `12,466` bytes in Pass 2) returned 26 keys with zero `private_inbox`, `captures`, `passkeys`, or `linked_identities` entries; confirmed in `apps/api/src/routes/auth.ts:219-248`.
- **Impact:** Violates OpenPride's explicit GDPR data-portability promise by silently dropping the user's primary personal storage (`Private Inbox` links, invitations, `.ics`, and posters) from account exports.
- **Proposed Fix:** Include `private_inbox` (`id`, `kind`, `source_url`, `facts`, `created_at`), `captures` (`id`, `url`, `state`, `draft`, `created_at`), `passkeys` (`created_at` only), and `linked_identities` (`provider`, `created_at`) in `GET /api/v1/me/export` and add an API regression test.

### QA-OPENPRIDE-WEB-20261219-02
- **ID:** `QA-OPENPRIDE-WEB-20261219-02`
- **Timestamp:** `2026-12-19T11:26:10Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `web` / `chrome-extension`
- **Location:** `open-group-ai/openpride@develop`: `apps/web/src/components/ui.tsx:132,139` (`RequireAuth`, `SignInPrompt`) interacting with `apps/web/src/pages/Inbox.tsx:48-57` and `open-group-ai-chrome-extension` `src/apps/openpride/transfer.js:6`
- **Scenario:** Signed-out user saves an event link, invitation, or poster from the Chrome extension (`v1.15.21`), which navigates the tab to `/me/inbox#pride=<extId>.<ticket>` (120s TTL), or opens a deep link to `/me/inbox#season`.
- **Expected:** Redirecting to `/signin` preserves `location.hash` inside the `next` parameter so signing in returns to `/me/inbox#pride=<extId>.<ticket>` and `Inbox.tsx` retrieves the staged capture via `receive()`.
- **Actual:** `RequireAuth` redirects to `/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`, stripping `loc.hash`. After sign-in, the user lands on `/me/inbox` with no hash, `receive()` never executes, and the staged capture vanishes silently with no error.
- **Steps to Reproduce:**
  1. Ensure you are signed out on `https://dev.openpride.run`.
  2. Navigate to `https://dev.openpride.run/me/inbox#pride=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.00000000-0000-4000-8000-000000000000` (or `/me/inbox#season`).
  3. Observe the redirected URL in `/signin` and complete sign-in.
- **Evidence:** Confirmed live in Browser Pass 2: both `#pride=...` and `#season` redirected immediately to `https://dev.openpride.run/signin?next=%2Fme%2Finbox`, permanently dropping the fragment; `AuthShell.tsx:8-10` `safeNext()` already permits hashes, isolating the bug to `ui.tsx:132,139`.
- **Impact:** Breaks the core Chrome Extension → OpenPride Private Inbox handoff for every signed-out or session-expired user, causing silent data loss of staged flyers/invites/links.
- **Proposed Fix:** Append `loc.hash` in `RequireAuth` (`loc.pathname + loc.search + loc.hash`) and `SignInPrompt` (`ui.tsx:132,139`), and verify `SignUp.tsx` forwards the full `next` value unchanged.

### QA-OPENPRIDE-CHROME-EXTENSION-20261219-01
- **ID:** `QA-OPENPRIDE-CHROME-EXTENSION-20261219-01`
- **Timestamp:** `2026-12-19T11:15:10Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `chrome-extension`
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.15.21`): `src/apps/openpride/url.js:71-75` (`fromPaste`)
- **Scenario:** User pastes a URL-less plain-text event invitation copied from an email or chat that includes an organizer contact email or a missing-space period into the OpenPride extension panel (`#pride-text`).
- **Expected:** Plain-text invitations without URLs are accepted as `kind: "invite"` (just as `fromSharedText()` already exempts contact emails and `lower.Upper` sentence breaks).
- **Actual:** `fromPaste()` checks raw `[\p{L}\d]\.[\p{L}]{2,}` without exempting emails or missing-space sentence breaks, falls through to `fromSharedText()` (which finds 0 URLs), and rejects valid invites with `{"ok":false,"reason":"errSingle"}` (`"Include one link starting with https://"`).
- **Steps to Reproduce:**
  1. Open the OpenPride panel in `open-group-ai-chrome-extension` (`v1.15.21`) or invoke `fromPaste()` in `src/apps/openpride/url.js`.
  2. Paste `"Pride picnic Saturday 18:00 at Eduardo VII Park. Contact contact@community.example"` or `"Queer film night Saturday 20:00. Doors open early.Come join us!"`.
  3. Observe rejection state (`#pride-go` disabled, `errSingle`).
- **Evidence:** Reproduced directly via Node against `src/apps/openpride/url.js` (`v1.15.21`): all three inputs (`contact@community.example`, `Dr.Silva`, `early.Come`) returned `{"ok":false,"reason":"errSingle"}`, while the identical text without the email/dotted word returned `{"ok":true,"kind":"invite"}`.
- **Impact:** Falsely blocks common grassroots invitations pasted from community newsletters and emails that include an RSVP email address instead of a public URL.
- **Proposed Fix:** Pre-strip/exempt email tokens and `lower.Upper` sentence-break tokens in `fromPaste()` using the same rules already proven in `fromSharedText()`, and add regression tests to `test/openpride.test.js` (alongside unit tests for `stage()`/`deliver()`).

### QA-OPENPRIDE-WEB-20261219-03
- **ID:** `QA-OPENPRIDE-WEB-20261219-03`
- **Timestamp:** `2026-12-19T11:20:45Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/events/*` (`Before you go` section) → `/organizations/*` (e.g. `/organizations/demo-collective`)
- **Scenario:** Attendee sees unconfirmed accessibility facts in `Before you go` and clicks `"Contact the organiser"` to verify step-free entry or quiet-space availability before attending.
- **Expected:** Clicking `"Contact the organiser"` opens a way to contact the organizer (messaging form, organizer contact details/website, or structured Q&A request).
- **Actual:** The link navigates to `/organizations/demo-collective`, a static profile displaying only `Follow`, `Is this your organisation?`, `Report`, and `Suggest a correction`, with **no contact link, email, or messaging mechanism**.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/events/demo-community-picnic`.
  2. In `Before you go`, click `"Contact the organiser"`.
  3. Inspect the destination `/organizations/demo-collective` page for any contact method.
- **Evidence:** Observed live in Browser Pass 1: prompt reads `"Some details are not confirmed. Ask before you go: Contact the organiser"`, leading to a static profile with zero contact controls.
- **Impact:** Strands attendees with accessibility or safety questions at a dead end, forcing them back to Instagram DMs or abandoning the event.
- **Proposed Fix:** Either render verified organizer public contact links/channels on `/organizations/*` (hiding the `"Contact the organiser"` CTA when none exist) or replace it with a structured private pre-arrival fact-confirmation ping.

### QA-OPENPRIDE-WEB-20261219-04
- **ID:** `QA-OPENPRIDE-WEB-20261219-04`
- **Timestamp:** `2026-12-19T11:21:15Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `web` / `api`
- **Location:** `https://dev.openpride.run/concierge` (`POST /api/v1/concierge` Basic keyword fallback)
- **Scenario:** Member asks Pride Concierge a realistic multi-criteria accessibility & city query while AI inference is unavailable (`Basic mode`).
- **Expected:** Basic-mode fallback parses city (`Lisboa`, `Porto`) and structured attributes (`alcohol-free`, `step-free`/accessible) to return matching published events rather than treating the entire natural-language sentence as an exact/all-token keyword match.
- **Actual:** Submitting `"Step-free accessible alcohol-free events in Lisboa or Porto, and how do I arrive safely or find a buddy?"` dropped into `Basic mode` and returned **0 events**, even though matching published demo events exist (`Demo: Community picnic` in Lisboa is alcohol-free; `Demo: Porto open mic` in Porto is accessible).
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/concierge` as Demo Member.
  2. Submit `"Step-free accessible alcohol-free events in Lisboa or Porto, and how do I arrive safely or find a buddy?"`.
  3. Observe `Basic mode` fallback response.
- **Evidence:** Observed live in Browser Pass 1 on `dev.openpride.run`: returned `Basic mode` banner + `0 events` despite 10 published Lisboa/Porto events existing on `/discover`.
- **Impact:** Makes Pride Concierge fail on natural conversational questions whenever inference is unconfigured, degraded, or rate-limited — returning zero results even when relevant local events exist.
- **Proposed Fix:** Upgrade Basic-mode fallback to extract structured tokens (cities, `free`, `alcohol-free`, `family-friendly`, accessibility tags, date windows) and fall back to relaxed OR-ranked matching with clear attribute match badges instead of returning 0 results on long prompts.

### QA-OPENPRIDE-WEB-20261219-05
- **ID:** `QA-OPENPRIDE-WEB-20261219-05`
- **Timestamp:** `2026-12-19T11:33:10Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/concierge` (Active `Chat` thread at `320x568` narrow mobile)
- **Scenario:** User on a small-screen mobile device (`320x568`, e.g., iPhone SE) conducts an active Pride Concierge conversation.
- **Expected:** The chat composer and `Send` button remain clear of the floating bottom navigation bar so the user can type and submit follow-up messages.
- **Actual:** At `320x568`, the sticky composer (`y=497.88..541.88`) collides directly inside/behind the floating bottom navigation bar (`y=496..556`), occluding the input and `Send` button (while scrolling at `390x844` also causes the sticky `68px` top header to occlude `"New conversation"` and `"History"`).
- **Steps to Reproduce:**
  1. Resize viewport to `320x568` and open `https://dev.openpride.run/concierge`.
  2. Send a message so the thread becomes active, and measure bounding rects of the composer vs bottom navigation.
- **Evidence:** Measured live in Browser Pass 3 (`320x568`): sticky composer `y=497.88..541.88` overlaps floating bottom nav `y=496..556`; at `390x844` composer clears by `33px` (`y=695..739` vs `y=772..832`) but top header (`68px`) occludes `"New conversation"`/`"History"` on scroll.
- **Impact:** Blocks follow-up Concierge input on `320px`-class mobile screens and obscures conversation controls on standard mobile viewports.
- **Proposed Fix:** Anchor the active chat composer dynamically above the measured bottom-nav height (`bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom) + 12px)`) across all mobile heights, and add top scroll margin / sticky offset below the `68px` header for `"New conversation"`, `"History"`, and the tablist.

### QA-OPENPRIDE-HOMEPAGE-20261219-01
- **ID:** `QA-OPENPRIDE-HOMEPAGE-20261219-01`
- **Timestamp:** `2026-12-19T11:19:40Z`
- **Priority:** P2
- **Status:** open
- **Platform:** `homepage`
- **Location:** `https://dev.openpride.run/` (`GET /api/v1/events?dates=first&limit=6&real=true`)
- **Scenario:** Guest or newly signed-in Demo Member visits the homepage on dev (`https://dev.openpride.run/`) and clicks homepage upcoming/quick-filter links.
- **Expected:** Either render the honest single-line empty state (`"No events yet."` + `"Alert me"`) cleanly without a permanent grey skeleton bar, or omit `&real=true` in development/demo environments so preview users can inspect seeded events seamlessly.
- **Actual:** Unauthenticated `/` requests `?dates=first&limit=6&real=true` (returning 0 rows on dev where only Demo/Fixture events exist), leaving a blank grey skeleton placeholder bar at the bottom of `/` and routing homepage quick-filter links (`?real=true`) to empty `/discover` views.
- **Steps to Reproduce:**
  1. Visit `https://dev.openpride.run/` signed out and signed in as Demo Member.
  2. Inspect the `Happening soon` / `Em breve` section and click its quick-filter links.
- **Evidence:** Observed live in Browser Pass 1: network call `GET /api/v1/events?dates=first&limit=6&real=true` returned empty, leaving an unresolved grey placeholder box on `/` and empty `?real=true` landing-to-discover filters.
- **Impact:** Makes the landing page look half-loaded/broken on staging/dev and drops visitors clicking quick filters into empty results even when demo events exist.
- **Proposed Fix:** Resolve loading state cleanly when `events.length === 0` (removing any persistent skeleton bar), and on non-production `development` environments either drop `&real=true` when `demo` mode is active or display a clear banner linking to demo events.

### QA-OPENPRIDE-WEB-20261219-06
- **ID:** `QA-OPENPRIDE-WEB-20261219-06`
- **Timestamp:** `2026-12-19T11:34:05Z`
- **Priority:** P3
- **Status:** open
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/concierge?tab=needs`
- **Scenario:** User follows a direct/shared link to the Concierge accessibility matcher (`My needs` tab) via `?tab=needs`.
- **Expected:** Opening `/concierge?tab=needs` activates the `My needs` tab (matching `/concierge?tab=workflows` activating `Step by step`).
- **Actual:** `/concierge?tab=needs` stays stuck on the `Chat` tab.
- **Steps to Reproduce:**
  1. Navigate directly to `https://dev.openpride.run/concierge?tab=workflows` (confirm `Step by step` activates).
  2. Navigate directly to `https://dev.openpride.run/concierge?tab=needs`.
- **Evidence:** Confirmed live in Browser Pass 3: `?tab=workflows` activates `Step by step`, while `?tab=needs` leaves `Chat` selected.
- **Impact:** Breaks direct deep links, bookmarks, and cross-page referrals to the accessibility needs matcher.
- **Proposed Fix:** Map `tab=needs` (and `tab=chat` / `tab=workflows`) consistently in the `/concierge` URL search-param parser and sync the query param when switching tabs.

### QA-OPENPRIDE-WEB-20261219-07
- **ID:** `QA-OPENPRIDE-WEB-20261219-07`
- **Timestamp:** `2026-12-19T11:22:05Z`
- **Priority:** P3
- **Status:** open
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/me/inbox` (`apps/web/src/pages/Inbox.tsx:82`)
- **Scenario:** Screen-reader user navigates landmarks on `/me/inbox`.
- **Expected:** Each page exposes exactly one top-level `<main>` landmark.
- **Actual:** `Inbox.tsx:82` renders `<main className="mx-auto max-w-3xl ...">` inside the application shell's existing `<main>`, creating a nested `<main>` landmark.
- **Steps to Reproduce:**
  1. Sign in and navigate to `https://dev.openpride.run/me/inbox`.
  2. Inspect DOM for `document.querySelectorAll('main')`.
- **Evidence:** Confirmed in Browser Pass 1 (`main` nested inside `main` broke strict landmark locator) and directly in `apps/web/src/pages/Inbox.tsx:82`.
- **Impact:** Violates WCAG/ARIA landmark uniqueness, confusing assistive-technology landmark navigation on the Private Inbox page.
- **Proposed Fix:** Replace the inner `<main>` element in `Inbox.tsx:82` with `<div className="mx-auto max-w-3xl px-4 py-8 space-y-5">` (or `<section>`).

### QA-OPENPRIDE-WEB-20261219-08
- **ID:** `QA-OPENPRIDE-WEB-20261219-08`
- **Timestamp:** `2026-12-19T11:33:45Z`
- **Priority:** P3
- **Status:** open
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/discover` (`Filters` disclosure panel)
- **Scenario:** Keyboard user opens the `Filters` panel on `/discover` and presses `Escape` to dismiss it.
- **Expected:** Pressing `Escape` closes the `Filters` panel and returns focus to the `Filters` trigger (`aria-expanded="false"`), matching Account menu and New plan modal behavior.
- **Actual:** Pressing `Escape` does nothing; `Filters` remains open with `aria-expanded="true"`.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/discover` and activate the `Filters` button.
  2. Press `Escape` on the keyboard.
- **Evidence:** Confirmed live in Browser Pass 3 (`390x844`): Account menu and `/me/plans` New plan modal dismissed cleanly on `Escape`, whereas `/discover` `Filters` remained open (`aria-expanded="true"`).
- **Impact:** Inconsistent keyboard accessibility and extra tabbing burden on the primary event discovery screen.
- **Proposed Fix:** Add a `keydown` `Escape` handler to the `/discover` `Filters` panel that closes it and restores focus to the `Filters` button.

---

### 3. Core Product Opportunities (Ranked)

*Every opportunity below addresses a durable user/organizer burden that **persists even if all 11 defects above are fixed**, excludes pure UI cosmetics, engagement tricks, and generic "add AI" pitches, and explicitly separates **[Observed]** facts from **[Hypothesis]** claims.*

#### Rank 1 — Trust-Staged Host-Approved Private Address Reveal ("Vetted Venue Unlock")

- **Person:** Grassroots LGBTQ+ / trans / sober community organizer running recurring local gatherings in sensitive or semi-private venues (book clubs, peer support circles, DIY queer nights), plus safety-conscious attendees who want to attend without exposing their identity on public platforms.
- **Triggering Event:** Organizer creates a sensitive event in `/organize/events/new` and enters a private venue address — or an attendee discovers a queer event in a neighborhood where public street-address publishing risks harassment, counter-protesters, or doxxing.
- **Successful Starting Point:** **[Observed]** OpenPride already ships `/organize/events/new` with `Visibility` (`Public`, `Unlisted`, `Private`) and an `Exact address (private)` field promising `"Only shown to people with a confirmed place. Never appears publicly."` — plus strict cross-user isolation and zero ad-tech.
- **Remaining Burden (Post-Bug):** **[Observed]** `Exact address (private)` has **no `"Require host approval"` toggle**. Any stranger or throwaway account clicking `Register` gets instant self-RSVP confirmation and immediately unlocks the private street address without organizer vetting. Consequently, grassroots collectives refuse to host sensitive events on OpenPride and fall back to private Instagram Close Friends + manual DM vetting + Partiful/Luma.
- **Frequency & Stakes:** Weekly/monthly per grassroots collective; **extreme stakes** — a single leaked street address for a trans youth circle or underground queer gathering can cause physical harassment, doxxing, or venue shutdown.
- **Strongest Alternative & Remaining Gap:** **[Observed]** **Luma** (`"Restrict Location to Guests"` + manual approval queue) and **Partiful** (private host-approved events) paired with private Instagram/WhatsApp. *Remaining gap:* Neither provides LGBTQ+-specific verified accessibility provenance, Link Policy v2 zero-tracker privacy, discreet lock-screen notices, or cross-organizer city discovery in one ad-free safe space.
- **Measurable Target to Beat:** Cut organizer pre-event vetting & address-distribution labor from **15–30 min of Instagram DM / WhatsApp copy-pasting** down to **< 2 min batch approval** inside OpenPride, with **0 unvetted address disclosures** before the configured unlock window.
- **Predicted Competitive Threat:** **[Forecast]** Luma and Partiful adding recurring community hubs + WhatsApp username-only communities will permanently lock grassroots queer collectives out of dedicated directories unless OpenPride matches or beats their privacy-gated venue reveal.
- **New Capability:** Add a `"Require host approval before revealing exact address"` toggle on `/organize/events/new` (optional 1-question community vouch/screening prompt + optional `"Unlock exact address N hours before start"` window, e.g., 2–4h pre-event). Public event pages display only `neighborhood + nearest transit stop` (e.g., `Arroios · Intendente Metro`) and practical accessibility facts; exact street address & door notes unlock solely for explicitly approved attendees and remain 1-tap revocable.
- **First Useful Result:** On their very first event, a grassroots organizer publishes an openly discoverable neighborhood listing (gaining reach to new local community members) while knowing the exact door address cannot be scraped or unlocked by throwaway self-RSVPs.
- **Hidden Clue:** **[Observed]** OpenPride already built `Exact address (private)` in `/organize/events/new` AND already ships `private_inbox` + `blocks` + `audit` — meaning the backend data boundary already exists, and only the approval state machine (`pending_approval` → `approved` → time-windowed reveal + `revoked`) is missing.
- **Concrete Counterexample / False Alarm:** Auto-revealing private venue addresses on instant self-RSVP (current behavior) or auto-approving guests based on unverified profile attributes allows a single hostile throwaway account to harvest sensitive addresses at scale. Conversely, forcing approval gates onto large public municipal Pride marches creates unnecessary friction.
- **Safe Recovery:** Keep `"Require host approval"` **opt-in per event** (default off for large public venues, recommended for private/unlisted/sensitive venues), support 1-tap revocation (immediately hiding the address and rotating door instructions with a discreet generic push alert to remaining approved guests), and enforce strict rate limits on RSVP requests per account/IP.
- **Next Natural Occasion:** Every recurring weekly/monthly session of the same series — organizers can carry forward `"Previously approved for this series"` trust so returning regulars don't re-vet every week while new attendees still go through host approval.
- **Organic Recommendation Benefit:** When an organizer shares a neighborhood-only OpenPride link in an Instagram bio or WhatsApp broadcast, friends immediately see verified accessibility, transit stop, and `"Address shared after host approval"` — giving both host and guest a concrete reason to move out of fragile DM chains.
- **Competing Explanation:** **[Hypothesis]** Grassroots collectives might stay on Instagram/Partiful purely due to existing follower distribution rather than address-vetting safety; or Lisbon pilot supply might stall primarily on human admin onboarding (`real-data-lisboa-2026-12-18.md`) rather than missing host-approval controls.
- **Validation Experiment:** Recruit 5 real grassroots LGBTQ+ organizers (e.g., Lisboa/Porto volunteer collectives) who currently use private Instagram + Partiful/Luma for address-gated events; run a 4-week concierge/prototype pilot comparing listings with `"Host-approved address reveal"` enabled vs standard public OpenPride listings.
- **Outcome Measure:** (1) % of recruited collectives who publish ≥ 2 real events with private addresses on OpenPride (target: ≥ 60% vs < 15% without approval gating); (2) organizer self-reported vetting time saved per event; (3) zero unauthorized address-leak incidents.
- **Reason to Reject:** Reject or defer if ≥ 4 of 5 recruited grassroots organizers report that they never withhold addresses (or still refuse to link from Instagram even when host-approved address reveal is available, proving distribution—not safety gating—is the binding constraint).

---

#### Rank 2 — Private Pre-Arrival Accessibility Confirmation Pings (Turning 1-to-1 Questions into Reusable Event Facts)

- **Person:** Disabled, neurodivergent, chronically ill, or sober LGBTQ+ attendee deciding whether they can physically and comfortably attend a local queer event — without publicly announcing their access needs on an open discussion board.
- **Triggering Event:** Attendee filters `/concierge` (`My needs`) or reads `Before you go` on an event page and sees `"Step-free entry: Not confirmed"` or `"Quiet space: Not confirmed"`.
- **Successful Starting Point:** **[Observed]** OpenPride already ships a rule-based accessibility matcher (`My needs`), `Before you go` checklists, `/compare` practical matrices, and venue-level accessibility provenance (`/places/*` with site-visit evidence dates).
- **Remaining Burden (Post-Bug):** **[Observed]** In Pass 1, **5 of 5** events matched for `Step-free entry` still showed `Not confirmed` at the event level. Even once the broken `"Contact the organiser"` link (`QA-OPENPRIDE-WEB-20261219-03`) is fixed to point to an external email/IG handle, every attendee who needs step-free entry, captions, or a quiet room must privately DM the organizer one by one (avoiding public `Discussion`), and the organizer's answer dies in a private inbox instead of helping the next 20 attendees.
- **Frequency & Stakes:** Every event attendance decision for disabled/neurodivergent/sober attendees; **high stakes** — arriving at an inaccessible stairs-only venue or loud bar with no quiet space means wasted transit, physical pain, or leaving immediately.
- **Strongest Alternative & Remaining Gap:** **[Observed]** Messaging organizers on **Instagram DMs** or asking in **WhatsApp** groups. *Remaining gap:* Zero permanence — every attendee repeats the same private question, answers are never attached to structured event filters, and DMs expose the attendee's personal social profile/phone number.
- **Measurable Target to Beat:** Turn ≥ 40% of organizer-answered pre-arrival accessibility questions into structured, timestamped `Organizer-confirmed` badges within 24 hours, cutting repeat accessibility DMs to organizers by ≥ 50%.
- **Predicted Competitive Threat:** **[Forecast]** Community-maintained Google Maps accessibility attributes and Everywhere Is Queer venue tags cover static venues, but neither updates per-event setups (e.g., temporary ramp, quiet room, ASL interpreter, alcohol-free night).
- **New Capability:** Replace generic `"Ask before you go"` with a **1-tap anonymous/pseudonymous Fact Confirmation Ping** for specific unconfirmed checklist items (`Step-free entry`, `Accessible toilet`, `Quiet space`, `Seating`, `Captions`, `Alcohol-free`). The organizer receives a single structured notification with 3 tap buttons (`Confirmed for this event` / `Not available` / `Add 1-line note`). Answering privately notifies the requester AND atomically updates the event's `Before you go` badge (`Confirmed by organiser · <date>`) for all future visitors.
- **First Useful Result:** One attendee taps `"Ask organiser to confirm step-free entry"` without revealing their name or social profile; when the organizer taps `Confirmed — ramp at side entrance`, both that attendee and every subsequent visitor immediately see verified, actionable entry facts.
- **Hidden Clue:** **[Observed]** OpenPride already models structured `practical_facts` (migration `0023`), venue site-visit dates, and `corrections` — the missing link is closing the loop between attendee uncertainty and organizer 1-tap confirmation without exposing attendee identity.
- **Concrete Counterexample / False Alarm:** Allowing unvetted crowd-sourced `"Confirmed"` overrides without organizer or steward verification can produce dangerous false positives (e.g., someone mistakenly marking a 2-step entrance as "step-free"), or allowing free-text anonymous pings could become a harassment vector against queer organizers.
- **Safe Recovery:** Restrict pings to **predefined structured checklist fields only** (zero arbitrary free-text spam), deduplicate identical open pings per event (so 10 attendees asking about step-free entry generate 1 aggregated counter for the organizer), rate-limit per member, and mark every badge with provenance (`Organiser-confirmed` vs `Venue history` vs `Not confirmed`) plus a 1-tap `"Report inaccurate accessibility info"` fallback.
- **Next Natural Occasion:** Recurring event series — once an organizer confirms accessibility for a venue/series, OpenPride pre-fills `"Same setup as last session?"` as a 1-tap confirmation on the next occurrence.
- **Organic Recommendation Benefit:** Disabled and sober community members reliably share OpenPride event links in local peer groups specifically because `"this page actually confirms step-free entry and quiet space instead of making you DM the host"`.
- **Competing Explanation:** **[Hypothesis]** Volunteer organizers may ignore structured OpenPride pings if they rarely log in to OpenPride after an event is imported via CSV/source feed.
- **Validation Experiment:** On a pilot cohort of 15–20 real events with claimed organizers (e.g., ILGA Portugal Centro LGBTI+ programme), enable structured 1-tap email/in-app confirmation pings for unconfirmed `Before you go` fields for 30 days.
- **Outcome Measure:** (1) Organizer response rate within 48h (target: ≥ 40%); (2) RSVP conversion lift on events once ≥ 2 accessibility facts transition from `Not confirmed` → `Organiser-confirmed`; (3) zero harassment/abuse reports on ping flows.
- **Reason to Reject:** Reject if organizer response rate stays < 15% over 30 days even with 1-tap magic-link confirmation (indicating organizers won't answer asynchronous pings outside their primary messaging channel).

---

#### Rank 3 — Consent-First Ephemeral Transit-Checkpoint Buddy Arrival inside Private Plans

- **Person:** Solo first-time attendee or visibly queer/trans member attending an evening event in an unfamiliar neighborhood who wants to walk the final 5 minutes from the metro/bus stop with someone they trust, without broadcasting their location or phone number.
- **Triggering Event:** Member has registered for an event (or joined a small friend `/me/plans` itinerary) starting after dark and sees the suggested transit stop on the event page (e.g., `Intendente · Verde`).
- **Successful Starting Point:** **[Observed]** OpenPride already pairs event pages with nearby transit stops, offers private shared `/me/plans` with expiring/revocable invite links (no email required), and supports `Suggest → Travel` legs plus discreet generic lock-screen change alerts.
- **Remaining Burden (Post-Bug):** **[Observed]** `Suggest → Travel` only posts static text notes, and the primary event share button (`Share · WhatsApp`) pushes day-of arrival coordination back into WhatsApp — forcing solo/new attendees to share phone numbers or juggle a second app right before walking into a venue.
- **Frequency & Stakes:** Every evening/unfamiliar-venue outing; **high personal-safety & emotional stakes** — fear of walking into a queer space alone after dark is a top drop-off barrier between RSVP and actual attendance.
- **Strongest Alternative & Remaining Gap:** **[Observed]** **WhatsApp / Signal group chats** (`"I'm at the metro exit, anyone else here?"`) or live location sharing. *Remaining gap:* Exposes phone numbers on WhatsApp, leaks permanent chat/location history on shared devices, and disconnects from the event's time/door updates.
- **Measurable Target to Beat:** Increase RSVP-to-attended confidence and reduce day-of WhatsApp bounce among shared-plan participants (≥ 30% of multi-person `/me/plans` events using an in-plan transit checkpoint instead of falling back to chat for arrival timing).
- **Predicted Competitive Threat:** **[Forecast]** Apple Check In (iOS Messages) and Signal/WhatsApp temporary live-location shares already serve close dyads, but neither ties automatically to an event's transit hub, door-change alerts, or a phone-numberless friend plan.
- **New Capability:** Inside private `/me/plans`, upgrade `Travel` legs with an optional, **manual-tap ephemeral Transit Checkpoint** anchored to the event's public transit stop (e.g., `Intendente Metro · 15 min before start`) with 3 discrete statuses (`Heading to stop` → `At stop` → `Arrived inside`) — zero continuous GPS, zero home-origin addresses, visible strictly to mutually accepted plan members who opted into that stop, and auto-purged when the event ends.
- **First Useful Result:** Two friends on a private `/me/plans` itinerary tap `"At Intendente Metro"` and meet at the station exit without exposing phone numbers, enabling live GPS tracking, or leaving arrival timestamps in a permanent messaging thread.
- **Hidden Clue:** **[Observed]** OpenPride already enforces strict `plan_members` isolation (verified `404` to non-members and admins in Phase 1), already blocks users from seeing plan members when blocked (`member.ts:480`), and already stores event transit metadata.
- **Concrete Counterexample / False Alarm:** Broadcasting `"waiting at Intendente Metro"` to public event rosters, unapproved link holders, or continuous GPS pings creates an immediate stalking and physical-ambush hazard (one leaked invite link or throwaway account could pinpoint queer attendees outside a station).
- **Safe Recovery:** Never expose checkpoints on public event pages; scope strictly to explicitly accepted `/me/plans` members with per-stop opt-in; disallow GPS coordinates and home origins (discrete manual tap states only); instantly drop a blocked user from all shared checkpoints (`member.ts:480`); auto-delete all checkpoint states 60 minutes after event end (with 1-tap immediate `"Leave checkpoint & clear"`).
- **Next Natural Occasion:** Multi-stop Pride weekends and recurring monthly meetups where the same small circle coordinates meeting up across multiple venues.
- **Organic Recommendation Benefit:** Bringing a nervous friend to their first queer community event via a private plan link (`"We'll tap when we're at Intendente Metro, no phone numbers or live GPS needed"`) directly converts solo hesitation into trusted word-of-mouth adoption.
- **Competing Explanation:** **[Hypothesis]** Close friends who already know each other well enough to share a `/me/plans` invite already have each other on WhatsApp/Signal and may not switch for a 2-minute `"I'm outside"` ping unless host-mediated first-timer checkpoints are also supported.
- **Validation Experiment:** Ship ephemeral manual-tap transit checkpoints behind a feature flag for `/me/plans` during a pilot city weekend (Lisboa) and compare plan-group completion + post-event survey responses against control plans using static `Travel` notes.
- **Outcome Measure:** (1) % of multi-member plans opting into a checkpoint (target: ≥ 25%); (2) % of users who tap through to `Arrived inside`; (3) zero privacy/unwanted-visibility complaints.
- **Reason to Reject:** Reject if < 10% of active multi-member plans use the checkpoint across 2 pilot weekends (confirming existing friend circles prefer native WhatsApp/Signal for last-mile `"I'm here"` pings).
