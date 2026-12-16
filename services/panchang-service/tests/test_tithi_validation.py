"""Validation checks for direct, longitude-based Tithi calculation."""

from datetime import datetime, timedelta, timezone

import pytest

from core.calculations.tithi import (
    TithiLocation,
    calculate_tithi_at_sunrise,
    sunrise_tithi_from_daily_elongations,
    tithi_number_from_elongation,
)


IST = timezone(timedelta(hours=5, minutes=30))


@pytest.mark.parametrize(
    ("elongation", "expected_tithi"),
    [
        (0.0, 1),
        (11.999999, 1),
        (12.0, 2),
        (179.999999, 15),
        (180.0, 16),
        (359.999999, 30),
        (-1.0, 30),
        (361.0, 1),
    ],
)
def test_tithi_angular_boundaries(elongation: float, expected_tithi: int) -> None:
    assert tithi_number_from_elongation(elongation) == expected_tithi


def test_sunrise_tithi_uses_ist_to_ut_interpolation() -> None:
    """At 05:30 IST, the local sunrise is exactly the source's 00:00 UT sample."""
    assert sunrise_tithi_from_daily_elongations(179.9, 193.0, 5.5) == 15
    assert sunrise_tithi_from_daily_elongations(179.9, 193.0, 6.5) == 16


def test_calculates_shukla_tritiya_from_the_user_example() -> None:
    result = calculate_tithi_at_sunrise(
        sun_longitude_deg=95.2,
        moon_longitude_deg=120.5,
        sunrise=datetime(2026, 10, 18, 5, 55, tzinfo=IST),
        location=TithiLocation(17.385, 78.4867, name="Hyderabad"),
    )

    assert result.elongation_deg == pytest.approx(25.3)
    assert result.tithi_number == 3
    assert result.paksha == "shukla"
    assert result.name == "Tritiya"
    assert result.ends_at_elongation_deg == 36.0


def test_calculates_krishna_dwitiya_across_zero_degrees() -> None:
    result = calculate_tithi_at_sunrise(
        sun_longitude_deg=205.0,
        moon_longitude_deg=45.0,
        sunrise=datetime(2026, 10, 18, 5, 55, tzinfo=IST),
        location=TithiLocation(16.5062, 80.648, name="Rajahmundry"),
    )

    assert result.elongation_deg == pytest.approx(200.0)
    assert result.tithi_number == 17
    assert result.paksha == "krishna"
    assert result.paksha_tithi_number == 2
    assert result.name == "Dwitiya"
    assert result.canonical_id == "tithi.krishna.dwitiya"


def test_requires_aware_sunrise_and_same_known_coordinate_frame() -> None:
    location = TithiLocation(16.5062, 80.648)
    with pytest.raises(ValueError, match="timezone-aware"):
        calculate_tithi_at_sunrise(10, 20, datetime(2026, 1, 1, 6, 0), location)
    with pytest.raises(ValueError, match="longitude_frame"):
        calculate_tithi_at_sunrise(
            10, 20, datetime(2026, 1, 1, 6, 0, tzinfo=timezone.utc), location, longitude_frame="mixed",
        )
