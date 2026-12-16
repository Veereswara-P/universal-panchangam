import pytest
from core.calculations.finalised_festivals import (
    load_finalised_festivals,
    get_finalised_festival,
)


def test_finalised_festivals_count():
    data = load_finalised_festivals()
    assert len(data) == 149, f"Expected 149 finalized festivals, found {len(data)}"


def test_canonical_festival_samples():
    assert get_finalised_festival("2027-04-07") == "ఉగాది, వసంత నవరాత్ర ప్రారంభం"
    assert get_finalised_festival("2027-04-08") == "చైత్ర-చంద్రదర్శనం"
    assert get_finalised_festival("2027-04-11") == "శ్రీపంచమి, శ్వేతవరాహకల్పః"
    assert get_finalised_festival("2027-04-14") == "మేష సంక్రమణం ప3.30"
    assert get_finalised_festival("2027-04-15") == "మతత్రయ శ్రీరామనవమి"
    assert get_finalised_festival("2027-04-17") == "మతత్రయ ఏకాదశి"
    assert get_finalised_festival("2027-04-20") == "చైత్ర పూర్ణిమ, వృషభాయనం ప12.49"
    assert get_finalised_festival("2027-05-09") == "అక్షయ తృతీయ"
    assert "గోదావరి పుష్కరముల ప్రారంభం" in (get_finalised_festival("2027-06-21") or "")
    assert "దీపావళి" in (get_finalised_festival("2027-10-29") or "")
    assert "భోగి" in (get_finalised_festival("2028-01-14") or "")
    assert get_finalised_festival("2028-03-27") == "ఉగాది చైత్ర-చంద్రదర్శనం"


def test_out_of_range_festival():
    assert get_finalised_festival("2026-01-01") is None
    assert get_finalised_festival("2029-01-01") is None

