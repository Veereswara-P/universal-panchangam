# Deploying to GCP

Target setup: **Cloud Run** (backend + frontend, scales to zero) + **Cloud SQL for
PostgreSQL** (database). Sized for a low-traffic deployment (~3-4 users) at the
lowest reasonable cost. Everything is built with **Cloud Build**, so you don't
need Docker installed locally.

Estimated monthly cost: Cloud Run is effectively $0 at this traffic level
(scales to zero, generous free tier). Cloud SQL (`db-f1-micro`, 10GB SSD, no
backups, no HA) runs continuously and costs roughly **$10-15/month** — see the
note in `deploy/02-create-database.ps1` if you want to stop it between uses to
pay even less.

---

## Part 1 — One-time manual setup (only you can do this)

1. **Create a GCP account / project**
   - Go to https://console.cloud.google.com/
   - Create a new project (or pick an existing one) and note its **Project ID**.
   - Enable billing on the project (Billing → Link a billing account). New
     accounts get a free trial credit.

2. **Install the gcloud CLI** (Windows)
   - Download and run the installer: https://cloud.google.com/sdk/docs/install
   - After install, open a new terminal and run:
     ```powershell
     gcloud init
     gcloud auth login
     ```
   - This logs gcloud into your Google account and lets you pick the project
     created in step 1.

3. **Set your project ID in this repo**
   - Edit [deploy/config.ps1](deploy/config.ps1) and replace
     `your-gcp-project-id` with your real Project ID.

That's the only part I can't do for you — once gcloud is authenticated and
`deploy/config.ps1` has your project ID, the rest is scripted.

---

## Part 2 — Scripted deployment

Run these from the `deploy/` folder, in order, in PowerShell. Each one prints
what it did and what you need for the next step.

| Script | What it does |
|---|---|
| `01-setup-project.ps1` | Enables Cloud Run / Cloud SQL / Artifact Registry / Cloud Build APIs, creates the image repo |
| `02-create-database.ps1` | Creates the Cloud SQL Postgres instance, database, and app user (prompts for passwords — nothing is written to disk) |
| `03-deploy-backend.ps1` | Builds `panchang-service` via Cloud Build and deploys it to Cloud Run, connected to Cloud SQL |
| `04-start-sql-proxy.ps1` | Opens a local tunnel to Cloud SQL (run in its own terminal, leave running) |
| `05-seed-database.ps1` | Loads the parsed ephemeris data into the production database (run in a second terminal, while 04 is running) |
| `06-deploy-frontend.ps1` | Builds `web-client` via Cloud Build (baking in the backend's URL) and deploys it to Cloud Run |

```powershell
cd deploy
.\01-setup-project.ps1
.\02-create-database.ps1
.\03-deploy-backend.ps1

# In THIS terminal:
.\04-start-sql-proxy.ps1
# Leave it running. Open a SECOND terminal in deploy/ and run:
.\05-seed-database.ps1
# Once seeding finishes, Ctrl+C the proxy in the first terminal.

.\06-deploy-frontend.ps1
```

`05-seed-database.ps1` needs `cloud-sql-proxy.exe` — download it once from
https://cloud.google.com/sql/docs/postgres/sql-proxy#windows-64-bit and drop
it into the `deploy/` folder (the script also picks it up from PATH).

At the end you'll have two URLs printed to the terminal:
- Backend: `https://panchang-service-xxxx.a.run.app`
- Frontend: `https://panchang-web-xxxx.a.run.app` ← give this one to your users

---

## What's out of scope here

- **`apps/universal-client`** (the Expo mobile app) isn't part of this
  deployment — GCP hosts web services and APIs, not mobile app store builds.
  It can already talk to the deployed backend once you set its API base URL
  to the Cloud Run backend URL; publishing it to app stores is a separate
  (non-GCP) process via EAS/Expo.
- **Custom domain / HTTPS certs** — Cloud Run gives you a `*.run.app` HTTPS
  URL by default. Mapping a custom domain is a `gcloud run domain-mappings
  create` command away if you want one later.
- **CI/CD** — these scripts are for a manual/one-off deploy. If you want
  pushes to auto-deploy, that's a Cloud Build trigger connected to your git
  remote — ask if you want this set up once the manual deploy is working.

## Notes on things that had to be discovered from the code (not assumed)

- The backend (`services/panchang-service`) reads two files from
  `Docs/Data/` at runtime (`POS.OUT`, `Moon ra dec 2027-28.pdf`) for the
  Pāta-event endpoints — the Dockerfile therefore builds from the **project
  root**, not the service folder, so those files ship inside the image.
- The frontend picks its backend URL from `NEXT_PUBLIC_PANCHANG_API`, which
  is a build-time value in Next.js — that's why the frontend must be rebuilt
  (not just redeployed) if the backend URL ever changes.
- `data_pipeline/db_loader.py` was tweaked to read `DATABASE_URL` from the
  environment (it was hardcoded to `localhost` before) so the same script
  can seed both your local dev DB and the Cloud SQL instance.
