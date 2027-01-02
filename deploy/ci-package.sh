#!/usr/bin/env bash
# usage: ci-package.sh RUN ATTEMPT OUTPUT   writes the package that CI sealed in this run attempt and prints its SHA-256.
# The job "keep-affected" keeps the build on its host for two days and publishes host, file and SHA-256 as a notice titled "handoff".
# GitHub artifacts cost storage, which ran out on 2 January 2027.
set -euo pipefail
repo=open-group-ai/openpride run=$1 attempt=$2 out=$3
[[ $run =~ ^[0-9]+$ && $attempt =~ ^[0-9]+$ ]]
job=$(gh api "repos/$repo/actions/runs/$run/attempts/$attempt/jobs?per_page=100" |
  jq -er '[.jobs[]|select(.name=="keep-affected" and .conclusion=="success")]|select(length==1)[0].id')
read -r host file digest < <(gh api "repos/$repo/check-runs/$job/annotations" | jq -er --arg name "openpride-$run-$attempt " '
  [.[]|select(.title=="handoff" and (.message|startswith($name)))]|select(length==1)[0].message|ltrimstr($name)')
[[ $host =~ ^prod-[a-z]-[a-z]$ && $file =~ ^/[A-Za-z0-9/_-]+/\.cache/og-handoff/[A-Za-z0-9._-]+\.tar$ && $digest =~ ^[0-9a-f]{64}$ ]]
dir=$(mktemp -d); trap 'rm -rf -- "$dir"' EXIT
ssh -n -o StrictHostKeyChecking=yes "$host" "sudo -n cat -- $file" > "$dir/build.tar"
echo "$digest  $dir/build.tar" | sha256sum --strict --status -c
test "$(tar -tf "$dir/build.tar" | sort | xargs)" = "openpride.sha256 openpride.tar.gz"
tar -C "$dir" -xf "$dir/build.tar" --no-same-owner
(cd "$dir" && sha256sum --strict --status -c openpride.sha256)
mv "$dir/openpride.tar.gz" "$out"
cut -d' ' -f1 "$dir/openpride.sha256"
