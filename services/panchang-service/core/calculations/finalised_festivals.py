"""
Canonical Finalised Festival Dataset (2027-2028 Pilot Window).
Reads Docs/Data/finalised_festivals_2027_2028.json.
Provides fast lookups for daily panchang responses.
"""
from functools import lru_cache
import json
from pathlib import Path
from typing import Optional, Dict

_DOCS_DATA = Path(__file__).resolve().parents[4] / "Docs" / "Data"
_FESTIVALS_JSON = _DOCS_DATA / "finalised_festivals_2027_2028.json"

@lru_cache(maxsize=1)
def load_finalised_festivals() -> Dict[str, str]:
    if _FESTIVALS_JSON.is_file():
        with open(_FESTIVALS_JSON, encoding="utf-8") as f:
            return json.load(f)
    
    # Fallback paths for various execution environments (e.g. Docker, services root)
    alt_paths = [
        Path("Docs/Data/finalised_festivals_2027_2028.json"),
        Path("../../Docs/Data/finalised_festivals_2027_2028.json"),
        Path("../Docs/Data/finalised_festivals_2027_2028.json"),
    ]
    for p in alt_paths:
        if p.is_file():
            with open(p, encoding="utf-8") as f:
                return json.load(f)
    return {}

def get_finalised_festival(date_str: str) -> Optional[str]:
    festivals = load_finalised_festivals()
    return festivals.get(date_str)

