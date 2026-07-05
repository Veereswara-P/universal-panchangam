# Opens a local tunnel to Cloud SQL so the data_pipeline scripts (which run
# on your machine, not in a container) can seed the production database.
#
# Prerequisite (one-time): download cloud-sql-proxy.exe for Windows from
#   https://cloud.google.com/sql/docs/postgres/sql-proxy#windows-64-bit
# and place it in this "deploy" folder (or anywhere on your PATH).
#
# Run this in its OWN terminal window and leave it running. Then, in a
# SECOND terminal, run 05-seed-database.ps1.
. "$PSScriptRoot\config.ps1"

$proxyExe = Join-Path $PSScriptRoot "cloud-sql-proxy.exe"
if (-not (Test-Path $proxyExe)) {
    $cmd = Get-Command cloud-sql-proxy.exe -ErrorAction SilentlyContinue
    if ($cmd) { $proxyExe = $cmd.Source }
    else {
        throw "cloud-sql-proxy.exe not found. Download it from https://cloud.google.com/sql/docs/postgres/sql-proxy#windows-64-bit and place it in $PSScriptRoot"
    }
}

$connectionName = gcloud sql instances describe $env:DB_INSTANCE --format="value(connectionName)"
if (-not $connectionName) { throw "Could not find Cloud SQL instance '$($env:DB_INSTANCE)'. Run 02-create-database.ps1 first." }

Write-Host "Starting Cloud SQL Auth Proxy on 127.0.0.1:5432 for $connectionName ..." -ForegroundColor Cyan
Write-Host "Leave this window open. Run 05-seed-database.ps1 in a different terminal." -ForegroundColor Yellow

& $proxyExe --port 5432 $connectionName
