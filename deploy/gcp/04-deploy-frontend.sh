#!/usr/bin/env bash
# Builds the Next.js frontend with the backend's Cloud Run URL baked in as
# NEXT_PUBLIC_PANCHANG_API (Next.js inlines NEXT_PUBLIC_* at build time, so the
# backend must already be deployed — run 03-deploy-backend.sh first).
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh
REPO_ROOT="$(cd ../.. && pwd)"

BACKEND_URL="$(cat ./.backend-url 2>/dev/null || gcloud run services describe "$BACKEND_SERVICE" --region="$REGION" --project="$PROJECT_ID" --format='value(status.url)')"
if [ -z "$BACKEND_URL" ]; then
  echo "Could not determine backend URL. Run ./03-deploy-backend.sh first."
  exit 1
fi
echo "==> Using backend URL: $BACKEND_URL"

echo "==> Building frontend image via Cloud Build"
gcloud builds submit "$REPO_ROOT/apps/web-client" \
  --config="$REPO_ROOT/apps/web-client/cloudbuild.yaml" \
  --substitutions="_IMAGE=${FRONTEND_IMAGE},_BACKEND_URL=${BACKEND_URL}" \
  --project "$PROJECT_ID"

echo "==> Deploying frontend to Cloud Run"
gcloud run deploy "$FRONTEND_SERVICE" \
  --image="$FRONTEND_IMAGE" \
  --region="$REGION" \
  --project="$PROJECT_ID" \
  --platform=managed \
  --allow-unauthenticated

FRONTEND_URL="$(gcloud run services describe "$FRONTEND_SERVICE" --region="$REGION" --project="$PROJECT_ID" --format='value(status.url)')"
echo "$FRONTEND_URL" > ./.frontend-url

echo
echo "==> Frontend live at: $FRONTEND_URL"
echo "    Next: ./05-tighten-cors.sh (locks backend CORS down to this origin)"
