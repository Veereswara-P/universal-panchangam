# Panchāngam — TODO & Findings

_Last updated: 2026-07-05. Reference location for all data below: **Rajahmundry** (lat 16.9891, lon 81.7837). Data range in the DB: **2027-03-28 → 2028-04-11** (~382–395 valid civil days). Backend: `http://localhost:8000/api/v1/daily-panchang/{YYYY-MM-DD}?lat=&lon=&location_name=`._

---

## OPEN ITEMS

### [P0] Spanning-anga "missing limb" bug (backend, architectural) — NOT FIXED
On certain days a **core pañcāṅga limb is completely blank** because the backend models each
civil day only by the angas that *end* that day (`main.py` ~L401–L552, from `TnyRecord.tithis/
nakshatras/yogas`). When an anga is slow enough to span an entire civil day (no ending falls
inside it — Moon near apogee, recurs ~once per anomalistic month ≈ 27.5 d), that day gets an
**empty row**.

- Proof (2027-03-30): nak#19 ends 03:18 (filed on 03-29 as `27:18`), nak#20 ends **03-31 06:21**.
  nak#20 runs 03-30 03:18 → 03-31 06:21 (~27h), prevailing all of 03-30 incl. sunrise 05:59,
  but ends on neither the 30th's record nor before it → blank nakṣatra row.
- The TNY **source data is correct**; the per-civil-day "endings only" assembly is the bug.

**Blast radius (empty rows across ~13 months):** Tithi **13**, Nakṣatra **15**, Yoga **3**,
Karana **22**. Days **2027-05-27** and **2027-10-07** lose tithi + nakṣatra + karana at once.

**Fix (proper, backend):** stop modelling a day as "angas ending today." Model it as
**"anga prevailing at sunrise + its end time,"** over the vedic day (sunrise → next sunrise).
`main.py` already fetches *yesterday's* TnyRecord (`y_tny_record`); it must **also fetch
tomorrow's**, and when today's list for an anga is empty, carry forward the prevailing anga
(ending tomorrow) with its next-day end time. This also restores varjyam/amṛta on those days.
- Alt stopgap (frontend): the app already fetches the previous day; also fetch the next day and
  synthesize the prevailing limb client-side (name from prevDay's last+1, end time from
  nextDay's first). Hacky, no backend deploy.

- [ ] Decide fix path (backend proper vs frontend stopgap)
- [ ] Implement carry-forward of prevailing anga (tithi, nakṣatra, yoga)
- [ ] Re-verify all empty-row days are populated afterward

### [P2] Karana tail gap near data edge (separate from the spanning bug)
2028-04-15 → 04-19 have tithi/nakṣatra/yoga present but **karana empty** (karana is computed
from tithi via `compute_karanas_from_tithi`; near the data-range end its next-tithi dependency
degrades). Distinct from the spanning bug — a boundary artifact.
- [ ] Confirm whether it's data truncation or a karana-calc dependency, then patch

### [P1] Re-run Issue-1 / Issue-2 audits after the spanning fix
My Issue-1/Issue-2 scans used a validity check requiring non-empty `tithis`, so they
**silently skipped the 13 empty-tithi days**. Those days must be re-checked once the spanning
bug is fixed (they may surface new prefix / varjyam cases).
- [ ] Re-audit prefix + varjyam/amṛta on the 13 empty-tithi days

### [housekeeping] Commit / git decision
All this session's frontend edits (prefix scheme + Issue 2) are **uncommitted**. The umbrella
repo is `project1` (branch `main`, no remote); `apps/web-client` is an embedded gitlink.
User's "remove git entirely" decision is still open.
- [ ] Commit session changes (or resolve the git-removal question first)

---

## DONE THIS SESSION

### ✅ Issue 1 — sunrise-relative time prefix (app-wide standard)
Old code split తె/ఉ at a fixed `h<4` and used మ for midday. New **authoritative scheme**
(only తె↔ఉ is sunrise-relative; the rest are fixed clock times):

| Prefix | Range |
|--------|-------|
| తె | 4:00 AM → sunrise |
| ఉ | sunrise → 9:00 AM |
| ప | 9:00 AM → 4:00 PM |
| సా | 4:00 PM → 7:00 PM |
| రా | 7:00 PM → 4:00 AM |

- `src/lib/daily-panchang.ts`: rewrote `toClock(h,m,srMin)` (single generation point), added
  exported inverse `clockToMinutes(p,t)`, threaded `srMin` through every `clockOf`.
- `src/components/panchang/PanchangApp.tsx`: replaced all `isPM = /సా|రా|మ/` reconstruction
  (`rangeToGhati`, `winWraps`, `clock24`, AM/PM display) with `clockToMinutes` — needed because
  ప now crosses noon and రా crosses midnight, so a prefix alone is no longer cleanly AM/PM.
- Purged `మ` as a time prefix everywhere. (NOTE: pāta band labels `ప్రా / మ / అం` =
  start/middle/end phase markers are NOT time prefixes — left as-is.)
- Verified live on 2027-04-01: amṛta `తె 5.22`, nak `ప 9.26`, durmuhūrta `ప 2.58`, sunset
  `సా 6.16`, karana `రా 7.15`, tithi `రా 12.46`; ghaṭi values unchanged.

### ✅ Issue 2 — incoming-nakṣatra varjyam/amṛta
`daily-panchang.ts`: replaced `auspicious[0]`-only selection with **first entry whose window
lands in today** (`pickWin`), applied independently to varjyam and amṛta. Verified 2027-04-18
now shows varjyam `ప 1.26–3.02`, amṛta `రా 10.42–12.12`; 2027-04-01 correctly still `—`
(genuinely varjyam-free). No regression, no console errors.

---

## DATA APPENDIX

### A. Spanning bug — empty-row days

**Empty NAKṢATRA (15):**
```
2027-03-30 Tue   2027-07-26 Mon   2027-12-03 Fri
2027-04-22 Thu   2027-08-19 Thu   2027-12-28 Tue
2027-05-27 Thu   2027-09-12 Sun   2028-01-31 Mon
2027-06-21 Mon   2027-10-07 Thu   2028-02-25 Fri
2027-07-15 Thu   2027-11-10 Wed   2028-03-21 Tue
```

**Empty TITHI (13):**
```
2027-04-05 Mon   2027-07-22 Thu   2027-11-08 Mon
2027-04-24 Sat   2027-08-14 Sat   2027-12-29 Wed
2027-05-27 Thu   2027-09-16 Thu   2028-01-30 Sun
2027-06-18 Fri   2027-10-07 Thu   2028-02-20 Sun
                                  2028-03-23 Thu
```

**Empty YOGA (3):** 2027-09-10 Fri, 2027-12-05 Sun, 2028-04-16 Sun

**Empty KARANA (22):** the 13 empty-tithi days (karana derives from tithi) + mid-range
karana-spanning: 2027-07-04, 2027-09-30, 2027-11-28, 2028-03-26 + tail (data-edge, item P2):
2028-04-15, 04-16, 04-17, 04-18, 04-19

**Both tithi+nakṣatra empty (worst):** 2027-05-27, 2027-10-07

### B. Issue 2 — before → after (fixed)

**Varjyam corrected (10):**
```
2027-04-18 Sun   — → 01:26 PM–03:02 PM
2027-06-05 Sat   — → 12:26 PM–02:02 PM
2027-07-06 Tue   — → 06:23 PM–07:59 PM
2027-07-28 Wed   — → 05:46 PM–07:22 PM
2027-08-29 Sun   — → 01:48 PM–03:24 PM
2027-09-29 Wed   — → 01:03 PM–02:39 PM
2027-11-16 Tue   — → 11:41 AM–01:17 PM
2027-12-17 Fri   — → 07:16 PM–08:52 PM
2028-02-09 Wed   — → 02:16 PM–03:52 PM
2028-03-11 Sat   — → 01:11 PM–02:47 PM
```

**Amṛta corrected (9):** 2027-04-18, 07-06, 07-28, 08-29, 09-29, 11-16, 12-17, 2028-02-09, 03-11
(Jun 5 changed for varjyam only — its amṛta[0] was already in-day.)

### C. Issue 1 — muhūrta straddle days (49, FIXED — was `ఉ`, now `తె`)
Format: date — window shown-old → should/now. (start time in the 4:00→sunrise zone)
```
2027-03-23 varjyam 5:14   2027-09-19 amrita 4:50   2027-12-10 amrita 5:16
2027-03-28 varjyam 4:49   2027-09-26 amrita 5:37   2027-12-12 varjyam 5:33
2027-04-01 amrita 5:22    2027-10-04 varjyam 4:32   2027-12-23 varjyam 6:11
2027-04-06 amrita 5:41    2027-10-20 varjyam 5:05   2027-12-24 varjyam 6:26
2027-04-08 amrita 5:49    2027-10-23 varjyam 4:22   2027-12-25 varjyam 5:25
2027-04-10 varjyam 5:02   2027-10-24 amrita 4:32   2027-12-30 amrita 6:07
2027-04-23 amrita 4:21    2027-10-25 varjyam 5:18   2028-01-21 amrita 5:09
2027-04-29 amrita 4:46    2027-11-06 amrita 5:38    2028-01-28 amrita 5:19
2027-05-10 varjyam 4:07   2027-11-13 varjyam 4:33   2028-02-06 varjyam 4:58
2027-05-16 amrita 4:55    2027-11-14 amrita 5:06    2028-02-12 varjyam 5:25
2027-06-05 amrita 5:13    2027-11-22 varjyam 5:52   2028-02-22 varjyam 5:20
2027-06-22 amrita 4:33    2027-11-24 amrita 6:09    2028-03-10 amrita 4:54
2027-07-12 varjyam 5:18   2027-11-28 amrita 5:58    2028-03-19 amrita 5:27
2027-08-01 amrita 4:54    2027-12-09 varjyam 5:15   2028-03-25 amrita 6:02
2027-08-03 varjyam 4:47                             2028-03-26 amrita 5:59
2027-08-17 varjyam 4:31                             2028-03-27 amrita 5:40
2027-08-26 varjyam 4:21                             2028-04-12 amrita 5:28
2027-09-18 varjyam 4:34
```

### D. Issue 1 — limb (tithi/nakṣatra/yoga/karaṇa) end-times in 4:00–sunrise (131 days, FIXED)
Same fix as C (these end-times were showing `ఉ`, now `తె`). Format: date (sunrise) items.
```
2027-03-27 (6:02) yoga 5:45          2027-10-01 (5:53) tithi 5:36
2027-03-28 (6:01) yoga 5:42          2027-10-06 (5:54) tithi 4:14; nak 4:29
2027-04-03 (5:56) tithi 4:27         2027-10-20 (5:57) yoga 4:43
2027-04-04 (5:56) tithi 5:24         2027-10-22 (5:57) karana 4:32
2027-04-06 (5:54) tithi 5:41, 5:21   2027-10-25 (5:58) tithi 5:41
2027-04-07 (5:53) tithi 4:29         2027-10-27 (5:59) karana 4:17
2027-04-08 (5:53) yoga 5:36          2027-10-28 (5:59) yoga 5:46
2027-04-10 (5:51) karana 5:13        2027-11-04 (6:02) karana 5:20
2027-04-16 (5:47) yoga 5:39          2027-11-07 (6:03) tithi 5:24
2027-04-18 (5:46) nak 5:15           2027-11-09 (6:04) nak 5:27
2027-04-19 (5:45) tithi 4:52; nak 4:41   2027-11-10 (6:05) karana 4:43
2027-04-20 (5:44) nak 4:29           2027-11-11 (6:05) karana 4:58
2027-04-21 (5:44) nak 4:44           2027-11-12 (6:05) karana 4:31
2027-04-23 (5:42) tithi 4:21; nak 5:33   2027-11-16 (6:08) tithi 5:42; nak 6:01, 4:43
2027-04-26 (5:40) karana 4:27        2027-11-18 (6:09) karana 4:55
2027-05-12 (5:33) karana 4:43        2027-11-24 (6:12) karana 5:20
2027-05-15 (5:32) yoga 4:31          2027-11-25 (6:12) karana 4:17
2027-05-23 (5:30) karana 4:17        2027-11-27 (6:14) yoga 5:33, 4:07
2027-05-26 (5:29) tithi 4:05; nak 4:20   2027-11-29 (6:15) karana 4:36
2027-05-29 (5:29) karana 4:11        2027-11-30 (6:15) karana 6:06
2027-05-30 (5:29) karana 4:40        2027-12-03 (6:17) yoga 4:17
2027-05-31 (5:29) karana 4:17        2027-12-04 (6:18) nak 5:33; yoga 5:17
2027-06-03 (5:28) tithi 4:06         2027-12-05 (6:18) karana 5:25
2027-06-05 (5:28) nak 4:37           2027-12-06 (6:19) yoga 6:11
2027-06-06 (5:28) yoga 4:39          2027-12-10 (6:21) yoga 5:36, 4:00
2027-06-08 (5:29) karana 4:04        2027-12-12 (6:22) karana 5:26
2027-06-10 (5:29) tithi 5:14         2027-12-16 (6:25) karana 5:05
2027-06-17 (5:30) tithi 4:35         2027-12-17 (6:25) nak 5:12; yoga 6:11
2027-06-20 (5:30) nak 5:04; karana 5:05  2027-12-19 (6:26) tithi 5:37
2027-06-26 (5:32) karana 5:00        2027-12-22 (6:28) karana 5:51
2027-06-27 (5:32) karana 5:31        2027-12-23 (6:28) karana 5:35
2027-06-28 (5:32) karana 5:11        2027-12-24 (6:29) karana 5:44
2027-06-29 (5:32) karana 4:00        2027-12-25 (6:29) karana 6:21
2027-07-04 (5:34) tithi 4:52         2027-12-27 (6:30) nak 5:07
2027-07-06 (5:34) nak 4:04           2027-12-30 (6:32) tithi 5:41
2027-07-18 (5:38) karana 5:02        2027-12-31 (6:32) karana 5:26
2027-07-21 (5:39) tithi 4:47         2028-01-09 (6:35) yoga 4:57
2027-07-24 (5:40) karana 4:28        2028-01-11 (6:35) karana 4:07
2027-07-25 (5:41) nak 5:14; karana 5:01  2028-01-13 (6:35) tithi 6:08
2027-07-26 (5:41) karana 4:50        2028-01-14 (6:35) karana 4:11
2027-07-28 (5:41) nak 4:58           2028-01-15 (6:36) yoga 5:52
2027-07-29 (5:42) tithi 5:14         2028-01-18 (6:36) nak 6:19
2027-08-04 (5:43) tithi 5:09         2028-01-19 (6:36) nak 5:43; karana 6:29
2027-08-07 (5:44) karana 5:02        2028-01-20 (6:36) nak 5:45
2027-08-08 (5:44) karana 4:50        2028-01-21 (6:36) nak 6:22
2027-08-09 (5:45) karana 5:22        2028-01-29 (6:35) tithi 4:43
2027-08-13 (5:46) tithi 5:22         2028-01-31 (6:35) karana 4:01
2027-08-15 (5:46) karana 5:01        2028-02-01 (6:35) karana 5:49
2027-08-18 (5:47) nak 5:15           2028-02-05 (6:33) karana 5:57
2027-08-28 (5:48) karana 4:10        2028-02-06 (6:33) karana 4:01
2027-08-30 (5:49) yoga 5:36          2028-02-09 (6:32) nak 4:03; karana 5:01
2027-09-04 (5:49) karana 5:41        2028-02-12 (6:31) karana 4:08
2027-09-05 (5:50) yoga 4:38; karana 5:22  2028-02-14 (6:30) tithi 4:19
2027-09-09 (5:50) yoga 4:40          2028-02-21 (6:26) tithi 5:47
2027-09-11 (5:50) yoga 5:39          2028-02-22 (6:26) karana 5:15
2027-09-15 (5:51) tithi 4:34         2028-02-24 (6:25) nak 5:06
2027-09-21 (5:51) yoga 5:49, 4:04    2028-02-27 (6:23) karana 4:37
2027-09-22 (5:52) tithi 4:37         2028-03-06 (6:17) karana 4:26
2027-09-28 (5:52) karana 5:26        2028-03-08 (6:16) yoga 4:56
2027-09-29 (5:52) nak 4:00           2028-03-09 (6:15) karana 4:54
                                     2028-03-12 (6:13) karana 4:30
                                     2028-03-13 (6:12) yoga 5:03
                                     2028-03-20 (6:07) nak 5:05; karana 5:23
                                     2028-03-24 (6:04) tithi 5:34
                                     2028-03-25 (6:03) karana 4:34
                                     2028-04-03 (5:56) karana 4:43
                                     2028-04-05 (5:54) tithi 4:59
                                     2028-04-10 (5:51) karana 4:55
                                     2028-04-14 (5:48) yoga 5:14
                                     2028-04-15 (5:47) yoga 5:12
                                     2028-04-17 (5:46) yoga 5:41
```

### E. How to reproduce
- Backend must be running (`http://localhost:8000`). Query each date; parse `sunrise`,
  `tithis[]`, `nakshatras[]`, `yogas[]`, `karanas[]`, `auspicious[]`, `durmuhurthams[]`.
- **Empty-limb detection:** count `len(nakshatras/tithis/yogas/karanas)` per day == 0.
- **Prefix (Issue 1) detection:** a displayed time in `[4:00, sunrise)` — was rendered `ఉ`,
  should be `తె`. (Muhūrta windows: only when the window straddles sunrise, i.e. not omitted.)
- **Varjyam `—` (Issue 2) detection:** `auspicious[0]` window ends before sunrise while a later
  entry lands in-day → old code showed `—`, fix picks the later entry.
- Ad-hoc scan scripts used this session live in the session scratchpad (temporary):
  `scan2.py` (prefix + varjyam audit), `scan3.py` (Issue-2 before/after),
  `diag.py`/`diag2.py`/`diag3.py`/`diag4.py` (spanning-bug root cause). Re-create from the
  detection rules above if needed.
