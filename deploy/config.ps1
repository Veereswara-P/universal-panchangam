# Edit these values for your GCP project, then dot-source this file from the
# other scripts in this folder: . "$PSScriptRoot\config.ps1"
#
# Nothing secret lives in this file — DB passwords are prompted for at
# creation/deploy time, never written to disk.

$env:PROJECT_ID       = "your-gcp-project-id"
$env:REGION           = "us-central1"          # cheapest / most feature-complete region

$env:AR_REPO          = "panchang-images"
$env:BACKEND_SERVICE  = "panchang-service"
$env:FRONTEND_SERVICE = "panchang-web"

$env:DB_INSTANCE      = "panchang-db"
$env:DB_NAME          = "astro_db"
$env:DB_USER          = "panchang_app"
