# QA OP-IOS-005

STATUS: completed
OWNER: none
UPDATED: 2026-12-16T13:13:08Z
DONE: Checked the write-only permission declaration, explicit EventKit request, commit and rollback paths, and Settings recovery. Focused simulator SDK typechecking passed for the writer, alert and seven mapping test methods. No calendar data was written.
NEXT: Apple received version 1.0.0 build 202612160001 from 694c18a with one processed simulator recording. The submission reached Waiting for Review on December 16. This satisfies the specified submission gate. Track Apple feedback separately under OP-EVO-2026-12-16-02.
BLOCKER: None.
REF: https://github.com/open-group-ai/openpride-ios/pull/38 https://github.com/open-group-ai/openpride/pull/447 https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L21 https://github.com/open-group-ai/openpride-ios/blob/72982c3b8ef3512397a0ae6b25c71407228d50a7/ios/App/Sources/Core/CalendarExport.swift#L93

Finding ID `OP-IOS-005` · openpride.run · ios

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L21)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
