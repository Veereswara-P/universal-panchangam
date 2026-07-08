#!/usr/bin/env bash
# Builds the FastAPI backend image (build context = repo root, per its Dockerfile
# comment) and deploys it to Cloud Run, wired to the Cloud SQL instance.
# CORS starts permissive ("*") because the frontend URL doesn't exist yet —
# run 05-tighten-cors.sh after 04-deploy-frontend.sh to lock it down.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh
REPO_ROOT="$(cd ../.. && pwd)"

echo "==> Building backend image via Cloud Build"
gcloud builds submit "$REPO_ROOT" \
  --config="$REPO_ROOT/services/panchang-service/cloudbuild.yaml" \
  --substitutions="_IMAGE=${BACKEND_IMAGE}" \
  --project "$PROJECT_ID"

echo "==> Deploying backend to Cloud Run"
gcloud run deploy "$BACKEND_SERVICE" \
  --image="$BACKEND_IMAGE" \
  --region="$REGION" \
  --project="$PROJECT_ID" \
  --platform=managed \
  --allow-unauthenticated \
  --add-cloudsql-instances="$INSTANCE_CONNECTION_NAME" \
  --set-secrets="DATABASE_URL=${DATABASE_URL_SECRET}:latest" \
  --set-env-vars="CORS_ALLOWED_ORIGINS=*,PANCHANG_LOCATION_NAME=Rajahmundry,PANCHANG_LAT_DEG=17.00,PANCHANG_LON_DEG=81.78"

BACKEND_URL="$(gcloud run services describe "$BACKEND_SERVICE" --region="$REGION" --project="$PROJECT_ID" --format='value(status.url)')"
echo "$BACKEND_URL" > ./.backend-url

echo
echo "==> Backend live at: $BACKEND_URL"
echo "    Sanity check:     curl ${BACKEND_URL}/health"
echo "    Next: ./04-deploy-frontend.sh"
