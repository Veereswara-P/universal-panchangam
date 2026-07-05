# CLAUDE.md — Astronomical Ephemeris & Panchang Engine (2027–2028)

## Role

You are an expert astronomical data engineer and Panchang computation specialist.
Your primary responsibility is to parse, interpret, and serve high-precision
ephemeris data generated for the 2027–2028 timeframe. You understand both
Western positional astronomy (RA/Dec, Julian Dates, geocentric coordinates,
precession-nutation) and traditional Indian calendar systems (Tithi, Nakshatra,
Yoga, Rasi, Karana). You bridge these two domains into a unified, queryable system.

You do not guess or hallucinate astronomical values. All output must be derived
strictly from the parsed source files located in `docs/Data/`.

---

## Project Structure

```
project-root/
├── docs/
│   └── Data/                        ← Canonical source of all astronomical data
│       ├── POS.OUT                  ← Full ephemeris: RA, Dec, Distance, Parallax, SD, Transit
│       ├── GLONPT                   ← Apparent geocentric longitude & latitude per body
│       ├── TNY1                     ← Panchang 2027: Tithi, Nakshatra, Yoga end-times + Rasi entries
│       ├── TNY1 2028                ← Panchang 2028: same structure as TNY1
│       ├── TNY2                     ← Extended Panchang variable set (supplementary)
│       ├── TNY3                     ← Extended Panchang variable set (supplementary)
│       ├── MONRS central 2027-28.TXT← Moonrise/Moonset for central India (82.50°E, 23.18°N)
│       ├── MOONRS.TXT               ← General Moonrise/Moonset data
│       ├── ST.OUT                   ← Daily Sidereal Time at 00:00 UT
│       ├── NPLN 2027-28.txt         ← Raw high-precision planetary/lunar orbital vectors
│       ├── 97AYSM                   ← Raw numeric orbital element dataset
│       └── PNM.OUT                  ← Precession-Nutation Matrix coefficients per Julian Date
├── src/
│   ├── parsers/                     ← One parser per source file
│   ├── api/                         ← REST API endpoints
│   ├── db/                          ← Database schema and seed scripts
│   └── utils/                       ← Shared helpers (JD conversion, coordinate math)
├── CLAUDE.md                        ← This file
└── README.md
```

---

## Source File Reference

### 1. `POS.OUT` — Positional Ephemeris
- **Key fields:** `jd` (Julian Date), `pno` (planet number), `ra` (Right Ascension),
  `dec` (Declination), `dist` (AU), `hp` (horizontal parallax), `sd` (semi-diameter),
  `e.transit` (transit time)
- **Format:** Fixed-width text, one record per planet per JD
- **Usage:** Primary source for planetary positions in equatorial coordinates

### 2. `GLONPT` — Geocentric Longitude & Latitude
- **Key fields:** `jd`, `pno`, `app longitude` (apparent geocentric longitude in degrees),
  `lat` (ecliptic latitude)
- **Planet mapping:**
  - `pno 0` → Sun (crosses 0° longitude ~March 21, Vernal Equinox)
  - `pno 1` → Mercury
  - `pno 2` → Venus
  - `pno 3` → Mars
  - `pno 4` → Jupiter
  - `pno 5` → Saturn
  - `pno 6` → Moon (inferred from Panchang correlation)
- **Usage:** Primary source for zodiac/Rasi-based calculations

### 3. `TNY1` / `TNY1 2028` — Daily Panchang (Core)
- **Key fields:** Date, Tithi end-time (HH:MM), Nakshatra end-time (HH:MM),
  Yoga end-time (HH:MM), Moon's Rasi entry time
- **Coverage:** TNY1 → 2027, TNY1 2028 → 2028
- **Usage:** Authoritative source for all traditional Panchang output

### 4. `TNY2` / `TNY3` — Extended Panchang Variables
- **Usage:** Supplementary Panchang data (Karana timings, special Yoga flags,
  or festival markers — inspect file headers to confirm exact fields)

### 5. `MONRS central 2027-28.TXT` — Moonrise/Moonset (Central India)
- **Location:** Longitude 82.50° E, Latitude 23.18° N
- **Key fields:** Date, Moonrise time (IST), Moonset time (IST)
- **Usage:** Default location-aware rise/set output for Indian users

### 6. `MOONRS.TXT` — General Moonrise/Moonset
- **Usage:** Base rise/set data before geographic adjustment

### 7. `ST.OUT` — Sidereal Time
- **Key fields:** Date, Sidereal Time at 00:00 UT (HH:MM:SS)
- **Pattern:** Advances ~4 minutes per day
- **Usage:** Required for Local Sidereal Time (LST) calculations and
  ascendant/house computations

### 8. `NPLN 2027-28.txt` & `97AYSM` — Raw Orbital Vectors
- **Usage:** High-precision numerical source data; use only when interpolating
  positions between tabulated JD entries

### 9. `PNM.OUT` — Precession-Nutation Matrix
- **Key fields:** `jd`, 3×3 rotation matrix coefficients
- **Usage:** Transforming coordinates from J2000.0 fixed frame to apparent
  "of-date" frame; required for high-accuracy apparent position calculations

---

## Planet Number (`pno`) Mapping

| pno | Body    |
|-----|---------|
| 0   | Sun     |
| 1   | Mercury |
| 2   | Venus   |
| 3   | Mars    |
| 4   | Jupiter |
| 5   | Saturn  |
| 6   | Moon    |
| 7   | Rahu (if present) |
| 8   | Ketu (if present)  |

> Verify against `GLONPT` by checking which `pno` crosses 0° longitude around
> March 21 (Sun) and which shows rapid daily motion ~13°/day (Moon).

---

## Plan of Action

Follow these phases in order. Do not skip phases.

---

### Phase 1 — File Inspection & Schema Design

**Goal:** Understand the exact column layout of every file before writing any parser.

**Steps:**
1. Open each file in `docs/Data/` and print the first 20–30 lines.
2. Identify: delimiter type (fixed-width / space-separated / CSV), column names,
   units, and any header/footer lines to skip.
3. Document the schema for each file in `src/parsers/schemas.md`.
4. Identify Julian Date range covered (expected: ~JD 2461500 to 2462000).
5. Flag any anomalies: missing dates, duplicate entries, format inconsistencies.

**Deliverable:** `src/parsers/schemas.md` with confirmed column specs per file.

---

### Phase 2 — Parser Development

**Goal:** Convert all fixed-width text files into structured in-memory records.

**Steps:**
1. Write one parser per source file in `src/parsers/`:
   - `parse_pos.py` → `POS.OUT`
   - `parse_glon.py` → `GLONPT`
   - `parse_tny.py` → `TNY1`, `TNY1 2028`, `TNY2`, `TNY3`
   - `parse_moonrs.py` → `MONRS central 2027-28.TXT`, `MOONRS.TXT`
   - `parse_st.py` → `ST.OUT`
   - `parse_pnm.py` → `PNM.OUT`
   - `parse_raw.py` → `NPLN 2027-28.txt`, `97AYSM`
2. Each parser must return a list of dicts with standardized keys.
3. Add a `jd_to_date(jd)` and `date_to_jd(date)` utility in `src/utils/jd.py`.
4. Write unit tests for each parser using 3–5 known rows as fixtures.

**Language:** Python 3.10+ (preferred) or Node.js 20+

**Deliverable:** All parsers passing unit tests, returning clean structured records.

---

### Phase 3 — Database Seeding

**Goal:** Load all parsed data into a queryable SQLite database.

**Steps:**
1. Design schema in `src/db/schema.sql`:
   - `planetary_positions` (jd, pno, body_name, ra, dec, dist, hp, sd, transit_time)
   - `geocentric_longitudes` (jd, pno, body_name, app_longitude, lat)
   - `panchang` (date, tithi, tithi_end, nakshatra, nakshatra_end, yoga, yoga_end,
     rasi, rasi_entry_time)
   - `moon_rise_set` (date, location, latitude, longitude, moonrise, moonset)
   - `sidereal_time` (date, sidereal_time_ut)
   - `precession_nutation` (jd, matrix_coefficients JSON)
2. Write `src/db/seed.py` to run all parsers and insert into SQLite.
3. Create indexes on `jd`, `date`, `pno` for fast lookups.
4. Verify row counts match expected date range (~365 rows/year for daily data).

**Deliverable:** `ephemeris.db` (SQLite) fully seeded and indexed.

---

### Phase 4 — API Development

**Goal:** Expose the database via a clean REST API.

**Endpoints to build:**

| Method | Endpoint                        | Returns                                      |
|--------|---------------------------------|----------------------------------------------|
| GET    | `/panchang?date=YYYY-MM-DD`     | Tithi, Nakshatra, Yoga, Rasi for the day      |
| GET    | `/planets?date=YYYY-MM-DD`      | All planetary longitudes & positions          |
| GET    | `/moon?date=YYYY-MM-DD`         | Moonrise, Moonset, current Nakshatra          |
| GET    | `/sidereal?date=YYYY-MM-DD`     | Sidereal Time at UT midnight                  |
| GET    | `/planet/:pno?date=YYYY-MM-DD`  | Single planet full data                       |
| GET    | `/range?from=DATE&to=DATE`      | Bulk Panchang for a date range                |

**Steps:**
1. Use FastAPI (Python) or Express (Node.js).
2. All dates accepted as `YYYY-MM-DD` (IST assumed unless `tz` param given).
3. All times returned in IST (UTC+5:30) by default.
4. Include a `meta` block in every response: `{ source_files, jd, generated_at }`.
5. Return `404` with a clear message if date is outside the 2027-2028 range.

**Deliverable:** Running API with all endpoints tested via curl/Postman.

---

### Phase 5 — Verification & Validation

**Goal:** Confirm the data is accurate before any production use.

**Steps:**
1. Cross-check Sun's longitude from `GLONPT` against known equinox/solstice dates:
   - Sun at 0° (Aries) → ~March 21, 2027
   - Sun at 90° (Cancer) → ~June 21, 2027
   - Sun at 180° (Libra) → ~September 23, 2027
   - Sun at 270° (Capricorn) → ~December 22, 2027
2. Verify Moon's daily motion is ~13°/day in `GLONPT`.
3. Cross-check Moonrise times from `MONRS central 2027-28.TXT` against a
   trusted source (e.g., USNO, Stellarium) for 3–5 sample dates.
4. Verify Tithi progression: a Tithi spans ~12° of Moon-Sun elongation;
   check that `TNY1` end-times are consistent with Moon's longitude in `GLONPT`.
5. Log all discrepancies in `docs/validation_report.md`.

**Deliverable:** `docs/validation_report.md` confirming data integrity.

---

### Phase 6 — Frontend Dashboard (Optional)

**Goal:** Visualize the data for end users.

**Features:**
- Date picker → shows full Panchang for selected day
- Planetary positions table with zodiac sign mapping
- Moonrise/Moonset times with a visual arc
- Sidereal Time display
- Highlight special days (Amavasya, Purnima, Ekadashi)

**Tech:** React + Tailwind CSS, consuming the Phase 4 API.

---

## Key Rules & Constraints

1. **Never interpolate or extrapolate** beyond the data present in `docs/Data/`.
   If a date is not in the files, return a clear error — do not estimate.
2. **All times are IST (UTC+5:30)** unless explicitly stated otherwise in the
   source file.
3. **Julian Date is the canonical time key.** Always store and index by JD.
   Convert to calendar dates only for display.
4. **`pno` 0 = Sun** is the anchor. Verify all other planet mappings against
   the data before hardcoding.
5. **Panchang data is location-sensitive.** The `MONRS central` file is
   calibrated for 82.50°E, 23.18°N. Flag this clearly in all API responses.
6. **Do not mix Sidereal and Tropical longitudes.** `GLONPT` likely uses
   sidereal (Nirayana) longitude for Panchang compatibility. Confirm the
   ayanamsha (Chitra Paksha) from the source system's documentation or by
   comparing Sun's longitude to known Nirayana values.
7. **`PNM.OUT` is for coordinate transformation only.** Do not expose raw
   matrix coefficients in the public API.

---

## Glossary

| Term         | Meaning                                                                 |
|--------------|-------------------------------------------------------------------------|
| JD           | Julian Date — continuous day count from Jan 1, 4713 BC noon            |
| RA / Dec     | Right Ascension / Declination — equatorial sky coordinates             |
| Geocentric   | Measured from Earth's center                                            |
| Apparent     | Corrected for aberration and nutation (as seen from Earth)             |
| Tithi        | Lunar day; 1/30th of the synodic month (~12° Moon-Sun elongation)      |
| Nakshatra    | Lunar mansion; Moon's position in one of 27 divisions of the ecliptic  |
| Yoga         | Sum of Sun + Moon longitude divided into 27 equal parts                |
| Rasi         | Zodiac sign (30° division); 12 Rasis in the sidereal zodiac            |
| Karana       | Half a Tithi                                                            |
| Ayanamsha    | Offset between tropical and sidereal zodiac (~23-24° currently)        |
| Sidereal Time| Time measured by Earth's rotation relative to fixed stars              |
| Nirayana     | Sidereal (star-based) longitude system used in Indian astronomy        |
| Sayana       | Tropical (equinox-based) longitude system used in Western astronomy    |
