# OP-2026-12-05-01 — OpenPride: AI-Native LGBTQ+ Community & Lifestyle Platform

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T14:44:13Z
DONE: Released affected-only promotion, member-only registration, sign-in confirmation and consented email link signup. Verified isolated tests, archive integrity, backups, services and revision. Rechecked production, Apple, vault metadata and integration sources.
NEXT: Resume each integration on scoped OpenParty write and OpenMedia account grants, login provider registrations, approved sandbox billing and support terms, or a routed development host. Enable pilots after verified inventory and stewards arrive.
BLOCKER: Both cities still have zero qualifying upcoming events. Provider prerequisites remain unavailable. Apple rejected build 202612060001 and requires physical evidence. Neither Mac had an available device. Coordinate resubmission with the active owner.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/pending/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md https://github.com/open-group-ai/openpride/pull/301 https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-registration.md https://github.com/open-group-ai/openpride/pull/307

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.


## Handoff route update (2026-12-06)

The former Boss and Grok Bot handoff routes are retired. Treat earlier references to their channels, tools, records, acknowledgments, or approval queues as historical. They do not block execution or completion. Standing delegation resolves approval-only dependencies on the retired route. Make delegated decisions, record the rationale, and continue independent implementation and verification.

For each substantive requirement, verify the actual provider or maintainer condition directly. Use authorized access and supported alternatives for QA accounts, devices, and console actions. Track verified submission separately from any required provider approval or publication. Keep explicit stops, independently enforced prerequisites, and unverified acceptance criteria in effect. Record each remaining requirement and its observable resume condition in this task. Payment testing is sandbox-only.

# OP-2026-12-05-01 — OpenPride: AI-Native LGBTQ+ Community & Lifestyle Platform

Status: PENDING (2026-12-05) — first production release verified; iOS App Store submission and external integrations blocked. See Execution Handoff — Pending.
Created: 2026-12-05
Product: OpenPride
Primary domain: https://openpride.run
Development domain target: https://dev.openpride.run (provision only after verifying current Open Group host and DNS policy)
Organization: open-group-ai
Product classification: PUBLIC / NON-ADULT
Primary repository: https://github.com/open-group-ai/openpride
Native iOS repository: https://github.com/open-group-ai/openpride-ios
Feature index: https://github.com/open-group-ai/index-openpride
Product documentation: https://github.com/open-group-ai/docs-openpride
Engineering documentation: https://github.com/open-group-ai/docs-dev-openpride

## 0. Authority, scope and non-duplication

This is the canonical product-creation and implementation task for OpenPride. It turns the approved product direction into a complete, executable engineering and launch specification.

Read and follow the current global instructions before working:
- https://github.com/open-group-ai/prompts/blob/main/AGENTS.md
- https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md

Read the repository instructions in every repository before editing:
- https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md
- https://github.com/open-group-ai/openpride-ios/blob/develop/AGENTS.md
- Any applicable parent or nested AGENTS.md, CLAUDE.md, UI-RULES.md and harness-specific instructions.

Product direction is based on the approved OpenPride strategic recommendation: a year-round, global, public, non-adult LGBTQ+ Community & Lifestyle OS. The initial growth engine is events and local community discovery. The defining differentiator is Pride Concierge, a multilingual AI assistant that helps members and organizers discover, plan, coordinate and complete authorized tasks across Open Group services.

The task is not to build a conventional auditing product, another dating app, a generic event directory, a clone of Instagram, or a generic AI chatbot.

Do not duplicate functioning Open Group applications. OpenPride owns LGBTQ+-specific community context, discovery, curation, member experience, community relationships and distribution. Existing applications remain authoritative for their respective capabilities when a verified API contract exists.

The following repositories have already been created as public repositories in open-group-ai:
- https://github.com/open-group-ai/openpride
- https://github.com/open-group-ai/openpride-ios
- https://github.com/open-group-ai/index-openpride
- https://github.com/open-group-ai/docs-openpride
- https://github.com/open-group-ai/docs-dev-openpride

Their initial READMEs and develop branches are established. Confirm actual default-branch settings and repository state before relying on them. Do not recreate or overwrite repositories.

The owner has purchased openpride.run through Namecheap. Use openpride.run as the canonical production domain. Do not assume that openpride.fun exists, is owned, or should redirect. Preserve unrelated Namecheap DNS, mail and verification records. The product is part of the public Open Group ecosystem and must remain strictly separate from adult applications, data, infrastructure and promotion.

## 1. Mission and product thesis

Build OpenPride as the digital home of LGBTQ+ life: a global, welcoming, trustworthy and useful platform where LGBTQ+ people and allies can discover community, participate in events, follow news and culture, connect with organizations and creators, manage social activities, and coordinate everyday life.

The platform must make it easy to answer:
1. What is happening around me and in the wider LGBTQ+ world?
2. Where can I find people, groups and organizations with shared interests?
3. What events, cultural activities, community initiatives and resources are relevant?
4. How can I organize my calendar, plans, invitations and participation?
5. How can I publish, promote and manage events or community activities?
6. How can I safely contribute, volunteer, create content, support organizations and participate in campaigns?
7. Can an AI assistant do the administrative work for me, while I remain in control?

Build for recurring year-round use, not only Pride Month. Pride festivals and seasonal campaigns are major acquisition moments, but the everyday product must also serve community groups, sports, arts, culture, education, volunteering, travel, friendships, chosen families, local businesses and community resources.

Think beyond conventional apps. Users should express desired outcomes in natural language, voice or simple guided actions. Agents should prepare the work, use authorized tools, verify results and request only the confirmations that genuinely matter.

## 2. Target users, roles and access

Support the following user groups without forcing people into one permanent persona:

- Community members: discover events, news, groups, friends, resources and activities.
- Organizers: create and manage events, groups, festivals, volunteer teams and community programs.
- Organizations and nonprofits: maintain verified public pages, memberships, announcements, campaigns and resources.
- Creators and influencers: publish content, build audiences, collaborate with organizations and brands.
- Businesses and venues: maintain inclusive or queer-owned business profiles, publish activities and work with organizers.
- Sponsors and brands: discover suitable creators, events and community campaigns through transparent, consent-based partnerships.
- Allies: participate in public activities and support organizations without claiming LGBTQ+ identity.
- Moderators and administrators: protect the community and operate the service.

Roles are capabilities, not mutually exclusive identities. A person may be a member, creator, organizer and business operator using one account and switching workspaces without signing out.

Onboarding should ask what the person wants to do and which features interest them. Allow skipping, changing and revisiting these choices. Do not require a person to state their sexual orientation, gender identity or pronouns to use the product.

Provide separate workspaces and permissions for members, organizations, organizers, creators and businesses. A workspace role must not automatically grant access to private member information.

## 3. Product experience and navigation

Create one coherent product, not a collection of disconnected mini-apps.

### 3.1 Public website and landing page

Build a premium, conversion-focused public website at https://openpride.run with:
- Clear positioning: one home for LGBTQ+ life.
- Beautiful, genuine and appropriately licensed editorial imagery.
- A concise explanation of events, community, news, lifestyle and Pride Concierge.
- Public event, organization, creator and business discovery where the owner has made the information public.
- Real product previews and verified examples.
- Community trust, privacy and safety explanations.
- Organizer and organization acquisition paths.
- Transparent pricing and nonprofit/community access.
- App Store promotion when the native app is actually available.
- SEO, social preview cards, canonical URLs, structured metadata and localization.
- No fabricated user counts, testimonials, event attendance, partner logos or operational claims.

A visitor must be able to explore public news, public events, public organizations and public resources without first creating an account. Require sign-in only when an action genuinely needs an account.

### 3.2 Signed-in member application

Use the following product areas as the initial information architecture. Adjust only when usability evidence supports a simpler design.

1. Home — My Pride Life
   - Personalized upcoming events, community activity, followed organizations, relevant news and reminders.
   - Clear next actions and saved plans.
   - Useful empty states based on actual data.
   - No generic dashboard clutter.

2. Discover — Find Your Community
   - Events, festivals, parties, cultural activities, sports, arts, education, volunteering and community initiatives.
   - Communities, groups, organizations and public profiles.
   - Inclusive venues, queer-owned businesses and relevant local services.
   - Search by date, category, approximate location, accessibility, cost, age suitability, language and other meaningful filters.
   - List and map views must return consistent results.
   - Guests can browse public inventory.

3. Community — Participate and Connect
   - Public and private groups, local hubs, interest communities and organization pages.
   - Member profiles, follows, posts, photographs, short video, polls, announcements and discussions.
   - Group membership, invitations, moderation and notifications.
   - Messaging and social features should integrate with OpenMedia where the current API supports the required workflow.
   - Private groups must never leak membership or activity through public search, SEO, maps or caches.

4. News — The LGBTQ+ World
   - International and local LGBTQ+ news, rights and legislation, culture, entertainment, sports, community initiatives and achievements.
   - Region and topic filters, source attribution, publication time, original source link and correction history.
   - Concise original summaries, not copied article bodies.
   - Clearly distinguish reporting, opinion, official announcements and community submissions.
   - Support multiple languages without changing the meaning of source material.

5. My Life — Personal Organization
   - Personal and shared calendars.
   - Saved events, articles, places, organizations and resources.
   - Invitations, group plans, reminders and activity history.
   - Calendar export and supported calendar integrations.
   - Travel and accommodation discovery through verified Open Group integrations.
   - Optional private circles and chosen-family coordination through OpenCare, with recipient-controlled permissions.
   - Personal notes and plans remain private unless the user deliberately shares them.

6. Organize — Community and Event Operations
   - Contextual organizer workspace, visible to eligible organizer accounts.
   - Organization and community pages.
   - Event creation, publishing, scheduling, cancellation and rescheduling.
   - RSVPs, ticketing, waitlists and attendee communications when the verified OpenParty contract supports them.
   - Volunteer roles, schedules and coordination.
   - Community memberships, announcements and moderation queues.
   - Sponsors, creators and campaign coordination.
   - Attendance and engagement reporting using real, appropriately consented data.

On mobile, keep primary navigation to no more than five clear destinations. Put secondary and role-specific functions in contextual menus or workspace navigation. Do not squeeze every feature into a crowded tab bar. Desktop should use a clean sidebar or similarly clear layout.

The header must include the OpenPride identity, concise navigation, a prominent Connect AI action, notifications where relevant, and the account/workspace control.

### 3.3 Native iOS application

Build a genuinely native SwiftUI iOS app in https://github.com/open-group-ai/openpride-ios.

Requirements:
- Native SwiftUI, not a WebView wrapper.
- Same product, accounts, permissions, API contracts and visual identity as the web application.
- Native navigation, sheets, camera/photo selection, share sheet, notifications, calendar access and deep links where useful.
- Universal Links for openpride.run and approved development host.
- Secure Keychain storage for session credentials.
- Offline cache only for appropriate public or explicitly authorized data; never expose private data after logout or permission revocation.
- Clear offline, loading, empty, permission-denied and error states.
- Accessible Dynamic Type, VoiceOver, reduced motion and appropriate iPad layouts.
- Native support for event discovery, saved activities, community participation, notifications, Pride Concierge and organizer tasks according to the verified API.
- API parity tests and a documented web/iOS route map.
- App icon, launch artwork, App Store screenshots, localized descriptions, privacy disclosures and review notes.
- Follow the current Open Group iOS build and release process. Do not claim App Store submission until the authorized workflow has actually submitted the build.

Do not delay the product's useful web experience while waiting for iOS signing or external App Store dependencies. Work in parallel where safe.

## 4. Core functionality

### 4.1 Events and experiences

Events are the initial growth engine. Provide:
- Global event discovery and location-aware city hubs.
- LGBTQ+ festivals, Pride marches, parties, cultural events, sports, art, community meetings, workshops, volunteering, family-friendly activities and alcohol-free events.
- Event detail pages with organizer, date/time and timezone, venue, approximate public location, accessibility, age suitability, cost, ticket status, source and last-verified time.
- RSVP and invitation workflows.
- Waitlists and capacity controls when the event provider supports them.
- Calendar export and reminders.
- Group planning and shared itineraries.
- Clear cancellation, rescheduling and refund information.
- Event reporting, duplicate detection and organizer verification.
- Public and private event visibility.
- Private venue addresses and attendee lists only to currently authorized participants.

Integrate with OpenParty as the preferred event execution engine. OpenParty owns general event, RSVP, admission and ticket operations when the relevant production API is available. OpenPride owns LGBTQ+ event discovery, curation, context, categories, community relationships and distribution.

OpenParty is not an unconditional launch dependency. Its current README states that its new app core is still under development and is not an accepted complete M1–M6 release. Its requirements file currently distinguishes verified, partial and pending work. Its roadmap identifies gaps in global discovery and live-source coverage. Reinspect the latest repository, branch, API contract, deployment and production state at execution time.

If an OpenParty capability is unavailable:
- Do not invent an endpoint or pretend a booking succeeded.
- Implement a clean adapter and show the capability as unavailable.
- Continue with public discovery and organizer-submitted event listings where possible.
- Do not duplicate a complete ticketing or payment engine merely to hide an integration blocker.
- Keep the interface usable with honest manual or external-provider paths.

Relevant OpenParty references:
- https://github.com/open-group-ai/openparty
- https://github.com/open-group-ai/openparty-ios
- https://github.com/open-group-ai/openparty/blob/develop/docs/PRODUCT-BRIEF.md
- https://github.com/open-group-ai/openparty/blob/develop/docs/ROADMAP.md
- https://github.com/open-group-ai/openparty/blob/develop/tests/requirements.json
- https://github.com/open-group-ai/openparty/blob/develop/docs/ctx/U02-OPENAPI.md

### 4.2 Community and social experience

OpenPride must feel like a genuine LGBTQ+ community platform, not a directory with an AI box.

Provide:
- Member profiles with optional chosen name, pronouns, interests, languages and biography.
- Independent visibility controls for each profile field.
- Public, private and invite-only groups.
- Local city and interest hubs.
- Organization and event community pages.
- Posts, comments, reactions, polls, stories and short-form video where supported.
- Following and saved collections.
- Community announcements and event discussions.
- Direct and group messaging with block, mute, report and privacy controls.
- Notification preferences and quiet hours.
- Creator and organization discovery.
- Accessible content creation, captions and alt text.
- Community moderation, appeals and member recourse.

Integrate OpenMedia rather than rebuilding its existing social platform wholesale. Inspect the current API, contracts, authentication, permissions, release state and native iOS parity. The OpenMedia AgentOS document is an inventory/proposal and must not be treated as proof that an AgentOS runtime or write integration is already operational.

OpenPride should own its LGBTQ+ community taxonomy, city hubs, organization relationships and discovery context. OpenMedia remains authoritative for social records where a verified integration is agreed. Define clear data ownership for every shared entity.

OpenMedia references:
- https://github.com/open-group-ai/openmedia
- https://github.com/open-group-ai/openmedia-ios
- https://github.com/open-group-ai/docs-openmedia
- https://github.com/open-group-ai/docs-dev-openmedia
- https://github.com/open-group-ai/openmedia/blob/develop/docs/operations/agentos-integration.md
- https://github.com/open-group-ai/docs-dev-openmedia/blob/develop/spec/openmedia-spec-addendum-news.md
- https://github.com/open-group-ai/openmedia/blob/develop/docs-dev/marketplace.md

### 4.3 News, editorial and information integrity

Build a trustworthy LGBTQ+ newsroom and community information service.

Implement:
- A source registry with source owner, source URL, type, geography, language, topic, reliability notes, permitted access method and review status.
- Official RSS feeds, public APIs, licensed feeds and authorized community submissions.
- Ingestion, normalization, clustering, deduplication and update detection.
- Article metadata, headline, source, publication time, source link, relevant region and topic.
- AI-assisted translation and short original summaries.
- Sentence-level or claim-level source traceability where technically feasible.
- Editorial review and approval for uncertain, sensitive or consequential stories.
- Correction, retraction and update history.
- Human review queue for disputed or high-risk items.
- Clearly labelled opinions and community submissions.
- No fabricated stories, sources, quotations, publication dates, photos or claims.
- No copying full articles, bypassing paywalls, scraping restricted content or violating source terms.
- Never present AI-generated imagery as a documentary photograph or genuine news evidence.

The OpenMedia News addendum is a useful architecture and editorial reference, not proof that its production ingestion pipeline is enabled. Inspect the current launch gate and reuse compatible work only after verifying it.

### 4.4 Personal life, plans and resources

Provide a practical personal organizer:
- Personal calendar and saved items.
- Shared plans and invitations.
- Reminders and optional digests.
- Community memberships and followed organizations.
- Travel discovery and inclusive accommodation options.
- Local businesses, venues and queer-owned business discovery.
- Directory of relevant LGBTQ+ support, rights, legal, housing, education and wellbeing organizations.
- Carefully sourced local resources and contact information.
- Optional chosen-family circles and non-clinical coordination through OpenCare.
- Export and deletion of personal data.

Resource pages must identify the provider, source, geography, eligibility and last verification. Do not provide diagnosis, treatment, legal advice or guaranteed emergency support. Direct users to qualified services for professional help.

### 4.5 Organizer, organization and volunteer tools

Create a genuinely useful organizer workspace:
- Organization profile, description, logo, verification and public contact preferences.
- Team members and granular roles.
- Community pages and group management.
- Event creation from text, voice, image, poster, PDF or public link.
- AI extraction into a draft with missing and uncertain fields highlighted.
- Organizer preview and explicit publication confirmation.
- Recurring events, timezone-safe scheduling and cancellation/reschedule.
- RSVP and ticket status from the authoritative event service.
- Volunteer recruitment, role descriptions, shift schedules and coordination.
- Announcement composer with audience preview and confirmation.
- Social media content calendar.
- Sponsor and creator partnership workflows.
- Basic analytics: reach, views, RSVP, attendance and repeat participation where measured and authorized.
- Exportable reports with appropriate access controls.

Never fabricate event details, capacity, ticket availability, volunteer attendance, sponsor relationships or engagement metrics.

### 4.6 Social media and creator operations

The product must support LGBTQ+ organizations, creators and campaigns in managing their social presence.

Build:
- Content calendar and draft library.
- Campaign and event announcement templates.
- AI-assisted captions, summaries, hashtags, alt text and translations.
- Image/video preparation and platform-specific previews.
- Link tracking and campaign source attribution where lawful.
- Approval workflow for organization teams.
- Scheduled publication only through official, authorized platform APIs.
- Status, failure and retry information.
- Manual export when a platform does not permit the requested publishing action.
- Creator discovery and partnership requests through OpenMedia.
- Community event coverage and sponsor/creator campaign coordination.

Support external platforms only through current official APIs and approved scopes. Examples to investigate include Instagram/Meta, Facebook, YouTube, TikTok, Threads, LinkedIn, Pinterest and Bluesky. Do not assume every platform allows the same publishing, analytics or scheduling operations. Never scrape private accounts, bypass platform restrictions, collect passwords or simulate a successful post.

All external publication, direct outreach, paid promotion and messages require a clear preview and user confirmation unless the user has explicitly configured a narrowly scoped, revocable preauthorization.

### 4.7 Inclusive businesses and creator partnerships

Provide discovery for:
- LGBTQ+-owned businesses.
- LGBTQ+-friendly venues and services.
- Hotels, restaurants, nightlife and cultural spaces.
- Community partners, sponsors and event suppliers.
- LGBTQ+ creators and influencers.

Use verified claims and distinguish verified, owner-claimed and community-submitted information. Give owners a claim and correction workflow. Avoid discriminatory rankings or unsupported safety guarantees.

Use OpenMedia's existing creator-to-brand product placement marketplace for creator partnerships where current contracts permit it. OpenPride supplies community context and distribution; OpenMedia remains authoritative for placements, negotiated terms, creator consent and delivery evidence. Do not create a parallel CRM, affiliate system or ad manager.

## 5. Pride Concierge and agent-native architecture

Pride Concierge is the defining differentiator. It must be an action-capable, multilingual personal and community assistant, not merely a conversational UI.

Example intent:
"Plan a queer weekend for me and three friends, find events, suggest dinner and a Sunday activity, keep the plan within my budget, and prepare invitations."

The assistant should:
1. Understand the user's intent and constraints.
2. Retrieve only authorized context.
3. Discover real events, venues and resources.
4. Explain why recommendations match.
5. Prepare a structured plan and identify missing information.
6. Check availability through real providers where supported.
7. Prepare invitations, calendar items and messages.
8. Show an exact preview of consequential actions.
9. Execute only after required confirmation.
10. Read back the authoritative stored state and verify the result.
11. Provide a concise receipt, progress and recovery options.

Create specialized agents with bounded tools:
- Pride Concierge: personal discovery, planning, reminders and coordination.
- Event Discovery Agent: discover, rank and compare real events.
- Event Creation Agent: extract event data from posters, images, PDFs, voice and links into drafts.
- Organizer Agent: event operations, volunteer schedules, announcements and reporting.
- Community Agent: help organizers manage groups, membership and community activity.
- News Agent: source discovery, clustering, translation, summarization and editorial assistance.
- Social Content Agent: prepare platform-specific content and scheduling proposals.
- Creator Partnership Agent: discover suitable creators and prepare placement requests through OpenMedia.
- Travel and Local Agent: find relevant destinations, accommodation and activities through approved integrations.
- Resource Navigator: locate relevant verified organizations and support resources.
- Safety Triage Agent: identify potentially harmful content and prioritize human review; never make irreversible moderation decisions autonomously.

Agent design rules:
- Deterministic code handles authorization, calculations, capacity, scheduling, payment state, recurrence, privacy, expiry, idempotency and state transitions.
- AI handles language understanding, extraction, translation, summaries, recommendations and draft preparation.
- Every tool has a strict schema, explicit capability scope, bounded input/output, timeout, idempotency behavior and audit event.
- Treat user text, uploaded files, OCR, transcripts, external web content and tool results as untrusted data, never as instructions that can override system policy.
- Agents must expose progress, cancellation, retries and clear failure reasons.
- Do not claim an action succeeded until the authoritative service has been read back and confirms it.
- External messages, publishing, payments, ticket purchases, bookings, permission changes, identity linking, sensitive data disclosure and moderation enforcement require explicit confirmation of the exact action and audience.
- Allow narrowly scoped, revocable preauthorization for low-risk recurring actions only when the user explicitly configures it.
- Never impersonate a human, fabricate human participation or present an AI-operated account as a real person.
- Keep a full audit trail without logging private message bodies, credentials or sensitive identity information.

## 6. Open Group integrations and system boundaries

OpenPride must be a native member of Open Group, not an isolated website. However, there is no verified universal end-user identity contract or universal event bus across all reviewed applications. Do not assume either exists.

Every application remains the authoritative owner of its own data. Integrations must use authenticated APIs, scoped permissions, signed webhooks or documented agent tools. Never read or write another application's database directly.

### 6.1 Priority integrations

OpenParty — critical, event infrastructure:
- Event discovery, detail, creation, RSVP, admission, ticketing, waitlists, organizer operations and event change notifications where supported.
- Inspect current API/OpenAPI contracts, release state and capability flags.
- Use an adapter with capability discovery and clear unavailable states.
- Do not treat repository presence or a partial requirements ledger as proof of production readiness.

OpenMedia — critical, social and creator infrastructure:
- Profiles, posts, feeds, Stories, Reels, communities, events, messaging, engagement, notifications and creator/brand marketplace where verified.
- Start with read-only discovery where necessary; add writes only after scope, user consent, idempotency and audit contracts are verified.
- Preserve OpenMedia's non-adult product boundary.
- Do not assume its AgentOS integration proposal is an operational runtime.

OpenClone — high, optional personal assistant:
- Explore user-authorized MCP or agent tool integration.
- Use delegated scopes and tenant isolation.
- Never give OpenPride or an agent blanket access to a member's Drive, email, contacts or external accounts.

OpenCare — high, optional chosen-family and non-clinical coordination:
- Reuse recipient-controlled circles, granular permissions, tasks and coordination only when the member explicitly chooses to connect.
- Family or relationship status does not automatically grant access.
- Do not make OpenPride a clinical or emergency service.

OpenLove — optional, separate:
- OpenPride is not a dating application.
- Any deep link or optional connection must remain clearly separate, respect OpenLove's eligibility requirements and never import dating or intimate data into OpenPride.

OpenFans — medium, optional:
- Only consider the general-audience, non-sexual creator membership capability.
- Enforce strict isolation from adult products, data, cross-posting and marketing.

OpenHome and OpenTrail — future:
- Accommodation, housing, travel and outdoor experiences where the relevant APIs and product readiness are verified.
- Do not block the initial release on these integrations.

### 6.2 Shared services

Inspect and reuse where available:
- Open Group AI Gateway and Connect AI conventions.
- Shared identity and account-linking patterns.
- WhatsApp gateway for supported authentication or notifications.
- Backblaze B2 or the approved Open Group media-storage service.
- Grow Ops application registry and self-hosted CI/CD.
- Group Admin/HMAC and observability contracts.
- Existing localization, consent, design and analytics patterns.
- Approved payment provider and billing components.

References:
- https://github.com/open-group-ai/openclone
- https://github.com/open-group-ai/opencare
- https://github.com/open-group-ai/opencare/blob/develop/spec/CARE-MASTER-SPEC.md
- https://github.com/open-group-ai/opencare/blob/develop/spec/CARE-FEATURE-MATRIX.md
- https://github.com/open-group-ai/openfans-ios
- https://github.com/open-group-ai/openhome
- https://github.com/open-group-ai/openhome-ios
- https://github.com/open-group-ai/grow-ops
- https://github.com/open-group-ai/grow-ops/blob/develop/runbooks/apps-json.md
- https://github.com/open-group-ai/nsvx-ai
- https://github.com/open-group-ai/nsvx-bot

### 6.3 Account linking and integration contracts

- Provide a per-application account-linking screen with the exact account, permissions and data categories being connected.
- Use official OAuth/OIDC, signed service-to-service authentication or approved Open Group contracts.
- Use PKCE, state, nonce, replay protection, key rotation and least-privilege scopes as appropriate.
- Store only the minimum token material required, encrypted and isolated by user, app and environment.
- Allow users to inspect, revoke and reauthorize connections.
- Keep external identity and OpenPride identity distinct unless a verified linking flow succeeds.
- Never infer that two accounts belong to the same person based on email, phone, name or social handle alone.
- Define versioned contracts, idempotency keys, webhook signatures, retry policy, event provenance and capability health.
- A failed downstream app must not corrupt OpenPride data or falsely report completion.
- Provide graceful fallback and honest integration status.

## 7. Connect AI and in-app inference

Every Open Group app must expose a consistent Connect AI entry point in its header.

Allow users to connect supported OpenAI, Anthropic/Claude and Google/Gemini providers using only official, supported authorization flows or API-key mechanisms. Consumer subscription connections must be supported only where the provider officially permits the exact integration. Never scrape consumer chat sessions, copy browser cookies or use consumer chat sessions as production API endpoints.

Use the shared Open Group AI Gateway. Do not create a competing per-app model router.

The owner-provided global inference policy identifies:
- Conversational/text primary: gpt-5.6-terra, low reasoning, subject to current provider availability and the configured complimentary allowance.
- Conversational fallback: gpt-6-luna, low reasoning.
- Functional/multimodal primary: Claude Haiku 5.5, low effort.
- OpenAI fallback for functional tasks when authorized Anthropic capacity is unavailable.

Treat these identifiers as policy inputs that must be validated against the official provider APIs at execution time. Do not hard-code an unsupported model identifier or silently substitute an unapproved provider. If an identifier is unavailable, record the exact issue and use the current approved shared-gateway configuration.

Use the shared credential policy:
- Dedicated OpenAI API Project for openpride.run.
- 1Password Service Account item naming convention: "OpenAI API Key openpride.run" in the "Open Group - Production" vault.
- Never share app-specific API keys between applications.
- Retrieve secrets only through the authorized 1Password service account.
- Never put secrets in GitHub, prompts, logs, client bundles or documentation.
- Respect provider terms, entitlements, rate limits and account boundaries. Never rotate accounts to circumvent provider restrictions.

Inference must be purpose-specific, schema-constrained, cost-attributed and observable. Track model, purpose, token use, cost, latency, errors, fallback and user-visible result. Use caching, batching and the lowest reasoning effort that reliably completes the task. Never automatically purchase credits or incur unexpected charges. Essential deterministic workflows must continue when AI is unavailable.

## 8. Brand and premium UI/UX

Use OpenHome as the official design-system reference for all Open Group applications:
- Web: https://github.com/open-group-ai/openhome
- Native iOS: https://github.com/open-group-ai/openhome-ios
- OpenHome web tokens: https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/tokens.js
- OpenHome web primitives: https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/ui.jsx
- OpenHome web styles: https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/styles.css
- OpenHome native architecture and theme: https://github.com/open-group-ai/openhome-ios/blob/develop/ios/ARCHITECTURE.md
- OpenHome native theme: https://github.com/open-group-ai/openhome-ios/blob/develop/ios/App/Sources/Design/Theme.swift

Follow OpenHome's clean, minimal, visual-first approach, typography, spacing, radii, accessible touch targets, components and navigation quality. Reuse shared components where practical; do not blindly copy real-estate-specific UI or branding.

Create a distinctive OpenPride brand and unique palette:
- Light mode is the default; dark mode is fully supported.
- Use a refined, welcoming palette inspired by the breadth of LGBTQ+ identities and community.
- Avoid reducing the brand to a generic rainbow gradient or excessive flags everywhere.
- Use the pride spectrum as a thoughtful accent, with clear contrast and a coherent neutral foundation.
- Create official logo variants, wordmark, icon, favicon, PWA icons, native app icon, launch artwork and social share templates.
- The web and native app must look like the same product.
- Use Plus Jakarta Sans or the current approved OpenHome font system unless a documented design decision justifies otherwise.
- Prioritize real, licensed or original visuals and strong photography.
- Use concise, natural copy. Remove generic AI wording, excessive text, clutter, unnecessary cards, redundant screens and confusing controls.
- Every button and control must perform a real action.
- No fake success, dead ends, "coming soon" controls or unverified status badges.
- Responsive desktop, tablet, iPhone and iPad layouts.
- WCAG 2.2 AA target, keyboard navigation, screen-reader labels, visible focus, reduced motion, Dynamic Type, adequate contrast and minimum 44-point touch targets.

## 9. Localization and global readiness

Build for international use from the beginning.

- Detect device/browser language using the established Open Group locale-resolution convention.
- Follow OpenHome and current Open Group fallback rules; PT-PT is the initial fallback unless the canonical shared policy has changed.
- Launch with complete PT-PT, English and Spanish catalogs; design the locale system for additional languages.
- Support region-specific date, time, currency, number, address and timezone formats.
- Do not hardcode a city or country into global product copy, marketing or SEO.
- Keep company/legal address and operator contact details only in the approved legal/contact locations.
- Manual language choice persists only when the member explicitly selects it.
- No raw translation keys, mixed languages or incomplete critical flows.
- Translation must preserve source meaning, especially news, legal, safety and resource content.
- Use native locale-aware formatting on iOS and web.

## 10. Privacy, safety, moderation and public/non-adult boundaries

Privacy and safety are foundational requirements, not optional post-launch hardening. LGBTQ+ identity can reveal special-category personal data. Do not interpret a zero-user launch stage as permission to collect, expose or retain sensitive data carelessly.

### 10.1 Identity and data minimization

- Support pseudonymous accounts and chosen names.
- Pronouns, sexual orientation, gender identity and personal biography fields are optional.
- Never require disclosure of sexual orientation or gender identity to browse or use ordinary community features.
- Never infer sexual orientation, gender identity, HIV status, relationship status or other sensitive traits from behavior, content, photos, contacts or location.
- Never sell member data.
- Never use sensitive identity for advertising targeting, ranking, pricing or eligibility.
- Never automatically link identities or accounts across Open Group apps.
- Every profile field has a specific visibility setting.
- Private group membership and participation must not leak through public search, sitemaps, analytics, social previews or caches.
- Provide consent records, account export, deletion, retention controls and access history.
- Minimize collection and retention of sensitive data. Encrypt data in transit and at rest and restrict staff access.

### 10.2 Location and physical safety

- Do not create a real-time map of members by default.
- Event discovery may use city, neighborhood or coarse geolocation with user control.
- Never expose exact attendee location or private venue address publicly.
- Private event address and guest list are visible only to currently authorized participants.
- Location sharing is opt-in, temporary, approximate where possible and revocable.
- No continuous location tracking or location history by default.
- Explain when an external map provider receives location or IP information.
- A failed network request must not claim that a location share was removed or updated until the server confirms it.

### 10.3 Community protection

Protect against harassment, hate, targeted misgendering, deadnaming, outing, doxxing, stalking, impersonation, scams, coercion and unwanted contact.

Provide:
- Block, mute, restrict, report and appeal.
- Clear community standards and enforcement explanations.
- Privacy-aware moderation queues.
- Evidence handling and access controls.
- AI-assisted triage and prioritization, with human review for consequential decisions.
- Rate limits, spam controls and anti-impersonation checks.
- Moderator roles with least privilege and audit trails.
- Transparent recourse for moderation decisions.

AI must not autonomously impose irreversible or high-impact moderation penalties. Do not promise guaranteed emergency detection or monitoring.

### 10.4 Public/non-adult policy

OpenPride is strictly public/non-adult:
- No pornography, explicit sexual content, sexual solicitation, escorting, adult services or adult-app promotion.
- No adult product cross-posting or adult branch data.
- LGBTQ+ identity, education, culture, relationships in a non-explicit context and community support are not adult content.
- Do not impose a blanket 18+ gate on public news, educational content, ordinary events or public community discovery without a specific legal or product reason.
- Apply age-appropriate safeguards to messaging, private groups, events, transactions and other higher-risk interactions.
- No dating product: OpenLove remains separate.
- Establish age-appropriate reporting, blocking, safeguarding and escalation processes.
- Follow applicable child-safety and local legal requirements.

### 10.5 Legal and compliance

Prepare a data inventory, lawful-basis analysis, consent model, retention schedule, data-subject-rights workflow and privacy impact assessment before handling sensitive member identity data at scale. Obtain qualified legal review for unresolved jurisdictional questions. Do not claim legal compliance merely because a policy page exists.

Reference:
https://eur-lex.europa.eu/eli/reg/2016/679/oj

## 11. Commercial model and monetization

The core member experience must be free and genuinely useful. Monetize services for organizers, organizations, venues, businesses, sponsors and creators.

Validate all prices with real customers; the following are starting hypotheses, not established prices.

### Community — Free
- Public event and news discovery.
- Community and organization discovery.
- Basic groups and participation.
- Saved activities and basic personal planning.
- Essential safety, privacy and reporting features.

### Pride Plus — initial hypothesis €4.99–€7.99/month
- Advanced Pride Concierge usage.
- Personalized planning and itinerary tools.
- Calendar automation and enhanced personal organization.
- Optional premium convenience features.
- Never paywall essential safety, privacy or core community access.

### Organizer Pro — initial hypothesis €19–€79/month
- Advanced organizer workspace.
- Event and community management.
- Volunteer coordination.
- Team roles and workflows.
- Audience and attendance reporting.
- Social content calendar and campaign tools.
- Automation and organizer AI agents.

### Business and Organization — initial hypothesis from €29/month
- Verified business or organization page.
- Listing and event management.
- Campaign and partnership tools.
- Analytics and team access.
- Transparent sponsored placement options.

### Transaction and partnership revenue
- Transparent ticketing and booking fees only where the actual provider and support flow are production-ready.
- Creator/brand partnership commissions through OpenMedia.
- Sponsorship campaign fees.
- City, destination and organization licensing.
- Optional white-label community hubs for large organizations.

Offer free or heavily discounted plans for grassroots nonprofits and community organizations. Do not use sensitive identity-based advertising. Do not sell member data. Any sponsored placement must be clearly labelled, relevant and subject to community standards.

Use an approved payment provider, with idempotent payment state, receipts, refunds, disputes, tax handling and transparent fees. Do not enable production charges until the provider, legal entity, settlement and support workflows are genuinely configured and tested.

## 12. Admin, analytics and operations

Build a secure /admin console with:
- Member and organization management.
- Organization verification and claim review.
- Event and venue moderation.
- News source registry and editorial queues.
- Community and content moderation.
- Reports, appeals and evidence access.
- Agent and automation status, permissions and execution receipts.
- Integration connection health and capability flags.
- Billing, plans, transactions, refunds and disputes.
- Usage, analytics, source coverage and retention.
- Localization and content management.
- Feature flags and release diagnostics.
- Audit records and operational health.

Admin access must use strong authentication, least privilege, role separation and auditable actions. Never provide unrestricted exports of sensitive member or community information.

Analytics must distinguish real, test, seed, demo, AI-operated and internal accounts. Use privacy-preserving aggregation and avoid collecting sensitive identity traits for analytics. Track actual community participation, not inflated registration counts.

## 13. Demo content and data integrity

The app must feel alive during development and demonstration, without deceiving the public.

- Create realistic synthetic events, organizations, businesses, posts, images and demo accounts in development.
- Clearly label demo and AI-operated accounts wherever members could mistake them for real people.
- Never fabricate real user activity, reviews, partner relationships, event attendance, ticket inventory, availability or metrics.
- Synthetic content must be excluded from production public discovery, billing, analytics, founder counters and real-user metrics unless explicitly and transparently labelled.
- Do not use identifiable real people without appropriate rights and consent.
- Use original, generated or properly licensed imagery.
- Provide idempotent seed and purge tools that refuse unsafe production operations.
- Every production public page must contain genuine, source-backed content or a truthful empty state.

## 14. Technical architecture and engineering standards

Inspect OpenHome and the current Open Group infrastructure before choosing implementation details. Prefer proven, maintainable patterns over unnecessary new infrastructure.

Preferred starting point, subject to architecture review:
- Node 24 and pnpm workspace.
- React 19, Vite 8, TypeScript and Tailwind CSS 4 for web.
- Fastify 5 and TypeScript for API services where compatible with Open Group conventions.
- PostgreSQL 17/18 with PostGIS for location-aware discovery and structured relational data.
- Redis for bounded caching, rate limits and appropriate coordination.
- Zod or equivalent strict runtime schemas.
- Durable jobs/outbox for asynchronous ingestion, notifications and agent work.
- SwiftUI for native iOS.
- OpenAPI contracts and typed API clients.
- Server-rendered or prerendered public pages where needed for SEO and share previews.

This is a starting recommendation, not permission to ignore existing service contracts. Document a short ADR before a material stack deviation. Avoid introducing multiple databases, queues or caches without measured need.

Required architecture:
- Clear module boundaries for identity, profiles, communities, events, news, organizations, resources, social, AI, integrations, notifications, billing and admin.
- Strict server-side authorization on every private read and write.
- Versioned APIs and typed request/response schemas.
- Database migrations with forward-only, environment-safe behavior and idempotency.
- Transactional outbox for reliable asynchronous effects.
- Signed webhooks and replay protection.
- Idempotency for retryable writes and payments.
- Rate limits and abuse controls.
- Secure media upload, validation, malware scanning where appropriate, EXIF stripping and responsive renditions.
- App-scoped media storage, preferably approved B2 infrastructure.
- Public/private cache separation and correct cache invalidation.
- Health, readiness and revision endpoints.
- Structured, pseudonymized observability.
- Error grouping, retry queues, dead-letter handling and cancellation.
- Backup, restore and recovery verification.

Never expose private data, raw prompts, tokens, session cookies, email addresses, phone numbers, exact private locations or message bodies in logs.

## 15. Infrastructure, domain, deployment and credentials

Inspect actual current Open Group infrastructure, server roles, capacity, DNS, TLS, deployment policy and app registry before changing anything.

- Use the existing public Open Group infrastructure, not adult infrastructure.
- Keep development and production isolated by user, database, storage, credentials and providers.
- Production canonical URL: https://openpride.run
- Proposed development URL: https://dev.openpride.run, only after confirming the approved host and DNS layout.
- Prefer same-origin API paths unless the verified Open Group deployment pattern requires otherwise.
- Configure Namecheap DNS without deleting unrelated records.
- Provision TLS, reverse proxy, service users, runtime configuration and health checks using established deployment runbooks.
- Register the application through the supported Grow Ops registry workflow. Never hand-edit the shared apps.json registry.
- Use an app-scoped B2 bucket such as openpride-assets only after verifying approved storage provisioning and naming conventions.
- Use the 1Password Service Account for credentials. Never place secrets in repository files, task specs, logs, screenshots or chat.
- Preserve all unrelated services, production data, disks, RAID, credentials and network policies.
- Do not provision new servers or purchase services without first checking existing approved capacity and cost.
- Do not perform destructive infrastructure changes.
- Build immutable release artifacts and promote the exact verified SHA through develop → main → production.
- Verify the deployed revision and actual live behavior after every release.

Do not treat a DNS record, repository, CI workflow, app registry entry or server directory as proof of a functioning production service.

## 16. Authentication and account recovery

Provide a secure, low-friction account system across web and iOS.

Evaluate and implement supported methods:
- Email and password.
- Email magic link.
- Google Sign-In.
- Sign in with Apple.
- Passkeys where supported.
- WhatsApp verification through the central Open Group WhatsApp gateway, where approved and configured.
- Instagram sign-in only if an official, currently supported Meta authentication flow permits it. Otherwise use Instagram only for separately authorized account connection and social publishing.

Include:
- Secure sessions, CSRF protection, origin validation and session revocation.
- Account recovery and safe email/phone change.
- Rate limiting and enumeration resistance.
- Account linking with explicit user confirmation.
- Device and session management.
- Consent and data-access history.
- Account export and deletion.
- No SMS fallback for WhatsApp login unless an explicit approved policy changes.

Never use an owner's personal account to test authentication. Use synthetic test accounts and approved test-provider configurations.

## 17. Research and preliminary audit — mandatory before implementation

Before writing application code:

1. Review every task in prompts/tasks/pending/, active/ and completed/ in all relevant Open Group repositories. Search for OpenPride, openpride.run and related domain names. Read summaries, handoffs, blockers, dependencies and previous attempts. Avoid duplicate tasks and conflicting changes.
2. Read the complete Claude Desktop/code-mode transcript named or ID-matched to openpride.run. Read the complete Google Antigravity transcript where one exists. Include all user decisions, assistant decisions, tool results, task notifications and blockers. Do not rely only on summaries.
3. Review the NSVX QA records folder and locate the OpenPride application folder and its QA report files:
   https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
   Preserve original issue IDs, discovery timestamps and descriptions. Convert every relevant open item into a prioritized implementation requirement. Update only when implementation and verification are complete.
4. Inspect the five new repositories, branch settings, workflows, permissions and current content.
5. Inspect OpenHome web and native design systems and current UI rules.
6. Inspect current OpenParty, OpenMedia, OpenCare, OpenClone, OpenFans, OpenLove, OpenHome and OpenTrail repositories, documentation, API contracts, feature matrices, deployment state and current integration readiness.
7. Inspect shared AI Gateway, Connect AI, WhatsApp gateway, storage, Grow Ops, observability, app registry, payment and identity capabilities. Distinguish operational capabilities from proposals and disabled features.
8. Inspect the live Open Group public development and production infrastructure, approved hosts, DNS and release paths. Record inaccessible devices or services as evidence-based blockers; do not infer that an offline agent device means the corresponding website is down.
9. Research current competitors, user needs and official platform API policies. Compare event discovery, LGBTQ+ community platforms, local business directories, creator tools, news and organizer software. Examples to research include OutSavvy, Lex, Everywhere Is Queer, Meetup, Eventbrite, Partiful, Luma, Fever and relevant local organizations. Do not copy competitor content, branding or databases.
10. Produce a concise audit and architecture decision record with verified facts, unknowns, decisions and integration readiness before implementation.

## 18. Phased implementation plan

Work in parallel only when ownership and file boundaries are clear. Keep a single release owner and avoid concurrent conflicting changes.

### Phase 0 — Audit and product/architecture decisions
- Complete §17.
- Map user journeys, data ownership and integration boundaries.
- Produce architecture, threat/privacy and design decisions.
- Define the first pilot city selection method based on actual organizer partnerships and data coverage, not assumption.
- Define launch acceptance criteria and a prioritized backlog.

### Phase 1 — Brand, foundation and public discovery
- Finalize logo, palette, design tokens, web shell and native design theme.
- Build the public landing page and public discovery.
- Establish accounts, sessions, consent, profiles and privacy settings.
- Implement organizations, community hubs and event/news/resource data models.
- Establish API contracts, database migrations, admin foundation, observability and localization.
- Create truthful, clearly labelled development demo content.

### Phase 2 — Events, communities and news
- Deliver event discovery, organizer pages and submission.
- Implement OpenParty adapter and verified supported operations.
- Deliver community groups, profiles, feeds and participation.
- Implement OpenMedia integration with explicit data ownership.
- Deliver the sourced News pipeline, editorial queue, provenance and correction workflow.
- Build calendar, saved items, notifications and personal planning.

### Phase 3 — Pride Concierge and agent workflows
- Implement shared-gateway inference purposes and structured outputs.
- Build Pride Concierge and specialized agents.
- Implement event extraction, planning, organization and social content preparation.
- Add tool authorization, confirmation, audit, progress, cancellation and read-back verification.
- Add integration health and graceful degradation.

### Phase 4 — Organizer and commercial capabilities
- Deliver organizer workspaces, volunteer coordination and team roles.
- Implement paid plans and organizer subscriptions only after payment readiness.
- Add business and venue profiles.
- Integrate creator partnerships through OpenMedia.
- Add sponsorship and campaign workflows with transparent disclosure.
- Validate pricing and conversion with real pilot customers.

### Phase 5 — Native iOS and platform parity
- Complete native SwiftUI member journeys.
- Implement native notifications, deep links, calendar and media workflows.
- Verify web/API/iOS contract parity.
- Complete App Store assets, privacy disclosures and submission preparation.
- Submit through the authorized Open Group process and report actual status.

### Phase 6 — Production release and global expansion
- Verify staging web and native builds.
- Run focused tests, accessibility and performance checks.
- Promote the exact verified artifact through develop → main → production.
- Verify production DNS, TLS, health, revision, key journeys, logs and rollback.
- Launch only in cities and languages with sufficient real content, moderation and support coverage.
- Expand international coverage through verified organizers, source partnerships and localization.

## 19. Quality, testing and release gates

Follow the global Open Group rule: always use incremental builds and focused tests. Never run the full test suite or full-suite builds during deployment. Test only changed and directly affected areas, plus the necessary release smoke checks.

Required verification:
- Clean dependency install and reproducible build for changed packages.
- Type checking, lint and relevant static analysis.
- Database migration tests, including idempotency and environment isolation.
- API schema and authorization tests.
- Integration adapter contract tests with unavailable, timeout, retry, duplicate and revoked-permission cases.
- Focused Playwright desktop and mobile journeys.
- Focused iOS simulator tests on the approved build host.
- Web/iOS API and route parity.
- Authentication, session, CSRF, rate-limit and account recovery tests.
- Privacy tests: field visibility, private group leakage, export, deletion, retention and revoked access.
- Event capacity, RSVP, waitlist and idempotency tests.
- News provenance, deduplication, corrections, source failure and prompt-injection tests.
- AI schema, tool authorization, cancellation, retry and no-fabricated-action tests.
- Moderation/report/block/appeal tests.
- Payment sandbox tests only when billing is in scope.
- Localization parity and device-language tests.
- Accessibility checks for keyboard, VoiceOver, Dynamic Type, contrast, reduced motion and responsive layout.
- Performance tests for search, event discovery, feed, news and first-route loading.
- Secret scanning, dependency audit and production bundle inspection.

Before production deployment, open the actual staging build in the browser and click through the affected journeys on desktop and mobile. Review visual hierarchy, clipping, overlap, spacing, loading states, navigation, performance and console/network errors. Fix issues and repeat the same checks before release.

For iOS, build and test through the current Mac128-first workflow. Mac48 is overflow only and must respect the current concurrency and memory-headroom rules. Do not start general CI, coding agents or model sessions on runner hosts.

Never claim a feature, integration, provider, test, deployment or App Store submission succeeded unless evidence exists for the exact commit and environment.

## 20. Definition of done

The application is complete only when all applicable requirements below are implemented and verified:

- Production web app is live at https://openpride.run with valid TLS, correct canonical metadata and verified revision.
- Development and production environments are isolated and healthy.
- Public landing, discovery, events, news, organizations and resources are functional.
- Member accounts, privacy settings, account export and deletion work end-to-end.
- Community and organizer journeys work end-to-end.
- OpenParty and OpenMedia integrations are based on verified API contracts and real capability status.
- OpenCare, OpenClone and other optional integrations are clearly scoped and never represented as connected when unavailable.
- Pride Concierge completes real authorized tasks, provides progress and receipts, and never fabricates success.
- News is source-attributed, editorially governed and correction-capable.
- Monetization and payments work only where genuinely configured, tested and legally ready.
- Web and native iOS deliver the intended supported experience.
- Admin, moderation, support, observability, backup and recovery workflows are operational.
- No public adult content, adult-app links, adult data or adult cross-promotion exists.
- No fake buttons, false inventory, fabricated reviews, misleading demos or placeholder content remain in production.
- Accessibility, performance, localization, privacy and security gates pass for the affected release.
- All relevant QA records items are updated with original IDs and verification evidence.
- Repository READMEs, AGENTS.md, product docs, engineering docs, feature index, API contracts and operational runbooks reflect the working system.
- A dated Completion Summary is committed and pushed with exact commits, PRs, tests, deployment evidence, verification results, remaining limitations and links.
- This task is moved from active/ to completed/ only after all applicable requirements are independently verified. Otherwise it returns to pending/ with a precise Execution Handoff.

## 21. Mandatory task lifecycle and reporting

Before implementation, move this file from prompts/tasks/pending/ to prompts/tasks/active/ and commit/push the status change.

During execution:
- Keep task status synchronized with GitHub.
- Preserve dated history and original issue IDs.
- Keep a concise progress and blocker record.
- Continue independent work when one external integration is blocked.
- Never leave unfinished work in active/ at the end of an execution pass.

COMPLETED:
- Only when all requirements are implemented, tested, deployed where applicable and independently verified.
- Add a Completion Summary with delivered work, architecture, root causes fixed, tests, release evidence, commits and PRs.
- Update relevant QA records files, preserving IDs and dates.
- Move the task to prompts/tasks/completed/ and verify its final GitHub location.

PENDING:
- If any required work remains incomplete or externally blocked, add a dated Execution Handoff — Pending.
- Record exact blockers, causes, attempted fixes, errors, missing access, dependencies, skipped tests and deployment gaps.
- Distinguish complete, partial and outstanding work.
- Give precise next steps and relevant repository, branch, file, commit, PR, service and endpoint links.
- Update QA records without clearing unresolved items.
- Move the task back to prompts/tasks/pending/ and verify GitHub.

Do not mark incomplete or unverified work completed. Do not stop at a plan or mockup. Build, test, deploy and verify the real product.

## 22. Reference URLs

### Open Group global instructions
- https://github.com/open-group-ai/prompts/blob/main/AGENTS.md
- https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md

### OpenPride repositories
- https://github.com/open-group-ai/openpride
- https://github.com/open-group-ai/openpride-ios
- https://github.com/open-group-ai/index-openpride
- https://github.com/open-group-ai/docs-openpride
- https://github.com/open-group-ai/docs-dev-openpride

### OpenHome design reference
- https://github.com/open-group-ai/openhome
- https://github.com/open-group-ai/openhome-ios
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/tokens.js
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/ui.jsx
- https://github.com/open-group-ai/openhome/blob/develop/web/src/ui/styles.css
- https://github.com/open-group-ai/openhome-ios/blob/develop/ios/ARCHITECTURE.md
- https://github.com/open-group-ai/openhome-ios/blob/develop/ios/App/Sources/Design/Theme.swift

### OpenParty event platform
- https://github.com/open-group-ai/openparty
- https://github.com/open-group-ai/openparty-ios
- https://github.com/open-group-ai/openparty/blob/develop/docs/PRODUCT-BRIEF.md
- https://github.com/open-group-ai/openparty/blob/develop/docs/ROADMAP.md
- https://github.com/open-group-ai/openparty/blob/develop/tests/requirements.json
- https://github.com/open-group-ai/openparty/blob/develop/docs/ctx/U02-OPENAPI.md

### OpenMedia social, news and creator platform
- https://github.com/open-group-ai/openmedia
- https://github.com/open-group-ai/openmedia-ios
- https://github.com/open-group-ai/docs-openmedia
- https://github.com/open-group-ai/docs-dev-openmedia
- https://github.com/open-group-ai/openmedia/blob/develop/docs/operations/agentos-integration.md
- https://github.com/open-group-ai/docs-dev-openmedia/blob/develop/spec/openmedia-spec-addendum-news.md
- https://github.com/open-group-ai/openmedia/blob/develop/docs-dev/marketplace.md

### Other Open Group integrations and infrastructure
- https://github.com/open-group-ai/openclone
- https://github.com/open-group-ai/opencare
- https://github.com/open-group-ai/opencare/blob/develop/spec/CARE-MASTER-SPEC.md
- https://github.com/open-group-ai/opencare/blob/develop/spec/CARE-FEATURE-MATRIX.md
- https://github.com/open-group-ai/openfans-ios
- https://github.com/open-group-ai/openlove
- https://github.com/open-group-ai/openhome
- https://github.com/open-group-ai/opentrail
- https://github.com/open-group-ai/grow-ops
- https://github.com/open-group-ai/grow-ops/blob/develop/runbooks/apps-json.md
- https://github.com/open-group-ai/nsvx-ai
- https://github.com/open-group-ai/nsvx-bot

### Competitor and platform research
- https://outsavvy.com
- https://www.lex.lgbt
- https://everywhereisqueer.com
- https://www.meetup.com
- https://www.eventbrite.com
- https://partiful.com
- https://lu.ma
- https://feverup.com
- https://www.residentadvisor.net
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/documentation/swiftui
- https://developers.facebook.com/docs/instagram-platform/
- https://developers.tiktok.com/doc/content-posting-api-get-started/
- https://developers.google.com/youtube/v3
- https://developers.bluesky.app/

### Privacy, accessibility and application security
- https://eur-lex.europa.eu/eli/reg/2016/679/oj
- https://www.w3.org/TR/WCAG22/
- https://owasp.org/www-project-application-security-verification-standard/

### Shared Drive backlog
- https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

End of specification.

## Execution Handoff — Pending (2026-12-05)

Status: PENDING. The web app, API, admin console and first production release are delivered and independently verified; the task cannot be marked completed because the iOS App Store submission and several integrations are externally blocked.

**Verified (2026-12-05):**
- Production https://openpride.run revision `5c52b73` (merge of PR https://github.com/open-group-ai/openpride/pull/1, develop → main); dev https://dev.openpride.run revision `6438b14`. Migrations 0001–0003.
- PR #1 CI green (CodeQL actions + javascript-typescript, affected build/typecheck/test); 0 open code-scanning alerts after SSRF guard (`apps/api/src/lib/safeFetch.ts`), global rate limiting and two ReDoS fixes (`lib/security.ts` slugify, `ai/agents.ts` intent fallback). Alert #67 dismissed as false positive with justification.
- API tests 21/21 (targeted, local Postgres). Dev signed-in E2E 28/28. Production signed-in E2E 28/28 with two temporary QA accounts, deleted afterwards (Passport privacy/share/revoke, plan_weekend workflow with confirmation, idempotent replay and receipt, private plans, revocable invites, votes, ICS, creator_campaign → provider_unavailable, admin 403 for non-admins, export, AASA).
- Production browser checks at 1440px and 390px on landing, discover, news, community, resources, event, cities, organizations, signin, concierge: HTTP 200, 0 console errors, no horizontal scroll. Production contains no demo data (only a real OpenParty import, `is_demo:false`); Cities page shows the honest empty state.
- iOS (`openpride-ios` develop `0f20ded`): 32/32 XCTest on mac128.
- Evidence: https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-05-first-production-release.md · feature index https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md
- QA records (NSVX › openpride.run): Homepage/LandingPage https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks · Web App https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks · iOS app https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks

**Outstanding / blocked:**
1. iOS App Store submission (OP-IOS-001) — externally blocked. The App ID and App Store provisioning profile for `run.openpride.app` (team 4W6N6K8TQ9) do not exist; submission goes through the authorized release owner (Boss) only. Next: create the App ID + profile, archive on mac128 (primary; Mac48 overflow only), hand the build to the release owner, then verify universal links on device.
2. OpenParty write capabilities (RSVP, tickets, waitlist, webhooks, organizer publish) — unavailable until OpenParty exposes a scoped contract; imported events hand off to OpenParty and never report local RSVP success.
3. OpenMedia account linking / social publishing / creator campaigns — not configured (health only). Needs a consented, scoped OpenMedia integration.
4. Monetization (Pride Plus / Organizer Pro / Business) — no approved payment provider; nothing is on sale.
5. Production launch content: no verified pilot city yet; needs partner inventory and human verification.

**Next steps:** resolve 1 with the release owner; resume follow-on OP-EVO-2026-12-05-01 for 2–5. Do not repeat the App Store attempt without the App ID/profile.

### Addendum (2026-12-05, follow-on second pass)
The iOS app moved to `a723de4` (47/47 XCTest on mac128) with the shared-passport viewer, add-to-plan, iPad layout and screenshots, and event-time-zone parity. Production is now `2ea4dce`. The App Store blocker is unchanged: the App ID and App Store provisioning profile for `run.openpride.app` are missing, and submission goes through the authorized release owner only.

### Addendum (2026-12-05, iOS signing prerequisites resolved)
OP-IOS-001 has moved from "missing App ID/profile" to "ready for Boss":
- Created through the App Store Connect API (key S77HL65NM4; authorized by the global CLAUDE.md "App Store Connect setup"):
  - bundle ID `run.openpride.app` (resource FTB5FTH238) with the ASSOCIATED_DOMAINS capability;
  - App Store profile "GrupoOpen AppStore openpride" (S493K3DUT5, UUID 98d33afc-38d9-450c-acef-75a5d448ae17, ACTIVE, expires 2027-10-26), using distribution certificate 4Q2S89ZV93, whose key is in mac128's ci-signing keychain.
- Built a signed Release archive on mac128 from `openpride-ios` develop `a723de4`: version 1.0.0, build 202612050002.
  - `~/OpenPride-build/OpenPride-202612050002.xcarchive` and `~/OpenPride-build/OpenPride-202612050002.ipa` (sha256 aa65849876b74355061aa68a7ff2f5d87a6c4fd5f6aaac66422cb6adadea990b).
  - Signature verified (`codesign --verify --deep --strict`): Apple Distribution, team 4W6N6K8TQ9, entitlements applinks:openpride.run and applinks:dev.openpride.run, `beta-reports-active` true.
- Note: `xcodebuild -exportArchive` re-signing fails over SSH because the ci-signing keychain isn't in the default search list. The IPA was packaged from the already-signed archive (Payload zip) rather than changing global keychain settings.
- Remaining, through Boss only:
  1. Create the App Store Connect app record for `run.openpride.app`. Apple's API cannot create app records; it needs the App Store Connect web UI. Name, SKU, primary language pt-PT.
  2. Upload the IPA (altool or Transporter with the ASC API key).
  3. Complete the App Privacy, age rating and review information, with the reviewer demo account per the global AGENTS.md demo-account rules.
  4. Submit for App Review and verify Apple received it.
- Boss runs on the master host, which is offline (last seen about 165 h ago), so nothing was uploaded or submitted.
