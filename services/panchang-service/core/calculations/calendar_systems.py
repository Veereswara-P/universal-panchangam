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
from datetime import date, timedelta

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


def amanta_month_index_from_aysm(
    ugadi_date: date,
    target_date: date,
    moon_sun_diff_by_date: dict[date, float],
) -> int | None:
    """
    Amanta lunar month index 0=Chaitra ... 11=Phalguna, counting Amavasya->Pratipada
    (Tithi 30 -> 1) transitions from Ugadhi through target_date using the AYSM
    Moon-Sun angular difference directly — moon_sun_diff_by_date[d] is (Moon -
    Sun) nirayana longitude in degrees, mod 360, at day d's 00:00 UT sample.

    Preferred over amanta_month_index_from_tithi_chain(), which counts through
    the TNY tithi-ending table instead: that table has real gaps (~16 dates
    across 2027-2028 return an empty tithis list — a Tithi spanning the whole
    day with no ending event recorded that date), and a Tithi 30->1 transition
    landing on one of those gap days makes the TNY-based counter silently fail
    to increment — permanently under-counting every month for the rest of the
    Saka year. AYSM has no such gaps (verified: zero missing dates across its
    full coverage), so deriving the daily Tithi number from it directly
    sidesteps the problem entirely.

    ugadi_date is resolved sunrise-precisely (resolve_ugadi_from_window,
    ugadi_resolve.py), while this function samples tithi at 00:00 UT — so the
    very transition ugadi_date represents can resurface as a raw-scan hit on
    ugadi_date+1 (verified against real 2028 data: Ugadi=2028-03-26 by sunrise
    tithi, but the 00:00 UT sample is still tithi=30 that date and only reads
    tithi=1 the next day). Without skipping it, that resurfacing was
    double-counted as a second transition one day into Chaitra, mislabeling
    the whole first lunar month as Vaishakha.

    target_date before ugadi_date (e.g. the outgoing Phalguna Krishna Paksha
    tail-end, just before Ugadi) is handled by counting backwards: AYSM data
    starts right around each year's Ugadi (no prior-year anchor to count
    forward from), so those dates can't reach an earlier Ugadi at all. Since
    ugadi_date IS by definition the one true Amavasya->Pratipada boundary
    right after target_date, it's counted directly (not re-discovered via the
    same-lagged raw scan the forward branch has to guard against above) —
    only additional, EARLIER boundaries between target_date and ugadi_date
    push the index back further.
    """
    if ugadi_date not in moon_sun_diff_by_date:
        return None
    if target_date < ugadi_date:
        if target_date not in moon_sun_diff_by_date:
            return None
        transitions = 1  # the Ugadi boundary itself, known precisely -- not re-scanned
        prev_tithi = int(moon_sun_diff_by_date[target_date] // 12.0) + 1
        d = target_date + timedelta(days=1)
        while d < ugadi_date:
            diff = moon_sun_diff_by_date.get(d)
            if diff is not None:
                tithi_no = int(diff // 12.0) + 1
                if tithi_no < prev_tithi:
                    transitions += 1
                prev_tithi = tithi_no
            d += timedelta(days=1)
        return (-transitions) % 12
    prev_tithi: int | None = None
    month_idx = 0
    d = ugadi_date
    while d <= target_date:
        diff = moon_sun_diff_by_date.get(d)
        if diff is not None:
            tithi_no = int(diff // 12.0) + 1
            if prev_tithi is not None and tithi_no < prev_tithi and d > ugadi_date + timedelta(days=1):
                month_idx += 1
            prev_tithi = tithi_no
        d += timedelta(days=1)
    return month_idx


def amanta_masa_with_adhika_kshaya(
    ugadi_date: date,
    target_date: date,
    moon_sun_diff_by_date: dict[date, float],
    sun_nirayana_by_date: dict[date, float],
) -> tuple[int, bool, bool] | None:
    """
    Amanta lunar month for target_date, as (masa_idx, is_adhika, is_kshaya), aware
    of Adhika Masa (extra month) and Kshaya Masa (lost month).

    Rule (traditional): count Sankranti (Sun Nirayana Rasi-entry) events strictly
    within each Amavasya->Amavasya interval, starting from Ugadi's own interval:
      - 1 Sankranti  -> normal month, named after the Rasi entered.
      - 0 Sankranti  -> Adhika Masa: the Sun sits in one Rasi for the whole
        interval (no transit), so this lunar month has no Sankranti of its own.
        By convention it takes the name of the FOLLOWING (normal) month it
        precedes, marked adhika -- e.g. an extra month before Shravana is
        "Adhika Shravana", followed by the regular ("nija") Shravana.
      - >=2 Sankranti -> Kshaya Masa: two Rasi entries land inside one lunar
        month (the Moon completes a full cycle faster than the Sun crosses one
        Rasi), so one solar-linked month name is skipped entirely. Named after
        the LATER Rasi entered; the skipped name never appears that year.
        Kshaya Masa is astronomically rare (multiple decades apart) and always
        occurs close to an Adhika Masa; not verifiable against this project's
        2027-2028 data (confirmed: every interval in range has exactly 1
        Sankranti) -- implemented from the rule definition, not from an
        observed case.

    Returns None if the data doesn't cover ugadi_date, or target_date falls in
    the last (possibly still-open) interval with no further data to confirm
    where it ends.
    """
    if ugadi_date not in moon_sun_diff_by_date or ugadi_date not in sun_nirayana_by_date:
        return None

    all_dates = sorted(d for d in moon_sun_diff_by_date if d >= ugadi_date)
    if not all_dates:
        return None
    last_available = all_dates[-1]

    # 1. Amavasya->Pratipada (tithi 30 -> 1) transition dates from Ugadi onward.
    # ugadi_date itself is already seeded as the first boundary below. It is
    # resolved sunrise-precisely (resolve_ugadi_from_window, ugadi_resolve.py),
    # while this scan samples tithi at UT midnight -- so the SAME transition
    # can resurface as a raw-scan hit on ugadi_date+1 (verified against real
    # 2028 data: Ugadi=2028-03-26 sunrise-tithi=1, but the 00:00 UT sample is
    # still tithi=30 that date and only reads tithi=1 the next day). Without
    # skipping it, that resurfacing was double-counted as a second, spurious
    # boundary one day after Ugadi, making Ugadi's own month a bogus
    # zero-Sankranti "Adhika Chaitra" every single year.
    amavasya_starts: list[date] = [ugadi_date]
    prev_tithi: int | None = None
    for d in all_dates:
        tithi_no = int(moon_sun_diff_by_date[d] // 12.0) + 1
        if prev_tithi is not None and tithi_no < prev_tithi and d > ugadi_date + timedelta(days=1):
            amavasya_starts.append(d)
        prev_tithi = tithi_no

    # 2. Sankranti (Sun Nirayana Rasi-entry) dates over the same range.
    sankranti_dates: list[date] = []
    prev_rasi: int | None = None
    for d in all_dates:
        rasi = int(sun_nirayana_by_date[d] // 30.0) % 12
        if prev_rasi is not None and rasi != prev_rasi:
            sankranti_dates.append(d)
        prev_rasi = rasi

    # 3. Walk the intervals, accumulating Sankranti count -> raw masa index.
    intervals: list[tuple[date, date, int, int]] = []  # (start, end, count, running_total)
    running_total = 0
    for i in range(len(amavasya_starts)):
        start = amavasya_starts[i]
        end = amavasya_starts[i + 1] if i + 1 < len(amavasya_starts) else last_available + timedelta(days=1)
        count = sum(1 for s in sankranti_dates if start <= s < end)
        running_total += count
        intervals.append((start, end, count, running_total))

    # target_date must fall inside a CLOSED interval (end confirmed by data) to
    # safely resolve an adjacent Adhika lookahead; the final still-open interval
    # can't be trusted for Adhika detection since a later Sankranti may yet occur.
    target_i = None
    for i, (start, end, _count, _rt) in enumerate(intervals):
        if start <= target_date < end:
            target_i = i
            break
    if target_i is None:
        return None
    if intervals[target_i][1] > last_available and amavasya_starts[-1] == intervals[target_i][0]:
        # target_date's interval is still open (no confirmed next Amavasya yet)
        if target_i == len(amavasya_starts) - 1 and intervals[-1][1] == last_available + timedelta(days=1):
            return None

    # 4. Resolve names: count==0 (adhika) borrows the name of the next interval
    #    that actually advances the index (recursion handles back-to-back opens,
    #    though in practice at most one Adhika interval occurs between normals).
    def resolve_name(i: int) -> tuple[int, bool, bool] | None:
        if i >= len(intervals):
            return None
        start, end, count, running_total = intervals[i]
        if count == 0:
            nxt = resolve_name(i + 1)
            if nxt is None:
                return None
            return (nxt[0], True, False)
        is_kshaya = count >= 2
        return ((running_total - 1) % 12, False, is_kshaya)

    return resolve_name(target_i)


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
    moon_sun_diff_by_date: dict[date, float] | None = None,
    sun_nirayana_by_date: dict[date, float] | None = None,
) -> dict:
    """
    Calendar fields for API: traditional Ugādhi Śaka + amānta lunar month when TNY chain
    is provided; otherwise national Śaka and solar māsa only (degraded).

    moon_sun_diff_by_date (optional): AYSM Moon-Sun angular difference per date —
    when given, the amānta month index is derived from it (amanta_month_index_from_aysm,
    gap-free) instead of the TNY tithi-ending chain (amanta_month_index_from_tithi_chain,
    which silently under-counts if a month transition lands on one of TNY's ~16 gap
    dates — see that function's docstring). Passing this is strongly recommended;
    tny_chain remains the fallback for callers that can't supply AYSM data.

    sun_nirayana_by_date (optional): AYSM Sun Nirayana longitude per date — when
    given alongside moon_sun_diff_by_date, the Adhika/Kshaya-aware resolver
    (amanta_masa_with_adhika_kshaya) is used instead of the plain counter, so an
    Adhika Masa is named after and marked adjacent to the month it precedes, and
    a Kshaya Masa is flagged. Falls back to amanta_month_index_from_aysm if it
    can't resolve (e.g. target_date sits in the still-open trailing interval).
    """
    national = get_shaka_date(gregorian_date)
    # Despite the parameter name, callers actually pass AysmRecord.coord_3_deg,
    # which is already Nirayana (verified: sits at ~335 deg at the tropical
    # equinox, crosses 0 exactly at Mesha Sankranti) — no further ayanamsha
    # subtraction. Subtracting it again here shifted saura_masa ~24 days late,
    # the same bug found and fixed in ugadi_resolve.py's _sun_in_mesha /
    # _sun_nirayana_at_sunrise.
    sun_nirayana = sun_tropical_longitude % 360.0
    saura_masa = get_masa(sun_nirayana)

    ugadi = ugadi_date
    trad_sy = traditional_shaka_year_from_ugadi(ugadi_date)
    # gregorian_date before ugadi_date is unambiguously the tail end of the
    # PRECEDING Shaka year (e.g. Phalguna Krishna Paksha just before the next
    # Ugadi) -- ugadi_date always marks that year's forward boundary, so
    # anything earlier belongs one Shaka year back.
    if ugadi_date is not None and gregorian_date < ugadi_date and trad_sy is not None:
        trad_sy -= 1

    lunar_idx: int | None = None
    is_adhika = False
    is_kshaya = False
    if ugadi and moon_sun_diff_by_date and sun_nirayana_by_date:
        resolved = amanta_masa_with_adhika_kshaya(ugadi, gregorian_date, moon_sun_diff_by_date, sun_nirayana_by_date)
        if resolved is not None:
            lunar_idx, is_adhika, is_kshaya = resolved
    if lunar_idx is None and ugadi and moon_sun_diff_by_date:
        lunar_idx = amanta_month_index_from_aysm(ugadi, gregorian_date, moon_sun_diff_by_date)
    elif lunar_idx is None and ugadi and tny_chain:
        lunar_idx = amanta_month_index_from_tithi_chain(ugadi, gregorian_date, tny_chain)

    if trad_sy is not None and lunar_idx is not None:
        lunar_masa = MASA_NAMES[lunar_idx % 12]
        if is_adhika:
            lunar_masa = f"Adhika {lunar_masa}"
        shaka_year = trad_sy
        shaka_month = lunar_masa
        shaka_day = tithi_no
        shaka_date_str = f"{shaka_month} {shaka_day}, Shaka {shaka_year}"
        samvatsara = get_samvatsara(trad_sy)
        cal_note = "Telugu amānta (Ugādhi + TNY); month Śukla Pratipadā→Amāvāsyā"
        if is_adhika:
            cal_note += " | adhika_masa: extra month, no Sankranti this cycle — named after the following (nija) month"
        if is_kshaya:
            cal_note += " | kshaya_masa: two Sankranti fell within one lunar month — a month name was skipped"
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
        "masa_is_adhika": is_adhika,
        "masa_is_kshaya": is_kshaya,
        "saura_masa":     saura_masa,
        "paksha":         get_paksha(tithi_no),
        "kali_year":      get_kali_year(shaka_year),
        "hijri_year":     get_hijri_year(julian_date),
        "fasali_year":    get_fasali_year(shaka_year),
        "calendar_note":  f"{cal_note} | {ugadi_note}" if ugadi_note else cal_note,
        "ugadi_date":     ugadi.isoformat() if ugadi else None,
    }
