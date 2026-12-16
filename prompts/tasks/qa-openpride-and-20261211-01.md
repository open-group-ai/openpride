# QA QA-OPENPRIDE-AND-20261211-01

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T13:13:18Z
DONE: Android f30cdff added the online location fallback and series membership alongside localized attendance chips. Earlier checks covered 54 combinations. Verified the restored staging route, signed APK resources and 12 passing attendance tests at 55b8b7f.
NEXT: Track store delivery under OP-EVO-2026-12-16-02. Fortune Comet created the OpenPride record and Publisher accepted bundle 5 into an edit. Verify distribution before closing this report.
BLOCKER: Play denied validation and commit with HTTP 403. No internal release confirmed.
REF: https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/447 https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/android.md#L188 https://github.com/open-group-ai/openpride-android/pull/11 https://github.com/open-group-ai/openpride-android/pull/15 https://github.com/open-group-ai/openpride-android/pull/26 https://github.com/open-group-ai/openpride-android/actions/runs/49194285879 https://github.com/open-group-ai/docs-dev-openpride/pull/42 https://github.com/open-group-ai/openpride/pull/436 https://github.com/open-group-ai/openpride-android/commit/55b8b7fc4c1c0770cda858228bfe891a2dcbb6a9

Finding ID `QA-OPENPRIDE-AND-20261211-01` · openpride.run · android

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/android.md#L188)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.

### 16 December staging evidence

The signed staging APK recorded under QA-20261209-OP-AND-001 targets dev.openpride.run. Android 55b8b7f uses the remote-only venue fallback in EventCard and branches on online, hybrid and series membership in StatusChips. The packaged resource table contains all four labels in English, Portuguese and Spanish. The staging release AttendanceTest suite passed 12 tests with no skips or failures. These checks cover the packaged strings and attendance logic. Device rendering remains unverified.
