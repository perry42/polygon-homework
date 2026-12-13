#!/usr/bin/env bash
# Builds and starts MongoDB, the API and the client in Docker, then opens the app in the default browser.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose --profile app up --build -d

for _ in $(seq 1 90); do
  if curl -fs http://localhost:5080/api/map >/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
[ "${ready:-0}" = 1 ] || { echo "The API did not become ready in time. Check: docker compose logs api" >&2; exit 1; }

url=http://localhost:8080
if command -v open >/dev/null; then open "$url"; elif command -v xdg-open >/dev/null; then xdg-open "$url"; fi
echo "Map App is running at $url (stop it with: docker compose --profile app stop api web)"
