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
    # AysmRecord.coord_3_deg is already Nirayana (verified against the DB: it sits
    # at ~335 deg at the actual tropical equinox and crosses 0 exactly at Mesha
    # Sankranti) despite the "sun_trop" name here — no further ayanamsha
    # subtraction. Was previously subtracting it a second time, which shifted the
    # Sun-in-Mesha window ~24 days off and made find_candidate_window() never
    # match, so resolve_ugadi_for_year() always returned ugadi_date=None and
    # get_all_calendar_info() silently fell back to saura_masa (solar month via
    # Sankranti) for every date instead of the true amanta lunar month.
    t = max(0.0, min(1.0, sunrise_decimal / 24.0))
    return _interp_angle(float(aysm_today.coord_3_deg), float(aysm_tomorrow.coord_3_deg), t)


def _tithi_no_at_sunrise(aysm_today: Any, aysm_tomorrow: Any, sunrise_decimal: float) -> int:
    t = max(0.0, min(1.0, sunrise_decimal / 24.0))
    moon_trop = _interp_angle(float(aysm_today.coord_2_deg), float(aysm_tomorrow.coord_2_deg), t)
    sun_trop = _interp_angle(float(aysm_today.coord_3_deg), float(aysm_tomorrow.coord_3_deg), t)
    diff = (moon_trop - sun_trop) % 360.0
    return int(diff / 12.0) + 1


def _sun_near_mesha_entry(aysm_today: Any) -> bool:
    """Phase-1 coarse filter: is the Sun in the stretch of Meena immediately
    BEFORE crossing into Mesha (not already inside Mesha)?

    Ugadi (Chaitra Shukla Pratipada) is the start of the amanta lunar month
    that CONTAINS Mesha Sankranti — traditionally, and confirmed against this
    repo's own Samvatsara calibration comment ("Sakha 1949 beginning Ugadhi
    2027-04-07 = Plavanga"), that Pratipada precedes Sankranti by roughly one
    lunar month (~1-2 weeks typically, up to ~a month in Adhika Masa years) —
    it does NOT coincide with the Sun already being in Mesha. Confirmed via
    2027 data: Sun nirayana was ~352.7 deg (late Meena) on the real Ugadi
    (Apr 7), and didn't cross into Mesha (0 deg) until Apr 15 — a week later.
    The previous "already in Mesha" check (0 <= x < 30) never matched, so
    find_candidate_window() never returned a window and ugadi_date stayed
    None for the whole year, silently falling back to saura_masa everywhere.
    A 40 deg band comfortably covers one lunar month's worth of solar
    motion (~29 deg) with margin for Adhika Masa years shifting the offset.
    """
    return _is_late_meena(float(aysm_today.coord_3_deg))


def _is_late_meena(sun_nirayana_deg: float) -> bool:
    """True when Sun (Nirayana) is within the ~40 deg of Meena immediately
    before crossing into Mesha (0 deg) — shared by the Phase-1 coarse scan and
    Phase-2 precise resolution below, so both phases agree on the same rule."""
    return 320.0 <= (sun_nirayana_deg % 360.0) < 360.0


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
        if not _sun_near_mesha_entry(a_today):
            continue
        if not _cheap_new_moon_signal(a_today, a_next):
            continue
        window = [d - timedelta(days=1), d, d + timedelta(days=1)]
        return [wd for wd in window if wd in aysm_by_date]
    return None


def _adhika_chaitra_stub(tithi_no: int, sun_nirayana: float) -> bool:
    """Stub: mark possible adhika Chaitra when tithi=1 but Sun isn't even near
    Mesha yet. NOTE: still assumes the (now-corrected) normal case has Sun
    close to Mesha at Pratipada, which holds for a typical year, but this
    stub hasn't been updated to distinguish "normal, slightly early" from
    "genuinely adhika" — it's informational (feeds `note` only) and doesn't
    gate ugadi_date, so left as-is pending a real Adhika Masa rule."""
    if tithi_no == 1 and not _is_late_meena(sun_nirayana):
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
        if tithi_no == 1 and _is_late_meena(sun_nirayana):
            best = d
        elif _adhika_chaitra_stub(tithi_no, sun_nirayana):
            adhika_stub_hit = True
    if best:
        note = "ugadi_rule: sunrise tithi=1 & sun in late Meena approaching Mesha"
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
