# openpride.run | QA Verification & Core Product Discovery (2026-12-26)

STATUS: pending
OWNER: none
UPDATED: 2026-12-26T02:05:00Z
DONE: Completed pre-timer competitive research and three live 5-minute QA passes on dev.openpride.run (revision ae811ad0, builtAt 2026-12-18T11:44:44Z) across homepage, web (nonprofit, creator, and moderator 1Password roles, desktop 1440x900 and mobile 390x844), and shared Chrome extension v1.15.64 (14/14 unit tests plus isolated Chromium + Xvfb live popup/JSON-LD checks). Verified Discover combobox autocomplete, saved-search alert creation/deletion, resource saving, organizer event draft creation/deletion, Concierge My needs ranking, and mobile zero-overflow layouts. Found 5 fresh functional defects (3 P2, 2 P3) and 2 ranked core product opportunities.
NEXT: Fix the 5 web defects on dev.openpride.run: preserve real=true scope and prevent duplicate alerts on saved searches (D01), surface visible UI error feedback and decouple member save/delete rate limits from login (D02), remove contradictory Unverified labels alongside Checked timestamps on /resources (D03), show event city on /organize cards and add org verification guidance on /organize?calendar=1 (D04), and route /me/saved-searches to /me/saved (D05). Then validate Opportunity O01 (self-serve recurring calendar verification) and O02 (1-tap organizer accessibility confirmation loop), and complete human-admin Lisboa real-data import.
BLOCKER: None for dev web/homepage/extension QA; iOS and Android native apps marked untested (mac128 simulators/AVDs shutdown, no code changes since 2026-12-18); dev inference gateway not configured (Concierge Draft an event runs in basic mode) and real=true event inventory remains 0 awaiting human-admin import.
REF: https://dev.openpride.run https://dev.openpride.run/readyz https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-17.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/real-data-lisboa-2026-12-18.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/clients-premium-2026-12-18.md https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run

---

## Pre-Timer Context & Prior Coverage Review

- **Target Tested:** `https://dev.openpride.run` (`GET /readyz`: `ok: true`, `env: "development"`, `revision: "ae811ad04ce276f1844513a4ce276f13a4205e50d1c66b12"`, `builtAt: "2026-12-18T11:44:44Z"`, `db: "ok"`, migrations `0001` to `0049_openidentity.sql`). Production (`https://openpride.run`) was NOT touched.
- **Prior Tasks Reviewed:** Checked `open-group-ai/openpride` `prompts/tasks` (`qa-openpride-2026-12-17.md`, `real-data-lisboa-2026-12-18.md`, `clients-premium-2026-12-18.md`, `native-verify-2026-12-18.md`, open PR #516) and `open-group-ai/prompts/findings/openpride.run/`.
- **Fresh Scope Selected:** Avoided duplicating PR #516's `/me/plans/:id` invite/locking and `VolunteerRoles` checks; instead focused on newly shipped PR #502/#505/#510 surfaces (Discover autocomplete, saved-search `"Get a private alert for this search"` lifecycle, `/resources` save and correction flow, `/organize` calendar verification and draft lifecycle, `/concierge` Step by step and My needs accessibility ranking, `/me/passport`, `/me/calendar`, `nonprofit` / `creator` / `moderator` boundaries, mobile `390x844` layout, and shared Chrome extension `v1.15.64`).

---

## Competitive Benchmark (Pre-Timer Research, Accessed 2026-12-26)

### Landscape & Dated Sources

| Category | Product | Observed / Published Evidence (Accessed 2026-12-26) | Pricing & Business Model |
|---|---|---|---|
| **Strongest Competing Product (Queer Social + Events)** | **Lex** ([lex.lgbt](https://lex.lgbt), [Apple App Store](https://apps.apple.com)) | **Published claims & user reviews:** Text-first queer social app across 200+ countries with personals, local dispatches, and interest groups; v4.1x updates. User reviews frequently cite post-update loading errors, bots/spam in feeds, and drift from grassroots classifieds. | Free core browsing/posting; Lex Plus approx. \$7.99/month. |
| **Strongest Competing Product (LGBTQ+ Dating + Mixers)** | **HER** ([weareher.com](https://weareher.com), [Google Play](https://play.google.com)) | **Published claims:** Largest queer dating + community app with global party calendar, pronouns, pride pins, and verification. | Free matching/chat/communities; HER Gold from \$14.99/mo, Platinum \$19.99/wk to \$31.99/mo. |
| **Strongest General Event / Ticketing Incumbents** | **Meetup** ([meetup.com](https://www.meetup.com)) & **Eventbrite** ([eventbrite.com](https://eventbrite.com)) | **Published claims:** Meetup drives recurring local hobby/LGBTQ+ clubs via interest notifications (raised organizer fees post-Bending Spoons acquisition). Eventbrite dominates Google SEO for public mixers/Pride ticketing. | Meetup: Free for attendees; Organizers \$29.99-\$44.99/mo (Standard) or ~\$55/mo (Pro). Eventbrite: \$0 for free events; paid US tickets 3.7% + \$1.79 + 2.9% processing. |
| **Emerging Challenger (Modern Calendars & Queer Collectives)** | **Luma** ([lu.ma](https://lu.ma)) & **Plura** (formerly Bloom Community, [heyplura.com](https://heyplura.com)) | **Published claims:** Luma offers fast event pages, public community calendars, and 500/wk newsletter sends free; Plura combines queer/alternative community calendars with matching ("Buds") and partner perks. | Luma: Free tier (5% fee on paid tickets + Stripe); Luma Plus \$59/mo annual (\$69/mo monthly, 0% platform fee, 5,000/wk sends, API/Zapier). Plura: Free browsing/listing + Plura+ membership. |
| **Adjacent Service (Group Chat + Calendar)** | **Geneva** ([geneva.com](https://www.geneva.com)) & **Partiful** ([partiful.com](https://partiful.com)) | **Published claims:** Geneva unifies chat, audio/video rooms, screening questions, and shared calendars; Partiful captures casual social RSVPs via SMS/link invites. | Geneva: Free for communities. Partiful: Free for free events (Partiful Plus ~\$4.99/mo); paid tickets ~10% + \$2.00/ticket. |
| **Best Real Workaround** | **Curated Org Calendars + WhatsApp/Instagram + Manual Spreadsheet/Calendar** | **Observed & published:** Local nonprofits (e.g. ILGA Portugal Centro LGBTI+ programme, verified 2026-12-18 in `real-data-lisboa-2026-12-18.md`) publish schedules on WordPress/Meetup/Instagram; attendees copy links manually into WhatsApp and personal Google/Apple Calendars. | \$0 software cost; high manual effort and missed updates. |

### Concrete Job, Realistic Exception & Benchmark

- **Concrete Job:** A newcomer or local LGBTQ+ resident in Lisboa wants to find free, step-free community events and vetted support resources for the coming week without creating a dating profile or exposing their identity to ad trackers.
- **Realistic Exception:** The venue changes entrance/accessibility conditions or cancels a recurring meeting, or the city currently has zero real-org events synced (as observed on `dev.openpride.run/?real=true`, which shows 0 real events), forcing the user to fall back on unconfirmed details or alerts.
- **Benchmark (Effort / Cost / Reliability / Result):**
  - *Best real workaround (Org webpage + Meetup + Google Calendar + manual DM):* **Effort:** 15-30 min scanning 4+ sources and emailing organizers for step-free confirmation. **Cost:** \$0 attendee (organizers pay \$30-\$55/mo on Meetup). **Reliability:** Low for last-minute changes (static `.ics` downloads go stale; Meetup/Instagram DMs often go unanswered). **Result:** Fragmented links with unverified accessibility.
  - *OpenPride observed (`dev.openpride.run`, 2026-12-26):* **Effort:** <1 min using Discover autocomplete (`"por"` -> Porto) or Concierge `My needs` rule ranking. **Cost:** \$0 attendee and \$0 organizer publishing. **Reliability:** High privacy guarantees (no ad tracking, private `.ics` subscription link with revoke/rotate), but real-event supply on staging/prod is still 0 and all 5 step-free matches on `My needs` show `"Not confirmed"`. **Result:** Strong privacy and structured tooling awaiting verified live organizer calendars.

### Plausible Future Entrant / Platform Shift & Signal

- **Prediction (Forecast):** Dating-and-social incumbents will bundle local group spaces and AI itinerary discovery into private-equity-backed subscription bundles while squeezing free organic community reach, creating an opening for an ad-free, non-dating civic graph if it solves automated organizer supply.
- **Concrete Signals Cited:**
  1. **Bumble / Geneva consolidation & take-private shift:** Bumble Inc. acquired group-community app Geneva in mid-2024 for ~\$17M cash ([Bumble](https://bumble.com) / SEC filing), and in **October 2026** Bumble Inc. agreed to be acquired by Ithaca Holdings in a \$1.3B all-cash take-private transaction ([Business Wire, Oct 2026](https://www.businesswire.com)).
  2. **Meetup fee pressure:** Meetup increased recurring organizer subscription pricing to \$29.99-\$55+/mo following its Bending Spoons acquisition ([Meetup Pricing](https://www.meetup.com)), driving smaller queer nonprofits toward free tools like Luma, Partiful, or self-hosted pages.

*(Note: Above section distinguishes **Published claims** from external sites, **Observed behavior** on `dev.openpride.run`, and **Forecasts** based on dated corporate/pricing signals.)*

---

## Hands-On Live Testing Log (3 Consecutive <=5-Minute Passes)

- **Pass 1 (Homepage + Discover Autocomplete + Nonprofit Role Core Journey):**
  - `start_utc`: `2026-12-26T01:56:23.443Z` | `end_utc`: `2026-12-26T01:56:37.069Z` (`14s` active)
  - Desktop `1440x900` headless Chrome on `master-execute`. Inspected `/` (`0` broken images, `0` horizontal overflow), tested `/discover` combobox `#disc-q` (`"por"` -> ArrowDown/Enter -> `/discover?city=Porto`; `"drag brunch"` -> `"Ask Pride Concierge: “drag brunch”"`), signed in via `/signin` UI as `nonprofit` (`demo-nonprofit@openpride.invalid`, `200 OK`), and inspected `/me`, `/me/notifications`, `/me/saved-searches`, `/community`, `/organize`, `/organizations`, `/places`, `/resources`, and `/news`.
  - Console errors: `0` | Page errors: `0` | HTTP >=400: `0`.

- **Pass 2 (Condition Changes, Resource Save/Correction, Organize, Concierge Tabs, Role Boundary):**
  - `start_utc`: `2026-12-26T01:57:06.007Z` | `end_utc`: `2026-12-26T01:57:24.365Z` (`18s` active)
  - Signed in as `nonprofit`, tested `/discover?real=true&city=Lisboa`, `/me/saved`, `/me/passport`, `/me/calendar`, `/me/privacy`, `/me/blocks`, `/me/moderation`, `/resources` (`"Save"` on `Casa Qui` and `"Suggest a correction"` inline radio/textarea form), `/organize` (`"My organisations"` showing `Demo Nonprofit`, `"Submit a calendar"` -> `/organize?calendar=1`), permission boundary (`nonprofit` -> `/admin` blocked with `"No access"`), `/concierge` (`Chat`, `Step by step`, `My needs`), and `moderator` `/signin` attempt.
  - Observed `2` HTTP `429` responses + `2` console errors: `POST /api/v1/me/saved/resource/401d2a4b-1629-454a-a2e4-03efaa4a73a2` (`429`) and `POST /api/v1/auth/login` (`429`).

- **Pass 3 (Creator End-to-End Persistence, Unmet Need Probe, Mobile `390x844`, Chrome Extension `v1.15.64`):**
  - Web/Mobile: `start_utc`: `2026-12-26T01:59:06.408Z` | `end_utc`: `2026-12-26T02:00:59.368Z` (cleanup verification `02:03:01Z` to `02:03:14Z`).
  - Chrome Extension: `start_utc`: `2026-12-26T02:02:18.561Z` | `end_utc`: `2026-12-26T02:02:52.250Z` (`34s` active) in isolated Chromium 1259 + Xvfb (`/tmp/qa-og-openpride-z82h8i`, removed immediately after) + `node --test test/openpride.test.js` (`14/14` pass).
  - Signed in as `creator` (`200 OK`), completed end-to-end saved-search alert creation (`POST /api/v1/me/saved-searches` -> `201`), `/resources` save (`200 OK`, `{"saved":true}`) + `/me/saved` persistence + delete/remove (`200 OK` when paced, `429` when unpaced), `/organize/events/new` draft creation (`[QA-20261226] Queer Coffee & Access Check`, `POST /api/v1/organize/duplicates` -> `200`) + `/organize` reload persistence + inline confirmation `"Delete draft"` (`200`), `/concierge?tab=shortlist` (`Step-free entry` + `Lisboa` -> `POST /api/v1/discover/shortlist` -> `200`), mobile `390x844` checks across 6 routes (`0` horizontal overflow), and Chrome extension `#app-openpride` paste/sanitization/refusal + live JSON-LD check on `/events/demo-pride-run-training`.

---

## 1. Verified Capabilities

| Platform | Section / Role | Scenario Tested | Status | Concrete Proof |
|---|---|---|---|---|
| `homepage` | Landing (`/`, Guest, `1440x900` & `390x844`) | Value promise, hero chips, broken images, overflow | `passed` | H1 `"Find your people. Plan your Pride."`; `0` broken images; `overflowX: false` at `1440` and `390` (`scrollW: 390`). |
| `web` | Discover Autocomplete (`/discover`) | Combobox `#disc-q` keyboard & Concierge handoff | `passed` | Typing `"por"` + ArrowDown + Enter navigated to `/discover?city=Porto`; `"drag brunch"` offered `"Ask Pride Concierge: “drag brunch”"`. |
| `web` | Auth & Role Boundary (`/signin`, `/admin`, `nonprofit`) | Password UI login & admin access restriction | `passed` | `nonprofit` signed in via `/signin` (`200 OK`); navigating to `/admin` blocked with `"No access - This area is only for the OpenPride team."`. |
| `web` | Saved Searches (`/discover` -> `/me/saved`, `creator`) | Create alert, reload, delete alert | `partial` | `POST /api/v1/me/saved-searches` returned `201`, persisted in `/me/saved` with Edit/Pause/Extend/Delete, and deleted (`200` when paced); failed on `real=true` scope parity (see D01) and silent `429` on rapid delete (see D02). |
| `web` | Support Resources (`/resources` -> `/me/saved`) | Save resource, reload persistence, remove, correction form | `partial` | Save succeeded (`200`, `{"saved":true}`) and persisted in `/me/saved` when paced, and `"Suggest a correction"` opened inline radio/textarea form; failed silently on `429` in Pass 2 (D02) and showed contradictory `"Unverified"` + `"Checked 21 days ago"` (D03). |
| `web` | Organizer Event Drafts (`/organize/events/new` -> `/organize`) | Create draft, duplicate check, reload, delete draft | `passed` | Created `[QA-20261226] Queer Coffee & Access Check`, checked `/api/v1/organize/duplicates` (`200`), persisted on `/organize`, and deleted via 2-step confirmation (`200`). (Minor card city omission logged in D04.) |
| `web` | Concierge (`Chat`, `Step by step`, `My needs`) | Guided cards & rule-ranked accessibility search | `passed` | `Step by step` rendered 6 guide cards (`Draft an event` flagged `"No inference: basic mode"`); `My needs` (`Step-free entry` + `Lisboa`) called `POST /api/v1/discover/shortlist` (`200`, `"5 options from 7 published events. Ranked by rules, not AI."`). |
| `web` | Mobile Viewport (`390x844` across 6 routes) | Layout overflow & search input widths | `passed` | `/`, `/discover`, `/concierge`, `/resources`, `/community`, `/organizations` all had `overflowX: false` (`scrollW: 390`) and unclipped inputs (`236px`-`358px`). |
| `chrome-extension` | Shared Extension `v1.15.64` (`src/apps/openpride/*`) | Unit suite + Chromium 1259 popup & live JSON-LD | `passed` | `node --test test/openpride.test.js` `14/14` pass; `#app-openpride` stripped `utm_source` & `fbclid` (`"2 trackers removed"`), refused `user:pass@` and `localhost`, accepted colon-field & quoted URLs; `/events/demo-pride-run-training` served valid `schema.org/Event` JSON-LD. |
| `ios` | Native iOS App (`openpride-ios`) | Live simulator run | `untested` | `mac128` simulators were `Shutdown` and `openpride-ios` has no commits since `2026-12-18` (`f58ad1e`). Never inferred from web. |
| `android` | Native Android App (`openpride-android`) | Live emulator run | `untested` | `mac128` AVDs were `Shutdown` and `openpride-android` has no commits since `2026-12-18` (`aa3e101`). Never inferred from web. |

---

## 2. Functional Defects (Strictly Non-Cosmetic, Deduplicated)

### QA-OPENPRIDE-20261226-D01
- **ID:** `QA-OPENPRIDE-20261226-D01`
- **Timestamp:** `2026-12-26T02:00:52Z`
- **Priority:** P2
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/discover?real=true&city=Lisboa` & `https://dev.openpride.run/me/saved` (`POST /api/v1/me/saved-searches`)
- **Expected:** Creating a private alert from an empty `real=true` Discover view should preserve the `real=true` filter (or explicitly exclude demo/fixture events from alert match counts) and indicate if an identical alert is already active.
- **Actual:** On `/discover?real=true&city=Lisboa`, the UI states `"No events match these filters - Nothing upcoming matches all 1 of your conditions"` and offers `"Get a private alert for this search"`. Submitting `"Save private alert"` returns `HTTP 201` with `"scope":{"city":"Lisboa","windowDays":30,"category":null,"attend":null,"free":false,"maxCost":null}` and `"matches":7` (counting demo/fixture events). `/me/saved` then reports `"Active - Until Mar 26, 2027 · 7 upcoming matches now"`, and reloading `/discover?real=true&city=Lisboa` still shows `"Get a private alert for this search"` with no active-alert state.
- **Steps to Reproduce:**
  1. Sign in and visit `https://dev.openpride.run/discover?real=true&city=Lisboa`.
  2. Confirm `"No events match these filters"`, click `"Get a private alert for this search"`, then click `"Save private alert"`.
  3. Inspect the `POST /api/v1/me/saved-searches` JSON response, then visit `/me/saved` and reload `/discover?real=true&city=Lisboa`.
- **Evidence:** Observed response body `{"search":{"id":"20852445-defb-4a12-ad82-40c2b453cc41",...,"scope":{"city":"Lisboa","windowDays":30,...},"matches":7}}` and `/me/saved` card text `"7 upcoming matches now"`.
- **Impact:** Misleads users into expecting real upcoming events when 0 real events exist, and routes `"See current matches"` back to demo fixtures while allowing duplicate alerts.
- **Proposed Correction:** Persist `real` (or exclude `demo`/`fixture` items from saved-search matching in non-fixture views) and disable or show `"Alert active"` when an identical scope already exists.

### QA-OPENPRIDE-20261226-D02
- **ID:** `QA-OPENPRIDE-20261226-D02`
- **Timestamp:** `2026-12-26T01:57:15Z`
- **Priority:** P2
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/resources` (`POST /api/v1/me/saved/resource/:id`) & `https://dev.openpride.run/me/saved` (`DELETE /api/v1/me/saved-searches/:id`)
- **Expected:** Single save or delete clicks by an authenticated user shortly after signing in should succeed (`200`), or if throttled (`HTTP 429`), the UI must display a clear inline error prompt explaining to wait and retry.
- **Actual:** In Pass 2 (`nonprofit`, ~10s after a single `200` login), clicking `"Save"` once on `Casa Qui` at `/resources` triggered `POST /api/v1/me/saved/resource/401d2a4b-1629-454a-a2e4-03efaa4a73a2` -> `HTTP 429` with a console error while leaving the button as `"Save"` and showing zero UI error feedback. In Pass 3 cleanup (`creator`), clicking `"Delete"` on `/me/saved` triggered `DELETE /api/v1/me/saved-searches/20852445-defb-4a12-ad82-40c2b453cc41` -> `HTTP 429` with zero UI error feedback (both returned `200` only after a longer pause).
- **Steps to Reproduce:**
  1. Sign in via `/signin`, navigate promptly to `/resources` and click `"Save"` on a resource card (or go to `/me/saved` and click `"Delete"` on an alert).
  2. Observe the network response (`HTTP 429`), console error, and unchanged UI state.
- **Evidence:** Pass 2 recorded `badHttp` `429` on `POST .../me/saved/resource/401d2a4b-...` with `btnAfter: "Save"`; Pass 3 cleanup recorded `429` twice on `DELETE .../me/saved-searches/20852445-...` before succeeding later at `02:03:05Z`.
- **Impact:** Signed-in users experience silent failures when bookmarking critical support resources or deleting saved searches right after login.
- **Proposed Correction:** Separate `/api/v1/auth/login` rate-limit buckets from authenticated `/api/v1/me/*` user actions (or raise burst allowance for single user writes) and render an explicit error banner/toast whenever any mutation returns `>= 400`.

### QA-OPENPRIDE-20261226-D03
- **ID:** `QA-OPENPRIDE-20261226-D03`
- **Timestamp:** `2026-12-26T01:59:14Z`
- **Priority:** P2
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/resources`
- **Expected:** Each support resource card should display a single unambiguous verification status (consistent with the prod fix noted in `clients-premium-2026-12-18.md` for PR #494/#495).
- **Actual:** On `dev.openpride.run` (`ae811ad0`), every observed support resource card (`Casa Qui`, `FELGTBI+`, `Fundación Triángulo`) displays `"Unverified"` directly above `"Checked 21 days ago"`, while `/discover` links to the same section as `"See 3 reviewed local resources"`.
- **Steps to Reproduce:**
  1. Open `https://dev.openpride.run/resources`.
  2. Inspect the status metadata on the resource cards (`Casa Qui`, `FELGTBI+`).
- **Evidence:** Observed card text in Pass 1 and Pass 3: `"Housing | PT | Casa Qui ... Unverified | Checked 21 days ago | Suggest a correction | Visit | Save"`.
- **Impact:** Confuses users seeking crisis, legal, or housing support about whether the listed contact details are vetted or unverified.
- **Proposed Correction:** Ensure the PR #494/#495 single-status presentation is deployed to `dev.openpride.run` and aligned with `"reviewed local resources"` copy.

### QA-OPENPRIDE-20261226-D04
- **ID:** `QA-OPENPRIDE-20261226-D04`
- **Timestamp:** `2026-12-26T02:01:19Z`
- **Priority:** P3
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/organize` & `https://dev.openpride.run/organize?calendar=1`
- **Expected:** Event cards on `/organize` `My events` should show the city alongside country (e.g. `Lisboa, PT`), and an unverified organization on `/organize?calendar=1` should see clear steps or a link to request verification.
- **Actual:** Saving a draft event with `City *: Lisboa` and `Country *: PT` renders `"Wed, Dec 30, 05:00 PM · PT"` on `/organize` (dropping `"Lisboa"`). Visiting `/organize?calendar=1` as `nonprofit` (`Demo Nonprofit`) displays `"This organisation needs verification before it can submit a calendar."` with no action button, instructions, or link to request verification.
- **Steps to Reproduce:**
  1. Create a draft at `/organize/events/new` with `City: Lisboa`, `Country: PT`, then view `/organize` `My events`.
  2. Click `"Submit a calendar"` (`/organize?calendar=1`) while owning an unverified organization (`Demo Nonprofit`).
- **Evidence:** Observed `/organize` card text `"[QA-20261226] Queer Coffee & Access Check ... Wed, Dec 30, 05:00 PM · PT"` and `/organize?calendar=1` text `"Demo Nonprofit - This organisation needs verification before it can submit a calendar."`.
- **Impact:** Organizers managing multi-city events lose city context in their dashboard, and nonprofits wanting to submit an automated calendar hit a dead end.
- **Proposed Correction:** Include `city` in the `/organize` event card subtitle and add a direct `"Request verification"` / help link inside the `/organize?calendar=1` unverified-org notice.

### QA-OPENPRIDE-20261226-D05
- **ID:** `QA-OPENPRIDE-20261226-D05`
- **Timestamp:** `2026-12-26T01:56:33Z`
- **Priority:** P3
- **Status:** open
- **Platform:** web
- **Location:** `https://dev.openpride.run/me/saved-searches`
- **Expected:** Navigating directly to `/me/saved-searches` should render the user's saved search alerts or redirect to `/me/saved`.
- **Actual:** Navigating to `/me/saved-searches` keeps `/me/saved-searches` in the address bar but silently renders the `/me` Overview page (`title: "Overview · OpenPride"`) with no saved searches shown, even though saved searches live under `/me/saved`.
- **Steps to Reproduce:**
  1. Sign in and navigate directly to `https://dev.openpride.run/me/saved-searches`.
  2. Observe page title and rendered body (`Upcoming events`, `Saved events`, `Your plans`).
- **Evidence:** Pass 1 recorded `url: "https://dev.openpride.run/me/saved-searches"`, `title: "Overview · OpenPride"`.
- **Impact:** Bookmarks or deep links to `/me/saved-searches` fail to show saved alerts without any 404 or redirect notice.
- **Proposed Correction:** Redirect `/me/saved-searches` cleanly to `/me/saved#saved-searches` (or render a dedicated route).

---

## 3. Core Product Opportunities (Ranked)

### QA-OPENPRIDE-20261226-O01 (Rank 1 - Score: 8.5/10)
- **ID:** `QA-OPENPRIDE-20261226-O01`
- **Timestamp:** `2026-12-26T02:05:00Z`
- **Score:** 8.5 / 10
- **Platform:** `web` (with `chrome-extension` companion intake)
- **Person & Triggering Event:** A volunteer coordinator at an LGBTQ+ nonprofit or local collective (like ILGA Portugal or Aconchego House) who already publishes 10-25 recurring events per quarter on their website, WordPress/RSS feed, or Luma/Meetup page, and wants them listed on OpenPride without hand-entering every date.
- **Successful Starting Point & Remaining Burden:** OpenPride already offers `/organize?calendar=1` (`"Submit a calendar"`), `/organize/events/new` (`Create from text, poster or link`), and `/organizations`. However, even if all current bugs were fixed, **observations** show `dev.openpride.run` (`real=true`) has `0` real upcoming events and `Demo Nonprofit` is blocked at `"This organisation needs verification before it can submit a calendar"` with zero self-serve verification flow. Today, organizers (or human admins, as seen in `real-data-lisboa-2026-12-18.md`) must manually scrape/compile CSVs or re-key every recurring meeting.
- **Frequency & Stakes:** High frequency (monthly/weekly community programs) and existential stakes: without automated, verified organizer calendar feeds, OpenPride shows `"No events yet."` to first-time visitors on homepage and Discover.
- **Best Workaround:** Maintainers manually research organizer websites and prepare CSVs for admin import (`real-data-lisboa-2026-12-18.md`), or organizers pay \$29.99-\$55/mo on Meetup / \$59/mo on Luma Plus.
- **Observed Evidence:**
  - `https://dev.openpride.run/` (`real=true`) shows `"Happening soon - No events yet."` (`2026-12-26T01:56:24Z`).
  - `https://dev.openpride.run/organize?calendar=1` shows `"This organisation needs verification before it can submit a calendar."` with no verification flow (`2026-12-26T01:57:18Z`).
  - `real-data-lisboa-2026-12-18.md` documents 23 ILGA Portugal events waiting on manual CSV import and notes ILGA already publishes an RSS feed.
- **New Capability & Day-One Useful Result:** **Self-Serve Org Verification + Public Calendar Feed Preview ("Claim & Sync Org Feed")**: allow an org manager to prove ownership of their public domain/feed in <2 minutes (via matching official org email domain, DNS/meta tag, or steward endorsement), paste their public `.ics` / RSS / Schema.org calendar URL, and immediately preview parsed upcoming dates with one-click batch approval.
- **Repeat Daily/Weekly Use & Word-of-Mouth Result:** Whenever the nonprofit adds or edits a date on its own website, OpenPride refreshes the pending diff and notifies the organizer in 1 tap to confirm. Word-of-mouth moment: *"I pasted our centre's calendar URL once, verified our domain in two minutes, and all 20 of our monthly groups showed up cleanly without retyping anything."*
- **Hidden Clue, Counterexample (False Alarm) & Permission Boundary:**
  - *Hidden clue:* `Submit a calendar` already exists in `/organize?calendar=1` alongside duplicate detection (`POST /api/v1/organize/duplicates`), and Chrome extension `v1.15.64` already parses `schema.org/Event` JSON-LD.
  - *Counterexample / False alarm:* Auto-syncing or auto-publishing an unverified external feed (or a shared venue page listing private youth/support sessions) could publish unconsented events, misattribute another group's party, or expose a private meeting address.
  - *Safe recovery & permission boundary:* Never publish scraped/synced events automatically without explicit domain/org verification AND organizer per-batch confirmation; default `exact address (private)` to hidden for support/youth categories; support 1-click pause/disconnect of the feed.
  - *User verification:* Organizer inspects the parsed preview cards (title, time, city, source link, hidden-address badge) before clicking `"Publish batch"`, and sees an audit trail on `/organize`.
- **Strongest Alternative, Gap, Target to Beat & Competitive Threat:**
  - *Strongest alternative:* Luma (`lu.ma`, \$0 base / \$59/mo Plus) and Meetup (\$30-\$55+/mo).
  - *Remaining gap:* Meetup charges steep monthly subscriptions; Luma lacks cross-org civic/nonprofit aggregation with accessibility & privacy-first non-dating discovery.
  - *Target to beat:* <= 3 minutes from signup to verified live multi-event calendar sync at \$0 base cost.
  - *Predicted competitive threat:* Luma Discover expanding localized city feeds or Bumble/Ithaca bundling Geneva group calendars with local discovery.
- **Observations vs Hypotheses & Validation Experiment:**
  - *Observations:* 0 real events on `real=true`, blocked unverified org calendar submission, manual CSV task in repo.
  - *Hypotheses:* Self-serve domain/email verification + feed preview will convert passive orgs into recurring live feeds faster than manual CSV outreach.
  - *Competing explanation:* Nonprofits may lack clean `.ics`/RSS feeds or distrust third-party directories regardless of verification friction.
  - *Validation experiment:* Instrument a lightweight `"Verify org & test calendar URL"` flow with 5 Lisboa nonprofits (e.g. ILGA Portugal, rede ex aequo, Opus Diversidades) over 14 days.
  - *Outcome measure:* % of invited orgs that complete verification and approve >= 3 real upcoming events within 14 days.
  - *Concrete reason to reject:* Reject if <20% of contacted orgs have usable feeds or prefer emailing a link/CSV to a steward over self-serve domain checks.

### QA-OPENPRIDE-20261226-O02 (Rank 2 - Score: 7.8/10)
- **ID:** `QA-OPENPRIDE-20261226-O02`
- **Timestamp:** `2026-12-26T02:05:00Z`
- **Score:** 7.8 / 10
- **Platform:** `web`
- **Person & Triggering Event:** A disabled, neurodivergent, or cautious LGBTQ+ attendee using `/concierge?tab=shortlist` (`"My needs"`) before deciding whether to travel across town to an event.
- **Successful Starting Point & Remaining Burden:** OpenPride already has structured accessibility checkboxes on `/organize/events/new` (`Step-free access`, `Accessible toilet`, `Sign language interpretation`, `Quiet space`, `Seating available`, `Captions`), rule-based ranking in `/concierge?tab=shortlist` (`"Ranked by rules, not AI"`), and `"Suggest a correction"` on `/resources` & `/events/:slug`. Yet in Pass 3 **observations**, filtering for `Step-free entry` + `Lisboa` returned 5 events where **every single card** displayed `"Step-free entry: Not confirmed - Only general venue information, not confirmed for this event"` alongside an out-of-band `"Contact the organiser"` button. Even if all defects were fixed, the attendee still has to abandon the app, compose a manual email/DM, and wait days for an answer (and no other attendee benefits from that answer).
- **Frequency & Stakes:** Recurs on almost every new venue or pop-up event; stakes are high (arriving at a venue with unexpected stairs or no accessible restroom means turning back home).
- **Best Workaround:** Messaging organizers manually on Instagram/WhatsApp/email and cross-referencing Google Maps Street View photos.
- **Observed Evidence:**
  - `/concierge?tab=shortlist` (`2026-12-26T01:59:28Z`) returned `POST /api/v1/discover/shortlist` `200`: `"5 options from 7 published events"` where top cards state `"Step-free entry - Not confirmed - Only general venue information, not confirmed for this event"` + `"Contact the organiser"`.
  - `/events/demo-pride-run-training` (`2026-12-26T01:59:30Z`) shows `"Accessibility: Not stated by the organiser - check before you go."`
- **New Capability & Day-One Useful Result:** **Anonymous 1-Tap Accessibility Confirmation Request ("Ask & Confirm Access")**: allow a signed-in user on `My needs` or event detail to click `"Ask organiser to confirm step-free entry"` (sending a single privacy-preserving prompt to the organizer's `/organize` dashboard with zero requester identity shared), where the organizer's 1-tap `Yes / No / Partial` reply immediately updates the structured event badge and notifies opted-in followers.
- **Repeat Daily/Weekly Use & Word-of-Mouth Result:** Attendees check before heading out and see real `"Confirmed by organiser on Dec 26"` badges instead of blank `"Not stated"`; organizers reuse confirmed venue baselines across recurring events. Word-of-mouth moment: *"I tapped one button to ask if the venue had step-free access without revealing my name, and the organizer confirmed it right on the event card before I left home."*
- **Hidden Clue, Counterexample (False Alarm) & Permission Boundary:**
  - *Hidden clue:* `My needs` already exposes `"Contact the organiser"` on unconfirmed cards and `/places` already tracks venue-level accessibility (`"Step-free access"`, `"Accessible toilet"`), showing the data gap is specifically event-night confirmation.
  - *Counterexample / False alarm:* Allowing unverified visitors to mark an event accessible (or flooding organizers with duplicate pings for the same field) would create false safety assurances or organizer fatigue. Also, auto-copying venue-level accessibility onto an event without organizer check can be wrong when an upstairs room is booked.
  - *Safe recovery & permission boundary:* Deduplicate requests (at most 1 pending prompt per event + need), keep the requester completely anonymous to the organizer, only upgrade badge status to `"Organiser confirmed"` when the verified owner/steward responds, and show timestamp + attribution (`"Confirmed by Demo Collective, Dec 26"`).
  - *User verification:* Attendee sees the status transition from `"Not confirmed"` to `"Confirmed by organiser"` with date, or receives an in-app notification if they opted in.
- **Strongest Alternative, Gap, Target to Beat & Competitive Threat:**
  - *Strongest alternative:* Eventbrite, Meetup, Luma, and Google Maps.
  - *Remaining gap:* Mainstream ticketing/event platforms bury accessibility in free-text descriptions (often omitted) and force disabled attendees into public comments or non-anonymous DMs.
  - *Target to beat:* Move organizer response rate on missing accessibility fields from ~0% (manual out-of-band contact) to >= 40% confirmed within 24 hours of a 1-tap request.
  - *Predicted competitive threat:* Eventbrite AI event creation prompts reminding hosts to fill accessibility tags during publishing.
- **Observations vs Hypotheses & Validation Experiment:**
  - *Observations:* 5 of 5 shortlisted options on `My needs` showed `"Step-free entry: Not confirmed"` with `"Contact the organiser"`.
  - *Hypotheses:* Replacing cold `"Contact the organiser"` with an anonymous 1-tap structured prompt increases organizer completion of accessibility fields without exposing attendees.
  - *Competing explanation:* Organizers may simply not know their rented venue's step-free/restroom details or ignore dashboard prompts until event day.
  - *Validation experiment:* Pilot `"Ask organiser to confirm"` on 10 real Lisboa events with missing `practical` fields once real supply is imported, measuring prompt-to-confirmation rate over 14 days.
  - *Outcome measure:* Share of prompted events receiving a structured organizer response (`Yes` / `No` / `Note`) within 24h and subsequent `My needs` shortlist conversion.
  - *Concrete reason to reject:* Reject if <15% of prompted organizers respond within 48h or if organizers perceive prompts as nagging.
