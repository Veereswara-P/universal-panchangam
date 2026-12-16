"""Tests for Sāvana-day windowing of pre-tabulated TNY endings."""

from core.calculations.savana_tny import extract_savana_tny_items
from core.calculations.varjyam import calculate_all_day_varjyam_amrita


def test_apr22_and_apr23_2027_nakshatra_savana_boundary():
    """
    Apr 21 raw: Swati (15) ends 28:44.2 (04:44 AM Apr 22)
    Apr 22 raw: [] (999999100.0)
    Apr 23 raw: Vishakha (16) ends 05:32.7 AM (< Hyderabad SR 05:55 AM and Rajahmundry SR 05:42 AM)
    Apr 24 raw: Anuradha (17) ends 06:57.2 AM (> Apr 24 SR 05:54 AM)

    Therefore:
    - Apr 22 must show Vishakha (16) ending 29:32.7 (05:33 AM, Apr 23), NOT పూర్తి.
    - Apr 23 must show Anuradha (17) పూర్తి (ahoratram), NOT Vishakha!
    """
    apr21 = [{"no": 15, "h": 28, "m": 44.2}]
    apr22 = []
    apr23 = [{"no": 16, "h": 5, "m": 32.7}]
    apr24 = [{"no": 17, "h": 6, "m": 57.2}]

    sr22 = 5 + 56 / 60.0
    sr23 = 5 + 55 / 60.0
    sr24 = 5 + 54 / 60.0

    # April 22 check
    items22, prior22, next22 = extract_savana_tny_items(
        {-1: apr21, 0: apr22, 1: apr23, 2: apr24},
        sunrise_h=sr22,
        next_sunrise_h=sr23,
        cycle_len=27,
    )
    assert len(items22) == 1
    assert items22[0] == {"no": 16, "h": 29, "m": 32.7, "ends_today": True}
    assert prior22 == {"no": 15, "h": 28, "m": 44.2}
    assert next22 == {"no": 17, "h": 30, "m": 57.2}

    varj22 = calculate_all_day_varjyam_amrita(items22, prior22, "2027-04-22", next22, strict=True)
    assert [v["nakshatra_no"] for v in varj22] == [16, 17]

    # April 23 check
    items23, prior23, next23 = extract_savana_tny_items(
        {-2: apr21, -1: apr22, 0: apr23, 1: apr24},
        sunrise_h=sr23,
        next_sunrise_h=sr24,
        cycle_len=27,
    )
    assert len(items23) == 1
    assert items23[0]["no"] == 17
    assert items23[0]["is_ahoratram"] is True
    assert items23[0]["ends_today"] is False
    assert items23[0]["h"] == 6
    assert items23[0]["m"] == 57.2
    assert prior23 == {"no": 16, "h": 29, "m": 32.7}

    varj23 = calculate_all_day_varjyam_amrita(items23, prior23, "2027-04-23", next23, strict=True)
    assert len(varj23) == 1
    assert varj23[0]["nakshatra_no"] == 17
    assert varj23[0]["varjyam"] == "09:47 AM to 11:28 AM"


def test_apr24_and_apr25_2027_tithi_savana_boundary():
    """Tithi 19 ends 05:42.2 AM on Apr 25 (< SR 05:54 AM), so it ends on Apr 24 Sāvana day."""
    apr23 = [{"no": 18, "h": 28, "m": 21.2}]
    apr24 = []
    apr25 = [{"no": 19, "h": 5, "m": 42.2}]
    apr26 = [{"no": 20, "h": 7, "m": 37.2}]

    sr = 5 + 54 / 60.0
    items24, _, _ = extract_savana_tny_items(
        {-1: apr23, 0: apr24, 1: apr25, 2: apr26},
        sunrise_h=sr,
        next_sunrise_h=sr,
        cycle_len=30,
    )
    assert items24 == [{"no": 19, "h": 29, "m": 42.2, "ends_today": True}]

    items25, _, _ = extract_savana_tny_items(
        {-2: apr23, -1: apr24, 0: apr25, 1: apr26},
        sunrise_h=sr,
        next_sunrise_h=sr,
        cycle_len=30,
    )
    assert len(items25) == 1
    assert items25[0]["no"] == 20
    assert items25[0]["is_ahoratram"] is True


def test_apr05_and_apr06_2027_removes_stale_pre_sunrise_tithi():
    """On Apr 6 (SR 06:07), Tithi 29 at 05:40.9 already ended before sunrise and moves to Apr 5."""
    apr05 = []
    apr06 = [{"no": 29, "h": 5, "m": 40.9}, {"no": 30, "h": 29, "m": 21.1}]

    sr05 = 6 + 8 / 60.0
    sr06 = 6 + 7 / 60.0
    sr07 = 6 + 6 / 60.0

    items05, _, _ = extract_savana_tny_items({0: apr05, 1: apr06}, sr05, sr06, cycle_len=30)
    assert items05 == [{"no": 29, "h": 29, "m": 40.9, "ends_today": True}]

    items06, _, _ = extract_savana_tny_items({-1: apr05, 0: apr06}, sr06, sr07, cycle_len=30)
    assert items06 == [{"no": 30, "h": 29, "m": 21.1, "ends_today": True}]


def test_early_summer_sunrise_before_0530_shifts_forward():
    """When observer sunrise is 05:25 AM (< 05:30 TNY epoch), a 29:28 entry on D-1 lands on D."""
    d_minus_1 = [{"no": 10, "h": 29, "m": 28.0}]
    d_zero = [{"no": 11, "h": 28, "m": 15.0}]
    sr = 5 + 25 / 60.0

    items_prev, _, _ = extract_savana_tny_items({0: d_minus_1, 1: d_zero}, sr, sr, cycle_len=30)
    assert len(items_prev) == 1
    assert items_prev[0]["no"] == 10
    assert items_prev[0]["is_ahoratram"] is True

    items_cur, _, _ = extract_savana_tny_items({-1: d_minus_1, 0: d_zero}, sr, sr, cycle_len=30)
    assert items_cur == [
        {"no": 10, "h": 5, "m": 28.0, "ends_today": True},
        {"no": 11, "h": 28, "m": 15.0, "ends_today": True},
    ]
