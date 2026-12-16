"""
Test Suite for Tarabalam and Chandrabalam Calculation Engine
============================================================
Covers cyclic boundary wrapping, Janma Nakshatra, 9th Tara, 27th Nakshatra,
Ashtama Chandra, Shukla Paksha exceptions, and combined intersection logic.
"""

import pytest
from core.calculations.tarabalam_chandrabalam import (
    calculate_tarabalam,
    calculate_chandrabalam,
    evaluate_combined_strength,
    calculate_daily_tarabalam_all,
    calculate_daily_chandrabalam_all,
    filter_favourable_dates,
    NAKSHATRA_DATA,
    RASHI_DATA,
    TARA_DEFINITIONS,
    CHANDRABALAM_DEFINITIONS,
)


# ── 1. Reference Data Integrity ────────────────────────────────────────────────

def test_reference_data_lengths():
    """Verify that there are exactly 27 Nakshatras and 12 Rashis with English and Telugu names."""
    assert len(NAKSHATRA_DATA) == 27
    assert len(RASHI_DATA) == 12
    assert len(TARA_DEFINITIONS) == 9
    assert len(CHANDRABALAM_DEFINITIONS) == 12

    # Check first and last entries
    assert NAKSHATRA_DATA[0]["name_en"] == "Ashwini"
    assert NAKSHATRA_DATA[26]["name_en"] == "Revati"
    assert RASHI_DATA[0]["name_en"] == "Mesha"
    assert RASHI_DATA[11]["name_en"] == "Meena"


# ── 2. Tarabalam Tests ─────────────────────────────────────────────────────────

def test_tarabalam_basic_cycle():
    """Test standard counting within the first paryaya (1..9)."""
    # Ashwini (1) to Ashwini (1): Count 1, Janma (Tara 1), Unfavourable
    t1 = calculate_tarabalam(1, 1)
    assert t1["count_from_birth"] == 1
    assert t1["tara_no"] == 1
    assert t1["tara_name_en"] == "Janma"
    assert t1["paryaya"] == 1
    assert t1["is_favourable"] is False

    # Ashwini (1) to Bharani (2): Count 2, Sampat (Tara 2), Favourable
    t2 = calculate_tarabalam(1, 2)
    assert t2["count_from_birth"] == 2
    assert t2["tara_no"] == 2
    assert t2["tara_name_en"] == "Sampat"
    assert t2["is_favourable"] is True

    # Ashwini (1) to Krittika (3): Count 3, Vipat (Tara 3), Unfavourable
    t3 = calculate_tarabalam(1, 3)
    assert t3["count_from_birth"] == 3
    assert t3["tara_no"] == 3
    assert t3["is_favourable"] is False

    # Ashwini (1) to Rohini (4): Count 4, Kshema (Tara 4), Favourable
    t4 = calculate_tarabalam(1, 4)
    assert t4["tara_no"] == 4
    assert t4["is_favourable"] is True

    # Ashwini (1) to Mrigashira (5): Count 5, Pratyak (Tara 5), Unfavourable
    t5 = calculate_tarabalam(1, 5)
    assert t5["tara_no"] == 5
    assert t5["is_favourable"] is False

    # Ashwini (1) to Ardra (6): Count 6, Sadhana (Tara 6), Favourable
    t6 = calculate_tarabalam(1, 6)
    assert t6["tara_no"] == 6
    assert t6["is_favourable"] is True

    # Ashwini (1) to Punarvasu (7): Count 7, Naidhana (Tara 7), Unfavourable
    t7 = calculate_tarabalam(1, 7)
    assert t7["tara_no"] == 7
    assert t7["is_favourable"] is False

    # Ashwini (1) to Pushya (8): Count 8, Mitra (Tara 8), Favourable
    t8 = calculate_tarabalam(1, 8)
    assert t8["tara_no"] == 8
    assert t8["is_favourable"] is True

    # Ashwini (1) to Ashlesha (9): Count 9, Parama Mitra (Tara 9), Favourable
    t9 = calculate_tarabalam(1, 9)
    assert t9["count_from_birth"] == 9
    assert t9["tara_no"] == 9
    assert t9["tara_name_en"] == "Parama Mitra"
    assert t9["paryaya"] == 1
    assert t9["is_favourable"] is True


def test_tarabalam_circular_wrapping():
    """
    Test circular wrap-around from Revati (27) to Ashwini (1).
    From Revati (27) to Ashwini (1): count = 2 -> Sampat (Tara 2).
    From Revati (27) to Revati (27): count = 1 -> Janma (Tara 1).
    From Revati (27) to Bharani (2): count = 3 -> Vipat (Tara 3).
    """
    # Revati (27) to Ashwini (1)
    res_wrap = calculate_tarabalam(27, 1)
    assert res_wrap["count_from_birth"] == 2
    assert res_wrap["tara_no"] == 2
    assert res_wrap["tara_name_en"] == "Sampat"
    assert res_wrap["is_favourable"] is True

    # Revati (27) to Revati (27)
    res_self = calculate_tarabalam(27, 27)
    assert res_self["count_from_birth"] == 1
    assert res_self["tara_no"] == 1

    # Revati (27) to Bharani (2)
    res_vipat = calculate_tarabalam(27, 2)
    assert res_vipat["count_from_birth"] == 3
    assert res_vipat["tara_no"] == 3
    assert res_vipat["is_favourable"] is False


def test_tarabalam_paryayas_and_karma_tara():
    """
    Test 2nd and 3rd cycles:
      - 10th Nakshatra: Count 10, Tara 1, Paryaya 2 (Karma Nakshatra)
      - 19th Nakshatra: Count 19, Tara 1, Paryaya 3 (Vinashika)
      - 27th Nakshatra: Count 27, Tara 9, Paryaya 3 (Parama Mitra)
    """
    # Ashwini (1) to Magha (10): count = 10
    t10 = calculate_tarabalam(1, 10, allow_janma_paryaya2=False)
    assert t10["count_from_birth"] == 10
    assert t10["tara_no"] == 1
    assert t10["paryaya"] == 2
    assert t10["is_favourable"] is False

    # With allow_janma_paryaya2=True, Karma Nakshatra is permitted
    t10_allowed = calculate_tarabalam(1, 10, allow_janma_paryaya2=True)
    assert t10_allowed["is_favourable"] is True

    # Ashwini (1) to Moola (19): count = 19
    t19 = calculate_tarabalam(1, 19, allow_janma_paryaya2=True)
    assert t19["count_from_birth"] == 19
    assert t19["tara_no"] == 1
    assert t19["paryaya"] == 3
    assert t19["is_favourable"] is False  # Paryaya 3 is always inauspicious

    # Ashwini (1) to Revati (27): count = 27
    t27 = calculate_tarabalam(1, 27)
    assert t27["count_from_birth"] == 27
    assert t27["tara_no"] == 9
    assert t27["paryaya"] == 3
    assert t27["is_favourable"] is True


def test_daily_tarabalam_all():
    """Verify calculate_daily_tarabalam_all evaluates all 27 birth nakshatras."""
    all_taras = calculate_daily_tarabalam_all(day_nakshatra_no=1)  # Ashwini day
    assert len(all_taras) == 27
    # Exactly 5 favourable taras in each cycle: 2, 4, 6, 8, 9
    # In 27 nakshatras: 3 cycles × 5 favourable = 15 favourable nakshatras
    fav_count = sum(1 for t in all_taras if t["is_favourable"])
    assert fav_count == 15


# ── 3. Chandrabalam Tests ──────────────────────────────────────────────────────

def test_chandrabalam_standard_houses():
    """
    Verify classical Chandrabalam:
      - Favourable: 1, 3, 6, 7, 10, 11
      - Unfavourable: 2, 4, 5, 8, 9, 12
    """
    fav_houses = {1, 3, 6, 7, 10, 11}
    unfav_houses = {2, 4, 5, 8, 9, 12}

    for pos in range(1, 13):
        # Janma Rashi = 1 (Mesha), Moon Rashi = pos
        cb = calculate_chandrabalam(1, pos)
        assert cb["position"] == pos
        if pos in fav_houses:
            assert cb["is_favourable"] is True, f"Position {pos} should be favourable"
        else:
            assert cb["is_favourable"] is False, f"Position {pos} should be unfavourable"


def test_ashtama_chandra():
    """Position 8 must ALWAYS be strictly flagged as Ashtama Chandra."""
    # Mesha (1) -> Vrishchika (8)
    cb_mesha = calculate_chandrabalam(1, 8)
    assert cb_mesha["position"] == 8
    assert cb_mesha["is_ashtama"] is True
    assert cb_mesha["is_favourable"] is False

    # Meena (12) -> Tula (7): position = ((7 - 12) % 12) + 1 = 8
    cb_meena = calculate_chandrabalam(12, 7)
    assert cb_meena["position"] == 8
    assert cb_meena["is_ashtama"] is True
    assert cb_meena["is_favourable"] is False


def test_chandrabalam_circular_wrapping():
    """
    Verify circular wrap-around from Meena (12) to Mesha (1).
    From Meena (12) to Mesha (1): position = ((1 - 12) % 12) + 1 = 2 (Dvitiya).
    From Meena (12) to Vrishabha (2): position = 3 (Triteeya, Favourable).
    """
    cb1 = calculate_chandrabalam(12, 1)
    assert cb1["position"] == 2
    assert cb1["is_favourable"] is False

    cb2 = calculate_chandrabalam(12, 2)
    assert cb2["position"] == 3
    assert cb2["is_favourable"] is True


def test_shukla_paksha_exception():
    """
    In Shukla Paksha with exception enabled:
      - 2, 5, 9 become Favourable.
      - 8 (Ashtama) remains strictly Unfavourable.
    """
    # Position 2 in Shukla Paksha without exception -> False
    cb_norm = calculate_chandrabalam(1, 2, is_shukla_paksha=True, shukla_paksha_exception=False)
    assert cb_norm["is_favourable"] is False

    # Position 2 in Shukla Paksha with exception -> True
    cb_ex = calculate_chandrabalam(1, 2, is_shukla_paksha=True, shukla_paksha_exception=True)
    assert cb_ex["is_favourable"] is True
    assert cb_ex["has_paksha_exception"] is True

    # Position 8 (Ashtama) in Shukla Paksha with exception -> STILL False
    cb_ashtama = calculate_chandrabalam(1, 8, is_shukla_paksha=True, shukla_paksha_exception=True)
    assert cb_ashtama["is_favourable"] is False
    assert cb_ashtama["is_ashtama"] is True


def test_daily_chandrabalam_all():
    """Verify calculate_daily_chandrabalam_all evaluates all 12 birth rashis."""
    all_rashis = calculate_daily_chandrabalam_all(moon_rashi_no=1)  # Mesha Moon
    assert len(all_rashis) == 12
    # Standard favourable houses = 6
    fav_count = sum(1 for r in all_rashis if r["is_favourable"])
    assert fav_count == 6


# ── 4. Combined Evaluation & Intersection ─────────────────────────────────────

def test_evaluate_combined_strength():
    """Test intersection of Tarabalam and Chandrabalam."""
    # Case 1: Both Favourable
    # Birth: Ashwini (1), Mesha (1). Day: Bharani (2) [Sampat, fav], Mithuna (3) [Triteeya, fav]
    comb_both = evaluate_combined_strength(1, 1, 2, 3)
    assert comb_both["is_tarabalam_favourable"] is True
    assert comb_both["is_chandrabalam_favourable"] is True
    assert comb_both["is_both_favourable"] is True
    assert comb_both["status_code"] == "BOTH_FAVOURABLE"

    # Case 2: Tarabalam Only Favourable
    # Day: Bharani (2) [Sampat, fav], Vrishchika (8) [Ashtama, unfav]
    comb_t_only = evaluate_combined_strength(1, 1, 2, 8)
    assert comb_t_only["is_tarabalam_favourable"] is True
    assert comb_t_only["is_chandrabalam_favourable"] is False
    assert comb_t_only["is_both_favourable"] is False
    assert comb_t_only["status_code"] == "TARABALAM_ONLY"

    # Case 3: Chandrabalam Only Favourable
    # Day: Krittika (3) [Vipat, unfav], Mithuna (3) [Triteeya, fav]
    comb_c_only = evaluate_combined_strength(1, 1, 3, 3)
    assert comb_c_only["is_tarabalam_favourable"] is False
    assert comb_c_only["is_chandrabalam_favourable"] is True
    assert comb_c_only["is_both_favourable"] is False
    assert comb_c_only["status_code"] == "CHANDRABALAM_ONLY"

    # Case 4: Neither Favourable
    # Day: Krittika (3) [Vipat, unfav], Vrishchika (8) [Ashtama, unfav]
    comb_neither = evaluate_combined_strength(1, 1, 3, 8)
    assert comb_neither["is_tarabalam_favourable"] is False
    assert comb_neither["is_chandrabalam_favourable"] is False
    assert comb_neither["is_both_favourable"] is False
    assert comb_neither["status_code"] == "NEITHER_FAVOURABLE"


def test_filter_favourable_dates():
    """Test date filtering across a sample range."""
    sample_days = [
        {"date": "2027-04-07", "day_nakshatra_no": 2, "moon_rashi_no": 3},  # Both fav for (1, 1)
        {"date": "2027-04-08", "day_nakshatra_no": 2, "moon_rashi_no": 8},  # Tarabalam only
        {"date": "2027-04-09", "day_nakshatra_no": 3, "moon_rashi_no": 3},  # Chandrabalam only
        {"date": "2027-04-10", "day_nakshatra_no": 3, "moon_rashi_no": 8},  # Neither fav
    ]
    res = filter_favourable_dates(sample_days, birth_nakshatra_no=1, birth_rashi_no=1)
    assert res["total_days_evaluated"] == 4
    assert res["both_favourable_dates"] == ["2027-04-07"]
    assert res["tarabalam_only_dates"] == ["2027-04-08"]
    assert res["chandrabalam_only_dates"] == ["2027-04-09"]


# ── 5. Input Validation ────────────────────────────────────────────────────────

def test_invalid_inputs():
    """Test out-of-range nakshatra and rashi indices."""
    with pytest.raises(ValueError):
        calculate_tarabalam(0, 1)
    with pytest.raises(ValueError):
        calculate_tarabalam(1, 28)

    with pytest.raises(ValueError):
        calculate_chandrabalam(0, 1)
    with pytest.raises(ValueError):
        calculate_chandrabalam(1, 13)
