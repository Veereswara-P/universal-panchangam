"""Tithi calculation from Sun/Moon ecliptic longitudes.

TNY is intentionally not used by this module. A Tithi is derived directly from
the Moon-minus-Sun elongation at the supplied instant, normally local sunrise
for the Udaya Tithi used by the Panchangam.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from math import isfinite


TITHI_NAMES = [
    "Padyami", "Vidiya", "Tadiya", "Chavithi", "Panchami",
    "Shasti", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
    "Padyami (K)", "Vidiya (K)", "Tadiya (K)", "Chavithi (K)", "Panchami (K)",
    "Shasti (K)", "Saptami (K)", "Ashtami (K)", "Navami (K)", "Dashami (K)",
    "Ekadashi (K)", "Dwadashi (K)", "Trayodashi (K)", "Chaturdashi (K)", "Amavasya"
]


SHUKLA_TITHI_NAMES = (
    "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
    "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
)
KRISHNA_TITHI_NAMES = (
    "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
    "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya",
)


@dataclass(frozen=True)
class TithiLocation:
    """Observer location retained with a location-sensitive Udaya result."""

    latitude_deg: float
    longitude_deg: float
    elevation_m: float = 0.0
    name: str = "Selected location"

    def __post_init__(self) -> None:
        if not -90.0 <= self.latitude_deg <= 90.0:
            raise ValueError("latitude_deg must be between -90 and 90")
        if not -180.0 <= self.longitude_deg <= 180.0:
            raise ValueError("longitude_deg must be between -180 and 180")


@dataclass(frozen=True)
class TithiResult:
    """The Tithi active at one known instant, normally local sunrise."""

    tithi_number: int
    paksha: str
    paksha_tithi_number: int
    name: str
    canonical_id: str
    elongation_deg: float
    progress: float
    starts_at_elongation_deg: float
    ends_at_elongation_deg: float
    sunrise: datetime
    location: TithiLocation
    longitude_frame: str


def tithi_number_from_elongation(elongation_deg: float) -> int:
    """Return the one-based Tithi number for Moon-minus-Sun elongation.

    The input may be any signed or unwrapped angle. Tithi 1 starts at 0° and
    each following Tithi occupies the next 12°. This helper is intentionally
    independent of labels and source-table parsing so it can be used to
    validate the tabulated TNY events against the 97AYSM longitudes.
    """
    if not isfinite(elongation_deg):
        raise ValueError("elongation_deg must be finite")
    normalized = elongation_deg % 360.0
    return int(normalized // 12.0) + 1


def calculate_tithi_at_sunrise(
    sun_longitude_deg: float,
    moon_longitude_deg: float,
    sunrise: datetime,
    location: TithiLocation,
    *,
    longitude_frame: str = "nirayana",
) -> TithiResult:
    """Calculate the Udaya Tithi from same-frame Sun/Moon longitudes.

    ``sun_longitude_deg`` and ``moon_longitude_deg`` must describe the same
    instant and coordinate frame (both tropical or both nirayana). The
    location and aware sunrise timestamp make the result auditable; neither
    substitutes for calculating the ephemeris longitudes at that location's
    actual sunrise.

    This function does not invent a Tithi end time. That requires an ephemeris
    provider capable of evaluating longitudes at additional instants and a
    root search for ``ends_at_elongation_deg``.
    """
    if not isfinite(sun_longitude_deg) or not isfinite(moon_longitude_deg):
        raise ValueError("Sun and Moon longitudes must be finite")
    if sunrise.tzinfo is None or sunrise.utcoffset() is None:
        raise ValueError("sunrise must be timezone-aware")
    if longitude_frame not in {"nirayana", "tropical"}:
        raise ValueError("longitude_frame must be 'nirayana' or 'tropical'")

    elongation = (moon_longitude_deg - sun_longitude_deg) % 360.0
    tithi_number = tithi_number_from_elongation(elongation)
    paksha_tithi_number = tithi_number if tithi_number <= 15 else tithi_number - 15
    paksha = "shukla" if tithi_number <= 15 else "krishna"
    names = SHUKLA_TITHI_NAMES if paksha == "shukla" else KRISHNA_TITHI_NAMES
    name = names[paksha_tithi_number - 1]
    starts_at = (tithi_number - 1) * 12.0
    ends_at = (tithi_number * 12.0) % 360.0

    return TithiResult(
        tithi_number=tithi_number,
        paksha=paksha,
        paksha_tithi_number=paksha_tithi_number,
        name=name,
        canonical_id=f"tithi.{paksha}.{name.lower()}",
        elongation_deg=elongation,
        progress=(elongation - starts_at) / 12.0,
        starts_at_elongation_deg=starts_at,
        ends_at_elongation_deg=ends_at,
        sunrise=sunrise,
        location=location,
        longitude_frame=longitude_frame,
    )


def sunrise_tithi_from_daily_elongations(
    today_elongation_deg: float,
    tomorrow_elongation_deg: float,
    sunrise_local_hours: float,
    tz_offset_hours: float = 5.5,
) -> int:
    """Estimate the Tithi active at a local sunrise from daily 00:00 UT rows.

    97AYSM is stamped at 00:00 UT. A local sunrise must therefore be
    interpolated at ``(sunrise_local_hours - tz_offset_hours) / 24`` rather than at the raw
    local clock fraction. This is a validation fallback, not an end-time
    solver.
    """
    utc_fraction = max(0.0, min(1.0, (sunrise_local_hours - tz_offset_hours) / 24.0))
    start = today_elongation_deg % 360.0
    forward_motion = (tomorrow_elongation_deg - today_elongation_deg) % 360.0
    return tithi_number_from_elongation(start + forward_motion * utc_fraction)


def get_tithi_name(tithi_no: int) -> str:
    """Returns the Telugu-tradition Tithi name for a given Tithi number (1-30)."""
    return TITHI_NAMES[(tithi_no - 1) % 30]
