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
  Use the angular-distance method (not time midpoint) for accurate timing.
"""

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
        moon_sun_diff_start : (Moon_long - Sun_long) % 360 at midnight today
        moon_sun_diff_end   : Same value at midnight tomorrow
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
