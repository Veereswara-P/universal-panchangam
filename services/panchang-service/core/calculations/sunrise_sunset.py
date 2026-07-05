import math

DEFAULT_SUNRISE_LAT_DEG = 17.00
DEFAULT_SUNRISE_LON_DEG = 81.78

def calculate_sunrise_sunset(
    dec_deg: float,
    transit_time_str: str,
    latitude_deg: float = DEFAULT_SUNRISE_LAT_DEG,
    longitude_deg: float | None = None,
) -> dict:
    """
    Calculates Sunrise, Sunset, and Dina Pramanam for the requested location
    using the Sun's declination and transit time.

    Formula:  cos(H) = -tan(lat) * tan(dec)
    Hour angle H → Sunrise = Transit - H, Sunset = Transit + H
    """
    lat_rad = math.radians(latitude_deg)
    dec_rad = math.radians(dec_deg)

    # Standard zenith distance for sunrise/sunset is 90° 50' = 90.8333°
    # accounts for 34' refraction + 16' semi-diameter
    zenith_rad = math.radians(90.8333)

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

    # Longitude correction: the source POS transit_time is in UT, not local time.
    # Shift by (observer_lon - source_lon) / 15 hours to adjust for observer location.
    # Source data is computed for the meridian encoded in transit_time (approx Central India ~82.5°E).
    SOURCE_MERIDIAN_DEG = 82.5
    if longitude_deg is not None:
        lon_correction_hours = (longitude_deg - SOURCE_MERIDIAN_DEG) / 15.0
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
        "sunrise":          dec_to_hm(sunrise),
        "sunset":           dec_to_hm(sunset),
        "dina_pramanam":    f"{dina_hours:.2f} hours",
        "dina_hours":       dina_hours,
        "sunrise_decimal":  sunrise,
        "latitude_deg_used": latitude_deg,
        # Not used in the current geometric step, but included for response traceability.
        "longitude_deg_context": longitude_deg,
    }
