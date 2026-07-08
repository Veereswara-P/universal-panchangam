#!/usr/bin/env bash
# Shared config for the deploy/gcp/*.sh scripts. Source it, don't run it directly.
# Override any value by exporting it before running the numbered scripts, e.g.:
#   export PROJECT_ID=my-panchang-app REGION=asia-south1
#   ./01-setup-infra.sh
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your GCP project id first, e.g. export PROJECT_ID=my-panchang-app}"
export PROJECT_ID

export REGION="${REGION:-asia-south1}"                     # Mumbai — closest to IST users
export REPO="${REPO:-panchang-repo}"                        # Artifact Registry repo
export DB_INSTANCE="${DB_INSTANCE:-panchang-db}"
export DB_NAME="${DB_NAME:-astro_db}"
export DB_USER="${DB_USER:-panchang_app}"
export DB_TIER="${DB_TIER:-db-f1-micro}"                     # cheapest tier; bump for real traffic
export BACKEND_SERVICE="${BACKEND_SERVICE:-panchang-service}"
export FRONTEND_SERVICE="${FRONTEND_SERVICE:-panchang-web}"
export DB_PASSWORD_SECRET="${DB_PASSWORD_SECRET:-panchang-db-password}"
export DATABASE_URL_SECRET="${DATABASE_URL_SECRET:-panchang-database-url}"

export AR_HOST="${REGION}-docker.pkg.dev"
export BACKEND_IMAGE="${AR_HOST}/${PROJECT_ID}/${REPO}/${BACKEND_SERVICE}:latest"
export FRONTEND_IMAGE="${AR_HOST}/${PROJECT_ID}/${REPO}/${FRONTEND_SERVICE}:latest"
export INSTANCE_CONNECTION_NAME="${PROJECT_ID}:${REGION}:${DB_INSTANCE}"
