# OP-EVO-2026-12-05-01 — OpenPride Phase 2: City Graph, Pride Passport & Agentic Community OS

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T09:10:48Z
DONE: Verified development database and mail isolation. OpenPride accepts the initial scoped OpenParty and OpenMedia proposals. Development 43c4bab12c93 passed readiness after the fleet move and nine account checks. Production 5b33ea8d577f passed readiness with 45 migrations.
NEXT: Recount after steward review and verify revocation when the producers deliver their contracts.
BLOCKER: No eligible Lisbon supply, enabled reviewed sources or verified human approver. Producer agreements, native grants and physical review remain outstanding.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/pending/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md https://github.com/open-group-ai/openpride/pull/264 https://github.com/open-group-ai/openpride/pull/265 https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-provider-evidence.md https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OP-EVO-2026-12-05-01 — OpenPride Phase 2: City Graph, Pride Passport & Agentic Community OS

Status: PENDING (2026-12-05, after second pass) — Gates A/B and OP-EVO-015 (calendar/maps), -017, -019 verified in production; remaining items blocked externally or need human verification. See latest Execution Handoff — Pending.

### Ownership and sequencing (2026-12-05)
- Executor: the same Claude Code session that executes the baseline OP-2026-12-05-01, so there is a single owner and no concurrent edits or competing releases.
- Baseline OP-2026-12-05-01 keeps ownership of the initial web/API/iOS delivery, first dev/prod release and App Store submission. OP-EVO items that overlap (OP-EVO-002, -003, -007) are delivered once, under the baseline release, and recorded here as verified evidence rather than reimplemented.
- This follow-on owns the net-new work: City Graph and City Hubs, Pride Passport, collaborative Group Plans, provenance/trust layer, truthful integration capability registry, Concierge workflow upgrade, .run domain/source-metadata corrections, demo population and Shared Drive tracking.
- OpenParty and OpenMedia migrations remain owned by their own tasks; OpenPride only consumes their published .run APIs.
Created: 2026-12-05
Product: OpenPride
Classification: PUBLIC / NON-ADULT
Primary domain: https://openpride.run
Development domain: https://dev.openpride.run
Organization: open-group-ai
Primary repository: https://github.com/open-group-ai/openpride
Native iOS repository: https://github.com/open-group-ai/openpride-ios
Feature index: https://github.com/open-group-ai/index-openpride
Product documentation: https://github.com/open-group-ai/docs-openpride
Engineering documentation: https://github.com/open-group-ai/docs-dev-openpride
Parent/baseline task: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md

## 0. Authority, purpose and non-duplication

This is a follow-on product-evolution task, not a replacement for or duplicate of OP-2026-12-05-01. The parent task is the canonical product-creation specification and already defines the baseline website, web application, native iOS application, events, communities, news, personal planning, organizer tools, creator/business capabilities, Pride Concierge, integrations, monetization, privacy, architecture, infrastructure and release gates.

Before doing anything:
1. Read the complete parent task, its latest status, every dated handoff or completion summary, current commits, branches, deployments and any work in progress.
2. Review all tasks in the OpenPride repository and related Open Group repositories. Preserve original issue IDs, timestamps and historical records.
3. Reconcile the parent task's current status with the actual repository and deployment state. Do not assume a task is complete because code exists, or incomplete because a README is stale.
4. Do not reimplement baseline requirements already owned by the parent task. Verify their delivery and only address genuine residual gaps.
5. Do not edit the same files or deploy competing releases concurrently with an active parent task. If OP-2026-12-05-01 remains active and owns overlapping work, keep this follow-on in pending/, document the dependency and sequence it after the parent's completion or an explicit, non-overlapping handoff. Move this task to active/ only when ownership and scope are clear.
6. Do not duplicate the OpenParty or OpenMedia domain-migration and integration tasks. Coordinate with their current task owners and use their latest API contracts.
7. Preserve production data, avoid unapproved infrastructure or account changes, and never include secrets in code, logs, commits, task files or handoffs.

The purpose of this follow-on is to move OpenPride beyond a collection of feature screens into a genuinely differentiated, trusted, privacy-first local community and lifestyle operating system. Add new value beyond the parent baseline, repair verified implementation gaps, and make the platform useful throughout the year rather than only during Pride season.

## 1. Preparation audit — verified starting evidence

The following observations were made on 2026-12-05. They are a starting snapshot, not a substitute for rechecking current state when execution begins.

### 1.1 OpenPride repositories and release state

- The primary repository is https://github.com/open-group-ai/openpride. Its default integration branch is develop. At preparation time, develop was six commits ahead of main; main contained only the initial README, while the API and shared packages were on develop.
- The primary repository contains apps/api and shared packages, but no apps/web source tree. The root package.json nevertheless defines dev:web and a build script that runs pnpm --filter @openpride/web build. deploy/deploy.sh also copies apps/web/dist. The web package and build output therefore need to be delivered or the scripts corrected; do not claim a complete web release while they are absent.
- apps/api/src/server.ts serves the web distribution only if its index.html exists. If it does not exist, the server's not-found handler returns 404. This is separate from the live 502 observed below and must not be mistaken for the cause of the 502.
- The current deploy script expects a clean checkout of main for production and develop for development, uses the SSH alias ogp by default, deploys under /srv/openpride/{dev|prod}, and expects both apps/api/dist and apps/web/dist. Verify the current host inventory and approved deployment alias before use; do not assume that ogp resolves to the correct current host.
- The repository's README.md and AGENTS.md still point to the parent task under prompts/tasks/pending/ and describe implementation as not started, while the task file is actually in prompts/tasks/active/ and the develop branch contains implementation commits. Reconcile these stale references and status statements against GitHub history and live deployment evidence.
- No OpenPride GitHub issues or pull requests were returned by the repository search at preparation time. The develop and main branches were reported as unprotected. Do not change organization or branch-protection settings without the required authorization; use the established develop → main → production release process.
- The parent task is a substantial 997-line specification and already covers the initial product baseline. Read it rather than copying it into this follow-on.

### 1.2 Live service and domain state

- From Mac128, https://openpride.run and https://dev.openpride.run both returned HTTP 502. Both DNS names resolved to 51.77.85.58 at the time of the check.
- A 502 proves that the public request did not reach a healthy application response; it does not identify whether the failure is DNS routing, reverse proxy, TLS, upstream reachability, systemd, application startup or another origin problem. Inspect each layer and preserve logs before changing anything.
- OpenParty and OpenMedia API health endpoints on their .run domains returned HTTP 200 during the same check. Their old app.*.fun API health endpoints also still returned HTTP 200. Do not assume that old API subdomains should be redirected if the upstream migration intentionally preserves legacy API compatibility. Verify root-domain redirects separately.
- Do not claim OpenPride is deployed or production-ready until /healthz, /readyz, the public web routes, API workflows and the deployed revision have all been independently verified.

### 1.3 Current OpenPride capabilities and implementation gaps

The current backend is a useful starting point: Fastify/TypeScript, PostgreSQL migrations, a worker, authentication, public discovery, member actions, community, organizer, Concierge and admin routes. Existing API functionality includes event discovery and details, RSVP for OpenPride-owned events, groups, posts, comments, reactions, polls, saved items, plans, calendar export, notifications, reports/appeals, news, resources, organizer workflows and administration.

Important gaps discovered in the current source:
- The OpenParty integration is currently a public read-only event import. Its default base URL and generated event links still use app.openparty.fun even though OpenParty's canonical domain is migrating to .run.
- The OpenParty import path hardcodes country PT for imported events. Use the source event's verified country and timezone; never label all imported events as Portuguese.
- The OpenPride RSVP handler currently rejects external-provider events with an external_provider result. Do not present a local RSVP as successful for an imported OpenParty event. Until a verified write contract exists, show a clear provider hand-off and preserve the source event link.
- The OpenMedia integration currently performs only a health check and uses app.openmedia.fun. It does not provide working profile, post, messaging or marketplace integration through OpenPride.
- The existing Concierge can classify intent, search events/resources/news, explain results and propose a limited set of actions such as saving an event, RSVP, creating a plan or drafting an event. It is not yet a reliable multi-step cross-app agent with a complete tool registry, durable workflow state, receipts, cancellation and verified external actions.
- The AI gateway uses the shared inference service and can degrade to deterministic behavior when unavailable. Preserve that gateway; do not put provider keys in the browser or iOS app or create a second inference stack.
- The demo seed currently provides a small sample dataset and a limited demo organizer account. It is not yet a complete, AI-operated role-based test population.
- API tests include focused unit/state-machine coverage, but the database-backed RSVP test depends on a local database. The iOS repository contains API client, decoding, deep-link and session-wipe tests. No web application tests or iOS CI workflow were present in the inspected repository trees.
- The current iOS repository is a real native SwiftUI app, not a WebView. It has Home, Discover, Community, News and My Life tabs, Pride Concierge, authentication, Keychain session storage, deep links, iPhone/iPad support, localization resources and a shared design system. Its develop branch was six commits ahead of main. Evolve it rather than replacing it with a web wrapper.
- The feature-index and product/engineering documentation repositories were still minimal README/AGENTS scaffolds. Populate them with accurate, generated or verified feature and architecture information as the product evolves.

### 1.4 External integrations and related task ownership

OpenParty:
- OpenPride's current implementation is read-only for imported OpenParty events.
- The OpenParty API health endpoint on .run returned 200, but health is not proof that RSVP, ticketing, waitlists, organizer actions or service-to-service authorization are available.
- The current OpenParty requirements matrix contained 88 entries: 16 verified, 36 partial and 36 pending at preparation time. Recheck the latest matrix before relying on any capability.
- OpenParty has an active .run migration and product-evolution task. Coordinate with it; do not create another migration task or independently alter its DNS.
- Relevant task: https://github.com/open-group-ai/openparty/blob/develop/prompts/tasks/active/openparty-run-domain-migration-ai-first-evolution-20261205.md

OpenMedia:
- OpenMedia's .run domain migration task is in completed/. Its current product/integration evolution work remains active.
- The OpenMedia AgentOS integration documentation and current API action registry describe read-only actions. The inspected registry did not authorize send, publish, accept or pay actions; OAuth/production write capabilities must not be assumed.
- OpenPride currently has only an OpenMedia health check, not an authenticated user-consented integration.
- Use OpenMedia as the source of truth for creator profiles, campaigns and creator/brand workflows when the required API contract and permissions are actually available. Do not duplicate its marketplace or simulate a connected account.
- Relevant task: https://github.com/open-group-ai/openmedia/blob/develop/prompts/tasks/active/2026-12-05-openmedia-qa-driven-product-integrations-native-evolution.md

Other shared work:
- The global OpenAI per-app project/key task is active, but its inspected content did not yet list OpenPride. Coordinate with that task rather than creating a competing credential workflow.
- The global infrastructure acceleration and unblock tasks are paused pending external dependencies. Reuse their current fleet inventory and handoffs; do not duplicate global infrastructure work inside this product task.
- The QA records folder supplied for application QA report files had 136 direct entries at preparation time and no OpenPride/openpride item. A Drive search for OpenPride returned no matching folder or file. No OpenPride-specific QA report was found there.
- No OpenPride-specific Claude Desktop/code-mode or Google Antigravity transcript was found in the accessible Mac128 or Mac48 transcript stores during preparation. Mac48's Claude project search and Antigravity conversation-summary/FTS searches returned no OpenPride match. The Remote Desktop Commander device named master was offline. Do not claim that transcripts were read; recheck the correct master-execute/authoritative transcript location before implementation and record the result honestly.
- No matching OpenPride checkout was found under the inspected Mac48 Desktop/open-group/apps path. GitHub develop is the inspected source of truth until a current local checkout is located and reconciled.

## 2. Product thesis and new differentiation

### 2.1 North star

Evolve OpenPride into the trusted local community and lifestyle layer for LGBTQ+ life: the place where a person can understand a city, discover its community, make plans, participate privately or publicly on their own terms, and get useful work done through Pride Concierge.

The product must not become another generic event directory, generic social network, dating app, or disconnected super-app menu. Its moat should be the quality and relationships of its verified local community information, privacy-preserving personal planning, and an agent that can turn intent into useful, verified outcomes.

The parent task remains authoritative for baseline features. This task adds the following differentiated capabilities.

### 2.2 Pride City Graph — the primary new product capability

Create a connected, evidence-backed model of LGBTQ+ life in each supported city. The graph is a product capability and data model, not a reason to introduce an unnecessary graph database or microservice.

Connect these public entities:
- Cities and neighborhoods.
- Public events and festivals.
- Public venues and accessible places.
- Verified organizations, nonprofits and community groups.
- Public community resources and support services.
- Inclusive or queer-owned businesses where the owner has consented to a public listing.
- Public creator profiles, cultural places and relevant editorial content.
- Optional travel, accommodation, food and outdoor experiences supplied by other Open Group applications through verified APIs.

Represent useful relationships such as located_in, hosted_by, organized_by, part_of, curated_by, relevant_to, supports, partner_of and public_nearby. Keep private group membership, private event addresses, member relationships and personal activity out of the public graph.

Every record must carry, where applicable:
- Stable source/provider ID and canonical URL.
- Source attribution and data-use/license basis.
- Source type and provenance.
- Verification status and verified_by/verified_at.
- Last_checked_at, next_review_at or a defined freshness policy.
- Timezone, locale, currency and country.
- Public/private visibility and consent status.
- Accessibility and inclusion attributes only when supported by reliable evidence.
- Price, age restrictions and availability only when confirmed by the source.

Build city hubs that answer practical questions quickly: what is happening, where to go, which organizations are active, what resources exist, what is accessible, what is free, and what is relevant this week. Use list-first discovery with a useful map where it adds value. Map public events and venues only; never map members or infer where a person is.

Do not launch a worldwide empty map. Select a small number of pilot cities using verified event inventory, real organizer/venue partners, local-language coverage and support capacity. A city is launch-ready only when its core listings are sufficiently dense, current and useful. Lisboa may be used as synthetic development data only unless real partner and inventory evidence confirms it as a production pilot.

Add a city quality score based on data completeness, freshness and source confidence, not on the identities or behavior of members. Expose data freshness to users in plain language and provide a simple correction/report action.

### 2.3 Pride Passport — private personal experience layer

Add a private-by-default personal collection, working name Pride Passport, that makes OpenPride useful between events.

Allow a member to collect:
- Saved events, places, organizations, groups and resources.
- Personal itineraries and completed plans.
- Experiences and memories the member chooses to record.
- Private notes, preferences and optional reminders.
- Optional achievements or milestones that are meaningful to the member, never required for access.

Privacy requirements:
- Do not create public attendance history, public badges, leaderboards or identity claims by default.
- Do not infer attendance from location, background tracking, photos or device sensors.
- A check-in or attendance record must be an explicit user action and must be clearly distinguished from a verified ticket/check-in supplied by the event provider.
- Sharing must be item-by-item and initiated by the member. Private collections remain private in search, SEO, maps, APIs, analytics and admin views unless an authorized operational need exists.
- Provide export, deletion, retention controls and a clear way to pause or disable the feature.
- Never require a member to disclose sexual orientation, gender identity or pronouns to use the Passport.

Use the existing My Life and plan concepts where possible. Extend current tables and APIs only where needed; do not create a separate profile or identity system.

### 2.4 Shared Group Plans — make participation effortless

Evolve existing plans into collaborative, privacy-respecting itineraries:
- A member can ask Concierge to create a weekend or trip plan from the City Graph.
- Participants can suggest and vote on events, places and time slots.
- Include budget, travel time, opening hours, accessibility, language and other relevant constraints only when source data supports them.
- Invite with expiring, revocable links as well as existing account-based invitations. Do not force the organizer to collect every participant's email address.
- Each participant controls whether their attendance, profile and preferences are visible to the group.
- Support calendar export/sync, reminders and plan changes with clear consent.
- Keep group membership and private plans out of public discovery.

### 2.5 Trust and provenance layer

Create a consistent trust model for public events, venues, organizations, businesses and resources:
- Distinguish source-verified, organization-claimed, community-reported and unverified information.
- Show the source and last-verified date in a compact, understandable way.
- Support correction requests, duplicate reports, stale-data flags and moderation.
- Verify organizations through documented evidence and an auditable review process.
- Do not create member reputation scores or infer trust from identity, popularity or sensitive attributes.
- Use AI for triage and summarization only; consequential moderation and verification decisions require authorized human review.
- Do not promise that a venue or event is safe. Communicate what was checked, by whom, when and what remains unknown.

## 3. Pride Concierge — from chat to verified workflows

The existing Concierge is a useful intent/search/proposal foundation. Evolve it into a workflow agent that can plan, use authorized tools, verify outcomes and recover from failures. Do not build a generic chatbot.

Required workflows:
1. Plan a Pride weekend: ask only for missing essentials, search the City Graph, compare events and public places, prepare a timed itinerary, include source links and accessibility/budget notes, then save it to the member's private plans.
2. Plan with friends: create a private shared plan, propose alternatives, collect votes, send invitations only after confirmation, and synchronize agreed times to calendars.
3. Explore a city: answer using verified events, venues, organizations and resources; disclose missing or stale data and never invent opening hours or availability.
4. Organize an event: ingest a poster, PDF, link or supplied text, extract a draft, detect duplicates, validate timezone/location/source, and prepare a reviewable organizer submission. Do not publish externally until the user confirms and the target provider contract supports it.
5. Find a community resource: return source-backed information, geographic coverage, language, opening hours and last verification. Do not fabricate urgent-service availability or provide unsupported professional advice.
6. Prepare a creator/community campaign: use OpenMedia data only through authorized, consented scopes; never message, publish, accept a campaign or spend money without explicit authorization.

Technical requirements:
- Implement a typed tool registry with documented input/output schemas, permission scopes, provider ownership and capability status.
- Separate plan, approval, execution and verification states. Persist workflow state so a run can resume after a timeout or process restart.
- Use idempotency keys for writes, bounded retries, timeouts, rate limits, cost budgets, cancellation and recoverable failure states.
- Record an auditable action receipt: requested action, user authorization, provider, result, timestamp and verification evidence. Never store secrets in the receipt.
- Show progress, what the agent is doing, what requires confirmation and how to cancel.
- Require confirmation before sending messages, publishing, inviting people, making purchases, booking, changing privacy, deleting data or taking an irreversible external action. A narrowly scoped, revocable user authorization may automate repeated low-risk actions.
- Use deterministic code for permissions, billing, capacity, time calculations, scheduling, RSVP state and other exact operations. Use AI for intent, summarization, extraction and recommendations where it adds value.
- Do not claim success until the authoritative provider or database confirms the result. If the provider is unavailable, preserve the draft and show the actual state.
- Reuse the shared Open Group inference gateway and current routing/cost policy. Never place provider API keys in web/iOS clients or create a competing inference stack.

## 4. Integration strategy and source-of-truth boundaries

### 4.1 OpenParty — events, RSVPs and ticketing

OpenParty is the authoritative event/ticketing system when a verified contract supports the capability. OpenPride owns LGBTQ+-specific curation, community context, discovery, personal planning and distribution.

Current OpenPride integration is read-only. Until an authenticated contract is verified:
- Import only public events permitted by the upstream API and its data terms.
- Preserve the provider ID, source URL, source attribution, country, timezone, currency and last-sync time.
- Correct the old .fun base URL and event links to the verified canonical .run endpoints. OpenParty's migration task is active; coordinate and verify the actual host before changing configuration.
- Fix the hardcoded PT country mapping.
- For external events, show a provider hand-off for RSVP/tickets instead of a broken local RSVP button.
- Do not copy ticket inventory, claim ticket availability or issue a ticket from OpenPride.
- Add RSVP, ticket, waitlist, attendee or organizer writes only after the upstream OpenParty contract documents authentication, scopes, idempotency, error handling, webhooks and test fixtures. Use delegated authorization and explicit member consent where required.

### 4.2 OpenMedia — creators, content and campaigns

OpenMedia is authoritative for creator profiles, creator/brand discovery, campaign workflows and its own publishing capabilities. OpenPride should surface relevant, consented public content and community partnerships without cloning the marketplace.

Current OpenPride code only checks OpenMedia health. The inspected OpenMedia AgentOS action registry was read-only and did not authorize send, publish, accept or pay actions. Its migration to .run is recorded as completed, but integration work remains active.

Requirements:
- Replace stale .fun health URLs with verified .run endpoints.
- Use the existing OpenMedia API/action registry and its documented auth model. Do not assume that an app health check means a user is connected.
- Provide user-consented account linking, scoped permissions, revocation and a clear connected/disconnected status.
- Read creator/profile/campaign data only when the contract permits it.
- Do not send DMs, publish content, accept offers, create placements or pay creators until the upstream capability is explicitly enabled and independently tested.
- Keep sponsorship and creator partnerships transparent and clearly labelled.

### 4.3 Other Open Group integrations

Evaluate and integrate only where the user journey materially improves:
- OpenHome for accommodation and stays.
- OpenTravel for trip planning and travel services.
- OpenFood for restaurants and food experiences.
- OpenTrail for outdoor and local activities.
- OpenCare only for user-requested, appropriately scoped support/resource discovery; do not exchange health records or sensitive care information without a separate explicit consent and legal basis.
- Other applications only after confirming ownership, canonical .run domain, API documentation, data ownership, permission scopes, service status and current task ownership.

Never access another application's database directly. Use documented APIs and the authoritative app as the source of truth. Do not duplicate an upstream task or claim a connector is live merely because its domain resolves.

### 4.4 External providers

Prioritize by demonstrated user value and API availability:
- Apple EventKit and Google Calendar for calendar read/write with explicit permission and revocation.
- Apple MapKit and/or Google Places for public place discovery, geocoding and directions. Select one primary provider after comparing cost, coverage, privacy and licensing; avoid duplicate map stacks.
- Sign in with Apple and Google identity only if they improve onboarding and comply with the current authentication policy.
- APNs and web push for opt-in event/plan reminders, with quiet hours and granular preferences.
- Email delivery through the approved shared service; verify delivery and bounce handling.
- Instagram/Meta, TikTok and YouTube only through their official APIs, approved scopes and platform policies. No scraping, browser automation or unauthorized posting.
- A payment provider only after the legal entity, country support, merchant account, settlement, tax, refund, dispute and App Store implications are verified. No live checkout or paid subscription until these gates pass.

Every integration must include:
- Official API documentation and a written capability contract.
- User-facing consent and least-privilege scopes.
- Secure server-side credential storage and rotation.
- Revocation/disconnect and data-deletion behavior.
- Rate limits, bounded retries, timeouts, idempotency and error recovery.
- Health and capability status, last successful sync and actionable errors.
- Contract tests with realistic fixtures and a safe sandbox.
- Clear source attribution and data-retention rules.

Use explicit statuses: available, partial, unavailable, not_configured or degraded. A successful health endpoint is not proof that an integration capability works.

### 4.5 Domains and inference

- Use https://openpride.run as the only canonical OpenPride domain and https://dev.openpride.run for development. Do not create or assume an OpenPride .fun domain.
- For upstream applications, use their verified canonical .run domains. Keep .fun references only where required for a verified permanent redirect or legacy API compatibility test.
- Coordinate OpenPride's dedicated OpenAI Project and restricted key with the active global per-app project/key task. No OpenPride entry was found in that task during preparation.
- Follow the one-project-per-app policy. Store provider credentials in the approved 1Password vault; the application itself must use the shared inference gateway's app-scoped credential, not a raw provider key.
- Preserve the central inference routing, cost ledger, model fallback and rate-limit policy. Do not hardcode a model or bypass the shared gateway.

## 5. Information architecture and visual experience

The parent task defines the baseline brand and UI quality bar. This follow-on must make the new City Graph, Passport and group planning feel like one coherent product.

Recommended member navigation to validate with real task-based testing:
- Home: a useful personal/city snapshot with relevant upcoming activity.
- Explore: events, cities, public places, organizations, resources and news, with filters and map/list views.
- Community: groups, discussions and organization activity.
- My Life: private Pride Passport, saved items, plans and calendar.
- Organizer Studio: contextual workspace for eligible organizer/organization roles, not another permanent member tab.
- Pride Concierge: available consistently from the main navigation and relevant screens, not isolated as a chat-only destination.

Evaluate whether the existing five iOS tabs should be simplified. News can be a first-class Explore feed or filter if that reduces navigation complexity without hiding useful content. Do not change navigation based on taste alone; test the most common journeys and measure task completion, taps and confusion.

Public experience:
- Visitors can browse public events, cities, organizations, resources and relevant news without signing in.
- Landing page explains the value quickly and provides clear paths for members and organizers.
- City pages should be rich, useful and current, not empty map canvases.
- Show genuine, rights-cleared imagery and official branding. Never fabricate official logos, testimonials, partners, user counts or attendance.
- Use concise language, visual hierarchy, familiar controls, accessible typography and clear loading/empty/error states.

Web:
- Deliver the missing apps/web application or an explicitly approved architecture replacement that satisfies the repository build/deploy contract.
- Provide responsive desktop/mobile layouts, public SEO routes, canonical metadata, social previews, accessible navigation, deep links and installable PWA behavior where appropriate.
- Keep public routes usable without JavaScript where practical; preserve server-side metadata and shareable event/city pages.
- Add visual and end-to-end tests for the highest-value public and signed-in flows.

iOS:
- Continue the native SwiftUI implementation in openpride-ios; do not replace it with a WebView.
- Add City Hub, City Graph discovery, Pride Passport and collaborative plans using native iPhone/iPad behavior.
- Maintain feature/API parity with web while respecting platform conventions.
- Verify Dynamic Type, VoiceOver, contrast, safe areas, offline behavior, deep links, localization, permissions and native share/calendar flows.
- Use Mac128 as the primary iOS build host. Mac48 is overflow only, initially no more than two concurrent builds and with at least 30% memory headroom. Do not use the retired physical master-build host.

Design:
- Use OpenHome as the official Open Group design-system reference while retaining a distinct OpenPride identity and palette.
- Use genuine editorial imagery, restrained animation, meaningful micro-interactions and consistent light/dark themes.
- Avoid clutter, excessive text, unnecessary tabs, redundant controls and dark patterns.
- Every visible control must work; no dead buttons, simulated success, fake counters or placeholder production content.

## 6. Privacy, safety and trust

OpenPride is a public, non-adult community product and must remain separate from adult applications, data, infrastructure and promotion.

- Do not require disclosure of sexual orientation, gender identity or pronouns.
- Do not infer sensitive identity or interests from behavior, location, photos, contacts or AI prompts.
- Do not sell member data or target ads using sensitive identity or inferred attributes.
- Keep member profiles, group membership, personal plans, Passport records and activity private by default.
- Never expose member location on maps. Use only public event/venue coordinates; current location is optional, foreground-only and revocable.
- Private event addresses are visible only to authorized participants.
- Provide transparent reporting, blocking, appeals, moderation queues and audit records.
- AI may help classify and summarize reports but must not make irreversible or consequential moderation decisions without authorized human review.
- Keep public news, event discovery and ordinary resources accessible without a blanket 18+ gate. Apply age restrictions only to specific legally restricted or genuinely age-sensitive features.
- Provide data export, deletion, retention controls, consent history and a clear privacy dashboard.
- Complete a DPIA or equivalent privacy risk assessment before scaling sensitive personal data. Obtain qualified legal review for unresolved jurisdictional questions.
- Do not claim that an event or venue is safe. Show evidence, source and verification freshness.

## 7. Monetization, growth and product measurement

Follow the global Open Group monetization and subscription policy. The core member experience, public discovery and essential safety/privacy functions remain free.

Evaluate monetization that aligns with the product's source-of-truth boundaries:
- Organizer subscriptions for advanced event, group, volunteer, campaign and analytics tools.
- Organization/nonprofit plans with an accessible free or discounted tier.
- Business/venue profiles and clearly labelled sponsored placement.
- Ticketing or transaction revenue only through a verified OpenParty contract.
- Creator/brand campaign revenue only through OpenMedia's approved capabilities.
- Optional member premium convenience features only after proving recurring value.

Do not hardcode the parent task's initial price hypotheses as established prices. Validate willingness to pay with real organizers and organizations. Provide transparent pricing, trial terms, billing history, cancellation and refund paths. Never paywall essential community access or safety.

Track outcomes rather than vanity metrics:
- City inventory completeness and freshness.
- Public discovery to save, plan and provider hand-off conversion.
- Repeat event/organizer publishing and attendee return, using consented aggregate data.
- Shared-plan creation, participation and completion.
- Pride Passport repeat use without public exposure of private activity.
- Concierge task completion, verification rate, recovery rate, user corrections and cost per completed task.
- Content corrections, verification latency, moderation response and appeal outcomes.
- Revenue by product line, churn, refunds and nonprofit access.

Do not create identity-based audience segments or expose sensitive member-level analytics to organizers or sponsors.

## 8. AI-operated demo accounts and test population

Make the development and demonstration environments feel like a real, populated product without deceiving the public.

Create isolated, repeatably seeded synthetic accounts for:
- Visitor/guest.
- Community member.
- Event organizer.
- Nonprofit/organization manager.
- Creator/business partner where supported.
- Moderator.
- Administrator.
- AI-operated demo member and AI-operated demo organizer.

Requirements:
- Clearly label demo and AI-operated accounts wherever another user could mistake them for real people.
- Use synthetic identities and licensed/generated imagery only.
- Populate development with a realistic, varied set of cities, events, organizations, groups, resources, public places, posts and news examples.
- Keep test/demo data out of production discovery, billing, analytics, App Store screenshots presented as real activity and real-user metrics unless transparently labelled.
- Make seeds idempotent and provide safe reset/purge tools that refuse to run against production.
- Have AI-operated accounts execute realistic journeys in the isolated test environment and report reproducible defects. They must not message real people, publish publicly, purchase, book or modify real accounts.
- Preserve permanent repeatable demo data in the development/sandbox environment; do not replace it with transient one-off fixtures.

## 9. Prioritized follow-on backlog

Discovery date for all newly recorded items: 2026-12-05. Keep these IDs stable. If an equivalent issue already exists in the parent task or Shared Drive, preserve its original ID and link this item to it instead of creating a duplicate.

| ID | Priority | Work item | Acceptance evidence |
|---|---|---|---|
| OP-EVO-001 | P0 | Reconcile parent task, branch, README and AGENTS status | Parent task status, latest commit, README links, handoffs and deployment evidence agree; no competing owner or duplicate task |
| OP-EVO-002 | P0 | Restore OpenPride production and development availability | Root and dev domains return the correct application; /healthz and /readyz pass; revision and environment match deployed commit; 502 root cause documented |
| OP-EVO-003 | P0 | Deliver the web application/build contract | apps/web exists or approved replacement is documented; pnpm install/build/typecheck works; deploy artifact includes web and API; public routes return real content |
| OP-EVO-004 | P0 | Establish QA records issue tracking | Create or locate the OpenPride app folder; maintain separate Landing/Home, Web and iOS QA report records; preserve IDs and history; link them to GitHub |
| OP-EVO-005 | P0 | Complete transcript and handoff review | Search the authoritative master-execute/Claude Desktop and Antigravity stores; read any matching transcript in full; if unavailable, document exact search paths, host status and next action |
| OP-EVO-006 | P0 | Correct OpenParty/OpenMedia integration domains and source metadata | No stale .fun API URLs in active OpenPride config; country/timezone come from verified source fields; imported event RSVP never reports false success |
| OP-EVO-007 | P0 | Establish verified release and test gates | API, web and iOS targeted checks run on approved hosts; current revision is traceable; no production deploy before web/API health and release checks pass |
| OP-EVO-008 | P1 | Build the Pride City Graph and City Hubs | Connected public city inventory with provenance, freshness, filters and verified pilot-city density; no member location or empty global map |
| OP-EVO-009 | P1 | Build private Pride Passport | Private-by-default saved experiences, plans and notes; explicit sharing; export/delete; no inferred attendance or public activity history |
| OP-EVO-010 | P1 | Evolve collaborative Group Plans | Shared itinerary, voting, revocable invites, calendar flow and participant privacy verified end to end |
| OP-EVO-011 | P1 | Upgrade Pride Concierge to durable workflows | At least the six workflows in Section 3 use typed tools, explicit permissions, confirmation, cancellation, idempotency, receipts and provider verification |
| OP-EVO-012 | P1 | Implement the trust/provenance layer | Public source/verification/freshness states, corrections and human review; no member trust scores |
| OP-EVO-013 | P1 | Implement truthful integration capability registry | Each provider reports actual capabilities and last success; OpenParty and OpenMedia are not marked fully connected on health-only evidence |
| OP-EVO-014 | P1 | Simplify web/iOS information architecture | Common member journeys are easier to complete; navigation is validated with task-based tests; Organizer Studio is contextual |
| OP-EVO-015 | P2 | Add calendar, maps, push and identity connectors | Official APIs, consent, revocation, sandbox tests and clear disconnect behavior verified |
| OP-EVO-016 | P2 | Validate monetization and subscription journeys | Global policy, transparent billing/cancellation, legal and App Store gates, no sensitive targeting; no live checkout before provider readiness |
| OP-EVO-017 | P2 | Add privacy-safe product analytics | Defined event taxonomy and dashboards; synthetic accounts excluded; no sensitive identity profiling |
| OP-EVO-018 | P1 | Populate isolated demo/test environments | Role-based and AI-operated accounts execute reproducible journeys; no synthetic activity leaks into production |
| OP-EVO-019 | P1 | Establish continuous product QA cadence | One-hour initial exploratory pass, then one-hour sessions every four hours while active; focused checks also run after each change/deploy |

For OP-EVO-001 through OP-EVO-007, first determine whether the parent task already owns or has delivered the work. If so, verify the evidence and update the existing record rather than creating a competing implementation. If the parent task is still active, coordinate and sequence the work; do not edit overlapping files concurrently.

## 10. Execution plan and acceptance gates

### Gate A — Reconcile and restore the foundation

- Read parent task, latest handoffs, all repository instructions and related OpenParty/OpenMedia tasks.
- Confirm current repository heads, CI, deployment host, DNS, service units, database, worker, logs and public routes.
- Resolve the 502 at the correct layer. Do not make speculative DNS or firewall changes.
- Deliver the web application/build contract or verify that the parent task has already done so.
- Correct stale task references and document the authoritative task state.
- Create/locate the QA records folder and QA report files.
- Complete or honestly hand off transcript review if the authoritative host remains unavailable.

Gate A passes only when the production and development service states are known, web/API builds are reproducible, and the current release can be traced to a Git commit. A healthy API alone does not pass the gate if the public website is missing.

### Gate B — Deliver the new product differentiators

- Implement the City Graph and one data-dense pilot City Hub.
- Implement private Pride Passport and collaborative Group Plans.
- Add provenance, freshness, correction and trust states.
- Upgrade Concierge to the workflows and reliability model in Section 3.
- Keep implementation within the existing PostgreSQL/API architecture unless measurements prove a separate component is necessary.
- Update web and native iOS experiences together, preserving accessibility and privacy.

Gate B passes only when a member can discover a city, create and manage a private plan, share a selected plan safely, and complete a Concierge workflow with independently verifiable results.

### Gate C — Integrations and commercial readiness

- Verify OpenParty and OpenMedia contracts against their latest repositories and live sandbox.
- Add external providers only where the end-to-end user journey is proven.
- Verify app-scoped inference credentials and the shared gateway.
- Complete monetization, StoreKit/web billing and legal gates before enabling payment.
- Confirm all connected capabilities can be disconnected and revoked.

Gate C passes only when every advertised integration action works, permissions are least-privilege, errors are recoverable and no capability is represented as live without evidence.

### Gate D — Independent quality and release

- Test desktop web, mobile web and native iOS.
- Test visitor, member, organizer, nonprofit, creator/partner, moderator and admin roles.
- Test light/dark mode, localization, accessibility, offline/network failure, empty/loading/error states and deep links.
- Run targeted tests for changed code and affected integrations. Do not run full suites during deployment.
- Run a one-hour initial exploratory QA session, then one-hour sessions every four hours while active development/release work continues. Run focused smoke tests after every significant change and deployment; pause the cadence when no work is active.
- Use the main Chrome window on the current profile for browser actions. Do not open side tabs or new Chrome windows; switching accounts inside the same window is allowed.
- Use Mac128 as the primary iOS build host. Mac48 is overflow only, initially no more than two concurrent builds and at least 30% memory headroom. Tune to actual memory pressure and temperature.
- Follow develop → main → production. Verify the exact commit deployed to each environment and independently check the public URL and critical user journeys.
- Preserve production data and use isolated development/test data for destructive or repeatable tests.

## 11. Definition of done

This follow-on is complete only when:
- The parent task and this follow-on have clear, non-conflicting ownership and accurate status.
- Production and development web/API services are healthy and independently verified against the intended commits.
- The web app, native iOS app and backend deliver the agreed features without dead controls, simulated success or placeholder production content.
- City Graph, Pride Passport, Group Plans and the required Concierge workflows meet their acceptance criteria.
- OpenParty, OpenMedia and external connectors report only capabilities that have passed contract and end-to-end tests.
- Privacy, consent, safety, accessibility, security, monetization and App Store requirements are met.
- Demo/test accounts and synthetic content are isolated and clearly labelled.
- Targeted tests, release checks and independent verification evidence are recorded.
- Product/engineering docs, feature index, runbooks and all relevant QA records files reflect the real system and outstanding work.
- All successful items are moved to completed records while unresolved work remains open with original IDs and discovery timestamps.
- A dated Completion Summary is committed with delivered changes, architecture/integrations, bugs fixed, tests, deployment/verification evidence, commits/PRs and anything not delivered.

## 12. Mandatory task lifecycle and reporting

Every execution pass must end in exactly one state.

### COMPLETED

Only after all applicable requirements are implemented, deployed where authorized and independently verified:
- Add a dated Completion Summary covering delivered changes, architecture/integrations, bugs fixed, tests, deployment and verification evidence, commits/PRs and anything not delivered.
- Update the OpenPride QA report files on the NSVX QA records: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Clear only successfully implemented, deployed and verified bugs/features/improvements from open items. Move them to completed sections while preserving original IDs, discovery timestamps, completion dates and verification evidence.
- Commit and push the completion record, move the task from active/ to completed/, and verify its GitHub location and status.

### PENDING

If anything is incomplete, blocked or unverified:
- Add a dated Execution Handoff — Pending.
- Record every blocker and cause, investigations, attempted fixes and results, errors/logs, missing access/credentials/dependencies/infrastructure/decisions, failed or skipped tests, and deployment/verification gaps.
- Distinguish complete, partial and outstanding work. Give precise next steps and relevant repository, branch, file, commit, PR, service and endpoint links.
- Update the QA records files accordingly. Clear only successfully implemented, deployed and verified items; keep incomplete, blocked or unverified items open.
- Preserve discoveries and decisions; never include secrets.
- Commit and push the handoff, move the task from active/ back to pending/, and verify GitHub status.

Never mark incomplete or unverified work completed, clear unresolved QA report items, or leave unfinished work in active/. Do not write only "blocked": document evidence and next actions. If a GitHub or QA records update fails, preserve the handoff and report the failure honestly. Keep dated history. On resumption, read the latest handoff and outstanding QA report items. Do not repeat failed approaches without new evidence. Maintain permanent synchronization between GitHub task status, deployed functionality and QA records files.

## 13. Reference URLs

### Global instructions and related task ownership
- https://github.com/open-group-ai/prompts/blob/main/AGENTS.md
- https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md
- https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/openai-project-per-app-api-keys.md
- https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/open-group-infrastructure-100x-acceleration.md
- https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/open-group-infrastructure-100x-unblock-and-delivery.md
- https://github.com/open-group-ai/nsvx-bot/blob/develop/clone/docs/IN_APPS_INFERENCE.md
- https://github.com/open-group-ai/grow-ops/blob/develop/IN-APPS-INFERENCE-CONTRACT.md
- https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/inventory.json
- https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/HOSTS.md

### OpenPride baseline and repositories
- https://github.com/open-group-ai/openpride
- https://github.com/open-group-ai/openpride/blob/develop/README.md
- https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md
- https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md
- https://github.com/open-group-ai/openpride-ios
- https://github.com/open-group-ai/openpride-ios/blob/develop/README.md
- https://github.com/open-group-ai/index-openpride
- https://github.com/open-group-ai/docs-openpride
- https://github.com/open-group-ai/docs-dev-openpride
- https://github.com/open-group-ai/openhome/blob/develop/UI-RULES.md
- https://github.com/open-group-ai/openhome-ios/blob/develop/ios/ARCHITECTURE.md

### OpenParty
- https://github.com/open-group-ai/openparty
- https://github.com/open-group-ai/openparty/blob/develop/README.md
- https://github.com/open-group-ai/openparty/blob/develop/docs/PRODUCT-BRIEF.md
- https://github.com/open-group-ai/openparty/blob/develop/docs/ROADMAP.md
- https://github.com/open-group-ai/openparty/blob/develop/api/openapi/events.json
- https://github.com/open-group-ai/openparty/blob/develop/tests/requirements.json
- https://github.com/open-group-ai/openparty/blob/develop/prompts/tasks/active/openparty-run-domain-migration-ai-first-evolution-20261205.md
- https://openparty.run/api/v1/health
- https://app.openparty.run/api/v1/health

### OpenMedia
- https://github.com/open-group-ai/openmedia
- https://github.com/open-group-ai/openmedia/blob/develop/docs/operations/agentos-integration.md
- https://github.com/open-group-ai/openmedia/blob/develop/api/src/agent/openapi.ts
- https://github.com/open-group-ai/openmedia/blob/develop/prompts/tasks/active/2026-12-05-openmedia-qa-driven-product-integrations-native-evolution.md
- https://github.com/open-group-ai/openmedia/blob/develop/prompts/tasks/2026-11-30-openmedia-run-migration-home-marketplace-features.md
- https://openmedia.run/api/v1/health
- https://app.openmedia.run/api/v1/health

### Official provider APIs and platform rules
- https://developer.apple.com/documentation/mapkit
- https://developer.apple.com/documentation/eventkit
- https://developer.apple.com/documentation/usernotifications
- https://developer.apple.com/documentation/authenticationservices/implementing_user_authentication_with_sign_in_with_apple
- https://developer.apple.com/documentation/storekit
- https://developer.apple.com/app-store/review/guidelines/
- https://developers.google.com/calendar/api/guides/overview
- https://developers.google.com/maps/documentation/places/web-service/overview
- https://developers.google.com/identity/protocols/oauth2
- https://developers.facebook.com/docs/instagram-platform/
- https://developers.tiktok.com/doc/content-posting-api-get-started/
- https://developers.google.com/youtube/v3
- https://docs.stripe.com/connect

### Competitor and market references
- https://outsavvy.com/
- https://www.lex.lgbt/
- https://everywhereisqueer.com/
- https://www.meetup.com/
- https://www.eventbrite.com/
- https://partiful.com/
- https://lu.ma/

### Privacy, accessibility and security
- https://eur-lex.europa.eu/eli/reg/2016/679/oj
- https://www.w3.org/TR/WCAG22/
- https://owasp.org/www-project-application-security-verification-standard/
- https://mas.owasp.org/MASVS/

### Shared Drive backlog
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

## Execution Handoff — Pending (2026-12-05)

Status: PENDING. Gate A and Gate B items are delivered and verified in production; Gate C (integrations/commercial) and part of Gate D remain open.

**Verified (2026-12-05):**
- Production https://openpride.run revision `5c52b73` (merge of PR https://github.com/open-group-ai/openpride/pull/1, develop → main); dev https://dev.openpride.run revision `6438b14`. Migrations 0001–0003.
- PR #1 CI green (CodeQL actions + javascript-typescript, affected build/typecheck/test); 0 open code-scanning alerts after SSRF guard (`apps/api/src/lib/safeFetch.ts`), global rate limiting and two ReDoS fixes (`lib/security.ts` slugify, `ai/agents.ts` intent fallback). Alert #67 dismissed as false positive with justification.
- API tests 21/21 (targeted, local Postgres). Dev signed-in E2E 28/28. Production signed-in E2E 28/28 with two temporary QA accounts, deleted afterwards (Passport privacy/share/revoke, plan_weekend workflow with confirmation, idempotent replay and receipt, private plans, revocable invites, votes, ICS, creator_campaign → provider_unavailable, admin 403 for non-admins, export, AASA).
- Production browser checks at 1440px and 390px on landing, discover, news, community, resources, event, cities, organizations, signin, concierge: HTTP 200, 0 console errors, no horizontal scroll. Production contains no demo data (only a real OpenParty import, `is_demo:false`); Cities page shows the honest empty state.
- iOS (`openpride-ios` develop `0f20ded`): 32/32 XCTest on mac128.
- Evidence: https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-first-production-release.md · feature index https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md
- QA records (NSVX › openpride.run): Homepage/LandingPage https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks · Web App https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks · iOS app https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

**Complete (verified):** OP-EVO-001 (task/README/AGENTS reconciled), -002, -003, -004 (QA records created), -006, -007, -009, -010, -011, -012, -013 (truthful registry), -014, -018 (demo data isolated to dev).

**Partial:**
- OP-EVO-005 — transcript review: mac128 `~/.claude/projects`, the Claude app support folder and the local `.claude-accounts` stores were searched with no OpenPride transcripts; the master host (master-execute / Claude Desktop / Antigravity stores) has been offline about 165h. Next: search those stores when master is back online.
- OP-EVO-008 — City Graph and City Hubs work on dev (Lisboa, Porto demo data). No production pilot city: needs verified partner inventory and admin verification before opening a hub.
- OP-EVO-019 — focused checks run after every deploy; the recurring QA cadence (1h passes every 4h) is not scheduled.

**Outstanding:** OP-EVO-015 (calendar/maps/push/identity connectors), OP-EVO-016 (monetization: no approved provider), OP-EVO-017 (privacy-safe analytics). OpenParty writes and OpenMedia linking stay externally blocked (see the baseline handoff). Small gaps: iOS shared-passport screen, add-to-plan from event/place, iPad screenshots, EventKit flow not exercised, universal links unverified on device; web organize_event draft prefill and aria-current on the Explore sub-nav. All are tracked in the QA records files.

**Next steps:** pilot-city data collection with human verification → open the first production hub; OpenParty/OpenMedia contracts; schedule the QA cadence; finish the iOS gaps alongside the App Store build.

## Execution Handoff — Pending (2026-12-05, second pass)

**Released and verified this pass** (PR https://github.com/open-group-ai/openpride/pull/2, production `2ea4dce`, evidence https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-second-release-connectors-analytics.md):
- **OP-EVO-015 (calendar/maps):** private, revocable calendar subscription feed; Google Calendar and map links. Production check: create, fetch, revoke → 404.
- **OP-EVO-017:** aggregate, consent- and DNT-respecting analytics with an admin tab. Dev beacons recorded; production stayed at 0 rows under DNT verification.
- **OP-EVO-019 (deterministic layer):** `openpride-qa.timer` every 4 h on prod-public-eu-01 (`deploy/qa/`). First run: dev journey 30/30, prod read-only smoke 20/20.
- **OP-WEB-001:** Concierge organize_event opens a prefilled draft. **OP-WEB-002:** aria-current on the active Explore tab.
- **Checks:** API tests 27/27, CI green, 0 code-scanning alerts. Production browser checks at 1440/390 with 0 console errors. Temporary QA accounts deleted.
- **iOS** (`openpride-ios` develop `a723de4`, 47/47 XCTest on mac128): shared-passport viewer, add-to-plan, EventKit mapping tests and permission message, iPad layout plus 10 screenshots, Home reload fix, event times in the event's time zone. Not released — App Store blocked.
- Use the [app QA tasks](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) and preserve finding IDs, dates, and evidence.

**Still open, with evidence and next action:**
1. **Web Push (OP-EVO-015)** — *update 2026-12-05:* real end-to-end delivery is verified on dev and production with `deploy/qa/push-verify.mjs`: subscribe to Mozilla autopush, provider returns 201, push received and decrypted, then cleanup. Only the browser's service-worker display path is not automated, because automated Chrome refuses push registration. A manual glance in a normal browser is optional.
2. **Apple push / Sign in with Apple** — need Apple credentials (registry: not_configured).
3. **OP-EVO-008 production pilot city** — needs a verified partner inventory and human admin verification; no content will be fabricated. Production shows the honest empty state.
4. **OP-EVO-016 monetization** — no approved payment provider; legal and App Store gates are pending under the global monetization policy.
5. **OpenParty writes and OpenMedia linking** — need scoped contracts from those apps; the registry stays truthful (unavailable / not_configured).
6. **OP-EVO-005 transcript review and OP-EVO-019 exploratory passes** — both depend on the master host (master-execute / master-control stores and scheduling), offline for about 165 h. Next: search the stores and schedule the agent-driven passes when it is back.
7. **iOS gaps waiting on the App Store build (baseline OP-IOS-001):** calendar permission flow and add-to-plan need on-device tap-through; landscape iPad screenshots.
