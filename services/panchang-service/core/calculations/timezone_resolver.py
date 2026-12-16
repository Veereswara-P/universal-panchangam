"""
timezone_resolver.py — Dynamic World Timezone and UTC Offset Resolution

Computes the dynamic UTC offset (in decimal hours) and timezone identifier for
any observer location worldwide (latitude, longitude, date, and optional location name).

Supports:
- Explicit client query parameter override (tz_offset)
- Python standard library zoneinfo lookup with automatic Daylight Saving Time (DST)
- Geographic bounding boxes matching 38+ countries and major world metropolitan regions
- Keyword recognition from location_name (e.g. "New York", "London", "Tokyo", "Sydney")
- Astronomical longitude-based fallback: round(lon / 15.0 * 2) / 2
"""

from datetime import date, datetime
from typing import Optional
from zoneinfo import ZoneInfo


CITY_NAME_TO_TZ = {
    # India
    "rajahmundry": "Asia/Kolkata",
    "hyderabad": "Asia/Kolkata",
    "delhi": "Asia/Kolkata",
    "mumbai": "Asia/Kolkata",
    "chennai": "Asia/Kolkata",
    "kolkata": "Asia/Kolkata",
    "bengaluru": "Asia/Kolkata",
    "bangalore": "Asia/Kolkata",
    "tirupati": "Asia/Kolkata",
    "vijayawada": "Asia/Kolkata",
    "visakhapatnam": "Asia/Kolkata",
    "varanasi": "Asia/Kolkata",
    "india": "Asia/Kolkata",

    # USA & Canada
    "new york": "America/New_York",
    "washington": "America/New_York",
    "boston": "America/New_York",
    "miami": "America/New_York",
    "atlanta": "America/New_York",
    "toronto": "America/Toronto",
    "montreal": "America/Toronto",
    "ottawa": "America/Toronto",
    "chicago": "America/Chicago",
    "dallas": "America/Chicago",
    "houston": "America/Chicago",
    "austin": "America/Chicago",
    "denver": "America/Denver",
    "calgary": "America/Edmonton",
    "edmonton": "America/Edmonton",
    "phoenix": "America/Phoenix",
    "los angeles": "America/Los_Angeles",
    "san francisco": "America/Los_Angeles",
    "san diego": "America/Los_Angeles",
    "san jose": "America/Los_Angeles",
    "seattle": "America/Los_Angeles",
    "vancouver": "America/Vancouver",
    "anchorage": "America/Anchorage",
    "honolulu": "Pacific/Honolulu",

    # Europe
    "london": "Europe/London",
    "manchester": "Europe/London",
    "birmingham": "Europe/London",
    "edinburgh": "Europe/London",
    "dublin": "Europe/Dublin",
    "paris": "Europe/Paris",
    "berlin": "Europe/Berlin",
    "frankfurt": "Europe/Berlin",
    "munich": "Europe/Berlin",
    "rome": "Europe/Rome",
    "milan": "Europe/Rome",
    "madrid": "Europe/Madrid",
    "barcelona": "Europe/Madrid",
    "amsterdam": "Europe/Amsterdam",
    "brussels": "Europe/Brussels",
    "zurich": "Europe/Zurich",
    "geneva": "Europe/Zurich",
    "vienna": "Europe/Vienna",
    "athens": "Europe/Athens",

    # Asia & Middle East
    "tokyo": "Asia/Tokyo",
    "osaka": "Asia/Tokyo",
    "kyoto": "Asia/Tokyo",
    "seoul": "Asia/Seoul",
    "beijing": "Asia/Shanghai",
    "shanghai": "Asia/Shanghai",
    "hong kong": "Asia/Hong_Kong",
    "singapore": "Asia/Singapore",
    "kuala lumpur": "Asia/Kuala_Lumpur",
    "bangkok": "Asia/Bangkok",
    "jakarta": "Asia/Jakarta",
    "bali": "Asia/Makassar",
    "hanoi": "Asia/Ho_Chi_Minh",
    "ho chi minh": "Asia/Ho_Chi_Minh",
    "dhaka": "Asia/Dhaka",
    "chittagong": "Asia/Dhaka",
    "kathmandu": "Asia/Kathmandu",
    "colombo": "Asia/Colombo",
    "karachi": "Asia/Karachi",
    "lahore": "Asia/Karachi",
    "islamabad": "Asia/Karachi",
    "dubai": "Asia/Dubai",
    "abu dhabi": "Asia/Dubai",
    "muscat": "Asia/Muscat",
    "doha": "Asia/Qatar",
    "riyadh": "Asia/Riyadh",
    "jeddah": "Asia/Riyadh",
    "kuwait": "Asia/Kuwait",

    # Australia & NZ
    "sydney": "Australia/Sydney",
    "melbourne": "Australia/Melbourne",
    "brisbane": "Australia/Brisbane",
    "canberra": "Australia/Sydney",
    "gold coast": "Australia/Brisbane",
    "adelaide": "Australia/Adelaide",
    "perth": "Australia/Perth",
    "auckland": "Pacific/Auckland",
    "wellington": "Pacific/Auckland",

    # Africa & Americas
    "cairo": "Africa/Cairo",
    "johannesburg": "Africa/Johannesburg",
    "cape town": "Africa/Johannesburg",
    "nairobi": "Africa/Nairobi",
    "sao paulo": "America/Sao_Paulo",
    "rio de janeiro": "America/Sao_Paulo",
    "brasilia": "America/Sao_Paulo",
    "mexico city": "America/Mexico_City",
}


def _match_by_name(name: Optional[str]) -> Optional[str]:
    if not name:
        return None
    low = name.lower()
    for key, tz in CITY_NAME_TO_TZ.items():
        if key in low:
            return tz
    return None


def _match_by_coords(lat: float, lon: float) -> str:
    # 1. Indian Subcontinent & South Asia
    if 6.0 <= lat <= 38.0 and 68.0 <= lon <= 97.5:
        # Nepal boundary check
        if 26.3 <= lat <= 30.5 and 80.0 <= lon <= 88.3:
            return "Asia/Kathmandu"
        # Bangladesh boundary check
        if 20.5 <= lat <= 26.7 and 88.0 <= lon <= 92.7:
            return "Asia/Dhaka"
        # Sri Lanka
        if 5.9 <= lat <= 9.9 and 79.5 <= lon <= 82.0:
            return "Asia/Colombo"
        return "Asia/Kolkata"

    # Pakistan
    if 23.5 <= lat <= 37.1 and 60.5 <= lon <= 77.0:
        return "Asia/Karachi"

    # 2. Middle East & Gulf
    if 22.0 <= lat <= 26.5 and 51.0 <= lon <= 60.0:
        return "Asia/Dubai"
    if 16.0 <= lat <= 32.5 and 34.5 <= lon <= 55.5:
        return "Asia/Riyadh"

    # 3. East & Southeast Asia
    if 30.0 <= lat <= 46.0 and 128.0 <= lon <= 146.0:
        return "Asia/Tokyo"
    if 33.0 <= lat <= 39.0 and 124.0 <= lon <= 131.0:
        return "Asia/Seoul"
    if 1.0 <= lat <= 7.5 and 99.5 <= lon <= 104.5:
        return "Asia/Singapore"
    if 5.5 <= lat <= 23.5 and 97.0 <= lon <= 109.5:
        return "Asia/Bangkok"
    if 18.0 <= lat <= 54.0 and 73.0 <= lon <= 135.0:
        return "Asia/Shanghai"
    if -11.0 <= lat <= 6.0 and 95.0 <= lon <= 141.0:
        return "Asia/Jakarta"

    # 4. Australia & Oceania
    if -44.0 <= lat <= -10.0 and 112.0 <= lon <= 154.0:
        if lon < 129.0:
            return "Australia/Perth"
        elif lon < 138.0:
            return "Australia/Adelaide"
        else:
            return "Australia/Sydney"
    if -48.0 <= lat <= -34.0 and 166.0 <= lon <= 179.0:
        return "Pacific/Auckland"

    # 5. Europe
    if 49.5 <= lat <= 59.5 and -8.5 <= lon <= 2.0:
        return "Europe/London"
    if 35.0 <= lat <= 65.0 and -10.0 <= lon <= 25.0:
        return "Europe/Paris"
    if 35.0 <= lat <= 65.0 and 25.0 <= lon <= 35.0:
        return "Europe/Athens"

    # 6. North America (US & Canada)
    if 24.0 <= lat <= 72.0 and -170.0 <= lon <= -52.0:
        if lon < -115.0:
            return "America/Los_Angeles"
        elif lon < -104.0:
            return "America/Denver"
        elif lon < -85.0:
            return "America/Chicago"
        else:
            return "America/New_York"

    # Mexico
    if 14.5 <= lat <= 32.8 and -118.0 <= lon <= -86.5:
        return "America/Mexico_City"

    # South America (Brazil)
    if -34.0 <= lat <= 5.5 and -74.0 <= lon <= -34.5:
        return "America/Sao_Paulo"

    # Africa
    if 22.0 <= lat <= 32.0 and 24.5 <= lon <= 37.0:
        return "Africa/Cairo"
    if -35.0 <= lat <= -22.0 and 16.0 <= lon <= 33.0:
        return "Africa/Johannesburg"
    if -5.0 <= lat <= 5.0 and 33.5 <= lon <= 42.0:
        return "Africa/Nairobi"

    # General longitude fallback
    return "NATURAL_LONGITUDE"


def resolve_timezone_offset(
    lat: float,
    lon: float,
    target_date: Optional[date] = None,
    location_name: Optional[str] = None,
    explicit_tz_offset: Optional[float] = None,
) -> tuple[float, str]:
    """
    Returns (tz_offset_hours, tz_name).
    tz_offset_hours is the decimal hour offset from UTC (e.g. +5.5 for IST, -4.0 for EDT).
    """
    if explicit_tz_offset is not None:
        tz_name = f"UTC{explicit_tz_offset:+05.1f}"
        return explicit_tz_offset, tz_name

    ref_date = target_date or date.today()
    ref_dt = datetime(ref_date.year, ref_date.month, ref_date.day, 12, 0)

    # 1. Match by location_name
    tz_id = _match_by_name(location_name)

    # 2. Match by coordinates
    if not tz_id:
        tz_id = _match_by_coords(lat, lon)

    if tz_id != "NATURAL_LONGITUDE":
        try:
            z = ZoneInfo(tz_id)
            offset_sec = ref_dt.replace(tzinfo=z).utcoffset().total_seconds()
            return offset_sec / 3600.0, tz_id
        except Exception:
            pass

    # 3. Fallback: round lon to nearest 0.5 hour
    approx_offset = round((lon / 15.0) * 2.0) / 2.0
    return approx_offset, f"UTC{approx_offset:+05.1f}"

