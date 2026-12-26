# QA and Product Discovery Audit: openpride.run (2026-12-26)

STATUS: pending
OWNER: none
UPDATED: 2026-12-26T10:24:35Z
DONE: Completed 3 consecutive timed QA and product discovery passes on https://dev.openpride.run (revision ae811ad04ce2, built 2026-12-18) and shared OpenGroup AI Chrome extension v1.15.65 on master-execute (Pass 1: 28s, Pass 2: 138s, Pass 3: 105s). Independently verified 5 prior Dec 17 fixes (homepage WebP hero, mobile Concierge layout, /me/inbox client-side Link Policy v2, agent-card.json description, and extension paste fixes). Identified 5 actionable defects (1 P1, 3 P2, 1 P3) and 2 evidence-backed product discovery experiments.
NEXT: Fix shared-IP global write rate limiting blocking /me/inbox DELETE and multi-user shared-Wi-Fi logins (OP-WEB-20261226-01), fix .ics inbox timestamp formatting and Plan handoff metadata loss (OP-WEB-20261226-02), filter cancelled events from /cities/lisboa and demo counts from /api/v1/cities?real=true (OP-WEB-20261226-03), fix Markdown link paste handling in chrome-extension url.js (OP-EXT-20261226-01), clean up cancelled event and invite copy (OP-WEB-20261226-04), and run validation experiments OP-OPP-20261226-01 and OP-OPP-20261226-02.
BLOCKER: none
REF: https://dev.openpride.run https://dev.openpride.run/readyz https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-17.md https://github.com/open-group-ai/open-group-ai-chrome-extension https://github.com/open-group-ai/openpride-ios https://github.com/open-group-ai/openpride-android

## Audit Scope and Verification of Prior Fixes

- **Environment:** Strictly dev/staging (`https://dev.openpride.run`, revision `ae811ad04ce276f1844513a434205e50d1c66b12`, migrations `0001` through `0049_openidentity.sql`). Production (`openpride.run`) was untouched.
- **Execution Host:** `master-execute` via isolated Node Playwright contexts and Xvfb Chromium (`v1.15.65` unpacked extension).
- **Active Pass Windows (UTC):**
  - Pass 1 (`homepage`, `web` desktop `1440x900`, `aiMember`): `2026-12-26T10:12:05Z` to `2026-12-26T10:12:33Z` (`28s`).
  - Pass 2 (`homepage`, `web` mobile `390x844` + desktop `1440x900`, `aiOrganizer`, `chrome-extension` `v1.15.65` under Xvfb): `2026-12-26T10:14:13Z` to `2026-12-26T10:16:31Z` (`138s`).
  - Pass 3 (`web` cross-role `aiOrganizer` + `aiMember` + anonymous guest + `creator`/`admin` probes, plus native CI inspection): `2026-12-26T10:18:07Z` to `2026-12-26T10:19:52Z` (`105s`).
- **Independently Verified Fixed (from `qa-openpride-2026-12-17.md`):**
  - `QA-OPENPRIDE-HOMEPAGE-20261217-01`: `VERIFIED_FIXED` (`hero-1600.webp`, `138 KB`, `1600x900`, `max-age=86400, stale-while-revalidate=604800`, `complete: true`).
  - `QA-OPENPRIDE-WEB-20261217-01`: `VERIFIED_FIXED` (Mobile `390x844` `/concierge` composer is `static` with `0` overlapping elements and unclipped placeholder `"Ask about events or plans..."`).
  - `QA-OPENPRIDE-WEB-20261217-02`: `VERIFIED_FIXED` (`/me/inbox` blocks `https://service.onion/event` client-side with `0` network requests to `/api/v1/me/inbox`).
  - `QA-OPENPRIDE-WEB-20261217-04` (`agent-card.json` part): `VERIFIED_FIXED` (`/.well-known/agent-card.json` description now accurately covers read-only discovery plus member-scoped private inbox and outing-planning tools via OAuth).
  - `QA-OPENPRIDE-CHROME-EXTENSION-20261217-01`: `VERIFIED_FIXED` (`v1.15.65` passes `14/14` unit tests and live Xvfb popup accepts period-terminated emails, quoted URLs, and colon-separated invite fields).
- **Untested / Blocked Coverage (reported honestly):**
  - `QA-OPENPRIDE-WEB-20261217-03` (`/admin` Integrations `<pre>` fix) and authenticated `creator` Draft-event submission were blocked in Pass 3 by `OP-WEB-20261226-01` (`HTTP 429` on `POST /api/v1/auth/login`).
  - Native `ios` (`openpride-ios` `develop` `f58ad1e`, no GitHub Actions workflows) and `android` (`openpride-android` `develop` `aa3e101`, `ci.yml` targets `prod-n-r` with `0` recorded workflow runs) were not executed interactively on Linux `master-execute`.

---

## Actionable Functional Defects

### OP-WEB-20261226-01
- **Timestamp:** 2026-12-26T10:19:45Z
- **Priority:** P1
- **Status:** OPEN
- **Platform:** web
- **Location:** `DELETE https://dev.openpride.run/api/v1/me/inbox/:id`, `POST /api/v1/auth/login`, `POST /api/v1/analytics/events`
- **Scenario:** Authenticated `aiOrganizer` attempted to remove 2 synthetic Private Inbox cards via `aria-label="Remove"` buttons after normal cross-role plan testing; `creator` and `admin` subsequently attempted to sign in via `/signin` from the same IP (`master-execute`).
- **Expected:** Authenticated members can always delete their own Private Inbox items; distinct user accounts sharing a single IP (community centers, cafes, campuses, carrier-grade NAT) can sign in without colliding in a shared global write bucket; any `429` displays clear user-facing retry guidance.
- **Actual:** After ~5 logins and ~12 mutations across 8 minutes from one IP, `DELETE /api/v1/me/inbox/0b19971b-92e9-4731-bad3-559f4e2d2ec2` returned `HTTP 429` twice in a row (leaving both cards un-deleted in `/me/inbox` with no recovery), `POST /api/v1/analytics/events` returned `HTTP 429`, and `POST /api/v1/auth/login` returned `HTTP 429` for `creator` and `admin`.
- **Evidence:** `master-execute:/home/ubuntu/qa-op-20261226/evidence/openpride.run/pass3_report.json` (`failed_requests` entries 2-6; `cleanup_organizer_inbox`: `remCount: 2, removed: 2, remainingRemoveBtns: 2`).
- **Impact:** Prevents members from deleting sensitive private inbox items and locks out multiple legitimate users sharing a Wi-Fi network (such as Centro LGBTI+ or a Pride venue).
- **Proposed Fix:** Scope authenticated mutation rate limits (especially `DELETE /api/v1/me/inbox/:id`) per authenticated `user_id` rather than a shared global IP write bucket; scope login rate limiting by `(ip, email)` with shared-NAT headroom; keep first-party analytics beacons separate from user write quotas; display a visible inline retry message on `429` in `/me/inbox` and `/signin`.

### OP-WEB-20261226-02
- **Timestamp:** 2026-12-26T10:15:46Z
- **Priority:** P2
- **Status:** OPEN
- **Platform:** web
- **Location:** `https://dev.openpride.run/me/inbox` and `https://dev.openpride.run/me/plans/:id`
- **Scenario:** Signed-in `aiOrganizer` uploaded a valid RFC 5545 `.ics` file (`SUMMARY: QA-20261226 Queer Poetry Evening`, `DTSTART: 20270110T180000Z`, `DTEND: 20270110T200000Z`, `LOCATION: Centro LGBTI+, Rua dos Fanqueiros 40, Lisboa`) into `/me/inbox`, inspected the saved card and WhatsApp share URL, then clicked `"Plan"`.
- **Expected:** The Inbox card and WhatsApp share text display a localized human-readable date/time; clicking `"Plan"` creates a dated plan whose stop retains structured venue details cleanly separated from the title.
- **Actual:** (1) `/me/inbox` displays raw ISO timestamp `2027-01-10T18:00:00.000Z` under `Time · From source` and embeds raw `2027-01-10T18:00:00.000Z` in the WhatsApp share link; (2) clicking `"Plan"` creates `/me/plans/8fc86a8b-60ca-4230-afa4-4bd9505b103c` showing `"No date"` in the plan header despite the stop showing `Sun, Jan 10, 06:00 PM - Sun, Jan 10, 08:00 PM`, concatenating title and venue without a separator (`"QA-20261226 Queer Poetry Evening Centro LGBTI+, Rua dos Fanqueiros 40, Lisboa"`), and stating `"Location not confirmed - see source"` directly beneath the parsed address.
- **Evidence:** `pass2_report.json` (`inbox_plain_ics_and_actions`), screenshots `p2_06_inbox_plain_and_ics.png` and `p2_07_inbox_card_to_plan.png`.
- **Impact:** Degrades trust in the core `"Drop an event, get a plan"` workflow even when the source input is a clean structured `.ics` calendar file.
- **Proposed Fix:** Format Inbox `starts_at` and WhatsApp share copy via localized `Intl.DateTimeFormat`; when creating a plan from an Inbox card, populate the plan's date header from the card's `starts_at`/`ends_at` and pass `venue` into the stop's structured location field instead of concatenating it onto the title with `"Location not confirmed"`.

### OP-WEB-20261226-03
- **Timestamp:** 2026-12-26T10:19:48Z
- **Priority:** P2
- **Status:** OPEN
- **Platform:** web
- **Location:** `https://dev.openpride.run/cities/lisboa` and `GET https://dev.openpride.run/api/v1/cities?real=true`
- **Scenario:** Visited `/cities/lisboa` and inspected `"This week"` and `"Free"` event lists; also inspected `GET /api/v1/cities?real=true` alongside `GET /api/v1/events?dates=first&limit=6&real=true` fired by `/`.
- **Expected:** Cancelled events are excluded from city hub discovery sections (`"This week"`, `"Free"`), matching `/discover` and `/concierge`; `GET /api/v1/cities?real=true` excludes demo/fixture records from `upcoming_events` and `places` counts.
- **Actual:** `/cities/lisboa` lists cancelled event `QA-20261224-Lisboa-Queer-BoardGames` (`Cancelled`) in `"This week"`, and lists both `QA-20261224-Lisboa-Queer-BoardGames` (`Cancelled`) and `Fixture: Cancelled gathering` (`Cancelled`) in `"Free"`. Meanwhile `GET /api/v1/cities?real=true` returns `lisboa: {"places": 7, "upcoming_events": 6}` while `GET /api/v1/events?dates=first&limit=6&real=true` returns `[]`.
- **Evidence:** `pass3_report.json` (`lisboaHub`), screenshot `p3_06_cities_lisboa.png`, and `pass2_report.json` (`homeApiCalls`).
- **Impact:** Promotes cancelled events to visitors exploring a city hub and creates inconsistent real-inventory metrics across public APIs.
- **Proposed Fix:** Exclude `status = 'cancelled'` events from `/cities/:slug` `"This week"` and `"Free"` queries, and filter `is_demo = false` when calculating hub counts for `?real=true` on `/api/v1/cities`.

### OP-EXT-20261226-01
- **Timestamp:** 2026-12-26T10:16:28Z
- **Priority:** P2
- **Status:** OPEN
- **Platform:** chrome-extension
- **Location:** `open-group-ai/open-group-ai-chrome-extension` (`v1.15.65`): `src/apps/openpride/url.js:50-71` (`fromSharedText`)
- **Scenario:** Loaded unpacked `v1.15.65` in Xvfb Chromium, selected OpenPride (`Save an event`), and pasted a Markdown-formatted event share: `"Check out [Lisboa Queer Film](https://example.org/queer-film) tonight!"`.
- **Expected:** Extracts `https://example.org/queer-film` cleanly and enables `#pride-go` (`Continue in OpenPride`).
- **Actual:** Splitting on whitespace leaves token `Film](https://example.org/queer-film)`, which fails `/^https:\/\//i` on line 70, disabling `#pride-go` (`goDisabled: true`) with error `"Include one link starting with https://"`.
- **Evidence:** `pass2_report.json` (`chrome_extension_v1_15_65.pasteResults`, case `fresh_markdown_link`) and `src/apps/openpride/url.js:50-71`.
- **Impact:** Falsely rejects public event links copied from Markdown-native tools (Discord, Notion, Slack, Reddit, GitHub).
- **Proposed Fix:** In `open-group-ai/open-group-ai-chrome-extension` `src/apps/openpride/url.js`, unwrap `[label](https://...)` Markdown tokens before URL normalization and add regression tests in `test/openpride.test.js`.

### OP-WEB-20261226-04
- **Timestamp:** 2026-12-26T10:18:55Z
- **Priority:** P3
- **Status:** OPEN
- **Platform:** web
- **Location:** `https://dev.openpride.run/events/fx-cancelled-gathering` and `https://dev.openpride.run/plan-invites/:token`
- **Scenario:** Inspected a cancelled event detail page as signed-in `aiMember`, and compared anonymous invite landing copy on `/plan-invites/:token` against actual post-join participant visibility.
- **Expected:** Cancelled events do not offer active `"Save"` / `"Save to Passport"` actions for unsaved users; invite disclosure copy matches actual default privacy behavior.
- **Actual:** (1) `/events/fx-cancelled-gathering` keeps `"Save"` and `"Save to Passport"` active despite `"This event has been cancelled."`; (2) `/plan-invites/:token` warns `"When you join, the group sees your name and whether you're going - you can hide both later"`, whereas joining actually defaults to `"Participant 1 (attendance hidden)"` (stricter privacy than stated).
- **Evidence:** `pass1_report.json` (`cancelledInfo`), `pass3_report.json` (`anon_real_invite_link_check`, `orgSeesBeforeRevoke`), screenshot `p3_02_anon_real_invite_link.png`.
- **Impact:** Minor UX inconsistency on cancelled events and understated privacy assurance on invite previews (which can deter privacy-conscious LGBTQ+ invitees from joining).
- **Proposed Fix:** Hide or disable `"Save"` and `"Save to Passport"` on cancelled events (unless already saved); update `/plan-invites/:token` copy to state accurately that guests join by default as an anonymous numbered participant with attendance hidden until they opt in to reveal name or status.

---

## Evidence-Backed Product Discovery Experiments

### OP-OPP-20261226-01 (Rank 1, Evidence Strength: high)
- **Platform:** web
- **Title:** Opt-in zero-account Guest Preview and anonymous `"Decide together"` voting on revocable `/plan-invites/:token` links
- **Observed Gap vs Market Benchmark:** Creating private plans, masking participants (`Participant 1`, `attendance hidden`), and instant revocation (`HTTP 404` on `Revoke`) work cleanly. However, opening `/plan-invites/:token` without an account hits a mandatory `"Sign in / Create account"` wall before guests can see dates, accessibility facts, or vote (`p3_02_anon_real_invite_link.png`). By contrast, Partiful, Apple Invites (Feb 2025), and WhatsApp Events (Nov 2026) all let web guests inspect event details (with privacy-gated address reveal) and RSVP without creating an account.
- **Proposed Experiment:** Add an opt-in `"Allow friends to preview public details and vote anonymously without an account"` toggle on `/me/plans/:id` invite link creation (keeping private notes and sensitive venues hidden unless opted in; binding ephemeral guest cookies to the invite token so `"Revoke"` still instantly invalidates guest access).
- **Target Metric & Reject Criterion:** Run an A/B experiment across 50 real multi-person plans once Lisboa/Porto supply launches. Target: `>= 65%` invite-to-first-vote conversion within 10 minutes (median `< 30s`) with `0` post-revocation access leaks. Reject if multi-responder plan completion lifts by `< +20 percentage points` or if `> 80%` of hosts leave guest preview disabled.

### OP-OPP-20261226-02 (Rank 2, Evidence Strength: high)
- **Platform:** web
- **Title:** Inline member-editable `"Confirmed by you"` details and deterministic pre-fill on Private Inbox cards (`/me/inbox`)
- **Observed Gap vs Market Benchmark:** `/me/inbox` safely captures plain-text WhatsApp/IG invites (`200 OK`), yet leaves all 5 fields (`Time`, `Time zone`, `Venue`, `Price`, `Accessibility`) frozen as `"Not confirmed"` with zero edit/confirm controls (`p2_06_inbox_plain_and_ics.png`). Because those fields stay empty, plain-text captures never unlock the `Add to calendar`, `Citymapper`, `Apple Maps`, and `Google Maps` links that `.ics` captures already unlock automatically.
- **Proposed Experiment:** Add deterministic provisional extraction chips (time, venue, price, accessibility keywords) plus an inline `"Edit / Confirm details"` drawer on Private Inbox cards badged `"Confirmed by you"` (strictly private, never mixed with verified public facts), immediately unlocking calendar export, transit maps, and dated `/me/plans` stops.
- **Target Metric & Reject Criterion:** Ship to `/me/inbox` for 4 weeks and track `% of non-.ics captures reaching a Calendar, Maps, or Plan action`. Target: `>= 50%` (from `0%` observed for plain-text invites) with median capture-to-usable-plan time `< 25s`. Reject if `< 15%` of active inbox users confirm/edit cards or if confirmed cards lift downstream `Plan`/`Calendar`/`Maps` actions by `< 10 percentage points`.
