# Seeds the Cloud SQL database with the parsed ephemeris data.
# Run 04-start-sql-proxy.ps1 in another terminal FIRST and leave it running.
#
# Assumes data_pipeline/output/*.json already exist (they're checked into
# this repo). If you've changed the source files in Docs/Data, re-run
# `python run_all_parsers.py` from data_pipeline/ first to regenerate them.
. "$PSScriptRoot\config.ps1"

$appPasswordSecure = Read-Host -Prompt "Enter the app DB user '$($env:DB_USER)' password (set in step 02)" -AsSecureString
$appPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($appPasswordSecure))

$env:DATABASE_URL = "postgresql+psycopg://$($env:DB_USER):$appPassword@127.0.0.1:5432/$($env:DB_NAME)"

Push-Location "$PSScriptRoot\..\data_pipeline"
python -m venv .venv 2>$null
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python db_loader.py
Pop-Location

Write-Host "`nDatabase seeded." -ForegroundColor Green
