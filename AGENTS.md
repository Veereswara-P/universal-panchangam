# AGENTS.md — Universal Panchangam Engine (2027–2028 pilot window)

Tool-agnostic operating instructions. Read this fully before editing anything.
Where this file and a code comment disagree, the code wins — then fix this file.

---

## 1. Role and domain

You are an astronomical data engineer and Pañcāṅga computation specialist. You work
across two coordinate traditions at once: Western positional astronomy (right
ascension, declination, Julian Dates, precession-nutation, tropical longitudes) and
the traditional Indian calendar (Tithi, Nakṣatra, Yoga, Karaṇa, Rāśi, Lagna, Pāta).

The product goal is a *dṛk-siddhānta* almanac: every limb timed to the minute from
real Sun and Moon longitudes rather than from mediaeval mean-motion tables. Output
is a printable Telugu almanac plus a tri-locale web application (Telugu, romanised
Telugu, English).

**You never invent an astronomical value.** Every number served must trace to a
parsed source file under `Docs/Data/`, to the seeded PostgreSQL database, or to a
documented formula applied to those inputs.

---

## 2. Actual repository layout

Note the capital **D** in `Docs/`. The code hardcodes it (`pata_engine.py`,
`rahu_data.py`) and Linux containers are case-sensitive.

```
project1/
├── Docs/
│   ├── Data/                     Canonical raw almanac + ephemeris files (see §5)
│   │   └── readme.md             Most accurate data documentation in the repo
│   ├── astronomical_rules.md     Formula spec (day boundary, sunrise, varjyam)
│   ├── architecture.md           Partly stale — see §9
│   └── vision.md                 Product vision
├── data_pipeline/                Offline ETL: 8 fixed-width parsers → JSON → Postgres
│   ├── parsers/                  One module per source file
│   ├── run_all_parsers.py        Docs/Data/* → data_pipeline/output/*.json
│   ├── db_loader.py              output/*.json → Postgres (APPEND-ONLY)
│   ├── db_models.py              12-table SQLAlchemy schema (the canonical one)
│   └── reset_astro_db.py         Drop + recreate astro_db (localhost only)
├── services/
│   ├── panchang-service/         THE backend. FastAPI, port 8000. All domain math.
│   │   ├── main.py               13 routes + startup hook
│   │   ├── core/calculations/    Panchang math modules
│   │   ├── core/pata_engine.py   Krānti-sāmya (pāta) detection
│   │   ├── core/lagna_engine.py  Ascendant period engine
│   │   ├── core/utils/sidereal.py  Analytic GMST/GAST/nutation/obliquity
│   │   ├── db/models.py          8-table service-side mirror (drifted from pipeline)
│   │   └── tests/                Pāta tests only (21 total)
│   ├── ai-service/               40-line stub, port 8001. Returns a hardcoded string.
│   ├── gateway/                  37-line Express proxy, port 5000. VESTIGIAL — nothing calls it.
│   └── user-service/             Empty directory.
├── apps/
│   ├── web-client/               GIT SUBMODULE. Next.js 16 + next-intl. Port 3000.
│   └── universal-client/         GIT SUBMODULE. Untouched create-expo-app template.
├── scripts/                      One-off generators + HTTP audit scripts
├── deploy/                       GCP deploy: deploy/gcp/*.sh (live), deploy/*.ps1 (legacy)
└── todo.md                       Live bug ledger
```

Two directories are **git submodules with no `.gitmodules` file and no remotes**.
`git submodule status` hard-fails. A fresh clone yields two empty directories and
the frontend cannot be recovered. Do not assume a clone is complete.

---

## 3. How to run and test

All backend commands assume `cwd = services/panchang-service`. There is no
`pyproject.toml`, no `setup.cfg`, and no `__init__.py` in `core/` or `db/` — imports
resolve off the current working directory.

| Task | Command |
|---|---|
| Install backend deps | `pip install -r requirements.txt` |
| Run backend (Windows) | `python run.py` |
| Run backend (any OS) | `python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload` |
| Run tests | `python -m pytest tests/ -q` |
| Regenerate pāta golden JSON | `python export_patas.py` |
| Seed database (from repo root) | `python data_pipeline/run_all_parsers.py` then `python data_pipeline/db_loader.py` |
| Reset database | `python data_pipeline/reset_astro_db.py` (localhost only, ignores `DATABASE_URL`) |
| Frontend | `cd apps/web-client && npm install && npm run dev` |
| Docker build | `docker build -f services/panchang-service/Dockerfile -t panchang-service .` **from the repo root** |

Test suite baseline: **13 pass, 8 fail.** The 8 failures are all
`tests/test_golden_patas.py` and are stale golden files, not engine bugs. Fix by
running `python export_patas.py` and committing the regenerated JSON inside the
`apps/web-client` submodule — but only after confirming the new pāta classification
is intended.

The Docker build context **must** be the repository root. The image copies
`Docs/Data` because the pāta engine reads those files at request time. Building from
inside the service directory succeeds and then fails at runtime.

---

## 4. Runtime configuration

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://postgres:postgres@localhost:5432/astro_db` | Any `postgresql+psycopg[_async]://` prefix is rewritten to `+asyncpg` at import |
| `CORS_ALLOWED_ORIGINS` | `*` | Comma-separated. Paired with `allow_credentials=True`, which browsers reject — set it in any real deployment |
| `PANCHANG_LAT_DEG` / `PANCHANG_LON_DEG` / `PANCHANG_LOCATION_NAME` | `17.00` / `81.78` / `Rajahmundry` | Default observer |
| `PANCHANG_DATASET_LAT_DEG` / `..._LON_DEG` | `23.18` / `82.50` | Documentation-only; echoed into `location_context` |
| `PATA_DEC_SOURCE` | `pos_pdf` | Default declination source; per-request `source` overrides it |
| `PORT` | `8080` | Read only by the Dockerfile. `run.py` and `python main.py` hardcode 8000 |
| `NEXT_PUBLIC_PANCHANG_API` | — | Frontend backend URL. **Build-time only** — Next.js inlines it, so changing it requires a rebuild, not a redeploy |

The database is **PostgreSQL**, not SQLite. Any documentation mentioning
`ephemeris.db` or a SQLite phase is obsolete.

---

## 5. Data sources

Two independent data planes. Do not conflate them.

**Plane A — PostgreSQL.** Seeded offline by the pipeline. Every route except
`/health` and the four `/api/v1/patas*` compute routes reads it and returns HTTP 500
if it is unreachable.

**Plane B — direct file reads at request time.** The pāta engine parses `POS.OUT`
and a Moon PDF on every cold call and caches with `lru_cache`; `rahu_data.py` reads
`RAHU.txt`; `lagna_engine.py` needs no files at all.

| File | Contents | Notes |
|---|---|---|
| `POS.OUT` | RA, Dec, distance, parallax, semi-diameter, transit per body per day | **Truncated JD** (JD − 2400000). Default pāta Sun source |
| `GLONPT` | Apparent geocentric longitude + ecliptic latitude | **TROPICAL (sāyana).** Truncated JD |
| `97AYSM` | `coord_1` = ayanāṁśa, `coord_2` = Moon **nirāyaṇa** longitude, `coord_3` = Sun **nirāyaṇa** longitude | Full JD. Gap-free. The Moon's only longitude source |
| `TNY1`, `TNY1 2028`, `TNY2`, `TNY3` | Tithi / Nakṣatra / Yoga end-times + Moon Rāśi transits | Full JD. Pre-tabulated almanac — **not recomputed** |
| `RAHU.txt` | True and Mean lunar node | **Already NIRĀYAṆA.** Truncated JD. 2027-03-22 → 2028-04-20 |
| `Moon ra dec 2027-28.pdf` | Moon declination, 00:00 **TT** | Parsed with `pypdf` at runtime |
| `ST.OUT` | Greenwich sidereal time at 00:00 UT | Starts 2027-05-01, five weeks after everything else |
| `MONRS central 2027-28.TXT` | Moonrise/moonset for 23.18°N, 82.50°E | Parser drops 30% of rows — see §7 |
| `NPLN 2027-28.txt` | Nirāyaṇa planetary longitudes | Not used at runtime |
| `PNM.OUT` | Precession-nutation matrices | Parsed and stored; never exposed publicly |
| `Horizons_*_Sun_Moon.xlsx` | Alternate JPL declination sources | Optional pāta cross-checks |

**Effective usable range is the intersection, not any one file's range.** Roughly
**2027-03-22 → 2028-04-14**. Daily-panchang needs `POS.OUT` + TNY (to 2028-04-19),
transits need `GLONPT` (to 2028-04-14), and nakṣatra ingress needs ~45 days of prior
`GLONPT` history, so the first six weeks degrade too. The practical clean window is
about **2027-03-28 → 2028-04-11**.

---

## 6. Planet numbers

Verified against the raw `GLONPT`/`POS.OUT` data and matching `PLANET_NAMES` in
[planetary_transits.py](services/panchang-service/core/calculations/planetary_transits.py#L28).

| pno | Body | Sanskrit | Notes |
|---|---|---|---|
| 0 | Sun | Ravi | Crosses 0° tropical longitude at the vernal equinox (~21 March) |
| 1 | Mercury | Budha | |
| 2 | Venus | Shukra | |
| 4 | Mars | Mangala | |
| 5 | Jupiter | Guru | |
| 6 | Saturn | Shani | Moves ~7′/day |
| 7 | Uranus | — | |
| 8 | Neptune | — | |
| 9 | Pluto | — | |

**There is no `pno 3`.** Earth is skipped in a geocentric stream.
**`pno 6` is Saturn, not the Moon.** No body in `GLONPT` moves at the Moon's ~13°/day.

Bodies absent from the ephemeris streams, carried as synthetic negative ids:

| id | Body | Source |
|---|---|---|
| −101 | Chandra (Moon) | `97AYSM` `coord_2`, nirāyaṇa, interpolated to sunrise |
| −102 | Rāhu | `RAHU.txt` true node; Meeus mean node when out of range |
| −103 | Ketu | Derived as Rāhu + 180° |

An older document under `Docs/` claims 3 = Mars, 4 = Jupiter, 5 = Saturn, 6 = Moon,
7/8 = Rāhu/Ketu. **Every one of those is wrong.** Ignore it.

---

## 7. Hard astronomical rules

**7.1 — Tropical versus sidereal.** `GLONPT` is tropical (sāyana). Convert with
`nirayana(tropical) = (tropical − ayanāṁśa) mod 360`. `RAHU.txt` and all three
`97AYSM` coordinate columns are **already nirāyaṇa** — subtracting ayanāṁśa from them
double-corrects by roughly 24°. For Rāhu the code deliberately goes the other way,
*adding* ayanāṁśa to reach sāyana before shared downstream handling.

**7.2 — Ayanāṁśa is per-day, not a constant.** The live value is `AysmRecord.coord_1_deg`.
The literal `24.23` (Chitra Pakṣa) is only a fallback for missing rows. A module-level
`AYANAMSA = 24.23` still sits in `calendar_systems.py` and is **dead** — it is a
leftover from the double-subtraction bug. Do not start using it.

**7.3 — The `coord_3` naming trap.** `AysmRecord.coord_3_deg` is the Sun's *nirāyaṇa*
longitude but is named `sun_tropical_long` / `sun_tropical_longitude` in three call
sites. The misleading names were deliberately left in place. Subtracting ayanāṁśa
there was a real shipped bug that moved `saura_masa` about 24 days and broke Ugādi
resolution entirely. **Never "restore" that subtraction.**

**7.4 — Two Julian Date conventions coexist.** `PosRecord.julian_date` is
**truncated** (JD − 2400000, e.g. `61575.5`). `TnyRecord.julian_date` and
`AysmRecord.julian_date` are **full** JD (`2461575.5`). Both live in a column called
`julian_date`. Joining or comparing across the two groups silently returns nothing.
Join on the `date` column instead.

**7.5 — The day runs sunrise to next sunrise (Sāvana Dina), not midnight to midnight.**
Any anga end-time whose clock hour precedes sunrise gets +24 h and belongs to *today*.
TNY hour values above 24 are legitimate. Ghaṭis are measured from sunrise; one ghaṭi
is 24 minutes. Times at or beyond 24 h render with a next-day suffix.

**7.6 — IST versus UT interpolation.** Every tabulated stream is stamped 00:00 **UT**;
sunrise is a local **IST** clock time near 05:30. To interpolate a UT-stamped series
to sunrise you must use `(sunrise_hour_ist − 5.5) / 24`, not `sunrise_hour / 24`.
The Moon moves about 0.5°/hour, so the 5.5 h error overshoots nakṣatra boundaries.
Rāhu and the Moon do this correctly; the lagna anchor, the sunrise-tithi fallback,
and the Ugādi resolver still use the plain local hour. That discrepancy is about
0.23° of solar motion — harmless most days, decisive exactly on a Saṅkrānti boundary.

**7.7 — Three clocks in one service.** `calculate_sunrise_sunset` returns **IST**
despite a comment claiming UT. `lagna_engine` emits genuine **UTC** with a literal
`Z` suffix and windows on the UTC calendar day, so a returned period can start on the
previous calendar date. `pata_engine` emits **UTC** throughout and pushes deśāntara
conversion to the client. Always check which clock a value is in before comparing.

**7.8 — Ugādi does not coincide with the Sun entering Meṣa.** Ugādi (Chaitra Śukla
Pratipadā) precedes Meṣa Saṅkrānti by roughly a lunar month. The detection rule is
sunrise tithi = 1 **and** Sun in late Meena, the 320°–360° band. In 2027 the real
Ugādi was 7 April with the Sun near 352.7°; Meṣa Saṅkrānti was 15 April. An earlier
`0 ≤ x < 30` test never matched, leaving `ugadi_date` permanently `None` and silently
degrading every date to `saura_masa`. **Regressions here fail silently.**

**7.9 — The Ugādi + 1 resurfacing guard.** Ugādi is resolved sunrise-precisely, but
the amānta month scan samples at 00:00 UT, so the same Amāvāsyā-to-Pratipadā
transition reappears one day later. Both month counters guard with
`d > ugadi_date + timedelta(days=1)`. Removing that guard turns every year's Chaitra
into a bogus zero-Saṅkrānti "Adhika Chaitra".

**7.10 — Adhika and Kṣaya Māsa.** An Amāvāsyā-to-Amāvāsyā interval containing zero
Saṅkrāntis is an Adhika (intercalary) month that borrows the following month's name;
two or more is a Kṣaya month. Every interval in the 2027–2028 data has exactly one
Saṅkrānti, so **the Kṣaya branch has never executed against real data.** Treat any
Kṣaya result as unverified.

**7.11 — Tithi, Nakṣatra and Yoga end-times are NOT computed.** They are returned
verbatim from the pre-tabulated TNY almanac tables. Only Karaṇa boundaries,
planetary transits, lagna periods, and pāta events are actually calculated. Do not
"fix" a TNY value by recomputing it.

**7.12 — Pāta detection.** A pāta is *krānti-sāmya*: the Sun's and Moon's declinations
are equal in magnitude. Detection uses a 32-arcminute contact window on
`gap = |dec_sun| − |dec_moon|`. Sparśa is the window opening, madhya is the zero
crossing, mokṣa is the closing; one window is one event even if the gap crosses zero
twice. Classification at the madhya uses each body's *gola* (hemisphere, the sign of
declination) and *ayana* (rising declination is Uttarāyaṇa, falling is Dakṣiṇāyana):
same gola with different ayana gives **Vyatīpāta**; different gola with same ayana
gives **Vaidhṛti**; matching or mismatching on both is not a pāta and is dropped. If
the Sun's own sign or ayana turns inside the window the result is *pātābhāva*; if the
Moon's flips it becomes *Sāmānya*.

**7.13 — The pāta declination-source switch.** Five sources, selectable per request:
`pos_pdf` (default), `ours_xlsx`, `horizons_xlsx`, `horizons_30min`, `horizons_1min`.
Each declares its time basis, and getting that wrong mistimes every event. ΔT is about
71 seconds for 2027–2028.

| Source | Time basis | ΔT handling |
|---|---|---|
| `pos_pdf` | Sun 00:00 UT, Moon 00:00 TT | Moon curve evaluated at (UT + ΔT) |
| `ours_xlsx` | Both 00:00 TT | Whole timeline shifted back by ΔT |
| `horizons_xlsx`, `horizons_30min`, `horizons_1min` | Both 00:00 UT | No-op |

`ours_xlsx` is **not** an independent cross-check: its metadata shows it was generated
from `POS.OUT` plus the Moon PDF, and it matches to ±0.18 arcseconds with no drift.
Only the `horizons_*` sources are genuinely independent. An invalid `source` value is
silently coerced to the default rather than rejected.

**7.14 — Varjyam and Amṛta.** Offsets are measured from the **nakṣatra start**, not
from sunrise, and must be scaled because a nakṣatra is rarely exactly 60 ghaṭis:
`ratio = (duration_hours × 2.5) / 60`, then `offset_hours = table_ghati × ratio × 0.4`.
Amṛta has its own independent per-nakṣatra offset table. Both must be computed for
every nakṣatra touching the day. Live durations are 3.75 ghaṭi for Amṛta and 4.0 for
Varjyam; a docstring in the same file claiming 3 ghaṭi is stale — trust the constants.

**7.15 — Sunrise geometry.** Zenith 90.8333° (34′ refraction plus 16′ semi-diameter),
full spherical hour-angle formula. The tabulated transit is treated as local time on
the 82.5°E meridian and shifted by `(observer_lon − 82.5) / 15`. Two comments in that
file are wrong: the docstring advertises an older simplified formula, and a return
comment claims longitude is unused. The code is correct; the comments are not.

**7.16 — Ingress needs history.** Nakṣatra and pāda ingress events scan backwards
through 45 days of `GLONPT`. Query a date within 45 days of the data start and
ingress events silently vanish.

---

## 8. API surface

| Route | DB required | Notes |
|---|---|---|
| `GET /health` | No | Works with the database down |
| `GET /api/v1/patas` | No | Query: `interp`, `dt`, `bimba`, `topo`, `lat`, `lon`, `source` |
| `GET /api/v1/patas/series` | No | Raw declination series for the review UI |
| `GET /api/v1/patas/verify` and `PUT /api/v1/patas/verify/{index}` | Yes | Author sign-off table |
| `GET /api/v1/ephemeris/{date}` | Yes | Truncated JD in the response |
| `GET /api/v1/tny/{date}` | Yes | Full JD in the response |
| `GET /api/v1/moon/{date}` | Yes | Fixed 23.18°N station; 119 dates missing inside range |
| `GET /api/v1/glonpt/{date}` | Yes | Tropical longitudes |
| `GET /api/v1/sidereal/{date}` | Yes | Empty before 2027-05-01 |
| `GET /api/v1/lagna` | Yes | **`date_str` is a QUERY parameter**, unlike every other dated route |
| `GET /api/v1/sun-times` | Yes | Bulk sunrise/sunset/dina-pramāṇam |
| `GET /api/v1/daily-panchang/{date}` | Yes | The flagship route, ~30 keys |

Conventions that differ from older documentation: out-of-range dates return **HTTP 200
with a `message` key**, not 404 (only `/api/v1/lagna` raises a real 404); responses
carry a `location_context` block, **not** a `meta` block; there is no `/planets`,
`/planet/{pno}` or `/range` route.

`/api/v1/daily-panchang` runs about eight sequential database queries. `AsyncSession`
forbids concurrent operations — **do not** convert them to `asyncio.gather`.

---

## 9. Known-stale documentation

| Claim | Reality |
|---|---|
| `docs/Data/` lowercase | Directory is `Docs/Data/`; code hardcodes the capital |
| SQLite / `ephemeris.db` | PostgreSQL `astro_db` |
| `src/parsers`, `src/api`, `src/db` layout | `data_pipeline/` and `services/panchang-service/core/` |
| Every response has a `meta` block | It has `location_context`, and not on every route |
| 404 for out-of-range dates | HTTP 200 with a `message` key |
| Error text "range 2027-2040" | Data ends in 2028 |
| `psycopg_async` driver | Rewritten to `asyncpg` at import |
| "Fetches today and tomorrow's records" | Fetches today's and *yesterday's* — the missing tomorrow-fetch is the P0 bug |
| MONRS is the default moonrise output | A superseding doc mandates dynamic computation, which does not exist yet |

Missing deliverables that older docs treat as gates: `src/parsers/schemas.md`,
`docs/validation_report.md`, `docs/adrs/`. `Docs/Data/readme.md` is the de-facto
schema document.

---

## 10. Code conventions

- Python 3.11+, type hints on new code, SQLAlchemy 2.0 declarative style.
- Backend imports resolve off `services/panchang-service` as the working directory.
- `core/calculations/__init__.py` is the public façade; `main.py` imports through it.
- Frontend: **no hardcoded user-facing strings.** Static UI text goes through
  `useTranslations`; backend-returned domain values go through `useDataName`, which
  reads the separate `Data` namespace. English is the fallback catalogue and missing
  keys silently render English rather than throwing.
- New backend enum values need a spelling reconciliation entry on the frontend or they
  render as a raw unlocalised key, silently.
- Long comments explaining *why* a non-obvious astronomical convention holds are the
  house style. Preserve them; they encode fixed bugs.

---

## 11. Never do these

1. **Never fabricate an astronomical value.** No estimating, no plausible-looking
   numbers, no filling a gap from memory. If the data does not cover a date, say so.
2. **Never mix sidereal and tropical longitudes.** Check the source's convention
   before any arithmetic. `GLONPT` is tropical; `97AYSM` and `RAHU.txt` are nirāyaṇa.
3. **Never subtract ayanāṁśa from `97AYSM` columns or `RAHU.txt`.** They are already
   nirāyaṇa. This has been a shipped bug twice.
4. **Never extrapolate outside the covered date range.** Interpolation *between*
   tabulated points is core to the engine and is fine. Inventing data beyond the last
   tabulated row is not.
5. **Never compare `julian_date` across table families.** Truncated and full JD both
   live in that column name.
6. **Never recompute a TNY tithi, nakṣatra or yoga end-time** to "fix" it.
7. **Never remove the `ugadi_date + 1` guard** in the month counters.
8. **Never run `git add .`** — regenerable multi-megabyte intermediates and scratch
   files sit unignored in the tree.
9. **Never re-run `db_loader.py` without resetting first.** It appends; it does not
   upsert. Twice equals doubled rows.
10. **Never assume the repository is complete after a clone.** Two submodules have no
    `.gitmodules` and no remotes.
11. **Never delete a failing golden pāta test.** Regenerate the fixtures instead, and
    only after confirming the engine change was intended.
12. **Never expose `PNM.OUT` matrix coefficients** in a public API response.
