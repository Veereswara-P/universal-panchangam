TITHI_NAMES = [
    "Padyami", "Vidiya", "Tadiya", "Chavithi", "Panchami",
    "Shasti", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
    "Padyami (K)", "Vidiya (K)", "Tadiya (K)", "Chavithi (K)", "Panchami (K)",
    "Shasti (K)", "Saptami (K)", "Ashtami (K)", "Navami (K)", "Dashami (K)",
    "Ekadashi (K)", "Dwadashi (K)", "Trayodashi (K)", "Chaturdashi (K)", "Amavasya"
]

def get_tithi_name(tithi_no: int) -> str:
    """Returns the Telugu-tradition Tithi name for a given Tithi number (1-30)."""
    return TITHI_NAMES[(tithi_no - 1) % 30]

