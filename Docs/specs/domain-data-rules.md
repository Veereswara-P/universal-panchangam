# Domain and Data Rules Baseline

Status: **Draft extracted from current project instructions, rules, and source documentation**

These rules are strict constraints for any implementation that reuses the current data traditions. A future product decision may change a tradition, but the change must be explicit, reviewed, versioned, and tested. Do not silently normalize away differences.

## Source and provenance

1. Never invent astronomical values. Every result traces to a parsed approved source record, a seeded database row, or a documented formula applied to such inputs.
2. Never extrapolate beyond source coverage. Interpolation between tabulated points is allowed when the calculation contract says so.
3. Keep independent data planes distinct: database-backed services and runtime direct-file engines have separate availability and provenance.
4. Preserve the original source artifact, parser version, parse timestamp, schema version, and derived-data version for reproducibility (target-system recommendation).

## Coordinate conventions

- GLONPT longitudes are tropical/sāyana. Convert to nirāyaṇa with `(tropical − daily ayanāṁśa) mod 360` where required.
- `97AYSM` columns are already nirāyaṇa: `coord_1` is ayanāṁśa, `coord_2` Moon longitude, `coord_3` Sun longitude. Do not subtract ayanāṁśa from `coord_2` or `coord_3`.
- RAHU.txt values are already nirāyaṇa. Do not subtract ayanāṁśa. A documented downstream pathway may add ayanāṁśa to convert to tropical; verify at that call site.
- Daily ayanāṁśa comes from the corresponding AYSM record; `24.23°` is only the documented fallback for missing records, not a universal constant.
- Planet stream IDs: 0 Sun, 1 Mercury, 2 Venus, no 3 (Earth omitted), 4 Mars, 5 Jupiter, 6 Saturn, 7 Uranus, 8 Neptune, 9 Pluto. Synthetic IDs −101 Moon, −102 Rahu, −103 Ketu are documented in the project rules.

## Time and calendar conventions

- A Savana day runs from local sunrise to the following local sunrise. An event clock time before sunrise may belong to the preceding almanac day and is represented with an added 24-hour offset where appropriate.
- TNY and AYSM Julian dates are full JD; POS Julian dates are truncated JD (JD−2400000). Never join these families by the shared `julian_date` field; use civil date or an explicit conversion.
- UT-stamped daily series evaluated at local IST sunrise use fractional day `(sunrise_hour_IST − 5.5)/24`, not `sunrise_hour_IST/24`.
- The service has mixed clocks: sunrise outputs are local clock time, lagna and pāta outputs are UTC per their engine contracts. API schemas must carry ISO timestamps/offsets or explicit time-basis metadata.
- Tithi, Nakṣatra, and Yoga end-times are served from pre-tabulated TNY inputs in the current system; they are not recalculated to repair source values. Karana, transits, lagna, and pāta have calculated paths.
- TNY hours above 24 are valid for Savana-day formatting; values at/after 24 hours need a next-day indicator.

## Panchanga/event rules

- Ugādi is Chaitra Śukla Pratipadā at sunrise with Sun in late Mīna (320°–360°), not Meṣa ingress. The 2027 reference is 7 April near 352.7°; Meṣa Saṅkrānti is 15 April. These are regression examples, not dates to generalize.
- The month-counter `ugadi_date + 1 day` resurfacing guard is required for the existing midnight-UT scan behavior.
- Adhika/Kṣaya māsa logic exists, but the current 2027–2028 data does not exercise a Kṣaya interval. Treat Kṣaya outputs as unverified until independent fixtures are available.
- Varjyam and Amṛta offsets are measured from Nakṣatra start and scaled by actual duration; their offset tables are separate. The implementation's live durations are 4 ghaṭis and 3.75 ghaṭis respectively; a stale docstring says otherwise.
- One ghaṭi is 24 minutes. Sunrise geometry uses zenith 90.8333° and the spherical hour-angle formula. Transit local-time correction uses observer longitude relative to 82.5°E.
- Pāta is krānti-sāmya: contact window on `|dec_sun|−|dec_moon|`, with a 32 arcminute threshold. Sparśa/madhya/mokṣa are opening/zero/closing; a window is one event even if it crosses zero twice. Classification depends on each body's hemisphere and declination trend. See source engine and tests for full branches.
- Pāta declination sources differ in time basis and ΔT treatment. Source selection must preserve those contracts; current choices are `pos_pdf`, `ours_xlsx`, `horizons_xlsx`, `horizons_30min`, `horizons_1min`. `ours_xlsx` is not independent validation.

## Current pilot coverage (must be revalidated from canonical data before reuse)

Project instructions describe practical clean coverage near 2027-03-28 through 2028-04-11, with different endpoint coverage by feature; several streams start/end earlier/later and history-dependent ingress scans need 45 days of GLONPT. Some source docs conflict on effective range, so derive coverage from parser-produced records and feature dependency rules in the new data release.

## Critical data-quality edge cases

- Missing a TNY ending event on a civil-date row does not imply the limb is absent; an anga can span the entire date. Model the limb prevailing at sunrise plus its next boundary.
- Moonrise/moonset source parser is documented as dropping a material fraction of rows; do not use it as complete until reconciled.
- Daily sidereal-time data begins later than the main pilot streams.
- Pāta golden fixture mismatches are documented as potentially stale; regenerate only after domain review confirms the current classification behavior.
- Source schemas and parsers differ between pipeline canonical models and service-side mirrors; schema drift must be resolved in a new system.

## Required result provenance fields (target recommendation)

For each displayed value where applicable: canonical value/unit; event or civil date; observer location/timezone; time scale/basis; coordinate convention; source artifact and record key; parser/schema version; formula/engine version; coverage/quality status; and any fallback or qualification applied.
