#!/usr/bin/env bash
# Run from a full develop checkout. Ignore documentation-only revisions.
set -euo pipefail
rev=$(curl -fsS --max-time 15 https://dev.openpride.run/readyz |
  jq -er 'select(.ok and .env=="development") | .revision | select(test("^[0-9a-f]{12,40}$"))') || {
  echo "::error::No usable development readiness reply on $(hostname). Drift was not checked."
  exit 1
}
git rev-parse --verify "$rev^{commit}" >/dev/null
cutoff=$(git rev-list -1 --first-parent --before='1 hour ago' HEAD)
test -n "$cutoff"
paths=(apps packages pnpm-lock.yaml package.json)
if git merge-base --is-ancestor "$cutoff" "$rev" ||
   git diff --quiet "$rev" HEAD -- "${paths[@]}" ||
   git diff --quiet "$rev" "$cutoff" -- "${paths[@]}"; then
  echo "Development $rev is within the release window"
else
  echo "::error::Development $rev lacks runtime changes present at $cutoff over one hour ago"
  exit 1
fi
