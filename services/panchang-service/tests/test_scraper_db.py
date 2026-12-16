import os
import sys
import pytest
from datetime import datetime, timezone, timedelta

# Ensure service directory is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from core.scraper_engine import parse_panchang_html

SAMPLE_DRIK_TEXT = """
September 14, 2026
[Ganesha Chaturthi](https://www.drikpanchang.com/festivals/ganesh-chaturthi/info/ganesha-chaturthi.html) - [Sep 14, Mon](https://www.drikpanchang.com/festivals/ganesh-chaturthi/ganesh-chaturthi-date-time.html)
Sep
14
18, Bhadrapada
Shukla Paksha, Tritiya
2083 Siddharthi, Vikrama Samvata
New Delhi, India
14
September 2026Monday
[2nd Chaturmasa Day 22](https://www.drikpanchang.com/calendars/hindu/months/chaturmasa/hindu-calendar-chaturmasa.html?year=2026), [Hartalika Teej](https://www.drikpanchang.com/festivals/teej/hartalika-teej-date-time.html?year=2026), [Ganesh Chaturthi](https://www.drikpanchang.com/festivals/ganesh-chaturthi/ganesh-chaturthi-date-time.html?year=2026)
Sunrise
06:05 AM
Sunset
06:28 PM
Moonrise
09:06 AM
Moonset
08:04 PM
Tithi
Tritiya upto 07:06 AM
Chaturthi
Nakshatra
Chitra upto 01:55 PM
Swati
Yoga
Brahma upto 12:47 PMⓘ
Indraⓘ
Karana
Garaja upto 07:06 AMⓘ
Vanija upto 07:20 PMⓘ
Vishtiⓘ
Weekday
Somawaraⓘ
Paksha
Shukla Paksha
Vikram Samvat
2083 Siddharthiⓘ
Samvatsara
Siddharthi upto 03:53 PM, Apr 21, 2026ⓘ
Shaka Samvat
1948 Parabhavaⓘ
Gujarati Samvat
2082 Pingalaⓘ
Chandramasa
Bhadrapada - Purnimantaⓘ
Bhadrapada - Amantaⓘ
Pravishte/Gate
29ⓘ
Raja
Guru👑
- King
Senadhipati
Chandra⚔️
- Commander-in-Chief
Mantri
Mangal⚜️
- Minister of Cabinet
Dhanyadhipati
Budha🌻
- Rabi Crops
Sasyadhipati
Guru🌾
- Kharif Crops
Meghadhipati
Chandra🌧
- Clouds and Rain
Dhanadhipati
Guru💰
- Wealth and Economy
Nirasadhipati
Guru🪙
- Metals and Minerals
Rasadhipati
Shani🍯
- Sap and Liquids
Phaladhipati
Chandra🍎
- Fruits and Flowers
Moonsign
Tula
Nakshatra Pada
Chitra upto 07:39 AM
Sunsign
Simha
Surya Nakshatra
Uttara Phalguni
Surya Pada
Uttara Phalguni
Drik Ritu
Sharad (Autumn)
Dinamana
12 Hours 22 Mins 11 Secs
Vedic Ritu
Varsha (Monsoon)
Ratrimana
11 Hours 38 Mins 17 Secs
Drik Ayana
Dakshinayana
Madhyahna
12:16 PM
Vedic Ayana
Dakshinayana
Brahma Muhurta
04:32 AM to 05:19 AM
Pratah Sandhya
04:56 AM to 06:05 AM
Abhijit
11:52 AM to 12:41 PM
Vijaya Muhurta
02:20 PM to 03:10 PM
Godhuli Muhurta
06:28 PM to 06:51 PM
Sayahna Sandhya
06:28 PM to 07:37 PM
Amrit Kalam
07:18 AM to 08:57 AM
Nishita Muhurta
11:53 PM to 12:40 AM, Sep 15
Ravi Yoga
01:55 PM to 06:06 AM, Sep 15
Rahu Kalam
07:38 AM to 09:11 AM
Yamaganda
10:44 AM to 12:16 PM
Gulikai Kalam
01:49 PM to 03:22 PM
Vidaal Yoga
06:05 AM to 01:55 PM
Varjyam
07:51 PM to 09:33 PM
Dur Muhurtam
12:41 PM to 01:31 PM
Baana
Roga upto 06:06 AM
Bhadra
07:20 PM to 06:06 AM, Sep 15
Anandadi Yoga
Mudgara upto 01:55 PM
Tamil Yoga
Marana upto 01:55 PM
Jeevanama
Half Life½
Netrama
Blind𝟢
Homahuti
Sun upto 01:55 PM☉
Disha Shool
East
Chandra Vasa
West
Agnivasa
Patala (Nadir) upto 07:06 AMⓘ
Rahu Vasa
North-West
Kumbha Chakra
East
Bhadravasa
Patala (Nadir) from 07:20 PM to Full Nightⓘ
Shivavasa
in Sabha upto 07:06 AM
Kaliyuga
5127 Years
Lahiri Ayanamsha
24.236825
Kali Ahargana
1872832 Days
Rata Die
739873
Julian Date
September 1, 2026 CE
Julian Day
2461297.5 Days
National Civil Date
Bhadrapada 23, 1948 Shaka
Modified Julian Day
61297 Days
National Nirayana Date
Bhadrapada 30, 1948 Shaka
"""


def test_drik_panchang_parser_extracts_all_fields():
    res = parse_panchang_html(SAMPLE_DRIK_TEXT, "drik_panchang")
    
    assert res["sunrise"] == "06:05 AM"
    assert res["sunset"] == "06:28 PM"
    assert res["moonrise"] == "09:06 AM"
    assert res["moonset"] == "08:04 PM"
    assert "Tritiya" in res["tithi"]
    assert "Chitra" in res["nakshatra"]
    assert "Brahma" in res["yoga"]
    assert "Garaja" in res["karana"]
    assert res["weekday"] == "Somawara"
    assert res["paksha"] == "Shukla Paksha"
    assert "2083" in res["vikram_samvat"]
    assert "1948" in res["shaka_samvat"]
    assert res["moonsign"] == "Tula"
    assert res["sunsign"] == "Simha"
    assert res["drik_ritu"] == "Sharad (Autumn)"
    assert res["dinamana"] == "12 Hours 22 Mins 11 Secs"
    assert res["brahma_muhurta"] == "04:32 AM to 05:19 AM"
    assert res["abhijit"] == "11:52 AM to 12:41 PM"
    assert res["rahu_kalam"] == "07:38 AM to 09:11 AM"
    assert res["yamaganda"] == "10:44 AM to 12:16 PM"
    assert res["gulikai_kalam"] == "01:49 PM to 03:22 PM"
    assert res["varjyam"] == "07:51 PM to 09:33 PM"
    assert res["lahiri_ayanamsha"] == "24.236825"
    assert res["julian_day"] == "2461297.5 Days"

    # Mantri Mandala
    assert "Guru" in res["mantri_mandala"]["raja"]
    assert "Chandra" in res["mantri_mandala"]["senadhipati"]
    assert "Mangal" in res["mantri_mandala"]["mantri"]

    # Festivals
    assert "Ganesha Chaturthi" in res["festivals_and_events"]


@pytest.mark.anyio
async def test_db_cache_retention_and_grace_period():
    try:
        from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
        from sqlalchemy.orm import sessionmaker
        from db.models import Base, ScrapedPanchangRecord
        from core.scraper_engine import (
            async_get_scraped_cache_db,
            async_save_scraped_cache_db,
            async_prune_expired_scraped_cache_db
        )
        engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    except (ImportError, ModuleNotFoundError, Exception):
        pytest.skip("aiosqlite or async DB driver not available for in-memory SQLite test")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with async_session() as session:
        sample_res = {
            "status": "success",
            "source_id": "drik_panchang",
            "date": "2026-09-14",
            "target_url": "https://www.drikpanchang.com/panchang/day-panchang.html?date=14/09/2026",
            "location": {"name": "New Delhi", "lat": 28.61, "lon": 77.20},
            "elements": {"tithi": "Tritiya", "sunrise": "06:05 AM"}
        }
        cache_key = "drik_panchang:2026-09-14:https://www.drikpanchang.com/panchang/day-panchang.html?date=14/09/2026"

        # 1. Save to DB with 60-day grace period
        await async_save_scraped_cache_db(session, sample_res, grace_period_days=60)

        # 2. Retrieve valid entry
        retrieved = await async_get_scraped_cache_db(session, cache_key, max_age_days=60)
        assert retrieved is not None
        assert retrieved["status"] == "success"
        assert retrieved["elements"]["tithi"] == "Tritiya"

        # 3. Simulate expired record (past 60 days)
        from sqlalchemy import select
        res = await session.execute(select(ScrapedPanchangRecord).where(ScrapedPanchangRecord.cache_key == cache_key))
        rec = res.scalars().first()
        rec.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
        await session.commit()

        # 4. Lookup should now return None (expired)
        expired_lookup = await async_get_scraped_cache_db(session, cache_key, max_age_days=60)
        assert expired_lookup is None

        # 5. Prune expired entries
        pruned_count = await async_prune_expired_scraped_cache_db(session)
        assert pruned_count == 1

