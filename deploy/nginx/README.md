# nginx for openpride.run

The checked-in vhost is historical. Production runs on prod-n-r at 127.0.0.1:29901. The old development upstream on 29911 has no verified service. Keep development off production and the personal fleet until an isolated host, DNS and TLS are approved.

Every OpenPride server block writes `/var/log/nginx/openpride.access.log` in the `openpride_privacy` JSON format:

- the path only, with no query string or fragment (`q` records whether one was present);
- capability tokens in calendar, capture-resume, plan-invite, plan-join and shared-passport routes replaced by `[redacted]`;
- client addresses truncated to /24 (IPv4) or /48 (IPv6);
- the user agent reduced to a class (app, browser, bot, tool, other).

The API request logger applies the same rules (`apps/api/src/lib/logRedact.ts`). Change both together.

Do not install the historical combined vhost. Preserve the live privacy log configuration when reviewing host-specific routing.

Lines written before 2026-12-07 06:40 (+02:00) to the shared `/var/log/nginx/access.log` still hold full URLs, including a few token paths. That file is shared with other sites, so it was not edited. logrotate (daily, rotate 14) removes those lines by 2026-12-21.
