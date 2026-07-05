import os
import json
from sqlalchemy.orm import sessionmaker
from datetime import datetime

from db_models import (
    get_engine, init_db, GlonptRecord, PosRecord, NplnRecord, 
    AysmRecord, TnyRecord, MoonrsMultiRecord, MoonrsCentralRecord, 
    StRecord, PnmDailyMatrix, PnmNutationSeries, PnmFundamentalCoeff, TnyMoonRasiRecord
)

def safe_date(date_str):
    """Safely converts string to Python date object."""
    try:
        # Example formats: "2027-MAR-17", "2027-04-01"
        if '-' in date_str and date_str.count('-') == 2:
            parts = date_str.split('-')
            # Handle string months like "MAR" or "Mar"
            if not parts[1].isdigit():
                return datetime.strptime(date_str, "%Y-%b-%d").date()
            else:
                return datetime.strptime(date_str, "%Y-%m-%d").date()
        return None
    except ValueError:
        return None

def load_data_to_db(db_url="postgresql+psycopg://postgres:postgres@localhost:5432/astro_db"):
    """
    Reads the parsed JSON outputs and inserts them into the PostgreSQL database.
    """
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    output_dir = os.path.join(base_dir, 'data_pipeline', 'output')
    
    # 1. Connect to Database and Initialize Tables
    print(f"Connecting to database at {db_url}...")
    try:
        engine = get_engine(db_url)
        init_db(engine)
        Session = sessionmaker(bind=engine)
        session = Session()
        print("Successfully connected and initialized tables.")
    except Exception as e:
        print(f"Failed to connect to the database. Error: {e}")
        print("Please ensure PostgreSQL is installed, running, and the database 'rajahmundry_almanac' exists.")
        return

    # 2. Helper to load JSON files
    def load_json(filename):
        filepath = os.path.join(output_dir, filename)
        if not os.path.exists(filepath):
            print(f"Warning: {filename} not found.")
            return []
        with open(filepath, 'r') as f:
            return json.load(f)

    # 3. Load PNM
    print("Loading PNM data...")
    pnm_data = load_json('pnm_parsed.json')
    if pnm_data:
        for item in pnm_data.get('fundamental_coeffs', []):
            session.add(PnmFundamentalCoeff(**item))
        for item in pnm_data.get('nutation_series', []):
            session.add(PnmNutationSeries(**item))
        for item in pnm_data.get('daily_matrices', []):
            session.add(PnmDailyMatrix(**item))

    # 4. Load GLONPT
    print("Loading GLONPT data...")
    for item in load_json('glonpt_parsed.json'):
        item['date'] = safe_date(item['date'])
        item['raw_data'] = {
            "longitude": item.pop('raw_longitude', None),
            "varn": item.pop('raw_varn', None),
            "varn_deg_per_day": item.pop('varn_deg_per_day', None),
            "latitude": item.pop('raw_latitude', None)
        }
        session.add(GlonptRecord(**item))

    # 5. Load POS
    print("Loading POS data...")
    for item in load_json('pos_parsed.json'):
        item['date'] = safe_date(item['date'])
        item['ra_decimal_hours'] = item.pop('right_ascension', {}).get('decimal_hours')
        item['dec_decimal_degrees'] = item.pop('declination', {}).get('decimal_degrees')
        session.add(PosRecord(**item))

    # 6. Load NPLN
    print("Loading NPLN data...")
    for item in load_json('npln_parsed.json'):
        item['date'] = safe_date(item['date'])
        item['position_decimal_deg'] = item.pop('position', {}).get('decimal_deg')
        session.add(NplnRecord(**item))

    # 7. Load AYSM
    print("Loading AYSM data...")
    for item in load_json('97aysm_parsed.json'):
        item['date'] = safe_date(item['date'])
        item['coord_1_deg'] = item.pop('coord_1', {}).get('decimal_deg')
        item['coord_2_deg'] = item.pop('coord_2', {}).get('decimal_deg')
        item['coord_3_deg'] = item.pop('coord_3', {}).get('decimal_deg')
        item.pop('day_of_week', None)
        session.add(AysmRecord(**item))

    # 8. Load ST
    print("Loading Sidereal Time data...")
    for item in load_json('st_parsed.json'):
        item['date'] = safe_date(item['date'])
        session.add(StRecord(**item))

    # 9. Load Moonrs
    print("Loading Moon Rise/Set data...")
    for item in load_json('moonrs_multi_lat_parsed.json'):
        item['date'] = safe_date(item['date'])
        session.add(MoonrsMultiRecord(**item))
        
    for item in load_json('moonrs_central_parsed.json'):
        item['date'] = safe_date(item['date'])
        item['rise_mins'] = item.pop('rise', None)
        item['set_mins'] = item.pop('set', None)
        session.add(MoonrsCentralRecord(**item))

    # 10. Load TNY Family
    print("Loading TNY events...")
    tny_files = ['tny1_parsed.json', 'tny1_2028_parsed.json', 'tny2_parsed.json', 'tny3_parsed.json']
    for file in tny_files:
        for item in load_json(file):
            session.add(TnyRecord(**item))

    # 11. Load TNY Moon Rasi section rows
    print("Loading TNY moon-rasi events...")
    tny_moon_rasi_files = [
        ('tny1_moon_rasi_parsed.json', 'TNY1'),
        ('tny1_2028_moon_rasi_parsed.json', 'TNY1 2028'),
        ('tny2_moon_rasi_parsed.json', 'TNY2'),
        ('tny3_moon_rasi_parsed.json', 'TNY3'),
    ]
    for file, source_name in tny_moon_rasi_files:
        for item in load_json(file):
            item['source_file'] = source_name
            session.add(TnyMoonRasiRecord(**item))

    # Commit all changes to the database
    print("Committing all records to the PostgreSQL database...")
    session.commit()
    print("Data loading complete!")
    session.close()

if __name__ == "__main__":
    # Feel free to change this URL if your postgres password/port is different
    # Format: postgresql://username:password@localhost:port/database_name
    # Override with DATABASE_URL env var to seed a remote database (e.g. via Cloud SQL Auth Proxy).
    db_url = os.getenv("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/astro_db")
    load_data_to_db(db_url)
