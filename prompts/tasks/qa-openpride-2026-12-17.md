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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
- **Status:** open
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
