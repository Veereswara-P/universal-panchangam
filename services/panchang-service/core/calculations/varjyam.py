"""
Varjyam (Thyajya) and Amrita Kalam Calculator — Telugu Panchangam Standards
============================================================================
Source: Muhurtha Marthanda / Kalaprakashika (Traditional Telugu Panchangam)

Rules:
1. Offset is measured from NAKSHATRA START TIME (0-based elapsed ghatis).
2. Standard Nakshatra duration = 60 ghatis (24 hours).
3. Proportional scaling: ratio = (true_duration_hours * 2.5) / 60.0
4. Both Varjyam and Amrita Kalam last 4 Ghatis (scaled: 4.0 * ratio * 0.4 hours).
5. Computes across all nakshatras occurring in the Vedic day (Sunrise to Next Sunrise).
"""

from datetime import datetime, timedelta
from .nakshatra import NAKSHATRA_NAMES

TELUGU_NAKSHATRA_NAMES = [
    "అశ్విని", "భరణి", "కృత్తిక", "రోహిణి", "మృగశిర", "ఆర్ద్ర",
    "పునర్వసు", "పుష్యమి", "ఆశ్లేష",
    "మఖ", "పూర్వఫల్గుణి (పుబ్బ)", "ఉత్తరఫల్గుణి (ఉత్తర)", "హస్త", "చిత్త",
    "స్వాతి", "విశాఖ", "అనూరాధ", "జ్యేష్ఠ",
    "మూల", "పూర్వాషాఢ", "ఉత్తరాషాఢ", "శ్రవణం",
    "ధనిష్ఠ", "శతభిషం", "పూర్వాభాద్ర", "ఉత్తరాభాద్ర", "రేవతి"
]

# ── Telugu Muhurtha Offset Tables (Elapsed Ghatis from Nakshatra Start) ───

# Varjyam (Thyajya) start ghati (1: Ashwini .. 27: Revati)
# Source: Muhurtha Martanda / Kalamrita / Telugu Panchangam Standards
TELUGU_VARJYAM_GHATIS = [
    50, 24, 30, 40, 14, 21, 30, 20, 32,   # Ashwini – Ashlesha   (1–9)
    30, 20, 18, 21, 20, 14, 14, 10, 14,   # Magha   – Jyeshtha   (10–18)
    56, 24, 20, 10, 10, 18, 16, 24, 30    # Moola   – Revati     (19–27)
]

# Amrita Kalam start ghati (1: Ashwini .. 27: Revati)
# Note: Shatabhisha (24) uses 42 ghatis (18 + 24), with 43 recorded as variant.
TELUGU_AMRITA_GHATIS = [
    42, 48, 54, 52, 38, 35, 54, 44, 56,   # Ashwini – Ashlesha   (1–9)
    54, 44, 42, 45, 44, 38, 38, 34, 38,   # Magha   – Jyeshtha   (10–18)
    44, 48, 44, 34, 34, 42, 40, 48, 54    # Moola   – Revati     (19–27; Shatabhisha = 42 via 18+24)
]

# DrikPanchang convention (North Indian, 1-based completed ghati counts):
DRIK_VARJYAM_GHATIS = [
    51, 25, 31, 41, 15, 22, 31, 21, 33,   # Ashwini – Ashlesha   (1–9)
    31, 21, 19, 22, 21, 15, 15, 11, 15,   # Magha   – Jyeshtha   (10–18)
    57, 25, 21, 11, 11, 19, 17, 25, 31    # Moola   – Revati     (19–27)
]

DRIK_AMRITA_GHATIS = [
    29, 53,  7, 55, 43, 53, 17, 41, 25,   # Ashwini – Ashlesha   (1–9)
    47,  3, 43, 27, 21,  9, 57, 29, 23,   # Magha   – Jyeshtha   (10–18)
    37, 13, 51, 25, 21, 43, 35, 29, 23    # Moola   – Revati     (19–27)
]

# Active tables for Universal Panchangam Engine (defaults to Telugu standard):
VARJYAM_GHATIS = TELUGU_VARJYAM_GHATIS
AMRITA_GHATIS = TELUGU_AMRITA_GHATIS

# Nakshatras with documented secondary Tyajya (Varjyam) start offsets in ghatis.
# Moola (19) carries both the secondary 20-ghati window and the concluding 56-ghati window
# (matching standard Telugu Panchangams and DrikPanchang, e.g. Apr 25 & May 22, 2027).
SECONDARY_VARJYAM_GHATIS: dict[int, list[int]] = {
    19: [20],
}

# Base duration in standard Ghatis (4 Ghatis = 1.6 hours = 96 minutes):
VARJYAM_BASE_GHATIS = 4.0
AMRITA_BASE_GHATIS = 4.0


def _fmt(h: float, base_date_str: str) -> str:
    # normalise into a real clock time, tracking day rollover in BOTH directions.
    # A negative offset means the previous day (nakṣatra began yesterday); ≥24 means tomorrow.
    day_offset = 0
    while h < 0:
        h += 24.0
        day_offset -= 1
    hh = int(h)
    mm = int(round((h - hh) * 60))
    if mm == 60:
        hh += 1
        mm = 0
    while hh >= 24:
        hh -= 24
        day_offset += 1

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
         "nakshatra_no": int, "ratio": float,
         "varjyam_start_h": float, "amrita_start_h": float,
         "varjyam_end_h": float, "amrita_end_h": float}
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

    # Both Varjyam and Amrita have a classical base duration of 4 Ghatis (96 min),
    # which must also be proportionally scaled by ratio when nakshatra duration varies.
    v_dur_hours = VARJYAM_BASE_GHATIS * 0.4 * ratio
    a_dur_hours = AMRITA_BASE_GHATIS  * 0.4 * ratio

    v_start = nakshatra_start_hours + VARJYAM_GHATIS[nakshatra_no - 1] * ratio * 0.4
    a_start = nakshatra_start_hours + AMRITA_GHATIS[nakshatra_no - 1]  * ratio * 0.4
    v_end   = v_start + v_dur_hours
    a_end   = a_start + a_dur_hours

    v_offset_ghati = VARJYAM_GHATIS[nakshatra_no - 1]
    a_offset_ghati = AMRITA_GHATIS[nakshatra_no - 1]

    extra_varjyam_windows = []
    for sec_g in SECONDARY_VARJYAM_GHATIS.get(nakshatra_no, []):
        sec_start = nakshatra_start_hours + sec_g * ratio * 0.4
        sec_end = sec_start + v_dur_hours
        extra_varjyam_windows.append({
            "offset_ghati": sec_g,
            "start_h": sec_start,
            "end_h": sec_end,
            "varjyam": f"{_fmt(sec_start, date_str)} to {_fmt(sec_end, date_str)}",
        })

    result = {
        "nakshatra_no":             nakshatra_no,
        "ratio":                    ratio,
        "source_nakshatra_start_h": nakshatra_start_hours,
        "source_nakshatra_end_h":   nakshatra_end_hours,
        "nakshatra_duration_hours": duration,
        "varjyam":                  f"{_fmt(v_start, date_str)} to {_fmt(v_end, date_str)}",
        "amrita":                   f"{_fmt(a_start, date_str)} to {_fmt(a_end, date_str)}",
        "varjyam_start_h":          v_start,
        "varjyam_end_h":            v_end,
        "varjyam_offset_ghati":     v_offset_ghati,
        "varjyam_duration_hours":   v_dur_hours,
        "amrita_start_h":           a_start,
        "amrita_end_h":             a_end,
        "amrita_offset_ghati":      a_offset_ghati,
        "amrita_duration_hours":    a_dur_hours,
        "date_str":                 date_str,
    }
    if extra_varjyam_windows:
        result["extra_varjyam_windows"] = extra_varjyam_windows
    return result


def calculate_all_day_varjyam_amrita(
    nakshatras_today: list,
    y_last_nakshatra: dict | None,
    date_str: str,
    t_first_nakshatra: dict | None = None,
    strict: bool = True
) -> list[dict]:
    """
    Computes Varjyam & Amrita for EVERY nakshatra occurring in the day,
    including the active nakshatra transitioning into tomorrow.

    Args:
        nakshatras_today  : List of nakshatra dicts from TNY: [{no, h, m}, ...]
        y_last_nakshatra  : Yesterday's prior nakshatra dict (to get today's first start time)
        date_str          : Base date "YYYY-MM-DD"
        t_first_nakshatra : Tomorrow's first nakshatra dict (to get ending time of today's second nakshatra)
        strict            : If True, raises ValueError when prior nakshatra is unavailable or discontinuous.

    Returns:
        List of result dicts from calculate_varjyam_amrita()
    """
    results = []
    if not nakshatras_today:
        return results

    first_today = nakshatras_today[0]
    if not isinstance(first_today, dict):
        return results

    first_today_no = first_today.get('no')
    # Astronomical sequence: 27 cycles to 1
    expected_prior_no = 27 if first_today_no == 1 else (first_today_no - 1 if first_today_no is not None else None)

    # Validate prior nakshatra existence, continuity and end time
    if (
        y_last_nakshatra
        and isinstance(y_last_nakshatra, dict)
        and y_last_nakshatra.get('no') == expected_prior_no
        and 'h' in y_last_nakshatra
    ):
        prev_end = y_last_nakshatra.get('h', 0) + y_last_nakshatra.get('m', 0) / 60.0 - 24.0
    elif 'start_hours' in first_today:
        prev_end = float(first_today['start_hours'])
    elif 'start_h' in first_today:
        prev_end = float(first_today['start_h'])
    else:
        err_msg = (
            f"Cannot establish validated start time for nakshatra {first_today_no} on {date_str}: "
            f"previous nakshatra record is unavailable or discontinuous (expected nakshatra {expected_prior_no}, "
            f"got {y_last_nakshatra.get('no') if isinstance(y_last_nakshatra, dict) else None})."
        )
        if strict:
            raise ValueError(err_msg)
        # Fallback only when explicitly requested
        prev_end = first_today.get('h', 24) + first_today.get('m', 0) / 60.0 - 24.0

    nak_start = prev_end

    for nak in nakshatras_today:
        if not isinstance(nak, dict):
            continue
        nak_no  = nak.get('no', 1)
        raw_h   = nak.get('h', 24)
        if raw_h is None:
            raw_h = 24.0
        elif nak.get('ends_today') is False and raw_h < 24.0:
            raw_h += 24.0
        nak_end = raw_h + nak.get('m', 0) / 60.0
        result  = calculate_varjyam_amrita(nak_no, nak_start, nak_end, date_str)
        if result:
            results.append(result)
        nak_start = nak_end  # next nakshatra starts when this one ends

    # Also compute for the nakshatra that begins today and ends tomorrow
    if t_first_nakshatra and isinstance(t_first_nakshatra, dict):
        t_nak_no = t_first_nakshatra.get('no', 1)
        if not nakshatras_today or nakshatras_today[-1].get('no') != t_nak_no:
            t_nak_end = t_first_nakshatra.get('h', 24) + t_first_nakshatra.get('m', 0) / 60.0 + 24.0
            result = calculate_varjyam_amrita(t_nak_no, nak_start, t_nak_end, date_str)
            if result:
                results.append(result)

    return results


def _to_hhmm_24(h: float) -> str:
    norm = h % 24.0
    if norm < 0:
        norm += 24.0
    hh = int(norm)
    mm = int(round((norm - hh) * 60))
    if mm == 60:
        hh += 1
        mm = 0
    hh = hh % 24
    return f"{hh:02d}:{mm:02d}"


def build_panchanga_events(
    auspicious_list: list[dict],
    sunrise_str: str = "05:30",
    next_sunrise_str: str | None = None,
    date_str: str | None = None
) -> list[dict]:
    """
    Combines all Amritam, Varjyam, and future auspicious periods into a single
    generic PanchangaEvent collection:
    [
        {
            "event_id": str,
            "event_type": "varjyam" | "amrita",
            "type": "varjyam" | "amrita",
            "nakshatra_no": int,
            "nakshatra_name": str,
            "source_nakshatra_start": str,
            "source_nakshatra_end": str,
            "offset_ghati": float,
            "duration": float,
            "start_datetime": str,
            "end_datetime": str,
            "panchanga_date": str,
            "sunrise": str,
            "next_sunrise": str,
            "classification": "Primary" | "Continuation" | "Shesha",
            "startTime": "HH:MM",
            "endTime": "HH:MM",
            "isShesha": bool,
            "isContinuation": bool,
            "start_h": float,
            "end_h": float
        }
    ]
    Sorted chronologically across the continuous Vedic Day:
    - Shesha events (active across today's sunrise) sort first in their start_h order.
    - Remaining events follow in continuous chronological sequence.
    """
    events = []
    if not auspicious_list:
        return events

    sr_h = 5.5
    if sunrise_str:
        try:
            parts = sunrise_str.split(":")
            sr_h = float(parts[0]) + float(parts[1]) / 60.0
        except Exception:
            sr_h = 5.5

    next_sr_h = sr_h + 24.0
    if next_sunrise_str:
        try:
            parts = next_sunrise_str.split(":")
            next_sr_h = float(parts[0]) + float(parts[1]) / 60.0 + 24.0
        except Exception:
            next_sr_h = sr_h + 24.0

    d_str = date_str
    if not d_str and auspicious_list and isinstance(auspicious_list[0], dict):
        d_str = auspicious_list[0].get("date_str")
    if not d_str:
        d_str = "2027-01-01"

    base_dt = datetime.strptime(d_str, "%Y-%m-%d")
    sunrise_today_dt = base_dt + timedelta(hours=sr_h)
    sunrise_tomorrow_dt = base_dt + timedelta(hours=next_sr_h)

    for item in auspicious_list:
        if not isinstance(item, dict):
            continue
        nak_no = item.get("nakshatra_no", 1)
        nak_name = NAKSHATRA_NAMES[(nak_no - 1) % 27] if 1 <= nak_no <= 27 else ""
        nak_name_te = TELUGU_NAKSHATRA_NAMES[(nak_no - 1) % 27] if 1 <= nak_no <= 27 else ""
        src_start_h = item.get("source_nakshatra_start_h")
        src_end_h = item.get("source_nakshatra_end_h")

        src_start_dt_str = (base_dt + timedelta(hours=src_start_h)).strftime("%Y-%m-%dT%H:%M:%S") if src_start_h is not None else None
        src_end_dt_str = (base_dt + timedelta(hours=src_end_h)).strftime("%Y-%m-%dT%H:%M:%S") if src_end_h is not None else None

        candidates: list[tuple[str, float | None, float | None, float | None]] = [
            ("varjyam", item.get("varjyam_start_h"), item.get("varjyam_end_h"), item.get("varjyam_offset_ghati")),
            ("amrita", item.get("amrita_start_h"), item.get("amrita_end_h"), item.get("amrita_offset_ghati")),
        ]
        for extra in item.get("extra_varjyam_windows") or []:
            if isinstance(extra, dict):
                candidates.append(("varjyam", extra.get("start_h"), extra.get("end_h"), extra.get("offset_ghati")))

        for ev_type, s_h, e_h, offset_ghati in candidates:
            if s_h is None:
                continue
            if e_h is None:
                ratio = item.get("ratio")
                if ratio is None:
                    raise ValueError(f"Cannot determine duration for {ev_type}: end_h and scale ratio are missing.")
                base_ghatis = AMRITA_BASE_GHATIS if ev_type == "amrita" else VARJYAM_BASE_GHATIS
                e_h = s_h + (base_ghatis * 0.4 * ratio)

            if offset_ghati is None:
                offset_ghati = AMRITA_GHATIS[nak_no - 1] if ev_type == "amrita" else VARJYAM_GHATIS[nak_no - 1]

            duration_h = e_h - s_h
            start_dt = base_dt + timedelta(hours=s_h)
            end_dt = base_dt + timedelta(hours=e_h)

            # Check if event interval [start_dt, end_dt) overlaps today's Vedic Day [sunrise_today_dt, sunrise_tomorrow_dt)
            # Under standard half-open interval arithmetic:
            # Overlap occurs iff start_dt < sunrise_tomorrow_dt and end_dt > sunrise_today_dt.
            if not (start_dt < sunrise_tomorrow_dt and end_dt > sunrise_today_dt):
                continue

            # Canonical Event ID:
            # Deliberately constructed with unrounded seconds (%Y%m%dT%H%M%S) so display rounding
            # never alters astronomical identity across multi-day representations.
            event_id = f"{ev_type}_{nak_no}_{start_dt.strftime('%Y%m%dT%H%M%S')}"

            # Interval classification based strictly on exact datetimes:
            # Case 1: Shesha (started strictly before today's sunrise, ends strictly after today's sunrise)
            if start_dt < sunrise_today_dt < end_dt:
                classification = "Shesha"
                is_shesha = True
                is_continuation = False
                eff_s = sunrise_str
                eff_e = _to_hhmm_24(e_h)
            # Case 2: Continuation (started at/after today's sunrise and strictly before tomorrow's sunrise, ends strictly after tomorrow's sunrise)
            elif sunrise_today_dt <= start_dt < sunrise_tomorrow_dt < end_dt:
                classification = "Continuation"
                is_shesha = False
                is_continuation = True
                eff_s = _to_hhmm_24(s_h)
                eff_e = next_sunrise_str
            # Case 3: Completely self-contained within today's Vedic Day [sunrise_today_dt, sunrise_tomorrow_dt]
            elif sunrise_today_dt <= start_dt and end_dt <= sunrise_tomorrow_dt:
                classification = "Primary"
                is_shesha = False
                is_continuation = False
                eff_s = _to_hhmm_24(s_h)
                eff_e = _to_hhmm_24(e_h)
            else:
                continue

            events.append({
                "event_id": event_id,
                "event_type": ev_type,
                "type": ev_type,
                "nakshatra_no": nak_no,
                "nakshatra_name": nak_name,
                "nakshatra_name_te": nak_name_te,
                "source_nakshatra_start": src_start_dt_str,
                "source_nakshatra_end": src_end_dt_str,
                "offset_ghati": offset_ghati,
                "duration": round(duration_h, 4),
                "start_datetime": start_dt.strftime("%Y-%m-%dT%H:%M:%S"),
                "end_datetime": end_dt.strftime("%Y-%m-%dT%H:%M:%S"),
                "panchanga_date": d_str,
                "sunrise": sunrise_str,
                "next_sunrise": next_sunrise_str,
                "classification": classification,
                "startTime": _to_hhmm_24(s_h),
                "endTime": _to_hhmm_24(e_h),
                "effective_startTime": eff_s,
                "effective_endTime": eff_e,
                "clipped_interval": f"{eff_s} – {eff_e}",
                "isShesha": is_shesha,
                "isContinuation": is_continuation,
                "start_h": s_h,
                "end_h": e_h,
            })

    # Sort strictly by continuous Vedic Day timeline:
    # 1. Shesha events sort first (flag 0) in their natural start_h order.
    # 2. Daytime, evening, and next-morning continuation events follow (flag 1) in chronological start_h order.
    events.sort(
        key=lambda ev: (
            0 if ev.get("isShesha") else 1,
            ev.get("start_h", 0.0)
        )
    )
    return events

