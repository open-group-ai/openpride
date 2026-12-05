#!/bin/sh
# OP-EVO-019 recurring QA: full synthetic journey on development, read-only smoke on production.
# Results: journald (unit openpride-qa) and $STATE_DIRECTORY/last.json. Non-zero exit marks the unit failed.
set -u
D=$(dirname "$0"); OUT=${STATE_DIRECTORY:-/tmp}
dev=0; prod=0
node "$D/journey-dev.mjs" https://dev.openpride.run > "$OUT/dev.log" 2>&1 || dev=1
node "$D/smoke-prod.mjs" https://openpride.run > "$OUT/prod.log" 2>&1 || prod=1
devpass=$(grep -c '^PASS' "$OUT/dev.log"); devfail=$(grep -c '^FAIL' "$OUT/dev.log")
prodpass=$(grep -c '^PASS' "$OUT/prod.log"); prodfail=$(grep -c '^FAIL' "$OUT/prod.log")
printf '{"at":"%s","dev":{"pass":%s,"fail":%s,"exit":%s},"prod":{"pass":%s,"fail":%s,"exit":%s}}\n' "$(date -u +%FT%TZ)" "$devpass" "$devfail" "$dev" "$prodpass" "$prodfail" "$prod" | tee "$OUT/last.json"
grep '^FAIL' "$OUT/dev.log" "$OUT/prod.log"
[ $dev -eq 0 ] && [ $prod -eq 0 ]
