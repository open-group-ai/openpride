# Recurring QA (OP-EVO-019)

- `journey-dev.mjs`: signed-in two-account journey on **development** (Passport privacy and sharing, workflow confirmation and receipt, plans, invites, votes, ICS, admin protection, export, AASA). The accounts use `@openpride.invalid` and are deleted at the end.
- `smoke-prod.mjs`: **read-only** production checks (readyz, pages, robots, sitemap, AASA, no demo events, admin protection). No sign-ups or writes in production.
- `run-qa.sh`: runs both. Installed on prod-n-r (openpride.run; previously prod-public-eu-01) at `/srv/openpride/qa/` with `deploy/systemd/openpride-qa.{service,timer}` (every 4 hours, `DynamicUser`).

Install or update:

    scp deploy/qa/*.mjs deploy/qa/run-qa.sh prod-n-r:/tmp/ && ssh prod-n-r 'sudo install -d /srv/openpride/qa && sudo install -m755 /tmp/run-qa.sh /srv/openpride/qa/ && sudo install -m644 /tmp/journey-dev.mjs /tmp/smoke-prod.mjs /srv/openpride/qa/'
    scp deploy/systemd/openpride-qa.* prod-n-r:/tmp/ && ssh prod-n-r 'sudo install -m644 /tmp/openpride-qa.service /tmp/openpride-qa.timer /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now openpride-qa.timer'

Results: `journalctl -u openpride-qa` and `/var/lib/openpride-qa/last.json`. The deploy script also runs a focused check after each deploy (`/readyz`), and the full journey is run manually after feature deploys.

Exploratory one-hour passes (agent-driven browser QA) are scheduled from master-control per the global AGENTS.md. This timer is the deterministic layer that runs regardless.

## Web Push delivery check

`push-verify.mjs <base>` checks real end-to-end delivery without a browser:
1. Subscribes to Mozilla autopush over WebSocket with a fresh P-256 key and auth secret.
2. Registers the subscription with OpenPride and triggers `/api/v1/me/push-subscriptions/test`.
3. Receives and decrypts (aes128gcm) the push.
4. Unsubscribes and deletes the temporary account. Requests send `DNT: 1`, so analytics stays clean.
