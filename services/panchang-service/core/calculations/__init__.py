"""
Calculations Package — Public API
===================================
All domain-specific modules are imported here so that main.py
can do a single clean import from `core.calculations`.

Module map:
  sunrise_sunset.py    → calculate_sunrise_sunset()
  vara.py              → get_vara()
  ghatis.py            → hours_to_ghatis()
  tithi.py             → direct longitude-based Tithi calculation
  karana.py            → compute_karanas_from_tithi(), get_karana_timing()
  nakshatra.py         → get_nakshatra_name(), get_pada_label(), NAKSHATRA_NAMES
  yoga.py              → get_yoga_name(), YOGA_NAMES
  varjyam.py           → calculate_varjyam_amrita()
  durmuhurtham.py      → calculate_durmuhurtham()
  planetary_transits.py→ compute_all_transits(), PLANET_NAMES
"""

from .sunrise_sunset      import calculate_sunrise_sunset
from .vara                import get_vara, get_vara_from_date
from .ghatis              import hours_to_ghatis
from .savana_tny          import extract_savana_tny_items
from .tithi               import (
    TITHI_NAMES,
    TithiLocation,
    TithiResult,
    calculate_tithi_at_sunrise,
    get_tithi_name,
    sunrise_tithi_from_daily_elongations,
    tithi_number_from_elongation,
)
from .karana              import (
    compute_karanas_from_tithi,
    compute_savana_karanas,
    get_karana_timing,
    interpolate_karana_hour,
)
from .nakshatra           import get_nakshatra_name, get_nakshatra_pada, NAKSHATRA_NAMES
from .yoga                import get_yoga_name, YOGA_NAMES
from .varjyam             import calculate_varjyam_amrita, calculate_all_day_varjyam_amrita, build_panchanga_events
from .durmuhurtham        import (
    calculate_durmuhurtham,
    calculate_durmuhurtham_details,
    get_durmuhurtham_rules,
)
from .inauspicious_periods import calculate_inauspicious_periods
from .planetary_transits  import (
    compute_all_transits,
    flatten_transits_for_legacy,
    PLANET_NAMES,
    nirayana,
)
from .calendar_systems    import (
    get_all_calendar_info,
    get_shaka_date,
    get_samvatsara,
    get_masa,
    get_paksha,
    get_kali_year,
    get_hijri_year,
    get_fasali_year,
)


from .varsha_danyadhi    import (
    generate_all_panchangam_tables,
    calculate_vidyut_series,
    calculate_raja_poojyam_avamana,
)
from .finalised_festivals import (
    get_finalised_festival,
    load_finalised_festivals,
)
from .timezone_resolver import resolve_timezone_offset
from .tarabalam_chandrabalam import (
    NAKSHATRA_DATA,
    RASHI_DATA,
    TARA_DEFINITIONS,
    CHANDRABALAM_DEFINITIONS,
    calculate_tarabalam,
    calculate_chandrabalam,
    evaluate_combined_strength,
    calculate_daily_tarabalam_all,
    calculate_daily_chandrabalam_all,
    filter_favourable_dates,
)


def get_tny_names(tithi_no=None, nakshatra_no=None, yoga_no=None) -> dict:
    """Convenience helper: returns name dict for Tithi, Nakshatra, and/or Yoga."""
    res = {}
    if tithi_no     is not None: res["tithi_name"]     = get_tithi_name(tithi_no)
    if nakshatra_no is not None: res["nakshatra_name"] = get_nakshatra_name(nakshatra_no)
    if yoga_no      is not None: res["yoga_name"]      = get_yoga_name(yoga_no)
    return res


__all__ = [
    # Solar
    "calculate_sunrise_sunset",
    # Time
    "get_vara", "hours_to_ghatis",
    "extract_savana_tny_items",
    # Panchangam limbs
    "get_tithi_name", "TITHI_NAMES",
    "TithiLocation", "TithiResult",
    "calculate_tithi_at_sunrise", "tithi_number_from_elongation",
    "sunrise_tithi_from_daily_elongations",
    "compute_karanas_from_tithi", "compute_savana_karanas", "get_karana_timing", "interpolate_karana_hour",
    "get_nakshatra_name", "get_nakshatra_pada", "NAKSHATRA_NAMES",
    "get_yoga_name", "YOGA_NAMES",
    # Auspicious periods
    "calculate_varjyam_amrita",
    "calculate_all_day_varjyam_amrita",
    "build_panchanga_events",
    "calculate_durmuhurtham",
    "calculate_durmuhurtham_details",
    "get_durmuhurtham_rules",
    # Planetary transits
    "compute_all_transits",
    "flatten_transits_for_legacy",
    "PLANET_NAMES",
    "nirayana",
    # Calendar systems
    "get_all_calendar_info", "get_shaka_date", "get_samvatsara",
    "get_masa", "get_paksha", "get_kali_year", "get_hijri_year", "get_fasali_year",
    # Varsha Danyadhi
    "generate_all_panchangam_tables",
    "calculate_vidyut_series",
    "calculate_raja_poojyam_avamana",
    # Finalised Festivals
    "get_finalised_festival",
    "load_finalised_festivals",
    # Convenience
    "get_tny_names",
]
