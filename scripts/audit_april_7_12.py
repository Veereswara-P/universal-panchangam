import asyncio
from datetime import date, timedelta
import sys
import os

sys.path.insert(0, os.path.abspath('services/panchang-service'))
from main import get_daily_panchang, AsyncSessionLocal

async def dump_tny():
    dates = ['2027-04-07', '2027-04-08', '2027-04-09', '2027-04-10', '2027-04-11', '2027-04-12']
    async with AsyncSessionLocal() as session:
        for d in dates:
            res = await get_daily_panchang(d, db=session)
            print(f"==================================================")
            print(f"Panchanga Date: {d} ({res.get('english_day')})")
            print(f"Sunrise: {res.get('sunrise')}, Sunset: {res.get('sunset')}")
            print(f"Nakshatras on {d}: {res.get('nakshatras')}")
            print("Panchanga Events for this Vedic Day:")
            for ev in res.get('panchanga_events', []):
                print(f"  * Event ID: {ev.get('event_id')}")
                print(f"    Type: {ev.get('type')}, Nakshatra: {ev.get('nakshatra_no')} ({ev.get('nakshatra_name')})")
                print(f"    Source Nak Span: {ev.get('source_nakshatra_start')} -> {ev.get('source_nakshatra_end')}")
                print(f"    Offset Ghati: {ev.get('offset_ghati')}, Duration: {ev.get('duration')} hrs")
                print(f"    Start DT: {ev.get('start_datetime')}, End DT: {ev.get('end_datetime')}")
                print(f"    Classification: {ev.get('classification')} (isShesha={ev.get('isShesha')}, isContinuation={ev.get('isContinuation')})")
                print(f"    Display Time: {ev.get('startTime')} - {ev.get('endTime')}")
                print()

if __name__ == '__main__':
    asyncio.run(dump_tny())
