"""
Lagna (ascendant) period engine — how long each Nirayana Rasi holds the
ascendant at a given location, for a `method` toggle of "analytic" (closed-form
GAST/nutation, `core/utils/sidereal.py`) vs "skyfield" (JPL DE421 + IAU2006/2000A,
`core/skyfield_provider.py`). Only the GAST/obliquity source differs between the
two methods — the ascendant formula and Rasi-boundary-crossing detection below
are one shared code path, so the two methods are a true apples-to-apples check.

All output timestamps are UTC; localization is left to the caller/client, same
convention as pata_engine.py.
"""

from __future__ import annotations

import math
from datetime import date as _date, datetime, timedelta

from .calculations.planetary_transits import RASHI_NAMES

_STEP_MINUTES = 1
_BUFFER_HOURS = 3
VALID_METHODS = ("analytic", "skyfield")


def _ascendant_longitude(gast_deg: float, lat_deg: float, lon_deg: float, obliquity_deg: float) -> float:
    """Tropical ecliptic longitude of the ascendant (the ecliptic point on the
    eastern horizon), given GAST, observer lat/lon (deg, east +), and the
    ecliptic's true obliquity.

    RAMC (= local apparent sidereal time, deg) fixes the ascendant up to a
    homogeneous linear relation between sin(lambda)/cos(lambda) that also
    admits the Descendant (exactly 180 deg away — Asc/Desc are always
    opposite ecliptic longitudes, since horizon and ecliptic are great
    circles meeting at two antipodal points). Picking the correct branch
    (not just the correct tangent ratio) was verified against the
    obliquity=0 case, where the ascendant of a delta=0 point is known
    independently to be RAMC+90 deg (points on the equator always rise at
    hour angle -90 deg): asc = atan2(cos(RAMC), -D), D = sin(RAMC)cos(eps)
    + tan(phi)sin(eps). Using atan2(-cos(RAMC), D) instead silently returns
    the Descendant.
    """
    ramc = math.radians((gast_deg + lon_deg) % 360.0)
    eps = math.radians(obliquity_deg)
    phi = math.radians(lat_deg)
    D = math.sin(ramc) * math.cos(eps) + math.tan(phi) * math.sin(eps)
    return math.degrees(math.atan2(math.cos(ramc), -D)) % 360.0


def _build_grid(target_date: _date) -> list[datetime]:
    day_start = datetime(target_date.year, target_date.month, target_date.day)
    start = day_start - timedelta(hours=_BUFFER_HOURS)
    end = day_start + timedelta(hours=24 + _BUFFER_HOURS)
    n_steps = int((end - start).total_seconds() // (60 * _STEP_MINUTES)) + 1
    return [start + timedelta(minutes=_STEP_MINUTES * i) for i in range(n_steps)]


def _unwrap_deg(values: list[float]) -> list[float]:
    """Cumulative-unwrap a sequence that increases monotonically mod 360 (the
    ascendant sweeps the full ecliptic once per sidereal day) so boundary
    crossings can be found without handling the 360->0 wrap at every step."""
    out = [values[0]]
    for v in values[1:]:
        prev = out[-1]
        diff = (v - prev) % 360.0
        out.append(prev + diff)
    return out


def _lambda_series(t_grid: list[datetime], lat_deg: float, lon_deg: float, method: str) -> list[float]:
    if method == "skyfield":
        from .skyfield_provider import gast_and_obliquity as _sky_gast_and_obliquity
        gast_list, eps_list = _sky_gast_and_obliquity(t_grid)
    elif method == "analytic":
        from .utils.sidereal import gast_and_obliquity as _an_gast_and_obliquity
        gast_list, eps_list = [], []
        for t in t_grid:
            g, e = _an_gast_and_obliquity(t)
            gast_list.append(g)
            eps_list.append(e)
    else:
        raise ValueError(f"Unknown Lagna method: {method!r} (expected one of {VALID_METHODS})")
    return [_ascendant_longitude(g, lat_deg, lon_deg, e) for g, e in zip(gast_list, eps_list)]


def get_lagna_periods(
    target_date: _date,
    lat_deg: float,
    lon_deg: float,
    ayanamsha_deg: float,
    method: str = "analytic",
) -> list[dict]:
    """Rasi (Lagna) periods overlapping `target_date` (UTC calendar day) for an
    observer at lat_deg/lon_deg (deg, east +). Each period's start/end are the
    exact instants the ascendant crosses a 30 deg Nirayana boundary, found by
    linear interpolation on a 1-minute grid — the same fine-grid +
    linear-crossing style as pata_engine.py / compute_all_transits, rather than
    iterative bisection.
    """
    if method not in VALID_METHODS:
        raise ValueError(f"Unknown Lagna method: {method!r} (expected one of {VALID_METHODS})")

    t_grid = _build_grid(target_date)
    lam = _lambda_series(t_grid, lat_deg, lon_deg, method)
    unwrapped = _unwrap_deg(lam)
    nir = [v - ayanamsha_deg for v in unwrapped]  # continuous Nirayana longitude

    crossings: list[tuple[datetime, int]] = []
    for i in range(1, len(nir)):
        n0, n1 = nir[i - 1], nir[i]
        b = math.floor(n0 / 30.0) * 30.0 + 30.0
        while b <= n1:
            frac = (b - n0) / (n1 - n0)
            t_cross = t_grid[i - 1] + (t_grid[i] - t_grid[i - 1]) * frac
            rasi_no = int(round(b / 30.0)) % 12
            crossings.append((t_cross, rasi_no))
            b += 30.0

    day_start = datetime(target_date.year, target_date.month, target_date.day)
    day_end = day_start + timedelta(days=1)

    periods = []
    for i in range(len(crossings) - 1):
        start_t, rasi_no = crossings[i]
        end_t, _ = crossings[i + 1]
        if end_t < day_start or start_t > day_end:
            continue
        periods.append({
            "rasi_no": rasi_no,
            "rasi_name": RASHI_NAMES[rasi_no],
            "start_utc": start_t.isoformat() + "Z",
            "end_utc": end_t.isoformat() + "Z",
            "duration_minutes": round((end_t - start_t).total_seconds() / 60.0, 3),
        })
    return periods
