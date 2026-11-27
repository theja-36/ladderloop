#!/usr/bin/env bash
# Starts a LOCAL review environment for lol: disposable PostgreSQL and Redis in Docker, and the production build of the
# server on 127.0.0.1 only. Synthetic data only. Nothing is deployed, tunnelled or sent anywhere.
# Prerequisite: `pnpm build` has produced apps/server/dist (see docs/owner-review.md).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STATE="${LOL_REVIEW_HOME:-$HOME/.lol-review}"
PORT="${LOL_REVIEW_PORT:-3100}"
PG_PORT=55911
REDIS_PORT=56911
mkdir -p "$STATE/storage"

[ -f "$ROOT/apps/server/dist/index.mjs" ] || { echo "Build missing: run 'pnpm build' first." >&2; exit 1; }

# The database password is generated here and kept in $STATE. A container from before that is asked for its own.
if [ ! -f "$STATE/db-password" ]; then
  (
    umask 077
    existing="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' lol-review-pg 2>/dev/null \
      | sed -n 's/^POSTGRES_PASSWORD=//p' || true)"
    printf '%s\n' "${existing:-$(openssl rand -hex 24)}" >"$STATE/db-password"
  )
fi
PG_PASSWORD="$(cat "$STATE/db-password")"
docker inspect lol-review-pg >/dev/null 2>&1 || POSTGRES_PASSWORD="$PG_PASSWORD" docker run -d --name lol-review-pg \
  -e POSTGRES_PASSWORD -p 127.0.0.1:$PG_PORT:5432 postgres:18 >/dev/null
docker inspect lol-review-redis >/dev/null 2>&1 || docker run -d --name lol-review-redis \
  -p 127.0.0.1:$REDIS_PORT:6379 redis:7-alpine >/dev/null
docker start lol-review-pg lol-review-redis >/dev/null
for _ in $(seq 1 60); do docker exec lol-review-pg pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2

# Secrets are generated here, kept outside the repository, and never printed.
[ -f "$STATE/secrets.env" ] || {
  echo "AUTH_SECRET=$(openssl rand -hex 32)" >"$STATE/secrets.env"
  echo "ENCRYPTION_SECRET=$(openssl rand -hex 32)" >>"$STATE/secrets.env"
  chmod 600 "$STATE/secrets.env"
}

if [ -f "$STATE/server.pid" ] && kill -0 "$(cat "$STATE/server.pid")" 2>/dev/null; then
  echo "Server already running (pid $(cat "$STATE/server.pid"))."
else
  cd "$ROOT"
  set -a; . "$STATE/secrets.env"; set +a
  NODE_ENV=production PORT="$PORT" APP_URL="http://localhost:$PORT" \
    DATABASE_URL="postgresql://postgres:$PG_PASSWORD@127.0.0.1:$PG_PORT/postgres" REDIS_URL="redis://127.0.0.1:$REDIS_PORT" \
    STORAGE_BACKEND=local LOCAL_STORAGE_PATH="$STATE/storage" FLAG_ENABLE_SAMPLE_LISTINGS=true DIGEST_EMAIL_MODE=outbox DIGEST_EMAIL_OUTBOX_DIR="$STATE/outbox" \
    nohup node --import "$ROOT/tooling/review/bind-localhost.mjs" apps/server/dist/index.mjs >"$STATE/server.log" 2>&1 &
  echo $! >"$STATE/server.pid"
fi
for _ in $(seq 1 90); do curl -fs "http://127.0.0.1:$PORT/api/health/live" >/dev/null && break; sleep 1; done
curl -fs "http://127.0.0.1:$PORT/api/health/live" >/dev/null || { echo "Server did not start; see $STATE/server.log" >&2; exit 1; }
echo "lol review environment is up: http://localhost:$PORT  (this machine only)"
echo "Next: node tooling/review/seed.mjs   (creates the synthetic demo account and workspace)"
