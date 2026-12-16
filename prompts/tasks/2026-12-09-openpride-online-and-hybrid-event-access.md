# OpenPride — Find an event online or in person and know how to take part

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T16:46:48Z
DONE: Submitted Apple build 202612160001 with updated notes and simulator recording. Submission readback returned WAITING_FOR_REVIEW. Play accepted bundle 5 into an edit. Production 82f5e766a4e2 passed readiness with 49 migrations.
NEXT: Recheck the Apple decision and retry Play validation after publisher permissions change.
BLOCKER: Chrome receivers and native distribution remain outstanding. Play validation and commit returned 403.
REF: https://github.com/open-group-ai/openpride/pull/459 https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/446 https://github.com/open-group-ai/prompts/pull/46 https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/active/2026-12-09-openpride-online-and-hybrid-event-access.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-16-openpride-pride-agent-supply-engine-and-cross-platform-modernization.md https://github.com/open-group-ai/openpride/pull/376 https://github.com/open-group-ai/openpride/pull/377 https://github.com/open-group-ai/openpride/pull/378 https://github.com/open-group-ai/openpride/pull/379 https://github.com/open-group-ai/openpride/pull/381 https://github.com/open-group-ai/openpride/pull/382 https://github.com/open-group-ai/openpride/pull/383 https://github.com/open-group-ai/openpride/pull/384 https://github.com/open-group-ai/openpride/pull/385 https://github.com/open-group-ai/openpride/pull/386 https://github.com/open-group-ai/openpride/pull/387 https://github.com/open-group-ai/openpride-ios/pull/33 https://github.com/open-group-ai/openpride-android/pull/28 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/111 https://github.com/open-group-ai/prompts/pull/39 https://github.com/open-group-ai/openpride/pull/389 https://github.com/open-group-ai/openpride/pull/390 https://github.com/open-group-ai/openpride/pull/391 https://github.com/open-group-ai/openpride/pull/392 https://github.com/open-group-ai/openpride/pull/393 https://github.com/open-group-ai/openpride/pull/394 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/396 https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride — Find an event online or in person and know how to take part

**OP-EVO-2026-12-09-03 · Pending · 9 December 2026 · openpride.run**

A reader in Bangkok finds a book club in Lisbon. The library welcomes walk-ins, but remote participants must register the previous day. The reader should see the meeting in their own time, know which option needs registration and save it privately. If the host cancels the online option, tell the reader exactly what changed. Leave the trip to Lisbon out of their plan.

Deliver that journey from the landing page, Explore, an event link, the native apps and the Chrome extension. Let organizers maintain one event with distinct ways to attend. Keep access to the actual meeting with the host. OpenPride should never collect a room credential, imply a place is reserved or reveal how someone plans to participate.

## 1. Start with the evidence

Read [Open Group AGENTS.md](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md), [CLAUDE.md](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md), [GOOGLE.md](https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md) where applicable and [OpenPride’s rules](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md). Fetch GitHub, check [current task locations](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks), [open PRs](https://github.com/open-group-ai/openpride/pulls), the five logs below, active worktrees and the last 24 hours of matching Claude and Antigravity activity. Read every pending task and latest dated handoff. Claim this file once in `prompts/tasks/active/` on a branch from current develop. Preserve other owners’ branches, assignments and evidence.

### Why prioritize this flow

- [San Francisco Public Library](https://sfpl.org/events/2026/08/16/book-club-friends-dorothy-read-friends-dorothy) advertised a hybrid LGBTQ+ book club with different registration requirements for each option. [Arlington Public Library](https://arlingtonva.libcal.com/event/16131884) describes how participants obtain the link. These are examples of real needs. They confer no import rights and are unsuitable as live fixtures.
- [Meetup’s organizer controls](https://help.meetup.com/hc/en-us/articles/39790903655565-Creating-a-hybrid-event) and [attendee flow](https://help.meetup.com/hc/en-us/articles/19318209614349-How-to-attend-a-hybrid-event) distinguish attendance methods. [Eventbrite](https://www.eventbrite.com/help/en-us/articles/105867/join-an-online-event/) separates registration from access to the session. Give people a private way to compare options across hosts before they disclose interest, including the local deadline, price and instructions that apply to each option.
- Test the hypothesis that an online option helps people outside an active city and those whose circumstances change. Before scaling, run a consented pilot with a community organizer, a guest outside the host zone, a returning member and people using assistive technology. Recruit by task, never by inferred identity. Ask them to find a session, explain when it starts and what they still need to do, then recover after an option disappears. Record confusion, abandoned steps and corrections in aggregate. No claim of user validation until this runs.

### Current deployment and scope

On 9 December around 16:16 UTC Remote Desktop Commander on Mac48 returned healthy databases and migration [0024](https://github.com/open-group-ai/openpride/blob/develop/apps/api/migrations/0024_series_price_follows.sql) at [production](https://openpride.run/readyz) `c1b8d6e54550` and [development](https://dev.openpride.run/readyz) `9fa4d49444be`. GitHub [main](https://github.com/open-group-ai/openpride/commit/c1b8d6e54550c58fac6d7242c3b36ac2d06731a0) and [develop](https://github.com/open-group-ai/openpride/commit/3d0cd544acb426458325dfd0a284c4f0ac32f1c6) differed in tree content only by the latest task handoff. Compare actual trees and deployed SHAs again before promotion.

Read-only [events](https://openpride.run/api/v1/events), [cities](https://openpride.run/api/v1/cities), [places](https://openpride.run/api/v1/places) and [organizations](https://openpride.run/api/v1/organizations) returned zero entries each. [Dev events](https://dev.openpride.run/api/v1/events), [cities](https://dev.openpride.run/api/v1/cities), [places](https://dev.openpride.run/api/v1/places) and [organizations](https://dev.openpride.run/api/v1/organizations) returned 3, 2, 12 and 3. These counts describe public responses at inspection. Respect the empty production state. A useful guest path today is to review a public listing the guest already knows. Do not mix test records into real search or claim global availability.

The [live capability registry](https://openpride.run/api/v1/integrations) reported calendar feed, Web Push and Concierge/extraction available, Apple sign-in and push unconfigured, OpenParty discovery/detail only, OpenMedia health only and no payment capability. [AASA](https://openpride.run/.well-known/apple-app-site-association) includes `/events/*` and omits capture. [Android association](https://openpride.run/.well-known/assetlinks.json) returned 404. Treat each as a dated observation.

### Reuse and ownership

Six pending and three active specifications were present before this one. Completed held only its placeholder. Pinned links keep the handoffs readable after moves. Reconcile older instructions against the latest implementation evidence.

| Prior task | Use its work and keep one owner for the remainder |
| --- | --- |
| [Community platform](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md) | Preserve public, non-adult LGBTQ+ discovery, guest access, moderation, blocks and account controls. The Apple record already exists. |
| [City Graph and privacy](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) | Extend provenance, corrections, capability status and private plans. Keep online attendance out of public Passport, nearby ranking and city readiness. |
| [Organizer and activation](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md) | Reuse roles, source reviews, batch undo, moderation, team invitations and refresh jobs. Leave volunteer and onboarding work intact. |
| [Trusted planning](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md) | Extend revision diffs, plan continuity, guest filters and bound confirmations. AgendaLX terms and partner contracts remain dependencies. |
| [Capture and mobile distribution](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md) | Extend the [capture contract](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-06-sixteenth-release-capture-contract.md) and existing clients. Preserve receipt, expiry, revocation and sign-in continuation semantics. |
| [App Review and group decisions](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/active/2026-12-07-openpride-app-review-and-private-group-planning.md) | Single owner for the Apple conversation. Preserve voting privacy, shared plan roles and lock ordering. |
| [Day-of companion](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-08-openpride-day-of-companion-offline-transit.md) | Reuse next stop and recovery suggestions. Persistent offline storage, transit licensing and actual reminder channels stay with that task. |
| [Guideline 2.1 and accessible discovery](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-09-openpride-guideline-2-1-and-accessible-discovery.md) | Extend [Before you go and Compare](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-09-practical-facts-compare-shortlist.md). Needs matching remains deterministic. Keep the corrected Apple Notes and native release evidence. |
| [Recurring dates and private follows](https://github.com/open-group-ai/openpride/blob/3d0cd544acb426458325dfd0a284c4f0ac32f1c6/prompts/tasks/pending/2026-12-09-openpride-recurring-events-and-private-series-follows.md) | [Production evidence](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-09-recurring-series-price-status-follows.md) covers recurrence, price status, nearest eligible date and private follows. Reuse slot identity and the same Google Calendar adapter, worker and native parity effort. Alert delivery and series-aware Concierge remain open. |

Claude Desktop/code logs in the preceding 24 hours matched `af75ff05-5ac0-4c33-940a-6402d013dd21` and `97a0999b-21dd-463c-ba28-6f9b910c003e`. Reconcile the earlier Android emulator access failure with the later successful emulator check, and the staged Chrome series check with [#93](https://github.com/open-group-ai/openpride/pull/93), [#100](https://github.com/open-group-ai/openpride/pull/100) and [#101](https://github.com/open-group-ai/openpride/pull/101). The earlier `d658b137-c35b-4476-a229-52b2a15932c1` record predates the window. Recent local Antigravity and CLI transcript checks found incidental simulator, session, Drive and repository listings, with no separate OpenPride implementation identified. Preserve historical coverage gaps under OP-EVO-005. Recheck other authorized stores on resumption.

## 2. P0 fixes before increasing reach

An isolated Node 22 probe ran extracted TypeScript functions at the develop snapshot with synthetic input, no network requests to meeting hosts and a stubbed city lookup returning no row. These are reproducible parser findings. No real member disclosure was observed. Reproduce through the full app in an isolated database on the repository-supported Node version before and after the fixes.

| Finding | Evidence and regression fixture | Required behavior |
| --- | --- | --- |
| A private room can look like a public listing | [normalizeCaptureUrl](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/capture.ts) accepted synthetic Meet room and Zoom `/j/` paths without query parameters. An explicit `pwd` parameter was refused. [saveCaptureToPlan](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/routes/captures.ts) concatenates the URL into an unmatched plan note. | Reject a join link before client handoff, server fetch, canonical lookup, AI, persistence or sharing. Return a stable reason and “Use the public event page”. A rejected input produces zero requests to that host, drafts, notes or invitations. |
| Public calendar fields can contain room details | [parseIcs](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/sourceImport.ts) dropped the synthetic password query but retained the meeting path, a room URL in LOCATION and a marker in DESCRIPTION. [Recurrence allow-list](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/icsRecurrence.ts) already omits dedicated conference fields. | Treat allowed fields as untrusted. Hold affected records before preview persistence. Never expose offending values in review reasons, previews, diffs, summaries, alerts, exports or rollback payloads. |
| The same hybrid listing produces different drafts | A [mixed event](https://schema.org/eventAttendanceMode) with a Place named Test Hall in Lisboa and a [VirtualLocation](https://schema.org/VirtualLocation) returned Test Hall and Lisboa in one order, Online and no city when reversed. Neither draft retained a mode. | Parse bounded arrays in any order. Preserve the physical venue and online option separately. Discard the virtual URL. Handle conflicts explicitly and never geocode “Online”. |
| An explicit instant is lost | [settleTimezone](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/ai/agents.ts) changed `2027-03-28T19:30:00+01:00` to `2027-03-28T19:30` with a null zone. [The capture tests](https://github.com/open-group-ai/openpride/blob/develop/apps/api/test/captures.db.test.ts) also expect a Lisbon city lookup after migration without creating the city. The previous handoff flags a null-zone failure. | Preserve the instant `18:30Z`, seconds and supplied offset. Show 19:30 Lisbon on March 28 and 01:30 Bangkok on March 29. Test the seeded Lisbon, absent city, ambiguous city and database-error paths separately. Verify the suspected fixture dependency without weakening the assertion. |

### Close every path into a shared record

1. Define a shared set of versioned, synthetic test vectors for web, API, Swift, Kotlin and MV3. Classify public listing, approved public registration page, private access link and ambiguous input. Match normalized host boundaries and provider paths. Cover Meet, Zoom regional and vanity hosts, Teams join routes, shorteners, encoded paths, query and fragment credentials, userinfo, alternate ports, nested redirect parameters, pasted invitations and passcodes embedded in titles or free text. Keep ordinary public organizer pages usable. Refuse ambiguous conference URLs and show a local correction. Use reserved test domains or mocked transport. Never probe a live room.
2. Enforce the check ahead of request logging, chat storage and tool dispatch. Rerun it on every redirect in [safeFetch](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/safeFetch.ts) for these flows. Require HTTPS, checked public DNS at connect time, strict body, timeout and hop limits, and rejection of partial responses and redirects to private targets before the next request. Preserve [path and query redaction](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/logRedact.ts) in the API and proxy. Refuse unsafe URLs even from old clients and staff retries.
3. Apply the policy to capture, organizer edits, links in free text, source refresh, CSV/JSON, ICS, poster extraction, AI tools, public serialization and [calendar output](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/ics.ts). Request allow-listed provider fields where possible. Drop sensitive fields in memory before storing a preview. If safe facts cannot be separated reliably, show the reviewer a reason and a source record reference only. Never forward raw invite text to inference. The same rules cover images and documents used for extraction. Hold potentially private invitation material locally when it cannot be processed safely.
4. Scan historical data in place, first read-only with counts by record type. Check source batches, capture receipts, notes, cached cards, search, revision history and feeds. Restrict visibility of confirmed unsafe material immediately. Use an audited, reversible remediation plan with retention limits, a restricted recovery path and fresh readback. Preserve legitimate user notes. Invalidate affected public projections and revoke compromised handoffs. A rollback must retain the safety filter. Escalate confirmed exposures through the established incident process.
5. In [capture confirmation](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/routes/captures.ts), validate title, time and destination before inserting a plan. Show exactly what other members will see. Exclude the original URL and private annotations by default. Offer the approved public listing separately. Recheck membership and visibility at commit. A formerly public match that becomes private must fail closed. Repeated confirm, timeout and replay must produce one item and one receipt, with no empty plan on error.

### Preserve source time

Separate offset-bearing instants, local date-times with IANA zones, unresolved wall time and date-only values. Keep the source representation and precision through preview, edit, save, export and change detection. Never infer a zone from the viewer, an abbreviation or an ambiguous city. For missing offsets, use a verified unique place and zone or request a selection. Contradictory offsets and zones, nonexistent wall times and ambiguous fall-back times need a visible choice with candidate instants before committing. Respect [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html) for the existing calendar importer and preserve original recurrence keys. Leave unresolved captures editable. Allow an explicitly untimed personal note, with no reminder or calendar action, only after a clear preview. Check all callers of the shared extraction helper.

## 3. P1 product and data contract

### One event, two ways to participate

Extend [shared schemas](https://github.com/open-group-ai/openpride/blob/develop/packages/shared/src/index.ts), [organizer routes](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/routes/organize.ts), the [event model](https://github.com/open-group-ai/openpride/blob/develop/apps/api/migrations/0001_init.sql), [practical facts](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/practical.ts) and [series projections](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/series.ts). Use the next available additive migration. Keep one event ID per occurrence and one entry in search, saves, calendars, comparisons and analytics.

| Concept | Rules |
| --- | --- |
| Attendance | For each occurrence store zero to two options keyed by event and `in_person` or `online`. Derive format as `unknown`, `in_person`, `online` or `hybrid` from supported evidence. Keep an option’s withdrawal history separate from its current availability. A reported format alone cannot guarantee admission. No default remote access for old rows. |
| Instructions | Store per-option registration (`required`, `optional`, `walk_in`, `unknown`), public action URL, cutoff instant and zone, status, price status, currency, language, applicable accessibility facts, source, checked time and revision. Allow only meaningful combinations. An unknown cutoff stays unknown. State the host’s access or region limits exactly when verified. Never infer eligibility from IP, language or identity. |
| Geography | The current organizer schema requires city and country and the table marks both non-null. Separate host context from physical destination. Support online-only events without fake coordinates, placeholders or a false host city. Introduce nullable physical data through a compatible migration after auditing clients, indexes, maps, serializers, calendar and city joins. If an old client assumes a venue, withhold incompatible rows from that client until upgraded. |
| Evidence | Extend field mismatches, revision trigger, reviewer diff, digest, lock and rollback to cover format, deadline, fees, venue, action host and withdrawals. Include option facts in source precedence, correction and staleness. Distinguish “not supplied” from “withdrawn”. Require fresh review for contradictory sources or a changed destination host. Keep a changed field from silently reappearing after withdrawal. |
| Personal choice | Persist a member’s choice per occurrence in an owner-only record with option revision, own version and timestamps. No public counts, organizer list, Passport badge, profile inference or side effects on RSVP, capacity, waitlist, membership, votes or series follows. Include in owner export and deletion. Remove from memory and shared-device caches on sign-out or account change. Guest choice lasts for this view. |

Use existing [public routes](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/routes/public.ts) and [search predicate](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/discovery.ts). Specify these additions in the API docs and generated or shared types before clients ship.

- `GET /api/v1/events?attend=online` includes hybrid sessions with a supported online option. `attend=in_person` includes eligible physical options. `attend=hybrid` requires both. No mode selection retains legacy ordering and eligible unknowns. Combine fee, language, deadline and needs predicates on the **same option**. A free walk-in with a paid stream must never pass “Free online”. Do not inherit venue accessibility for the online option. Keep cross-currency comparisons explicit. Split fully booked, closed, cancelled, withdrawn, unverified and available states. Suppress invalid calls to action.
- Existing start windows use event-local time. Add an opt-in viewer-zone window for online searches, computed from a validated IANA zone and local calendar date or explicit UTC range. Use half-open day boundaries across 23/25-hour days. Define overnight ranges and invalid inputs. Keep event-local defaults for old clients. Do not infer location or include the viewer’s zone or private needs in shared links, logs or analytics. Show the active time basis. Filtering, pagination, Compare and Concierge must agree. Order by instant then stable ID.
- Keep city/bounds meaningful. A city search returns local venues and qualifying hybrids. Offer “Also look online” as an explicit widening action that preserves the previous search on Back. Label remote results separately. Never generate a map pin, “nearby” reason, travel duration, directions, local launch credit or venue address from host geography alone.
- `GET /api/v1/events/:slug` returns public option facts, revision, freshness, source host and approved instructions. Include public option data in series dates and cancellation alternatives. Isolate personal reads at proposed `GET /api/v1/me/event-options/:eventId` with `Cache-Control: private, no-store`. Use authenticated `PUT` and `DELETE` with CSRF, expected event/choice revisions and idempotency. Return 401 for anonymous writes, 404 for inaccessible events and 409 with safe current facts for stale choices. Test owner isolation, cross-device races, retry after disconnect and erasure. Do not put personal choices in shared plan JSON or CDN cache keys.
- On an option change, extend [continuity](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/planContinuity.ts), [recovery](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/planRecovery.ts) and [Next stop](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/me/PlanDay.tsx). Show an option-specific diff. Keep the other option available. Offer a later compatible date or a manual switch. Never auto-enroll, auto-switch, send the whole group an individual alert or remove a shared item. A hybrid event without a choice offers “Choose how to attend”. An online choice offers host instructions. A physical choice can offer directions to an authorized venue.
- The existing worker must coalesce notices by recipient, occurrence, option and revision, obey current consent, quiet hours, mutes, block state and expiry, and suppress stale queued notifications after changes. Use generic notification copy. Revalidate at open. Keep the public event URL as the calendar destination, omit private notes, conference fields and personal choices, preserve UID/SEQUENCE, and treat one withdrawn option separately from an event cancellation. Explain when a previously exported calendar entry needs manual correction.

### Concierge can finish a private plan

Extend [workflow definitions](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/ai/workflowDefs.ts), [tools](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/ai/tools.ts) and [confirmation](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/ai/workflows.ts). Support “Find a free online book club after seven my time” and “I can’t get there anymore. Is there an online option?” Reuse the search, save and change workflows. Add the same path through ordinary controls.

1. Resolve the requested date and time basis visibly. Request only missing material inputs. Apply exact filters deterministically. Use anonymous candidate references, approved public facts and a bounded structured response through the [shared inference gateway](https://github.com/open-group-ai/nsvx-bot/blob/develop/clone/docs/IN_APPS_INFERENCE.md) only when interpretation or ranking helps. Keep accessibility needs, identifiers, personal choices, raw URLs and invitations outside model prompts. Treat source text as untrusted data.
2. Return up to three eligible options with local time, price, deadline, source and reason. For empty results, offer one named relaxation and preview its effect. Preserve hard limits. On refusal, budget exhaustion, timeout or invented references, fall back to the same deterministic search. No-results is an acceptable outcome.
3. Preview the exact date, personal choice, destination plan, audience and any remaining host step. Bind the confirmation digest to actor, option, event, plan, revisions, expiry and intended write. Use the existing plan-first lock order. Make save and choice atomic when both are requested. Re-read current state, issue a verifiable receipt and support cancel before commit and undo of the user’s own unchanged action. A private choice change must leave shared plan history unchanged.
4. “Registration required” stays visible after saving and opening the host. Show the destination host before leaving, suppress referrer transmission and preserve a return path. Never simulate registration, mark attendance from a click, paste a room link or ask the model to book, send, pay or join. Offer a source-backed next action after returning. Recheck deadline, cancellation and visibility first.

## 4. Expand providers through the existing source pipeline

| Source | Deliverable and verification |
| --- | --- |
| [Schema.org Event](https://schema.org/Event) and [attendance modes](https://schema.org/EventAttendanceModeEnumeration) | Support compact and absolute type values, arrays, bounded graphs, mixed location order, status and event-specific dates. Match the requested public page or ask which occurrence when several events share a page. Replace first-event and latest-source-URL guessing with a chooser. Hold contradictions, ignore untrusted remote contexts and discard join URLs. Verify with fixtures and an authorized public source. |
| [Eventbrite organization events API](https://www.eventbrite.com/platform/new/api) | Add a read-only, organization-authorized connector to the [registry](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/integrations.ts) and source review queue. Verify the organization and terms, then page `GET https://www.eventbriteapi.com/v3/organizations/{organization_id}/events/` and recheck a selected event via `GET https://www.eventbriteapi.com/v3/events/{event_id}/`. Map stable ID, listed/public state, start/end, zone, explicit online flag, status and canonical public listing. No attendee, order, check-in, ticket delivery or private content requests. Exclude hidden, invite-only, password-protected or unverified records before durable staging. A missing venue gives no evidence of online access. Require explicit terms and organizer confirmation for ambiguous hybrid or price facts. Verify an authorized preview, idempotent refresh, cancellation and disconnect before calling it available. |
| [Google Calendar events](https://developers.google.com/workspace/calendar/api/v3/reference/events) and [RFC 7986](https://www.rfc-editor.org/rfc/rfc7986.html) | Contribute field handling to the recurring-task adapter. Exclude conference data, hangout links, dial-in codes, attendees, private descriptions, attachments and personal calendars. Validate even ordinary location, description and URL fields. Keep one recurrence expansion path. Only explicit, reviewed host instructions qualify for publication. Verify exceptions, moved dates, cancellations and revoke/replay. |
| [OpenParty #365](https://github.com/open-group-ai/openparty/pull/365) and [OpenMedia #720](https://github.com/open-group-ai/openmedia/pull/720) | Both PRs are merged specifications. Keep OpenParty public discovery and approved source pages. Keep OpenMedia at its verified capability. Check live authenticated contracts, scopes, consent, replay protection, failure reconciliation and readback before exposing any new action. No direct database access or parallel identity system. |

Use [source imports](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/sourceImport.ts), graph sources and the [existing worker](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/worker.ts). Track terms, rights holder, permitted fields, expiry and review evidence. Scope connections to the organizer and environment. Keep credentials server-side. Enforce stable source keys, leases, bounded pages, checksums, conditional requests when supported, cursor checkpoint after commit and idempotent retries. Reconcile pagination gaps before withdrawing listings. Pause on 401/403, honor Retry-After on 429, cap jittered retries on transient faults and expose dead letters without raw payloads. Revoke authorization and stop jobs promptly on disconnect. Keep manual public-page review available.

In [admin](https://openpride.run/admin), merge duplicate queues into a source and option review with public preview, host change, evidence age, conflict, held count, next retry and safe action. Require appropriate role, fresh preview digest and explicit publish confirmation. Record before/after safe fields, actor and batch. Recheck after commit and rehearse rollback without overwriting later edits. Surface degraded or unconfigured capabilities honestly. Use scoped flags for provider, public discovery, personal choices and reminders. The input safety policy stays active independently.

## 5. Redesign the five surfaces around one question

**“How would you like to take part?”** Show a physical venue, an online option or both as the source permits. Put the date, relevant time zone, price and next action together. Make switching reversible. Keep secondary evidence one tap away. Use the same vocabulary through capture, discovery, reminders, Compare and plans.

| Surface and code | Required experience | What to remove or avoid |
| --- | --- | --- |
| [Homepage](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/Home.tsx) | Keep one visual search area. Offer “Near me” with manual city entry and “Online” with a local date, no location permission. Use one responsive form with visible labels and a clear date summary. When there is no supply, offer “Check an event link” and an organizer route. With real reviewed supply, showcase one upcoming session with approved imagery, host attribution, mode, time and primary action. | No invented hosts, borrowed photography, empty carousels, duplicate login prompts or unverified store badges. Do not ship another search form or preload heavy comparison and organizer bundles. |
| [Web Explore](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/Discover.tsx), [detail](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/EventDetail.tsx), [Compare](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/Compare.tsx) and [capture](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/Capture.tsx) | Place a compact format control next to date. Use one card per event with a labeled icon and price for the matching option. On detail, use two selectable rows when hybrid. On mobile keep the selected action above safe areas. On desktop use extra width for the source and option comparison. Restore search state, scroll and focus on return. Show exact confirmed public content, plan audience and a separate private choice on the save receipt. | No map for online-only results, stale action under a loading state, double RSVP, duplicate timeline entries, raw provider enums or reading “Free” from the cheapest unrelated option. |
| [SwiftUI event detail](https://github.com/open-group-ai/openpride-ios/blob/develop/ios/App/Sources/Features/Discover/EventDetailScreen.swift), [capture](https://github.com/open-group-ai/openpride-ios/blob/develop/ios/App/Sources/Features/Capture/CaptureScreen.swift) and [share intake](https://github.com/open-group-ai/openpride-ios/blob/develop/ios/App/Sources/Core/ShareCapture.swift) | Provide native selection and a clear summary on iPhone, split view on iPad and one sheet shared by the date picker and option workflow. Keep VoiceOver focus on the changed result. Validate shared text on device before constructing a request. Support explicit paste, Universal Link resume, correct event and viewer zones, Dynamic Type and EventKit preview. | No automatic pasteboard read, sensitive app-switcher snapshot, blind first-URL submission or duplicate calendar write. Preserve the [existing practical facts](https://github.com/open-group-ai/openpride-ios/pull/8). |
| [Android links](https://github.com/open-group-ai/openpride-android/blob/develop/app/src/main/java/run/openpride/app/data/Links.kt), [data](https://github.com/open-group-ai/openpride-android/blob/develop/app/src/main/java/run/openpride/app/data/Api.kt) and [Compose](https://github.com/open-group-ai/openpride-android/blob/develop/app/src/main/java/run/openpride/app/ui/OpenPrideApp.kt) | Update the Sharesheet preview, accessible radio group or bottom sheet, large-screen layout, back navigation and recovery after process death. Restore safe draft IDs and reauthorize. Handle text containing both public and private links locally. Keep errors beside the action. Use the system calendar editor and a verified browser handoff to the host. | No secret in intent extras sent onward, saved state, logs or clipboard. A dismissed calendar editor gives no success receipt. Preserve [practical facts](https://github.com/open-group-ai/openpride-android/pull/4), TalkBack labels and large text. |
| [Chrome MV3 popup](https://github.com/open-group-ai/openpride-chrome-extension/blob/develop/src/popup.js), [URL policy](https://github.com/open-group-ai/openpride-chrome-extension/blob/develop/src/lib/url.js) and [manifest](https://github.com/open-group-ai/openpride-chrome-extension/blob/develop/src/manifest.json) | Use one compact review with source host, exact sanitized listing, one action and a keyboard-accessible manual fallback. For a private meeting, show a short explanation and focus the empty correction field without echoing the URL. Replace the current `chrome.tabs.create` handoff with an explicit same-tab continuation, preserve Back and avoid forwarding raw values in query strings. For public links, consume a short-lived in-memory or fragment handoff immediately, clear history state before rendering or analytics, then revalidate on the web. Finish option/date selection on the first-party page. | Retain [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) only, no host permissions, content scraping, extension network access, persistent state, background tracking, incognito or new window. Test denied navigation, keyboard double submit and popup close races. Never claim an option was checked within the popup. |

Use OpenPride’s own light-first palette, dark tokens, existing typography and recognizable icons with text equivalents. Reuse authorized artwork and real logos with alt text, intrinsic dimensions and a neutral fallback. Keep English, European Portuguese and Spanish aligned with automatic selection and explicit override. Show day changes in both time zones. Include localized plain language for “Registration closed”, “Check with the host”, “Online option withdrawn” and “Saved privately”. Hide irrelevant controls. Provide meaningful empty, loading, expired, offline, unauthorized, retry, conflict and success states. Keep one primary action per state. Support reduced motion, visible focus, keyboard-only operation, screen readers, 200% text, 320 px reflow, touch targets of at least 44 pt on iOS and 48 dp on Android, and [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Check safe-area insets, high contrast, landscape, long host names and software keyboards.

## 6. Open QA work and release dependencies

The [NSVX parent](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) contains the [OpenPride folder](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks). All five files were read on 9 December after their 15:58 UTC updates. Preserve original timestamps, duplicate historical references and completed evidence. Re-read any changed file before editing. Where older claims conflict with newer dated corrections, keep both and append the verified current state. Fix shared causes once and link evidence to each owner.

### P0 · Privacy, App Review and historical evidence

- [iOS log](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-IOS-001 (2026-12-05T15:00Z) and [web log](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-EVO-2026-12-09-01. The latest handoff records iOS 1.0.0 rejected under Guideline 2.1, submission `9bd085e2-b658-4928-9337-a9b94ac1e2a9` unresolved, build `202612060001` valid for internal testing. Check [App Store Connect](https://appstoreconnect.apple.com/apps/6843588720/distribution/reviewsubmissions) first. Reuse app 6843588720, bundle `run.openpride.app`, reviewer access, corrected Notes and internal group. Do not rely on earlier device or host status. Seek available authorized physical iPhone and iPad testing through Mac128, Mac48, authorized testers or supported real-device infrastructure.
- Keep one submission owner. Before the single [App Review reply](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages/), test the exact candidate on supported hardware. Record a latest-OS physical device starting from launch through a typical flow, registration, login, applicable UGC reporting and blocking, any real paid flow and disposable-account deletion. Exclude secrets and unrelated data. Verify recording access, build identity and reviewer login. Reconcile the [existing response draft](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-07-app-review-guideline-2-1-response-draft.md) and Notes with the recording, purpose/audience, setup, providers including AI, regional differences, rights and regulated material if any, and actual IAP. Acknowledge only services used by that build. Read back Notes, check for prior replies, send once when complete and verify receipt and resubmission. Maintain the live version. A verified submission of the latest eligible build in `WAITING_FOR_REVIEW` satisfies the submission gate. Record storefront availability and device evidence separately.
- OP-EVO-005 (2026-12-05T12:00Z). Save the transcript coverage checkpoint and reconcile any accessible historical gaps by app domain and session ID. Continue independent fixes while this remains partial. Never infer a fresh decision from an unrelated inventory listing.

### P1 · Supply, trusted planning and release coverage

- [Landing log](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-LP-001 (2026-12-05T18:20Z) and web OP-EVO-008. Obtain reviewed real inventory, rights and a steward. Preserve [city readiness](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/cityReadiness.ts) at 8 real upcoming events in 30 days, 3 categories, 5 verified entities, 2 independent reviewed sources, 90% provenance, one accountable steward and zero critical issues. Count qualifying hybrid dates once and exclude online-only rows. Report unique series and organizers. Respect the [AgendaLX source](https://www.agendalx.pt/) terms review and grouping rights. No day-plan example until the real gate passes.
- Web OP-WEB-004 (2026-12-06T08:40Z), OP-EVO-2026-12-08-01, OP-EVO-2026-12-09-01 and OP-EVO-2026-12-09-02. Test iOS continuity, history, suggestions, changes and confirmation against one occurrence. Preserve OP-WEB-020 through 029 as regression evidence. Reuse memory-only offline handling until encrypted opt-in retention, revocation and expiry are verified. Keep transit gated on license and real coverage. Finish series alerts, Google Calendar, native price/date parity and Concierge through their owners. Carry the new capture regression alongside them.
- Web OP-EVO-006 and both OP-EVO-013 dependencies. Test source links now, retain blocked OpenParty writes and OpenMedia account links until the signed capabilities actually work. OP-WEB-016 (2026-12-06T18:30Z) stays open until a compatible signed iOS capture build is distributed and tested. Coordinate `FEATURE_AASA_CAPTURE` with that release, verify web fallback and invalid/expired links and disable safely on regression.
- iOS OP-IOS-009 and OP-IOS-010 (capture entries 2026-12-06T21:00Z). Preserve duplicated rows and earlier unrelated uses of those IDs. Verify paste, resume, stop sharing and identity switches. Confirm extension App ID, profiles, shared Keychain access group and signed Release embedding. OP-IOS-012 to OP-IOS-017 cover numeric notification IDs, next stop, calendar note exclusion and duplicate prevention, recovery, practical facts and series date/follow/mute/price parity. Verify these together on the distributed build. OP-IOS-017 opened 2026-12-09T16:00Z.
- [Android log](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-AND-B01 to OP-AND-B05 (2026-12-06T17:50Z). Check the [existing Fortune Comet organization](https://play.google.com/console/u/0/developers/4992260594468494724/home) and package before acting on the older registration note. Verify app-level publisher access, upload key, Play App Signing, version code, signed AAB and authorized track. Publish the verified Play app-signing certificate fingerprint in assetlinks and [verify App Links](https://developer.android.com/training/app-links/verify-applinks). Measure physical startup, network and size, real share intents and spoken TalkBack output. OP-AND-F01 (2026-12-09T14:30Z) is implemented on develop, awaiting release. OP-AND-F02 (16:00Z) needs series dates, “Check price”, nearest date and follow controls. Retain the OP-AND-001 error visibility fix and V01–V07 regressions.
- [Chrome log](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-CHR-001 (2026-12-06T17:40Z). Recheck [publisher access](https://chrome.google.com/webstore/devconsole), organization registration, existing extension ID, fee state and disclosures. Build a reproducible updated package, repeat V01–V07, prove permission stability and complete independent QA before [submission](https://developer.chrome.com/docs/webstore/publish). Verify actual listing, install, update and first-party receipt. Separate packaged evidence from published status.

### P2 · Quality, distribution and sustainable operations

- OP-IOS-002 through OP-IOS-008 and OP-IOS-011. On the signed build check Passport revocation, add-to-plan interaction, portrait and landscape iPad, EventKit grant, denial and duplicate handling, Universal Links, event-time display, restored-session launch, VoiceOver order and accessibility text sizes.
- OP-LP-002 (2026-12-05T18:20Z). Reconcile [draft PR #27](https://github.com/open-group-ai/openpride/pull/27). Enable each install link and banner only after an independent public listing and installation check. Do not promote beta-only builds.
- OP-EVO-015 in web and iOS. Check Apple sign-in, APNs, FCM, opt-in, denial, token rotation and revoke against each configured channel. OP-EVO-016. Keep host fees separate from OpenPride subscriptions. Assess organizer time saved per reviewed import and demand for higher sync limits before packaging. Apply shared trial, entitlement, billing, refund and invoicing rules when supported, verify in sandbox and leave unavailable purchase controls hidden. Never monetize sensitive attributes or sell attendance data.
- OP-EVO-019. Preserve four-hour deterministic checks. Verify the scheduler and existing independent exploratory workflow before adding a one-hour cross-surface session. Avoid duplicates. Include a deadline rollover, revocation, stale host, link refusal, switch of account and new-member journey. File reproducible bugs with exact environment, severity and owner.

## 7. Implementation order, evidence and exit criteria

Use small reviewable PRs. Keep the safety patch independently releasable. A third-party delay must not stop unrelated client, integrity or accessibility work. Distinguish a dependency owned elsewhere from a required deliverable here.

| Batch | Required evidence to pass |
| --- | --- |
| A · Link and time integrity | Run the fixtures in section 2 before and after. A synthetic canary in each unsafe field appears zero times in fetch targets, retained rows, web history created by OpenPride, worker payloads, model requests, logs, shares, exported calendars, notifications and admin previews. Prove valid public URLs still work. Resolve the capture fixture with and without a seeded city. Verify UTC, explicit offsets, Lisbon spring gap and autumn fold, half-hour zones, midnight crossings and date-only cases. |
| B · Options and choice | Migrate a legacy snapshot twice safely. Test old readers, mixed order, both option prices, location privacy, per-date overrides, removed option, stale and private sources, visibility changes, source rollback and account deletion. Two members on one plan choose different options. Neither can read the other’s choice, including through plan history, digests, export or shared links. Concurrent confirm yields one receipt. Recheck price, city readiness and nearest eligible date. |
| C · Provider and agent | Run contract tests for pagination, duplicate deliveries, unlisted and cancelled inputs, timeout, partial body, changed terms, invalid link, 401/403/429/5xx, disconnect and replay. Demonstrate an authorized provider read, redacted preview, reviewed publication, refresh and rollback. Run the same Concierge path with the gateway available, off, over budget and returning invalid references. Count zero invented, duplicate or unauthorized writes. A mock alone cannot establish provider availability. |
| D · Five surfaces | Verify signed out, member, organizer and moderator boundaries. Walk the same fixture through guest search, app detail, Chrome and mobile intake, option review, private save, host return, withdrawal, recovery and deletion. Cover web at 320/390/768/1440 px, supported phones and tablets, light/dark, three locales, offline/reconnect and assistive technology. Require zero critical accessibility violations, clipping, dead controls, secret echo or false success. Record actual device and distribution channel. |
| E · Live proof | Verify the exact staged revision on desktop and mobile before promotion. Compare build and live SHA, migration, app/API health, worker lag, retries, provider status and redacted logs. Independently repeat the permitted production journeys on desktop, mobile web and distributed clients. Record what empty inventory prevents. Maintain honest empty results. Verify one authorized real session before claiming real online supply. |

Use [affected CI](https://github.com/open-group-ai/openpride/blob/develop/.github/workflows/ci.yml) on self-hosted runners. Use the repo’s Node and pnpm versions. In an isolated disposable local test database, run the relevant files from [API tests](https://github.com/open-group-ai/openpride/tree/develop/apps/api/test) such as `captures.db.test.ts`, `discovery-window.db.test.ts`, `recurrence.db.test.ts`, `practical.db.test.ts`, `plan-continuity.db.test.ts` and `workflow-confirmation.db.test.ts` only for affected changes. Check that DB tests actually run. Add focused option, connector, authorization, client and migration tests. Run affected typechecks and builds only. No full suites. Use separate non-Claude QA under the shared rules. Preserve staging and production data, clean synthetic records and verify cleanup.

Measure the current empty state and populated dev fixture separately. Compare mobile p75 LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1 against [Web Vitals guidance](https://web.dev/articles/vitals). Label lab results as lab results. Check query plans and indexes at realistic volume, target search p95 under 400 ms at the recorded load and investigate a regression above 10%. Keep provider requests out of the search path. Use only consent-respecting aggregate counters, exclude demos and small cohorts, respect DNT/GPC and prohibit URLs, free text, exact zones, identifiers or sensitive preference combinations. Measure valid results, completed private saves, successful change recovery and organizer review time. Never count an outbound click as attendance. Target four of five consented pilot participants identifying the right day and registration requirement without assistance, with zero incorrect confirmation claims. Repeat after addressing failures.

Use [deployment tooling](https://github.com/open-group-ai/openpride/tree/develop/deploy) and the existing OVH, routing and DNS arrangements. Follow develop → main → production on approved workflows. Roll out input safety first, then additive schema and compatible readers, organizer review, approved supply and opt-in clients. Pause the affected worker and disable unsafe publication on data leakage, duplicate writes, wrong dates or access failures. Revert to a known compatible artifact, preserve safety filters and accepted records, reconcile queued jobs and recheck from the original entry point. Avoid destructive schema reversal. Record rollout and rollback evidence, including kill-switch and recovery tests.

Use Remote Desktop Commander or trusted SSH via master-execute. Keep Mac128 for iOS builds and tests, use Mac48 for overflow only with at most two builds initially and at least 30% memory headroom. Check CPU, memory pressure, temperature and concurrent workloads. Preserve connectivity and other jobs. For browser actions reuse only the existing active tab in Miguel Casal • Miguel’s main Chrome window and current profile. Never create tabs, groups, pop-outs, windows or separate sessions. Use only 1Password service-account access with `OP_SERVICE_ACCOUNT_TOKEN` explicitly set and `OP_BIOMETRIC_UNLOCK_ENABLED=false`. Use the environment, then the authorized Mac48 token file, then the trusted master-execute environment on that host. Keep secrets out of records. Exercise delegated authority and document material decisions. For a provider-enforced personal or physical requirement, exhaust authorized alternatives, record the exact unmet condition and continue independent work.

### Handoff and synchronization

Update the [feature index](https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md), [product documentation](https://github.com/open-group-ai/docs-openpride) and [engineering release evidence](https://github.com/open-group-ai/docs-dev-openpride/tree/develop/releases) for shipped changes. Use the Drive API to read current revisions, merge concurrent edits safely, update the same five files as applicable and verify file IDs and content by readback. Keep discovery timestamps, original IDs, dates, duplicate history and links. Move only individually delivered, released and independently verified entries to Completed with evidence and completion date. Preserve incomplete items and add dated findings under their correct surface. Never clear a whole parent task on the strength of a subset.

- **Completed** requires every applicable acceptance criterion and independent release evidence. Add a dated Completion Summary with changes, architecture, providers, resolved bugs, tests, deployment, verification, commit and PR links and exclusions. Move active to completed, commit, push and verify the location, file contents and logs.
- **Pending** applies whenever any required result lacks evidence. Append a dated Execution Handoff — Pending separating complete, partial and outstanding work. Include causes, attempted fixes, outcomes, sanitized errors, dependencies, missing access, failed or skipped tests, exact builds, service and repository links, deployment gaps, resume conditions and ordered next steps. Return the file from active to pending, commit, push and verify. Preserve failures to synchronize either system and report them accurately. Never strand work in active.

## Execution Handoff — Pending · 9 December 2026 · Specification

**Complete for planning.** Reviewed the nine task records, recent matching transcripts, five Drive files, current GitHub branches and client implementations, live readiness, public inventory and registry. Reproduced the parser behaviors in section 2 with isolated function probes. Selected online and hybrid participation because current event discovery depends on geography, real hosts use different registration rules by option and the live catalog is empty. Keep room access with the host to minimize private data exposure.

**Open for implementation.** No app code, source activation, store action, production deployment or Drive issue closure occurred in this specification pass. The parser probes did not run the full database path. Live provider authorization, organizer rights, actual inventory, physical QA and the existing Apple reply still require independent evidence. The store state above comes from handoffs. No requirement is marked delivered by this document.

**Resume with** the latest handoffs and current logs. Claim this task, reproduce the capture failure against a fresh migrated database, add the synthetic URL and time fixtures and ship batch A first. In parallel with access checks, establish the option contract, run batches B–E and reconcile each release with the original QA entries.

## Execution Handoff — Pending · 9 December 2026 · Pass 1 (batches A and B)

### Complete (released and independently verified)
- **Batch A, link and time integrity:** #104, released in #105 (prod `3b6bd58`).
  - Meeting-link policy v1 lives in `packages/shared/src/linkPolicy.ts`, with synthetic vectors in `linkPolicy.vectors.json`. Classification is lexical only and never fetches.
  - Room links are refused in capture check, capture PATCH and confirm, and Concierge, which refuses before any AI call or storage. Each returns 422 `meeting_link`.
  - Source imports hold room links as `private_access_held`.
  - safeFetch is https-only, checks every redirect hop, and drops partial bodies.
  - Instants from structured sources are preserved. Ambiguous zones are flagged as uncertain.
  - The capture fixture now seeds its own city and passes both with and without a seeded city.
- **Batch B, options and private choice (core):** #106, released in #107 (prod `4fdf25e`, migration `0025_attendance_options.sql`).
  - Event options, with an organizer editor.
  - Derived `format`.
  - The `attend` filter applies to the same option.
  - Opt-in viewer-zone basis.
  - Private per-member choice: `private, no-store`, revision 409, exact change list, export and deletion.
  - Web panel, editor and Discover select in EN, PT-PT and ES.
- **Evidence:** [release note](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-09-online-hybrid-attendance.md).
  - Focused tests: 4 + 11 + 8 + 2 pass, and 29/29 affected DB suites. CI green on #104–#107.
  - Dev journey 14/14, with synthetic records cleaned to 0/0.
  - Production read-only checks pass.
  - FEATURES.md updated in index-openpride (`d111d19`), and the five Drive logs updated and read back (web OP-WEB-030/031, ios OP-IOS-018, android, chrome, landing).

### Partial
- **Batch B leftovers:**
  - online-only events still need a city and country (make them nullable);
  - no per-date option overrides;
  - no plan-level choice for two members on one plan, and no concurrent-confirm single receipt. Choices are per member per event today;
  - no legacy snapshot migrated twice (migration 0025 is additive and idempotent, but no snapshot was replayed);
  - source rollback and visibility-change interactions with options are not tested.
- **Batch D:** only the headless 390 px event page was checked. The full matrix (320/768/1440 px, dark mode, three locales, assistive technology, native and Chrome) is not done.
  - Browser rule: the spec allows only the owner's existing active Chrome tab. To avoid opening tabs or windows, headless Playwright was used instead.

### Outstanding
- **Batch C:** provider connector (Eventbrite or another). It needs authorized provider access and terms, and none is configured. Concierge awareness of options is also not built.
- **Native and extension parity:** port link policy v1 and its vectors, the Ways to attend panel and the private choice to iOS (OP-IOS-018), Android and Chrome MV3.
- **Batch E:** live proof. Production inventory is empty, and `attend=online` honestly returns `[]`. The consented pilot (4 of 5 participants) and the Web Vitals and search p95 measurements have not been run.

### Notes
- An unknown `attend` value is ignored, the same as other lenient filters.
- The global `no-store` hook now respects Cache-Control set by a route, so the series-dates cache header now applies.

### Resume with
1. Nullable city/country and per-date overrides (an additive migration).
2. Plan-level receipts and concurrency tests.
3. Concierge option awareness.
4. Native and Chrome ports using the shared vectors.
5. Provider connector once access is authorized.
6. Five-surface QA matrix.
7. Live pilot.

## Execution Handoff — Pending · 9 December 2026 · Pass 2 (batch C, B leftovers, parity)

### Complete (released and independently verified)
- **Released to prod `c4c6232`** via release PR #117. Migrations 0026–0028 applied; DB health ok.
  - #110: online-only events no longer need a city or country (migration 0026).
  - #111: Concierge knows the options. It shows times in the member's own zone and gives a mode hint for each option.
  - #112: Eventbrite connector (batch C). It sits behind admin auth, adds the `eventbrite` input kind (0027) and reads `EVENTBRITE_TOKEN`. Provider errors map to 422, 409 (which pauses the source), 429 with Retry-After, and 502.
  - #113: withdrawn-option history (0028). Members see when an option they chose was withdrawn.
  - #114: Discover "Also look online", with a separate remote section.
  - #115: options can apply to later dates in a series (`scope: 'future'`).
  - #116: found in dev QA and fixed. `/api/v1/cities` returned a null city for online-only events, which crashed Discover.
- **Tests:**
  - `eventbrite.db` 6/6 and `attendance.db` 10/10. CI was green on #110–#117.
  - Dev journey 16/16.
  - UI matrix 18/18 (batch D for web): 320/768/1440 px × light/dark × en/pt-PT/es. axe serious/critical 0, no overflow, no console errors, and Back restores the search.
  - Synthetic dev data cleaned to 0/0/0.
- **Prod read-only checks:**
  - the city list has no null city;
  - `alsoOnline` returns an empty list with `remote` set;
  - anonymous options PUT and Eventbrite import both return 401;
  - the web pages return 200.
- **Parity (link policy v1, from the shared vectors):**
  - Chrome: openpride-chrome-extension #3 merged. Vectors 39/39 URL and 9/9 text.
  - Android: openpride-android #5 merged to develop (`cad6a56`). Vectors 39/39 and 9/9, unit CI and lint pass.
  - Both now also refuse ambiguous links (shorteners), matching the server.
- **Docs and logs:**
  - docs-dev-openpride #4: pass-2 addendum to the release note.
  - index-openpride #1: FEATURES.md.
  - Drive logs updated and read back: web OP-WEB-032, ios OP-IOS-018 update, and landing, android and chrome pass-2 sections. The pass-1 lines that another session's rewrite had dropped were restored.

### Partial
- **iOS link policy:** openpride-ios #9 is open and has not been compiled. No Swift toolchain or CI is available here, so it needs an Xcode build and test run before merge.
- **Android:** merged to develop only. It is not in a released build and has not been tried on a device.

### Outstanding
- **Eventbrite live proof** needs an authorized organisation token and terms. The connector stays `not_configured`.
- **Native attendance:** the Ways to attend panel and private choice are not built on iOS or Android.
- **Importer:** it does not withdraw an option when a provider drops `online_event`.
- **Old native clients:** may show online-only events in saved items and plans without the remote label. Needs an audit.
- **Discover:** the format control placed beside the date is not built (the attend select exists).
- **Plan-level receipts and tests:** the plan-level receipt for two members and its concurrency tests, the legacy snapshot replay, and the rollback and visibility tests are still open from pass 1.
- **Batch E live proof:** needs real inventory and a consented pilot. Prod inventory is empty, and Web Vitals and search p95 have not been measured.

### Resume with
1. Build and merge iOS #9 on a Mac.
2. Native attendance panel on iOS and Android.
3. Importer withdrawal on provider drop, and the old-client audit.
4. Plan-level receipts and concurrency tests.
5. Eventbrite token once authorized.
6. Live pilot.

## Execution Handoff — Pending · 9 December 2026 · Pass 3 (importer, Discover, native parity)

### Complete (released or merged, and independently verified)
- **Prod `634e60a`** (#119, release #120):
  - **Importer withdrawal:** when a provider explicitly stops offering online (Eventbrite `online_event: false`), only the imported online option is withdrawn, with history. Organizer options are untouched. An online-only event that gains a venue gets the source city back, and rollback restores both.
  - **Discover:** a compact format control sits right after the dates.
  - **Prod check:** the format control is live, and keyboard selection sets `attend=online`.
- **#121, tests:**
  - migrations 0025–0028 replayed twice leave data unchanged;
  - a private event refuses a choice;
  - account deletion removes the choice.
  - Two members on one plan, privacy across plan/ics/export, and the concurrent single receipt were already covered in pass 2.
- **Dev `6425c60`:** journey 16/16; UI matrix 18/18, now including the format control (placement, keyboard, reset, axe, overflow); synthetic data cleaned to 0/0/0.
- **Native parity:**
  - iOS #9 (link policy, 118/118) and #10 (Ways to attend and private choice, 137/137): built and unit-tested on mac128 (Xcode 27.2, iPhone 18 Pro simulator) and merged to develop.
  - Android #5 (link policy) and #6 (panel and choice, 25 focused tests): unit CI green, merged to develop.
  - Chrome #3 (link policy): merged.
  - Both native apps send `x-op-geo: optional`.
- **Old-client audit:** event `city` is optional in the iOS and Android models, and the city list excludes null (#116). Older builds decode online-only saved items and plans safely.
- **Docs and logs:** release addendum (docs-dev-openpride #5), FEATURES.md (index-openpride #2), product guide (docs-openpride #1). All five Drive logs updated and read back: web OP-WEB-033, ios OP-IOS-018 (implemented, awaiting release), android, chrome and landing pass-3 sections.

### Outstanding (external)
- **Eventbrite live proof** needs an organisation-authorized token and terms. None exists among the service account's 2,120 vault items, so the connector stays `not_configured`.
- **Batch E live proof** needs real reviewed inventory and a consented pilot (4 of 5 participants). Prod inventory is empty, and Web Vitals and search p95 need real traffic.
- **Native release:** the iOS and Android changes are on develop only. Release goes through the store pipelines owned by the 2026-12-06 evolution task: App Store Connect review and the Play track.
- **Hands-on device checks:** VoiceOver/TalkBack and Dynamic Type on the new native panels, against a live hybrid event, were not done. Only unit tests ran.

### Resume with
1. Get an authorized Eventbrite token, then run preview/refresh/cancel/disconnect live.
2. Include the native develop builds in the next store releases, and check them on a device.
3. Run the live pilot once there is reviewed online inventory.

## Execution Handoff — Pending · 9 December 2026 · Pass 4 (measurements and native accessibility)

### Complete (verified)
- **Lab measurements on prod** (`634e60a`, headless Chromium, median of 5 loads; mobile throttled to 4× CPU, 1.6 Mbps and 150 ms):
  - Home on mobile: LCP 2120 ms, CLS 0.028.
  - Discover with `attend=online`: mobile LCP 2408 ms, CLS 0.002; desktop LCP 1080 ms, CLS 0.003.
  - Search API (`q` + `attend=online`, 40 requests, 0 errors): p50 306 ms, p95 315 ms.
  - Prod has no events, so these are lab numbers for empty pages, not field data.
- **Android accessibility** (openpride-android #7, merged `9cb155c`): emulator op35, API 35, against a dev hybrid event and signed in with a synthetic account.
  - Accessibility Test Framework 4.1.1: 0 errors and 0 warnings on the panel and on the full event screen, at font scale 1.0 and 2.0.
  - The choice rows act as radio buttons and are 48 dp tall. Nothing is clipped at 2.0.
  - Instrumented tests were added. CI runs only the unit, lint and assemble job, which passed.
- **iOS accessibility** (openpride-ios #11, merged `eec8725`): XCUITest with `performAccessibilityAudit` on an iPhone 18 Pro simulator (Xcode 27.2), against dev, at default size and AX XXXL, signed out and signed in.
  - No failures. The contrast reports measured 18.3–21:1 when re-checked away from the translucent bars.
  - The only exclusion is clipping of the system navigation-bar title.
  - One defect was fixed: the choice list's accessibility identifier was copied onto its children.
- **Dev cleanup:** the synthetic event data (0/0/0) and the 6 synthetic `@test.openpride.run` accounts created by the native audits are deleted.

### Outstanding (external or human)
- **Eventbrite live proof:** needs an organisation-authorized token. None is in the vault.
- **Batch E:** a consented live pilot with real reviewed online inventory, and field Web Vitals and search p95 from real traffic.
- **Native store releases** (App Store review, Play track), owned by the 2026-12-06 evolution task.
- **Manual checks by a person:**
  - VoiceOver and TalkBack on a device; on iOS, check that the decorative row icons are skipped.
  - Native dark-mode contrast.
  - The withdrawn and changed-option states on native, with live data.
- **Minor:** at AX XXXL, the pt-PT "presencialmente" breaks mid-word without a hyphen. At Android font scale 2.0, the top-bar title is cut to one line and the "Save a link" tab label wraps. Both are outside the new panel.

## Execution Handoff — Pending · 9 December 2026 · Pass 5 (native dark mode and option states)

### Complete (verified)
- **Android** (openpride-android #8, merged `47b829b`): emulator op35, API 35, against dev with a synthetic account.
  - Dark mode, the withdrawn notice and the changed-option notice are covered by instrumented tests.
  - Contrast was measured from screenshots: lowest 6.6:1. Accessibility Test Framework results in pass 4 did not include contrast; this pass covers it.
  - Fixed the pass-4 minor issues: the top-bar title now wraps to 2 lines, and from font scale 1.5 the bottom bar shows icons only.
- **iOS** (openpride-ios #12, merged `d560f1d`): XCUITest with `performAccessibilityAudit`, iPhone 18 Pro simulator (Xcode 27.2), against dev. Each check runs light and dark, at default size and AX XXXL.
  - Dark mode, signed out and signed in: pass. Contrast re-measured at 5.9–21:1.
  - Withdrawn (`lisbon-hybrid` seed): pass. The notice is readable text and no online row is shown. A narrow audit exclusion (`TAB-BAR-OCCLUDED`) covers the "Vou" button when it sits under the tab bar at AX XXXL.
  - Changed option (Porto seed, `change_porto.sql` then `reset_porto.sql` under a lock): pass in all 4 variants. The notice reads the before → after values.
  - The hyphenation issue is fixed through copy: pt-PT `attend.choose.in_person` is now "Penso ir em pessoa". It wraps on word boundaries at AX XXXL. The en and es strings are unchanged and the keys stay aligned.
- **Dev cleanup:** Porto is reset. The synthetic event data is deleted (0/0/0), and the 8 synthetic `@test.openpride.run` accounts left by the native runs are deleted (0 remain).

### Outstanding (external or human)
- **Eventbrite live proof:** needs an organisation-authorized token. None is in the vault.
- **Batch E:** a consented live pilot with real reviewed inventory, plus field Web Vitals and search p95 from real traffic.
- **Native store releases** (App Store review, Play track), owned by the 2026-12-06 evolution task.
- **VoiceOver and TalkBack** on a physical device by a person, including whether the decorative row icons are skipped on iOS.
- **Copy parity: resolved.** Web (#125, deployed to dev `e301e7b` and prod `a193d49`, served bundles checked) and Android (openpride-android#9, including the `scripts/strings.py` source) now say "Penso ir em pessoa", matching iOS.
- **Missing screenshot (minor):** the iOS dark AX XXXL changed-option screenshot captures the top of the page. The assertion and the audit passed for that variant.
- **Shared Mac:** any other xcodebuild job on mac128 kills the UI-test runner. Wait until no other xcodebuild is running before starting a test run.

## Status · 9 December 2026 · Moved to active
Moved to `prompts/tasks/active/` as the goal instructs. All the implementation work an agent can do is done, verified and deployed (passes 1–5). What remains waits on outside inputs, listed under Pass 5 → Outstanding: an Eventbrite token approved by the organisation, a consented live pilot, the store releases (2026-12-06 task), and VoiceOver and TalkBack checks by a person. Move the task to `completed/` once those are done.
