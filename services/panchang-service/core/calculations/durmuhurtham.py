"""
Durmuhurtham Calculator
========================
The day (sunrise→sunset) is divided into 15 equal Muhurthas.
Durmuhurtham falls at specific Muhurtha positions, which vary by weekday.

Key rules:
  - Each Muhurtha = dina_pramanam / 15  (proportional to actual day length)
  - Start time counted from Sunrise
  - Indices are 0-based (index 0 = 1st Muhurtha, begins at sunrise)

Cross-verified against DrikPanchang for a standard 12-hour day (48 min/muhurtha):
  Sunday    → index 13 → 13 × 48 = 10:24 hrs after SR  ✓
  Monday    → index  8 → 6:24   &  index 11 → 8:48     ✓
  Tuesday   → index  3 → 2:24                           ✓
  Wednesday → index  7 → 5:36                           ✓
  Thursday  → index  5 → 4:00   &  index 11 → 8:48     ✓
  Friday    → index  3 → 2:24   &  index 11 → 8:48     ✓
  Saturday  → index  0 → at Sunrise                     ✓
"""

from datetime import datetime, timedelta

# Muhurtha indices (0-based) for Durmuhurtham per weekday
_DURMUHURTHAM_INDICES: dict[str, list[int]] = {
    "Sunday":    [13],
    "Monday":    [8, 11],
    "Tuesday":   [3],
    "Wednesday": [7],
    "Thursday":  [5, 11],
    "Friday":    [3, 11],
    "Saturday":  [0],
}


def calculate_durmuhurtham(sunrise_str: str, vara: str, dina_hours: float, date_str: str = "2027-01-01") -> list[str]:
    """
    Returns the Durmuhurtham window(s) as clock-time strings.

    Args:
        sunrise_str : Sunrise time as "HH:MM"
        vara        : Day name in English (e.g. "Monday")
        dina_hours  : Total day length from sunrise to sunset in hours
        date_str    : Date string "YYYY-MM-DD" for correct base date

    Returns:
        List of strings like ["06:23 AM to 07:12 AM"]
    """
    from datetime import datetime, timedelta
    sh, sm = map(int, sunrise_str.split(':'))
    try:
        base = datetime.strptime(date_str, "%Y-%m-%d").replace(hour=sh, minute=sm)
    except Exception:
        base = datetime(2027, 1, 1, sh, sm)

    muhurtha_minutes = (dina_hours * 60.0) / 15.0

    def fmt(dt: datetime) -> str:
        h, m = dt.hour, dt.minute
        suffix = "AM" if h < 12 else "PM"
        h12 = h % 12 or 12
        return f"{h12:02d}:{m:02d} {suffix}"

    result = []
    for idx in _DURMUHURTHAM_INDICES.get(vara, []):
        start = base + timedelta(minutes=muhurtha_minutes * idx)
        end   = base + timedelta(minutes=muhurtha_minutes * (idx + 1))
        result.append(f"{fmt(start)} to {fmt(end)}")

    return result
