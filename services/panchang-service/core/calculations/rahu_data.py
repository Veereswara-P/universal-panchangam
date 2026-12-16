"""Nirāyaṇa (Chitra Pakṣa) True & Mean Rāhu feed.

Reads ``Docs/Data/RAHU.txt`` (built by ``scripts/build_rahu_data.py`` from the
transcribed "true rahu mean rahu 1949 SE" PDF). This is the lunar-node ephemeris
the GLONPT/POS streams never carried, so it replaces the analytic Meeus mean-node
fallback in ``planetary_transits`` whenever the requested date is in range.

Values are NIRĀYAṆA longitude in decimal degrees, tabulated daily at 00:00 UT.
Ketu is not stored — derive it as ``(rāhu + 180) mod 360``.
"""

from __future__ import annotations

from datetime import date
from functools import lru_cache
from pathlib import Path

# core/calculations/rahu_data.py -> parents[4] == project root (…/project1)
_DOCS_DATA = Path(__file__).resolve().parents[4] / "Docs" / "Data"
_RAHU_FILE = _DOCS_DATA / "RAHU.txt"


@lru_cache(maxsize=1)
def _table() -> dict[date, tuple[float, float]]:
    """date -> (true_nirayana_deg, mean_nirayana_deg). Empty if the file is absent."""
    out: dict[date, tuple[float, float]] = {}
    if not _RAHU_FILE.exists():
        return out
    with open(_RAHU_FILE, encoding="utf-8", errors="replace") as fh:
        for ln in fh:
            s = ln.strip()
            if not s or s.startswith("#"):
                continue
            parts = s.split(",")
            if len(parts) < 6:
                continue
            try:
                y, mo, d = int(parts[0]), int(parts[1]), int(parts[2])
                true_deg, mean_deg = float(parts[4]), float(parts[5])
            except ValueError:
                continue
            out[date(y, mo, d)] = (true_deg % 360.0, mean_deg % 360.0)
    return out


def has_data() -> bool:
    return bool(_table())


def data_range() -> tuple[date, date] | None:
    t = _table()
    if not t:
        return None
    keys = sorted(t)
    return keys[0], keys[-1]


def get_true_mean(d: date) -> tuple[float, float] | None:
    """Tabulated (true, mean) Nirāyaṇa Rāhu at 00:00 UT for ``d``, or None if absent."""
    return _table().get(d)


def rahu_at_sunrise(
    target_date: date,
    tomorrow_date: date,
    sunrise_hour_local: float,
    tz_offset_hours: float = 5.5,
) -> dict[str, float | bool] | None:
    """True & mean Nirāyaṇa Rāhu interpolated to local sunrise, plus retrograde flag.

    The table is stamped at 00:00 UT; sunrise is local clock time (UT + tz_offset_hours).
    The node creeps <0.25°/day, so a linear interpolation against the UT hour is ample.
    Returns None when either day is outside the tabulated range (caller falls back
    to the analytic mean node).
    """
    today = get_true_mean(target_date)
    tomorrow = get_true_mean(tomorrow_date)
    if today is None:
        return None

    ut_frac = max(0.0, min(1.0, (sunrise_hour_local - tz_offset_hours) / 24.0))

    if tomorrow is None:
        true_sr, mean_sr = today
        d_true = 0.0
    else:
        # short-arc deltas (values sit ~273–296°, no wrap; keep wrap-safe anyway)
        d_true = ((tomorrow[0] - today[0] + 180.0) % 360.0) - 180.0
        d_mean = ((tomorrow[1] - today[1] + 180.0) % 360.0) - 180.0
        true_sr = (today[0] + d_true * ut_frac) % 360.0
        mean_sr = (today[1] + d_mean * ut_frac) % 360.0

    return {
        "true": true_sr,
        "mean": mean_sr,
        "retro": d_true < 0.0,  # true node is mostly retrograde but briefly direct
    }
