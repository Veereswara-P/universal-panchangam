"""Unit tests for the pāta (krānti-sāmya) engine — classification, helpers, determinism."""
from datetime import datetime

import pytest

from core import pata_engine as pe


# ── low-level helpers ───────────────────────────────────────────────────────
def test_dms_to_arcsec_signs():
    assert pe.dms_to_arcsec("+", 1, 0, 0) == 3600
    assert pe.dms_to_arcsec("-", 1, 0, 0) == -3600
    assert pe.dms_to_arcsec("", 0, 30, 0) == 1800       # blank sign defaults to +
    assert pe.dms_to_arcsec("−", 0, 0, 30) == -30       # unicode minus


def test_interpolate_time_is_linear():
    t0, t1 = datetime(2027, 4, 4, 0, 0, 0), datetime(2027, 4, 4, 2, 0, 0)
    # value goes 0 → 100 over the 2h; target 50 is the midpoint → +1h
    assert pe.interpolate_time(t0, t1, 0, 100, 50) == datetime(2027, 4, 4, 1, 0, 0)
    # zero span → returns the start instant
    assert pe.interpolate_time(t0, t1, 40, 40, 40) == t0


def test_gola_and_ayana():
    assert pe._gola(100) == "Uttara"
    assert pe._gola(-100) == "Dakshina"
    assert pe._ayana(10, 20) == "Uttarayana"     # rising declination → moving north
    assert pe._ayana(20, 10) == "Dakshinayana"   # falling declination


def test_fix_signs_repairs_wrong_positive_near_equator():
    # a near-equator value that defaulted to + but, by the local monotonic trend, must be −
    fixed = pe._fix_signs([3600, 1800, 60, 1740])
    assert fixed[:3] == [3600, 1800, 60]   # >2° / early values untouched
    assert fixed[-1] == -1740              # flipped to the correct hemisphere


def test_fix_signs_leaves_solstice_values_untouched():
    # values far from the equator (|dec| > 2°) are never reconsidered
    vals = [82000, 83000, 84000, 84200]    # ~23° region
    assert pe._fix_signs(vals) == vals


# ── event classification ────────────────────────────────────────────────────
@pytest.fixture(scope="module")
def events():
    return pe.get_pata_events(use_cache=False)["events"]


def test_event_count_and_shape(events):
    assert len(events) == 31
    e = events[0]
    for key in ("index", "classification", "kind", "base", "gola", "sparsha", "madhya", "moksha", "math"):
        assert key in e, f"missing {key}"


def test_dead_fields_removed(events):
    for e in events:
        for dead in ("moon_start", "moon_end", "moksha_override", "sparsha_sustained", "moksha_sustained"):
            assert dead not in e, f"{dead} should no longer be emitted"


def test_kinds_are_valid(events):
    assert {e["kind"] for e in events} <= {"vyatipata", "vaidhriti", "samanya", "pataabhava"}


def test_first_event_is_vaidhriti_on_apr4(events):
    e = events[0]
    assert e["kind"] == "vaidhriti"
    assert e["madhya"].startswith("2027-04-04")   # UT madhya date


def test_madhya_lies_between_sparsha_and_moksha(events):
    # ISO strings share one format, so lexical order == chronological order
    for e in events:
        if e["sparsha"] and e["moksha"]:
            assert e["sparsha"] <= e["madhya"] <= e["moksha"], f"event #{e['index']} phases out of order"


def test_indices_are_sequential(events):
    assert [e["index"] for e in events] == list(range(1, len(events) + 1))


def test_engine_is_deterministic():
    assert pe.get_pata_events(use_cache=False) == pe.get_pata_events(use_cache=False)


def test_interp_and_dt_modes_differ_slightly():
    cubic = pe.get_pata_events(use_cache=False, interp="cubic", apply_dt=True)
    linear = pe.get_pata_events(use_cache=False, interp="linear", apply_dt=True)
    # same events, but the sub-day timings should not be byte-identical across interp modes
    assert cubic["count"] == linear["count"]
    assert cubic["events"] != linear["events"]
