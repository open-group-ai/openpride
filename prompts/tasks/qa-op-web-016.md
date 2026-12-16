# QA OP-WEB-016

STATUS: blocked
OWNER: none
UPDATED: 2026-12-16T17:22:28Z
DONE: The capture handler is in iOS. Apple build 202612160001 is waiting for review. The live production association lists event and plan routes and still excludes capture.
NEXT: Enable FEATURE_AASA_CAPTURE alongside distribution of a compatible signed build and verify the published association.
BLOCKER: Apple has not approved the submitted version. Enabling capture now could route links to unsupported clients.
REF: https://github.com/open-group-ai/openpride/pull/446 https://github.com/open-group-ai/openpride-ios/pull/38 https://openpride.run/.well-known/apple-app-site-association https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/web.md#L30 https://github.com/open-group-ai/openpride/pull/36

Finding ID `OP-WEB-016` · openpride.run · web

- [QA report and acceptance evidence 1](https://github.com/open-group-ai/prompts/blob/1654f376d08636c104ffab4c43d5d577be8f98f5/findings/openpride.run/web.md#L30)

Record the fix and verification here. Keep the finding open while any required delivery or confirmation is outstanding.
