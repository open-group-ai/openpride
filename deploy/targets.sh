#!/usr/bin/env bash
set -euo pipefail
# Renames affect both the removed and the added path.
files=$(git diff --no-renames --name-only "$1" "${2:-HEAD}")
for target in api web; do
  changed=0
  if grep -Eq "^(apps/$target/|packages/|package\.json$|pnpm-(lock\.yaml|workspace\.yaml)$|tsconfig.*\.json$|\.npmrc$|patches/)" <<<"$files"; then
    changed=1
  fi
  echo "$target=$changed"
done
