"""
Varsha Danyadhi (వర్షధాన్యాదులు) Annual Panchangam Calculations.
Audited against "Varsha Danyadhi.pdf" (Pages 108–122) for Salivahana Shaka 1864 (Kaliyuga 5043).
"""

from typing import Dict, List, Any


def calculate_chained_series(
    base_value: int,
    elements: List[str],
    mult: int,
    div: int,
    rem_mult: int,
    rem_add: int
) -> List[Dict[str, Any]]:
    """
    Computes a chained series where each element's quotient becomes the next element's base value (పునఃపునః).
    Formula per step:
      - base = current_val * mult
      - quotient = base // div
      - remainder = base % div
      - pallu = (remainder * rem_mult) + rem_add
    """
    results = []
    current_val = base_value

    for name in elements:
        base = current_val * mult
        quotient = base // div
        remainder = base % div
        pallu = (remainder * rem_mult) + rem_add

        results.append({
            "అంశము": name,
            "లబ్ధం": quotient,
            "శేషం": remainder,
            "పాళ్లు": pallu
        })
        current_val = quotient

    return results


def calculate_vidyut_series(shaka_year: int) -> List[Dict[str, Any]]:
    """
    Computes Vidyut, Silapatham, and Garjitham series (Pages 122).
    Static base = shaka_year * 3, evaluated with divisors 8, 7, 6.
    """
    base = shaka_year * 3
    return [
        {"అంశము": "విద్యుత్", "లబ్ధం": base // 8, "శేషం": base % 8, "పాళ్లు": base % 8},
        {"అంశము": "శిలాపాతం", "లబ్ధం": base // 7, "శేషం": base % 7, "పాళ్లు": base % 7},
        {"అంశము": "గర్జితం", "లబ్ధం": base // 6, "శేషం": base % 6, "పాళ్లు": base % 6},
    ]


def calculate_raja_poojyam_avamana(income_expense_sum: int) -> Dict[str, Any]:
    """
    Computes Raja Poojyam and Raja Avamanam (Page 122).
    income_expense_sum = 12 + King's Adayam + Vyayam Dhruvam.
    """
    poojyam_base = (income_expense_sum * 3) + 5
    poojyam_quotient = poojyam_base // 7
    poojyam_rem = poojyam_base % 7

    avamana_base = (poojyam_quotient * 3) + 5
    avamana_rem = avamana_base % 7

    return {
        "income_expense_sum": income_expense_sum,
        "raja_poojyam": poojyam_rem,
        "poojyam_quotient": poojyam_quotient,
        "raja_avamana": avamana_rem,
    }


def generate_all_panchangam_tables(shaka_year: int) -> Dict[str, List[Dict[str, Any]]]:
    """
    Generates all 13 chained series tables plus the Vidyut series for the given Shaka Year.
    Kaliyuga Year = Shaka Year + 3179.
    """
    kaliyuga_year = shaka_year + 3179
    tables = {}

    # 1. వర్షధాన్యాదులు (Page 108): 3 గు, 7 భా. శే 2 గు, 5 కలుపుట
    varsha_elements = [
        "వర్షం", "ధాన్యం", "శీతం", "తృణం", "ఉష్ణం", "మారుతం",
        "ప్రజావృద్ధి", "తన్నాశనం", "రాజవిడ్వరం", "ఉగ్రం", "పుణ్యం", "పాపం"
    ]
    tables["వర్షధాన్యాదులు"] = calculate_chained_series(shaka_year, varsha_elements, 3, 7, 2, 5)

    # 2. వ్యాధ్యాదులు (Pages 109-112): 8 గు, 9 భా. శే 2 గు, 3 కలుపుట
    vyadhi_elements = [
        "వ్యాధయః", "ఉపశమనం", "ఆచారం", "అనాచారం", "మరణము", "పుట్టుకలు", "దేశోపప్లవం", "దేశస్వాస్థ్యం",
        "చోరభయం", "నాశం", "అగ్నిభయం", "నాశం", "మృగోపద్రవం", "మృగక్షయం", "కీటకభయం", "తన్నాశం",
        "మూషకభయం", "తన్నాశం", "సర్వోపద్రవనాశనం", "తన్నాశం", "కామం", "లోభం", "మోహం", "మదం",
        "మాత్సర్యం", "సుఖం", "దుఃఖం", "భోగం", "విడంబం", "మనోవేదన", "ద్వేషం", "ప్రతిష్ఠ",
        "అప్రతిష్ఠ", "ద్యూతం", "మత్తత", "పురుషోత్సాహం", "స్త్రీ-ఉత్సాహం", "ధాతువాదం", "భయం", "శౌర్యం",
        "దుష్టనిగ్రహం", "శిష్టపాలనం", "సత్యం", "అసత్యం", "విశ్వాసం", "అవిశ్వాసం", "దయ", "నిర్దయ",
        "న్యాయం", "అన్యాయం"
    ]
    tables["వ్యాధ్యాదులు"] = calculate_chained_series(shaka_year, vyadhi_elements, 8, 9, 2, 3)

    # 3. సస్యవృద్ధ్యాదులు (Page 112): 2 గు, 5 భా. శేషమునకు 4 కలుపుట (rem*1 + 4)
    sasya_elements = [
        "సస్యవృద్ధి", "తన్నాశం", "పశువృద్ధి", "తన్నాశం",
        "శుకవృద్ధి", "తన్నాశం", "ద్రుమకీటభయం", "తన్నాశం"
    ]
    tables["సస్యవృద్ధ్యాదులు"] = calculate_chained_series(shaka_year, sasya_elements, 2, 5, 1, 4)

    # 4. క్షుధాతృష్ణాదులు (Page 113): 4 గు, 7 భా. శే 2 గు, 1 కలుపుట
    kshudha_elements = [
        "క్షుధా", "తృష్ణ", "నిద్ర", "ఆలస్యం", "ఉద్యోగం", "శాంతం", "క్రోధం",
        "ఆడంబరం", "మిత్రభేదం", "ఈప్సితః", "రసనిష్పత్తి", "ఫలనిష్పత్తి", "ఉత్సాహం"
    ]
    tables["క్షుధాతృష్ణాదులు"] = calculate_chained_series(shaka_year, kshudha_elements, 4, 7, 2, 1)

    # 5. జ్ఞానాజ్ఞానాదులు (Page 114): 2 గు, 9 భా. శే 2 గు, 1 కలుపుట
    jnana_elements = ["జ్ఞానం", "అజ్ఞానం", "కాపట్యం", "నిష్కాపట్యం", "ధార్మికం", "అధార్మికం"]
    tables["జ్ఞానాజ్ఞానాదులు"] = calculate_chained_series(shaka_year, jnana_elements, 2, 9, 2, 1)

    # 6. గోమాయువృద్ధ్యాదులు (Page 114): 3 గు, 5 భా. శే 3 గు, 1 కలుపుట
    gomayu_elements = [
        "గోమాయువృద్ధి", "తన్నాశం", "సస్యకీటవృద్ధి", "తన్నాశం", "శలభోద్భవం", "తన్నాశం",
        "మశకభయం", "తన్నాశం", "మత్కుణభయం", "తన్నాశం", "వృశ్చికోద్భవం", "తన్నాశం",
        "వ్యాఘ్రభయం", "తన్నాశం"
    ]
    tables["గోమాయువృద్ధ్యాదులు"] = calculate_chained_series(shaka_year, gomayu_elements, 3, 5, 3, 1)

    # 7. పక్షివృద్ధ్యాదులు (Pages 115-117): కల్యబ్దములు 4 గు, 5 భా. శే 1 కలుపుట (rem*1 + 1)
    pakshi_elements = [
        "పక్షివృద్ధి", "తన్నాశం", "ధేనువృద్ధి", "తన్నాశం", "మహిషవృద్ధి", "తన్నాశం",
        "మృగవృద్ధి", "తన్నాశం", "ఛాగవృద్ధి", "తన్నాశం", "అశ్వవృద్ధి", "తన్నాశం",
        "గజవృద్ధి", "తన్నాశం", "ఉష్ట్రవృద్ధి", "తన్నాశం", "విప్రవృద్ధి", "తన్నాశం",
        "క్షత్రియవృద్ధి", "తన్నాశం", "వైశ్యవృద్ధి", "తన్నాశం", "శూద్రవృద్ధి", "తన్నాశం",
        "మ్లేచ్ఛవృద్ధి", "తన్నాశం", "సంకరవృద్ధి", "తన్నాశం", "నవరత్నవృద్ధి", "తన్నాశం",
        "మరకత", "మాణిక్య", "వజ్ర", "వైడూర్య", "గోమేధిక", "పుష్యరాగ", "ఇంద్రనీల",
        "ప్రవాళ", "మౌక్తిక", "ఇతరరత్న"
    ]
    tables["పక్షివృద్ధ్యాదులు"] = calculate_chained_series(kaliyuga_year, pakshi_elements, 4, 5, 1, 1)

    # 8. సువర్ణాదులు (Page 117): 3 గు, 7 భా. శే 2 గు (+ 0)
    suvarna_elements = ["సువర్ణం", "రజితం", "తామ్రం", "కాంస్యం", "లోహం", "అయం", "త్రపు", "సీసం", "రసం"]
    tables["సువర్ణాదులు"] = calculate_chained_series(shaka_year, suvarna_elements, 3, 7, 2, 0)

    # 9. వ్రీహ్యాదులు (Page 118): కల్యబ్దములు 5 గు, 8 భా. శే 2 గు, 2 కలుపుట
    vreehi_elements = [
        "వ్రీహి", "శాలి", "కుళుత్థ", "తిల", "మాష", "ముద్గ", "సర్షప", "చణక",
        "ఆఢక", "గోధూమ", "కోద్రవ", "ప్రియంగు", "యావ", "శ్యామాక", "రాజమాష", "నీవార", "శింబిధాన్య"
    ]
    tables["వ్రీహ్యాదులు"] = calculate_chained_series(kaliyuga_year, vreehi_elements, 5, 8, 2, 2)

    # 10. పనసాదులు (Page 119): 4 గు, 9 భా. శే 3 గు, 1 కలుపుట
    panasa_elements = [
        "పనస", "నారికేళ", "మాతులుంగ", "జంబీర", "ఖర్జూర", "రంభా", "చూత", "కపిత్థ", "తింత్రిణీ", "ధాత్రీఫల"
    ]
    tables["పనసాదులు"] = calculate_chained_series(shaka_year, panasa_elements, 4, 9, 3, 1)

    # 11. అతివృష్ట్యాదులు (Page 120): 5 గు, 8 భా. శే 2 గు, 3 కలుపుట
    ativrushti_elements = ["అతివృష్టి", "అనావృష్టి", "మూషక", "శలభ", "శుక", "స్వచక్ర", "పరచక్ర"]
    tables["అతివృష్ట్యాదులు"] = calculate_chained_series(shaka_year, ativrushti_elements, 5, 8, 2, 3)

    # 12. స్వప్నాదులు (Page 120): 3 గు, 7 భా. శే 2 గు (+ 0)
    swapna_elements = ["స్వప్నం", "సుషుప్తి", "జాగ్రత", "పైశున్య", "సంగమం", "జ్ఞానం", "భుక్తి", "ధాన్యం"]
    tables["స్వప్నాదులు"] = calculate_chained_series(shaka_year, swapna_elements, 3, 7, 2, 0)

    # 13. అండజాదులు (Page 121): 3 గు, 7 భా. శే 2 గు, 5 కలుపుట
    andaja_elements = ["అండజ", "స్వేదజ", "ఉద్భిజ్జ", "జరాయుజ", "స్థావర", "జంగమం"]
    tables["అండజాదులు"] = calculate_chained_series(shaka_year, andaja_elements, 3, 7, 2, 5)

    # 14. విద్యుత్ / శిలాపాతం / గర్జితం (Page 122)
    tables["విద్యుదాదులు"] = calculate_vidyut_series(shaka_year)

    return tables
