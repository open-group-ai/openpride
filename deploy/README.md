# Production release

Use a clean checkout of the reviewed develop tip after the develop → main PR has passed required checks. Run `bash deploy/deploy.sh PR_NUMBER CI_RUN_ID PRIOR_SHA256` from the repository root. This merges and activates the release. Use the successful pull_request run for the main PR, not the push run. Record the CI and release digests, merge commit, previous directory, backup and readiness in the release receipt. Python needs tarfile data filters.

For a single target, supply the last verified **release** digest from the engineering receipt. The relay holds that complete archive. Its tree must equal main. The changed target comes from CI and the other must match the active directory byte for byte. Shared inputs require both targets and the prior digest can be omitted. No release is needed for task-only changes.

The helper rejects migration and seed changes. For schema work require a separate reviewed migration plan covering backup, restore, compatibility, concurrency and rollback. Never seed live data. Preserve every release and backup. Before activation require 10 GiB free and under 90% use on both hosts and keep the existing release available. Automatic rollback restores the previous symlink and restarts both units on failed verification. If interrupted after merge, reconcile main, the active revision and the recorded archive before resuming under the host lock. Never rebuild during recovery.

Development needs separately approved isolated infrastructure. The legacy dev/prod helper and host overrides are retired.

Development readiness runs hourly on the self-hosted pool. A failed run alerts on unhealthy or unrecognized development revisions and runtime changes outstanding for over an hour. Reproduce with `bash deploy/check-dev-drift.sh` from a full develop checkout. Compare the failed revision to the release receipt before redeploying.

Once a development host is authorized, verify role/database separation, no production secrets, denied personal paths and a sink-only mail route. On that host pipe the eight existing vault role values and a distinct development-only `reviewer` password as one JSON object into `seed --demo --role-passwords-stdin` using the development configuration. The reviewer address is appreview@openpride.run. Never copy production secrets into development. Verify each login by HTTP status only.
