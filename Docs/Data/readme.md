# Data Reference (2027-2028 Panchang Inputs)

## System Overview

This repository uses a sequential astronomy data pipeline to build daily Panchang outputs.
All major files are correlated by Julian Date (JD), with planet-specific files also keyed by planet number (`pno` / `planet_id`).

Primary output window covered by these files is March 2027 through July 2028 (file-specific ranges differ).

## Quick Navigation

- Planet indexing: `pno` map for all planet-based files
- Date ranges: coverage by source file
- File-by-file breakdown: fields, ranges, edge cases
- Files correlation: formulas and processing flow
- Runtime notes: current service dependency behavior

## Planet Number (`pno`) Indexing

Geocentric planet indexing used by GLONPT/POS/transit logic:

- `0` = Sun
- `1` = Mercury
- `2` = Venus
- `4` = Mars
- `5` = Jupiter
- `6` = Saturn
- `7` = Uranus
- `8` = Neptune
- `9` = Pluto

**Notes**

- Earth (`3`) is skipped in geocentric outputs.
- Moon is handled through separate lunar data flows (`TNY*`, `MOONRS`, `MONRS`, and selected AYSM fields).

## Date Ranges (Observed in Current Data)

- `97AYSM`: `2027-03-17` to `2028-04-14`
- `GLONPT`: `2027-03-17` to `2028-04-14`
- `NPLN 2027-28.txt`: `2027-03-17` to `2028-04-14`
- `POS.OUT`: `2027-03-22` to `2028-04-19`
- `ST.OUT`: `2027-05-01` to `2028-05-29`
- `MOONRS.TXT`: `2027-02-01` to `2028-03-06`
- `MONRS central 2027-28.TXT`: `2027-04-01` to `2028-05-04`
- `PNM.OUT` (daily matrix JD section): `2461478.5` to `2461877.5`
- `TNY1`: `2027-03-22` to `2027-07-23`
- `TNY2`: `2027-07-24` to `2027-11-24`
- `TNY3`: `2027-11-25` to `2028-03-27`
- `TNY1 2028`: `2028-03-21` to `2028-07-22`
- `Moon ra dec 2027-28.pdf` (reference): `2027-03-01` onward, daily
- `Eclipse data 1949 SE.pdf` (reference): Śaka 1949 SE (2027-08 – 2028-02 eclipse events)

> **Reference PDFs vs parsed streams.** All files above except the two `.pdf`
> documents are machine-parsed into the database. `Moon ra dec 2027-28.pdf` and
> `Eclipse data 1949 SE.pdf` are **human-readable reference documents** — they are
> not currently ingested by the parser/service, but are kept here as the
> authoritative cross-check for lunar coordinates and eclipse events.

## File-by-File Breakdown

### 1) `PNM.OUT` (Precession-Nutation Data)

#### What It Contains

- Nutation series terms (IAU-style multipliers and coefficients)
- Daily precession-nutation matrices (two 3x3 matrices per JD)

#### Planet Coverage

- Not a per-planet ephemeris table; this file provides shared rotation/nutation terms used by downstream position calculations.
- Fundamental arguments explicitly include Sun and Moon terms (`l'`, `l`, `F`, `D`, `Omega`).

#### Date Range

- Matrix section: JD `2461478.5` to `2461877.5`

#### Parameters

- Section A (leading coefficient block):
  - 5 foundational rows for the standard astronomical arguments:
    - Moon mean anomaly (`l`)
    - Sun mean anomaly (`l'`)
    - Moon argument of latitude (`F`)
    - Mean elongation (`D`)
    - Longitude of ascending node (`Omega`)
  - Each row carries 4 floating-point coefficients:
    - mean longitude term
    - mean daily motion term
    - secular acceleration term 1
    - secular acceleration term 2
  - Parser now persists Section A rows into `pnm_fundamental_coeffs`.
- Nutation series row:
  - `multipliers`: 5 integers (`m1..m5`)
  - `coeffs`: 4 floats (`c1..c4`)
  - `period`
- Daily matrix row:
  - `julian_date`
  - `matrix_1` (3x3)
  - `matrix_2` (3x3)

#### Special Codes and Edge Cases

- Marker text `coefficients of prec-nutation martix` switches parser mode from term rows to daily matrix rows.

---

### 2) `GLONPT` (Geocentric Apparent Longitudes)

#### What It Contains

- Daily tropical apparent longitude and latitude for Sun + 8 planets
- Includes daily motion (`varn`) in D/M/S format in raw file

#### Planet Coverage

- Sun + 8 planets using `pno` rows: `0, 1, 2, 4, 5, 6, 7, 8, 9`
- Moon is not present in GLONPT rows.

#### Date Range

- `2027-03-17` to `2028-04-14`

#### Parameters (Raw File)

- `pno`
- `jd`
- `app longitude` (deg/min/sec)
- `varn` (deg/min/sec)
- `lat` (deg/min/sec)
- Gregorian date

#### Parameters (Current Parser/DB Output)

- `pno`
- `julian_date`
- `date`
- `apparent_longitude_deg`
- `latitude_deg`
- `raw_longitude` (D/M/S)
- `raw_latitude` (D/M/S)
- `varn` is persisted through parser output and stored in `glonpt.raw_data` (`raw_varn` + `varn_deg_per_day`).

#### Special Codes and Edge Cases

- Header-like lines are skipped by parser exception handling.
- Trailing control characters can appear in files; parser ignores malformed lines.

---

### 3) `NPLN 2027-28.txt`

#### What It Contains

- Planetary position angle in D/M/S plus 3 large numeric companion values per row.

#### Planet Coverage

- Planet rows use `planet_id` for: `1, 2, 4, 5, 6, 7, 8, 9` (Mercury to Pluto in this dataset).
- Sun and Moon are not represented as NPLN planet rows.

#### Date Range

- `2027-03-17` to `2028-04-14`

#### Parameters (Raw File)

- `planet_id`
- `jd`
- position (`deg min sec`)
- `val1`, `val2`, `val3` (raw numeric fields)
- Gregorian date
- day-of-week

#### Parameters (Current Parser/DB Output)

- `planet_id`
- `julian_date`
- `position`:
  - `deg`, `min`, `sec`, `decimal_deg`
- `values`: `[val1, val2, val3]`
- `date`
- `day_of_week`

#### Special Codes and Edge Cases

- Note for parser developers:
  - `val2` is ayanamsha stored in arc-seconds (example: `87265"` = `24° 14' 25"`).
  - `val1` and `val3` are rectangular-coordinate style companion values; `val3` preserves fractional arc-second precision of the longitude stream.
  - Current parser stores these as generic `values` (`[val1, val2, val3]`), so semantic naming can be added in a future parser revision.

---

### 4) `97AYSM`

#### What It Contains

- Three JD-linked D/M/S triplets per line with known semantic meaning:
  - ayanamsha (precessional offset)
  - Moon nirayana longitude (sidereal Moon)
  - Sun nirayana longitude (sidereal Sun)

#### Planet Coverage

- Luminaries only: Moon + Sun (plus ayanamsha scalar).
- No per-planet (`pno`) rows.

#### Date Range

- `2027-03-17` to `2028-04-14`

#### Parameters

- `julian_date` (first JD token; all three JD tokens are equal per row in current data)
- Raw triplet 1: `jd_1`, `ayanamsha_d`, `ayanamsha_m`, `ayanamsha_s`
- Raw triplet 2: `jd_2`, `moon_nirayana_d`, `moon_nirayana_m`, `moon_nirayana_s`
- Raw triplet 3: `jd_3`, `sun_nirayana_d`, `sun_nirayana_m`, `sun_nirayana_s`
- `ayanamsha` (parser field alias: `coord_1`) (`deg/min/sec/decimal_deg`)
- `moon_nirayana_longitude` (parser field alias: `coord_2`) (`deg/min/sec/decimal_deg`)
- `sun_nirayana_longitude` (parser field alias: `coord_3`) (`deg/min/sec/decimal_deg`)
- `date`
- `day_of_week`

#### Special Codes and Edge Cases

- Parser skips blank rows and isolated `1` lines.

---

### 5) `POS.OUT`

#### What It Contains

- Daily positional ephemeris for Sun + 8 planets.

#### Planet Coverage

- Sun + 8 planets using `pno` rows: `0, 1, 2, 4, 5, 6, 7, 8, 9`
- Moon is not represented in POS rows.

#### Date Range

- `2027-03-22` to `2028-04-19`

#### Parameters (Raw File)

- `pno`, `jd`
- `ra` (`h m s`) and RA daily drift (`ist dif`)
- `dec` (`d m s`) and dec drift (`dif`)
- `dist` and dist drift (`dif`)
- `hp` (horizontal parallax)
- `sd` (semi-diameter)
- `e.transit` (`h m s`)
- calendar date

#### Parameters (Current Parser/DB Output)

- `pno`
- `julian_date`
- `date`
- `right_ascension` (`h/m/s/decimal_hours`)
- `declination` (`d/m/s/decimal_degrees`)
- `distance_au`
- `horizontal_parallax`
- `semi_diameter`
- `transit_time`

#### Special Codes and Edge Cases

- Header rows and malformed rows are printed as parse errors then skipped.

---

### 6) `ST.OUT`

#### What It Contains

- Daily solar positional stream with Sun RA, daily motion, and Sun declination terms.

#### Planet Coverage

- Sun-only stream.

#### Date Range

- `2027-05-01` to `2028-05-29`

#### Parameters

- `date`
- `sun_right_ascension` (parser field alias: `val1_hms`) (`h/m/s`)
- `sun_daily_motion` (parser field alias: `delta`) (decimal rate)
- `sun_declination` (parser field alias: `val2_hms`) (`deg/min/sec`)

#### Special Codes and Edge Cases

- Parser expects at least 10 tokens in each data row.

---

### 7) `MOONRS.TXT` (Multi-latitude Moonrise/Moonset)

#### What It Contains

- Moonrise/moonset along longitude 82.5E across latitude bands:
  - `0`, `10`, `20`, `30`, `40`, `50` deg
- Header metadata lines include fixed longitude and a local-time note (`UT + 5.5h`).

#### Planet Coverage

- Moon-only rise/set table (multi-latitude).

#### Date Range

- `2027-02-01` to `2028-03-06`

#### Parameters

- Header metadata:
  - `longitude` (fixed in file header)
  - `time_basis` (local time note, typically `UT + 5.5h`)
- `date`
- For each latitude band:
  - `rise` (minutes from 00:00 local time)
  - `set` (minutes from 00:00 local time)

#### Special Codes and Edge Cases

- `----` means missing event (no rise/no set in that format window).
- Time strings may use both `h-m` and spaced variants.

---

### 8) `MONRS central 2027-28.TXT`

#### What It Contains

- Pre-tabulated moonrise/moonset for fixed station:
  - Longitude `82.50E`
  - Latitude `23.18N`
- Header includes local-time basis (`UT + 5.5h`).

#### Planet Coverage

- Moon-only rise/set table (single fixed location).

#### Date Range

- `2027-04-01` to `2028-05-04`

#### Parameters

- Header metadata:
  - `longitude` (fixed)
  - `latitude` (fixed)
  - `time_basis` (local time note)
- `date`
- `rise` (minutes)
- `set` (minutes)

#### Special Codes and Edge Cases

- `----` indicates missing rise or set.

---

### 9-12) `TNY1`, `TNY2`, `TNY3`, `TNY1 2028`

#### What They Contain

- Main section: Tithi/Nakshatra/Yoga ending events by date
- Follow-up section: Moon Rasi transit events by date

#### Planet Coverage

- Lunisolar Panchang outputs (derived from Moon-Sun angular relationships).
- Moon-specific rasi transit rows are included in the follow-up section.

#### Date Ranges

- `TNY1`: `2027-03-22` to `2027-07-23`
- `TNY2`: `2027-07-24` to `2027-11-24`
- `TNY3`: `2027-11-25` to `2028-03-27`
- `TNY1 2028`: `2028-03-21` to `2028-07-22`

#### Parameters (Main Section)

- `julian_date`
- `date_str`
- `tithis[]`:
  - `no`, `h`, `m`, `ends_today`
- `nakshatras[]`:
  - `no`, `h`, `m`, `ends_today`
- `yogas[]`:
  - `no`, `h`, `m`, `ends_today`

#### Parameters (Moon Rasi Section in Raw File)

- `julian_date`
- `rasi_no`
- `h`, `m` (sometimes fractional minute precision in source)
- Gregorian date + weekday

#### Special Codes and Edge Cases

- Sentinel values like `999999100.0` or `999999 99.999` represent Kshaya/Vriddhi-style cases:
  - a skipped/lost or extended unit spanning across the midnight-to-midnight boundary,
  - therefore no ending event is emitted inside that civil-day window.
- In the Moon Rasi section specifically, `999999 99.999` marks days when the Moon does not change Rasi (zodiac sign) within that day window.
- Continuation lines (without new JD) indicate additional endings on the same date (double events).
- Main-section parser still stops at `MOONS RASI TRANSITS`, and a dedicated parser (`parse_tny_moon_rasi`) now parses/stores moon-rasi rows into `tny_moon_rasi_events`.

---

### 13) `Moon ra dec 2027-28.pdf` (Reference — Lunar Ephemeris)

#### What It Contains

- Moon **apparent geocentric positions** referred to the **True Equator and Equinox of Date**.
- Daily rows at `00:00:00.0 TT`:
  - `Right Ascension` (`h m s`)
  - `Declination` (`° ' "`)
  - `Distance` (km)

#### Coverage

- Daily from `2027-03-01` (covers the 2027–28 window).

#### Role

- Reference / cross-check for the Moon's coordinates. GLONPT omits the Moon at
  runtime, so this PDF is the authoritative lunar RA/Dec source for validation.
- **Not parsed** by the current pipeline (human-readable document).

---

### 14) `Eclipse data 1949 SE.pdf` (Reference — Eclipses)

#### What It Contains

- All eclipses of Śaka year **1949 SE (2027–2028 A.D.)**: two solar + one lunar.
- Per event: type, phase, India visibility, and dates in **Śaka Era / Kali Era /
  Gregorian**, with start–end clock times.

#### Events (as listed)

| # | Event | India Visibility | Gregorian | Śaka (SE) |
|---|-------|------------------|-----------|-----------|
| 1 | Total Solar Eclipse (partial phase) | Visible in India | Aug 02, 2027 | 11 Śravana 1949 |
| 2 | Partial Lunar Eclipse | Not visible in India | Jan 12, 2028 | 22 Pauṣa 1949 |
| 3 | Annular Solar Eclipse | Not visible in India | Feb 2028 | 6 Māgha 1949 |

#### Role

- Authoritative eclipse reference for the pilot year.
- **Not parsed** by the current pipeline (human-readable document).

## Files Correlation (Processing Pipeline)

1. `PNM.OUT` provides nutation-series and daily matrix terms.
2. Angular/ephemeris streams (`GLONPT`, `97AYSM`, `NPLN`) provide daily planetary/luminary positions.
   - Core longitude relation used across these files:
     - `GLONPT (Tropical Apparent Longitude) - 97AYSM (Ayanamsha) = NPLN (Nirayana/Sidereal Longitude)`
3. `POS.OUT` and `ST.OUT` provide positional and timing support outputs.
4. `MOONRS` and `MONRS` provide terrestrial moonrise/moonset tables.
5. `TNY*` files provide Panchang ending events (Tithi/Nakshatra/Yoga) in segmented ranges.

Cross-file keys:

- `julian_date` (time alignment)
- `pno` / `planet_id` (planet alignment)
- Gregorian date strings (daily joins)

## Runtime Notes for This Repo

- `services/panchang-service` currently computes planetary transits using `GLONPT` rows (`glonpt` table), not directly from `NPLN` at runtime.
- Practical effect: if `GLONPT` ends earlier than `POS.OUT`, transit availability ends with `GLONPT` coverage.
- `planetary_transits.py` confirms the `pno` map for live transit output: `0` Ravi(Sun), `1` Budha(Mercury), `2` Shukra(Venus), `4` Mangala(Mars), `5` Guru(Jupiter), `6` Shani(Saturn), `7` Uranus, `8` Neptune, `9` Pluto — matching this file's Planet Number table.
- Chandra (Moon, `pno -101`), Rahu (`-102`), and Ketu (`-103`) are **not** present in `GLONPT` rows at all. Chandra is derived from the 97AYSM nirāyaṇa longitude; Rāhu/Ketu are now served from `RAHU.txt` — tabulated **Nirāyaṇa (Chitra Pakṣa) True & Mean Rāhu**, daily @ 00:00 UT for 2027-03-22 → 2028-04-20 (transcribed from the "true rahu mean rahu 1949 SE" PDF via `scripts/build_rahu_data.py`; Ketu = Rāhu + 180°). Outside that date range the service falls back to the analytic Meeus **mean** node.
- Nakshatra/pada ingress detection requires ~45 days of prior `GLONPT` history (`glonpt_rows`) to look backward from a given sunrise.
- `services/panchang-service/db/models.py` only mirrors a subset of the tables defined in `data_pipeline/db_models.py`: `pos_ephemeris`, `tny_events`, `moonrs_central`, `glonpt`, `sidereal_time`, `pnm_daily_matrices`, `aysm_coordinates`. Tables `npln_positions`, `moonrs_multi_lat`, `pnm_nutation_series`, `pnm_fundamental_coeffs`, and `tny_moon_rasi_events` are parsed and seedable by `data_pipeline/` but are not yet queried by the live service.
