#!/usr/bin/env bash
# OpenPride release deploy: build locally, ship immutable release, migrate, flip symlink, health-check, auto-rollback.
# Usage: deploy/deploy.sh dev|prod   (prod must be run from a clean checkout of main)
set -euo pipefail
ENV=${1:?usage: deploy.sh dev|prod}
HOST=${DEPLOY_HOST:-ogp}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
case $ENV in
  prod) USER_APP=openpride; PORT=29901; URL=https://openpride.run; BRANCH=main ;;
  dev)  USER_APP=openpride-dev; PORT=29911; URL=https://dev.openpride.run; BRANCH=develop ;;
  *) echo "unknown env $ENV"; exit 2 ;;
esac
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }
[ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || { echo "must deploy $ENV from $BRANCH"; exit 1; }
# The release must be exactly the pushed branch tip (no stale local checkout).
git fetch -q origin "$BRANCH"
[ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$BRANCH")" ] || { echo "HEAD is not origin/$BRANCH; pull or push first"; exit 1; }
SHA=$(git rev-parse --short=12 HEAD)
REL=$(date -u +%Y%m%d%H%M%S)-$SHA
BUILT_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)

pnpm install --frozen-lockfile >/dev/null
# Never ship leftovers from a previous build (e.g. migrations from another branch).
rm -rf apps/api/dist apps/web/dist
pnpm build
STAGE=$(mktemp -d)
mkdir -p "$STAGE/apps/api" "$STAGE/apps/web"
cp -r apps/api/dist "$STAGE/apps/api/dist"
cp -r apps/web/dist "$STAGE/apps/web/dist"
printf 'REVISION=%s\nBUILT_AT=%s\n' "$SHA" "$BUILT_AT" > "$STAGE/REVISION.env"
D=/srv/openpride/$ENV
rsync -a --chmod=Dg+rx,Fg+r "$STAGE/" "$HOST:$D/releases/$REL/"
rm -rf "$STAGE"

ssh "$HOST" bash -s -- "$ENV" "$REL" "$USER_APP" "$PORT" "$SHA" <<'REMOTE'
set -euo pipefail
ENV=$1 REL=$2 U=$3 PORT=$4 SHA=$5
D=/srv/openpride/$ENV
PREV=$(readlink -f "$D/current" 2>/dev/null || true)
# Release files are owned by the deploy user; give the app user group read access.
sudo chgrp -R "$U" "$D/releases/$REL" && sudo chmod -R g+rX,o-rwx "$D/releases/$REL"
run() { sudo -u "$U" bash -c "set -a; . /etc/openpride/$ENV.env; set +a; cd $D/releases/$REL && $*"; }
run /opt/node/24/bin/node apps/api/dist/migrate.js
run /opt/node/24/bin/node apps/api/dist/seed.js
ln -sfn "$D/releases/$REL" "$D/current.new" && mv -T "$D/current.new" "$D/current"
sudo systemctl restart openpride-$ENV-api openpride-$ENV-worker
sudo systemctl enable -q openpride-$ENV-api openpride-$ENV-worker
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/readyz" | grep -q "\"revision\":\"$SHA\""; then echo "healthy $SHA"; break; fi
  sleep 1
  if [ "$i" = 30 ]; then
    echo "health check failed — rolling back"
    if [ -n "$PREV" ]; then ln -sfn "$PREV" "$D/current.new" && mv -T "$D/current.new" "$D/current"; sudo systemctl restart openpride-$ENV-api openpride-$ENV-worker; fi
    exit 1
  fi
done
ls -1dt "$D"/releases/* | tail -n +6 | xargs -r rm -rf
REMOTE
echo "verifying public $URL"
curl -fsS "$URL/readyz"; echo
