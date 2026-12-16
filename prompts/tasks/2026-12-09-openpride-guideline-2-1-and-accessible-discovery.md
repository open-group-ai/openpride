# OpenPride App Review recovery and accessible discovery

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T14:44:17Z
DONE: Deployed incomplete feed protection and local shortlist fixes through d9c31f2661f4. Fifteen focused checks, component, types, CI, backups and readiness passed. Reviewed all five GitHub logs. AgendaLX returned 380 records, none eligible with confirmed time. Updated the Apple draft and pilot evidence.
NEXT: The December 7 owner must verify the live thread, territories and footage before replying. Retry the pilot after source review, organizer confirmation and steward assignment.
BLOCKER: Apple still rejected build 202612060001. Tester invited, neither Mac has online hardware. Drive needs reauthentication. Publisher, native distribution and partner grants remain outstanding.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/pending/2026-12-09-openpride-guideline-2-1-and-accessible-discovery.md https://github.com/open-group-ai/openpride/pull/259 https://github.com/open-group-ai/openpride/pull/261 https://github.com/open-group-ai/docs-dev-openpride/pull/19 https://github.com/open-group-ai/docs-dev-openpride/pull/20

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride App Review recovery and accessible discovery

**Task** OP-EVO-2026-12-09-01 · **Status** PENDING · **Priority** P0 App Review, then P1 product and QA · **Scope** Landing, web, iOS, Android and Chrome

Resolve the iOS Guideline 2.1 request with evidence from the actual release candidate. Then help people choose an outing they can attend by showing which practical details the event source has confirmed, what remains uncertain, and how to find a suitable alternative. Pilot the experience with real local inventory and carry the same evidence into each client.

## 1. Starting point and ownership

Follow the canonical [AGENTS.md](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md), [CLAUDE.md](https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md), [GOOGLE.md](https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md) where applicable, and [OpenPride instructions](https://github.com/open-group-ai/openpride/blob/develop/AGENTS.md). Use Remote Desktop Commander and GitHub for the execution audit. Read the latest task history and all five Drive logs again before making changes. Renew live evidence when a release or external dependency may have changed.

| Existing work | Coordination |
| --- | --- |
| [App Review and private group planning](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/active/2026-12-07-openpride-app-review-and-private-group-planning.md) | This task advances the same Guideline 2.1 case. Agree execution ownership in GitHub before changing App Store Connect. Use one Apple record, version train, response draft and receipt. Link the new evidence back to the earlier task. Its group voting and privacy work stays with that task. |
| [Autonomous product evolution](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md) and [Trusted local planning](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md) | Reuse City Launch Studio, the organizer review queue, AgendaLX activation and the current inference controls. The Dec 6 submission receipt is historical. Follow the Dec 7 correction and refresh the actual status. |
| [Baseline](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/pending/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md) and [City Graph and Passport](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/pending/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md) | Reuse existing event and place IDs, organizer roles, moderation, and export/deletion. Keep the original pilot gate and public/non-adult product boundary. |
| [Cross-platform capture and distribution](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md) | Coordinate exact builds, signing, claims, URLs and first store releases with its owner. Use the existing capture handoff and link rules. |
| [Day-of companion](https://github.com/open-group-ai/openpride/blob/18c6add9ca80bc2204dc596d65d325fd96356e66/prompts/tasks/pending/2026-12-08-openpride-day-of-companion-offline-transit.md) | Three passes through [handoff #83](https://github.com/open-group-ai/openpride/pull/83). Web next stop, memory-only offline view, calendar conflict handling and deterministic/Concierge plan recovery already shipped. Native recovery reads existing diffs/receipts. Reuse the released pieces and link unresolved transit, reminders, offline persistence and device checks to their original owners. |

GitHub snapshot for this specification is web/API develop `18c6add`, main `cca2914` ([latest product release #82](https://github.com/open-group-ai/openpride/pull/82)), iOS develop `7709bd1`, Android develop `49bcc64`, Chrome develop `8a13765`. Develop includes documentation and source changes beyond the selected Apple build. The web repo contains the shared TypeScript packages, Fastify/PostgreSQL API, worker, web and deployment definitions. iOS, Android and Chrome have separate repos and pipeline gates. Use the [feature index](https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md) and [engineering release docs](https://github.com/open-group-ai/docs-dev-openpride/tree/develop/releases). Both environments returned healthy database and migration state through `0022_plan_recovery.sql`. Production reported `cca29147550f` and development `c14fc3723791`. The production host also reported the scheduled OpenPride QA timer active. Recheck [production readiness](https://openpride.run/readyz), [development readiness](https://dev.openpride.run/readyz), migration state and [QA timer and smoke procedures](https://github.com/open-group-ai/openpride/tree/develop/deploy/qa) before deployment.

Remote Desktop Commander listed Mac128 and Mac48 online. Mac128 had no available iPhone or iPad in the Xcode/USB cross-check. Mac48 listed previously paired iPhone and iPad, both unavailable. That is a device availability result, and this task starts without a recording. The Dec 8 transcript pass found a matching Claude session but did not establish complete semantic review or an Antigravity project match. Retain OP-EVO-005 and cite any newly recovered handoff before changing its status.

## 2. P0 — Resolve Guideline 2.1 before replying

**Release identity.** Use [OpenPride in App Store Connect](https://appstoreconnect.apple.com/apps/6843588720/distribution/ios/version/inflight), Fortune Comet, Apple ID `6843588720`, bundle `run.openpride.app`, iOS 1.0.0, original submission `9bd085e2-b658-4928-9337-a9b94ac1e2a9`. Start from the [existing seven-answer draft](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-07-app-review-guideline-2-1-response-draft.md). Reconcile the live App Review thread, build assignment, review details, screenshot sets, privacy, rating, countries, support URL and rights disclosures. Record any newer Apple response or build and use the live submission. If Apple permits a metadata-only resubmission and the attached build passes, use that build. If the build has a release-blocking defect, merge the smallest affected fix, archive and sign on Mac128, upload through the established release pipeline and use the new processed build for every subsequent check. Record source commit, marketing/build versions, artifact digest, supported device families and submitted build resource. Avoid pulling unverified features from develop into the rapid recovery release. Preserve the App Store identity and approved metadata.

Authenticated App Store Connect readback on Dec 9 found the version and submission item `REJECTED`, submission `UNRESOLVED_ISSUES` and release method manual. The sole attached build is `202612060001` (`VALID`), from [iOS source cade86c](https://github.com/open-group-ai/openpride-ios/tree/cade86cbe8bf8276482cddda582e95434abdc599). The archive matches that build. Its target supports iPhone and iPad from iOS 18.0. Review sign-in fields exist and need an actual login test. The current Notes mention AgendaLX and Lisboa, and there are zero review attachments. The third-party content declaration is `USES_THIRD_PARTY_CONTENT`. No IAP or subscription groups were returned. The availability endpoint returned 404 with the current key, so verify storefront coverage in the authorized app record. Device behavior requires the physical checks below.

Production `cca29147550f` returned zero events from the public [events API](https://openpride.run/api/v1/events), including the next 30 days and Lisboa filters. Restore a real, current, lawfully reviewable event journey before recording. The older Notes' AgendaLX claim needs live confirmation or removal. The candidate exposes a native Concierge entry point, and the production [capability registry](https://openpride.run/api/v1/integrations) reports `inference.concierge` available. Correct the earlier draft's claim that the build has no AI chat. Verify the guest/member behavior, actual gateway, data handling and fallback from the candidate before describing them to Apple. The original build uses legacy workflow confirmation. Test the server-bound action and its receipt before deciding whether the release candidate requires the newer iOS confirmation change. [Candidate Concierge screen](https://github.com/open-group-ai/openpride-ios/blob/cade86cbe8bf8276482cddda582e95434abdc599/ios/App/Sources/Features/Concierge/ConciergeScreen.swift).

**Physical QA and recording.** Check trusted USB/wireless Xcode pairing. The build is `READY_FOR_BETA_TESTING` internally and no beta group exists. If still accurate, configure minimum internal TestFlight tester/build access using [Apple's internal testing setup](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) and [build assignment](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-testers-to-builds/). Avoid a public beta link. An authorized device lab or delegated tester can run the same exact candidate if it can deliver a physical device running the latest public OS, install the authorized build, return the original recording privately, and exercise all supported device families. Verify the OS release at execution using [Apple security releases](https://support.apple.com/en-us/100100) and the recording method with [Apple screen recording](https://support.apple.com/en-us/102653) or the provider's documented real-device capture. Keep Apple accounts and TestFlight access scoped. A simulator is useful for fixes and preflight. Physical execution, candidate provenance and a playable recording remain required.

1. Test a fresh launch, guest discovery, opening a current event and viewing its source, member access to the core planning/Concierge flow, session restore and safe failure when the network drops. Check iPhone and iPad physically if the target supports both. Measure real-device startup and verify VoiceOver, largest supported Dynamic Type, focus and iPad layout where applicable.
2. Inventory features from the exact build and production configuration. For every applicable flow, record registration, login and in-app account deletion. Use one disposable account for registration/deletion and a separate ready-to-use reviewer account. The original build's source places deletion under My Life → Privacy with a `DELETE` confirmation. Report/block are in the community post menu and comments can be reported. Verify those labels and their effects in the selected build. Prove deletion invalidates existing access and verify what is removed. If member content is present, show how two test users exercise the shipped creation, report and block controls; verify the actual outcomes with isolated accounts and authorized moderation access. Show how paid functionality is accessed if shipped. Apply the [account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [review guidelines](https://developer.apple.com/app-store/review/guidelines/). Fix missing required controls or broken demo entry before submission.
3. Record from the device home screen as the exact candidate launches. Include the typical guest and member flows and every applicable conditional flow above. Use separate labeled clips only if needed and keep the launch at the beginning of the main recording. Clear personal notifications, use isolated fixtures and hide credentials and unrelated device information. Log device model, OS version, build number, date, clip timecodes and SHA-256 digest. Play the entire final recording and verify legibility, reachability and that all reported state changes happened.

**Write and verify all seven answers.** Use a numbered response, short enough for App Review with clip timecodes and exact menu labels. Mirror the current facts to Notes. Use the designated sign-in fields for reviewer credentials and add other role access only if it is needed. Check that the account works on a fresh install through the review window, has appropriate privileges, and does not depend on personal accounts, a consumed code or inaccessible mail. Keep credentials in the authorized vault and App Store Connect.

| Apple request | Evidence to provide |
| --- | --- |
| 1. Recording | Playable, release-matched physical recording. Include device/OS/build, flows and timecodes. Attach to the response and include the attachment reference or an Apple-reviewer-accessible reference in Notes. |
| 2. Purpose and audience | Public, non-adult LGBTQ+ community and lifestyle discovery for LGBTQ+ people and allies. Explain verified community events, planning and public source context using capabilities seen in the candidate. |
| 3. Setup and access | Starting from launch, give exact guest and signed-in paths, expected results, whether sample files are needed, and valid reviewer access for each necessary role. Explain how to exercise reporting/blocking and deletion where available. |
| 4. External services | List only providers actually used by the release, their roles and the operations they support. Audit production config, API capabilities, request traces and archive entitlements. Distinguish OpenPride's own API, authentication/email delivery, model gateway, maps/calendar and actual event sources from planned features. Include AgendaLX only after verifying active, licensed use. |
| 5. Regions | Check the selected storefronts, runtime locale and feature flags. Describe actual differences such as city inventory, language and provider coverage. Confirm shared behavior where verified. |
| 6. Rights or regulated use | Reconcile actual event fields, media, logos, marks and external links with the source register and ASC content-rights declarations. Attach relevant permissions where the source requires them and state why other documentation is inapplicable if verified. |
| 7. In-App Purchase | Reconcile the shipped UI, StoreKit/product configuration and ASC offers. State that there are no purchases if that is confirmed. Explain each shipped product and show its access path if purchases are enabled. |

**Send after fixes and evidence are ready.** Save and read back the App Review Notes on the selected version and confirm the recording can be opened as Apple will receive it. Follow [App Review details](https://developer.apple.com/documentation/appstoreconnectapi/app-store-review-details) for supported metadata and attachment operations. Use the signed-in main Chrome window/profile on one existing tab and Apple's [Reply to App Review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages) flow for the message itself. Verify the account role, original submission and uploaded attachment. Read the posted reply, Notes and recording reference back, preserve the dated receipt and then [resubmit the corrected item](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/manage-a-submission-with-unresolved-issues/) when the submission state allows. Read the submitted build and receipt independently. Prevent duplicate replies on retry by comparing the original thread and evidence before sending. Per canonical release policy, Apple receipt of the verified corrected build satisfies the iOS release gate even while `WAITING_FOR_REVIEW`. Track Apple approval and public storefront availability separately to activate public install links. If a later verified iOS fix changes the release-ready build while an older build is still under review, prepare the replacement first and follow [Apple's withdrawal procedure](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/remove-a-submission-from-review/) before substituting it. Preserve the live published version if one exists. If a provider-enforced condition remains, preserve current evidence and precise recovery instructions. Continue independent work without implying that Apple has received a response.

## 3. P1 — Make practical event details useful before people commit

**Choose an outing.** Keep discovery usable as a guest. Add a compact “Before you go” section to the event detail and let people compare up to three currently published options by practical criteria they select. Reuse existing accessibility tags and organizer editing. Add field-level evidence for step-free entry, accessible toilets, seating, quiet space and captions or interpretation where applicable. Keep admission cost/currency and event times in existing canonical fields. Identify venue-level facts and event-specific facts separately. Display source attribution and last verified date. Show missing, stale or conflicting evidence in plain language, with the current organizer source or support contact as the next action. A venue's general accessibility claim cannot establish the configuration of a particular event.

**Ask Concierge for a shortlist.** Add an explicit request in current Concierge/discovery rather than a separate chat. Deterministic code resolves the city, time, approved field facts, exclusions and published event IDs. Show the criteria and evidence for each match, including uncertainty. Provide a rules-based shortlist immediately. Optional inference may rank or explain only the supplied public candidates via the existing gateway and per-user budget. Reject generated event IDs, unsupported promises and unverified links. Offer the existing save/add-to-plan preview, with user confirmation and a receipt for persistence. No automatic outreach, RSVP, purchase or booking. Practical preferences are session-only by default. Any existing explicit saved preference stays under member control. Exclude selection details from logs, notifications, URLs, group membership views, analytics and inference prompts. Never infer disability, identity or eligibility.

**Measure usefulness.** Benchmark discovery and source clarity against [Everywhere Is Queer](https://www.everywhereisqueer.com/about), [Wheelmap's field-specific accessibility guidance](https://news.wheelmap.org/en/faq/) and [Eventbrite's organizer discovery](https://www.eventbrite.com/help/en-us/articles/783059/). Use consented pilot feedback to test whether participants can find an appropriate alternative, understand why it matches, and verify the claim at its source. Measure time to source and shortlist-to-plan conversion with existing low-cardinality analytics. Track missing, stale and disputed facts in admin as aggregate counts. Establish the baseline before setting adoption targets. Keep essential discovery and accessibility information available without a purchase.

## 4. P1 — Establish live provider evidence and organizer operations

1. Reuse the existing source registry, importer, admin approval transitions and audit history. Activate AgendaLX only after source terms, ownership and a real first preview/import are verified. Evaluate the [Lisboa Aberta catalog](https://dados.cm-lisboa.pt/en/) and its [geodata portal](https://geodados-cml.hub.arcgis.com/) for a relevant official venue dataset. Require the exact dataset URL, license, field semantics, refresh cadence and acceptance for each approved feed. Verify an event-to-venue match with stable IDs or explicit organizer confirmation. Treat name-only matches, blanks and provider 404s as unresolved. If no suitable factual data exists, use approved organizer attestations and link out to the official venue. Record the unsupported dataset scope and keep it out of the live registry.
2. Persist only the minimum normalized fact, scope, provider/record ID, source URL, observed/expiry timestamps, review state and provenance revision. Reuse existing review roles and scheduled jobs. Import and update idempotently, make time-zone parsing explicit, process deletion/correction and conflicts, and show admin failing jobs, freshness, publish decisions and retries. Apply bounded fetches, request budgets, redacted logs and a rollback switch. Verify a real source pull, correction, expiry and removal in staging, then verify the authorized published record in production. Avoid collecting private venue addresses.
3. Advance authorized [OpenParty #365](https://github.com/open-group-ai/openparty/pull/365) and [OpenMedia #720](https://github.com/open-group-ai/openmedia/pull/720) through the existing owners. Keep official outbound links working while scoped contracts mature. Enable a capability only after consent, revocation and real staging readback. Keep calendar/map actions using existing privacy-safe adapters. Gate Sign in with Apple, APNs/FCM and payments on provider readiness, actual need and the corresponding Drive item.
4. Preserve the pilot launch gate for OP-LP-001 / OP-EVO-008. Require eight real upcoming events within 30 days, five verified places or organizations, two reviewed sources and an accountable local steward. Record the city, source evidence, expiry/review checklist and steward privately where needed. If these conditions are still unmet, keep coverage messaging honest and continue the release and staging work that can proceed.

## 5. P1 — Update each surface and verify the release

| Surface | Changes and acceptance |
| --- | --- |
| Landing | Keep city/date discovery easy to find. Show approved inventory and source-backed practical data where available, with a useful empty state. Preserve the released small-screen grid and entry-bundle improvements. Use approved storefront assets after public lookup and actual installation. Coordinate [store promotion PR #27](https://github.com/open-group-ai/openpride/pull/27). |
| Web | Build the comparison in current Discover/event surfaces, with clear loading, empty/conflict and slow-network states. Keep selections through the current save/action return path without sharing private needs. Verify 320/390/1440 px, keyboard, screen reader names, light/dark, translated copy, no overflow or console errors, and preserve the current slow-4G LCP/CLS baseline and transfer budget. |
| iOS | Add the later participation view using the existing SwiftUI detail and plan flow after P0 build scope is locked. Use native labels, Dynamic Type, VoiceOver and iPad layout. Preserve signed-out entry, respectful permission states and native link fallback. Verify the signed build in addition to targeted simulator tests. |
| Android | Use existing Kotlin screens, the shared contract through the API and scoped native handoffs. Check loading, retry, TalkBack, font scaling, permission states and device back navigation. Use a signed internal Play build and physical device acceptance, verify Android App Links with the actual signing certificate, and read the publisher release back. |
| Chrome | Keep the capture popup brief and accessible. When a URL resolves to a published OpenPride event, show the existing trust hint and offer an explicit open/save handoff to the authenticated detail flow. Leave unknown links in the existing capture flow. Preserve user-invoked `activeTab`, incognito handling and the current permission footprint. Verify an actual Web Store install and click-through when the store gate clears. |

Use [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) and [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab). Respect browser rules on all browser work. Default to light mode with dark mode support. Verify EN, PT-PT and ES, system language and relevant manual selection. Use approved photos and provider logos where meaningful and licensed. Keep product copy short.

## 6. QA triage and issue reconciliation

Reviewed the five Markdown logs in the [OpenPride folder](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) under the [NSVX Apps folder](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) through the authorized QA records API. Preserve the original IDs, discovery timestamps and duplicate historical entries. Re-read all entries at execution and map each to the current change, owner, dependency or already verified release.

| Priority and reference | Action |
| --- | --- |
| P0 [iOS](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-IOS-001 (Dec 5 15:00Z) | Resolve and verify §2. Existing ASC record and uploaded app icon are historical evidence. Keep release and Apple status grounded in readback. |
| P1 iOS OP-IOS-002–015 | Verify linked and revoked Passport, add-to-plan, iPad layout, EventKit and time-zone/duplicate behavior, Universal Links, restored sessions, capture/handoff, share entitlement, startup/accessibility, numeric notification IDs, next stop/offline and plan recovery on the builds that actually contain them. OP-IOS-009/010 have overlapping older and capture descriptions. Match each by ID, original text and timestamp. |
| P1 [Web](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-WEB-004, OP-WEB-016, OP-EVO-005/006/008/013/015/016/019 | Reconcile native continuity/alerts/replacement and release-gated AASA. Track source and partner readiness, identity/notifications, commercial configuration, transcript and exploratory QA. Preserve the fixed lock ordering OP-WEB-019 and day-of OP-WEB-020/023/024. Keep the signed-in production Concierge path evidence gap explicit. |
| P1 [Android](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-AND-B01–B05 (Dec 6 17:50Z), V05–V07 evidence | Publisher, signing, verified asset links, physical runtime and TalkBack remain open. The earlier emulator retry fix OP-AND-001 is already closed. |
| P1 [Chrome](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-CHR-001 (Dec 6 17:40Z) | Recover authorized Chrome Web Store publisher route, submit the least-permission candidate, verify public install and capture. Unpacked checks at develop `8a13765` are preflight evidence. |
| P1/P2 [Landing](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks) OP-LP-001/002 | Establish steward/inventory and enable only verified storefront links. OP-LP-005 is already closed. Preserve its 320 px and slow-4G outcomes. |

## 7. Sequence, release and handoff

1. **Claim and refresh.** Move the file to active/, reconcile related ownership, inspect the existing exact submission and candidate, and identify work that can run independently. Handle P0 fixes, device availability and production source verification in parallel without changing the same record.
2. **Build and stage.** Use isolated worktrees and focused tests for touched routes/models, legacy records, bad or stale sources, sensitive-data omission, retries, revoke/delete and permission boundaries. Stage the exact artifact. QA may run under independent Codex/established QA workflows when application rules prohibit Claude from doing QA. Keep synthetic fixtures isolated. Include one pilot-provider smoke, a provider failure/fallback smoke and feature kill-switch checks.
3. **Release and verify.** Follow develop → main → production and the existing native release procedures. Use incremental affected checks only across Mac128, Mac48 and Open Group infrastructure. Use Mac128 as primary for iOS. Mac48 is overflow with initially at most two concurrent builds, at least 30% memory headroom and priority for interactive use. Check heat, memory pressure and runner availability, and use the authorized master-execute route when needed. Preserve data, retain a rollback artifact, and separate rollout of the product changes from Apple's evidence-only submission recovery. Keep provider API and real-store/device evidence independently verifiable.
4. **Record outcomes.** Update feature docs, release notes and the same five Drive files in place via the authorized Google Drive API. Move only implemented, deployed and independently verified items to completed sections with original IDs, discovery dates, completion dates and evidence. Read every update back. Maintain agreement between deployed state, Drive and the GitHub task.
5. **End every execution pass in one state.** Mark COMPLETED and move to completed/ only when all acceptance criteria have been verified, including the App Review response, Notes and corrected submission, the applicable distribution receipts and channel-specific device verification, real approved provider use, and five-surface checks. Add a dated Completion Summary with changes, architecture, fixes, tests, releases, PRs/commits, deployment/verification and any explicit scope decisions. For any remaining item, append a dated Execution Handoff — Pending with delivered, partial and outstanding work, investigations, attempts, redacted errors, skipped checks, dependencies, URLs and exact next action. Move back to pending/, commit/push and re-read GitHub and Drive. Preserve and report a handoff even if one system's write fails.

## Reference repositories

- [OpenPride web, API and deployment](https://github.com/open-group-ai/openpride) · [Native iOS](https://github.com/open-group-ai/openpride-ios) · [Native Android](https://github.com/open-group-ai/openpride-android) · [Chrome Extension](https://github.com/open-group-ai/openpride-chrome-extension)
- [Product docs](https://github.com/open-group-ai/docs-openpride) · [Engineering docs](https://github.com/open-group-ai/docs-dev-openpride) · [Feature index](https://github.com/open-group-ai/index-openpride) · [Task queue](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks)
- [Apple TestFlight](https://developer.apple.com/testflight/) · [App Store version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information) · [Chrome Web Store publishing](https://developer.chrome.com/docs/webstore/publish) · [Android App Links verification](https://developer.android.com/training/app-links/verify-android-applinks)

## Execution Handoff — Pending (2026-12-09, specification)

Reviewed the seven pending/active specifications and their handoffs at develop `18c6add`, five current Drive QA logs, platform repositories and Remote Desktop Commander device availability. No implementation, device recording, Apple message, Notes edit, provider activation, or QA-log closure occurred in this planning pass. Begin with the active App Review task owner and the exact submission in §2. The physical candidate recording, verified rights and production disclosures, and Apple reply are the first required release outcomes. Continue the independent source and design evaluation while the physical route is being established.

## Execution Handoff — Pending (2026-12-09, pass 1)

**State:** PENDING. The accessible discovery work for web and API (§3) is delivered in production. The guideline 2.1 reply (§2) is blocked on a physical device and the owner's App Store Connect web session. Provider activation (§4), native clients and the partner work in §5 remain open. Related active task: [2026-12-07 App Review and private group planning](https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-07-openpride-app-review-and-private-group-planning.md). Its owner keeps the App Review submission and must send the single Resolution Center reply.

### Delivered (deployed and verified)
- **§3 practical facts, compare and shortlist.** PR [#86](https://github.com/open-group-ai/openpride/pull/86), then the 320 px reflow fix [#87](https://github.com/open-group-ai/openpride/pull/87), released in [#88](https://github.com/open-group-ai/openpride/pull/88). Production `ee90c35`, migration `0023_practical_facts.sql`, kill switch `practical_facts`.
  - Schema and API: structured facts for 6 fields with source, observed date, expiry and 180-day staleness. Endpoints cover organizer GET/PUT, moderator review and health, event detail `practical`, `GET /api/v1/events/compare` (at most 3, published only) and `POST /api/v1/discover/shortlist` (rules only, guest allowed, rate limited, needs not stored).
  - Web: the Before you go panel, `/compare` with a session-only tray of ids, Concierge → Shortlist, the organizer editor and the admin Practical tab, in EN, PT-PT and ES.
- **Evidence** (full list in the [release note](https://github.com/open-group-ai/docs-dev-openpride/blob/develop/releases/2026-12-09-practical-facts-compare-shortlist.md)):
  - `practical.db.test.ts` 4/4, CI green.
  - The independent review found blockers; they are fixed, with a regression test.
  - Dev synthetic API journey 18/18, accounts deleted.
  - Browser matrix 54/54 (3 pages × 320/390/1440 × light/dark × EN/PT/ES). axe found no serious or critical violations.
  - Production read-only smoke passes.
- **Docs:** [FEATURES.md](https://github.com/open-group-ai/index-openpride/blob/develop/FEATURES.md) `f49ada0`; release note `f8fbe03`.
- **Drive:** all five Drive logs were updated in place and read back byte-identical:
  - Web: OP-EVO-2026-12-09-01 open (partial); OP-WEB-025 and OP-WEB-026 completed.
  - iOS: OP-IOS-001 readback and the new OP-IOS-016.
  - Android: OP-AND-F01.
  - Chrome and Landing: re-read notes.
- **§2 groundwork:**
  - App Store Connect API readback: version 1.0.0 REJECTED, submission UNRESOLVED_ISSUES, build 202612060001 VALID, internal beta READY_FOR_BETA_TESTING.
  - Created the internal TestFlight group "OpenPride review QA (internal)" (id `fed7a33d-d56d-48ac-9f25-fd71a56980b3`, no public link), assigned the build and added the account holder as a tester.

### Scope decision
The needs shortlist is deterministic. Concierge model inference is not used for it, because needs must never enter model prompts. The analytics events record no needs.

### Outstanding (with root cause and exact next action)
1. **P0 Apple 2.1.**
   - Blocked because no physical iPhone or iPad is available: xctrace on mac128 lists only the Mac, CoreDevice timed out, and mac48 SSH timed out.
   - Next action for the owner:
     1. Install build 202612060001 from TestFlight (internal group above) on a physical device.
     2. Record the walkthrough required by §2.
     3. Remove the AgendaLX claim from the App Review Notes, unless AgendaLX is activated first (item 2).
     4. Send exactly one Resolution Center reply through the ASC web UI, after checking that no reply is already there.
     5. Then resubmit.
2. **AgendaLX activation.**
   - Blocked because the source terms need review by a human admin, and the production pilot gate is not met (0 published production events).
   - Next action: the admin reviews the terms in City Launch Studio. Only after that can the connector be switched on and its use verified with real readback.
3. **Native clients.**
   - iOS OP-IOS-016 and Android OP-AND-F01: build Before you go from the `practical` field. Needs must stay on the device. Check with VoiceOver, TalkBack and large text.
   - Chrome: no change needed. OP-CHR-001 (Web Store publisher) is still blocked.
4. **Partners and distribution.** OpenParty #365, OpenMedia #720, the Chrome Web Store account and Android signing/publisher are unchanged and remain with their owners.
5. **Real facts in production.** Organizers and venues need to enter facts. Moderators review them in Admin → Practical.
6. **Small follow-up that predates this release:** the Accessibility row on event detail shows raw legacy tags such as `step_free_unconfirmed`.

### Skipped checks
- Signed-in moderator review on production: there is no production moderator test account, and destructive tests on production are not allowed.
- Physical-device checks.

## Execution Handoff — Pending (2026-12-09, pass 2)

**State:** PENDING. Every item that needs no human is now done. Only these remain, and each needs a person or an external party: the physical-device App Review recording and the single Resolution Center reply (with resubmission), the AgendaLX terms review by an accountable admin, partner contracts, store publishing for the native builds, and real organizer facts in production.

### Delivered in pass 2
- **Web:** raw accessibility machine tags are hidden on event and place pages. [#91](https://github.com/open-group-ai/openpride/pull/91), release [#92](https://github.com/open-group-ai/openpride/pull/92), production `7f0dc1e` healthy. Dev: 9/9 page checks (EN/PT-PT/ES) show no raw tokens.
- **iOS (OP-IOS-016):** native Before you go, [openpride-ios #8](https://github.com/open-group-ai/openpride-ios/pull/8), develop `34e4f6a`.
  - mac128 simulator: OpenPrideTests 112/112, BeforeYouGoUITests 4/4 (light and dark at default and AX XL text sizes; one VoiceOver element per row).
  - Screenshots are in `docs/screenshots/before-you-go/`.
- **Android (OP-AND-F01):** native Before you go, [openpride-android #4](https://github.com/open-group-ai/openpride-android/pull/4), develop `6c3d100`.
  - Unit tests 33/33; lint has 0 errors.
  - Checked on the op35 emulator against the dev event: each row is one TalkBack node with its status in words, and dark mode at font scale 2.0 wraps cleanly.
- **Blocker fixes:**
  - The emulator could not start because the `ubuntu` user lacked `/dev/kvm` access; added the user to the `kvm` group.
  - mac128 `devicectl` timed out waiting for CoreDeviceService; restarting the service fixed it, and devices list again.
- **§2 App Review:**
  - The live App Review Notes no longer claim Agenda Cultural de Lisboa, which is inactive while production serves 0 events. Written through the ASC API on review detail `e2d5bbfa-…` and read back. The remaining Notes are accurate.
  - The reviewer account logs in on production (`/api/v1/auth/login` returns 200, role `member` only).
  - The response draft is corrected to disclose the Concierge AI assistant and to drop the AgendaLX rights line ([docs-dev-openpride a7767c3](https://github.com/open-group-ai/docs-dev-openpride/commit/a7767c3)).
- **Records:**
  - Drive Web, iOS and Android logs updated in place and read back byte-identical.
  - FEATURES `57e2cd7`; release note addendum `e73b53e`.

### Why the remaining items stay PENDING (evidence)
- **Physical recording:** after its restart, mac128 `devicectl list devices` shows only simulators, and `system_profiler` shows no iPhone or iPad on USB. mac48 SSH times out (100.96.168.109:22). Remote Desktop Commander lists only Linux servers and one Windows host, offline for 1067 h. No authorized device lab exists. §2 requires a release-matched recording from a physical device, so a simulator recording cannot substitute.
- **Resolution Center reply:** this depends on the recording and its timecodes. Per §2 it must be one reply through the ASC web UI after the evidence exists.
- **AgendaLX:** activation requires an accountable human admin to review the source terms in City Launch Studio (human-only decision).
- **Partners and stores:** OpenParty #365 and OpenMedia #720 contracts, the Chrome Web Store publisher, and Android signing/publisher stay with their owners. The native views ship with the next store builds.

### Exact next actions
1. **Owner, with an iPhone (and an iPad, since the target supports both):**
   1. Accept the TestFlight invite for "OpenPride review QA (internal)" and install build 202612060001.
   2. Record the §2 flows from the home screen.
   3. Fill the timecodes into the draft.
   4. Send one reply in the Resolution Center and resubmit.
2. **Admin:** review the AgendaLX terms. Only then activate the source and verify production events. If AgendaLX is used, re-add its attribution to the Notes.
3. **Next iOS and Android builds:** include OP-IOS-016 and OP-AND-F01 and verify them on physical devices.
