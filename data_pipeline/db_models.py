from sqlalchemy import Column, Integer, Float, String, Date, JSON, Boolean, Text, DateTime, func, create_engine
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()

class GlonptRecord(Base):
    __tablename__ = 'glonpt'
    id = Column(Integer, primary_key=True, autoincrement=True)
    pno = Column(Integer, index=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    apparent_longitude_deg = Column(Float)
    latitude_deg = Column(Float)
    raw_data = Column(JSON) # To store raw D/M/S values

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

class NplnRecord(Base):
    __tablename__ = 'npln_positions'
    id = Column(Integer, primary_key=True, autoincrement=True)
    planet_id = Column(Integer, index=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    position_decimal_deg = Column(Float)
    values = Column(JSON)
    day_of_week = Column(String(10))

class AysmRecord(Base):
    __tablename__ = 'aysm_coordinates'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date = Column(Date, index=True)
    coord_1_deg = Column(Float)
    coord_2_deg = Column(Float)
    coord_3_deg = Column(Float)

class TnyRecord(Base):
    __tablename__ = 'tny_events'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date_str = Column(String(50), index=True)
    tithis = Column(JSON)
    nakshatras = Column(JSON)
    yogas = Column(JSON)

class MoonrsMultiRecord(Base):
    __tablename__ = 'moonrs_multi_lat'
    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(Date, index=True)
    latitudes = Column(JSON) # e.g. {"0": {"rise": 120, "set": 800}, "10": ...}

class MoonrsCentralRecord(Base):
    __tablename__ = 'moonrs_central'
    id = Column(Integer, primary_key=True, autoincrement=True)
    date = Column(Date, index=True)
    rise_mins = Column(Integer)
    set_mins = Column(Integer)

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

class PnmNutationSeries(Base):
    __tablename__ = 'pnm_nutation_series'
    id = Column(Integer, primary_key=True, autoincrement=True)
    multipliers = Column(JSON) # [m1, m2, m3, m4, m5]
    coeffs = Column(JSON) # [c1, c2, c3, c4]
    period = Column(Float)


class PnmFundamentalCoeff(Base):
    __tablename__ = 'pnm_fundamental_coeffs'
    id = Column(Integer, primary_key=True, autoincrement=True)
    row_order = Column(Integer, index=True)
    argument_name = Column(String(40))
    coeff_1 = Column(Float)
    coeff_2 = Column(Float)
    coeff_3 = Column(Float)
    coeff_4 = Column(Float)


class TnyMoonRasiRecord(Base):
    __tablename__ = 'tny_moon_rasi_events'
    id = Column(Integer, primary_key=True, autoincrement=True)
    julian_date = Column(Float, index=True)
    date_str = Column(String(50), index=True)
    rasi_no = Column(Integer, nullable=True)
    h = Column(Integer, nullable=True)
    m = Column(Float, nullable=True)
    ends_today = Column(Boolean, default=False)
    source_file = Column(String(40), nullable=True)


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

# Configuration for future use
def get_engine(db_url="postgresql+psycopg://postgres:postgres@localhost:5432/astro_db"):
    """
    Creates and returns a SQLAlchemy engine.
    Default URL assumes local postgres with username/password 'postgres'.
    """
    return create_engine(db_url)

def init_db(engine):
    """Creates all tables in the database."""
    Base.metadata.create_all(engine)
