from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Callable, Mapping, Any


@dataclass(frozen=True)
class UgadiResolution:
    ugadi_date: date | None
    note: str
    adhika_stub_hit: bool = False


_UGADI_CACHE: dict[tuple[int, float, float], UgadiResolution] = {}


def _cache_key(year: int, lat: float, lon: float) -> tuple[int, float, float]:
    return (year, round(lat, 4), round(lon, 4))


def get_cached_ugadi(year: int, lat: float, lon: float) -> UgadiResolution | None:
    return _UGADI_CACHE.get(_cache_key(year, lat, lon))


def set_cached_ugadi(year: int, lat: float, lon: float, res: UgadiResolution) -> None:
    _UGADI_CACHE[_cache_key(year, lat, lon)] = res


def _interp_angle(a: float, b: float, t: float) -> float:
    """Shortest-path interpolation for angles in degrees."""
    delta = ((b - a + 180.0) % 360.0) - 180.0
    return (a + delta * t) % 360.0


def _sun_nirayana_at_sunrise(aysm_today: Any, aysm_tomorrow: Any, sunrise_decimal: float) -> float:
    t = max(0.0, min(1.0, sunrise_decimal / 24.0))
    sun_trop = _interp_angle(float(aysm_today.coord_3_deg), float(aysm_tomorrow.coord_3_deg), t)
    ay = _interp_angle(float(aysm_today.coord_1_deg), float(aysm_tomorrow.coord_1_deg), t)
    return (sun_trop - ay) % 360.0


def _tithi_no_at_sunrise(aysm_today: Any, aysm_tomorrow: Any, sunrise_decimal: float) -> int:
    t = max(0.0, min(1.0, sunrise_decimal / 24.0))
    moon_trop = _interp_angle(float(aysm_today.coord_2_deg), float(aysm_tomorrow.coord_2_deg), t)
    sun_trop = _interp_angle(float(aysm_today.coord_3_deg), float(aysm_tomorrow.coord_3_deg), t)
    diff = (moon_trop - sun_trop) % 360.0
    return int(diff / 12.0) + 1


def _sun_in_mesha(aysm_today: Any) -> bool:
    sun_trop = float(aysm_today.coord_3_deg)
    ay = float(aysm_today.coord_1_deg)
    sun_nirayana = (sun_trop - ay) % 360.0
    return 0.0 <= sun_nirayana < 30.0


def _cheap_new_moon_signal(aysm_today: Any, aysm_tomorrow: Any) -> bool:
    d_today = (float(aysm_today.coord_2_deg) - float(aysm_today.coord_3_deg)) % 360.0
    d_tmrw = (float(aysm_tomorrow.coord_2_deg) - float(aysm_tomorrow.coord_3_deg)) % 360.0
    near = 18.0
    return d_today <= near or d_today >= 360.0 - near or d_tmrw <= near or d_tmrw >= 360.0 - near


def find_candidate_window(
    target_date: date,
    aysm_by_date: Mapping[date, Any],
    *,
    max_scan_days: int = 400,
) -> list[date] | None:
    """Phase 1: cheap scan (no sunrise) to locate a 2–3 day Ugadi window."""
    for i in range(max_scan_days + 1):
        d = target_date - timedelta(days=i)
        a_today = aysm_by_date.get(d)
        a_next = aysm_by_date.get(d + timedelta(days=1))
        if not a_today or not a_next:
            continue
        if not _sun_in_mesha(a_today):
            continue
        if not _cheap_new_moon_signal(a_today, a_next):
            continue
        window = [d - timedelta(days=1), d, d + timedelta(days=1)]
        return [wd for wd in window if wd in aysm_by_date]
    return None


def _adhika_chaitra_stub(tithi_no: int, sun_nirayana: float) -> bool:
    """Stub: mark possible adhika Chaitra when tithi=1 but Sun not in Meṣa."""
    if tithi_no == 1 and not (0.0 <= sun_nirayana < 30.0):
        return True
    return False


def resolve_ugadi_from_window(
    target_date: date,
    window_dates: list[date],
    aysm_by_date: Mapping[date, Any],
    sunrise_provider: Callable[[date], float | None],
) -> UgadiResolution:
    """Phase 2: precise sunrise + tithi on the candidate window."""
    best: date | None = None
    adhika_stub_hit = False
    for d in sorted(window_dates):
        if d > target_date:
            continue
        a_today = aysm_by_date.get(d)
        a_next = aysm_by_date.get(d + timedelta(days=1))
        if not a_today or not a_next:
            continue
        sunrise_decimal = sunrise_provider(d)
        if sunrise_decimal is None:
            continue
        tithi_no = _tithi_no_at_sunrise(a_today, a_next, sunrise_decimal)
        sun_nirayana = _sun_nirayana_at_sunrise(a_today, a_next, sunrise_decimal)
        if tithi_no == 1 and 0.0 <= sun_nirayana < 30.0:
            best = d
        elif _adhika_chaitra_stub(tithi_no, sun_nirayana):
            adhika_stub_hit = True
    if best:
        note = "ugadi_rule: sunrise tithi=1 & sun in Mesha"
        if adhika_stub_hit:
            note += "; adhika_stub=hit"
        return UgadiResolution(best, note, adhika_stub_hit)
    if adhika_stub_hit:
        return UgadiResolution(None, "ugadi_rule_miss; adhika_stub=hit", True)
    return UgadiResolution(None, "ugadi_rule_miss", False)


def _latest_date_in_year(aysm_by_date: Mapping[date, Any], year: int) -> date | None:
    dates = [d for d in aysm_by_date.keys() if d.year == year]
    return max(dates) if dates else None


def resolve_ugadi_for_year(
    year: int,
    *,
    lat: float,
    lon: float,
    aysm_by_date: Mapping[date, Any],
    sunrise_provider: Callable[[date], float | None],
    max_scan_days: int = 400,
) -> UgadiResolution:
    cached = get_cached_ugadi(year, lat, lon)
    if cached is not None:
        return cached
    latest_in_year = _latest_date_in_year(aysm_by_date, year)
    if latest_in_year is None:
        return UgadiResolution(None, "no_aysm_rows_for_year")
    candidate_window = find_candidate_window(latest_in_year, aysm_by_date, max_scan_days=max_scan_days)
    if not candidate_window:
        res = UgadiResolution(None, "no_candidate_window")
    else:
        res = resolve_ugadi_from_window(latest_in_year, candidate_window, aysm_by_date, sunrise_provider)
    if latest_in_year >= date(year, 5, 15):
        set_cached_ugadi(year, lat, lon, res)
    return res


def resolve_last_ugadi_on_or_before(
    target_date: date,
    *,
    lat: float,
    lon: float,
    aysm_by_date: Mapping[date, Any],
    sunrise_provider: Callable[[date], float | None],
    max_scan_days: int = 400,
) -> UgadiResolution:
    current = resolve_ugadi_for_year(
        target_date.year,
        lat=lat,
        lon=lon,
        aysm_by_date=aysm_by_date,
        sunrise_provider=sunrise_provider,
        max_scan_days=max_scan_days,
    )
    if current.ugadi_date and current.ugadi_date <= target_date:
        return current
    prev = resolve_ugadi_for_year(
        target_date.year - 1,
        lat=lat,
        lon=lon,
        aysm_by_date=aysm_by_date,
        sunrise_provider=sunrise_provider,
        max_scan_days=max_scan_days,
    )
    return prev if prev.ugadi_date else current
