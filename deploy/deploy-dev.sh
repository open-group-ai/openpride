#!/usr/bin/env bash
# From a clean develop checkout. Stdin is reserved for the nine dev passwords.
set -euo pipefail
umask 077
run=${1:?successful develop dispatch run required}
[[ "$run" =~ ^[0-9]+$ ]]
repo=open-group-ai/openpride
test "$(gh repo view --json nameWithOwner -q .nameWithOwner)" = "$repo"
test -z "$(git status --porcelain)"
git fetch -q origin develop
head=$(git rev-parse origin/develop)
test "$(git rev-parse HEAD)" = "$head"
tree=$(git rev-parse "$head^{tree}")
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
attempt=$(gh api "repos/$repo/actions/runs/$run" | jq -er --arg sha "$head" '
  select(.event=="workflow_dispatch" and .head_branch=="develop" and .head_sha==$sha and .conclusion=="success" and .path==".github/workflows/ci.yml") | .run_attempt')
read -r id ziphash < <(gh api "repos/$repo/actions/runs/$run/artifacts" |
  jq -er --arg name "openpride-$run-$attempt" '.artifacts[]|select(.name==$name and .expired==false)|[.id,.digest]|@tsv')
gh api "repos/$repo/actions/artifacts/$id/zip" > "$dir/ci.zip"
echo "${ziphash#sha256:}  $dir/ci.zip" | sha256sum -c
unzip -p "$dir/ci.zip" openpride.tar.gz > "$dir/ci.tar.gz"
ci=$(unzip -p "$dir/ci.zip" openpride.sha256 | cut -d' ' -f1)
[[ $ci =~ ^[0-9a-f]{64}$ ]]
gh run view "$run" --attempt "$attempt" --log > "$dir/job"
grep -F "$ci  openpride.tar.gz" "$dir/job"
python3 -B - "$dir/ci.tar.gz" "$ci" "$tree" "$dir/check" <<'PY'
import sys
from pathlib import Path
sys.path.insert(0, 'deploy')
from assemble import unpack, TARGETS
unpack(Path(sys.argv[1]),sys.argv[2],sys.argv[3],TARGETS,Path(sys.argv[4]))
PY
diff -qr apps/api/migrations "$dir/check/apps/api/dist/migrations"
test -s "$dir/check/apps/api/dist/seed.js"
remote(){
  ssh -o BatchMode=yes -o StrictHostKeyChecking=yes prod-n-r \
    "sudo -n -u openpride-dev -- bash -c $(printf %q "$1")"
}
stage=$(remote 'umask 077; mktemp -d /tmp/opdev.XXXXXXXXXX' </dev/null)
[[ $stage =~ ^/tmp/opdev\.[a-zA-Z0-9]{10}$ ]]
trap 'rm -rf "$dir"; remote "rm -rf $stage" </dev/null' EXIT
remote "cat >$stage/app.tgz" < "$dir/ci.tar.gz"
remote "cat >$stage/run" < deploy/activate-dev.sh
test "$(git ls-remote origin refs/heads/develop | cut -f1)" = "$head"
remote "bash $stage/run $stage $ci $tree $head"
curl -fsS --max-time 15 https://dev.openpride.run/readyz |
  jq -e --arg sha "$head" '.ok and .db=="ok" and .env=="development" and .revision==$sha'
# The hourly drift check runs on isolated runners that cannot reach this host, so it reads this record.
id=$(gh api "repos/$repo/deployments" -f ref="$head" -f environment=development -F auto_merge=false -F 'required_contexts[]' -q .id)
gh api "repos/$repo/deployments/$id/statuses" -f state=success -f environment_url=https://dev.openpride.run --silent
