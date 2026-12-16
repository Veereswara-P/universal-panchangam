"""
Tarabalam and Chandrabalam Calculation Engine
=============================================
Calculates traditional Vedic/Telugu astrological strength of the day
based on the user's Birth Nakshatra (Janma Nakshatra) and Birth Rashi (Janma Rashi).

Canonical Rules & Authorities:
- Muhurtha Martanda / Muhurtha Chintamani / Kalaprakashika / Muhurtha Darpana
- 9-Tara cyclic classification across 27 Nakshatras (3 Paryayas)
- 12-Rashi relative position counting from Janma Rashi to Moon's Transit Rashi
"""

from __future__ import annotations
from typing import Any

# ── 1. Reference Data: Nakshatras (27) and Rashis (12) ─────────────────────────

NAKSHATRA_DATA: list[dict[str, Any]] = [
    {"no": 1,  "name_en": "Ashwini",          "name_te": "అశ్విని"},
    {"no": 2,  "name_en": "Bharani",          "name_te": "భరణి"},
    {"no": 3,  "name_en": "Krittika",         "name_te": "కృత్తిక"},
    {"no": 4,  "name_en": "Rohini",           "name_te": "రోహిణి"},
    {"no": 5,  "name_en": "Mrigashira",       "name_te": "మృగశిర"},
    {"no": 6,  "name_en": "Ardra",            "name_te": "ఆర్ద్ర"},
    {"no": 7,  "name_en": "Punarvasu",        "name_te": "పునర్వసు"},
    {"no": 8,  "name_en": "Pushya",           "name_te": "పుష్యమి"},
    {"no": 9,  "name_en": "Ashlesha",         "name_te": "ఆశ్లేష"},
    {"no": 10, "name_en": "Magha",            "name_te": "మఖ"},
    {"no": 11, "name_en": "Purva Phalguni",   "name_te": "పూర్వఫల్గుణి (పుబ్బ)"},
    {"no": 12, "name_en": "Uttara Phalguni",  "name_te": "ఉత్తరఫల్గుణి (ఉత్తర)"},
    {"no": 13, "name_en": "Hasta",            "name_te": "హస్త"},
    {"no": 14, "name_en": "Chitra",           "name_te": "చిత్త"},
    {"no": 15, "name_en": "Swati",            "name_te": "స్వాతి"},
    {"no": 16, "name_en": "Vishakha",         "name_te": "విశాఖ"},
    {"no": 17, "name_en": "Anuradha",         "name_te": "అనూరాధ"},
    {"no": 18, "name_en": "Jyeshtha",         "name_te": "జ్యేష్ఠ"},
    {"no": 19, "name_en": "Moola",            "name_te": "మూల"},
    {"no": 20, "name_en": "Purva Ashadha",    "name_te": "పూర్వాషాఢ"},
    {"no": 21, "name_en": "Uttara Ashadha",   "name_te": "ఉత్తరాషాఢ"},
    {"no": 22, "name_en": "Shravana",         "name_te": "శ్రవణం"},
    {"no": 23, "name_en": "Dhanishta",        "name_te": "ధనిష్ఠ"},
    {"no": 24, "name_en": "Shatabhisha",      "name_te": "శతభిషం"},
    {"no": 25, "name_en": "Purva Bhadrapada", "name_te": "పూర్వాభాద్ర"},
    {"no": 26, "name_en": "Uttara Bhadrapada","name_te": "ఉత్తరాభాద్ర"},
    {"no": 27, "name_en": "Revati",           "name_te": "రేవతి"}
]

RASHI_DATA: list[dict[str, Any]] = [
    {"no": 1,  "name_en": "Mesha",       "name_te": "మేషం"},
    {"no": 2,  "name_en": "Vrishabha",   "name_te": "వృషభం"},
    {"no": 3,  "name_en": "Mithuna",     "name_te": "మిథునం"},
    {"no": 4,  "name_en": "Karka",       "name_te": "కర్కాటకం"},
    {"no": 5,  "name_en": "Simha",       "name_te": "సింహం"},
    {"no": 6,  "name_en": "Kanya",       "name_te": "కన్య"},
    {"no": 7,  "name_en": "Tula",        "name_te": "తుల"},
    {"no": 8,  "name_en": "Vrishchika",  "name_te": "వృశ్చికం"},
    {"no": 9,  "name_en": "Dhanu",       "name_te": "ధనుస్సు"},
    {"no": 10, "name_en": "Makara",      "name_te": "మకరం"},
    {"no": 11, "name_en": "Kumbha",      "name_te": "కుంభం"},
    {"no": 12, "name_en": "Meena",       "name_te": "మీనం"}
]

# ── 2. The 9 Taras Classification ─────────────────────────────────────────────

TARA_DEFINITIONS: dict[int, dict[str, Any]] = {
    1: {
        "tara_no": 1,
        "name_en": "Janma",
        "name_te": "జన్మ తార",
        "favourable": False,  # Generally avoided for muhurthas (bodily afflictions)
        "quality_te": "అశుభం / మధ్యమం",
        "meaning_te": "శరీర క్లేశం, ఆరోగ్య సమస్యలు. సాధారణ శుభకార్యములకు వర్జ్యము.",
        "paryaya_notes": {
            1: "ప్రథమ పర్యాయం: దేహ బాధ, అశుభం.",
            2: "ద్వితీయ పర్యాయం (కర్మ తార): మధ్యమ ఫలం.",
            3: "తృతీయ పర్యాయం (వినాశ తార): అశుభం."
        }
    },
    2: {
        "tara_no": 2,
        "name_en": "Sampat",
        "name_te": "సంపత్ తార",
        "favourable": True,
        "quality_te": "శుభం",
        "meaning_te": "ధన ధాన్య లాభం, సర్వ సంపదలు, కార్యానుకూలత.",
        "paryaya_notes": {
            1: "అత్యుత్తమ సంపత్ ఫలం.",
            2: "ఉత్తమ శుభ ఫలం.",
            3: "శుభ ఫలం."
        }
    },
    3: {
        "tara_no": 3,
        "name_en": "Vipat",
        "name_te": "విపత్ తార",
        "favourable": False,
        "quality_te": "అశుభం",
        "meaning_te": "ఆపదలు, ఆటంకాలు, నష్టములు. ప్రయాణములకు నిషిద్ధం.",
        "paryaya_notes": {
            1: "తీవ్ర ఆపదలు.",
            2: "కార్య విఘ్నాలు.",
            3: "మధ్యమ నష్టం."
        }
    },
    4: {
        "tara_no": 4,
        "name_en": "Kshema",
        "name_te": "క్షేమ తార",
        "favourable": True,
        "quality_te": "శుభం",
        "meaning_te": "క్షేమం, ఆరోగ్యం, రక్షణ, సుఖసంతోషాలు.",
        "paryaya_notes": {
            1: "పూర్ణ క్షేమము.",
            2: "ఉత్తమ క్షేమము.",
            3: "శుభ ఫలము."
        }
    },
    5: {
        "tara_no": 5,
        "name_en": "Pratyak",
        "name_te": "ప్రత్యక్ తార",
        "favourable": False,
        "quality_te": "అశుభం",
        "meaning_te": "విరోధం, శత్రుత్వం, కార్య భంగం.",
        "paryaya_notes": {
            1: "శత్రు భయం, తీవ్ర విరోధం.",
            2: "ఆటంకాలు.",
            3: "కార్య నష్టం."
        }
    },
    6: {
        "tara_no": 6,
        "name_en": "Sadhana",
        "name_te": "సాధన తార",
        "favourable": True,
        "quality_te": "శుభం",
        "meaning_te": "కార్యసిద్ధి, ప్రయత్న విజయం, కార్య సాఫల్యం.",
        "paryaya_notes": {
            1: "సంపూర్ణ కార్యసిద్ధి.",
            2: "ఉత్తమ విజయం.",
            3: "కార్యానుకూలత."
        }
    },
    7: {
        "tara_no": 7,
        "name_en": "Naidhana (Vadha)",
        "name_te": "నైధన (వధ) తార",
        "favourable": False,
        "quality_te": "అత్యంత అశుభం",
        "meaning_te": "తీవ్ర హాని, మృత్యుతుల్య బాధలు, అత్యంత నిషిద్ధ తార.",
        "paryaya_notes": {
            1: "అత్యంత హానికరం (వధ తార).",
            2: "తీవ్ర నష్టం.",
            3: "సర్వథా వర్జ్యము."
        }
    },
    8: {
        "tara_no": 8,
        "name_en": "Mitra",
        "name_te": "మిత్ర తార",
        "favourable": True,
        "quality_te": "శుభం",
        "meaning_te": "స్నేహం, సుఖం, ఆనందం, బంధుమిత్ర సమాగమం.",
        "paryaya_notes": {
            1: "ఉత్తమ మిత్ర లాభం.",
            2: "సుఖ సంతోషాలు.",
            3: "శుభ ఫలం."
        }
    },
    9: {
        "tara_no": 9,
        "name_en": "Parama Mitra",
        "name_te": "పరమ మిత్ర తార",
        "favourable": True,
        "quality_te": "శుభం",
        "meaning_te": "పరమ ప్రీతి, పరమ లాభం, అత్యుత్తమ శుభ ఫలం.",
        "paryaya_notes": {
            1: "పరమోత్తమ శుభ ఫలం.",
            2: "ఉత్తమ ఫలం.",
            3: "శుభ ఫలం."
        }
    }
}

# ── 3. The 12 Chandrabalam Rashi Positions ─────────────────────────────────────

CHANDRABALAM_DEFINITIONS: dict[int, dict[str, Any]] = {
    1: {
        "position": 1,
        "name_en": "Janma Rashi",
        "name_te": "జన్మ రాశి (1వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "శుభం / మధ్యమం",
        "meaning_te": "శుక్లపక్షంలో లేదా పక్షబలమున్నప్పుడు ఉత్తమ ఫలం; స్వరాశి యందు చంద్రబలం కలదు."
    },
    2: {
        "position": 2,
        "name_en": "Dvitiya",
        "name_te": "ద్వితీయ రాశి (2వ స్థానం)",
        "favourable": False,
        "is_ashtama": False,
        "quality_te": "అననుకూలం",
        "meaning_te": "ధనవ్యయం, కుటుంబ కలహాలు (శుక్లపక్ష మినహాయింపు కలదు)."
    },
    3: {
        "position": 3,
        "name_en": "Triteeya",
        "name_te": "తృతీయ రాశి (3వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "విశేష శుభం",
        "meaning_te": "ధనలాభం, పరాక్రమం, సర్వకార్య జయం, అత్యంత అనుకూలం."
    },
    4: {
        "position": 4,
        "name_en": "Chaturtha",
        "name_te": "చతుర్థ రాశి (4వ స్థానం)",
        "favourable": False,
        "is_ashtama": False,
        "quality_te": "అననుకూలం",
        "meaning_te": "మనోవ్యథ, బంధు విరోధం, ప్రయాణంలో క్లేశం."
    },
    5: {
        "position": 5,
        "name_en": "Panchama",
        "name_te": "పంచమ రాశి (5వ స్థానం)",
        "favourable": False,
        "is_ashtama": False,
        "quality_te": "అననుకూలం",
        "meaning_te": "కార్యవిఘ్నం, చింత (శుక్లపక్ష మినహాయింపు కలదు)."
    },
    6: {
        "position": 6,
        "name_en": "Shashtha",
        "name_te": "షష్ఠ రాశి (6వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "విశేష శుభం",
        "meaning_te": "శత్రుక్షయం, రోగ నివారణ, ఋణ విముక్తి, సర్వకార్య విజయం."
    },
    7: {
        "position": 7,
        "name_en": "Saptama",
        "name_te": "సప్తమ రాశి (7వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "శుభం",
        "meaning_te": "సౌఖ్యం, భార్యా/భర్త అనుకూలత, ప్రయాణ లాభం, గౌరవం."
    },
    8: {
        "position": 8,
        "name_en": "Ashtama",
        "name_te": "అష్టమ రాశి (8వ స్థానం)",
        "favourable": False,
        "is_ashtama": True,
        "quality_te": "అత్యంత అశుభం (అష్టమ చంద్రుడు)",
        "meaning_te": "అష్టమ చంద్రుడు — ప్రాణాపాయం, తీవ్ర అనారోగ్యం, సర్వకర్మలయందూ నిషిద్ధం."
    },
    9: {
        "position": 9,
        "name_en": "Navama",
        "name_te": "నవమ రాశి (9వ స్థానం)",
        "favourable": False,
        "is_ashtama": False,
        "quality_te": "అననుకూలం",
        "meaning_te": "భాగ్యహాని, ఆటంకాలు (శుక్లపక్ష మినహాయింపు కలదు)."
    },
    10: {
        "position": 10,
        "name_en": "Dashama",
        "name_te": "దశమ రాశి (10వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "ఉత్తమ శుభం",
        "meaning_te": "కీర్తి, అధికార వృద్ధి, ఉద్యోగ లాభం, కార్యసిద్ధి."
    },
    11: {
        "position": 11,
        "name_en": "Ekadasha",
        "name_te": "ఏకాదశ రాశి (11వ స్థానం)",
        "favourable": True,
        "is_ashtama": False,
        "quality_te": "అత్యుత్తమ శుభం",
        "meaning_te": "సర్వాభీష్ట సిద్ధి, విశేష ధనలాభం, అత్యంత అనుకూలం."
    },
    12: {
        "position": 12,
        "name_en": "Dvadasha",
        "name_te": "ద్వాదశ రాశి (12వ స్థానం)",
        "favourable": False,
        "is_ashtama": False,
        "quality_te": "అననుకూలం",
        "meaning_te": "అధిక వ్యయం, శరీర శ్రమ, ప్రయాణంలో కష్టం."
    }
}


# ── 4. Core Mathematical Engine ────────────────────────────────────────────────

def calculate_tarabalam(
    birth_nakshatra_no: int,
    day_nakshatra_no: int,
    allow_janma_paryaya2: bool = False
) -> dict[str, Any]:
    """
    Calculates Tarabalam for a given Birth Nakshatra and Day's Nakshatra.

    Mathematical Logic:
      - 1-based inclusive counting from Janma Nakshatra (1) to Day Nakshatra.
      - count = ((day_nakshatra_no - birth_nakshatra_no) % 27) + 1  [range 1..27]
      - tara_no = ((count - 1) % 9) + 1                             [range 1..9]
      - paryaya = ((count - 1) // 9) + 1                            [range 1..3]

    Auspicious Taras:
      2 (Sampat), 4 (Kshema), 6 (Sadhana), 8 (Mitra), 9 (Parama Mitra) -> Favourable (True)
      3 (Vipat), 5 (Pratyak), 7 (Naidhana/Vadha) -> Inauspicious (False)
      1 (Janma) -> Inauspicious (False) by default, or Moderately Favourable if
                   allow_janma_paryaya2 is True and paryaya == 2.
    """
    if not (1 <= birth_nakshatra_no <= 27):
        raise ValueError(f"Invalid birth_nakshatra_no: {birth_nakshatra_no}. Must be between 1 and 27.")
    if not (1 <= day_nakshatra_no <= 27):
        raise ValueError(f"Invalid day_nakshatra_no: {day_nakshatra_no}. Must be between 1 and 27.")

    # 1-based inclusive counting on circular 27-Nakshatra wheel
    count = ((day_nakshatra_no - birth_nakshatra_no) % 27) + 1
    tara_no = ((count - 1) % 9) + 1
    paryaya = ((count - 1) // 9) + 1

    tara_def = TARA_DEFINITIONS[tara_no]
    b_nak = NAKSHATRA_DATA[birth_nakshatra_no - 1]
    d_nak = NAKSHATRA_DATA[day_nakshatra_no - 1]

    # Favourability evaluation
    if tara_no in {2, 4, 6, 8, 9}:
        is_favourable = True
    elif tara_no == 1:
        if allow_janma_paryaya2 and paryaya == 2:
            is_favourable = True  # Karma Nakshatra exception
        else:
            is_favourable = False
    else:
        is_favourable = False

    quality = "శుభం" if is_favourable else ("మధ్యమం" if (tara_no == 1 and paryaya == 2) else tara_def["quality_te"])

    return {
        "birth_nakshatra": {
            "no": birth_nakshatra_no,
            "name_en": b_nak["name_en"],
            "name_te": b_nak["name_te"]
        },
        "day_nakshatra": {
            "no": day_nakshatra_no,
            "name_en": d_nak["name_en"],
            "name_te": d_nak["name_te"]
        },
        "count_from_birth": count,
        "tara_no": tara_no,
        "tara_name_en": tara_def["name_en"],
        "tara_name_te": tara_def["name_te"],
        "paryaya": paryaya,
        "paryaya_name_te": f"{paryaya}వ పర్యాయం",
        "is_favourable": is_favourable,
        "quality_te": quality,
        "meaning_te": tara_def["meaning_te"],
        "paryaya_detail_te": tara_def["paryaya_notes"].get(paryaya, "")
    }


def calculate_chandrabalam(
    birth_rashi_no: int,
    moon_rashi_no: int,
    is_shukla_paksha: bool = True,
    shukla_paksha_exception: bool = False
) -> dict[str, Any]:
    """
    Calculates Chandrabalam for a given Birth Rashi and Moon's Transit Rashi.

    Mathematical Logic:
      - 1-based inclusive counting from Janma Rashi (1) to Moon's Rashi.
      - position = ((moon_rashi_no - birth_rashi_no) % 12) + 1  [range 1..12]

    Classical Positions:
      - Favourable: 1, 3, 6, 7, 10, 11
      - Unfavourable: 2, 4, 5, 8, 9, 12
      - Strict Inauspicious: 8 (Ashtama Chandra)

    Traditional Exception:
      If shukla_paksha_exception is True and is_shukla_paksha is True:
      Positions 2, 5, 9 become Favourable. (8 remains strictly inauspicious).
    """
    if not (1 <= birth_rashi_no <= 12):
        raise ValueError(f"Invalid birth_rashi_no: {birth_rashi_no}. Must be between 1 and 12.")
    if not (1 <= moon_rashi_no <= 12):
        raise ValueError(f"Invalid moon_rashi_no: {moon_rashi_no}. Must be between 1 and 12.")

    # 1-based inclusive counting on circular 12-Rashi zodiac
    position = ((moon_rashi_no - birth_rashi_no) % 12) + 1
    r_def = CHANDRABALAM_DEFINITIONS[position]
    b_rashi = RASHI_DATA[birth_rashi_no - 1]
    m_rashi = RASHI_DATA[moon_rashi_no - 1]

    # Standard favourable houses
    standard_favourable = {1, 3, 6, 7, 10, 11}
    is_favourable = position in standard_favourable

    # Shukla Paksha mitigation for 2, 5, 9
    has_paksha_exception = False
    if not is_favourable and shukla_paksha_exception and is_shukla_paksha and position in {2, 5, 9}:
        is_favourable = True
        has_paksha_exception = True

    is_ashtama = (position == 8)
    quality = r_def["quality_te"]
    if has_paksha_exception:
        quality = "శుక్లపక్ష మినహాయింపుచే శుభం"

    return {
        "birth_rashi": {
            "no": birth_rashi_no,
            "name_en": b_rashi["name_en"],
            "name_te": b_rashi["name_te"]
        },
        "moon_rashi": {
            "no": moon_rashi_no,
            "name_en": m_rashi["name_en"],
            "name_te": m_rashi["name_te"]
        },
        "position": position,
        "position_name_en": r_def["name_en"],
        "position_name_te": r_def["name_te"],
        "is_favourable": is_favourable,
        "is_ashtama": is_ashtama,
        "has_paksha_exception": has_paksha_exception,
        "quality_te": quality,
        "meaning_te": r_def["meaning_te"]
    }


def evaluate_combined_strength(
    birth_nakshatra_no: int,
    birth_rashi_no: int,
    day_nakshatra_no: int,
    moon_rashi_no: int,
    is_shukla_paksha: bool = True,
    shukla_paksha_exception: bool = False,
    allow_janma_paryaya2: bool = False
) -> dict[str, Any]:
    """
    Combines Tarabalam and Chandrabalam to evaluate the overall auspiciousness
    of the day for a specific person.

    Intersection Rule:
      - is_both_favourable = is_tarabalam_favourable AND is_chandrabalam_favourable
    """
    tb = calculate_tarabalam(birth_nakshatra_no, day_nakshatra_no, allow_janma_paryaya2=allow_janma_paryaya2)
    cb = calculate_chandrabalam(birth_rashi_no, moon_rashi_no, is_shukla_paksha=is_shukla_paksha, shukla_paksha_exception=shukla_paksha_exception)

    t_fav = tb["is_favourable"]
    c_fav = cb["is_favourable"]
    both_fav = t_fav and c_fav

    if both_fav:
        status_code = "BOTH_FAVOURABLE"
        verdict_te = "అత్యంత అనుకూలం (ఉభయ బలము కలదు)"
        verdict_en = "Highly Favourable (Both Tarabalam & Chandrabalam present)"
    elif t_fav and not c_fav:
        status_code = "TARABALAM_ONLY"
        verdict_te = "తారాబలం మాత్రమే అనుకూలం (చంద్రబలం లేదు)"
        verdict_en = "Tarabalam Only Favourable (Chandrabalam absent)"
    elif not t_fav and c_fav:
        status_code = "CHANDRABALAM_ONLY"
        verdict_te = "చంద్రబలం మాత్రమే అనుకూలం (తారాబలం లేదు)"
        verdict_en = "Chandrabalam Only Favourable (Tarabalam absent)"
    else:
        status_code = "NEITHER_FAVOURABLE"
        verdict_te = "ప్రతికూలం (తారాబలం మరియు చంద్రబలం రెండూ లేవు)"
        verdict_en = "Inauspicious (Neither Tarabalam nor Chandrabalam)"

    return {
        "birth_nakshatra": tb["birth_nakshatra"],
        "birth_rashi": cb["birth_rashi"],
        "day_nakshatra": tb["day_nakshatra"],
        "moon_rashi": cb["moon_rashi"],
        "tarabalam": tb,
        "chandrabalam": cb,
        "is_tarabalam_favourable": t_fav,
        "is_chandrabalam_favourable": c_fav,
        "is_both_favourable": both_fav,
        "status_code": status_code,
        "verdict_te": verdict_te,
        "verdict_en": verdict_en
    }


def calculate_daily_tarabalam_all(
    day_nakshatra_no: int,
    allow_janma_paryaya2: bool = False
) -> list[dict[str, Any]]:
    """
    Evaluates Tarabalam for all 27 Birth Nakshatras against the given Day Nakshatra.
    """
    results = []
    for b_no in range(1, 28):
        results.append(calculate_tarabalam(b_no, day_nakshatra_no, allow_janma_paryaya2=allow_janma_paryaya2))
    return results


def calculate_daily_chandrabalam_all(
    moon_rashi_no: int,
    is_shukla_paksha: bool = True,
    shukla_paksha_exception: bool = False
) -> list[dict[str, Any]]:
    """
    Evaluates Chandrabalam for all 12 Birth Rashis against the given Moon's Transit Rashi.
    """
    results = []
    for r_no in range(1, 13):
        results.append(calculate_chandrabalam(r_no, moon_rashi_no, is_shukla_paksha=is_shukla_paksha, shukla_paksha_exception=shukla_paksha_exception))
    return results


def filter_favourable_dates(
    panchang_days: list[dict[str, Any]],
    birth_nakshatra_no: int,
    birth_rashi_no: int,
    is_shukla_paksha: bool = True,
    shukla_paksha_exception: bool = False,
    allow_janma_paryaya2: bool = False
) -> dict[str, Any]:
    """
    Given a list of daily Panchangam day dictionaries (each containing 'date', 'day_nakshatra_no', 'moon_rashi_no',
    and optional 'is_shukla_paksha'), computes:
      1. Tarabalam-only favourable dates
      2. Chandrabalam-only favourable dates
      3. Dates where both are favourable (Intersection)
      4. Complete chronological day-by-day evaluation
    """
    tarabalam_only_dates = []
    chandrabalam_only_dates = []
    both_favourable_dates = []
    all_evaluations = []

    for item in panchang_days:
        dt_str = item.get("date", "")
        day_nak = item.get("day_nakshatra_no", 1)
        m_rashi = item.get("moon_rashi_no", 1)
        paksha = item.get("is_shukla_paksha", is_shukla_paksha)

        combined = evaluate_combined_strength(
            birth_nakshatra_no=birth_nakshatra_no,
            birth_rashi_no=birth_rashi_no,
            day_nakshatra_no=day_nak,
            moon_rashi_no=m_rashi,
            is_shukla_paksha=paksha,
            shukla_paksha_exception=shukla_paksha_exception,
            allow_janma_paryaya2=allow_janma_paryaya2
        )
        combined["date"] = dt_str
        combined["english_day"] = item.get("english_day", "")

        all_evaluations.append(combined)

        if combined["is_both_favourable"]:
            both_favourable_dates.append(dt_str)
        elif combined["is_tarabalam_favourable"]:
            tarabalam_only_dates.append(dt_str)
        elif combined["is_chandrabalam_favourable"]:
            chandrabalam_only_dates.append(dt_str)

    return {
        "birth_nakshatra_no": birth_nakshatra_no,
        "birth_rashi_no": birth_rashi_no,
        "total_days_evaluated": len(panchang_days),
        "both_favourable_dates": both_favourable_dates,
        "tarabalam_only_dates": tarabalam_only_dates,
        "chandrabalam_only_dates": chandrabalam_only_dates,
        "all_evaluations": all_evaluations
    }
