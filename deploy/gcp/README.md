# Deploying to GCP

Three pieces, each mapped to a managed GCP service:

| Component | Source | GCP service |
|---|---|---|
| Frontend | `apps/web-client` (Next.js) | Cloud Run |
| Backend | `services/panchang-service` (FastAPI) | Cloud Run |
| Database | `data_pipeline` seeds it from `Docs/Data/` | Cloud SQL for PostgreSQL |

Both apps already ship a `Dockerfile` + `cloudbuild.yaml`. What was missing — and what
the scripts here add — is the Cloud SQL instance, the wiring between Cloud Run and
Cloud SQL, secret storage for the DB credentials, and the ordering (the frontend's
backend URL is baked in at build time, so it must be built *after* the backend exists).

## Prerequisites

1. A GCP project with billing enabled. `export PROJECT_ID=your-project-id`.
2. [`gcloud` CLI](https://cloud.google.com/sdk/docs/install), authenticated: `gcloud auth login` then `gcloud config set project "$PROJECT_ID"`.
3. [`cloud-sql-proxy`](https://cloud.google.com/sql/docs/postgres/sql-proxy#install) on your `PATH` — only needed for the one-time DB seed step (`02-seed-database.sh`).
4. Python 3.10+ locally (same seed step runs `data_pipeline`'s parsers). No local Docker needed — Cloud Build does the image builds remotely.
5. Run these from a POSIX shell (Git Bash, WSL, macOS/Linux terminal, or Cloud Shell) — they're `.sh` scripts. On Windows, the repo's Bash tool / Git Bash works.

## First-time deploy

```bash
export PROJECT_ID=your-project-id
cd deploy/gcp
bash deploy-all.sh
```

Or step by step (useful the first time, so you can see what each stage does):

```bash
export PROJECT_ID=your-project-id
cd deploy/gcp
bash 01-setup-infra.sh      # APIs, Artifact Registry, Cloud SQL instance+db+user, secrets
bash 02-seed-database.sh    # parse Docs/Data -> JSON -> load into Cloud SQL
bash 03-deploy-backend.sh   # build+deploy FastAPI backend, wired to Cloud SQL
bash 04-deploy-frontend.sh  # build+deploy Next.js frontend, pointed at the backend URL
bash 05-tighten-cors.sh     # lock backend CORS to the real frontend origin
```

Each script is idempotent — re-running `01` won't recreate resources that already exist.
`deploy-all.sh` just calls them in this order.

All settings (region, tiers, service/db names) live in `config.sh` — override any of
them via env vars before running, e.g. `export REGION=us-central1 DB_TIER=db-g1-small`.
Default region is `asia-south1` (Mumbai), since this app's users and reference data are
IST-based.

## Redeploying after code changes

- Backend code changed → `bash 03-deploy-backend.sh` (skip 01/02/04/05).
- Frontend code changed → `bash 04-deploy-frontend.sh` (skip 01/02/03/05) — it reuses the
  already-known backend URL from `.backend-url`.
- Both changed together → `03` then `04`.
- You don't need to rerun `05` unless the frontend URL itself changes (e.g. you renamed
  the Cloud Run service).

## Re-seeding the database

`02-seed-database.sh` calls `data_pipeline/db_loader.py`, which **appends** rows — it does
not delete existing ones. If you need a clean reload (e.g. `Docs/Data` source files
changed), drop the affected tables first, e.g. via `psql` through the same
`cloud-sql-proxy` tunnel, or point `data_pipeline/reset_astro_db.py` at the Cloud SQL
instance (it drops the whole database, so only do this before you have production data
you care about).

## Costs

- Cloud Run: scales to zero, so idle cost is ~$0; you pay per request/CPU-second.
- Cloud SQL: **always-on**, the one component with a real minimum monthly cost —
  `db-f1-micro` (the default here) is the cheapest tier, roughly a few dollars/month.
  Bump `DB_TIER` in `config.sh` if you need more headroom.
- Artifact Registry storage for images is negligible for this project's size.

## Security notes

- The DB password and the full `DATABASE_URL` are stored in Secret Manager
  (`panchang-db-password`, `panchang-database-url` by default) and injected into Cloud
  Run via `--set-secrets`, never passed as a plain `--set-env-vars` value.
- `CORS_ALLOWED_ORIGINS` starts as `*` on first backend deploy (the frontend URL doesn't
  exist yet) and gets tightened to the real frontend origin by `05-tighten-cors.sh`. Add
  a custom domain to that same comma-separated env var if you map one later.
- `--allow-unauthenticated` is set on both Cloud Run services since this is a public
  read endpoint; remove it and front with Identity-Aware Proxy if that ever changes.

## Custom domain (optional)

```bash
gcloud run domain-mappings create --service="$FRONTEND_SERVICE" --domain=your-domain.com --region="$REGION"
```
Then add the frontend's new external hostname to `CORS_ALLOWED_ORIGINS` on the backend.

## Known gap fixed alongside this

`services/panchang-service/requirements.txt` was missing `asyncpg` even though
`main.py` connects via `postgresql+asyncpg://` — the service would have failed to start
on Cloud Run. It's been added.
