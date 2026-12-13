# QA QA-OPENPRIDE-AND-20261211-02

STATUS: completed
OWNER: none
UPDATED: 2026-12-13T14:52:00Z
DONE: Verified Android main fe9b6de against the identical server v2 fixture. Both API base configurations passed all 71 URLs and nine text cases, including the 29 added vectors. Extended isolated Kotlin checks confirmed that shared service.onion, localhost prefixes, localdomain, home.arpa and development, staging and QA hosts return non_public_host and cannot produce an accepted capture.
NEXT: Carry the signed build through the separately tracked Play and physical device gates. Keep the corpus synchronized with server policy.
BLOCKER: none
REF: https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/android.md#L202 https://github.com/open-group-ai/openpride-android/pull/11 https://github.com/open-group-ai/openpride-android/pull/15 https://github.com/open-group-ai/openpride-android/blob/fe9b6de/app/src/main/java/run/openpride/app/data/LinkPolicy.kt#L105 https://github.com/open-group-ai/openpride-android/blob/fe9b6de/app/src/test/java/run/openpride/app/data/LinkPolicyTest.kt https://github.com/open-group-ai/openpride/pull/254

Finding ID `QA-OPENPRIDE-AND-20261211-02` · openpride.run · android

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/android.md#L202)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
