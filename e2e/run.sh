#!/usr/bin/env bash
# Start a temporary server with demo data, then run the browser test. Needs: npm i -g playwright
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
export DATABASE_URL="sqlite:///$tmp/e2e.db"
cd "$here/../backend"
python -m app.seed
python -m uvicorn --factory app.main:create_app --port 8123 --log-level warning &
server=$!
trap 'kill $server; rm -rf "$tmp"' EXIT
for _ in $(seq 50); do curl -sf http://127.0.0.1:8123/api/health >/dev/null && break; sleep 0.2; done
node "$here/shop.cjs"
