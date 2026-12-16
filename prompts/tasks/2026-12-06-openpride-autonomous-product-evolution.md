# OpenPride — Autonomous Product Evolution: City Launch, Community Activation and Agentic Experience

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T09:10:48Z
DONE: The release relay accepted the production artifact. Reviewed OSM intake, attributed context, honest counts and organizer capture are deployed. Development 43c4bab12c93 passed readiness after the fleet move and nine account checks. Production 5b33ea8d577f passed readiness with 45 migrations.
NEXT: Verify rights and provenance before recounting published events in Lisbon and Porto.
BLOCKER: Both cities still lack qualifying supply and human review. Development fixtures do not count toward launch.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-16-openpride-pride-agent-supply-engine-and-cross-platform-modernization.md https://github.com/open-group-ai/openpride/pull/376 https://github.com/open-group-ai/openpride/pull/377 https://github.com/open-group-ai/openpride/pull/378 https://github.com/open-group-ai/openpride/pull/379 https://github.com/open-group-ai/openpride/pull/381 https://github.com/open-group-ai/openpride/pull/382 https://github.com/open-group-ai/openpride/pull/383 https://github.com/open-group-ai/openpride/pull/384 https://github.com/open-group-ai/openpride/pull/385 https://github.com/open-group-ai/openpride/pull/386 https://github.com/open-group-ai/openpride/pull/387 https://github.com/open-group-ai/openpride-ios/pull/33 https://github.com/open-group-ai/openpride-android/pull/28 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/111 https://github.com/open-group-ai/prompts/pull/39 https://github.com/open-group-ai/openpride/pull/389 https://github.com/open-group-ai/openpride/pull/390 https://github.com/open-group-ai/openpride/pull/391 https://github.com/open-group-ai/openpride/pull/392 https://github.com/open-group-ai/openpride/pull/393 https://github.com/open-group-ai/openpride/pull/394 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/396 https://github.com/open-group-ai/openpride/pull/429 https://github.com/open-group-ai/openpride/actions/runs/49759499891 https://github.com/open-group-ai/openpride/pull/430

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride — Autonomous Product Evolution: City Launch, Community Activation and Agentic Experience

**Task ID:** OP-EVO-2026-12-06-01  
**Created:** 2026-12-06  
**Status:** ACTIVE — 2026-12-06: iOS 1.0.0 (build `202612060001`, from `cade86c`) submitted 08:08 UTC and verified `WAITING_FOR_REVIEW` through the ASC API (criterion 9 met pending Apple's decision); prod `7eb23a5` (support page); iOS develop `0498e19` (84/84). Remaining: criterion 2 (real partner and steward for the pilot city) and on-device OP-IOS-006/011 checks (no physical iPhone).  
**Scope:** Production website and landing page, web app, API, admin, native iOS, integrations, operations and product documentation.  
**Canonical product:** https://openpride.run  
**Development:** https://dev.openpride.run

## 0. Mission and execution contract

Continue evolving OpenPride into the year-round, global, public, non-adult LGBTQ+ community and lifestyle platform described in the existing canonical specification. This is a continuation, not a replacement for the baseline task or the first City Graph follow-on.

The strategic product is:

**A trusted local community graph + a personal planning space + an action-capable Pride Concierge + practical tools for community organizers and partners.**

The member journey should become:

**Discover → Connect → Coordinate → Participate → Contribute → Return.**

The supply-side journey should become:

**Partner onboarding → verified inventory → publish/update → community participation → measured outcomes.**

OpenPride is not a dating app, adult app, generic social network, generic AI chatbot or a thin event-directory clone. OpenLove remains separate. Events and local community discovery are the initial growth engine; Pride Concierge is the defining differentiator. Build for year-round use, not only Pride season.

Follow the required order:
1. Substantially evolve the core product and make the local community experience genuinely useful.
2. Expand meaningful integrations through verified, scoped provider contracts.
3. Modernize the landing page, web app and native iOS experience.

Work autonomously within the established Open Group authority and release rules. Preserve production data, uptime, privacy, existing functionality and other teams' work. Do not substitute documentation or mockups for implementation. Never claim a feature or action is complete without independent evidence from the exact environment.

### Non-duplication rule

The two existing specifications below remain authoritative for their original scope. Read their complete contents and latest handoffs before doing anything. Resume their outstanding work under the original task and issue IDs. Do not rebuild delivered City Graph, Passport, Group Plans, six Concierge workflows, calendar feed, map links, Web Push delivery, analytics, demo isolation, security fixes or recurring QA. This task covers remaining gaps and the next product-evolution layer. If an item is already covered by an existing task, complete it there rather than creating a duplicate.

- Baseline: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md
- First follow-on: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md

## 1. Verified audit snapshot — 2026-12-06

Use this snapshot as a starting point, not as a substitute for rechecking live state at execution time.

### 1.1 Repositories, releases and CI

- Web/API/admin repository: https://github.com/open-group-ai/openpride
  - application-code baseline on develop before this task was created: 2d6b50838723f167ec8180b057fc18517c63b7fb
  - This task file was first committed as 06bcc3ed50700cba6e57b075bb804a89ff75b50b and then clarified in subsequent task-only commits. No application-source code was changed by those commits.
  - main: 2ea4dcea916708717b0e1c0ba5b433232d17ace3
  - PR #1 and PR #2 are merged. No open PRs were present during this audit.
  - At audit time, the four commits between the develop application-code baseline and the dev runtime revision contained task/QA documentation and QA tooling, not application-source changes. Do not treat these documentation-only differences as product-code drift.
- Native iOS repository: https://github.com/open-group-ai/openpride-ios
  - develop: a723de4d6ae014fb71203de2c7f118f7c6fcb460
  - main: b076b7f6ae14f528e5733fec3b8923432bdfdcc6
  - Latest recorded focused XCTest result: 47/47 on mac128.
- Feature inventory: https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md
- Product documentation: https://github.com/open-group-ai/docs-openpride
- Engineering and release evidence: https://github.com/open-group-ai/docs-dev-openpride
- Second production release evidence: https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-second-release-connectors-analytics.md
- First production release evidence: https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-first-production-release.md

Both main and develop branches were reported as unprotected in both OpenPride repositories. Recheck current settings. Where repository permissions and global policy allow, configure CI-only branch protection: require the relevant self-hosted CI checks, prohibit force-push and branch deletion, and do not introduce a human-approval requirement that defeats the owner's autonomous execution policy. Do not change organization-wide settings.

### 1.2 Live service health

Read-only probes during this audit returned:

- Production https://openpride.run/readyz — HTTP 200, status ok, database ok, production revision 2ea4dce.
- Development https://dev.openpride.run/readyz — HTTP 200, status ok, database ok, dev revision 3658c4f.

The application is live. Do not treat the access problems below as evidence that production is down.

### 1.3 Delivered capabilities — preserve and extend

The current feature inventory and release evidence report these capabilities:

- Public discovery of events, organizations, resources and news.
- Community groups, posts, comments, reactions and polls (implemented).
- Organizer Studio for organizations, events, volunteers and social drafts (implemented).
- Admin moderation, news-source, integration and audit surfaces (implemented).
- City Graph, City Hubs, places, provenance, freshness and correction workflows (verified on dev; Lisboa and Porto are development/demo cities only).
- Pride Passport, private by default, with share/revoke/export/delete.
- Collaborative Group Plans with items, votes, revocable invitations and calendar export.
- Six Concierge workflows with confirmation, idempotency, receipts, resume and cancel: plan_weekend, plan_with_friends, explore_city, organize_event, find_resource and creator_campaign.
- Integration capability registry with truthful provider states.
- OpenParty public event discovery/detail import, including source country and timezone. No OpenParty write capability is currently verified in production.
- Private, revocable calendar subscription feed; Google Calendar and Apple/Google/OSM map links.
- Web Push VAPID delivery verified end-to-end through Mozilla Autopush. The actual browser service-worker notification display path is not yet automated.
- Privacy-safe aggregate analytics with no user ID, IP, user agent or free text; DNT/GPC respected and member usage counted only with consent.
- Four-hourly QA timer: synthetic dev journey and read-only production smoke. The recorded first run was dev 30/30 and production 20/20.
- SSRF guard, global rate limiting and ReDoS fixes; CodeQL had zero open alerts at the second release.

Keep all truthful capability states. OpenParty RSVP, tickets, waitlists, webhooks and organizer publishing are not available to OpenPride yet. OpenMedia health is available, but account linking and creator campaigns are not configured. Apple push and Sign in with Apple are not configured. No payment provider is approved and nothing is for sale.

### 1.4 Shared Drive issues — preserve every ID and discovery timestamp

The source of truth is the OpenPride folder in the NSVX Shared Drive:
https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

Current application folder:
https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

Read and update the three current QA report files:
- Homepage/LandingPage: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Web App/API/Admin: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- iOS App: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

Outstanding items at the time of audit:

| Surface | Original ID | Discovered | Priority/status | Outstanding work |
|---|---|---|---|---|
| Landing | OP-LP-001 | 2026-12-05T18:20Z | P1 / open | Only one real upcoming event and no production city hub. Launch a verified pilot city only after real partner inventory and human admin verification. |
| Landing | OP-LP-002 | 2026-12-05T18:20Z | P2 / open | Add App Store link and smart banner only after the iOS app is approved. |
| Web | OP-EVO-008 | 2026-12-05T12:00Z | P1 / partial | City Graph is live on dev; production has no verified pilot city. |
| Web | OP-EVO-013 / OP-EVO-006 | 2026-12-05T12:00Z | P1 / externally blocked | OpenParty write contract for RSVP, tickets, waitlist, webhooks and organizer publishing. The .run event import and source country/timezone work are already verified; do not reopen that delivered portion. |
| Web | OP-EVO-013 | 2026-12-05T12:00Z | P1 / externally blocked | OpenMedia account linking and creator campaigns. Health only; requires a consented, scoped provider contract. |
| Web | OP-EVO-015 (Apple) | 2026-12-05T12:00Z | P2 / externally blocked | APNs and Sign in with Apple require Apple credentials and configured capabilities. Calendar feed, map links and Web Push delivery are already delivered. |
| Web | OP-EVO-016 | 2026-12-05T12:00Z | P2 / externally blocked | No approved payment provider, legal/settlement readiness or App Store billing decision; nothing is on sale. |
| Web | OP-EVO-019 (exploratory) | 2026-12-05T12:00Z | P2 / open | Agent-driven one-hour exploratory QA passes are not scheduled from master-control. The four-hour deterministic QA timer is already delivered. |
| Web | OP-EVO-005 | 2026-12-05T12:00Z | P0 / partial | Complete transcript review when the master device and its local stores are accessible. |
| iOS | OP-IOS-001 | 2026-12-05T15:00Z | P0 / ready for Boss | App ID and App Store provisioning profile already exist; signed IPA 1.0.0 build 202612050002 is present on mac128. Remaining: create the App Store Connect app record in the authorized UI, upload the IPA, complete privacy/age/review metadata and submit for App Review. Do not recreate the App ID/profile. |
| iOS | OP-IOS-002 | 2026-12-05T17:30Z | P2 / implemented, awaiting release | Shared Passport viewer and revoked state; release through App Store. |
| iOS | OP-IOS-003 | 2026-12-05T17:30Z | P2 / implemented, awaiting release | Add-to-plan API verified; tap-through UI automation is still needed. |
| iOS | OP-IOS-004 | 2026-12-05T17:30Z | P2 / implemented, awaiting release | iPad layout and portrait screenshots exist; landscape screenshots are missing. |
| iOS | OP-IOS-005 | 2026-12-05T17:30Z | P2 / partial | EventKit mapping tests exist; verify a real calendar write and permission flow on a device. |
| iOS | OP-IOS-006 | 2026-12-05T18:00Z | P2 / open | Verify Universal Links on an App Store/TestFlight build and real device; AASA is served in production. |
| iOS | OP-EVO-015 | 2026-12-05T12:00Z | P2 / externally blocked | APNs and Sign in with Apple credentials/capabilities. |
| iOS | OP-IOS-007 | 2026-12-05T18:45Z | P2 / implemented, awaiting release | Event times now use the event timezone. |
| iOS | OP-IOS-008 | 2026-12-05T18:00Z | P2 / implemented, awaiting release | Home reload after restored session was fixed with a regression test. |

Do not clear any item until the applicable feature is released and independently verified. OP-EVO-013 registry, OP-EVO-017 analytics, OP-EVO-018 demo isolation, OP-EVO-019 four-hour QA, OP-WEB-001, OP-WEB-002, OP-SEC-001 and the calendar/maps/Web Push portions of OP-EVO-015 are recorded as completed. Preserve those completion records.

### 1.5 Transcripts and infrastructure access — known blockers, not assumptions

- No OpenPride-matched Claude Desktop or Google Antigravity transcript was found in the accessible mac128 stores or Shared Drive search during this audit. The mac128 .claude/Application Support search found no OpenPride match; the Antigravity conversations directory was empty and its conversation_summaries.db contained zero rows.
- The RDP device named master was offline, last seen 166 hours before this audit. The OpenParty RDP device was offline, last seen 557 hours before this audit. The master-control execution/scheduling host was not available in the current RDP device list.
- Do not claim that the complete transcripts were read. Do not repeat the same mac128 searches unless new evidence appears. When the master/master-execute device returns, search its Claude Desktop, code-mode and Antigravity stores for the exact OpenPride domain/ID and read every matching transcript end-to-end. Preserve decisions and tool results.
- The current fleet inventory reference is https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/inventory.json and host notes are https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/HOSTS.md. Recheck the live inventory; the checked-in snapshot may be stale.
- The production release evidence names prod-public-eu-01. That host was not present in the current RDP device list. The connected app-public-eu-01 device did not contain /srv/openpride or /etc/openpride; its /srv contained an unrelated openclinic service. Do not deploy OpenPride to app-public-eu-01 by assumption.
- The deploy script defaults to the SSH alias ogp. That alias did not resolve from mac128. A read-only SSH probe to prod-public-eu-01 through release-eu-01 timed out. Public /readyz remains healthy. Resolve the correct host, approved release relay, pinned host key and DEPLOY_HOST configuration before attempting any deployment. Never bypass host-key checks or guess an IP.
- The OpenPride four-hour QA timer is reported on prod-public-eu-01. Verify its current state when the host is reachable. Do not assume it stopped merely because RDP access is unavailable.
- mac128 is online and contains the signed OpenPride archive and IPA under ~/OpenPride-build. It is the primary iOS build host. mac48 is overflow only, with the existing memory-headroom and concurrency limits.
- No OpenPride source checkout was found in the inspected mac128 app paths; use the GitHub repository or locate the authorized working tree on the execution host.

## 2. Objective One — evolve the core product

### 2.1 Make the City Graph a real, useful product

The production City Graph must become the trusted supply layer for local LGBTQ+ life, not an empty map or a demo-data directory.

Build a City Launch Studio in the secure admin/partner experience:

- City readiness dashboard showing verified upcoming events, organizations, places, resources, groups, source coverage, freshness, missing categories, corrections and moderation capacity.
- Source registry with provider/owner, canonical URL, geography, language, allowed fields, license/terms URL, review date, refresh policy, retention, attribution, health, kill switch and last successful import.
- Partner onboarding and claim flows for organizations and venues. Support invitation, self-claim, evidence submission, team roles, admin review, correction and revocation. A submitted claim is not verified until a human reviewer confirms it.
- Import real public data through official APIs, partner feeds, authorized RSS/ICS, CSV and manual submissions. Provide a preview, field mapping, deduplication, source attribution and a rollback path before import.
- Keep immutable provenance for each public record: source, source record identifier, first-seen, last-verified, freshness/expiry, confidence, moderation state and correction history.
- Detect duplicate events and places across sources; merge records without losing source provenance. Preserve source timezone, currency, country and canonical links.
- Support owner updates, cancellation/reschedule and stale-data warnings. Automatically hide or clearly mark expired events. Never invent inventory to make a city look populated.
- Provide a public city hub only after the readiness gate is met. The first city must be chosen from actual partner availability and data coverage, not from assumption or a hardcoded preference.

Proposed initial city-launch gate, adjustable only with documented evidence:
- At least 8 genuine upcoming events over the next 30 days across at least 3 categories.
- At least 5 verified organizations, venues or resources.
- At least 2 independent trusted sources or verified local partners.
- At least 90% of public records have a valid source and freshness timestamp.
- At least one accountable local partner/moderator and a working correction/report path.
- No unresolved critical safety, privacy or data-integrity issue.

If the gate is not met, keep the city hub closed and show a truthful public discovery experience using only real events and content. Do not publish a fake launch page, placeholder partner logos, fabricated reviews, invented attendance or simulated map pins.

For persistent City Graph data, prefer OpenStreetMap/GeoNames, official municipal datasets and authorized partner records with correct licenses and attribution. Google Places may be used only for user-initiated live lookups if approved. Do not prefetch, index or persist Google Maps content as the canonical City Graph. Store exempt Place IDs only where permitted, fetch current content when needed and obey the current Google Maps Platform terms.

### 2.2 Improve member activation and repeat participation

Make the first useful action effortless while keeping browsing open to guests.

- Provide a short, skippable onboarding flow. Ask only for information that improves the next result: selected city/region, language, explicit interests, accessibility preferences and optional role (member, organizer, organization/venue, creator or visitor).
- Allow users to change role and city later. Do not force profile completion or disclosure of pronouns, gender identity, sexual orientation, relationship status or other sensitive information.
- Offer a guest-first route to real events, organizations, resources and public city information. Sign-in is required only for private or write actions.
- Make the home screen useful immediately: real events today/this weekend, verified local organizations, groups, resources and saved/planned activity. Show why a recommendation is relevant using the user's explicit preferences and public context.
- Provide clear follow/subscribe controls for cities, organizations, groups and event categories. Keep private group membership private.
- Improve the path from event discovery to save, invite, collaborative plan, calendar and attendance. Use one clear primary action per card/detail view.
- Add opt-in event reminders, plan-change alerts and a concise weekly local digest. Include frequency controls, quiet hours, easy unsubscribe and per-city/topic controls. No notification is sent merely because a sensitive trait is inferred.
- Use manual city selection or coarse, user-controlled location. No background tracking, real-time member map or location history by default.
- Measure time to first useful result, first save/plan, verified event discovery and repeat participation with privacy-safe aggregate analytics only.

### 2.3 Make Pride Concierge action-first and multimodal

The existing six workflows are delivered and must be preserved. Improve their real completion rate before adding a large catalogue of new agents.

The current Concierge UI is primarily text-based. Add a simple multimodal entry path where it materially reduces work:

- Text and URL input.
- Optional voice dictation/transcription with a clear recording state and user control.
- Event poster/image and PDF intake for organizers.
- Extract title, date, time, timezone, venue, address, price, capacity, accessibility, organizer, source URL and missing fields into a structured draft.
- Show evidence/source for extracted fields, confidence and uncertainty. Ask concise follow-up questions only for missing or ambiguous critical data.
- Never publish, send invitations, create external bookings, spend money or contact another person without an exact preview and required confirmation.
- Strip image EXIF/location metadata before storage or external processing. Apply upload limits, MIME validation, malware controls, retention and deletion.
- Use the shared Open Group inference gateway and approved multimodal provider. Do not create a per-app model router or hardcode unsupported model IDs.
- Keep deterministic validation and state transitions in code. AI may understand, extract, translate and draft; deterministic code owns authorization, scheduling, privacy, capacity, idempotency and final state.
- Make workflow runs durable and resumable, with progress, cancellation, retry, timeout, idempotency and an authoritative receipt. Read back the stored provider/app state before reporting success.
- Provide clear unavailable states when OpenParty, OpenMedia, maps, calendar or billing cannot perform an action. Offer a useful fallback such as a draft, share link or export.
- Add only new workflows with validated user demand. Highest-value candidates are volunteer-shift coordination, partner onboarding assistance and a verified local weekly plan. Reuse existing workflow tools and avoid a second agent framework.
- Add optional scheduled digests/reminders only after explicit opt-in. Make schedules visible, editable and revocable.

### 2.4 Improve organizer and partner outcomes

Build on the existing Organizer Studio rather than creating a parallel CRM or social platform.

- Guided organization/venue claim and verification.
- Team roles with least privilege and audit history.
- Fast event creation from text, URL, image, poster or PDF; drafts remain editable and require explicit publish confirmation.
- Recurring events, timezone-safe updates, cancellations and source corrections.
- Volunteer roles, shifts, signup limits and organizer communication, with privacy-safe participant lists.
- Community/group links and event discussion.
- Social content calendar and draft preparation; publication only through an approved provider API and explicit confirmation.
- Partner analytics based only on real, consented and measured events. Never fabricate views, reach, attendance, conversion or creator performance.
- A simple partner view of listing freshness, open corrections, upcoming events and the next recommended action.

OpenMedia remains the preferred social/creator foundation. Do not rebuild its feeds, messages, creator marketplace, placements or brand campaign ledger inside OpenPride.

### 2.5 Community quality, safety and editorial trust

Verify current implementation against the original specification; fill gaps without duplicating delivered moderation work.

- Maintain block, mute/restrict, report, appeal, spam and impersonation controls across groups, posts, comments, messages and events.
- Use AI only for triage, classification and moderator assistance. Human review is required for consequential or irreversible enforcement.
- Keep moderation evidence access-controlled and auditable. Do not log private message bodies or sensitive identity data.
- Keep private groups, guest lists, passport items and exact private locations out of public search, sitemaps, social previews, analytics and caches.
- Keep public event/news/resource content source-backed, dated and correctable. No scraping of restricted content, paywall bypass or fabricated stories.
- Clearly distinguish verified, owner-claimed, community-submitted, developing and unverified records.
- OpenPride remains public and non-adult. No pornography, sexual solicitation, adult services, adult-app cross-promotion or adult data. Do not add a blanket 18+ gate to ordinary public community discovery without a specific legal requirement.
- Do not claim to provide emergency, clinical or legal services. Direct users to qualified providers for specialist support.

### 2.6 Monetization and subscription readiness

Keep the essential member experience free. Build sustainable revenue around organizer, organization, venue, business, sponsor and creator value.

Use the existing baseline pricing only as hypotheses for customer validation:
- Pride Plus: initial hypothesis €4.99–€7.99/month.
- Organizer Pro: initial hypothesis €19–€79/month.
- Business/Organization: initial hypothesis from €29/month.
- Grassroots nonprofits and community organizations should receive a free or discounted path.

Potential revenue streams: organizer subscriptions, business services, transparent sponsorship, ticketing/transaction fees only through an authoritative provider, and creator/brand partnerships through OpenMedia.

No production checkout or charge until a provider, legal entity, settlement account, tax/refund/dispute support, app-store payment treatment and end-to-end sandbox verification are approved. Evaluate Stripe Connect/Billing and Apple In-App Purchase against current rules; do not assume either is configured. Keep entitlements provider-neutral and auditable. Never sell member data or target ads/pricing/ranking using sexual orientation, gender identity, pronouns, health, relationships or other sensitive traits.

### 2.7 Demo and test population

Maintain a useful, populated development environment without deceiving public users.

- Maintain synthetic, AI-operated test accounts for member, organizer, organization/venue, creator, moderator and admin roles.
- Clearly label every AI-operated or synthetic account wherever it could be mistaken for a real person. Never impersonate a human.
- Cover the critical journeys with durable fixtures and disposable accounts. Use isolated dev databases and providers.
- Production must contain only genuine, authorized content and real accounts. No demo inventory, fake reviews, fake attendance, simulated partner relationships or synthetic metrics.
- Keep seed/purge operations idempotent and make production execution refuse by default.

## 3. Objective Two — meaningful provider and API integrations

Use a capability-driven adapter architecture. Every provider must expose truthful states such as available, degraded, permission_required, not_configured, provider_unavailable, revoked or rate_limited. Show the user the exact capability and permission being requested. Never show a green connected state based only on a health endpoint.

### 3.1 OpenParty — event authority

Current OpenPride capability is public discovery/detail only. RSVP, tickets, waitlists, organizer publishing and webhooks are not verified.

- Recheck the current OpenParty production branch, release, OpenAPI contracts, auth model, sandbox and owner approval.
- The U02 API validation document and feature-branch work are not proof that write endpoints are deployed or available to OpenPride.
- Obtain a versioned, scoped service/user contract for each write capability, including permissions, idempotency, webhook signatures, replay protection, retries, cancellation/refund state and authoritative read-back.
- Implement only endpoints present in the current released contract. Contract-test success, denial, duplicate, timeout, revoked permission and partial-failure cases.
- Until the contract is live, keep the integration read-only and clearly state that RSVP/ticketing must continue on the authoritative OpenParty page. Never report local success for an upstream action.

### 3.2 OpenMedia — social and creator authority

Current OpenPride capability is health only. Account linking, creator campaigns and social writes are not configured.

- Inspect the current OpenMedia production contract, auth scopes, account-linking UX, data ownership and release state.
- Treat the AgentOS integration document as a design/contract reference, not evidence that a production runtime is operational.
- Obtain a consented, scoped contract for creator identity, campaign requests, placement state and delivery evidence. Keep OpenMedia authoritative for social records, messages, creator relationships and placements.
- Provide explicit connect/revoke/reauthorize controls, clear data categories and per-user scopes.
- Do not copy social feeds, private messages, follower data or campaign state into OpenPride unless a documented contract requires a minimal reference.
- If unavailable, preserve draft/export fallback and the truthful provider_unavailable state.

### 3.3 Calendar and maps

Preserve the delivered private, revocable ICS feed and current Google Calendar/Apple Maps/Google Maps/OSM links.

- Complete real-device EventKit write/permission verification and fix any failures.
- Test the actual Web Push service-worker display path in a real supported browser; delivery/encryption alone is not proof that the user sees the notification.
- Add direct Google Calendar OAuth only if a clear user journey requires it. Use the narrowest event scope, PKCE/state, revocation and explicit consent. Do not request broad calendar read access for a simple event add.
- For persistent City Graph data, use licensed OpenStreetMap/official/partner sources. If Google Places is used for on-demand search, obey attribution and caching restrictions; do not build a persistent Google-derived place database.
- Use native MapKit on iOS where appropriate and a supported, accessible web map. Keep a list fallback and never require precise location.

### 3.4 Identity and notifications

- Complete Sign in with Apple and APNs only when the required Apple credentials and capabilities are available and authorized. Verify token validation, nonce/state, account linking, key rotation, device-token lifecycle and logout/revocation.
- Do not infer that two identities belong to one person from matching email, name, phone or social handle. Require explicit linking confirmation.
- Keep email/password and existing sessions working. Evaluate Google Sign-In only through the approved Open Group identity pattern.
- Keep lock-screen notifications generic; never expose private group, event-attendance or sensitive identity details.
- Maintain a clear disconnected/permission-revoked state and graceful fallback.

### 3.5 Social platform APIs

OpenMedia is the preferred creator/social layer. Direct integrations should be added only when they provide distinct value and are permitted by the provider.

Evaluate official APIs for Instagram/Meta, TikTok, YouTube and Bluesky. For each, record supported account types, exact scopes, app review/audit requirements, media limits, rate limits, publishing restrictions, webhook support, data retention, cost and fallback.

- Never scrape private accounts, collect passwords, use browser cookies or bypass platform restrictions.
- TikTok direct posting requires approved video.publish scope and an audited client for public visibility; unaudited clients are restricted to private posts. Until approved, provide draft/export/share only.
- Never claim that a post was published until the provider confirms it and OpenPride reads back the resulting post identifier/state.
- Require exact content/audience preview and explicit confirmation for publication or direct outreach unless the user has configured a narrow, revocable preauthorization.
- Clearly label AI-assisted content and sponsored content.

### 3.6 Payments

Do not activate payments while OP-EVO-016 remains externally blocked. Research and document the correct provider and app-store treatment; do not create a fake checkout, test a real charge or silently select a merchant account. If the dependency is still unavailable, continue product work and leave the integration visibly not_configured.

### 3.7 Open Group integrations

Inspect current operational contracts before connecting OpenCare, OpenClone, OpenHome, OpenTrail or other apps. Use authenticated APIs, scoped permissions and signed webhooks. Never access another app's database directly or automatically link accounts. OpenCare data is optional and recipient-controlled; never expose health or family context by default. OpenLove and adult products remain separate.

## 4. Objective Three — world-class landing, web and native iOS experience

### 4.1 Design system and brand

Use OpenHome as the design-quality reference, not as a replacement brand. Preserve OpenPride's current identity: neutral foundation, violet accent (#6D28D9), thin pride-spectrum accent, Plus Jakarta Sans and coherent light/dark tokens. Keep the web and SwiftUI implementations in parity. Do not copy OpenHome's real-estate-specific content or yellow brand palette.

- Build a small, consistent component system for navigation, cards, chips, status, forms, sheets, dialogs, maps and empty/loading/error/offline states.
- Use real licensed, original or consented imagery. Do not invent official logos, fake partner marks or documentary-looking AI photos.
- Use concise, human copy and common words. Remove repeated explanations, redundant controls, technical terms and dashboard clutter.
- Keep one obvious primary action per surface. Every visible control must work.
- Preserve a clean neutral canvas; use pride colors with intention rather than a generic full-screen rainbow gradient.
- Respect reduced motion, keyboard navigation, visible focus, VoiceOver, Dynamic Type, WCAG 2.2 AA and minimum 44-point native touch targets.

### 4.2 Landing page

The current landing experience is copy-led: welcome/hero, Concierge entry, event cards, product pillars/promises and organizer CTA. Improve visual storytelling and conversion without publishing fake social proof.

- Lead with a short, clear value proposition: find community, discover real local experiences and make plans with Pride Concierge.
- Use a high-quality, licensed/consented hero visual or a distinctive original brand illustration.
- Provide a clear city/region selector and guest-first path to real discovery.
- Show only genuine upcoming events, verified organizations and real local information. If no pilot city is ready, show an honest discovery state rather than a fabricated city hub.
- Make the core value immediately visible: events, communities, local organizations/resources and collaborative plans.
- Provide a simple organizer/partner entry point and explain the practical value of claiming or publishing a listing.
- Keep SEO, canonical metadata, sitemap, robots and AASA behavior correct. Do not expose private routes.
- Add the App Store badge/link and smart banner only after the app is approved by Apple.

### 4.3 Web app

- Keep the existing simple five-area navigation unless real user testing proves a better structure. Do not add tabs for every feature.
- Make Discover the fastest path to a relevant event/place/organization/resource, with search suggestions, useful filters, map/list toggle and clear provenance/freshness.
- Make City Hubs visually rich but only open verified cities. Provide event, organization, place, resource and community sections with consistent navigation.
- Simplify event and place details around imagery, date/time/timezone, location, price, accessibility, source/trust, organizer and one clear action.
- Keep the Concierge available from the shell, but make suggested tasks and results more useful than a blank chat.
- Keep Organizer Studio contextual and guided. Avoid duplicating admin dashboards.
- Keep Admin secure, role-based and focused on source coverage, partner claims, moderation, corrections, integration health and operational actions.
- Ensure signed-out users can browse public information; private actions require sign-in.
- Fix all visible responsive, clipping, contrast, overflow, focus, loading, error and empty-state defects found during the actual browser review.

### 4.4 Native iOS

- Keep the app fully native SwiftUI; do not replace it with a WebView.
- Preserve the current five-tab model, Concierge sheet, deep links, Keychain session handling and adaptive NavigationSplitView unless usability evidence supports a change.
- Complete the Add-to-Plan tap-through UI test, EventKit permission/write test, iPad landscape layout/screenshots and Universal Links on a real TestFlight/App Store build.
- Add native image/document intake and voice dictation where supported, using native pickers, share sheet and permissions.
- Use native map/calendar/notification behavior. Make offline, loading, empty, permission-denied and error states distinct.
- Verify all affected flows on supported iPhone and iPad sizes, portrait and landscape, light and dark modes, Dynamic Type and VoiceOver.
- Keep API contracts and deep links in parity with the web app.

## 5. Reliability, privacy, security and performance

- Preserve the existing SSRF guard, redirect validation, global rate limiting, ReDoS fixes, CSRF/origin checks, session protections, audit records and privacy-safe analytics.
- Strictly isolate production, development, synthetic test and demo data, credentials, databases, storage and provider accounts.
- No exact member location, live attendee map, private guest list or private group membership in public output.
- Never infer or target sensitive identity traits. Pronouns and identity fields remain optional and individually visibility-controlled.
- Keep Passport and private plans private by default. Test cross-account access, revocation, export and deletion.
- Use strict schemas, least privilege, idempotency, signed webhooks, replay protection, rate limits, bounded retries and dead-letter handling.
- Do not log credentials, session cookies, private message bodies, raw prompts or sensitive identity data.
- Add monitoring for ingestion freshness, provider health, failed workflow runs, notification delivery/display, queue lag and partner corrections.
- Establish measured performance budgets before optimizing. Target fast first interaction and search, eliminate duplicate requests/renders, and measure p95 API latency, Core Web Vitals and iOS launch/navigation time.
- Keep accessibility and localization complete for PT-PT, English and Spanish. Support automatic language detection and a persistent manual override.
- No new server, paid API, subscription or unexpected provider spend without checking existing capacity and approved budget.

## 6. Infrastructure, release and execution constraints

1. Follow the global Open Group deployment policy and current live fleet inventory. Promote the exact verified artifact through develop → main → production.
2. Resolve the current production host/release path before deployment. prod-public-eu-01 is referenced by release evidence but was not RDP-connected; app-public-eu-01 is not a verified OpenPride host. Confirm host identity, pinned key, approved relay, service names, DEPLOY_HOST and rollback path. Never bypass host-key verification.
3. Restore access to the master execution/scheduling host or identify the authorized replacement. Search transcript stores only when accessible; do not repeat failed mac128 searches without new evidence.
4. Verify the existing openpride-qa.timer and its four-hour read-only production smoke. Add the outstanding agent-driven exploratory QA schedule when master-control is available, without duplicating the deterministic timer.
5. Configure repository-level CI-only branch protections where authorized. Require relevant self-hosted checks, disallow force-push/deletion and preserve autonomous merge/deploy without mandatory human review.
6. Use mac128 as the primary iOS build machine. mac48 is overflow only, initially at most two concurrent builds with 30% memory headroom and priority for personal responsiveness.
7. Browser actions must use the existing main Chrome window and current profile. Never open side tabs or new Chrome windows.
8. Use the authorized 1Password service account for secrets. Never place credentials in GitHub, tasks, logs, screenshots or documentation.
9. Use incremental builds and focused tests only. Never run full-suite builds or full test suites during deployment. Reuse verified artifacts and caches when inputs match.
10. Before any production UI deployment, open the actual staging build and click through affected flows on desktop and mobile. Fix all issues found, repeat the same checks on staging, then deploy and independently verify production.
11. Preserve backups, rollback releases, active worktrees, leases and production data. No destructive migrations or infrastructure changes without an explicit, verified recovery plan.

## 7. Prioritized work plan

### P0 — Resolve access and release gates without blocking independent work

- Resume the two existing pending tasks and reconcile their latest handoffs with the Shared Drive to_do files.
- Resolve the production deployment host/relay/host-key mismatch. Keep production unchanged until the correct host is verified.
- Restore master/master-control access or document the authorized replacement; finish the transcript review when available.
- Complete the iOS App Store Connect app record, upload, privacy/age/review metadata and App Review submission through the authorized owner workflow. The App ID, profile and signed IPA already exist; do not recreate them. If an owner-only action remains impossible, document exact evidence and next action.
- Verify branch protection and CI status without introducing a human-approval bottleneck.

### P1 — Core product and supply-side launch

- Deliver City Launch Studio and the verified partner/source onboarding pipeline.
- Select and launch one genuine pilot city only after the readiness gate is met.
- Improve guest-first onboarding, city selection, explicit preference capture and the first useful discovery action.
- Improve event/organization/place discovery and the path into saves, Group Plans and participation.
- Complete multimodal Concierge event intake and ensure existing workflows have robust progress, receipts, cancellation and read-back verification.
- Improve organizer/partner onboarding and community participation without duplicating OpenMedia.
- Verify moderation, privacy and correction paths before increasing public community activity.

### P1/P2 — Integrations, ordered by verified value and readiness

- OpenParty writes only after a released scoped contract and sandbox are available.
- OpenMedia account linking/campaigns only after a consented production contract exists.
- Complete Web Push display and iOS EventKit device verification.
- Add Apple sign-in/APNs only when credentials and capabilities are available.
- Add social publishing only through approved official APIs; otherwise deliver draft/export.
- Keep payments disabled until provider/legal/App Store readiness is confirmed.

### P1 — UX modernization and iOS release

- Modernize landing, discovery, city, event/place, Concierge and Organizer Studio surfaces using the existing design system.
- Complete responsive desktop/mobile web and native iPhone/iPad parity.
- Verify iOS Add-to-Plan, EventKit, landscape and Universal Links.
- Add the App Store link only after Apple approval.

### Final verification and documentation

- Run targeted API, web, integration, privacy, security, accessibility and iOS tests for affected changes.
- Verify production revision, health, database migrations, public routes, logs, provider capability states and real user journeys.
- Update the feature index, product docs, engineering docs, runbooks and all three QA records files.
- Keep original issue IDs, discovery timestamps and history. Create new IDs only after checking all related repos and Shared Drive items for duplicates.

## 8. Acceptance criteria

This task can be marked COMPLETED only when all applicable criteria below are satisfied:

1. Existing pending baseline/follow-on work has been reconciled and no delivered capability was unnecessarily rebuilt.
2. A real pilot city is launched with genuine, verified inventory and an accountable partner/moderator, or the exact external dependency remains documented as PENDING without fabricated content.
3. The City Launch Studio can onboard, verify, import, correct and monitor real partners and source-backed records.
4. A guest can reach a useful local discovery result quickly; onboarding is optional, concise and does not require sensitive identity disclosure.
5. Concierge supports useful multimodal intake where supported, produces structured evidence-backed drafts, and verifies every consequential action through authoritative read-back.
6. Existing six workflows continue to pass confirmation, idempotency, resume/cancel and receipt tests.
7. OpenParty/OpenMedia and every other provider show truthful capabilities. No unsupported write, publication, booking, payment or account-linking action is simulated.
8. Landing, web app and native iOS are visually coherent, simple, responsive, accessible, localized and production-ready. All visible controls work.
9. iOS App Store submission is verified as received by Apple App Review. WAITING_FOR_REVIEW satisfies the submission gate under the global policy; an App Store link on the landing page still waits for approval.
10. Privacy, security, UGC moderation, source licensing, location safety, consent, export and deletion tests pass for affected surfaces.
11. Production contains no demo content or fake metrics. Synthetic accounts and content remain isolated to development/test.
12. Targeted tests pass; staging and production browser/device checks are independently recorded; the exact deployed SHA is verified.
13. Shared Drive to_do files and GitHub task status match the real implementation. No unresolved or unverified issue is marked complete.

If an external dependency remains impossible after using available authorized access, complete all independent work and return the task to pending with a precise handoff. Do not let one provider block unrelated product, UI or QA work.

## 9. Required task lifecycle

Before execution, move this file from prompts/tasks/pending/ to prompts/tasks/active/ and commit/push the status change. The active/ directory did not exist at the time this specification was created; create it if needed.

Every execution pass must end in exactly one state:

### COMPLETED

Only after all requirements are implemented, released where applicable and independently verified:
- Add a dated Completion Summary with delivered changes, architecture/integrations, bugs fixed, targeted tests, deployment and verification evidence, commits/PRs, and anything not delivered.
- Update the three QA records files. Move only successfully implemented, released and verified items to Completed. Preserve original IDs, discovery timestamps, completion dates and evidence.
- Update feature index, product/engineering docs and operational runbooks.
- Commit/push changes, move the task from active/ to completed/, and verify the final GitHub location and status.

### PENDING

If incomplete or blocked:
- Add a dated Execution Handoff — Pending.
- Record every blocker/cause, evidence, investigation, attempted fix/result, error/log, missing access/credential/dependency/decision, failed/skipped test and deployment/verification gap.
- Distinguish complete, partial and outstanding work. Give exact next steps and relevant repository, branch, file, commit, PR, service and endpoint links.
- Update the Shared Drive to_do files without clearing unresolved or unverified items.
- Preserve original IDs and dated history; never include secrets.
- Commit/push the handoff, move the task from active/ back to pending/, and verify GitHub.

Never mark incomplete work complete, never clear unresolved to_do items, and never leave unfinished work in active/. On resumption, read the latest handoff and current to_do files before acting. Do not repeat a failed approach without new evidence.

## 10. Reference URLs

### Open Group instructions
- https://github.com/open-group-ai/prompts/blob/main/AGENTS.md
- https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md
- https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md

### OpenPride repositories and current evidence
- https://github.com/open-group-ai/openpride
- https://github.com/open-group-ai/openpride-ios
- https://github.com/open-group-ai/index-openpride
- https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md
- https://github.com/open-group-ai/docs-openpride
- https://github.com/open-group-ai/docs-dev-openpride
- https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-first-production-release.md
- https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-second-release-connectors-analytics.md
- https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md
- https://github.com/open-group-ai/openpride/blob/develop/README.md

### OpenPride Shared Drive backlog
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

### OpenHome design reference
- https://github.com/open-group-ai/openhome
- https://github.com/open-group-ai/openhome-ios
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/tokens.js
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/ui.jsx
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/styles.css
- https://github.com/open-group-ai/openhome-ios/blob/develop/ios/ARCHITECTURE.md
- https://github.com/open-group-ai/openhome-ios/blob/develop/ios/App/Sources/Design/Theme.swift

### OpenParty and OpenMedia contracts
- https://github.com/open-group-ai/openparty
- https://github.com/open-group-ai/openparty/blob/develop/docs/PRODUCT-BRIEF.md
- https://github.com/open-group-ai/openparty/blob/develop/docs/ctx/U02-OPENAPI.md
- https://github.com/open-group-ai/openmedia
- https://github.com/open-group-ai/openmedia/blob/develop/docs/operations/agentos-integration.md
- https://github.com/open-group-ai/docs-dev-openmedia
- https://github.com/open-group-ai/docs-dev-openmedia/spec/openmedia-spec-addendum-news.md

### Other Open Group services and infrastructure
- https://github.com/open-group-ai/openclone
- https://github.com/open-group-ai/opencare
- https://github.com/open-group-ai/openfans-ios
- https://github.com/open-group-ai/openlove
- https://github.com/open-group-ai/opentrail
- https://github.com/open-group-ai/grow-ops
- https://github.com/open-group-ai/grow-ops/blob/develop/runbooks/apps-json.md
- https://github.com/open-group-ai/nsvx-ai
- https://github.com/open-group-ai/nsvx-bot
- https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/inventory.json
- https://github.com/open-group-ai/nsvx-bot/blob/develop/docs/fleet/HOSTS.md

### Competitor and market benchmarks
- https://outsavvy.com
- https://www.lex.lgbt
- https://everywhereisqueer.com
- https://www.meetup.com
- https://www.eventbrite.com
- https://partiful.com
- https://lu.ma
- https://feverup.com
- https://www.residentadvisor.net

### Official platform and integration documentation
- https://developers.facebook.com/docs/instagram-platform/
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/
- https://developers.tiktok.com/doc/content-posting-api-get-started/
- https://developers.google.com/youtube/v3
- https://docs.bsky.app/
- https://developers.google.com/workspace/calendar/api/guides/overview
- https://developers.google.com/maps/documentation/places/web-service/policies
- https://developers.google.com/maps/documentation/places/web-service/place-id
- https://www.openstreetmap.org/copyright
- https://maplibre.org/maplibre-gl-js/docs/
- https://developer.apple.com/documentation/mapkit
- https://developer.apple.com/documentation/eventkit
- https://developer.apple.com/documentation/signinwithapple
- https://developer.apple.com/documentation/usernotifications
- https://developer.apple.com/app-store/review/guidelines/
- https://docs.stripe.com/connect
- https://docs.stripe.com/billing/subscriptions/overview

### Privacy, accessibility and security
- https://eur-lex.europa.eu/eli/reg/2016/679/oj
- https://www.w3.org/TR/WCAG22/
- https://owasp.org/www-project-application-security-verification-standard/
- https://mas.owasp.org/MASVS/
- https://datatracker.ietf.org/doc/html/rfc9700
- https://datatracker.ietf.org/doc/html/rfc7636

End of specification.

---

## Execution Handoff — Pending (2026-12-06, first pass)

Runner: Claude Code on the ubuntu runner that holds the `ogp` / `prod-public-eu-01` SSH aliases (both are host `open-group-public`, 51.77.85.58, with a pinned host key). Status: **PENDING**. Most of the spec is still open, and several P0 items are blocked outside this runner.

### Complete (released and independently verified)
- **City Launch Studio, part of §2.1.** Tracked as OP-EVO-008 (launch studio) on the Web App to_do.
  - Migration `apps/api/migrations/0005_city_launch.sql` (additive only).
  - Gate logic in `apps/api/src/lib/cityReadiness.ts`; routes in `apps/api/src/routes/admin-graph.ts`; claims in `apps/api/src/routes/admin.ts`.
  - UI in `apps/web/src/pages/admin/launchPanel.tsx`; schemas in `packages/shared/src/index.ts`; strings in PT-PT, EN and ES.
  - The readiness gate uses the spec's thresholds and counts non-demo records only.
  - Moving a city to pilot or live returns 409 until the gate is met; demo cities can never launch.
  - Source registry: licence → human terms review → kill switch, which needs a reason.
  - City stewards: real people only, revocable.
  - Org claims: only a human can decide; approved claims can be revoked.
  - Commits `f7fb909` and `8767f27`. PR open-group-ai/openpride#3 merged; main `07d9913` deployed to production.
  - Evidence: [releases/2026-12-06-third-release-city-launch-studio.md](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-06-third-release-city-launch-studio.md).
    - Targeted tests: citylaunch 7/7, plus citygraph, unit and workflows.
    - Dev: 16/16 HTTP checks and browser review at 1440 and 390 px.
    - Production: smoke 0 failures, migration 0005 applied, new endpoints return 401 anonymous, 0 hubs open, 0 console errors.
  - Bug found and fixed during the dev review: a PATCH that only switched a source off wiped its licence. A regression test now covers it.
- **CI-only branch protection (§1.1, §6.5); recorded as OP-OPS-001.**
  - openpride `main`/`develop` require the `affected` check.
  - openpride and openpride-ios block force-push and deletion.
  - No human review is required, and admin bypass keeps autonomous pushes working (confirmed on push).
  - openpride-ios has no CI workflow, so no check is required there.
- **Production release path (§1.5, §6.2) resolved for this runner.**
  - `deploy/deploy.sh prod` ran from `main` through `ogp`.
  - Host key verified via known_hosts under BatchMode.
  - QA timer `openpride-qa.timer` is active on the host.

### Partial
- **§2.1.** Not built yet:
  - source import pipeline: preview, field mapping, dedup, rollback, plus scheduled refresh and health updates for `graph_sources`;
  - duplicate merge across sources;
  - partner self-service onboarding beyond the existing claim flow (invitation, team roles);
  - stale-data auto-hide.
  The admin UI was verified signed-in on dev only. No production admin session was used and no production account was created.

### Outstanding: not started this pass
- §2.2: guest-first onboarding refinements and follow/subscribe controls.
  - The `users.interests`, `users.city` and `users.onboarding` columns already exist.
  - Reminders and the weekly digest need opt-in scheduling.
- §2.3: multimodal Concierge intake (image, PDF, voice), with EXIF stripping. Must use the shared Open Group inference gateway.
- §2.4: recurring events, volunteer shifts with limits, partner freshness view.
- §2.5: moderation gap audit.
- §4: landing, web and iOS modernization.
- §5: performance budgets.

### Blocked outside this runner (unchanged unless stated)
- **OP-IOS-001: App Store record, upload and submission.**
  - Needs Boss on master-control.
  - `master-execute` now answers SSH but denies this runner's key (`Permission denied (publickey)`); `master-control` did not respond.
  - App ID, profile and IPA 202612050002 are unchanged on mac128. Don't recreate them.
- **OP-EVO-005 (transcript review) and OP-EVO-019 (exploratory QA):** need master access as above.
- **OP-EVO-008 / OP-LP-001 (pilot city):** need real partner inventory and an accountable real person to pass the gate. Nothing may be fabricated.
- **OP-EVO-013 / OP-EVO-006 (OpenParty writes) and OpenMedia linking:** no released scoped contracts.
- **OP-EVO-015 (Apple push and Sign in with Apple):** no Apple keys.
- **OP-EVO-016 (payments):** no approved provider.

### Next steps
1. Build the §2.1 import pipeline on `graph_sources`. ICS and CSV are the first targets: preview, field mapping, dedup, rollback; then update `last_success_at` and `health`.
2. Build the §2.2 guest-first onboarding and follow controls.
3. Build §2.3 multimodal intake through the shared inference gateway.
4. When a real partner appears: register its sources, review terms, appoint a steward, check readiness, then open the pilot city.
5. Get this runner's key authorized on master-execute, or run Boss there, for OP-IOS-001, OP-EVO-005 and OP-EVO-019.

QA records: all three QA report files were updated 2026-12-06 (read back). No open item was cleared.

## Execution Handoff — Pending (2026-12-06, second pass)

Runner: same as the first pass. Status: **PENDING**. All independent P0/P1 work from the first-pass next steps is released. What remains is blocked outside this runner or is listed under Partial.

### Complete (released and independently verified)
Release: PR open-group-ai/openpride#4, merged; main `f898640` deployed to production with migrations 0006–0008 (develop `c1f550b`). Evidence: [releases/2026-12-06-fourth-release-activation-intake-partner.md](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-06-fourth-release-activation-intake-partner.md).
- **§2.1 import pipeline** (migration 0006).
  - ICS, CSV and JSON from registered sources.
  - Preview shows create, update, reschedule, cancel, unchanged or past.
  - Publish requires reviewed terms. Each batch is recorded and can be rolled back with a reason.
  - Times are converted with the city's time zone, DST-safe. A failed fetch marks the source as failing.
  - Tests: imports 6/6.
- **§2.2 activation** (migration 0007).
  - Optional, skippable welcome step that asks for no sensitive identity data.
  - City and topic follows, and a "For you" section that explains each pick using explicit choices only.
  - Opt-in reminders, and digests that respect quiet hours.
  - Unsubscribe needs a click (a POST), so mail scanners can't trigger it.
  - Browser language detection.
  - Tests: activation 7/7.
- **§2.3 multimodal intake** (`apps/api/src/lib/intake.ts`, `/organize/extract`, `ExtractPanel` in EventEditor).
  - Input: poster image or PDF, or dictation via Web Speech where supported.
  - Files are checked by their bytes. EXIF/GPS, XMP, IPTC and text chunks are stripped in pure JS, and nothing is stored.
  - Requests go through the shared inference gateway (`{mime, data_base64}`).
  - Each filled field shows its evidence quote. Uncertain or missing fields are flagged.
  - Poster times stay as written, in the city's time zone.
  - Tests: intake 4/4, extract-tz 1/1.
- **§2.4 partner features** (migration 0008).
  - Partner overview: next steps, aggregate outcomes (bots, team and prefetches excluded), corrections, calendar, owner/admin team history.
  - Recurring drafts that keep local time across DST and are idempotent.
  - Volunteer roster; announcements and cancellations now reach volunteers.
  - Trust badge on event pages.
  - Tests: partner 2/2.
- **§2.5, partial: retention gap closed.** Concierge conversation text and step inputs are cleared after 180 days idle; receipts and audit records are kept. The privacy page is updated in PT, EN and ES.
- **§5 performance budgets.** See [operations/performance-budgets.md](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/operations/performance-budgets.md).
  - CLS fix: mobile CLS dropped from 0.22–0.23 to ≤ 0.017.
  - Production, mobile 390 with 4× CPU throttle and cold cache: LCP 1.59–2.00 s, CLS ≤ 0.005, ≤ 278 KB, no duplicate API calls, API p95 102–117 ms from another region.
- **Verification.**
  - Targeted suites green: workflows, connectors, rsvp and citygraph 18; activation 7; imports 6; citylaunch 7; unit 6. Typecheck is clean and i18n at parity.
  - Dev browser at 1440 and 390 for every flow. Synthetic QA accounts and data were deleted afterwards (0 left).
  - Production:
    - the 8 new endpoints return 401 anonymous;
    - worker jobs ran cleanly;
    - 0 demo events and 0 `@example.org` users;
    - guest browser checks at 1440 (es-ES) and 390 (pt-PT) pass with 0 console errors.
  - Signed-in flows were checked on dev only (no production synthetic accounts).
- **Docs and status.** `index-openpride/FEATURES.md` (`07e2735`), docs-dev (`ab7b569`), and all three Drive to_do files (read back) are updated.

### Partial
- **§2.1**
  - Duplicate merge across sources.
  - Partner self-service invitations and team roles beyond claims.
  - Stale-data auto-hide.
  - Scheduled automatic refresh. Imports run on demand today.
- **§2.4:** volunteer shift limits (only the roster and notifications exist).
- **§2.5:** a full moderation gap audit (UGC reporting, appeal and escalation, review SLAs) has not been done. Only the retention gap was closed.
- **§2.3 and §2.2 on iOS:** not built. Tracked as OP-IOS-009 on the iOS to_do.
- **§4:** no landing, web or iOS redesign beyond the fixes above. A second coherence and accessibility pass is still open.

### Blocked outside this runner (unchanged)
- **OP-IOS-001 App Store submission:** needs Boss or master access. App ID, profile and IPA 202612050002 already exist on mac128; don't recreate them.
- **iOS launch and navigation metrics (§5):** need mac128 device runs. **OP-EVO-005 / OP-EVO-019:** need master access.
- **Pilot city (acceptance criterion 2, OP-LP-001):** needs real verified inventory and an accountable partner. Nothing may be fabricated.
- **OpenParty and OpenMedia writes:** no scoped contracts. **Apple push and Sign in with Apple:** no Apple keys. **Payments:** no approved provider.

### Acceptance status
- **Met:** 1, 6, 7, 11, 12.
- **Met for web and API:** 3, 4, 5. The pilot partner is still needed to exercise 3 with real records, and iOS parity is still open.
- **Met for what was done:** 10. The moderation audit is open.
- **Met:** 13.
- **Not met:** 2 (external), 8 (iOS), 9 (external).

### Next steps
1. Moderation gap audit (§2.5).
2. Volunteer shift limits (§2.4).
3. Cross-source dedup and stale auto-hide (§2.1).
4. iOS parity, OP-IOS-009, on mac128.
5. When a real partner appears: register its sources, run an import, appoint a steward, then open the pilot city.

## Execution Handoff — Pending (2026-12-06, third pass)

Runner: same as the earlier passes. Status: **PENDING**. Every unblocked next step from the second pass has been released. Only externally blocked items remain, plus the partial items listed below.

### Complete (released and independently verified)
Releases: PRs open-group-ai/openpride#5 (main `537c941`, migration 0009), #6 (`523f535`, 0010), #7 (`9e3abfc`, 0011), #8 (`2d09848`) and #9 (`c3f7768`, 0012). Evidence: [releases/2026-12-06-fifth-release-moderation-shifts-merge.md](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-06-fifth-release-moderation-shifts-merge.md), including its follow-up sections.
- **§2.5 moderation gap audit.**
  - Fixes:
    - report target checks and duplicate-report dedup;
    - owner-checked appeals, one per decision;
    - reversible hide that restores the prior state, including groups and organizations;
    - blocks enforced on event discussion, group invites and volunteer signup;
    - per-kind unblock that keeps mute.
  - **Review deadlines:**
    - priority SLA of 4h, 24h or 72h;
    - overdue reports first, with badges;
    - an overview counter;
    - the 30-minute `moderation_sla` job notifies human moderators once per report.
  - Tests: moderation-shifts.db 5/5.
- **§2.4 volunteer shifts:** no overlaps, a per-event cap, a slot stepper, shift-change notices, and messaging volunteers.
- **§2.4 / §2.1 team invitations:** accept or decline, no account enumeration, the admin role is owner-only, revoke, and everything is audited. Test: org-invites.db 1/1.
- **§2.1 cross-source merge:** provenance ("Also listed by"), and stale records unlisted after 28 days by the hourly `stale_sweep`, which never deletes.
- **§2.1 scheduled refresh:** daily, weekly or monthly per source, via the hourly `source_refresh` job. It confirms unchanged records, and changes wait for human review in the import preview. Nothing auto-publishes. Test: imports.db 7/7.
- **§4 accessibility:** axe WCAG 2.1 AA on 25 public and signed-in pages at 1440 and 390, in light and dark. Scrollable regions are fixed. Dev 100/100 runs clean; prod public pages 40/40 clean. Mobile layout fixes: wrapping in the event role editor and the invitation list.
- **iOS parity, OP-IOS-010** (`openpride-ios` develop `f0bd3e9` + `1daab4d`).
  - Event detail: stale notice, "Also listed by", shift cap and overlap note, volunteer sign up and leave with error messages.
  - My Life: team invitations and the four new notification texts.
  - A Blocked and muted screen with per-kind unblock.
  - XCTest 53/53 on mac128.
- **Verification.**
  - Every release has targeted DB tests and both typechecks green.
  - Every UI change had a dev browser review at 1440 and 390 with labelled synthetic accounts, deleted afterwards (0 left).
  - Production:
    - the new endpoints return 401 anonymous;
    - guest checks pass (14/14);
    - worker jobs `source_refresh`, `stale_sweep` and `moderation_sla` report `job_ok`;
    - 0 QA or AI accounts, 0 demo events and 0 invites.
- **Docs and status:** `index-openpride/FEATURES.md` (`4e8ef67`), docs-dev (`347ed11`), and all three Drive to_do files are updated and read back.

### Partial
- **iOS:**
  - OP-IOS-010 has not been tapped through against the live API in the simulator.
  - OP-IOS-009 (follows, "For you", poster intake) is not built.
  - A VoiceOver audit is still to do.
  - Organizer and admin surfaces stay web-only by design.
- **§4:** no full visual redesign of the landing or web app beyond the accessibility and mobile fixes.

### Blocked outside this runner (unchanged)
- **OP-IOS-001 App Store submission** (acceptance criterion 9): needs Boss or master access. App ID, profile and IPA 202612050002 already exist on mac128; don't recreate them.
- **Pilot city** (acceptance criterion 2, OP-LP-001): needs real verified inventory and an accountable partner. Nothing may be fabricated.
- **OpenParty and OpenMedia writes:** no scoped contracts.
- **Apple push and Sign in with Apple:** no Apple keys.
- **Payments:** no approved provider.
- **OP-EVO-005 / OP-EVO-019 and iOS launch metrics:** need master access or device runs.

### Acceptance status
- **Met:** 1, 3 (web and API; still needs a real partner to exercise), 4, 5 (web), 6, 7, 10, 11, 12, 13.
- **Partial:** 8. Web and landing are met. iOS parity is improved, but OP-IOS-009 and a distributed build are still open.
- **Not met, external:** 2 and 9.

### Next steps
1. OP-IOS-009 on mac128: follows, "For you" and poster intake. Tap through OP-IOS-010 against dev with a synthetic account.
2. iOS VoiceOver audit.
3. When Boss is available: submit OP-IOS-001 and confirm WAITING_FOR_REVIEW.
4. When a real partner appears: register its sources, enable the scheduled refresh, appoint a steward, and open the pilot city.

## Execution Handoff — Pending (2026-12-06, fourth pass)

Runner: same as the earlier passes. Status: **PENDING**. Every unblocked next step from the third pass is done. What remains is blocked outside this runner, plus the partial items below.

### Complete (independently verified)
- **iOS OP-IOS-009 activation and poster intake** (`openpride-ios` develop `447c256`).
  - Optional welcome sheet: skippable, no sensitive identity data.
  - City and category follows, with a "What I follow" screen.
  - "For you" on Home, with the reason for each pick.
  - Poster photo or PDF intake:
    - images are re-encoded on the device, which strips EXIF and GPS;
    - draft fields show evidence quotes and are marked to check;
    - the organizer copies the draft and continues on the web;
    - nothing is created or published from iOS.
- **iOS accessibility audit and launch metric** (`70b153e`).
  - New XCUITest target: `performAccessibilityAudit()` on 9 signed-out screens, at default size and Accessibility XL, plus a Dynamic Type scaling test.
  - Fixes: hit targets, contrast, decorative icons, and clipping at large text sizes. Only narrow filters remain, each with a comment.
  - Cold launch averages 1.80 s on the simulator.
  - The xcresult shows 82/82 passed and 0 skipped (62 unit, 20 UI). I re-checked the result bundle on mac128.
- **API contract check:** the API shapes these iOS screens depend on were verified on dev with a synthetic account, deleted afterwards. All checks passed.
- **QA hygiene:**
  - `deploy/qa/journey-dev.mjs` deletes its synthetic accounts in `finally` (`d1f3be2`, installed in `/srv/openpride/qa`). Dev run: 30/30, 0 accounts left.
  - 12 stale synthetic accounts from 2026-12-05 were removed from dev. Production has 0.
- **Docs and status:** FEATURES (`855985c`), docs-dev (`5f8d7ba`), and the iOS and web Drive to_do files (read back) are updated, including the new item OP-IOS-011.

### Blocker re-check (2026-12-06)
- **App Store (criterion 9):** the ASC API has no app record for `run.openpride.app`. `POST /v1/apps` returns 403 "The resource 'apps' does not allow 'CREATE'", so an account holder must create the record in the App Store Connect web UI. App ID, profile and IPA 202612050002 already exist on mac128.
  - `master-execute` still rejects this runner's key.
  - `master-control` now answers SSH, but it is an inference host, not an App Store Connect session.
- **Pilot city (criterion 2):** still needs a real partner with verified inventory. Nothing may be fabricated.
- **Unchanged:** OpenParty and OpenMedia write contracts, Apple keys (push, Sign in with Apple), payments, OP-EVO-005/019.

### Partial
- **iOS (OP-IOS-011):** still to audit:
  - signed-in screens in UI automation, which needs a test-account sign-in flow, never a DEBUG backdoor;
  - dark mode;
  - manual VoiceOver focus order;
  - a launch measurement on a real device.
- **Web-only by design on iOS:** reminder and digest settings, and the partner overview.
- **§4:** no full landing or web visual redesign beyond the accessibility and mobile fixes.

### Acceptance status
- **Met:** 1, 3 (still needs a real partner to exercise it), 4, 5, 6, 7, 10, 11, 12, 13.
- **Partial:** 8. Web and landing are met. iOS member parity and the automated accessibility audit are done, but OP-IOS-011 is open and no build has been distributed.
- **Not met, external:** 2 and 9.

### Next steps
1. An account holder creates the App Store Connect app record for `run.openpride.app`. Then: upload the latest build from develop `70b153e`, submit it, and confirm WAITING_FOR_REVIEW.
2. OP-IOS-011: signed-in UI audit via a real dev test-account sign-in, dark mode, VoiceOver order, device launch metric.
3. When a real partner appears: register its sources, enable the scheduled refresh, appoint a steward, and open the pilot city.

## Execution Progress — fifth pass (2026-12-06, task kept ACTIVE)

### Done and independently verified
- **OP-IOS-011, signed-in and dark-mode accessibility audit** (`openpride-ios` develop `b1bcc88`).
  - The UI test signs up a labelled synthetic account through the app on dev, audits:
    - Welcome;
    - My Life;
    - What I follow;
    - Blocked and muted;
    - Poster intake;
    - notifications;
    - profile and privacy;
    - Community;
    - Concierge.
    It does this in light and dark, at default size and AX XL, with VoiceOver reading-order checks. It then deletes the account through the app's own flow.
  - App fixes: contrast, clipping, labels, hit targets, reading order, pickers.
  - Final full run: 82/83. My independent rerun of the signed-in journey passed (0 unexpected failures).
  - All 10 synthetic accounts were deleted; dev has 0 `qa-ios-ui-%` accounts, checked on the server.
- **Docs and status:** FEATURES (`280f740`), docs-dev (`ff8f5fb`), and the Drive iOS to_do (read back).

### Remaining
- **Report sheet:** the reasons are now labelled rows instead of a picker with a hidden label (`54bcddd`). Build and unit tests pass 62/62. It is not yet in the UI audit.
- **OP-IOS-011, not yet resolved:**
  - an intermittent Profile "potentially inaccessible text" finding (1 of 7 signed-in runs);
  - an unlocated Welcome "text clipped" finding, an expected failure that matches only that finding;
  - Team invitations with data;
  - a manual VoiceOver pass and a launch measurement on a real device.
- **External, re-checked during the fourth pass:**
  - **Criterion 9:** the App Store Connect app record must be created by an account holder. The API refuses `POST /v1/apps`.
  - **Criterion 2:** a real pilot partner is needed.
  - OpenParty and OpenMedia contracts, Apple keys, payments, and OP-EVO-005/019.

### Acceptance status
- **Unchanged from the fourth pass:** met 1, 3–7 and 10–13.
- **Partial:** 8 (open OP-IOS-011 items, no distributed build).
- **Not met, external:** 2 and 9.

### Blocker evidence, re-checked 2026-12-06 (fifth pass)
- **Criterion 9 / OP-IOS-001:**
  - The ASC API still has no app record for `run.openpride.app`, and `POST /v1/apps` returns 403 "does not allow CREATE".
  - `master-control` now answers SSH (host `inference-open-group`), but it has no Boss process, no App Store Connect tooling and no ASC web session. "Boss" appears there only in backup file names.
  - `master-execute` still denies this runner's key.
  - The spec requires the "authorized owner workflow", so this runner did not act through anyone's personal Apple session.
  - **Next action:** the account holder, or Boss, creates the app record in App Store Connect. Then this runner can upload the build from develop and submit it through the ASC API.
- **Device launch metric / OP-IOS-006:** `xctrace list devices` on mac128 shows no physical iPhone, so no real device is available.
- **Manual VoiceOver pass:** needs a person with a device. The automated audit and reading-order checks cover what can be automated.
- **Criterion 2:** a real partner is still needed. No real partner sources have been registered, and nothing may be fabricated.

### Fifth pass, continued: OP-IOS-011 follow-ups (verified)
- **`cade86c`, notifications bug (OP-IOS-012, P1):** iOS Notifications failed for every member who had a notification. The API sends a numeric `id` (int8 parsed as a number in `apps/api/src/db.ts`), and the app decoded it as a String. It is fixed, with a unit test.
  - The signed IPA 202612050002 predates this fix. **OP-IOS-001 must submit a new build from develop `cade86c` or later, not the old IPA.**
- **Invitation with real data:** a synthetic inviter, created from the test process, invites the app user. The `org.invited` notification is audited.
  - The Team invitations section needs a verified email, which an `.invalid` test address can't get without a backdoor. That one section is not audited with data.
- **Report sheet:** labelled rows (`54bcddd`).
- **Profile:** the audit waits for a stable layout and attaches diagnostics; the finding did not recur in 12 audits.
- **Welcome:** "Text clipped" is still unlocated and stays a narrow expected failure.
- **xcresult:** 84 tests, 83 passed, 0 failed, 1 expected failure. I re-checked it on mac128.
- **Dev cleanup:** 4 labelled QA orgs were removed server-side, because the API has no org deletion. Dev has 0 QA users and 0 QA orgs; production has 0.
- **Docs:** docs-dev (`0f67fd4`) and the Drive iOS to_do (read back; adds OP-IOS-012).
- **Criterion 9, browser route (2026-12-06):** a Chrome browser with the Claude extension is connected. Opening `appstoreconnect.apple.com` in it was **denied by this runner's permission classifier ("Unauthorized Access")**. Per policy I did not attempt a workaround, so creating the app record needs the account holder, or Boss with authorized access.

### Fifth pass, continued: OP-IOS-011 findings resolved (verified)
- **`0498e19`:**
  - The Welcome "Text clipped" finding is fixed: the City row no longer repeats its header, and the privacy note wraps. Welcome is audited strictly again.
  - Findings with no element (text under the translucent tab bar, as on Profile) are confirmed by a second audit.
- **xcresult:** 84/84 passed, 0 failed, 0 skipped, **0 expected failures**.
- **Dev:** 0 QA users and 0 QA orgs.
- **Docs:** docs-dev, FEATURES and the Drive iOS to_do are updated (OP-IOS-011 is now implemented, awaiting release).
- **Remaining iOS items that can't be automated here:**
  - the Team invitations section with data, which needs a verified email;
  - a manual VoiceOver pass and a launch measurement on a real device (no physical iPhone attached).

## Execution Handoff — Pending (2026-12-06)

- **OP-IOS-001 / criterion 9:** The previous App Store Connect record-creation blocker is resolved. Fortune Comet's [OpenPride record](https://appstoreconnect.apple.com/apps/6843588720/distribution/ios/version/inflight) has Apple ID `6843588720` and bundle ID `run.openpride.app`. Apple reports build `202612060001` from `cade86c` as `VALID`, with an icon asset and attached to iOS 1.0.0. App Review contact details were saved and verified. The version remains `PREPARE_FOR_SUBMISSION`; keep OP-IOS-001 open until Apple reports receipt.
- **Submission prerequisites:** Publish and verify an OpenPride support page with a working contact channel, then set the App Store support URL. The current production `/support` returns the SPA shell and has no client route. Verify the third-party content-rights declaration against actual sources before saving it. Provide dedicated, least-privileged App Review access to signed-in features and verify login through the release build. Production enables password login, but production test accounts and demo content are excluded by this task. Keep reviewer credentials in the authorized vault and App Store Connect.
- **Criterion 2 / OP-LP-001:** Keep the pilot city pending until an accountable local partner brings verifiable inventory and a human admin completes the launch gate.
- **OP-IOS-006 and OP-IOS-011:** mac128 device enumeration found the Mac and simulators, with no physical iPhone. Real-device launch timing and a hands-on VoiceOver pass remain open. The prior simulator and signed-in audit evidence above still applies.
- **Production verification:** `https://openpride.run/readyz` reported production revision `c3f7768ec68c`, healthy database and migrations through `0012_moderation_sla.sql`. This handoff changes task documentation only.

### Criterion 9 verified (2026-12-06, ASC API, read-only)
- App `6843588720` (`run.openpride.app`): version 1.0.0 is `WAITING_FOR_REVIEW`. The review submission was sent at `2026-12-06T08:08:20Z` and is `WAITING_FOR_REVIEW`.
- Attached build: `202612060001`, `VALID`, uploaded 2026-12-05T23:28 PST, from `cade86c`, which includes the OP-IOS-012 Notifications fix.
- en-US support URL: `https://openpride.run/support`. Production `/readyz` reports revision `7eb23a5`, and the page lists `support@openpride.run`.
- **Next iOS release (1.0.1):** ship the OP-IOS-011 accessibility fixes from `0498e19` once Apple decides. Keep OP-IOS-001 open until Apple approves or rejects.
- **Still open:**
  - Criterion 2: needs a real local partner and an accountable steward. No fabricated inventory.
  - Real-device launch timing and a manual VoiceOver pass: no physical iPhone is attached to mac128.

