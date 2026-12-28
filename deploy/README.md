# Production release

CI uses the isolated `prod-n-r` runner group and label. The pool omits default labels. Keep repository selection explicit, reject fork code and leave admission to the host governor. Deployment still uses the release relay.

Use a clean checkout of the reviewed develop tip after the develop → main PR has passed required checks. Run `bash deploy/deploy.sh PR_NUMBER CI_RUN_ID PRIOR_SHA256` from the repository root. This merges and activates the release. Use the successful pull_request run for the main PR, not the push run. Record the CI and release digests, merge commit, previous directory, backup and readiness in the release receipt. Python needs tarfile data filters.

For a single target, supply the last verified **release** digest from the engineering receipt. The relay holds that complete archive. Its tree must equal main. The changed target comes from CI and the other must match the active directory byte for byte. Shared inputs require both targets and the prior digest can be omitted. No release is needed for task-only changes.

The helper rejects migration and seed changes. For schema work require a separate reviewed migration plan covering backup, restore, compatibility, concurrency and rollback. Never seed live data. Preserve every release and backup. Before activation require 10 GiB free and under 90% use on both hosts and keep the existing release available. Automatic rollback restores the previous symlink and restarts both units on failed verification. If interrupted after merge, reconcile main, the active revision and the recorded archive before resuming under the host lock. Never rebuild during recovery.

## Development deployment

Use the pinned prod-n-r SSH alias. The deployer drops privileges to openpride-dev before staging. Keep both units restricted to loopback and use DEV_MAIL_SINK=1 to consume development mail locally. Set up peer authentication for its dedicated openpride_dev database, deny access to production databases, production files, personal paths and mail spools, and block outbound mail. Confirm the service units use the generated current/REVISION.env plus the public staging asset association in /etc/openpride/dev-public.env and the current release under /srv/openpride/dev. Check key names and confirm no production credentials are present. SMTP is disabled. Grant only the restart command in activate-dev.sh. After verifying isolation, provision /etc/openpride/dev-host owned by root with mode 0644 containing the assigned hostname.

Dispatch ci.yml on develop. Pipe the development JSON described below to `bash deploy/deploy-dev.sh RUN_ID` from the clean tip after CI passes. This verifies the GitHub artifact and migration contents, runs the idempotent seed and migration under a clean environment, switches the units and compares local and public readiness to the full commit. A local readiness failure restores the previous release when available. Check routing separately on public failure.

The hourly drift check compares `develop` with the last development deployment that `deploy-dev.sh` verified and recorded on GitHub. It fails when runtime changes have waited over an hour. It does not test whether the site is up. Reproduce with `bash deploy/check-dev-drift.sh` from a full develop checkout. Compare the failed revision to the release receipt before redeploying.

The check reads GitHub because the runners are isolated from the host that serves development. After a manual activation, record the deployment the same way as the end of `deploy-dev.sh`.

Use the eight OpenPride development demo items and the designated OpenPride iOS App Review test login for the reviewer field. Pass the JSON only through stdin with keys member, organizer, nonprofit, creator, moderator, admin, aiMember, aiOrganizer and reviewer. Keep all passwords out of release files, service configuration, command arguments and logs. Verify each login by HTTP status only.

### Access question rollout

The only permitted schema change from d2968f9a8ed9 is 0053_event_access_questions.sql. It adds one table for the access details people ask organisers to confirm. The prior release never reads it. Keep it on application rollback.

### Suggested public link review rollout

The schema change from 11156b69b831 was 0052_source_suggestion_review.sql. It adds a status with a default, a decision time and a host worked out from the link, and keeps only the day of each suggestion. The prior release ignores the new columns. Keep them on application rollback.

### ILGA programme import rollout

The schema change from 18ad93969628 was 0051_ilga_import.sql. It allows one more import type. Keep the wider constraint on application rollback: the prior release never writes or refreshes that type.

### Saved search scope and plan venue rollout

The schema change from 346c32294678 was 0050_search_scope_and_stop_venue.sql. It adds one boolean with a default and two nullable text columns, so the prior release ignores them. Keep the columns on application rollback.

### Phone sign-in rollout

The only permitted schema change from 96368427a55e is 0044_phone.sql. The helper checks the previous migration files and pins the new digest. It takes a private custom pg_dump and checks its table of contents before the transaction. The constraint change briefly locks linked_identities for validation. Activation serializes releases and applies the migration with its ledger entry under the migration advisory lock and a five-second lock timeout. A failure aborts both. No data is rewritten. Keep the wider constraint on application rollback and disable both flags. The prior release ignores unknown providers for sign-in. For disaster recovery stop writes, restore the retained dump into an isolated replacement database and verify the ledger, identities and subsequent writes before switching.

Leave both channels off until the provider and sender have been verified with consenting test numbers. Store values in 1Password. Set PHONE_HMAC_KEY to a stable random secret of at least 32 bytes and PHONE_COUNTRY_CODES to allowed calling codes separated by commas without plus signs. Changing the key requires relinking existing numbers. SMS needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and SMS_VERIFIED=true. WhatsApp needs WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_GRAPH_VERSION, WHATSAPP_AUTH_TEMPLATE, WHATSAPP_LANGUAGE and WHATSAPP_VERIFIED=true with an approved copy-code authentication template. Set provider spending limits before enabling. Confirm a real password account in Privacy to link a number. Either channel authenticates the same linked number. No signup or automatic account merge occurs.

### Facebook and Instagram linked sign-in

Register separate HTTPS callbacks at `/api/v1/auth/identity/meta/callback` and
`/api/v1/auth/identity/instagram/callback` on each configured origin. Supply
`OAUTH_META_CLIENT_ID` and `OAUTH_META_CLIENT_SECRET` for Facebook or
`OAUTH_INSTAGRAM_CLIENT_ID` and `OAUTH_INSTAGRAM_CLIENT_SECRET` for Instagram
professional accounts. Keep the corresponding `_VERIFIED` flag (for example
`OAUTH_META_VERIFIED`) off until provider review and a controlled link,
sign-in and unlink succeed. Only the app-scoped subject hash is stored.
Changing the app ID requires relinking. Keep password access available.

For development OpenIdentity only, confirm port 944 is unused and privileged
and install nginx/openpride-dev-identity.conf in /etc/nginx/conf.d. Test nginx,
reload, and check GET /jwks.json on 127.0.0.1:944. Set OPENIDENTITY_DEV_RELAY=1
in the root-only dev API identity drop-in environment file. Keep IPAddressDeny
and the localhost exception intact. Disable the provider and restart the dev
API before removing the relay. Production always connects directly.
