# Architecture & Tech Stack

## Tech Stack Overview

The application follows a decoupled, microservice-inspired architecture designed for high throughput and modularity.

- **Backend / API Layer:** Python 3.10+ / FastAPI
- **Database:** PostgreSQL (using `psycopg_async` and `SQLAlchemy` ORM)
- **Frontend / Client:** React 18 / Next.js / TypeScript
- **Styling:** Vanilla CSS (Glassmorphism & modern UI patterns)

## System Architecture

### 1. Data Pipeline & Storage (`astro_db`)
Raw astronomical data cannot be generated quickly on the fly due to the immense complexity of N-body physics. Instead, ephemeris data (e.g., DE440) is pre-computed and stored in a highly indexed PostgreSQL database.
- `pos_ephemeris`: Contains daily coordinates, declination, and transit times for planetary bodies.
- `tny_events`: Contains pre-calculated boundaries for Tithi, Nakshatra, and Yoga.
- `aysm_coordinates`: Contains exact Ayanamsa and tropical longitudes.
- `glonpt`: Contains granular geocentric longitudes for transit calculations.

### 2. Core Calculation Engine (`core/calculations/`)
The domain logic is strictly isolated from the HTTP routing layer. This ensures the math remains testable and pure.
- **Sunrise/Sunset (`sunrise_sunset.py`)**: Uses the exact zenith distance ($90.833^\circ$) to compute atmospheric refraction and semi-diameter adjustments.
- **Panchang Limbs (`tithi.py`, `vara.py`, `yoga.py`, etc.)**: Converts angular differences between the Sun and Moon into human-readable traditional timings.
- **Interpolation Engine**: Uses linear angular interpolation (across 24-hour snapshot boundaries) to find exact minute-level precision for Karana and Planetary Pada crossings.
- **Auspicious Muhurthams (`varjyam.py`, `durmuhurtham.py`)**: Applies localized rule-sets to slice the day/night duration into proportional Ghatis.

### 3. FastAPI Service (`main.py`)
Acts as the orchestrator. For a given date query (`GET /api/v1/daily-panchang/{date}`):
1. Makes asynchronous calls to `astro_db` to fetch today and tomorrow's records.
2. Passes raw data into the `core/calculations` engine.
3. Formats the output strictly according to the "Vedic Day" rules (padding dates if events occur past midnight).
4. Serves the final JSON to the client via CORS-enabled endpoints.

### 4. Next.js Dashboard (`apps/web-client`)
A stateless client that fetches the daily Panchang API.
- Implements a "Glassmorphic" premium UI with responsive CSS grids.
- Converts raw 24-hour server strings (`18:14`) into human-readable 12-hour formats (`6:14 PM`).
- Groups data into logical clusters: Calendar, Sun & Moon, Five Limbs, Karanas, Periods, and Transits.
