# OpenPride — Autonomous product evolution, trusted discovery and cross-platform delivery

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T16:46:48Z
DONE: Submitted Apple build 202612160001 with updated notes and simulator recording. Submission readback returned WAITING_FOR_REVIEW. Play accepted bundle 5 into an edit. Production 82f5e766a4e2 passed readiness with 49 migrations.
NEXT: Recheck the Apple decision and retry Play validation after publisher permissions change.
BLOCKER: Physical evidence acceptance and steward approval remain outstanding. Play validation and commit returned 403.
REF: https://github.com/open-group-ai/openpride/pull/459 https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/446 https://github.com/open-group-ai/prompts/pull/46 https://github.com/open-group-ai/openpride/pull/221 https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-13.md https://github.com/open-group-ai/openpride-ios/pull/20 https://github.com/open-group-ai/openpride-android/pull/15 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/36 https://github.com/open-group-ai/index-openpride/pull/5 https://github.com/open-group-ai/docs-openpride/pull/4 https://github.com/open-group-ai/openpride/pull/225 https://github.com/open-group-ai/openpride/pull/227 https://github.com/open-group-ai/openpride/pull/229 https://github.com/open-group-ai/openpride-ios/pull/22 https://github.com/open-group-ai/openpride-android/pull/17 https://github.com/open-group-ai/docs-openpride/pull/5 https://github.com/open-group-ai/docs-dev-openpride/pull/13 https://github.com/open-group-ai/index-openpride/pull/6 https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-16-openpride-pride-agent-supply-engine-and-cross-platform-modernization.md https://github.com/open-group-ai/openpride/pull/376 https://github.com/open-group-ai/openpride/pull/377 https://github.com/open-group-ai/openpride/pull/378 https://github.com/open-group-ai/openpride/pull/379 https://github.com/open-group-ai/openpride/pull/381 https://github.com/open-group-ai/openpride/pull/382 https://github.com/open-group-ai/openpride/pull/383 https://github.com/open-group-ai/openpride/pull/384 https://github.com/open-group-ai/openpride/pull/385 https://github.com/open-group-ai/openpride/pull/386 https://github.com/open-group-ai/openpride/pull/387 https://github.com/open-group-ai/openpride-ios/pull/33 https://github.com/open-group-ai/openpride-android/pull/28 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/111 https://github.com/open-group-ai/prompts/pull/39 https://github.com/open-group-ai/openpride/pull/389 https://github.com/open-group-ai/openpride/pull/390 https://github.com/open-group-ai/openpride/pull/391 https://github.com/open-group-ai/openpride/pull/392 https://github.com/open-group-ai/openpride/pull/393 https://github.com/open-group-ai/openpride/pull/394 https://github.com/open-group-ai/openpride/pull/395 https://github.com/open-group-ai/openpride/pull/396

## Current delivery brief — 2026-12-13

**Task identity: OP-EVO-2026-12-10-01. Reuse this permanent task.** This brief refreshes its remaining priorities and acceptance criteria for the requested autonomous product evolution. Preserve the original requirements and evidence below; do not create another umbrella task or repeat already delivered functionality. The current default-branch handoff is the starting point. Read related transcripts only if it does not answer a concrete implementation question.


### Full queue and fresh review supplement — 2026-12-13

**Review recorded 2026-12-13T08:30:40Z.** Reuse this permanent main task and preserve its implementation owner. This requirements refresh retains the owner's DONE/NEXT/BLOCKER checkpoint and all earlier requirements. It does not release the active lease or authorize a second concurrent implementation. The default branch was confirmed as **develop**. All 68 directory entries were reviewed: one index and 67 task files, comprising **61 pending, 5 active and 1 completed**; therefore **66 unfinished task files** are in scope. The directory was reread before publication with no membership or blob changes.

#### Mandatory same-run execution and completion

Deliver this main task **and every pending OpenPride task under the app repository's default-branch `prompts/tasks/` in the same execution run**. Include unfinished active or blocked work when its ownership and dependencies permit. The inventory below is a discovery snapshot, never a frozen scope limit.

1. Refresh the repository metadata, complete flat task listing, task headers, relevant open Issues/feature requests and PRs at run start. Preserve existing completed work. Read the selected task's full requirements and latest handoff; read a transcript only to resolve a concrete unanswered implementation question.
2. Order the queue by dependencies, severity and user value. Reconcile production/release foundations and confirmed P0/P1 privacy, content, link and intent defects first; then usable real event supply, organizer connections and private planning; then native/shared-extension delivery and remaining accessibility, UX and commercial work. Source fixes already delivered require evidence reconciliation, not automatic reimplementation. Begin independent prerequisites when a provider or store gate blocks the current task.
3. Claim, implement, verify through permitted checks, and update **one task at a time in its own permanent GitHub file**. Claim ready unowned work with the current SHA and a unique session owner, then read back ownership. Four older tasks below have `OWNER: legacy-unconfirmed`; the main task has an explicit active owner. Confirm prior execution stopped before takeover. An old timestamp or an unassigned PR does not establish that fact. Preserve live work and continue independent ready tasks.
4. Keep the original acceptance criteria, source IDs and references in each task. Where one fix satisfies several tasks, finish the selected task and reconcile the other files sequentially against the same concrete evidence. An umbrella checklist, PR merge, or implemented source alone cannot close every child task.
5. For a blocked task, record the exact unmet prerequisite, current evidence, recovery attempted, responsible dependency, retry trigger and next action in that task; release its claim as the lifecycle requires, and immediately continue the next independent task. Provider grants, Apple review, Play setup, shared-extension publication or a future measurement window must not stop independent implementation.
6. Before closing the run, re-enumerate the **entire current queue**, including tasks added while working, reread remaining requirements at source, and complete every actionable task. Reconcile final ownership and per-task delivery evidence. The overall goal can be blocked only when every unfinished requirement depends on a specific external change and the canonical external-blocker conditions are satisfied. Never mark waiting review/device/provider evidence as passed.
7. Use current canonical implementation checks and release gates: focused incremental checks and required self-hosted CI/external gates, with no agent QA, delegated QA, smoke-test sessions, walkthroughs or full builds/test suites. Preserve authorized release sequencing and production data. Keep 50–100-word execution checkpoints; replace DONE/NEXT/BLOCKER instead of growing another execution log.

**Run acceptance:** all current actionable tasks have their own verified delivery and updated state; each remaining dependency is recorded in its own task with a precise retry condition; no task disappears from scope because it is old, overlaps the main task, or belongs to another client. Verify the final queue from GitHub after the last write.

#### Current evidence that supersedes older preparation snapshots

- **Issues and ongoing changes.** No open ordinary GitHub Issues or feature-request Issues were returned across [openpride](https://github.com/open-group-ai/openpride/issues), [index-openpride](https://github.com/open-group-ai/index-openpride/issues), [openpride-ios](https://github.com/open-group-ai/openpride-ios/issues), [openpride-android](https://github.com/open-group-ai/openpride-android/issues), [openpride-chrome-extension](https://github.com/open-group-ai/openpride-chrome-extension/issues), [docs-openpride](https://github.com/open-group-ai/docs-openpride/issues) and [docs-dev-openpride](https://github.com/open-group-ai/docs-dev-openpride/issues). Existing finding IDs remain the source issue identifiers. [Web release PR #234](https://github.com/open-group-ai/openpride/pull/234) and [Android PR #18](https://github.com/open-group-ai/openpride-android/pull/18) were open at review; reconcile their exact state and candidate artifacts before duplicating work. [Store-promotion PR #27](https://github.com/open-group-ai/openpride/pull/27) remains draft and conditional on a real public listing. These are PRs, not ordinary Issues.
- **Production metadata.** Read-only Remote Desktop Commander inspection through Mac48 and strict pinned SSH authenticated as ubuntu on prod-n-r. The API and worker systemd units were active; `/srv/openpride/prod/current` resolved to `/srv/openpride/prod/releases/20261213050029-8028da643509`, with revision `8028da643509` and build timestamp `2026-12-13T05:00:29Z`. The production listener was 127.0.0.1:29901 and disk usage 10%. This establishes host/release metadata, not new functional or device acceptance. The [release record](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md) contains the owner's artifact, backup, migration and required-gate evidence.
- **Development and release repair.** The live nginx configuration still routes dev.openpride.run to 127.0.0.1:29911, but no matching listener, development unit or development directory was observed. Reconcile the route with authorized isolated non-adult development infrastructure before claiming development delivery. Keep development off the production-only fleet. Inspect [deployment helper](https://github.com/open-group-ai/openpride/blob/develop/deploy/deploy.sh), [CI](https://github.com/open-group-ai/openpride/blob/develop/.github/workflows/ci.yml), [nginx documentation](https://github.com/open-group-ai/openpride/blob/develop/deploy/nginx/README.md) and [app instructions](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md): the helper still defaults to the old ogp host, performs a full rebuild and unconditional seed, and removes releases; CI seals release artifacts only when both API and web changed. Acceptance is exact artifact promotion for API-only, web-only and combined changes, verified compatible unchanged artifacts, correct host routing, guarded migrations, preserved live data/backups/rollback and current flat-task instructions. Correct or retire obsolete paths so they cannot bypass those gates. Reconcile the observed active [legacy QA timer](https://github.com/open-group-ai/openpride/blob/develop/deploy/systemd/openpride-qa.timer) with the current no-agent-QA policy without treating it as a required gate.
- **Product and connector baseline.** The December 13 [engineering release record](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-13-trusted-discovery.md) reports zero qualifying upcoming Lisbon events, represented categories, accountable stewards and reviewed enabled sources. Recheck that dated aggregate; seventeen resources and development fixtures do not meet the existing launch gate. Private alerts, source-bound confirmations, organizer review, member-read MCP and shared-extension capture already have delivery evidence. Calendar/Eventbrite adapters exist but need specific organizer grants; OpenParty discovery and OpenMedia health do not prove writes/account-linking contracts. Advance authentic supply and useful source maintenance instead of duplicating those implementations.
- **Native and store baseline.** The release record distinguishes newer iOS main from the older rejected review binary and signed Android versionCode 3 from Play distribution; Android PR #18 proposes versionCode 4. Read each store's current state and exact artifact before acting. Reassess access through authorized recovery paths, including the current simulator fallback rule when applicable; honor an actual provider-specific evidence requirement if it remains in the live thread. Mac128 was listed offline, while Mac48 was reachable; device access alone does not authorize a different build runner. Chrome delivery remains in the [single shared extension](https://github.com/open-group-ai/open-group-ai-chrome-extension), with no individual OpenPride listing.

#### Product-task inventory and ownership

The main task coordinates the run. Execute the underlying task requirements in the dependency order above, honoring the current owner of each file.

| Task | Reviewed status | Reviewed owner |
| --- | --- | --- |
| [2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md) | pending | none |
| [2026-12-05-openpride-city-graph-and-privacy-first-evolution](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) | pending | none |
| [2026-12-06-openpride-autonomous-product-evolution](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-06-openpride-autonomous-product-evolution.md) | active | legacy-unconfirmed |
| [2026-12-06-openpride-trusted-local-planning-and-partner-connectors](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md) | active | legacy-unconfirmed |
| [2026-12-07-openpride-app-review-and-private-group-planning](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-07-openpride-app-review-and-private-group-planning.md) | active | legacy-unconfirmed |
| [2026-12-07-openpride-cross-platform-discovery-android-chrome](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-07-openpride-cross-platform-discovery-android-chrome.md) | pending | none |
| [2026-12-08-openpride-day-of-companion-offline-transit](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-08-openpride-day-of-companion-offline-transit.md) | pending | none |
| [2026-12-09-openpride-guideline-2-1-and-accessible-discovery](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-09-openpride-guideline-2-1-and-accessible-discovery.md) | pending | none |
| [2026-12-09-openpride-online-and-hybrid-event-access](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-09-openpride-online-and-hybrid-event-access.md) | active | legacy-unconfirmed |
| [2026-12-09-openpride-recurring-events-and-private-series-follows](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-09-openpride-recurring-events-and-private-series-follows.md) | pending | none |
| [2026-12-10-openpride-ios-review-resubmission-and-local-discovery](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-10-openpride-ios-review-resubmission-and-local-discovery.md) | active | codex-01a26d4b-ab0d-71e0-8c44-e2e76a652b46-0505 |

The following 55 finding/report task files were pending. Their original IDs and detailed acceptance evidence remain authoritative in each file and its referenced source. This grouping is an initial dispatch aid; verified severity and dependency changes take precedence.

#### Current report and shared source, privacy and intent correctness

- [qa-20261209-op-and-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-and-003.md) — pending.
- [qa-20261209-op-ext-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ext-002.md) — pending.
- [qa-20261209-op-ios-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ios-001.md) — pending.
- [qa-20261209-op-ios-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ios-002.md) — pending.
- [qa-20261209-op-ios-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ios-003.md) — pending.
- [qa-20261209-op-lp-006](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-lp-006.md) — pending.
- [qa-20261209-op-web-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-001.md) — pending.
- [qa-20261209-op-web-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-002.md) — pending.
- [qa-20261209-op-web-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-003.md) — pending.
- [qa-20261209-op-web-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-004.md) — pending.
- [qa-openpride-2026-12-13](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-2026-12-13.md) — pending.
- [qa-openpride-and-20261211-02](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-and-20261211-02.md) — pending.
- [qa-openpride-ext-20261211-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-ext-20261211-01.md) — pending.

#### Product supply, integrations and continuity

- [qa-op-evo-005](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-005.md) — pending.
- [qa-op-evo-008](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-008.md) — pending.
- [qa-op-evo-019](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-019.md) — pending.
- [qa-op-evo-2026-12-08-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-2026-12-08-01.md) — pending.
- [qa-op-evo-2026-12-09-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-2026-12-09-01.md) — pending.
- [qa-op-evo-2026-12-09-02](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-evo-2026-12-09-02.md) — pending.
- [qa-op-lp-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-lp-001.md) — pending.
- [qa-op-web-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-web-004.md) — pending.
- [qa-op-web-016](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-web-016.md) — pending.

#### iOS, Android and shared extension delivery

- [qa-20261209-op-and-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-and-001.md) — pending.
- [qa-20261209-op-and-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-and-002.md) — pending.
- [qa-20261209-op-and-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-and-004.md) — pending.
- [qa-20261209-op-and-005](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-and-005.md) — pending.
- [qa-20261209-op-ext-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ext-001.md) — pending.
- [qa-20261209-op-ext-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ext-003.md) — pending.
- [qa-20261209-op-ext-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ext-004.md) — pending.
- [qa-20261209-op-ios-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-ios-004.md) — pending.
- [qa-20261210-op-ios-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-ios-001.md) — pending.
- [qa-op-ios-005](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-ios-005.md) — pending.
- [qa-op-ios-017](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-op-ios-017.md) — pending.
- [qa-openpride-and-20261211-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-and-20261211-01.md) — pending.
- [qa-openpride-ios-20261211-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-ios-20261211-01.md) — pending.
- [qa-openpride-ios-20261211-02](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-ios-20261211-02.md) — pending.
- [qa-openpride-ios-20261211-03](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-ios-20261211-03.md) — pending.
- [qa-openpride-ios-20261211-04](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-ios-20261211-04.md) — pending.

#### Landing, web and remaining experience

- [qa-20261209-op-lp-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-lp-001.md) — pending.
- [qa-20261209-op-lp-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-lp-002.md) — pending.
- [qa-20261209-op-lp-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-lp-003.md) — pending.
- [qa-20261209-op-web-006](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-006.md) — pending.
- [qa-20261209-op-web-007](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-007.md) — pending.
- [qa-20261209-op-web-009](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-009.md) — pending.
- [qa-20261209-op-web-010](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-010.md) — pending.
- [qa-20261210-op-lp-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-lp-001.md) — pending.
- [qa-20261210-op-lp-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-lp-002.md) — pending.
- [qa-20261210-op-lp-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-lp-003.md) — pending.
- [qa-20261210-op-web-001](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-web-001.md) — pending.
- [qa-20261210-op-web-002](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-web-002.md) — pending.
- [qa-20261210-op-web-003](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-web-003.md) — pending.
- [qa-20261210-op-web-004](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-web-004.md) — pending.
- [qa-20261210-op-web-005](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261210-op-web-005.md) — pending.
- [qa-openpride-lp-20261211-01](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-lp-20261211-01.md) — pending.
- [qa-openpride-lp-20261211-02](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-lp-20261211-02.md) — pending.

The sole completed file, [QA-20261209-OP-WEB-008](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-web-008.md), stays completed unless new evidence establishes a regression. Refresh counts and states at execution time.

### Authority, scope and current baseline

Follow the current [Open Group AGENTS.md](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md), [CLAUDE.md](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md), and [OpenPride product rules](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md). The current central lifecycle, no-agent-QA policy, shared-extension policy, fleet roles and release gates supersede historical folder moves, per-app extension publication, exploratory sessions, agent walkthroughs and full-suite commands retained below. Keep one flat file, claim with fresh SHA and unique owner before implementation, and confirm ownership on the default branch. Coordinate with legacy-owned work; never infer that its owner stopped from an old timestamp.

OpenPride remains a public, non-adult LGBTQ+ community and lifestyle platform for people and allies, with local discovery and Pride Concierge as the core. Evolve the product first, meaningful integrations second, and the landing page, web app, native iOS, native Android and shared Chrome experience third; fix user-harming defects throughout. Essential discovery, support and privacy remain accessible. Never infer sensitive identity, require orientation or pronoun disclosure, expose private membership or precise private locations, or introduce dating/adult data.

| Reviewed evidence | Delivery implication |
| --- | --- |
| [Current web default revision](https://github.com/open-group-ai/openpride/commit/7259dbf00ae2e0cb1bddfb05891bfbc64e13c9ed), [Google Calendar import PR #204](https://github.com/open-group-ai/openpride/pull/204), [member MCP PR #207](https://github.com/open-group-ai/openpride/pull/207), [release PR #208](https://github.com/open-group-ai/openpride/pull/208) | Preserve Google Calendar read-only organizer import, public discovery/MCP, consented member:read tokens, private plans, capture, series and saved searches. The prior handoff records production ccd43802df57, migration 0034 and its backup; this preparation did not reverify live deployment. |
| [Capability registry](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/integrations.ts) | Source implements Calendar/Eventbrite imports but live grants are separate. OpenParty has public discovery/handoff, while authenticated RSVP/tickets/waitlist/webhooks/publication are unavailable in the registry. OpenMedia health does not prove account linking or campaigns. Apple services and payments require configuration. |
| [Open PR #210](https://github.com/open-group-ai/openpride/pull/210) and [immutable development report](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md) | Reported 13 December findings are unmerged source evidence at publication preparation, not a fresh production audit. Preserve each ID, timestamp, environment, evidence and unresolved state. Reconcile conflicts with earlier completion claims using current source and required gates. |
| [Draft PR #27](https://github.com/open-group-ai/openpride/pull/27), source ID OP-LP-002 | Reuse store-promotion work only after the exact public listing is available. A draft, upload or review receipt does not establish public availability. |
| Open issue inventory | No standalone open GitHub Issues/feature-request Issues were returned across the seven OpenPride repositories during this review. The actionable source IDs are the canonical task findings and PR #210; do not invent Issue numbers. |

### Priority 1 — Deliver a trustworthy path from intent to participation

The next product slice must let a person find something suitable, understand the evidence, create a private plan, receive a consented update, and recover when plans change. Extend the existing workflows instead of creating another chat interface.

- Preserve city, dates, price, family-friendly, alcohol-free, accessibility and attendance-format constraints as independent structured facts. Unknown is not confirmed. For a Porto request, never silently return Lisbon; widening geography, dates or moving online requires an explicit choice. Explanations must agree with event fields in both AI and deterministic modes.
- Make empty discovery useful with one clear primary next action: widen one condition, see reviewed resources, opt into online choices, or create a private saved-search alert. Keep a sourced result or honest alternative reachable within two choices. Reuse existing saved searches and series follows.
- Connect compare (up to three), private plan, recurring dates, change history and cancellation recovery. Recheck source revision, eligibility and capacity before an action. A retry or rescheduled occurrence must not duplicate a plan entry, calendar item or reminder. Cancelled events must not offer a new attendance/calendar commitment; handle updates to an existing subscription truthfully.
- Make Concierge interpret intent, show an editable proposal, use scoped tools, execute authorized actions and return a persisted receipt. Include progress, cancellation, recovery and concise reasons when unavailable. Code owns permissions, scheduling, capacity, privacy and state transitions. Keep writes, invitations and draft tools off MCP until separately designed and explicitly authorized; preserve the current read-only member contract.
- Build on City Launch Studio to help an organizer turn one rights-cleared source or poster into a reviewed event with dates, zone, price, access facts and revision history. Preview, deduplicate, approve, import, reconcile, withdraw and recover without inventing inventory.
- Research current Meetup, Eventbrite and LGBTQ+ discovery approaches using primary sources; turn the findings into a short, ranked backlog tied to successful planning, organizer time, retention and cost per completed action. Distinguish measured outcomes from hypotheses. Use aggregate, consent-respecting metrics; never export individual demand or infer identity.

**Acceptance:** one coherent discovery-to-private-plan journey works through shared contracts on every affected client; constraint preservation, empty results, source changes, revoked consent, duplicate retries and cancellations have explicit outcomes. The source findings below remain traceable until delivered evidence resolves them.

### Priority 2 — Expand real provider connections

1. **Activate existing supply integrations.** Obtain or reuse organizer-authorized Google Calendar and Eventbrite grants through approved flows. Complete a selected-calendar/event preview, reviewed import, update, cancellation and revocation; retain provenance, rights and minimal data. Preserve pagination, incremental sync, invalid-cursor recovery, recurrence/DST handling and privacy exclusions. Do not reimplement the already shipped Calendar adapter or describe configuration-only work as a new feature.
2. **Launch authentic local supply.** Reuse the retained Lisbon gate and [Agenda Cultural source](https://dados.cm-lisboa.pt/dataset/agenda-cultural-de-lisboa). Confirm reuse/attribution and steward accountability before activation. The existing gate remains 8 genuine upcoming events within 30 days across 3 categories, 5 verified entities, 2 independent sources, 90% provenance, 1 steward and zero critical issues. Synthetic/demo activity never counts. Historical empty-inventory counts are not current measurements.
3. **Add useful shared-provider actions.** Recheck [OpenParty #365](https://github.com/open-group-ai/openparty/pull/365) and [OpenMedia #720](https://github.com/open-group-ai/openmedia/pull/720). Deliver the highest-value currently supported contract beyond discovery/health, with scoped authorization, revocation, signed lifecycle events, replay protection, idempotency, readback and compensation. Prefer event participation or organizer publication over broad integration catalogs. Keep unsupported actions unavailable and provide an accurate source-page handoff; no cross-app database access.
4. **Finish practical connections.** Reuse licensed transit, consented maps/calendar handoff, Apple sign-in and notifications only after actual prerequisites are met. Show last-success/freshness, status and recovery in secure /admin. Do not show a provider as connected merely because its health endpoint returns 200.
5. **Make agent access coherent.** Add a visible “Agents – Start here!” entry and a useful human /agents page while preserving machine guides and schemas. Synchronize /AGENTS.md, /llms.txt, /llms-full.txt, /openapi.json, /api/docs, /mcp and supported agent cards with public and member:read behavior. Describe auth/errors truthfully; never advertise unsupported OAuth. Fix invalid resource metadata and consent bookkeeping when one of several tokens is revoked. Continue central inference budgets and deterministic fallback; Connect AI stays separate from funded inference.

**Acceptance:** each enabled provider has a real consent/configuration record and a successful bounded import/action with update/revoke evidence, while missing grants remain explicit per-dependency blockers. At least one meaningful new provider capability advances beyond its current status when an authorized contract is available. If all such extensions are externally blocked, record the exact owner and retry trigger and complete independent product work.

### Priority 3 — One coherent experience across platforms

- **Landing and web:** concise, visual, accessible pages with one primary action per state; authentic licensed community imagery and accurate official branding; clear city/date discovery, agent entry and source confidence. Correct SEO language/title/description across static routes, raw category keys, null metadata, repeated carets, sticky overlap, clipping and modal dismissal/focus. Preserve a sound design system instead of adding unrelated redesign.
- **Native iOS:** extend existing SwiftUI discovery, private planning, series/follows, online/hybrid badges, pricing and cancellation continuity. Fix readable language/place labels and Dynamic Type empty/retry states. Preserve bundle/signing and older-client compatibility. Reconcile the exact current Apple request and existing response draft under one release owner.
- **Native Android:** move beyond the current limited companion shell using shared APIs for useful city/date/price/access filters, Concierge/private planning, compare and account recovery. Show paid/unknown prices and online/hybrid formats consistently. Fix search/clear/IME behavior, flavor-specific App Links, Link Policy parity and noninteractive wrapping status badges. Preserve package/signing and use the shared Play publisher.
- **Chrome:** deliver OpenPride in [the single shared extension](https://github.com/open-group-ai/open-group-ai-chrome-extension), following its [module/release conventions](https://github.com/open-group-ai/open-group-ai-chrome-extension/blob/develop/README.md). Port reusable capture behavior from [the legacy repository](https://github.com/open-group-ai/openpride-chrome-extension) into its app module. Keep user-initiated active-tab capture, app-specific access boundaries, clear destination/receipt and minimal permissions; do not add background collection or store member sessions/tokens. Cover EN, es, es-ES, es-419, pt-PT and pt-BR. Replace OP-CHR-001's standalone-listing dependency with the shared release dependency; never create or publish an individual OpenPride extension.
- **All surfaces:** light/dark modes, automatic/manual language choice, reduced motion, keyboard/screen-reader access, readable large text, native behavior and usable mobile controls. Define correct loading, empty, offline, expired, denied, cancelled, error and rate-limit states. Keep demo/dev information out of production and store badges tied to verified public listings.

### Source findings and measurable acceptance

The following are source finding IDs, not numbered GitHub Issues. All twelve new rows are reported on 2026-12-13 in PR #210; their original timestamps, proof and environments remain in the linked immutable source. P1 safety/constraint problems come before P2 contract/UX work and P3 polish.

| Priority | Source ID and full reference | Required result |
| --- | --- | --- |
| P1 | [QA-OPENPRIDE-WEB-20261213-01](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-01) | Enforce shared public-link policy server-side and before client handoff: private/reserved/onion/credential/meeting destinations create no draft, outbound fetch, model input or success receipt. Revalidate every redirect and resolved address when fetching; retain valid-link behavior. The report establishes acceptance/storage behavior, not a demonstrated SSRF exploit. |
| P1 | [QA-OPENPRIDE-CHROME-EXTENSION-20261213-01](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-chrome-extension-20261213-01) | OpenPride capture is available through the shared extension with locale, environment and link-policy parity and no individual listing. |
| P2 | [QA-OPENPRIDE-WEB-20261213-03](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-03) | Agent metadata, auth/errors and actual scopes agree; revoking one token does not falsely record complete revocation while other grants remain active. Revoke-all/deletion ends remaining access. |
| P2 | [QA-OPENPRIDE-WEB-20261213-02](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-02) | Supported categories have localized labels and safe fallback; no raw translation keys. |
| P2 | [QA-OPENPRIDE-WEB-20261213-04](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-04) | Agent access uses precise localized revoke copy and a readable, copyable endpoint without overflow. |
| P2 | [QA-OPENPRIDE-HOMEPAGE-20261213-01](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-homepage-20261213-01) | First HTML and browser titles/descriptions match locale and route, including static pages. |
| P2 | [QA-OPENPRIDE-WEB-20261213-05](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-05) | Dialog Escape dismissal and return of focus are reliable. |
| P2 | [QA-OPENPRIDE-WEB-20261213-06](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-06) | Each select renders one clear indicator in affected browser/native-webview themes. |
| P2 | [QA-OPENPRIDE-WEB-20261213-07](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-07) | Cancelled events offer no new calendar commitment or empty action card; missing atmosphere is omitted or honestly marked unknown. |
| P3 | [QA-OPENPRIDE-WEB-20261213-08](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-web-20261213-08) | Navigation and actions remain reachable, invite text is readable, theme/language switching is clear and consented telemetry handles navigation without duplicate events. |
| P3 | [QA-OPENPRIDE-ANDROID-20261213-01](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-android-20261213-01) | Status pills are noninteractive, accessible and wrap at large font scale. |
| P3 | [QA-OPENPRIDE-IOS-20261213-01](https://github.com/open-group-ai/openpride/blob/e9745e842d7f67e7dac232f21b3ee75cb74d9883/prompts/tasks/qa-openpride-2026-12-13.md#qa-openpride-ios-20261213-01) | Retry/empty states remain readable without clipping at Accessibility Dynamic Type sizes. |

Also reconcile repeated P1 [QA-20261209-OP-LP-006](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-20261209-op-lp-006.md) (Porto/constraint accuracy) and [QA-OPENPRIDE-LP-20261211-02](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/qa-openpride-lp-20261211-02.md) (agent discoverability), plus the older native and capture IDs retained in §5. Review all five original [findings sources](https://github.com/open-group-ai/prompts/blob/main/findings/README.md): [homepage](https://github.com/open-group-ai/prompts/blob/main/findings/openpride.run/homepage.md), [web](https://github.com/open-group-ai/prompts/blob/main/findings/openpride.run/web.md), [iOS](https://github.com/open-group-ai/prompts/blob/main/findings/openpride.run/ios.md), [Android](https://github.com/open-group-ai/prompts/blob/main/findings/openpride.run/android.md), [Chrome](https://github.com/open-group-ai/prompts/blob/main/findings/openpride.run/chrome-extension.md). Historical P0 content/publication controls stay required; don't reopen all previously fixed rows without new evidence. Keep original IDs/dates and link each fix or precise external dependency in its existing flat task.

### Delivery, infrastructure and handoff acceptance

- Use focused incremental changes and [required self-hosted CI](https://github.com/open-group-ai/openpride/blob/develop/.github/workflows/ci.yml). No new agent QA sessions, delegated QA, exploratory passes, smoke tests or walkthroughs; required CI and independently enforced external/provider gates still apply. Do not run full builds/test suites or invent verification evidence.
- Use current fleet inventory, actual hostname, workloads, capacity and trusted SSH pins before choosing a host. Read-only Remote Desktop Commander inventory during this preparation found the device labelled runners-3 identifying as cache-eu-01 and runners-6 as app-adult-eu-01; their labels are stale. No OpenPride live inspection or deployment was established by those reads. Keep all OpenPride activity on authorized non-adult infrastructure. Current central routing identifies prod-n-r; verify it before changes. Mac128 was listed offline, so native capacity needs a fresh check.
- Preserve production data, migrations, signing, rollback, backups and leases. Deliver through feature PR → develop → main → production under standing authorization, exact-artifact release ownership and current gates. Record actual commits, required check results, live release receipts and native/store status separately. No fake success, silent fallback spending, badges for unapproved listings or production claims based only on source.
- Keep /admin secure and useful for source review, rights expiry, import failures, consent/audit records, bounded retries, moderation and coarse analytics. Reuse OVH, established DNS/mail, shared Drive and group services; this task does not authorize a fleet migration.
- Update [feature index](https://github.com/open-group-ai/index-openpride), [public documentation](https://github.com/open-group-ai/docs-openpride) and [engineering documentation](https://github.com/open-group-ai/docs-dev-openpride) with delivered behavior. Maintain truthful provider/store availability and complete supported demo roles in designated demo environments. Implement commercial capabilities transparently under current group policy, using sandbox funds for payment checks and preserving free essential access.
- Release ownership when stopping. Replace DONE/NEXT/BLOCKER with a concise current handoff instead of appending another execution log. Use pending while independent work remains; blocked only for precise external retry conditions. Completed requires applicable implementation, delivery and independently enforced requirements to be met. This preparation only publishes the handoff; no runtime fix or store release is claimed.
- For a genuinely external-only stop, apply the [Open Group /goal pause conditions](https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md#goal-conditions-and-external-blockers): record each external owner, evidence and retry trigger in the permanent task and available stop ledger, with one authorized deduplicated handoff via the established route. Never invent approval, repeatedly poll unchanged dependencies, or let an external blocker stop independent work.


## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride iOS resubmission and useful results in every city

**OP-EVO-2026-12-10-01 · PENDING · 10 December 2026 · openpride.run**

Recover the rejected iOS submission first. In parallel, give visitors a useful, truthful next step when their city has no listings. A person looking for a family-friendly, alcohol-free event in Porto should be able to see which conditions are confirmed, try another date or opt into online results, and privately ask to hear when a suitable listing appears. An organizer should be able to supply one verifiable listing once and maintain it across clients.

## 1. Release decision and scope

**Apple’s finding was Guideline 2.1, Information Needed — New App Submission.** The 6 December App Review notice asks for physical-device QA, a launch-to-use recording and six supporting answers. It calls for all seven in the App Store Connect reply and in App Review Information Notes. The general prevention tips appended to the notice are not separate findings. Avoid attributing the rejection to the news feed, a crash, payments, screenshots, minimum functionality or the subject of the community.

| Evidence checked 10 December, UTC | Implication |
| --- | --- |
| [Review submission](https://appstoreconnect.apple.com/apps/6843588720/appstore/reviewsubmissions/details/9bd085e2-b658-4928-9337-a9b94ac1e2a9) · [Version](https://appstoreconnect.apple.com/apps/6843588720/distribution/ios/version/inflight) | OpenPride 6843588720, bundle `run.openpride.app`, iOS 1.0.0, manual release. Submitted 6 December at 08:08:20Z. One submission in `UNRESOLVED_ISSUES`, one rejected item, version `REJECTED`. |
| [Attached binary source](https://github.com/open-group-ai/openpride-ios/tree/cade86cbe8bf8276482cddda582e95434abdc599) · [TestFlight](https://appstoreconnect.apple.com/apps/6843588720/testflight/ios) | Only build 202612060001, valid and unexpired. Internal review group exists with one tester in INVITED. No installation proved. Later SwiftUI work on develop is separate. Check the archive manifest against the actual binary. |
| Review detail readback | Guest and member notes are 235 characters. No review-detail attachment. AgendaLX claim already removed. The full Apple conversation requires a separate web check. No resubmission recorded. |
| Reviewer access | The dedicated fields matched the vault item. Production API login and logout both returned 200 with member role only. Confirm this on the installed binary. No IAPs or subscription groups in the catalog. Third-party content is declared. |
| Hardware | Mac48 is reachable through Remote Desktop Commander. Xcode CoreDevice and xctrace both list the paired iPhone and iPad as unavailable or offline. Mac128 was offline in that inventory. The last simulator results cannot satisfy Apple. |
| [Production readiness](https://openpride.run/readyz) · [Development readiness](https://dev.openpride.run/readyz) | HTTP 200 at `a193d49a89d1` and `e301e7bba3fd` respectively. Public production [events](https://openpride.run/api/v1/events), [places](https://openpride.run/api/v1/places) and [organizations](https://openpride.run/api/v1/organizations) returned empty arrays. [Resources](https://openpride.run/api/v1/resources) returned 17. Dev had two events. Never promise a populated city or require a nonexistent event to finish a walkthrough. |
| [News](https://openpride.run/api/v1/news) · [Sources](https://openpride.run/api/v1/news-sources) | Production returned 30 entries, 26 distinct normalized titles and 16 sources. Four entries matched two syndicated headlines flagged by QA. Dev reproduced four matches too. Treat this as a separate P0 product issue before recording. |

**Ownership.** The [7 December task](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/active/2026-12-07-openpride-app-review-and-private-group-planning.md) owns the Apple case. Resume it under one release owner. Use this task for the new verification, safety, discovery and QA work. Coordinate with [9 December recovery](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-09-openpride-guideline-2-1-and-accessible-discovery.md) and [distribution](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md). Acquire one app/version lock before changing Notes, tester access, builds or status. Reuse the [single working response](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-07-app-review-guideline-2-1-response-draft.md), corrected in [documentation PR 8](https://github.com/open-group-ai/docs-dev-openpride/pull/8). Record the same receipt against each linked task. Never start a second response or submission from an overlapping task.

### P0 · Get the correct build back into review

1. Read the latest thread and attachments in the existing main Chrome profile, in the background, without opening a second tab or interrupting work. Compare the selected version, build, release mode, reviewer materials and any later messages with the API. If already received for the intended build, capture the receipt and skip duplicate actions. If Apple has added a finding, record the exact text privately and add a corresponding focused regression.
2. Fix the public-content problem in §2. Check guest, member, moderation and deletion paths against production configuration. Check [support](https://openpride.run/support), [privacy](https://openpride.run/privacy), listing, screenshots, permissions, data disclosures, age rating, availability, contact details, backend uptime and sign-in from a fresh install. Distinguish a rendered page from an HTML shell. Secure real reviewed inventory or a legitimate repeatable alternative. Do not expose special review-only functionality, fabricated social proof or misleading listings.
3. For information-only recovery, retain the valid attached build if it passes and no verified replacement supersedes it. If the binary needs a fix or a newer release-ready build is due under group policy, use the same app and editable version train, increment the build, validate signing and capabilities, upload, wait for processing and verify the selected build. Validate backward compatibility with older clients. Only withdraw a superseded in-flight submission once its replacement is ready and policy requires it. Preserve any published version and manual release. Refresh every recording, instruction and screenshot affected by a build change. Keep unrelated rollout work out of the critical path.
4. Recheck physical device access through the authorized Macs or an approved real-device service supporting this exact candidate. Use the existing internal TestFlight group. Verify invite acceptance, installation and build in the device UI. Test the supported iPhone and iPad families on current public OS versions. Capture at least one real-device recording on the latest OS beginning with app launch. If no device is usable, document the required device connection, trust, installation and recording step precisely. Continue independent repairs. Do not submit incomplete evidence.
5. Capture an uninterrupted typical journey. Hide notifications, credentials and personal identifiers. Launch, browse as guest, inspect a sourced result, sign in, save and reopen a private plan when available, then demonstrate Concierge. With disposable, controlled accounts show registration, logout and login, creation of user content, reporting another test author’s post, blocking and the resulting state. Show deletion last, confirm session revocation and that the deleted account can no longer sign in. Preserve the reviewer login. Check staff receipt outside the video. Include any paid access if present. Keep footage, sample files and rights documents in restricted review channels. Verify playback and access from a clean reviewer context.
6. Complete the seven answers below in the corrected draft. Check the actual device labels and every capability. Remove all working instructions and placeholders. Save the complete information in Notes, reread it, then verify the thread has no duplicate reply and send one coherent response with the evidence. Verify delivery in the thread. Handle a timeout by reading state before any retry.
7. Correct the rejected item, use **Add for Review**, then **Resubmit to App Review** on the unresolved submission when available. Read back the app ID, version, attached build, submission ID, item state and server timestamp. A fresh `WAITING_FOR_REVIEW`, `IN_REVIEW` or later positive Apple receipt for the intended build meets the submission gate. Distinguish it from approval, release and store availability. If the state remains rejected, unresolved, processing or only ready to submit, keep OP-IOS-001 open and record the next action.

| Include in both places | Required verification |
| --- | --- |
| 1. Recording | Give a working evidence reference with device, OS, build, precise chapters and timestamps. Check that Apple can access it throughout review. |
| 2. Purpose and audience | Explain how LGBTQ+ people and allies discover community activities, news and support, check sources and make private plans. Describe actual coverage. |
| 3. Access and setup | Provide tested guest and member steps, valid credentials for each exposed role only in private Apple fields, and any required sample file. In the selected source, [My Life](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/MyLife/MyLifeScreen.swift) → [Privacy](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/MyLife/ProfileAndPrivacy.swift) contains blocks and deletion with DELETE. Another author’s [post menu](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/Community/PostViews.swift) offers report and block. [Pride Concierge](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/App/RootView.swift) is on the sparkles toolbar or iPad sidebar. Distinguish [Add to plan, internal RSVP and external links](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/Discover/EventDetailScreen.swift). |
| 4. Services | Verify actual auth and mail, OpenPride API, RSS publishers, maps and calendar, third-party registration, AI providers, purpose and data shared. Include [native photo/PDF intake](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/Organize/PosterIntakeScreen.swift) and web Studio handoff if accessible. Verify permission denial and failure paths. Do not describe unconfigured connectors as live. |
| 5. Territories | Confirm storefront availability and feature flags in App Store Connect. Explain EN, PT-PT and ES support, regional content availability and actual differences. |
| 6. Rights | Verify permissions for text, images, excerpts, feeds, samples and any regulated activity. Provide applicable authorization documents privately. Remove unsupported material. Public RSS access alone does not establish reuse rights. |
| 7. Purchases | Recheck catalog, price, paid gates and links. Explicitly state what can be purchased or that there are no IAPs. Distinguish organizer ticket sales from app subscriptions. |

Apple references · [Reply with evidence](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages/) · [Resolve and resubmit](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/manage-a-submission-with-unresolved-issues/) · [Submission changes](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/remove-a-submission-from-review/) · [Guidelines](https://developer.apple.com/app-store/review/guidelines/) · [TestFlight](https://developer.apple.com/testflight/)

## 2. Fix what reviewers and members will encounter

### Publication and community controls · P0

- Start at [feed ingestion](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/news.ts), [discovery](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/discovery.ts), [public routes](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/routes/public.ts) and [worker](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/worker.ts). Source approval, per-source GUID upsert and a cluster key exist. The summary pass selects already published items and can stop on a gateway error. The list orders individual records. Separate editorial eligibility from summarization.
- Add a reversible pre-publication decision on new and changed content. Recheck publisher rights, URL, headline, excerpt, media and generated text. Quarantine explicit material and ambiguous cases pending review. Preserve legitimate identity, culture, rights and health reporting. Test false positives in all three locales. Never use LGBTQ+ words as the reason to suppress an article. If AI fails, keep unreviewed items off public surfaces and continue serving approved items.
- Immediately review existing exposures using authorized moderation tools. Backfill in bounded, restartable batches with a dry run, counts and reason history. Keep source attribution, corrections and audit trails. Collapse syndicated copies using canonical URL and strong content similarity with a date window. Avoid merging unrelated stories on a weak title key. Keep alternative sources accessible and pagination stable. Recheck after editing, retraction, appeal, cache refresh and re-import.
- Prove enforcement on feed, article detail, related articles, city pages, search, summaries, notifications, agent responses and older mobile clients. Verify against the original QA cases plus clean controls, a failed classifier and duplicate retries. Require zero flagged exposures after refresh and one lead card per confirmed cluster. Ship a safe rollback that preserves holds.
- Restrict “Activity in your groups” to joined groups. Clearly label public suggestions for members with no groups. Add synthetic nonmember, removed, invited, blocked and moderator tests for hidden groups, pending joins, appeal and restoration. Verify nested organization listings honor visibility and demo rules. Confirm server-side report receipt, timely moderation, block enforcement across clients and account deletion/export. Treat unconfirmed access risks as tests, keep reproduction details private and fix any confirmed disclosure before release.

### Trustworthy search and actions · P1

- Reproduce the Porto example in EN, PT-PT and ES with and without inference. “Alcohol-free” describes the event, “free admission” describes the price. Parse each independently, preserve family-friendly and city constraints, and show unknown facts honestly. Build a table covering both together, negative phrases, paid events, unstated prices and empty results. Use the same structured filters for hero, Concierge, Discover and native clients. Diagnose why dev returned Basic mode. Report the actual mode and keep the rule-based path useful.
- Use a shared URL-policy test corpus for web, API, iOS, Android and MV3. Enforce public HTTPS only, reject local/private/reserved destinations, credentials, invitation and meeting links before storage, model processing or handoff. Preserve existing meeting-link protections, tracking stripping and understandable refusal. Revalidate at every server fetch and redirect. Confirm zero outbound traffic and no draft for refusals. Never send staging links to production.
- Trace the intermittent 403 through navigation, cookie lifetime, CSRF rollover, logout and multiple sessions. Preserve CSRF defenses. Reauthenticate safely, retain unsent input and reconcile writes before retrying. Map 429 to a dedicated localized rate-limit message, Retry-After and bounded backoff. Trace the 10 December 10:30–10:37 UTC dev Lisbon 500 using request IDs, DB timeouts and concurrent navigation. A later 200 does not close it. Check the difference between an unavailable production city and an actual server error.
- Maintain deterministic, idempotent development fixtures with rolling dates for Lisbon, Porto, an online-only event, a hybrid series, a cancellation, varying prices, an approved post and a second author. Seed by stable keys, remove only disposable per-run records, isolate QA users, avoid concurrent collisions and assert prerequisites before launching UI tests. Re-run the failing iOS private-choice journey, verify a visible attendance control and confirm the server-side choice. Never count fixtures as production supply.

## 3. Product evolution · Recover an empty search privately

[Meetup](https://help.meetup.com/hc/en-us/articles/39235072484109-Finding-an-event) provides a benchmark for event search, [Eventbrite](https://www.eventbrite.com/help/en-us/articles/783059/) for following organizers and [GayCities](https://www.gaycities.com/events) for LGBTQ+ city discovery. Test the gap with newcomer, returning member and organizer journeys in a well-served city and an empty one. Compare time to a credible next action, data requested, evidence quality and recovery when an event disappears. Do not claim competitive superiority without measured results.

1. **Make an empty search useful.** Extend [Home](https://github.com/open-group-ai/openpride/blob/develop/apps/web/src/pages/Home.tsx) and Discover. Keep the selected city, period and constraints visible. Show a compact reason and one primary action. Preview the effect of widening dates, trying an online session or seeing reviewed local resources. Change one condition only after opt-in. Keep online and local results distinct. Never silently change location, price, safety or accessibility criteria. Mark all stale, cancelled and uncertain facts explicitly. Allow undo. When nothing qualifies, offer a source suggestion and a private availability alert.
2. **Add a private saved search, distinct from following a series.** Guests can explore without joining. For members, offer an explicit city, time window, category, attendance mode, optional budget and expiry. Show the exact scope and notification preview. Exclude free text, identity traits, precise location, personal needs, group membership and private notes from stored filters, public URLs, prompts and analytics. Keep sensitive needs on device for local filtering. Default to in-app updates. Make external notifications discreet and separately opt-in. Support pause, edit, expiration, unsubscribe, deletion and export.
3. **Use existing infrastructure.** Reuse event IDs, occurrence revisions, account ownership, [workflow execution](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/ai/workflows.ts), jobs, alert preferences and receipts. Add an additive saved-search record with owner, structured filters, locale, zone, revision and expiry plus a unique delivery key per search, occurrence and meaningful change. Recheck eligibility and permissions immediately before delivery and on open. Skip muted, blocked, deleted, private, stale and cancelled results. Coalesce overlapping series alerts and retries. Retain an auditable, minimal delivery result. No member-level demand exports.
4. **Let organizers fill genuine gaps.** Route a suggested public source or owned event poster to the existing draft and organizer review process. Show extracted date, zone, venue, access facts, price, rights and source next to editable fields. Flag conflicts, preview changes, review duplicates and require explicit publication. Add a protected [admin](https://openpride.run/admin) queue for unserved cities using only coarse opt-in aggregates with small cohorts suppressed. Include source health, rights expiry, held items, corrections, duplicates, job failures and rollback. Never reveal who searched. Keep personal identity optional.
5. **Move Concierge beyond chat.** Interpret intent into an editable plan, run scoped search and compare tools, explain the evidence behind each result and propose a save, follow or reminder. Keep hard decisions in code. Show inputs, progress, cancel, retry, exact preview, confirmation and read-back receipt. Bind writes to actor, scope, payload, expiry, source revision and idempotency key. Invalidate stale proposals. Test legacy build compatibility. Require explicit consent for sharing, booking, invitations and external writes. Provide a non-AI path and recoverable errors when a provider fails.
6. **Prove value.** A new visitor can reach a sourced result or useful alternative in two choices from an empty result. A consenting member can create and revoke a watch without leaving the journey. Publishing a matching, rights-cleared event triggers one private update across retries. Wrong city, unstated price under a budget cap, changed eligibility, revocation or deletion produce no delivery. Verify DST, device time zones, simultaneous updates, per-user authorization and cleanup. Compare aggregated zero-result recovery, save success, alert opens, repeat use, organizer time to verified publication and cost per successful action against the baseline. Respect DNT/GPC and suppress small cohorts.

## 4. Provider rollout and product operations

| Priority and dependency | Required delivery and evidence |
| --- | --- |
| P1 · [City readiness](https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/lib/cityReadiness.ts) · [Agenda Cultural de Lisboa](https://dados.cm-lisboa.pt/dataset/agenda-cultural-de-lisboa) | Reuse City Launch Studio. Require the accountable review of reuse, attribution, recurring dates and media before activating this source. In parallel use authorized direct organizers and reviewed public submissions. Preview, deduplicate, import, reconcile, expire and roll back. Confirm real listings from an independent client. A city needs 8 genuine upcoming events within 30 days across 3 categories, 5 verified entities, 2 independent sources, 90% provenance, 1 steward and zero critical issues. Keep pilot marketing off until the gate passes. |
| P1 · [Eventbrite](https://www.eventbrite.com/platform/new/api) · [Calendar events](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) · [Sync](https://developers.google.com/workspace/calendar/api/guides/sync) | Verify an authorized organization token on the existing Eventbrite adapter, one live consented hybrid session and later withdrawal. Implement a scoped read-only Google Calendar feed for explicitly selected organizer calendars. Reuse bounded ICS recurrence, source review and revisions. Cover pagination, incremental sync, revoked access, full resync after invalid cursor, DST, exceptions, cancellations and duplicate delivery. Exclude attendees, conference secrets and private descriptions. Confirm imported changes and reversal. |
| P1 · [OpenParty #365](https://github.com/open-group-ai/openparty/pull/365) · [OpenMedia #720](https://github.com/open-group-ai/openmedia/pull/720) | Recheck deployed contracts, sandbox access and scopes. Verify revocation, signed webhooks, replay defense, readback and compensation for RSVP, waitlist, ticket or organizer publication and creator campaigns. Keep unsupported actions unavailable with a truthful public-source fallback. Add contextual reciprocal links only where relevant. No direct cross-app database access. |
| P2 · [Carris Metropolitana](https://backoffice.carrismetropolitana.pt/opendata/) · [Metro Lisboa](https://www.metrolisboa.pt/dados-abertos/) · [Apple sign-in](https://developer.apple.com/sign-in-with-apple/) · [Notifications](https://developer.apple.com/notifications/) | Verify licenses, route coverage and freshness before showing transit information. Fall back to a user-initiated maps handoff. Validate credentials, consent, revocation, device tokens and generic reminder previews. Keep the current memory-only offline plan until opt-in encrypted snapshots have a tested expiry, revocation and shared-device policy. |
| P1 · [Current tools](https://openpride.run/api/v1/concierge/tools) · [AI connections](https://github.com/open-group-ai/og-connect/blob/develop/docs/contract.md) · [Inference](https://github.com/open-group-ai/nsvx-bot/blob/develop/clone/docs/IN_APPS_INFERENCE.md) | Expose “Agents – Start here!” and actual sanitized discovery at [agents](https://openpride.run/agents), [instructions](https://openpride.run/AGENTS.md), [short](https://openpride.run/llms.txt) and [full](https://openpride.run/llms-full.txt) descriptions, [OpenAPI](https://openpride.run/openapi.json), [docs](https://openpride.run/api/docs), [MCP](https://openpride.run/mcp) and verified agent cards. Reuse the registry of 16 tools. Test content type, schema, scopes, pagination, errors, consent, revocation and a real round trip. Reject generic HTML success for machine endpoints. Keep Connect AI separate from funded inference. Enforce central included Anthropic credits first, eligible free OpenAI second and only authorized paid fallback last with hard budgets. |

**Population and commercial rollout.** Apply [group policy](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md) for AI-operated demo accounts and application population. Audit totals against the minimum 500 per supported role or mode, distinct managed credentials, complete fictional profiles, eligible licensed non-generated imagery on B2, disclosure, responses, moderation and idempotent maintenance. Support normal interactions in designated demo experiences. Keep QA, demo and real data separate. Never impersonate real people, register synthetic external accounts, inflate real demand, or count generated activity toward pilot readiness. Verify appropriate role access with safe demo entry, and keep the Apple reviewer login independent.

Preserve free essential discovery, safety and support. Start with organizer productivity and optional advanced AI. Define metered trial usage, fair-use subscriptions, renewal and cancellation, AI cost explanation, Open bring-your-own-provider access without inference markup, and clear counters. Use central Stripe for web, StoreKit for native iOS digital features and the approved Play billing route on Android. Verify server entitlements, restore, refund, expiry, duplicate callbacks and cancellation with sandbox funds only. Reconcile eligible supplier invoices through Open Invoice/FIZ under central policy. Keep unapproved sales off and isolate this rollout from the current free submission.

## 5. QA register and design acceptance

Reopen the [QA records Apps folder](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) → [openpride.run](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks). Review the entire file including appended reports after older completed sections. The five logs contained 29 distinct QA issues from 9 December and 9 from 10 December. Repeated observations and the Chrome locale addendum belong to their original IDs. All remain open here. Order by user harm and severity. Fix shared causes once and verify each affected surface independently.

Use one prominent action per state, concise familiar words, purposeful official icons, licensed local imagery, minimal motion and clear status. Follow [OpenHome web](https://github.com/open-group-ai/openhome) and [native design](https://github.com/open-group-ai/openhome-ios) while retaining OpenPride’s identity. Default to light, support dark, reduced motion, automatic and manual locale selection, screen readers, visible focus and large text. Cover loading, genuinely empty, offline, stale, denied, expired, conflict, rate-limited and recoverable error states. Verify all relevant QR and deep links against the intended host. Keep internal notes, unsupported CTAs and “Build me!” off user-facing screens.

### [Landing · QA report](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)

| Original ID | Discovered | Priority | Required acceptance check |
| --- | --- | --- | --- |
| QA-20261209-OP-LP-001 | 2026-12-09T17:16:00Z | P1 | Add the agent entry and verify every target in §4 with correct MIME type and usable content. |
| QA-20261209-OP-LP-002 | 2026-12-09T17:16:00Z | P1 | Give bottom navigation an opaque fallback and safe-area clearance. Scrolled text must not show through in either theme. |
| QA-20261209-OP-LP-006 | 2026-12-09T17:16:00Z | P1 | Ensure the Porto hero suggestion preserves family and alcohol constraints, with honest recovery for no matches. |
| QA-20261210-OP-LP-001 | 2026-12-10 10:38:00 UTC | P1 | At 930×780 remove the measured 164 px overflow. Keep Create account and My Life visible through intermediate widths. |
| QA-20261210-OP-LP-002 | 2026-12-10 10:37:00 UTC | P1 | Prove public suggestions are labelled accurately and membership-only activity vanishes on leave or revocation. |
| QA-20261209-OP-LP-003 | 2026-12-09T17:16:00Z | P2 | Keep Spanish labels distinct at 320 px. Wrap EN and ES hero copy at word boundaries. |
| QA-20261209-OP-LP-004 | 2026-12-09T17:16:00Z | P2 | Link to relevant public sibling pages in context and verify destination, return and privacy. |
| QA-20261209-OP-LP-005 | 2026-12-09T17:16:00Z | P2 | Use a balanced 1–3 card grid and rights-cleared imagery. Align first HTML title and lang to locale. Use one caret and route My Life consistently through /me. |
| QA-20261210-OP-LP-003 | 2026-12-10 10:46:47 UTC | P2 | Set native color-scheme with theme and use consistent PT-PT tu phrasing throughout. |

### [Web and API · QA report](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)

| Original ID | Discovered | Priority | Required acceptance check |
| --- | --- | --- | --- |
| QA-20261209-OP-WEB-001 | 2026-12-09T17:16:00Z | P0 | Gate syndicated content and existing records before publication. Verify list, details, related stories, search and re-ingest under gateway failure. |
| QA-20261209-OP-WEB-002 | 2026-12-09T17:18:00Z | P1 | Fix Basic mode parsing and investigate gateway availability. Keep Confirm, Decline and tabs clear of the keyboard and composer. Suppress zero-action confirmation. |
| QA-20261209-OP-WEB-003 | 2026-12-09T17:19:00Z | P1 | Reproduce authenticated 403s. Cover session rotation, route changes, auth expiry and one safe confirmation with no duplicate write. |
| QA-20261209-OP-WEB-004 | 2026-12-09T17:18:00Z | P1 | Apply §2 URL policy to all capture paths and prove rejected links produce no server fetch or draft. |
| QA-20261209-OP-WEB-005 | 2026-12-09T17:19:00Z | P1 | Publish real agent discovery, Open and honest AI cost disclosures. Keep unavailable commercial actions hidden. |
| QA-20261209-OP-WEB-006 | 2026-12-09T17:16:00Z | P1 | On mobile make all tabs, Support and News reachable. Add drawer Apply and Close, consistent sign-in, account and theme access, and readable navigation. |
| QA-20261210-OP-WEB-001 | 2026-12-10 10:24:00 UTC | P1 | Return a localized rate limit and retry delay for 429 on capture and Concierge. Preserve unsent input. |
| QA-20261210-OP-WEB-002 | 2026-12-10 10:37:00 UTC | P1 | Trace the intermittent city error in §2, fix its cause, run bounded concurrent tests and make failures retryable. |
| QA-20261210-OP-WEB-003 | 2026-12-10 10:37:00 UTC | P1 | Keep account controls and every /me tab including Moderation reachable at 930 px by keyboard and touch. |
| QA-20261210-OP-WEB-004 | 2026-12-10 10:37:00 UTC | P1 | Reconcile RSVP capacity on response and rollback. Localize place and language names, standardize English, label mobile menu, explain empty resource categories. |
| QA-20261209-OP-WEB-007 | 2026-12-09T17:17:00Z | P2 | Use Check price consistently. Exclude unknown prices from caps. Add Compare on cards, limit to three, and show full localized dates. |
| QA-20261209-OP-WEB-008 | 2026-12-09T17:23:00Z | P2 | Confirm deletion on a signed-out page. Remove duplicate labels, summaries and carets. Fix guided links, capture spacing, focus and scroll. Preserve consented analytics on navigation. Offer accessible optional map and list, useful community empty state and a safe demo entry. |
| QA-20261209-OP-WEB-009 | 2026-12-09T17:31:00Z | P2 | Match HEAD and GET. Include eligible public hubs in sitemap. Align geolocation and microphone policy with actual consented features and remove unused external font allowances. |
| QA-20261209-OP-WEB-010 | 2026-12-09T17:27:00Z | P2 | Make verified phone numbers actionable with readable labels and no automatic calling. State Admission once in comparisons. |
| QA-20261210-OP-WEB-005 | 2026-12-10 10:28:00 UTC | P2 | Resolve /plans and /passport via auth-safe destinations. Remove repeated confirmation headings and keep fixtures current. |

### [iOS · QA report](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)

| Original ID | Discovered | Priority | Required acceptance check |
| --- | --- | --- | --- |
| QA-20261209-OP-IOS-001 | 2026-12-09T17:28:00Z | P0 | Verify clean feed and safe article detail on the selected binary after cache refresh. Confirm removed content cannot reappear from older client state. |
| QA-20261209-OP-IOS-002 | 2026-12-09T17:28:00Z | P1 | Repeat compound Porto intent tests through the actual native composer in both gateway states. |
| QA-20261209-OP-IOS-003 | 2026-12-09T17:28:00Z | P2 | Enforce shared link rules locally before share capture and on the API, with useful localized refusal. |
| QA-20261210-OP-IOS-001 | 2026-12-10 10:41:00 UTC | P2 | Restore deterministic hybrid fixtures and rerun AttendOptionsUITests/testPrivateChoiceSignedIn without increasing the timeout. |
| QA-20261209-OP-IOS-004 | 2026-12-09T17:22:00Z | P3 | Fix iPad sidebar spacing. Reduce repeated Concierge controls and rainbow separators. Align the Join in action with signup and sign-in. |

### [Android · QA report](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)

| Original ID | Discovered | Priority | Required acceptance check |
| --- | --- | --- | --- |
| QA-20261209-OP-AND-001 | 2026-12-09T17:16:00Z | P1 | Render free, paid minimum, currency and unknown price consistently on Discover, detail and attendance options. |
| QA-20261209-OP-AND-002 | 2026-12-09T17:13:00Z | P1 | Use flavor-specific manifest hosts, destination labels and intent tests. Staging resolves dev only and production resolves the public domain. |
| QA-20261209-OP-AND-003 | 2026-12-09T17:21:00Z | P2 | Refuse local and private shares before transmission. Preserve valid tracking removal and meeting-link refusal. |
| QA-20261209-OP-AND-004 | 2026-12-09T17:17:00Z | P2 | Add branded Discover, city/date/price/access filters, account creation, recovery and safe demo access. Prioritize Concierge, Community, News, Cities/Places, Passport, Compare and Shortlist with progressive disclosure. Remove duplicate event titles. |
| QA-20261209-OP-AND-005 | 2026-12-09T17:31:00Z | P2 | Provide debounced search and explicit search, clear and IME actions. Cancel stale results, dismiss the keyboard and retain a visible reset. |

### [Chrome · QA report](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)

| Original ID | Discovered | Priority | Required acceptance check |
| --- | --- | --- | --- |
| QA-20261209-OP-EXT-001 | 2026-12-09T17:16:00Z | P1 | Test en-US, es, es-ES, es-419, pt-PT and pt-BR on built MV3. Generate supported fallbacks and verify actual strings in the popup. |
| QA-20261209-OP-EXT-002 | 2026-12-09T17:16:00Z | P2 | Apply the common refusal corpus before showing a trust label or handing off a URL. |
| QA-20261209-OP-EXT-003 | 2026-12-09T17:16:00Z | P2 | Produce distinct staging and production targets at build time. Prove the release archive cannot send dev input to production. |
| QA-20261209-OP-EXT-004 | 2026-12-09T17:16:00Z | P3 | Pluralize removed trackers, add spacing, parse one unambiguous public URL from shared text and explain bare domains. Show an unambiguous host for internationalized domains with safe ASCII fallback. |

### Carry forward the older rows

Keep the full text and dates in Drive. Correct superseded assumptions by appending dated evidence. An implementation on develop or in a simulator is a partial result.

- **Landing.** OP-LP-001 depends on genuine inventory, pilot readiness and a real day plan. OP-LP-002 and [PR 27](https://github.com/open-group-ai/openpride/pull/27) depend on verified, publicly installable store URLs for each respective channel. Do not activate a badge on submission alone.
- **Web.** OP-EVO-005 has new matching transcripts in §7. OP-EVO-019 requires confirmation of the existing hourly exploratory sessions on their four-hour cadence alongside deterministic smoke, without creating duplicate jobs. OP-EVO-008, OP-EVO-006/013, OP-EVO-015 and OP-EVO-016 track the city, partner, sign-in/push and payment work in §4. OP-WEB-004 needs continuity, replacement and alert parity. OP-WEB-016 keeps capture universal links off until a distributed build handles them. Close only the outstanding portions of OP-EVO-2026-12-08-01 and OP-EVO-2026-12-09-01/02/03 after verification. Include opt-in series alerts with one receipt per occurrence revision, mute/unfollow, nearest alternative for a cancellation, real online attendance, and consented city benchmarks.
- **[iOS](https://github.com/open-group-ai/openpride-ios/tree/develop).** OP-IOS-001 is the Apple case. Verify 002–008 against the actual binary for shared passport revocation, plan creation, iPad screenshots, EventKit permission and write, universal links, event-zone time and restored cold launch. Reconcile duplicate 009/010 rows without dropping history. Capture and the debug Share Extension postdate the original candidate. Confirm App ID, provisioning, keychain group, allowed session sharing, sign-out wipe, signed archive embedding, handoff expiry and revocation before declaring release. Check 011/012 for accessible invitations, VoiceOver, launch metrics and numeric notification IDs. Check 013–016 for day plan, calendar privacy, change recovery and practical facts. Implement 017 series dates, Follow, Following, cancellation alternatives and Check price. Verify 018 private attendance, withdrawal and stale-revision response. Do not attach these claims to a build that lacks them.
- **[Android](https://github.com/open-group-ai/openpride-android/tree/develop).** OP-AND-F01 and existing attendance controls still need distribution proof. OP-AND-F02 needs equivalent series and price handling. B01–B03 require verifying package `run.openpride.app` under the existing [Play Console](https://play.google.com/console/), signing with the correct upload key, Play App Signing, authorized track, installed version and asset links with the correct signing fingerprints. Use the supported emulator workflow. Record separate physical startup, package, network and share checks and spoken TalkBack evidence for B04/B05 when available. Do not substitute an accessibility tree for spoken output.
- **[Chrome](https://github.com/open-group-ai/openpride-chrome-extension/tree/develop).** OP-CHR-001 requires verifying publisher access, disclosures, QA of the exact deterministic package, [store submission](https://chrome.google.com/webstore/devconsole/) and installation. Preserve MV3 activeTab-only access, incognito exclusion and no background collection, new host grants, network or storage permissions. Verify the cleaned URL, destination, explicit user action and completed handoff. Avoid tracking or retaining private browsing data.

## 6. Reuse and release sequence

Read [group instructions](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md), [execution policy](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md), [Google guidance](https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md) where applicable and [app context](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md). Check [all app tasks](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks), [open PRs](https://github.com/open-group-ai/openpride/pulls), [central pending work](https://github.com/open-group-ai/prompts/tree/main/prompts/tasks/pending), transcript changes and Drive before claiming. Six pending and four active app specifications were present. No completed Markdown task was present. Some active files contain old pending handoffs. Establish actual ownership first. Reconcile abandoned work with dated handoffs without displacing an executing owner.

| Existing scope at the inspected revision | Reuse or coordinate |
| --- | --- |
| [Original application](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md) · [City Graph and Passport](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) | Privacy boundaries, stable event and venue identities, journeys, source provenance and Passport |
| [Autonomous evolution](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md) · [Trusted local planning](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md) | Activation, steward workflows, organizer review, continuity and connectors |
| [Cross-platform capture](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md) · [App Review and private groups](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/active/2026-12-07-openpride-app-review-and-private-group-planning.md) | Native signing, capture rules, private planning, one Apple case |
| [Day-of companion](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-08-openpride-day-of-companion-offline-transit.md) · [Accessible discovery](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-09-openpride-guideline-2-1-and-accessible-discovery.md) | Reuse memory-only offline view, calendar conflict handling, deterministic recovery and proposals, practical facts, compare and shortlist |
| [Recurring events](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/pending/2026-12-09-openpride-recurring-events-and-private-series-follows.md) · [Online and hybrid](https://github.com/open-group-ai/openpride/blob/3feb052a7190400b2a96157bbfd36f3eec7dc51f/prompts/tasks/active/2026-12-09-openpride-online-and-hybrid-event-access.md) | Reuse recurrence, private choices, meeting-link refusal, attendance updates and withdrawal history. Last attendance handoff in [PR 128](https://github.com/open-group-ai/openpride/pull/128). |
| [Infrastructure acceleration](https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/open-group-infrastructure-100x-acceleration.md) · [Delivery](https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/open-group-infrastructure-100x-unblock-and-delivery.md) | Respect shared capacity and existing deployment ownership. No fleet migration is assigned here. |

**Architecture.** Keep React views in [web](https://github.com/open-group-ai/openpride/tree/develop/apps/web), Fastify routes, Postgres migrations and background processing in [API](https://github.com/open-group-ai/openpride/tree/develop/apps/api), and contracts in [shared](https://github.com/open-group-ai/openpride/tree/develop/packages/shared). Reuse migration history through 0028 and verify the actual schema head before numbering a migration. Check [current release](https://github.com/open-group-ai/openpride/pull/126), [engineering notes](https://github.com/open-group-ai/docs-dev-openpride/tree/develop/releases) and [deployment QA](https://github.com/open-group-ai/openpride/tree/develop/deploy/qa). Update [features](https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md), [product documentation](https://github.com/open-group-ai/docs-openpride) and [engineering documentation](https://github.com/open-group-ai/docs-dev-openpride) with each verified behavior change.

**Batches.** First protect public content and member privacy, then finish the physical Apple package and resubmit as soon as valid. While awaiting hardware, work on session, URL and search reliability and deterministic fixtures. Deliver the private discovery loop, approved source and provider integrations, then platform refinements and store distribution in independently releasable slices. Prioritize blockers to actual use over polish. No dependency on marketing, monetization or the full city pilot for an otherwise ready Apple response.

1. On each batch, refresh branch heads, deployments, owners, live workload, provider scopes and flags. Use only service-account access with biometric prompts disabled, the existing vault and pinned host keys. Do not put secrets in arguments, logs, tickets or recordings. Recheck the currently serving OVH host and routing before any change. Preserve unrelated production data, mail, DNS and rollback artifacts. Keep public non-adult services separate. Use additive migrations and explicit reversible controls.
2. Use a feature branch and PR into develop. Run incremental affected tests only via [self-hosted CI](https://github.com/open-group-ai/openpride/blob/develop/.github/workflows/ci.yml). Use master-execute to coordinate Mac128 first, Mac48 only as overflow, at most two builds initially with at least 30% memory headroom. Check leases, memory pressure, temperature and interactive responsiveness. Avoid simultaneous jobs on a shared simulator. No full builds or suites.
3. Independently exercise the exact candidate on [dev](https://dev.openpride.run/) with isolated app-owned users. Use the separate QA workflow when Claude implements. Run narrow service, DB, contract, failure, localization and accessibility checks. Exercise desktop and mobile at 320, 390, 768, 930, 1094 and 1440 px, keyboard, dark/light, large text, iPhone, iPad, Android and packaged Chrome as affected. Cover guest, new member, returning member, outsider, organizer and moderator. Verify no clipping, hidden actions, contrast failures, focus traps or unexpected data retention.
4. Promote develop → main → production through approved workflows. Verify the exact [live revision](https://openpride.run/readyz), database, background jobs, public responses, mobile and desktop journeys and independent client readback. Keep destructive tests on isolated data. Measure comparable cold and warm runs with both populated and empty results. Use lab LCP ≤2.5 s, CLS ≤0.1 and search p95 ≤400 ms as initial targets. Report actual samples, errors, queue age, request cost and available field INP separately. Roll back an affected slice on leakage, inconsistent writes, job duplication, unexpected spend or material regression. Verify recovery and retain moderation holds.
5. Capture UTC evidence, commit, PR, deployment/build, exact scenario, expected and observed behavior, redacted proof and rollback per item. Keep proof containing private context in restricted systems. A simulator pass, PR merge or healthy status endpoint alone cannot close a customer flow.

## 7. Execution Handoff — Pending · 2026-12-10

**Completed in preparation.** Inspected current group and app instructions, pending and active handoffs, repository and release state, Apple's notice and authenticated API, review account access, live endpoints, all five Drive reports and related Claude and Antigravity work. Claude's 9 December review and later attendance sessions match [PR 93](https://github.com/open-group-ai/openpride/pull/93) and [PR 128](https://github.com/open-group-ai/openpride/pull/128). The earlier domain history led to the same Apple case. Antigravity on 9 and 10 December logged all 38 findings above, including a simulator timeout after temporary hybrid events were removed. The central pending queue contained a README and two infrastructure documents. Reconcile current evidence with OP-EVO-005. The existing Apple response draft was corrected and verified on develop in [b3fd292](https://github.com/open-group-ai/docs-dev-openpride/commit/b3fd29259aba5f826f58716ac723a20265f459b9).

**Partial and outstanding.** The Apple fields and reviewer login have been checked. The authenticated conversation itself, real-device testing, recording, definitive rights and region checks, complete Notes, single reply, resubmission and receipt remain outstanding. The TestFlight invitation is still pending. Older claims of a live Lisbon pilot, full review evidence or release parity are unsupported. The QA issues have not been cleared. No app binary, runtime fix, store release or new production deployment is claimed by this specification. Begin with §1 and §2. Retain the live receipt separately from the remaining product work.

**Every execution pass.** Move this file to active when work starts. Keep dated history, read the last handoff on resume and retry failed approaches only when evidence changes. Refresh each original Drive file by parent and ID before writing. Preserve existing text, IDs, discovery dates and subsequent observations. Update in place and read back. Move only verified, delivered items to the completed section with date and evidence. Keep everything else open, including partially implemented native features.

- **COMPLETED** requires all in-scope requirements implemented, appropriately released and independently verified. Add a Completion Summary with delivered changes, architecture and integrations, bugs, focused tests, deployment proof, store receipts, commits, PRs and explicit omissions. Reconcile linked tasks and Drive, move active → completed, commit, push and verify the GitHub path and content.
- **PENDING** applies whenever anything remains. Append a dated Execution Handoff — Pending detailing complete, partial and outstanding work, root causes, attempts, errors, redacted evidence, access and infrastructure dependencies, skipped or failed tests, decisions, precise next steps and URLs. Keep unresolved Drive entries open. Move active → pending, commit, push and read back GitHub. Preserve and report any failed synchronization. Never leave unfinished work in active or mark a submission as approval.

## 8. Execution Handoff — Pending · 2026-12-10 (pass 1, 11:59–13:20 UTC)

**Outcome.** The P0 public-content fix in §2 and two P1 search fixes are live in production and verified. The Apple case (OP-IOS-001) is still blocked: no physical device is usable, so the recording cannot be made. This file goes back to pending/.

### Completed, deployed and verified (production `db3b7f26f247`, migrations 0029–0030)
- **News pre-publication gate (§2 P0, QA-20261209-OP-WEB-001).**
  - New and changed items enter `pending`. They pass a deterministic screen (explicit and sexualised framing, never identity words), then the classifier (explicit/ambiguous flags), then a re-screen of the generated summary. They are published only after all three.
  - Every decision is recorded and reversible (`news_decisions`), including editor and moderation holds and restores.
  - Syndicated copies collapse to one lead. A copy counts as syndicated only on strong evidence: the same canonical URL, the same slug, or a near-identical headline within 72 h and 2 minutes or with excerpt similarity. Alternatives are returned in `alternatives` and in the legacy `related` field, so older clients still see them.
  - Enforcement covers feed, search, city pages, Concierge, saved items and detail.
  - Backfill `newsBackfill.js` (dry run, then apply, restartable): prod 396 examined, 39 held, 29 copies collapsed.
  - Read-back: top 100 on prod has 0 duplicate titles and 0 flagged headlines.
- **The gateway's refusal is now a hold signal.** The inference gateway (`content_rating=general`) returns `422 adult_content_refused` for adult items. The client keeps that code, and the item is held. Other errors retry up to 5 times; a pass stops after 3 consecutive failures.
  - Regression found and fixed in this pass: the first classifier prompt listed adult terms, and the gateway refused every call. The prompt was reworded and a regression test added. Migration 0030 requeued the legitimate items that had been held while it was broken.
  - After the fix, prod `news.summarize` returned 9 ok and 13 new items were published.
- **Concierge constraints (§2 P1, QA-20261209-OP-WEB-002, parsing and Basic mode only).**
  - "Alcohol-free" and "free admission" are parsed independently in code for EN, PT-PT and ES. The model can no longer add or drop a price, alcohol or family constraint.
  - Root cause of the permanent Basic mode: the intent schema rejected the nulls that the prompt asks for (`schema_mismatch:free_only…` in `ai_usage`).
  - Prod returns `ai:true` with Porto, free=false, alcohol_free=true and family=true. There are 0 results because prod has 0 events.
  - On dev, all three languages return the 1 matching event.
- Evidence: openpride PRs #130–#137 and the later fix/release PRs (develop→main), and [release note](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-10-news-editorial-gate-concierge-constraints.md) (docs-dev PR 9).
- Tests: `news-policy.test.ts`, `news-gate.db.test.ts` (7), `news-summary.test.ts`, `concierge-constraints.test.ts`, plus the affected workflows, plan-recovery-concierge, discovery-window, moderation-shifts and ai-budget suites. All green locally and in the self-hosted `affected` CI.

### Blocked or outstanding
1. **OP-IOS-001 Apple resubmission (P0), externally blocked on hardware.**
   - At 12:30 UTC, `xcrun devicectl` on Mac48 (reached over SSH as `mac48`) listed "MC's iPhone" (iPhone 15 Pro Max, iOS 27.2) and the iPad (10th generation, iPadOS 18.3.2) as `unavailable`. `xctrace` listed both under Devices Offline.
   - Remote Desktop Commander does not list Mac48 or Mac128.
   - **Exact step needed from a person:** unlock both devices, connect them to Mac48 by USB or on the same network, accept "Trust This Computer", and accept the TestFlight invite for "OpenPride review QA (internal)".
   - After that, continue §1 steps 4–7: install build 202612060001, make the launch-to-use recording, write the seven answers into Notes and the single reply, then resubmit.
   - The App Store Connect thread was not re-read in this pass. Read it before any reply.
   - The public-content blocker that the recording depended on (explicit and duplicate news) is now fixed in production.
2. Still outstanding in §2:
   - restrict "Activity in your groups" to joined groups, with membership tests
   - a shared URL-policy corpus across clients
   - the intermittent 403 and CSRF problem, and localising 429 responses
   - the 10:30–10:37 UTC dev Lisbon 500
   - deterministic dev fixtures
   - Concierge UI occlusion and the duplicate heading (rest of QA-20261209-OP-WEB-002)
3. Legacy news holds: five pre-gate items are in `review` with no `hold_reason`, held by the old "sensitive → review" rule. An editor should decide each in Admin → News (status=review).
4. §3 empty-search recovery, private saved search, organizer gap filling, Concierge beyond chat, and §4–§5 provider, population and platform items: not started in this pass.

### Next actions
- Physical devices: recheck `ssh mac48 'xcrun devicectl list devices'`. If either device is available, run §1 steps 4–7 in order.
- Next code slice: the joined-groups restriction and its membership tests (§2), then §3.1, the empty-search recovery on Home and Discover.

## 9. Execution Handoff — Pending · 2026-12-10 (pass 2, 13:05–13:30 UTC)

**Outcome.** Two more §2 items are live in production (`230e491d5e17`) and covered by tests. OP-IOS-001 is still blocked on hardware: at 13:05 UTC, Mac48 still listed "MC's iPhone" and the iPad as `unavailable`. The task file moves back to pending/.

### Completed and deployed (openpride #147, #148, release #149)
- **"Activity in your groups" shows joined groups only.**
  - Posts come only from groups where the member is `active`. Pending, invited and banned (removed) members, and members who left, see nothing from that group.
  - Moderation-hidden groups are excluded everywhere: home activity, `/groups` list, "mine", the public feed and suggestions. Their detail page returns 404 to everyone except the group's own moderators, who keep access for appeal and restoration.
  - Demo groups are excluded in production. Blocks hide posts in both directions.
  - Members with no groups see a clearly labelled "Suggested public groups" block, with an explanation in EN, PT-PT and ES. It never lists private or invite-only groups, or any group the member is pending, invited or banned in.
  - Tests: `test/group-membership.db.test.ts` has 5 tests covering nonmember, pending, invited, banned, leave, rejoin, two-way blocks, moderator, and hidden-then-restored groups. All 5 fail on the old code and pass now.
- **Stale CSRF and 429 handling.**
  - The server's CSRF check is unchanged. On a `403 csrf` for a write, the web client fetches the session's current token once and retries; the server refused the write before processing it, so the retry cannot duplicate it.
  - If the person has been signed out (for example in another tab), the client reports the session as lost instead of looping. Unsent input stays in the form.
  - Every 429 now carries `Retry-After`. `rateLimit()` supplies the exact remaining window through request-scoped storage; the default is 60 s.
  - Reads retry once if the wait is 5 s or less. Writes never retry automatically. Longer waits show a localized "try again in N seconds/minutes".
  - Tests: `test/rate-limit-csrf.db.test.ts` (4).
- Checks:
  - Full local API suite: 171 of 172 pass. The one failure, `extract-tz` `settleTimezone`, also fails on develop without these changes; it depends on local DB data and passes in CI.
  - CI (`affected` and CodeQL) passed on #147, #148 and #149.
  - Dev `ef522bcd0e92` and prod `230e491d5e17` are healthy, and the new strings are in the web bundle.
  - Neither environment currently has any hidden groups (prod has 0 groups), so the hidden-group behaviour is proven by tests only.

### Still outstanding
- OP-IOS-001: the physical-device steps in §8.
- §2:
  - nested organization listings with visibility and demo rules
  - report receipt and block enforcement in the native clients
  - account deletion and export checks
  - the shared URL-policy corpus
  - the 10 December 10:30–10:37 UTC dev Lisbon 500 trace
  - deterministic dev fixtures
  - Concierge UI occlusion and the duplicated heading
- §3–§5 not started.

### Next actions
§3.1 empty-search recovery on Home and Discover, then the URL-policy corpus, then the fixtures.

## 10. Execution Handoff — Pending · 2026-12-10 (pass 3, 13:35–14:05 UTC)

**Outcome.** Two more fixes are merged to `main` (#152, #153; release PR #154) and verified on dev at `aa0f496643e2`. Neither is live in production yet: OpenPride production moved to `prod-n-r` (51.79.96.92) at about 13:52 UTC under [the production migration task](https://github.com/open-group-ai/prompts/blob/main/prompts/tasks/active/2026-12-10-non-adult-production-migration-by-app-name.md), and this account has no SSH access to that host. Production serves `230e491d5e17` (everything up to pass 2). OP-IOS-001 is still blocked on the physical devices.

### Completed (merged to main; on dev; production pending the migration deploy path)
- **Concierge layout (rest of QA-20261209-OP-WEB-002) and QA-20261210-OP-WEB-005.**
  - The confirmation card has a single visible legend; it previously had a hidden legend plus a visible `p`, so the heading was read twice.
  - The auto-scroll target has a bottom scroll margin, so the newest card's Confirm, "No thanks" and checkboxes clear the sticky composer and the mobile tab bar.
  - `html { scroll-padding-top }` keeps focused or scrolled-to items, such as the mode tabs, below the sticky header.
  - `/plans` redirects to `/me/plans` and `/passport` to `/me/passport`, keeping the query string.
  - **Evidence:** a scripted geometry check with a mocked API (nothing is sent) measured the old dev build at: composer covers 2 controls, the heading appears twice, the header covers the tabs, and no redirects. On dev `6435c7b77b75` and later, at 390×844 and 1280×800: 0 covered, 1 heading, tabs clear, both redirects work.
- **Dev Lisbon 500 traced (10 Dec, 10:30–10:37 UTC).**
  - `GET /api/v1/cities/lisboa` (`req-8x`) failed with Postgres `53300` ("remaining connection slots are reserved"). The shared cluster (`max_connections` 400; about 309 in use at 13:40 UTC; about 70 apps) was out of slots. OpenPride itself holds about 3.
  - The same error hit dev 4 times and prod once between 8 and 10 December. It was not a city-availability problem; an unavailable city returns an honest 404.
  - **Fix:**
    - A refused connection open is retried with backoff (50/200/600 ms). The statement never ran, so this is safe for reads and writes.
    - If refusals persist, the API returns `503 {error: service_busy}` with `Retry-After: 5` instead of a 500.
    - Idle connections are released after 10 s.
    - The web client retries reads once and shows a localized message.
  - Tests: `db-resilience.db.test.ts` (3) and a 503 case in `rate-limit-csrf.db.test.ts`.
  - **Infrastructure follow-up for the cluster owner:** the shared Postgres is close to capacity. Raise `max_connections` or add a pooler such as PgBouncer.

### Production deploy incident (no impact)
- At 13:53 UTC, `deploy.sh prod` (still pointed at `ogp`, 51.77.85.58) ran about one minute after the cutover.
- On the old host it staged a release directory and ran `migrate.js`. There were no pending migrations, so nothing changed. It did not switch `current` or start anything: the old units were already stopped and disabled.
- The staged directory `20261210135310-a958f96d3433` was removed afterwards. Production on the new host was untouched.

### Blocked
1. **Production deploy of #152 and #153.** This waits for the migration task to re-point OpenPride's normal deploy path (`deploy/deploy.sh` `HOST`) to `prod-n-r`, or for SSH access to `prod-n-r`. Do not deploy to `ogp` again.
2. **Public dev returns 502.** The migration proxy on `ogp` forwards `dev.openpride.run` to 51.79.96.92. The dev API is healthy locally on `ogp` (127.0.0.1:29911, `aa0f496643e2`). The migration owner should route dev back to the local upstream, or decide where dev lives.
3. **OP-IOS-001:** the physical devices, as in §8.

### Still outstanding
- §2: the URL-policy corpus, deterministic dev fixtures (including the rolling Porto, online, hybrid and series events in QA-20261210-OP-WEB-005), nested organization visibility, and native report/block/deletion checks.
- §3–§5.

## 11. Execution Handoff — Pending · 2026-12-10 (pass 4, 14:05–14:25 UTC)

Status: **PENDING**. Link policy v2 shipped to dev. Production and the iOS work are still blocked as described in §10.

### Completed (openpride #156; on dev as `f078df7e8391`; production pending the migration deploy path)
- **Shared link policy v2** (`packages/shared/src/linkPolicy.ts`, `LINK_POLICY_VERSION = 2`):
  - New reason `non_public_host`, which rejects:
    - IPv4 and IPv6 literals, including the integer, hex and short forms that WHATWG normalises
    - single-label hosts
    - reserved or internal suffixes: localhost, local, internal, intranet, lan, home, corp, home.arpa, test, invalid, example, onion, arpa
    - the non-production hosts dev, staging and qa `.openpride.run`
  - `linkPolicy.vectors.json` has 29 new vectors and is the corpus that the Swift, Kotlin and MV3 clients must port.
- **Enforcement before storage:**
  - The new `publicUrl()` zod helper is applied to event `ticketUrl` and `sourceUrl`, the organization `website` fields, the `organize_event` workflow URL and the `events.extract_draft` tool input.
  - Organize routes return an explained 422 `{error: meeting_link | url_not_public, field, hint}`.
  - i18n `errors.url_not_public` added in en, pt-PT and es.
- **Enforcement before fetch and model:**
  - `extractEventDraft` and `fetchPublicText` refuse before any outbound request or model call.
  - Every redirect is re-checked; fetches are https-only and must stay public.
- **Test:** `apps/api/test/link-policy-enforcement.db.test.ts`. Eight refused URLs make no outbound request and produce no draft; the organization website and event ticket URL return 422 and nothing is stored. Local suite 177/178 (the remaining failure is the known extract-tz failure, which passes in CI); CI green.
- **Dev verification:** health is `f078df7e8391`, checked locally on `ogp` because public dev is still 502 (§10 Blocked 2).

### Blocked (unchanged from §10)
1. **Production deploy of #152, #153 and #156.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`, or for SSH access to it. Do not deploy to `ogp`.
2. **Public dev returns 502** through the migration proxy.
3. **OP-IOS-001:** the physical devices must be unlocked, connected and trusted, and TestFlight accepted.

### Still outstanding
- §2:
  - deterministic dev fixtures: the rolling Porto, online, hybrid, series and cancellation events (QA-20261210-OP-WEB-005)
  - nested organization visibility
  - native report, block and deletion checks
  - porting vectors v2 to the iOS, Android and extension repositories
- §3–§5.

## 12. Execution Handoff — Pending · 2026-12-10 (pass 5, 14:25–14:50 UTC)

Status: **PENDING**. Deterministic dev fixtures shipped to dev. Production and the iOS work are still blocked as described in §10 and §11.

### Completed (openpride #158; on dev as `ded4b377813f`; production pending the migration deploy path)
- **Fixtures** (`apps/api/src/lib/devFixtures.ts`). Every row is `is_demo`, keyed by a stable slug or email, and upserted in place. The set:
  - Lisbon: a walk-in event (free) and a workshop (€12)
  - Porto: a meetup (€5)
  - an online-only talk (no city or venue)
  - a three-occurrence hybrid series (`event_series` key `dev-fixture:hybrid-circle`; in person €3 plus a free online option)
  - a cancelled event (its option is cancelled too)
  - two fixture authors, each with a visible post in the public group `fx-lisboa-community`
- **Behaviour:**
  - Dates are recomputed from today in Lisbon at fixed local hours on every run.
  - An advisory lock serialises concurrent runs.
  - Nothing is deleted, so member choices, RSVPs and per-run QA records survive.
  - Fixtures are refused in production.
- **Keeping them current:** the worker job `dev_fixtures` runs outside production only, at worker start (so on every deploy) and every 6 hours. It is not in the production schedule or health view.
- **Prerequisite check:** `GET /api/v1/dev/fixtures` exists outside production only. It returns `{ready, missing[], events[{slug,id,startsAt}], group}`. UI tests (web, iOS `AttendOptionsUITests`) should assert `ready` before launching.
- **Tests:** `apps/api/test/dev-fixtures.db.test.ts` covers coverage, concurrent idempotence, rolling dates, kept member choices and the endpoint. The test removes its fixtures afterwards because the test database is shared. Local suite 181/181; CI green.
- **Dev verification (on `ogp`, 127.0.0.1:29911):**
  - The endpoint reports `ready: true`.
  - All Lisbon, Porto, hybrid and cancelled fixtures are listed, with both posts visible.
  - `fx-online-talk` appears for clients sending `x-op-geo: optional` with format `online`; the hybrid series has format `hybrid`.
  - Older clients without that header do not see the online-only event, by design (0026).

### Blocked (unchanged)
1. **Production deploy of #152, #153, #156 and #158.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **Public dev returns 502** through the migration proxy.
3. **OP-IOS-001 and the iOS private-choice rerun (QA-20261210-OP-IOS-001):** these need the physical devices or Mac48 simulator access. The fixture prerequisite is now in place.

### Still outstanding
- §2:
  - nested organization visibility
  - native report, block and deletion checks
  - porting link-policy vectors v2 to the iOS, Android and extension repositories
  - pointing the iOS UI tests at `/api/v1/dev/fixtures` (iOS repository)
- §3–§5.

## 13. Execution Handoff — Pending · 2026-12-10 (pass 6, 14:50–15:05 UTC)

Status: **PENDING**. Nested organization visibility fixed and on dev. Production and the iOS work are still blocked as described in §10–§12.

### Completed (openpride #160; on dev as `dbcb77423e0c`; production pending the migration deploy path)
- **Confirmed disclosures, now fixed:**
  - The organization page listed moderation-hidden groups.
  - The organization page listed online-only events to clients that cannot show them, which bypassed the 0026 compatibility rule.
  - Global search group results included moderation-hidden groups.
  - The server-rendered group share preview exposed a hidden group's name and description.
- **Fix:**
  - Organization page events now use the shared discovery filter through the new `EventFilters.orgId`: public visibility, published or cancelled, never demo in production, and online-only events only with `x-op-geo: optional`.
  - Organization page groups exclude hidden groups, and demo groups in production.
  - Search and the share preview exclude hidden groups.
- **Test:** `apps/api/test/org-nested-visibility.db.test.ts` (3 tests) uses public, private, unlisted, draft and online-only events plus public, private and hidden groups, and checks that restoration works. On the old code it fails 2 of 3. Local suite 184/184; CI green.
- **Membership states** (nonmember, pending, invited, removed, blocked, moderator, hidden and restored) were already covered by `group-membership.db.test.ts` (§9).
- **Dev verification:** the `fx-collective` organization page lists its seven in-person and hybrid fixtures. `fx-online-talk` appears only with `x-op-geo: optional`.

### Blocked (unchanged)
1. **Production deploy of #152, #153, #156, #158 and #160.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **Public dev returns 502** through the migration proxy.
3. **OP-IOS-001 and the iOS private-choice rerun:** these need the physical devices.

### Still outstanding
- §2:
  - native report, block and deletion checks (iOS and Android repositories)
  - porting link-policy vectors v2 to the iOS, Android and extension repositories
  - pointing the iOS UI tests at `/api/v1/dev/fixtures`
- §3–§5.

## 14. Execution Handoff — Pending · 2026-12-10 (pass 7, 15:05–15:35 UTC)

Status: **PENDING**. The first slice of §3.1 (empty-search recovery) is on dev. Production and the iOS work are still blocked as described in §10–§13.

### Completed (openpride #162; on dev as `214d8802652a`; production pending the migration deploy path)
- **API `GET /api/v1/events/recovery`** takes the same query as `/events` and is read-only.
  - Returns `{total, options[{kind, count, patch}], kept[], resources}`.
  - Each option changes exactly one condition: any upcoming date, add online sessions, any time of day, any category, without the search words, or any way to attend. `count` is the number of extra results that change would add.
  - City, price (free or maxCost), accessibility, alcohol-free, family, age and language are never relaxed; they are listed in `kept`. Cancelled occurrences never count.
  - For a known city it also returns the count of reviewed local resources.
- **Discover (empty result):**
  - The selected conditions stay visible as chips, with a compact reason.
  - One primary action shows its preview count, followed by the other single changes and a note that the kept criteria stay as they are.
  - It links to the city's reviewed resources.
  - When no single change helps, it offers "Suggest a source" (`/capture`, which goes to review).
  - Applying an option changes only that condition; Undo restores the previous search exactly.
  - Online results stay in their own "remote" section.
- **Home:** for a signed-in member whose city has nothing, it previews "Add online sessions (+n)" and the resources link.
- **i18n:** en, pt-PT and es.
- **Tests:** `apps/api/test/search-recovery.db.test.ts` (3 tests): one condition per option, price, safety and accessibility never relaxed, and cancelled occurrences excluded. Local suite 187/187; CI green.
- **Dev API check:**
  - Porto, sports, max €4 → no options, `kept: [city, maxCost]`, plus the resources link.
  - Lisbon, culture, two-day window → any date +2, any category +1.
- **Scripted browser check:** a local build on the test database with fixtures, 390×844. The primary action, apply (only `from` and `to` removed, one result shown) and Undo (the original URL restored exactly) all pass. A tunnel to `ogp` is not permitted, and public dev returns 502.

### Not yet in this slice (§3.1 and onward)
- The private availability alert needs §3.2 saved searches (an additive saved-search record, delivery key and jobs), which are not started.
- Stale and uncertain facts are already marked on event cards. The recovery preview does not yet break counts down by freshness.
- §3.3–§3.6, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152, #153, #156, #158, #160 and #162.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **Public dev returns 502** through the migration proxy.
3. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 15. Execution Handoff — Pending · 2026-12-10 (pass 8, 15:35–16:55 UTC)

### Completed (openpride #164; on dev as `523e9aa589e8`, migration `0031_saved_searches.sql` applied; production pending the migration deploy path)
- **Data:** `saved_searches` has a strict scope: city (not required for online), a 7/14/30/60-day window, category, way to attend, and free or a max cost but not both. It also stores locale, timezone, in-app or no alerts, pause, expiry and a revision.
  - `saved_search_deliveries` is keyed `search:event:revision`.
  - Search words, accessibility and other personal filters are never stored; they stay in the device URL.
- **API `/api/v1/me/saved-searches`:**
  - GET, POST (201), PATCH (pause/resume, alerts, `expiresInDays`, scope; a scope change bumps the revision) and DELETE.
  - Owner-only, with strict zod validation.
  - Errors: `saved_search_limit` (10), `city_required` and `free_or_budget`.
- **Worker job `saved_searches`, every 15 minutes:**
  - It considers only published, non-stale events from hosts the member has not blocked or muted, created after the search.
  - It re-checks each search under a row lock and inserts deliveries with `ON CONFLICT DO NOTHING`, so concurrent runs and retries never double-notify.
  - A changed event is re-delivered at a new revision. Series the member already follows are recorded as `skipped/series_follow`.
  - It sends one `saved_search.match` in-app notice per search per run, and purges searches 30 days after expiry.
  - It is running on dev.
- **Privacy:** saved searches are included in the account export and deleted with the account.
- **Web:**
  - Discover has "Alert me" (guests get a sign-in link). It shows the exact scope, look-ahead, expiry, a "not saved" note and an in-app notification preview before saving.
  - My life → Saved lists each search with status, expiry and the current match count, plus pause/resume, extend 90 days, open in Discover and delete.
  - Copy is in en, pt-PT and es.
- **Tests:**
  - `apps/api/test/saved-searches.db.test.ts` (4 tests). Local suite 191/191; CI green.
  - Scripted browser check: a local build at 390×844 runs Discover → Alert me → save (201) → Saved → pause → delete with no console errors. The POST body contained no search words or accessibility filter.
  - Dev: `/api/v1/me/saved-searches` returns 401 when signed out; `/discover` returns 200.

### Caveats / not yet in this slice
- Delivery covers events **created** after the search was saved. A draft created earlier and published later is not matched yet; it needs a `published_at` cursor.
- Delivery is in-app only. Email and push still follow the member's separate notification settings, and no saved-search digest exists yet.
- §3.3–§3.6, §4 and §5.

### Blocked (updated)
1. **Production deploy of #152, #153, #156, #158, #160, #162 and #164.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. Public dev at https://dev.openpride.run is now responding (health OK at `523e9aa589e8`), so the 502 is resolved.
3. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 16. Execution Handoff — Pending · 2026-12-10 (pass 9, 17:40–20:30 UTC)

### Completed (on dev as `83f9627072bd`; migration `0032_event_published_at.sql` applied and backfilled; production pending the migration deploy path)
- **§3.2/§3.6 publication cursor (#166):**
  - New `events.published_at` column, set by a trigger the first time an event becomes published and backfilled from `created_at`.
  - Saved-search delivery now uses it as its cursor. A draft created before a search was saved and published afterwards now produces exactly one private update, including with concurrent runs and a retry. An event published before the search does not.
- **§3.4 unserved-city queue (#167):**
  - Admin-only `GET /api/v1/admin/unserved-cities` (`no-store`) and an **Unserved cities** admin tab (en, pt-PT, es).
  - Demand counts distinct real, non-suspended members with analytics consent and an active city-scoped saved search. Counts are bucketed down to multiples of k=5, and cities below k are omitted entirely.
  - Each city is compared with its public, non-stale 30-day supply against the launch gate; cities that pass are hidden. It links to the launch studio. Identities are never returned.
- **Attendance race fix (#167):** two concurrent first option choices by one member now answer 409 `stale` instead of a 500 from the unique violation. This was the root cause of the flaky `attendance.db.test.ts` (2 failures in 5 runs before, 0 in 8 after).
- **Tests:** saved-searches 5/5 (new publication-cursor test) and new `unserved-cities.db.test.ts`. Suite 193/193; CI green.

### Not yet in this slice
- §3.4 still needs the organizer side: a source or poster suggestion shown next to the editable draft with conflict and duplicate flags. The admin queue also does not yet show source health, rights expiry, held items, corrections, job failures or rollback in one view; these exist as separate admin tabs.
- §3.5 (Concierge plan, preview and receipt), §3.6 metric comparisons, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#167.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 17. Execution Handoff — Pending · 2026-12-10 (pass 10, 20:30–22:30 UTC)

### Completed (on dev as `c99399f1768a`; production pending the migration deploy path)
- **§3.4, the organizer side (#169):**
  - **Extraction is now a proposal.** Details extracted from text, a link or a poster appear as a change preview against the current form: "Now" next to "From the source", per field.
    - A value the organizer already typed is flagged "Differs from yours" and left unticked, so it stays as typed unless the organizer explicitly ticks it.
    - Uncertain fields are marked "Check this".
    - Only the selected changes are applied. Nothing is saved or published by applying.
  - **Duplicate check endpoint, `POST /api/v1/organize/duplicates`:**
    - Candidates are public published or cancelled events, plus drafts the caller can edit, starting within 36 hours of the proposed start.
    - A candidate either shares the source or ticket link (ranked first) or has the same title after accent and case folding, or one title contains the other.
    - Other people's drafts are never revealed. The request schema is strict, rate-limited and `no-store`.
  - **Duplicate review before saving.** Saving a new draft first lists likely duplicates, linking to the public event or to the organizer's own draft. Saving then needs an explicit "It is a different event — save the draft". Publication remains a separate, explicit step.
  - Copy is in en, pt-PT and es.
- **CodeQL follow-up (#170, closes alert 74):** trailing-slash stripping on user input no longer uses a regex.
- **Tests:**
  - New `organize-duplicates.db.test.ts`. Suite 194/194.
  - Scripted browser check: a local build at 390×844 with a stubbed extraction.
    - The conflict was kept by default and taken only when ticked.
    - The duplicate review appeared for the existing event, and confirming created the draft.
    - No console errors.
  - On dev, the endpoint answers 401 when signed out.

### Not yet in this slice
- A member's "Suggest a source" capture still goes to their private plan and staff review. It does not yet become an organizer draft; that needs an organizer to claim the capture.
- A combined admin operations view (source health, rights expiry, held items, corrections, job failures, rollback). These exist as separate admin tabs today.
- §3.5 (Concierge plan, preview and receipt), the §3.6 metric comparisons, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#170.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 18. Execution Handoff — Pending · 2026-12-10 (pass 11, 22:45–23:40 UTC)

### Completed (openpride #171; on dev as `240f173e5f48`; production pending the migration deploy path)
- **§3.4 suggested source → organizer draft.** A member's saved link (a capture) now has a card, "Do you organize this event?", which opens the existing organizer form prefilled.
  - Only the structured details and the source link are handed over. The member's private notes never are.
  - A start time the member typed without an offset is read in the event's zone, so it does not shift with the browser's zone.
  - Facts without structured page evidence (start, zone, venue, city, price) are marked "check this".
  - The organizer then goes through the normal review: every field is editable, the pass 10 duplicate review runs before the draft is saved, and publication is a separate, explicit step.
  - The card is hidden for cancelled sources and for links that already match a listed event.
  - Copy is in en, pt-PT and es.
- **Checks:**
  - Local Playwright run with the browser in Europe/Lisbon and the event in America/New_York: the start stayed 20:00 in the event's zone, the source link was carried over, five fields were marked to check, notes did not appear and there were no console errors.
  - Suite 194/194; CI and CodeQL green. The dev bundle contains the new card.

### Not yet in this slice
- A combined admin operations view (source health, rights expiry, held items, corrections, job failures, rollback). These are separate admin tabs today.
- §3.5 (Concierge plan, preview and receipt), the §3.6 metric comparisons, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#171.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 19. Execution Handoff — Pending · 2026-12-10 (pass 12, 23:40–23:59 UTC)

### Completed (openpride #173; on dev as `ba65420b3ec1`; production pending the migration deploy path)
- **§3.5 stale-proposal invalidation.** When a Concierge plan is proposed, it now records the revision and status of every event it references.
  - At confirmation the server re-checks those events. If any event changed, was cancelled, was removed or hidden, or moved to another status, the confirmation is refused with 409 `proposal_stale`.
  - In that case the run is cancelled with no side effects, its pending steps are skipped and the refusal is audited as `workflow.stale`.
  - Replanning takes fresh data, and the replanned run confirms normally.
  - The web app shows a message in en, pt-PT and es saying nothing was saved and inviting a new plan.
- **Checks:**
  - `workflow-stale-proposal.db.test.ts` covers changed, cancelled and hidden events, the confirm after a replan, and the event-reference walk.
  - Suite 196/196; web and API typecheck pass; CI and CodeQL green. Dev is healthy.

### Not yet in this slice
- A combined admin operations view (source health, rights expiry, held items, corrections, job failures, rollback).
- The rest of §3.5 (a richer plan preview and receipt), the §3.6 metric comparisons, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#173.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 20. Execution Handoff — Pending · 2026-12-10 (pass 13, 23:59 UTC)

### Completed (openpride #175; on dev as `680504a8055b`; production pending the migration deploy path)
- **§3.4 combined admin operations view.** A new admin-only "Operations" tab is backed by `GET /api/v1/admin/ops`. The endpoint only reads and is never cached. The tab gathers, in one place:
  - Source health: degraded, failing or switched-off sources.
  - Source rights: terms not reviewed, review older than 365 days, or review due within 30 days.
  - Held news items, grouped by hold reason.
  - Open corrections and duplicates, including held news duplicates.
  - Job failures and permanently failed outbox deliveries.
  - Import batches from the last 30 days that can still be rolled back.
- Each section links to the tab that acts on it. Demo sources are excluded and reporter identities are never returned. Copy is in en, pt-PT and es.
- **Checks:**
  - `admin-ops.db.test.ts` (delta-based): moderators get 403; checks the rights states and the rollback window; demo sources are excluded and reporter ids do not appear.
  - Suite 197/197; API and web typecheck pass; CI and CodeQL green.
  - Local Playwright run in pt-PT at 390 px and 1280 px: no horizontal overflow, no console errors, and the section links route to the right tab.
  - Dev is healthy, and `/api/v1/admin/ops` returns 401 without a session.

### Not yet in this slice
- The rest of §3.5 (a richer plan preview and receipt), the §3.6 metric comparisons, §4 and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#175.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 21. Execution Handoff — Pending · 2026-12-11 (pass 14, 00:00–00:20 UTC)

### Completed (openpride #177; on dev as `0f87c1ba8ae5`; production pending the migration deploy path)
- **§3.6 metric comparisons.** Pilot metrics and the admin Metrics tab now add, compared against the saved baselines:
  - Zero-result recovery: new consented client counters `zero_result_shown` and `zero_result_recovered`, tracked from the Discover recovery actions, the "also online" offer and the resources link. DNT/GPC is honored by the existing tracker.
  - Watches: created and kept (not paused or deleted).
  - Alerts: delivered and read rate.
  - Organizer time from draft to publication, P50 and P90, for organizer-created events only (imports excluded).
  - AI tokens and calls per confirmed action.
- All of these are aggregates from real accounts only. Anything below k=5 is suppressed, and no ids or emails are returned. Copy is in en, pt-PT and es.
- **Checks:**
  - `pilot-metrics-comparisons.db.test.ts` covers the allowlist, counter deltas, rate bounds and the absence of identifiers.
  - Suite 199/199; API and web typecheck pass; CI green. Dev is healthy, and the endpoint returns 401 without a session.
- **Limits:**
  - Recovery and alert-read numbers only start accumulating from this release, so the first meaningful comparison needs a baseline captured after it.
  - "Read" means the in-app notification was marked read; it is not a click-through.

### Not yet in this slice
- The rest of §3.5 (a richer plan preview and receipt), §4 (provider rollout) and §5.

### Blocked (unchanged)
1. **Production deploy of #152–#177.** This waits for `deploy.sh` `HOST` to point at `prod-n-r`. Do not deploy to `ogp`.
2. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 22. Execution Handoff — Pending · 2026-12-11 (pass 15, 00:25–01:30 UTC)

### Production blocker resolved: #152–#181 are live
- Before changing anything, re-checked hosting: `openpride.run` resolves to 51.79.96.92 (`prod-n-r`). That host was serving `230e491d5e17` and is now reachable over SSH as `ubuntu` with sudo.
- Took a pre-release DB dump: `/var/backups/openpride/prod-pre-release-20261211003833.dump` (root, 0600, 84 table-data entries). It was made as the app user because the DB uses peer auth.
- Aligned release-directory ownership with the old host: `/srv/openpride/prod` and `releases` are now `ubuntu:openpride`, mode unchanged.
- Release #179 (develop → main) deployed with `DEPLOY_HOST=prod-n-r bash deploy/deploy.sh prod`:
  - Healthy at `f2d3412bca08`, with migrations 0031 and 0032 applied.
  - API and worker are active; the admin and member endpoints return 401 without a session.
- Release #181 (#180, web only) deployed: production is healthy at `c1a6673017cc`, and the production bundles contain the new copy.
- **From now on, prod releases use `DEPLOY_HOST=prod-n-r`. Never `ogp`.**

### Completed (openpride #180; dev `48d9e6269dfa`; production `c1a6673017cc`)
- **§3.5 preview and receipt UX.**
  - The run view shows the inputs the run used, with internal ids hidden.
  - Each proposed write has an "Exact change" disclosure showing the scope, provider and fields. It is bound to the confirmation digest.
  - Confirming a stale offer now refreshes the run. The cancelled view explains why and offers replanning with fresh data.
  - Copy is in en, pt-PT and es.
- **Checks:**
  - Local Playwright run at 390 px: real run → event changed → confirm → stale-cancelled notice and the replan control. No overflow; only the expected 409 in the console.
  - Suite 199/199.

### Not yet in this slice
- §4 provider rollout (the Lisbon gate and Agenda Cultural review, Eventbrite and Google Calendar, OpenParty and OpenMedia, transit and Apple) and §5.

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 23. Execution Handoff — Pending · 2026-12-11 (pass 16)

### Completed (openpride #183, release #184; dev `1574180`, production `f2a6d7db4179`; prod header audit 0 overflow)
- **QA-20261210-OP-LP-001: header overflow at 930/1024 px.** On prod, the header overflowed by 189 px at 930 and 95 px at 1024, and "Criar conta" was off-screen.
  - Fix: between 900 and 1199 px the nav is compact, "Home" is hidden (the logo already links home), Concierge is icon-only with an sr-only label, and the CTAs don't wrap.
  - Local Playwright audit, guest and signed-in, in pt-PT, en and es from 320 to 1280 px: 0 overflow, and sign-up and My Life are visible (sign-up is hidden below 640 by design).
- **QA-20261210-OP-WEB-003: /me tabs.** All 10 tabs, including Moderação, are keyboard-reachable at 930 and 390 px.
  - A focused tab is now scrolled fully into view: `scrollIntoView({inline:'nearest'})` on focus, plus `scroll-padding-inline` on `.tabbar`.
  - The audit now finds 0 tabs partly out of view.
- **QA-20261210-OP-LP-003 (color-scheme part):** added `<meta name="color-scheme" content="light dark">`. The meta and the root `color-scheme` follow the light, dark or system preference.
- **QA-20261210-OP-WEB-001:** the localized 429 with its retry delay (seconds or minutes) was already in place and tested in `rate-limit-csrf.db.test.ts`, and so was keeping the input on capture and Concierge.
  - Fixed here: a failed Concierge send no longer leaves an orphan user bubble. The text goes back into the box, so a retry doesn't show a duplicate.
- **QA-20261210-OP-WEB-004 (partial):** an empty resource category now explains the verification policy and offers an "All" action (en, pt-PT, es).
  - Checked and left unchanged: RSVP counts are updated only on a successful response and then reloaded (there is no optimistic count to roll back). The account menu button already has an sr-only label.
- **Checks:** API suite 199/199; web typecheck and build pass.

### Not yet in this slice
- LP-003: an audit of PT-PT "tu" phrasing.
- WEB-004: localized place and language names, and standardized English.
- LP-002 proof (membership-only activity disappearing when someone leaves or is revoked).
- WEB-002: tracing the intermittent city error.
- The P2 items in §5.
- §4 provider rollout.

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 24. Execution Handoff — Pending · 2026-12-11 (pass 17)

### Completed (openpride #186, release #187; dev `8feb855db4ab`, production `31b9064e9982`)
- **QA-20261210-OP-LP-003, PT-PT "tu" phrasing:**
  - Changed 137 pt-PT strings from the formal register (Escolha, Tente, você, seu/sua, lhe, por si) to informal "tu". No keys changed.
  - Third-person text was left as it is: about events or organisations, about invitees, or in admin views about another member.
  - The production pt-PT chunk now contains "Escolhe uma cidade" and "Tenta novamente".
- **QA-20261210-OP-WEB-004, localized names:**
  - Language codes on events, places and resources now show as names in the reader's language: `en, es, pt-PT` reads as "inglês, espanhol e português europeu", "English, Spanish, and European Portuguese", or "inglés, español y portugués de Portugal". This uses `fmtLanguages` (Intl.DisplayNames + ListFormat).
  - ISO country codes on events and the cities list use `fmtCountry`.
  - City names are kept as their local proper names.
- **QA-20261210-OP-LP-002, live proof:**
  - Suggestions are labelled "Suggested public groups", with a hint that they are not posts from the reader's groups.
  - `group-membership.db.test.ts` covers this in the suite.
  - Added a live section to `deploy/qa/journey-dev.mjs` with 14 checks: a private group is never suggested; a non-member cannot read it; a join request needs approval; an approved member sees the activity; leaving makes it disappear; rejoining brings it back; removal makes it disappear again and blocks reading.
  - Dev result: 14/14 pass. The test post is deleted and the synthetic accounts are deleted at the end. The emptied private group stays because there is no group-delete API.
- **QA-20261210-OP-WEB-002, city error:**
  - The root cause was found and fixed in pass 7: Postgres 53300 slot exhaustion, now handled with retry/backoff, a 503 `service_busy` with Retry-After, and a client retry.
  - Bounded concurrency test, 120 requests at 20 in parallel: prod `/api/v1/cities` returned 200 for all 120, and dev `/api/v1/cities/lisboa` returned 200 for all 120.
  - The prod journal has had 0 slot-exhaustion lines since 10 Dec.
  - On prod, `/cities/lisboa` returns an honest 404 `not_found` because no city is launched there yet; it is not a server error.
- **Recurring QA restored on prod-n-r:**
  - `openpride-qa.service` had been failing since the host move: `/srv/openpride/qa/run-qa.sh` was missing (203/EXEC).
  - Reinstalled the scripts. The latest run is dev 44/0 and prod 20/0, with results in `/var/lib/private/openpride-qa/last.json`.
  - The README now names prod-n-r.
- **Checks:** API suite 199/199; web typecheck and build pass.

### Not yet in this slice
- §5 P2 items:
  - LP-003/004/005 (09 Dec)
  - WEB-005 and WEB-007 to WEB-010
- §4 provider rollout:
  - Lisbon gate and Agenda Cultural
  - Eventbrite and Google Calendar
  - OpenParty and OpenMedia
  - transit and Apple

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 25. Execution Handoff — Pending · 2026-12-11 (pass 18)

### Completed (openpride #189, #191; release #190; dev `00bfbb85f428`, production `017cd3409e23`)
- **QA-20261209-OP-WEB-009:**
  - App pages returned 200 for GET but 404 for HEAD. HEAD now matches GET: `/`, `/discover` and `/account-deleted` all return 200 on prod.
  - Permissions-Policy is now `microphone=(self)`, because the event editor's dictation needs the mic. Geolocation is now `geolocation=()`; nothing uses it.
  - The CSP no longer allows the unused Google Fonts.
  - The sitemap is correct: prod has no launched city hubs, so none are listed.
  - Test `http-parity-policy.db.test.ts`.
- **QA-20261209-OP-WEB-010:**
  - Phone numbers and emails in resource and organisation contact text are now explicit `tel:`/`mailto:` links. They are labelled "Call …"/"Email …" in en, pt-PT and es, and nothing dials automatically.
  - Admission is now stated once per event in comparisons: it was a hidden term plus "Admission:" repeated in the value.
- **QA-20261209-OP-WEB-007:**
  - Unknown prices read "Check price" everywhere: Concierge, attendance options and plans.
  - Price caps already excluded unknown prices (verified in the SQL).
  - Result cards now have a Compare toggle, using the same tray and 3-event limit as the event page; a 4th is refused with a toast.
  - Comparisons show full localized dates, e.g. "domingo, 13 de dezembro de 2026, 14:53 – 16:53".
- **QA-20261209-OP-WEB-008 (deletion):** after deleting their account, the user lands on a persistent, signed-out `/account-deleted` page that explains what was removed. The heading is focused. Before, only a toast appeared before redirecting home.
- **QA-20261209-OP-LP-002:** the bottom nav is now opaque when backdrop blur is unsupported or the user prefers reduced transparency.
- **QA-20261210-OP-WEB-005:** already done in pass 9: the redirects and the deterministic rolling dev fixtures (`devFixtures.ts`, the `dev_fixtures` job).
- **Checks:**
  - API suite 201/201; web typecheck and build pass.
  - Local Playwright run at 390 px in pt-PT: 17 cards with Compare and the limit toast, the compare page, and the deletion page; 0 overflow.
  - Recurring QA after the release: dev 44/0, prod 20/0.
  - CodeQL had flagged a substring check in the new test; replaced with exact CSP directive asserts (#191).

### Not yet in this slice
- WEB-008, remaining sub-items:
  - duplicate summaries and carets
  - guided-link, capture spacing and scroll polish
  - consented analytics on navigation
  - map/list toggle
  - community empty state
  - safe demo entry
- LP-003 (09 Dec): Spanish labels at 320 px, and the hero wrap.
- LP-004 and LP-005: sibling links, card grid and imagery, and a server-side `<html lang>`.
- §4 provider rollout.

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 26. Execution Handoff — Pending · 2026-12-11 (pass 19)

### Shipped (develop #193, #195; releases #194, #196; prod 983201db04a2 on prod-n-r)
- **QA-20261209-OP-LP-005 (server `<html lang>`):** the first HTML byte now carries the reader's language. It uses the saved `op_locale` cookie, else Accept-Language, and sets a matching localized home `<title>` with `Vary: Accept-Language, Cookie`. Verified on prod: an `es` request gets `<html lang="es">` and the Spanish title.
- **WEB-008 community empty state:** an empty feed now explains what to do, with create group / sign up, events and resources actions, in en, pt-PT and es.
- **§4 "Agents – Start here!" (current tools / AI connections):**
  - New endpoints: `/AGENTS.md` (also `/agents`, `/agents.md`), `/llms.txt`, `/llms-full.txt`, `/openapi.json` (OpenAPI 3.1), `/api/docs` (server HTML), `/.well-known/agent-card.json` and `POST /mcp`.
  - `/mcp` speaks JSON-RPC 2.0: `initialize`, `ping`, `tools/list`, `tools/call`, and batches of up to 10.
  - Everything is generated from the existing 16-tool registry (`apps/api/src/ai/tools.ts`).
  - Anonymous MCP exposes only the 6 side-effect-free `public:read` tools. Member, inference and URL-fetching tools are refused with `-32602`. Member actions still need a signed-in session, explicit confirmation and revocable links in the app.
  - Errors are JSON-RPC: `-32600` / `-32601` / `-32602`, and `-32000` with 429 plus Retry-After at 60 calls per minute per IP. `GET /mcp` returns 405 JSON and a non-JSON POST returns 415. No machine endpoint returns the SPA shell anymore.
  - Test `apps/api/test/agents-discovery.db.test.ts` covers content types, schemas, scope filtering, errors, the rate limit and a real `tools/call` round trip.
- **Already satisfied (verified this pass):**
  - LP-003 at 320 px: labels are distinct, words wrap and there is no overflow.
  - WEB-008 analytics flush on pagehide.
  - The CityHub map/list toggle.
- **Ops:** the prod `openpride-qa.service` had been failing since the host move because its scripts were missing. Reinstalled them in `/srv/openpride/qa`; the 4-hour timer is active.
- **Checks:** API suite 206/206. Dev and prod curl probes all returned 200 with the correct content types, plus a live `city.resolve` round trip.

### Not yet in this slice
- LP-004 sibling links; LP-005 card grid and imagery.
- WEB-008 remaining polish: duplicate summaries and carets, guided-link and capture spacing, safe demo entry.
- §4 provider rollout:
  - Lisbon gate and Agenda Cultural
  - Eventbrite and Google Calendar
  - OpenParty and OpenMedia
  - transit and Apple
  - population and commercial rollout
- Authenticated (member-scope) MCP with OAuth consent and revocation is deliberately not exposed yet. Anonymous MCP is read-only.

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.

## 27. Execution Handoff — Pending · 2026-12-11 (pass 20)

### Shipped (develop #198; release #199; prod 5a192ac4cef5 on prod-n-r; prod /api/v1/auth/demo → 404, methods.demo=false)
- **QA-20261209-OP-WEB-008 (remaining items):**
  - **Demo entry:** outside production, sign-in offers "Continue as Demo Member". It uses the shared, labelled demo account, and only while that account has the plain member role; admin and moderator are refused. The route is rate-limited and is not registered in production.
  - **Duplicates removed:**
    - `/me/privacy` and `/welcome` show one "Language" label (`LocaleSelect labelledExternally`).
    - The event summary is no longer repeated when the description equals it.
  - **Links and text:**
    - `/concierge?tab=guided` opens Guided workflows.
    - The sign-in prompt's text no longer runs together.
  - **Selects:** styled selects reset the native arrow explicitly (`-webkit-` and `-moz-appearance`, `::-ms-expand`), so only one caret shows.
  - **Already fixed earlier:** scroll reset is handled by ScrollRestoration, and analytics already uses sendBeacon/keepalive.
  - **Not changed on purpose:** the city map stays as links to OpenStreetMap, so no third-party map tiles load when a page opens.
- **QA-20261209-OP-LP-004:** the footer has an "Other Open Group apps" section linking to OpenParty and OpenMedia, both public and non-adult. The links are plain, with `rel=noopener` and no tracking parameters, in en, pt-PT and es.
- **QA-20261209-OP-LP-005:**
  - Upcoming events now use a balanced grid: 3 columns on wide screens when the count is a multiple of 3.
  - An original, in-house SVG illustration was added (`/illustrations/community.svg`, so no third-party rights).
  - The My life card now links to `/me`, matching the nav.
  - The server-side `lang` and `title` were done in pass 19.
- **Checks:**
  - API suite 207/207; web typecheck and build pass.
  - Playwright on dev at 1440 and 390 px:
    - 1 image and 2 sibling links on the home page.
    - Every My life link points to `/me`.
    - 3 grid columns at 1440 px; no overflow.
    - Demo sign-in works; one Language label on the privacy page.
    - `?tab=guided` selects Guided workflows.

### Not yet in this slice
- §4 provider rollout:
  - Lisbon gate and Agenda Cultural
  - Eventbrite and Google Calendar
  - OpenParty and OpenMedia capabilities
  - transit and Apple
  - population and commercial rollout
- Member-scope MCP with OAuth consent.

### Blocked
1. **OP-IOS-001 and the iOS reruns:** these need the physical devices.
