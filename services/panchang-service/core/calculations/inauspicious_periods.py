"""
Inauspicious Periods (Rahu Kalam, Yamaganda, Gulika Kalam)
==========================================================
Calculated based on the length of the day (Sunrise to Sunset).
The day is divided into 8 equal parts (Muhurthas).
Each part is approx 1.5 hours if the day is 12 hours long.
"""

from datetime import datetime, timedelta

# Sequence of 1/8th parts for each period (1-indexed)
_RAHU_PARTS = {
    "Monday": 2, "Tuesday": 7, "Wednesday": 5, "Thursday": 6,
    "Friday": 4, "Saturday": 3, "Sunday": 8
}

_YAMA_PARTS = {
    "Monday": 5, "Tuesday": 4, "Wednesday": 3, "Thursday": 2,
    "Friday": 1, "Saturday": 7, "Sunday": 6
}

_GULIKA_PARTS = {
    "Monday": 6, "Tuesday": 5, "Wednesday": 4, "Thursday": 3,
    "Friday": 2, "Saturday": 1, "Sunday": 7
}

def calculate_inauspicious_periods(sunrise_str: str, sunset_str: str, vara: str, date_str: str) -> dict:
    """
    Returns Rahu Kalam, Yamaganda, and Gulika Kalam windows.
    """
    sh, sm = map(int, sunrise_str.split(':'))
    eh, em = map(int, sunset_str.split(':'))
    
    try:
        base_date = datetime.strptime(date_str, "%Y-%m-%d")
        sr_dt = base_date.replace(hour=sh, minute=sm)
        ss_dt = base_date.replace(hour=eh, minute=em)
        
        # If sunset is before sunrise (highly unlikely in India but for safety)
        if ss_dt <= sr_dt:
            ss_dt += timedelta(days=1)
            
        day_duration_mins = (ss_dt - sr_dt).total_seconds() / 60.0
        part_mins = day_duration_mins / 8.0
        
        def get_window(part_no: int) -> str:
            if not part_no: return "N/A"
            start = sr_dt + timedelta(minutes=part_mins * (part_no - 1))
            end = sr_dt + timedelta(minutes=part_mins * part_no)
            
            def fmt(dt):
                h, m = dt.hour, dt.minute
                suffix = "AM" if h < 12 else "PM"
                h12 = h % 12 or 12
                return f"{h12:02d}:{m:02d} {suffix}"
            
            return f"{fmt(start)} to {fmt(end)}"

        return {
            "rahu_kalam": get_window(_RAHU_PARTS.get(vara)),
            "yamaganda": get_window(_YAMA_PARTS.get(vara)),
            "gulika_kalam": get_window(_GULIKA_PARTS.get(vara))
        }
    except Exception:
        return {"rahu_kalam": "N/A", "yamaganda": "N/A", "gulika_kalam": "N/A"}
