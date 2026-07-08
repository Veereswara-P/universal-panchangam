#!/usr/bin/env bash
# Re-points the backend's CORS_ALLOWED_ORIGINS from "*" to the real frontend URL,
# now that it exists. Run after 04-deploy-frontend.sh.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

FRONTEND_URL="$(cat ./.frontend-url 2>/dev/null || gcloud run services describe "$FRONTEND_SERVICE" --region="$REGION" --project="$PROJECT_ID" --format='value(status.url)')"
if [ -z "$FRONTEND_URL" ]; then
  echo "Could not determine frontend URL. Run ./04-deploy-frontend.sh first."
  exit 1
fi

echo "==> Restricting backend CORS to: $FRONTEND_URL"
gcloud run services update "$BACKEND_SERVICE" \
  --region="$REGION" \
  --project="$PROJECT_ID" \
  --update-env-vars="CORS_ALLOWED_ORIGINS=${FRONTEND_URL}"

echo "==> Done. Add any extra origins (custom domain, staging) as a comma-separated list."
