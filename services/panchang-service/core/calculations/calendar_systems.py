"""
Calendar Systems Module
========================
Multi-calendar date conversions for Panchangam.

Traditional Telugu amānta lunisolar calendar:
  • A lunar month runs from Śukla Pratipadā (after Amāvāsyā) to the next Amāvāsyā.
  • Year boundary (Śaka + Saṃvatsara) is Ugādhi: Chaitra Śukla Pratipadā — not the
    National Calendar of India (Chaitra 1 ≈ March 22).
  • Śaka year number ≈ CE year of that Ugādhi minus 78.

National Calendar helpers remain in get_shaka_date() for reference / fallbacks.
"""

from __future__ import annotations

import re
from datetime import date

# ── Samvatsara (60-year cycle; changes at Ugādhi / traditional Śaka year) ──

SAMVATSARA_NAMES = [
    "Prabhava","Vibhava","Shukla","Pramoda","Prajapati",
    "Angirasa","Shrimukha","Bhava","Yuva","Dhatri",
    "Ishvara","Bahudhanya","Pramadin","Vikrama","Vrisha",
    "Chitrabhanu","Svabhanu","Tarana","Parthiva","Vyaya",
    "Sarvajit","Sarvadharin","Virodhi","Vikrita","Khara",
    "Nandana","Vijaya","Jaya","Manmatha","Durmukhi",
    "Hevilambi","Vilambi","Vikari","Sharvari","Plava",
    "Shubhakrita","Shobhakrita","Krodhi","Vishvavasu","Parabhava",
    "Plavanga","Kilaka","Saumya","Sadharana","Virodhikrita",
    "Paridhavin","Pramadicha","Ananda","Rakshasa","Nala",
    "Pingala","Kalayukta","Siddharthi","Raudra","Durmati",
    "Dundubhi","Rudhirodgari","Raktakshi","Krodhana","Akshaya"
]

# Calibration: Śaka 1949 beginning Ugādhi 2027-04-07 = Plavaṅga (index 40).
# Parabhava 2026 Ugādhi → Śaka 1948; Plavaṅga 2027 Ugādhi → Śaka 1949.
_SAMVATSARA_SHAKA_BASE = 1949
_SAMVATSARA_IDX_BASE = 40  # Plavanga

MASA_NAMES = [
    "Chaitra","Vaishakha","Jyeshtha","Ashadha",
    "Shravana","Bhadrapada","Ashwija","Kartika",
    "Margashira","Pushya","Magha","Phalguna"
]

SAKA_MASA_NAMES = [
    "Chaitra","Vaishakha","Jyeshtha","Ashadha",
    "Shravana","Bhadra","Ashvina","Kartika",
    "Agrahayana","Pausa","Magha","Phalguna"
]

# National Calendar month lengths
_SAKA_DAYS_NORMAL = [30,31,31,31,31,31,30,30,30,30,30,30]
_SAKA_DAYS_LEAP   = [31,31,31,31,31,31,30,30,30,30,30,30]

AYANAMSA = 24.23  # Chitra Paksha ayanamsa ~2027

_RE_TNY_DATE = re.compile(r"^(\d{4})\s+([A-Z]{3})\s+(\d+)", re.I)
_MONTH_ABBR = {
    "JAN": 1, "FEB": 2, "MAR": 3, "APR": 4, "MAY": 5, "JUN": 6,
    "JUL": 7, "AUG": 8, "SEP": 9, "OCT": 10, "NOV": 11, "DEC": 12,
}


def _is_leap(year: int) -> bool:
    return (year % 4 == 0 and year % 100 != 0) or (year % 400 == 0)


def parse_tny_date_str(date_str: str | None) -> date | None:
    """Parse TNY `date_str` like '2027 APR 7 (WED)' into a Gregorian date."""
    if not date_str:
        return None
    m = _RE_TNY_DATE.match(date_str.strip())
    if not m:
        return None
    y = int(m.group(1))
    mon_s = m.group(2).upper()
    d = int(m.group(3))
    mo = _MONTH_ABBR.get(mon_s)
    if not mo:
        return None
    try:
        return date(y, mo, d)
    except ValueError:
        return None


def traditional_shaka_year_from_ugadi(ugadi_date: date | None) -> int | None:
    """Śalivāhana Śaka year from an explicitly resolved Ugādhi date."""
    if ugadi_date is None:
        return None
    return ugadi_date.year - 78


def get_paksha(tithi_no: int) -> str:
    """Śukla 1–15, Kṛṣṇa 16–30."""
    return "Shukla Paksha" if tithi_no <= 15 else "Krishna Paksha"


# ── National Calendar (India) — civil Śaka, not Telugu panchang Ugādhi ─────

def get_shaka_date(gregorian_date: date) -> dict:
    """
    National Calendar of India standard:
      Chaitra 1 = March 22 (non-leap) or March 21 (leap year).
    """
    y = gregorian_date.year
    leap = _is_leap(y)
    ny = date(y, 3, 21 if leap else 22)

    if gregorian_date >= ny:
        shaka_year = y - 78
        base = ny
    else:
        shaka_year = y - 79
        prev_leap = _is_leap(y - 1)
        base = date(y - 1, 3, 21 if prev_leap else 22)

    offset = (gregorian_date - base).days
    cur_leap = _is_leap(base.year)
    month_days = _SAKA_DAYS_LEAP if cur_leap else _SAKA_DAYS_NORMAL

    month_idx = 0
    while month_idx < 12 and offset >= month_days[month_idx]:
        offset -= month_days[month_idx]
        month_idx += 1

    shaka_day   = offset + 1
    shaka_month = SAKA_MASA_NAMES[month_idx % 12]

    return {
        "shaka_year":     shaka_year,
        "shaka_month":    shaka_month,
        "shaka_day":      shaka_day,
        "shaka_date_str": f"{shaka_month} {shaka_day}, Shaka {shaka_year}",
        "shaka_note":     "National Calendar of India (not Ugādhi lunisolar)",
    }


def get_samvatsara(traditional_shaka_year: int) -> str:
    """Saṃvatsara name from traditional Śaka year (Ugādhi-based)."""
    idx = (_SAMVATSARA_IDX_BASE + (traditional_shaka_year - _SAMVATSARA_SHAKA_BASE)) % 60
    return SAMVATSARA_NAMES[idx]


def get_masa(sun_nirayana_longitude: float) -> str:
    """Saura māsa: Chaitra when Sun in Meṣa (0–30°), etc. (solar month by rāśi)."""
    idx = int(sun_nirayana_longitude / 30.0) % 12
    return MASA_NAMES[idx]


def amanta_month_index_from_tithi_chain(
    ugadi_date: date,
    target_date: date,
    tny_chain: list[dict],
) -> int | None:
    """
    Amānta lunar month index 0=Chaitra … 11=Phalguna: count Amāvāsyā→Pratipadā
    transitions (tithi 30 → 1) from Ugādhi through target date using TNY rows.
    """
    rows: list[tuple[float, date, dict]] = []
    for row in tny_chain:
        rd = parse_tny_date_str(row.get("date_str"))
        if rd is None:
            continue
        if rd < ugadi_date or rd > target_date:
            continue
        jd = float(row.get("julian_date") or 0.0)
        rows.append((jd, rd, row))
    rows.sort(key=lambda x: (x[0], x[1]))
    if not rows:
        return None
    # TNY must cover near Ugādhi; a multi-day gap means we cannot reconstruct Amānta month reliably.
    if (rows[0][1] - ugadi_date).days > 1:
        return None

    prev_no: int | None = None
    month_idx = 0
    for _jd, _rd, row in rows:
        tits = row.get("tithis") or []
        events = sorted(
            (t for t in tits if isinstance(t, dict)),
            key=lambda t: (float(t.get("h", 0)), float(t.get("m", 0))),
        )
        for t in events:
            no = int(t.get("no", 1))
            if prev_no == 30 and no == 1:
                month_idx += 1
            prev_no = no
    return month_idx


def get_kali_year(shaka_year: int) -> int:
    return shaka_year + 3179


def get_hijri_year(julian_date: float) -> int:
    # The ephemeris store keeps a reduced/Modified Julian Date (JD − 2400000.5,
    # ~61499 for 2027), but the conversion below needs a FULL JD. Without this a
    # reduced JD yields a nonsense year (e.g. −5324). Normalise either form to full JD.
    if julian_date < 1_000_000:
        julian_date += 2400000.5
    jd = int(julian_date + 0.5)
    l  = jd - 1948440 + 10632
    n  = (l - 1) // 10631
    l  = l - 10631 * n + 354
    j  = ((10985 - l) // 5316) * ((50 * l) // 17719) + \
         (l // 5670) * ((43 * l) // 15238)
    l  = l - ((30 - j) // 15) * ((17719 * j) // 50) - \
         (j // 16) * ((15238 * j) // 43) + 29
    hijri_year = 30 * n + j - 30
    return hijri_year


def get_fasali_year(shaka_year: int) -> int:
    return shaka_year - 510


def get_all_calendar_info(
    gregorian_date: date,
    julian_date: float,
    sun_tropical_longitude: float,
    tithi_no: int = 1,
    *,
    tny_chain: list[dict] | None = None,
    ugadi_date: date | None = None,
    ugadi_note: str | None = None,
) -> dict:
    """
    Calendar fields for API: traditional Ugādhi Śaka + amānta lunar month when TNY chain
    is provided; otherwise national Śaka and solar māsa only (degraded).
    """
    national = get_shaka_date(gregorian_date)
    sun_nirayana = (sun_tropical_longitude - AYANAMSA) % 360.0
    saura_masa = get_masa(sun_nirayana)

    ugadi = ugadi_date
    trad_sy = traditional_shaka_year_from_ugadi(ugadi_date)

    lunar_idx: int | None = None
    if ugadi and tny_chain:
        lunar_idx = amanta_month_index_from_tithi_chain(ugadi, gregorian_date, tny_chain)

    if trad_sy is not None and lunar_idx is not None:
        lunar_masa = MASA_NAMES[lunar_idx % 12]
        shaka_year = trad_sy
        shaka_month = lunar_masa
        shaka_day = tithi_no
        shaka_date_str = f"{shaka_month} {shaka_day}, Shaka {shaka_year}"
        samvatsara = get_samvatsara(trad_sy)
        cal_note = "Telugu amānta (Ugādhi + TNY); month Śukla Pratipadā→Amāvāsyā"
    elif trad_sy is not None:
        shaka_year = trad_sy
        shaka_month = saura_masa
        shaka_day = national["shaka_day"]
        shaka_date_str = f"{shaka_month} (solar) day {shaka_day}, Shaka {shaka_year} — national civil date fragment; add TNY chain for lunar māsa"
        samvatsara = get_samvatsara(trad_sy)
        cal_note = "Saṃvatsara from Ugādhi; māsa degraded to solar (missing TNY range)"
        lunar_masa = saura_masa
    else:
        shaka_year = national["shaka_year"]
        shaka_month = national["shaka_month"]
        shaka_day = national["shaka_day"]
        shaka_date_str = national["shaka_date_str"]
        samvatsara = get_samvatsara(shaka_year)
        cal_note = national["shaka_note"]
        lunar_masa = saura_masa

    return {
        "english_date":   gregorian_date.strftime("%B %d, %Y"),
        "english_day":    gregorian_date.day,
        "shaka_year":     shaka_year,
        "shaka_month":    shaka_month,
        "shaka_day":      shaka_day,
        "shaka_date_str": shaka_date_str,
        "samvatsara":     samvatsara,
        "masa":           lunar_masa,
        "saura_masa":     saura_masa,
        "paksha":         get_paksha(tithi_no),
        "kali_year":      get_kali_year(shaka_year),
        "hijri_year":     get_hijri_year(julian_date),
        "fasali_year":    get_fasali_year(shaka_year),
        "calendar_note":  f"{cal_note} | {ugadi_note}" if ugadi_note else cal_note,
        "ugadi_date":     ugadi.isoformat() if ugadi else None,
    }
