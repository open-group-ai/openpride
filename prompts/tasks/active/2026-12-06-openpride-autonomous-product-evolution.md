
### Fifth pass, continued: OP-IOS-011 findings resolved (verified)
- **`0498e19`:**
  - The Welcome "Text clipped" finding is fixed: the City row no longer repeats its header, and the privacy note wraps. Welcome is audited strictly again.
**Status:** ACTIVE — fifth execution pass 2026-12-06: iOS accessibility audit complete (84/84, no expected failures) and notifications fix on develop `0498e19`; prod `c3f7768`. Remaining: external blockers for criteria 2 (real partner) and 9 (App Store Connect app record by account holder; submit a build from `0498e19`).  
  - Findings with no element (text under the translucent tab bar, as on Profile) are confirmed by a second audit.
- **xcresult:** 84/84 passed, 0 failed, 0 skipped, **0 expected failures**.
- **Dev:** 0 QA users and 0 QA orgs.
- **Docs:** docs-dev, FEATURES and the Drive iOS to_do are updated (OP-IOS-011 is now implemented, awaiting release).
- **Remaining iOS items that can't be automated here:**
  - the Team invitations section with data, which needs a verified email;
  - a manual VoiceOver pass and a launch measurement on a real device (no physical iPhone attached).
- **Acceptance:** criterion 8 is met for web and landing. iOS is complete pending a distributed build (criterion 9, external).
