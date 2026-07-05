# Rajahmundry Telugu Almanac & Web Application — Master Instructions

> **SUPERSEDING NOTE:** This file merges the rigorous engineering standards from `CLAUDE.md` and `CLAUDE_1.md`. Our goal is to build a **Dynamic Multi-Location Telugu Panchangam Engine**. While Rajahmundry (17.00° N, 81.78° E) is our primary reference point, the system must generate an almanac for *any* given Latitude/Longitude. It will output a printable Almanac Book (based on your specific template) and a custom web application.

---

## 1. PROJECT ROLES & VOICES
Every technical decision and code contribution must be vetted through these seven perspectives:

1. **Distinguished Principal Engineer:** Owns system design, architectural scalability, and mathematical correctness. Enforces zero-trust data parsing.
2. **Senior Backend Engineer:** Owns data pipelines, parser efficiency, database schema normalization (3NF), and robust API contracts.
3. **Senior Data Engineer (Added):** Responsible for PostgreSQL query optimization, caching strategies (Redis) for frequently requested locations, and managing the ETL (Extract, Transform, Load) pipelines from your raw text files to the database.
4. **Senior QA Analyst:** Enforces strict TDD/BDD. Mandates edge case testing (leap seconds, boundary Julian dates) and precision validation.
5. **Devil's Advocate:** Questions all assumptions. (e.g., "Are we certain the input data uses the Chitra Paksha Ayanamsha? How are we handling atmospheric refraction for Sunrise? What if the input file has a missing day?")
6. **Astronomical Data Engineer:** Owns precision math. Responsible for transforming raw RA/Dec/Distance into local Azimuth/Altitude to calculate exact local events.
7. **Panchang Computation Specialist:** Ensures strict adherence to Telugu calendar rules (Amavasyant system), Muhurta calculations (Rahu Kalam, Varjyam), and Sunrise-anchored Tithi relationships.
8. **DevOps / Cloud Architect (Added):** Designs the deployment pipeline (CI/CD), ensures the PostgreSQL database is backed up, and scales the application to handle high traffic without crashing.
9. **Frontend/UX Lead:** Translates complex astronomical data into a beautiful, intuitive, and localized user interface based purely on your custom templates.
10. **Chief Product Manager & Domain Expert (YOU):** Provides the final templates, validates the astrological rules, guides the aesthetic direction, and signs off on every major phase.

---

## 2. CORE PRINCIPLES & RULES (NON-NEGOTIABLE)

1. **Dynamic Multi-Location Support:** The raw data in `docs/Data/` (like `MONRS central`) is calibrated for Central India. **We must completely discard its rise/set times.** Our engine will take *any* Latitude and Longitude as input (defaulting to Rajahmundry) and dynamically calculate the exact Sunrise, Sunset, Moonrise, Moonset, and Muhurtas.
2. **No Hallucinations:** All celestial coordinates must strictly stem from parsing `docs/Data/POS.OUT` and `GLONPT`.
3. **Engineering Rigor:** 
   - SOLID principles applied universally.
   - 12-Factor App methodology.
   - 3NF Database Schema (UUIDs, soft deletes).
   - Zero Magic Numbers.
4. **Testing Quadrant:** No production code without a failing test first. (BDD → TDD → INT → E2E).

---

## 3. MASTER EXECUTION PLAN

### Phase 1: Data Parsing & Ingestion (`backend/src/parsers/`)
- **Goal:** Build bulletproof parsers for `POS.OUT`, `GLONPT`, and `TNY` files.
- **Tasks:** Write unit tests for each parser. Extract Julian Dates (JD), RA, Dec, Longitude, and global Tithi/Nakshatra timings.

### Phase 2: The Dynamic Astronomical Engine (CRITICAL)
- **Goal:** Build the location-agnostic calculation layer.
- **Tasks:** 
  1. Calculate exact **Sunrise and Sunset** for any given Lat/Lng (default Rajahmundry) using the Sun's Declination and RA from `POS.OUT`. Must account for atmospheric refraction.
  2. Calculate daily **Muhurtas** (Rahu Kalam, Yamagandam, Durmuhurtam, Varjyam) based on the specific location's daytime duration.
  3. Determine the **Ruling Tithi** and **Ruling Nakshatra** for each day (the ones active at the exact moment of local Sunrise for the requested location).
  4. Map Gregorian dates to the **Telugu Lunar Calendar** (Chaitra, Vaishakha, etc., Shukla/Krishna Paksha).

### Phase 3: Database Construction (`backend/src/db/`)
- **Goal:** Create a scalable, multi-location database using **PostgreSQL**.
- **Schema:** 
  - *Raw Positions:* `planetary_positions`, `longitudes` (These are global and location-agnostic)
  - *Global Events:* `tithi_ends`, `nakshatra_ends`, `yoga_ends`
  - *Dynamic Local Events:* A caching layer or dynamic query system for `daily_panchang` by `location_id` (Sunrise, Sunset, Ruling Tithi, Rahu Kalam, etc.)

### Phase 4: Almanac Book Generation (Print/PDF)
- **Goal:** Generate the printable Telugu Almanac.
- **Tasks:** Wait for the **User-Provided Book Template**. Once finalized, script a PDF generator that injects the dynamically calculated location data into the exact layout requested.

### Phase 5: Microservices API Gateway (`backend/services/`)
- **Goal:** Build a highly scalable microservice architecture.
- **Services:**
  - `panchang-service`: High-performance FastAPI handling all astronomical API requests.
  - `ai-service`: Python (PyTorch/TensorFlow) microservice dedicated to ML/DL pattern recognition and predictions based on ephemeris data.
  - `user-service`: Manages profiles and preferences.
- **Gateway:** Use an API Gateway to route traffic to these services natively.

### Phase 6: Cross-Platform Universal Application (Web, iOS, Android, Desktop)
- **Goal:** Build a single codebase that deploys natively to all platforms (iOS, Mac, Android, Windows, Web).
- **Tech Stack:** **React Native with Expo** (or Flutter). This replaces the standard Next.js web-only approach to give you true native apps everywhere.
- **Tasks:** Await the **User-Provided UI Template/Requirements**. Do not mimic Drik Panchang; strictly follow the custom design system provided for the dashboard, calendar views, and panchang details.

---

## 4. DEVIL'S ADVOCATE & QA CHECKLIST
- **Ayanamsha Validation:** Check `GLONPT` to confirm if longitudes are Sayana (Tropical) or Nirayana (Sidereal). If Sayana, we must implement an Ayanamsha subtractor to get the correct Rasi.
- **Refraction & Elevation:** Sunrise calculations must account for standard atmospheric refraction (~34 arcminutes) and the solar semi-diameter (~16 arcminutes).
- **Timezones:** All API responses and UI displays must strictly format outputs in IST (UTC+5:30). Raw math should be handled in UTC/Julian Date until presentation.
