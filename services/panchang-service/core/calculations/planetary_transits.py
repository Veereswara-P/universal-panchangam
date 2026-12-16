"""
Planetary Transits Calculator
==============================
- Sayana / Nirayana (Chitra Paksha ayanamsa) at sunrise.
- Nakshatra & pada crossings: **sunrise → next sunrise** only (one Savana day).
  Each event includes Sayana and Nirayana longitude (DMS + rāśi / nakṣatra / pada) at the crossing instant.
- **Ingress** (`kind: ingress`): last time the body entered the nakṣatra/pāda it still occupies at local sunrise,
  if that ingress falls **before** sunrise (often absent from the crossing list when the graha is steady).
  Requires ~45 days of GLONPT history in `glonpt_rows`.

GLONPT pno: 0 Sun … 6 Saturn, 7 Uranus, 8 Neptune, 9 Pluto.
Chandra: GLONPT carries no Moon → derived from 97AYSM nirāyaṇa longitude.
Rāhu / Ketu: not in GLONPT → tabulated Nirāyaṇa True/Mean node from RAHU.txt
  (see rahu_data), falling back to the analytic Meeus mean node when out of range.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
import math
from typing import Any

from .nakshatra import NAKSHATRA_NAMES, lon_to_total_pada_index
from . import rahu_data

_PADA_SIZE = 360.0 / 108.0

PLANET_NAMES: dict[int, str] = {
    0: "Ravi",
    1: "Budha",
    2: "Shukra",
    4: "Mangala",
    5: "Guru",
    6: "Shani",
    7: "Uranus",
    8: "Neptune",
    9: "Pluto",
}

GRAHA_NOT_IN_GLONPT: tuple[tuple[int, str, str], ...] = (
    (
        -101,
        "Chandra",
        "Not in GLONPT feed yet - use Five Limbs / TNY for lunar nakshatra timings.",
    ),
    (-102, "Rahu", "Not in GLONPT feed yet."),
    (-103, "Ketu", "Not in GLONPT feed yet."),
)

AYANAMSA_FALLBACK = 24.23
AYANAMSA_SYSTEM_LABEL = "Chitra Paksha"

RASHI_NAMES = [
    "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
    "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena",
]


def nirayana(tropical_longitude: float, ayanamsa_deg: float | None = None) -> float:
    ay = AYANAMSA_FALLBACK if ayanamsa_deg is None else float(ayanamsa_deg)
    return (tropical_longitude - ay) % 360.0


def mean_lunar_node(jd: float) -> float:
    """Mean longitude of the Moon's ascending node (Rāhu), tropical, degrees.
    Meeus, *Astronomical Algorithms* ch. 47 (full polynomial, not linear-only)."""
    T = (jd - 2451545.0) / 36525.0
    om = (125.0445479 - 1934.1362891 * T + 0.0020754 * T * T
          + T ** 3 / 467441.0 - T ** 4 / 60616000.0)
    return om % 360.0


def decompose_ecliptic(longitude_deg: float) -> dict[str, Any]:
    """Rashi / nakshatra / pada from any ecliptic longitude in [0, 360)."""
    x = longitude_deg % 360.0
    rashi_idx = int(x / 30.0) % 12
    total_padas = lon_to_total_pada_index(longitude_deg)
    nak_idx = min(max(total_padas // 4, 0), 26)
    pada_no = (total_padas % 4) + 1
    return {
        "rashi": RASHI_NAMES[rashi_idx],
        "nakshatra": NAKSHATRA_NAMES[nak_idx],
        "pada": pada_no,
        "longitude_deg": round(x, 6),
    }


decompose_sidereal = decompose_ecliptic


def get_planet_status_from_sidereal(nir: float) -> str:
    d = decompose_ecliptic(nir)
    return f"{d['rashi']}, {d['nakshatra']} Pada {d['pada']}"


def get_pada_label(nirayana_long: float) -> str:
    d = decompose_ecliptic(nirayana_long)
    return f"{d['nakshatra']} Pada {d['pada']}"


def decimal_deg_to_dms(angle: float) -> str:
    """Format ecliptic longitude as ° ′ ″ (0–359)."""
    x = float(angle) % 360.0
    deg = int(math.floor(x))
    m_full = (x - deg) * 60.0
    m = int(math.floor(m_full))
    sec = int(round((m_full - m) * 60.0))
    if sec >= 60:
        sec = 0
        m += 1
    if m >= 60:
        m = 0
        deg = (deg + 1) % 360
    return f"{deg}\u00b0{m:02d}'{sec:02d}\""


def _combine_local(d: date, hm: str) -> datetime:
    h, m = map(int, hm.split(":"))
    return datetime(d.year, d.month, d.day, h, m, 0)


def _raw_pair(
    glonpt_rows: list[Any],
    d0: Any,
    d1: Any,
    pno: int,
) -> tuple[float | None, float | None]:
    t_pos = next((r for r in glonpt_rows if r.date == d0 and r.pno == pno), None)
    n_pos = next((r for r in glonpt_rows if r.date == d1 and r.pno == pno), None)
    if not t_pos or not n_pos:
        return None, None
    return t_pos.apparent_longitude_deg, n_pos.apparent_longitude_deg


def _pada_crossings_nirayana_interval(
    planet_name: str,
    t0_nir: float,
    t1_nir: float,
    t0_tr: float,
    t1_tr: float,
    retrograde: bool,
    segment_base: date,
    ay_used: float,
    tz_offset_hours: float = 5.5,
) -> list[dict[str, Any]]:
    """Pada/nakshatra boundary crossings in one 24h step; nirayana finds times, tropical interpolates Sayana."""
    t0, t1 = t0_nir, t1_nir
    diff = t1 - t0
    if diff < -180:
        t1 += 360.0
        diff += 360.0
    elif diff > 180:
        t1 -= 360.0
        diff -= 360.0

    if diff == 0:
        return []

    direct = diff > 0
    retro = retrograde
    retro_label = " (retrograde)" if retro else ""

    diff_tr = t1_tr - t0_tr
    if diff_tr < -180:
        diff_tr += 360.0
    elif diff_tr > 180:
        diff_tr -= 360.0

    out: list[dict[str, Any]] = []
    start_pada = t0 / _PADA_SIZE
    end_pada = t1 / _PADA_SIZE

    if direct:
        first = int(math.ceil(start_pada)) if start_pada % 1 != 0 else int(start_pada) + 1
        last = int(math.floor(end_pada))
        step = 1
    else:
        first = int(math.floor(start_pada)) if start_pada % 1 != 0 else int(start_pada) - 1
        last = int(math.ceil(end_pada))
        step = -1

    midnight = datetime.combine(segment_base, time(0, 0))

    probe_delta = 0.001 if direct else -0.001

    for idx in range(first, last + step, step):
        boundary = idx * _PADA_SIZE
        fraction = (boundary - t0) / diff
        if not (0.0 <= fraction <= 1.0):
            continue

        d_at = decompose_ecliptic((boundary % 360.0) + probe_delta)
        nak_name = d_at["nakshatra"]
        pada_no = d_at["pada"]
        is_nak = (idx % 4) == 0

        if is_nak:
            summary = f"{planet_name}{retro_label} enters {nak_name} (Pada {pada_no})"
            kind = "nakshatra"
        else:
            summary = f"{planet_name}{retro_label} → {nak_name} Pada {pada_no}"
            kind = "pada"

        ev_dt = midnight + timedelta(hours=tz_offset_hours + fraction * 24.0)
        time_s = ev_dt.strftime("%H:%M")

        say_lon = (t0_tr + fraction * diff_tr) % 360.0
        nir_lon = nirayana(say_lon, ay_used)
        dec_say_ev = decompose_ecliptic(say_lon)
        dec_nir_ev = decompose_ecliptic(nir_lon)

        out.append(
            {
                "planet": planet_name,
                "retrograde": retro,
                "kind": kind,
                "event_dt": ev_dt,
                "calendar_date": ev_dt.date().isoformat(),
                "time": time_s,
                "nakshatra": dec_nir_ev["nakshatra"],
                "pada": dec_nir_ev["pada"],
                "summary": summary,
                "ayanamsa_deg": round(ay_used, 6),
                "sayana_dms": decimal_deg_to_dms(say_lon),
                "sayana_rashi": dec_say_ev["rashi"],
                "sayana_nakshatra": dec_say_ev["nakshatra"],
                "sayana_pada": dec_say_ev["pada"],
                "sayana_deg": round(say_lon, 4),
                "nirayana_dms": decimal_deg_to_dms(nir_lon),
                "nirayana_rashi": dec_nir_ev["rashi"],
                "nirayana_nakshatra": dec_nir_ev["nakshatra"],
                "nirayana_pada": dec_nir_ev["pada"],
                "nirayana_deg": round(nir_lon % 360.0, 4),
            }
        )

    return out


def _moon_crossings(
    moon_nir_today: float,
    moon_nir_tomorrow: float,
    target_date: date,
    ay_used: float,
    tz_offset_hours: float = 5.5,
) -> list[dict[str, Any]]:
    """Chandra nakṣatra/pāda crossings for the day. GLONPT carries no Moon, so — like the
    sunrise position — this derives them from the 97AYSM Moon NIRĀYAṆA longitude at 00:00 UT
    (today→tomorrow): interpolate linearly and time each pāda / nakṣatra boundary crossed.
    The Moon is always direct. Sāyana = nirāyaṇa + ayanāṁśa. Times are UT-tabulated, so the
    crossing fraction is offset to local mean IST (UT + 5:30) to match the vedic-day window."""
    t0 = moon_nir_today % 360.0
    diff = (moon_nir_tomorrow - moon_nir_today) % 360.0  # forward motion (~13°/day), wrap-safe
    if diff <= 0:
        return []
    base = datetime.combine(target_date, time(0, 0))
    out: list[dict[str, Any]] = []
    first = int(math.floor(t0 / _PADA_SIZE)) + 1
    last = int(math.floor((t0 + diff) / _PADA_SIZE))
    for idx in range(first, last + 1):
        boundary = idx * _PADA_SIZE
        fraction = (boundary - t0) / diff
        if not (0.0 <= fraction <= 1.0):
            continue
        nir_lon = boundary % 360.0
        say_lon = (nir_lon + ay_used) % 360.0
        # probe just past the boundary (Moon is direct) → the nakṣatra/pāda being ENTERED
        d_nir = decompose_ecliptic(nir_lon + 0.001)
        d_say = decompose_ecliptic(say_lon + 0.001)
        is_nak = (idx % 4) == 0
        if is_nak:
            kind = "nakshatra"
            summary = f"Chandra enters {d_nir['nakshatra']} (Pada {d_nir['pada']})"
        else:
            kind = "pada"
            summary = f"Chandra → {d_nir['nakshatra']} Pada {d_nir['pada']}"
        ev_dt = base + timedelta(hours=tz_offset_hours + fraction * 24.0)
        out.append(
            {
                "planet": "Chandra",
                "retrograde": False,
                "kind": kind,
                "event_dt": ev_dt,
                "calendar_date": ev_dt.date().isoformat(),
                "time": ev_dt.strftime("%H:%M"),
                "nakshatra": d_nir["nakshatra"],
                "pada": d_nir["pada"],
                "summary": summary,
                "ayanamsa_deg": round(ay_used, 6),
                "sayana_dms": decimal_deg_to_dms(say_lon),
                "sayana_rashi": d_say["rashi"],
                "sayana_nakshatra": d_say["nakshatra"],
                "sayana_pada": d_say["pada"],
                "sayana_deg": round(say_lon, 4),
                "nirayana_dms": decimal_deg_to_dms(nir_lon),
                "nirayana_rashi": d_nir["rashi"],
                "nirayana_nakshatra": d_nir["nakshatra"],
                "nirayana_pada": d_nir["pada"],
                "nirayana_deg": round(nir_lon, 4),
            }
        )
    return out


def _sorted_dates_for_pno(glonpt_rows: list[Any], pno: int) -> list[Any]:
    return sorted({r.date for r in glonpt_rows if r.pno == pno})


def _find_last_ingress_into_sunrise_state(
    planet_name: str,
    pno: int,
    vedic_start: datetime,
    sr_nir: float,
    retro_at_sr: bool,
    glonpt_rows: list[Any],
    ay_used: float,
) -> dict[str, Any] | None:
    """Latest pada/nakṣatra boundary before ``vedic_start`` after which lon matches sunrise nakṣatra+pāda."""
    goal = decompose_ecliptic(sr_nir)
    goal_nak, goal_pada = goal["nakshatra"], goal["pada"]
    dates = _sorted_dates_for_pno(glonpt_rows, pno)
    if len(dates) < 2:
        return None

    # Scan backwards (from most recent to oldest) to exit as soon as the latest match is found
    for i in range(len(dates) - 2, -1, -1):
        d0, d1 = dates[i], dates[i + 1]
        if (d1 - d0).days != 1:
            continue
        t0, t1 = _raw_pair(glonpt_rows, d0, d1, pno)
        if t0 is None or t1 is None:
            continue
        diff_tropical = t1 - t0
        if diff_tropical < -180:
            diff_tropical += 360.0
        elif diff_tropical > 180:
            diff_tropical -= 360.0
        retro = diff_tropical < 0
        t_today_nir = nirayana(t0, ay_used)
        t_tmrw_nir = nirayana(t1, ay_used)
        
        crossings = _pada_crossings_nirayana_interval(
            planet_name,
            t_today_nir,
            t_tmrw_nir,
            t0,
            t1,
            retro,
            d0,
            ay_used,
        )
        # Sort crossings in descending order to check the latest events first
        crossings.sort(key=lambda x: x["event_dt"], reverse=True)
        
        for ev in crossings:
            if ev["event_dt"] >= vedic_start:
                continue
            if ev["nakshatra"] == goal_nak and ev["pada"] == goal_pada:
                # Found the most recent ingress before sunrise! Stop and return it.
                retro_label = " (retrograde)" if retro_at_sr else ""
                ingress: dict[str, Any] = dict(ev)
                ingress["kind"] = "ingress"
                ingress["retrograde"] = retro_at_sr
                ingress["planet"] = planet_name
                ingress["summary"] = (
                    f"{planet_name}{retro_label} entered {goal_nak} (Pada {goal_pada})"
                )
                return ingress

    return None


def compute_all_transits(
    glonpt_rows: list[Any],
    target_date: Any,
    tomorrow_date: Any,
    sunrise_str: str,
    date_str: str,
    ayanamsa_deg: float | None = None,
    *,
    next_sunrise_str: str | None = None,
    day_after_date: Any | None = None,
    moon_rasi_no: int | None = None,
    moon_nir_today: float | None = None,
    moon_nir_tomorrow: float | None = None,
    julian_date: float | None = None,
    tz_offset_hours: float = 5.5,
) -> dict[str, Any]:
    ay_used = AYANAMSA_FALLBACK if ayanamsa_deg is None else float(ayanamsa_deg)

    sr_parts = sunrise_str.split(":")
    sr_h = int(sr_parts[0]) + int(sr_parts[1]) / 60.0

    td = target_date
    tm = tomorrow_date

    vedic_start = _combine_local(td, sunrise_str)
    if next_sunrise_str:
        vedic_end = _combine_local(tm, next_sunrise_str)
    else:
        vedic_end = vedic_start + timedelta(days=1)

    at_sunrise: list[dict[str, Any]] = []
    raw_events: list[dict[str, Any]] = []

    for pno, name in PLANET_NAMES.items():
        t0, t1 = _raw_pair(glonpt_rows, target_date, tomorrow_date, pno)

        if t0 is None or t1 is None:
            at_sunrise.append(
                {
                    "pno": pno,
                    "name": name,
                    "available": False,
                    "status": "No GLONPT ephemeris for this date",
                }
            )
            continue

        diff_tropical = t1 - t0
        if diff_tropical < -180:
            diff_tropical += 360.0
        elif diff_tropical > 180:
            diff_tropical -= 360.0

        # GLONPT is tabulated at 00:00 UT; sunrise is local clock time (UT + tz_offset_hours).
        # To interpolate to local sunrise, use elapsed UT fraction: (sr_h - tz_offset_hours) / 24.0.
        ut_frac = (sr_h - tz_offset_hours) / 24.0
        sr_tropical = (t0 + diff_tropical * ut_frac) % 360.0
        sr_nir = nirayana(sr_tropical, ay_used)
        retro = diff_tropical < 0

        dec_say = decompose_ecliptic(sr_tropical)
        dec_nir = decompose_ecliptic(sr_nir)

        at_sunrise.append(
            {
                "pno": pno,
                "name": name,
                "available": True,
                "retrograde": retro,
                "motion": "retrograde" if retro else "direct",
                "sayana_dms": decimal_deg_to_dms(sr_tropical),
                "sayana_rashi": dec_say["rashi"],
                "sayana_nakshatra": dec_say["nakshatra"],
                "sayana_pada": dec_say["pada"],
                "sayana_deg": round(sr_tropical, 4),
                "nirayana_dms": decimal_deg_to_dms(sr_nir),
                "nirayana_rashi": dec_nir["rashi"],
                "nirayana_nakshatra": dec_nir["nakshatra"],
                "nirayana_pada": dec_nir["pada"],
                "nirayana_deg": round(sr_nir % 360.0, 4),
                "tropical_deg": round(sr_tropical, 4),
                "sidereal_deg": round(sr_nir % 360.0, 4),
                "rashi": dec_nir["rashi"],
                "nakshatra": dec_nir["nakshatra"],
                "pada": dec_nir["pada"],
                "status": f"{get_planet_status_from_sidereal(sr_nir)}",
            }
        )

        t_today_nir = nirayana(t0, ay_used)
        t_tmrw_nir = nirayana(t1, ay_used)
        raw_events.extend(
            _pada_crossings_nirayana_interval(
                name, t_today_nir, t_tmrw_nir, t0, t1, retro, td, ay_used, tz_offset_hours=tz_offset_hours
            )
        )

        if day_after_date is not None:
            t2l = _raw_pair(glonpt_rows, tomorrow_date, day_after_date, pno)
            if t2l[0] is not None and t2l[1] is not None:
                tr_a, tr_b = t2l
                diff2 = tr_b - tr_a
                if diff2 < -180:
                    diff2 += 360.0
                elif diff2 > 180:
                    diff2 -= 360.0
                retro2 = diff2 < 0
                raw_events.extend(
                    _pada_crossings_nirayana_interval(
                        name,
                        nirayana(tr_a, ay_used),
                        nirayana(tr_b, ay_used),
                        tr_a,
                        tr_b,
                        retro2,
                        tm,
                        ay_used,
                        tz_offset_hours=tz_offset_hours,
                    )
                )

    # Chandra crossings (not in GLONPT) — derived from the 97AYSM Moon nirāyaṇa longitude.
    if moon_nir_today is not None and moon_nir_tomorrow is not None:
        raw_events.extend(_moon_crossings(moon_nir_today, moon_nir_tomorrow, td, ay_used, tz_offset_hours=tz_offset_hours))

    events = [e for e in raw_events if vedic_start <= e["event_dt"] < vedic_end]

    ingress_events: list[dict[str, Any]] = []
    for row in at_sunrise:
        if not row.get("available"):
            continue
        pno_i = row.get("pno")
        if pno_i not in PLANET_NAMES:
            continue
        name_i = row["name"]
        sr_nir_val = row.get("sidereal_deg")
        if sr_nir_val is None:
            sr_nir_val = row.get("nirayana_deg")
        if sr_nir_val is None:
            continue
        inv = _find_last_ingress_into_sunrise_state(
            name_i,
            int(pno_i),
            vedic_start,
            float(sr_nir_val),
            bool(row.get("retrograde")),
            glonpt_rows,
            ay_used,
        )
        if inv is not None:
            ingress_events.append(inv)

    events.extend(ingress_events)

    def sort_key(ev: dict[str, Any]) -> tuple[Any, int, str]:
        dt = ev["event_dt"]
        k = ev["kind"]
        k_ord = 0 if k == "nakshatra" else (1 if k == "pada" else 2)
        return (dt, k_ord, ev["planet"])

    events.sort(key=sort_key)

    for e in events:
        e.pop("event_dt", None)

    for pend_pno, pend_name, pend_status in GRAHA_NOT_IN_GLONPT:
        # Chandra: GLONPT has no Moon, but 97AYSM carries the Moon's NIRĀYAṆA
        # longitude (coord_2). Interpolate it to sunrise (Moon is always direct)
        # for a full position; fall back to the TNY rāśi if longitude is absent.
        if pend_name == "Chandra" and moon_nir_today is not None and moon_nir_tomorrow is not None:
            m_diff = (moon_nir_tomorrow - moon_nir_today) % 360.0  # forward motion, wrap-safe
            # 97AYSM is tabulated at 00:00 UT; sunrise is local clock time (UT + tz_offset_hours). The
            # Moon moves ~0.5°/h, so interpolate against the UT hour, not the local hour,
            # else it overshoots the nakṣatra boundary. Clamp to the [today, tomorrow] span.
            ut_frac = max(0.0, min(1.0, (sr_h - tz_offset_hours) / 24.0))
            sr_moon_nir = (moon_nir_today + m_diff * ut_frac) % 360.0
            sr_moon_say = (sr_moon_nir + ay_used) % 360.0
            m_say = decompose_ecliptic(sr_moon_say)
            m_nir = decompose_ecliptic(sr_moon_nir)
            at_sunrise.append(
                {
                    "pno": pend_pno, "name": pend_name, "available": True,
                    "retrograde": False, "motion": "direct",
                    "sayana_dms": decimal_deg_to_dms(sr_moon_say),
                    "sayana_rashi": m_say["rashi"], "sayana_nakshatra": m_say["nakshatra"],
                    "sayana_pada": m_say["pada"], "sayana_deg": round(sr_moon_say, 4),
                    "nirayana_dms": decimal_deg_to_dms(sr_moon_nir),
                    "nirayana_rashi": m_nir["rashi"], "nirayana_nakshatra": m_nir["nakshatra"],
                    "nirayana_pada": m_nir["pada"], "nirayana_deg": round(sr_moon_nir, 4),
                    "tropical_deg": round(sr_moon_say, 4), "sidereal_deg": round(sr_moon_nir, 4),
                    "rashi": m_nir["rashi"], "nakshatra": m_nir["nakshatra"], "pada": m_nir["pada"],
                    "source": "97AYSM Moon nirāyaṇa longitude (interpolated to sunrise)",
                }
            )
            continue
        if pend_name == "Chandra" and moon_rasi_no and 1 <= int(moon_rasi_no) <= 12:
            rashi = RASHI_NAMES[int(moon_rasi_no) - 1]
            at_sunrise.append(
                {
                    "pno": pend_pno, "name": pend_name, "available": True,
                    "retrograde": False, "motion": "direct",
                    "nirayana_rashi": rashi, "rashi": rashi,
                    "source": "TNY moon-rāśi transit (rāśi only)", "rasi_only": True,
                }
            )
            continue
        # Rāhu / Ketu (Ketu = Rāhu + 180°). Prefer the tabulated Nirāyaṇa TRUE node
        # from RAHU.txt (with the mean node alongside); fall back to the analytic
        # Meeus mean node only when the date is outside that feed's range.
        if pend_name in ("Rahu", "Ketu"):
            rec = rahu_data.rahu_at_sunrise(td, tm, sr_h, tz_offset_hours=tz_offset_hours)
            if rec is not None:
                offset = 0.0 if pend_name == "Rahu" else 180.0
                nir = (float(rec["true"]) + offset) % 360.0
                nir_mean = (float(rec["mean"]) + offset) % 360.0
                trop = (nir + ay_used) % 360.0  # sāyana = nirāyaṇa + ayanāṁśa
                retro = bool(rec["retro"])
                d_say = decompose_ecliptic(trop)
                d_nir = decompose_ecliptic(nir)
                at_sunrise.append(
                    {
                        "pno": pend_pno, "name": pend_name, "available": True,
                        "retrograde": retro, "motion": "retrograde" if retro else "direct",
                        "sayana_dms": decimal_deg_to_dms(trop),
                        "sayana_rashi": d_say["rashi"], "sayana_nakshatra": d_say["nakshatra"],
                        "sayana_pada": d_say["pada"], "sayana_deg": round(trop, 4),
                        "nirayana_dms": decimal_deg_to_dms(nir),
                        "nirayana_rashi": d_nir["rashi"], "nirayana_nakshatra": d_nir["nakshatra"],
                        "nirayana_pada": d_nir["pada"], "nirayana_deg": round(nir, 4),
                        "mean_nirayana_deg": round(nir_mean, 4),
                        "mean_nirayana_dms": decimal_deg_to_dms(nir_mean),
                        "tropical_deg": round(trop, 4), "sidereal_deg": round(nir, 4),
                        "rashi": d_nir["rashi"], "nakshatra": d_nir["nakshatra"], "pada": d_nir["pada"],
                        "source": "RAHU.txt (Nirāyaṇa True/Mean node, transcribed PDF)",
                        "node_type": "true",
                    }
                )
                continue
        # Fallback: analytic MEAN lunar node (Rāhu = node, Ketu = +180°).
        if pend_name in ("Rahu", "Ketu") and julian_date is not None:
            node_trop = mean_lunar_node(julian_date)
            trop = node_trop if pend_name == "Rahu" else (node_trop + 180.0) % 360.0
            nir = nirayana(trop, ay_used)
            d_say = decompose_ecliptic(trop)
            d_nir = decompose_ecliptic(nir)
            at_sunrise.append(
                {
                    "pno": pend_pno, "name": pend_name, "available": True,
                    "retrograde": False, "motion": "mean node",
                    "sayana_dms": decimal_deg_to_dms(trop),
                    "sayana_rashi": d_say["rashi"], "sayana_nakshatra": d_say["nakshatra"],
                    "sayana_pada": d_say["pada"], "sayana_deg": round(trop, 4),
                    "nirayana_dms": decimal_deg_to_dms(nir),
                    "nirayana_rashi": d_nir["rashi"], "nirayana_nakshatra": d_nir["nakshatra"],
                    "nirayana_pada": d_nir["pada"], "nirayana_deg": round(nir, 4),
                    "tropical_deg": round(trop, 4), "sidereal_deg": round(nir, 4),
                    "rashi": d_nir["rashi"], "nakshatra": d_nir["nakshatra"], "pada": d_nir["pada"],
                    "source": "Mean lunar node (Meeus) — fallback, date out of RAHU.txt range",
                    "node_type": "mean",
                }
            )
            continue
        at_sunrise.append(
            {
                "pno": pend_pno,
                "name": pend_name,
                "available": False,
                "status": pend_status,
                "pending_glonpt": True,
            }
        )

    return {
        "ayanamsa_system": AYANAMSA_SYSTEM_LABEL,
        "ayanamsa_deg": round(ay_used, 6),
        "vedic_day": {
            "from_sunrise": f"{date_str} {sunrise_str}",
            "to_next_sunrise": (
                f"{tm.isoformat()} {next_sunrise_str}"
                if next_sunrise_str
                else None
            ),
        },
        "at_sunrise": at_sunrise,
        "events": events,
    }


def flatten_transits_for_legacy(bundle: dict[str, Any]) -> list[str]:
    lines: list[str] = []
    for p in bundle.get("at_sunrise", []):
        if not p.get("available"):
            lines.append(f"{p['name']}: {p['status']}")
            continue
        retro_s = " — retrograde" if p.get("retrograde") else ""
        s = (
            f"{p['name']}: Sayana {p.get('sayana_dms', '')} ({p.get('sayana_rashi')}, "
            f"{p.get('sayana_nakshatra')} P{p.get('sayana_pada')}); "
            f"Nirayana {p.get('nirayana_dms', '')}{retro_s}"
        )
        lines.append(s)

    for e in bundle.get("events", []):
        ds = e.get("calendar_date", "")
        say = e.get("sayana_dms", "")
        nir = e.get("nirayana_dms", "")
        lines.append(f'{e["summary"]} at {ds} {e["time"]} | Sayana {say} | Nirayana {nir}')
    return lines

