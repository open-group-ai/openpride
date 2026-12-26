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
git fetch -q origin +refs/heads/main:refs/remotes/origin/main +refs/heads/develop:refs/remotes/origin/develop
base=$(git rev-parse origin/main)
head=$(git rev-parse origin/develop)
test "$(git rev-parse HEAD)" = "$head"
old=$(git rev-parse "$base^{tree}")
tree=$(git rev-parse "$head^{tree}")
before=$(git ls-tree --name-only "$base:apps/api/migrations" | grep -c '\.sql$')
if ! git diff --quiet "$base" "$head" -- apps/api/migrations apps/api/src/seed.ts; then
  test "$base" = 346c322946787b69752b3d3989e15908ba49c42e
  test "$(git diff --name-only "$base" "$head" -- apps/api/migrations apps/api/src/seed.ts)" = $'apps/api/migrations/0050_search_scope_and_stop_venue.sql'
  sha256sum -c <<'DIGESTS'
9feb533821b0984ea029ba270d9bc61017fe31827a14e7516b5a9f3b638c9c92  apps/api/migrations/0050_search_scope_and_stop_venue.sql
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
# A clone that tracks only develop would leave origin/main stale and stop here after the merge.
git fetch -q origin +refs/heads/main:refs/remotes/origin/main
test "$(git rev-parse 'origin/main^{tree}')" = "$tree"
test "$(git rev-parse 'origin/main^1')" = "$base"
sha=$(git rev-parse --short=12 origin/main)
remote prod-n-r bash -s -- "$digest" "$tree" "$sha" "$count" "$old" "${base:0:12}" "$reuse" "$before" < deploy/activate.sh
