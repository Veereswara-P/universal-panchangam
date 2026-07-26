"""
Sidereal time / nutation / obliquity — closed-form (no ephemeris file needed).

GMST: IAU 1982 (Meeus, *Astronomical Algorithms* ch. 12) — lifted out of
pata_engine.py's `_gmst_deg`, which now imports it from here.

Nutation (Δψ, Δε) and mean obliquity: Meeus ch. 22's compact "low precision"
series — a handful of dominant terms in the Moon's node (Ω), the Sun's mean
longitude (L), and the Moon's mean longitude (L'). Documented accuracy ~0.5"
in Δψ, ~0.1" in Δε. This is the "analytic" Lagna backend; the Skyfield
backend (IAU2006/2000A) is the reference-grade cross-check for it, so this
series does not need to chase higher precision.
"""

from __future__ import annotations

import math
from datetime import datetime

_J2000 = datetime(2000, 1, 1, 12)


def julian_date(t: datetime) -> float:
    return 2451545.0 + (t - _J2000).total_seconds() / 86400.0


def julian_centuries(t: datetime) -> float:
    return (julian_date(t) - 2451545.0) / 36525.0


def gmst_deg(t: datetime) -> float:
    """Greenwich mean sidereal time in degrees (IAU 1982; Meeus 12.4)."""
    jd = julian_date(t)
    T = (jd - 2451545.0) / 36525.0
    g = (280.46061837 + 360.98564736629 * (jd - 2451545.0)
         + 0.000387933 * T * T - T * T * T / 38710000.0)
    return g % 360.0


def mean_obliquity_deg(t: datetime) -> float:
    """Mean obliquity of the ecliptic, degrees (Meeus 22.2, IAU 1980 polynomial)."""
    T = julian_centuries(t)
    seconds = 21.448 - 46.8150 * T - 0.00059 * T * T + 0.001813 * T ** 3
    return 23.0 + 26.0 / 60.0 + seconds / 3600.0


def nutation_deg(t: datetime) -> tuple[float, float]:
    """(Δψ, Δε) in degrees — Meeus ch. 22 low-precision series."""
    T = julian_centuries(t)
    omega = math.radians((125.04452 - 1934.136261 * T) % 360.0)
    L = math.radians((280.4665 + 36000.7698 * T) % 360.0)
    Lp = math.radians((218.3165 + 481267.8813 * T) % 360.0)

    dpsi_arcsec = (-17.20 * math.sin(omega) - 1.32 * math.sin(2 * L)
                   - 0.23 * math.sin(2 * Lp) + 0.21 * math.sin(2 * omega))
    deps_arcsec = (9.20 * math.cos(omega) + 0.57 * math.cos(2 * L)
                   + 0.10 * math.cos(2 * Lp) - 0.09 * math.cos(2 * omega))
    return dpsi_arcsec / 3600.0, deps_arcsec / 3600.0


def gast_and_obliquity(t: datetime) -> tuple[float, float]:
    """Greenwich Apparent Sidereal Time (deg) and true obliquity (deg) at t."""
    dpsi_deg, deps_deg = nutation_deg(t)
    eps_true = mean_obliquity_deg(t) + deps_deg
    eq_of_equinoxes = dpsi_deg * math.cos(math.radians(eps_true))
    gast = (gmst_deg(t) + eq_of_equinoxes) % 360.0
    return gast, eps_true
