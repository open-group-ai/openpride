# Extensions and native apps: premium pass

STATUS: done
OWNER: claude
UPDATED: 2026-12-18T12:40:00Z
DONE: The OpenPride Chrome extension 0.2.0 popup is now one link-preview card: brand header, the site and path, "Public link" and "Trackers removed" chips, and a single Continue button. Raw URLs and long explanations are gone. Checked in light and dark, with axe passing (openpride-chrome-extension PR #5). The shared Open Group extension 1.15.7 OpenPride panel ("Save an event") uses the same card (open-group-ai-chrome-extension PR #218; local package only, not yet on the store). Android Discover has a brand header, a clear empty state and a Latest news section with regional prod stories (openpride-android PR #37). It was checked on the API 35 emulator against prod in light and dark at 1.0x and 2.0x. iOS against prod (-OPEnvironment production) shows real sourced news, AI-summary labels and honest empty states for events and posts, in light and dark.
NEXT: Prod events stay empty until the Lisboa import in real-data-lisboa-2026-12-18.md is committed by a human admin.
BLOCKER: None for this task.
REF: https://github.com/open-group-ai/openpride-chrome-extension/pull/5 https://github.com/open-group-ai/open-group-ai-chrome-extension/pull/218 https://github.com/open-group-ai/openpride-android/pull/37 prompts/tasks/native-verify-2026-12-18.md
