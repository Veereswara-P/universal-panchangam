# Panchāngam audit / diagnostic scripts

Ad-hoc scripts used to audit the daily-panchāngam backend and pin down the bugs
recorded in [`../../todo.md`](../../todo.md). They hit the **running backend** directly
(no DB access of their own).

**Prereqs:** backend up at `http://localhost:8000`. All scripts are hardcoded to
Rajahmundry (lat 16.9891, lon 81.7837) and the DB's data range (~2027-03-28 → 2028-04-11).
Run with `python scripts/audit/<name>.py`.

| Script | What it does |
|--------|--------------|
| `scan2.py` | **Issue 1 + 2 audit.** Lists days where a time in 4:00→sunrise renders `ఉ` instead of `తె` (muhūrta-straddle + limb end-times), and days where varjyam blanks to `—`. |
| `scan3.py` | **Issue 2 before/after.** Diffs old `auspicious[0]`-only selection vs. first-non-omitted (incoming nakṣatra) for varjyam and amṛta. |
| `diag.py`  | Spanning bug: for the empty days, prints nakṣatra vs auspicious counts. |
| `diag2.py` | Spanning bug: adjacent-day nakṣatra endings — proves a nakṣatra spans a full civil day. |
| `diag3.py` | Spanning bug: full empty-row scan for tithi / nakṣatra / yoga / karana across the range. |
| `diag4.py` | Spanning bug: characterizes empty-karana days (mid-range spanning vs. data-edge). |
| `scan.py`  | First draft of the Issue-1 audit (cp1252 print bug); superseded by `scan2.py`, kept for reference. |

Note: `scan2.py`/`scan3.py`/`diag3.py` skipped/counted days using a validity check that
required non-empty `tithis` — so they under-cover the 13 empty-tithi days (see todo.md P1).
