# Universal Panchangam Engine

The **Universal Panchangam Engine** is a high-precision, production-grade astronomical and astrological calculation system. It combines raw planetary ephemeris data with traditional Vedic (Drik Siddhanta) algorithms to generate a highly accurate Panchangam (Hindu calendar) for any given location.

## Project Structure

The repository is organized into a microservices-style architecture:

```text
d:\workspace\project1\
├── apps/
│   └── web-client/           # Next.js frontend dashboard
├── data_pipeline/            # Scripts to ingest raw GLONPT/ephemeris data
├── docs/                     # Detailed project documentation
└── services/
    └── panchang-service/     # Python FastAPI backend & core math engine
```

## How to Run the Application

You need two separate terminal windows to run both the backend API and the frontend dashboard.

### 1. Prerequisites
- **Python 3.10+**
- **Node.js 18+**
- **PostgreSQL** (running locally with the `astro_db` populated via the data pipeline)

### 2. Start the Backend Service
The backend service handles all astronomical logic, database queries, and provides a REST API.

```powershell
cd d:\workspace\project1\services\panchang-service
# Install dependencies (if not already installed)
pip install -r requirements.txt

# Run the FastAPI server using Uvicorn
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
# Or alternatively: py main.py
```
*The API will be available at: http://localhost:8000*

### 3. Start the Frontend Dashboard
The frontend is a modern React/Next.js application that visualizes the Panchang data.

```powershell
cd d:\workspace\project1\apps\web-client
# Install dependencies (if not already installed)
npm install

# Start the development server
npm run dev
```
*The dashboard will be available at: http://localhost:3000*

## API Endpoints

- `GET /health` - Service health check.
- `GET /api/v1/ephemeris/{YYYY-MM-DD}` - Returns raw planetary positions for the date.
- `GET /api/v1/daily-panchang/{YYYY-MM-DD}` - Returns the fully computed Five Limbs (Tithi, Vara, Nakshatra, Yoga, Karana), Durmuhurtham, Varjyam, Amrita Kalam, and Solar/Lunar timings.

## Deploying to GCP

Frontend (Cloud Run), backend (Cloud Run), and database (Cloud SQL for PostgreSQL) all
deploy via scripts in [`deploy/gcp/`](deploy/gcp/README.md) — see that README for
prerequisites and a one-command (`deploy-all.sh`) first-time deploy.

## Additional Documentation

Please refer to the `docs/` folder for deeper architectural and product insights:
- [Vision Statement](docs/vision.md)
- [Architecture & Tech Stack](docs/architecture.md)
- [Astronomical Rules & Math](docs/astronomical_rules.md)
