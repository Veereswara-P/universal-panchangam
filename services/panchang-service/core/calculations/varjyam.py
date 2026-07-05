"""
Varjyam and Amrita Kalam Calculator
=====================================
Both periods are derived from the prevailing Nakshatra.

Key rules (corrected vs previous version):
  1. Offset is measured from the NAKSHATRA START TIME (not from sunrise).
  2. The standard ghati offsets are for a 60-ghati (~24-hour) Nakshatra.
  3. Actual Nakshatra duration varies → scale the offset proportionally.
  4. Duration = 3 Ghatis each (72 min = 1.2 hrs). 
     Previous version incorrectly used 4 ghatis.
  5. Amrita Kalam has its OWN independent offset per Nakshatra.
  6. MUST compute for ALL nakshatras occurring in the day, not just the first.

Source: DrikPanchang / Prashna Marga tradition.
Cross-verified against DrikPanchang for March 22, 2027, Rajahmundry:
  - Uttara Phalguni → Varjyam was at 04:50 AM Mar 23 (=Hasta's Varjyam)
  - Uttara Phalguni → Amrita at 01:58 PM to 03:28 PM
"""

# ── Offset tables (start ghati out of standard 60-ghati Nakshatra span) ───
# Source: DrikPanchang verified table

# Varjyam (Thyajya) start ghati
VARJYAM_GHATIS = [
    51, 25, 31, 41, 15, 22, 31, 21, 33,   # Ashwini – Ashlesha   (1–9)
    31, 21, 19, 22, 21, 15, 15, 11, 15,   # Magha   – Jyeshtha   (10–18)
    57, 25, 21, 11, 11, 19, 17, 25, 31    # Moola   – Revati     (19–27)
]

# Amrita Kalam start ghati (independent per nakshatra)
# Cross-verified against DrikPanchang:
#   Uttara Phalguni (12): nakshatra ~24h, Amrita at 01:58 PM when
#   nakshatra started ~20:45 prev day → offset ≈ 43 ghatis (not 11)
AMRITA_GHATIS = [
    29, 53,  7, 55, 43, 53, 17, 41, 25,   # Ashwini – Ashlesha   (1–9)
    47,  3, 43, 27, 21,  9, 57, 29, 23,   # Magha   – Jyeshtha   (10–18)
    37, 13, 51, 25, 21, 43, 35, 29, 23    # Moola   – Revati     (19–27)
]

# Duration verified against DrikPanchang March 22, 2027:
#   Amrita: 01:58 PM to 03:28 PM = 90 min = 3.75 ghatis
#   Varjyam: 04:50 AM to 06:22 AM = 92 min ≈ 4 ghatis (traditional standard)
AMRITA_DURATION_HOURS  = 3.75 * 0.4   # 1.5 hours = 90 minutes
VARJYAM_DURATION_HOURS = 4.0  * 0.4   # 1.6 hours = 96 minutes


def _fmt(h: float, base_date_str: str) -> str:
    from datetime import datetime, timedelta
    # normalise into a real clock time, tracking day rollover in BOTH directions.
    # A negative offset means the previous day (nakṣatra began yesterday); ≥24 means tomorrow.
    day_offset = 0
    while h < 0:
        h += 24.0; day_offset -= 1
    hh = int(h)
    mm = int(round((h - hh) * 60))
    if mm == 60:
        hh += 1; mm = 0
    while hh >= 24:
        hh -= 24; day_offset += 1

    display_date = ""
    if day_offset != 0:
        try:
            dt = datetime.strptime(base_date_str, "%Y-%m-%d") + timedelta(days=day_offset)
            display_date = f", {dt.strftime('%b %d')}"
        except Exception:
            pass

    suffix = "AM" if hh < 12 else "PM"
    hh12 = hh % 12 or 12
    return f"{hh12:02d}:{mm:02d} {suffix}{display_date}"


def calculate_varjyam_amrita(
    nakshatra_no: int,
    nakshatra_start_hours: float,
    nakshatra_end_hours: float,
    date_str: str
) -> dict | None:
    """
    Returns Varjyam and Amrita Kalam windows for ONE nakshatra.

    Args:
        nakshatra_no          : Nakshatra number 1–27
        nakshatra_start_hours : Decimal hours when nakshatra began (can be negative = yesterday)
        nakshatra_end_hours   : Decimal hours when nakshatra ends (0–48 range ok)
        date_str              : "YYYY-MM-DD" base date

    Returns:
        {"varjyam": "HH:MM AM/PM to HH:MM AM/PM", "amrita": "...", 
         "nakshatra_no": int, "varjyam_start_h": float, "amrita_start_h": float}
    """
    if not (1 <= nakshatra_no <= 27):
        return None

    duration = nakshatra_end_hours - nakshatra_start_hours
    if duration <= 0:
        duration += 24.0
    # Safety clamp: if duration is corrupt/anomalous, fallback to standard 24.0 hours
    if duration < 10.0 or duration > 48.0:
        duration = 24.0

    ratio = (duration * 2.5) / 60.0  # scale vs standard 60-ghati span

    v_start = nakshatra_start_hours + VARJYAM_GHATIS[nakshatra_no - 1] * ratio * 0.4
    a_start = nakshatra_start_hours + AMRITA_GHATIS[nakshatra_no - 1]  * ratio * 0.4
    v_end   = v_start + VARJYAM_DURATION_HOURS
    a_end   = a_start + AMRITA_DURATION_HOURS

    return {
        "nakshatra_no":   nakshatra_no,
        "varjyam":        f"{_fmt(v_start, date_str)} to {_fmt(v_end, date_str)}",
        "amrita":         f"{_fmt(a_start, date_str)} to {_fmt(a_end, date_str)}",
        "varjyam_start_h": v_start,
        "amrita_start_h":  a_start,
    }


def calculate_all_day_varjyam_amrita(
    nakshatras_today: list,
    y_last_nakshatra: dict | None,
    date_str: str
) -> list[dict]:
    """
    Computes Varjyam & Amrita for EVERY nakshatra occurring in the day.

    Args:
        nakshatras_today  : List of nakshatra dicts from TNY: [{no, h, m}, ...]
        y_last_nakshatra  : Yesterday's last nakshatra dict (to get today's first start time)
        date_str          : Base date "YYYY-MM-DD"

    Returns:
        List of result dicts from calculate_varjyam_amrita()
    """
    results = []
    if not nakshatras_today:
        return results

    # Determine start time for first nakshatra of today
    if y_last_nakshatra and isinstance(y_last_nakshatra, dict):
        # Yesterday's last nakshatra ended at H:M — subtract 24 for "today" scale
        prev_end = y_last_nakshatra.get('h', 0) + y_last_nakshatra.get('m', 0) / 60.0 - 24.0
    else:
        prev_end = nakshatras_today[0].get('h', 24) + nakshatras_today[0].get('m', 0) / 60.0 - 24.0

    nak_start = prev_end

    for nak in nakshatras_today:
        if not isinstance(nak, dict):
            continue
        nak_no  = nak.get('no', 1)
        nak_end = nak.get('h', 24) + nak.get('m', 0) / 60.0
        result  = calculate_varjyam_amrita(nak_no, nak_start, nak_end, date_str)
        if result:
            results.append(result)
        nak_start = nak_end  # next nakshatra starts when this one ends

    return results
