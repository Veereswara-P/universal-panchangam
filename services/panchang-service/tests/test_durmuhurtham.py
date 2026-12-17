"""Regression and validation tests for the Durmuhurtham calculation engine."""

import json
import typing
from datetime import datetime, timezone

import pytest

from core.calculations.durmuhurtham import (
    _DURMUHURTHAM_TRADITIONS,
    _resolve_tzinfo,
    _round_local_datetime,
    _validate_and_normalize_slots,
    calculate_durmuhurtham,
    calculate_durmuhurtham_details,
    get_durmuhurtham_rules,
)
from core.calculations.karana import compute_savana_karanas, interpolate_karana_hour
from core.calculations.sunrise_sunset import calculate_sunrise_sunset


# Reference 12-hour equinox-like day (06:00 -> 18:00 -> 06:00 = 48.0 min/muhurtha)
@pytest.mark.parametrize(
    ("date_str", "vara", "expected"),
    [
        ("2027-01-03", "Sunday", ["04:24 PM to 05:12 PM"]),
        ("2027-01-04", "Monday", ["12:24 PM to 01:12 PM", "02:48 PM to 03:36 PM"]),
        ("2027-01-05", "Tuesday", ["08:24 AM to 09:12 AM", "10:48 PM to 11:36 PM"]),
        ("2027-01-06", "Wednesday", ["11:36 AM to 12:24 PM"]),
        ("2027-01-07", "Thursday", ["10:00 AM to 10:48 AM", "02:48 PM to 03:36 PM"]),
        ("2027-01-08", "Friday", ["08:24 AM to 09:12 AM", "12:24 PM to 01:12 PM"]),
        ("2027-01-09", "Saturday", ["06:00 AM to 07:36 AM"]),
        ("2027-04-07", "Wednesday", ["11:36 AM to 12:24 PM"]),
        ("2027-04-08", "Thursday", ["10:00 AM to 10:48 AM", "02:48 PM to 03:36 PM"]),
        ("2027-04-09", "Friday", ["08:24 AM to 09:12 AM", "12:24 PM to 01:12 PM"]),
        ("2027-04-10", "Saturday", ["06:00 AM to 07:36 AM"]),
        ("2027-04-11", "Sunday", ["04:24 PM to 05:12 PM"]),
        ("2027-04-12", "Monday", ["12:24 PM to 01:12 PM", "02:48 PM to 03:36 PM"]),
        ("2027-04-13", "Tuesday", ["08:24 AM to 09:12 AM", "10:48 PM to 11:36 PM"]),
    ],
)
def test_weekday_table_equinox_12h(date_str: str, vara: str, expected: list[str]) -> None:
    """Verify every weekday's 15-muhurtha position (Friday 9th, Sat 1st+2nd, Tue night 7th)."""
    actual = calculate_durmuhurtham(
        sunrise_str="06:00",
        vara=vara,
        dina_hours=12.0,
        date_str=date_str,
        sunset_str="18:00",
        next_sunrise_str="06:00",
    )
    assert actual == expected


def test_saturday_split_and_exact_double_duration() -> None:
    """Saturday merged span equals 2x one daytime muhurtha; unmerged splits cleanly."""
    merged = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        vara="Saturday",
        dina_hours=12.0,
        date_str="2027-04-10",
        sunset_str="18:00",
    )
    assert merged["formatted"] == ["06:00 AM to 07:36 AM"]
    assert merged["windows"][0]["duration_seconds"] == pytest.approx(merged["day_muhurtha_minutes"] * 60.0 * 2.0)

    unmerged = calculate_durmuhurtham(
        sunrise_str="06:00",
        vara="Saturday",
        dina_hours=12.0,
        date_str="2027-04-10",
        sunset_str="18:00",
        merge_contiguous=False,
    )
    assert unmerged == ["06:00 AM to 06:48 AM", "06:48 AM to 07:36 AM"]


def test_short_day_and_long_night_independent_durations() -> None:
    """11h daytime / 13h nighttime uses 44 min day muhurtha & 52 min night muhurtha."""
    details = calculate_durmuhurtham_details(
        sunrise_str="07:00",
        vara="Tuesday",
        dina_hours=11.0,
        date_str="2027-01-05",
        sunset_str="18:00",
        next_sunrise_str="07:00",
    )
    assert details["day_muhurtha_minutes"] == pytest.approx(44.0)
    assert details["night_muhurtha_minutes"] == pytest.approx(52.0)
    assert details["formatted"] == ["09:12 AM to 09:56 AM", "11:12 PM to 12:04 AM"]


def test_long_day_and_short_night_independent_durations() -> None:
    """13h daytime / 11h nighttime uses 52 min day muhurtha & 44 min night muhurtha."""
    details = calculate_durmuhurtham_details(
        sunrise_str="05:30",
        vara="Tuesday",
        dina_hours=13.0,
        date_str="2027-06-15",
        sunset_str="18:30",
        next_sunrise_str="05:30",
    )
    assert details["day_muhurtha_minutes"] == pytest.approx(52.0)
    assert details["night_muhurtha_minutes"] == pytest.approx(44.0)
    assert details["formatted"] == ["08:06 AM to 08:58 AM", "10:54 PM to 11:38 PM"]


def test_authoritative_sunset_t_day_end_equals_t_night_start() -> None:
    """Day-end and night-start always use the exact same sunset instant."""
    details = calculate_durmuhurtham_details(
        sunrise_str="06:01",  # rounded HH:MM for 06:00:45 (diff 15s <= 31s)
        vara="Tuesday",
        date_str="2027-01-05",
        sunset_str="18:00:00",
        next_sunrise_str="06:00:00",
        sunrise_decimal=6.0125,  # 06:00:45 -> 18:00:00 = 11.9875h
    )
    assert details["day_muhurtha_minutes"] == pytest.approx((11.9875 * 60.0) / 15.0)
    assert details["night_muhurtha_minutes"] == pytest.approx(48.0)


def test_day_night_boundary_is_identical(monkeypatch: pytest.MonkeyPatch) -> None:
    """Authoritative sunset_iso matches daytime end (slot 14) and nighttime start (slot 0)."""
    custom_rules = {
        wd: [("day", 14), ("night", 0)] if wd == "Tuesday" else [("day", 0)]
        for wd in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    }
    monkeypatch.setitem(
        _DURMUHURTHAM_TRADITIONS,
        "test_boundary",
        {
            "name": "Boundary Test Tradition",
            "source": "Synthetic test",
            "source_version": "test-1",
            "merge_contiguous": False,
            "rules": custom_rules,
        },
    )
    details = calculate_durmuhurtham_details(
        sunrise_str="06:15",
        sunrise_decimal=6.25,
        sunset_decimal=18.25,
        next_sunrise_decimal=6.25,
        date_str="2027-01-05",
        tradition="test_boundary",
        timezone_name="Asia/Kolkata",
    )
    day_win, night_win = details["windows"]
    assert day_win["end_iso"] == details["sunset_iso"] == night_win["start_iso"]
    assert details["status"] == "complete"
    assert details["is_complete"] is True


def test_decimal_sunset_matches_clock_sunset() -> None:
    """Decimal sunrise/sunset/next_sunrise boundaries work without string inputs."""
    details = calculate_durmuhurtham_details(
        sunrise_decimal=6.0,
        sunset_decimal=18.0,
        next_sunrise_decimal=6.0,
        date_str="2027-04-13",
    )
    assert details["day_muhurtha_minutes"] == pytest.approx(48.0)
    assert details["night_muhurtha_minutes"] == pytest.approx(48.0)
    assert details["formatted"] == ["08:24 AM to 09:12 AM", "10:48 PM to 11:36 PM"]


def test_dina_hours_without_sunset_supports_night_bounds() -> None:
    """Night bounds can be computed from dina_hours + next_sunrise without sunset_str."""
    from_dina = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        dina_hours=12.0,
        date_str="2027-04-13",
        next_sunrise_str="06:00",
    )
    assert from_dina["formatted"] == ["08:24 AM to 09:12 AM", "10:48 PM to 11:36 PM"]


def test_nighttime_window_across_dst_spring_forward(monkeypatch: pytest.MonkeyPatch) -> None:
    """Actual nighttime window crossing DST spring-forward keeps exact UTC elapsed duration and switches offset."""
    # Night of Saturday 2027-03-13 18:00 EST (-05:00) -> Sunday 2027-03-14 07:00 EDT (-04:00)
    # Physical night length = 12h = 48 min/muhurtha (720 min total).
    # Night slot 9: +432m..+480m from 18:00 EST (= 23:00 UTC + 7h12m..8h00m = 06:12..07:00 UTC)
    #   -> 01:12 EST (-05:00) to 03:00 EDT (-04:00) across the 02:00 spring-forward!
    # Night slot 10: 03:00 EDT (-04:00) to 03:48 EDT (-04:00)
    custom_rules = {
        wd: [("night", 9), ("night", 10)] if wd == "Saturday" else [("day", 0)]
        for wd in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    }
    monkeypatch.setitem(
        _DURMUHURTHAM_TRADITIONS,
        "test_dst_night",
        {
            "name": "DST Night Test Tradition",
            "source": "Synthetic DST test",
            "source_version": "test-1",
            "merge_contiguous": False,
            "rules": custom_rules,
        },
    )
    details = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        date_str="2027-03-13",
        sunset_str="18:00",
        next_sunrise_str="07:00",
        tradition="test_dst_night",
        timezone_name="America/New_York",
    )
    assert details["night_muhurtha_minutes"] == pytest.approx(48.0)
    w9, w10 = details["windows"]
    assert w9["start_iso"] == "2027-03-14T01:12:00-05:00"
    assert w9["end_iso"] == "2027-03-14T03:00:00-04:00"
    assert w9["duration_seconds"] == pytest.approx(2880.0)
    assert (
        datetime.fromisoformat(w9["end_iso"]).astimezone(timezone.utc)
        - datetime.fromisoformat(w9["start_iso"]).astimezone(timezone.utc)
    ).total_seconds() == pytest.approx(2880.0)
    assert w10["start_iso"] == "2027-03-14T03:00:00-04:00"
    assert w10["end_iso"] == "2027-03-14T03:48:00-04:00"
    assert details["formatted"] == ["01:12 AM to 03:00 AM", "03:00 AM to 03:48 AM"]


def test_dst_invalid_and_ambiguous_local_times_rejected() -> None:
    """Reject nonexistent DST gap times and ambiguous DST fallback times in IANA zones."""
    # 2027-03-14 02:30 does not exist in America/New_York (spring forward)
    with pytest.raises(ValueError, match="DST gap"):
        calculate_durmuhurtham_details(
            sunrise_str="02:30",
            date_str="2027-03-14",
            sunset_str="18:00",
            timezone_name="America/New_York",
        )

    # 2027-11-07 01:30 occurs twice in America/New_York (fallback ambiguous)
    with pytest.raises(ValueError, match="DST fallback"):
        calculate_durmuhurtham_details(
            sunrise_str="01:30",
            date_str="2027-11-07",
            sunset_str="17:00",
            timezone_name="America/New_York",
        )


def test_utc_offset_timezone_formats_supported() -> None:
    """Accept equivalent UTC±HH:MM and UTC±H.H, reject UTC+5.30, and display night in observer tz."""
    d_colon = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        date_str="2027-04-13",
        sunset_str="18:00",
        next_sunrise_str="06:00",
        timezone_name="UTC+05:30",
    )
    d_dec = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        date_str="2027-04-13",
        sunset_str="18:00",
        next_sunrise_str="06:00",
        timezone_name="UTC+5.5",
    )
    assert d_colon["sunrise_iso"] == d_dec["sunrise_iso"]
    assert d_colon["formatted"] == d_dec["formatted"]
    assert d_colon["windows"][0]["start_iso"].endswith("+05:30")

    # Even when next_sunrise_str is given in UTC (00:30 UTC == 06:00 IST), night windows render in observer tz (+05:30).
    d_cross = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        date_str="2027-04-13",
        sunset_str="18:00",
        next_sunrise_str="00:30",
        timezone_name="Asia/Kolkata",
        next_sunrise_timezone_name="UTC",
    )
    assert d_cross["formatted"] == ["08:24 AM to 09:12 AM", "10:48 PM to 11:36 PM"]
    assert d_cross["windows"][1]["start_iso"].endswith("+05:30")

    with pytest.raises(ValueError, match="Invalid timezone_name"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            date_str="2027-04-13",
            sunset_str="18:00",
            next_sunrise_str="06:00",
            timezone_name="UTC+5.30",
        )


def test_dina_hours_consistent_with_decimal_endpoints() -> None:
    """Exercise production path: dina_hours + both sunrise_decimal and sunset_decimal (0.005h tolerance)."""
    details = calculate_durmuhurtham_details(
        sunrise_decimal=6.0,
        sunset_decimal=18.0,
        next_sunrise_decimal=6.0,
        dina_hours=12.0,
        date_str="2027-04-13",
    )
    assert details["status"] == "complete"
    assert details["is_complete"] is True

    # End-to-end compatibility with calculate_sunrise_sunset() output (Hyderabad Apr 13, 2027)
    s1 = calculate_sunrise_sunset(8.98, "12:18:00", 17.385, 78.4867, tz_offset_hours=5.5)
    s2 = calculate_sunrise_sunset(9.34, "12:17:45", 17.385, 78.4867, tz_offset_hours=5.5)
    prod = calculate_durmuhurtham_details(
        s1["sunrise"],
        "Tuesday",
        s1["dina_hours"],
        "2027-04-13",
        sunset_str=s1["sunset"],
        next_sunrise_str=s2["sunrise"],
        sunrise_decimal=s1["sunrise_decimal"],
        sunset_decimal=s1["sunset_decimal"],
        next_sunrise_decimal=s2["sunrise_decimal"],
        timezone_name="Asia/Kolkata",
    )
    assert prod["status"] == "complete"

    with pytest.raises(ValueError, match="max diff=0.0050h"):
        calculate_durmuhurtham_details(
            sunrise_decimal=6.0,
            sunset_decimal=18.0,
            next_sunrise_decimal=6.0,
            dina_hours=12.01,  # 36s off > 0.005h (18s)
            date_str="2027-04-13",
        )


def test_boundary_containment_and_non_overlap_all_weekdays() -> None:
    """Windows stay inside [sunrise, sunset] / [sunset, next_sunrise] and never overlap each other."""
    for day_num in range(3, 10):
        d_str = f"2027-01-0{day_num}"
        details = calculate_durmuhurtham_details(
            sunrise_str="06:45:30",
            date_str=d_str,
            sunset_str="17:55:15",
            next_sunrise_str="06:45:45",
            timezone_name="Asia/Kolkata",
        )
        sr = datetime.fromisoformat(details["sunrise_iso"])
        ss = datetime.fromisoformat(details["sunset_iso"])
        nsr = datetime.fromisoformat(details["next_sunrise_iso"])
        parsed_bounds = []
        day_total_secs = 0.0
        for win in details["windows"]:
            w_start = datetime.fromisoformat(win["start_iso"])
            w_end = datetime.fromisoformat(win["end_iso"])
            parsed_bounds.append((w_start, w_end))
            if win["period"] == "day":
                assert sr <= w_start < w_end <= ss
                day_total_secs += win["duration_seconds"]
            else:
                assert ss <= w_start < w_end <= nsr
        assert day_total_secs <= (ss - sr).total_seconds() + 1e-6
        parsed_bounds.sort(key=lambda pair: pair[0])
        for (_, prev_end), (next_start, _) in zip(parsed_bounds, parsed_bounds[1:]):
            assert prev_end <= next_start


def test_fractional_seconds_nearest_minute_and_full_precision() -> None:
    """Retain seconds internally and round half-up (not truncate) at formatting."""
    rounded = calculate_durmuhurtham(
        sunrise_str="06:30",
        vara="Saturday",
        dina_hours=11.9,
        date_str="2027-04-10",
        merge_contiguous=False,
    )
    assert rounded[0] == "06:30 AM to 07:18 AM"

    exact = calculate_durmuhurtham(
        sunrise_str="06:30:00",
        vara="Saturday",
        dina_hours=11.9,
        date_str="2027-04-10",
        merge_contiguous=False,
        include_seconds=True,
    )
    assert exact[0] == "06:30:00 AM to 07:17:36 AM"


def test_vara_derived_when_omitted_and_json_serializable() -> None:
    """Weekday derives cleanly without locale dependence; detailed output is JSON-serializable."""
    details = calculate_durmuhurtham_details(
        "06:00",
        None,
        12.0,
        "2027-04-09",
        sunset_str="18:00",
        timezone_name="Asia/Kolkata",
        location_name="Hyderabad",
    )
    normalized = calculate_durmuhurtham("06:00", "  friday ", 12.0, "2027-04-09", sunset_str="18:00")
    assert details["formatted"] == normalized == ["08:24 AM to 09:12 AM", "12:24 PM to 01:12 PM"]
    assert details["status"] == "complete"
    assert details["is_complete"] is True
    serialized = json.dumps(details)
    assert "2027-telugu-drik-v1" in serialized


@pytest.mark.parametrize(
    ("date_str", "require_night", "expected_status"),
    [
        ("2027-04-09", True, "complete"),   # Friday (day only)
        ("2027-04-13", True, "complete"),   # Tuesday (day + night)
        ("2027-04-13", False, "partial"),   # Tuesday with omitted night period
    ],
)
def test_details_json_serializable_across_paths(
    date_str: str, require_night: bool, expected_status: str
) -> None:
    """Detailed result is strictly JSON-serializable for complete, night, and partial results."""
    d = calculate_durmuhurtham_details(
        "06:00",
        None,
        12.0,
        date_str,
        sunset_str="18:00",
        next_sunrise_str="06:00" if require_night else None,
        require_night_bounds=require_night,
        timezone_name="Asia/Kolkata",
    )
    assert d["status"] == expected_status
    assert json.loads(json.dumps(d))["formatted"] == d["formatted"]


def test_tradition_rules_immutable_and_order_independent() -> None:
    """Mutating returned config does not alter module globals; slot ordering does not break Sat merge."""
    cfg = get_durmuhurtham_rules()
    cfg["rules"]["Sunday"] = [("day", 0)]
    assert get_durmuhurtham_rules()["rules"]["Sunday"] == [("day", 13)]

    assert _validate_and_normalize_slots([("day", 1), ("day", 0)], merge_contiguous=True) == [
        ("day", 0, 2)
    ]
    with pytest.raises(ValueError, match="merge_contiguous must be a bool"):
        _validate_and_normalize_slots([("day", 0)], merge_contiguous="false")  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="0..14"):
        _validate_and_normalize_slots([("day", 15)], merge_contiguous=True)
    with pytest.raises(ValueError, match="Duplicate"):
        _validate_and_normalize_slots([("day", 1), ("day", 1)], merge_contiguous=True)


def test_merge_contiguous_and_bool_flags_reject_non_boolean() -> None:
    """Strict boolean validation rejects truthy non-bool strings such as 'yes'."""
    with pytest.raises(ValueError, match="merge_contiguous must be a bool"):
        calculate_durmuhurtham(
            sunrise_str="06:00",
            vara="Saturday",
            dina_hours=12.0,
            date_str="2027-01-09",
            merge_contiguous="yes",  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError, match="include_seconds must be a bool"):
        calculate_durmuhurtham(
            sunrise_str="06:00",
            vara="Saturday",
            dina_hours=12.0,
            date_str="2027-01-09",
            include_seconds=1,  # type: ignore[arg-type]
        )


def test_decimal_clock_boundary_conflict() -> None:
    """Tight tolerances reject decimal/clock discrepancies (>= 32s for HH:MM or >= 2s for HH:MM:SS)."""
    with pytest.raises(ValueError, match="conflicts with sunrise_decimal"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunrise_decimal=6.05,  # 3 min diff
            vara="Friday",
            dina_hours=12.0,
            date_str="2027-01-01",
            sunset_str="18:00",
        )

    # 45s diff is also rejected for HH:MM (default 31s)
    with pytest.raises(ValueError, match="conflicts with sunrise_decimal"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunrise_decimal=6.0125,  # 06:00:45
            date_str="2027-01-01",
            sunset_str="18:00",
        )

    # 2s diff is rejected for HH:MM:SS (default 1s)
    with pytest.raises(ValueError, match="conflicts with sunrise_decimal"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00:00",
            sunrise_decimal=6.0 + 2.0 / 3600.0,
            date_str="2027-01-01",
            sunset_str="18:00:00",
        )


@pytest.mark.parametrize(
    ("kwargs", "err_match"),
    [
        ({"sunrise_str": "06:00", "vara": "Friday", "dina_hours": 12.0, "date_str": None}, "date_str is required"),
        ({"sunrise_str": "06:00", "vara": "Friday", "dina_hours": 12.0, "date_str": "2027-1-1"}, "strict 'YYYY-MM-DD'"),
        ({"sunrise_str": "06:00", "vara": "Friday", "dina_hours": 12.0, "date_str": "2027-02-30"}, "Invalid calendar date"),
        ({"sunrise_str": "06:30", "vara": "Monday", "dina_hours": 12.0, "date_str": "2027-01-01"}, "Weekday mismatch"),
        ({"sunrise_str": "06:30", "vara": "Mon", "dina_hours": 12.0, "date_str": "2027-01-01"}, "Unknown weekday"),
        ({"sunrise_str": "6:05", "vara": "Friday", "dina_hours": 12.0, "date_str": "2027-01-01"}, "strict 'HH:MM'"),
        ({"sunrise_str": "+6:05", "vara": "Friday", "dina_hours": 12.0, "date_str": "2027-01-01"}, "strict 'HH:MM'"),
        ({"sunrise_str": "06:60", "vara": "Friday", "dina_hours": 12.0, "date_str": "2027-01-01"}, "out of valid 24-hour"),
        ({"sunrise_str": "06:00", "vara": "Friday", "dina_hours": 0.0, "date_str": "2027-01-01"}, "strictly within"),
        ({"sunrise_str": "06:00", "vara": "Friday", "dina_hours": -5.0, "date_str": "2027-01-01"}, "strictly within"),
        (
            {
                "sunrise_str": "06:00",
                "vara": "Friday",
                "dina_hours": 10.0,
                "date_str": "2027-01-01",
                "sunset_str": "18:00",
            },
            "inconsistent with sunrise/sunset",
        ),
        (
            {
                "sunrise_str": "06:00",
                "vara": "Friday",
                "dina_hours": 12.03,  # 1.8m > tightened 0.02h tolerance
                "date_str": "2027-01-01",
                "sunset_str": "18:00",
            },
            "inconsistent with sunrise/sunset",
        ),
        (
            {
                "sunrise_str": "18:00",
                "vara": "Friday",
                "dina_hours": 12.0,
                "date_str": "2027-01-01",
                "sunset_str": "06:00",
            },
            "strictly after sunrise",
        ),
        (
            {
                "sunrise_str": "06:00",
                "vara": "Friday",
                "dina_hours": 12.0,
                "date_str": "2027-01-01",
                "timezone_name": "Invalid/Zone",
            },
            "Invalid timezone_name",
        ),
        (
            {
                "sunrise_str": "06:00",
                "vara": "Friday",
                "dina_hours": 12.0,
                "date_str": "2027-01-01",
                "tradition": None,
            },
            "non-empty string",
        ),
    ],
)
def test_validation_rejects_bad_inputs(kwargs: dict, err_match: str) -> None:
    """Reject malformed dates/clocks, weekday mismatches, invalid timezones, and bad durations."""
    with pytest.raises(ValueError, match=err_match):
        calculate_durmuhurtham(**kwargs)


def test_tuesday_requires_night_bounds_by_default_and_exposes_partial_status() -> None:
    """Default require_night_bounds=True prevents silent Tuesday night omission; False sets status='partial'."""
    with pytest.raises(ValueError, match="requires next-day sunrise"):
        calculate_durmuhurtham(
            sunrise_str="06:00",
            vara="Tuesday",
            dina_hours=12.0,
            date_str="2027-04-13",
        )

    day_only = calculate_durmuhurtham_details(
        sunrise_str="06:00",
        vara="Tuesday",
        dina_hours=12.0,
        date_str="2027-04-13",
        require_night_bounds=False,
    )
    assert day_only["formatted"] == ["08:24 AM to 09:12 AM"]
    assert day_only["status"] == "partial"
    assert day_only["is_complete"] is False
    assert day_only["omitted_periods"] == [
        {
            "period": "night",
            "index": 6,
            "end_index": 7,
            "reason": "Missing next_sunrise bounds for nighttime Muhurtha calculation",
        }
    ]


def test_dst_rounding_across_spring_forward(monkeypatch: pytest.MonkeyPatch) -> None:
    """Rounding just before the 02:00 EST -> 03:00 EDT jump rounds in UTC to 03:00 AM EDT, never 02:00 AM."""
    from zoneinfo import ZoneInfo

    ny = ZoneInfo("America/New_York")
    # 01:59:40 EST -> +30s in UTC crosses into 03:00 EDT (never nonexistent 02:00)
    pre_jump = datetime(2027, 3, 14, 1, 59, 40, tzinfo=ny)
    rounded_min = _round_local_datetime(pre_jump, precision="minute")
    assert rounded_min.isoformat() == "2027-03-14T03:00:00-04:00"

    # Second-precision rounding across jump: 01:59:59.700 EST -> 03:00:00 EDT
    pre_jump_sec = datetime(2027, 3, 14, 1, 59, 59, 700_000, tzinfo=ny)
    rounded_sec = _round_local_datetime(pre_jump_sec, precision="second")
    assert rounded_sec.isoformat() == "2027-03-14T03:00:00-04:00"

    # End-to-end through calculate_durmuhurtham_details: Saturday 2027-03-13 18:00 -> Sunday 2027-03-14 07:00
    # Night = 12h = 48m/slot. 01:59:40 EST is 479m40s after 18:00 EST. Put sunrise/sunset so slot 10 ends at 01:59:40!
    # 18:00:00 EST -> 06:59:30 EDT = 11h59m30s (719.5m) -> day/night slot: use night 10 spanning 10/15 * 719.5 = 479.667m = 479m40s = 01:59:40 EST!
    custom_rules = {
        wd: [("night", 9)] if wd == "Saturday" else [("day", 0)]
        for wd in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    }
    monkeypatch.setitem(
        _DURMUHURTHAM_TRADITIONS,
        "test_dst_round",
        {
            "name": "DST Round Test",
            "source": "Synthetic DST rounding test",
            "source_version": "test-1",
            "merge_contiguous": False,
            "rules": custom_rules,
        },
    )
    res_min = calculate_durmuhurtham_details(
        sunrise_str="06:00:00",
        date_str="2027-03-13",
        sunset_str="18:00:00",
        next_sunrise_str="06:59:30",  # 11h59m30s elapsed night -> 10/15 = 479m40s -> 01:59:40 EST
        tradition="test_dst_round",
        timezone_name="America/New_York",
        include_seconds=False,
    )
    assert res_min["windows"][0]["end_time"] == "03:00 AM"
    res_sec = calculate_durmuhurtham_details(
        sunrise_str="06:00:00",
        date_str="2027-03-13",
        sunset_str="18:00:00",
        next_sunrise_str="06:59:30",
        tradition="test_dst_round",
        timezone_name="America/New_York",
        include_seconds=True,
    )
    assert res_sec["windows"][0]["end_time"] == "01:59:40 AM"


def test_nighttime_window_across_dst_fall_back(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fall-back DST night (2027-11-06 18:00 EDT -> 2027-11-07 06:00 EST) is 13 physical hours (52m/slot)."""
    custom_rules = {
        wd: [("night", 9), ("night", 10)] if wd == "Saturday" else [("day", 0)]
        for wd in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    }
    monkeypatch.setitem(
        _DURMUHURTHAM_TRADITIONS,
        "test_dst_fallback",
        {
            "name": "DST Fall-Back Test",
            "source": "Synthetic DST fallback test",
            "source_version": "test-1",
            "merge_contiguous": False,
            "rules": custom_rules,
        },
    )
    # 18:00 EDT (-04:00) = 22:00 UTC -> 06:00 EST (-05:00) = 11:00 UTC => 13h elapsed => 52m/slot
    # Slot 9: +468m..+520m from 22:00 UTC = 05:48 UTC..06:40 UTC -> 01:48 EDT (-04:00) to 01:40 EST (-05:00)!
    details = calculate_durmuhurtham_details(
        sunrise_str="06:30",
        date_str="2027-11-06",
        sunset_str="18:00",
        next_sunrise_str="06:00",
        tradition="test_dst_fallback",
        timezone_name="America/New_York",
    )
    assert details["night_muhurtha_minutes"] == pytest.approx(52.0)
    w9, w10 = details["windows"]
    assert w9["start_iso"] == "2027-11-07T01:48:00-04:00"
    assert w9["end_iso"] == "2027-11-07T01:40:00-05:00"
    assert w9["duration_seconds"] == pytest.approx(3120.0)
    assert w10["start_iso"] == "2027-11-07T01:40:00-05:00"
    assert w10["end_iso"] == "2027-11-07T02:32:00-05:00"


def test_index_15_exact_boundary_endpoints(monkeypatch: pytest.MonkeyPatch) -> None:
    """Slot 14 ending at index 15 hits exact sunset / next-sunrise with non-integer fractional muhurthas."""
    custom_rules = {
        wd: [("day", 14), ("night", 14)] if wd == "Tuesday" else [("day", 0)]
        for wd in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    }
    monkeypatch.setitem(
        _DURMUHURTHAM_TRADITIONS,
        "test_end15",
        {
            "name": "Index 15 Endpoint Test",
            "source": "Synthetic endpoint test",
            "source_version": "test-1",
            "merge_contiguous": False,
            "rules": custom_rules,
        },
    )
    details = calculate_durmuhurtham_details(
        sunrise_decimal=6.1234,
        sunset_decimal=17.8534,       # 11.73h -> non-terminating float muhurtha
        next_sunrise_decimal=6.1134,  # 12.26h -> non-terminating float muhurtha
        date_str="2027-01-05",
        tradition="test_end15",
        timezone_name="Asia/Kolkata",
    )
    day_win, night_win = details["windows"]
    assert day_win["end_iso"] == details["sunset_iso"]
    assert night_win["end_iso"] == details["next_sunrise_iso"]
    assert day_win["duration_seconds"] == pytest.approx(details["day_muhurtha_minutes"] * 60.0)
    assert night_win["duration_seconds"] == pytest.approx(details["night_muhurtha_minutes"] * 60.0)


def test_additional_validation_edge_cases() -> None:
    """Reject non-string clocks cleanly, negative/bool tolerances without decimals, missing tz pair, empty strings."""
    with pytest.raises(ValueError, match="strict 'HH:MM'"):
        calculate_durmuhurtham_details(
            sunrise_str=600,  # type: ignore[arg-type]
            sunset_str="18:00",
            date_str="2027-01-03",
        )
    with pytest.raises(ValueError, match="Either sunset .* or dina_hours is required"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            date_str="2027-01-03",
        )
    with pytest.raises(ValueError, match="clock_decimal_tolerance_seconds must be finite and >= 0"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunset_str="18:00",
            date_str="2027-01-03",
            clock_decimal_tolerance_seconds=-1,
        )
    with pytest.raises(ValueError, match="clock_decimal_tolerance_seconds must be finite and >= 0"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunset_str="18:00",
            date_str="2027-01-03",
            clock_decimal_tolerance_seconds=True,  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError, match="timezone_name must be a non-empty string"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunset_str="18:00",
            date_str="2027-01-03",
            timezone_name="",
        )
    with pytest.raises(ValueError, match="location_name must be a non-empty string"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunset_str="18:00",
            date_str="2027-01-03",
            location_name="   ",
        )
    with pytest.raises(ValueError, match="timezone_name is required"):
        calculate_durmuhurtham_details(
            sunrise_str="06:00",
            sunset_str="18:00",
            next_sunrise_str="06:00",
            date_str="2027-04-13",
            next_sunrise_timezone_name="Asia/Kolkata",
        )


def test_karana_interpolation_360_wraparound() -> None:
    """Karana interpolation unwraps across the 360° -> 0° Amavasya-Pratipada transition."""
    # Amavasya crossing: today 350° -> tomorrow 2° (unwrapped 362°), step 12°/24h (=0.5°/h)
    # Tithi 1 K1 boundary target = 6° -> 366° -> (366 - 350) / 12 * 24 = 32.0h (08:00 next morning)
    assert interpolate_karana_hour(6.0, 350.0, 362.0) == pytest.approx(32.0)
    # Target 354° inside same day: (354 - 350) / 12 * 24 = 8.0h
    assert interpolate_karana_hour(354.0, 350.0, 362.0) == pytest.approx(8.0)
    # Already-passed target 354° when today=356° stays negative (-4h), never wraps +360° to 716h
    assert interpolate_karana_hour(354.0, 356.0, 368.0) == pytest.approx(-4.0)


def test_savana_karanas_ist_timezone_and_morning_boundary() -> None:
    """Verify 00:00 UT elongations are shifted to local IST (+5.5h) and windowed by sunrise."""
    # Real 97AYSM elongations around Apr 6-9, 2027 (JD .5 = 00:00 UT = 05:30 IST):
    # Apr 7: Kimstughna ends ~16:56-17:00 IST, Bava ends ~04:30 AM IST next day.
    elong_apr7 = {-2: 335.0, -1: 347.8993, 0: 0.0658, 1: 12.5226, 2: 25.2288, 3: 38.1290}
    res_apr7 = compute_savana_karanas(elong_apr7, sunrise_h=5.88, next_sunrise_h=5.88, tz_offset_hours=5.5)
    assert [r["name"] for r in res_apr7] == ["Kimstughna", "Bava"]
    assert res_apr7[0]["end_h"] == pytest.approx(17.0, abs=0.1)
    assert res_apr7[1]["end_h"] == pytest.approx(28.5, abs=0.1)

    # Apr 12-14: 00:00 UT = 05:30 IST; Gara ends ~06:34 AM IST on Apr 13 (NOT Apr 12).
    elong_apr13 = {-2: 51.1627, -1: 64.2744, 0: 77.4197, 1: 90.5676, 2: 103.65}
    res_apr13 = compute_savana_karanas(elong_apr13, sunrise_h=5.82, next_sunrise_h=5.80, tz_offset_hours=5.5)
    assert [r["name"] for r in res_apr13] == ["Gara", "Vanija", "Vishti"]
    assert res_apr13[0]["end_h"] == pytest.approx(6.57, abs=0.05)

    # Negative UTC offset (e.g. UTC-4 New York): Sāvana day [6:00, 30:00) local = [10:00, 34:00) UT,
    # so it spans across seg 0->1 and seg 1->2 cleanly.
    elong_nyc = {-1: 348.0, 0: 0.0, 1: 12.0, 2: 24.0, 3: 36.0}
    res_nyc = compute_savana_karanas(elong_nyc, sunrise_h=6.0, next_sunrise_h=6.0, tz_offset_hours=-4.0)
    assert [r["name"] for r in res_nyc] == ["Kimstughna", "Bava"]
    assert res_nyc[0]["end_h"] == pytest.approx(8.0, abs=0.05)
    assert res_nyc[1]["end_h"] == pytest.approx(20.0, abs=0.05)


def test_main_type_hints_and_location_context_tz_format() -> None:
    """Verify main.py annotations resolve cleanly, health route works, half-set coords raise, and timezone_basis uses UTC±HH:MM."""
    import asyncio
    import main

    hints = typing.get_type_hints(main._get_or_scrape_panchang)
    assert "return" in hints
    ctx = main.build_location_context(
        calculation_lat=17.385,
        calculation_lon=78.4867,
        calculation_name="Hyderabad",
        calculation_tz_offset=5.5,
        calculation_tz_name="Asia/Kolkata",
    )
    assert ctx["notes"]["timezone_basis"] == "Asia/Kolkata (UTC+05:30)"

    with pytest.raises(ValueError, match="both be provided or both omitted"):
        main.build_location_context(calculation_lat=17.385)

    default_ctx = main.build_location_context()
    assert default_ctx["calculation_source"] == "server_default"
    tz_name = default_ctx["calculation_location"]["timezone_name"]
    assert tz_name == "Asia/Kolkata"
    assert _resolve_tzinfo(tz_name) is not None

    health_payload = asyncio.run(main.health_check())
    assert health_payload["status"] == "online"
    assert hasattr(main, "readiness_check")
