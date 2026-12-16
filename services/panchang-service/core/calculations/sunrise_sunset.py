import math

DEFAULT_SUNRISE_LAT_DEG = 17.00
DEFAULT_SUNRISE_LON_DEG = 81.78

def calculate_sunrise_sunset(
    dec_deg: float,
    transit_time_str: str,
    latitude_deg: float = DEFAULT_SUNRISE_LAT_DEG,
    longitude_deg: float | None = None,
    refraction_arcmin: float = 34.0,
    semi_diameter_arcmin: float = 16.0,
    sunrise_mode: str = "edge",
    tz_offset_hours: float | None = None,
) -> dict:
    """
    Calculates Sunrise, Sunset, and Dina Pramanam for the requested location
    using the Sun's declination and transit time.

    Formula:  cos(H) = (cos(z) - sin(lat)*sin(dec)) / (cos(lat)*cos(dec))
    Hour angle H → Sunrise = Transit - H, Sunset = Transit + H

    Sunrise Modes:
    - "edge" (Upper Limb): 34' refraction + 16' semi-diameter → z = 90.8333° (90° 50')
    - "middle" (Center of Disc): 34' refraction + 0' semi-diameter → z = 90.5667° (90° 34')
    """
    if sunrise_mode == "middle":
        semi_diameter_arcmin = 0.0

    lat_rad = math.radians(latitude_deg)
    dec_rad = math.radians(dec_deg)

    # Dynamic zenith distance based on refraction & semi-diameter arcminutes
    zenith_deg = 90.0 + (refraction_arcmin + semi_diameter_arcmin) / 60.0
    zenith_rad = math.radians(zenith_deg)

    cos_h = (math.cos(zenith_rad) - math.sin(lat_rad) * math.sin(dec_rad)) / (math.cos(lat_rad) * math.cos(dec_rad))
    cos_h = max(-1.0, min(1.0, cos_h))
    h_hours = math.degrees(math.acos(cos_h)) / 15.0

    try:
        parts = transit_time_str.replace(':', ' ').split()
        transit = float(parts[0]) + float(parts[1]) / 60.0
        if len(parts) >= 3:
            transit += float(parts[2]) / 3600.0
    except Exception:
        transit = 12.0

    # Longitude correction: the source POS transit_time is in local mean time for the standard meridian.
    # Standard meridian = tz_offset_hours * 15° (e.g. +5.5h * 15 = 82.5°E for IST).
    # Shift by (observer_lon - standard_meridian) / 15 hours to adjust for observer location.
    effective_tz = 5.5 if tz_offset_hours is None else tz_offset_hours
    standard_meridian_deg = effective_tz * 15.0
    if longitude_deg is not None:
        lon_correction_hours = (longitude_deg - standard_meridian_deg) / 15.0
        transit = transit - lon_correction_hours

    sunrise = transit - h_hours
    sunset  = transit + h_hours
    dina_hours = sunset - sunrise

    def dec_to_hm(d: float) -> str:
        h = int(d)
        m = int(round((d - h) * 60))
        if m == 60:
            h += 1; m = 0
        return f"{h:02d}:{m:02d}"

    return {
        "sunrise":                dec_to_hm(sunrise),
        "sunset":                 dec_to_hm(sunset),
        "dina_pramanam":          f"{dina_hours:.2f} hours",
        "dina_hours":             dina_hours,
        "sunrise_decimal":        sunrise,
        "sunset_decimal":         sunset,
        "sunrise_ut_decimal":     sunrise - effective_tz,
        "tz_offset_hours_used":   effective_tz,
        "latitude_deg_used":      latitude_deg,
        "longitude_deg_context":  longitude_deg,
        "refraction_arcmin_used": refraction_arcmin,
        "semi_diameter_arcmin":   semi_diameter_arcmin,
        "zenith_deg_used":        zenith_deg,
    }
