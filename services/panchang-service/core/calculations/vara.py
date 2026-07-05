from datetime import date as Date

_VARA_NAMES = [
    "Monday", "Tuesday", "Wednesday", "Thursday",
    "Friday", "Saturday", "Sunday"
]

def get_vara(julian_date: float) -> str:
    """
    Legacy JD-based lookup. Unreliable if JD stored is noon of previous day.
    Prefer get_vara_from_date() when a Python date object is available.
    """
    day_num = int((julian_date + 1.5)) % 7
    return ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][day_num]


def get_vara_from_date(d: Date) -> str:
    """
    Reliable Vara from Python date object.
    Uses date.weekday(): Monday=0 … Sunday=6.
    Always use this instead of get_vara() when the Gregorian date is known.
    """
    return _VARA_NAMES[d.weekday()]
