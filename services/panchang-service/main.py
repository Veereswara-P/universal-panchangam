# On Windows dev machines, switch asyncio to SelectorEventLoop before uvicorn
# creates its loop for broad driver/psycopg compatibility (normalized runtime URLs
# target asyncpg, which supports both SelectorEventLoop and ProactorEventLoop).
import sys as _sys
import asyncio as _asyncio
if _sys.platform == "win32":
    _asyncio.set_event_loop_policy(_asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from typing import Any, Dict, Optional
from functools import lru_cache
import math
import os
import logging
from sqlalchemy import select, or_, text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from pydantic import BaseModel

logger = logging.getLogger("panchang-service")

# App Initialization
app = FastAPI(
    title="Panchang Calculation Service",
    description="Core calculation engine for astrological and astronomical queries",
    version="1.0.0"
)

# CORS Configuration for the clients (Next.js / Flutter)
allowed_origins = [o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", "*").split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=allowed_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database Configuration (asyncpg supports both Selector and Proactor loops)
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/astro_db")
DATABASE_URL = (
    DATABASE_URL
    .replace("postgresql+psycopg_async://", "postgresql+asyncpg://")
    .replace("postgresql+psycopg://", "postgresql+asyncpg://")
)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+asyncpg://" + DATABASE_URL[len("postgresql://"):]
engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


def _env_float(
    name: str,
    default: float,
    *,
    min_val: Optional[float] = None,
    max_val: Optional[float] = None,
) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        val = float(raw)
    except ValueError:
        logger.warning("Invalid %s=%r; falling back to default %s", name, raw, default)
        return default
    if not math.isfinite(val) or (min_val is not None and val < min_val) or (max_val is not None and val > max_val):
        logger.warning("Out-of-range %s=%r; falling back to default %s", name, raw, default)
        return default
    return val


# Runtime calculation location (configurable)
SUNRISE_LOCATION_NAME = (os.getenv("PANCHANG_LOCATION_NAME", "Rajahmundry") or "").strip() or "Rajahmundry"
SUNRISE_LAT_DEG = _env_float("PANCHANG_LAT_DEG", 17.00, min_val=-90.0, max_val=90.0)
SUNRISE_LON_DEG = _env_float("PANCHANG_LON_DEG", 81.78, min_val=-180.0, max_val=180.0)

# Source-table context (documented fixed station for MONRS central / TNY family references)
DATASET_REFERENCE_LOCATION_NAME = os.getenv("PANCHANG_DATASET_LOCATION_NAME", "Central India Source Tables")
DATASET_REFERENCE_LAT_DEG = _env_float("PANCHANG_DATASET_LAT_DEG", 23.18)
DATASET_REFERENCE_LON_DEG = _env_float("PANCHANG_DATASET_LON_DEG", 82.50)
TIMEZONE_BASIS = os.getenv("PANCHANG_TIMEZONE_BASIS", "IST (UTC+05:30)")


@lru_cache(maxsize=16)
def _cached_default_tz(lat: float, lon: float, name: str, day_iso: str) -> tuple[float, str]:
    """Cache default server location timezone lookup per calendar day to avoid repeated calls on /health."""
    ref_day = date.fromisoformat(day_iso)
    return resolve_timezone_offset(lat, lon, ref_day, name)


def build_location_context(
    *,
    calculation_lat: Optional[float] = None,
    calculation_lon: Optional[float] = None,
    calculation_name: Optional[str] = None,
    calculation_tz_offset: Optional[float] = None,
    calculation_tz_name: Optional[str] = None,
) -> dict:
    """
    When lat/lon are omitted, uses server defaults (env or built-in SUNRISE_*).
    When provided (e.g. from API query), marks calculation_source as api_query.
    Raises ValueError on half-set coordinates (lat without lon or vice versa).
    """
    if (calculation_lat is None) ^ (calculation_lon is None):
        raise ValueError("calculation_lat and calculation_lon must both be provided or both omitted")

    effective_tz_offset = calculation_tz_offset
    effective_tz_name = calculation_tz_name
    if calculation_lat is None and calculation_lon is None and (effective_tz_offset is None or not effective_tz_name):
        effective_tz_offset, effective_tz_name = _cached_default_tz(
            SUNRISE_LAT_DEG, SUNRISE_LON_DEG, SUNRISE_LOCATION_NAME, date.today().isoformat()
        )

    if effective_tz_offset is not None and effective_tz_name:
        sign = "+" if effective_tz_offset >= 0 else "-"
        hh, mm = divmod(int(round(abs(effective_tz_offset) * 60)), 60)
        tz_basis_display = f"{effective_tz_name} (UTC{sign}{hh:02d}:{mm:02d})"
    else:
        tz_basis_display = TIMEZONE_BASIS
    shared = {
        "source_reference_location": {
            "name": DATASET_REFERENCE_LOCATION_NAME,
            "longitude_east_deg": DATASET_REFERENCE_LON_DEG,
            "latitude_north_deg": DATASET_REFERENCE_LAT_DEG,
        },
        "notes": {
            "ephemeris_streams": "GLONPT/POS/NPLN are ephemeris streams; they are not sunrise tables for a single local station.",
            "tny_family": "TNY files are pre-tabulated Panchang ending-event tables from source almanac datasets.",
            "moonrs_central": "MONRS central rows are fixed-station moonrise/moonset values for the source reference location.",
            "timezone_basis": tz_basis_display,
        },
    }
    if calculation_lat is None and calculation_lon is None:
        return {
            "calculation_source": "server_default",
            "calculation_location": {
                "name": SUNRISE_LOCATION_NAME,
                "longitude_east_deg": SUNRISE_LON_DEG,
                "latitude_north_deg": SUNRISE_LAT_DEG,
                "timezone_offset_hours": effective_tz_offset if effective_tz_offset is not None else 5.5,
                "timezone_name": effective_tz_name or "Asia/Kolkata",
            },
            **shared,
        }
    lon = float(calculation_lon)
    label = (calculation_name or "").strip() or "Selected location"
    return {
        "calculation_source": "api_query",
        "calculation_location": {
            "name": label,
            "longitude_east_deg": lon,
            "latitude_north_deg": float(calculation_lat),
            "timezone_offset_hours": effective_tz_offset if effective_tz_offset is not None else 5.5,
            "timezone_name": effective_tz_name or "Asia/Kolkata",
        },
        **shared,
    }

# Dependency to get DB session
async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

# Basic Health Check (Liveness) & Readiness Check
@app.get("/health")
async def health_check():
    return {
        "status": "online",
        "service": "panchang-service",
        "database": "astro_db",
        "location_context": build_location_context(),
    }


@app.get("/health/ready")
async def readiness_check(db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        logger.warning("Readiness database check failed: %s", exc)
        raise HTTPException(status_code=503, detail="Database not ready")
    return {
        "status": "ready",
        "service": "panchang-service",
        "database": "astro_db",
        "location_context": build_location_context(),
    }

from db.models import (
    Base,
    PosRecord,
    TnyRecord,
    TnyMoonRasiRecord,
    AysmRecord,
    GlonptRecord,
    MoonrsCentralRecord,
    StRecord,
    PataVerdict,
)
from datetime import datetime, timedelta, date
import asyncio
from core.calculations import (
    calculate_sunrise_sunset, get_vara_from_date, compute_karanas_from_tithi, interpolate_karana_hour,
    get_tny_names, hours_to_ghatis, calculate_durmuhurtham_details,
    extract_savana_tny_items,
    calculate_all_day_varjyam_amrita, build_panchanga_events,
    compute_all_transits,
    flatten_transits_for_legacy,
    get_all_calendar_info,
    get_paksha,
    calculate_inauspicious_periods,
    generate_all_panchangam_tables,
    calculate_raja_poojyam_avamana,
    get_finalised_festival,
    resolve_timezone_offset,
    calculate_tarabalam,
    calculate_chandrabalam,
    evaluate_combined_strength,
    calculate_daily_tarabalam_all,
    calculate_daily_chandrabalam_all,
    filter_favourable_dates,
    NAKSHATRA_DATA,
    RASHI_DATA,
)
from core.calculations.ugadi_resolve import (
    UgadiResolution,
    find_candidate_window,
    resolve_ugadi_from_window,
    get_cached_ugadi,
    set_cached_ugadi,
)

from core.pata_engine import get_pata_events, get_pata_series, DEFAULT_DEC_SOURCE
from core.lagna_engine import get_lagna_periods, VALID_METHODS
from core.scraper_engine import (
    list_scraping_sources,
    scrape_panchang_data,
    compare_panchang_data,
    resolve_drik_geoname_id,
    async_get_scraped_cache_db,
    async_save_scraped_cache_db,
    async_prune_expired_scraped_cache_db
)

# Pāta Events API Route (Vyatīpāta / Vaidhṛti / Sāmānya — from Sun & Moon declination)
@app.get("/api/v1/patas")
async def get_patas(
    interp: str = "cubic",
    dt: int = Query(1, ge=0, le=1),
    bimba: int = Query(0, ge=0, le=1),
    topo: int = Query(0, ge=0, le=1),
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    source: str = DEFAULT_DEC_SOURCE,
):
    """
    Return all detected Pāta events across the bundled declination dataset.
    Each event carries its classification (Vyatīpāta / Vaidhṛti / Sāmānya) and
    Sparśa (start) / Madhya (peak) / Mokṣa (end) timings in UT.

    interp: "cubic" (default, smooth Catmull-Rom through the surrounding daily
            points, ~1 min accurate near the solstices) or "linear" (straight-line
            between adjacent days — mistimes the krānti-sāmya by up to ~1h near a
            solstice). Only affects daily-only sources.
    dt: 1 (default) applies ΔT (Moon TT→UT); 0 treats TT and UT as identical.
    bimba: 0 (default) fixed 32' contact tolerance; 1 uses the day's true
           Sun+Moon disc sizes (JPL Horizons angular diameters).
    topo: 0 (default) geocentric; 1 topocentric — diurnal parallax applied for the
          observer at lat/lon (defaults to the server's configured location).
    source: declination dataset — "pos_pdf" (default), "ours_xlsx",
            "horizons_xlsx", "horizons_30min", or "horizons_1min".
    """
    try:
        return get_pata_events(interp=interp, apply_dt=bool(dt), true_bimba=bool(bimba),
                               topo=bool(topo),
                               obs_lat=lat if lat is not None else SUNRISE_LAT_DEG,
                               obs_lon=lon if lon is not None else SUNRISE_LON_DEG,
                               source=source)
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="Pāta declination dataset not available on server.")


@app.get("/api/v1/patas/series")
async def get_patas_series(
    interp: str = "cubic",
    dt: int = Query(1, ge=0, le=1),
    bimba: int = Query(0, ge=0, le=1),
    topo: int = Query(0, ge=0, le=1),
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    source: str = DEFAULT_DEC_SOURCE,
):
    """Raw daily + hourly declination series (for the Author review view)."""
    try:
        return get_pata_series(interp=interp, apply_dt=bool(dt), true_bimba=bool(bimba),
                               topo=bool(topo),
                               obs_lat=lat if lat is not None else SUNRISE_LAT_DEG,
                               obs_lon=lon if lon is not None else SUNRISE_LON_DEG,
                               source=source)
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="Pāta declination dataset not available on server.")


# Pāta Author-review verdicts (persisted authorial sign-off; index = engine's 1-based event no.)
@app.on_event("startup")
async def _ensure_pata_verdicts_table():
    """Create the app-managed pata_verdicts table if missing (only that table — the
    read-only ephemeris tables are left untouched). Guarded so a DB that is not yet
    reachable at startup doesn't crash the app; the endpoints surface it on use."""
    try:
        async with engine.begin() as conn:
            await conn.run_sync(lambda c: Base.metadata.create_all(c, tables=[PataVerdict.__table__]))
    except Exception as exc:
        logger.warning("Skipping startup pata_verdicts table init (DB unavailable): %s", exc)


@app.on_event("shutdown")
async def _shutdown_db_engine():
    await engine.dispose()


class PataVerdictIn(BaseModel):
    status: str = ""
    note: str = ""


@app.get("/api/v1/patas/verify")
async def get_pata_verdicts(db: AsyncSession = Depends(get_db)):
    """All author verdicts as {index: {status, note}} — consumed by the Author-review view."""
    rows = (await db.execute(select(PataVerdict))).scalars().all()
    return {str(r.event_index): {"status": r.status or "", "note": r.note or ""} for r in rows}


@app.put("/api/v1/patas/verify/{index}")
async def put_pata_verdict(index: int, body: PataVerdictIn, db: AsyncSession = Depends(get_db)):
    """Upsert one event's verdict (status + note)."""
    row = await db.get(PataVerdict, index)
    if row is None:
        db.add(PataVerdict(event_index=index, status=body.status, note=body.note))
    else:
        row.status = body.status
        row.note = body.note
    await db.commit()
    return {"ok": True, "index": index}

# Ephemeris API Route
@app.get("/api/v1/ephemeris/{date_str}")
async def get_ephemeris(date_str: str, db: AsyncSession = Depends(get_db)):
    """
    Fetch ephemeris data for a given date (Format: YYYY-MM-DD).
    """
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    # Query the database
    result = await db.execute(
        select(PosRecord).where(PosRecord.date == target_date)
    )
    records = result.scalars().all()

    if not records:
        return {"date": date_str, "records": [], "message": "No data found for this date."}

    # Format the output
    formatted_records = [
        {
            "pno": r.pno,
            "julian_date": r.julian_date,
            "right_ascension_hours": r.ra_decimal_hours,
            "declination_degrees": r.dec_decimal_degrees,
            "distance_au": r.distance_au,
            "transit_time": r.transit_time
        }
        for r in records
    ]

    return {
        "date": date_str,
        "count": len(formatted_records),
        "records": formatted_records
    }

# Tithi, Nakshatra, Yoga (TNY) API Route
@app.get("/api/v1/tny/{date_str}")
async def get_tny(date_str: str, db: AsyncSession = Depends(get_db)):
    """
    Fetch Tithi, Nakshatra, and Yoga ending times for a given date.
    Note: TNY uses date_str matching since the raw data format combines dates.
    """
    # The DB date_str is stored like "2027  Mar 22". We'll query by Julian Date if needed,
    # but since the user provides YYYY-MM-DD, let's use the actual parsed data.
    # Wait, our loader didn't standardize date_str in TNY! It used the raw one. 
    # Let's do a substring match or just parse it. For now, let's match the year and month.
    # Actually, the user can just query by julian_date or we convert YYYY-MM-DD to a standard string.
    # Let's just fetch all and let the client search for now, or match on date_str.
    # A simpler approach: use ILIKE on the date_str.
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        # Trailing space disambiguates "MAR 2 " from "MAR 20"/"MAR 22" — DB stores day unpadded, so do NOT zero-pad here.
        tny_search_str = f"{dt.year} {dt.strftime('%b').upper()} {dt.day} "
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    result = await db.execute(
        select(TnyRecord).where(TnyRecord.date_str.ilike(f"{tny_search_str}%"))
    )
    records = result.scalars().all()

    if not records:
        return {"date": date_str, "message": "No TNY data found for this date."}

    # Return the first matching record (usually one per day)
    r = records[0]
    return {
        "date": date_str,
        "julian_date": r.julian_date,
        "tithis": r.tithis,
        "nakshatras": r.nakshatras,
        "yogas": r.yogas,
        "location_context": build_location_context(),
    }

# Moonrise/Moonset API Route
@app.get("/api/v1/moon/{date_str}")
async def get_moon_times(date_str: str, db: AsyncSession = Depends(get_db)):
    """
    Fetch Moonrise and Moonset times for a given date.
    """
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    result = await db.execute(
        select(MoonrsCentralRecord).where(MoonrsCentralRecord.date == target_date)
    )
    record = result.scalars().first()

    if not record:
        return {"date": date_str, "message": "No moon data found for this date."}

    # Convert minutes back to HH:MM format
    def format_time(mins):
        if mins is None: return None
        h = mins // 60
        m = mins % 60
        return f"{h:02d}:{m:02d}"

    return {
        "date": date_str,
        "rise": format_time(record.rise_mins),
        "set": format_time(record.set_mins),
        "rise_mins": record.rise_mins,
        "set_mins": record.set_mins,
        "location_context": build_location_context(),
    }

# GLONPT (Geocentric Apparent Longitude) API Route
@app.get("/api/v1/glonpt/{date_str}")
async def get_glonpt(date_str: str, db: AsyncSession = Depends(get_db)):
    """Fetch Apparent Longitude and Latitude for a given date."""
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")

    result = await db.execute(select(GlonptRecord).where(GlonptRecord.date == target_date))
    records = result.scalars().all()

    return {
        "date": date_str,
        "records": [
            {
                "pno": r.pno,
                "apparent_longitude_deg": r.apparent_longitude_deg,
                "latitude_deg": r.latitude_deg,
                "varn_deg_per_day": (r.raw_data or {}).get("varn_deg_per_day"),
                "raw_varn": (r.raw_data or {}).get("varn"),
            } for r in records
        ]
    }

# Sidereal Time API Route
@app.get("/api/v1/sidereal/{date_str}")
async def get_sidereal(date_str: str, db: AsyncSession = Depends(get_db)):
    """Fetch daily Sidereal Time and delta values."""
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")

    result = await db.execute(select(StRecord).where(StRecord.date == target_date))
    record = result.scalars().first()
    if not record:
        return {"date": date_str, "message": "No Sidereal Time data found"}

    return {
        "date": date_str,
        "val1_hms": record.val1_hms,
        "delta": record.delta,
        "val2_hms": record.val2_hms
    }

# Lagna (Ascendant) Period API Route — Rasi periods for a date/location, method-toggled
@app.get("/api/v1/lagna")
async def get_lagna(date_str: str, lat: Optional[float] = None, lon: Optional[float] = None,
                    method: str = "analytic", db: AsyncSession = Depends(get_db)):
    """
    Lagna Kalam: how long each Nirayana Rasi holds the ascendant across the given
    UTC calendar day, for an observer at lat/lon (defaults to the server's
    configured location).

    method: "analytic" (default, closed-form GAST/nutation, core/utils/sidereal.py)
            or "skyfield" (JPL/IAU2006 reference-grade cross-check,
            core/skyfield_provider.py — requires the `skyfield` package).

    Note: `paksha` is populated on a best-effort basis from TNY; lunar `masa` is `None`
    because Amanta month naming requires the full Ugadi lookback (`/api/v1/daily-panchang`).
    """
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    if method not in VALID_METHODS:
        raise HTTPException(status_code=400, detail=f"Invalid method. Use one of {VALID_METHODS}")

    if (lat is None) ^ (lon is None):
        raise HTTPException(
            status_code=400,
            detail="Query parameters `lat` and `lon` must both be provided, or both omitted for server default.",
        )

    calc_lat = lat if lat is not None else SUNRISE_LAT_DEG
    calc_lon = lon if lon is not None else SUNRISE_LON_DEG

    tomorrow_date = target_date + timedelta(days=1)
    today_aysm, tomorrow_aysm, sun_record = (
        (await db.execute(select(AysmRecord).where(AysmRecord.date == target_date))).scalars().first(),
        (await db.execute(select(AysmRecord).where(AysmRecord.date == tomorrow_date))).scalars().first(),
        (await db.execute(select(PosRecord).where(PosRecord.date == target_date, PosRecord.pno == 0))).scalars().first(),
    )
    if not today_aysm:
        raise HTTPException(status_code=404, detail=f"No ayanamsha data found for {date_str}. Ensure date is in range 2027-2028.")

    try:
        periods = get_lagna_periods(target_date, calc_lat, calc_lon, today_aysm.coord_1_deg, method=method)
    except ModuleNotFoundError:
        raise HTTPException(status_code=503, detail="skyfield is not installed on this server; method='analytic' is always available.")

    # anchor_rasi_no: the Sun's own Nirayana Rasi at THIS DAY'S SUNRISE — the Lagna
    # at sunrise is, by definition, the Sun's own ecliptic position at that instant
    # (the Sun is the body rising), so this is a direct lookup/interpolation, not a
    # search through `periods`. It changes only at Sankranti (~monthly), and needs
    # the sunrise instant specifically (not midnight) to land correctly on the
    # Sankranti day itself, where the old/new Rasi is only correct before/after the
    # exact transition — same reasoning CLAUDE.md's ayanamsha-validation phase uses.
    anchor_rasi_no = None
    if sun_record and tomorrow_aysm:
        lagna_tz, _ = resolve_timezone_offset(calc_lat, calc_lon, target_date)
        sun_times = calculate_sunrise_sunset(
            sun_record.dec_decimal_degrees, sun_record.transit_time,
            latitude_deg=calc_lat, longitude_deg=calc_lon,
            tz_offset_hours=lagna_tz,
        )
        sr_parts = sun_times["sunrise"].split(":")
        sunrise_h = int(sr_parts[0]) + int(sr_parts[1]) / 60.0
        # AysmRecord.coord_3_deg is already Nirayana (verified against the DB: it sits
        # at ~335 deg at the actual tropical equinox and crosses 0 exactly at Mesha
        # Sankranti) despite being called "Sun tropical longitude" elsewhere in this
        # codebase (main.py's daily-panchang, ugadi_resolve.py, calendar_systems.py) —
        # so no further ayanamsha subtraction here.
        d_today, d_tmrw = today_aysm.coord_3_deg, tomorrow_aysm.coord_3_deg
        if d_tmrw < d_today:
            d_tmrw += 360.0
        ut_frac = max(0.0, min(1.0, (sunrise_h - lagna_tz) / 24.0))
        sun_nir_at_sunrise = (d_today + ut_frac * (d_tmrw - d_today)) % 360.0
        anchor_rasi_no = int(sun_nir_at_sunrise // 30.0) % 12

    # Best-effort paksha lookup for table grouping headers (lunar masa requires Ugadi lookback)
    masa, paksha = None, None
    try:
        # Trailing space disambiguates unpadded day ("MAR 2 " vs "MAR 20 ")
        tny_search_str = f"{target_date.year} {target_date.strftime('%b').upper()} {target_date.day} "
        tny_res = await db.execute(select(TnyRecord).where(TnyRecord.date_str.ilike(f"{tny_search_str}%")))
        tny_rec = tny_res.scalars().first()
        if tny_rec and tny_rec.tithis:
            first_tithi = tny_rec.tithis[0] if isinstance(tny_rec.tithis[0], dict) else None
            if first_tithi and first_tithi.get("no") is not None:
                paksha = get_paksha(int(first_tithi["no"]))
    except Exception:
        logger.warning("Best-effort paksha lookup failed for %s", date_str, exc_info=True)

    return {
        "date": date_str,
        "method": method,
        "ayanamsha_deg": today_aysm.coord_1_deg,
        "anchor_rasi_no": anchor_rasi_no,
        "masa": masa,
        "paksha": paksha,
        "lagna_periods": periods,
        "location_context": build_location_context(calculation_lat=lat, calculation_lon=lon) if lat is not None else build_location_context(),
    }


@app.get("/api/v1/sun-times")
async def get_sun_times(
    db: AsyncSession = Depends(get_db),
    lat: Optional[float] = Query(default=None, ge=-90, le=90, description="Observer latitude (°N positive)"),
    lon: Optional[float] = Query(default=None, ge=-180, le=180, description="Observer longitude (°E positive)"),
    location_name: Optional[str] = Query(default=None, max_length=160, description="Display label for the selected place"),
    from_date: Optional[str] = Query(default=None, alias="from", description="Start date YYYY-MM-DD (inclusive)"),
    to_date: Optional[str] = Query(default=None, alias="to", description="End date YYYY-MM-DD (inclusive)"),
    refraction_arcmin: float = Query(default=34.0, ge=0, le=120, description="Atmospheric refraction in arcminutes"),
    semi_diameter_arcmin: float = Query(default=16.0, ge=0, le=60, description="Solar semi-diameter in arcminutes"),
):
    """
    Complete list of sunrise / sunset (and Dina Pramāṇam) for every day in the
    ephemeris, computed for the observer location. One row per date.

    Sunrise/sunset are derived from the Sun's declination + transit
    (`pos_ephemeris`, pno=0) via the same geometry as `/daily-panchang`.
    Default observer location comes from server env; pass `lat`+`lon` to override.
    Optional `from`/`to` (YYYY-MM-DD) restrict the range.
    """
    if (lat is None) ^ (lon is None):
        raise HTTPException(
            status_code=400,
            detail="Query parameters `lat` and `lon` must both be provided, or both omitted for server default.",
        )

    calc_lat = lat if lat is not None else SUNRISE_LAT_DEG
    calc_lon = lon if lon is not None else SUNRISE_LON_DEG

    def _parse(name: str, raw: Optional[str]) -> Optional[date]:
        if raw is None:
            return None
        try:
            return datetime.strptime(raw, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid `{name}` date. Use YYYY-MM-DD")

    start, end = _parse("from", from_date), _parse("to", to_date)
    if start and end and start > end:
        raise HTTPException(status_code=400, detail="`from` must be on or before `to`.")

    stmt = select(PosRecord).where(PosRecord.pno == 0)
    if start:
        stmt = stmt.where(PosRecord.date >= start)
    if end:
        stmt = stmt.where(PosRecord.date <= end)
    stmt = stmt.order_by(PosRecord.date)

    records = (await db.execute(stmt)).scalars().all()

    rows = []
    ref_tz_date = start or (records[0].date if records and records[0].date else None) or date.today()
    base_tz, base_tz_name = resolve_timezone_offset(calc_lat, calc_lon, ref_tz_date, location_name)
    for rec in records:
        if rec.date is None or rec.dec_decimal_degrees is None:
            continue
        row_tz, _ = resolve_timezone_offset(calc_lat, calc_lon, rec.date, location_name)
        times = calculate_sunrise_sunset(
            rec.dec_decimal_degrees, rec.transit_time,
            latitude_deg=calc_lat, longitude_deg=calc_lon,
            refraction_arcmin=refraction_arcmin,
            semi_diameter_arcmin=semi_diameter_arcmin,
            tz_offset_hours=row_tz,
        )
        rows.append({
            "date": rec.date.isoformat(),
            "sunrise": times["sunrise"],
            "sunset": times["sunset"],
            "dina_pramanam": times["dina_pramanam"],
        })

    return {
        "count": len(rows),
        "from": start.isoformat() if start else (rows[0]["date"] if rows else None),
        "to": end.isoformat() if end else (rows[-1]["date"] if rows else None),
        "rows": rows,
        "location_context": build_location_context(
            calculation_lat=lat, calculation_lon=lon, calculation_name=location_name,
            calculation_tz_offset=base_tz, calculation_tz_name=base_tz_name,
        ) if lat is not None else build_location_context(
            calculation_tz_offset=base_tz, calculation_tz_name=base_tz_name,
        ),
    }


# Phase 1: Complete Daily Panchangam API Route
@app.get("/api/v1/daily-panchang/{date_str}")
async def get_daily_panchang(
    date_str: str,
    db: AsyncSession = Depends(get_db),
    lat: Optional[float] = Query(default=None, ge=-90, le=90, description="Observer latitude (°N positive)"),
    lon: Optional[float] = Query(default=None, ge=-180, le=180, description="Observer longitude (°E positive)"),
    location_name: Optional[str] = Query(default=None, max_length=160, description="Display label for the selected place"),
    tz_offset: Optional[float] = Query(default=None, ge=-12.0, le=14.0, description="Observer timezone offset in hours from UTC (e.g. +5.5 for IST, -4.0 for EDT)"),
    refraction_arcmin: float = Query(default=34.0, ge=0, le=120, description="Atmospheric refraction in arcminutes"),
    semi_diameter_arcmin: float = Query(default=16.0, ge=0, le=60, description="Solar semi-diameter in arcminutes"),
    sunrise_mode: Optional[str] = Query(default=None, description="Sunrise geometry option: 'edge' (Upper Limb 16') or 'middle' (Center 0')"),
):
    """
    Combines mathematical calculations with database records to output the 
    five limbs of the Panchangam plus sunrise/sunset for the observer location.

    Default observer location comes from server env (`PANCHANG_LAT_DEG` / `PANCHANG_LON_DEG`).
    Pass `lat` and `lon` together to override from the client (e.g. UI picker).
    Timezone offset is dynamically resolved worldwide based on coordinates/location or explicit `tz_offset`.
    """
    if not isinstance(refraction_arcmin, (int, float)):
        refraction_arcmin = 34.0
    if not isinstance(semi_diameter_arcmin, (int, float)):
        semi_diameter_arcmin = 16.0
    if not isinstance(lat, (int, float)):
        lat = None
    if not isinstance(lon, (int, float)):
        lon = None
    if not isinstance(location_name, str):
        location_name = None
    if not isinstance(tz_offset, (int, float)):
        tz_offset = None

    if sunrise_mode not in (None, "edge", "middle"):
        raise HTTPException(status_code=400, detail="sunrise_mode must be 'edge' or 'middle'")

    if sunrise_mode == "middle":
        semi_diameter_arcmin = 0.0

    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        # Trailing space disambiguates "MAR 2 " from "MAR 20"/"MAR 22" — DB stores day unpadded, so do NOT zero-pad here.
        search_str = f"{dt.year} {dt.strftime('%b').upper()} {dt.day} "
        target_date = dt.date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    if (lat is None) ^ (lon is None):
        raise HTTPException(
            status_code=400,
            detail="Query parameters `lat` and `lon` must both be provided, or both omitted for server default.",
        )

    if lat is not None and lon is not None:
        calc_lat, calc_lon = lat, lon
        calc_tz_offset, calc_tz_name = resolve_timezone_offset(
            calc_lat, calc_lon, target_date, location_name, explicit_tz_offset=tz_offset
        )
        location_ctx = build_location_context(
            calculation_lat=calc_lat,
            calculation_lon=calc_lon,
            calculation_name=location_name,
            calculation_tz_offset=calc_tz_offset,
            calculation_tz_name=calc_tz_name,
        )
    else:
        calc_lat, calc_lon = SUNRISE_LAT_DEG, SUNRISE_LON_DEG
        calc_tz_offset, calc_tz_name = resolve_timezone_offset(
            calc_lat, calc_lon, target_date, SUNRISE_LOCATION_NAME, explicit_tz_offset=tz_offset
        )
        location_ctx = build_location_context(
            calculation_tz_offset=calc_tz_offset,
            calculation_tz_name=calc_tz_name,
        )

    # 0. Run all DB queries sequentially (AsyncSession does not allow concurrent ops)
    yesterday = dt - timedelta(days=1)
    two_days_ago = target_date - timedelta(days=2)
    tomorrow_date = target_date + timedelta(days=1)
    day_after_date = target_date + timedelta(days=2)
    glonpt_history_start = target_date - timedelta(days=45)
    y2_search_str = f"{two_days_ago.year} {two_days_ago.strftime('%b').upper()} {two_days_ago.day} "
    y_search_str = f"{yesterday.year} {yesterday.strftime('%b').upper()} {yesterday.day} "
    t_search_str = f"{tomorrow_date.year} {tomorrow_date.strftime('%b').upper()} {tomorrow_date.day} "
    t2_search_str = f"{day_after_date.year} {day_after_date.strftime('%b').upper()} {day_after_date.day} "

    sun_records_result = await db.execute(
        select(PosRecord).where(PosRecord.date.in_([target_date, tomorrow_date]), PosRecord.pno == 0)
    )
    sun_records = sun_records_result.scalars().all()
    sun_record = next((r for r in sun_records if r.date == target_date), None)
    sun_record_tomorrow = next((r for r in sun_records if r.date == tomorrow_date), None)

    tny_records_result = await db.execute(
        select(TnyRecord).where(
            or_(
                TnyRecord.date_str.ilike(f"{search_str}%"),
                TnyRecord.date_str.ilike(f"{y_search_str}%"),
                TnyRecord.date_str.ilike(f"{t_search_str}%"),
                TnyRecord.date_str.ilike(f"{y2_search_str}%"),
                TnyRecord.date_str.ilike(f"{t2_search_str}%"),
            )
        )
    )
    tny_records = tny_records_result.scalars().all()
    tny_record = next((r for r in tny_records if r.date_str.upper().startswith(search_str.upper())), None)
    y_tny_record = next((r for r in tny_records if r.date_str.upper().startswith(y_search_str.upper())), None)
    t_tny_record = next((r for r in tny_records if r.date_str.upper().startswith(t_search_str.upper())), None)
    y2_tny_record = next((r for r in tny_records if r.date_str.upper().startswith(y2_search_str.upper())), None)
    t2_tny_record = next((r for r in tny_records if r.date_str.upper().startswith(t2_search_str.upper())), None)

    aysm_start = target_date - timedelta(days=400)
    # +35d lookahead (not just +1d) so an Adhika Masa interval containing
    # target_date can be resolved by peeking at the following interval's own
    # Sankranti count — see amanta_masa_with_adhika_kshaya's docstring.
    aysm_end = target_date + timedelta(days=35)
    aysm_rows = (await db.execute(
        select(AysmRecord)
        .where(AysmRecord.date >= aysm_start)
        .where(AysmRecord.date <= aysm_end)
        .order_by(AysmRecord.date)
    )).scalars().all()
    aysm_by_date = {r.date: r for r in aysm_rows}
    today_aysm = aysm_by_date.get(target_date)
    tomorrow_aysm = aysm_by_date.get(tomorrow_date)

    glonpt_rows = (await db.execute(
        select(GlonptRecord)
        .where(GlonptRecord.date >= glonpt_history_start)
        .where(GlonptRecord.date <= day_after_date)
        .where(GlonptRecord.pno.in_([0, 1, 2, 4, 5, 6, 7, 8, 9]))
    )).scalars().all()

    if not sun_record or not tny_record:
        return {"date": date_str, "message": f"No data found for {date_str}. Ensure date is in range 2027-2040."}

    # 0. Time formatting helper for Vedic Day
    def format_vedic_time(h_float, base_date_str):
        if not isinstance(h_float, (int, float)) or h_float != h_float:  # NaN check
            return "—"
        # Clamp to reasonable range; negative hours (boundary before midnight) → shift forward
        day_offset = 0
        val = h_float
        if val < 0:
            # e.g. -0.5 h → previous day 23:30 — treat as post-midnight of base date
            val += 24.0
            day_offset = -1
        h = int(val)
        m = int(round((val - h) * 60))
        if m == 60:
            h += 1; m = 0
        display_date = ""
        if h >= 24:
            h -= 24
            day_offset += 1
        if day_offset != 0:
            dt = datetime.strptime(base_date_str, "%Y-%m-%d") + timedelta(days=day_offset)
            display_date = f", {dt.strftime('%b %d')}"
        suffix = "AM" if h < 12 else "PM"
        h12 = h % 12 or 12
        return f"{h12:02d}:{m:02d} {suffix}{display_date}"

    # 1. Sunrise, Sunset, Dina Pramanam
    sun_times = calculate_sunrise_sunset(
        sun_record.dec_decimal_degrees,
        sun_record.transit_time,
        latitude_deg=calc_lat,
        longitude_deg=calc_lon,
        refraction_arcmin=refraction_arcmin,
        semi_diameter_arcmin=semi_diameter_arcmin,
        tz_offset_hours=calc_tz_offset,
    )
    
    # 2. Vara — use Python date directly to avoid JD noon-offset bug
    vara = get_vara_from_date(target_date)

    sr_parts   = sun_times['sunrise'].split(':')
    sunrise_h  = int(sr_parts[0]) + int(sr_parts[1]) / 60.0

    # Tomorrow's sunrise for accurate Vedic day windowing (Sāvana TNY boundaries, Shesha/Continuation, Tuesday night Durmuhurtham)
    _next_sr = None
    _next_sr_dec = None
    _next_tz_name = calc_tz_name
    _obs_name = (location_name or "").strip() or SUNRISE_LOCATION_NAME
    if sun_record_tomorrow:
        _next_tz_offset, _next_tz_name = resolve_timezone_offset(
            calc_lat, calc_lon, tomorrow_date, _obs_name, explicit_tz_offset=tz_offset
        )
        _next_sun = calculate_sunrise_sunset(
            sun_record_tomorrow.dec_decimal_degrees,
            sun_record_tomorrow.transit_time,
            latitude_deg=calc_lat,
            longitude_deg=calc_lon,
            refraction_arcmin=refraction_arcmin,
            semi_diameter_arcmin=semi_diameter_arcmin,
            tz_offset_hours=_next_tz_offset,
        )
        _next_sr = _next_sun["sunrise"]
        _next_sr_dec = _next_sun["sunrise_decimal"]

    if _next_sr:
        _ns_parts = _next_sr.split(':')
        next_sunrise_h = int(_ns_parts[0]) + int(_ns_parts[1]) / 60.0
    else:
        next_sunrise_h = sunrise_h

    def _aysm_sunrise_tithi_no() -> Optional[int]:
        if not today_aysm or not tomorrow_aysm:
            logger.warning("Insufficient AYSM data to compute sunrise tithi for %s", date_str)
            return None
        d_today_ = (today_aysm.coord_2_deg - today_aysm.coord_3_deg) % 360.0
        d_tmrw_ = (tomorrow_aysm.coord_2_deg - tomorrow_aysm.coord_3_deg) % 360.0
        if d_tmrw_ < d_today_:
            d_tmrw_ += 360.0
        ut_frac_ = max(0.0, min(1.0, (sunrise_h - calc_tz_offset) / 24.0))
        d_sunrise = (d_today_ + ut_frac_ * (d_tmrw_ - d_today_)) % 360.0
        return int(d_sunrise // 12.0) + 1

    # 3. Tithi, Nakshatra, Yoga (Sāvana-day windowed from verbatim TNY tables)
    def _tny_map(attr: str) -> dict[int, list | None]:
        return {
            -2: getattr(y2_tny_record, attr, None) if y2_tny_record else None,
            -1: getattr(y_tny_record, attr, None) if y_tny_record else None,
            0: getattr(tny_record, attr, None),
            1: getattr(t_tny_record, attr, None) if t_tny_record else None,
            2: getattr(t2_tny_record, attr, None) if t2_tny_record else None,
        }

    tithis, _, _ = extract_savana_tny_items(
        _tny_map("tithis"),
        sunrise_h,
        next_sunrise_h,
        cycle_len=30,
        fallback_sunrise_no=None,
    )
    # Only use AYSM angular fallback when no Tithi boundary falls inside today's Sāvana window
    if tithis and tithis[0].get("is_ahoratram"):
        aysm_tithi_no = _aysm_sunrise_tithi_no()
        if aysm_tithi_no is not None and aysm_tithi_no != tithis[0]["no"]:
            tithis = [{
                "no": aysm_tithi_no,
                "ends_today": False,
                "is_ahoratram": True,
                "h": None,
                "m": None,
            }]
    elif not tithis:
        aysm_tithi_no = _aysm_sunrise_tithi_no()
        if aysm_tithi_no is not None:
            tithis = [{
                "no": aysm_tithi_no,
                "ends_today": False,
                "is_ahoratram": True,
                "h": None,
                "m": None,
            }]

    first_tithi_no = int(tithis[0]["no"]) if tithis and tithis[0].get("no") is not None else _aysm_sunrise_tithi_no()

    nakshatras, nak_prior, nak_next = extract_savana_tny_items(
        _tny_map("nakshatras"),
        sunrise_h,
        next_sunrise_h,
        cycle_len=27,
    )
    yogas, _, _ = extract_savana_tny_items(
        _tny_map("yogas"),
        sunrise_h,
        next_sunrise_h,
        cycle_len=27,
    )

    karanas = []
    
    if tithis and len(tithis) > 0 and today_aysm:
        # AYSM records: coord_1=Ayanamsa, coord_2=Moon long, coord_3=Sun long
        # Moon-Sun difference in degrees (increases ~12°/Tithi)
        d_today = (today_aysm.coord_2_deg - today_aysm.coord_3_deg) % 360.0
        d_tmrw  = (tomorrow_aysm.coord_2_deg - tomorrow_aysm.coord_3_deg) % 360.0 if tomorrow_aysm else d_today + 13.0
        if d_tmrw < d_today:
            d_tmrw += 360.0

        added_karanas = set()
        for t in tithis:
            if not isinstance(t, dict):
                continue
            t_num = t.get('no', 1)
            
            # To get accurate Karanas for the current Vedic Day, we check the tithi and the NEXT tithi.
            tithis_to_check = [t_num]
            if t_num < 30: tithis_to_check.append(t_num + 1)
            else: tithis_to_check.append(1)

            for num in tithis_to_check:
                k_names = compute_karanas_from_tithi(num)
                # K1 boundary
                k1_target = (num - 1) * 12 + 6
                k1_h = interpolate_karana_hour(k1_target, d_today, d_tmrw)
                # K2 boundary
                k2_target = num * 12
                k2_h = interpolate_karana_hour(k2_target, d_today, d_tmrw)

                # Filter by Vedic day: end time must be within [sunrise_h, sunrise_h + 24)
                if k1_h is not None and sunrise_h <= k1_h < sunrise_h + 24 and f"{k_names['karana_1']}_{k1_h}" not in added_karanas:
                    karanas.append({
                        "name":     k_names["karana_1"],
                        "end_time": format_vedic_time(k1_h, date_str)
                    })
                    added_karanas.add(f"{k_names['karana_1']}_{k1_h}")

                if k2_h is not None and sunrise_h <= k2_h < sunrise_h + 24 and f"{k_names['karana_2']}_{k2_h}" not in added_karanas:
                    karanas.append({
                        "name":     k_names["karana_2"],
                        "end_time": format_vedic_time(k2_h, date_str)
                    })
                    added_karanas.add(f"{k_names['karana_2']}_{k2_h}")
            # (process all tithis; each may contribute karana boundaries within the vedic day)

    if not karanas and today_aysm:
        d_today = (today_aysm.coord_2_deg - today_aysm.coord_3_deg) % 360.0
        t_cur = int(d_today / 12.0) + 1
        k_names = compute_karanas_from_tithi(t_cur)
        k_name = k_names["karana_1"] if (d_today % 12.0) < 6.0 else k_names["karana_2"]
        karanas.append({
            "name": k_name,
            "end_time": "పూర్తి",
            "is_ahoratram": True,
            "ends_today": False,
        })

    # 4. Names for Tithi, Nakshatra, Yoga (Optimized conversion)
    # VEDIC DAY = Sunrise → next Sunrise (not midnight → midnight)
    def process_tny(records, type_key):
        for r in records:
            if isinstance(r, dict):
                no  = r.get('no', 1)
                r.update(get_tny_names(**{f"{type_key}_no": no}))
                if r.get('is_ahoratram') or not r.get('ends_today', True):
                    r['ghatis'] = "60.00.00"
                    r['end_time'] = "పూర్తి"
                    continue
                r_h = r.get('h', 0) + (r.get('m', 0) / 60.0)
                # Post-midnight events are still part of today's Vedic day
                if r_h < sunrise_h:
                    r_h += 24.0
                r['ghatis'] = hours_to_ghatis(r_h - sunrise_h)
                r['end_time'] = format_vedic_time(r_h, date_str)

    process_tny(tithis, "tithi")
    process_tny(nakshatras, "nakshatra")
    process_tny(yogas, "yoga")

    # 5. Muhurthams & Auspicious Periods (using _next_sr computed above)
    canonical_date_str = target_date.isoformat()
    durmuhurtham_details = calculate_durmuhurtham_details(
        sun_times['sunrise'],
        vara,
        sun_times['dina_hours'],
        canonical_date_str,
        sunset_str=sun_times['sunset'],
        next_sunrise_str=_next_sr,
        sunrise_decimal=sun_times['sunrise_decimal'],
        sunset_decimal=sun_times['sunset_decimal'],
        next_sunrise_decimal=_next_sr_dec,
        require_night_bounds=bool(sun_record_tomorrow),
        timezone_name=calc_tz_name,
        next_sunrise_timezone_name=_next_tz_name,
        location_name=_obs_name,
    )
    if durmuhurtham_details["omitted_periods"]:
        logger.warning(
            "Partial Durmuhurtham calculation for %s: omitted %s",
            canonical_date_str,
            durmuhurtham_details["omitted_periods"],
        )
    durmuhurthams = durmuhurtham_details["formatted"]

    inauspicious_periods = calculate_inauspicious_periods(
        sun_times['sunrise'],
        sun_times['sunset'],
        vara,
        date_str
    )

    # Varjyam & Amrita for ALL nakshatras occurring today
    y_last_nak = nak_prior
    if not y_last_nak and tny_record and tny_record.julian_date is not None:
        prev_tnys = (await db.execute(
            select(TnyRecord)
            .where(TnyRecord.julian_date < tny_record.julian_date)
            .where(TnyRecord.julian_date >= tny_record.julian_date - 4.0)
            .order_by(TnyRecord.julian_date.desc())
        )).scalars().all()
        for pt in prev_tnys:
            if pt.nakshatras and len(pt.nakshatras) > 0:
                day_diff = round(tny_record.julian_date - pt.julian_date)
                raw_prior = pt.nakshatras[-1]
                y_last_nak = {
                    'no': raw_prior.get('no'),
                    'h': raw_prior.get('h', 0) - (day_diff - 1) * 24.0,
                    'm': raw_prior.get('m', 0),
                }
                break

    t_first_nak = nak_next
    if not t_first_nak and tny_record and tny_record.julian_date is not None:
        next_tnys = (await db.execute(
            select(TnyRecord)
            .where(TnyRecord.julian_date > tny_record.julian_date)
            .where(TnyRecord.julian_date <= tny_record.julian_date + 4.0)
            .order_by(TnyRecord.julian_date.asc())
        )).scalars().all()
        for nt in next_tnys:
            if nt.nakshatras and len(nt.nakshatras) > 0:
                day_diff = round(nt.julian_date - tny_record.julian_date)
                raw_next = nt.nakshatras[0]
                t_first_nak = {
                    'no': raw_next.get('no'),
                    'h': raw_next.get('h', 0) + (day_diff - 1) * 24.0,
                    'm': raw_next.get('m', 0),
                }
                break

    try:
        auspicious_list = calculate_all_day_varjyam_amrita(nakshatras, y_last_nak, date_str, t_first_nak, strict=True)
    except ValueError as e:
        logger.warning(f"Varjyam calculation notice for {date_str}: {e}")
        auspicious_list = calculate_all_day_varjyam_amrita(nakshatras, y_last_nak, date_str, t_first_nak, strict=False)

    panchanga_events = build_panchanga_events(auspicious_list, sun_times['sunrise'], _next_sr, date_str=date_str)

    # 6. Ravi Bhukti — Sun's daily motion in degrees°minutes'seconds"
    def decimal_to_dms(deg: float) -> str:
        d = int(deg)
        m = int((deg - d) * 60)
        s = int(((deg - d) * 60 - m) * 60)
        return f"{d}\u00b0{m:02d}'{s:02d}\""
    if tomorrow_aysm and today_aysm:
        raw_bhukti = (tomorrow_aysm.coord_3_deg - today_aysm.coord_3_deg) % 360
        ravi_bhukti = decimal_to_dms(raw_bhukti)
    else:
        ravi_bhukti = "0\u00b058'10\""  # standard ~0.9856\u00b0

    # 7. Planetary Transits (sunrise positions + nakshatra/pada crossings)
    _ay = today_aysm.coord_1_deg if today_aysm else None
    # Moon's rāśi at sunrise from the TNY moon-rāśi transits: the most recent
    # ingress (rasi_no not null) on or before this Vedic day.
    moon_rasi_no = None
    if tny_record and tny_record.julian_date is not None:
        moon_rasi_no = (await db.execute(
            select(TnyMoonRasiRecord.rasi_no)
            .where(TnyMoonRasiRecord.rasi_no.isnot(None))
            .where(TnyMoonRasiRecord.julian_date <= tny_record.julian_date)
            .order_by(TnyMoonRasiRecord.julian_date.desc())
            .limit(1)
        )).scalar_one_or_none()

    planetary_transits = compute_all_transits(
        glonpt_rows,
        target_date,
        tomorrow_date,
        sun_times["sunrise"],
        date_str,
        ayanamsa_deg=_ay,
        next_sunrise_str=_next_sr,
        day_after_date=day_after_date,
        moon_rasi_no=moon_rasi_no,
        # 97AYSM coord_2 = Moon nirāyaṇa longitude → full Moon position at sunrise
        moon_nir_today=(today_aysm.coord_2_deg if today_aysm else None),
        moon_nir_tomorrow=(tomorrow_aysm.coord_2_deg if tomorrow_aysm else None),
        # full JD (00:00 UT) for the mean lunar node (Rāhu/Ketu)
        julian_date=(today_aysm.julian_date if today_aysm else None),
        tz_offset_hours=calc_tz_offset,
    )
    transits = flatten_transits_for_legacy(planetary_transits)

    # 8. Multi-calendar systems (Ugādhi resolved from ephemeris, sunrise tithi)
    # coord_3 = Sun longitude (verified: Sun moves ~1°/day)
    sun_tropical_long = today_aysm.coord_3_deg if today_aysm else 0.0

    async def resolve_ugadi_for_year(year: int) -> UgadiResolution:
        use_ugadi_cache = (
            tz_offset is None
            and refraction_arcmin == 34.0
            and semi_diameter_arcmin == 16.0
        )
        if use_ugadi_cache:
            cached = get_cached_ugadi(year, calc_lat, calc_lon)
            if cached is not None:
                return cached
        year_dates = [d for d in aysm_by_date.keys() if d.year == year]
        if not year_dates:
            return UgadiResolution(None, "no_aysm_rows_for_year")
        latest_in_year = max(year_dates)
        window = find_candidate_window(latest_in_year, aysm_by_date)
        if not window:
            res = UgadiResolution(None, "no_candidate_window")
        else:
            pos_rows = (await db.execute(
                select(PosRecord)
                .where(PosRecord.date.in_(window))
                .where(PosRecord.pno == 0)
            )).scalars().all()
            pos_by_date = {r.date: r for r in pos_rows}

            def sunrise_provider(day: date) -> float | None:
                rec = pos_by_date.get(day)
                if not rec:
                    return None
                day_tz_offset, _ = resolve_timezone_offset(
                    calc_lat,
                    calc_lon,
                    day,
                    (location_name or "").strip() or SUNRISE_LOCATION_NAME,
                    explicit_tz_offset=tz_offset,
                )
                times = calculate_sunrise_sunset(
                    rec.dec_decimal_degrees,
                    rec.transit_time,
                    latitude_deg=calc_lat,
                    longitude_deg=calc_lon,
                    refraction_arcmin=refraction_arcmin,
                    semi_diameter_arcmin=semi_diameter_arcmin,
                    tz_offset_hours=day_tz_offset,
                )
                return times.get("sunrise_decimal")

            res = resolve_ugadi_from_window(latest_in_year, window, aysm_by_date, sunrise_provider)
        if use_ugadi_cache and latest_in_year >= date(year, 5, 15):
            set_cached_ugadi(year, calc_lat, calc_lon, res)
        return res

    ugadi_res = await resolve_ugadi_for_year(target_date.year)
    if not ugadi_res.ugadi_date or ugadi_res.ugadi_date > target_date:
        prev_res = await resolve_ugadi_for_year(target_date.year - 1)
        if prev_res.ugadi_date:
            ugadi_res = prev_res

    ugadi_dt = ugadi_res.ugadi_date
    ugadi_note = ugadi_res.note

    # TNY rows from Ugādhi through this date — drive amānta lunar māsa (Śukla Pratipadā→Amāvāsyā).
    tny_chain_payload: list[dict] = []
    if ugadi_dt and tny_record.julian_date is not None:
        ug_pat = f"{ugadi_dt.year} {ugadi_dt.strftime('%b').upper()} {ugadi_dt.day} "
        ug_rec = (await db.execute(
            select(TnyRecord).where(TnyRecord.date_str.ilike(f"{ug_pat}%"))
        )).scalars().first()
        if ug_rec and ug_rec.julian_date is not None:
            lo = min(float(ug_rec.julian_date), float(tny_record.julian_date)) - 1.0
            hi = max(float(ug_rec.julian_date), float(tny_record.julian_date)) + 1.0
            chain_rows = (await db.execute(
                select(TnyRecord)
                .where(TnyRecord.julian_date >= lo)
                .where(TnyRecord.julian_date <= hi)
                .order_by(TnyRecord.julian_date)
            )).scalars().all()
            tny_chain_payload = [
                {"julian_date": r.julian_date, "date_str": r.date_str, "tithis": r.tithis}
                for r in chain_rows
            ]

    # AYSM has no gaps (unlike TNY's ~16 empty-tithis dates), so the amanta month
    # count derived from it can't silently under-count a Tithi 30->1 transition —
    # see amanta_month_index_from_aysm's docstring.
    moon_sun_diff_by_date = {d: (r.coord_2_deg - r.coord_3_deg) % 360.0 for d, r in aysm_by_date.items()}
    sun_nirayana_by_date = {d: r.coord_3_deg % 360.0 for d, r in aysm_by_date.items()}

    calendar_info = get_all_calendar_info(
        target_date,
        sun_record.julian_date,
        sun_tropical_long,
        first_tithi_no,
        tny_chain=tny_chain_payload or None,
        ugadi_date=ugadi_dt,
        ugadi_note=ugadi_note,
        moon_sun_diff_by_date=moon_sun_diff_by_date,
        sun_nirayana_by_date=sun_nirayana_by_date,
    )

    festivals_list = []
    finalised_fest = get_finalised_festival(date_str)
    if finalised_fest:
        festivals_list.append(finalised_fest)
    else:
        masa_te = calendar_info.get("masa_te", calendar_info["masa"])
        if calendar_info.get("ugadi_date") == date_str or (calendar_info["masa"] == "Chaitra" and first_tithi_no == 1):
            festivals_list.append("ఉగాది, వసంత నవరాత్రులు")
        elif calendar_info["masa"] == "Chaitra" and first_tithi_no == 9:
            festivals_list.append("శ్రీరామ నవమి")
        elif calendar_info["masa"] == "Vaishakha" and first_tithi_no == 3:
            festivals_list.append("అక్షయ తృతీయ")
        elif calendar_info["masa"] == "Bhadrapada" and first_tithi_no == 4:
            festivals_list.append("వినాయక చవితి")
        elif calendar_info["masa"] == "Shravana" and (first_tithi_no == 23 or first_tithi_no == 8):
            festivals_list.append("శ్రీకృష్ణ జన్మాష్టమి")
        elif calendar_info["masa"] == "Ashwayuja" and first_tithi_no == 10:
            festivals_list.append("విజయదశమి")
        elif calendar_info["masa"] == "Ashwayuja" and first_tithi_no == 30:
            festivals_list.append("దీపావళి")
        elif calendar_info["masa"] == "Magha" and (first_tithi_no in (29, 14)):
            festivals_list.append("మహాశివరాత్రి")
        elif first_tithi_no in (11, 26):
            festivals_list.append("ఏకాదశి")
        elif first_tithi_no == 15:
            festivals_list.append(f"{masa_te} పౌర్ణమి")
        elif first_tithi_no == 30:
            festivals_list.append(f"{masa_te} అమావాస్య")

    return {
        # Calendar header
        "english_date":   calendar_info["english_date"],
        "english_day":    calendar_info["english_day"],
        "shaka_date_str": calendar_info["shaka_date_str"],
        "shaka_year":     calendar_info["shaka_year"],
        "shaka_month":    calendar_info["shaka_month"],
        "shaka_day":      calendar_info["shaka_day"],
        "samvatsara":     calendar_info["samvatsara"],
        "masa":           calendar_info["masa"],
        "masa_is_adhika": calendar_info.get("masa_is_adhika", False),
        "masa_is_kshaya": calendar_info.get("masa_is_kshaya", False),
        "saura_masa":     calendar_info.get("saura_masa"),
        "paksha":         calendar_info["paksha"],
        "kali_year":      calendar_info["kali_year"],
        "hijri_year":     calendar_info["hijri_year"],
        "fasali_year":    calendar_info["fasali_year"],
        "calendar_note":  calendar_info.get("calendar_note"),
        "ugadi_date":     calendar_info.get("ugadi_date"),
        "festivals":       festivals_list,
        # Astronomical
        "julian_date":    sun_record.julian_date,
        "vara":           vara,
        "sunrise":        sun_times["sunrise"],
        "sunset":         sun_times["sunset"],
        "dina_pramanam": {
            "hours": round(sun_times["dina_hours"], 6),
            "ghatis": round(sun_times["dina_hours"] * 2.5, 6)
        },
        "ravi_bhukti":    ravi_bhukti,
        # Five Limbs
        "tithis":         tithis,
        "nakshatras":     nakshatras,
        "yogas":          yogas,
        "karanas":        karanas,
        # Auspicious / Inauspicious periods
        "durmuhurthams":         durmuhurthams,
        "durmuhurtham_status":   durmuhurtham_details["status"],
        "durmuhurtham_omitted_periods": durmuhurtham_details["omitted_periods"],
        "durmuhurtham_details":  durmuhurtham_details,
        "auspicious":            auspicious_list,
        "events":                panchanga_events,
        "panchanga_events":      panchanga_events,
        "inauspicious_periods":  inauspicious_periods,
        # Transits
        "transits":            transits,
        "planetary_transits":  planetary_transits,
        # Traceability for location-sensitive vs source-tabulated data
        "location_context": location_ctx,
    }


# Web Scraping API Routes
@app.get("/api/v1/web-scraping/sources")
def get_scraping_sources():
    """List available external web panchang sources."""
    return {"sources": list_scraping_sources()}


import core.scraper_engine as _scraper_engine_mod

@app.get("/api/v1/web-scraping/circuit-breaker/status")
def get_circuit_breaker_status(source_id: Optional[str] = Query(None, description="Source identifier")):
    """Return the current IP Safety Circuit Breaker status."""
    import time
    now = time.time()
    if source_id:
        blocked_until = _scraper_engine_mod._IP_BLOCKED_UNTIL_MAP.get(source_id, 0.0)
    else:
        blocked_until = max(_scraper_engine_mod._IP_BLOCKED_UNTIL_MAP.values(), default=0.0)
    is_active = now < blocked_until
    remaining_secs = max(0.0, blocked_until - now) if is_active else 0.0
    return {
        "circuit_breaker_active": is_active,
        "source_id": source_id,
        "blocked_until_epoch": blocked_until if is_active else None,
        "remaining_seconds": round(remaining_secs),
        "message": (
            f"IP Safety Circuit Breaker ACTIVE. Live web calls paused for {int(remaining_secs // 60)} min {int(remaining_secs % 60)} sec."
            if is_active
            else "Circuit Breaker CLEAR. Live web calls allowed."
        )
    }


@app.post("/api/v1/web-scraping/circuit-breaker/reset")
def reset_circuit_breaker(source_id: Optional[str] = Query(None, description="Source identifier to reset")):
    """Manually reset the IP Safety Circuit Breaker (clears the block timer)."""
    if source_id:
        _scraper_engine_mod._IP_BLOCKED_UNTIL_MAP.pop(source_id, None)
    else:
        _scraper_engine_mod._IP_BLOCKED_UNTIL_MAP.clear()
    return {
        "status": "reset",
        "message": "Circuit Breaker reset. Live web requests are now permitted (pacing still enforced)."
    }



async def _get_or_scrape_panchang(
    source_id: str,
    date_str: str,
    target_url: Optional[str],
    lat: float,
    lon: float,
    location_name: str,
    db: Optional[AsyncSession] = None
) -> Dict[str, Any]:
    url_to_fetch = target_url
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

    cache_key = f"{source_id}:{date_str}:{url_to_fetch}"

    if db is not None:
        cached_db = await async_get_scraped_cache_db(db, cache_key, max_age_days=60)
        if cached_db:
            return cached_db

    result = scrape_panchang_data(
        source_id=source_id,
        date_str=date_str,
        target_url=target_url,
        lat=lat,
        lon=lon,
        location_name=location_name
    )

    if db is not None and result and result.get("status") == "success":
        await async_save_scraped_cache_db(db, result, grace_period_days=60)

    return result


@app.get("/api/v1/web-scraping/data")
async def get_scraped_data(
    source_id: str = Query("drik_panchang", description="Source identifier"),
    date_str: str = Query(..., description="Target date YYYY-MM-DD"),
    target_url: Optional[str] = Query(None, description="Custom target URL to scrape"),
    lat: float = Query(SUNRISE_LAT_DEG, description="Observer latitude"),
    lon: float = Query(SUNRISE_LON_DEG, description="Observer longitude"),
    location_name: str = Query(SUNRISE_LOCATION_NAME, description="Location name"),
    db: AsyncSession = Depends(get_db)
):
    """Scrape and parse external web panchang data with PostgreSQL DB 60-day grace period caching."""
    return await _get_or_scrape_panchang(
        source_id=source_id,
        date_str=date_str,
        target_url=target_url,
        lat=lat,
        lon=lon,
        location_name=location_name,
        db=db
    )


@app.get("/api/v1/web-scraping/range-data")
async def get_scraping_range_data(
    from_date: str = Query(..., description="Start date YYYY-MM-DD"),
    to_date: str = Query(..., description="End date YYYY-MM-DD"),
    source_id: str = Query("drik_panchang", description="Source identifier"),
    target_url: Optional[str] = Query(None, description="Custom target URL to scrape"),
    lat: float = Query(SUNRISE_LAT_DEG, description="Observer latitude"),
    lon: float = Query(SUNRISE_LON_DEG, description="Observer longitude"),
    location_name: str = Query(SUNRISE_LOCATION_NAME, description="Location name"),
    db: AsyncSession = Depends(get_db)
):
    """Scrape and parse web panchang data across a date range with 60-day grace period DB caching."""
    try:
        start_dt = datetime.strptime(from_date, "%Y-%m-%d").date()
        end_dt = datetime.strptime(to_date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD for from_date and to_date.")

    if start_dt > end_dt:
        raise HTTPException(status_code=400, detail="from_date must be on or before to_date.")

    num_days = (end_dt - start_dt).days + 1
    if num_days > 400:
        end_dt = start_dt + timedelta(days=399)
        to_date = end_dt.isoformat()

    days_data = []
    curr = start_dt
    while curr <= end_dt:
        d_str = curr.isoformat()
        res = await _get_or_scrape_panchang(
            source_id=source_id,
            date_str=d_str,
            target_url=target_url,
            lat=lat,
            lon=lon,
            location_name=location_name,
            db=db
        )
        days_data.append(res)
        curr += timedelta(days=1)

    return {
        "source_id": source_id,
        "from_date": from_date,
        "to_date": to_date,
        "count": len(days_data),
        "days": days_data
    }


async def _compare_single_date(
    source_id: str,
    date_str: str,
    target_url: Optional[str],
    lat: float,
    lon: float,
    location_name: str,
    sunrise_mode: str,
    fields: Optional[str],
    db: AsyncSession
) -> Dict[str, Any]:
    scraped_result = await _get_or_scrape_panchang(
        source_id=source_id,
        date_str=date_str,
        target_url=target_url,
        lat=lat,
        lon=lon,
        location_name=location_name,
        db=db
    )
    
    try:
        calculated_panchang = await get_daily_panchang(
            date_str=date_str,
            lat=lat,
            lon=lon,
            location_name=location_name,
            sunrise_mode=sunrise_mode,
            db=db
        )
    except HTTPException:
        raise
    except Exception as exc:
        calculated_panchang = {"error": str(exc)}

    selected_fields_list = [f.strip() for f in fields.split(",")] if fields and fields.strip() else None
    comparison = compare_panchang_data(
        scraped_result,
        calculated_panchang,
        sunrise_mode=sunrise_mode,
        selected_fields=selected_fields_list
    )
    return {
        "scraped_data": scraped_result,
        "calculated_panchang": calculated_panchang,
        "comparison": comparison
    }


@app.get("/api/v1/web-scraping/compare")
async def get_scraping_comparison(
    source_id: str = Query("drik_panchang", description="Source identifier"),
    date_str: str = Query(..., description="Target date YYYY-MM-DD"),
    target_url: Optional[str] = Query(None, description="Custom target URL to scrape"),
    lat: float = Query(SUNRISE_LAT_DEG, description="Observer latitude"),
    lon: float = Query(SUNRISE_LON_DEG, description="Observer longitude"),
    location_name: str = Query(SUNRISE_LOCATION_NAME, description="Location name"),
    sunrise_mode: str = Query("edge", description="Sunrise calculation option: 'edge' (Upper Limb 16') or 'middle' (Center 0')"),
    fields: Optional[str] = Query(None, description="Comma-separated field keys to compare (e.g. 'sunrise,sunset,tithi')"),
    db: AsyncSession = Depends(get_db)
):
    """Compare web scraped panchang data against calculated Dṛk-Siddhānta panchang for a single date."""
    return await _compare_single_date(
        source_id=source_id,
        date_str=date_str,
        target_url=target_url,
        lat=lat,
        lon=lon,
        location_name=location_name,
        sunrise_mode=sunrise_mode,
        fields=fields,
        db=db
    )


@app.get("/api/v1/web-scraping/range-compare")
async def get_scraping_range_comparison(
    from_date: str = Query(..., description="Start date YYYY-MM-DD"),
    to_date: str = Query(..., description="End date YYYY-MM-DD"),
    source_id: str = Query("drik_panchang", description="Source identifier"),
    target_url: Optional[str] = Query(None, description="Custom target URL to scrape"),
    lat: float = Query(SUNRISE_LAT_DEG, description="Observer latitude"),
    lon: float = Query(SUNRISE_LON_DEG, description="Observer longitude"),
    location_name: str = Query(SUNRISE_LOCATION_NAME, description="Location name"),
    sunrise_mode: str = Query("edge", description="Sunrise calculation option: 'edge' or 'middle'"),
    fields: Optional[str] = Query(None, description="Comma-separated field keys to compare (e.g. 'sunrise,sunset,tithi')"),
    db: AsyncSession = Depends(get_db)
):
    """Compare web scraped panchang data against calculated Dṛk-Siddhānta panchang across a date range (max 400 days)."""
    try:
        start_dt = datetime.strptime(from_date, "%Y-%m-%d").date()
        end_dt = datetime.strptime(to_date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD for from_date and to_date.")

    if start_dt > end_dt:
        raise HTTPException(status_code=400, detail="from_date must be on or before to_date.")

    num_days = (end_dt - start_dt).days + 1
    if num_days > 400:
        end_dt = start_dt + timedelta(days=399)
        to_date = end_dt.isoformat()

    days_results = []
    total_discrepancies = 0
    curr = start_dt

    while curr <= end_dt:
        d_str = curr.isoformat()
        res = await _compare_single_date(
            source_id=source_id,
            date_str=d_str,
            target_url=target_url,
            lat=lat,
            lon=lon,
            location_name=location_name,
            sunrise_mode=sunrise_mode,
            fields=fields,
            db=db
        )
        if res.get("comparison"):
            total_discrepancies += res["comparison"].get("discrepancy_count", 0)
        days_results.append(res)
        curr += timedelta(days=1)

    return {
        "source_id": source_id,
        "from_date": from_date,
        "to_date": to_date,
        "count": len(days_results),
        "total_discrepancies": total_discrepancies,
        "days": days_results
    }


@app.get("/api/v1/varsha-danyadhi")
async def get_varsha_danyadhi(
    shaka_year: Optional[int] = Query(None, description="Salivahana Shaka Year (e.g. 1864 or 1949)"),
    income_expense_sum: Optional[int] = Query(None, description="Sum of 12 + Adayam + Vyayam Dhruvam for Raja Poojyam calculation")
):
    """
    Returns traditional annual Panchangam mathematical tables (Varsha Danyadhi series)
    audited from Varsha Danyadhi.pdf (Pages 108-122).
    """
    if shaka_year is None:
        # Default to current year's Shaka year (Gregorian - 78)
        current_gregorian = datetime.now().year
        shaka_year = current_gregorian - 78

    kaliyuga_year = shaka_year + 3179
    tables = generate_all_panchangam_tables(shaka_year)

    raja_poojyam_data = None
    if income_expense_sum is not None:
        raja_poojyam_data = calculate_raja_poojyam_avamana(income_expense_sum)

    return {
        "shaka_year": shaka_year,
        "kaliyuga_year": kaliyuga_year,
        "gregorian_approx_year": shaka_year + 78,
        "tables": tables,
        "raja_poojyam_avamana": raja_poojyam_data,
        "location_context": build_location_context(),
    }


# ── Phase 3: Tarabalam & Chandrabalam Endpoints ───────────────────────────────

@app.get("/api/v1/tarabalam-chandrabalam/evaluate")
def evaluate_tarabalam_chandrabalam(
    birth_nakshatra_no: int = Query(..., ge=1, le=27, description="User's Janma Nakshatra (1-27)"),
    birth_rashi_no: int = Query(..., ge=1, le=12, description="User's Janma Rashi (1-12)"),
    day_nakshatra_no: int = Query(..., ge=1, le=27, description="Transit Day Nakshatra (1-27)"),
    moon_rashi_no: int = Query(..., ge=1, le=12, description="Moon's Transit Rashi (1-12)"),
    is_shukla_paksha: bool = Query(True, description="Whether the day is in Shukla Paksha"),
    shukla_paksha_exception: bool = Query(False, description="Whether to apply Shukla Paksha mitigation for houses 2, 5, 9"),
    allow_janma_paryaya2: bool = Query(False, description="Whether to consider 2nd cycle Janma Tara (Karma Nakshatra) as acceptable")
):
    """
    Direct evaluation of Tarabalam and Chandrabalam for a given birth profile
    and transit profile.
    """
    return evaluate_combined_strength(
        birth_nakshatra_no=birth_nakshatra_no,
        birth_rashi_no=birth_rashi_no,
        day_nakshatra_no=day_nakshatra_no,
        moon_rashi_no=moon_rashi_no,
        is_shukla_paksha=is_shukla_paksha,
        shukla_paksha_exception=shukla_paksha_exception,
        allow_janma_paryaya2=allow_janma_paryaya2
    )


@app.get("/api/v1/tarabalam-chandrabalam/daily/{date_str}")
async def get_daily_tarabalam_chandrabalam(
    date_str: str,
    db: AsyncSession = Depends(get_db),
    birth_nakshatra_no: Optional[int] = Query(None, ge=1, le=27, description="Optional Janma Nakshatra (1-27)"),
    birth_rashi_no: Optional[int] = Query(None, ge=1, le=12, description="Optional Janma Rashi (1-12)"),
    shukla_paksha_exception: bool = Query(False, description="Whether to apply Shukla Paksha mitigation"),
    allow_janma_paryaya2: bool = Query(False, description="Whether to consider 2nd cycle Janma Tara as acceptable")
):
    """
    Fetches the day's Nakshatra, Moon Rashi, and Paksha from the database/ephemeris,
    and returns:
      - If birth_nakshatra_no and birth_rashi_no are provided: Personal evaluation for that date.
      - If omitted: Complete tables for all 27 birth nakshatras and 12 birth rashis.
    """
    panchang = await get_daily_panchang(date_str, db=db)
    if not panchang or "nakshatras" not in panchang:
        raise HTTPException(status_code=404, detail=f"Panchang data not found for {date_str}")

    day_nak = panchang["nakshatras"][0]["no"] if panchang.get("nakshatras") else 1
    moon_rashi_no = 1
    pts = panchang.get("planetary_transits", {})
    if isinstance(pts, dict) and "at_sunrise" in pts:
        for p in pts["at_sunrise"]:
            if p.get("name") == "Chandra":
                r_name = p.get("rashi")
                if r_name:
                    for idx, r in enumerate(RASHI_DATA):
                        if r["name_en"] == r_name:
                            moon_rashi_no = idx + 1
                            break
                break

    is_shukla = panchang.get("paksha") == "Shukla Paksha"

    personal_result = None
    if birth_nakshatra_no is not None and birth_rashi_no is not None:
        personal_result = evaluate_combined_strength(
            birth_nakshatra_no=birth_nakshatra_no,
            birth_rashi_no=birth_rashi_no,
            day_nakshatra_no=day_nak,
            moon_rashi_no=moon_rashi_no,
            is_shukla_paksha=is_shukla,
            shukla_paksha_exception=shukla_paksha_exception,
            allow_janma_paryaya2=allow_janma_paryaya2
        )

    all_27_tarabalam = calculate_daily_tarabalam_all(day_nak, allow_janma_paryaya2=allow_janma_paryaya2)
    all_12_chandrabalam = calculate_daily_chandrabalam_all(moon_rashi_no, is_shukla_paksha=is_shukla, shukla_paksha_exception=shukla_paksha_exception)

    return {
        "date": date_str,
        "english_day": panchang.get("english_day"),
        "day_nakshatra_no": day_nak,
        "day_nakshatra_name": panchang["nakshatras"][0].get("nakshatra_name") if panchang.get("nakshatras") else "",
        "moon_rashi_no": moon_rashi_no,
        "is_shukla_paksha": is_shukla,
        "personal_evaluation": personal_result,
        "all_27_tarabalam": all_27_tarabalam,
        "all_12_chandrabalam": all_12_chandrabalam,
        "location_context": build_location_context()
    }


@app.get("/api/v1/tarabalam-chandrabalam/range")
async def get_range_tarabalam_chandrabalam(
    from_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date: str = Query(..., description="End date (YYYY-MM-DD)"),
    birth_nakshatra_no: int = Query(..., ge=1, le=27, description="User's Janma Nakshatra (1-27)"),
    birth_rashi_no: int = Query(..., ge=1, le=12, description="User's Janma Rashi (1-12)"),
    shukla_paksha_exception: bool = Query(False, description="Whether to apply Shukla Paksha mitigation"),
    allow_janma_paryaya2: bool = Query(False, description="Whether to consider 2nd cycle Janma Tara as acceptable"),
    db: AsyncSession = Depends(get_db)
):
    """
    Evaluates Tarabalam and Chandrabalam across a date range and returns:
      - tarabalam_only_dates
      - chandrabalam_only_dates
      - both_favourable_dates (Intersection)
      - day-by-day evaluation
    """
    try:
        start_d = datetime.strptime(from_date, "%Y-%m-%d").date()
        end_d = datetime.strptime(to_date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD.")

    if start_d > end_d:
        raise HTTPException(status_code=400, detail="from_date cannot be after to_date.")

    cur = start_d
    panchang_days = []
    failed_dates = []
    while cur <= end_d:
        d_str = cur.isoformat()
        try:
            p = await get_daily_panchang(d_str, db=db)
            if p and "nakshatras" in p:
                day_nak = p["nakshatras"][0]["no"] if p.get("nakshatras") else 1
                moon_rashi = 1
                pts = p.get("planetary_transits", {})
                if isinstance(pts, dict) and "at_sunrise" in pts:
                    for pl in pts["at_sunrise"]:
                        if pl.get("name") == "Chandra":
                            r_name = pl.get("rashi")
                            if r_name:
                                for idx, r in enumerate(RASHI_DATA):
                                    if r["name_en"] == r_name:
                                        moon_rashi = idx + 1
                                        break
                            break
                is_shukla = p.get("paksha") == "Shukla Paksha"
                panchang_days.append({
                    "date": d_str,
                    "english_day": p.get("english_day", ""),
                    "day_nakshatra_no": day_nak,
                    "moon_rashi_no": moon_rashi,
                    "is_shukla_paksha": is_shukla
                })
            else:
                failed_dates.append(d_str)
        except Exception:
            logger.exception("Tarabalam/Chandrabalam evaluation failed for %s", d_str)
            failed_dates.append(d_str)
        cur += timedelta(days=1)

    res = filter_favourable_dates(
        panchang_days=panchang_days,
        birth_nakshatra_no=birth_nakshatra_no,
        birth_rashi_no=birth_rashi_no,
        shukla_paksha_exception=shukla_paksha_exception,
        allow_janma_paryaya2=allow_janma_paryaya2
    )
    res["evaluated_days"] = len(panchang_days)
    res["failed_dates"] = failed_dates
    res["status"] = "partial" if failed_dates else "complete"
    return res


if __name__ == "__main__":

    import uvicorn
    # Runs the microservice on port 8000
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
