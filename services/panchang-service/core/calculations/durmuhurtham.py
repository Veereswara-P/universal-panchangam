"""
Durmuhurtham Calculator
========================
The daytime (sunrise -> sunset) and nighttime (sunset -> next sunrise) are each
divided into 15 equal Muhūrthas. Durmuhurtham falls at specific weekday positions
defined by the selected Pañcāṅga convention.

Key astronomical & traditional rules (`telugu_drik` 15-Muhūrtha convention):
  - Day Muhūrtha   = (Today's Sunset - Today's Sunrise) / 15
  - Night Muhūrtha = (Next Sunrise - Today's Sunset) / 15
  - Indices are 0-based (index 0 = 1st Muhūrtha, valid range 0..14):
      Sunday    -> day 14th           [("day", 13)]
      Monday    -> day 9th, 12th      [("day", 8), ("day", 11)]
      Tuesday   -> day 4th, night 7th [("day", 3), ("night", 6)]
      Wednesday -> day 8th            [("day", 7)]
      Thursday  -> day 6th, 12th      [("day", 5), ("day", 11)]
      Friday    -> day 4th, 9th       [("day", 3), ("day", 8)]
      Saturday  -> day 1st & 2nd      [("day", 0), ("day", 1)] (continuous span)
"""

from __future__ import annotations

import math
import re
from copy import deepcopy
from datetime import datetime, timedelta, timezone, tzinfo
from typing import Literal, TypedDict
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

PeriodKind = Literal["day", "night"]

DEFAULT_DURMUHURTHAM_TRADITION = "telugu_drik"

# Index matches datetime.date.weekday(): Monday=0 .. Sunday=6 (locale-independent).
_VALID_WEEKDAYS: tuple[str, ...] = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)

_STRICT_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_STRICT_CLOCK_RE = re.compile(r"^\d{2}:\d{2}(?::\d{2})?$")
# Accept strict UTC±HH:MM or single-decimal UTC±H.H (rejects ambiguous 2-digit decimals like UTC+5.30).
_UTC_OFFSET_TZ_RE = re.compile(r"^UTC([+-])(\d{1,2})(?::(\d{2})|\.(\d))?$")


class TraditionConfig(TypedDict):
    name: str
    source: str
    source_version: str
    merge_contiguous: bool
    rules: dict[str, list[tuple[PeriodKind, int]]]


# Muhūrtha slots (0-based, 0..14) keyed by convention -> English weekday -> (period, index)
_DURMUHURTHAM_TRADITIONS: dict[str, TraditionConfig] = {
    "telugu_drik": {
        "name": "Telugu / Standard 15-Muhurtha Drik Convention",
        "source": "Traditional Telugu Panchangam & 15-day/15-night Muhurtha rule (PanchangTime reference)",
        "source_version": "2027-telugu-drik-v1",
        "merge_contiguous": True,
        "rules": {
            "Sunday": [("day", 13)],
            "Monday": [("day", 8), ("day", 11)],
            "Tuesday": [("day", 3), ("night", 6)],
            "Wednesday": [("day", 7)],
            "Thursday": [("day", 5), ("day", 11)],
            "Friday": [("day", 3), ("day", 8)],
            "Saturday": [("day", 0), ("day", 1)],
        },
    },
}


class DurmuhurthamWindow(TypedDict):
    period: PeriodKind
    start_index: int
    end_index: int
    start_time: str
    end_time: str
    formatted: str
    start_iso: str
    end_iso: str
    duration_seconds: float


class OmittedPeriodInfo(TypedDict):
    period: PeriodKind
    index: int
    end_index: int
    reason: str


class DurmuhurthamResult(TypedDict):
    """Completeness invariant: status == 'complete' <-> is_complete is True <-> not omitted_periods."""

    date: str
    vara: str
    tradition: str
    tradition_name: str
    source: str
    source_version: str
    status: Literal["complete", "partial"]
    is_complete: bool
    sunrise_iso: str
    sunset_iso: str
    next_sunrise_iso: str | None
    day_muhurtha_minutes: float
    night_muhurtha_minutes: float | None
    timezone_name: str | None
    next_sunrise_timezone_name: str | None
    location_name: str | None
    windows: list[DurmuhurthamWindow]
    formatted: list[str]
    omitted_periods: list[OmittedPeriodInfo]


def _validate_and_normalize_slots(
    slots: list[tuple[PeriodKind, int]],
    *,
    merge_contiguous: bool,
) -> list[tuple[PeriodKind, int, int]]:
    """Validate slot bounds (0..14), sort canonically, and merge contiguous slots when requested."""
    if not isinstance(merge_contiguous, bool):
        raise ValueError(f"merge_contiguous must be a bool, got {merge_contiguous!r}")
    if not isinstance(slots, list):
        raise ValueError("Tradition rule slots must be a list")

    validated: list[tuple[PeriodKind, int]] = []
    seen: set[tuple[PeriodKind, int]] = set()
    for entry in slots:
        if not isinstance(entry, tuple) or len(entry) != 2:
            raise ValueError(f"Invalid slot tuple {entry!r}; expected (period, index)")
        period, idx = entry
        if period not in ("day", "night"):
            raise ValueError(f"Invalid Muhurtha period {period!r}; expected 'day' or 'night'")
        if not isinstance(idx, int) or isinstance(idx, bool) or not (0 <= idx <= 14):
            raise ValueError(f"Muhurtha index must be an integer in 0..14, got {idx!r}")
        if (period, idx) in seen:
            raise ValueError(f"Duplicate Muhurtha slot ({period!r}, {idx}) in rule table")
        seen.add((period, idx))
        validated.append((period, idx))

    validated.sort(key=lambda item: (0 if item[0] == "day" else 1, item[1]))

    spans: list[tuple[PeriodKind, int, int]] = []
    for period, idx in validated:
        if (
            merge_contiguous
            and spans
            and spans[-1][0] == period
            and spans[-1][2] == idx
        ):
            prev_period, prev_start, _ = spans[-1]
            spans[-1] = (prev_period, prev_start, idx + 1)
        else:
            spans.append((period, idx, idx + 1))
    return spans


def get_durmuhurtham_rules(
    tradition: str = DEFAULT_DURMUHURTHAM_TRADITION,
) -> TraditionConfig:
    """Return a defensive deep copy of rule metadata and weekday slots for a tradition."""
    if not isinstance(tradition, str) or not tradition.strip():
        raise ValueError(f"tradition must be a non-empty string, got {tradition!r}")
    key = tradition.strip().lower()
    if key not in _DURMUHURTHAM_TRADITIONS:
        supported = ", ".join(sorted(_DURMUHURTHAM_TRADITIONS))
        raise ValueError(f"Unsupported Durmuhurtham tradition {tradition!r}. Supported: {supported}")
    cfg = _DURMUHURTHAM_TRADITIONS[key]
    for wd in _VALID_WEEKDAYS:
        if wd not in cfg["rules"]:
            raise ValueError(f"Tradition {key!r} is missing rules for {wd}")
        _validate_and_normalize_slots(cfg["rules"][wd], merge_contiguous=cfg["merge_contiguous"])
    return deepcopy(cfg)


def _resolve_tzinfo(timezone_name: str | None) -> tzinfo | None:
    """Resolve an IANA timezone name or 'UTC±HH:MM' / 'UTC±H.H' offset string into tzinfo."""
    if timezone_name is None:
        return None
    if not isinstance(timezone_name, str) or not timezone_name.strip():
        raise ValueError(f"timezone_name must be a non-empty string when provided, got {timezone_name!r}")
    raw = timezone_name.strip()
    offset_match = _UTC_OFFSET_TZ_RE.match(raw)
    if offset_match:
        sign = -1.0 if offset_match.group(1) == "-" else 1.0
        whole_hours = int(offset_match.group(2))
        if offset_match.group(3) is not None:
            mins = int(offset_match.group(3))
            if mins >= 60:
                raise ValueError(f"Invalid UTC offset minutes in timezone {timezone_name!r}")
            offset_hours = sign * (whole_hours + mins / 60.0)
        elif offset_match.group(4) is not None:
            offset_hours = sign * float(f"{whole_hours}.{offset_match.group(4)}")
        else:
            offset_hours = sign * float(whole_hours)
        if not (-24.0 < offset_hours < 24.0):
            raise ValueError(f"Invalid UTC offset timezone {timezone_name!r}")
        return timezone(timedelta(hours=offset_hours), name=raw)
    try:
        return ZoneInfo(raw)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValueError(f"Invalid timezone_name {timezone_name!r}") from exc


def _parse_clock_str(clock_str: str, label: str) -> tuple[int, int, int]:
    """Parse strict zero-padded 'HH:MM' or 'HH:MM:SS' 24-hour clock strings."""
    if not isinstance(clock_str, str):
        raise ValueError(f"{label} must be a strict 'HH:MM' or 'HH:MM:SS' string, got {clock_str!r}")
    raw = clock_str.strip()
    if not _STRICT_CLOCK_RE.match(raw):
        raise ValueError(f"Invalid {label} format {clock_str!r}; expected strict 'HH:MM' or 'HH:MM:SS'")
    parts = raw.split(":")
    hour = int(parts[0])
    minute = int(parts[1])
    second = int(parts[2]) if len(parts) == 3 else 0
    if not (0 <= hour <= 23 and 0 <= minute <= 59 and 0 <= second <= 59):
        raise ValueError(f"{label} out of valid 24-hour clock range: {clock_str!r}")
    return hour, minute, second


def _parse_date_str(date_str: str | None) -> datetime:
    """Parse strict zero-padded 'YYYY-MM-DD' date string without silent fallbacks."""
    if not isinstance(date_str, str):
        raise ValueError("date_str is required in strict 'YYYY-MM-DD' format")
    raw = date_str.strip()
    if not _STRICT_DATE_RE.match(raw):
        raise ValueError(f"Invalid date_str {date_str!r}; expected strict 'YYYY-MM-DD'")
    try:
        return datetime.strptime(raw, "%Y-%m-%d")
    except ValueError as exc:
        raise ValueError(f"Invalid calendar date in date_str {date_str!r}") from exc


def _normalize_vara(vara: str) -> str:
    """Validate and normalize an English weekday name."""
    if not isinstance(vara, str) or not vara.strip():
        raise ValueError(f"Invalid weekday name {vara!r}")
    normalized = vara.strip().title()
    if normalized not in _VALID_WEEKDAYS:
        raise ValueError(f"Unknown weekday {vara!r}; expected one of {', '.join(_VALID_WEEKDAYS)}")
    return normalized


def _decimal_hours_to_wall_dt(
    anchor_date: datetime,
    decimal_hours: float,
    label: str,
    tz: tzinfo | None,
) -> datetime:
    """Convert decimal local hours [0, 24) on anchor_date to a wall-clock datetime."""
    if (
        isinstance(decimal_hours, bool)
        or not isinstance(decimal_hours, (int, float))
        or not math.isfinite(decimal_hours)
        or not (0.0 <= decimal_hours < 24.0)
    ):
        raise ValueError(f"{label} must be finite within [0, 24), got {decimal_hours!r}")

    total_us = int(round(float(decimal_hours) * 3_600_000_000))
    if total_us >= 86_400_000_000:
        raise ValueError(f"{label} rounds to 24:00 or beyond: {decimal_hours!r}")

    hour, rem_us = divmod(total_us, 3_600_000_000)
    minute, rem_us = divmod(rem_us, 60_000_000)
    second, microsecond = divmod(rem_us, 1_000_000)
    return anchor_date.replace(
        hour=hour,
        minute=minute,
        second=second,
        microsecond=microsecond,
        tzinfo=tz,
    )


def _validate_tz_wall_clock(dt: datetime, label: str) -> None:
    """
    Reject nonexistent local wall-clock gaps and ambiguous fallback timestamps.

    Applies to ZoneInfo (covering DST spring-forward/fall-back transitions as well as
    historical skipped/repeated calendar dates); invariant fixed-offset `timezone` objects
    pass cleanly as a no-op.
    """
    if dt.tzinfo is None:
        return
    naive = dt.replace(tzinfo=None)
    utc0 = dt.replace(fold=0).astimezone(timezone.utc)
    rt0 = utc0.astimezone(dt.tzinfo).replace(tzinfo=None)
    if rt0 != naive:
        raise ValueError(
            f"Nonexistent local time {naive.isoformat()} for {label} in timezone {dt.tzinfo!s} (DST gap)"
        )
    utc1 = dt.replace(fold=1).astimezone(timezone.utc)
    if utc0 != utc1:
        raise ValueError(
            f"Ambiguous local time {naive.isoformat()} for {label} in timezone {dt.tzinfo!s} (DST fallback)"
        )


def _to_elapsed_instant(dt: datetime) -> datetime:
    """Convert timezone-aware timestamps to UTC for exact DST-safe elapsed arithmetic."""
    return dt.astimezone(timezone.utc) if dt.tzinfo is not None else dt


def _from_elapsed_instant(elapsed_dt: datetime, tz: tzinfo | None) -> datetime:
    """Convert UTC elapsed instant back to observer timezone (or keep naive if tz is None)."""
    return elapsed_dt.astimezone(tz) if tz is not None else elapsed_dt


def _resolve_instant(
    anchor_date: datetime,
    clock_str: str | None,
    decimal_hours: float | None,
    label: str,
    tz: tzinfo | None,
    tolerance_seconds: float | None = None,
) -> datetime | None:
    """
    Resolve a boundary instant from decimal hours and/or clock string.

    When both are provided, cross-validate within `tolerance_seconds`:
      - defaults to 1.0s for 'HH:MM:SS' strings
      - defaults to 31.0s for minute-rounded 'HH:MM' strings (±30s rounding window)
    """
    clock_dt: datetime | None = None
    clock_has_seconds = False
    if clock_str is not None:
        h, m, s = _parse_clock_str(clock_str, f"{label}_str")
        clock_has_seconds = len(clock_str.strip().split(":")) == 3
        clock_dt = anchor_date.replace(hour=h, minute=m, second=s, microsecond=0, tzinfo=tz)
        _validate_tz_wall_clock(clock_dt, f"{label}_str")

    dec_dt: datetime | None = None
    if decimal_hours is not None:
        dec_dt = _decimal_hours_to_wall_dt(anchor_date, decimal_hours, f"{label}_decimal", tz)
        _validate_tz_wall_clock(dec_dt, f"{label}_decimal")

    if dec_dt is not None and clock_dt is not None:
        if tolerance_seconds is None:
            max_diff = 1.0 if clock_has_seconds else 31.0
        else:
            max_diff = float(tolerance_seconds)

        diff_sec = abs((_to_elapsed_instant(dec_dt) - _to_elapsed_instant(clock_dt)).total_seconds())
        if diff_sec > max_diff:
            raise ValueError(
                f"{label}_str ({clock_str}) conflicts with {label}_decimal ({decimal_hours:.4f}; "
                f"diff={diff_sec:.2f}s > {max_diff:.2f}s)"
            )
        return dec_dt
    return dec_dt if dec_dt is not None else clock_dt


def _round_local_datetime(dt: datetime, *, precision: Literal["minute", "second"]) -> datetime:
    """
    Round an instant in UTC before converting back to `dt.tzinfo` so ZoneInfo DST
    transitions never step onto nonexistent or stale local wall-clock times.
    """
    if dt.tzinfo is None:
        base = dt
    else:
        base = dt.astimezone(timezone.utc)

    if precision == "minute":
        rounded = (base + timedelta(seconds=30)).replace(second=0, microsecond=0)
    elif precision == "second":
        rounded = (base + timedelta(microseconds=500_000)).replace(microsecond=0)
    else:
        raise ValueError(f"Unsupported rounding precision {precision!r}")

    return rounded.astimezone(dt.tzinfo) if dt.tzinfo is not None else rounded


def _format_clock(dt: datetime, *, include_seconds: bool = False) -> str:
    """Format a datetime to 12-hour clock string, preserving precision until display."""
    if include_seconds:
        rounded = _round_local_datetime(dt, precision="second")
        h, m, s = rounded.hour, rounded.minute, rounded.second
        suffix = "AM" if h < 12 else "PM"
        h12 = h % 12 or 12
        return f"{h12:02d}:{m:02d}:{s:02d} {suffix}"

    rounded = _round_local_datetime(dt, precision="minute")
    h, m = rounded.hour, rounded.minute
    suffix = "AM" if h < 12 else "PM"
    h12 = h % 12 or 12
    return f"{h12:02d}:{m:02d} {suffix}"


def calculate_durmuhurtham_details(
    sunrise_str: str | None = None,
    vara: str | None = None,
    dina_hours: float | None = None,
    date_str: str | None = None,
    *,
    sunset_str: str | None = None,
    next_sunrise_str: str | None = None,
    sunrise_decimal: float | None = None,
    sunset_decimal: float | None = None,
    next_sunrise_decimal: float | None = None,
    tradition: str = DEFAULT_DURMUHURTHAM_TRADITION,
    include_seconds: bool = False,
    merge_contiguous: bool | None = None,
    require_night_bounds: bool = True,
    timezone_name: str | None = None,
    next_sunrise_timezone_name: str | None = None,
    location_name: str | None = None,
    clock_decimal_tolerance_seconds: float | None = None,
) -> DurmuhurthamResult:
    """
    Calculate Durmuhurtham windows with full validation, astronomical precision,
    DST-aware timestamp math, and tradition provenance.

    One authoritative sunrise timestamp and one authoritative sunset timestamp
    (T_day_end == T_night_start) drive both daytime and nighttime Muhūrthas.
    """
    if not isinstance(include_seconds, bool):
        raise ValueError(f"include_seconds must be a bool, got {include_seconds!r}")
    if merge_contiguous is not None and not isinstance(merge_contiguous, bool):
        raise ValueError(f"merge_contiguous must be a bool or None, got {merge_contiguous!r}")
    if not isinstance(require_night_bounds, bool):
        raise ValueError(f"require_night_bounds must be a bool, got {require_night_bounds!r}")
    if clock_decimal_tolerance_seconds is not None:
        if (
            isinstance(clock_decimal_tolerance_seconds, bool)
            or not isinstance(clock_decimal_tolerance_seconds, (int, float))
            or not math.isfinite(clock_decimal_tolerance_seconds)
            or clock_decimal_tolerance_seconds < 0.0
        ):
            raise ValueError(
                f"clock_decimal_tolerance_seconds must be finite and >= 0, got {clock_decimal_tolerance_seconds!r}"
            )
    if next_sunrise_timezone_name is not None and timezone_name is None:
        raise ValueError("timezone_name is required when next_sunrise_timezone_name is provided")
    if location_name is not None and (not isinstance(location_name, str) or not location_name.strip()):
        raise ValueError(f"location_name must be a non-empty string when provided, got {location_name!r}")

    cfg = get_durmuhurtham_rules(tradition)
    tradition_key = tradition.strip().lower()
    tz = _resolve_tzinfo(timezone_name)
    next_tz = (
        _resolve_tzinfo(next_sunrise_timezone_name)
        if next_sunrise_timezone_name is not None
        else tz
    )

    base_date = _parse_date_str(date_str)
    derived_vara = _VALID_WEEKDAYS[base_date.weekday()]

    if vara is not None:
        normalized_vara = _normalize_vara(vara)
        if normalized_vara != derived_vara:
            raise ValueError(
                f"Weekday mismatch for {base_date.strftime('%Y-%m-%d')}: "
                f"date is {derived_vara}, got {vara!r}"
            )
    else:
        normalized_vara = derived_vara

    # 1. Resolve authoritative sunrise instant (local tz-aware when timezone_name is given)
    if sunrise_str is None and sunrise_decimal is None:
        raise ValueError("Either sunrise_str or sunrise_decimal is required")
    sunrise_dt = _resolve_instant(
        base_date,
        sunrise_str,
        sunrise_decimal,
        "sunrise",
        tz,
        tolerance_seconds=clock_decimal_tolerance_seconds,
    )
    if sunrise_dt is None:
        raise ValueError("sunrise instant could not be resolved")
    sunrise_elapsed = _to_elapsed_instant(sunrise_dt)

    # 2. Validate dina_hours if supplied
    if dina_hours is not None:
        if (
            isinstance(dina_hours, bool)
            or not isinstance(dina_hours, (int, float))
            or not math.isfinite(dina_hours)
            or not (0.0 < dina_hours < 24.0)
        ):
            raise ValueError(f"dina_hours must be strictly within (0, 24), got {dina_hours!r}")

    # 3. Resolve ONE authoritative sunset instant (T_day_end == T_night_start)
    sunset_dt = _resolve_instant(
        base_date,
        sunset_str,
        sunset_decimal,
        "sunset",
        tz,
        tolerance_seconds=clock_decimal_tolerance_seconds,
    )
    if sunset_dt is not None:
        sunset_elapsed = _to_elapsed_instant(sunset_dt)
        if sunset_elapsed <= sunrise_elapsed:
            raise ValueError(
                f"sunset ({sunset_dt.isoformat()}) must be strictly after sunrise ({sunrise_dt.isoformat()})"
            )
        computed_dina_hours = (sunset_elapsed - sunrise_elapsed).total_seconds() / 3600.0
        if not (0.0 < computed_dina_hours < 24.0):
            raise ValueError(
                f"Computed daytime duration must be within (0, 24) hours, got {computed_dina_hours:.4f}"
            )
        if dina_hours is not None:
            exact_endpoints = sunrise_decimal is not None and sunset_decimal is not None
            max_dina_diff = 0.005 if exact_endpoints else 0.02
            if abs(float(dina_hours) - computed_dina_hours) > max_dina_diff:
                raise ValueError(
                    f"dina_hours ({dina_hours:.4f}) is inconsistent with sunrise/sunset span "
                    f"({computed_dina_hours:.4f}h; max diff={max_dina_diff:.4f}h)"
                )
        effective_dina_hours = computed_dina_hours
    else:
        if dina_hours is None:
            raise ValueError("Either sunset (sunset_str/sunset_decimal) or dina_hours is required")
        effective_dina_hours = float(dina_hours)
        sunset_elapsed = sunrise_elapsed + timedelta(hours=effective_dina_hours)
        sunset_dt = _from_elapsed_instant(sunset_elapsed, tz)

    day_muhurtha_minutes = (effective_dina_hours * 60.0) / 15.0

    # 4. Resolve authoritative next-sunrise instant (supports next_sunrise_decimal alone too)
    next_date = base_date + timedelta(days=1)
    next_sunrise_dt = _resolve_instant(
        next_date,
        next_sunrise_str,
        next_sunrise_decimal,
        "next_sunrise",
        next_tz,
        tolerance_seconds=clock_decimal_tolerance_seconds,
    )
    night_muhurtha_minutes: float | None = None
    next_sunrise_elapsed: datetime | None = None

    if next_sunrise_dt is not None:
        next_sunrise_elapsed = _to_elapsed_instant(next_sunrise_dt)
        night_seconds = (next_sunrise_elapsed - sunset_elapsed).total_seconds()
        night_hours = night_seconds / 3600.0
        if not (0.0 < night_hours < 24.0):
            raise ValueError(
                f"Computed night duration must be within (0, 24) hours, got {night_hours:.4f}"
            )
        night_muhurtha_minutes = (night_hours * 60.0) / 15.0

    should_merge = cfg["merge_contiguous"] if merge_contiguous is None else merge_contiguous
    raw_slots = cfg["rules"][normalized_vara]
    spans = _validate_and_normalize_slots(raw_slots, merge_contiguous=should_merge)

    windows: list[DurmuhurthamWindow] = []
    omitted_periods: list[OmittedPeriodInfo] = []

    for period, start_idx, end_idx in spans:
        if period == "day":
            span_start_elapsed = (
                sunset_elapsed
                if start_idx == 15
                else sunrise_elapsed + timedelta(minutes=day_muhurtha_minutes * start_idx)
            )
            span_end_elapsed = (
                sunset_elapsed
                if end_idx == 15
                else sunrise_elapsed + timedelta(minutes=day_muhurtha_minutes * end_idx)
            )
            if (
                span_start_elapsed < sunrise_elapsed - timedelta(microseconds=1)
                or span_end_elapsed > sunset_elapsed + timedelta(microseconds=1)
            ):
                raise ValueError(
                    f"Computed daytime Muhurtha [{start_idx}, {end_idx}) falls outside sunrise-sunset"
                )
        else:
            if next_sunrise_elapsed is None or night_muhurtha_minutes is None:
                if require_night_bounds:
                    raise ValueError(
                        f"{normalized_vara} requires next-day sunrise (next_sunrise_str or "
                        "next_sunrise_decimal) to calculate nighttime Durmuhurtham"
                    )
                omitted_periods.append(
                    {
                        "period": period,
                        "index": start_idx,
                        "end_index": end_idx,
                        "reason": "Missing next_sunrise bounds for nighttime Muhurtha calculation",
                    }
                )
                continue
            span_start_elapsed = (
                next_sunrise_elapsed
                if start_idx == 15
                else sunset_elapsed + timedelta(minutes=night_muhurtha_minutes * start_idx)
            )
            span_end_elapsed = (
                next_sunrise_elapsed
                if end_idx == 15
                else sunset_elapsed + timedelta(minutes=night_muhurtha_minutes * end_idx)
            )
            if (
                span_start_elapsed < sunset_elapsed - timedelta(microseconds=1)
                or span_end_elapsed > next_sunrise_elapsed + timedelta(microseconds=1)
            ):
                raise ValueError(
                    f"Computed nighttime Muhurtha [{start_idx}, {end_idx}) falls outside sunset-next_sunrise"
                )

        # Format all windows (day and night) in the observer's timezone `tz`
        # (IANA ZoneInfo automatically uses the right local DST offset for each instant).
        span_start_local = _from_elapsed_instant(span_start_elapsed, tz)
        span_end_local = _from_elapsed_instant(span_end_elapsed, tz)
        start_str = _format_clock(span_start_local, include_seconds=include_seconds)
        end_str = _format_clock(span_end_local, include_seconds=include_seconds)
        windows.append(
            {
                "period": period,
                "start_index": start_idx,
                "end_index": end_idx,
                "start_time": start_str,
                "end_time": end_str,
                "formatted": f"{start_str} to {end_str}",
                "start_iso": span_start_local.isoformat(),
                "end_iso": span_end_local.isoformat(),
                "duration_seconds": (span_end_elapsed - span_start_elapsed).total_seconds(),
            }
        )

    is_complete = len(omitted_periods) == 0
    return {
        "date": base_date.strftime("%Y-%m-%d"),
        "vara": normalized_vara,
        "tradition": tradition_key,
        "tradition_name": cfg["name"],
        "source": cfg["source"],
        "source_version": cfg["source_version"],
        "status": "complete" if is_complete else "partial",
        "is_complete": is_complete,
        "sunrise_iso": sunrise_dt.isoformat(),
        "sunset_iso": sunset_dt.isoformat(),
        "next_sunrise_iso": next_sunrise_dt.isoformat() if next_sunrise_dt is not None else None,
        "day_muhurtha_minutes": day_muhurtha_minutes,
        "night_muhurtha_minutes": night_muhurtha_minutes,
        "timezone_name": timezone_name.strip() if timezone_name else None,
        "next_sunrise_timezone_name": (
            next_sunrise_timezone_name.strip()
            if next_sunrise_timezone_name
            else (timezone_name.strip() if timezone_name else None)
        ),
        "location_name": location_name,
        "windows": windows,
        "formatted": [w["formatted"] for w in windows],
        "omitted_periods": omitted_periods,
    }


def calculate_durmuhurtham(
    sunrise_str: str | None = None,
    vara: str | None = None,
    dina_hours: float | None = None,
    date_str: str | None = None,
    *,
    sunset_str: str | None = None,
    next_sunrise_str: str | None = None,
    sunrise_decimal: float | None = None,
    sunset_decimal: float | None = None,
    next_sunrise_decimal: float | None = None,
    tradition: str = DEFAULT_DURMUHURTHAM_TRADITION,
    include_seconds: bool = False,
    merge_contiguous: bool | None = None,
    require_night_bounds: bool = True,
    timezone_name: str | None = None,
    next_sunrise_timezone_name: str | None = None,
    location_name: str | None = None,
    clock_decimal_tolerance_seconds: float | None = None,
) -> list[str]:
    """
    Formatting wrapper around `calculate_durmuhurtham_details()`.

    Returns Durmuhurtham window(s) as formatted local clock-time strings.
    Raises ValueError by default (`require_night_bounds=True`) if a weekday with
    a nighttime slot (e.g., Tuesday) lacks next-day sunrise bounds (`dina_hours`
    alone is not enough for Tuesday because nighttime uses next-day sunrise).
    """
    details = calculate_durmuhurtham_details(
        sunrise_str=sunrise_str,
        vara=vara,
        dina_hours=dina_hours,
        date_str=date_str,
        sunset_str=sunset_str,
        next_sunrise_str=next_sunrise_str,
        sunrise_decimal=sunrise_decimal,
        sunset_decimal=sunset_decimal,
        next_sunrise_decimal=next_sunrise_decimal,
        tradition=tradition,
        include_seconds=include_seconds,
        merge_contiguous=merge_contiguous,
        require_night_bounds=require_night_bounds,
        timezone_name=timezone_name,
        next_sunrise_timezone_name=next_sunrise_timezone_name,
        location_name=location_name,
        clock_decimal_tolerance_seconds=clock_decimal_tolerance_seconds,
    )
    return details["formatted"]

