"""
Karana Calculator
==================
There are 60 Karanas in a lunar month (2 per Tithi × 30 Tithis).

Structure:
  - Index 0           : Kimstughna  (fixed, only the 1st half of Tithi 1)
  - Indices 1 – 56    : 7 movable Karanas cycling 8 times
                        Bava, Balava, Kaulava, Taitila, Gara, Vanija, Vishti
  - Indices 57 – 59   : Sakuni, Chatushpada, Naga  (fixed, at end of month)

Timing:
  Each Karana = exactly half a Tithi in angular terms (6° of Moon-Sun separation).
  97AYSM longitudes are tabulated at 00:00 UT on each date (JD = ...5), so any
  interpolated UT hour must be shifted by the observer's timezone offset before
  windowing against the local Sāvana day [sunrise_h, 24 + next_sunrise_h).
"""

from __future__ import annotations

import math
from typing import Mapping

_MOVABLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"]
_FIXED_END = ["Sakuni", "Chatushpada", "Naga"]


def _karana_name(index: int) -> str:
    if index == 0:
        return "Kimstughna"
    if index >= 57:
        idx = min(index - 57, len(_FIXED_END) - 1)
        return _FIXED_END[idx]
    return _MOVABLE[(index - 1) % 7]


def compute_karanas_from_tithi(tithi_num: int) -> dict:
    """
    Returns the two Karana names for a given Tithi number (1-30).

    Karana 1 covers the first 6° of Moon-Sun separation within the Tithi.
    Karana 2 covers the next 6°.
    """
    k1 = (tithi_num * 2) - 2
    k2 = (tithi_num * 2) - 1
    return {
        "karana_1": _karana_name(k1),
        "karana_2": _karana_name(k2)
    }


def get_karana_timing(
    tithi_num: int,
    moon_sun_diff_start: float,
    moon_sun_diff_end: float
) -> dict:
    """
    Computes the exact Karana boundary time using angular interpolation.

    The first Karana of Tithi N ends when Moon-Sun diff = (N-1)*12 + 6 degrees.
    The second Karana ends when Moon-Sun diff = N*12 degrees (= Tithi end).

    Args:
        tithi_num           : Tithi number (1-30)
        moon_sun_diff_start : (Moon_long - Sun_long) % 360 at midnight UT today
        moon_sun_diff_end   : Same value at midnight UT tomorrow
        (The caller should ensure d_end > d_start by adding 360 if needed)

    Returns:
        {"karana_1_target_deg": float, "karana_2_target_deg": float}
        The caller uses linear interpolation: fraction = (target - start) / (end - start)
    """
    names = compute_karanas_from_tithi(tithi_num)
    return {
        "karana_1_name":       names["karana_1"],
        "karana_2_name":       names["karana_2"],
        "karana_1_target_deg": (tithi_num - 1) * 12 + 6,
        "karana_2_target_deg": tithi_num * 12,
    }


def interpolate_karana_hour(
    target_deg: float,
    d_today: float,
    d_tmrw_unwrapped: float,
) -> float | None:
    """
    Linearly interpolate the UT hour when Moon-Sun elongation reaches `target_deg`.

    Unwraps `target_deg` across the 360° -> 0° Amavasya boundary when `d_today` is near
    350°..359° and `d_tmrw_unwrapped` has crossed past 360° (without shifting targets that
    already ended shortly before `d_today` within the same cycle).
    """
    if d_tmrw_unwrapped <= d_today:
        return None
    wrapped = float(target_deg)
    while wrapped < d_today - 180.0:
        wrapped += 360.0
    fraction = (wrapped - d_today) / (d_tmrw_unwrapped - d_today)
    return fraction * 24.0


def _cubic_lagrange(u: float, ym1: float, y0: float, y1: float, y2: float) -> float:
    """Evaluate 4-point cubic Lagrange polynomial passing through (-1, ym1)..(2, y2)."""
    return (
        ym1 * (-u * (u - 1.0) * (u - 2.0) / 6.0)
        + y0 * ((u + 1.0) * (u - 1.0) * (u - 2.0) / 2.0)
        + y1 * (-(u + 1.0) * u * (u - 2.0) / 2.0)
        + y2 * ((u + 1.0) * u * (u - 1.0) / 6.0)
    )


def _solve_segment_fraction(
    target_deg: float,
    d0: float,
    d1: float,
    dm1: float | None = None,
    d2: float | None = None,
) -> float | None:
    """Return u in [0, 1) where unwrapped Moon-Sun elongation hits target_deg."""
    if d1 <= d0 or target_deg < d0 or target_deg >= d1:
        return None
    if dm1 is not None and d2 is not None:
        # Unwrap dm1 below d0 and d2 above d1 monotonically
        um1 = float(dm1)
        while um1 >= d0:
            um1 -= 360.0
        while um1 < d0 - 360.0:
            um1 += 360.0
        u2 = float(d2)
        while u2 <= d1:
            u2 += 360.0
        lo, hi = 0.0, 1.0
        for _ in range(40):
            mid = 0.5 * (lo + hi)
            if _cubic_lagrange(mid, um1, d0, d1, u2) < target_deg:
                lo = mid
            else:
                hi = mid
        return 0.5 * (lo + hi)
    return (target_deg - d0) / (d1 - d0)


def compute_savana_karanas(
    elongations_by_offset: Mapping[int, float | None],
    sunrise_h: float,
    next_sunrise_h: float,
    tz_offset_hours: float = 5.5,
) -> list[dict]:
    """Compute Karana boundaries falling inside the local Sāvana day [sunrise_h, 24 + next_sunrise_h).

    Args:
        elongations_by_offset: Map of day offset (-1, 0, 1, 2) relative to target_date ->
            (Moon_long - Sun_long) % 360 at 00:00 UT.
        sunrise_h: Today's sunrise in local decimal hours (e.g. 5.88 for 05:53 AM).
        next_sunrise_h: Tomorrow's sunrise in local decimal hours.
        tz_offset_hours: Observer UTC offset in hours (e.g. 5.5 for IST).

    Returns:
        List of dicts ``{"name": str, "end_h": float | None, "is_ahoratram": bool, "ends_today": bool}``
        sorted chronologically by ``end_h`` (today-relative local decimal hours).
    """
    window_end = 24.0 + next_sunrise_h
    events: list[dict] = []
    seen: set[tuple[str, int]] = set()

    for seg in (-1, 0, 1):
        seg_local_start = seg * 24.0 + tz_offset_hours
        seg_local_end = (seg + 1) * 24.0 + tz_offset_hours
        if seg_local_end <= sunrise_h or seg_local_start >= window_end:
            continue

        e0_raw = elongations_by_offset.get(seg)
        e1_raw = elongations_by_offset.get(seg + 1)
        if e0_raw is None or e1_raw is None:
            continue

        d0 = float(e0_raw) % 360.0
        d1 = float(e1_raw) % 360.0
        while d1 <= d0:
            d1 += 360.0

        dm1_raw = elongations_by_offset.get(seg - 1)
        d2_raw = elongations_by_offset.get(seg + 2)
        dm1 = float(dm1_raw) % 360.0 if dm1_raw is not None else None
        d2 = float(d2_raw) % 360.0 if d2_raw is not None else None

        m_start = math.ceil(d0 / 6.0)
        m_end = math.floor(d1 / 6.0)
        for m in range(m_start, m_end + 1):
            target_deg = m * 6.0
            u = _solve_segment_fraction(target_deg, d0, d1, dm1=dm1, d2=d2)
            if u is None:
                continue
            local_h = (seg + u) * 24.0 + tz_offset_hours
            if sunrise_h <= local_h < window_end:
                k_name = _karana_name((m - 1) % 60)
                dedup_key = (k_name, int(round(local_h * 60.0)))
                if dedup_key not in seen:
                    seen.add(dedup_key)
                    events.append({
                        "name": k_name,
                        "end_h": local_h,
                        "is_ahoratram": False,
                        "ends_today": True,
                    })

    events.sort(key=lambda item: item["end_h"])
    if events:
        return events

    # Fallback (dataset edge when bounding 00:00 UT sample is unavailable):
    # evaluate active Karana at sunrise using nearest available elongation.
    e0_raw = elongations_by_offset.get(0)
    if e0_raw is not None:
        d0 = float(e0_raw) % 360.0
        e1_raw = elongations_by_offset.get(1)
        if e1_raw is not None:
            d1 = float(e1_raw) % 360.0
            while d1 <= d0:
                d1 += 360.0
            u_sr = (sunrise_h - tz_offset_hours) / 24.0
            d_sr = (d0 + u_sr * (d1 - d0)) % 360.0
        else:
            d_sr = d0
        k_idx = int(d_sr // 6.0) % 60
        return [{
            "name": _karana_name(k_idx),
            "end_h": None,
            "is_ahoratram": True,
            "ends_today": False,
        }]

    return []
