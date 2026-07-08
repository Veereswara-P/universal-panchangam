#!/usr/bin/env bash
# Parses docs/Data/* into JSON (data_pipeline/run_all_parsers.py) and loads it into
# the Cloud SQL instance created by 01-setup-infra.sh, via the Cloud SQL Auth Proxy.
# Re-running is safe but not additive: db_loader.py appends rows, so this script
# drops/recreates the schema tables it owns via init_db() (CREATE TABLE IF NOT EXISTS)
# — if you need a clean reload, drop the tables yourself first.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

PROXY_BIN="$(command -v cloud-sql-proxy || command -v cloud_sql_proxy || true)"
if [ -z "$PROXY_BIN" ]; then
  echo "cloud-sql-proxy not found on PATH."
  echo "Install it: https://cloud.google.com/sql/docs/postgres/sql-proxy#install"
  exit 1
fi

DB_PASSWORD="$(gcloud secrets versions access latest --secret="$DB_PASSWORD_SECRET" --project "$PROJECT_ID")"

echo "==> Starting Cloud SQL Auth Proxy on 127.0.0.1:5433"
"$PROXY_BIN" --port 5433 "$INSTANCE_CONNECTION_NAME" &
PROXY_PID=$!
trap 'kill "$PROXY_PID" 2>/dev/null || true' EXIT
sleep 5

export DATABASE_URL="postgresql+psycopg://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5433/${DB_NAME}"

REPO_ROOT="$(cd ../.. && pwd)"

echo "==> Installing data_pipeline requirements"
pip install -q -r "$REPO_ROOT/data_pipeline/requirements.txt"

echo "==> Parsing docs/Data source files -> data_pipeline/output/*.json"
(cd "$REPO_ROOT/data_pipeline" && python run_all_parsers.py)

echo "==> Loading parsed JSON into Cloud SQL ($DB_NAME on $INSTANCE_CONNECTION_NAME)"
(cd "$REPO_ROOT/data_pipeline" && python db_loader.py)

echo "==> Seed complete. Next: ./03-deploy-backend.sh"
