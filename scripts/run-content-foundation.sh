#!/usr/bin/env bash
# Local candidate runner: consumes a prepared database; never imports or publishes content.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?Set DATABASE_URL to the prepared candidate database}"
api_port="${FOUNDATION_API_PORT:-3411}"
web_port="${FOUNDATION_WEB_PORT:-3410}"
for port in "$api_port" "$web_port"; do
  [[ "$port" =~ ^[0-9]+$ ]] && (( port > 1024 && port < 65536 )) || { echo 'Invalid local port' >&2; exit 1; }
done
[[ "$api_port" != "$web_port" ]] || { echo 'Use distinct ports' >&2; exit 1; }
[[ -f apps/api/dist/main.js && -f apps/web/.next/BUILD_ID ]] || { echo 'Run pnpm build first' >&2; exit 1; }
api_pid= web_pid=
cleanup() {
  [[ -z "$web_pid" ]] || kill "$web_pid" 2>/dev/null || true
  [[ -z "$api_pid" ]] || kill "$api_pid" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
HOST=127.0.0.1 PORT="$api_port" node apps/api/dist/main.js &
api_pid=$!
ready=false
for _ in {1..30}; do
  if curl --fail --silent "http://127.0.0.1:$api_port/api/ready" >/dev/null; then ready=true; break; fi
  kill -0 "$api_pid" 2>/dev/null || exit 1
  sleep 1
done
[[ "$ready" == true ]] || { echo 'Candidate API readiness failed' >&2; exit 1; }
API_BASE_URL="http://127.0.0.1:$api_port" SITE_URL="http://127.0.0.1:$web_port" node apps/web/node_modules/next/dist/bin/next start apps/web --hostname 127.0.0.1 --port "$web_port" &
web_pid=$!
printf 'Candidate: http://127.0.0.1:%s/uk and /en\n' "$web_port"
while kill -0 "$api_pid" 2>/dev/null && kill -0 "$web_pid" 2>/dev/null; do sleep 1; done
echo "Candidate process stopped" >&2
exit 1
