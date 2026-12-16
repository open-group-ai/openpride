#!/usr/bin/env bash
set -euo pipefail
umask 077
digest=$1 tree=$2 sha=$3 count=$4 old=$5 reuse=$7 before=$8
test "$(hostname)" = prod-n-r
test "$(whoami)" = ubuntu
cd /srv/openpride/prod
exec 9>.release.lock
flock -n 9
prev=$(readlink -f current)
test "$(cat current/source-tree)" = "$old"
test "${prev##*-}" = "$6"
for unit in openpride-prod-api openpride-prod-worker; do systemctl is-active "$unit"; done
sql(){ sudo -u postgres psql -X -v ON_ERROR_STOP=1 -Atq openpride_prod -c "$1"; }
test "$(sql 'select count(*) from schema_migrations')" = "$before"
test "$(sql "select to_regclass('public.occurrence_inbox') is not null")" = t
file="/tmp/openpride-$digest.tar.gz"
echo "$digest  $file"|sha256sum -c
stamp=$(date -u +%Y%m%d%H%M%S)
rel="$PWD/releases/$stamp-$sha"
mkdir "$rel"
tar xzf "$file" --no-same-owner -C "$rel"
test "$(cat "$rel/source-tree")" = "$tree"
for f in apps/api/dist/{main,worker,migrate}.js apps/web/dist/index.html; do test -s "$rel/$f"; done
if [[ "$reuse" != none ]]; then
  [[ "$reuse" == api || "$reuse" == web ]]
  diff -qr "$prev/apps/$reuse/dist" "$rel/apps/$reuse/dist"
fi
previous="$prev/apps/api/dist/migrations"
next="$rel/apps/api/dist/migrations"
for f in "$previous"/*.sql; do cmp "$f" "$next/${f##*/}"; done
manifest(){ find "$1" -name '*.sql' -printf '%f\n' | LC_ALL=C sort; }
check_schema(){ sql 'select name from schema_migrations' | LC_ALL=C sort | diff - <(manifest "$1"); }
check_schema "$previous"
test "$(manifest "$next" | wc -l)" = "$count"
if [[ $before != "$count" ]]; then
  test "$before:$count" = 36:43
  (cd "$next"; sha256sum -c <<'DIGESTS'
77dc4216182ef1ac0f3d9e750554c0f1d2b12248d470a889de9c429c0910bf50  0037_mcp_oauth.sql
bfa38bacccfc900f5d12ffdd7943c73f08fe7195d316c710f01a5c9195ed1ea7  0038_website_import.sql
5d43563b4baed152802b220ac1050a2f04174021e0a9d862528c0efecdc66260  0039_ticketmaster.sql
06b47f1260e929afb352a80dc86b6342be63e6c317a967326ac71aa2778a672a  0040_plan_hooks.sql
0aa414afe213b2e1e90cfaf486b3b6f0ca531eec85da438f3d85216380a00e37  0041_passkeys.sql
41645887dff3da64f7a3b986ee864896dc97d1164841133cc76c57e91653d33c  0042_outdoor.sql
0295ea9b6c30e6adc2d9aedb713876bc3200092686506f8d96ac523e876c28d3  0043_identities.sql
DIGESTS
  )
fi
printf 'REVISION=%s\nBUILT_AT=%s\n' "$sha" "$(date -u +%FT%TZ)" > "$rel/REVISION.env"
sudo chgrp -R openpride "$rel"
chmod -R g+rX,o-rwx "$rel"
dump=/var/backups/openpride/prod-pre-release-$stamp.dump
sudo -u openpride pg_dump -Fc openpride_prod | sudo sh -c 'umask 077; set -C; cat >"$1"' sh "$dump"
test "$(sudo stat -c %a "$dump")" = 600
sudo pg_restore -l "$dump" |grep 'TABLE DATA public schema_migrations'
echo "$dump $prev $rel"
test "$(sql 'select count(*) from schema_migrations')" = "$before"
if [[ $before != "$count" ]]; then
  # All compatible additions and their ledger entries commit together.
  {
    echo "SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='45s'; SELECT pg_advisory_xact_lock(727001);"
    for f in 0037_mcp_oauth.sql 0038_website_import.sql 0039_ticketmaster.sql 0040_plan_hooks.sql 0041_passkeys.sql 0042_outdoor.sql 0043_identities.sql; do
      cat "$next/$f"
      echo
      echo "INSERT INTO schema_migrations(name) VALUES ('$f');"
    done
  } | sudo -u openpride psql -X -1 -v ON_ERROR_STOP=1 -f - openpride_prod
fi
check_schema "$next"
switch(){ ln -s "$1" ".openpride-$stamp"; mv -T ".openpride-$stamp" current; sudo systemctl restart openpride-prod-api openpride-prod-worker; }
rollback(){ trap - EXIT; echo "restoring $prev"; switch "$prev"; }
trap rollback EXIT
switch "$rel"
ready=0
for _ in {1..30}; do
  if curl -fsS --max-time 3 http://127.0.0.1:29901/readyz | jq -e --arg sha "$sha" --argjson count "$count" '.ok and .revision==$sha and (.migrations|length)==$count'; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
curl -fsS --max-time 10 https://openpride.run/readyz|jq -e --arg sha "$sha" --argjson count "$count" '.ok and .revision==$sha and (.migrations|length)==$count'
for unit in openpride-prod-api openpride-prod-worker; do systemctl is-active "$unit"; done
(cd "$rel"; tar -tzf "$file" | grep -v "/$" | while read -r f; do test -f "$f"; cat "$f"; done | sha256sum) | diff - <(tar -xOzf "$file" | sha256sum)
trap - EXIT
rm "$file"
