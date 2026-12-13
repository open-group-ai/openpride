# OP-EVO-019 · retired schedule

The [current Open Group instructions](https://github.com/open-group-ai/prompts/blob/main/AGENTS.md) prohibit agent QA. The four-hour timer and its runner have been retired. Do not install, start or replace them with scheduled browser sessions. On 13 December 2026 the prod-n-r timer was disabled and both units were inactive. Existing host files and historical records were preserved.

The journey and smoke scripts are historical references. The old development target is unverified. Do not include these scripts in releases or use them as acceptance gates. Use focused isolated tests, required CI and deployment revision and readiness checks. Link findings from Miguel to permanent [GitHub tasks](https://github.com/open-group-ai/openpride/tree/develop/prompts/tasks).

## Web Push delivery check

`push-verify.mjs <base>` checks real end-to-end delivery without a browser:
1. Subscribes to Mozilla autopush over WebSocket with a fresh P-256 key and auth secret.
2. Registers the subscription with OpenPride and triggers `/api/v1/me/push-subscriptions/test`.
3. Receives and decrypts (aes128gcm) the push.
4. Unsubscribes and deletes the temporary account. Requests send `DNT: 1`, so analytics stays clean.
