# Builds the web-client image (baking in the backend URL as NEXT_PUBLIC_PANCHANG_API)
# and deploys it to Cloud Run. Run 03-deploy-backend.ps1 first.
. "$PSScriptRoot\config.ps1"

$backendUrl = gcloud run services describe $env:BACKEND_SERVICE --region=$env:REGION --format="value(status.url)"
if (-not $backendUrl) { throw "Backend service '$($env:BACKEND_SERVICE)' not found. Run 03-deploy-backend.ps1 first." }

$imageUri = "$($env:REGION)-docker.pkg.dev/$($env:PROJECT_ID)/$($env:AR_REPO)/$($env:FRONTEND_SERVICE):latest"

Push-Location "$PSScriptRoot\..\apps\web-client"
gcloud builds submit --config=cloudbuild.yaml --substitutions="_IMAGE=$imageUri,_BACKEND_URL=$backendUrl" .
Pop-Location

gcloud run deploy $env:FRONTEND_SERVICE `
  --image=$imageUri `
  --region=$env:REGION `
  --platform=managed `
  --allow-unauthenticated `
  --min-instances=0 `
  --max-instances=2 `
  --memory=256Mi

$frontendUrl = gcloud run services describe $env:FRONTEND_SERVICE --region=$env:REGION --format="value(status.url)"

# CORS on the backend should allow the deployed frontend origin (defaults to "*" if unset,
# which is fine for a 3-4 user hobby deployment, but you can tighten it):
#   gcloud run services update $env:BACKEND_SERVICE --region=$env:REGION `
#     --set-env-vars="CORS_ALLOWED_ORIGINS=$frontendUrl"

Write-Host "`nFrontend deployed at: $frontendUrl" -ForegroundColor Green
