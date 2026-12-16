# QA OP-IOS-005

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T13:06:23Z
DONE: Checked the write-only permission declaration, explicit EventKit request, commit and rollback paths, and Settings recovery. Focused simulator SDK typechecking passed for the writer, alert and seven mapping test methods. No calendar data was written.
NEXT: When an authorized device is available, have the independent tester verify denial, Settings recovery and grant, then confirm a synthetic event saves with the expected time zone.
BLOCKER: Xcode reports the paired iPhone and iPad unavailable on Mac48 and no physical iOS device on Mac128.
REF: https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L21 https://github.com/open-group-ai/openpride-ios/blob/72982c3b8ef3512397a0ae6b25c71407228d50a7/ios/App/Sources/Core/CalendarExport.swift#L93

Finding ID `OP-IOS-005` · openpride.run · ios

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L21)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
