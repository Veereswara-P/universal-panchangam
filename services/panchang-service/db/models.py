from sqlalchemy import Column, Integer, Float, String, Date, JSON, Text, DateTime, func
from sqlalchemy.orm import declarative_base

Base = declarative_base()

class PosRecord(Base):
    __tablename__ = 'pos_ephemeris'
    id = Column(Integer, primary_key=True, autoincrement=True)
    pno = Column(Integer, index=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    ra_decimal_hours = Column(Float)
    dec_decimal_degrees = Column(Float)
    distance_au = Column(Float)
    horizontal_parallax = Column(Float)
    semi_diameter = Column(Float)
    transit_time = Column(String(50))

class TnyRecord(Base):
    __tablename__ = 'tny_events'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date_str = Column(String(50), index=True)
    tithis = Column(JSON)
    nakshatras = Column(JSON)
    yogas = Column(JSON)

class TnyMoonRasiRecord(Base):
    """Moon-rāśi ingress events parsed from the TNY files (MOONS RASI TRANSITS).
    A row's rasi_no is the rāśi the Moon *enters* on that JD; days with no
    ingress carry rasi_no = NULL."""
    __tablename__ = 'tny_moon_rasi_events'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date_str = Column(String(50), index=True)
    rasi_no = Column(Integer, nullable=True)
    h = Column(Integer, nullable=True)
    m = Column(Float, nullable=True)

class MoonrsCentralRecord(Base):
    __tablename__ = 'moonrs_central'
    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(Date, index=True)
    rise_mins = Column(Integer)
    set_mins = Column(Integer)

class GlonptRecord(Base):
    __tablename__ = 'glonpt'
    id = Column(Integer, primary_key=True, autoincrement=True)
    pno = Column(Integer, index=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    apparent_longitude_deg = Column(Float)
    latitude_deg = Column(Float)
    raw_data = Column(JSON)

class StRecord(Base):
    __tablename__ = 'sidereal_time'
    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(Date, index=True)
    val1_hms = Column(JSON)
    delta = Column(Float)
    val2_hms = Column(JSON)

class PnmDailyMatrix(Base):
    __tablename__ = 'pnm_daily_matrices'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    matrix_1 = Column(JSON)
    matrix_2 = Column(JSON)

class AysmRecord(Base):
    __tablename__ = 'aysm_coordinates'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    coord_1_deg = Column(Float)
    coord_2_deg = Column(Float)
    coord_3_deg = Column(Float)


class PataVerdict(Base):
    """Author-review sign-off for a pāta event (event_index is the engine's 1-based
    event number). One row per event, upserted from the web client's Author-review
    view. App-written, unlike the read-only ephemeris tables above."""
    __tablename__ = 'pata_verdicts'
    event_index = Column(Integer, primary_key=True)
    status = Column(String(16), default="")   # "verified" | "flag" | ""
    note = Column(Text, default="")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ScrapedPanchangRecord(Base):
    """
    Stores raw & parsed web scraping panchang data with a 30-day grace period.
    """
    __tablename__ = 'scraped_panchang_cache'
    id = Column(Integer, primary_key=True, autoincrement=True)
    cache_key = Column(String(255), unique=True, index=True)
    source_id = Column(String(50), index=True)
    date = Column(Date, index=True)
    target_url = Column(String(512))
    location_name = Column(String(100))
    latitude = Column(Float)
    longitude = Column(Float)
    scraped_at = Column(DateTime(timezone=True), index=True)
    expires_at = Column(DateTime(timezone=True), index=True)
    status = Column(String(50))
    elements = Column(JSON)
    raw_html = Column(Text, nullable=True)
    html_length_bytes = Column(Integer, nullable=True)

