# QA Report: openpride.run (2026-12-13)

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T13:13:17Z
DONE: The web fixes for metadata, MCP, cancellations and mobile navigation are deployed.
NEXT: Track store delivery under OP-EVO-2026-12-16-02. Fortune Comet created the OpenPride record and Publisher accepted bundle 5 into an edit. Verify distribution before closing this report.
BLOCKER: Apple reached Waiting for Review with build 202612160001. Chrome submission remains outstanding. Play denied validation and commit with HTTP 403. No internal release confirmed.
REF: https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/447 https://dev.openpride.run https://github.com/open-group-ai/openpride/pull/210 https://github.com/open-group-ai/openpride/pull/221 https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md https://github.com/open-group-ai/openpride/pull/236 https://github.com/open-group-ai/openpride/pull/234 https://github.com/open-group-ai/openpride/actions/runs/49088210802 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/actions/runs/49747241959 https://github.com/open-group-ai/openpride/pull/410 https://github.com/open-group-ai/openpride/pull/411 https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/120

## Delivery evidence · 13 December 2026

The original observations below are preserved at their original revision. [PR #210](https://github.com/open-group-ai/openpride/pull/210) contains the original handoff. The [release record](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md) distinguishes production receipts from source checks and external gates. No new walkthrough, browser audit or device acceptance is claimed.

| Finding | Change and evidence |
|---|---|
| QA-OPENPRIDE-WEB-20261213-01 | [Capture checks](https://github.com/open-group-ai/openpride/pull/213) guard draft and model intake and recheck redirects and resolved addresses. [Source checks](https://github.com/open-group-ai/openpride/pull/216) reject stale confirmations. |
| QA-OPENPRIDE-WEB-20261213-02 | [Localized categories](https://github.com/open-group-ai/openpride/pull/214) and fallback labels. |
| QA-OPENPRIDE-WEB-20261213-03 | [Token lifecycle](https://github.com/open-group-ai/openpride/pull/213) synchronizes the read-only contract, errors and per-grant consent. |
| QA-OPENPRIDE-WEB-20261213-04 | [Agent access](https://github.com/open-group-ai/openpride/pull/213) clarifies revoke scope and endpoint copying. Keep narrow-screen acceptance open. |
| QA-OPENPRIDE-WEB-20261213-05 | [Dialog handling](https://github.com/open-group-ai/openpride/pull/214) covers Escape and restoring focus. Keyboard acceptance remains open. |
| QA-OPENPRIDE-WEB-20261213-06 | [Select styling](https://github.com/open-group-ai/openpride/pull/214) leaves the indicator to the system. Browser and webview acceptance remains open. |
| QA-OPENPRIDE-WEB-20261213-07 | [Event actions](https://github.com/open-group-ai/openpride/pull/214) remove new cancelled commitments, return 410 for a fresh calendar download, preserve subscription updates and handle missing atmosphere. |
| QA-OPENPRIDE-WEB-20261213-08 | [Layout and route changes](https://github.com/open-group-ai/openpride/pull/214) cover invite wrapping, theme controls and deduplicated navigation. Sticky overlap and theme/language placement still need visual acceptance. |
| QA-OPENPRIDE-HOMEPAGE-20261213-01 | [Route metadata](https://github.com/open-group-ai/openpride/pull/214) uses localized first HTML and client metadata. |
| QA-OPENPRIDE-CHROME-EXTENSION-20261213-01 | [Shared module](https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/29) uses user-initiated active-tab capture and six locale variants. Thirteen targeted checks and CI passed. [Pasted text and disclosure updates](https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/36) passed nine focused checks. OP-CHR-001 requires shared publication and disclosures. No individual listing. |
| QA-OPENPRIDE-ANDROID-20261213-01 | [Wrapping status labels](https://github.com/open-group-ai/openpride-android/pull/11) reached [main](https://github.com/open-group-ai/openpride-android/pull/15). Unit CI passed. Large-font and TalkBack evidence remain open. |
| QA-OPENPRIDE-IOS-20261213-01 | [Adaptive empty and retry layouts](https://github.com/open-group-ai/openpride-ios/pull/14) reached [main](https://github.com/open-group-ai/openpride-ios/pull/20). Swift typechecks passed. Accessibility text size and physical evidence remain open. |

[Production #215](https://github.com/open-group-ai/openpride/pull/215) also includes the human agent entry and Porto constraint fixes. [Production #217](https://github.com/open-group-ai/openpride/pull/217) binds private plan actions to the reviewed revision. [Production #221](https://github.com/open-group-ai/openpride/pull/221) adds revocable alert recovery, local dates, Lisbon Metro coverage and private usage counters.

### Open release dependencies

- The [7 December review owner](2026-12-07-openpride-app-review-and-private-group-planning.md) retains the single Apple response. On 13 December at 02:50 UTC [App Store Connect](https://appstoreconnect.apple.com/apps/6843588720/appstore/reviewsubmissions/details/9bd085e2-b658-4928-9337-a9b94ac1e2a9) still showed the unresolved rejection, 1.0.0 manual release, build 202612060001, invited tester, 235 characters in Notes and no attachment. The paired iPhone and iPad were unavailable on Mac48 and Mac128 had no physical device. The authorized browser was in use. Reconcile the latest Apple message and capture the selected build on physical hardware before updating Notes or sending one reply. No resubmission.
- The shared Play publisher authenticated but reviews, subscriptions and products each returned package not found for `run.openpride.app`. Recheck the Console app and first artifact, signing fingerprint, Data Safety and distribution gates. Do not use the upload certificate for App Links. The [upload key inventory](https://github.com/open-group-ai/prompts/pull/32) has a vault reference only.
- The development fleet owner must reconcile the authorized non-adult route before deployment or demo provisioning. Eight seeded account definitions do not satisfy the licensed, functional population requirement. Production aggregate checks found no demo or AI accounts and no synthetic events, places, groups, organizations or resources.
- The [engineering release record](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md) records Lisbon counts, provider owners and prerequisites, commercial sandbox scope, restore points and exact digests. Support and essential discovery stay free. No paid products or live partner writes were enabled.

## Scope & Environments Tested
- **Web / API / Homepage:** `https://dev.openpride.run` (`open-group-ai/openpride` `develop` @ `7259dbf`; strictly dev — production untouched).
  - Live Antigravity built-in browser (143 steps across Pass 1 guest/theme/i18n/mobile + Pass 2 signed-in Demo Member/Pass 22 Agent Access/events/plans/capture/RBAC; host-verified `visited_origins: https://dev.openpride.run`, `blocked_origins: none`).
  - Direct API, MCP (`POST /mcp` public + `member:read` `opat_...` token lifecycle), discovery (`/llms.txt`, `/llms-full.txt`, `/AGENTS.md`, `/agents`, `/openapi.json`, `/.well-known/agent-card.json`, `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json`), and RBAC probes.
- **iOS:** `open-group-ai/openpride-ios` (`develop` @ `22ab129`, app binary unchanged since `d560f1d`), live tested on `mac128` `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) with `-OPEnvironment dev` (Light/Dark, Default & AX XL Dynamic Type, Home, Hybrid event, Cancelled event, Place Detail, Not Found), then cleanly shut down.
- **Android:** `open-group-ai/openpride-android` (`develop` @ `57c68d1`, code unchanged since `3ea9378`), verified via `./gradlew :app:testStagingDebugUnitTest --no-daemon` (BUILD SUCCESSFUL) + staging APK & Compose/Manifest/Links.kt audit. (`mac128` `os_android35` `/tmp/qa-android-emu.lock` was held by sibling Wave 2 agent `qa-opentravel-20261213` and subsequent agent during this 15m window.)
- **Chrome Extension:** Live isolated Playwright Chromium (`--user-data-dir=/tmp/qa-chrome-openpride-*`, cleaned up) on `master-execute` testing BOTH `openpride-chrome-extension` (`0.1.0` @ `8a0d8fd`, ID `plhjdhndioeijhegehbccppoohfodmpg`) across 6 locales (`en-US`, `es`, `es-ES`, `es-419`, `pt-PT`, `pt-BR`) AND shared `open-group-ai-chrome-extension` (`1.5.0` @ `3b0720d`, ID `ifjjbegoljhiachnkcejcepjajiimhlj`, 33/33 unit tests passing).

---

## Re-verification of Prior Open Findings (Preserving Existing IDs & History)

### Homepage & Web
- **QA-OPENPRIDE-LP-20261211-01 (Mobile footer overlap, 2026-12-11):** **Improved / Partially Resolved** — At `390x844`, copyright/privacy text now clears the fixed bottom nav by 40px (`copyrightBottom=732.07px` vs `navTop=772px`, `copyrightOverlapsNav: false`); only `<footer>` bottom padding extends behind the nav bar.
- **QA-OPENPRIDE-LP-20261211-02 (No homepage agent discovery link & `GET /agents` returns `text/markdown`, 2026-12-11):** **Still Reproducing (P1)** — Live DOM audit of `/` confirmed 0 links matching `Agents`, `/agents`, `/AGENTS.md`, or `/llms.txt` across header, main, and footer; `GET /agents` still returns `200 text/markdown; charset=utf-8`.
- **QA-20261209-OP-LP-003 (Mobile Hero H1 hyphenation & Concierge placeholder truncation, 2026-12-09):** **Still Reproducing (P2, Occurrences: 4)** — At `390x844`, H1 still breaks mid-word (`"Find your communi- / ty"`) and Concierge input placeholder still clips mid-word (`"...this Saturd"`).
- **QA-20261209-OP-LP-004 (Sibling Open Group links, 2026-12-09):** **Verified Fixed** — Footer now links cleanly to `https://openparty.run/` (`"OpenParty · parties and tickets"`) and `https://openmedia.run/` (`"OpenMedia · creators and brands"`).
- **QA-20261209-OP-LP-006 (Concierge Porto alcohol-free family-friendly query, 2026-12-09):** **Still Reproducing (P1, Occurrences: 4)** — Both live browser (`/concierge`) and `POST /api/v1/concierge` returned Lisboa `demo-pride-run-training` for Porto AND replied *"no alcohol-free or family-friendly details are listed"* directly contradicting the event's own `family_friendly: true, alcohol_free: true` badges.
- **QA-20261209-OP-WEB-008 (Demo sign-in & duplicate Language labels, 2026-12-09):** **Verified Fixed** — Demo Member sign-in works cleanly with clear test-environment banner and member-only role (`/admin` returns `403` / `"No access"`); `/me/privacy` has a single `Language` label.
- **Pass 21 Google Calendar feed (`87fa106`) & Pass 22 Member-Scope MCP (`495fbec`):** Core flows verified working (member RBAC `403` on `/api/v1/admin/*`; `/api/v1/me/agent-tokens` enforces consent, `opat_` prefix, 1-time display, `use_count`/`last_used_at` tracking, immediate `401` on revocation; `/mcp` exposes `openmedia.campaign_capability` & `plans.decision_summary` under valid member token). New gaps discovered are filed below (`QA-OPENPRIDE-WEB-20261213-03`, `-04`).

### iOS (`OpenPride.app` `1.0.0`, `22ab129`/`d560f1d`)
- **OP-IOS-001 / OP-IOS-017 / QA-20261209-OP-IOS-002..004:** Unchanged (only `AGENTS.md` changed since `d560f1d`).
- **QA-OPENPRIDE-IOS-20261211-01 (Missing Online/Hybrid badge on cards):** **Still Reproducing (P2)**.
- **QA-OPENPRIDE-IOS-20261211-03 (Calendar button enabled on cancelled event):** **Still Reproducing (P3)** — Verified live on `OpenPride QA iPhone 18 Pro` (`openpride://events/fx-cancelled-gathering`, `04c_cancelled.png`): `Attend` hidden, `Cancelled` pill visible, `Calendar` button still enabled.
- **QA-OPENPRIDE-IOS-20261211-04 (Raw `Languages: pt-PT, en` & slug address on Place Detail):** **Still Reproducing (P2)** — Verified live on `OpenPride QA iPhone 18 Pro` (`openpride://places/demo-arco-books`, `05b_place_arco_8s.png`): renders `"Demo address, principe-real"` and `"Languages: pt-PT, en"`.

### Android (`openpride-android` `57c68d1`/`3ea9378`)
- **OP-AND-B01..B05 / OP-AND-F02:** Still open (`https://dev.openpride.run/.well-known/assetlinks.json` still returns `404`).
- **QA-20261209-OP-AND-001..005 & QA-OPENPRIDE-AND-20261211-01..02:** Still reproducing in `develop` source (`Links.kt:24` still lacks `.onion`/`.localdomain`/`.home.arpa`; `AndroidManifest.xml:43` still hardcodes `android:host="openpride.run"`; `OpenPrideApp.kt:212-220` still omits paid price & online/hybrid chips). `./gradlew :app:testStagingDebugUnitTest` passes.

### Chrome Extension (`openpride-chrome-extension` `8a0d8fd` & `open-group-ai-chrome-extension` `3b0720d`)
- **QA-20261209-OP-EXT-001 (Regional locale fallback, P1, Occurrences: 4):** **Still Reproducing** — Verified live in isolated Chromium: `--lang=es` & `pt-PT` localize, while `es-ES`, `es-419`, `pt-BR` fall back to English (`"Save this event"`).
- **QA-20261209-OP-EXT-002 & QA-OPENPRIDE-EXT-20261211-01 (Link Policy v2 gap, P2):** **Still Reproducing** — Verified live in isolated Chromium: `https://service.onion/event` and `https://localhost.localdomain/event` pass with `goDisabled: false`, `ariaInvalid: null`, and `"Public HTTPS page on ..."`. (Zoom `us02web.zoom.us` properly refused.)
- **QA-20261209-OP-EXT-003 (Hardcoded prod BASE, P2) & QA-20261209-OP-EXT-004 (`parameter(s)` + `gapPx: 0`, P3):** **Still Reproducing** — Verified live in isolated Chromium (`removed: "We removed 3 tracking parameter(s)."`, `gapPx: 0`).

---

## New Actionable Findings (2026-12-13)

### QA-OPENPRIDE-WEB-20261213-01
- **ID:** QA-OPENPRIDE-WEB-20261213-01
- **Timestamp:** 2026-12-13T01:53:35Z
- **Priority:** P1
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/capture` & `POST /api/v1/captures` (`apps/api/src/lib/capture.ts`)
- **Description:** Server-side capture validation STILL accepts non-public/reserved hostnames `https://service.onion/event` and `https://localhost.localdomain/event`, returning `HTTP 200`, creating a `"Private draft"` record, and rendering them as clickable Source links on `/capture?id=...`. Link Policy v2 `non_public_host` enforcement is bypassed on the server capture endpoint itself (while Zoom meeting links are properly refused client- and server-side).
- **Steps to Reproduce:**
  1. Sign in as Demo Member on `https://dev.openpride.run/signin`.
  2. Navigate to `https://dev.openpride.run/capture`.
  3. Submit `https://service.onion/event`, then repeat with `https://localhost.localdomain/event`.
- **Evidence:** Live Antigravity browser Pass 2 confirmed `POST /api/v1/captures` returned `HTTP 200` with `{"contract_version":1,"url":"https://service.onion/event","host":"service.onion","removed":[],"event":null,"match":null}` and `{"contract_version":1,"url":"https://localhost.localdomain/event","host":"localhost.localdomain","removed":[],"event":null,"match":null}`, redirecting to `/capture?id=...` with clickable Source links (screenshots `step_131_shot_2_capture_onion.png`, `step_131_shot_3_capture_localhost.png`).
- **Proposed Fix:** Enforce shared `@openpride/shared` Link Policy v2 `non_public_host` checks (blocking `.onion`, `.localdomain`, `.home.arpa`, `localhost.*`, and reserved/special-use TLDs) inside both client-side `/capture` validation and server-side `apps/api/src/lib/capture.ts`, returning `422`/`private_url` before any draft row is created. Add regression tests in `apps/api/test/`.
- **User Impact:** Allows private/local/Tor links to bypass Link Policy v2, create stored private drafts, and render clickable non-public URLs in the UI.

### QA-OPENPRIDE-CHROME-EXTENSION-20261213-01
- **ID:** QA-OPENPRIDE-CHROME-EXTENSION-20261213-01
- **Timestamp:** 2026-12-13T01:48:17Z
- **Priority:** P1
- **Status:** fixed (2026-12-27)
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.5.0`, `src/apps/`, `_locales/`) vs standalone `open-group-ai/openpride-chrome-extension` (`0.1.0`)
- **Description:** OpenPride is completely absent from the shared `open-group-ai-chrome-extension` (`v1.5.0`), which currently ships 7 sibling apps (`Open Home`, `OpenDate`, `OpenDeals`, `OpenList`, `Open Media`, `OpenMail`, `Open Tax`) and explicitly enforces the Open Group policy: *"one shared extension for all apps, never an individual app extension"*. Meanwhile, OpenPride remains stranded in a standalone `openpride-chrome-extension` repo blocked on a separate Chrome Web Store listing (`OP-CHR-001`). Additionally, `open-group-ai-chrome-extension/_locales/` only contains `en`, `es`, `pt_PT` (missing `es_ES`, `es_419`, `pt_BR`), causing regional Spanish/Portuguese Chromium profiles to fall back to English.
- **Steps to Reproduce:**
  1. Load unpacked `/home/ubuntu/open-group-ai-chrome-extension` in isolated Chromium (`--lang=en-US`, `--lang=es-ES`, `--lang=pt-BR`).
  2. Open `chrome-extension://<id>/src/popup.html` and inspect available app tabs and localized UI copy.
- **Evidence:** Live isolated Chromium run on `master-execute` (`extId: ifjjbegoljhiachnkcejcepjajiimhlj`) returned `hasOpenPride: false`, `tabs: ["Open Home","OpenDate","OpenDeals","OpenList","Open Media","OpenMail","Open Tax",...]`, and English UI under `--lang=es-ES` and `--lang=pt-BR`. Unit tests (`npm test`, 33/33 pass) confirm `"the store name is the shared Open Group AI extension, never a single app"`.
- **Proposed Fix:** Add `src/apps/openpride/` module to `open-group-ai-chrome-extension` (with Link Policy v2 parity, `activeTab`-only handoff to `https://openpride.run/capture?via=chrome`, dev origin support, and singular/plural tracking copy), generate regional `_locales/{es_ES,es_419,pt_BR}`, and deprecate the standalone `openpride-chrome-extension` listing blocker (`OP-CHR-001`).
- **User Impact:** Unblocks Chrome Web Store distribution for OpenPride users under the shared Open Group AI extension and aligns with Open Group architecture and localization standards.

### QA-OPENPRIDE-WEB-20261213-02
- **ID:** QA-OPENPRIDE-WEB-20261213-02
- **Timestamp:** 2026-12-13T01:46:53Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/` & `https://dev.openpride.run/discover` (`packages/shared/src/i18n/{en,pt-PT,es}.ts`, `apps/web/src/components/EventCard.tsx:63`)
- **Description:** Event cards for `fx-cancelled-gathering` (which has API `"category": "social"`) render the raw untranslated i18n key `"categories.social"` literally because `social` is absent from the `categories` dictionary in `packages/shared/src/i18n/*.ts` (which only defines `pride`, `party`, `culture`, `arts`, `sports`, `community`, `workshop`, `volunteering`, `family`, `wellbeing`, `education`, `activism`).
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/discover` (or signed-in `/`).
  2. Locate `Fixture: Cancelled gathering` (`fx-cancelled-gathering`) and inspect its category pill.
- **Evidence:** Live browser Pass 1 captured literal `"categories.social"` on the card (`outputs/step_6.json`); `GET /api/v1/events/fx-cancelled-gathering` returned `"category": "social"`; `packages/shared/src/i18n/en.ts:130-142` omits `social`.
- **Proposed Fix:** Either add `categories.social` across `en`, `pt-PT`, and `es` (plus `EVENT_CATEGORIES`), or align the fixture seed category to an allowed `EVENT_CATEGORIES` enum value (`community`) and add a capitalized safe fallback in `EventCard.tsx`.
- **User Impact:** Exposes raw internal localization keys to visitors browsing events.

### QA-OPENPRIDE-WEB-20261213-03
- **ID:** QA-OPENPRIDE-WEB-20261213-03
- **Timestamp:** 2026-12-13T01:45:40Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `apps/api/src/routes/agents.ts` (`/.well-known/agent-card.json`, `/llms-full.txt`, `/openapi.json`, `/AGENTS.md`, `DELETE /api/v1/me/agent-tokens/:id`)
- **Description:** Two Pass 22 (`495fbec`) member-scope MCP defects: (1) Agent discovery endpoints are out of sync with the newly shipped `member:read` Bearer token flow — `/.well-known/agent-card.json` still declares `"authentication":{"schemes":["none"]}` and lists only the 6 `public:read` skills; `/llms-full.txt` has zero mention of `member:read`, `opat_`, or member tools; `/openapi.json` `/mcp` summary still says `"public:read tools only"`; `/AGENTS.md` `## Errors` omits `-32001` (`invalid_token`, HTTP `401`); and `WWW-Authenticate` points `resource_metadata` to Markdown `/AGENTS.md` while `/.well-known/oauth-protected-resource` returns HTTP `200 text/html` (SPA fallback). (2) `DELETE /api/v1/me/agent-tokens/:id` unconditionally inserts `consents(kind='agent_access', granted=false)` even when the member still has other active `member:read` tokens.
- **Steps to Reproduce:**
  1. Fetch `/.well-known/agent-card.json`, `/llms-full.txt`, `/openapi.json`, and `/AGENTS.md`; send `POST /mcp` with an invalid Bearer token and inspect `WWW-Authenticate` and error code `-32001`.
  2. Create 2 active tokens via `POST /api/v1/me/agent-tokens`, revoke 1 via `DELETE /api/v1/me/agent-tokens/:id`, and inspect `agents.ts:294`.
- **Evidence:** Direct `curl` probes confirmed `agent-card.json` `schemes: ["none"]`, 0 grep matches for `member|opat|campaign|decision|32001` in `/llms-full.txt`, `HTTP 401` returning `{"code":-32001,"message":"invalid_token"}` with `resource_metadata="https://dev.openpride.run/AGENTS.md"`, and `/.well-known/oauth-protected-resource` returning `200 text/html`. Source `agents.ts:294` inserts `granted = false` without checking remaining active token count.
- **Proposed Fix:** Sync `agentCard()`, `llmsTxt(true)`, `openApi()`, and `agentsMarkdown()` with `member:read` Bearer auth and error `-32001`; serve proper JSON on `/.well-known/oauth-protected-resource` (or omit invalid `resource_metadata` pointing to Markdown); and only insert `consents(granted=false)` when the user's remaining active `agent_tokens` count drops to `0`.
- **User Impact:** External MCP clients fail automated discovery of member-scope capabilities/auth, and member consent audit logs can falsely claim `agent_access` is revoked while other tokens remain active.

### QA-OPENPRIDE-WEB-20261213-04
- **ID:** QA-OPENPRIDE-WEB-20261213-04
- **Timestamp:** 2026-12-13T01:53:35Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `https://dev.openpride.run/me/privacy` (`apps/web/src/pages/me/AgentAccess.tsx`)
- **Description:** In the new Pass 22 `"Agent access (MCP)"` section on `/me/privacy`, (1) the token revocation button reuses `t('me.privacy.revoke')` which renders as `"End session"` (intended for browser sessions) instead of `"Revoke"` / `"Revoke token"`, and (2) the MCP endpoint URL wraps mid-word across lines as `https://dev.openpride.run/m` / `cp`.
- **Steps to Reproduce:**
  1. Sign in as Demo Member and navigate to `https://dev.openpride.run/me/privacy`.
  2. Create an agent token and inspect its action button label and the MCP endpoint URL wrapping above the list.
- **Evidence:** Live browser Pass 2 screenshots (`step_105_shot_1_me_privacy_agent_created_dark.png`, `step_105_shot_2_me_privacy_agent_light.png`) confirmed `"End session"` on the token row and `https://dev.openpride.run/m` / `cp` line break.
- **Proposed Fix:** Add a dedicated localized `me.privacy.agents.revoke` string (`"Revoke token"` / `"Revogar token"` / `"Revocar token"`) and style the endpoint `<code>` with `whitespace-nowrap` (or `break-normal overflow-x-auto`) so the URL never splits mid-segment.
- **User Impact:** Confuses members into thinking revoking an AI agent token ends their web session, and makes the MCP endpoint URL harder to read/select.

### QA-OPENPRIDE-HOMEPAGE-20261213-01
- **ID:** QA-OPENPRIDE-HOMEPAGE-20261213-01
- **Timestamp:** 2026-12-13T01:48:15Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** homepage
- **Location:** `apps/api/src/server.ts:193-207`, `apps/web/index.html`, `/`, `/about`, `/support`, `/safety`, `/pricing`, `/privacy`, `/terms`, `/news/sources`
- **Description:** Server-side HTML shell localization (`server.ts:196`) only replaces `<title>` on `/`, leaving `<meta name="description">` hardcoded in Portuguese (`"OpenPride: a plataforma pública e segura da comunidade LGBTQ+..."`) on ALL English/Spanish pages, and leaving `<title>` hardcoded in Portuguese (`"OpenPride — comunidade, eventos e Pride Concierge"`) on non-home static routes (`/about`, `/support`, `/safety`, `/pricing`, `/privacy`, `/terms`, `/news/sources`).
- **Steps to Reproduce:**
  1. Request `curl -sS -H 'Accept-Language: en-US,en;q=0.9' https://dev.openpride.run/` and `.../about`, or browse `/about` with English selected.
  2. Inspect `<title>` and `<meta name="description">`.
- **Evidence:** `curl` with `Accept-Language: en-US,en;q=0.9` returned `<html lang="en">` with Portuguese `<meta name="description">` on `/`, and Portuguese `<title>` + `<meta name="description">` on `/about`. Live browser Pass 1 confirmed all 7 footer routes keep the Portuguese `<title>` under English UI (`outputs/step_4.json`, `outputs/step_45.json`).
- **Proposed Fix:** Localize both `<title>` and `<meta name="description">` in `server.ts` fallback shell for all supported locales (`en`, `pt-PT`, `es`), and ensure every static route calls `useDocumentTitle()` with a localized page title.
- **User Impact:** Search engines, link previews, and browser tabs show Portuguese metadata to English and Spanish visitors.

### QA-OPENPRIDE-WEB-20261213-05
- **ID:** QA-OPENPRIDE-WEB-20261213-05
- **Timestamp:** 2026-12-13T01:46:53Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `apps/web/src/components/ui.tsx:86-111` (`Dialog`) & `https://dev.openpride.run/events/demo-pride-run-training` (`ReportDialog`)
- **Description:** Pressing the `Escape` key while the Report modal dialog is open does not dismiss the dialog, leaving the modal open and blocking page interaction until the user clicks the `Close` button.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/events/demo-pride-run-training`.
  2. Click `Report` to open the modal dialog.
  3. Press `Escape`.
- **Evidence:** Live browser Pass 1 (Steps 32–34) verified the Report `<dialog>` remained open and intercepted clicks after pressing `Escape` until clicking `Close`.
- **Proposed Fix:** Ensure `Dialog` attaches a `keydown` listener (in addition to native `onCancel`, which can be skipped if focus is outside or prevented in some browser/webview states) so `Escape` reliably invokes `onClose()` and returns focus to the triggering button.
- **User Impact:** Breaks standard WCAG 2.1 / WAI-ARIA modal keyboard dismissal for keyboard-only and assistive-technology users.

### QA-OPENPRIDE-WEB-20261213-06
- **ID:** QA-OPENPRIDE-WEB-20261213-06
- **Timestamp:** 2026-12-13T01:53:35Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `apps/web/src/styles.css:142` (`select.input`), `/discover`, `/me/privacy`, `/me/profile`, and footer language selector
- **Description:** Despite Pass 20 attempting to eliminate double carets, `<select class="input">` controls across `/discover` (`Category`, `Time zone for dates`), `/me/privacy` (`Expires after`), `/me/profile` (`Who can see`), and the footer language selector STILL render double dropdown chevrons (`▼ ⌄`) side-by-side in Chromium/webview.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/discover` or `https://dev.openpride.run/me/privacy` at `1440x900` or `390x844`.
  2. Inspect the right side of the `Category`, `Time zone for dates`, and `Expires after` dropdowns.
- **Evidence:** Live browser Pass 1 (`step_24_shot_1.png`, `step_63_shot_2_mobile_discover_filters_open.png`) and Pass 2 (`step_105_shot_2_me_privacy_agent_light.png`) visibly show both native and custom chevrons simultaneously.
- **Proposed Fix:** Inspect cascade specificity (e.g., Tailwind Preflight / `@layer components` override on `appearance`) and ensure `select.input` keeps `appearance: none !important` or removes the redundant custom `background-image` chevron cleanly across Chromium, Safari, and Firefox.
- **User Impact:** Visibly unpolished form controls across core discovery and account pages.

### QA-OPENPRIDE-WEB-20261213-07
- **ID:** QA-OPENPRIDE-WEB-20261213-07
- **Timestamp:** 2026-12-13T01:53:35Z
- **Priority:** P2
- **Status:** fixed (2026-12-27)
- **Platform:** web
- **Location:** `apps/web/src/pages/EventDetail.tsx:250-251` & `https://dev.openpride.run/events/fx-cancelled-gathering` / `/events/fx-hybrid-circle-1`
- **Description:** Three event-detail defects: (1) On cancelled events (`fx-cancelled-gathering`), `"Add to calendar"` (`/calendar.ics`) and `"Google Calendar"` remain rendered and clickable (whereas `CompareToggle` on line 253 checks `e.status === 'published'`); (2) an empty `"Your plan (private)"` container renders on cancelled events with no attendance actions inside; (3) events with `atmosphere: null` render literal `"Atmosphere None"` in metadata pills (seen on both `fx-cancelled-gathering` and `fx-hybrid-circle-1`).
- **Steps to Reproduce:**
  1. Sign in as Demo Member and open `https://dev.openpride.run/events/fx-cancelled-gathering` and `/events/fx-hybrid-circle-1`.
  2. Inspect the action buttons, `"Your plan (private)"` card, and metadata pills.
- **Evidence:** Live browser Pass 2 screenshots `step_111_shot_1_event_hybrid_details.png` and `step_111_shot_2_event_cancelled_member.png`; source `EventDetail.tsx:250-251` omits `e.status !== 'cancelled'` guard.
- **Proposed Fix:** Hide/disable calendar export buttons and the `"Your plan (private)"` block when `e.status === 'cancelled'`, and omit the Atmosphere pill whenever `e.atmosphere` is null/empty.
- **User Impact:** Prevents members from adding cancelled events to their calendars and cleans up confusing empty boxes and `"Atmosphere None"` placeholder text.

### QA-OPENPRIDE-WEB-20261213-08
- **ID:** QA-OPENPRIDE-WEB-20261213-08
- **Timestamp:** 2026-12-13T01:53:35Z
- **Priority:** P3
- **Status:** open
- **Platform:** web
- **Location:** `/me` tablist (`1440x900`), `/me/plans` revoked invite row, `/concierge`, mobile `390x844` header, & `POST /api/v1/analytics/events`
- **Description:** Cluster of UX/product polish defects observed across live browser Passes 1–2: (1) At `1440x900`, the 10-tab `"My life sections"` tablist (`x=24..891px`) clips the 10th tab `"Moderation"` (`x=834..942px`) to `"Modera"`; (2) on `/me/plans`, a revoked invite concatenates text without spacing (`"This invite was revoked0/10 uses · expires ..."`); (3) on `/concierge`, scrolling partially occludes `"New conversation"` behind the sticky top header; (4) on mobile `390x844`, the theme toggle is hidden from the top header (only reachable in footer); (5) `POST /api/v1/analytics/events` repeatedly logs `net::ERR_ABORTED` on SPA route transitions, and switching to `Português` shows a brief ~500–1000ms mixed-language state while `assets/pt-PT-*.js` loads.
- **Steps to Reproduce:**
  1. Sign in as Demo Member at `1440x900` and visit `/me` (observe 10th tab) and `/me/plans` (create & revoke an invite link).
  2. Visit `/concierge` and scroll down (observe `"New conversation"`); resize to `390x844` and look for theme toggle in header.
- **Evidence:** Pass 1 & Pass 2 DOM metrics (`tablistBox.right=891` vs `Moderation.right=942.14`; screenshots `step_120.png`, `step_143.png`, `step_47_shot_1_concierge_guest.png`) and network logs.
- **Proposed Fix:** Allow `/me` tablist to wrap or add visible scroll affordance/fade indicators; insert a space/separator before invite usage count; increase `scroll-margin-top` / sticky offset on `/concierge`; surface theme toggle in mobile `/me` or top header; and send analytics via `navigator.sendBeacon` / `keepalive: true` to eliminate aborted requests.
- **User Impact:** Improves visual polish, navigation discoverability, and telemetry reliability across desktop and mobile.

### QA-OPENPRIDE-ANDROID-20261213-01
- **ID:** QA-OPENPRIDE-ANDROID-20261213-01
- **Timestamp:** 2026-12-13T01:52:00Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** android
- **Location:** `openpride-android`: `app/src/main/java/run/openpride/app/ui/OpenPrideApp.kt:212-220` (`StatusChips`)
- **Description:** Event status/price/demo badges (`Cancelled`, `Rescheduled`, `Free`, `Demo`) are rendered using interactive `AssistChip(onClick = {}, ...)` inside a non-wrapping `Row`. This causes TalkBack and switch-access users to encounter dead clickable buttons that announce `"double tap to activate"` yet perform no action, and risks clipping the rightmost chip at `2.0x` font scale when 3+ chips appear together.
- **Steps to Reproduce:**
  1. Open `openpride-android` Discover or Event Detail on an event with multiple status badges (e.g., `fx-cancelled-gathering`: `Cancelled`, `Free`, `Demo`) with TalkBack or `font_scale=2.0`.
  2. Focus any status chip and double-tap, or inspect `OpenPrideApp.kt:212-220`.
- **Evidence:** Source audit of `OpenPrideApp.kt:220` (`Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { chips.forEach { AssistChip(onClick = {}, label = { Text(it) }) } }`) on `develop` (`57c68d1`/`3ea9378`).
- **Proposed Fix:** Replace `AssistChip(onClick = {})` with non-interactive styled `Surface` pill badges inside a `FlowRow` so badges wrap cleanly at `2.0x` font scale and are announced as plain status labels rather than broken buttons.
- **User Impact:** Eliminates confusing no-op buttons for TalkBack/screen-reader users and prevents badge clipping at large accessibility font scales.

### QA-OPENPRIDE-IOS-20261213-01
- **ID:** QA-OPENPRIDE-IOS-20261213-01
- **Timestamp:** 2026-12-13T01:50:15Z
- **Priority:** P3
- **Status:** fixed (2026-12-27)
- **Platform:** ios
- **Location:** `OpenPride.app` (`1.0.0`, `22ab129`/`d560f1d`) — Event Detail `"Not found"` empty state `"Try again"` button at `accessibility-extra-large` Dynamic Type
- **Description:** When `OpenPride.app` renders the Event Detail `"Not found"` empty state at `accessibility-extra-large` Dynamic Type on iPhone 18 Pro, the `"Try again"` button text descenders (`y`, `g`) visually clip/touch the bottom edge of the capsule button background due to tight vertical padding or fixed button height.
- **Steps to Reproduce:**
  1. On iPhone 18 Pro simulator, run `xcrun simctl ui <UDID> content_size accessibility-extra-large`.
  2. Launch `run.openpride.app -OPEnvironment dev -OPInitialLink openpride://events/nonexistent-qa-20261213`.
  3. Inspect the `"Try again"` button pill.
- **Evidence:** Captured live on `OpenPride QA iPhone 18 Pro` (`6FD83620-C486-4269-A1F3-0441573ED88E`) in `07b_not_found_ax_xl_8s.png`: the descenders of `"Try again"` protrude onto the bottom border of the rounded button surface.
- **Proposed Fix:** Remove any fixed height constraint on the retry button and apply generous vertical padding (`.padding(.vertical, 10)` / `.buttonStyle(.bordered)` with `.fixedSize(horizontal: false, vertical: true)`) so Dynamic Type scales cleanly without clipping descenders.
- **User Impact:** Improves legibility and visual polish for low-vision iOS users relying on Accessibility Dynamic Type.
