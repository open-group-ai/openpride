# OpenPride production Android App Links signing certificate
STATUS: pending
OWNER: none
UPDATED: 2026-12-29T07:39:08Z
DONE: OPENGROUP-ADMIN-2 verified the sole Google Play generated APK signer for run.openpride.app version code 6 and registered its SHA-256 on production Firebase. The live openpride.run App Links document lists one different certificate.
NEXT: OPENGROUP-CODING-CREATE should reconcile the existing certificate with verified distribution history, configure MOBILE_ASSETLINKS_JSON for production and confirm the Play fingerprint on the live domain after rollout. Preserve valid distribution certificates.
BLOCKER: Production App Links omit the verified Play signer.
REF: https://github.com/open-group-ai/prompts/blob/main/owner-actions/requests/openpride-prod-firebase-play-signing.md

Public Play SHA-256 for version code 6

12:BB:2B:F4:98:AF:F8:90:44:03:D3:53:F0:76:7F:11:70:0A:ED:67:32:5C:29:6F:46:BF:C0:8C:94:CE:AF:42

Use apps/api/src/lib/assetlinks.ts and the production package only. Check https://openpride.run/.well-known/assetlinks.json after its one-hour cache lifetime. Staging is independent.

