# OpenPride — Day-of companion, offline plans and transit context

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T14:44:15Z
DONE: Released opt-in tab-only offline plans, private calendar filtering and Metro operator controls at db1af23f2b1b. Verified 19 planning and four station checks, bundled digest, both type checks, production revision and service health. Compared public Meetup, Partiful and Citymapper guidance.
NEXT: Resume after the privacy owner reviews native retention, provider owners grant push access and a Lisbon steward supplies eligible venues and consented participants. Verify authorized signed builds and distribution.
BLOCKER: No reachable physical devices, approved live alert coverage, APNs or FCM grants, shared extension publication or qualifying pilot cohort.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/pending/2026-12-08-openpride-day-of-companion-offline-transit.md https://github.com/open-group-ai/openpride/pull/294 https://github.com/open-group-ai/openpride/pull/296 https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-day.md

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride — Day-of companion, offline plans and transit context

**Task** OP-EVO-2026-12-08-01 · **Created** 2026-12-08 Asia/Bangkok · **State** Pending (pass 1 handoff 2026-12-08, Claude session d658b137; see Execution Handoff below).
**Product outcome** A person who already has an OpenPride plan can see what is next, get there, and recover from a change even with poor service. Keep this useful for an individual and for an existing private group. Deliver a coherent landing, web, native iOS, native Android and Chrome experience.

## 1. Starting point and work boundaries

Read the [OpenPride repository instructions](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md) and the applicable [Open Group AGENTS](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md), [CLAUDE](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md) and [GOOGLE](https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md) instructions. Refresh the live queue and related PRs on pickup. The authoring snapshot is [develop 9f7c9c3](https://github.com/open-group-ai/openpride/tree/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks).

| Existing work and evidence | Scope coordination |
| --- | --- |
| [Baseline](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/pending/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md) and [City Graph](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/pending/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) | Reuse source rights, data provenance, private membership, moderation and real city inventory gates. |
| [City launch and community activation](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md) and [trusted local planning](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md) | Those tasks own steward/pilot activation, existing alerts/replacements, plan continuity and partner-facing contracts. This task consumes confirmed plan revisions and existing change signals for day-of use. |
| [Cross-platform capture and first distribution](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md), [release route correction](https://github.com/open-group-ai/openpride/pull/43) | Reuse link capture, native signing and store identities. Coordinate the first release with its existing owner. One build train and one listing per platform. |
| [App Review and private group planning](https://github.com/open-group-ai/openpride/blob/9f7c9c3672b3353327a1265c6b620cffbe4a53ed/prompts/tasks/active/2026-12-07-openpride-app-review-and-private-group-planning.md) | Guideline 2.1 and physical recording remain on that task. The handoff says reply and Notes are unsent. Verify current [submission](https://appstoreconnect.apple.com/apps/6843588720/distribution/reviewsubmissions) before touching the shared release path. Decide Together is live ([implementation](https://github.com/open-group-ai/openpride/pull/49), [release](https://github.com/open-group-ai/openpride/pull/50)). Use its confirmed outcome. The OP-WEB-019 lock-order fix is deployed ([PR #60](https://github.com/open-group-ai/openpride/pull/60), [release #61](https://github.com/open-group-ai/openpride/pull/61)); Drive already records it completed. Keep the documented aggregate privacy limitation under the existing owner. Preserve the earlier group privacy decisions. |
| [Storefront promotion draft](https://github.com/open-group-ai/openpride/pull/27) | Reuse its ownership and verified store rollout. Publish badges only after each intended public listing can be independently installed in a supported territory. |

### Infrastructure and transcript evidence

- [Web/API monorepo](https://github.com/open-group-ai/openpride/tree/develop/apps) and [release notes](https://github.com/open-group-ai/docs-dev-openpride/tree/develop/releases). Readiness checks returned healthy DB through migration 0021 at [production](https://openpride.run/readyz) revision `b2593bcd6d62` and [development](https://dev.openpride.run/readyz) revision `60af1707f711`. SSH to open-group-public confirmed its QA timer active. master-execute and mac128-mesh were reachable; the historical SSH failure is environment-specific. Remote Desktop Commander was unavailable in this authoring environment. Use it where available for device/host inspection and record the method used.
- [iOS SwiftUI](https://github.com/open-group-ai/openpride-ios/tree/7a643924bae775df1026d84ae6410be7e0118f70) has native link capture and paste improvements on develop; release evidence and Apple review are separate. [Android Compose 0.1.0](https://github.com/open-group-ai/openpride-android/tree/9cf69489e083c795e3842b6867b6496b89c1fa3b) implements Sharesheet capture, event detail and resume, then hands plan alternatives to web. Confirm the current Play target API and signing prerequisites. [Chrome MV3](https://github.com/open-group-ai/openpride-chrome-extension/tree/dc64c5e5fc240c7af5044647785d84782ca7e835) has a trust-state line on develop from [PR #1](https://github.com/open-group-ai/openpride-chrome-extension/pull/1). Keep its permissions and single-purpose boundary.
- The matched Claude Desktop/code-mode session is `d658b137-c35b-4476-a229-52b2a15932c1`. The refreshed local pass indexed 24,753 principal records and 33,018 across 22 related JSONL files, reviewed relevant passages and compared them with the newest handoffs. Complete semantic reading of the matched transcript remains unverified. The local Antigravity database returned no title, workspace or preview match. Full-text candidates `8c24be53-ecef-4bcc-9785-d164dc0f9511` and `18d3626b-7819-4fd7-a79d-8bbe39a09919` are incidental fleet/OpenOrder conversations. Accessible remote stores yielded no matched path; record where access or archive indexing is incomplete. At pickup read the full matched Claude conversation and applicable relevant linked child sessions, search other authorized Antigravity profiles/archive by name, domain and ID, and read complete matching transcripts. Record sources, time spans, decisions, blockers and missing coverage under OP-EVO-005 without publishing transcript content or credentials.

## 2. First objective — Plan execution on the day

Benchmark current user journeys and fallback behavior against https://www.meetup.com/find/, https://partiful.com/, https://citymapper.com/ and existing Open Group planning capabilities. Record what verified tasks take longest, which steps can disappear and what participants would use when mobile connectivity drops. Validate with a local steward and consented users. Prioritize a single-city cohort based on current launch readiness and data rights. Measure time to find the next stop, successful offline opens, successful change recovery, failed handoffs, repeat use, connector cost and inference calls per completed action. Use aggregated or lab results when the sample is too small. Consider organizer partnerships after proving retention and verifying monetization policy.

1. **Next stop.** From an existing confirmed plan, show the next event, venue, local time, source and last checked status, with one primary action such as directions or checking a change. Add next/previous stops in a compact list. Derive day boundaries and ordering in the event's timezone. Handle late-night crossings, daylight-saving transitions, plan amendments and canceled or elapsed stops. Retain a source link and a useful action when a location or access fact is unknown. Do not label an event or journey as safe or accessible without specific attributable information.
2. **Optional offline view.** Use a read-only, explicitly saved snapshot of a user's authorized itinerary, with plan revision, server expiry, source timestamps and visible stale/offline state. Start with minimal fields (time, accessible name, approved public venue location, factual venue notes) and one device-managed opt-in. Store sensitive fields only where the platform and data model support adequate separation; omit private-location details, member names, preferences, ticket secrets and invite URLs from offline data. Limit retention to the event window and a short documented grace period. Enforce account isolation, safe expiry across clock changes, eviction on logout/account switch/delete, and revocation at first reconnect. Explain the temporary local view while offline. On web keep a memory-only view if browser storage isolation cannot meet the privacy boundary, and provide a clear recovery entry after reconnect. Chrome stores no plan data.
3. **Change recovery.** Detect material changes using existing plan continuity and provider jobs. Show the source-backed difference between the last viewed and current revision. Concierge proposes a revised order, timing buffer or source-backed replacement using user-chosen inputs. Deterministic logic owns date math, permissions, capacity, expiry, match confidence and transitions. Use an opt-in brief reminder with generic lock-screen copy. Use existing preview, digest-bound confirmation, cancellation, rate limits and idempotent receipt. Never silently switch a venue, send location or contact participants. Offline changes cannot be confirmed. Recheck on reconnect, reject stale revisions, and return the original receipt on retry. Model outage falls back to reproducible matching and manual controls.
4. **Acceptance.** Open a real authorized plan, save and reopen it without network, verify the last-checked state, restore service, ingest a sourced material change, see the difference, explicitly confirm one revised plan, and read back its receipt on another surface. Verify a different user, revoked member, account switch, deletion, expired local data, replay, provider outage, conflicting device edits and signed-out access. Demonstrate the offline boundary and privacy behavior on physical native devices. Keep a separate clear guest experience with no private member data.

## 3. Second objective — Verifiable external context

- **Transit pilot.** Evaluate official [Carris Metropolitana open data](https://backoffice.carrismetropolitana.pt/opendata/) and [Metro Lisboa open data](https://www.metrolisboa.pt/dados-abertos/) using the [GTFS schedule](https://gtfs.org/documentation/schedule/reference/) and [realtime](https://gtfs.org/documentation/realtime/reference/) specifications. Choose a source only after confirming scope, license, attribution, rate limits, update cadence and availability for the actual pilot venue range. Start with a sourced stop/agency or service-alert note at eligible stops and a provider handoff. Keep schedule estimates distinct from timely advisories. Treat missing or expired data as unknown; label schedule-only responses. This feature needs no continuous location tracking, journey profiling or full route engine. Use a destination-only official [Maps URL](https://developers.google.com/maps/documentation/urls/get-started) or platform handoff behind an explicit action as the fallback.
- **Calendar.** Reuse current map/calendar functionality and add an explicit, conflict-safe calendar handoff for the itinerary using [iCalendar RFC 5545](https://www.rfc-editor.org/rfc/rfc5545) or the platform's calendar editor. Use stable occurrence identifiers or a local existing-event association where the platform supports it. Verify timezone, DST, midnight, update/cancel behavior, permission denial, manual export and reruns without duplicate entries. Keep third-party calendar content free of private group membership and opt-in-only. Offer source notices when a calendar app cannot apply an update automatically.
- **Existing provider obligations.** Coordinate AgendaLX license review, real inventory and steward hand-off with city launch. Use OpenParty read/change evidence and OpenMedia only after scoped partner endpoints are verified. References [OpenParty #365](https://github.com/open-group-ai/openparty/pull/365) and [OpenMedia #720](https://github.com/open-group-ai/openmedia/pull/720). Preserve read-only links and explain unavailable actions until live contracts exist. Verify APNs, identity and any new Android notification transport with actual credentials and user controls before exposing them. Keep payments behind authorized merchant, policy and app-store gates.
- **Operations.** Reuse the source registry and reviewed imports. Use a versioned adapter contract with source ID, observed/effective time, coverage and freshness. Apply time/size limits, bounded retries, quarantine, attribution, idempotent ingest, a disable switch and rollback. Reject malformed input and never log member or destination payloads. Verify duplicates, stale feeds, outage and recovery with fixtures, then use a real approved staging source and independently verify the production job. Show operator freshness, failures, fallback rate and costs in secured /admin with actionable alerts.

## 4. Third objective — Design across five entry points

| Surface | Deliverable and verification |
| --- | --- |
| Landing | Keep city/time search and capture working. Show a short visual example of finding an event and using a day plan, grounded in real approved inventory. Keep an honest empty city, source credits and localized share metadata. Test public links, any QR destinations, storefront gates, metadata and usable 320 px layout. |
| Web | Add a direct next-stop entry on the existing plan page with one action per state, legacy-plan support and URL/back navigation intact. Keep timeline, freshness and change receipt readable on mobile and desktop. Remove duplicated copy, waiting on nonessential account fetches, and competing actions. |
| iOS | Use SwiftUI, the existing plan route and native sheets for download controls, maps/calendar and source details. Verify iPhone and iPad, VoiceOver, Dynamic Type, offline cold launch, permission denial, universal links and state restoration on an exact signed build. Coordinate the capture AASA gate and avoid interfering with the active App Review submission. |
| Android | Use Compose with the existing plan and intent paths. Deliver native next stop, network recovery, optional offline view and system map/calendar handoff. Exercise Android Sharesheet, verified App Links, TalkBack, large fonts, process recreation, back gesture, dark theme and low-memory startup on an exact signed physical-device build. Preserve package identity and use the Play signing certificate for assetlinks. |
| Chrome | Keep the existing gesture-driven capture popup and link review. Improve focus/keyboard recovery, permission/refused-page display and compact layout. After explicit continuation, the first-party web flow may offer the existing plan and its day view. Keep the extension single purpose, without a new network client, persistent storage or broader permissions. Check tracking removal and no account or plan details in browser history, log paths or popup state. Test the actual Chrome Web Store package and installed behavior. |

Use a coherent OpenPride identity: readable typography, premium rights-cleared local images or accurate official assets when they help, short familiar labels, a visual outcome, accessible actions and reduced-motion variants. Keep theme, loading/error/empty states, automatic and manual language selection (EN/PT-PT/ES), and keyboard and touch interaction consistent. Test against [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Apple accessibility guidance](https://developer.apple.com/accessibility/), [Android App Links](https://developer.android.com/training/app-links) and [Chrome Web Store policy](https://developer.chrome.com/docs/webstore/program-policies/policies). Preserve the user's existing main Chrome window and profile rule. Measure changed bundles, app launch, offline load latency and [Web Vitals](https://web.dev/articles/vitals) against the existing 2.30–2.38 s slow-4G landing LCP lab baseline. Keep field claims sample-qualified.

## 5. QA and release order

The [NSVX QA root](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) contains the [OpenPride folder](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks). Reviewed all five logs. Preserve original IDs, timestamps, duplicated historical iOS rows and verification notes. This specification changes no statuses.

| Surface and priority | Existing records and next outcomes |
| --- | --- |
| [Landing](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) | P1 OP-LP-001 (2026-12-05T18:20Z), real pilot gate with 8 events in 30 days, 5 verified entities, 2 reviewed sources and an accountable steward. P2 OP-LP-002 (same timestamp), each live store badge verified independently. |
| [Web](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) | P0 OP-EVO-005 transcript coverage. P1 OP-EVO-008 pilot, OP-EVO-013/006 actual partner contracts (all 2026-12-05T12:00Z), OP-WEB-004 iOS continuity parity (2026-12-06T08:40Z), OP-WEB-016 capture AASA coordinated with a distributed native build (2026-12-06T18:30Z). P2 OP-EVO-015 Apple push/identity, 016 monetization and 019 exploratory QA (2026-12-05T12:00Z). Verify OP-WEB-019 deployed evidence and any separate aggregate privacy follow-up under the owning task. |
| [iOS](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) | P0 OP-IOS-001 (2026-12-05T15:00Z), Guideline 2.1 evidence and exact candidate under owning task. Prioritize OP-IOS-012 notification decoding and physical verification of OP-IOS-002–011 as applicable: passport/deep links, adding an event, iPad, EventKit, cold start/session, timezone, capture/share signing and accessibility. Keep OP-EVO-015 Apple credentials open until the real service works. |
| [Android](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) | OP-AND-B01–B05 (2026-12-06T17:50Z): publisher, signing, assetlinks with exact cert, physical Sharesheet/performance and TalkBack spoken results. Emulator evidence covers 0.1.0 Debug, including the in-context retry error fix OP-AND-001 (2026-12-06T19:19Z). Preserve the completed row and retest that path on the signed artifact and track before claiming distribution. |
| [Chrome](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) | OP-CHR-001 (2026-12-06T17:40Z): verify or resolve authorized publisher access and actual store install. Retest the existing single-purpose, URL cleaning and popup handoff checks on the intended release. |

Work in order through a data-rights/UX baseline, one-plan web and backend vertical slice, verified transit/Calendar fallbacks, native device pilots, and staged rollout. Continue independent work while Apple or partner actions are outstanding. Use accepted Open Group infrastructure and existing feature flags, analytics, queues, OVH and Namecheap configuration as applicable. Use master-execute for authorized SSH/Remote Desktop Commander. Mac128 is the primary iOS build host; keep general CI off it. Mac48 is overflow only, initially at most two concurrent builds and at least 30% memory headroom, prioritizing personal responsiveness. Measure memory pressure, temperature and workload before increasing concurrency across Open Group and Bitcoin Universe. Use targeted affected tests, scoped DB/contract tests and exact staging journeys before promotion develop → main → production. Preserve production data, migrations and reviewer access; use reversible releases. Independently smoke-test live desktop and mobile web, physical signed iOS and Android and actual Chrome install. Record artifact versions, commit/PR URLs, provenance, permissions, device/OS, test outcomes, store status and timestamps.

## 6. Required lifecycle

Move this task to `prompts/tasks/active/` at execution start. Each pass ends in exactly one verified repository state.

- **COMPLETED** only when the five applicable surfaces, dependencies, feature gates and launch outcomes are functional, secure, polished, tested, deployed and independently verified. Append a dated Completion Summary with delivered changes, decisions, architecture, integrations, bugs, tests, releases, verification links and any scope deviations. Update all affected QA records logs and move only deployed and verified issues to completed, retaining original IDs, discovery and completion dates and evidence. Move the spec to `prompts/tasks/completed/`, commit, push and read back GitHub and Drive.
- **PENDING** when any requirement remains. Append a dated Execution Handoff — Pending with complete/partial/outstanding outcomes, blocker causes, attempts, error evidence, missing access/dependencies, failed/skipped tests, exact replay and next actions. Reconcile Drive without closing unresolved rows. Return the spec to `prompts/tasks/pending/`, commit, push and verify. If either write cannot be completed, preserve the handoff and document the precise error and retry path. Keep dated history, store credentials only in authorized 1Password, and keep private QA data out of Git. Review the newest handoff on resumption and avoid repeating failed attempts absent new evidence.

## Execution Handoff — Pending (2026-12-08, pass 1)

Executed by a Claude Code session (d658b137) on 2026-12-08. The spec moved to `active/` in #65 and returns to `pending/` with this handoff. Host access went through direct SSH from the session host to `ogp` and to mac128/mac48 (macOS 27.2, Xcode 27.2); Remote Desktop Commander was not used.

### Complete (deployed and independently verified)

- **Web/API: next stop, memory-only offline view and conflict-safe calendar** ([#66](https://github.com/open-group-ai/openpride/pull/66), [#67](https://github.com/open-group-ai/openpride/pull/67), [#68](https://github.com/open-group-ai/openpride/pull/68); release [#69](https://github.com/open-group-ai/openpride/pull/69), prod `d1119ac`).
  - `packages/shared/src/dayPlan.ts` defines the shared logic:
    - night of a stop, rolling over at 05:00 local wall-clock time, with Intl parts so DST is handled;
    - statuses: cancelled, past, now, next, later and untimed;
    - offline-view expiry: last live stop end + 6 h, capped at server check + 48 h; a device clock more than 5 min earlier than the check counts as expired;
    - a destination-only Google Maps URL built from the public venue and city.
  - `GET /plans/:id` returns `plan.timezone` and `checked_at`.
  - The ICS adds `METHOD:PUBLISH`, `SEQUENCE` (revision − 1), `STATUS:CANCELLED`, `LAST-MODIFIED` and an end-before-start guard. Notes are never exported.
  - The web plan page gains:
    - a Next stop card with one action per state (Review change, else Directions, else Source);
    - tonight's list with status badges;
    - an offline banner and a read-only `fieldset` while offline;
    - an expired-offline message;
    - reload on reconnect, with a toast when something changed.
  - The offline view lives in memory only; nothing goes to web storage. Strings are in en, pt-PT and es.
  - **Verification:**
    - `apps/api/test/day-plan.test.ts` (7 tests: zones, DST, midnight, expiry, ICS).
    - DB test in `plan-continuity.db.test.ts`: timezone, checked_at, SEQUENCE/CANCELLED, notes excluded, outsider 404, signed-out 401, revocation.
    - `qa-day.mjs` on dev `35bb624` passed in full, covering next stop, directions with `noopener`, tonight list, keyboard focus ring, offline banner and read-only state, reconnect ingesting a sourced change and switching the action to Review change, 1440 EN light / 390 PT dark / 320 ES light layouts, axe WCAG 2.2 AA clean, no raw translation keys, calendar, outsider, signed-out and revoked member, and no web storage.
    - Prod: `prod-check.mjs` ALL PASS; signed-out plan API and calendar return 401.
  - **Performance:** right after #69, landing slow-4G LCP measured 2.36–2.42 s against the 2.30–2.38 s baseline, with 236 kB transferred.
    - **Cause:** the entry graph imported the `@openpride/shared` barrel, whose top-level zod schemas cannot be tree-shaken, so every landing view preloaded the 26.9 kB gzip zod chunk.
    - **Fix:** [#70](https://github.com/open-group-ai/openpride/pull/70) adds a zod-free `packages/shared/src/core.ts`.
    - **Result:** released in [#72](https://github.com/open-group-ai/openpride/pull/72), prod `4bbcb7c`. Over 3 runs, landing slow-4G + 4× CPU at 390 px gives LCP 2.07–2.12 s with CLS 0.027 and 206 kB; fast LCP is 1.02–1.11 s. The entry chunk shrank from 15.1 to 11.4 kB gzip.
- **Web: 320 px overflow fix** ([#71](https://github.com/open-group-ai/openpride/pull/71), prod `4bbcb7c`).
  - The dev smoke found event cards 15 px wider than a 320 px viewport, because responsive grids had an implicit `auto` base track. 46 grids now get `grid-cols-1`.
  - Dev and prod smoke at 1440/390/320: ALL PASS. `qa-day.mjs` on dev `f0b6be8`: 46/46.
  - An earlier interrupted QA run had left 3 synthetic users on dev; they and their plans and events were deleted (0 left).
- **iOS: next stop, tonight list and memory-only offline view** ([openpride-ios#5](https://github.com/open-group-ai/openpride-ios/pull/5), develop `9781b49`).
  - `DayItinerary.swift` mirrors the shared logic, with an Apple Maps `daddr` destination-only handoff.
  - `NextStopSection` sits in the existing plan route, with `TimelineView` refreshing every 60 s.
  - `PlanScreens` keeps the last server copy on `APIError.offline`, disables add and vote offline, reloads on reconnect (`NWPathMonitor`), resets on a session-epoch change, and shows the expired message.
  - 19 `day.*` strings in en, pt-PT and es.
  - **Verification:** `xcodebuild test -only-testing:OpenPrideTests` on the iPhone 18 Pro simulator (mac128) passed 99/99, including the new `DayItineraryTests` (rollover, DST spring/fall, statuses, zone override, offline expiry, directions).
  - **Calendar follow-up** [openpride-ios#6](https://github.com/open-group-ai/openpride-ios/pull/6), develop `e8615d5`. EventKit plan entries:
    - now carry the event's own zone (else the plan's); before, the zone was nil, so entries floated with the device zone;
    - no longer copy plan notes, which was a privacy fix matching the server ICS;
    - skip cancelled and unavailable stops;
    - on a rerun in the same signed-in session, report "Already in your calendar" instead of adding duplicates (cleared on sign-out).

    Simulator tests: 100/100.
  - Running with `CODE_SIGNING_ALLOWED=NO` makes the 4 Keychain-based `SessionWipeTests` fail. This is an environment artefact; they pass with normal simulator signing.
- **Android: next stop card** ([openpride-android#1](https://github.com/open-group-ai/openpride-android/pull/1)).
  - `data/DayPlan.kt` holds the same logic, with a Google Maps destination URL. Its unit test caught and fixed an instant-offset DST bug at the October fall-back.
  - `ApiClient.plan(id)` is added.
  - `DayUi` lives in memory only: it picks the nearest of up to 3 upcoming plans with a now/next stop, keeps the last copy read-only on network loss, reloads on `registerDefaultNetworkCallback`, and is cleared on sign-out and on 401.
  - `NextStopCard` on Account offers one primary action (Review change opens the web plan anchor, else Directions, else Source), plus Open plan and tonight's list.
  - Strings are generated from `scripts/strings.py`, en/pt/es, in the formal pt register used by the rest of the app.
  - **Verification:** `testProdDebugUnitTest` 24/24 (new `DayPlanTest` 6), `lintProdDebug` with no new findings, CI pass; merged to develop as `144337c`.
  - **Follow-up** [openpride-android#2](https://github.com/open-group-ai/openpride-android/pull/2): Add to calendar now opens the system editor (`Intent.ACTION_INSERT`) with the stop's own zone and the public page link. It needs no calendar permission and never includes notes or members. Unit tests 25/25 and CI pass; merged.
- **Chrome: focus and refused-state polish** ([openpride-chrome-extension#2](https://github.com/open-group-ai/openpride-chrome-extension/pull/2), develop `8a13765`).
  - The field gets `aria-invalid` while a typed link is refused.
  - The incognito refusal focuses the heading.
  - No new permission, storage, network client or plan data.
  - **Verification:** check ok, vitest 4/4, build, Playwright 6/6 (axe WCAG 2.2 AA), CI build-test pass.

### Decisions

- **Offline storage.** Web, iOS and Android keep the offline view in process memory only. Persisting it encrypted, with a device opt-in, needs a separate design. That design must cover:
  - Keychain/Keystore separation;
  - eviction on logout, account switch and delete;
  - revocation at reconnect.

  The memory-only form meets the spec's web fallback rule and avoids storing member data. "Save and reopen without network" after a cold launch is therefore **not** delivered on any surface yet.
- **Transit.** No source is enabled; the destination-only Maps handoff is the shipped fallback. Findings so far:

  | Source | What was found | Unconfirmed |
  | --- | --- | --- |
  | Carris Metropolitana | GTFS at `api.carrismetropolitana.pt/gtfs`, CC-BY-4.0 per its GitHub; `/v2/alerts` (JSON, 200) and `/v2/alerts.pb` (GTFS-RT) need no key; labelled beta. The official open-data page returned HTTP 523. | Coverage of Lisbon city: `/v2/municipalities` returned 404, and it covers 15 of 18 municipalities. |
  | Metro Lisboa | Open-data page states the licence only as "CC4.0" with no version. | GTFS zip returned 403; status API needs a token and was last updated in 2019. |

  Licence, attribution and coverage for the pilot venue range remain unconfirmed.
- **Chrome.** The extension keeps no plan data. Chrome users get the day view from the first-party web plan page after an explicit continuation.

### Outstanding, with blockers and resume conditions

1. **Persisted opt-in offline snapshot**, native and web: needs a privacy design review. `Resume when:` a product/privacy owner approves the encrypted-snapshot design (fields, retention, eviction, revocation), or confirms that memory-only is acceptable for launch.
2. **Change recovery via Concierge proposals and the opt-in reminder:** existing continuity alternatives and acknowledgement are reused; nothing new was built. *(Correction, 2026-12-08 pass 2: this was wrongly listed as externally blocked. Change recovery is now delivered; only the opt-in reminder remains. See pass 2 below.)* Generic lock-screen copy needs APNs/FCM credentials (OP-EVO-015). `Resume when:` APNs/FCM credentials are verified, or the owner scopes reminders to web push only.
3. **Physical-device acceptance** (iOS offline cold launch, VoiceOver, Dynamic Type, iPad, permission denial; Android TalkBack, large fonts, process recreation, signed build).
   - No iPhone is online: both iPhones paired to mac48 are offline.
   - No Android emulator or device is available to this session.
   - The Android signed build still needs Play signing and assetlinks (OP-AND-B01–B05).
   - Do not touch the iOS 2.1 App Review submission (still rejected; owned by OP-EVO-2026-12-07-02).

   `Resume when:` an iPhone is connected and unlocked on mac48/mac128, and Android signing plus a physical device are available.
4. **Native calendar handoff:** delivered on the iOS plan screen (#6) and the Android next-stop card (#2). Device verification of EventKit writes and the Android calendar editor is part of item 3. Across launches, write-only EventKit access cannot detect earlier entries; the ICS export (stable UID + SEQUENCE) remains the update route, and the app says so.
5. **Transit pilot:** `Resume when:` the Carris Metropolitana open-data page is reachable and confirms coverage and licence for the pilot venues, or Metro Lisboa publishes a versioned licence and an accessible GTFS. Then add a sourced stop/alert note, labelled schedule-only where it applies, behind the adapter contract in §3 Operations.
6. **Landing day-plan example from real inventory:** production has 1 published event, and AgendaLX activation needs a human admin to review terms (`terms_reviewed_at` is not set on anyone's behalf). `Resume when:` the AgendaLX licence review is done by an admin and the pilot gate (OP-LP-001) is met.
7. **Chrome Web Store install test:** `Resume when:` the organisation's Chrome Web Store developer account exists (OP-CHR-001; account creation or fees need explicit owner approval).
8. **Benchmark and cohort research** (Meetup, Partiful, Citymapper, steward-validated metrics): not started; needs a local steward and consented users. `Resume when:` a steward is named for the pilot city.
9. **Landing LCP:** resolved. Prod `4bbcb7c` measures 2.07–2.12 s slow-4G against the 2.30–2.38 s baseline; see Complete.

### Exact replay

- Web: `pnpm --filter api test -- day-plan`; the DB tests with `DATABASE_URL='postgresql:///openpride_local?host=/var/run/postgresql'`; then the `qa-day.mjs` journey against dev (synthetic `@openpride.invalid` accounts, deleted afterwards).
- iOS on mac128: `xcodegen generate`, then `xcodebuild test -project OpenPride.xcodeproj -scheme OpenPride -destination id=<iPhone 18 Pro sim> -only-testing:OpenPrideTests` (do not pass `CODE_SIGNING_ALLOWED=NO`).
- Android: `python3 scripts/strings.py && ./gradlew testProdDebugUnitTest lintProdDebug`.
- Chrome: `npm run check && npm test && npm run build && npx playwright test`.

### Drive reconciliation (2026-12-08)

Updated in place through the NSVX Drive service account (file IDs kept; each write read back byte-identical); no unresolved row was closed.

| Log | File ID | Changes |
| --- | --- | --- |
| Web | `archived QA evidence` | open row OP-EVO-2026-12-08-01 (partial); completed OP-WEB-020, OP-WEB-021, OP-WEB-022 |
| iOS | `archived QA evidence` | OP-IOS-013 and OP-IOS-014, both "implemented — awaiting release" |
| Android | `archived QA evidence` | OP-AND-V05 and OP-AND-V06; B01–B05 unchanged |
| Chrome | `archived QA evidence` | OP-CHR-V07; OP-CHR-001 unchanged |
| Landing | `archived QA evidence` | completed OP-LP-005; OP-LP-001 note that it gates the day-plan example |

## Execution Handoff — Pending (2026-12-08, pass 2: change recovery)

Same session (d658b137). Pass 1 wrongly listed spec §2 item 3 as blocked. This pass moved the spec to `active/` ([#74](https://github.com/open-group-ai/openpride/pull/74)), delivered change recovery and returns the spec to `pending/`, because the items with external owners remain.

### Complete (deployed and independently verified)

- **Web/API change recovery** ([#75](https://github.com/open-group-ai/openpride/pull/75); release [#76](https://github.com/open-group-ai/openpride/pull/76), prod `73f7f94`, dev `3eae01e`).
  - Migration `0022_plan_recovery.sql` is additive: `plan_item_views` holds each participant's last viewed source revision per item; `plan_recoveries` holds proposals and receipts.
  - `GET /api/v1/plans/:id/changes` returns a per-participant, source-backed diff from the last viewed revision to the current one, built from the `event_revisions` log, with the source URL. `POST .../changes/seen` updates only the caller's own baseline.
  - `POST /api/v1/plans/:id/recovery` (owner only) takes the organizer's choices: travel buffer, replacements and removals. Deterministic logic returns the revised order, overlaps before and after, whether each replacement is in the suggested alternatives, every event's source revision, a sha256 digest and a 15-minute expiry. It uses no model, so a Concierge model outage changes nothing; this is the reproducible manual path.
  - `POST .../recovery/:rid/confirm` requires the digest of what was shown (also recomputed from the stored payload), the expected plan revision, unchanged source revisions and an unchanged, still-available replacement.
    - A stale preview is rejected: `plan_changed`, `source_changed`, `replacement_changed`, `replacement_unavailable` or `expired`.
    - A retry with the same idempotency key returns the original receipt (`replayed: true`); a different key gets `already_confirmed`.
    - Confirmation sends no notification, shares no location and never silently switches a venue.
  - `POST .../recovery/:rid/cancel` is idempotent. Rate limits are 30/h for previews and 30/h for confirmations.
  - Receipts (`GET .../recovery[/:rid]`) are readable by current participants. Unconfirmed proposals stay with the organizer. Removed members, non-members and signed-out users get 404/401.
  - The web "Recover this plan" panel shows the diff with sources, mark as seen, the choices, a preview and the receipts.
    - Confirm is disabled offline.
    - On reconnect the preview is dropped and has to be recomputed.
    - Strings are available in en, pt-PT and es.
  - **Verification:**
    - `apps/api/test/plan-recovery.db.test.ts` covers a different user, a member, a revoked member, a signed-out user, replay, a stale revision, a source change, a replacement change, cancel and expiry.
    - The full API suite passes 97/98 locally. The one failure (pilot-metrics) is an existing parallel-run flake that passes on its own both before and after this change.
    - The dev journey `qa-recovery.mjs` passes 39/39: diff, preview, offline/reconnect, confirm, replay, receipts, boundaries, axe WCAG 2.2 AA, no overflow at 390 px, pt-PT dark. Its synthetic `@openpride.invalid` users were deleted (0 left).
    - Prod: `prod-check` ALL PASS, and signed-out calls to every new endpoint return 401.
- **iOS** ([openpride-ios#7](https://github.com/open-group-ai/openpride-ios/pull/7), develop `7709bd1`): `PlanRecoverySection` on the plan screen shows the source diff (with source link and mark as seen) and the receipts. The owner gets a link to the web, where confirmation happens. Nothing loads offline and nothing is written to disk. 17 strings in en, pt-PT and es; `PlanRecoveryTests`. Tests: 102/102 on the simulator (mac128).
- **Android** ([openpride-android#3](https://github.com/open-group-ai/openpride-android/pull/3), develop `49bcc64`): the next-stop card shows the source diff (https sources only, mark as seen) and the latest receipt, with a link to the web for revising. It is disabled offline. Strings come from `scripts/strings.py`. Unit tests 26/26, lint clean, CI `unit` passes.

### Decisions

- Building and confirming a revised plan happens only on the web, where the digest-bound preview lives; native apps read the diff and the receipts. A native confirm screen would reuse the same endpoints and needs no backend change.
- A "revised order" is the time-sorted itinerary after the changes. Positions only matter for untimed items, which keep their order.

### Outstanding (unchanged from pass 1 unless noted)

- **Opt-in brief reminder with generic lock-screen copy** (the only part of §2 item 3 left): `Resume when:` APNs/FCM credentials are verified (OP-EVO-015), or the owner scopes reminders to in-app or web push only.
- Pass 1 items 1, 3 and 5–8 keep their `Resume when:` lines. Physical-device acceptance (item 3) now also covers the native recovery sections.

### Exact replay

- API: `DATABASE_URL='postgresql:///openpride_local?host=/var/run/postgresql' node --experimental-strip-types --test test/plan-recovery.db.test.ts` (in `apps/api`).
- Dev journey: the `qa-recovery.mjs` pattern from `qa-day.mjs` (synthetic users, deleted in `finally`).

### Drive reconciliation (2026-12-08, pass 2)

The Web, iOS and Android logs were updated in place (IDs kept; each write read back). See the dated pass-2 notes on OP-EVO-2026-12-08-01 and the new rows OP-WEB-023, OP-IOS-015 and OP-AND-V07.

## Execution Handoff — Pending (2026-12-08, pass 3: Concierge proposals)

Same session (d658b137). *Correction:* pass 2 delivered only the deterministic manual path for change recovery. It did not deliver or disclose the Concierge proposal path required by spec §2 item 3: a revised order, timing buffer and source-backed replacement drawn from what the user chooses. This pass moved the spec to `active/` ([#79](https://github.com/open-group-ai/openpride/pull/79)), delivered that path and returns the spec to `pending/`.

### Complete (deployed and independently verified)

- **Concierge recovery suggestions** ([#80](https://github.com/open-group-ai/openpride/pull/80), copy fix [#81](https://github.com/open-group-ai/openpride/pull/81); release [#82](https://github.com/open-group-ai/openpride/pull/82), prod `cca2914`, dev `c14fc37`).
  - `POST /api/v1/plans/:id/recovery/suggest`:
    - Owner only. A member gets 403, a non-member 404, a signed-out caller 401. Rate limit: 20/h.
    - Input is the organizer's chosen `priority` (`keep_time` | `same_type` | `fewest_changes`) and an optional `bufferMin`.
  - Deterministic code owns candidates, item states, conflicts, alternatives, date math, permissions, expiry and transitions.
    - The model (`concierge.explain` via the inference gateway, 220 max tokens, per-user budget) sees only public event facts behind opaque refs (`I{n}` / `I{n}A{m}`), never notes, plan titles or user ids, and can only choose among those refs.
    - Invented refs and raw ids are dropped.
  - Fallback: a gateway error, the kill switch (`inference.concierge.explain` off) or an empty or invalid answer returns a reproducible rule-based suggestion. It is labelled `source: 'deterministic'` and carries a `fallback_reason`.
  - A suggestion changes nothing. It only pre-fills the manual controls; the existing preview → digest → confirm path from pass 2 runs unchanged.
  - Web: a "What matters most" select and an "Ask Concierge" button. Each suggestion is labelled either "Suggested by Concierge" or "Suggested by rules (Concierge unavailable)". The manual controls stay available. The hint no longer says "no AI" (#81). Strings are in en, pt-PT and es.
  - **Verification:**
    - `apps/api/test/plan-recovery-concierge.db.test.ts` runs against a fake local gateway. It covers ref mapping, dropping invented refs, the absence of private note, title and user id from the prompt, 503 and kill-switch fallbacks (the same answer twice), member and signed-out refusals, and a suggestion going through to a 201 preview.
    - The full local API suite passes 97/99. Its two failures (pilot-metrics, review-deadlines / scheduled-refresh) are existing parallel-run flakes that pass on their own and also fail without this change.
    - Dev `qa-recovery.mjs` passes 48/48 with the **real dev gateway** (`source=concierge`, the replacement mapped to a real event), and again 48/48 with the kill switch off on dev (`source=deterministic`, `fallback_reason=disabled`). The flag was then deleted, and 0 synthetic `qa-day-%` users remain.
    - Prod: `prod-check` ALL PASS, and a signed-out `POST /recovery/suggest` returns 401. The model path was not exercised on prod with a signed-in account, because prod is checked signed-out only.

### Decisions

- Native apps still only read the diff and receipts and link to the web for revising, so Concierge suggestions are web-only for now. A native button would call the same endpoint.

### Outstanding (unchanged from pass 2)

- **Opt-in brief reminder with generic lock-screen copy:** `Resume when:` APNs/FCM credentials are verified (OP-EVO-015), or the owner scopes reminders to in-app or web push only.
- Pass 1 items 1, 3 and 5–8 keep their `Resume when:` lines.

### Exact replay

- API: `DATABASE_URL='postgresql:///openpride_local?host=/var/run/postgresql' node --experimental-strip-types --test test/plan-recovery-concierge.db.test.ts` (in `apps/api`).

### Drive reconciliation (2026-12-08, pass 3)

The Web log was updated in place (ID kept; the write was read back). See the dated pass-3 note on OP-EVO-2026-12-08-01 and the new row OP-WEB-024.
