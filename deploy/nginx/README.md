# nginx for openpride.run

`openpride.run.conf` mirrors `/etc/nginx/sites-enabled/openpride.run.conf` on ogp. `20-openpride-log-format.conf` is installed as `/etc/nginx/conf.d/20-openpride-log-format.conf`.

Every OpenPride server block writes `/var/log/nginx/openpride.access.log` in the `openpride_privacy` JSON format:

- the path only, with no query string or fragment (`q` records whether one was present);
- capability tokens in calendar, capture-resume, plan-invite, plan-join and shared-passport routes replaced by `[redacted]`;
- client addresses truncated to /24 (IPv4) or /48 (IPv6);
- the user agent reduced to a class (app, browser, bot, tool, other).

The API request logger applies the same rules (`apps/api/src/lib/logRedact.ts`). Change both together.

Install (back up first): copy both files into place, run `nginx -t`, then `systemctl reload nginx`. To roll back, restore the backup of the vhost and remove the conf.d file.

Lines written before 2026-12-07 06:40 (+02:00) to the shared `/var/log/nginx/access.log` still hold full URLs, including a few token paths. That file is shared with other sites, so it was not edited. logrotate (daily, rotate 14) removes those lines by 2026-12-21.
