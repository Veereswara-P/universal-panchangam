"""
Vedic Timekeeping — Ghati / Vighati / Lipta
=============================================
The Vedic day runs from SUNRISE to next SUNRISE (not midnight to midnight).
All time references in a Panchangam are measured from today's sunrise.

1 Ghati    = 24 minutes  = 0.4 hours
1 Vighati  = 24 seconds  = 1/60 of a Ghati
1 Lipta    = 0.4 seconds = 1/60 of a Vighati

60 Ghatis  = 1 Vedic day (= 24 hours)
1 hour     = 2.5 Ghatis
"""


def hours_to_ghatis(hours_from_sunrise: float) -> str:
    """
    Converts decimal hours elapsed since Sunrise into Ghati.Vighati.Lipta format.

    Args:
        hours_from_sunrise: Hours elapsed since today's sunrise (must be >= 0).
                            Post-midnight events that are still within the Vedic
                            day should have 24 added before calling this function
                            if their clock hour < sunrise clock hour.
    Returns:
        "GG.VV.LL" string e.g. "10.30.00"
    """
    if hours_from_sunrise < 0:
        hours_from_sunrise = 0.0   # safety clamp

    total_ghatis = hours_from_sunrise * 2.5
    g   = int(total_ghatis)
    rem = (total_ghatis - g) * 60
    v   = int(rem)
    l   = int((rem - v) * 60)
    return f"{g}.{v:02d}.{l:02d}"


def clock_time_to_ghatis(event_hhmm: str, sunrise_hhmm: str) -> str:
    """
    Converts a clock-time string to Ghati.Vighati.Lipta from today's sunrise.

    Handles post-midnight events correctly:
      If event time < sunrise time, the event is on the NEXT calendar day
      but still within today's Vedic day → 24 hours added automatically.

    Args:
        event_hhmm  : "HH:MM" (24-hour) of the event
        sunrise_hhmm: "HH:MM" (24-hour) of today's sunrise

    Returns:
        "GG.VV.LL" string
    """
    try:
        parts = event_hhmm.replace(':', ' ').split()
        eh = int(parts[0])
        em = int(parts[1]) if len(parts) > 1 else 0
    except Exception:
        eh, em = 12, 0

    try:
        parts = sunrise_hhmm.replace(':', ' ').split()
        sh = int(parts[0])
        sm = int(parts[1]) if len(parts) > 1 else 0
    except Exception:
        sh, sm = 6, 0

    event_h   = eh + em / 60.0
    sunrise_h = sh + sm / 60.0

    if event_h < sunrise_h:
        event_h += 24.0   # post-midnight, still within Vedic day

    return hours_to_ghatis(event_h - sunrise_h)
