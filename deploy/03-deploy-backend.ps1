# Builds the panchang-service image with Cloud Build (no local Docker needed)
# and deploys it to Cloud Run, wired up to the Cloud SQL instance via a unix socket.
. "$PSScriptRoot\config.ps1"

$connectionName = gcloud sql instances describe $env:DB_INSTANCE --format="value(connectionName)"
if (-not $connectionName) { throw "Could not find Cloud SQL instance '$($env:DB_INSTANCE)'. Run 02-create-database.ps1 first." }

$appPasswordSecure = Read-Host -Prompt "Enter the app DB user '$($env:DB_USER)' password (set in step 02)" -AsSecureString
$appPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($appPasswordSecure))

$imageUri = "$($env:REGION)-docker.pkg.dev/$($env:PROJECT_ID)/$($env:AR_REPO)/$($env:BACKEND_SERVICE):latest"

# Build context MUST be the project root (backend image also bundles Docs/Data).
Push-Location "$PSScriptRoot\.."
gcloud builds submit --config=services/panchang-service/cloudbuild.yaml --substitutions="_IMAGE=$imageUri" .
Pop-Location

$databaseUrl = "postgresql+psycopg_async://$($env:DB_USER):$appPassword@/$($env:DB_NAME)?host=/cloudsql/$connectionName"

gcloud run deploy $env:BACKEND_SERVICE `
  --image=$imageUri `
  --region=$env:REGION `
  --platform=managed `
  --allow-unauthenticated `
  --add-cloudsql-instances=$connectionName `
  --set-env-vars="DATABASE_URL=$databaseUrl" `
  --min-instances=0 `
  --max-instances=2 `
  --memory=512Mi

$backendUrl = gcloud run services describe $env:BACKEND_SERVICE --region=$env:REGION --format="value(status.url)"
Write-Host "`nBackend deployed at: $backendUrl" -ForegroundColor Green
Write-Host "Save this URL -- you'll need it for 06-deploy-frontend.ps1 (NEXT_PUBLIC_PANCHANG_API)." -ForegroundColor Yellow
