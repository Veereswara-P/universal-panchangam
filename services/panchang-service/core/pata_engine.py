"""
Pāta event engine.

A pāta is krānti-sāmya: the Sun and Moon reach equal declination *magnitude*
(|dec_sun| = |dec_moon|). The method (per the traditional hand calculation):

  1. Build an hourly declination series (all times UT).
       * Hourly source  -> pulled back to UT (the file is stamped IST).
       * Daily source   -> values are at 00:00 UT; interpolate day->hour with
                           each day-pair's per-hour rate. No timezone shift —
                           start/madhya/moksha are found in UTC; converting to a
                           location's local mean time is a downstream step.
  2. Detect each event as a 32' (= 1920") "contact window":
       gap = |dec_sun| - |dec_moon|.
       sparśa  = window opens  (|gap| falls to 1920")
       madhya  = krānti-sāmya  (gap = 0) inside the window
       mokṣa   = window closes (|gap| rises past 1920")
     A whole window (start->middle->end, capped < 12h) is ONE event, even if the
     gap dips through zero twice (Moon's sign flip inside the window).
  3. Classify at the madhya from each body's gola (hemisphere = sign of dec) and
     ayana (course = rising dec -> Uttarāyaṇa, falling -> Dakṣiṇāyana):
       eka gola  + bhinna ayana -> Vyatīpāta
       bhinna gola + eka ayana  -> Vaidhṛti
       eka+eka / bhinna+bhinna  -> not a pāta (dropped)
     Vyatīpāta and Vaidhṛti alternate.
  4. Refinements over the window:
       * Sun's own sign/ayana turns inside the window (equinox/solstice)
            -> పాతాభావం  (pāta absent; still timed, labelled by its slot type)
       * a body's (Moon's) sign/ayana flips inside the window
            -> Sāmānya <type>  (sāmānya vyatīpāta / sāmānya vaidhṛti)
"""

from __future__ import annotations

import os
import re
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

import pandas as pd

from .utils.sidereal import gmst_deg as _gmst_deg

# Solar bimba (disk diameter) in arc-seconds: the pāta "contact" tolerance (32').
TARGET_BIMBA = 1920
TARGET_MADHYA = 0
# A real event's start->end span never exceeds this.
MAX_EVENT_HOURS = 12
# Source declinations are stamped at 00:00 UT; the engine works and OUTPUTS in
# UTC. Location (deśāntara) conversion to local mean time is applied downstream
# (in the web client), so the event instants stay a single universal reference.
IST_OFFSET = timedelta(hours=5, minutes=30)
# The Sun source (POS.OUT) is stamped 00:00 UT; the Moon source (RA/Dec PDF) is
# 00:00 TT. TT runs ahead of UT by ΔT, so a Moon row labelled "00:00 TT" is really
# the Moon at (00:00 − ΔT) UT. To co-time both on the UT axis the Moon curve is
# evaluated at (UT + ΔT). ΔT ≈ 71 s across 2027–28 (IERS long-term prediction).
DELTA_T_SEC = 71.0

_DATA_DIR = Path(__file__).resolve().parent.parent / "data"
_SUN_FILE = _DATA_DIR / "sun_data.xlsx"
_MOON_FILE = _DATA_DIR / "moon_data.xlsx"
# Real hourly declinations (already IST / GMT+5:30), 2025-04-01 .. 2026-04-01.
_HOURLY_FILE = _DATA_DIR / "hourly_kranti.txt"

# ---- Active source (per user): geocentric daily RA/Dec, 2027-03 .. 2028-04 ----
# Sun  Dec: POS.OUT (planet pno 0), daily 00:00 UT (JD .5).
# Moon Dec: "Moon ra dec 2027-28.pdf" (apparent geocentric, 00:00 TT).
_DOCS_DATA = Path(__file__).resolve().parents[3] / "Docs" / "Data"
_POS_FILE = _DOCS_DATA / "POS.OUT"
_MOON_PDF = _DOCS_DATA / "Moon ra dec 2027-28.pdf"

# ---- Declination source switch (per-request `source` param; env var sets the default) ----
#   "horizons_1min" -> Horizons_1min_Sun_Moon.xlsx    (JPL Horizons apparent of-date, REAL
#                      1-minute samples, UT — used directly, no daily interpolation;
#                      built from sun_radec_2027_2028.csv / moon_radec_2027_2028.csv via
#                      build_horizons_1min_xlsx.py at the repo root)
#   "horizons_30min"-> Horizons_30min_Sun_Moon.xlsx   (JPL Horizons apparent of-date, REAL
#                      30-minute samples, UT — used directly, no daily interpolation)
#   "ours_xlsx"     -> Sun_Moon_Declination.xlsx      (Sun+Moon combined, daily 00:00 TT)
#                      NOT an independent source: a 100-date sample matches pos_pdf to
#                      within +/-0.18" (uniform for both Sun and Moon, no drift) — the
#                      file's own metadata shows creator=openpyxl, i.e. it was written
#                      by a script FROM POS.OUT + the Moon PDF, not separately computed.
#                      Treat it as a reformatted/rounded copy of pos_pdf, not a cross-check.
#   "horizons_xlsx" -> Horizons_ofdate_Sun_Moon.xlsx  (JPL Horizons apparent of-date, 00:00 UT)
#   "pos_pdf"       -> POS.OUT (Sun) + Moon RA/Dec PDF (Sun 00:00 UT, Moon 00:00 TT)
DEFAULT_DEC_SOURCE = os.getenv("PATA_DEC_SOURCE", "pos_pdf")
VALID_DEC_SOURCES = ("pos_pdf", "ours_xlsx", "horizons_xlsx", "horizons_30min", "horizons_1min")
_DECL_XLSX_FILES = {
    "ours_xlsx": _DOCS_DATA / "Sun_Moon_Declination.xlsx",
    "horizons_xlsx": _DOCS_DATA / "Horizons_ofdate_Sun_Moon.xlsx",
}
_DECL_30MIN_FILE = _DOCS_DATA / "Horizons_30min_Sun_Moon.xlsx"
_DECL_1MIN_FILE = _DOCS_DATA / "Horizons_1min_Sun_Moon.xlsx"
# What a source's "00:00" row stamp means, and hence how ΔT (TT→UT) is applied:
#   "tt_both"        -> both bodies at 00:00 TT: the whole found-event timeline is
#                       shifted back by ΔT to land on the UT axis.
#   "ut_both"        -> both bodies at 00:00 UT: nothing to correct; ΔT is a no-op.
#   "sun_ut_moon_tt" -> Sun UT / Moon TT: only the Moon curve is evaluated at
#                       (UT + ΔT), co-timing it with the Sun.
_SOURCE_TIME_BASIS = {
    "ours_xlsx": "tt_both",
    "horizons_xlsx": "ut_both",
    "horizons_30min": "ut_both",
    "horizons_1min": "ut_both",
    "pos_pdf": "sun_ut_moon_tt",
}


def _time_basis(source: str) -> str:
    return _SOURCE_TIME_BASIS.get(source, "sun_ut_moon_tt")


def _effective_delta_t(apply_dt: bool, source: str) -> float:
    """The ΔT actually in force for the given source (0 when stamps are UT)."""
    return DELTA_T_SEC if (apply_dt and _time_basis(source) != "ut_both") else 0.0


# ---- Contact tolerance (bimba) ----
# Fixed mode: the traditional flat 32' (= TARGET_BIMBA) for every event.
# True-disc mode (user toggle): tolerance = SD_sun + SD_moon of the day, i.e. the
# discs actually in the sky — Sun ±0.3' over the year (perihelion/aphelion), Moon
# ±1' over the anomalistic month. Daily values from JPL Horizons (geocentric,
# apparent angular diameter, 00:00 UT), linearly interpolated within the day.
_ANG_DIAM_CSV = _DATA_DIR / "horizons_ang_diam.csv"


@lru_cache(maxsize=1)
def _read_ang_diam() -> list:
    """[(datetime@00:00UT, sun_diam_arcsec, moon_diam_arcsec)] sorted by date."""
    import csv
    out = []
    with open(_ANG_DIAM_CSV, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            d = datetime.strptime(row["date"].strip(), "%Y-%b-%d")
            out.append((d, float(row["sun_diam_arcsec"]), float(row["moon_diam_arcsec"])))
    out.sort(key=lambda r: r[0])
    return out


def _bimba_at(t: datetime) -> float:
    """True contact tolerance at instant t: (sun_diam + moon_diam)/2 = SDsun + SDmoon,
    in arcsec, linearly interpolated between the two bracketing daily rows."""
    rows = _read_ang_diam()
    if t <= rows[0][0]:
        _, s, m = rows[0]
        return (s + m) / 2.0
    if t >= rows[-1][0]:
        _, s, m = rows[-1]
        return (s + m) / 2.0
    lo, hi = 0, len(rows) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if rows[mid][0] <= t:
            lo = mid
        else:
            hi = mid
    (t0, s0, m0), (t1, s1, m1) = rows[lo], rows[hi]
    f = (t - t0).total_seconds() / (t1 - t0).total_seconds()
    return ((s0 + m0) + f * ((s1 + m1) - (s0 + m0))) / 2.0


# ---- Observer mode: geocentric (default) vs topocentric ----
# Topocentric declination differs from geocentric by diurnal parallax — up to ~1°
# for the Moon (only ~60 Earth radii away), ~8.8" for the Sun. The correction needs
# each body's RA (for the hour angle), distance (for the parallax size) and the
# observer's lat/lon; RA/Dec/delta come hourly from JPL Horizons (geocentric,
# apparent of-date, UT). The correction (topo − geo, arcsec) is ADDED onto the
# active geocentric declination source, so switching observer mode never switches
# the underlying declination data.
_RADEC_HOURLY_CSV = _DATA_DIR / "horizons_radec_hourly.csv"


@lru_cache(maxsize=1)
def _read_radec_hourly() -> list:
    """[(dt_UT, sun_ra, sun_dec, sun_delta_au, moon_ra, moon_dec, moon_delta_au)]."""
    import csv
    out = []
    with open(_RADEC_HOURLY_CSV, newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            d = datetime.strptime(r["datetime_ut"].strip(), "%Y-%b-%d %H:%M")
            out.append((d, float(r["sun_ra_deg"]), float(r["sun_dec_deg"]), float(r["sun_delta_au"]),
                        float(r["moon_ra_deg"]), float(r["moon_dec_deg"]), float(r["moon_delta_au"])))
    out.sort(key=lambda x: x[0])
    return out


def _topo_dec_shift(t: datetime, ra_deg: float, dec_deg: float, delta_au: float,
                    lat_deg: float, lon_deg: float) -> float:
    """Diurnal-parallax declination shift (topocentric − geocentric) in arcsec,
    for an observer at geodetic lat/lon (east +), sea level. Meeus ch. 40."""
    import math
    u = math.atan(0.99664719 * math.tan(math.radians(lat_deg)))
    rho_sin, rho_cos = 0.99664719 * math.sin(u), math.cos(u)
    sin_pi = math.sin(math.radians(8.794 / 3600.0)) / delta_au
    H = math.radians((_gmst_deg(t) + lon_deg - ra_deg) % 360.0)
    d = math.radians(dec_deg)
    A = math.cos(d) * math.sin(H)
    B = math.cos(d) * math.cos(H) - rho_cos * sin_pi
    C = math.sin(d) - rho_sin * sin_pi
    return (math.degrees(math.atan2(C, math.hypot(A, B))) - dec_deg) * 3600.0


def _apply_topocentric(H: list, lat_deg: float, lon_deg: float) -> list:
    """Shift every (t, sun_arcsec, moon_arcsec) sample by that instant's diurnal
    parallax for the given observer. RA/Dec/delta are interpolated to t between
    the bracketing hourly Horizons rows (RA wrap-aware)."""
    aux = _read_radec_hourly()
    times = [r[0] for r in aux]
    n = len(aux)

    def interp_row(t):
        if t <= times[0]:
            return aux[0]
        if t >= times[-1]:
            return aux[-1]
        lo, hi = 0, n - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if times[mid] <= t:
                lo = mid
            else:
                hi = mid
        a, b = aux[lo], aux[hi]
        f = (t - a[0]).total_seconds() / (b[0] - a[0]).total_seconds()
        vals = [None] * 7
        for k in range(1, 7):
            v0, v1 = a[k], b[k]
            if k in (1, 4):                      # RA columns: wrap-aware
                dv = ((v1 - v0 + 180.0) % 360.0) - 180.0
                vals[k] = (v0 + f * dv) % 360.0
            else:
                vals[k] = v0 + f * (v1 - v0)
        return (t, vals[1], vals[2], vals[3], vals[4], vals[5], vals[6])

    out = []
    for t, s, m in H:
        _, sra, sdec, sdel, mra, mdec, mdel = interp_row(t)
        ds = _topo_dec_shift(t, sra, sdec, sdel, lat_deg, lon_deg)
        dm = _topo_dec_shift(t, mra, mdec, mdel, lat_deg, lon_deg)
        out.append((t, s + ds, m + dm))
    return out

_MONTHS = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
_NUM_RE = re.compile(r"-?\d*\.?\d+")   # matches 12, 28.736, -17, and leading-dot ".610" (= 0.610)
_POS_DATE_RE = re.compile(r"(\d{4})\s+([A-Z][a-z]{2})\s+(\d{1,2})\s*$")
_MOON_ROW_RE = re.compile(
    r"(\d{4}) (\w{3}) (\d{2}) \d\d:\d\d:\d\d\.\d\s+[\d ]+\.\d+\s+([+\-])\s*(\d+)\s+(\d+)\s+([\d.]+)")

_DMS_RE = re.compile(r"([\-−–+]?)\s*(\d+)°\s*(\d+)'\s*(\d+)\"")
_ROW_RE = re.compile(r"\s*(\d{2})\.(\d{2})\.(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})")


@lru_cache(maxsize=1)
def _read_pos_sun() -> dict:
    """Sun daily signed declination (arcsec) from POS.OUT — rows where pno == 0.
    Southern dec is written with embedded minus signs (e.g. '0-17-28.000')."""
    out: dict = {}
    with open(_POS_FILE, encoding="utf-8", errors="replace") as fh:
        for ln in fh:
            s = ln.strip()
            if not s or not s[0].isdigit():
                continue
            md = _POS_DATE_RE.search(s)
            if not md:
                continue
            nums = _NUM_RE.findall(s)
            if len(nums) < 9 or int(float(nums[0])) != 0:      # pno 0 = Sun
                continue
            dd, dm, ds = float(nums[6]), float(nums[7]), float(nums[8])   # dec d/m/s
            sign = -1 if (dd < 0 or dm < 0 or ds < 0) else 1
            arc = sign * (abs(dd) * 3600 + abs(dm) * 60 + abs(ds))
            out[datetime(int(md.group(1)), _MONTHS[md.group(2)], int(md.group(3)))] = arc
    return out


@lru_cache(maxsize=1)
def _read_moon_pdf() -> dict:
    """Moon daily signed declination (arcsec) from the apparent-geocentric PDF."""
    from pypdf import PdfReader
    out: dict = {}
    reader = PdfReader(str(_MOON_PDF))
    for page in reader.pages:
        for ln in (page.extract_text() or "").split("\n"):
            m = _MOON_ROW_RE.search(ln)
            if not m:
                continue
            y, mon, day, sg, dd, dm, ds = m.groups()
            sign = -1 if sg == "-" else 1
            arc = sign * (int(dd) * 3600 + int(dm) * 60 + float(ds))
            out[datetime(int(y), _MONTHS[mon], int(day))] = arc
    return out


def _read_hourly(path: Path):
    """Parse the real hourly declination table (IST). Returns [(dt_IST, sun, moon)].

    Format per row: 'DD.MM.YYYY H:MM:SS  <±>D°M'S"  <±>D°M'S"[*]' — Sun then Moon,
    south = leading '-', a trailing '*' just flags |Moon| > 23°26'. Values are
    geocentric and already in GMT+5:30, so no timezone shift is applied.
    """
    if not path.exists():
        return []
    out = []
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            mr = _ROW_RE.match(line)
            if not mr:
                continue
            d, mo, y, hh, mm, ss = map(int, mr.groups())
            bodies = _DMS_RE.findall(line)
            if len(bodies) < 2:
                continue
            sun = dms_to_arcsec(*bodies[0])
            moon = dms_to_arcsec(*bodies[1])
            out.append((datetime(y, mo, d, hh, mm, ss), sun, moon))
    out.sort(key=lambda p: p[0])
    return out


def dms_to_arcsec(sign, d, m, s) -> float:
    """Degrees/Minutes/Seconds (+ N / - S) -> signed total arc-seconds.

    The source sheets sometimes store D/M/S as zero-padded text ("04") and, near
    an equinox, leave the sign cell blank (NaN) — those blanks are repaired later
    by _fix_sun_signs. A blank sign here defaults to + and is corrected there.
    """
    total_seconds = (float(d) * 3600) + (float(m) * 60) + float(s)
    return -total_seconds if str(sign).strip() in ("-", "−", "–") else total_seconds


def interpolate_time(start_dt, end_dt, start_val, end_val, target) -> datetime:
    """Linear interpolation of the instant a value reaches `target`."""
    total = abs(end_val - start_val)
    if total == 0:
        return start_dt
    frac = abs(start_val - target) / total
    return start_dt + timedelta(seconds=int(round(frac * (end_dt - start_dt).total_seconds())))


def _read_daily(path: Path) -> pd.DataFrame:
    """Read every sheet of a declination workbook into one daily frame.

    The workbooks hold the series across multiple sheets (e.g. 2026-27 on one,
    2027-28 on another, with an overlap), and some sheets carry an extra trailing
    column. We take the first six columns of each sheet, stack them, and dedupe by
    timestamp — preferring the copy whose sign cell is filled so the proper-signed
    data wins over a near-equinox blank.
    """
    xl = pd.ExcelFile(path)
    frames = []
    for sheet in xl.sheet_names:
        raw = pd.read_excel(path, sheet_name=sheet, skiprows=2, header=None).iloc[:, :6]
        raw.columns = ["Date", "Time", "Sign", "D", "M", "S"]
        frames.append(raw)
    df = pd.concat(frames, ignore_index=True).dropna(subset=["Date", "D"])
    df["Datetime"] = pd.to_datetime(df["Date"].astype(str) + " " + df["Time"].astype(str))
    df["_signed"] = df["Sign"].notna()
    df = (df.sort_values(["Datetime", "_signed"], ascending=[True, False])
            .drop_duplicates(subset="Datetime", keep="first")
            .reset_index(drop=True))
    return df


@lru_cache(maxsize=2)
def _read_decl_xlsx(path: Path) -> tuple:
    """Sun & Moon daily signed declination (arcsec) from a combined workbook.

    Layout: Date | Sun Dec (deg) | Sun Dec (DMS) | Moon Dec (deg) | Moon Dec (DMS),
    one row per day at 00:00 (TT or UT per _SOURCE_TIME_BASIS). The signed
    decimal-degree columns are used."""
    df = pd.read_excel(path, sheet_name=0).iloc[:, :5]
    df.columns = ["Date", "SunDeg", "SunDMS", "MoonDeg", "MoonDMS"]
    df = df.dropna(subset=["Date", "SunDeg", "MoonDeg"])
    sun: dict = {}
    moon: dict = {}
    for _, r in df.iterrows():
        d = pd.Timestamp(r["Date"]).to_pydatetime().replace(hour=0, minute=0, second=0, microsecond=0)
        sun[d] = float(r["SunDeg"]) * 3600.0
        moon[d] = float(r["MoonDeg"]) * 3600.0
    return sun, moon


def _read_decl_minute_samples(path: Path) -> tuple:
    """Real sub-daily (dt_UT, sun_arcsec, moon_arcsec) samples from a Horizons
    minute-step workbook. Layout: Date (UT) | Sun Dec (deg) | Sun Dec (DMS) |
    Moon Dec (deg) | Moon Dec (DMS). The signed decimal-degree columns are used."""
    df = pd.read_excel(path, sheet_name=0).iloc[:, :5]
    df.columns = ["Date", "SunDeg", "SunDMS", "MoonDeg", "MoonDMS"]
    df = df.dropna(subset=["Date", "SunDeg", "MoonDeg"])
    out = [(pd.Timestamp(r.Date).to_pydatetime(), float(r.SunDeg) * 3600.0, float(r.MoonDeg) * 3600.0)
           for r in df.itertuples(index=False)]
    out.sort(key=lambda p: p[0])
    return tuple(out)


@lru_cache(maxsize=1)
def _read_decl_30min() -> tuple:
    """Real 30-minute samples from the Horizons 30-minute workbook."""
    return _read_decl_minute_samples(_DECL_30MIN_FILE)


@lru_cache(maxsize=1)
def _read_decl_1min() -> tuple:
    """Real 1-minute samples from the Horizons 1-minute workbook."""
    return _read_decl_minute_samples(_DECL_1MIN_FILE)


def _load_frame(source: str, sun_file: Path = _SUN_FILE, moon_file: Path = _MOON_FILE) -> pd.DataFrame:
    """Daily (date @ 00:00 UT) signed-arcsec frame for Sun & Moon from the given
    declination source. Only dates present in BOTH series are kept.
    (sun_file/moon_file args are unused — kept for call compatibility.)"""
    if source in _DECL_XLSX_FILES:
        sun, moon = _read_decl_xlsx(_DECL_XLSX_FILES[source])
    else:
        sun = _read_pos_sun()
        moon = _read_moon_pdf()
    dates = sorted(set(sun) & set(moon))
    df = pd.DataFrame({
        "Datetime": dates,
        "Sun_ArcSec": [sun[d] for d in dates],
        "Moon_ArcSec": [moon[d] for d in dates],
    })
    return df


def _fix_signs(values):
    """Repair blank/dropped hemisphere signs in a daily declination series.

    Near an equator crossing the source sheets sometimes leave the sign cell
    blank, which defaults to +; e.g. the Sun on 19/20-Mar-2026 (should be -) or
    the Moon on 09-Jun-2026 (should be -). The magnitude is always correct and,
    across a single crossing, the declination is locally monotonic, so we
    re-derive each near-zero day's sign from a linear prediction off the two
    preceding (already-corrected) days and flip any value sitting on the wrong
    side. Values more than 2 deg from the equator are never touched, so the
    solstices and the bulk of the year pass through untouched. Works for both the
    Sun (slow, may have consecutive blanks) and the Moon (fast, isolated blanks).
    """
    v = list(values)
    GUARD = 2 * 3600  # only ever reconsider the sign within 2 deg of the equator
    for i in range(2, len(v)):
        if abs(v[i]) > GUARD:
            continue
        pred = v[i - 1] + (v[i - 1] - v[i - 2])      # linear extrapolation
        if abs(-v[i] - pred) < abs(v[i] - pred):
            v[i] = -v[i]
    return v


def _catmull(p0, p1, p2, p3, t):
    """Catmull-Rom cubic interpolation at fraction t in [0,1] for the segment p1..p2."""
    return 0.5 * ((2 * p1)
                  + (-p0 + p2) * t
                  + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                  + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)


def _build_hourly(df: pd.DataFrame, interp: str = "cubic", apply_dt: bool = True):
    """Daily (00:00 UTC) signed-arcsec frame -> hourly (dt, sun, moon).

    interp="cubic" (default): smooth Catmull-Rom through the four surrounding daily
    points — tracks the Moon's curved declination, matching the reference to ~1 min.
    interp="linear": straight-line between adjacent days — simpler, but mistimes the
    krānti-sāmya by up to ~1h near the solstices. (Only the daily-Excel range uses
    this; the real hourly table, where available, is used as-is.)
    """
    days = df["Datetime"].tolist()
    sun = df["Sun_ArcSec"].tolist()
    moon = df["Moon_ArcSec"].tolist()
    n = len(days)
    H = []
    # Sun is UT, Moon is TT: evaluate the Moon at (UT + ΔT) so both share the UT axis.
    # apply_dt=False treats TT and UT as identical (ΔT = 0) — a user-selectable mode.
    dt = DELTA_T_SEC if apply_dt else 0.0
    dt_frac = dt / 86400.0        # ΔT as a fraction of a day
    dt_hours = dt / 3600.0        # ΔT in hours (linear path)
    for i in range(n - 1):
        base = days[i]
        if interp == "linear":
            ds = (sun[i + 1] - sun[i]) / 24.0
            dm = (moon[i + 1] - moon[i]) / 24.0
            for h in range(24):
                H.append((base + timedelta(hours=h), sun[i] + ds * h, moon[i] + dm * (h + dt_hours)))
        else:
            s0, s1, s2, s3 = sun[max(i - 1, 0)], sun[i], sun[i + 1], sun[min(i + 2, n - 1)]
            m0, m1, m2, m3 = moon[max(i - 1, 0)], moon[i], moon[i + 1], moon[min(i + 2, n - 1)]
            for h in range(24):
                t = h / 24.0
                H.append((base + timedelta(hours=h),
                          _catmull(s0, s1, s2, s3, t),
                          _catmull(m0, m1, m2, m3, t + dt_frac)))
    H.append((days[-1], sun[-1], moon[-1]))
    return H


def _dms(arcsec: float) -> str:
    """Signed arc-seconds -> degree-minute-second magnitude string (sign separate)."""
    a = abs(int(round(arcsec)))
    return f"{a // 3600}{chr(176)}{(a % 3600) // 60:02d}'{a % 60:02d}\""


def _gola(dec: float) -> str:
    return "Uttara" if dec > 0 else "Dakshina"


def _ayana(dec_now: float, dec_next: float) -> str:
    # rising declination -> moving north -> Uttarāyaṇa; falling -> Dakṣiṇāyana
    return "Uttarayana" if dec_next > dec_now else "Dakshinayana"


def _state(dec: float, dec_next: float) -> dict:
    """Per-luminary krānti state at the madhya."""
    dhana = dec > 0
    rising = dec_next > dec
    trend = "vardhamana" if (abs(dec_next) > abs(dec)) else "kshiyamana"
    return {
        "sign": "+" if dhana else "-",
        "dhana": dhana,
        "trend": trend,
        "gola": "Uttara" if dhana else "Dakshina",
        "ayana": "Uttarayana" if rising else "Dakshinayana",
    }


# Whether to merge the real hourly table. Off (per user): use ONLY the daily Excel,
# interpolated uniformly across the whole range. Flip to True to bring the exact
# 2025-04 -> 2026-04 hourly data back in.
USE_HOURLY_FILE = False


def _hourly_series(interp: str = "cubic", sun_file: Path = _SUN_FILE, moon_file: Path = _MOON_FILE, apply_dt: bool = True,
                   source: str = DEFAULT_DEC_SOURCE):
    """The single UTC hourly (dt, sun, moon) series the engine works on.

    Times are UT throughout — the source is 00:00 UT and no timezone shift is
    applied here. Start/madhya/moksha are found in UTC; converting them to a
    location's local mean time (deśāntara) is a downstream display step.

    With USE_HOURLY_FILE on, the real hourly table (2025-04 -> 2026-04) is used
    directly and daily-interpolated data fills the rest. With it off, the whole
    range is the daily source, interpolated."""
    # ΔT (TT→UT) handling depends on the active source's row-stamp basis:
    #   sun_ut_moon_tt -> only the Moon curve is evaluated ΔT later (inside _build_hourly)
    #   tt_both        -> curves are built on the TT axis as-is, then every timestamp
    #                     is pulled back by ΔT (a TT instant t is UT instant t − ΔT)
    #   ut_both        -> no correction at all
    if source in ("horizons_30min", "horizons_1min"):
        # Real measured samples every 30 (or 1) minutes (UT) — no daily interpolation,
        # so the interp mode is a no-op; the samples ARE the series. ΔT is a no-op too
        # (ut_both). Event edges/madhya are still linearly refined between samples.
        return list(_read_decl_1min() if source == "horizons_1min" else _read_decl_30min())
    basis = _time_basis(source)
    df = _load_frame(source, sun_file, moon_file)
    df["Sun_ArcSec"] = _fix_signs(df["Sun_ArcSec"].tolist())
    df["Moon_ArcSec"] = _fix_signs(df["Moon_ArcSec"].tolist())
    excel_utc = list(_build_hourly(df, interp, apply_dt and basis == "sun_ut_moon_tt"))
    if apply_dt and basis == "tt_both":
        shift = timedelta(seconds=DELTA_T_SEC)
        excel_utc = [(t - shift, s, m) for t, s, m in excel_utc]
    # The optional real-hourly table is stamped in IST; pull it back to UT so the
    # whole series shares one clock.
    hourly = [(t - IST_OFFSET, s, m) for t, s, m in _read_hourly(_HOURLY_FILE)] if USE_HOURLY_FILE else []
    if hourly:
        cut = hourly[-1][0]
        H = hourly + [p for p in excel_utc if p[0] > cut]
        H.sort(key=lambda p: p[0])
    else:
        H = excel_utc
    return H


def compute_pata_events(sun_file: Path = _SUN_FILE, moon_file: Path = _MOON_FILE, interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                        topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78, source: str = DEFAULT_DEC_SOURCE) -> dict:
    H = _hourly_series(interp, sun_file, moon_file, apply_dt, source)
    if topo:
        H = _apply_topocentric(H, obs_lat, obs_lon)
    n = len(H)
    iso = lambda dt: dt.strftime("%Y-%m-%dT%H:%M:%S")

    def g(i):       # signed gap = |sun| - |moon|
        return abs(H[i][1]) - abs(H[i][2])

    def ag(i):
        return abs(g(i))

    if true_bimba:
        _thr_cache: dict = {}

        def thr(i):  # contact tolerance at sample i: the day's actual discs
            if i not in _thr_cache:
                _thr_cache[i] = _bimba_at(H[i][0])
            return _thr_cache[i]
    else:
        def thr(i):
            return TARGET_BIMBA

    def edge_time(k0, k1):
        # instant between samples k0,k1 where |gap| meets the (possibly varying)
        # tolerance: linear crossing of ag(t) - thr(t) = 0
        return interpolate_time(H[k0][0], H[k1][0], ag(k0) - thr(k0), ag(k1) - thr(k1), 0)

    # Ayana (rising/falling) is read by comparing a sample to a later one. Near
    # a body's OWN turning point (Sun at a solstice, Moon at its fortnightly
    # declination extreme) the real rate drops toward zero, and a fine-grained
    # source (e.g. 1-minute real samples) can round two ADJACENT samples to the
    # same value -> a tie that silently defaults to "falling" even while the
    # body is genuinely still rising. A single FIXED lookahead is wrong either
    # way: too short and it re-hits the same tie; too long and it overshoots a
    # fast body's (the Moon's, ~13 deg/day) genuine short-timescale reversal.
    # So look ahead ADAPTIVELY, one sample at a time, until the value actually
    # differs from the start -- the minimum gap that clears the rounding noise,
    # separately for whichever body/instant is being asked about. Capped at 6h
    # so a body that is (rare, if ever) perfectly flat for longer doesn't walk
    # off toward the far end of the series.
    _AYANA_MAX_LOOKAHEAD_MIN = 360.0

    def _next_differing(k, which):   # which: 1=sun, 2=moon (index into H's tuple)
        v0 = H[k][which]
        idx = k
        while idx < n - 1:
            idx += 1
            if H[idx][which] != v0:
                return H[idx][which]
            if (H[idx][0] - H[k][0]).total_seconds() / 60.0 > _AYANA_MAX_LOOKAHEAD_MIN:
                break
        return H[idx][which]

    def sun_n(i):   # next DIFFERING sun dec (for ayana; see _next_differing above)
        return _next_differing(i, 1)

    def moon_n(i):
        return _next_differing(i, 2)

    # Classify a single instant from both bodies' gola + ayana.
    def cls(k):
        sg, mg = _gola(H[k][1]), _gola(H[k][2])
        sa, ma = _ayana(H[k][1], sun_n(k)), _ayana(H[k][2], moon_n(k))
        if sg == mg and sa != ma:
            return "vyatipata"           # eka gola + bhinna ayana
        if sg != mg and sa == ma:
            return "vaidhriti"           # bhinna gola + eka ayana
        return None                      # eka+eka / bhinna+bhinna -> no clean type

    def _rows(lo, hi):
        # hourly worked-table rows: signed sun/moon dec + their |difference| (arcsec)
        return [{"t": iso(H[k][0]), "sun": int(round(H[k][1])),
                 "moon": int(round(H[k][2])), "diff": int(round(ag(k)))}
                for k in range(max(lo, 0), min(hi, n - 1) + 1)]

    def build_math(i_, j_, mi_, sparsha, madhya, moksha):
        """Worked steps in the hand method: hourly diff table + 3 interpolations.
        Each phase carries the two bracketing hours' |diff| (d0,d1) and the result;
        the frontend renders the same DMS arithmetic (− 32', ÷ per-hour, etc.)."""
        return {
            "bimba": int(round(thr(mi_))),
            "rows": _rows(i_ - 1, j_ + 1),
            "start": {"t0": iso(H[i_ - 1][0]), "d0": int(round(ag(i_ - 1))),
                      "t1": iso(H[i_][0]), "d1": int(round(ag(i_))), "result": iso(sparsha)},
            "middle": {"t0": iso(H[mi_][0]), "d0": int(round(abs(g(mi_)))),
                       "t1": iso(H[mi_ + 1][0]), "d1": int(round(abs(g(mi_ + 1)))),
                       "result": iso(madhya)},
            "stop": ({"t0": iso(H[j_][0]), "d0": int(round(ag(j_))),
                      "t1": iso(H[j_ + 1][0]), "d1": int(round(ag(j_ + 1))),
                      "result": iso(moksha)} if moksha is not None else None),
        }

    events: list[dict] = []
    crossings = 0
    last_md = None          # datetime of the previous emitted pāta's madhya
    last_base = None        # "vyatipata"/"vaidhriti" of the previous emitted pāta
    i = 1
    while i < n:
        # window opens when |gap| falls to within the bimba
        if ag(i - 1) > thr(i - 1) and ag(i) <= thr(i):
            crossings += 1
            i0 = i - 1                       # last point outside, going in
            j = i
            while j < n - 1 and ag(j + 1) <= thr(j + 1):
                if (H[j + 1][0] - H[i0][0]).total_seconds() / 3600.0 > MAX_EVENT_HOURS:
                    break                    # cap the window at 12h
                j += 1
            # zero-crossings (krānti-sāmya) inside [i0 .. j]
            zeros = [k for k in range(i0, min(j + 1, n - 1))
                     if (g(k) >= 0 and g(k + 1) < 0) or (g(k) <= 0 and g(k + 1) > 0)]
            if not zeros:
                # No krānti-sāmya: |sun| and |moon| approach within the bimba (32')
                # but never become equal. If the configuration still forms a valid
                # pāta type, the pāta "seems due" yet does not occur -> పాతాభావం.
                mp = min(range(i0, j + 1), key=ag)       # closest approach
                pa_type = cls(mp)
                if pa_type is not None:
                    sparsha = edge_time(i - 1, i)
                    moksha = edge_time(j, j + 1) if j < n - 1 else None
                    nx = min(mp + 1, n - 1)
                    base_label = {"vyatipata": "Vyatipata", "vaidhriti": "Vaidhriti"}[pa_type]
                    events.append({
                        "index": len(events) + 1,
                        "classification": f"Pataabhava ({base_label})",
                        "kind": "pataabhava",
                        "base": pa_type,
                        "base_end": None,
                        "gola": "Eka Gola" if (_gola(H[mp][1]) == _gola(H[mp][2])) else "Bhinna Gola",
                        "gola_sandhi": False,
                        "reason": {"body": "approach", "no_samya": True, "min_gap": int(round(ag(mp)))},
                        "sun": _state(H[mp][1], sun_n(mp)),
                        "moon": _state(H[mp][2], moon_n(mp)),
                        "sparsha": iso(sparsha),
                        "madhya": iso(H[mp][0]),
                        "moksha": iso(moksha) if moksha is not None else None,
                        # moksha is None only when the window is still open at the last
                        # data point — i.e. the next day's data isn't available.
                        "moksha_no_data": moksha is None and j >= n - 1,
                        "math": {
                            "bimba": int(round(thr(mp))),
                            "no_samya": True,
                            "rows": _rows(i - 1, j + 1),
                            "start": {"t0": iso(H[i - 1][0]), "d0": int(round(ag(i - 1))),
                                      "t1": iso(H[i][0]), "d1": int(round(ag(i))), "result": iso(sparsha)},
                            "closest": {"t": iso(H[mp][0]), "diff": int(round(ag(mp)))},
                            "stop": ({"t0": iso(H[j][0]), "d0": int(round(ag(j))),
                                      "t1": iso(H[j + 1][0]), "d1": int(round(ag(j + 1))),
                                      "result": iso(moksha)} if j < n - 1 else None),
                        },
                    })
                i = j + 1
                continue

            # The pāta TYPE is read AT the krānti-sāmya (per the hand method), using the
            # zero-crossing that yields a valid type. (i0 lies just outside the window and
            # may still hold the pre-crossing "neither" config, so it must not classify.)
            valid_zeros = [z for z in zeros if cls(z) is not None]
            mi = valid_zeros[0] if valid_zeros else zeros[-1]
            madhya = interpolate_time(H[mi][0], H[mi + 1][0], g(mi), g(mi + 1), TARGET_MADHYA)
            same_gola = _gola(H[mi][1]) == _gola(H[mi][2])

            # Whether the registered type actually changes somewhere across the window is
            # answered by classifying EVERY in-window sample (i..j), not just the two
            # edges: a transition (or a spurious one-sample wobble) could sit anywhere in
            # between, and comparing only the edges can both miss a real one (if it
            # reverses back before j) and manufacture a fake one (if only an edge sample
            # is noisy). i0 lies just outside the 32' window and is excluded.
            # If the window was truncated because the SOURCE DATA ran out (moksha_no_data,
            # j == n-1) rather than because the gap actually widened back past the bimba,
            # that final sample has no later point to read its own ayana from -- both
            # bodies default-tie there, which can look like agreement (or a flip) by pure
            # coincidence rather than a real reading. Drop it from the scan in that case.
            scan_hi = j - 1 if j >= n - 1 and j > i else j
            scan = [(k, cls(k)) for k in range(i, scan_hi + 1)]
            resolved = [(k, c) for k, c in scan if c is not None]
            distinct_types = []
            for _, c in resolved:
                if not distinct_types or distinct_types[-1] != c:
                    distinct_types.append(c)
            changed = len(distinct_types) > 1

            # Which field actually flipped, for the UI's "reason" -- read at the window's
            # edges, which is almost always where a genuine transition shows up.
            s_g0, s_g1 = _gola(H[i][1]), _gola(H[j][1])
            m_g0, m_g1 = _gola(H[i][2]), _gola(H[j][2])
            s_a0, s_a1 = _ayana(H[i][1], sun_n(i)), _ayana(H[j][1], sun_n(j))
            m_a0, m_a1 = _ayana(H[i][2], moon_n(i)), _ayana(H[j][2], moon_n(j))

            kind = None
            base = None
            base_end = None
            reason = None

            if resolved:
                # a real pāta sits somewhere in this window; read the label at the
                # krānti-sāmya itself when that resolves cleanly, else the nearest
                # sample that does.
                base = cls(mi) if cls(mi) is not None else resolved[0][1]
                if changed:
                    # the registered type changes mid-event -> Sāmānya
                    kind = "samanya"
                    base_end = next((c for c in distinct_types if c != base), distinct_types[-1])
                    if m_g0 != m_g1:
                        reason = {"body": "moon", "field": "gola", "from": m_g0, "to": m_g1, "after_madhya": True}
                    elif m_a0 != m_a1:
                        reason = {"body": "moon", "field": "ayana", "from": m_a0, "to": m_a1, "after_madhya": True}
                    elif s_g0 != s_g1:
                        reason = {"body": "sun", "field": "gola", "from": s_g0, "to": s_g1, "after_madhya": True}
                    else:
                        reason = {"body": "sun", "field": "ayana", "from": s_a0, "to": s_a1, "after_madhya": True}
                elif (last_base is not None and base == last_base and last_md is not None
                      and (madhya - last_md).total_seconds() / 86400.0 < 3.0):
                    pass                         # same pāta detected twice (adjacent windows) -> skip
                else:
                    kind = base                  # real pāta (consecutive same-type patas do occur near solstices)
            else:
                # krānti-sāmya occurs but the config is "neither". At the Sun's own ayana
                # turn (solstice, |dec| ~ 23.4°), a pāta is due yet absent -> పాతాభావం.
                # Elsewhere a "neither" sāmya is just the partner crossing (not a pāta).
                due = last_md is None or (madhya - last_md).total_seconds() / 86400.0 >= 11.0
                if last_base is not None and due and abs(H[mi][1]) > 23 * 3600:
                    kind = "pataabhava"
                    base = "vyatipata" if last_base == "vaidhriti" else "vaidhriti"
                    reason = {"body": "sun", "config": ("eka_eka" if same_gola else "bhinna_bhinna"),
                              "turn": "solstice"}

            if kind is not None:
                sparsha = edge_time(i - 1, i)
                moksha = edge_time(j, j + 1) if j < n - 1 else None
                # worked steps in the hand method (hourly diff table + interpolations)
                math = build_math(i, j, mi, sparsha, madhya, moksha)
                base_label = {"vyatipata": "Vyatipata", "vaidhriti": "Vaidhriti"}[base]
                if kind == "pataabhava":
                    classification = f"Pataabhava ({base_label})"
                elif kind == "samanya":
                    classification = f"Samanya {base_label} Pata"
                else:
                    classification = f"{base_label} Pata"

                events.append({
                    "index": len(events) + 1,
                    "classification": classification,
                    "kind": kind,
                    "base": base,
                    "base_end": base_end,
                    "gola": "Eka Gola" if same_gola else "Bhinna Gola",
                    "gola_sandhi": kind == "samanya",
                    "reason": reason,
                    "math": math,
                    "sun": _state(H[mi][1], sun_n(mi)),
                    "moon": _state(H[mi][2], moon_n(mi)),
                    "sparsha": iso(sparsha),
                    "madhya": iso(madhya),
                    "moksha": iso(moksha) if moksha is not None else None,
                    # moksha is None only when the window is still open at the last
                    # data point — i.e. the next day's data isn't available.
                    "moksha_no_data": moksha is None and j >= n - 1,
                })
                last_md, last_base = madhya, base
            i = j + 1
        else:
            i += 1

    coverage = {
        "start": iso(H[0][0]),
        "end": iso(H[-1][0]),
        "rows": int(n),
        "zero_crossings_scanned": crossings,
        "timezone": "UT (UTC); convert to local mean time downstream",
        "delta_t_sec": _effective_delta_t(apply_dt, source),
        "time_basis": _time_basis(source),
        "bimba_mode": "true_discs" if true_bimba else "fixed_32",
        "bimba_file": _ANG_DIAM_CSV.name if true_bimba else None,
        "observer_mode": "topocentric" if topo else "geocentric",
        "observer": ({"lat_deg": obs_lat, "lon_deg": obs_lon} if topo else None),
        "declination_source": source,
        "declination_file": (_DECL_1MIN_FILE.name if source == "horizons_1min"
                             else _DECL_30MIN_FILE.name if source == "horizons_30min"
                             else _DECL_XLSX_FILES[source].name
                             if source in _DECL_XLSX_FILES
                             else f"{_POS_FILE.name} (Sun) + {_MOON_PDF.name} (Moon)"),
    }
    return {"coverage": coverage, "count": len(events), "events": events}


@lru_cache(maxsize=32)
def _cached_events(interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                   topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78,
                   source: str = DEFAULT_DEC_SOURCE) -> dict:
    return compute_pata_events(interp=interp, apply_dt=apply_dt, true_bimba=true_bimba,
                               topo=topo, obs_lat=obs_lat, obs_lon=obs_lon, source=source)


def get_pata_events(use_cache: bool = True, interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                    topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78,
                    source: str = DEFAULT_DEC_SOURCE) -> dict:
    """Public accessor. Results are cached per (interpolation, ΔT, bimba, observer, source) mode.

    interp: "cubic" (smooth Catmull-Rom through the surrounding daily points,
            ~1 min accurate near the solstices, default) or "linear" (straight-line
            between days — simpler, but mistimes the krānti-sāmya by up to ~1h
            near a solstice). Only affects daily-only sources; the real-sampled
            horizons_30min/horizons_1min sources ignore it.
    apply_dt: True applies ΔT (TT→UT) to the Moon; False treats TT=UT.
    true_bimba: True sizes the contact window with the day's actual Sun+Moon discs
                (Horizons angular diameters); False uses the flat 32'.
    topo: True applies diurnal parallax for the observer at (obs_lat, obs_lon) —
          the Moon's declination as actually seen from that place; False geocentric.
    source: which declination dataset to use — "pos_pdf" (default), "ours_xlsx",
            "horizons_xlsx", "horizons_30min", or "horizons_1min".
    """
    interp = "linear" if interp == "linear" else "cubic"
    obs_lat, obs_lon = round(float(obs_lat), 4), round(float(obs_lon), 4)
    source = source if source in VALID_DEC_SOURCES else DEFAULT_DEC_SOURCE
    return (_cached_events(interp, apply_dt, true_bimba, topo, obs_lat, obs_lon, source) if use_cache
            else compute_pata_events(interp=interp, apply_dt=apply_dt, true_bimba=true_bimba,
                                     topo=topo, obs_lat=obs_lat, obs_lon=obs_lon, source=source))


def compute_pata_series(interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                        topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78,
                        source: str = DEFAULT_DEC_SOURCE) -> dict:
    """Raw declination series for the Author review view.

    - daily : one [date, sun_arcsec, moon_arcsec] per day (the day's first sample)
    - hourly: every [ISO-minute, sun_arcsec, moon_arcsec] the engine uses
    - event_days: {date: [{index, kind, base, role}]} where role is sparsha/madhya/moksha
    """
    H = _hourly_series(interp, apply_dt=apply_dt, source=source)
    if topo:
        H = _apply_topocentric(H, obs_lat, obs_lon)
    hr = _read_hourly(_HOURLY_FILE) if USE_HOURLY_FILE else []
    cutoff = hr[-1][0].strftime("%Y-%m-%d") if hr else None
    # Every row is UT; the daily value is sampled at 00:00 UT.
    daily: dict[str, list] = {}
    firstseen: dict[str, list] = {}
    hourly: list = []
    for t, s, m in H:
        si, mi = int(round(s)), int(round(m))
        d = t.strftime("%Y-%m-%d")
        hhmm = t.strftime("%H:%M")
        hourly.append([f"{d}T{hhmm}", si, mi])
        anchor = "00:00"
        firstseen.setdefault(d, [d, hhmm, si, mi])
        if hhmm == anchor:
            daily[d] = [d, hhmm, si, mi]
    for d, row in firstseen.items():
        daily.setdefault(d, row)
    daily_list = [daily[d] for d in sorted(daily)]

    event_days: dict[str, list] = {}
    for e in get_pata_events(interp=interp, apply_dt=apply_dt, true_bimba=true_bimba,
                             topo=topo, obs_lat=obs_lat, obs_lon=obs_lon, source=source)["events"]:
        for role in ("sparsha", "madhya", "moksha"):
            v = e.get(role)
            if v:
                event_days.setdefault(v[:10], []).append(
                    {"index": e["index"], "kind": e["kind"], "base": e.get("base"), "role": role})

    # `cutoff` (computed above) is the last REAL measured hourly date; interpolation
    # (linear/cubic) only applies to dates AFTER it.
    return {"daily": daily_list, "hourly": hourly, "event_days": event_days,
            "count": len(daily_list), "interp": interp, "hourly_cutoff": cutoff,
            "delta_t_sec": DELTA_T_SEC if apply_dt else 0.0}


@lru_cache(maxsize=32)
def _cached_series(interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                   topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78,
                   source: str = DEFAULT_DEC_SOURCE) -> dict:
    return compute_pata_series(interp=interp, apply_dt=apply_dt, true_bimba=true_bimba,
                               topo=topo, obs_lat=obs_lat, obs_lon=obs_lon, source=source)


def get_pata_series(use_cache: bool = True, interp: str = "cubic", apply_dt: bool = True, true_bimba: bool = False,
                    topo: bool = False, obs_lat: float = 17.0, obs_lon: float = 81.78,
                    source: str = DEFAULT_DEC_SOURCE) -> dict:
    interp = "linear" if interp == "linear" else "cubic"
    obs_lat, obs_lon = round(float(obs_lat), 4), round(float(obs_lon), 4)
    source = source if source in VALID_DEC_SOURCES else DEFAULT_DEC_SOURCE
    return (_cached_series(interp, apply_dt, true_bimba, topo, obs_lat, obs_lon, source) if use_cache
            else compute_pata_series(interp=interp, apply_dt=apply_dt, true_bimba=true_bimba,
                                     topo=topo, obs_lat=obs_lat, obs_lon=obs_lon, source=source))
