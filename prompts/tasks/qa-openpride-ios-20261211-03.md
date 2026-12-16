# QA QA-OPENPRIDE-IOS-20261211-03

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T13:06:23Z
DONE: At iOS main af6ddd7, Mac128 type-checked the event model and detail view. A focused Swift check using the actual compact and expanded menu guards produced no Calendar actions for cancelled events and both variants for published events.
NEXT: Confirm the cancelled fixture with VoiceOver on the next independently reviewed build after Apple delivery resumes.
BLOCKER: The available screenshot predates the fix. The Apple review owner still needs the required physical device recording.
REF: https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L200 https://github.com/open-group-ai/openpride-ios/pull/14 https://github.com/open-group-ai/openpride-ios/pull/20 https://github.com/open-group-ai/openpride-ios/blob/af6ddd7d47d071e8395251b3abb615c66a9a4ffc/ios/App/Sources/Features/Discover/EventDetailScreen.swift#L226-L231

Finding ID `QA-OPENPRIDE-IOS-20261211-03` · openpride.run · ios

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/ios.md#L200)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
