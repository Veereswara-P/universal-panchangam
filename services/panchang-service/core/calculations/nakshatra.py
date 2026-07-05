import math
from datetime import datetime, timedelta

NAKSHATRA_NAMES = [
    "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
    "Punarvasu", "Pushya", "Ashlesha",
    "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra",
    "Swati", "Vishakha", "Anuradha", "Jyeshtha",
    "Moola", "Purva Ashadha", "Uttara Ashadha", "Shravana",
    "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"
]

def get_nakshatra_name(nakshatra_no: int) -> str:
    """Returns the Nakshatra name for a given number (1-27)."""
    return NAKSHATRA_NAMES[(nakshatra_no - 1) % 27]


# ── Pada (Quarter) Transits ────────────────────────────────────────────────────
_PADA_SIZE_DEG = 360.0 / 108.0  # 3.3333° per Pada (27 Nakshatras × 4 Padas)

# Longitudes after the first nakṣatra: subtract tiny epsilon so exact multiples of pada size
# map to the *previous* pada (inclusive right end / table convention at 13°20′, 200°, etc.).
_PADA_BOUNDARY_EPS_DEG = 1e-9

# First nakṣatra (Aśvinī) spans [0, 4·pada); use strict half-open indexing here only so 3°20′
# (one pada) is the *start* of Aśvinī pāda 2, not the closing of pāda 1.
_FIRST_NAKSH_END_DEG = 4 * _PADA_SIZE_DEG


def lon_to_total_pada_index(longitude_deg: float) -> int:
    """Which of the 108 padas (0..107) contains ``longitude_deg`` on [0, 360)."""
    x = math.fmod(float(longitude_deg), 360.0)
    if x < 0:
        x += 360.0
    p = _PADA_SIZE_DEG
    if x < _FIRST_NAKSH_END_DEG - 1e-12:
        idx = int(math.floor(x / p + 1e-12))
    else:
        adj = max(0.0, x - _PADA_BOUNDARY_EPS_DEG)
        idx = int(math.floor(adj / p))
    return min(107, max(0, idx))


def get_nakshatra_pada(nirayana_longitude: float) -> str:
    """
    Returns 'NakshatraName Pada N' for a given Nirayana (sidereal) longitude.
    Each Nakshatra = 13.333°, each Pada = 3.333°.
    """
    total_padas = lon_to_total_pada_index(nirayana_longitude)
    nak_idx = min(max(total_padas // 4, 0), 26)
    pada_no = (total_padas % 4) + 1
    return f"{NAKSHATRA_NAMES[nak_idx]} Pada {pada_no}"


def find_pada_transits(
    planet_name: str,
    today_long: float,
    tomorrow_long: float,
    sunrise_str: str
) -> list[str]:
    """
    Detects ALL Nakshatra Pada boundary crossings (every 3.333°) within a 24-hour window.

    Handles both direct and retrograde motion via linear interpolation.
    Transit time is expressed relative to the 24-hr clock starting at midnight (00:00).

    Args:
        planet_name    : Display name of the planet (e.g. "Ravi", "Shani")
        today_long     : Nirayana longitude at midnight today (degrees)
        tomorrow_long  : Nirayana longitude at midnight tomorrow (degrees)
        sunrise_str    : Sunrise time string "HH:MM" (used as base for output clock)
    """
    transits = []

    diff = tomorrow_long - today_long
    if diff == 0:
        return []

    direct = diff > 0
    lo = min(today_long, tomorrow_long)
    hi = max(today_long, tomorrow_long)

    first_idx = int(lo / _PADA_SIZE_DEG) + 1
    last_idx  = int(hi / _PADA_SIZE_DEG)

    sh, sm = map(int, sunrise_str.split(':'))
    base = datetime(2027, 1, 1, 0, 0)  # midnight as reference

    probe_delta = 0.001 if direct else -0.001

    for idx in range(first_idx, last_idx + 1):
        boundary = idx * _PADA_SIZE_DEG
        if not (lo < boundary <= hi):
            continue
        fraction = (boundary - today_long) / diff
        if 0.0 <= fraction <= 1.0:
            transit_time = base + timedelta(hours=fraction * 24.0)
            direction = "" if direct else " ℞"  # retrograde symbol
            pada_name = get_nakshatra_pada(boundary + probe_delta)
            transits.append(
                f"{planet_name}{direction} → {pada_name} at {transit_time.strftime('%H:%M')}"
            )

    return transits
