#!/usr/bin/env bash
# Provisions the one-time GCP infrastructure: APIs, Artifact Registry repo,
# Cloud SQL (Postgres) instance + database + user, and Secret Manager secrets
# holding the DB password and the full backend DATABASE_URL.
# Safe to re-run — every step checks for an existing resource first.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

echo "==> Enabling required APIs"
gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  --project "$PROJECT_ID"

echo "==> Creating Artifact Registry repo (idempotent)"
if ! gcloud artifacts repositories describe "$REPO" --location "$REGION" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud artifacts repositories create "$REPO" \
    --repository-format=docker \
    --location "$REGION" \
    --project "$PROJECT_ID"
else
  echo "    repo $REPO already exists, skipping"
fi

echo "==> Creating Cloud SQL Postgres instance (first run takes ~5-10 min)"
if ! gcloud sql instances describe "$DB_INSTANCE" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud sql instances create "$DB_INSTANCE" \
    --database-version=POSTGRES_15 \
    --tier="$DB_TIER" \
    --region="$REGION" \
    --storage-size=10 \
    --storage-auto-increase \
    --project "$PROJECT_ID"
else
  echo "    instance $DB_INSTANCE already exists, skipping"
fi

echo "==> Ensuring DB password secret exists"
if ! gcloud secrets describe "$DB_PASSWORD_SECRET" --project "$PROJECT_ID" >/dev/null 2>&1; then
  DB_PASSWORD="$(openssl rand -base64 24)"
  printf '%s' "$DB_PASSWORD" | gcloud secrets create "$DB_PASSWORD_SECRET" \
    --data-file=- --project "$PROJECT_ID"
else
  echo "    secret $DB_PASSWORD_SECRET already exists, reusing its value"
  DB_PASSWORD="$(gcloud secrets versions access latest --secret="$DB_PASSWORD_SECRET" --project "$PROJECT_ID")"
fi

echo "==> Creating database (idempotent)"
if ! gcloud sql databases describe "$DB_NAME" --instance "$DB_INSTANCE" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud sql databases create "$DB_NAME" --instance "$DB_INSTANCE" --project "$PROJECT_ID"
else
  echo "    database $DB_NAME already exists, skipping"
fi

echo "==> Creating/updating DB user to match the stored password"
if gcloud sql users list --instance "$DB_INSTANCE" --project "$PROJECT_ID" --format='value(name)' | grep -qx "$DB_USER"; then
  gcloud sql users set-password "$DB_USER" \
    --instance "$DB_INSTANCE" --password "$DB_PASSWORD" --project "$PROJECT_ID"
else
  gcloud sql users create "$DB_USER" \
    --instance "$DB_INSTANCE" --password "$DB_PASSWORD" --project "$PROJECT_ID"
fi

# Cloud Run reaches Cloud SQL over a unix socket at /cloudsql/<connection-name>,
# mounted automatically when the service is deployed with --add-cloudsql-instances.
# main.py reads DATABASE_URL as-is and already expects the asyncpg driver.
DATABASE_URL_VALUE="postgresql+asyncpg://${DB_USER}:${DB_PASSWORD}@/${DB_NAME}?host=/cloudsql/${INSTANCE_CONNECTION_NAME}"

echo "==> Storing the full backend DATABASE_URL as its own secret"
if ! gcloud secrets describe "$DATABASE_URL_SECRET" --project "$PROJECT_ID" >/dev/null 2>&1; then
  printf '%s' "$DATABASE_URL_VALUE" | gcloud secrets create "$DATABASE_URL_SECRET" \
    --data-file=- --project "$PROJECT_ID"
else
  printf '%s' "$DATABASE_URL_VALUE" | gcloud secrets versions add "$DATABASE_URL_SECRET" \
    --data-file=- --project "$PROJECT_ID"
fi

echo
echo "==> Infra ready."
echo "    Instance connection name: $INSTANCE_CONNECTION_NAME"
echo "    Next: ./02-seed-database.sh"
