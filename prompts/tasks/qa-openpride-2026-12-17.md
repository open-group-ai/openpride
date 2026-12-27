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

## 2026-12-24 Core Product Opportunity & Functional QA Discovery

- **Run Date (UTC):** `2026-12-24`
- **Target Dev Environment:** `https://dev.openpride.run` (`GET /readyz`: `200 OK`, `ok: true`, `env: "development"`, `revision: "ae811ad04ce276f1844513a434205e50d1c66b12"`, `builtAt: "2026-12-18T11:44:44Z"`, `db: "ok"`, 49 migrations through `0049_openidentity.sql`). Production (`openpride.run`) untouched.
- **Repository Head (`develop`):** `16e0b2f7` (3 docs-only commits ahead of deployed dev runtime `ae811ad0` touching only `prompts/tasks/clients-premium-2026-12-18.md`).
- **Execution Plane:** Isolated headless Playwright Chromium on `master-execute` (`/tmp/og_qa_exec_20261224/openpride`, cleaned up after run); shared Chrome Extension `v1.15.62` tested on `master-execute`; native iOS & Android inspected via GitHub Actions on dedicated runners (`openpride-android` `prod-n-r` run `51513826519` passed).
- **Active 3-Pass Window:** `2026-12-24T05:01:01Z` → `2026-12-24T05:16:50Z` (**15.8 min** across 3 consecutive 5-minute passes using fresh multi-role journeys distinct from the 2026-12-19 run).
- **Reviewer & Demo Accounts Used (1Password Service Account — zero secrets logged):** `App Review` (Production vault), `Demo Organizer`, `Demo Moderator`, `Demo Creator`, `Demo Member`, `Demo Nonprofit`, `Demo Admin` (Development vault) — **7/7 loaded and authenticated (`200 OK`) on `dev.openpride.run`**.
- **Fresh Journeys Covered (Distinct from 2026-12-19):**
  - **Pass 1 (`05:01:01Z–05:08:21Z`):** End-to-end Organizer → Attendee event publishing lifecycle (`Demo Organizer` creates, reviews, publishes `QA-20261224-Lisboa-Queer-BoardGames`, adds volunteer role, shifts date, removes `Step-free access`, sends announcement, cancels event; independent verification by anonymous visitor and `App Review`, plus `/organize?calendar=1` verification gate).
  - **Pass 2 (`05:08:51Z–05:13:02Z`):** Multi-person Private Plan collaboration (`Demo Creator` creates `QA-20261224-Lisboa-Weekend-Crew`, suggests events, exports `.ics`, toggles change alerts, creates & revokes invite link; `Demo Member` joins via `/plan-invites/...`; uninvited `App Review` tested across 6 plan privacy endpoints; cancelled-event volunteer sign-up probed).
  - **Pass 3 (`05:13:02Z–05:16:50Z`):** `App Review` Pride Passport entry creation + single-item anonymous share + kill-switch revocation (`Passport on` toggle), Community group (`fx-lisboa-community`) post publish → 2nd-role (`Demo Member`) verification → author delete, empty-filter `/discover` behavior (`?q=Faro`, `?city=porto&category=volunteering`), `Demo Nonprofit` `/organize`, `Demo Admin` read-only ops tabs, mobile `390x844` landing check, and Chrome Extension `v1.15.62` URL-parsing edge-case audit.

### Pre-Timer Competitive Comparison

> **Evidence Separation:** Observations from live OpenPride dev testing on `2026-12-24` are tagged **[Observed]**; vendor documentation and public market reporting retrieved on `2026-12-24` are tagged **[Published Claim]**; strategic projections are tagged **[Forecast]**.

| Category | Alternative | Dated Reference (`2026-12-24`) | Core Strength vs OpenPride | Key Gap OpenPride Can Beat |
| :--- | :--- | :--- | :--- | :--- |
| **Strongest Competitor (LGBTQ+ Social & Events)** | **Lex** & **HER** | `https://lex.lgbt/` · `https://weareher.com/` (checked `2026-12-24`) | **[Published Claim]** Dense local queer user graphs, text-first neighborhood feeds, indie event posts, and established social liquidity. | **[Published Claim]** Unstructured posts lack verified venue accessibility facts, private-address RSVP gating, multi-person offline plans, or calendar `.ics` continuity. |
| **Strongest Competitor (Generalist Events)** | **Luma** & **Humanitix** | `https://luma.com/` · `https://humanitix.com/` (checked `2026-12-24`) | **[Published Claim]** Fast event landing pages, approval-required guest lists (Luma), integrated email/SMS reminders, and values-aligned nonprofit ticketing (Humanitix/Zeffy). | **[Published Claim]** No queer-specific safety/anti-outing privacy defaults (e.g., anonymous participant labels, no-PII invite links, zero-tracking local search filters) and no structured pre-arrival accessibility provenance. |
| **Emerging Challenger** | **Partiful** · **Everywhere Is Queer (EIQ)** · **Queer Calendar (`qcal.app`)** | `https://partiful.com/` · `https://www.everywhereisqueer.com/` · `https://qcal.app/` (checked `2026-12-24`) | **[Published Claim]** Partiful excels at zero-app-download RSVPs and SMS blasts; EIQ maps queer-owned businesses and recurring clubs globally; Queer Calendar aggregates destination queer meetups. | **[Published Claim]** Partiful faces privacy scrutiny and phone-number/public-guestlist exposure; EIQ and Queer Calendar are directories rather than full organizer-to-attendee lifecycle or group-planning tools. |
| **Adjacent Services** | **Safe Space Alliance** · **Found Social Club** · **Zeffy** | `https://safespacealliance.com/` · `https://foundsocialclub.com/` · `https://www.zeffy.com/` (checked `2026-12-24`) | **[Published Claim]** Verified safe-space standards (Safe Space Alliance), vetted membership onboarding (Found), and 0%-fee nonprofit fundraising/ticketing (Zeffy). | **[Published Claim]** Fragmented single-purpose utilities — organizers still glue together 3–4 tools per meetup. |
| **Best Real Workaround** | **Hybrid Funnel: Instagram Broadcast Channel / Partiful + Locked WhatsApp Community + manual `.ics`** | Public organizer workflows documented across `sacra.com` / `engadget.com` / `joininviteonly.com` (checked `2026-12-24`) | **[Published Claim]** Bypasses algorithmic suppression via Broadcast Channels, keeps exact venue addresses out of public flyers until 2–4 hours pre-event via encrypted chat, works across iOS & Android. | **[Published Claim]** High organizer labor, phone-number doxxing risk in standard WhatsApp groups, zero structured accessibility diffing when a venue changes last-minute, and stale flyers once forwarded. |

#### Concrete Job & Realistic Exception
- **Concrete Job:** A grassroots LGBTQ+ organizer in Lisboa schedules a free, alcohol-free, step-free evening board-game meetup for 18 people at a semi-private community space, recruits 2 volunteer door greeters, and a crew of 4 friends coordinates attending together inside a private plan without exposing names or attendance to strangers.
- **Realistic Exception:** 36 hours before the meetup, the venue's elevator breaks (losing step-free access) OR the event shifts dates / cancels after RSVPs and volunteer sign-ups are already open, while one friend in the private plan accidentally forwards the group's invite link into the wrong chat and the host needs to stop new joins immediately without evicting already-joined friends.

#### Effort / Cost / Reliability / Result Benchmark
| Dimension | Best Real Workaround (Partiful/IG + WhatsApp) | Luma / Eventbrite | OpenPride (`dev.openpride.run`, 2026-12-24) |
| :--- | :--- | :--- | :--- |
| **Organizer Setup Effort** | **[Published Claim]** ~15–25 min across 3 apps + manual address DM blast 2h prior. | **[Published Claim]** ~5–8 min; strong RSVP/reminder automation. | **[Observed]** ~3–4 min single flow with publication review, private exact address gating (`domLeaksAddr: false`, `apiLeaksAddr: false`), and volunteer roles. |
| **Direct Cost** | **[Published Claim]** Free (ad/data-monetized social graph). | **[Published Claim]** Free for free events; % fees for paid (Eventbrite/Luma). | **[Observed]** Free; zero ad-tracking; query-string & search-term privacy built in. |
| **Exception Reliability** | **[Published Claim]** Fragile — elevator/venue changes get buried in chat scroll; forwarded links leak. | **[Published Claim]** Reliable email blasts on time changes; no structured accessibility regression alerts. | **[Observed]** Mixed — date shifts & cancellations notify attendees, private addresses stay sealed, and Passport kill-switch revokes instantly; **however**, accessibility removals send zero attendee alerts, cancelled events leave volunteer sign-up buttons active (`409`), and revoking a plan invite silently evicts joined friends. |
| **Privacy & Anti-Outing Result** | **[Published Claim]** Phone-number exposure in WhatsApp groups; public IG engagement traces. | **[Published Claim]** Email/name lists exposed to hosts and sometimes peer attendees. | **[Observed]** Strong baseline: private plans default guests to `"Participant 1 — attendance hidden"`, Passport shares omit identity, and uninvited users receive `404` across all 6 plan endpoints. |

#### Plausible Future Entrant / Platform Shift & Signal
- **Plausible Future Entrant / Platform Shift [Forecast]:** **WhatsApp Username-Scoped Communities + Native Events** (`engadget.com`, checked `2026-12-24`) and **Apple Invites** (`apple.com` / `fastcompany.com`, checked `2026-12-24`) closing the phone-number privacy gap and native calendar sync gap.
- **Observable Signal to Watch [Forecast]:** Broad rollout of WhatsApp usernames (removing raw phone-number exposure in Community staging chats) combined with cross-platform Apple Invites web RSVP parity for Android guests — if encrypted messengers add native venue-address reveal timers and structured accessibility fields, lightweight queer organizers will have fewer reasons to adopt a standalone event web app unless OpenPride owns **verified accessibility continuity, safe group coordination, and trusted local city graphs**.

---

### 1. Verified Capabilities

> Passes and partials only — no repair tickets are created for passing capabilities.

| Capability | Role(s) Tested | Platform | Verification Proof (`2026-12-24`) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1Password Reviewer & Multi-Role Auth** | `App Review`, `Demo Organizer`, `Demo Moderator`, `Demo Creator`, `Demo Member`, `Demo Nonprofit`, `Demo Admin` | `web` / `api` | All 7 accounts authenticated (`200 OK`) via `/signin` UI or `/api/v1/auth/login` + `/api/v1/auth/demo` on `dev.openpride.run`. | `passed` |
| **Organizer Event Draft → Publication Review → Publish & Private Address Gating** | `Demo Organizer`, Anonymous, `App Review` | `web` / `api` | Created `QA-20261224-Lisboa-Queer-BoardGames` (`cf320b24-...`) with private exact address (`Exact address (private)`), completed `/publication-review` (`200`), published (`slug: qa-20261224-lisboa-queer-boardgames-b65450`). Anonymous DOM & `GET /api/v1/events/:slug` AND non-RSVPed `App Review` showed `domLeaksAddr: false`, `apiLeaksAddr: false`. | `passed` |
| **Event Registration (`Register`) & Cancellation RSVP Guard** | `App Review`, `Demo Organizer` | `web` / `api` | `App Review` registered on `demo-pride-run-training` (`POST /rsvp` `200`, persisted `"Cancel registration"` across reload, then unregistered cleanly). Cancelling `cf320b24-...` (`200`, `status: "cancelled"`) hid `"Register"` and kept private address sealed (`leaksAddrAfterCancel: false`). | `passed` |
| **Calendar Proposal Verification Gate** | `Demo Organizer` | `web` | `/organize?calendar=1` correctly gated unverified `Demo Collective` (`"This organisation needs verification before it can submit a calendar."`). | `passed` |
| **Private Plan Creation, Event Suggestion, `.ics` Export, Change Alerts & Uninvited Privacy Isolation** | `Demo Creator`, `Demo Member`, `App Review` | `web` / `api` | Created `QA-20261224-Lisboa-Weekend-Crew` (`c84437d0-...`), added `Demo: Pride run training` via UI `Suggest` → `Search`, verified `GET /api/v1/plans/:id/calendar.ics` (`200`, `text/calendar`, 1 `VEVENT`), persisted `Change alerts` toggle across reload (`false` → `true`), `Demo Member` joined via `/plan-invites/...` (`200`, rendered as `"Participant 1 — attendance hidden"`), and uninvited `App Review` received `404` with `leaksTitle: false` across all 6 plan endpoints (`/`, `/day`, `/decisions`, `/recovery`, `/continuity`, `/calendar.ics`). CSRF rejected bare cross-context `POST` without token (`403 csrf`). | `passed` |
| **Pride Passport Entry, Identity-Free Single-Item Share & Kill-Switch Revocation** | `App Review`, Anonymous | `web` / `api` | Added `QA-20261224-First-Lisboa-Pride-Walk` (`POST /api/v1/me/passport` `201`), verified reload persistence & `GET /api/v1/me/passport/export` (`200`), generated single-item share link (`200`), verified anonymous viewer saw title/notes with `leaksEmail: false`, `leaksReviewerName: false`. Toggling `Passport on` OFF immediately invalidated the shared link (`"This link is no longer available"`, `stillShowsTitle: false`). Cleaned up entry & restored toggle. | `passed` |
| **Community Group Post Lifecycle (2-Role Verified)** | `App Review`, `Demo Member` | `web` / `api` | `App Review` joined `fx-lisboa-community`, published synthetic post (`POST /api/v1/posts` `200`, `c99abe85-...`), `Demo Member` independently confirmed visibility (`true`), author deleted post (`DELETE` `200`), and `Demo Member` reload confirmed removal (`false`). | `passed` |
| **Public Discovery Surfaces, Resources, News, Nonprofit & Admin Ops** | `App Review`, `Demo Nonprofit`, `Demo Admin` | `web` | Zero console/page/4xx errors across `/news`, `/news/sources`, `/resources` (crisis `tel:112`), `/cities`, `/discover?q=Faro`, `/discover?city=porto&category=volunteering`, `/organize` (`Demo Nonprofit`), `/admin` read-only tabs (`Moderation`, `City launch`, `Practical details`, `Analytics`, `Pilot metrics`, `Unserved cities`), and `390x844` mobile homepage (`overflowX: false`). | `passed` |
| **Shared Chrome Extension (`v1.15.62`) OpenPride Module** | Extension user | `chrome-extension` | `open-group-ai-chrome-extension` `v1.15.62` (`permissions: ["activeTab","sidePanel","storage"]`, `host_permissions: []`): `node --test test/openpride.test.js` passed **14/14**; correctly strips `?igsh=...`, accepts `(https://...)`, and blocks IPv6 loopback, RFC1918 private IPs, Zoom links, and multi-URL pastes. (Fails on WhatsApp `*url*` and Markdown links — logged below.) | `partial` |
| **Native Android CI (`openpride-android@develop`)** | CI runner (`prod-n-r`) | `android` | Dispatched `workflow_dispatch` on `ci.yml` for HEAD `aa3e1013` → Run `51513826519` (`2026-12-24T05:00:20Z` → `05:08:52Z`) **completed `success`** on dedicated self-hosted `prod-n-r` runner. | `passed` |
| **Native iOS CI (`openpride-ios@develop`)** | CI runner | `ios` | `open-group-ai/openpride-ios` (HEAD `f58ad1ea`) has **no GitHub Actions workflows** (`workflows: []`, `.github` absent); native iOS build/tests could not be triggered on dedicated CI runners (logged as defect below). | `untested` |

---

### 2. Functional Defects

#### Verified Fixes Since Prior Run (2026-12-17 / 2026-12-19 → 2026-12-24)

| Original ID | Platform | Status (`2026-12-24`) | Verification Evidence |
| :--- | :--- | :--- | :--- |
| `QA-OPENPRIDE-WEB-20261217-01..04`, `QA-OPENPRIDE-HOMEPAGE-20261217-01`, `QA-OPENPRIDE-CHROME-EXTENSION-20261217-01`, `QA-OPENPRIDE-ANDROID-20261217-01` | `web` / `homepage` / `chrome-extension` / `android` | `verified_fixed` (retained) | Dev runtime remains at `ae811ad0` (post-`#482`); Android CI `51513826519` passed on `aa3e1013`; Chrome Extension `v1.15.62` passes all `14/14` OpenPride unit tests including `fromSharedText` fixes from `#208`. |
| `QA-OPENPRIDE-CHROME-EXTENSION-20261219-01` | `chrome-extension` | `still_open` | Re-tested in `v1.15.62` on `master-execute`: both plain-text-with-email and missing-scheme plain-text inputs still return `{"ok":false,"reason":"errSingle"}` in `fromPaste` & `fromSharedText`. |
| `QA-OPENPRIDE-WEB-20261219-01..08`, `QA-OPENPRIDE-HOMEPAGE-20261219-01`, `QA-OPENPRIDE-ANDROID-20261219-01` | `web` / `homepage` / `android` | `unchanged_head` | No runtime code commits have merged since `ae811ad0` (`2026-12-18T11:44:44Z`) or `openpride-android` `aa3e1013`; open PR `#515` (`2026-12-19`) has not yet been merged into `develop`. Not duplicated below. |

#### New Functional Defects (2026-12-24 — Strictly Non-Cosmetic, Deduplicated)

### QA-OPENPRIDE-WEB-20261224-01
- **ID:** `QA-OPENPRIDE-WEB-20261224-01`
- **Timestamp:** `2026-12-24T05:12:25Z`
- **Priority:** `P1`
- **Status:** fixed (2026-12-27)
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/me/plans/:id` — `apps/web/src/pages/me/PlanDetail.tsx:256` & `apps/api/src/routes/plans.ts:217-240` (`DELETE /api/v1/plans/:id/invites/:inviteId`)
- **Scenario:** A Private Plan owner creates an invite link, shares it with a friend who joins, and then clicks `Revoke` on the invite link (either to stop additional strangers from joining or immediately after pasting the link into the wrong chat).
- **Expected vs Actual:**
  - **Expected:** (1) Revoking an invite link either stops *future* joins only or requires an explicit destructive confirmation dialog clearly warning that already-joined participants (`uses` count) and all their votes/decisions will be permanently evicted; (2) An owner revoking a link immediately after creation succeeds without being rate-limited.
  - **Actual:** (1) Clicking `Revoke` immediately fires `DELETE /api/v1/plans/:id/invites/:inviteId` with **zero confirmation modal** (`PlanDetail.tsx:256`), silently executing `DELETE FROM plan_members WHERE plan_id = $1 AND invite_id = $2` (`plans.ts:232`) and wiping all votes, decision answers, requirements, and alert subscriptions for everyone who joined via that link (`200 {"ok":true,"removed":1}`). Already-joined `Demo Member` was immediately evicted and received `"We couldn't find what you're looking for."` on `/me/plans/c84437d0-...`. (2) On the first immediate revoke attempt right after invite creation in Pass 2D, `DELETE /api/v1/plans/c84437d0-e31f-4d15-ad88-ba239f72991a/invites/613f601c-3311-4af0-9108-ab8e24db47eb` returned **`HTTP 429 Too Many Requests`**, leaving the link live so uninvited `App Review` could still preview the plan title and date (`leaksTitle: true`).
- **Steps to Reproduce:**
  1. Sign in as `Demo Creator`, create a Private Plan on `/me/plans`, and click `Create link` under `Invite links`.
  2. Open the `/plan-invites/<token>` URL as `Demo Member` and click `Join plan` (`200`).
  3. As `Demo Creator`, immediately click `Revoke` on that invite link (observe `429` if within rate window, leaving link open; retry after cooldown).
  4. Observe zero confirmation dialog on `Revoke`, response `200 {"ok":true,"removed":1}`, and reload `/me/plans/:id` as `Demo Member` → `"We couldn't find what you're looking for."`.
- **Evidence:** Live Pass 2D & 2E network trace (`429 DELETE /api/v1/plans/c84437d0-.../invites/613f601c-...`, then `200 {"ok":true,"removed":1}`), `MEMBER_PLAN_VIEW` error state after revoke, and source inspection of `apps/web/src/pages/me/PlanDetail.tsx:256` & `apps/api/src/routes/plans.ts:217-240`.
- **Impact:** High-severity privacy & data-loss broken promise: owners cannot safely close an invite link once their crew has joined without nuking their entire group's membership and decision votes, and emergency revocations immediately after link creation can be blocked by `429`.
- **Proposed Fix:** Separate "Disable link for future joins" (default safe action, keeps existing `plan_members`) from "Revoke link and remove N joined members" (guarded by a `<Dialog>` displaying the exact affected member count), and exempt owner emergency invite revocation (`DELETE /plans/:id/invites/:inviteId`) from tight burst rate limits.

### QA-OPENPRIDE-WEB-20261224-02
- **ID:** `QA-OPENPRIDE-WEB-20261224-02`
- **Timestamp:** `2026-12-24T05:09:05Z`
- **Priority:** `P2`
- **Status:** fixed (2026-12-27)
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/events/:slug` — `apps/web/src/pages/EventDetail.tsx:76-94,290` (`VolunteerRoles`)
- **Scenario:** A signed-in member visits a cancelled event that has volunteer roles and clicks `"I want to help"`.
- **Expected vs Actual:**
  - **Expected:** Just like `"Register"` (which is hidden when `e.status === 'cancelled'`), volunteer role sign-up buttons are hidden or disabled with a clear `"Volunteer sign-ups closed (event cancelled)"` state.
  - **Actual:** `"I want to help"` renders as an active, enabled primary button (`disabled: false`) on the cancelled event. Clicking it sends `POST /api/v1/volunteer-roles/:roleId/signup` and fails with `HTTP 409 {"error":"closed"}`.
- **Steps to Reproduce:**
  1. Publish an event with a volunteer role (`QA Door Greeter`) as `Demo Organizer`, then cancel the event (`Cancel event` → `status: "cancelled"`).
  2. Visit `/events/qa-20261224-lisboa-queer-boardgames-b65450` as `Demo Creator` or `App Review`.
  3. Observe `"Register"` is removed, but `"I want to help"` remains enabled; click `"I want to help"` and observe `409 {"error":"closed"}`.
- **Evidence:** Live Pass 1D (`REV_AFTER_CANCEL.buttons` includes `{text:"I want to help", disabled:false}`), Pass 2B (`CANCELLED_VOLUNTEER_TEST: {"status":409,"url":".../api/v1/volunteer-roles/789c7a87-.../signup","body":{"error":"closed"}}`), and `apps/web/src/pages/EventDetail.tsx:76,290` (`VolunteerRoles` never receives `cancelled={e.status === 'cancelled'}`).
- **Impact:** Misleads community volunteers into trying to sign up for cancelled events and triggers avoidable `409` API errors.
- **Proposed Fix:** Pass `cancelled={e.status === 'cancelled'}` to `<VolunteerRoles>` in `EventDetail.tsx:290` and suppress/disable signup buttons with a concise cancelled-state notice when `cancelled` is true.

### QA-OPENPRIDE-WEB-20261224-03
- **ID:** `QA-OPENPRIDE-WEB-20261224-03`
- **Timestamp:** `2026-12-24T05:12:30Z`
- **Priority:** `P2`
- **Status:** fixed (2026-12-27)
- **Platform:** `web`
- **Location:** `https://dev.openpride.run/me/plans/:id` — `apps/api/src/routes/plans.ts:289-297` & `apps/web/src/pages/me/PlanDetail.tsx:342,400`
- **Scenario:** A member who created a Private Plan (for a cancelled outing, mistaken duplicate, or sensitive event they want wiped from their account) tries to delete, archive, or leave the plan.
- **Expected vs Actual:**
  - **Expected:** Plan owners have a confirmed `"Delete plan"` (or archive) action to clean up plans they created and remove sensitive planning metadata from their account.
  - **Actual:** `PlanDetail` exposes only `["Suggest","Save for offline use","Start a decision","Create link"]` for owners; `Leave plan` is restricted to `role === 'member'`; `POST /api/v1/plans/:id/leave` returns `409 {"error":"owner_cannot_leave"}` (`plans.ts:293`); and no `DELETE /api/v1/plans/:id` route exists in `plans.ts`. Created plans are permanently undeletable unless the user deletes their entire OpenPride account.
- **Steps to Reproduce:**
  1. Sign in as `Demo Creator`, create a Private Plan on `/me/plans`.
  2. Open `/me/plans/:id` and inspect all controls on `/me/plans` and `/me/plans/:id`.
  3. Observe zero delete, archive, or leave controls for the plan owner.
- **Evidence:** Live Pass 2E (`CREATOR_PLAN_CONTROLS`), `apps/api/src/routes/plans.ts` (zero `DELETE /api/v1/plans/:id` handler; `L293` returns `409 owner_cannot_leave`), and `apps/web/src/pages/me/PlanDetail.tsx:342,400`.
- **Impact:** Violates user agency and anti-outing data minimization — LGBTQ+ users cannot delete a sensitive private plan once created, leaving permanent clutter and residual titles/dates in `/me/plans`.
- **Proposed Fix:** Add `DELETE /api/v1/plans/:id` (owner-only, cascading items/invites/votes/decisions with audit log) and a confirmed `"Delete plan"` button inside `PlanDetail` for `d.role === 'owner'`.

### QA-OPENPRIDE-WEB-20261224-04
- **ID:** `QA-OPENPRIDE-WEB-20261224-04`
- **Timestamp:** `2026-12-24T05:08:15Z`
- **Priority:** `P2`
- **Status:** fixed (2026-12-27)
- **Platform:** `web`
- **Location:** `PUT https://dev.openpride.run/api/v1/organize/events/:id` — `apps/api/src/routes/organize.ts:405-424`
- **Scenario:** After attendees register for an event specifically advertised with `Step-free access`, `Accessible toilet`, `Alcohol-free`, or `Quiet space` (or a specific venue), the organizer edits the event to remove that accessibility/safety guarantee without changing the start timestamp.
- **Expected vs Actual:**
  - **Expected:** Removing a previously confirmed accessibility/safety guarantee or changing the venue triggers an attendee notification (`notifyAttendees`) — just as date shifts (`event.rescheduled`) and cancellations (`event.cancelled`) do — so affected attendees do not arrive at an inaccessible or unsafe venue.
  - **Actual:** `organize.ts:412` only reads `starts_at, status, capacity` before updating, and `organize.ts:418-422` only calls `notifyAttendees` when `starts_at` changes (`moved`). Unchecking `Step-free access` or changing the venue silently saves (`200 {"ok":true,"rescheduled":false}`) with **zero notifications** sent to registered attendees or volunteers, and the public event page silently downgrades the badge to `"Not confirmed"`.
- **Steps to Reproduce:**
  1. Publish an event with `Step-free access` and `Alcohol-free` checked; have an attendee register.
  2. As `Demo Organizer`, open `/organize/events/:id`, uncheck `Step-free access` (keeping `Start` unchanged), and click `Save changes`.
  3. Observe `200 {"ok":true,"rescheduled":false}` and zero attendee notifications generated in `organize.ts:405-424`.
- **Evidence:** Live Pass 1D edit (`PUT /api/v1/organize/events/cf320b24-...` → `200`, public page silently reverted to `"Not confirmed: Step-free entry..."`) confirmed directly in `apps/api/src/routes/organize.ts:412-424`.
- **Impact:** Disabled, chronically ill, and sober attendees who rely on OpenPride's accessibility guarantees can arrive at an inaccessible or unsafe venue with zero warning if the organizer updates facts without also sending a manual announcement.
- **Proposed Fix:** Compare pre-update vs post-update venue and accessibility/safety booleans (`step_free`, `accessible_toilet`, `quiet_space`, `alcohol_free`, `sign_language`, `captions`, `venue_name`, `private_address`) on published events in `organize.ts:412-424` and trigger `notifyAttendees(id, 'event.practical_changed', ...)` (with an organizer confirmation prompt in `EventEditor`) whenever a previously confirmed guarantee is removed or venue changes.

### QA-OPENPRIDE-CHROME-EXTENSION-20261224-01
- **ID:** `QA-OPENPRIDE-CHROME-EXTENSION-20261224-01`
- **Timestamp:** `2026-12-24T05:13:55Z`
- **Priority:** `P2`
- **Status:** `fixed` (2026-12-27): open-group-ai-chrome-extension#419
- **Platform:** `chrome-extension`
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.15.62`): `src/apps/openpride/url.js` (`fromPaste`, `fromSharedText`)
- **Scenario:** A user copies a single public event link wrapped in WhatsApp/Telegram/Slack bold formatting (`*https://example.org/events/lisboa-pride*`) or Markdown link syntax (`[Lisboa Pride](https://example.org/events/lisboa-pride)`) from a community chat and pastes it into the OpenPride extension panel.
- **Expected vs Actual:**
  - **Expected:** Both `fromPaste` and `fromSharedText` extract the single valid public HTTPS URL (`https://example.org/events/lisboa-pride`) cleanly, just as they already handle `Details (https://example.org/events/lisboa-pride)`.
  - **Actual:** Both inputs are rejected with `{"ok":false,"reason":"errSingle"}` (the misleading `"Paste one link at a time"` error), even though each contains exactly one public HTTPS URL.
- **Steps to Reproduce:**
  1. In `open-group-ai-chrome-extension` `v1.15.62`, call `fromPaste("*https://example.org/events/lisboa-pride*")` or `fromSharedText("[Lisboa Pride](https://example.org/events/lisboa-pride)")`.
  2. Observe `{"ok":false,"reason":"errSingle"}` for both cases.
- **Evidence:** Executed directly on `master-execute` against `open-group-ai-chrome-extension` `v1.15.62` (`2026-12-24T05:13:55Z`); unit test suite (`test/openpride.test.js`, `14/14`) currently lacks WhatsApp/Markdown formatting vectors. (Distinct from `QA-OPENPRIDE-CHROME-EXTENSION-20261219-01`, which covered URL-less plain text with email/missing scheme.)
- **Impact:** Breaks the exact chat-to-OpenPride capture loop for grassroots queer events shared via WhatsApp Communities, Telegram, Discord, and Slack.
- **Proposed Fix:** Strip surrounding chat/Markdown delimiters (`*`, `_`, `~`, `` ` ``, `[...]()` wrappers) around detected `https://` tokens in `src/apps/openpride/url.js` before URL validation and add regression tests to `test/openpride.test.js`.

### QA-OPENPRIDE-IOS-20261224-01
- **ID:** `QA-OPENPRIDE-IOS-20261224-01`
- **Timestamp:** `2026-12-24T05:00:15Z`
- **Priority:** `P2`
- **Status:** `open`
- **Platform:** `ios`
- **Location:** `open-group-ai/openpride-ios@develop` (`f58ad1ea`) — `.github/workflows/` (missing)
- **Scenario:** Automated verification or release-readiness checks attempt to inspect or trigger native iOS build/unit tests on dedicated CI runners for `open-group-ai/openpride-ios@develop`.
- **Expected vs Actual:**
  - **Expected:** Like `open-group-ai/openpride-android` (which runs `ci.yml` on self-hosted `prod-n-r` runners and passed run `51513826519` on `2026-12-24`), `openpride-ios` has an active CI workflow with `workflow_dispatch` on dedicated macOS runners.
  - **Actual:** `GET /repos/open-group-ai/openpride-ios/actions/workflows` returns `[]` and `.github` does not exist (`404`), leaving iOS PRs and `develop` without automated runner verification.
- **Steps to Reproduce:**
  1. Run `gh api repos/open-group-ai/openpride-ios/actions/workflows`.
  2. Observe `{"total_count": 0, "workflows": []}`.
- **Evidence:** Verified via GitHub API on `2026-12-24T04:59:00Z` (`workflows: []`, `contents/.github` exit `1`).
- **Impact:** Regressions in `openpride-ios` (such as UI accessibility, auth, or API schema drift) cannot be caught automatically on PRs or validated remotely on dedicated build runners.
- **Proposed Fix:** Add `.github/workflows/ci.yml` to `open-group-ai/openpride-ios` pinned to dedicated macOS CI runners with `push`, `pull_request`, and `workflow_dispatch` triggers running `xcodegen` + `OpenPrideTests`.

---

### 3. Core Product Opportunities (Ranked)

> Strictly capabilities that remain unmet **even if every functional defect above were fixed**. Excludes cosmetic changes, engagement tricks, and generic "add AI" pitches. Ranked by frequency, user stakes, and defensible differentiation against Luma / Partiful / WhatsApp workarounds.

#### Rank 1 — Structured Accessibility & Venue Change Diff with One-Tap Attendee Re-Confirmation ("Material-Change Guardrail")
- **Person:** Grassroots LGBTQ+ organizer managing a recurring community gathering (sober board games, trans support circle, queer book club) AND the disabled, neurodivergent, or sober attendee who chose that event specifically because of its confirmed accessibility or alcohol-free guarantees.
- **Triggering Event:** 24–72 hours before a published event, a real-world venue constraint breaks (elevator out of service, quiet room double-booked, backup venue serves alcohol, entrance moves around the corner).
- **Successful Starting Point:** **[Observed]** OpenPride already has rich structured accessibility checkboxes (`EventEditor`), a pre-publish checklist (`PublicationReview`), a `Before you go` facts block, and an organizer `Send announcement` composer.
- **Remaining Burden (Post-Bug):** **[Observed]** Even if basic change notifications existed, OpenPride treats accessibility/venue edits as a binary toggle (`Step-free access` silently flips to generic `"Not confirmed"`), leaving organizers to manually draft free-text apologies and leaving attendees without a clear "what changed since I registered?" diff or a frictionless way to release a capped spot (`18` capacity) to the waitlist if the new conditions no longer work for them.
- **Frequency / Stakes:** **[Hypothesis]** High stakes on every venue hiccup (10–20% of grassroots recurring events in older European cities like Lisboa/Porto); a single uncommunicated broken elevator or surprise bar relocation causes physical exclusion, unsafe relapse triggers, and permanent loss of trust in the platform.
- **Best Workaround Today:** **[Published Claim]** Organizer posts a frantic Instagram Story or WhatsApp blast hoping attendees see it before leaving home; attendees who can no longer go rarely free their spot cleanly.
- **Evidence:** **[Observed]** Pass 1D (`QA-20261224-Lisboa-Queer-BoardGames`): unchecking `Step-free access` reverted the public card to indistinguishable `"Not confirmed"` alongside unchecked fields, with no structured diff between "never confirmed" vs "previously confirmed, now unavailable" and no waitlist-release flow.
- **New Capability:** When an organizer edits a published event's venue, accessibility, alcohol-free, age, or price fields, show a **Material-Change Diff Preview** ("You removed *Step-free access* — 6 registered guests may rely on this") with an explicit reason tag (e.g., *temporary elevator repair*) and a **one-tap Attendee Re-Confirm / Free My Spot** card pushed to registered guests so waitlist spots auto-rebalance cleanly.
- **First Useful Result:** Within 30 seconds of a venue glitch, the organizer sends a structured, unambiguous change card without writing a paragraph, and affected attendees know *before leaving home* whether they can still attend — freeing capped seats for waitlisted peers automatically.
- **Hidden Clue:** **[Observed]** In Pass 1D, `EventEditor` already tracks `rescheduled_from` for start-time shifts and `attendance-options` bumps per-option `revision` (`organize.ts:427`) — the architecture already anticipates revision diffs, just not for accessibility/safety facts or attendee re-confirmation.
- **Possible False Alarm / Counterexample:** An organizer accidentally unchecks `Step-free access` while scrolling on mobile and immediately re-checks it, OR makes a minor wording edit to a venue name ("Casa Arroios" → "Casa Arroios — 2nd Door"). Auto-alerting or auto-cancelling RSVPs on every save would trigger false panic and drop-offs.
- **Safe Recovery:** Never auto-cancel an RSVP; present a reviewable Material-Change confirmation drawer before dispatching notices with a 15-second undo window and explicit `"Minor wording fix — don't alert"` option; preserve reversible edit history.
- **Next Natural Occasion:** Every recurring event series where venues shift seasonally or rotate across community spaces — attendees trust OpenPride's `Before you go` facts enough to check OpenPride *first* rather than DMing hosts.
- **Concrete Referral Benefit:** Disabled and sober community members recommend OpenPride specifically because "it actually tells you if step-free access breaks before you take the metro there."
- **Strongest Alternative, Gap, Target to Beat & Competitive Threat:**
  - *Strongest Alternative:* Luma email blasts / WhatsApp Community announcements.
  - *Gap:* Neither tracks structured accessibility regressions or distinguishes "never confirmed" from "revoked after RSVP," nor ties changes to one-tap waitlist release.
  - *Measurable Target to Beat:* `>= 90%` of material accessibility/venue edits acknowledged by organizers with structured reason tags and `< 2 min` median time from organizer edit to attendee waitlist-spot release on capped events.
  - *Predicted Competitive Threat [Forecast]:* Luma or Partiful adding structured accessibility tags to event templates.
- **Competing Explanation:** Grassroots organizers may under-report broken accessibility out of fear of hurting turnout, preferring informal DMs over explicit platform flags.
- **Validation Experiment:** Instrument `PUT /api/v1/organize/events/:id` on Lisboa/Porto pilot orgs with an opt-in Material-Change confirmation drawer for 4 weeks; measure how often organizers confirm vs bypass structured alerts and how many affected attendees use `"Free my spot"`.
- **Outcome Measure:** Share of material venue/accessibility edits producing verified attendee acknowledgments (`>= 60%`) and zero post-event "inaccessible surprise" correction reports.
- **Reason to Reject:** Reject if `> 75%` of pilot organizers dismiss the structured diff as friction and revert to unverified free-text announcements, or if accessibility edits occur in `< 1%` of published events.

#### Rank 2 — Non-Destructive Plan Link Rotation & Parallel Sub-Track Branching ("Lock Roster / Split Without Outing")
- **Person:** Queer friend-group or Pride-weekend trip coordinator managing a 5–12 person private plan in Lisboa or Porto where invite links get forwarded across group chats and friends have different energy levels, budgets, or accessibility/sobriety needs.
- **Triggering Event:** Half the group has already joined the private plan when either (a) the host wants to stop further forwarding of the invite link without kicking anyone out, or (b) two friends want a quiet, alcohol-free dinner while four others want a late-night club — without creating a whole separate disconnected chat.
- **Successful Starting Point:** **[Observed]** OpenPride Private Plans already nail privacy fundamentals: zero-PII invite previews, `"Participant 1 — attendance hidden"` defaults, anonymous `Decide together` voting, offline day caching, and `.ics` export.
- **Remaining Burden (Post-Bug):** **[Observed]** Even after fixing the missing confirmation dialog on `Revoke`, plans remain strictly single-track linear lists with binary invite revocation (`link revoked == members evicted`). Groups with mixed sobriety/budget/accessibility needs either split back into parallel WhatsApp chats (breaking OpenPride's continuity) or keep a leaky invite link open forever out of fear of removing friends.
- **Frequency / Stakes:** **[Hypothesis]** Occurs in almost every multi-person Pride weekend or group outing (`> 50%` of plans with `>= 4` members); stakes are both **anti-outing safety** (stopping leaked links cleanly) and **social inclusion** (not sidelining sober, lower-budget, or low-energy friends).
- **Best Workaround Today:** **[Published Claim]** Spawning messy sub-chats in WhatsApp/Signal ("Dinner crew", "Club crew") where meetup handoff times and `.ics` schedules immediately go out of sync.
- **Evidence:** **[Observed]** Pass 2D–2E (`PlanDetail.tsx:230-269`, `plans.ts:222-240`): `Invites` has only `Create link` and destructive `Revoke` (`removed: 1`), while `Suggestions` is a single vote-sorted list with no parallel-track grouping or shared anchor stop.
- **New Capability:** (1) **"Lock link / Rotate invite"** control that freezes new joins immediately while preserving 100% of current members and votes (distinct from targeted member removal); (2) **"Parallel stop branch"** (e.g., *20:00 Option A: Quiet Dinner* / *20:00 Option B: Club Pre-Drinks* → *22:30 Rejoin Anchor*) with per-member private opt-in so each person's `.ics` export contains only *their* chosen track plus shared rejoin stops.
- **First Useful Result:** A 6-person crew freezes a leaked invite link in 1 tap without losing a single friend or vote, and every member exports a personalized `.ics` calendar that keeps sober and nightlife tracks synced around the shared meetup anchor.
- **Hidden Clue:** **[Observed]** `PlanDetail` already stores per-member `show_attendance` privacy flags and per-plan `calendar.ics` generation (`plans.ts:124`) — generating a per-viewer filtered `.ics` from parallel branches fits directly onto existing privacy primitives.
- **Possible False Alarm / Counterexample:** Automatically partitioning members into "accessible" or "sober" sub-tracks based on their private profile/filters would silently **out** a member's hidden disability, neurodivergence, or recovery status to the rest of the group.
- **Safe Recovery:** Never auto-assign or infer branches from private needs; branches use neutral user-authored labels (`Option A / Option B`), attendance visibility stays hidden by default, and locking/rotating a link is immediately reversible by issuing a fresh link without touching existing membership.
- **Next Natural Occasion:** Every Pride weekend, festival, or multi-stop Friday night — the host reuses OpenPride for the next group outing because nobody felt pressured or stranded in a splinter chat.
- **Concrete Referral Benefit:** Every friend invited to a multi-track plan experiences OpenPride's zero-PII join flow and personalized `.ics` export firsthand, converting passive invitees into future plan hosts.
- **Strongest Alternative, Gap, Target to Beat & Competitive Threat:**
  - *Strongest Alternative:* Partiful + WhatsApp sub-groups.
  - *Gap:* Partiful assumes one uniform event/itinerary per link and exposes guest phone/identity metadata; WhatsApp sub-groups lose shared schedule/change-alert sync.
  - *Measurable Target to Beat:* `>= 40%` of plans with `>= 4` members using either Link Lock/Rotation or a Parallel Branch, with `>= 25%` higher invited-guest retention to a 2nd plan within 30 days.
  - *Predicted Competitive Threat [Forecast]:* WhatsApp Communities adding nested poll-driven sub-events with username privacy.
- **Competing Explanation:** Most OpenPride plans may stay 1–2 people (personal bookmarks) rather than multi-person groups, making branching overkill until group-plan adoption rises.
- **Validation Experiment:** Ship Link Lock vs Burn first (low complexity) alongside a lightweight "Mark as alternative to another stop" toggle on plan items for 30 days; measure adoption rate on plans with `>= 3` members.
- **Outcome Measure:** Fraction of multi-member plans (`>= 3` members) creating `>= 1` parallel stop or using Link Lock without member-eviction support tickets.
- **Reason to Reject:** Reject parallel branching if `< 10%` of multi-member plans add competing same-timeslot stops over 60 days.

#### Rank 3 — Zero-Exposure "Coming-Solo Newcomer Bridge" for Events & Sparse-City Hubs
- **Person:** Solo queer traveler or newly relocated resident opening OpenPride in Lisboa, Porto, or an emerging city (e.g., Faro) who wants to attend their first local meetup or community gathering without publicly broadcasting their identity in a group feed.
- **Triggering Event:** A solo user finds an appealing event on `/discover` or `/cities/lisboa` (or hits an empty filter like `porto + Volunteering`), hesitates at the door because they don't know anyone, and doesn't want to post `"Hi I'm new and going alone!"` with their name in `/groups/fx-lisboa-community`.
- **Successful Starting Point:** **[Observed]** OpenPride already protects personal identity in `/me/passport` (`"Only this entry was shared. The identity of the person who shared it is not shown"`), keeps search filters private on `/discover`, and supports organizer-managed events + volunteer roles (`Door greeter`).
- **Remaining Burden (Post-Bug):** **[Observed]** Today, bridging the solo-arrival anxiety gap requires either posting publicly into a Community group (`/groups/fx-lisboa-community`) or arriving cold at a venue with zero arrival ritual. Neither organizers nor solo attendees can coordinate a low-pressure welcome without compromising anonymity.
- **Frequency / Stakes:** **[Hypothesis]** Highest-leverage conversion moment for OpenPride growth: solo newcomers and travelers are the exact cohort *without* an existing local WhatsApp circle, yet social anxiety + safety fear causes massive silent drop-off between "Saved" and actually showing up.
- **Best Workaround Today:** **[Published Claim]** Lurking on Lex or Reddit (`r/lisboa`, `r/lgbt`) asking "is it weird to go alone?" — slow, public, and exposes post history to strangers/trolls.
- **Evidence:** **[Observed]** Pass 3A–3E: `/community` posts are visible to all group members; `/me/passport` is strictly private self-journaling; `EventEditor` has volunteer roles (`QA Door Greeter`) but zero structured "First-timer arrival cue" or anonymous solo-count signal.
- **New Capability:** Organizer-opt-in **"First-timer arrival cue"** field on events (e.g., *"Volunteer greeter meets solo arrivals 15 min early by the courtyard bench; no forced icebreakers"*) paired with an anonymous **"I'm coming solo (aggregate count only)"** toggle on RSVP — showing the organizer and page visitors only `"4 solo first-timers coming"` (never exposing *who*) and linking seamlessly to the event's `Door greeter` volunteer role.
- **First Useful Result:** A hesitant solo newcomer sees *"Host welcomes first-timers 15 min early · 3 other solo attendees coming"* and converts from passive bookmark to actual attendance — without ever revealing their identity online.
- **Hidden Clue:** **[Observed]** OpenPride already ships first-class `Volunteer roles` on events (`organize.ts:610`, `EventDetail.tsx:76`) and strict privacy-preserving aggregates (`Going: 0/18`, `Participant 1`) — connecting volunteer greeters to anonymous solo-attendee counts compounds an existing unique asset.
- **Possible False Alarm / Counterexample:** Auto-grouping "coming solo" attendees into a shared chat or showing a badge on their profile ("Solo newcomer!") creates a predator/harassment targeting vector for vulnerable or closeted attendees.
- **Safe Recovery:** Strict **aggregate count only** (suppress count display below `k >= 2` or show `"First-timers welcome"` until threshold is met); zero attendee-to-attendee identity exposure; one-tap opt-out removes the user from the count immediately with zero trace.
- **Next Natural Occasion:** After one safe, low-friction solo arrival, the attendee logs the milestone in their Pride Passport and invites a new friend to a Private Plan for the next event.
- **Concrete Referral Benefit:** Organizers adopt OpenPride over Eventbrite/Partiful because it measurably boosts first-timer turnout without adding DM-answering labor, and solo attendees recommend OpenPride to queer travelers arriving in the city.
- **Strongest Alternative, Gap, Target to Beat & Competitive Threat:**
  - *Strongest Alternative:* Lex public posts / Meetup "New in Town" groups.
  - *Gap:* Both expose personal profiles publicly to signal "I'm going alone," deterring closeted, trans, or safety-conscious solo attendees.
  - *Measurable Target to Beat:* `+20%` Save-to-Register conversion rate on events featuring a verified First-Timer Arrival Cue vs matched control events without one.
  - *Predicted Competitive Threat [Forecast]:* Lex or HER adding structured "solo-friendly" event tags with verified host check-ins.
- **Competing Explanation:** Solo attendees may prefer bringing a trusted 1-to-1 buddy rather than relying on an organizer greeter, meaning anonymous aggregate counts alone might not move attendance.
- **Validation Experiment:** Add an optional 1-line "First-timer arrival cue" field to 10 Lisboa/Porto pilot events and an anonymous "Coming solo" RSVP checkbox for 4 weeks; compare Save→Register conversion and organizer feedback against control events.
- **Outcome Measure:** Save-to-Register lift (`>= +15%`), `>= 25%` of solo-cue RSVPs toggling the anonymous count, and zero safety/privacy incident reports.
- **Reason to Reject:** Reject if organizers fill the field on `< 15%` of pilot events or if Save→Register conversion shows `< +5%` lift over 4 weeks.
