# AGENTS.md — OpenPride

Read and follow the canonical Open Group instructions before working:
- https://github.com/open-group-ai/prompts/blob/main/AGENTS.md
- https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md

Read the selected [permanent task file](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) and its linked requirements on the current GitHub default branch. Keep the flat path and original finding IDs. Claim only unowned work with a current SHA and a unique owner, then verify ownership on GitHub.

## Product authority
OpenPride is the global, public, non-adult LGBTQ+ Community & Lifestyle platform. It is not a dating app, adult app, auditing app or generic AI chatbot. Events and local community discovery are the initial growth engine; Pride Concierge is the defining differentiator.

## Non-negotiable rules
- Canonical production domain: https://openpride.run. Do not assume ownership of openpride.fun.
- Keep OpenPride completely separate from adult apps, adult data, adult infrastructure and adult promotion.
- Use OpenHome as the Open Group design reference while creating a distinct OpenPride identity and palette.
- Keep light mode as the default; support dark mode and accessibility.
- Do not require members to disclose sexual orientation, gender identity or pronouns.
- Never infer sensitive identity traits or use them for advertising, ranking or eligibility.
- Never sell member data or expose private group membership, exact private locations or attendee lists.
- Every app owns its data. Integrate through verified APIs, scoped authorization and signed contracts; never access another app's database directly.
- OpenParty is the preferred event engine; OpenMedia is the preferred social and creator foundation. Verify their current release state and APIs before depending on them.
- Do not duplicate functioning Open Group systems.
- AI must not fabricate events, news, availability, user activity, bookings, payments or successful actions.
- Deterministic code owns permissions, payments, scheduling, capacity, privacy and state transitions.
- External publication, messaging, purchases, bookings, permission changes and sensitive disclosures require exact preview and confirmation unless a user has configured a narrowly scoped, revocable preauthorization.
- Keep secrets out of Git, prompts, logs, screenshots and documentation. Retrieve credentials only through the authorized 1Password service account.
- Keep public, development, test, demo and production data separate.
- No fake buttons, dead ends, misleading success states or unverified integration claims.
- Update the feature index, product/engineering docs and relevant QA records when implementation is verified.

## Engineering and delivery
- Primary branch: develop. Promotion: develop → main → production.
- Fetch and inspect before modifying; preserve all existing work.
- Use focused, incremental builds and affected tests only. Never run full test suites or full-suite builds during deployment.
- Test with synthetic accounts and isolated databases. Never run destructive tests against production.
- Follow required CI and external release gates. No agent QA, delegation, QA waiting, smoke tests or walkthroughs. Keep Miguel’s reports and link fixes to their GitHub task files.
- Promote the exact reviewed artifacts through approved Open Group workflows. Verify the deployed revision, service readiness and rollback point.
- Update STATUS, OWNER, UPDATED, DONE, NEXT, BLOCKER and REF in the same permanent task file. Release ownership on handoff and verify the default branch. Keep incomplete requirements open.
