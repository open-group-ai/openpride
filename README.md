# OpenPride

**OpenPride** is the global, public, non-adult LGBTQ+ community and lifestyle platform of Open Group.

OpenPride brings together community discovery, events, news and culture, social participation, personal planning, organizations, creators, inclusive businesses and an AI-powered Pride Concierge. Its mission is to make it easier for LGBTQ+ people and allies to find community, participate safely, organize activities and manage the parts of life that connect them.

## Product direction

- A year-round digital home for LGBTQ+ life, not only a Pride-season event directory.
- Events and local community discovery as the initial growth engine.
- Pride Concierge as the defining AI experience.
- Community members receive free access to essential discovery, news, safety and participation features.
- Sustainable revenue comes primarily from organizer tools, ticketing, business services, sponsorships and creator partnerships.
- Privacy, safety, consent and member control are foundational.

## Canonical creation specification

[OP-2026-12-05-01 — Full autonomous app creation and implementation specification](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks (OP-2026-12-05-01, `2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md`; check active/, pending/ and completed/ for its current state))

Status (2026-12-06): production live at https://openpride.run (main `07d9913`, verified — City Launch Studio; earlier releases `2ea4dce`, `5c52b73`) and development at https://dev.openpride.run (`develop`). Web app, API, admin console, City Graph, Pride Passport, Group Plans and Concierge workflows, calendar/maps connectors, privacy-safe analytics and 4-hourly QA are delivered; the iOS app is built and tested but App Store submission is externally blocked. The baseline OP-2026-12-05-01, follow-on OP-EVO-2026-12-05-01 and product-evolution task OP-EVO-2026-12-06-01 are in `prompts/tasks/pending/` with dated Execution Handoffs. Task files under `prompts/tasks/` are the authoritative status record.

## Repositories

- Web, API and agents: https://github.com/open-group-ai/openpride
- Native iOS (SwiftUI): https://github.com/open-group-ai/openpride-ios
- Repository and feature index: https://github.com/open-group-ai/index-openpride
- Product documentation: https://github.com/open-group-ai/docs-openpride
- Engineering documentation: https://github.com/open-group-ai/docs-dev-openpride

## Domain

- Production: https://openpride.run
- Development: https://dev.openpride.run (subject to approved infrastructure and DNS provisioning)

## Working rules

Read and follow https://github.com/open-group-ai/prompts/blob/main/AGENTS.md and the repository's AGENTS.md before implementation. The expected promotion path is develop → main → production, subject to the current Open Group release policy.

### Public iOS storefront

Set `OPENPRIDE_PUBLIC_APP_STORE_ID` in the web build environment only after
Apple's public lookup confirms the listing for `run.openpride.app` in the target
storefront. The build uses that numeric ID for Safari's Smart App Banner and
the landing page's App Store link. Leave the setting unset until the listing
is publicly available. Verify both entry points on the staged release before
promoting the configured build.
