#!/usr/bin/env bash
# Run from the reviewed develop checkout. Merges the release PR and activates it.
set -euo pipefail
umask 077
pr=${1:?release PR number required}
run=${2:?successful release pull_request CI run required}
prior=${3:-}
[[ $pr =~ ^[0-9]+$ && $run =~ ^[0-9]+$ ]]
repo=open-group-ai/openpride
test "$(gh repo view --json nameWithOwner -q .nameWithOwner)" = "$repo"
test -z "$(git status --porcelain)"
git fetch -q origin main develop
base=$(git rev-parse origin/main)
head=$(git rev-parse origin/develop)
test "$(git rev-parse HEAD)" = "$head"
old=$(git rev-parse "$base^{tree}")
tree=$(git rev-parse "$head^{tree}")
before=$(git ls-tree --name-only "$base:apps/api/migrations" | grep -c '\.sql$')
if ! git diff --quiet "$base" "$head" -- apps/api/migrations apps/api/src/seed.ts; then
  # One reviewed transition only. The demo seed is never executed on production.
  test "$base" = 05fb01e8bcdffe3c9d2948cc6c96ba7629ad0db2
  git diff --name-only "$base" "$head" -- apps/api/migrations apps/api/src/seed.ts | diff -u - <(cat <<'FILES'
apps/api/migrations/0037_mcp_oauth.sql
apps/api/migrations/0038_website_import.sql
apps/api/migrations/0039_ticketmaster.sql
apps/api/migrations/0040_plan_hooks.sql
apps/api/migrations/0041_passkeys.sql
apps/api/migrations/0042_outdoor.sql
apps/api/migrations/0043_identities.sql
apps/api/src/seed.ts
FILES
  )
  sha256sum -c <<'DIGESTS'
77dc4216182ef1ac0f3d9e750554c0f1d2b12248d470a889de9c429c0910bf50  apps/api/migrations/0037_mcp_oauth.sql
bfa38bacccfc900f5d12ffdd7943c73f08fe7195d316c710f01a5c9195ed1ea7  apps/api/migrations/0038_website_import.sql
5d43563b4baed152802b220ac1050a2f04174021e0a9d862528c0efecdc66260  apps/api/migrations/0039_ticketmaster.sql
06b47f1260e929afb352a80dc86b6342be63e6c317a967326ac71aa2778a672a  apps/api/migrations/0040_plan_hooks.sql
0aa414afe213b2e1e90cfaf486b3b6f0ca531eec85da438f3d85216380a00e37  apps/api/migrations/0041_passkeys.sql
41645887dff3da64f7a3b986ee864896dc97d1164841133cc76c57e91653d33c  apps/api/migrations/0042_outdoor.sql
0295ea9b6c30e6adc2d9aedb713876bc3200092686506f8d96ac523e876c28d3  apps/api/migrations/0043_identities.sql
7caf0b67d7cfff72ba120d0b7cbf3ec89513f7ebc2e703572fd982bb989a24ca  apps/api/src/seed.ts
DIGESTS
fi
count=$(git ls-tree --name-only "$head:apps/api/migrations" | grep -c '\.sql$')
check_pr() {
  gh pr view "$pr" --json baseRefName,baseRefOid,headRefName,headRefOid,mergeStateStatus,statusCheckRollup |
    jq -e --arg base "$base" --arg head "$head" --arg url "https://github.com/$repo/actions/runs/$run/job/" '
    .baseRefName=="main" and .headRefName=="develop" and .baseRefOid==$base and .headRefOid==$head
    and .mergeStateStatus=="CLEAN"
    and any(.statusCheckRollup[]; .name=="affected" and .workflowName=="ci" and .conclusion=="SUCCESS" and (.detailsUrl|startswith($url)))
    and any(.statusCheckRollup[]; .workflowName=="CodeQL" and .conclusion=="SUCCESS")
    and all(.statusCheckRollup[]; .conclusion=="SUCCESS" or .conclusion=="NEUTRAL")'
}
check_pr
test "$(getent ahostsv4 openpride.run | awk 'NR==1{print $1}')" = 51.79.96.92
curl -fsS --max-time 15 https://openpride.run/readyz |
  jq -e --arg prev "${base:0:12}" --argjson count "$before" '.ok and .revision==$prev and (.migrations|length)==$count'
remote() { ssh -o StrictHostKeyChecking=yes "$@"; }
# Each release writes a few MiB. Require 10 GiB free and keep shared hosts below 90%.
for host in release-eu-01 prod-n-r; do
  remote "$host" "test \$(hostname) = $host && df -k --output=avail,pcent /srv | tail -1 | tr -d % | awk '{exit !(\$1 >= 10485760 && \$2 < 90)}'"
done
dir=$(mktemp -d)
echo "Retaining release evidence in $dir"
attempt=$(gh api "repos/$repo/actions/runs/$run" | jq -er --arg sha "$head" '
  select(.event=="pull_request" and .head_sha==$sha and .conclusion=="success" and .path==".github/workflows/ci.yml") | .run_attempt')
read -r id ziphash < <(gh api "repos/$repo/actions/runs/$run/artifacts" |
  jq -er --arg name "openpride-$run-$attempt" '.artifacts[]|select(.name==$name and .expired==false)|[.id,.digest]|@tsv')
gh api "repos/$repo/actions/artifacts/$id/zip" > "$dir/ci.zip"
echo "${ziphash#sha256:}  $dir/ci.zip" | sha256sum -c
unzip -p "$dir/ci.zip" openpride.tar.gz > "$dir/ci.tar.gz"
ci=$(unzip -p "$dir/ci.zip" openpride.sha256 | cut -d' ' -f1)
[[ $ci =~ ^[0-9a-f]{64}$ ]]
gh run view "$run" --attempt "$attempt" --log > "$dir/job"
grep -F "$ci  openpride.tar.gz" "$dir/job"
args=()
reuse=none
flags=$(bash deploy/targets.sh "$base" "$head")
if grep -q '=0$' <<<"$flags"; then
  [[ $prior =~ ^[0-9a-f]{64}$ ]]
  reuse=$(sed -n 's/=0$//p' <<<"$flags")
  remote release-eu-01 "sudo -n cat /srv/artifacts/openpride/$prior.tar.gz" > "$dir/base.tar.gz"
  args=(--previous "$dir/base.tar.gz" --previous-digest "$prior")
fi
file=$dir/release.tar.gz
python3 deploy/assemble.py "$base" "$head" "$dir/ci.tar.gz" "$ci" "$file" "${args[@]}"
digest=$(sha256sum "$file" | cut -d' ' -f1)
echo "base=$base head=$head tree=$tree ci=$ci reuse=$reuse prior=$prior release=$digest"
remote release-eu-01 "set -e; d=/srv/artifacts/openpride/$digest.tar.gz; if ! sudo -n test -e \$d; then sudo -n install -m 440 /dev/stdin \$d; fi; echo '$digest  '\$d | sudo -n sha256sum -c" < "$file"
remote release-eu-01 "sudo -n cat /srv/artifacts/openpride/$digest.tar.gz" |
  remote prod-n-r "umask 077; set -Ce; cat >/tmp/openpride-$digest.tar.gz; echo '$digest  /tmp/openpride-$digest.tar.gz' | sha256sum -c"
check_pr
gh pr merge "$pr" --merge --match-head-commit "$head"
git fetch origin main
test "$(git rev-parse 'origin/main^{tree}')" = "$tree"
test "$(git rev-parse 'origin/main^1')" = "$base"
sha=$(git rev-parse --short=12 origin/main)
remote prod-n-r bash -s -- "$digest" "$tree" "$sha" "$count" "$old" "${base:0:12}" "$reuse" "$before" < deploy/activate.sh
