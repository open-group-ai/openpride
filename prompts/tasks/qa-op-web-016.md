# QA OP-WEB-016

STATUS: active
OWNER: codex-01a27c2e-inbox
UPDATED: 2026-12-16T17:20:40Z
DONE: Confirmed the capture handler commit ec4fffe is in iOS main. Focused association tests passed. Production still omits /capture/* as intended. App Store Connect lists only build 202612060001 for rejected 1.0.0 and the internal group.
NEXT: Once the Apple release owner distributes a capture-capable build, enable FEATURE_AASA_CAPTURE in that coordinated release and verify the published association.
BLOCKER: No distributed build with the capture handler exists. Enabling routing now would send links to an unsupported client.
REF: https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/web.md#L30 https://github.com/open-group-ai/openpride/pull/36 https://openpride.run/.well-known/apple-app-site-association

Finding ID `OP-WEB-016` · openpride.run · web

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/web.md#L30)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
