#!/usr/bin/env bash
set -euo pipefail
umask 077
stage=$1 digest=$2 tree=$3 head=$4
test "$(id -un)" = openpride-dev
test "$(stat -c '%u:%a' /etc/openpride/dev-host)" = 0:644
test "$(cat /etc/openpride/dev-host)" = "$(hostname)"
cd /srv/openpride/dev
test "$(pwd -P)" = /srv/openpride/dev
exec 9>.deploy.lock
flock -n 9
for path in /srv/openpride/prod /srv/nsvx /var/mail /var/spool/mail; do
  test ! -r "$path"
done
for unit in openpride-dev-api openpride-dev-worker; do
  test "$(systemctl show "$unit" -p User --value)" = openpride-dev
done
echo "$digest  $stage/app.tgz" | sha256sum -c
rel=$(mktemp -d "$PWD/release.XXXXXXXX")
tar xzf "$stage/app.tgz" --no-same-owner -C "$rel"
test "$(cat "$rel/source-tree")" = "$tree"
db='postgresql:///openpride_dev?host=/var/run/postgresql'
clean=(env -i PGUSER=openpride-dev PATH=/opt/node/24/bin:/usr/bin:/bin DEV_MAIL_SINK=1 PAUSE_SOURCE_IMPORTS=1 OPENPRIDE_ENV=development DATABASE_URL="$db"
  HOST=127.0.0.1 PORT=29911 PUBLIC_URL=https://dev.openpride.run)
test "$("${clean[@]}" psql -XAtq "$db" -c "select current_database(),current_user,rolsuper,rolcreaterole,rolcreatedb,rolreplication,rolbypassrls,pg_has_role('openpride','MEMBER') from pg_roles where rolname=current_user")" = 'openpride_dev|openpride-dev|f|f|f|f|f|f'
printf '%s\n' "${clean[@]:2}" "REVISION=$head" "BUILT_AT=$(date -u +%FT%TZ)" > "$rel/REVISION.env"
# Validate the complete set before migration. Pass passwords through stdin only.
python3 -c 'import json,sys,subprocess
keys=set("member organizer nonprofit creator moderator admin aiMember aiOrganizer reviewer".split())
try:
    data=json.load(sys.stdin)
    if not isinstance(data,dict) or set(data)!=keys: raise ValueError()
except Exception:
    sys.exit("nine development credentials required")
sys.exit(subprocess.run(sys.argv[1:], input=json.dumps(data).encode()).returncode)' \
  "${clean[@]}" node "$rel/apps/api/dist/seed.js" --demo --role-passwords-stdin
previous=$(readlink -f current || true)
switch(){
  ln -s "$1" "$rel/.next"
  mv -T "$rel/.next" current
  sudo -n systemctl restart openpride-dev-api openpride-dev-worker
}
rollback(){
  trap - EXIT
  if [[ $previous == "$PWD"/release.* && -d $previous ]]; then switch "$previous"; fi
}
trap rollback EXIT
switch "$rel"
for _ in {1..30}; do
  if curl -fsS --max-time 3 http://127.0.0.1:29911/readyz |
    jq -e --arg sha "$head" '.ok and .db=="ok" and .env=="development" and .revision==$sha' &&
    systemctl is-active --quiet openpride-dev-worker; then
    trap - EXIT
    exit 0
  fi
  sleep 1
done
exit 1
