# openpride.run | City events
STATUS: pending
OWNER: none
UPDATED: 2026-12-26T18:19:38+00:00
DONE: The City events feature and design requirements are recorded together with their source and acceptance checks. This entry records scope only and makes no delivery claim.
NEXT: Compare the requirements with current changes and release evidence. Claim only outstanding work and verify feature and design results separately before closing.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/blob/16e0b2f7278ea152ba887bbcd0a3b2087bc92bc2/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md

## Feature
Follow [feature workflow](https://github.com/open-group-ai/prompts/blob/main/feature.md).
Verify steward-approved city events and passport eligibility against signed partner participation evidence and withdrawals.

### Feature acceptance and tests
Submit an unapproved event, approve it, replay participation evidence and withdraw it. Verify counts reconcile without exposing attendees.
Verify access boundaries, persistence and retries with isolated success and failure fixtures.

### Feature delivery
Record the implementation PR, CI results and deployed dev and production revisions for City events. Verify the contract on both releases.

## Design
Follow [design workflow](https://github.com/open-group-ai/prompts/blob/main/design-task.md).
Show approval status, evidence freshness and privacy controls for participation on the city event detail.

### Design acceptance and tests
Use the City events feature fixture above. Check that the visible state and available actions match the underlying result before and after recovery. Test keyboard access, accessible names, phone and desktop layouts, both themes, loading, empty and error states in affected clients.

### Design delivery
Record changed screens, component test results and the UI commit included in each verified release. Coordinate a single deployment with feature work.

## Scope and delivery
Use [the app specification](https://github.com/open-group-ai/openpride/blob/16e0b2f7278ea152ba887bbcd0a3b2087bc92bc2/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) for contracts and existing priorities. Check current code, task records and PRs before changes. Preserve in-flight work and never repeat shipped work. Close uncovered criteria or regressions in this journey. Use isolated worktrees for openpride, openpride-chrome-extension, openpride-ios, openpride-android. Verify origins and claims before writing. No real transactions or external messages.

Use [AGENTS](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md) and [CLAUDE](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md) in this same group chat. No additional chats. Track both tasks for this app. Resolve CI, merge and deploy changes to dev and production each pass. Record tests, PRs, both deployed revisions and remaining gaps per app. At 2026-12-26T22:19:38+00:00 finish delivery only.
