# Creates the cheapest viable Cloud SQL for PostgreSQL instance for a
# low-traffic (3-4 user) app: shared-core tier, single zone, no HA, small disk,
# automated backups off (turn them back on later if you want them).
#
# NOTE: unlike Cloud Run, Cloud SQL does NOT scale to zero -- this instance is
# billed continuously (roughly $10-15/month) while it exists. If you want to
# pay closer to $0, stop the instance when not in use:
#   gcloud sql instances patch $env:DB_INSTANCE --activation-policy=NEVER
# and start it again with --activation-policy=ALWAYS before demos/usage.
. "$PSScriptRoot\config.ps1"

$rootPasswordSecure = Read-Host -Prompt "Set a password for the Cloud SQL 'postgres' admin user" -AsSecureString
$rootPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($rootPasswordSecure))

gcloud sql instances create $env:DB_INSTANCE `
  --database-version=POSTGRES_15 `
  --tier=db-f1-micro `
  --region=$env:REGION `
  --storage-size=10 `
  --storage-type=SSD `
  --no-backup `
  --root-password=$rootPassword

gcloud sql databases create $env:DB_NAME --instance=$env:DB_INSTANCE

$appPasswordSecure = Read-Host -Prompt "Set a password for the app DB user '$($env:DB_USER)'" -AsSecureString
$appPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($appPasswordSecure))

gcloud sql users create $env:DB_USER --instance=$env:DB_INSTANCE --password=$appPassword

Write-Host "`nDatabase created. Remember the '$($env:DB_USER)' password -- you'll need it in steps 03 and 05." -ForegroundColor Green
