# Native apps: simulator and emulator verification

STATUS: done
OWNER: claude
UPDATED: 2026-12-18T12:00:00Z
DONE: iOS (openpride-ios develop ac660d1) built in Debug for the iPhone 18 Pro simulator (Xcode 27, mac48). Home, Discover, Community, News, Cities and Organisations were captured in light and dark against dev. Redundant captions and long subtitles were trimmed (openpride-ios PR #39, merged). Selected pills keep dark text on lavender in dark mode, and nothing is clipped or invisible. Android (openpride-android develop d8187cf, prodDebug) ran on an API 35 arm64 emulator (mac128) against prod. Discover, Inbox and Save a link were captured in light and dark. At 2.0x font the #35 title row wraps cleanly; bottom-nav labels broke mid-word, so they are now capped at 1.4x and the Save a link intro is shortened (openpride-android PR #36, merged as bd174c2).
NEXT: None for the native shells. Prod Discover on both apps shows the empty state until the Lisboa import in real-data-lisboa-2026-12-18.md is committed by a human admin.
BLOCKER: None for this task. The Linux build host is too loaded (load average about 600) for a stable local emulator, so Android runs on mac128 (AVD op-qa18-35, port 5612).
REF: https://github.com/open-group-ai/openpride-ios/pull/39 https://github.com/open-group-ai/openpride-android/pull/36 prompts/tasks/real-data-lisboa-2026-12-18.md
