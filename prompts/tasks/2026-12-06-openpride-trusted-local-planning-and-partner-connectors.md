# OpenPride trusted local planning, partner connectors and product experience

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T09:10:48Z
DONE: Website draft refresh, Ticketmaster previews and provenance checks shipped. The release relay accepted the artifact. Development 43c4bab12c93 passed readiness after the fleet move and nine account checks. Production 5b33ea8d577f passed readiness with 45 migrations.
NEXT: Verify partner consent, withdrawal and idempotency after providers supply scoped grants.
BLOCKER: The producer tasks remain pending. No verified steward, live Ticketmaster key or organizer grant is available.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-16-openpride-pride-agent-supply-engine-and-cross-platform-modernization.md https://github.com/open-group-ai/openpride/pull/376 https://github.com/open-group-ai/openpride/pull/377 https://github.com/open-group-ai/openpride/pull/378 https://github.com/open-group-ai/openpride/pull/379 https://github.com/open-group-ai/openpride/pull/381 https://github.com/open-group-ai/openpride/pull/382 https://github.com/open-group-ai/openpride/pull/383 https://github.com/open-group-ai/openpride/pull/384 https://github.com/open-group-ai/openpride/pull/385 https://github.com/open-group-ai/openpride/pull/386 https://github.com/open-group-ai/openpride/pull/387 https://github.com/open-group-ai/openpride-ios/pull/33 https://github.com/open-group-ai/openpride-android/pull/28 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/111 https://github.com/open-group-ai/prompts/pull/39 https://github.com/open-group-ai/openpride/pull/389 https://github.com/open-group-ai/openpride/pull/390 https://github.com/open-group-ai/openpride/pull/391 https://github.com/open-group-ai/openpride/pull/392 https://github.com/open-group-ai/openpride/pull/393 https://github.com/open-group-ai/openpride/pull/394 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/396 https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride trusted local planning, partner connectors and product experience

Task ID OP-EVO-2026-12-06-02
Status ACTIVE · execution started 2026-12-06 (first pass: core plan continuity slice B1)
Surfaces: public landing, web member and partner/admin app, API and native iOS.

## Outcome and scope

Make OpenPride the easiest way to find a credible local LGBTQ+ activity, turn it into a workable plan and keep the plan current through the day of the event. Give organizers a low-effort way to confirm or correct their listings. Keep discovery useful to visitors even in a city without verified coverage. Grow participation and organizer value year-round. OpenPride is a public, non-adult community and lifestyle product. Keep it independent from OpenLove, and keep participant identity and preferences private by default.

Deliver in this order: evolve the core journey, expand provider capabilities, then modernize all three experiences. Fix release-blocking issues on the affected surface at any stage. Ship vertical slices behind independently reversible controls. Start by measuring the existing journey and inspecting comparable products. Queer Calendar demonstrates practical filtering and organizer workflows. Everywhere Is Queer demonstrates the value of trusted local places. OpenPride's product hypothesis is that source-backed plans that stay useful when events change create more repeat participation than a broader directory alone. Validate that hypothesis with a small, consenting pilot cohort before expanding.

- https://qcal.app/about
- https://apps.apple.com/us/app/everywhere-is-queer/id6467166300

## A. Reconcile ownership and recover current evidence

Read the canonical instructions, all OpenPride task lifecycle directories, release evidence and all three Drive logs. Preserve original issue IDs, discovery timestamps and completion history. Coordinate with the owner of active work before editing shared code or deploying. Complete an existing requirement under its original task. This follow-on owns the new plan continuity, provider expansions and experience acceptance criteria defined below. Keep unresolved dependencies linked and open. Do not start a duplicate city-launch or iOS submission pass.

- Canonical instructions: https://github.com/open-group-ai/prompts/blob/main/AGENTS.md, https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md and https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- Current queue: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Baseline: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md
- City Graph follow-on: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md
- Active 2026-12-06 evolution task at audit revision: https://github.com/open-group-ai/openpride/blob/9d1d736393a8d6d75076f06f59556c8b1be6e4b4/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md
- Web/API/admin: https://github.com/open-group-ai/openpride
- iOS: https://github.com/open-group-ai/openpride-ios
- Feature inventory and docs: https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md, https://github.com/open-group-ai/docs-openpride and https://github.com/open-group-ai/docs-dev-openpride
- NSVX QA records: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- OpenPride folder and QA logs: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Landing: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Web/API/admin: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- iOS: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

### Starting evidence from 2026-12-06

- Production and staging readiness returned healthy databases and migrations through 0012. Runtime revisions were production `7eb23a5d0fcd` and staging `f65d883fea00`. The authenticated deploy host `open-group-public` had `/srv/openpride` and an active `openpride-qa.timer`. The established SSH session reached `master-execute` and, through it, `mac128`. Remote Desktop Commander was unavailable to this runner, so the infrastructure inspection used authorized SSH. The mac128 device probe reached the host but timed out initializing CoreDeviceService, leaving current physical device availability unverified. Recheck exact live revisions and retry the device probe in the active mac128 developer session before release. https://openpride.run/readyz and https://dev.openpride.run/readyz
- Web uses a React/Vite SPA and a Fastify/PostgreSQL API with shared types and scheduled jobs. Reuse the city launch, freshness/import, privacy and moderation services, plan/workflow routes, provider capability registry, notification worker and web design components. iOS uses SwiftUI, an existing API client, shared design components and deep-link routing. Reuse the implemented City Graph, Passport, group plans, six Concierge workflows, partner overview, team invitations, volunteer limits and correction history. https://github.com/open-group-ai/openpride/tree/develop/apps and https://github.com/open-group-ai/openpride-ios/tree/develop/ios
- The app record and logo already exist. App Store Connect recorded iOS 1.0.0 build `202612060001` in `WAITING_FOR_REVIEW` at the last verified handoff. It includes OP-IOS-012. iOS develop `0498e19` has additional accessibility fixes and recorded 84/84 tests. Confirm Apple's current decision and release history before changing anything. Use the existing record and bundle ID. The public App Store link requires a live listing even where App Review submission satisfies the code-delivery gate. https://appstoreconnect.apple.com/apps/6843588720/distribution/reviewsubmissions
- Audit found Claude Desktop SSH/code-mode session `d658b137-c35b-4476-a229-52b2a15932c1` and its subagent histories in the Mac48 Claude project store. The principal conversation confirms the native baseline, the production releases and the outstanding local steward and physical-device gates. Antigravity conversations `8c24be53-ecef-4bcc-9785-d164dc0f9511` and `18d3626b-7819-4fd7-a79d-8bbe39a09919` surfaced incidental matches from NSVX fleet QA and OpenOrder logs. No dedicated OpenPride Antigravity conversation was identified in the checked local title/workspace index. OP-EVO-005 stays open pending a complete end-to-end review of matched sessions, linked agent traces or compacted segments and any additional remote or archived stores. Save decisions and trace IDs in the dated handoff without copying personal data or secrets into Git.

### Prioritized existing issues

The live logs control status. Rows with multiple IDs retain each original issue and its own evidence.

| Priority | Existing ID and discovery UTC | Work to reconcile |
|---|---|---|
| P0 | OP-IOS-001 · 2026-12-05T15:00Z | Verify App Review state under existing ownership. Record separate receipt, approval and public availability states. |
| P0 | OP-EVO-005 · 2026-12-05T12:00Z | Finish transcript reconciliation described above and retain any specific coverage gaps. |
| P1 | OP-LP-001 · 2026-12-05T18:20Z / OP-EVO-008 · 2026-12-05T12:00Z | Real pilot inventory, source permissions and accountable local steward. Enforce the existing launch gate. |
| P1 | OP-EVO-013 / OP-EVO-006 · 2026-12-05T12:00Z | OpenParty scoped write contract and OpenMedia scoped linking/campaign contract. Keep delivered reads resolved. |
| P1 | OP-IOS-012 · 2026-12-06T12:00Z | Verify notification decoding on the delivered build with a real numeric-ID notification. |
| P2 | OP-LP-002 · 2026-12-05T18:20Z | Add the App Store link and Smart App Banner after the public listing resolves in the target storefront. |
| P2 | OP-IOS-002/003/004/005 · 2026-12-05T17:30Z | Verify Passport revocation, add-to-plan taps, iPad landscape and EventKit permission/write on the appropriate build/device. |
| P2 | OP-IOS-006 and OP-IOS-008 · 2026-12-05T18:00Z / OP-IOS-007 · 2026-12-05T18:45Z | Verify Universal Links on a signed installed build, restored session and event time across zones/DST. |
| P2 | OP-IOS-009 · 2026-12-06T22:00Z / OP-IOS-010 · 2026-12-05T23:40Z / OP-IOS-011 · 2026-12-06T08:00Z | Verify onboarding/follows/poster, invitation/volunteer/block flows and VoiceOver with realistic data plus physical-device cold launch. Timestamps copied from Drive as recorded. |
| P2 | OP-EVO-015 / OP-EVO-016 / OP-EVO-019 exploratory · 2026-12-05T12:00Z | Apple credentials and consented device tests, separate commercial readiness, and authorized exploratory scheduling with no duplicate four-hour QA. |

## B. Core product and AI workflows

### B1. Plan around verified local activities

Extend the current group-plan and Concierge flows with a private itinerary: date, city, accessibility evidence, time window, budget and travel buffer. Allow an explicit manual city, time zone and constraints without location permission. Give guests useful results and a calendar or source link. Ask for an account only when a private saved plan, follows or collaboration requires it. Offer a simple source-backed explanation for each suggestion. Keep unknown accessibility, cost, age restrictions and availability visible as unknown. Never infer identity from what someone browses, follows or asks.

- Model a plan item as a link to the canonical event ID plus the last acknowledged source version. Preserve the member's notes, votes and sharing scope as source revisions change.
- Show conflict, cancellation, relocation, material time change and stale-source states on the plan. Produce a new suggestion the member can accept, edit or dismiss. Compare published facts and compute time overlap and travel buffers deterministically. Treat route estimates as estimates.
- Let members choose discreet, opt-in change alerts with deduplication, quiet hours, per-plan mute and an in-app history. Use generic notification text on lock screens by default. Guests can still inspect the latest public event.
- Build a single owner-checked change flow across web and iOS. Invitations and RSVP must use existing permission, blocking, revocation and confirmation contracts. Preserve the no-account path to public content.

Acceptance: a guest can find a sourced event and see what is known in three interactions from an eligible landing. A member can save it, share a revocable plan link, receive one notice when a verified event changes, inspect what changed and accept a replacement without losing notes or votes. Cover canceled, stale, no-match, reconnect, concurrent edit, removed collaborator and account deletion cases. Use realistic isolated fixtures for tests and genuine licensed inventory for public verification.

### B2. Partner operations and pilot inventory

Use the existing City Launch Studio and readiness gate under OP-EVO-008. Compare candidate cities by authorized, fresh inventory and actual steward coverage. Evaluate Lisbon’s municipal dataset as one documented candidate, check field and media rights separately and retain the exact attribution and source record. Use organizer-verified facts for accessibility and sensitive venue information. Apply the existing requirements for at least 8 genuine upcoming events across 3 categories in 30 days, 5 verified entities, 2 reviewed sources or partners, 90% provenance and freshness, a real steward and a tested correction workflow. Reconfirm the current gate in code and document any approved evidence-based change.

Extend organizer workflows with a concise queue of events needing confirmation, mismatched fields and member correction reports. Allow safe bulk review with a diff, explicit permission checks, audit history and rollback. Use organizer feedback to remove duplicate event-entry work. Keep proof of claims, volunteer contact information and sensitive location details in authorized views. Before outreach, verify organization and recipient. Act only within granted communication scope. https://dados.cm-lisboa.pt/dataset/agenda-cultural-de-lisboa

Acceptance: a steward can preview an authorized feed, identify a duplicate, see attribution, apply a human-verified revision, undo a mistaken import and trace the action in admin. Pilot activation refuses missing prerequisites and correctly shows a useful no-hub state. Verify update and cancellation propagation to a test plan and the read-only live journey. Keep OP-LP-001 open while genuine inventory or accountable stewardship remains missing.

### B3. Pride Concierge that can act

Extend existing plan_weekend, plan_with_friends and explore_city workflows with structured selection and replanning. Reuse organize_event for a sourced draft and existing poster extraction. Offer one intent entry point with editable filters and progress. Deterministic code owns access checks, provider state, planning constraints and writes. Use the shared inference gateway for intent, evidence summaries and explanation. Provide a useful deterministic flow when inference is slow, unavailable, over budget or asks for missing information.

Define typed, server-validated inputs for read tools and proposed actions. Show evidence links and indicate uncertainty. Require an exact, revocable confirmation bound to account, payload and expiry before consequential writes or external actions. Make retries idempotent, with bounded attempts, clear partial failure, cancellation of outstanding work and receipts showing what actually happened. Verify writes against authoritative state. Treat provider, member and imported text as untrusted input. Keep tools scoped to the necessary actor and object. Redact logs and avoid sending sensitive identity or private group data to model providers. Add per-user limits, budget metrics and a provider disable path. Test cross-account access, malicious source text, unsupported actions and inference outage.

## C. External providers and commercial path

| Priority | Integration | Scope and promotion gate |
|---|---|---|
| 1 | OpenParty | Keep current public import and source metadata. Verify contracts in sequence for RSVP and cancel, waitlist, then signed change events and organizer publishing. Require a versioned scoped API, least-privileged accounts, explicit member/organizer consent, webhook authenticity and deduplication, retry reconciliation and upstream receipt readback. Until the corresponding action is verified, offer its official provider link if available. Ticketing stays provider-owned until settlement and policy gates pass. https://github.com/open-group-ai/openparty |
| 1 | Authorized feeds | Reuse the current ICS/CSV/JSON import path and freshness worker. Add a real pilot source with rate limits, attribution, expiry, source-specific field allowlist, primary-source collision handling and an operator kill switch. Compare permissioned Eventbrite organization feeds only when a partner grants the needed scope. Verify real sample, replay and revocation before activation. https://www.eventbrite.com/platform/new/api and https://www.rfc-editor.org/rfc/rfc5545 |
| 2 | OpenMedia | Verify a provider-owned consented account-link contract. Start with link, unlink and read-only verified capabilities. Add a reviewable creator draft only after the provider contract and exact-target confirmation work in staging. Show truthful unavailable and revoked states. https://github.com/open-group-ai/openmedia |
| 2 | Apple and notifications | Use the existing team and bundle, scoped keys and explicit opt-in. Verify APNs sandbox and production device registration, generic payload, token invalidation on logout and app reinstallation, and Universal Link handling. For Apple sign-in, verify capability, nonce/state, account linking, relay, revocation and account deletion. Exercise actual browser service-worker display, separate from Web Push transport. https://developer.apple.com/documentation/usernotifications, https://developer.apple.com/sign-in-with-apple/ and https://developer.apple.com/documentation/xcode/supporting-associated-domains |
| 3 | Commercial research | Measure whether verified organizers need paid operations, eligible outreach tooling or attributable aggregate reporting. Compare the cost of delivery and clearly differentiate community access from paid organizer value. Choose provider/settlement entity only from verified records and after privacy, finance, refund and store policy gates. Keep checkout disabled unless independently verified. https://developer.apple.com/app-store/review/guidelines/ |

Use existing public infrastructure and the capability registry for every provider. Keep secrets in the 1Password service account. Document data fields, retention, auth scopes, consent, endpoint versions, outage fallback, SLA and ownership. In staging, exercise denial, degraded service, duplicate or out-of-order revisions and rollback for each promoted connector. Never imply a booking, payment, availability, notification, RSVP or publishing action succeeded before authoritative confirmation.

## D. Modernize landing, web and iOS

Maintain a coherent OpenPride identity through the existing design systems. Use official assets, images explicitly licensed for the surface, and verified source branding. Favor excellent visuals and short, accessible labels. Use purposeful motion with a reduced-motion equivalent. Keep light as the default with complete dark mode and native behavior. Preserve EN, PT-PT and ES, browser/system language detection, and manual override.

- **Landing:** One clear discovery action, a useful city/date entry and a compact preview of eligible real listings. Give organizers a visible route to submit or claim a public listing. If an area is empty, offer real nearby options, a city change and licensed public resources. Preserve SEO, canonical routes, support, sitemap, accessibility and load performance. Activate the Smart App Banner and verified storefront link only when OP-LP-002 can pass.
- **Web app:** Unify discovery, source detail and the plan continuation through existing Home, Explore, Concierge and My Life screens. Keep filters shareable, consistent and resettable. Use clear mobile controls, meaningful empty and reconnect states, and one next action per view. Consolidate redundant entry points after route and analytics audit, retain deep links and redirects, and verify keyboard, focus, back/forward, zoom and narrow widths. Keep partner review and admin secure with concise freshness, moderation SLA, connector health and failed-job controls.
- **Native iOS:** Keep SwiftUI navigation, Dynamic Type, VoiceOver, Reduce Motion, platform sheets and iPad split layout. Offer a concise event-to-plan flow and show stale, canceled, offline or pending changes with a timestamp. Handle valid, expired, revoked and signed-out deep links safely. Run actual tap-through for add-to-plan, notification details, invites and volunteer shifts. Test EventKit grant, denial and user-visible save on a physical device using synthetic events. Capture iPad portrait and landscape on the shipped design and measure physical-device startup separately from simulator metrics.

Acceptance: verify WCAG 2.2 AA on affected web tasks with automated and manual checks, plus VoiceOver, Dynamic Type and landscape on iOS. At 390 px and 1440 px confirm contrast, no overflow/clipping, desktop and touch interactions, loading/empty/error/retry and language changes. Test narrower widths and text enlargement. Establish baselines with identical profiles before release. Preserve existing web budgets including LCP ≤2.5 s and CLS ≤0.1 wherever applicable, and justify any adverse bundle or iOS startup change against the current measured baseline. https://www.w3.org/TR/WCAG22/ and https://github.com/open-group-ai/docs-dev-openpride/blob/develop/operations/performance-budgets.md

## E. Delivery, measurement and lifecycle

1. Validate current routing, permissions, production support/contact delivery, signed build, source usage and deploy provenance. Refresh priorities using open severity and actual pilot friction. Name owners and release flags for each slice. Stage and verify the core plan change workflow before widening provider scope. Keep each unverified dependency isolated so independent slices can ship.
2. Measure aggregate discovery-to-detail, detail-to-plan, confirmed plan actions, corrected listing turnaround, stale inventory, provider error rate, cost per successful workflow and repeat use. Use existing privacy-safe analytics with DNT/GPC and consent rules, no inferred identity, raw queries, cross-app tracking or precise location. Compare against pre-release baselines and use partner or member feedback with consent. Document changes in index and product/engineering docs when verified.
3. Use existing Open Group infrastructure, Namecheap DNS, approved runner and deploy workflows, and the Shared Drive. Follow develop → main → production. Use focused tests, incremental builds and affected CI checks. Mac128 is primary for iOS, via master-execute when required. Mac48 is overflow, initially at most two concurrent builds with 30% memory headroom, and personal responsiveness takes priority. Inspect host pressure and active jobs before scheduling. Reuse the existing four-hour QA timer. Schedule the separate exploratory QA only after checking master-control scheduling and avoiding duplicate or unsafe runs. https://github.com/open-group-ai/openpride/blob/develop/deploy/qa/README.md and https://github.com/open-group-ai/nsvx-bot/tree/develop/docs/fleet
4. Ship additive migrations where possible, validate staging desktop/mobile user flows, verify iOS on the exact signed revision, and check production readiness plus read-only smoke and users' core journeys. Never seed fake production inventory. Verify each provider under its scoped account. Capture PRs, commits, routes, assets, data/source permissions, integration readback, tests, flags and rollback evidence. For native distribution follow the current canonical iOS release gate and the separate requirement for listing-dependent public UI. Recheck both versions' status via App Store Connect.
5. At every pass reconcile GitHub lifecycle with all applicable Drive logs. Move verified entries to Completed with original IDs, discovery timestamps, dates and evidence. Leave unresolved entries open, and update the existing entry instead of duplicating it. For incomplete work add a dated **Execution Handoff — Pending** with complete/partial/outstanding work, real failures and alternatives tried, missing dependencies, tests or verification gaps, exact resume conditions and relevant links. Move the file to pending, commit, push and verify GitHub. When every release criterion is met, add a **Completion Summary** with changes, architecture, integrations, bug fixes, evidence and any explicitly deferred scope, move the file to completed, and verify GitHub and Drive. Preserve dated history. Never leave unfinished work in active at the end of an execution pass. If synchronization fails, retain the details in the handoff and retry through the authorized route.

### Completion criteria

- The verified local pilot is useful and accountable, and its source readiness and correction paths are observable.
- Visitors can discover and verify genuine inventory, members can coordinate and recover plans through an actual event change, and organizers can review and resolve listing changes. The critical paths succeed on all applicable surfaces.
- At least one new authorized feed/provider is verified end-to-end. Each other integration within scope is independently verified or remains explicitly pending with a precise provider/credential/contract dependency and disabled action. A pending required integration keeps the task pending.
- Landing, web and native iOS pass the visual, accessibility, parity, privacy and performance acceptance checks, including the device-only rows where they apply.
- GitHub, released behavior, feature inventory and Drive agree. Preserve older issue completion evidence and record derivations where dependencies are shared.

## Execution Handoff — Pending (2026-12-06)

This pass prepared the specification, read the three Shared Drive logs and reviewed the GitHub task inventory and live/host baselines. No product implementation, partner access, public release, issue closure or deployment took place in this pass. Existing work remains under its existing task. Start with baseline revalidation and the core plan continuity slice. Resume the real pilot when a verified partner, accountable steward and authorized supply meet the City Launch Studio gate. Resume native device-only checks when a physical iPhone with the correct signed build is reachable. Complete the transcript search and record any still-inaccessible evidence before closing OP-EVO-005.

## Execution Progress (2026-12-06, first pass; task kept ACTIVE as the goal directs)

### Done and independently verified: B1 plan continuity (OP-WEB-003)
- **Release:** PR open-group-ai/openpride#14 merged to main as `7a73377`, from develop `8bca697` and `69dab14`. Migration `0013_plan_continuity.sql` is additive.
- **Model:**
  - an event revision trigger fires on public material fields;
  - each plan item records the last revision acknowledged;
  - a per-plan travel buffer;
  - opt-in `plan_alert_subs`.
- **Behaviour:**
  - each item shows a state: changed, cancelled, stale, past or unavailable, with what changed for a changed item;
  - time conflicts are computed with the travel buffer;
  - the `plan_changes` worker sends one notice per change, only to people who opted in, with generic push text and quiet hours respected;
  - rule-based alternatives;
  - owner-only Keep and Replace. Replace is refused if the item changed meanwhile, and keeps the item ID, note and votes.
- **Evidence:**
  - Local DB tests 2/2, and related suites green.
  - Dev end to end 20/20, with synthetic accounts deleted afterwards. Browser checks at 1440 (pt-PT) and 390 (en) found no horizontal scroll and axe WCAG 2.2 AA clean.
  - Production: 401s on the new endpoints, `prod4` 14/14, and `job_ok plan_changes`.
- **Docs:** docs-dev `releases/2026-12-06-sixth-release-plan-continuity.md` (`071f0c1`), index FEATURES (`edab6f5`), Drive web log (OP-WEB-003 completed, OP-WEB-004 opened).
- **Release incident:** migration 0013 was applied to production early, from a stale build artifact, while #14 was blocked by a task-file conflict. It is additive and caused no errors. Fixed in `ecb6603`: `deploy.sh` requires HEAD == origin and clears `dist`.

### Done and independently verified: B2 organizer review queue (part of OP-WEB-004)
- **Release:** PR open-group-ai/openpride#15 merged to main as `cf430af`, from develop `5af8629` and `cfc0b4b`. Migration `0014_partner_review.sql` is additive.
- **Behaviour:**
  - owners, admins and editors confirm stale listings in bulk, with a before→after dialog;
  - they apply a member correction with an editable diff and a required resolution note, or dispute it with a note for moderators;
  - every batch keeps exact before/after values and can be undone, unless the listing was edited since (`changed_since`);
  - every action is audited and shown in the org history;
  - applied time or venue changes reach plans through the revision trigger, and attendees get the reschedule notice.
- **Evidence:**
  - `partner-review.db.test.ts` green, along with `partner.db` and `plan-continuity.db`.
  - Dev end to end 22/22 in the browser at 1440 (pt-PT) and 390 (en): no horizontal scroll, axe WCAG 2.2 AA clean, synthetic data deleted.
  - Production: 401s on the new endpoints, `prod4` 14/14, 0 seeded batches.
- **Docs:** docs-dev `releases/2026-12-06-seventh-release-organizer-review-queue.md` (`a544198`), index FEATURES (`3c3486f`).

### Done and independently verified: B1 guest itinerary inputs (part of OP-WEB-004)
- **Release:** PR open-group-ai/openpride#16 merged to main as `fd5adbf`. No migration.
- **Behaviour:**
  - Discover has a start-time window in each event's local time, which wraps past midnight;
  - an explicit time-zone choice, with no location permission;
  - a "why these appear" line built only from the chosen filters;
  - price and accessibility show "not stated" when unknown;
  - a guest hint that an account is only needed to save, follow or collaborate.
- **Evidence:**
  - `discovery-window.db.test.ts` green.
  - Dev guest QA 22/22 at 1440 and 390: a sourced event with its calendar and source links in 3 interactions without an account; axe clean.
  - Production: `prod4` 14/14, API and browser checks clean.
- **Docs:** docs-dev `releases/2026-12-06-eighth-release-guest-itinerary-inputs.md` (`826efe5`), FEATURES (`168a81e`).

### Done and independently verified: B3 bound confirmation and replanning (OP-WEB-007)
- **Release:** PR open-group-ai/openpride#17 merged to main as `0834314`. Migration `0015_workflow_confirmation.sql` is additive.
- **Behaviour:**
  - confirmation is bound to the account, a SHA-256 digest of the exact step payloads, and a 30-minute expiry;
  - expired, mismatched or tampered confirms, and confirms from another account, are refused without writing;
  - iOS 1.0.0, which sends no digest, still gets integrity and expiry checks;
  - `POST /concierge/runs/:id/replan` for plan_weekend, plan_with_friends and explore_city takes typed inputs: set aside events, a start-time window, budget and buffer. It cancels the original offer and is audited;
  - web shows the expiry and an Adjust and replan panel.
- **Evidence:**
  - `workflow-confirmation.db.test.ts` green: cross-account, tampering, expiry, hostile source text, unsupported actions, inference outage.
  - Dev QA 19/19 at 1440 and 390 with axe clean; synthetic data deleted.
  - Production: `prod4` 14/14, and 401 on replan and confirm when signed out.
- **Docs:** docs-dev `releases/2026-12-06-ninth-release-concierge-bound-confirmation-replanning.md` (`442be83`), FEATURES (`d168e37`).

### Done and independently verified: B3 per-user inference budget, metrics and kill switch (OP-WEB-008)
- **Release:** PR open-group-ai/openpride#18 merged to main as `6723532`. Migration `0016_ai_user_budget.sql` is additive.
- **Behaviour:**
  - member-initiated gateway calls are attributed to the account, with no content stored;
  - a per-user cap of `INFERENCE_USER_DAILY_CALLS` (default 60 per 24 h); above it, deterministic fallbacks are used;
  - an audited `inference` / `inference.<purpose>` kill switch that also reaches the capability registry immediately;
  - admin aggregate per-person metrics, with no identities.
- **Evidence:** `ai-budget.db.test.ts` with a fake local gateway; dev QA 17/17 at 1440 and 390 with axe clean; production `prod4` 14/14 and 401 checks.
- **Docs:** docs-dev `releases/2026-12-06-tenth-release-inference-budget-kill-switch.md` (`05c77d8`), FEATURES (`26d5667`).

### Done and independently verified: B1 in-app alert history filters (OP-WEB-010), plus news summary fix (OP-WEB-009)
- **Release:** PR open-group-ai/openpride#19 merged to main as `94b0f53`. No migration.
- **Behaviour:**
  - notifications can be filtered by category, by plan (only plans still visible) and unread;
  - in-app plan alerts name the event, while push stays generic;
  - news summaries are no longer discarded over an unknown `kind` label. Before the fix, 103 of 125 failed in production over 7 days.
- **Evidence:** `notification-history.db.test.ts` and `news-summary.test.ts`; dev QA 12/12 at 1440 and 390 with axe clean; production `prod4` 14/14.
- **Docs:** docs-dev `releases/2026-12-06-eleventh-release-news-fix-alert-history.md` (`67b403a`), FEATURES (`d89ec50`).

### Done and independently verified: E2 aggregate pilot metrics and baselines (OP-WEB-011)
- **Release:** PR open-group-ai/openpride#20 (`6a049ba`, migration `0017_metric_baselines.sql`) and PR open-group-ai/openpride#21 (`d297295`).
- **Behaviour:**
  - admin pilot metrics: discovery→detail→plan, confirmed plan actions, correction turnaround, stale inventory, provider error rate, gateway calls per completed workflow, and repeat use;
  - real accounts only, consented analytics, member counts below 5 suppressed;
  - audited manual baselines and an automatic weekly baseline, with a comparison view.
- **Evidence:**
  - `pilot-metrics.db.test.ts`; dev QA 8/8 at 1440 and 390 with axe clean.
  - The first production baseline (id 1, `d297295`, 2026-12-06 09:42 UTC) records 1 upcoming public event, 0 stale, a discovery→detail ratio of 2, and a 30-day AI error rate of 0.774, which includes the news failures fixed under OP-WEB-009. Repeat use is suppressed.
- **Docs:** docs-dev `releases/2026-12-06-twelfth-release-pilot-metrics-baselines.md` (`d773bef`), FEATURES (`ce47874`).

### Done and independently verified: D landing where/when search and shareable, resettable Explore filters (OP-LP-003, OP-WEB-012)
- **Release:** PR open-group-ai/openpride#22, production `1437447`. No migration.
- **Behaviour:**
  - the landing has a city field plus Any time, Today and This weekend presets into `/discover`, and a visible organiser route to list or claim an event;
  - Explore has a removable chip per filter, Reset all, and Share to copy or share the exact URL;
  - the search box follows back/forward, and real nearby cities are offered when a chosen city is empty;
  - a 320 px overflow that was already in production is fixed in the header and hero.
- **Evidence:**
  - `presetRange` check;
  - dev and production `qa-d1.mjs` passed every check at 1440 (pt-PT), 390 (en) and 320 (es): keyboard, axe WCAG 2.2 AA, no overflow, back/forward, share, nearby cities;
  - LCP and CLS with an identical profile, production baseline against the release: all within 2.5 s and 0.1;
  - bundle: entry chunk +413 B gzip, Discover chunk +825 B;
  - production `prod4` 14/14.
- **Docs:** docs-dev `releases/2026-12-06-thirteenth-release-landing-search-explore-filters.md` (`f4bd8e6`), FEATURES (`6da6b78`), Drive OP-LP-003 and OP-WEB-012 (read back).

### Done and independently verified: D admin job health, failed-job controls and a single Explore entry point (OP-WEB-013)
- **Release:** PR open-group-ai/openpride#23, production `5ebcb8e`, migration `0018_job_runs.sql`.
- **Behaviour:**
  - the worker persists each job's health (healthy, failing, overdue, not run) with a redacted last error;
  - admins can Run now, which the worker executes, and retry dead outbox messages; both are audited;
  - there is a new admin Jobs tab, with Retry on each outbox row;
  - Explore no longer duplicates the Organisations entry.
- **Evidence:**
  - `jobs-health.db.test.ts`;
  - dev QA 14/14 at 1440 and 390: the worker ran the requested job, a dead message was requeued, axe was clean;
  - production: `job_runs` populated by the worker, `/admin/jobs` returns 401 when signed out, 0 dead outbox messages, `prod4` 14/14.
- **Docs:** docs-dev `releases/2026-12-06-fourteenth-release-admin-job-health.md` (`d8f0b3c`), FEATURES (`094737c`), Drive OP-WEB-013 (read back).

### Done and independently verified: C Agenda Cultural de Lisboa connector and B2 field-mismatch detection (OP-WEB-014)
- **Release:** PR open-group-ai/openpride#24, production `9436eb8`, migration `0019_agendalx_mismatch.sql`.
- **Rights review (2026-12-06):**
  - dados.gov.pt lists "Agenda Cultural de Lisboa" (Município de Lisboa) under CC BY 4.0; its resource is `https://www.agendalx.pt/wp-json/agendalx/v1/events`;
  - robots.txt allows all agents with `ai-train=no, use=reference`; OpenPride stores factual fields only (title, time, venue, free or paid, link), with attribution and no AI training;
  - the dados.cm-lisboa.pt bot challenge was not bypassed.
- **Behaviour:**
  - new `agendalx` import format: polite pagination, LGBTQ+ filter, one event per upcoming occurrence only when one clear start time is stated, otherwise "time not stated";
  - start, venue, price and cancelled mismatches are stored on merged source links, shown in import previews and in the organizer review queue ("Other sources disagree"), and re-checked by every scheduled refresh; nothing is changed automatically;
  - the signed-in header now fits at 320 px.
- **Evidence:**
  - `agendalx-import.db.test.ts` 4/4, `imports.db.test.ts` 7/7, `partner-review.db.test.ts`;
  - dev QA `qa-agx.mjs` against the live feed: 43 pages fetched; "Grande entre os assassinos" merged into the existing OpenParty listing; "Museu Fora do Armário" reported "time not stated"; commit refused before the terms review; "also listed by" shown; rollback removed the link and left the OpenParty event intact; review page and import dialog clean at 1440 pt-PT, 390 en and 320 es with axe; synthetic data deleted;
  - production: migration 0019 present, import route 401 when signed out, the production host reaches the API (HTTP 200), `prod4` 14/14, `qa-d1` passes.
- **Remaining human step:** `graph_sources` is empty in production. A human admin registers the source (fields in the release notes), records the terms review with the dados.gov.pt evidence, previews with "Fetch from the source URL" and commits.
- **Docs:** docs-dev `releases/2026-12-06-fifteenth-release-agendalx-connector-source-mismatches.md` (`e19b050`), FEATURES (`be7f079`), Drive OP-WEB-014 (read back).

### Remaining (OP-WEB-004 and the rest of the spec)
- **B1:** iOS parity for continuity states, alerts, replacement and the alert history filters.
- **B2 (still open):**
  - field-mismatch detection: done (OP-WEB-014);
  - the steward pilot (OP-LP-001), which needs a real steward and real inventory.
- **B3 (still open):**
  - the iOS client should send the confirmation digest, in the next iOS build;
- **C:** the Agenda Cultural de Lisboa connector is built, released and verified end to end on dev against the live feed (OP-WEB-014). Production activation needs a human admin to register the source and record the terms review. OpenParty RSVP, cancel and waitlist, OpenMedia linking, APNs and Sign in with Apple still need provider contracts or Apple credentials.
- **D:**
  - partial: the landing search and the shareable Explore filters are done;
  - done on web in a second slice: the admin failed-job controls and the duplicate Organisations entry (PR #23);
  - open on web: a wider audit of entry points against analytics, once there is real pilot traffic;
  - open elsewhere: the Smart App Banner (OP-LP-002) and all of iOS.
- **E:**
  - E2 consented partner and member feedback, which needs the real pilot;
  - E4 iOS verification on the exact signed revision, which needs App Store Connect and a device.
- **Device-only rows:** blocked until a physical iPhone is reachable.

## Execution Handoff — Pending (2026-12-06, second pass)

The task file stays in `active/`: the operator's standing goal requires it there while autonomous work continues, and moving it back to `pending/` is refused. This section is the dated handoff that rule E.5 asks for.

**Complete and verified in production this pass**
- B1: plan continuity, guest itinerary inputs, alert history filters.
- B2: organizer review queue.
- B3: bound confirmation, structured replanning, per-user inference budget, metrics and kill switch.
- E2: pilot metrics and baselines.
- Bug fixed: news summaries (OP-WEB-009).
- Evidence is under each "Done" heading above and in the docs-dev releases (sixth through twelfth). The Drive web log has OP-WEB-003 and OP-WEB-005 to OP-WEB-011 completed; OP-WEB-004 is still open.

**Partial**
- The iOS client should send the confirmation digest in `WorkflowConfirmBody`. The server accepts digestless confirms from 1.0.0 and still checks payload integrity and expiry.
- iOS parity for continuity states, alerts, replacement and the alert history filters.
- Both need a new iOS build. 1.0.0 (`202612060001`) was WAITING_FOR_REVIEW at the last verified handoff. App Store Connect browsing was refused by the session classifier, so the current Apple decision is unverified.

**Outstanding, each with its exact dependency**
- **B2 field-mismatch detection:** done on 2026-12-06 (third pass, OP-WEB-014, PR #24).
- **B2 steward pilot (OP-LP-001):** needs an accountable real steward and authorized supply that pass the City Launch Studio gate.
- **C, one new authorized feed verified end to end:**
  - update (third pass): the Agenda Cultural de Lisboa connector is in production (`9436eb8`) and verified on dev against the live feed. The exact remaining action is human: an admin registers the source in production, records the terms review (CC BY 4.0 evidence from dados.gov.pt) and commits the first reviewed import;
  - OpenParty RSVP, cancel and waitlist need a versioned scoped API contract from OpenParty;
  - OpenMedia account linking needs a provider contract;
  - APNs and Sign in with Apple need Apple credentials and a device.
- **D, landing, web and iOS modernization:** partial. Landing search and shareable Explore filters are released (PR #22). Admin job health, failed-job controls and the Explore entry-point fix are released (PR #23). The wider entry-point audit waits for pilot traffic. The landing activation of the Smart App Banner and storefront link depends on OP-LP-002 (a live App Store listing).
- **E2:** consented partner and member feedback needs the real pilot.
- **E4:** iOS verification on the exact signed revision.
- **Device-only rows** (VoiceOver, Dynamic Type, EventKit, iPad, startup on a physical device): need a reachable physical iPhone with the signed build.

**Resume conditions**
- Continue D on web: run the entry-point audit against pilot analytics once traffic exists. Use the release review checklist at 1440, 390 and 320 with axe, and `perf.mjs` against the production baseline.
- Start C as soon as a partner feed or the dataset rights review is recorded.
- Resume iOS once App Review status is readable and a device is reachable.

### Third-pass blocker re-check (2026-12-06, after OP-WEB-014)
Each remaining item was re-checked against current evidence. None could advance without the external action named below.
- **Smart App Banner (OP-LP-002):** Apple's public lookup (`itunes.apple.com/lookup?bundleId=run.openpride.app`, both global and `country=pt`) returns `resultCount: 0`. There is no App Store ID for `apple-itunes-app` yet. Exact action: the app must be released on the App Store; then add `<meta name="apple-itunes-app" content="app-id=…">` to the landing page and the storefront link.
- **OpenParty RSVP, cancel and waitlist (C):**
  - `open-group-ai/openparty` `api/src/Routes/units/guest-rsvp.php` accepts `POST /api/v1/events/{id}/rsvp` only with an OpenParty user session (`requireUser`);
  - the OpenParty agent API (MCP registry 1.1.0, `docs/product/INTEGRATION-ROADMAP.md`) exposes only `tickets:read`, `plans:read`, `saved:read`, `saved:write` and `plans:write`; there is no RSVP or waitlist scope and no delegated consent flow for OpenPride;
  - exact action: OpenParty publishes a versioned, scoped `rsvp:write` (and waitlist) contract with user consent and revocation. That is work in the OpenParty repository; OpenPride then adds the client behind its capability registry.
  - provider process started: task PR https://github.com/open-group-ai/openparty/pull/365 (merged 2026-12-06 as `ee9a143`; now in the OpenParty pending queue) (`prompts/tasks/pending/2026-12-06-openparty-openpride-partner-rsvp-contract.md`), linked to item 7 of OpenParty's active AI-first task. Until it ships, OpenPride keeps the verified "RSVP on OpenParty" link (`ticket_url` → `app.openparty.run/events/…`, HTTP 200).
- **OpenMedia account link (C):** provider process started with task PR https://github.com/open-group-ai/openmedia/pull/720 (merged 2026-12-06 as `b7782ec`; now in the OpenMedia pending queue) (`prompts/tasks/pending/2026-12-06-openmedia-openpride-account-link-contract.md`). It extends OM-PA-1 partner clients to OpenPride: link, unlink, and the read-only scopes `profile:read` and `capabilities:read`. OpenPride keeps showing these capabilities as unavailable until the contract is verified on staging.
- **D entry-point audit:** production `analytics_daily` holds about 155 page views over 2026-12-05 and 2026-12-06, mostly from release QA runs (landing, discover, organize). That is not pilot traffic, so the audit stays deferred.
- **AgendaLX production activation:** a human admin registers the source, records the terms review and commits the first import (fields in the fifteenth release notes).
- **Unchanged:** steward pilot (OP-LP-001), E2 consented feedback, E4 iOS on the signed revision, and the device-only rows, each with the dependency recorded above.
- **B3 iOS confirmation digest (merged 2026-12-06 into openpride-ios `develop` as `a82c7ca`; not yet in a signed build):** https://github.com/open-group-ai/openpride-ios/pull/1 decodes `confirm_digest` and sends it as `digest` on confirm. Built on mac128 once load fell below 36 (unsigned, temporary simulator): 64 tests ran and 61 passed, including both new digest tests. The 3 `SessionWipeTests` Keychain failures reproduce identically on unchanged `develop` with the same unsigned settings, so they come from the build environment, not the PR. Exact next step: ship it in the next signed build together with the B1 continuity and alert parity work; device verification still needs a physical iPhone.

