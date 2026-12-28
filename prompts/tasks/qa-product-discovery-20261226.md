# openpride.run | QA Verification & Core Product Discovery (2026-12-26)

STATUS: pending
OWNER: none
UPDATED: 2026-12-28T01:31:59Z
DONE: All defects from both passes are fixed. O01 is live: a group shows it runs its website (#564) and can try its calendar before submitting it (#568). O02 is live, also from My needs: people ask the organiser to confirm a missing access detail (#558, #561). Empty Organisations and Places pages show real support organisations (#562). Notes for when AI is off are in plain words (#569). Live: dev fc3907353f63a9ec505f374806d2482c345a5189, production 97df3991011c4fc184f8b517ff1b35418a70b685.
NEXT: Bring access questions, website proof and the calendar preview to the iPhone app.
BLOCKER: none
REF: https://dev.openpride.run https://dev.openpride.run/readyz https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-17.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/real-data-lisboa-2026-12-18.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/clients-premium-2026-12-18.md https://github.com/open-group-ai/prompts/tree/main/findings/openpride.run https://github.com/open-group-ai/openpride/pull/520 https://github.com/open-group-ai/openpride/pull/521 https://github.com/open-group-ai/openpride/pull/525 https://github.com/open-group-ai/openpride/pull/527 https://github.com/open-group-ai/openpride/pull/529 https://github.com/open-group-ai/openpride/pull/531 https://github.com/open-group-ai/openpride/pull/532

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
---

## Fresh QA Verification & Core Product Discovery (2026-12-26 Pass R3)

### Pre-Timer Context, Fresh Scope & Environment

- **Target Tested (Dev Only):** `https://dev.openpride.run` (`GET /readyz`: `ok: true`, `env: "development"`, `revision: "f9640faa35c93303f9a574bd08a0cfbb30d824f3"`, `builtAt: "2026-12-27T02:51:40Z"`, `db: "ok"`, migrations `0001_init.sql` through `0051_ilga_import.sql`). Production (`https://openpride.run`) was NEVER touched.
- **Execution Environment:** Isolated Playwright Chromium runs on `master-execute` (RAM check: `49,736 MiB` available of `128,765 MiB`, `38.6%` free) with ephemeral browser profiles (`/tmp/qa-r3-openpride-run-*`, removed after each pass) and live Xvfb Chromium for the shared Chrome extension (`v1.15.66`, unpacked at `/home/ubuntu/qa-op-20261226-r3/chrome-ext-dev-unpacked`, `openpride` module). Evidence stored on `master-execute:/home/ubuntu/qa-op-20261226-r3/evidence/openpride.run/`.
- **Fresh Scope Selected:** Prior Dec 26 runs tested revision `ae811ad0` (Dec 18 build). Pass R3 tested the newly deployed `f9640faa` revision covering PRs `#520`, `#525`, `#527`, `#529`, `#531`, and `#532`, using fresh roles (`member`, `organizer`, `moderator`, `admin`) and untested journeys: Discover Back/Reload privacy-preserving filter restoration, unknown route 404 handling, `/cities/lisboa` cancelled exclusion, `/resources` status and save persistence, `/discover?real=true` saved search and empty-city suggestions, `/concierge` multi-city and plain-sentence answers, `/me/inbox` `.ics` upload into `/me/plans/:id`, cross-role safer plan invite revocation and plan deletion, `/me/privacy` complete JSON export, `/places` and `/community` exploration, mobile `390x844` layout, `moderator` vs `admin` boundary checks, live Chrome extension `v1.15.66` paste edge cases, and native iOS/Android CI availability checks.

### Refreshed Competitive Benchmark (Pre-Timer Research, Accessed 2026-12-26 / 2026-12-27)

| Category | Product | Evidence & Positioning (Published Claims vs Observed) | Pricing & Model |
|---|---|---|---|
| **Strongest Competing Product (Queer Community & Events)** | **Lex** ([lex.lgbt](https://lex.lgbt)) & **HER** ([weareher.com](https://weareher.com)) | **Published claims & reviews:** Lex offers text-first queer local feeds, groups, and events; users praise low-pressure text format while noting app bugs and thin coverage outside big cities. HER is a large queer dating and event app; following Match Group acquisition, users frequently cite strict automated bans, bot sweeps, and photo-ID verification privacy concerns (Trustpilot reviews). | Lex: free core browsing/posting; optional Lex Plus. HER: free tier; Gold/Platinum ~$7.50/mo annual up to $14.99-$31.99/mo. |
| **Strongest Queer Directory Substitute** | **Everywhere Is Queer (EIQ)** ([everywhereisqueer.com](https://www.everywhereisqueer.com), App Store/Play reviews) | **Published claims & reviews:** Free global interactive map of queer-owned businesses and community hubs (4.5+ stars), emphasizing travel discovery and not selling user data, though rural coverage is thinner and it lacks multi-stop group outing plans or event ticketing. | Free map and community groups; optional business listing tiers. |
| **Emerging Challengers (Modern Event & Social Planning)** | **Luma** ([lu.ma](https://lu.ma)) & **Partiful** ([partiful.com](https://partiful.com)) | **Published claims:** Luma leads modern recurring community calendars with unlimited free events, email/SMS/WhatsApp reminders, and public discovery. Partiful dominates casual social gatherings with animated link RSVPs, text blasts, and neighborhood "Peek" previews, but lacks permanent group hubs or civic directories. | Luma: $0 base (5% fee on paid tickets + Stripe); Luma Plus $59/mo annual ($69/mo monthly, 0% platform fee, API/Zapier). Partiful: $0 free events; Partiful Plus ~$4.99/mo; paid tickets ~10% + $2.00. |
| **Adjacent Platform Services** | **Apple Invites** ([apple.com](https://www.apple.com)), **Instagram Broadcast Channels** ([instagram.com](https://www.instagram.com)), **WhatsApp Communities** | **Published claims:** Apple Invites (launched Feb 2025, adding interactive polls through 2025-2026) lets iCloud+ hosts share cross-platform web RSVP links (`icloud.com/invites`) with shared photo albums and playlists. Instagram Broadcast Channels deliver direct, algorithm-free event alerts into followers' DMs. WhatsApp Communities organize end-to-end encrypted announcement and subgroup chats. | Apple Invites: included with iCloud+ (guests free on web). Instagram & WhatsApp: free software funded by Meta's broader ecosystem. |
| **Best Real Workaround** | **Google Maps Shared Lists + WhatsApp Group Chat + Nonprofit Web Pages** | **Observed & published:** Local residents and travelers pin cafés/bookshops in Google Maps, paste links from ILGA Portugal or Instagram into WhatsApp, and track times manually. High coordination friction and Google/Meta tracking exposure. | $0 software cost; high manual effort and weak privacy. |

- **Concrete Job & Realistic Exception:**
  - *Job:* A Lisboa local or weekend visitor wants to plan a safe, alcohol-free Saturday outing combining a queer-run café or bookshop from `/places` with an upcoming community event, share a private revocable invite link with friends, and keep the stop details offline without exposing their identity to Google Maps or Meta trackers.
  - *Exception:* A city's real public event feed currently has 0 upcoming events (observed on `dev.openpride.run/discover?real=true&city=Lisboa` and `/admin` Overview), or a friend shares an event link copied from WhatsApp/Discord formatting or an external nonprofit webpage not yet listed on OpenPride.
- **Benchmark (Effort / Cost / Reliability / Result):**
  - *Workaround (Google Maps + WhatsApp + manual links):* Effort: 10-20 min switching across 3-4 apps and re-sharing updates. Cost: $0 cash, high ad/location tracking cost. Reliability: moderate for static places, poor for schedule updates and unconfirmed accessibility.
  - *OpenPride observed (`dev.openpride.run`, rev `f9640faa`):* Effort: <2 min for `.ics` capture into a dated plan, privacy-first numbered-participant invite, and safe link-only revocation; zero cost and zero tracking. However, `/places` cannot feed `/me/plans` in one tap, `/discover?real=true` loops empty city suggestions, and Chrome extension `v1.15.66` still rejects Markdown/WhatsApp-formatted links.
- **Plausible Future Entrant / Platform Shift & Signal (Forecast):**
  - *Forecast:* Platform-native group planning (Apple Invites + Apple Maps, WhatsApp Communities + Events, Instagram Broadcast Channels) and private-equity/conglomerate consolidation of queer social apps (Match Group acquiring HER; Bumble acquiring Geneva and entering its Oct 2026 Ithaca take-private deal; Meetup raising organizer subscriptions to $29.99-$55/mo under Bending Spoons) will pull casual single-event RSVPs into OS/chat wallets while leaving privacy-conscious LGBTQ+ locals and travelers underserved for trusted, non-dating neighborhood itineraries and community calendars.

---

### Three Consecutive Timed Active Passes (All <= 5 Active Minutes)

- **Pass 1 (Desktop Web `1440x900` + Homepage, Guest):**
  - `start_utc`: `2026-12-27T15:39:57.897Z` | `end_utc`: `2026-12-27T15:40:48.825Z` (`51s` active).
  - Tested `/` (0 broken images, 0 horizontal overflow), `/nonexistent-qa-route-404` (real HTTP `404` + clean page), `/discover` privacy-preserving search (`q="pride"`) + Filters drawer (`Family-friendly`, `Alcohol-free`) + `Escape` close + navigate to `/events/demo-pride-run-training` + browser `Back` + `Reload` (all restored via `history.state.usr.filters` with zero URL query leakage), `/cities/lisboa` (zero cancelled events), `/events/fx-cancelled-gathering`, `/concierge` multi-city (`"events in Lisboa or Porto"`), no-preposition (`"sober events Lisbon"`), empty-reason (`"step-free wheelchair events in Lisboa"` -> `"I found no matching events in Lisboa. Without confirmed accessibility: 6."`, zero en dashes), `Concierge` nav active highlight, `/concierge?tab=needs`, `/me/saved-searches` redirect, `/resources`, `/community`, `/news`, `/organizations`, `/places`.
  - Console errors: `1` (expected HTTP 404 on intentional `/nonexistent-qa-route-404` probe) | Page errors: `0` | Unexpected HTTP >= 400: `0`.
- **Pass 2 (Desktop `1440x900` `member` + Mobile `390x844` `organizer` Cross-Role & Verification Pass):**
  - `start_utc`: `2026-12-27T15:42:19.956Z` | `end_utc`: `2026-12-27T15:43:32.569Z` (`73s` active).
  - Signed in as `member` from `/places` via header `"Sign in"` (captured D03 return-URL drop) and concurrently as `organizer` at `390x844` mobile (0 HTTP 429s). Verified `/me/saved-searches` -> `/me/saved`, `/resources` Save + `/me/saved` persistence, `/discover?real=true&city=Lisboa` private alert creation (`scope.real: true`, `matches: 0`, reload active indicator, clean Delete) AND caught empty-city ping-pong (`Porto (2)` -> `0` events -> `Lisboa (9)`), `/events/fx-cancelled-gathering` hiding Save/RSVP, `/me/inbox` single `<main>` + `.ics` localized date/timezone -> `/me/plans/:id` with proper date header and separate venue, `/me/privacy` complete `17,979`-byte JSON export (42 sections, zero secret/hash keys), mobile `390x844` `0` horizontal overflow across 6 routes (`/`, `/discover`, `/concierge`, `/organize`, `/organize?calendar=1`, `/places`), `/organize` city/country cards and verification instructions, `/places/demo-arco-books` detail, and `/community` Groups tab.
  - Console errors: `0` | Page errors: `0` | HTTP >= 400: `0`.
- **Pass 3 (Live Chrome Extension `v1.15.66` under Xvfb + Cross-Role Safer Plan Revoke/Delete + `moderator` & `admin` Boundaries + Native CI Check):**
  - `start_utc`: `2026-12-27T15:44:59.768Z` | `end_utc`: `2026-12-27T15:45:44.488Z` (`45s` active).
  - Loaded unpacked `v1.15.66` in headed Chromium under `xvfb-run -a` (`extId: aceijljhphmeahifbfebepkfblhkdpbm`), verified `schema.org/Event` JSON-LD on `/events/demo-pride-run-training`, tested 6 paste inputs in `#app-openpride` (confirming tracker stripping, plain invite acceptance, Zoom/localhost refusal, and catching Markdown + WhatsApp bold link rejections), and inspected `/capture?via=chrome#url=...`. Completed cross-role plan test on `/me/plans/64c5a134-ecd2-4b91-b70b-b6135052494d`: inspected `"Suggest"` modal (confirming `Event | Place | Note or time slot | Travel` tabs), created invite link, verified accurate guest privacy copy (`"You join as a numbered participant. Your name and whether you are going stay hidden until you choose to show them."`), joined as `organizer`, clicked `"Revoke"` as `member` and verified confirmation dialog (`"Also remove the 1 person who joined with it"` unchecked by default), confirmed link-only revocation kept `organizer` in the plan while revoking the link (`"This invite was revoked"`), then deleted the plan via confirmation dialog. Verified `moderator` vs `admin` tab boundaries on `/admin` and checked `openpride-ios` / `openpride-android` repo and CI status.
  - Console errors: `0` | Page errors: `0` | HTTP >= 400: `0`.

---

### Prior Defects Independently Verified Fixed (on rev `f9640faa`)

- `QA-OPENPRIDE-20261226-D01`: **VERIFIED_FIXED** (`POST /api/v1/me/saved-searches` persists `"real": true`, reports `0 upcoming matches now` with `"Listings: Real only"`, and shows active alert on reload).
- `QA-OPENPRIDE-20261226-D02` & `OP-WEB-20261226-01`: **VERIFIED_FIXED** (`0` HTTP `429` responses across 4 roles and concurrent write operations from `master-execute`).
- `QA-OPENPRIDE-20261226-D03`: **VERIFIED_FIXED** (`/resources` no longer displays contradictory `"Unverified"` above `"Checked"`).
- `QA-OPENPRIDE-20261226-D04`: **VERIFIED_FIXED** (`/organize` cards display `Lisboa, PT · Demo Collective`; `/organize?calendar=1` explains hand-verification and provides `"Contact support"`).
- `QA-OPENPRIDE-20261226-D05`: **VERIFIED_FIXED** (`/me/saved-searches` routes cleanly to `/me/saved` when authenticated and `/signin?next=%2Fme%2Fsaved` when logged out).
- `OP-WEB-20261226-02`: **VERIFIED_FIXED** (`.ics` inbox cards render localized dates with explicit time zone and create dated `/me/plans/:id` plans with structured venue cleanly separated).
- `OP-WEB-20261226-03`: **VERIFIED_FIXED** (`/cities/lisboa` lists published events only with zero cancelled events).
- `OP-WEB-20261226-04`: **VERIFIED_FIXED** (`/events/fx-cancelled-gathering` hides Save/Passport/RSVP; `/plan-invites/:token` accurately states default numbered-participant hidden-attendance privacy).

---

### Untested Areas & Access Gaps (Reported Honestly)

- **Native iOS (`open-group-ai/openpride-ios`):** `untested`. Default branch `develop` (`f58ad1e`, last commit `2026-12-18`) has `0` GitHub Actions workflow runs (`gh run list` returned no runs), and Mac48 personal simulator/UI control is out of scope. Never inferred from web.
- **Native Android (`open-group-ai/openpride-android`):** `untested`. Default branch `develop` (`3ae29f5a`, `2026-12-27`) has passing CI (`ci` run `52128527656`, `2026-12-27T15:14:44Z`), but no matching OpenPride dev APK or OpenPride AVD exists in `/home/ubuntu/.android/avd` on `master-execute`. Never inferred from web.
- **Admin `Sources` (PR #525 ILGA import UI) & `Integrations` (`QA-OPENPRIDE-WEB-20261217-03` `<pre>` check):** `untested` interactively in Pass 3 because the generic link selector matched header/footer `"Support resources"` instead of an admin tab, navigating away before clicking `Integrations`.
- **Event Attendee Change Notice (PR #527):** `untested` interactively to avoid editing shared demo events owned by `organizer` without guaranteed state restoration.
- **Helper CLI `stage-op-cred`:** Required explicit `--vault n3e7eifweuyfu3why6zh3m4nqe` via `op item get` under the 1Password service account token to stage dev demo credentials onto `master-execute`.

---

### 1. Verified Capabilities (Pass R3)

| Section | Role | Platform | Scenario | Result | Proof |
|---|---|---|---|---|---|
| Landing (`/`) & 404 | Guest | `homepage` / `web` | Hero integrity, 0 broken images, 0 overflow (`1440` & `390`), unknown URL returns HTTP `404` | `passed` | `p1_01_homepage.png`, `pass1_report.json` (`brokenImgs: []`, `overflowX: false`, `/nonexistent-qa-route-404` -> `404` `"Page not found"`). |
| Discover Back/Reload & Escape | Guest | `web` | Type `"pride"`, open Filters, toggle `Family-friendly` + `Alcohol-free`, press `Escape`, open event, click `Back` and `Reload` | `passed` | `p1_02_discover_filtered.png`, `pass1_report.json`: drawer closed on `Escape`, URL stayed `/discover`, both `q` and filters restored on `Back` and `Reload` via `history.state.usr.filters`. |
| Discover `real=true` & Alerts | `member` | `web` | Create/reload/delete `real=true` private alert; test `"Other cities with events"` suggestion | `partial` | Alert lifecycle passed (`scope.real: true`, `matches: 0`, reload active indicator, clean Delete), but `"Other cities with events"` loops empty `Porto (2)` <-> `Lisboa (9)` (see `D01`). |
| City Hub & Cancelled Event | Guest & `member` | `web` | `/cities/lisboa` excludes cancelled events; `/events/fx-cancelled-gathering` hides Save/Passport/RSVP | `passed` | `p1_03_cities_lisboa.png` (`hasCancelledWord: false`); `pass2_report.json` (`hasSaveOrGoing: false`). |
| Support Resources & `/me/saved-searches` | `member` | `web` | Single status check, Save resource -> `/me/saved` persistence, `/me/saved-searches` routing | `passed` | `p1_04_resources.png`, `pass2_report.json`: `"Unverified"` gone, Save -> `"Saved"` persisted on `/me/saved` with `0` `429`s, `/me/saved-searches` opened `/me/saved`. |
| Pride Concierge | Guest | `web` | Multi-city query, no-preposition query, accessibility empty reason, plain sentence without en dashes, nav highlight, `?tab=needs` | `passed` | `p1_07_concierge_chat.png`, `pass1_report.json`: Lisboa+Porto returned both cities; `"sober events Lisbon"` matched Lisboa; `"step-free wheelchair events in Lisboa"` returned `"Without confirmed accessibility: 6."` with `hasEnDash: false`; `aria-current="page"` on Concierge only; `?tab=needs` selected `"My needs"`. |
| Private Inbox `.ics` -> Plan | `member` | `web` | Single `<main>`, upload `.ics`, verify localized time/zone, click `"Plan"`, verify date header and separated venue | `passed` | `p2_03_inbox_ics.png`, `p2_04_inbox_to_plan.png`: `mainCount: 1`, `Jan 15, 2027, 07:00 PM to 09:00 PM (UTC)`, plan header `Friday, January 15, 2027`, venue cleanly separated. |
| Safer Plan Invite Revoke & Plan Delete | `member` + `organizer` | `web` | Create invite link, verify guest copy, join as `organizer`, revoke link only (keeping joined member), verify link rejected, delete plan | `passed` | `p3_05_invite_guest_copy.png`, `p3_06_safer_revoke_dialog.png`, `p3_07_delete_plan_dialog.png`: dialog checkbox unchecked by default, `orgStillHasPlanAccess: true`, revoked link shows `"This invite was revoked"`, `"Delete plan"` confirmed and returned to `/me/plans`. |
| Privacy Data Export | `member` | `web` | Click `"Export data"` on `/me/privacy`, inspect downloaded JSON keys and secret hygiene | `passed` | `p2_08_privacy_member.png`, `pass2_report.json`: downloaded `17,979` bytes covering 42 sections including `private_inbox`, `captures`, `passkeys`, `linked_identities`, `organizations`, `volunteer_signups`, `plan_decision_answers`; `hasSecretOrHashKeys: false`. |
| Organize Dashboard & Mobile `390x844` | `organizer` | `web` | Mobile layout across 6 routes, `/organize` city/country cards, `/organize?calendar=1` verification guidance | `passed` | `p2_09_mobile_organize.png`, `p2_10_mobile_organize_cal.png`: `overflowX: false` (`scrollW: 390`) on all 6 routes; cards show `Lisboa, PT · Demo Collective`; unverified org shows manual verification steps + `"Contact support"`. |
| Role Boundaries (`/admin`) | `moderator` & `admin` | `web` | Verify `moderator` sees moderation/content tabs only while `admin` sees full ops tabs | `passed` | `p3_08_moderator_admin_boundary.png`, `p3_09_admin_overview.png`: `moderator` limited to 9 content/moderation tabs; `admin` exposes all 23 operational tabs. |
| Shared Chrome Extension `v1.15.66` | Guest | `chrome-extension` | Live Xvfb Chromium load, JSON-LD event check, tracker stripping, plain invite, private/meeting refusal, Markdown & WhatsApp formatted links, `/capture` landing | `partial` | `p3_01_ext_popup_openpride.png`, `p3_02_ext_tracking_stripped.png`, `p3_02b_ext_markdown_case.png`, `p3_03_capture_landing.png`: tracker stripping (`2 trackers removed`), plain invite, Zoom/localhost refusal, and `/capture` landing passed; Markdown and WhatsApp bold links rejected (see `D02`). |
| Native iOS App | N/A | `ios` | Interactive simulator / runner check | `untested` | `open-group-ai/openpride-ios` (`develop` `f58ad1e`, 2026-12-18) has 0 CI runs; personal Mac48 simulators out of scope. |
| Native Android App | N/A | `android` | Interactive emulator / APK check | `untested` | `open-group-ai/openpride-android` (`develop` `3ae29f5a`) CI run `52128527656` passed, but no OpenPride dev APK or AVD on `master-execute`. |

---

### 2. Functional Defects (Pass R3 - Strictly Non-Cosmetic)

#### QA-OPENPRIDE-20261226R3-D01
- **ID:** `QA-OPENPRIDE-20261226R3-D01`
- **Timestamp:** `2026-12-27T15:42:46Z`
- **Priority:** P2
- **Status:** fixed
- **Platform:** web
- **Location:** `https://dev.openpride.run/discover?real=true&city=Lisboa` and `https://dev.openpride.run/discover?city=Porto&real=true` (`GET /api/v1/cities` called without `?real=true`)
- **Scenario:** A visitor or signed-in member opens Discover in real-listings mode (`real=true`) for Lisboa where `0` real events exist, sees `"Other cities with events: Porto (2)"`, and clicks `Porto (2)`.
- **Expected:** When `real=true` is active in Discover, the empty-state city switcher should query `GET /api/v1/cities?real=true` (which PR #520 already fixed server-side to exclude demo events) and hide cities with `0` real upcoming events.
- **Actual:** Discover calls `GET /api/v1/cities` without `?real=true`, returning demo event counts (`Lisboa: 9`, `Porto: 2`). On `/discover?real=true&city=Lisboa`, the empty state suggests `"Other cities with events: Porto (2)"`. Clicking `Porto (2)` opens `/discover?city=Porto&real=true`, which shows `"No events match these filters"` (`0` events) and immediately suggests `"Other cities with events: Lisboa (9)"`, trapping users in an infinite empty-city ping-pong loop.
- **Steps to Reproduce:**
  1. Visit `https://dev.openpride.run/discover?real=true&city=Lisboa`.
  2. Observe `"No events match these filters"` followed by `"Other cities with events: Porto (2)"`.
  3. Click `Porto (2)` and observe `/discover?city=Porto&real=true` showing `"No events match these filters"` and `"Other cities with events: Lisboa (9)"`.
- **Evidence:** `pass1_report.json` (`GET /api/v1/cities` returning `Lisboa: 9, Porto: 2`), `pass2_report.json` (`d01_and_real_porto.portoSuggestionCheck`: `url: "https://dev.openpride.run/discover?city=Porto&real=true"`, `eventCount: 0`, `hasNoEventsMsg: true`), screenshot `p2_02_real_porto_after_suggestion.png`.
- **Impact:** Misleads real-mode users with phantom demo counts and creates a dead-end loop between empty city pages.
- **Proposed Correction:** Pass `real=true` to `GET /api/v1/cities` whenever Discover is in `real=true` mode, and suppress the `"Other cities with events"` block when no other city has real upcoming events.

#### QA-OPENPRIDE-20261226R3-D02
- **ID:** `QA-OPENPRIDE-20261226R3-D02`
- **Timestamp:** `2026-12-27T15:45:09Z`
- **Priority:** P2
- **Status:** fixed
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.15.66` dev unpacked build: `src/apps/openpride/url.js:50-72`, `fromSharedText`) exercised live in Xvfb Chromium (`extId: aceijljhphmeahifbfebepkfblhkdpbm`)
- **Scenario:** User opens the OpenGroup AI extension popup, selects OpenPride (`Save an event`), and pastes real-world event shares containing one public HTTPS URL wrapped in Markdown (`"Check out [Lisboa Queer Film](https://example.org/queer-film) tonight!"`) or WhatsApp bold asterisks (`"Join us: *https://ilga-portugal.pt/centro-lgbti/* at 19:00"`).
- **Expected:** Both single-URL public event shares are cleanly unwrapped, validated against `linkPolicy.js`, displayed for review, and enable `#pride-go` (`"Continue in OpenPride"`).
- **Actual:** Both inputs are rejected with `"Include one link starting with https://"` and leave `#pride-go` disabled (`goDisabled: true`). Although PR #532's changelog referenced extension fixes in `open-group-ai-chrome-extension#419`, the active `v1.15.66` dev build still fails on `[label](https://...)` tokens (previously reported in `OP-EXT-20261226-01`) as well as `*https://...*` / `_https://..._` WhatsApp emphasis wrappers.
- **Steps to Reproduce:**
  1. Load `/home/ubuntu/qa-op-20261226-r3/chrome-ext-dev-unpacked` (`v1.15.66`) in Chromium and open `chrome-extension://<id>/src/popup.html`.
  2. Select `OpenPride` (`Save an event`).
  3. Paste `"Check out [Lisboa Queer Film](https://example.org/queer-film) tonight!"` or `"Join us: *https://ilga-portugal.pt/centro-lgbti/* at 19:00"` into the paste box.
  4. Observe error `"Include one link starting with https://"` and disabled `"Continue in OpenPride"` button.
- **Evidence:** `pass3_report.json` (`chrome_extension.pasteCases`: `markdown_link_op_ext_01` `goDisabled: true`, `whatsapp_bold_url` `goDisabled: true`), screenshots `p3_01_ext_popup_openpride.png` and `p3_02b_ext_markdown_case.png`.
- **Impact:** Breaks the primary paste-and-save companion workflow for event links copied from Discord, Slack, Reddit, Notion, and bold-formatted WhatsApp announcements.
- **Proposed Correction:** Update `fromSharedText` in `src/apps/openpride/url.js` (and rebuild the dev extension bundle beyond `v1.15.66`) to unwrap Markdown `[text](https://...)` links and paired formatting markers (`*...*`, `_..._`, `~...~`, `` `...` ``) before enforcing `^https://`, with unit tests covering both cases.

#### QA-OPENPRIDE-20261226R3-D03
- **ID:** `QA-OPENPRIDE-20261226R3-D03`
- **Timestamp:** `2026-12-27T15:42:28Z`
- **Priority:** P3
- **Status:** fixed
- **Platform:** web
- **Location:** Header `"Sign in"` link on public pages (reproduced from `https://dev.openpride.run/places` -> `https://dev.openpride.run/signin`)
- **Scenario:** A logged-out visitor browsing `/places` clicks `"Sign in"` in the top header to sign in and save venues or continue browsing.
- **Expected:** Consistent with PR #527 (`"Sign-in returns to the exact place on the page"`), clicking header `"Sign in"` from `/places` should carry the current location (`?next=%2Fplaces`) and return the signed-in user to `/places`.
- **Actual:** Clicking header `"Sign in"` from `/places` navigates to bare `https://dev.openpride.run/signin` without a `next` parameter (unlike protected-route redirects such as `/me/saved-searches` -> `/signin?next=%2Fme%2Fsaved`), and completing password sign-in redirects to `https://dev.openpride.run/`, discarding the user's browsing context.
- **Steps to Reproduce:**
  1. While signed out, visit `https://dev.openpride.run/places`.
  2. Click `"Sign in"` in the top navigation bar and inspect the URL (`/signin` with no `next` parameter).
  3. Complete email/password sign-in and observe landing on `/` instead of `/places`.
- **Evidence:** `pass2_report.json` (`member_signin`: started at `/places`, `signinUrl: "https://dev.openpride.run/signin"`, `landedUrl: "https://dev.openpride.run/"`, `signedIn: true`), screenshot `p2_01_member_after_signin.png`.
- **Impact:** Visitors who sign in from `/places`, `/resources`, or `/community` lose their current page and must navigate back manually.
- **Proposed Correction:** Include the current relative path + search + hash as `?next=...` on the header `"Sign in"` link (for non-auth routes) so voluntary sign-in returns users to the exact page they were reading.

---

### 3. Core Product Opportunities (Pass R3 - Ranked, Fresh Evidence-Backed Needs)

*(Note: Strictly excludes UI polish, defect repairs, and prior opportunities already logged in O01/O02 and OP-OPP-01/02. Both needs below remain even if every defect above is fixed.)*

#### QA-OPENPRIDE-20261226R3-O01 (Rank 1 - Priority: P1 - Evidence Strength: strong)
- **ID:** `QA-OPENPRIDE-20261226R3-O01`
- **Timestamp:** `2026-12-27T15:46:00Z`
- **Priority:** P1
- **Status:** partly built (#543)
- **Platform:** web (with mobile parity)
- **Location:** `https://dev.openpride.run/places/:slug` and `https://dev.openpride.run/me/plans/:id`
- **Title:** One-Tap "Add to Plan" on Place Pages & Opt-In Nearby Verified Places Drawer inside Plans
- **Person & Triggering Event:** A queer traveler visiting Lisboa or Porto for a weekend, or a local resident hosting friends for a Saturday evening (coffee at a queer-run café -> browsing a queer bookshop in Príncipe Real -> attending an evening community event).
- **Successful Starting Point:** OpenPride already provides a curated, source-verified City Graph at `/places` (`Demo: Arco Books`, `Demo: Rainbow Garden Café`, neighborhood links `Located in: Príncipe Real`, `Nearby: Demo: Rainbow Garden Café`, `Checked accessibility only` filter) AND `/me/plans/:id` ALREADY supports `Place` as a first-class stop type inside `"Suggest to the group"` (`Event | Place | Note or time slot | Travel`) alongside `Next stop`, `Directions`, and `"Save for offline use"`.
- **Remaining Burden:** Even with zero defects, `/places/:slug` offers ONLY `"Copy link"`, `"Save to Passport"`, and `"Suggest a correction"` with ZERO `"Add to plan"` action. A user who discovers an LGBTQ+ bookshop or café on `/places` cannot start or append to an outing plan from that page; they must leave `/places`, open `/me/plans`, click `"Suggest"`, switch to the `Place` tab, and search again by name, with no visibility of nearby venues around a scheduled event stop.
- **Frequency & Stakes:** Every weekend outing, Pride day, or city trip involves 2 to 4 stops (food/coffee + cultural space + event), and `/places` is evergreen inventory even during quiet weeks when `/discover?real=true` has 0 upcoming events. Leaving Places disconnected from Plans sends users back to Google Maps Saved Lists and WhatsApp.
- **Best Workaround:** Saving venues in a shared Google Maps list (exposing sensitive venue history to Google's ad profile) and pasting external links into WhatsApp alongside event times.
- **Observed Evidence (strictly separated from hypotheses):**
  - *Observed:* `/places/demo-arco-books` (`p2_11_place_detail.png`, `pass2_report.json`) renders `Located in: Príncipe Real`, `Nearby: Demo: Rainbow Garden Café`, `Opening hours not verified. Check with the place before you go.`, `"Copy link"`, `"Save to Passport"`, and `"Suggest a correction"`, with zero `"Add to plan"` button.
  - *Observed:* `/me/plans/64c5a134-ecd2-4b91-b70b-b6135052494d` `"Suggest"` modal (`p3_04_plan_suggest_modal.png`, `pass3_report.json`) exposes 4 tabs: `Event`, `Place`, `Note or time slot`, `Travel`.
  - *Observed:* `/discover?real=true&city=Lisboa` (`p1_05_discover_real_lisboa.png`) and `/admin` Overview (`p3_09_admin_overview.png`) show `0` real upcoming events today, making evergreen verified Places a vital source of day-one planning utility.
- **New Capability & Day-One Useful Result:** Add a one-tap `"Add to plan"` button (append to an existing plan or start a new private plan) directly on every `/places/:slug` page alongside `"Save to Passport"`, plus an opt-in `"Browse nearby verified places"` drawer inside `/me/plans/:id` using OpenPride's existing City Graph `Nearby` / neighborhood relationships so a host can turn a single book club or café find into a complete 2-3 stop private outing in two taps.
- **Hidden Clue, Counterexample (False Alarm) & Safe Recovery / Permissions / User Verification:**
  - *Hidden clue:* `/places/:slug` already computes `Nearby` venue links (`Demo: Rainbow Garden Café`) and `/me/plans/:id` already accepts `Place` suggestions, proving the underlying City Graph and plan schema are already built on both sides.
  - *Counterexample (false alarm):* A group organizing an alcohol-free recovery circle, youth meetup, or sensitive support session would find unsolicited bar/club suggestions ("Grab drinks nearby!") unsafe or intrusive; recommending a venue with unverified opening hours as `"Open before your event"` could send attendees to a locked door.
  - *Safe recovery & permission boundary:* Never auto-insert venues or show unsolicited nightlife prompts; keep nearby browsing strictly opt-in (`"Browse nearby verified places"` click required); automatically suppress `Bar` and `Club` categories whenever a plan includes an `alcohol-free`, `family-friendly`, `youth`, or `support` stop; carry explicit provenance warnings (`"Opening hours not verified - check before you go"`, `"Accessibility not confirmed"`) onto every added Place stop; allow 1-click removal of any stop.
  - *User verification:* The user immediately sees the chosen Place appear in the plan's `Suggestions` list with its verified neighborhood, provenance note, and `Remove` control, included in `Export calendar` and `"Save for offline use"`.
- **Next Natural Repeat Occasion & Concrete Tell-a-Friend Benefit:**
  - *Repeat occasion:* Every weekend outing with friends, visiting queer guests, or weekend trip between Lisboa and Porto.
  - *Tell-a-friend benefit:* *"I built our entire Príncipe Real Saturday (bookshop, café, and evening meetup) in one private OpenPride link in 30 seconds without handing our location list to Google Maps."*
- **Strongest Alternative, Remaining Gap, Measurable Target & Predicted Threat:**
  - *Strongest alternative:* Everywhere Is Queer (free queer business map) + Google Maps Shared Lists + Partiful / Apple Invites.
  - *Remaining gap:* Everywhere Is Queer has no private group outing planner or offline stop mode; Google Maps ties LGBTQ+ venues to ad profiles; Partiful/Apple Invites focus on single events rather than verified queer neighborhood itineraries.
  - *Measurable target to beat:* Reach `>= 35%` multi-stop plans (`>= 2` stops) among active Lisboa/Porto plans and `>= 25%` completion rate within `< 20s` from clicking `"Add to plan"` on `/places/:slug` to a saved stop.
  - *Predicted competitive threat (with dated signal):* Apple Invites (launched Feb 2025, expanded with collaborative polls and Apple Maps integration in 2025-2026) and Google Maps AI list itineraries increasingly bundle place discovery with group sharing, while Match Group's ownership of HER and Bumble/Geneva's Oct 2026 take-private shift squeeze independent queer apps toward ad/subscription monetization.
- **Competing Explanation, Validation Experiment, Outcome Measure & Reason to Reject:**
  - *Competing explanation:* Visitors may use `/places` strictly as a quick address lookup (jumping straight to Apple/Google Maps) and prefer keeping `/me/plans` strictly for single-event RSVPs.
  - *Validation experiment:* Ship `"Add to plan"` on `/places/:slug` and the opt-in `"Browse nearby verified places"` drawer (with alcohol-free/support suppression) for 30 days once real Lisboa/Porto places and events are active.
  - *Outcome measure:* Share of signed-in `/places/:slug` views clicking `"Add to plan"` vs `"Save to Passport"`, plus 7-day repeat plan opens and `"Save for offline use"` / `"Export calendar"` usage on multi-stop plans.
  - *Explicit reason to reject:* Reject and remove the nearby drawer if `< 10%` of signed-in Place detail visitors click `"Add to plan"` over 30 days, or if `> 40%` of added Place stops are deleted before the outing date due to unverified opening hours.

#### QA-OPENPRIDE-20261226R3-O02 (Rank 2 - Priority: P2 - Evidence Strength: moderate)
- **ID:** `QA-OPENPRIDE-20261226R3-O02`
- **Timestamp:** `2026-12-27T15:46:00Z`
- **Priority:** P2
- **Status:** live on web (#550)
- **Platform:** web & chrome-extension
- **Location:** `https://dev.openpride.run/capture?via=chrome#url=...`, `/me/inbox`, and `/admin` (`Link saves` tab)
- **Title:** Opt-In Anonymous "Suggest for City Calendar" Nomination on Verified Public HTTPS Captures
- **Person & Triggering Event:** A local Lisboa or Porto member finds a public queer film night, book launch, or association workshop on a venue webpage, saves it using the OpenGroup AI Chrome extension (`"Save an event"` -> `/capture?via=chrome#url=...`), and sees `"This link does not match a verified OpenPride event yet. Sign in to create a private draft. The link stays private to your account and expires in 14 days."`
- **Successful Starting Point:** Pass 3 verified that the Chrome extension (`v1.15.66`) cleanly strips tracking parameters (`2 trackers removed` from `https://ilga-portugal.pt/centro-lgbti/?utm_source=instagram&fbclid=xyz999`), enforces strict `linkPolicy.js` refusal of private/meeting URLs (`zoom.us`, `localhost`), hands only the canonical public URL to `/capture`, AND `/admin` ALREADY has a human-reviewed `Link saves` workflow (`Unreadable link saves: 0`, `Link saves waiting: 0`).
- **Remaining Burden:** Even after fixing all defects, every external public URL clipped by a community member stays trapped as a 14-day private draft for that one account and never contributes to solving OpenPride's `0 real upcoming events` cold-start problem unless an admin separately finds and configures that host's feed.
- **Frequency & Stakes:** Recurs every time an early adopter clips an unlisted local public event via Chrome extension or `/capture`; stakes are high during city launches because an empty Discover feed prevents weekly return visits.
- **Best Workaround:** Members paste the event link into local WhatsApp/Telegram groups or Instagram Stories where it scrolls away, while OpenPride's public Discover stays empty.
- **Observed Evidence (strictly separated from hypotheses):**
  - *Observed:* Live Chrome extension capture (`p3_02_ext_tracking_stripped.png`, `p3_03_capture_landing.png`) sent `https://ilga-portugal.pt/centro-lgbti/` to `/capture`, which displayed `"This link does not match a verified OpenPride event yet. Sign in to create a private draft. ... The link stays private to your account and expires in 14 days."`
  - *Observed:* `/admin` Overview (`p3_09_admin_overview.png`) reports `Upcoming events: 0`, `Organisations: 0`, `Unreadable link saves: 0`, `Link saves waiting: 0` on `dev.openpride.run`.
- **New Capability & Day-One Useful Result:** On `/capture` (strictly for verified public HTTPS URLs passing `linkPolicy.js`, never plain-text invites or private links), offer an **unchecked-by-default** toggle: `"Also suggest this public page for OpenPride's city calendar (your account is not linked to the suggestion)"`. Opting in sends ONLY the stripped canonical HTTPS URL and city hint into `/admin` -> `Link saves` for human editorial verification and optional public listing.
- **Hidden Clue, Counterexample (False Alarm) & Safe Recovery / Permissions / User Verification:**
  - *Hidden clue:* `/admin` already exposes a dedicated `Link saves` queue (`Link saves waiting`) and the Chrome extension already separates public HTTPS event pages from private/meeting links client-side.
  - *Counterexample (false alarm):* A user may clip an unlisted underground house party, closed trans youth support page, or private Eventbrite link that uses HTTPS without an obvious token query parameter. Auto-submitting links by default or attaching the submitter's user ID would breach OpenPride's `"Never outs you"` promise and risk exposing private gatherings.
  - *Safe recovery & permission boundary:* Strictly opt-in (unchecked by default); unavailable for plain-text invites, `.ics` uploads, or ambiguous/meeting links; strips all tracking params and detaches submitter identity before enqueuing to `Link saves`; requires human moderator/admin verification that the event is genuinely public before publishing; allows moderators to reject/blocklist domains in 1 click.
  - *User verification:* `/capture` displays the exact stripped URL (`"We will send only this public link: https://..."`) before submission and confirms `"Suggested anonymously for editorial review"`; once approved, matching `real=true` Saved Search alerts trigger automatically.
- **Next Natural Repeat Occasion & Concrete Tell-a-Friend Benefit:**
  - *Repeat occasion:* Each week when engaged residents spot independent queer screenings, markets, or workshops outside major associations and clip them with the browser extension.
  - *Tell-a-friend benefit:* *"I saved a queer film night with the OpenPride Chrome extension for my own plan, ticked 'suggest for Lisboa calendar', and two days later everyone in our saved alerts got it verified without anyone knowing who sent it."*
- **Strongest Alternative, Remaining Gap, Measurable Target & Predicted Threat:**
  - *Strongest alternative:* Meetup, Eventbrite, Luma Discover, and grassroots Instagram accounts / Broadcast Channels.
  - *Remaining gap:* Ticketing platforms only list hosts who register and pay/post directly there; Instagram Broadcast Channels bury dates inside ephemeral chat feeds with no calendar export or accessibility schema.
  - *Measurable target to beat:* Convert `>= 20%` of opted-in public-URL captures into human-verified public Discover listings within `<= 48h` median review time, expanding real Lisboa/Porto organizer coverage from `0` to `>= 15` unique sources/month with `0` unconsented private-event leaks.
  - *Predicted competitive threat (with dated signal):* Instagram Broadcast Channels (adopted heavily by local collectives across 2025-2026 for algorithm-free DM announcements) and WhatsApp Communities keep independent event discovery inside Meta silos unless OpenPride turns everyday personal clipping into effortless, anonymous civic supply.
- **Competing Explanation, Validation Experiment, Outcome Measure & Reason to Reject:**
  - *Competing explanation:* Users clipping events for themselves may rarely tick a community suggestion box, or human review of arbitrary third-party URLs may cost more staff time than direct org feed connectors like PR #525 (ILGA Portugal import).
  - *Validation experiment:* Enable the opt-in anonymous nomination toggle on `/capture` for 30 days in Lisboa and Porto, measuring opt-in rate, editorial approval rate, and moderator review minutes per published event.
  - *Outcome measure:* Net new verified public events published per week from anonymous nominations and moderator minutes per published event.
  - *Explicit reason to reject:* Reject if `< 5%` of public-URL captures opt in, if `> 30%` of nominations are spam/private/unusable links creating moderator fatigue, or if automated org feed imports already cover `> 90%` of nominated events.


---

## Delivery record (2026-12-28T01:31:59Z)

| Repository | Pull requests | Dev (`develop`) | Production (`main`) |
| --- | --- | --- | --- |
| openpride | #568, #569, releases #570 and #571 | `fc3907353f63a9ec505f374806d2482c345a5189` | `97df3991011c4fc184f8b517ff1b35418a70b685` |
| docs-openpride (no website, branch commits) | #27, #28, release #29 | `5f9dcddb4648d60e635f8c87f99c1c1be7f7ba8d` | `09913a6cbeeedd1073f63a9a937b8b8acaec8de7` |

- Both openpride revisions were read back from the live sites.
- The OpenPride panel that fits the popup in the shared browser extension is merged to `develop` (open-group-ai-chrome-extension #474, `13c0c9bd5fa63056dbe2e5060612e23b82ca267e`). It reaches people with the next shared store release.
- No other open pull request or unpublished work remains.
