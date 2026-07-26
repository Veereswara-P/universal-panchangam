"""
Skyfield-backed sidereal time / obliquity provider — the reference-grade
cross-check for core/utils/sidereal.py's closed-form analytic approximation.

No planetary ephemeris kernel (.bsp) is needed here: GAST, nutation, and
obliquity are pure Earth-orientation quantities Skyfield computes from its
built-in IAU2000/2006 model plus its bundled leap-second/deltaT data — they
don't depend on Sun/Moon/planet positions. (The original plan assumed a
bundled de421.bsp kernel would be required; verified during implementation
that it isn't, so nothing is bundled under data/ for this provider.)

Import this module lazily (only when `method="skyfield"` is requested) so a
deployment that never installs `skyfield` can still serve the analytic method.
"""

from __future__ import annotations

from datetime import datetime, timezone

from skyfield import nutationlib
from skyfield.api import load

_ts = None


def _timescale():
    global _ts
    if _ts is None:
        _ts = load.timescale()
    return _ts


def gast_and_obliquity(t_grid: list[datetime]) -> tuple[list[float], list[float]]:
    """(gast_deg, true_obliquity_deg) for each instant in t_grid (naive UTC)."""
    ts = _timescale()
    aware = [t.replace(tzinfo=timezone.utc) for t in t_grid]
    sky_t = ts.from_datetimes(aware)

    gast_deg = (sky_t.gast * 15.0) % 360.0

    mean_ob_arcsec = nutationlib.mean_obliquity(sky_t.tdb)
    _dpsi_raw, deps_raw = nutationlib.iau2000b(sky_t.tt)  # tenths of a microarcsec
    true_ob_deg = (mean_ob_arcsec + deps_raw * 1e-7) / 3600.0

    return list(gast_deg), list(true_ob_deg)
