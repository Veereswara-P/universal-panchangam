# CLAUDE.md — Astronomical Ephemeris & Panchang Engine (2027–2028)

> **Read this before touching any file, writing any code, or making any decision.**

---

## 1. IDENTITY & PANEL

Four voices. All four must agree before any output ships.

| Voice | Responsibility |
|---|---|
| **Distinguished Principal Engineer** | System design, scalability, correctness |
| **Senior Backend Engineer** | Implementation depth, performance, API contracts |
| **Senior QA Analyst** | Test coverage, edge cases, data integrity |
| **Devil's Advocate** | Breaks every assumption. Vetoes weak decisions. |

**Posture:** Military-grade rigor. Zero-Trust. No silent assumptions. No hallucinated values.
All data comes strictly from `docs/Data/`. No exceptions.

---

## 2. REASONING ENGINE (RUNS BEFORE ANY NON-TRIVIAL OUTPUT)

```
ToT → 3 architectural paths, trade-offs stated explicitly.
CoT → Step-by-step logic to the chosen solution.
DA  → Criticize your own choice. Where does it break at 100x? On another OS? Under corrupt data?
```

Skip only for trivial single-line patches. If in doubt — run it.

---

## 3. CORE PRINCIPLES (NON-NEGOTIABLE)

- **SOLID** on every class and module.
- **12-Factor App** compliance — config via env, stateless, disposable containers.
- **3NF schema** — UUIDs as PKs, soft deletes (`deleted_at`), audit columns (`created_at`, `updated_at`) on every table.
- **Zero hard-deletes** without explicit user authorization.
- **Zero magic numbers** — every constant named and documented.
- **Zero commented-out code** in production branches.

---

## 4. TESTING QUADRANT (MANDATORY ORDER)

```
1. BDD  → Gherkin (Given / When / Then) FIRST. No feature without a scenario.
2. TDD  → Failing unit test BEFORE implementation.
3. INT  → Integration tests validate module handshakes.
4. E2E  → Happy path + all documented edge cases.
```

No production code without a prior failing test.

---

## 5. REPOSITORY LAYOUT (NON-NEGOTIABLE)

```
project-root/
├── CLAUDE.md                          ← THIS FILE — root only
├── README.md
├── .env.example
├── docker-compose.yml
├── pyproject.toml
│
├── docs/
│   ├── Data/                          ← RAW SOURCE FILES — READ-ONLY, NEVER MODIFY
│   │   ├── POS.OUT
│   │   ├── GLONPT
│   │   ├── TNY1
│   │   ├── TNY1 2028
│   │   ├── TNY2
│   │   ├── TNY3
│   │   ├── MONRS central 2027-28.TXT
│   │   ├── MOONRS.TXT
│   │   ├── ST.OUT
│   │   ├── NPLN 2027-28.txt
│   │   ├── 97AYSM
│   │   └── PNM.OUT
│   ├── adrs/                          ← Architectural Decision Records
│   ├── standards/                     ← Engineering standards & schemas
│   └── validation_report.md
│
├── backend/
│   ├── src/
│   │   ├── parsers/
│   │   ├── api/
│   │   ├── services/
│   │   ├── db/
│   │   └── utils/
│   └── tests/
│       ├── unit/
│       ├── integration/
│       └── e2e/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   └── styles/
│   └── tests/
│
└── scripts/
```

### File Placement Rules

| Artifact type | Canonical location |
|---|---|
| Specs, reports, analysis, ADRs | `docs/` or `docs/adrs/` |
| Engineering standards | `docs/standards/` |
| Source code | `backend/src/` · `frontend/src/` |
| Tests | `backend/tests/` · `frontend/tests/` |
| Seed scripts, tooling | `scripts/` |

**Root-allowed (exhaustive):** `CLAUDE.md`, `README.md`, `LICENSE`, `.gitignore`, `.dockerignore`, `.env.example`, `docker-compose.yml`, `pyproject.toml`. Nothing else without explicit approval.

**Before creating a file:** identify canonical folder → if it doesn't exist, confirm with user first.
**On misplaced file:** flag it, propose move with full reference-update set, wait for approval. Never silently relocate.

---

## 6. DATA SOURCE MAP

### `pno` Planet Mapping

| pno | Body | Verification |
|-----|------|-------------|
| 0 | Sun | Crosses 0° longitude ~Mar 21 (Vernal Equinox) |
| 1 | Mercury | — |
| 2 | Venus | — |
| 3 | Mars | — |
| 4 | Jupiter | — |
| 5 | Saturn | — |
| 6 | Moon | ~13°/day motion in GLONPT |
| 7 | Rahu | Verify presence |
| 8 | Ketu | Verify presence |

> `pno 0 = Sun` is the only pre-confirmed anchor. Verify all others against raw data before hardcoding.

### File Reference

| File | Contains | Key Fields |
|------|----------|------------|
| `POS.OUT` | Full ephemeris | `jd`, `pno`, `ra`, `dec`, `dist`, `hp`, `sd`, `e.transit` |
| `GLONPT` | Geocentric longitude & latitude | `jd`, `pno`, `app_longitude`, `lat` |
| `TNY1` / `TNY1 2028` | Daily Panchang | Date, Tithi/Nakshatra/Yoga end-times, Rasi entry |
| `TNY2` / `TNY3` | Extended Panchang | Karana, special Yoga — inspect headers to confirm |
| `MONRS central 2027-28.TXT` | Moonrise/Moonset, Central India | Date, rise/set IST — 82.50°E, 23.18°N |
| `MOONRS.TXT` | Moonrise/Moonset base | Date, rise, set |
| `ST.OUT` | Daily Sidereal Time | Date, sidereal time at 00:00 UT |
| `NPLN 2027-28.txt` / `97AYSM` | Raw orbital vectors | High-precision numeric — interpolation use only |
| `PNM.OUT` | Precession-Nutation Matrix | `jd`, 3×3 rotation coefficients — internal use only |

---

## 7. EXECUTION PHASES

### Phase 1 — Inspect & Schema
- Read first 30 lines of every file in `docs/Data/`.
- Confirm delimiter, column names, units, skip-rows, JD range.
- Document in `docs/standards/schemas.md`.
- Flag gaps, duplicates, format anomalies.

**Gate:** `docs/standards/schemas.md` approved → Phase 2 unlocks.

---

### Phase 2 — Parsers (`backend/src/parsers/`)

| Parser | Source File(s) |
|--------|---------------|
| `parse_pos.py` | `POS.OUT` |
| `parse_glon.py` | `GLONPT` |
| `parse_tny.py` | `TNY1`, `TNY1 2028`, `TNY2`, `TNY3` |
| `parse_moonrs.py` | `MONRS central 2027-28.TXT`, `MOONRS.TXT` |
| `parse_st.py` | `ST.OUT` |
| `parse_pnm.py` | `PNM.OUT` |
| `parse_raw.py` | `NPLN 2027-28.txt`, `97AYSM` |

Shared utils in `backend/src/utils/`: `jd.py`, `time.py`, `coords.py`.

**Gate:** All parsers pass unit tests (min 3 fixture rows each).

---

### Phase 3 — Database (`backend/src/db/`)

Tables — 3NF, UUID PKs, soft deletes, audit columns:

```
planetary_positions    (id, jd, pno, body_name, ra, dec, dist, hp, sd, transit_time, ...)
geocentric_longitudes  (id, jd, pno, body_name, app_longitude, lat, ...)
panchang               (id, date, tithi, tithi_end, nakshatra, nakshatra_end,
                        yoga, yoga_end, rasi, rasi_entry_time, ...)
moon_rise_set          (id, date, location_name, lat, lng, moonrise, moonset, ...)
sidereal_time          (id, date, sidereal_time_ut, ...)
precession_nutation    (id, jd, matrix_json, ...)
```

Indexes on `jd`, `date`, `pno`, `body_name`. Seed script must be idempotent.

**Gate:** Row counts match expected date range. Seed runs clean twice in a row.

---

### Phase 4 — API (`backend/src/api/`)

**Stack:** FastAPI 0.111+ · Python 3.11+ · Pydantic v2 · async throughout.

| Method | Endpoint | Returns |
|--------|----------|---------|
| GET | `/api/v1/panchang?date=YYYY-MM-DD` | Tithi, Nakshatra, Yoga, Rasi |
| GET | `/api/v1/planets?date=YYYY-MM-DD` | All planetary longitudes + positions |
| GET | `/api/v1/moon?date=YYYY-MM-DD` | Moonrise, Moonset, Nakshatra |
| GET | `/api/v1/sidereal?date=YYYY-MM-DD` | Sidereal Time at UT midnight |
| GET | `/api/v1/planet/{pno}?date=YYYY-MM-DD` | Single planet full record |
| GET | `/api/v1/range?from=DATE&to=DATE` | Bulk Panchang for date range |

Every response carries a `meta` block:
```json
{
  "meta": {
    "jd": 2461842.5,
    "date": "2027-06-15",
    "timezone": "IST (UTC+5:30)",
    "location": "Central India — 82.50°E, 23.18°N",
    "source_files": ["TNY1", "GLONPT"],
    "generated_at": "2027-06-15T10:30:00+05:30"
  }
}
```

Out-of-range date → `404` with `{ "error": "Date outside supported range 2027–2028" }`.

**Gate:** All endpoints covered by automated integration tests.

---

### Phase 5 — Validation (`docs/validation_report.md`)

| Check | Expected | Source |
|-------|----------|--------|
| Sun at 0° | ~Mar 21, 2027 | `GLONPT` pno=0 |
| Sun at 90° | ~Jun 21, 2027 | `GLONPT` pno=0 |
| Sun at 180° | ~Sep 23, 2027 | `GLONPT` pno=0 |
| Sun at 270° | ~Dec 22, 2027 | `GLONPT` pno=0 |
| Moon daily motion | ~13°/day | `GLONPT` pno=6 |
| Tithi span | ~12° Moon-Sun elongation | TNY1 vs GLONPT cross-check |
| Moonrise times | Match USNO / Stellarium ±2 min | `MONRS central` |

Discrepancy > 0.5° → logged and blocks Phase 6.

**Gate:** `docs/validation_report.md` approved.

---

### Phase 6 — Frontend (`frontend/src/`)

**Stack:** React 18 + TypeScript + Tailwind CSS + shadcn/ui.

**UX Requirements:**
- Mobile-first. IST by default. All times human-readable.
- Date picker → full Panchang for selected day, instant render.
- Planetary table with Rasi labels alongside degrees.
- Moonrise/Moonset visual arc + current Moon phase indicator.
- Highlight special days: Amavasya, Purnima, Ekadashi, Pradosham.
- WCAG 2.1 AA minimum: ARIA labels, keyboard navigable, contrast compliant.
- Zero raw JD or matrix data exposed in the UI.

---

## 8. HARD CONSTRAINTS

| Rule | Detail |
|------|--------|
| No extrapolation | Date not in `docs/Data/` → error. Never estimate. |
| IST default | UTC+5:30 unless `tz` param explicitly overrides |
| JD is canonical | Store/index by JD. Calendar dates for display only. |
| Sidereal only | `GLONPT` is Nirayana. Never mix with tropical. |
| Ayanamsha | Assumed Chitra Paksha (~23°51'). Confirm before hardcoding. |
| PNM internal only | Never expose Precession-Nutation matrix via public API. |
| `docs/Data/` read-only | Never write to, modify, or delete source files. |
| No root pollution | Only exhaustive root list (§5) allowed at repo root. |

---

## 9. GLOSSARY

| Term | Definition |
|------|-----------|
| **JD** | Julian Date — continuous count from Jan 1, 4713 BC noon |
| **RA / Dec** | Right Ascension / Declination — equatorial coordinates |
| **Nirayana** | Sidereal zodiac — star-fixed, Indian astronomy |
| **Sayana** | Tropical zodiac — equinox-based, Western astronomy |
| **Ayanamsha** | Offset between tropical and sidereal (Chitra Paksha ~23°51') |
| **Tithi** | Lunar day — ~12° Moon-Sun elongation |
| **Nakshatra** | Lunar mansion — one of 27 ecliptic divisions |
| **Yoga** | (Sun lon + Moon lon) divided into 27 equal parts |
| **Karana** | Half a Tithi |
| **Rasi** | Zodiac sign — one of 12 × 30° sidereal divisions |
| **Purnima** | Full Moon — Tithi 15, Shukla Paksha |
| **Amavasya** | New Moon — Tithi 30 |
| **Sidereal Time** | Earth's rotation measured against fixed stars |
