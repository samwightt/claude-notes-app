#!/usr/bin/env bash
# Starts the built production image against a running Postgres (DATABASE_URL) and checks that
# migrations apply, the worker stays up and the app answers. Used by the docker-build CI job.
set -euo pipefail

image="${1:-magpie-app}"
: "${DATABASE_URL:?set DATABASE_URL to a reachable Postgres}"

env_args=(
  -e NODE_ENV=production
  -e "DATABASE_URL=${DATABASE_URL}"
  -e S3_ENDPOINT=http://127.0.0.1:9000
  -e S3_ACCESS_KEY=smokeaccesskey
  -e S3_SECRET_KEY=smokesecretkey123
  -e S3_BUCKET=magpie
  -e OCR_URL=http://127.0.0.1:8866
  -e BETTER_AUTH_SECRET=smoke-secret-smoke-secret-smoke-secret
  -e ORIGIN=http://127.0.0.1:3000
  -e PASSKEY_RP_ID=localhost
  -e CLIENT_IP_HEADER=none
  -e UPLOAD_MAX_BYTES=52428800
  -e BODY_SIZE_LIMIT=53477376
)

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    docker logs smoke-worker 2>&1 | tail -30 || true
    docker logs smoke-app 2>&1 | tail -30 || true
  fi
  docker rm -f smoke-worker smoke-app >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

docker run --rm --network host "${env_args[@]}" "$image" node dist/migrate.mjs

docker run -d --name smoke-worker --network host "${env_args[@]}" "$image" node dist/worker.mjs
docker run -d --name smoke-app --network host "${env_args[@]}" "$image"

for _ in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login || true)
  [ "$code" = "200" ] && break
  sleep 1
done
[ "$code" = "200" ] || { echo "app did not answer /login (last status $code)"; exit 1; }

sleep 5
[ "$(docker inspect -f '{{.State.Running}}' smoke-worker)" = "true" ] || { echo "worker exited"; exit 1; }
echo "Image smoke test passed."
