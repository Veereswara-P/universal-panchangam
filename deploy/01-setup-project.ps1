# One-time setup: point gcloud at the project, enable the APIs we need,
# create the Artifact Registry repo that will hold our container images.
. "$PSScriptRoot\config.ps1"

gcloud config set project $env:PROJECT_ID

gcloud services enable `
  run.googleapis.com `
  sqladmin.googleapis.com `
  artifactregistry.googleapis.com `
  cloudbuild.googleapis.com

gcloud artifacts repositories create $env:AR_REPO `
  --repository-format=docker `
  --location=$env:REGION `
  --description="Panchang app images"

Write-Host "`nProject setup complete." -ForegroundColor Green
