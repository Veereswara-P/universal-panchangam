from datetime import datetime, timezone
import logging
import re
import urllib.request
import urllib.error
import time
from typing import Any, Dict, List, Optional

import os
from .utils.html_parser import extract_table_rows


logger = logging.getLogger("panchang.scraper")

_LOCAL_DISK_CACHE = {}
_DISK_CACHE_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "scraped_cache.json")
_IP_BLOCKED_UNTIL_MAP = {}
_LAST_FETCH_TIME = 0.0

AVAILABLE_SOURCES = [
    {
        "id": "drik_panchang",
        "name": "Drik Panchang Online Reference",
        "base_url": "https://www.drikpanchang.com",
        "description": "Standard online Drik Ganita Panchangam data reference.",
        "supported_fields": [
            "sunrise", "sunset", "moonrise", "moonset", "tithi", "nakshatra", "yoga", "karana", "weekday",
            "paksha", "vikram_samvat", "shaka_samvat", "moonsign", "sunsign", "drik_ritu", "dinamana", "ratrimana",
            "brahma_muhurta", "abhijit", "rahu_kalam", "yamaganda", "gulikai_kalam", "varjyam", "dur_muhurtam",
            "lahiri_ayanamsha", "julian_day"
        ]
    },
    {
        "id": "astrosage",
        "name": "AstroSage Web Panchang",
        "base_url": "https://www.astrosage.com",
        "description": "AstroSage daily Vedic Panchang source.",
        "supported_fields": [
            "sunrise", "sunset", "moonrise", "moonset", "tithi", "nakshatra", "yoga", "karana", "weekday",
            "paksha", "vikram_samvat", "shaka_samvat", "moonsign", "sunsign", "drik_ritu", "dinamana", "ratrimana",
            "brahma_muhurta", "abhijit", "rahu_kalam", "yamaganda", "gulikai_kalam", "varjyam", "dur_muhurtam",
            "lahiri_ayanamsha", "julian_day"
        ]
    },
    {
        "id": "custom_url",
        "name": "Custom Web Source",
        "base_url": "",
        "description": "Scrape and parse panchang key-values from a custom URL.",
        "supported_fields": [
            "sunrise", "sunset", "moonrise", "moonset", "tithi", "nakshatra", "yoga", "karana", "weekday",
            "paksha", "vikram_samvat", "shaka_samvat", "moonsign", "sunsign", "drik_ritu", "dinamana", "ratrimana",
            "brahma_muhurta", "abhijit", "rahu_kalam", "yamaganda", "gulikai_kalam", "varjyam", "dur_muhurtam",
            "lahiri_ayanamsha", "julian_day"
        ]
    }
]

# GeoNames ID mapping for Drik Panchang
DRIK_GEONAME_MAP = {
    # India - AP
    "rajahmundry": "1258932",   # Official Drik Panchang geoname-id for Rajahmundry
    "visakhapatnam": "1253102",  # Official Drik Panchang geoname-id for Visakhapatnam (Vizag)
    "vizag": "1253102",
    "kakinada": "1253102",
    "vijayawada": "1253184",
    "guntur": "1253184",
    "tirupati": "1254397",
    "nellore": "1263174",
    "kurnool": "1265882",
    "anantapur": "1278772",
    "kadapa": "1271168",
    "cuddapah": "1271168",
    "eluru": "1271617",
    "ongole": "1260462",
    "vizianagaram": "1253100",
    "srikakulam": "1255858",
    "machilipatnam": "1264877",
    "bhimavaram": "1276378",
    "tenali": "1254687",
    "proddatur": "1259461",
    "nandyal": "1263435",
    "chittoor": "1274712",
    "hindupur": "1269989",
    "madanapalle": "1265005",
    "tadepalligudem": "1254921",
    "chirala": "1274720",
    # India - Telangana
    "hyderabad": "1269843",
    "warangal": "1253245",
    "karimnagar": "1267540",
    "nizamabad": "1260787",
    "khammam": "1267156",
    "nalgonda": "1263567",
    "mahbubnagar": "1264805",
    "ramagundam": "1259368",
    "suryapet": "1255319",
    "siddipet": "1255979",
    "miryalaguda": "1263152",
    "adilabad": "1279373",
    # India - Karnataka
    "bengaluru": "1277333",
    "bangalore": "1277333",
    "mysuru": "1262312",
    "mysore": "1262312",
    "hubballi": "1270104",
    "dharwad": "1270104",
    "mangaluru": "1264259",
    "mangalore": "1264259",
    "belagavi": "1276859",
    "belgaum": "1276859",
    "kalaburagi": "1263627",
    "gulbarga": "1263627",
    "udupi": "1253457",
    # India - Tamil Nadu
    "chennai": "1264527",
    "coimbatore": "1273865",
    "madurai": "1264669",
    "tiruchirappalli": "1254388",
    "trichy": "1254388",
    "salem": "1258288",
    "tirunelveli": "1254387",
    "vellore": "1253286",
    "kanchipuram": "1267794",
    "kanyakumari": "1267675",
    # India - Maharashtra
    "mumbai": "1275339",
    "pune": "1259229",
    "nagpur": "1263214",
    "nashik": "1263300",
    "aurangabad": "1278149",
    "solapur": "1255695",
    "kolhapur": "1266735",
    # India - Gujarat
    "ahmedabad": "1279233",
    "surat": "1255364",
    "vadodara": "1253578",
    "baroda": "1253578",
    "rajkot": "1259207",
    # India - Kerala
    "kochi": "1268422",
    "cochin": "1268422",
    "thiruvananthapuram": "1254163",
    "trivandrum": "1254163",
    "kozhikode": "1267439",
    "calicut": "1267439",
    "thrissur": "1254095",
    # India - North & East
    "delhi": "1273294",
    "new delhi": "1273294",
    "kolkata": "1275004",
    "calcutta": "1275004",
    "lucknow": "1264733",
    "kanpur": "1267995",
    "varanasi": "1253405",
    "banaras": "1253405",
    "kashi": "1253405",
    "ayodhya": "1278500",
    "prayagraj": "1273780",
    "allahabad": "1273780",
    "mathura": "1263884",
    "jaipur": "1269515",
    "jodhpur": "1269321",
    "udaipur": "1253986",
    "patna": "1260086",
    "gaya": "1271439",
    "bhubaneswar": "1275817",
    "puri": "1259218",
    "ranchi": "1259229",
    "jamshedpur": "1269300",
    "bhopal": "1275841",
    "indore": "1269743",
    "ujjain": "1253974",
    "raipur": "1259253",
    "chandigarh": "1274746",
    "amritsar": "1278710",
    "ludhiana": "1264728",
    "guwahati": "1271476",
    "srinagar": "1255633",
    "dehradun": "1273313",
    "haridwar": "1270276",
    "shimla": "1256312",
    # World Cities
    "chittagong": "1336137",
    "dhaka": "1185241",
    "london": "2643743",
    "sydney": "2147714",
    "melbourne": "2158177",
    "brisbane": "2174003",
    "perth": "2063523",
    "adelaide": "2078025",
    "canberra": "2172517",
    "gold coast": "2165087",
    "toronto": "6167865",
    "vancouver": "6173331",
    "montreal": "6077243",
    "calgary": "5913490",
    "ottawa": "6094817",
    "edmonton": "5946768",
    "beijing": "1816670",
    "shanghai": "1796236",
    "guangzhou": "1809858",
    "shenzhen": "1795565",
    "cairo": "360630",
    "paris": "2988507",
    "lyon": "2996944",
    "frankfurt": "2925533",
    "berlin": "2950159",
    "munich": "2867714",
    "hamburg": "2911298",
    "hong kong": "1819729",
    "jakarta": "1642911",
    "bali": "1645528",
    "denpasar": "1645528",
    "rome": "3169070",
    "milan": "3173435",
    "tokyo": "1850147",
    "osaka": "1853908",
    "nairobi": "184745",
    "kuwait city": "285787",
    "kuala lumpur": "1733046",
    "penang": "1733036",
    "george town": "1733036",
    "port louis": "934154",
    "mexico city": "3530597",
    "kathmandu": "1283240",
    "pokhara": "1282898",
    "amsterdam": "2759794",
    "auckland": "2193733",
    "wellington": "2179537",
    "lagos": "2332453",
    "muscat": "287286",
    "karachi": "1174872",
    "lahore": "1172451",
    "manila": "1701668",
    "doha": "290030",
    "riyadh": "108410",
    "jeddah": "105343",
    "mecca": "104515",
    "makkah": "104515",
    "medina": "106203",
    "singapore": "1880252",
    "johannesburg": "993800",
    "cape town": "3369157",
    "seoul": "1835848",
    "madrid": "3117735",
    "barcelona": "3128760",
    "colombo": "1248991",
    "jaffna": "1242833",
    "zurich": "2657896",
    "bangkok": "1609350",
    "dubai": "292223",
    "abu dhabi": "292968",
    "sharjah": "292672",
    "new york": "5128581",
    "los angeles": "5368361",
    "losangeles": "5368361",
    "chicago": "4887398",
    "houston": "4699066",
    "phoenix": "5308655",
    "san jose": "5392171",
    "dallas": "4684888",
    "atlanta": "4180439",
    "seattle": "5809844",
    "washington": "4138106",
    "washington dc": "4138106",
    "washingtondc": "4138106",
    "boston": "4930956",
    "miami": "4164138",
    "malaysia": "1733046",
    "kuala lumpur": "1733046",
    "kualalumpur": "1733046",
    "ho chi minh": "1566083",
    "hanoi": "1581130"
}

# Known city coordinates for lat/lon distance fallback
KNOWN_CITY_COORDS = [
    ("chittagong", 22.3569, 91.7832, "1336137"),
    ("dhaka", 23.8103, 90.4125, "1185241"),
    ("hyderabad", 17.3850, 78.4867, "1269843"),
    ("rajahmundry", 17.0005, 81.8040, "1258932"),
    ("kakinada", 16.9891, 82.2475, "1253102"),
    ("visakhapatnam", 17.6868, 83.2185, "1253102"),
    ("vijayawada", 16.5062, 80.6480, "1253184"),
    ("guntur", 16.3067, 80.4365, "1270682"),
    ("tirupati", 13.6288, 79.4192, "1254397"),
    ("bengaluru", 12.9716, 77.5946, "1277333"),
    ("chennai", 13.0827, 80.2707, "1264527"),
    ("mumbai", 19.0760, 72.8777, "1275339"),
    ("delhi", 28.6139, 77.2090, "1273294"),
    ("kolkata", 22.5726, 88.3639, "1275004"),
    ("varanasi", 25.3176, 82.9739, "1253405"),
    ("london", 51.5074, -0.1278, "2643743"),
    ("newyork", 40.7128, -74.0060, "5128581"),
    ("washingtondc", 38.9072, -77.0369, "4138106"),
    ("losangeles", 34.0522, -118.2437, "5368361"),
    ("kualalumpur", 3.1390, 101.6869, "1733046"),
    ("sydney", -33.8688, 151.2093, "2147714"),
    ("singapore", 1.3521, 103.8198, "1880252"),
    ("dubai", 25.2048, 55.2708, "292223"),
]


def resolve_drik_geoname_id(location_name: str, lat: float, lon: float) -> Optional[str]:
    """Resolve location name or lat/lon to Drik Panchang's geoname-id."""
    raw_name = (location_name or "").strip().lower()
    
    # 1. Direct key match
    if raw_name in DRIK_GEONAME_MAP:
        return DRIK_GEONAME_MAP[raw_name]
    
    # 2. Tokenized string match (e.g. "BD Chittagong" -> "chittagong", "Visakhapatnam, AP" -> "visakhapatnam")
    clean_words = re.split(r'[\s,._\-\(\)]+', raw_name)
    for word in clean_words:
        w = word.strip()
        if len(w) >= 3 and w in DRIK_GEONAME_MAP:
            return DRIK_GEONAME_MAP[w]
            
    # 3. Coordinate distance fallback (find city within ~3 degrees)
    min_dist = float('inf')
    best_gid = None
    for name, c_lat, c_lon, gid in KNOWN_CITY_COORDS:
        dist = ((lat - c_lat) ** 2 + (lon - c_lon) ** 2) ** 0.5
        if dist < min_dist and dist < 3.5:
            min_dist = dist
            best_gid = gid

    return best_gid


def list_scraping_sources() -> List[Dict[str, Any]]:
    """Return list of supported scraping targets."""
    return AVAILABLE_SOURCES


def clean_text(s: str) -> str:
    """Strip HTML tags and normalise whitespace/punctuation from a scraped value."""
    # Replace block-boundary tags with commas so multiple items are joined
    s = re.sub(r'</div>|</p>|<br\s*/?>', ', ', s, flags=re.IGNORECASE)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = re.sub(r'&#\d+;', '', s)
    s = re.sub(r'[\u24b6-\u24e9\u24d8]', '', s)  # circled letters (ⓘ etc.)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'(?:,\s*)+', ', ', s)
    s = re.sub(r'^,\s*|\s*,$', '', s)
    return s.strip(' ,')


def parse_panchang_html(html_content: str, source_id: str) -> Dict[str, Any]:
    """
    Extract comprehensive panchang attributes from raw HTML text or text dump using regex & heuristics.
    Dedicated extraction for Drik Panchang HTML tables and card structures, with text fallback.
    Extracts 15+ sections: Sun/Moon, Panchang 5 Limbs, Samvat/Month, Mantri Mandala, Rashi, 
    Muhurtas (Auspicious & Inauspicious), Anandadi/Tamil Yoga, Nivas & Shool, Epochs, and Festivals.
    Never invents values if not found in the HTML/text content.
    """
    elements: Dict[str, Any] = {
        # Core 7 + Weekday/Moon
        "sunrise": None,
        "sunset": None,
        "moonrise": None,
        "moonset": None,
        "tithi": None,
        "nakshatra": None,
        "yoga": None,
        "karana": None,
        "weekday": None,
        "rahu_kalam": None,
        # Samvat & Month
        "paksha": None,
        "vikram_samvat": None,
        "shaka_samvat": None,
        "gujarati_samvat": None,
        "samvatsara": None,
        "brihaspati_samvatsara": None,
        "chandramasa_purnimanta": None,
        "chandramasa_amanta": None,
        "pravishte_gate": None,
        # Mantri Mandala
        "mantri_mandala": {},
        # Rashi & Nakshatra
        "moonsign": None,
        "sunsign": None,
        "surya_nakshatra": None,
        "nakshatra_pada": None,
        "surya_pada": None,
        # Ritu & Ayana
        "drik_ritu": None,
        "vedic_ritu": None,
        "dinamana": None,
        "ratrimana": None,
        "drik_ayana": None,
        "vedic_ayana": None,
        "madhyahna": None,
        # Auspicious Timings
        "brahma_muhurta": None,
        "pratah_sandhya": None,
        "abhijit": None,
        "vijaya_muhurta": None,
        "godhuli_muhurta": None,
        "sayahna_sandhya": None,
        "amrit_kalam": None,
        "nishita_muhurta": None,
        "ravi_yoga": None,
        # Inauspicious Timings
        "yamaganda": None,
        "gulikai_kalam": None,
        "vidaal_yoga": None,
        "varjyam": None,
        "dur_muhurtam": None,
        "baana": None,
        "bhadra": None,
        # Anandadi & Tamil Yoga
        "anandadi_yoga": None,
        "tamil_yoga": None,
        "jeevanama": None,
        "netrama": None,
        # Nivas & Shool
        "homahuti": None,
        "disha_shool": None,
        "chandra_vasa": None,
        "agnivasa": None,
        "rahu_vasa": None,
        "kumbha_chakra": None,
        "bhadravasa": None,
        "shivavasa": None,
        # Calendars & Epoch
        "kaliyuga": None,
        "lahiri_ayanamsha": None,
        "kali_ahargana": None,
        "rata_die": None,
        "julian_date": None,
        "julian_day": None,
        "national_civil_date": None,
        "modified_julian_day": None,
        "national_nirayana_date": None,
        # Other rich blocks
        "chandrabalam": None,
        "tarabalam": None,
        "panchaka_rahita_muhurta": None,
        "udaya_lagna_muhurta": None,
        "festivals_and_events": []
    }

    def assign_kv(k_raw: str, v_raw: str):
        k = k_raw.lower().strip()
        v = clean_text(v_raw)
        if not v:
            return

        if "sunrise" in k and not elements["sunrise"]:
            elements["sunrise"] = v
        elif "sunset" in k and not elements["sunset"]:
            elements["sunset"] = v
        elif "moonrise" in k and not elements["moonrise"]:
            elements["moonrise"] = v
        elif "moonset" in k and not elements["moonset"]:
            elements["moonset"] = v
        elif "tithi" in k and not elements["tithi"]:
            elements["tithi"] = v
        elif "nakshatra" in k and "surya" not in k and not elements["nakshatra"]:
            elements["nakshatra"] = v
        elif "yoga" in k and "ravi" not in k and "vidaal" not in k and "anandadi" not in k and "tamil" not in k and not elements["yoga"]:
            elements["yoga"] = v
        elif "karana" in k and not elements["karana"]:
            elements["karana"] = v
        elif ("weekday" in k or "vaara" in k) and not elements["weekday"]:
            elements["weekday"] = v
        elif "paksha" in k and not elements["paksha"]:
            elements["paksha"] = v
        elif "vikram" in k and not elements["vikram_samvat"]:
            elements["vikram_samvat"] = v
        elif "shaka" in k and not elements["shaka_samvat"]:
            elements["shaka_samvat"] = v
        elif "gujarati" in k and not elements["gujarati_samvat"]:
            elements["gujarati_samvat"] = v
        elif "brihaspati" in k and not elements["brihaspati_samvatsara"]:
            elements["brihaspati_samvatsara"] = v
        elif "samvatsara" in k and not elements["samvatsara"]:
            elements["samvatsara"] = v
        elif "purnimanta" in k and not elements["chandramasa_purnimanta"]:
            elements["chandramasa_purnimanta"] = v
        elif "amanta" in k and not elements["chandramasa_amanta"]:
            elements["chandramasa_amanta"] = v
        elif "pravishte" in k and not elements["pravishte_gate"]:
            elements["pravishte_gate"] = v
        elif "moonsign" in k or ("moon" in k and "sign" in k):
            if not elements["moonsign"]: elements["moonsign"] = v
        elif "sunsign" in k:
            if not elements["sunsign"]: elements["sunsign"] = v
        elif "surya nakshatra" in k:
            if not elements["surya_nakshatra"]: elements["surya_nakshatra"] = v
        elif "nakshatra pada" in k:
            if not elements["nakshatra_pada"]: elements["nakshatra_pada"] = v
        elif "surya pada" in k:
            if not elements["surya_pada"]: elements["surya_pada"] = v
        elif "drik ritu" in k:
            if not elements["drik_ritu"]: elements["drik_ritu"] = v
        elif "vedic ritu" in k:
            if not elements["vedic_ritu"]: elements["vedic_ritu"] = v
        elif "dinamana" in k:
            if not elements["dinamana"]: elements["dinamana"] = v
        elif "ratrimana" in k:
            if not elements["ratrimana"]: elements["ratrimana"] = v
        elif "drik ayana" in k:
            if not elements["drik_ayana"]: elements["drik_ayana"] = v
        elif "vedic ayana" in k:
            if not elements["vedic_ayana"]: elements["vedic_ayana"] = v
        elif "madhyahna" in k:
            if not elements["madhyahna"]: elements["madhyahna"] = v
        elif "brahma muhurta" in k:
            if not elements["brahma_muhurta"]: elements["brahma_muhurta"] = v
        elif "pratah sandhya" in k:
            if not elements["pratah_sandhya"]: elements["pratah_sandhya"] = v
        elif "abhijit" in k:
            if not elements["abhijit"]: elements["abhijit"] = v
        elif "vijaya muhurta" in k or "vijaya" in k:
            if not elements["vijaya_muhurta"]: elements["vijaya_muhurta"] = v
        elif "godhuli muhurta" in k or "godhuli" in k:
            if not elements["godhuli_muhurta"]: elements["godhuli_muhurta"] = v
        elif "sayahna sandhya" in k or "sayahna" in k:
            if not elements["sayahna_sandhya"]: elements["sayahna_sandhya"] = v
        elif "amrit kalam" in k or "amrit" in k:
            if not elements["amrit_kalam"]: elements["amrit_kalam"] = v
        elif "nishita muhurta" in k or "nishita" in k:
            if not elements["nishita_muhurta"]: elements["nishita_muhurta"] = v
        elif "ravi yoga" in k:
            if not elements["ravi_yoga"]: elements["ravi_yoga"] = v
        elif "rahu kalam" in k or "rahu kaal" in k or ("rahu" in k and "kalam" in k):
            if not elements["rahu_kalam"]: elements["rahu_kalam"] = v
        elif "yamaganda" in k:
            if not elements["yamaganda"]: elements["yamaganda"] = v
        elif "gulikai kalam" in k or "gulikai" in k:
            if not elements["gulikai_kalam"]: elements["gulikai_kalam"] = v
        elif "vidaal yoga" in k:
            if not elements["vidaal_yoga"]: elements["vidaal_yoga"] = v
        elif "varjyam" in k:
            if not elements["varjyam"]: elements["varjyam"] = v
        elif "dur muhurtam" in k:
            if not elements["dur_muhurtam"]: elements["dur_muhurtam"] = v
        elif "baana" in k:
            if not elements["baana"]: elements["baana"] = v
        elif "bhadra" in k and "bhadravasa" not in k:
            if not elements["bhadra"]: elements["bhadra"] = v
        elif "udaya lagna" in k:
            if not elements["udaya_lagna_muhurta"]: elements["udaya_lagna_muhurta"] = v
        elif "panchaka rahita" in k or "panchaka" in k:
            if not elements["panchaka_rahita_muhurta"]: elements["panchaka_rahita_muhurta"] = v
        elif "chandrabalam" in k or "chandra balam" in k:
            if not elements["chandrabalam"]: elements["chandrabalam"] = v
        elif "tarabalam" in k or "tara balam" in k:
            if not elements["tarabalam"]: elements["tarabalam"] = v
        elif "anandadi yoga" in k or "anandadi" in k:
            if not elements["anandadi_yoga"]: elements["anandadi_yoga"] = v
        elif "tamil yoga" in k:
            if not elements["tamil_yoga"]: elements["tamil_yoga"] = v
        elif "jeevanama" in k:
            if not elements["jeevanama"]: elements["jeevanama"] = v
        elif "netrama" in k:
            if not elements["netrama"]: elements["netrama"] = v
        elif "homahuti" in k:
            if not elements["homahuti"]: elements["homahuti"] = v
        elif "disha shool" in k:
            if not elements["disha_shool"]: elements["disha_shool"] = v
        elif "chandra vasa" in k:
            if not elements["chandra_vasa"]: elements["chandra_vasa"] = v
        elif "agnivasa" in k:
            if not elements["agnivasa"]: elements["agnivasa"] = v
        elif "rahu vasa" in k:
            if not elements["rahu_vasa"]: elements["rahu_vasa"] = v
        elif "kumbha chakra" in k:
            if not elements["kumbha_chakra"]: elements["kumbha_chakra"] = v
        elif "bhadravasa" in k:
            if not elements["bhadravasa"]: elements["bhadravasa"] = v
        elif "shivavasa" in k:
            if not elements["shivavasa"]: elements["shivavasa"] = v
        elif "kaliyuga" in k:
            if not elements["kaliyuga"]: elements["kaliyuga"] = v
        elif "lahiri ayanamsha" in k or "ayanamsha" in k:
            if not elements["lahiri_ayanamsha"]: elements["lahiri_ayanamsha"] = v
        elif "kali ahargana" in k:
            if not elements["kali_ahargana"]: elements["kali_ahargana"] = v
        elif "rata die" in k:
            if not elements["rata_die"]: elements["rata_die"] = v
        elif "modified julian" in k:
            if not elements["modified_julian_day"]: elements["modified_julian_day"] = v
        elif "julian date" in k:
            if not elements["julian_date"]: elements["julian_date"] = v
        elif "julian day" in k:
            if not elements["julian_day"]: elements["julian_day"] = v
        elif "national civil" in k:
            if not elements["national_civil_date"]: elements["national_civil_date"] = v
        elif "national nirayana" in k:
            if not elements["national_nirayana_date"]: elements["national_nirayana_date"] = v
        elif k in ["raja", "senadhipati", "mantri", "dhanyadhipati", "sasyadhipati", "meghadhipati", "dhanadhipati", "nirasadhipati", "rasadhipati", "phaladhipati"]:
            elements["mantri_mandala"][k] = v

    # 1. HTML Key-Value Table / Card extraction
    # Using a forward lookahead to not terminate at the first </div> if there are nested elements
    cell_matches = re.findall(
        r'<(?:div|span|td)\s+class="[^"]*?(?:dpTableKey|dpCardKey|dpKey)[^"]*?">(.*?)</(?:div|span|td)>\s*<(?:div|span|td)\s+class="[^"]*?(?:dpTableValue|dpCardValue|dpValue)[^"]*?">(.*?)(?=<div\s+class="[^"]*?(?:dpTableKey|dpCardKey|dpKey|dpTableRow|dpCardRow|dpTableHeading|dpCardHeading|dpTableSubHeading|dpHeading)|$)',
        html_content,
        re.DOTALL | re.IGNORECASE
    )
    if cell_matches:
        for k_raw, v_raw in cell_matches:
            assign_kv(k_raw, v_raw)
        # Additional extraction using BeautifulSoup helper for robustness
        for k_raw, v_raw in extract_table_rows(html_content):
            assign_kv(k_raw, v_raw)
    else:
        # Plain-text fallback: treat consecutive non-empty lines as key/value pairs.
        # The Drik Panchang text dump (used in tests) has the label on one line and
        # the value(s) on the following line(s) before the next known label.
        _KNOWN_KEYS = {
            "sunrise", "sunset", "moonrise", "moonset", "tithi", "nakshatra", "yoga",
            "karana", "weekday", "paksha", "vikram samvat", "samvatsara", "shaka samvat",
            "gujarati samvat", "chandramasa", "pravishte/gate", "raja", "senadhipati",
            "mantri", "dhanyadhipati", "sasyadhipati", "meghadhipati", "dhanadhipati",
            "nirasadhipati", "rasadhipati", "phaladhipati", "moonsign", "nakshatra pada",
            "sunsign", "surya nakshatra", "surya pada", "drik ritu", "dinamana",
            "vedic ritu", "ratrimana", "drik ayana", "madhyahna", "vedic ayana",
            "brahma muhurta", "pratah sandhya", "abhijit", "vijaya muhurta",
            "godhuli muhurta", "sayahna sandhya", "amrit kalam", "nishita muhurta",
            "ravi yoga", "rahu kalam", "yamaganda", "gulikai kalam", "vidaal yoga",
            "varjyam", "dur muhurtam", "baana", "bhadra", "anandadi yoga", "tamil yoga",
            "jeevanama", "netrama", "homahuti", "disha shool", "chandra vasa",
            "agnivasa", "rahu vasa", "kumbha chakra", "bhadravasa", "shivavasa",
            "kaliyuga", "lahiri ayanamsha", "kali ahargana", "rata die", "julian date",
            "julian day", "national civil date", "modified julian day",
            "national nirayana date", "brihaspati samvatsara", "udaya lagna",
            "panchaka rahita", "chandrabalam", "tarabalam",
        }
        lines = [l.strip() for l in html_content.splitlines()]
        i = 0
        while i < len(lines):
            raw = lines[i]
            # Strip trailing ⓘ / emoji before testing as a key
            key_candidate = re.sub(r'[\u24b6-\u24ff\U0001F300-\U0001FFFF\u2600-\u26FF\u2700-\u27BF]+$', '', raw).strip().lower()
            if key_candidate in _KNOWN_KEYS:
                # Collect value lines until the next known key or blank separator
                val_parts = []
                j = i + 1
                while j < len(lines):
                    nxt = lines[j].strip()
                    nxt_key = re.sub(r'[\u24b6-\u24ff\U0001F300-\U0001FFFF\u2600-\u26FF\u2700-\u27BF]+$', '', nxt).strip().lower()
                    if nxt_key in _KNOWN_KEYS:
                        break
                    if nxt:
                        val_parts.append(nxt)
                    j += 1
                if val_parts:
                    assign_kv(raw, " | ".join(val_parts))
                i = j
            else:
                i += 1


    # 2. Extract festival links / tags
    # These are usually stored in dpEventName
    fest_matches = re.findall(r'<div class="[^"]*?dpEventName[^"]*?">(.*?)</div>', html_content, re.IGNORECASE)
    if fest_matches:
        for f_title in fest_matches:
            # Clean up nested tags like hints or icons
            clean_title = clean_text(f_title)
            if clean_title and clean_title not in elements["festivals_and_events"]:
                elements["festivals_and_events"].append(clean_title)

    # Fallback for plain-text input: extract festival/event names from Markdown links.
    # Drik Panchang text dumps contain lines like: [Ganesha Chaturthi](https://...)
    # Exclude navigation-style links (date links, calendar links) by requiring the
    # link text to not look like a date phrase ("Sep 14, Mon" etc.).
    _DATE_PAT = re.compile(r'\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b', re.IGNORECASE)
    for md_title in re.findall(r'\[([^\]]+)\]\(https?://[^)]+\)', html_content):
        md_title = md_title.strip()
        if md_title and not _DATE_PAT.search(md_title) and md_title not in elements["festivals_and_events"]:
            elements["festivals_and_events"].append(md_title)


    # 3. Extract Panchaka Rahita and Udaya Lagna from dpPanchakaCardWrapper
    panchaka_card = re.search(r'<div class="dpPanchakaCardWrapper">.*?(?=<div class="dpCardWrapper"|<div class="dpTableCardWrapper"|$)', html_content, re.DOTALL | re.IGNORECASE)
    if panchaka_card:
        card_html = panchaka_card.group(0)
        titles = list(re.finditer(r'<div class="dpTitle">', card_html))
        for i, t in enumerate(titles):
            start = t.start()
            end = titles[i+1].start() if i+1 < len(titles) else len(card_html)
            block = card_html[start:end]
            if "Panchaka Rahita" in block:
                cells = re.findall(r'<div class="dpPanchangMuhurtaCell">(.*?)</div>', block, re.DOTALL | re.IGNORECASE)
                cell_texts = [clean_text(c) for c in cells if clean_text(c)]
                if cell_texts:
                    elements["panchaka_rahita_muhurta"] = ", ".join(cell_texts)
            elif "Udaya Lagna" in block:
                # Udaya Lagna cells contain zodiac images and timings e.g. Simha - 03:41 AM to 05:48 AM
                # <div class="dpPanchangMuhurtaCell">...</div>Simha - 03:41 AM to 05:48 AM</div>
                cells = re.findall(r'<div class="dpPanchangMuhurtaCell">(.*?)(?=<div class="dpPanchangMuhurtaCell"|</div>\s*</div>|$)', block, re.DOTALL | re.IGNORECASE)
                l_items = []
                for c in cells:
                    alt = re.search(r'alt="([^"]+)"', c)
                    sign_name = alt.group(1) if alt else ""
                    txt = clean_text(c)
                    if sign_name and not txt.startswith(sign_name):
                        txt = f"{sign_name} - {txt}".strip(" -")
                    if txt:
                        l_items.append(txt)
                if l_items:
                    elements["udaya_lagna_muhurta"] = ", ".join(l_items)

    # 4. Extract Chandrabalam & Tarabalam from dpChandrabalamaCardWrapper
    chandra_card = re.search(r'<div class="dpChandrabalamaCardWrapper">.*?(?=<div class="dpCardWrapper"|<div class="dpTableCardWrapper"|$)', html_content, re.DOTALL | re.IGNORECASE)
    if chandra_card:
        c_block = chandra_card.group(0)
        groups = re.findall(r'<div class="dpStrengthGroup">(.*?)</div>\s*</div>', c_block, re.DOTALL | re.IGNORECASE)
        c_items = []
        t_items = []
        for g in groups:
            gtxt = clean_text(g)
            if "Chandrabalam" in gtxt:
                c_items.append(gtxt)
            elif "Tarabalam" in gtxt:
                t_items.append(gtxt)
        if c_items:
            elements["chandrabalam"] = " | ".join(c_items)
        if t_items:
            elements["tarabalam"] = " | ".join(t_items)

    # 5. Extract Lunar Month (Purnimanta / Amanta) & Brihaspati Samvatsara
    lunar_card = re.search(r'<div class="dpLunarDateCardWrapper">.*?(?=<div class="dpCardWrapper"|<div class="dpTableCardWrapper"|$)', html_content, re.DOTALL | re.IGNORECASE)
    if lunar_card:
        l_block = lunar_card.group(0)
        rows = re.findall(r'<div class="dpTableCell dpTableKey">(.*?)</div>\s*<div class="dpTableCell dpTableValue">(.*?)</div>', l_block, re.DOTALL | re.IGNORECASE)
        for k_raw, v_raw in rows:
            v_clean = clean_text(v_raw)
            if "purnimanta" in v_clean.lower():
                elements["chandramasa_purnimanta"] = v_clean
            elif "amanta" in v_clean.lower():
                elements["chandramasa_amanta"] = v_clean
        
        # Brihaspati Samvatsara row has an empty key cell right under Shaka Samvat
        brih_match = re.search(r'Shaka Samvat.*?<div class="dpTableCell dpTableKey"></div>\s*<div class="dpTableCell dpTableValue">(.*?)</div>', l_block, re.DOTALL | re.IGNORECASE)
        if brih_match:
            elements["brihaspati_samvatsara"] = clean_text(brih_match.group(1))

    return elements


def _load_disk_cache():
    global _LOCAL_DISK_CACHE
    try:
        if os.path.exists(_DISK_CACHE_PATH):
            import json
            with open(_DISK_CACHE_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                _LOCAL_DISK_CACHE.update(data)
    except Exception as e:
        logger.warning("Failed to load local disk cache: %s", e)

def _save_disk_cache():
    try:
        import json
        with open(_DISK_CACHE_PATH, 'w', encoding='utf-8') as f:
            json.dump(_LOCAL_DISK_CACHE, f)
    except Exception as e:
        logger.warning("Failed to save local disk cache: %s", e)

_load_disk_cache()


from datetime import timedelta
from sqlalchemy import select, delete

async def async_get_scraped_cache_db(db_session, cache_key: str, max_age_days: int = 60) -> Optional[Dict[str, Any]]:
    """
    Retrieve non-expired web scraping record from PostgreSQL database cache (60-day grace period).
    Returns None if missing or expired past 60 days.
    """
    if db_session is None:
        return None
    try:
        from db.models import ScrapedPanchangRecord
        now_utc = datetime.now(timezone.utc)
        stmt = select(ScrapedPanchangRecord).where(
            ScrapedPanchangRecord.cache_key == cache_key,
            ScrapedPanchangRecord.expires_at >= now_utc
        )
        result = await db_session.execute(stmt)
        record = result.scalars().first()
        if record:
            return {
                "status": record.status,
                "source_id": record.source_id,
                "target_url": record.target_url,
                "date": record.date.isoformat() if hasattr(record.date, "isoformat") else str(record.date),
                "location": {
                    "name": record.location_name,
                    "lat": record.latitude,
                    "lon": record.longitude
                },
                "scraped_at": record.scraped_at.isoformat() if record.scraped_at else None,
                "expires_at": record.expires_at.isoformat() if record.expires_at else None,
                "elements": record.elements,
                "html_length_bytes": record.html_length_bytes
            }
    except Exception as exc:
        logger.warning("Failed to read web scrape cache from DB: %s", str(exc))
    return None


async def async_save_scraped_cache_db(db_session, result_dict: Dict[str, Any], grace_period_days: int = 60):
    """
    Save or update web scraping record in PostgreSQL database with a 60-day grace period expiration.
    """
    if db_session is None or not result_dict:
        return
    try:
        from db.models import ScrapedPanchangRecord
        cache_key = f"{result_dict.get('source_id')}:{result_dict.get('date')}:{result_dict.get('target_url')}"
        now_utc = datetime.now(timezone.utc)
        expires_utc = now_utc + timedelta(days=grace_period_days)
        
        target_date = None
        if result_dict.get("date"):
            try:
                target_date = datetime.strptime(result_dict["date"], "%Y-%m-%d").date()
            except Exception:
                pass
                
        loc = result_dict.get("location") or {}

        stmt = select(ScrapedPanchangRecord).where(ScrapedPanchangRecord.cache_key == cache_key)
        res = await db_session.execute(stmt)
        record = res.scalars().first()
        
        if record:
            record.status = result_dict.get("status", "success")
            record.elements = result_dict.get("elements")
            record.scraped_at = now_utc
            record.expires_at = expires_utc
            record.html_length_bytes = result_dict.get("html_length_bytes")
        else:
            record = ScrapedPanchangRecord(
                cache_key=cache_key,
                source_id=result_dict.get("source_id", "drik_panchang"),
                date=target_date,
                target_url=result_dict.get("target_url"),
                location_name=loc.get("name"),
                latitude=loc.get("lat"),
                longitude=loc.get("lon"),
                scraped_at=now_utc,
                expires_at=expires_utc,
                status=result_dict.get("status", "success"),
                elements=result_dict.get("elements"),
                raw_html=result_dict.get("raw_html"),
                html_length_bytes=result_dict.get("html_length_bytes")
            )
            db_session.add(record)
        await db_session.commit()
    except Exception as exc:
        logger.warning("Failed to save web scrape cache to DB: %s", str(exc))


async def async_prune_expired_scraped_cache_db(db_session) -> int:
    """
    Prune all expired web scrape cache entries older than grace period (expires_at < utcnow).
    """
    if db_session is None:
        return 0
    try:
        from db.models import ScrapedPanchangRecord
        now_utc = datetime.now(timezone.utc)
        stmt = delete(ScrapedPanchangRecord).where(ScrapedPanchangRecord.expires_at < now_utc)
        res = await db_session.execute(stmt)
        await db_session.commit()
        return res.rowcount or 0
    except Exception as exc:
        logger.warning("Failed to prune expired scrape cache from DB: %s", str(exc))
        return 0



USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2.1 Safari/605.1.15",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36"
]


def _get_empty_elements() -> Dict[str, Any]:
    return {
        "sunrise": None, "sunset": None, "moonrise": None, "moonset": None,
        "tithi": None, "nakshatra": None, "yoga": None, "karana": None, "weekday": None, "paksha": None,
        "vikram_samvat": None, "shaka_samvat": None, "gujarati_samvat": None, "samvatsara": None, "brihaspati_samvatsara": None,
        "chandramasa_purnimanta": None, "chandramasa_amanta": None, "pravishte_gate": None, "mantri_mandala": {},
        "moonsign": None, "sunsign": None, "surya_nakshatra": None, "nakshatra_pada": None, "surya_pada": None,
        "drik_ritu": None, "vedic_ritu": None, "dinamana": None, "ratrimana": None, "drik_ayana": None, "vedic_ayana": None,
        "brahma_muhurta": None, "pratah_sandhya": None, "abhijit": None, "vijaya_muhurta": None, "godhuli_muhurta": None,
        "sayahna_sandhya": None, "amrit_kalam": None, "nishita_muhurta": None, "ravi_yoga": None,
        "rahu_kalam": None, "yamaganda": None, "gulikai_kalam": None, "vidaal_yoga": None, "varjyam": None,
        "dur_muhurtam": None, "baana": None, "bhadra": None, "anandadi_yoga": None, "tamil_yoga": None,
        "udaya_lagna_muhurta": None, "panchaka_rahita_muhurta": None, "chandrabalam": None, "tarabalam": None,
        "disha_shool": None, "chandra_vasa": None, "agnivasa": None, "rahu_vasa": None, "kumbha_chakra": None,
        "bhadravasa": None, "shivavasa": None, "lahiri_ayanamsha": None, "julian_day": None, "festivals_and_events": []
    }



def scrape_panchang_data(
    source_id: str,
    date_str: str,
    target_url: Optional[str] = None,
    lat: float = 17.0,
    lon: float = 81.78,
    location_name: str = "Rajahmundry",
    offline_only: bool = False
) -> Dict[str, Any]:
    """
    Scrape or retrieve cached Panchang data for a specific date and location.
    Supports offline_only=True to guarantee 0 external network requests.
    Returns structured data or status information.
    """
    global _IP_BLOCKED_UNTIL_MAP, _LAST_FETCH_TIME

    if source_id == "drik_panchang":
        try:
            dt_obj = datetime.strptime(date_str, "%Y-%m-%d")
            drik_date = dt_obj.strftime("%d/%m/%Y")
        except Exception:
            drik_date = date_str

        gid = resolve_drik_geoname_id(location_name, lat, lon)
        if gid:
            url_to_fetch = f"https://www.drikpanchang.com/panchang/day-panchang.html?geoname-id={gid}&date={drik_date}"
        elif not url_to_fetch:
            url_to_fetch = f"https://www.drikpanchang.com/panchang/day-panchang.html?date={drik_date}"
    elif not url_to_fetch:
        if source_id == "astrosage":
            url_to_fetch = f"https://www.astrosage.com/panchang/{date_str}.asp"
        else:
            url_to_fetch = target_url

    if not url_to_fetch:
        return {
            "status": "error",
            "message": "No valid target URL provided for web scraping.",
            "source_id": source_id,
            "date": date_str,
            "scraped_at": datetime.now(timezone.utc).isoformat(),
            "elements": _get_empty_elements()
        }

    # Avoids returning Rajahmundry data for a Visakhapatnam request, etc.
    FALLBACK_RADIUS_DEG = 1.0
    cache_key = f"{source_id}:{date_str}:{url_to_fetch}"
    prefix = f"{source_id}:{date_str}:"
    for k, v in _LOCAL_DISK_CACHE.items():
        if k.startswith(prefix):
            cached_loc = v.get("location", {})
            cached_lat = cached_loc.get("lat")
            cached_lon = cached_loc.get("lon")
            if cached_lat is not None and cached_lon is not None:
                dist = ((lat - cached_lat) ** 2 + (lon - cached_lon) ** 2) ** 0.5
                if dist <= FALLBACK_RADIUS_DEG:
                    return v

    # If offline_only mode is requested or circuit breaker active, do not issue HTTP call.
    # AGENTS.md §11 Rule #1: Never fabricate an astronomical value.
    # Return null elements — caller must handle the no-data case explicitly.
    now = time.time()
    if offline_only:
        return {
            "status": "no_cache",
            "message": (
                f"No cached data available for {date_str} at {location_name}. "
                "This date is outside the 2027-03-22 → 2028-04-14 pilot window where pre-seeded "
                "reference data exists. No fabricated values are returned."
            ),
            "source_id": source_id,
            "target_url": url_to_fetch,
            "date": date_str,
            "location": {"name": location_name, "lat": lat, "lon": lon},
            "scraped_at": datetime.now(timezone.utc).isoformat(),
            "elements": _get_empty_elements()
        }
    source_blocked_until = _IP_BLOCKED_UNTIL_MAP.get(source_id, 0.0)
    if now < source_blocked_until:
        remaining = int(source_blocked_until - now)
        return {
            "status": "ip_blocked",
            "remaining_seconds": remaining,
            "blocked_until_epoch": source_blocked_until,
            "message": (
                f"IP Safety Circuit Breaker ACTIVE for {source_id} — External site returned HTTP 403 earlier. "
                "No fabricated values are returned. "
                "Use the Reset Circuit Breaker button or wait for the timer to expire."
            ),
            "source_id": source_id,
        }
    # Mandatory Unconditional Request Pacing: Enforced for ALL live HTTP requests from Request #1
    MANDATORY_MIN_PACING_SEC = 0.85
    elapsed_since_last = now - _LAST_FETCH_TIME
    if elapsed_since_last < MANDATORY_MIN_PACING_SEC:
        time.sleep(MANDATORY_MIN_PACING_SEC - elapsed_since_last)
    _LAST_FETCH_TIME = time.time()

    import random
    headers = {
        "User-Agent": random.choice(USER_AGENTS),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://www.google.com/"
    }

    try:
        req = urllib.request.Request(url_to_fetch, headers=headers)
        with urllib.request.urlopen(req, timeout=8) as resp:
            final_url = resp.geturl()
            raw_html = resp.read().decode('utf-8', errors='ignore')

        if "recaptcha" in final_url.lower() or "recaptcha" in raw_html.lower() or "qos/drik" in final_url.lower():
            _IP_BLOCKED_UNTIL_MAP[source_id] = time.time() + 3600  # 1 hour IP safety cooldown for this source
            logger.warning("reCAPTCHA challenge detected on %s (%s). Circuit breaker engaged.", final_url, source_id)
        with urllib.request.urlopen(req, timeout=8) as resp:
            final_url = resp.geturl()
            raw_html = resp.read().decode('utf-8', errors='ignore')

        if "recaptcha" in final_url.lower() or "recaptcha" in raw_html.lower() or "qos/drik" in final_url.lower():
            logger.critical(f"External site {source_id} returned HTTP 403 (IP Limit). Circuit breaker activated to protect IP.")
            _IP_BLOCKED_UNTIL_MAP[source_id] = time.time() + 300  # 5 minute IP safety cooldown for this source
            logger.warning("reCAPTCHA challenge detected on %s (%s). Circuit breaker engaged.", final_url, source_id)
            return {
                "status": "recaptcha_challenge",
                "message": f"External site {source_id} triggered reCAPTCHA challenge. Live web calls paused; using local ephemeris reference data.",
                "source_id": source_id,
                "target_url": final_url,
                "date": date_str,
                "location": {"name": location_name, "lat": lat, "lon": lon},
                "scraped_at": datetime.now(timezone.utc).isoformat(),
                "elements": _get_empty_elements()
            }
            
        parsed_elements = parse_panchang_html(raw_html, source_id)
        
        result = {
            "status": "success",
            "source_id": source_id,
            "target_url": url_to_fetch,
            "date": date_str,
            "location": {
                "name": location_name,
                "lat": lat,
                "lon": lon
            },
            "scraped_at": datetime.now(timezone.utc).isoformat(),
            "elements": parsed_elements,
            "html_length_bytes": len(raw_html)
        }
        _LOCAL_DISK_CACHE[cache_key] = result
        _save_disk_cache()
        return result
    except urllib.error.HTTPError as http_err:
        if http_err.code in (403, 429, 503):
            # Trigger 5-minute IP safety cooldown for this specific source
            cooldown_epoch = time.time() + 300
            _IP_BLOCKED_UNTIL_MAP[source_id] = cooldown_epoch
            logger.error("CRITICAL: External site %s returned HTTP %s (IP Limit). Circuit breaker activated to protect IP.", source_id, http_err.code)
            return {
                "status": "ip_blocked",
                "remaining_seconds": 300,
                "blocked_until_epoch": cooldown_epoch,
                "message": f"External site returned HTTP {http_err.code} (IP Limit). IP safety circuit breaker activated.",
                "source_id": source_id,
                "target_url": url_to_fetch,
                "date": date_str,
                "location": {"name": location_name, "lat": lat, "lon": lon},
                "scraped_at": datetime.now(timezone.utc).isoformat(),
                "elements": _get_empty_elements()
            }
        logger.warning("Scraping request HTTP error for %s: %s", url_to_fetch, str(http_err))
        return {
            "status": "unavailable",
            "message": f"External web request returned HTTP {http_err.code}.",
            "source_id": source_id,
            "target_url": url_to_fetch,
            "date": date_str,
            "location": {"name": location_name, "lat": lat, "lon": lon},
            "scraped_at": datetime.now(timezone.utc).isoformat(),
            "elements": {
                "sunrise": None, "sunset": None, "tithi": None,
                "nakshatra": None, "yoga": None, "karana": None, "rahu_kalam": None
            }
        }
    except Exception as err:
        logger.warning("Scraping request failed for %s: %s", url_to_fetch, str(err))
        return {
            "status": "unavailable",
            "message": f"External web request failed or timed out ({str(err)}).",
            "source_id": source_id,
            "target_url": url_to_fetch,
            "date": date_str,
            "location": {
                "name": location_name,
                "lat": lat,
                "lon": lon
            },
            "scraped_at": datetime.now(timezone.utc).isoformat(),
            "elements": _get_empty_elements()
        }


def compare_panchang_data(
    scraped_result: Dict[str, Any],
    calculated_panchang: Dict[str, Any],
    sunrise_mode: str = "edge",
    selected_fields: Optional[List[str]] = None
) -> Dict[str, Any]:
    """
    Compare scraped external panchang values with calculated Dṛk-Siddhānta values.
    Supports sunrise_mode ('edge' vs 'middle') and field filtering.
    Highlight matching and missing/discrepant elements.
    """
    scraped_elements = scraped_result.get("elements") or {}
    
    # Extract calculated values safely
    calc_sunrise = calculated_panchang.get("sunrise")
    calc_sunset = calculated_panchang.get("sunset")
    
    def extract_name(item: Any, name_keys=("tithi_name", "nakshatra_name", "yoga_name", "name")) -> Optional[str]:
        if not item:
            return None
        if isinstance(item, list) and len(item) > 0:
            return extract_name(item[0], name_keys)
        if isinstance(item, dict):
            for k in name_keys:
                if k in item and item[k]:
                    return str(item[k])
        if isinstance(item, str):
            return item
        return None

    calc_tithi = extract_name(calculated_panchang.get("tithis") or calculated_panchang.get("tithi"))
    calc_nakshatra = extract_name(calculated_panchang.get("nakshatras") or calculated_panchang.get("nakshatra"))
    calc_yoga = extract_name(calculated_panchang.get("yogas") or calculated_panchang.get("yoga"))
    calc_karana = extract_name(calculated_panchang.get("karanas") or calculated_panchang.get("karana"))
    calc_rahu = extract_name(calculated_panchang.get("rahu_kalam") or calculated_panchang.get("rahu_kaal"))

    all_comparison_fields = [
        # 🌅 Astronomical Timings
        {"key": "sunrise", "label": "Sunrise", "scraped": scraped_elements.get("sunrise"), "calculated": calc_sunrise},
        {"key": "sunset", "label": "Sunset", "scraped": scraped_elements.get("sunset"), "calculated": calc_sunset},
        {"key": "moonrise", "label": "Moonrise", "scraped": scraped_elements.get("moonrise"), "calculated": calculated_panchang.get("moonrise")},
        {"key": "moonset", "label": "Moonset", "scraped": scraped_elements.get("moonset"), "calculated": calculated_panchang.get("moonset")},

        # 📖 Panchang Core
        {"key": "tithi", "label": "Tithi", "scraped": scraped_elements.get("tithi"), "calculated": calc_tithi},
        {"key": "nakshatra", "label": "Nakshatra", "scraped": scraped_elements.get("nakshatra"), "calculated": calc_nakshatra},
        {"key": "yoga", "label": "Yoga", "scraped": scraped_elements.get("yoga"), "calculated": calc_yoga},
        {"key": "karana", "label": "Karana", "scraped": scraped_elements.get("karana"), "calculated": calc_karana},
        {"key": "weekday", "label": "Weekday", "scraped": scraped_elements.get("weekday"), "calculated": calculated_panchang.get("day_of_week") or calculated_panchang.get("weekday")},
        {"key": "paksha", "label": "Paksha", "scraped": scraped_elements.get("paksha"), "calculated": calculated_panchang.get("paksha")},

        # 📆 Calendars & Samvatsara
        {"key": "vikram_samvat", "label": "Vikram Samvat", "scraped": scraped_elements.get("vikram_samvat"), "calculated": calculated_panchang.get("vikram_samvat") or calculated_panchang.get("samvat")},
        {"key": "shaka_samvat", "label": "Shaka Samvat", "scraped": scraped_elements.get("shaka_samvat"), "calculated": calculated_panchang.get("shaka_samvat")},
        {"key": "gujarati_samvat", "label": "Gujarati Samvat", "scraped": scraped_elements.get("gujarati_samvat"), "calculated": calculated_panchang.get("gujarati_samvat")},
        {"key": "chandramasa_purnimanta", "label": "Chandramasa Purnimanta", "scraped": scraped_elements.get("chandramasa_purnimanta"), "calculated": calculated_panchang.get("chandramasa_purnimanta")},
        {"key": "chandramasa_amanta", "label": "Chandramasa Amanta", "scraped": scraped_elements.get("chandramasa_amanta"), "calculated": calculated_panchang.get("chandramasa_amanta")},
        {"key": "pravishte_gate", "label": "Pravishte / Gate", "scraped": scraped_elements.get("pravishte_gate"), "calculated": calculated_panchang.get("pravishte_gate")},
        {"key": "samvatsara", "label": "Samvatsara", "scraped": scraped_elements.get("samvatsara"), "calculated": calculated_panchang.get("samvatsara")},
        {"key": "brihaspati_samvatsara", "label": "Brihaspati Samvatsara", "scraped": scraped_elements.get("brihaspati_samvatsara"), "calculated": calculated_panchang.get("brihaspati_samvatsara")},

        # 👑 Mantri Mandala
        {"key": "mantri_mandala", "label": "Mantri Mandala", "scraped": scraped_elements.get("mantri_mandala"), "calculated": calculated_panchang.get("mantri_mandala")},

        # 🌙 Rashi & Nakshatra Details
        {"key": "moonsign", "label": "Moonsign (Rashi)", "scraped": scraped_elements.get("moonsign"), "calculated": extract_name(calculated_panchang.get("moon_rasi") or calculated_panchang.get("rasi"))},
        {"key": "sunsign", "label": "Sunsign", "scraped": scraped_elements.get("sunsign"), "calculated": extract_name(calculated_panchang.get("sun_rasi"))},
        {"key": "surya_nakshatra", "label": "Surya Nakshatra", "scraped": scraped_elements.get("surya_nakshatra"), "calculated": extract_name(calculated_panchang.get("surya_nakshatra"))},
        {"key": "nakshatra_pada", "label": "Nakshatra Pada", "scraped": scraped_elements.get("nakshatra_pada"), "calculated": calculated_panchang.get("nakshatra_pada")},
        {"key": "surya_pada", "label": "Surya Pada", "scraped": scraped_elements.get("surya_pada"), "calculated": calculated_panchang.get("surya_pada")},

        # 🍂 Ritu & Ayana
        {"key": "drik_ritu", "label": "Drik Ritu", "scraped": scraped_elements.get("drik_ritu"), "calculated": calculated_panchang.get("drik_ritu") or calculated_panchang.get("ritu")},
        {"key": "vedic_ritu", "label": "Vedic Ritu", "scraped": scraped_elements.get("vedic_ritu"), "calculated": calculated_panchang.get("vedic_ritu")},
        {"key": "dinamana", "label": "Dinamana", "scraped": scraped_elements.get("dinamana"), "calculated": calculated_panchang.get("dina_pramanam") or calculated_panchang.get("dinamana")},
        {"key": "ratrimana", "label": "Ratrimana", "scraped": scraped_elements.get("ratrimana"), "calculated": calculated_panchang.get("ratri_pramanam") or calculated_panchang.get("ratrimana")},
        {"key": "drik_ayana", "label": "Drik Ayana", "scraped": scraped_elements.get("drik_ayana"), "calculated": calculated_panchang.get("drik_ayana")},
        {"key": "vedic_ayana", "label": "Vedic Ayana", "scraped": scraped_elements.get("vedic_ayana"), "calculated": calculated_panchang.get("vedic_ayana")},

        # ✨ Auspicious Timings
        {"key": "brahma_muhurta", "label": "Brahma Muhurta", "scraped": scraped_elements.get("brahma_muhurta"), "calculated": calculated_panchang.get("brahma_muhurta")},
        {"key": "pratah_sandhya", "label": "Pratah Sandhya", "scraped": scraped_elements.get("pratah_sandhya"), "calculated": calculated_panchang.get("pratah_sandhya")},
        {"key": "abhijit", "label": "Abhijit Muhurta", "scraped": scraped_elements.get("abhijit"), "calculated": extract_name(calculated_panchang.get("abhijit") or calculated_panchang.get("abhijit_muhurta"))},
        {"key": "vijaya_muhurta", "label": "Vijaya Muhurta", "scraped": scraped_elements.get("vijaya_muhurta"), "calculated": calculated_panchang.get("vijaya_muhurta")},
        {"key": "godhuli_muhurta", "label": "Godhuli Muhurta", "scraped": scraped_elements.get("godhuli_muhurta"), "calculated": calculated_panchang.get("godhuli_muhurta")},
        {"key": "sayahna_sandhya", "label": "Sayahna Sandhya", "scraped": scraped_elements.get("sayahna_sandhya"), "calculated": calculated_panchang.get("sayahna_sandhya")},
        {"key": "amrit_kalam", "label": "Amrit Kalam", "scraped": scraped_elements.get("amrit_kalam"), "calculated": calculated_panchang.get("amrit_kalam")},
        {"key": "nishita_muhurta", "label": "Nishita Muhurta", "scraped": scraped_elements.get("nishita_muhurta"), "calculated": calculated_panchang.get("nishita_muhurta")},
        {"key": "ravi_yoga", "label": "Ravi Yoga", "scraped": scraped_elements.get("ravi_yoga"), "calculated": calculated_panchang.get("ravi_yoga")},

        # ⚠️ Inauspicious Timings
        {"key": "rahu_kalam", "label": "Rahu Kalam", "scraped": scraped_elements.get("rahu_kalam"), "calculated": calc_rahu},
        {"key": "yamaganda", "label": "Yamaganda", "scraped": scraped_elements.get("yamaganda"), "calculated": extract_name(calculated_panchang.get("yamaganda"))},
        {"key": "gulikai_kalam", "label": "Gulikai Kalam", "scraped": scraped_elements.get("gulikai_kalam"), "calculated": extract_name(calculated_panchang.get("gulikai"))},
        {"key": "varjyam", "label": "Varjyam", "scraped": scraped_elements.get("varjyam"), "calculated": extract_name(calculated_panchang.get("varjyam"))},
        {"key": "dur_muhurtam", "label": "Dur Muhurtam", "scraped": scraped_elements.get("dur_muhurtam"), "calculated": extract_name(calculated_panchang.get("dur_muhurtham") or calculated_panchang.get("dur_muhurta"))},
        {"key": "vidaal_yoga", "label": "Vidaal Yoga", "scraped": scraped_elements.get("vidaal_yoga"), "calculated": calculated_panchang.get("vidaal_yoga")},
        {"key": "baana", "label": "Baana", "scraped": scraped_elements.get("baana"), "calculated": calculated_panchang.get("baana")},
        {"key": "bhadra", "label": "Bhadra", "scraped": scraped_elements.get("bhadra"), "calculated": calculated_panchang.get("bhadra")},

        # ♌ Udaya Lagna & Muhurtas
        {"key": "udaya_lagna_muhurta", "label": "Udaya Lagna", "scraped": scraped_elements.get("udaya_lagna_muhurta"), "calculated": calculated_panchang.get("udaya_lagna_muhurta") or calculated_panchang.get("lagna_periods")},
        {"key": "panchaka_rahita_muhurta", "label": "Panchaka Rahita Muhurta", "scraped": scraped_elements.get("panchaka_rahita_muhurta"), "calculated": calculated_panchang.get("panchaka_rahita_muhurta")},
        {"key": "chandrabalam", "label": "Chandrabalam", "scraped": scraped_elements.get("chandrabalam"), "calculated": calculated_panchang.get("chandrabalam")},
        {"key": "tarabalam", "label": "Tarabalam", "scraped": scraped_elements.get("tarabalam"), "calculated": calculated_panchang.get("tarabalam")},

        # 🧭 Nivas & Shool
        {"key": "disha_shool", "label": "Disha Shool", "scraped": scraped_elements.get("disha_shool"), "calculated": calculated_panchang.get("disha_shool")},
        {"key": "chandra_vasa", "label": "Chandra Vasa", "scraped": scraped_elements.get("chandra_vasa"), "calculated": calculated_panchang.get("chandra_vasa")},
        {"key": "agnivasa", "label": "Agnivasa", "scraped": scraped_elements.get("agnivasa"), "calculated": calculated_panchang.get("agnivasa")},
        {"key": "rahu_vasa", "label": "Rahu Vasa", "scraped": scraped_elements.get("rahu_vasa"), "calculated": calculated_panchang.get("rahu_vasa")},
        {"key": "kumbha_chakra", "label": "Kumbha Chakra", "scraped": scraped_elements.get("kumbha_chakra"), "calculated": calculated_panchang.get("kumbha_chakra")},
        {"key": "bhadravasa", "label": "Bhadravasa", "scraped": scraped_elements.get("bhadravasa"), "calculated": calculated_panchang.get("bhadravasa")},
        {"key": "shivavasa", "label": "Shivavasa", "scraped": scraped_elements.get("shivavasa"), "calculated": calculated_panchang.get("shivavasa")},

        # 🌐 Epochs & Technical
        {"key": "lahiri_ayanamsha", "label": "Lahiri Ayanamsha", "scraped": scraped_elements.get("lahiri_ayanamsha"), "calculated": str(calculated_panchang.get("ayanamsha")) if calculated_panchang.get("ayanamsha") else None},
        {"key": "julian_date", "label": "Julian Date", "scraped": scraped_elements.get("julian_date"), "calculated": calculated_panchang.get("julian_date")},
        {"key": "julian_day", "label": "Julian Day", "scraped": scraped_elements.get("julian_day"), "calculated": str(calculated_panchang.get("julian_date")) if calculated_panchang.get("julian_date") else None},
        {"key": "national_civil_date", "label": "National Civil Date", "scraped": scraped_elements.get("national_civil_date"), "calculated": calculated_panchang.get("national_civil_date")},
        {"key": "modified_julian_day", "label": "Modified Julian Day", "scraped": scraped_elements.get("modified_julian_day"), "calculated": calculated_panchang.get("modified_julian_day")},
        {"key": "national_nirayana_date", "label": "National Nirayana Date", "scraped": scraped_elements.get("national_nirayana_date"), "calculated": calculated_panchang.get("national_nirayana_date")},
        {"key": "festivals_and_events", "label": "Festivals & Events", "scraped": scraped_elements.get("festivals_and_events"), "calculated": calculated_panchang.get("festivals_and_events") or calculated_panchang.get("festivals")},
    ]

    if selected_fields and len(selected_fields) > 0:
        comparison_fields = [f for f in all_comparison_fields if f["key"] in selected_fields]
    else:
        comparison_fields = all_comparison_fields

    field_comparisons = []
    discrepancy_count = 0

    def normalize_time(val_str: Optional[str]) -> str:
        if not val_str:
            return ""
        # Extract HH:MM
        match = re.search(r'(\d{1,2}):(\d{2})', str(val_str))
        if match:
            h = int(match.group(1))
            m = match.group(2)
            # Handle PM shift if 12h
            if "pm" in str(val_str).lower() and h < 12:
                h += 12
            elif "am" in str(val_str).lower() and h == 12:
                h = 0
            return f"{h:02d}:{m}"
        return str(val_str).strip().lower()

    for item in comparison_fields:
        scraped_val = item["scraped"]
        calc_val = item["calculated"]
        key = item["key"]
        
        status = "match"
        if scraped_val is None:
            status = "scraped_missing"
            discrepancy_count += 1
        elif calc_val is None:
            status = "calc_missing"
            discrepancy_count += 1
        elif key in ("sunrise", "sunset"):
            norm_scraped = normalize_time(scraped_val)
            norm_calc = normalize_time(calc_val)
            if norm_scraped != norm_calc and norm_scraped not in norm_calc and norm_calc not in norm_scraped:
                status = "discrepancy"
                discrepancy_count += 1
        else:
            s_clean = str(scraped_val).strip().lower()
            c_clean = str(calc_val).replace("(K)", "").replace("(S)", "").replace("(k)", "").replace("(s)", "").strip().lower()
            if s_clean not in c_clean and c_clean not in s_clean:
                status = "discrepancy"
                discrepancy_count += 1
            
        field_comparisons.append({
            "key": item["key"],
            "label": item["label"],
            "scraped_value": scraped_val,
            "calculated_value": calc_val,
            "status": status
        })

    return {
        "date": scraped_result.get("date"),
        "source_id": scraped_result.get("source_id"),
        "target_url": scraped_result.get("target_url"),
        "sunrise_mode": sunrise_mode,
        "discrepancy_count": discrepancy_count,
        "comparisons": field_comparisons
    }

