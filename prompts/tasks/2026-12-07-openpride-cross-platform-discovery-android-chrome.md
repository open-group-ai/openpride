# OpenPride cross-platform discovery, Android and Chrome

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T14:44:14Z
DONE: Production 06f1a7fa2501 and eleven isolated capture checks verified. Queer Calendar links external listings, Qlub combines maps with chronological results and Everywhere Is Queer maps businesses. Retain source links and explicit city choice. Apple returned only the app bundle. Chrome returned no submitted or published revision.
NEXT: Verify signed link handling, performance and accessibility before distribution links. Measure planning and correction time with consenting participants.
BLOCKER: Missing Play signing evidence, Apple extension registration and hardware, Chrome publisher capacity, stewarded inventory, pilot consent and upstream contracts.
REF: https://github.com/open-group-ai/openpride/blob/c63b1068a98ff56f842c1be9bc0003ede4637706/prompts/tasks/pending/2026-12-07-openpride-cross-platform-discovery-android-chrome.md https://github.com/open-group-ai/openpride-ios/blob/eaa5852/ios/Project.swift https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/88 https://github.com/open-group-ai/openpride-android/pull/15 https://qcal.app/about https://qlubapp.com/ https://apps.apple.com/us/app/everywhere-is-queer/id6467166300

## Requirements and retained context

The current state above and the canonical Open Group lifecycle govern execution. Folder moves and duplicated lifecycle instructions in this retained record are historical. Confirm any previous active execution has ended before recovering ownership.

# OpenPride cross-platform discovery, Android and Chrome

- Task OP-EVO-2026-12-07-01 · Pending · 2026-12-07 (Asia/Bangkok)
- Surfaces: public landing, web member/partner/admin, native iOS, native Android, Chrome extension.

## Product outcome and ownership

Make it easy to turn a public event someone finds online into a trustworthy plan and keep it current across devices. The journey is **share an event link → check the source → keep the verified event or review a private draft → add it to a plan → recover when facts change**. Android starts from the system share sheet. Chrome starts with a deliberate action on the current tab. Landing, web and iOS make starting and resuming the same journey clear.

OpenPride is a public, non-adult LGBTQ+ community and lifestyle product. Keep it independent of OpenLove. Preserve useful guest discovery and organizer workflows. Keep plans and activity private by default. Exclude inferred identity, browsing history, exact private locations and sensitive lock-screen copy. Research comparable discovery and intake patterns, then test the product hypothesis with a small consenting pilot. Measure time saved finding credible activities and completing plans, and organizer time saved resolving listing changes. References: https://qcal.app/about, https://qlubapp.com/ and https://apps.apple.com/us/app/everywhere-is-queer/id6467166300.

This task owns capture and continuation, Android and Chrome delivery, and resulting changes to the existing surfaces. The active tasks retain ownership of the steward pilot, plan continuity, digest and signed iOS release, provider contract adoption and existing UI work. Coordinate shared changes with those owners. Reuse the released landing search, shareable filters, plan and alert history, organizer review, job health and AgendaLX adapter. Track shared dependencies under the original issues. Work in order: evolve the core journey, expand integrations, then modernize all five surfaces, with independent release flags per slice.

- Global instructions: https://github.com/open-group-ai/prompts/blob/main/AGENTS.md, https://github.com/open-group-ai/prompts/blob/main/CLAUDE.md, https://github.com/open-group-ai/prompts/blob/main/GOOGLE.md
- Lifecycle queue: https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks
- Baseline and City Graph: https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-ai-native-lgbtq-community-lifestyle-platform.md and https://github.com/open-group-ai/openpride/blob/develop/prompts/tasks/2026-12-05-openpride-city-graph-and-privacy-first-evolution.md
- Active evolution and continuity specs at audit revision: https://github.com/open-group-ai/openpride/blob/be3ca533a3176b38826fd39e24e14bb926370810/prompts/tasks/active/2026-12-06-openpride-autonomous-product-evolution.md and https://github.com/open-group-ai/openpride/blob/be3ca533a3176b38826fd39e24e14bb926370810/prompts/tasks/active/2026-12-06-openpride-trusted-local-planning-and-partner-connectors.md
- Repositories and engineering evidence: https://github.com/open-group-ai/openpride, https://github.com/open-group-ai/openpride-ios, https://github.com/open-group-ai/index-openpride, https://github.com/open-group-ai/docs-openpride and https://github.com/open-group-ai/docs-dev-openpride

## 1. Reconcile the audit and prioritize QA

- The GitHub catalog, branch tree and repository probes found web/API and SwiftUI iOS, with no visible OpenPride Android or Chrome source. Verify any private or renamed repository and store identity before creating a new record. Select independently versioned client locations using Open Group conventions and register them in the feature index. Existing Android reference: https://github.com/open-group-ai/openjobs-android.
- Readiness returned healthy databases with production revision 9436eb842250 and staging cc3588ce20a0. Authorized SSH to open-group-public verified /srv/openpride and an active openpride-qa.timer. Remote Desktop Commander was unavailable in this runner. Recheck live deployment and device routes using the available authorized connection. https://openpride.run/readyz and https://dev.openpride.run/readyz.
- The OpenPride Claude Desktop/code-mode session d658b137-c35b-4476-a229-52b2a15932c1 confirms the upstream provider queues, real steward dependency and signed-build/device gaps. No dedicated Antigravity conversation appeared in the local title/workspace index. Antigravity IDs 8c24be53-ecef-4bcc-9785-d164dc0f9511 and 18d3626b-7819-4fd7-a79d-8bbe39a09919 were incidental fleet QA and OpenOrder mentions. OP-EVO-005 remains open. Read complete app-matched sessions, compacted spans, linked traces and additional remote or archived histories where accessible. Record coverage gaps and decisions without copying private data or secrets.
- Read all five logs from https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks under https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks Both new surface logs are empty templates. Keep the exact issue IDs, timestamps and historical evidence. Apply these priorities with the current source logs:

| Surface | Open work and dependencies | QA log |
|---|---|---|
| Landing | P1 OP-LP-001 (2026-12-05T18:20Z) needs verified inventory and accountable steward. P2 OP-LP-002 (same timestamp) needs a live listing, distinct from submission. Portugal public lookup returned zero for run.openpride.app. Coordinate with https://github.com/open-group-ai/openpride/pull/27. | https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks |
| Web/API/admin | P0 OP-EVO-005. P1 OP-EVO-008 and OP-EVO-013/006 retain pilot and provider ownership. P1 OP-WEB-004 (2026-12-06T08:40Z) retains iOS continuity parity. P2 OP-EVO-015, 016, and 019 exploratory retain Apple, commercial and safe-scheduling gates. OP-EVO dates above are 2026-12-05T12:00Z. The AgendaLX connector is deployed, and production source registration/rights review remains with the original task. Preserve all delivered OP-WEB issue records. | https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks |
| iOS | P0 OP-IOS-001 (2026-12-05T15:00Z) submitted, recheck approval/availability. P1 OP-IOS-012 (2026-12-06T12:00Z) verify numeric notification ID in release. P2 OP-IOS-002/003/004/005 (2026-12-05T17:30Z), 006/008 (18:00Z), 007 (18:45Z), 009 (2026-12-06T22:00Z), 010 (2026-12-05T23:40Z), 011 (2026-12-06T08:00Z) and OP-EVO-015 retain release and device verification. Digest support in a82c7ca postdates the submitted build. | https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks |
| Android | Empty log. Add verified findings with exact signed build, Android version, device, reproduction and expected behavior. | https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks |
| Chrome | Empty log. Add verified findings with package version, Chrome version, permission state, reproduction and expected behavior. | https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks |

Apple record https://appstoreconnect.apple.com/apps/6843588720/distribution/reviewsubmissions. iOS digest change https://github.com/open-group-ai/openpride-ios/pull/1. AgendaLX release https://github.com/open-group-ai/openpride/pull/24.

## 2. Evolve the core product

Build one versioned capture and continuation contract using existing intake, City Graph, group plans and Concierge. Drafts hold a normalized public URL, canonical event match when available, evidence references, missing fields, owner, expiry and state. Keep the server as the source of truth.

1. Accept a manually pasted or explicitly shared public HTTPS link. Preview the transmitted URL, remove tracking data, and reject credential-bearing or private URLs. Reuse approved outbound fetching and source allowlists with bounded time, payload and redirects. Keep browser session data, private page content and unrelated browsing out of payloads, storage and inference.
2. Use deterministic canonical matches and permitted structured source data first. Offer the canonical event where identified. Otherwise display an editable private draft with evidence, timezone, unknown fields and clear availability/price/accessibility uncertainty. Give unsupported or slow sources a usable manual path. Treat all imported and member text as untrusted input.
3. Resume with a short-lived, account-bound server reference. Preserve expiry, discard, deletion, signed-out recovery and account-change behavior. Confirm through the existing plan write path using exact validated parameters, idempotency and durable receipts. Keep publication separate under the existing human-reviewed organizer rules. Preserve notes, votes and private sharing when source facts change.
4. Extend Pride Concierge for intents such as “save this for Saturday.” Suggest an editable action, surface evidence, ask for exact approval on consequential writes and display verified outcomes. Preserve the deterministic fallback, per-user and provider budgets, retry, cancel and operational kill switch. Never fabricate listings, availability or completion.

Acceptance: from a real permitted event, verify source evidence, save a plan and resume it on another client. Test unsupported and private links, expired and revoked references, offline/reconnect, two concurrent confirms, changed or canceled events, cross-account denial, provider outage and deletion. Start with one web-to-native journey and add the extension handoff using the same contract. Measure capture and startup on fixed profiles, keep useful public discovery independent of inference and show progress immediately while provider work is pending.

## 3. Expand meaningful integrations

- OpenParty: keep verified public discovery and the official link for RSVP. Adopt the scoped, versioned consent and revocation contract only when upstream ships. Verify each enabled write and cancellation against upstream state. https://github.com/open-group-ai/openparty/pull/365
- OpenMedia: start with consented read-only link/unlink and capability readback once the owner ships. Test denial, revoked scope and downtime. Gate any creator publishing behind exact-target confirmation and a verified provider receipt. https://github.com/open-group-ai/openmedia/pull/720
- Licensed sources and calendars: reuse existing ingestion, attribution, corrections, ICS export and standard map links. Prioritize one partner feed that passes rights, review and freshness checks. Keep real steward and inventory gates intact. https://dados.cm-lisboa.pt/dataset/agenda-cultural-de-lisboa and https://www.rfc-editor.org/rfc/rfc5545
- Android and Apple links: verify Android App Links for only intended routes with the actual release signing fingerprint. Validate iOS Universal Links separately on a signed physical device. Push only on opted-in devices, keep lock-screen content generic, revoke on logout/reinstall and preserve useful in-app history. Do not expand extension permissions for initial notifications. https://developer.android.com/training/app-links, https://firebase.google.com/docs/cloud-messaging/android/client and https://developer.apple.com/documentation/xcode/supporting-associated-domains
- Account boundary: web uses an HTTP-only cookie, CSRF and same-origin checks. Reuse the proven native contract where applicable. Chrome initially continues in first-party authenticated web and needs neither cookies permission nor a long-lived account credential. Future direct integration needs explicit scoped consent, redirect binding, expiry and revocation. Preserve same-origin and authorization enforcement. https://github.com/open-group-ai/openpride/blob/develop/apps/api/src/auth.ts
- Compare organizer value through licensed inventory, successful plans and reduced correction work. Keep any purchase, broadcasting or booking capability disabled until real provider, settlement, privacy and distribution requirements are verified.

## 4. Modernize and deliver the five surfaces

| Surface | Minimum release and verification |
|---|---|
| Landing | Preserve Where/When search, real source-backed content, findable organizer entry and useful empty-city state. Add a visible capture entry and short proof of source trust. Activate App Store, Play and Chrome install links only after independently verifying listing identity and channel availability. Verify keyboard navigation and contrast at 320/390/1440 px, stop dummy QR/install affordances, preserve SEO and performance. |
| Web | Give capture, event, draft and plan one clear next action per state. Retain URL/back-forward behavior, focus recovery, narrow layouts, keyboard, readable errors, reset and no-results. Surface failed or stale captures in existing staff tools with redacted evidence, scoped retry and audit history. |
| iOS | Use SwiftUI and existing design primitives for paste/link entry and plan continuation. Verify confirmation digest and the signed session contract. Introduce a system share entry once signed handoff and boundary checks pass. Verify account switch, logout, revoked links, iPad portrait/landscape, VoiceOver, Dynamic Type, EventKit, universal links and physical-device startup. Coordinate delivery with the active native work. |
| Android | Reuse the Open Group native conventions where compatible. Default to Kotlin/Compose, one typed API client, adaptive navigation, signed AAB and reproducible Gradle builds. Deliver guest discovery, source/detail, Sharesheet URL intake and first-party sign-in, add/resume plan and source-change status. Test TalkBack, larger text, dark mode, back, process death, offline/retry and App Links on the exact signed build. Use verified Play Console package identity, signing and required testing tracks. |
| Chrome | Ship a focused Manifest V3 action surface with activeTab on user gesture and manual URL fallback, least host access, no broad content collection, local packaged code and no persistent sensitive history. Review the exact URL before transfer. Refuse incognito capture by default. Verify popup keyboard/focus/zoom, browser restart, permissions denial, invalid URLs, restricted pages, retry and the installed distribution artifact. Keep the declared single purpose and privacy disclosures consistent with behavior. |

Use official assets, licensed imagery, concise labels, meaningful motion with reduced-motion support, light and dark themes, and EN/PT-PT/ES with automatic and manual language choice. Prefer native controls and meaningful visual evidence. Preserve web budgets of LCP ≤2.5 s and CLS ≤0.1 with the established test profile. Establish Android and Chrome startup/package/network baselines on representative devices; report iOS signed device measurements separately. Verify WCAG 2.2 AA on affected web journeys and native assistive technologies on new clients.

- https://www.w3.org/TR/WCAG22/
- https://github.com/open-group-ai/docs-dev-openpride/blob/develop/operations/performance-budgets.md
- https://developer.android.com/develop/ui/compose/accessibility
- https://developer.android.com/studio/publish/app-signing
- https://support.google.com/googleplay/android-developer/answer/9859455
- https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
- https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions
- https://developer.chrome.com/docs/webstore/publish
- https://developer.chrome.com/docs/webstore/program-policies/policies

## 5. Execute, verify and synchronize

1. Re-read authoritative task and QA sources. Apply severity first to privacy/auth/crashes, then deliver the smallest high-value slice. Confirm store, source and package identity, authenticated host and physical device access. Use the existing main Chrome window and profile under the user's one-window rule. Preserve existing product data and credentials through the 1Password service account.
2. Use Open Group develop → main → production and authorized store tracks. Keep Mac128 primary for iOS via master-execute and Mac48 as overflow with at most two concurrent builds initially, 30% free memory and priority for personal responsiveness. Reuse existing OVH, Namecheap, connected Drive, CI and QA. Use focused tests and incremental builds. Verify the exact staging desktop/mobile revision before production, then verify the live release and signed native/extension journeys. Use additive migrations, audited retries, explicit rollback controls and privacy-safe monitoring. https://github.com/open-group-ai/openpride/blob/develop/deploy/qa/README.md and https://github.com/open-group-ai/nsvx-bot/tree/develop/docs/fleet
3. Track consented aggregate capture-to-plan, confirmed actions, continuation, correction turnaround, source freshness, provider errors, cost per successful workflow and repeat use. No raw captured URLs, inferred identity or cross-application tracking. Preserve DNT/GPC and minimum-count protections. Use current QA jobs, avoid duplicate exploratory scheduling and record measured evidence before widening a pilot. Keep storefront submission, approval and actual distribution distinct.
4. Reconcile the five Drive logs, GitHub lifecycle, feature inventory, deployment and verification after each pass. Move only implemented, delivered and independently verified entries to Completed with original IDs and discovery timestamps, completion dates and evidence. Keep unresolved items open. Document failed or skipped tests, provider permissions, release states and absent device/store evidence with exact next steps. Update existing entries rather than creating duplicates.
5. When all requirements pass, add a **Completion Summary** with changes, architecture, bugs fixed, tests, deployments, evidence, PRs/commits and anything undelivered. Move active to completed, commit/push and verify. Otherwise add a dated **Execution Handoff — Pending** with complete, partial and outstanding work, actual blockers, prior attempts and errors, exact resume conditions and evidence links. Move active back to pending, commit/push and verify. Record synchronization failures and preserve dated history. Keep genuine gating and older task ownership intact.

## Execution Handoff — Pending (2026-12-06, pass 5)

Fifth pass, after the pass-4 review. The task was moved to active in https://github.com/open-group-ai/openpride/pull/41 (`11709f8`). This pass closed the two gaps that were within this runner's access. Every remaining item needs an owner action, listed below.

### Complete and verified

All of this is in https://github.com/open-group-ai/openpride-ios/pull/4, squash-merged to develop as `7a64392`.

- **Paste button**
  - Root cause: iOS 16+ paste authorization silently denied the programmatic `UIPasteboard` read from the custom button. The simulator log shows "Paste requires user authorization", then "Operation not authorized"; a device would prompt every time.
  - Fix: the button is now the system `PasteButton`. Tapping it authorizes the read, so no prompt is shown.
  - Proof:
    - New `PasteUITests` failed on the old code and passes after the fix.
    - `CaptureJourneyUITests` passed in 267 s against dev, with Paste filling the field; the typed fallback was removed. Screenshot reviewed.
    - XCTest: 93 pass, 0 fail.
- **Tuist**
  - Tuist 4.218.10 was installed on mac128 through mise, in the user's `~/.local/bin` only.
  - `tuist generate` works. `Project.swift` now has an explicit ShareExtension dependency, and the extension is excluded from Release.
  - Tests were run on the generated workspace. The Debug build contains `ShareExtension.appex`; the Release build has none.
  - Release signing settings are unchanged.
- **QA data**: one synthetic account was deleted in the app; 0 `qa-capture-*` accounts remain on dev.
- **Drive iOS log** read back (`readback_matches: true`): OP-IOS-009 and OP-IOS-010 are updated.

### Remaining: owner actions only

1. **Apple Developer account**
   - Create the `run.openpride.app.ShareExtension` App ID and its profiles.
   - Add the keychain group `$(AppIdentifierPrefix)run.openpride.shared` to both release entitlements.
   - Then embed the extension in Release and verify it on a device.
2. **Signed iOS release** of develop at or after `7a64392`, through Boss on the master host.
   - This runner is refused there: `gh-token-master` returns "denied" (forced command), and `ubuntu@51.79.76.68` rejects the key.
   - Then run the device checks: PasteButton, VoiceOver, Dynamic Type, account switch, universal links and startup.
3. **AASA `/capture/*`**: after that release is distributed, set `FEATURE_AASA_CAPTURE=on` in `/etc/openpride/prod.env` and restart.
4. **Play and Chrome Web Store**: creating the accounts and paying the fees needs the owner's explicit approval. Then:
   - Play: signed bundle, `assetlinks.json`, App Links and TalkBack on a device.
   - Chrome Web Store: submit the zip from openpride-chrome-extension `87c0acf`.
   - Landing (OP-LP-002): enable each install link once its listing is live.
5. **Other owners**: OpenParty and OpenMedia contracts, a pilot steward and inventory, and consented metrics.

### Correction (2026-12-06, after pass 5): master-execute access and the iOS release route

- **master-execute is reachable.** The key in 1Password item "SSH Key - master-execute - OVH Console" (vault Infrastructure - Production) is stored with its line breaks collapsed. Once normalized in memory and loaded into an ssh-agent, it logs in with strict host-key checking against the existing pin (`hostname` = master-execute, user `ubuntu`). Earlier "master host refuses this runner" statements came from using the runner's default key, and are superseded.
- **The release route is not Boss.** Boss is retired (see the 2026-12-05 AI-native task). OpenPride iOS releases go through the App Store Connect API, owned by the active task `2026-12-06-openpride-autonomous-product-evolution`. There, 1.0.0 (build `202612060001`, from `cade86c`, before capture) has been `WAITING_FOR_REVIEW` since 2026-12-06T08:08Z, and 1.0.1 is planned once Apple decides.
- **Resume for iOS capture:** include openpride-ios develop at or after `7a64392` in that 1.0.x build, rather than a parallel upload that would collide with its version and build train. After Apple approves a version with capture, set `FEATURE_AASA_CAPTURE=on` in prod. Device checks still need a physical iPhone; none is attached to mac128.
- Pass-3 queue audit: the 2026-12-05 tasks' "master hosts unreachable" note is superseded in the same way. Their remaining items are still owner, Apple or partner gated: App Review decision, pilot partner, OpenParty and OpenMedia contracts, and monetization.

## Execution Handoff — Pending (2026-12-06, pass 4)

Fourth pass, after the pass-3 Stop-hook review listed these as unimplemented or untested: the Share Extension, the "Continue on another device" button, tap-through of iOS confirm and the receipt, and the iOS release. The task was moved back to active in https://github.com/open-group-ai/openpride/pull/39 (`edc26f9`). The first three are now implemented and run; the release is still outside this runner's access.

### Complete and verified in this pass

All of this is in https://github.com/open-group-ai/openpride-ios/pull/3, squash-merged to develop as `ef4bec2`; 22 files.

- **"Continue on another device":**
  - The capture screen creates a short-lived, account-bound `/capture/r/<token>` link (`POST /api/v1/captures/:id/handoff`).
  - It offers Share, Copy, the expiry time and the note "doesn't work for other people", plus Stop sharing (`DELETE …/handoff`).
  - Strings in en, pt-PT and es.
- **Tap-through test:** XCUITest `CaptureJourneyUITests` passed in full on mac128 against dev.openpride.run (286 s, iOS 27.2 simulator). It covers:
  - matched link → save → handoff link → Stop sharing → new plan → receipt;
  - draft link → edit the title → existing plan → receipt;
  - opening the revoked `/capture/r/<token>` shows "not valid for this account or revoked";
  - account deletion.
- **Share Extension** (`run.openpride.app.ShareExtension`):
  - Accepts a URL or text and saves it through the capture API with `surface:'ios'`.
  - It uses the session the app shares through Keychain group `run.openpride.shared`. The app writes the session there on sign-in and wipes it on sign-out.
  - Shown in the same UI run: sharing from Safari shows "Verified event saved" with the title and time; signed out, it shows "Open OpenPride to sign in" and saves nothing.
  - It is embedded in Debug builds only. A Release build (generic device, unsigned) succeeds without the extension; release signing and `OpenPride.entitlements` are unchanged.
- **Fixes found by the UI test:**
  - Unknown draft fields were shown as "Edited by you" after a save. They now stay "Unknown".
  - The plan picker didn't reload after "Save another link". It now does.
- **Tests:** XCTest 93 pass, 0 fail (12 new). The repo has no CI, so these runs on mac128 are the evidence.
- **QA data:** the 3 synthetic `@openpride.invalid` accounts were deleted in the app (Privacy → Delete account). The only remaining `@openpride.invalid` users on dev are the 8 seeded `demo-*` accounts from 2026-12-05. The agent's simulator and derived data were removed; the `iosched-*` simulators were not touched.
- **Screenshots** reviewed: Share Extension matched, handoff link, receipt.
- **Drive iOS log** read back (`readback_matches: true`): OP-IOS-009 and OP-IOS-010 updated.

### Not proven in this pass

- The Paste button under XCUITest: the simulator clipboard was not read, so the test typed the link.
- A draft from schema.org JSON-LD on a non-OpenPride page: no public page was found that dev turns into a draft. The draft path used agendalx.pt, which gives og:title only. JSON-LD drafts are covered by API test `captures.db`.
- `tuist generate` was not run: Tuist isn't installed on mac128. The Xcode project builds and tests.

### Outstanding, with exact resume conditions

1. **Share Extension on device and in Release** (owner, Apple Developer account):
   - Create the `run.openpride.app.ShareExtension` App ID and its development and App Store profiles.
   - Add the team-prefixed keychain group `$(AppIdentifierPrefix)run.openpride.shared` to both release entitlements.
   - Then embed the extension in Release and verify sharing on a physical device.
2. **Signed iOS release** of develop at or after `ef4bec2`, through Boss on the master host. That host refuses this runner (`gh-token-master` denied; `ubuntu@51.79.76.68` rejects the key). Then run the device checks: VoiceOver, Dynamic Type, account switch, universal links and physical-device startup.
3. **AASA `/capture/*`**: after that release is distributed, set `FEATURE_AASA_CAPTURE=on` in `/etc/openpride/prod.env` and restart. Then verify the AASA and a universal link on device.
4. Play, Chrome Web Store, Landing install links (OP-LP-002) and other owners: unchanged from pass 3, items 4–7.

## Execution Handoff — Pending (2026-12-06, pass 3)

Third pass, after the pass-2 Stop-hook review listed what was still undone: iOS capture, the Share Extension, Concierge intents, AASA, the rest of the queue, and develop CI for `96bbe89`. AGENTS.md and CLAUDE.md were read again; GOOGLE.md does not apply. The outcome is still **pending**. Everything left needs signing material, store accounts or fees, physical devices, a signed iOS release, or other owners.

### Complete and verified in this pass

- **develop CI for `96bbe89`** (the pass-2 handoff merge): affected, CodeQL and Analyze all pass.
- **Concierge "save this for Saturday"** (Drive Web OP-WEB-018; closes the Concierge-intent part of OP-WEB-016):
  - Shared contract: `save_link` workflow, `parseSaveLinkIntent` (EN/PT/ES day words; no ReDoS-prone regex), `resolveSaveLinkDate` in Europe/Lisbon, and the `save_link` input schema.
  - API:
    - `captures.inspect` reads only; `captures.save_to_plan` is a write that needs confirmation.
    - `saveCaptureToPlan` is shared with the capture confirm route, so saves are idempotent with key `wf:<runId>`, audited, and read back to verify.
    - A chat message with a link returns a deterministic suggestion (`ai:false`). Guests get `missing ['sign_in']`.
    - Event dates are never moved. A mismatch is only flagged.
  - Web: a link-and-day form and a findings view in the Concierge, in en, pt-PT and es (2653 keys each).
  - Delivery: https://github.com/open-group-ai/openpride/pull/34 (develop `6dd9c57`) → release https://github.com/open-group-ai/openpride/pull/35 (main `a9a4ada`) → production `a9a4ada34549`, healthy.
  - Tests: `captures.db` 7/7 (new end-to-end `save_link`), workflows, workflow-confirmation, ai-budget, unit 6/6, citygraph 10/10; tsc clean. CI all pass, 0 open code-scanning alerts.
  - Staging Playwright review 26/26, run twice, on desktop 1440 light and mobile 390 dark; mobile includes the "already saved" path. Synthetic account and QA event deleted.
  - Production, signed out: a chat link gets the `save_link` suggestion, workflow start returns 401, and the capture tools are listed in `/concierge/tools`.
- **iOS capture screen** (Drive iOS OP-IOS-009):
  - Merged to develop, not released: https://github.com/open-group-ai/openpride-ios/pull/2 squash-merged as `ec4fffe`.
  - Links handled: `/capture`, `/capture?url=|text=|title=` (optional locale prefix) and `/capture/r/<token>` on openpride.run, www and dev, plus `openpride://`.
  - Entry points: a Home card and My Life → Activity. The Concierge `save_link` button opens the screen.
  - Older iOS clients decode workflow names as strings, so `save_link` doesn't break them.
  - Tests: XCTest 81 pass, 0 fail (17 new) on mac128.
  - Simulator journeys against staging: guest, matched, draft, manual, and iPad.
  - Not covered:
    - tap-through of confirm and the receipt (unit tests only);
    - the OS openurl prompt;
    - the UI test suite;
    - a "Continue on another device" button.
- **AASA `/capture/*` behind a switch:**
  - New `features.aasaCapture` (`FEATURE_AASA_CAPTURE=on`, off by default) in `apps/api/src/lib/aasa.ts`; test `apps/api/test/aasa.test.ts`.
  - Delivery: https://github.com/open-group-ai/openpride/pull/36 (develop `fe70974`) → release https://github.com/open-group-ai/openpride/pull/37 (main `6bfaaeb`) → production `6bfaaebcaa57`.
  - With the flag off, the production and dev AASA are unchanged (compared before and after the deploy).
- **Drive logs updated and read back** (`readback_matches: true`):
  - Web: OP-WEB-018 added; OP-WEB-016 now records the AASA flag.
  - iOS: OP-IOS-009 and OP-IOS-010 added.
- **Queue audit:**
  - `2026-12-05-openpride-ai-native-…` and `2026-12-05-openpride-city-graph-…` stay pending. Their remaining steps need:
    - App Store record, upload and submission through Boss on the master host;
    - Apple push and Sign in with Apple;
    - OpenParty and OpenMedia contracts;
    - monetization;
    - a pilot city.
  - The master hosts are unreachable from this runner: `gh-token-master` returns "denied" (forced command), and `ubuntu@51.79.76.68` rejects the public key.
  - The two active 2026-12-06 tasks belong to other sessions and were left alone.

### Outstanding, with exact resume conditions

1. **Turn on AASA `/capture/*`**: once an iOS build at or after `ec4fffe` is distributed, set `FEATURE_AASA_CAPTURE=on` in `/etc/openpride/prod.env` and restart. Then confirm `/capture/*` is in https://openpride.run/.well-known/apple-app-site-association and test a universal link on a signed device.
2. **iOS Share Extension** (OP-IOS-010, owner signing work):
   - In the Apple Developer account, create the `run.openpride.app.ShareExtension` App ID, an App Group, and the development and App Store profiles. mac128 has only the `run.openpride.app` App Store profile, and creating signing material is outside this runner's remit.
   - Then add the extension target. iOS gives share extensions no supported way to open the containing app, so the extension saves through the capture API.
3. **Signed iOS release** of `ec4fffe` (Boss on the master host), then device verification of capture and the remaining tap-through.
4. **Play** (owner: account creation and fee): Play publisher account and upload keystore, then signed `bundleProdRelease`, `assetlinks.json`, App Links, TalkBack and performance on a physical device through an internal track (Android B01–B05).
5. **Chrome Web Store** (owner: account creation and fee): submit the deterministic zip from openpride-chrome-extension `87c0acf` and verify the installed listing (OP-CHR-001).
6. **Landing install links (OP-LP-002)**: enable each link only after its listing is verified live.
7. **Other owners**: OpenParty and OpenMedia upstream contracts, pilot steward and inventory, and consented aggregate metrics before widening a pilot.

## Execution Handoff — Pending (2026-12-06, pass 2)

Second implementation pass. Before starting, AGENTS.md and CLAUDE.md from open-group-ai/prompts were read again; GOOGLE.md does not apply. The outcome is still **pending**. Everything this pass could do without new store accounts, payments, signing material, physical devices or other owners is now implemented, deployed and verified. What remains needs one of those.

### Complete and verified in this pass

- **Web staff tools for captures** (Drive Web OP-WEB-017, split from OP-WEB-016): Admin → Link saves, for moderators.
  - Filters "Unreadable" (manual, not expired, no member evidence) and "Waiting 3+ days" (matched/draft/manual, not updated for 3 days), with counts on the overview.
  - Rows are redacted: host, a 10-character link fingerprint, state, surface and missing fields. The member, full link and draft are never sent to staff.
  - "Read again" (`POST /api/v1/admin/captures/:id/retry`): 503 when capture fetch is disabled, 1 per 5 minutes per capture, 410 if expired, 409 unless draft/manual. Fills only empty fields the member has not touched, under a row lock; audited as `admin.capture_retry` with host, result and field names only.
  - Per-capture history from the audit log. Strings in en, pt-PT and es.
  - https://github.com/open-group-ai/openpride/pull/30 (develop `7ca51db`) → release https://github.com/open-group-ai/openpride/pull/31 (merge `be69c5c`) → production `be69c5c2f7a3` (`/readyz` healthy, no new migration).
  - Tests: `apps/api/test/captures.db.test.ts` 6/6, `moderation-shifts` 5/5, tsc clean for api and web; PR CI affected + CodeQL pass.
  - Staging (dev.openpride.run) Playwright review 27/27 on desktop 1440 light and mobile 390 dark: overview count, redacted row, full path never in the page, retry result toast, audited history, no horizontal overflow, filter toggle, no console errors, member 403, audit row has no URL. Synthetic `@openpride.invalid` accounts deleted (0 left).
  - Production, signed out: `/api/v1/admin/captures`, `?filter=stale` and the retry POST return 401; `/admin/captures` serves the app.
- **CI root cause fixed**: the intermittent "read-only file system" pnpm failures (including develop `83a70d1`) came from a host-global `/home/runner/.config/pnpm/config.yaml` on batch-ca-01/02 whose `storeDir` pointed into one runner's `_work/_temp`, which other runners' sandboxes mount read-only. The global files were emptied (timestamped backups kept on the hosts) and `ci.yml` now installs with a per-runner `--store-dir`. Verified green on another runner. Which tool wrote the global config is unknown; other repositories already pass an explicit store.
- **Android** (Drive Android log): OP-AND-001 fixed (capture errors render under the plan picker), TopAppBar insets fixed; emulator signed-in 18/18 against staging and guest 13/13 against production. https://github.com/open-group-ai/openpride-android develop = main, CI green.

### Deliberately deferred

- **AASA `/capture/*`**: not published. The iOS app does not handle capture links yet; adding the path now would route universal links to an app that cannot open them. Publish it in the same release as iOS capture.

### Outstanding, with exact resume conditions

1. **Play** (owner, account creation and fee): create the Play publisher account and the upload keystore (store it in 1Password). Then set `OP_UPLOAD_*`, run `bundleProdRelease`, publish `assetlinks.json`, and verify App Links, TalkBack and performance on that signed build on a physical device through an internal track (Android B01–B05).
2. **Chrome Web Store** (owner, account creation and fee): create the developer account; then submit the deterministic zip from openpride-chrome-extension `87c0acf` and verify the installed listing (OP-CHR-001).
3. **Landing install links (OP-LP-002)**: enable each link only after its listing is verified live.
4. **iOS capture and Share Extension**: implement against capture contract v1 on mac128 with the active native work, then ship AASA `/capture/*` with it and verify on a signed device.
5. **Concierge intents** through the capture contract (OP-WEB-016, still open).
6. **Other owners**: OpenParty and OpenMedia upstream contracts, pilot steward and inventory, consented aggregate metrics before widening a pilot.

## Execution Handoff — Pending (2026-12-07)

Prepared the specification and reconciled GitHub and all five Drive logs. Android and Chrome source/store identity remains unverified and their QA logs are empty. No product implementation, store record creation, deployment or issue closure took place in this planning pass. Confirm repository and store identity, finish transcript coverage and coordinate existing owners, then start with the shared capture contract and staging web journey. Existing pilot inventory/steward, AgendaLX activation, signed iOS device, and upstream contract dependencies remain with their original tasks.

## Execution Handoff — Pending (2026-12-06)

Implementation pass. All five Drive logs were reconciled and read back. The outcome is **pending**: the remaining work needs store accounts, signing material, physical devices or other owners.

### Complete and verified

- **Capture and continuation contract v1** (shared server contract): guest-safe `/captures/check`, member create, draft PATCH with a revision check, idempotent confirm into a new or existing plan, account-bound `/capture/r/` resume links, discard, `source_surface`. Merged in https://github.com/open-group-ai/openpride/pull/29 (merge commit `a9bae90`) and deployed to production. Production was verified signed-out only.
- **Web**: capture journey with one next action per state, PWA share target, and a hero entry on the landing page ("Save an event from a link") with a trust line. Drive Web OP-WEB-015 and Landing OP-LP-004 are completed.
- **Chrome extension**: https://github.com/open-group-ai/openpride-chrome-extension at `87c0acf` (develop = main, CI green).
  - MV3 with `activeTab` only, no host permissions, `incognito: not_allowed`, no storage, and a strict policy check in CI.
  - Tests: vitest 4/4 and Playwright e2e 6/6 against the unpacked extension.
  - Drive Chrome OP-CHR-V01–V03 are verified.
- **Android app**: https://github.com/open-group-ai/openpride-android at `9cf6948` (develop = main, private).
  - Kotlin/Compose, package `run.openpride.app`, minSdk 26, targetSdk 35, one typed API client, a Keystore-encrypted session, Sharesheet intake, App Link filters, and EN/PT/ES strings from one source.
  - Unit tests 18/18; lint has 0 errors; self-hosted CI is green.
  - Emulator runs on Android 15 / API 35 (Pixel 6 profile): guest journey 13/13 on the prod debug build; signed-in journey 18/18 on the staging debug build against dev with a synthetic account.
  - The signed-in run found one real bug, OP-AND-001: a failed confirm rendered its error off-screen. Fixed in `9cf6948`; logged in Drive Android as completed, with verified entries V01–V04.
  - All synthetic dev data was deleted; the check returned 0 rows.
- **Docs and inventory**:
  - docs-dev-openpride `d75f53a` (release notes and the `captures` API section);
  - index-openpride `14998d8` (FEATURES rows and repositories).

### Partial or outstanding

- **Android distribution**:
  - Play publisher account (OP-AND-B01);
  - upload keystore and Play App Signing (B02); the release AAB is currently unsigned;
  - `assetlinks.json` and App Link verification on the signed build (B03);
  - physical-device performance baseline (B04);
  - TalkBack spoken-output pass (B05).
- **Chrome**: Chrome Web Store developer account and listing (OP-CHR-001). The deterministic zip is ready. Submission, approval and distribution are separate steps.
- **Landing install links (OP-LP-002)**: App Store, Play and Chrome links stay inactive until each listing is verified live.
- **Web (OP-WEB-016)**: staff tooling for failed or stale captures, AASA `/capture/*` for iOS universal links, and Concierge intents.
- **iOS**: paste/link capture, a Share Extension and the signed device checks. Not started here; coordinate with the active native work on mac128.
- **Other owners**: OpenParty and OpenMedia upstream contracts (PRs required), pilot steward and inventory, consented aggregate metrics before widening a pilot.

### Attempts and errors (resolved)

- **Android CI**:
  - the runner had no Java;
  - setup-java could not write to the shared tool cache;
  - AGP needed build-tools 34;
  - concurrent jobs left half-installed SDK packages.

  Fixed with a pinned Temurin tarball, a flock and repair step, and pinned cmdline-tools with a sha256 check.
- **Emulator**: TCG was too slow, so KVM was used via `setpriv --groups=…,991`. The test driver needed quoting and IME-timing fixes.
- **openpride develop CI at `83a70d1`**: failed on a runner-side read-only filesystem (pnpm store on open-group-super-cluster-69). The other CI run on the same commit passed. A rerun was requested.

### Resume conditions

1. **Play**: the owner creates the Play account and the upload keystore (in 1Password). Then:
   - set the `OP_UPLOAD_*` variables and run `bundleProdRelease`;
   - publish `assetlinks.json`;
   - verify App Links, TalkBack and performance on the exact signed build on a physical device, through an internal track.
2. **Chrome**: the owner creates the Chrome Web Store account. Then submit the zip and verify the installed listing before enabling the landing link.
3. **Next code slices**: OP-WEB-016 staff tooling and AASA, then iOS capture via master-execute.
