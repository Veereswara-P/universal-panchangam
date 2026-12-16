"""
Unit tests for Varsha Danyadhi annual Panchangam calculations.
Golden values verified from Varsha Danyadhi.pdf (Pages 108–122) for Salivahana Shaka 1864.
"""

import pytest
from core.calculations.varsha_danyadhi import (
    generate_all_panchangam_tables,
    calculate_vidyut_series,
    calculate_raja_poojyam_avamana,
)


def test_shaka_1864_varsha_danyadhi_golden():
    shaka_year = 1864
    tables = generate_all_panchangam_tables(shaka_year)

    # 1. వర్షధాన్యాదులు
    varsha_table = tables["వర్షధాన్యాదులు"]
    assert len(varsha_table) == 12
    # Item 0: వర్షం -> 798, rem 6, pallu 17
    assert varsha_table[0]["అంశము"] == "వర్షం"
    assert varsha_table[0]["లబ్ధం"] == 798
    assert varsha_table[0]["శేషం"] == 6
    assert varsha_table[0]["పాళ్లు"] == 17
    # Item 1: ధాన్యం -> 342, rem 0, pallu 5
    assert varsha_table[1]["అంశము"] == "ధాన్యం"
    assert varsha_table[1]["లబ్ధం"] == 342
    assert varsha_table[1]["శేషం"] == 0
    assert varsha_table[1]["పాళ్లు"] == 5
    # Item 2: శీతం -> 146, rem 4, pallu 13
    assert varsha_table[2]["అంశము"] == "శీతం"
    assert varsha_table[2]["లబ్ధం"] == 146
    assert varsha_table[2]["శేషం"] == 4
    assert varsha_table[2]["పాళ్లు"] == 13
    # Item 3: తృణం -> 62, rem 4, pallu 13
    assert varsha_table[3]["అంశము"] == "తృణం"
    assert varsha_table[3]["లబ్ధం"] == 62
    assert varsha_table[3]["శేషం"] == 4
    assert varsha_table[3]["పాళ్లు"] == 13


def test_shaka_1864_vyadhi_series():
    shaka_year = 1864
    tables = generate_all_panchangam_tables(shaka_year)
    vyadhi_table = tables["వ్యాధ్యాదులు"]
    assert len(vyadhi_table) == 50
    # Item 0: వ్యాధయః -> 1656, rem 8, pallu 19
    assert vyadhi_table[0]["అంశము"] == "వ్యాధయః"
    assert vyadhi_table[0]["లబ్ధం"] == 1656
    assert vyadhi_table[0]["శేషం"] == 8
    assert vyadhi_table[0]["పాళ్లు"] == 19
    # Item 11 (#12): నాశం -> 450, rem 6, pallu 15
    assert vyadhi_table[11]["అంశము"] == "నాశం"
    assert vyadhi_table[11]["లబ్ధం"] == 450
    assert vyadhi_table[11]["శేషం"] == 6
    assert vyadhi_table[11]["పాళ్లు"] == 15


def test_shaka_1864_sasya_series():
    shaka_year = 1864
    tables = generate_all_panchangam_tables(shaka_year)
    sasya = tables["సస్యవృద్ధ్యాదులు"]
    assert len(sasya) == 8
    # Item 0: సస్యవృద్ధి -> 745, rem 3, pallu 7
    assert sasya[0]["లబ్ధం"] == 745
    assert sasya[0]["శేషం"] == 3
    assert sasya[0]["పాళ్లు"] == 7


def test_shaka_1864_vidyut_series():
    shaka_year = 1864
    vidyut = calculate_vidyut_series(shaka_year)
    assert len(vidyut) == 3
    # Vidyut: 5592 // 8 = 699, rem = 0
    assert vidyut[0]["అంశము"] == "విద్యుత్"
    assert vidyut[0]["లబ్ధం"] == 699
    assert vidyut[0]["శేషం"] == 0
    # Silapatham: 5592 // 7 = 798, rem = 6
    assert vidyut[1]["అంశము"] == "శిలాపాతం"
    assert vidyut[1]["లబ్ధం"] == 798
    assert vidyut[1]["శేషం"] == 6
    # Garjitham: 5592 // 6 = 932, rem = 0
    assert vidyut[2]["అంశము"] == "గర్జితం"
    assert vidyut[2]["లబ్ధం"] == 932
    assert vidyut[2]["శేషం"] == 0


def test_raja_poojyam_avamana():
    # Example sum = 20
    res = calculate_raja_poojyam_avamana(20)
    # poojyam_base = 20*3 + 5 = 65 -> 65 // 7 = 9, rem = 2
    assert res["raja_poojyam"] == 2
    # avamana_base = 9*3 + 5 = 32 -> 32 // 7 = 4, rem = 4
    assert res["raja_avamana"] == 4
