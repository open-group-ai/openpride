# QA QA-OPENPRIDE-IOS-20261211-04

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T13:06:23Z
DONE: Verified both seeded venue endpoints in an isolated database. The existing API strips legacy demo address suffixes and returns Príncipe Real and Cais do Sodré separately. Mac128 executed the Swift formatter for both tags in Portuguese, English and Spanish. Place and localization typechecks passed on iOS main 72982c3.
NEXT: Confirm both deep links in three languages during independent acceptance of the next authorized build.
BLOCKER: The screenshots show older code. The Apple release owner still needs physical evidence.
REF: https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L214 https://github.com/open-group-ai/openpride-ios/pull/14 https://github.com/open-group-ai/openpride-ios/pull/20 https://github.com/open-group-ai/openpride-ios/blob/72982c3b8ef3512397a0ae6b25c71407228d50a7/ios/App/Sources/Features/Cities/CityScreens.swift#L423 https://github.com/open-group-ai/openpride/blob/05fb01e8bcdf/apps/api/src/lib/cityGraph.ts#L120

Finding ID `QA-OPENPRIDE-IOS-20261211-04` · openpride.run · ios

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L214)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
