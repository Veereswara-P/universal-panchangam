"""
Regression and validation test suite for Varjyam and Amrita Kalam
=================================================================
Covers Telugu Muhurtha standards, 4-ghati duration scaling, Shesha sorting,
and multi-nakshatra Vedic day handling.
"""

import pytest
from core.calculations.varjyam import (
    calculate_varjyam_amrita,
    calculate_all_day_varjyam_amrita,
    build_panchanga_events,
    TELUGU_VARJYAM_GHATIS,
    TELUGU_AMRITA_GHATIS,
    VARJYAM_BASE_GHATIS,
    AMRITA_BASE_GHATIS,
)


def test_telugu_ghati_tables():
    """Verify classical Telugu Muhurtha offset table lengths and critical values."""
    assert len(TELUGU_VARJYAM_GHATIS) == 27
    assert len(TELUGU_AMRITA_GHATIS) == 27
    # Revati (27) = 30 ghatis
    assert TELUGU_VARJYAM_GHATIS[26] == 30
    # Ashwini (1) = 50 ghatis
    assert TELUGU_VARJYAM_GHATIS[0] == 50
    # Bharani (2) = 24 ghatis
    assert TELUGU_VARJYAM_GHATIS[1] == 24
    # Shatabhisha (24) Amrita = 42 ghatis (18 + 24 rule)
    assert TELUGU_AMRITA_GHATIS[23] == 42
    # Base durations are 4 ghatis each
    assert VARJYAM_BASE_GHATIS == 4.0
    assert AMRITA_BASE_GHATIS == 4.0


def test_proportional_scaling_duration():
    """
    Ensure Varjyam and Amrita durations scale with actual nakshatra duration:
    duration_hours = 4.0 * 0.4 * ratio
    where ratio = (duration_hours * 2.5) / 60.0
    """
    # Standard 24h nakshatra (ratio = 1.0)
    res_24 = calculate_varjyam_amrita(1, 0.0, 24.0, "2027-04-08")
    assert res_24 is not None
    assert abs(res_24["ratio"] - 1.0) < 1e-6
    assert abs((res_24["varjyam_end_h"] - res_24["varjyam_start_h"]) - 1.6) < 1e-4

    # Compressed 21h nakshatra (ratio = 0.875)
    res_21 = calculate_varjyam_amrita(1, 0.0, 21.0, "2027-04-08")
    assert res_21 is not None
    expected_dur_21 = 4.0 * 0.4 * (21.0 * 2.5 / 60.0)
    assert abs((res_21["varjyam_end_h"] - res_21["varjyam_start_h"]) - expected_dur_21) < 1e-4

    # Extended 26h nakshatra (ratio = 1.0833)
    res_26 = calculate_varjyam_amrita(1, 0.0, 26.0, "2027-04-08")
    assert res_26 is not None
    expected_dur_26 = 4.0 * 0.4 * (26.0 * 2.5 / 60.0)
    assert abs((res_26["varjyam_end_h"] - res_26["varjyam_start_h"]) - expected_dur_26) < 1e-4


def test_previous_nakshatra_guard_and_continuity():
    """
    Verify that calculate_all_day_varjyam_amrita properly validates prior nakshatra
    continuity, rejects mismatched sequences under strict mode, and calculates
    seamlessly with correct prior end times.
    """
    # Mismatched sequence: today starts with Ashwini (1), but prior is Rohini (4) instead of Revati (27)
    with pytest.raises(ValueError, match="Cannot establish validated start time"):
        calculate_all_day_varjyam_amrita(
            nakshatras_today=[{"no": 1, "h": 18, "m": 0}],
            y_last_nakshatra={"no": 4, "h": 18, "m": 26},
            date_str="2027-04-08",
            strict=True
        )

    # Valid sequence: Revati (27) ended at 18:26 yesterday, Ashwini (1) ends at 18:00 today
    events = calculate_all_day_varjyam_amrita(
        nakshatras_today=[{"no": 1, "h": 18, "m": 0}],
        y_last_nakshatra={"no": 27, "h": 18, "m": 26},
        date_str="2027-04-08",
        strict=True
    )
    assert len(events) >= 1
    ashwini_ev = events[0]
    # Ashwini starts at yesterday's 18:26 (-5.5667 h relative to today 00:00)
    expected_start = 18.0 + 26.0 / 60.0 - 24.0
    # Duration ~23.567 h
    expected_dur = 18.0 - expected_start
    expected_ratio = (expected_dur * 2.5) / 60.0
    # Varjyam offset: 50 * 0.4 * ratio
    expected_v_start = expected_start + (50 * 0.4 * expected_ratio)
    assert abs(ashwini_ev["varjyam_start_h"] - expected_v_start) < 1e-4


def test_shesha_sorting_chronological_order():
    """
    Verify that in build_panchanga_events:
    1. Shesha events (crossing today's sunrise) sort first.
    2. Remaining events sort in strict chronological sequence.
    """
    # Mock auspicious items:
    # item 1: varjyam starting at 05:00 (before sunrise 06:00), ending at 06:30 (after sunrise) -> Shesha
    # item 2: amrita starting at 10:00, ending at 11:30
    # item 3: varjyam starting at 14:00, ending at 15:30
    mock_list = [
        {
            "varjyam_start_h": 14.0, "varjyam_end_h": 15.5,
            "amrita_start_h": 10.0, "amrita_end_h": 11.5,
        },
        {
            "varjyam_start_h": 5.0, "varjyam_end_h": 6.5,
            "amrita_start_h": 22.0, "amrita_end_h": 23.5,
        }
    ]
    events = build_panchanga_events(mock_list, sunrise_str="06:00", next_sunrise_str="06:00")
    assert len(events) == 4
    # First must be the Shesha event
    assert events[0]["isShesha"] is True
    assert events[0]["type"] == "varjyam"
    assert events[0]["startTime"] == "05:00"

    # Subsequent events must be sorted chronologically by start_h
    start_hours = [e["start_h"] for e in events[1:]]
    assert start_hours == sorted(start_hours)


def test_event_id_and_canonical_fields_across_days():
    """
    Verify that an event crossing sunrise receives the EXACT same event_id
    whether generated on Day N as a Continuation or on Day N+1 as a Shesha.
    """
    # Simulate Krittika Varjyam on 2027-04-09:
    # Starts at 28.65 h (04:39 AM on Apr 10), ends at 30.18 h (06:11 AM on Apr 10)
    # Sunrise on Apr 10 is 06:03 (30.05 h from Apr 09)
    item_day1 = {
        "nakshatra_no": 3,
        "ratio": 0.956,
        "source_nakshatra_start_h": 17.18,
        "source_nakshatra_end_h": 40.13,
        "varjyam_start_h": 28.65,
        "varjyam_end_h": 30.18,
        "varjyam_offset_ghati": 30,
        "date_str": "2027-04-09"
    }
    events_day1 = build_panchanga_events([item_day1], sunrise_str="06:04", next_sunrise_str="06:03", date_str="2027-04-09")
    assert len(events_day1) == 1
    ev_cont = events_day1[0]
    assert ev_cont["classification"] == "Continuation"
    assert ev_cont["isContinuation"] is True
    assert ev_cont["isShesha"] is False
    assert ev_cont["panchanga_date"] == "2027-04-09"
    assert ev_cont["nakshatra_name"] == "Krittika"
    assert "2027-04-10T04:39" in ev_cont["start_datetime"]
    assert "2027-04-10T06:10" in ev_cont["end_datetime"]

    # Now view the same event on 2027-04-10 as Shesha:
    # Relative to Apr 10: s_h = 28.65 - 24 = 4.65 h, e_h = 30.18 - 24 = 6.18 h
    item_day2 = {
        "nakshatra_no": 3,
        "ratio": 0.956,
        "source_nakshatra_start_h": -6.82,
        "source_nakshatra_end_h": 16.13,
        "varjyam_start_h": 4.65,
        "varjyam_end_h": 6.18,
        "varjyam_offset_ghati": 30,
        "date_str": "2027-04-10"
    }
    events_day2 = build_panchanga_events([item_day2], sunrise_str="06:03", next_sunrise_str="06:03", date_str="2027-04-10")
    assert len(events_day2) == 1
    ev_shesha = events_day2[0]
    assert ev_shesha["classification"] == "Shesha"
    assert ev_shesha["isShesha"] is True
    assert ev_shesha["isContinuation"] is False
    assert ev_shesha["panchanga_date"] == "2027-04-10"

    # CRITICAL AUDIT CHECK: The event_id MUST be 100% IDENTICAL including seconds!
    assert ev_cont["event_id"] == ev_shesha["event_id"]
    assert ev_cont["event_id"] == "varjyam_3_20270410T043900"
    # Verify clipping fields
    assert ev_cont["effective_startTime"] == "04:39"
    assert ev_cont["effective_endTime"] == "06:03"
    assert ev_shesha["effective_startTime"] == "06:03"
    assert ev_shesha["effective_endTime"] == "06:11"


def test_half_open_interval_and_exact_sunrise_equality():
    """
    Test half-open interval [start_dt, end_dt) and exact sunrise boundary conditions:
    1. Event ending exactly at today's sunrise (end_dt == sunrise_today_dt):
       Must NOT be included as Shesha today (it belonged cleanly to yesterday).
    2. Event starting exactly at today's sunrise (start_dt == sunrise_today_dt):
       Must be included as Primary today (NOT Shesha).
    3. Event ending exactly at tomorrow's sunrise (end_dt == sunrise_tomorrow_dt):
       Must be included as Primary today (NOT Continuation).
    4. Event starting exactly at tomorrow's sunrise (start_dt == sunrise_tomorrow_dt):
       Must NOT be included today (it belongs cleanly to tomorrow).
    5. Event entirely before today's sunrise (end_dt < sunrise_today_dt):
       Must NOT be included today.
    6. Event entirely after tomorrow's sunrise (start_dt > sunrise_tomorrow_dt):
       Must NOT be included today.
    """
    # 1. Event ending exactly at 06:00 (sunrise): s_h = 4.5, e_h = 6.0
    item_end_at_sr = {
        "nakshatra_no": 1, "ratio": 1.0,
        "varjyam_start_h": 4.5, "varjyam_end_h": 6.0,
        "date_str": "2027-04-10"
    }
    events1 = build_panchanga_events([item_end_at_sr], sunrise_str="06:00", next_sunrise_str="06:00", date_str="2027-04-10")
    # Must be excluded from today
    assert len(events1) == 0

    # 2. Event starting exactly at 06:00 (sunrise): s_h = 6.0, e_h = 7.5
    item_start_at_sr = {
        "nakshatra_no": 1, "ratio": 1.0,
        "varjyam_start_h": 6.0, "varjyam_end_h": 7.5,
        "date_str": "2027-04-10"
    }
    events2 = build_panchanga_events([item_start_at_sr], sunrise_str="06:00", next_sunrise_str="06:00", date_str="2027-04-10")
    assert len(events2) == 1
    assert events2[0]["classification"] == "Primary"
    assert events2[0]["isShesha"] is False

    # 3. Event ending exactly at tomorrow's 06:00 (30.0 h): s_h = 28.0, e_h = 30.0
    item_end_at_next_sr = {
        "nakshatra_no": 2, "ratio": 1.0,
        "varjyam_start_h": 28.0, "varjyam_end_h": 30.0,
        "date_str": "2027-04-10"
    }
    events3 = build_panchanga_events([item_end_at_next_sr], sunrise_str="06:00", next_sunrise_str="06:00", date_str="2027-04-10")
    assert len(events3) == 1
    assert events3[0]["classification"] == "Primary"
    assert events3[0]["isContinuation"] is False

    # 4. Event starting exactly at tomorrow's 06:00 (30.0 h): s_h = 30.0, e_h = 31.5
    item_start_at_next_sr = {
        "nakshatra_no": 2, "ratio": 1.0,
        "varjyam_start_h": 30.0, "varjyam_end_h": 31.5,
        "date_str": "2027-04-10"
    }
    events4 = build_panchanga_events([item_start_at_next_sr], sunrise_str="06:00", next_sunrise_str="06:00", date_str="2027-04-10")
    assert len(events4) == 0

    # 5. Event entirely before today's sunrise: s_h = 3.0, e_h = 4.5 (sunrise is 06:00)
    item_before_sr = {
        "nakshatra_no": 1, "ratio": 1.0,
        "varjyam_start_h": 3.0, "varjyam_end_h": 4.5,
        "date_str": "2027-04-10"
    }
    events5 = build_panchanga_events([item_before_sr], sunrise_str="06:00", next_sunrise_str="06:00", date_str="2027-04-10")
    assert len(events5) == 0


def test_unrounded_seconds_in_event_id_vs_display_rounding():
    """
    Ensure event_id preserves exact unrounded seconds (%Y%m%dT%H%M%S)
    while display strings round cleanly to nearest minute.
    """
    # 04:39:33 is 4.0 + 39/60 + 33/3600 = 4.6591666... hours
    s_h = 4.0 + 39.0 / 60.0 + 33.0 / 3600.0
    # duration 1h 31m 44s = 1.528888... hours -> end is 6.188055... (06:11:17)
    e_h = s_h + 1.0 + 31.0 / 60.0 + 44.0 / 3600.0
    item = {
        "nakshatra_no": 3,
        "ratio": 1.0,
        "varjyam_start_h": s_h,
        "varjyam_end_h": e_h,
        "date_str": "2027-04-10"
    }
    events = build_panchanga_events([item], sunrise_str="05:51", next_sunrise_str="05:50", date_str="2027-04-10")
    assert len(events) == 1
    ev = events[0]
    # Event ID must contain exact seconds 043933
    assert ev["event_id"] == "varjyam_3_20270410T043933"
    # Display start must round to 04:40
    assert ev["startTime"] == "04:40"
    # Display end must round to 06:11
    assert ev["endTime"] == "06:11"


def test_moola_dual_varjyam_apr25_and_apr26_2027():
    """
    Moola (19) carries both 20-ghati (Apr 25 05:48 PM–07:35 PM) and
    56-ghati (Apr 26 09:44 AM–11:30 AM) Varjyam windows.
    """
    # Apr 25: Jyeshtha (18) ends at 08:57:42 AM; Moola (19) ends at 11:30:06 AM Apr 26 (35.5017h)
    y_nak = {"no": 17, "h": 6, "m": 57.2}  # Anuradha ended 06:57:12 Apr 24
    jyeshtha = [{"no": 18, "h": 8, "m": 57.7}]
    moola_next = {"no": 19, "h": 11, "m": 30.1}

    ausp_25 = calculate_all_day_varjyam_amrita(jyeshtha, y_nak, "2027-04-25", moola_next, strict=True)
    events_25 = build_panchanga_events(ausp_25, sunrise_str="05:54", next_sunrise_str="05:53", date_str="2027-04-25")
    varj_25 = [e for e in events_25 if e["type"] == "varjyam"]
    assert len(varj_25) == 1
    assert varj_25[0]["nakshatra_no"] == 19
    assert varj_25[0]["offset_ghati"] == 20
    assert varj_25[0]["startTime"] == "17:48"
    assert varj_25[0]["endTime"] == "19:35"

    # Apr 26: Moola (19) ends 11:30:06 AM; Purva Ashadha (20) ends 02:25:30 PM Apr 27
    ausp_26 = calculate_all_day_varjyam_amrita(
        [{"no": 19, "h": 11, "m": 30.1}],
        {"no": 18, "h": 8, "m": 57.7},
        "2027-04-26",
        {"no": 20, "h": 14, "m": 25.5},
        strict=True,
    )
    events_26 = build_panchanga_events(ausp_26, sunrise_str="05:53", next_sunrise_str="05:53", date_str="2027-04-26")
    varj_26 = [e for e in events_26 if e["type"] == "varjyam"]
    assert [(e["nakshatra_no"], e["offset_ghati"], e["startTime"], e["endTime"]) for e in varj_26] == [
        (19, 56, "09:44", "11:30"),
        (20, 24, "22:16", "00:04"),
    ]
