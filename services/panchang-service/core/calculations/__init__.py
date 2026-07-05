"""
Calculations Package — Public API
===================================
All domain-specific modules are imported here so that main.py
can do a single clean import from `core.calculations`.

Module map:
  sunrise_sunset.py    → calculate_sunrise_sunset()
  vara.py              → get_vara()
  ghatis.py            → hours_to_ghatis()
  tithi.py             → get_tithi_name(), TITHI_NAMES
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
from .tithi               import get_tithi_name, TITHI_NAMES
from .karana              import compute_karanas_from_tithi, get_karana_timing
from .nakshatra           import get_nakshatra_name, get_nakshatra_pada, NAKSHATRA_NAMES
from .yoga                import get_yoga_name, YOGA_NAMES
from .varjyam             import calculate_varjyam_amrita, calculate_all_day_varjyam_amrita
from .durmuhurtham        import calculate_durmuhurtham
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
    get_kali_year,
    get_hijri_year,
    get_fasali_year,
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
    # Panchangam limbs
    "get_tithi_name", "TITHI_NAMES",
    "compute_karanas_from_tithi", "get_karana_timing",
    "get_nakshatra_name", "get_nakshatra_pada", "NAKSHATRA_NAMES",
    "get_yoga_name", "YOGA_NAMES",
    # Auspicious periods
    "calculate_varjyam_amrita",
    "calculate_durmuhurtham",
    # Planetary transits
    "compute_all_transits",
    "flatten_transits_for_legacy",
    "PLANET_NAMES",
    "nirayana",
    # Calendar systems
    "get_all_calendar_info", "get_shaka_date", "get_samvatsara",
    "get_masa", "get_kali_year", "get_hijri_year", "get_fasali_year",
    # Convenience
    "get_tny_names",
]
