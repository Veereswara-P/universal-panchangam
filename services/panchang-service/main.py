# On Windows, asyncio defaults to the ProactorEventLoop, which psycopg's async
# driver cannot use ("Psycopg cannot use the 'ProactorEventLoop'"). Switch to the
# SelectorEventLoop policy before uvicorn creates its loop so the Postgres-backed
# endpoints (e.g. /api/v1/daily-panchang) work on Windows dev machines.
import sys as _sys
import asyncio as _asyncio
if _sys.platform == "win32":
    _asyncio.set_event_loop_policy(_asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
import os
from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from pydantic import BaseModel

# App Initialization
app = FastAPI(
    title="Panchang Calculation Service",
    description="Core calculation engine for astrological and astronomical queries",
    version="1.0.0"
)

# CORS Configuration for the clients (Next.js / Flutter)
allowed_origins = os.getenv("CORS_ALLOWED_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database Configuration (Using async for high concurrency)
# asyncpg (not psycopg_async) — works with Windows' ProactorEventLoop that uvicorn forces.
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/astro_db")
DATABASE_URL = DATABASE_URL.replace("postgresql+psycopg_async://", "postgresql+asyncpg://").replace("postgresql+psycopg://", "postgresql+asyncpg://")
engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


# Runtime calculation location (configurable)
SUNRISE_LOCATION_NAME = os.getenv("PANCHANG_LOCATION_NAME", "Rajahmundry")
SUNRISE_LAT_DEG = _env_float("PANCHANG_LAT_DEG", 17.00)
SUNRISE_LON_DEG = _env_float("PANCHANG_LON_DEG", 81.78)

# Source-table context (documented fixed station for MONRS central / TNY family references)
DATASET_REFERENCE_LOCATION_NAME = os.getenv("PANCHANG_DATASET_LOCATION_NAME", "Central India Source Tables")
DATASET_REFERENCE_LAT_DEG = _env_float("PANCHANG_DATASET_LAT_DEG", 23.18)
DATASET_REFERENCE_LON_DEG = _env_float("PANCHANG_DATASET_LON_DEG", 82.50)
TIMEZONE_BASIS = os.getenv("PANCHANG_TIMEZONE_BASIS", "IST (UTC+05:30)")


def build_location_context(
    *,
    calculation_lat: Optional[float] = None,
    calculation_lon: Optional[float] = None,
    calculation_name: Optional[str] = None,
) -> dict:
    """
    When lat/lon are omitted, uses server defaults (env or built-in SUNRISE_*).
    When provided (e.g. from API query), marks calculation_source as api_query.
    """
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
            "timezone_basis": TIMEZONE_BASIS,
        },
    }
    if calculation_lat is None:
        return {
            "calculation_source": "server_default",
            "calculation_location": {
                "name": SUNRISE_LOCATION_NAME,
                "longitude_east_deg": SUNRISE_LON_DEG,
                "latitude_north_deg": SUNRISE_LAT_DEG,
            },
            **shared,
        }
    lon = float(calculation_lon) if calculation_lon is not None else SUNRISE_LON_DEG
    label = (calculation_name or "").strip() or "Selected location"
    return {
        "calculation_source": "api_query",
        "calculation_location": {
            "name": label,
            "longitude_east_deg": lon,
            "latitude_north_deg": float(calculation_lat),
        },
        **shared,
    }

# Dependency to get DB session
async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

# Basic Health Check
@app.get("/health")
async def health_check():
    return {
        "status": "online",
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
    calculate_sunrise_sunset, get_vara, get_vara_from_date, compute_karanas_from_tithi,
    get_tny_names, hours_to_ghatis, calculate_durmuhurtham,
    calculate_varjyam_amrita, calculate_all_day_varjyam_amrita,
    compute_all_transits,
    flatten_transits_for_legacy,
    get_all_calendar_info,
    calculate_inauspicious_periods,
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

# Pāta Events API Route (Vyatīpāta / Vaidhṛti / Sāmānya — from Sun & Moon declination)
@app.get("/api/v1/patas")
async def get_patas(interp: str = "cubic", dt: int = 1, bimba: int = 0,
                    topo: int = 0, lat: Optional[float] = None, lon: Optional[float] = None,
                    source: str = DEFAULT_DEC_SOURCE):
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
async def get_patas_series(interp: str = "cubic", dt: int = 1, bimba: int = 0,
                           topo: int = 0, lat: Optional[float] = None, lon: Optional[float] = None,
                           source: str = DEFAULT_DEC_SOURCE):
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
    except Exception:
        pass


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
        # Zero-pad day to avoid "2" matching "12", "20-29", etc.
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
        sun_times = calculate_sunrise_sunset(
            sun_record.dec_decimal_degrees, sun_record.transit_time,
            latitude_deg=calc_lat, longitude_deg=calc_lon,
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
        sun_nir_at_sunrise = (d_today + (sunrise_h / 24.0) * (d_tmrw - d_today)) % 360.0
        anchor_rasi_no = int(sun_nir_at_sunrise // 30.0) % 12

    return {
        "date": date_str,
        "method": method,
        "ayanamsha_deg": today_aysm.coord_1_deg,
        "anchor_rasi_no": anchor_rasi_no,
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
    for rec in records:
        if rec.date is None or rec.dec_decimal_degrees is None:
            continue
        times = calculate_sunrise_sunset(
            rec.dec_decimal_degrees, rec.transit_time,
            latitude_deg=calc_lat, longitude_deg=calc_lon,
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
        ) if lat is not None else build_location_context(),
    }


# Phase 1: Complete Daily Panchangam API Route
@app.get("/api/v1/daily-panchang/{date_str}")
async def get_daily_panchang(
    date_str: str,
    db: AsyncSession = Depends(get_db),
    lat: Optional[float] = Query(default=None, ge=-90, le=90, description="Observer latitude (°N positive)"),
    lon: Optional[float] = Query(default=None, ge=-180, le=180, description="Observer longitude (°E positive)"),
    location_name: Optional[str] = Query(default=None, max_length=160, description="Display label for the selected place"),
):
    """
    Combines mathematical calculations with database records to output the 
    five limbs of the Panchangam plus sunrise/sunset for the observer location.

    Default observer location comes from server env (`PANCHANG_LAT_DEG` / `PANCHANG_LON_DEG`).
    Pass `lat` and `lon` together to override from the client (e.g. UI picker).
    """
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        # Zero-pad day to avoid "2" matching "12", "20-29", etc.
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
        location_ctx = build_location_context(
            calculation_lat=calc_lat,
            calculation_lon=calc_lon,
            calculation_name=location_name,
        )
    else:
        calc_lat, calc_lon = SUNRISE_LAT_DEG, SUNRISE_LON_DEG
        location_ctx = build_location_context()

    # 0. Run all DB queries sequentially (AsyncSession does not allow concurrent ops)
    yesterday = dt - timedelta(days=1)
    tomorrow_date = target_date + timedelta(days=1)
    day_after_date = target_date + timedelta(days=2)
    glonpt_history_start = target_date - timedelta(days=45)
    y_search_str = f"{yesterday.year} {yesterday.strftime('%b').upper()} {yesterday.day} "

    sun_records_result = await db.execute(
        select(PosRecord).where(PosRecord.date.in_([target_date, tomorrow_date]), PosRecord.pno == 0)
    )
    sun_records = sun_records_result.scalars().all()
    sun_record = next((r for r in sun_records if r.date == target_date), None)
    sun_record_tomorrow = next((r for r in sun_records if r.date == tomorrow_date), None)

    tny_records_result = await db.execute(
        select(TnyRecord).where(
            or_(TnyRecord.date_str.ilike(f"{search_str}%"), TnyRecord.date_str.ilike(f"{y_search_str}%"))
        )
    )
    tny_records = tny_records_result.scalars().all()
    tny_record = next((r for r in tny_records if r.date_str.upper().startswith(search_str.upper())), None)
    y_tny_record = next((r for r in tny_records if r.date_str.upper().startswith(y_search_str.upper())), None)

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
    )
    
    # 2. Vara — use Python date directly to avoid JD noon-offset bug
    vara = get_vara_from_date(target_date)

    sr_parts   = sun_times['sunrise'].split(':')
    sunrise_h  = int(sr_parts[0]) + int(sr_parts[1]) / 60.0

    # 3. Tithi & Karanas (ANGULAR DISTANCE METHOD)
    # Devil's Advocate fix: Use Moon - Sun longitude crossing 6 degree multiples
    tithis = tny_record.tithis
    karanas = []
    
    if tithis and len(tithis) > 0 and today_aysm:
        # AYSM records: coord_1=Ayanamsa, coord_2=Moon long, coord_3=Sun long
        # Moon-Sun difference in degrees (increases ~12°/Tithi)
        d_today = (today_aysm.coord_2_deg - today_aysm.coord_3_deg) % 360.0
        d_tmrw  = (tomorrow_aysm.coord_2_deg - tomorrow_aysm.coord_3_deg) % 360.0 if tomorrow_aysm else d_today + 13.0
        if d_tmrw < d_today:
            d_tmrw += 360.0

        def interp_time_val(target_deg: float) -> float:
            if d_tmrw == d_today: return 0.0
            fraction = (target_deg - d_today) / (d_tmrw - d_today)
            return fraction * 24.0

        for t in tithis:
            if not isinstance(t, dict):
                continue
            t_num = t.get('no', 1)
            
            # To get accurate Karanas for the current Vedic Day, we check the tithi and the NEXT tithi.
            tithis_to_check = [t_num]
            if t_num < 30: tithis_to_check.append(t_num + 1)
            else: tithis_to_check.append(1)

            # Keep track of added to avoid duplicates
            added_karanas = set()

            for num in tithis_to_check:
                k_names = compute_karanas_from_tithi(num)
                # K1 boundary
                k1_target = (num - 1) * 12 + 6
                k1_h = interp_time_val(k1_target)
                # K2 boundary
                k2_target = num * 12
                k2_h = interp_time_val(k2_target)

                # Filter by Vedic day: end time must be within [sunrise_h, sunrise_h + 24)
                if sunrise_h <= k1_h < sunrise_h + 24 and f"{k_names['karana_1']}_{k1_h}" not in added_karanas:
                    karanas.append({
                        "name":     k_names["karana_1"],
                        "end_time": format_vedic_time(k1_h, date_str)
                    })
                    added_karanas.add(f"{k_names['karana_1']}_{k1_h}")

                if sunrise_h <= k2_h < sunrise_h + 24 and f"{k_names['karana_2']}_{k2_h}" not in added_karanas:
                    karanas.append({
                        "name":     k_names["karana_2"],
                        "end_time": format_vedic_time(k2_h, date_str)
                    })
                    added_karanas.add(f"{k_names['karana_2']}_{k2_h}")
            # (process all tithis; each may contribute karana boundaries within the vedic day)

    # 4. Names for Tithi, Nakshatra, Yoga (Optimized conversion)
    # VEDIC DAY = Sunrise → next Sunrise (not midnight → midnight)
    def process_tny(records, type_key):
        for r in records:
            if isinstance(r, dict):
                no  = r.get('no', 1)
                r.update(get_tny_names(**{f"{type_key}_no": no}))
                r_h = r.get('h', 0) + (r.get('m', 0) / 60.0)
                # Post-midnight events are still part of today's Vedic day
                if r_h < sunrise_h:
                    r_h += 24.0
                r['ghatis'] = hours_to_ghatis(r_h - sunrise_h)
                r['end_time'] = format_vedic_time(r_h, date_str)

    process_tny(tny_record.tithis, "tithi")
    process_tny(tny_record.nakshatras, "nakshatra")
    process_tny(tny_record.yogas, "yoga")

    # 5. Muhurthams & Auspicious Periods
    durmuhurthams = calculate_durmuhurtham(sun_times['sunrise'], vara, sun_times['dina_hours'], date_str)
    
    inauspicious_periods = calculate_inauspicious_periods(
        sun_times['sunrise'],
        sun_times['sunset'],
        vara,
        date_str
    )

    # Varjyam & Amrita for ALL nakshatras occurring today
    y_last_nak = (y_tny_record.nakshatras[-1] if y_tny_record and y_tny_record.nakshatras else None)
    auspicious_list = calculate_all_day_varjyam_amrita(tny_record.nakshatras, y_last_nak, date_str)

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
    _next_sr = None
    if sun_record_tomorrow:
        _next_sun = calculate_sunrise_sunset(
            sun_record_tomorrow.dec_decimal_degrees,
            sun_record_tomorrow.transit_time,
            latitude_deg=calc_lat,
            longitude_deg=calc_lon,
        )
        _next_sr = _next_sun["sunrise"]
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
    )
    transits = flatten_transits_for_legacy(planetary_transits)

    # 8. Multi-calendar systems (Ugādhi resolved from ephemeris, sunrise tithi)
    # coord_3 = Sun longitude (verified: Sun moves ~1°/day)
    sun_tropical_long = today_aysm.coord_3_deg if today_aysm else 0.0

    def _sunrise_tithi_no() -> int:
        """Tithi active AT sunrise. Rule (confirmed against real TNY data +
        sunrise): each listed Tithi's end time is compared against THIS day's
        sunrise; whichever Tithi hasn't yet ended by sunrise — the smallest
        such end, wrapping an already-passed same-day end forward past the
        rest so it can't win the comparison — is the one active. E.g. 2027-06-19
        lists only Tithi 15 ending 6:14, sunrise 5:30 -> 15 still active (Shukla);
        2027-06-20 lists Tithi 16 ending 8:16, sunrise 5:30, and Tithi 15 already
        ended the day before -> 16 active (Krishna starts here, not a day early).

        Falls back to the AYSM Moon-Sun angular elongation (same interpolation
        the Karana block above uses) ONLY when tny_record has no tithi-ending
        entries for this date at all — the ~16 gap dates across 2027-2028 where
        a Tithi spans the whole day with nothing ending on it (confirmed via
        /api/v1/tny, e.g. 2027-04-05, 2027-04-24 both return tithis: []). TNY's
        own precomputed end times are more precise than this linear angular
        interpolation, so prefer them whenever available — using the angular
        method for every day (not just gap days) was landing Shukla->Krishna
        transitions one day early.
        """
        tithis = [t for t in (tny_record.tithis or []) if isinstance(t, dict)]
        if tithis:
            best_no, best_end = 1, None
            for t in tithis:
                end_h = t.get('h', 0) + t.get('m', 0) / 60.0
                if end_h < sunrise_h:
                    end_h += 24.0
                if best_end is None or end_h < best_end:
                    best_end, best_no = end_h, t.get('no', 1)
            return best_no
        if not today_aysm or not tomorrow_aysm:
            return 1
        d_today_ = (today_aysm.coord_2_deg - today_aysm.coord_3_deg) % 360.0
        d_tmrw_ = (tomorrow_aysm.coord_2_deg - tomorrow_aysm.coord_3_deg) % 360.0
        if d_tmrw_ < d_today_:
            d_tmrw_ += 360.0
        d_sunrise = (d_today_ + (sunrise_h / 24.0) * (d_tmrw_ - d_today_)) % 360.0
        return int(d_sunrise // 12.0) + 1

    first_tithi_no = _sunrise_tithi_no()

    async def resolve_ugadi_for_year(year: int) -> UgadiResolution:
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
                times = calculate_sunrise_sunset(
                    rec.dec_decimal_degrees,
                    rec.transit_time,
                    latitude_deg=calc_lat,
                    longitude_deg=calc_lon,
                )
                return times.get("sunrise_decimal")

            res = resolve_ugadi_from_window(latest_in_year, window, aysm_by_date, sunrise_provider)
        if latest_in_year >= date(year, 5, 15):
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
        "tithis":         tny_record.tithis,
        "nakshatras":     tny_record.nakshatras,
        "yogas":          tny_record.yogas,
        "karanas":        karanas,
        # Auspicious / Inauspicious periods
        "durmuhurthams":         durmuhurthams,
        "auspicious":            auspicious_list,
        "inauspicious_periods":  inauspicious_periods,
        # Transits
        "transits":            transits,
        "planetary_transits":  planetary_transits,
        # Traceability for location-sensitive vs source-tabulated data
        "location_context": location_ctx,
    }


if __name__ == "__main__":
    import uvicorn
    # Runs the microservice on port 8000
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
