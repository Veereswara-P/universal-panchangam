import asyncio
import os
import sys
from datetime import datetime, date, timedelta

sys.path.insert(0, os.path.abspath('services/panchang-service'))
from main import get_daily_panchang, AsyncSessionLocal
from core.calculations.varjyam import (
    TELUGU_VARJYAM_GHATIS,
    TELUGU_AMRITA_GHATIS,
    TELUGU_NAKSHATRA_NAMES,
    calculate_varjyam_amrita
)
from core.calculations.nakshatra import NAKSHATRA_NAMES

def fmt_hms(h_float: float) -> str:
    total_sec = round(h_float * 3600)
    hh = total_sec // 3600
    rem = total_sec % 3600
    mm = rem // 60
    ss = rem % 60
    return f"{hh:02d}h {mm:02d}m {ss:02d}s"

async def run_27_audit():
    # Gather real nakshatra occurrences from Apr 7 to May 7
    nak_records = {} # nak_no -> dict of data
    start = date(2027, 4, 7)
    end = date(2027, 5, 7)
    cur = start
    
    async with AsyncSessionLocal() as session:
        while cur <= end:
            dt_str = cur.isoformat()
            res = await get_daily_panchang(dt_str, db=session)
            pevents = res.get('panchanga_events', [])
            for ev in pevents:
                n_no = ev.get('nakshatra_no')
                if n_no and n_no not in nak_records:
                    nak_records[n_no] = ev
            if len(nak_records) == 27:
                break
            cur += timedelta(days=1)

    print("==========================================================================================")
    print("                    27-NAKSHATRA AUDIT: VARJYAM & AMRITA (TELUGU STANDARDS)")
    print("==========================================================================================\n")

    print("### VARJYAM (నక్షత్ర త్యాజ్యం) 27-నక్షత్రాల సమగ్ర గణిత ఆడిట్ పట్టిక\n")
    print("| # | నక్షత్రం | మూల ఘడియ | నక్షత్ర నిడివి | నిష్పత్తి (Ratio) | స్కేల్డ్ ఆఫ్‌సెట్ | స్కేల్డ్ వ్యవధి (4 ఘడియలు) | కచ్చితమైన సమయం (Exact Start – End) | ప్రదర్శన సమయం |")
    print("| -: | :--- | -: | -: | -: | -: | -: | :--- | :--- |")

    for i in range(1, 28):
        name_en = NAKSHATRA_NAMES[i - 1]
        name_te = TELUGU_NAKSHATRA_NAMES[i - 1]
        v_ghati = TELUGU_VARJYAM_GHATIS[i - 1]
        ev_sample = nak_records.get(i)
        
        if ev_sample and ev_sample.get('source_nakshatra_start') and ev_sample.get('source_nakshatra_end'):
            s_dt = datetime.fromisoformat(ev_sample['source_nakshatra_start'])
            e_dt = datetime.fromisoformat(ev_sample['source_nakshatra_end'])
            dur_h = (e_dt - s_dt).total_seconds() / 3600.0
        else:
            dur_h = 24.0 # canonical standard
            s_dt = datetime(2027, 4, 8, 18, 0, 0)
            e_dt = s_dt + timedelta(hours=24)
            
        ratio = (dur_h * 2.5) / 60.0
        v_offset_h = v_ghati * 0.4 * ratio
        v_dur_h = 4.0 * 0.4 * ratio
        
        v_start_dt = s_dt + timedelta(hours=v_offset_h)
        v_end_dt = v_start_dt + timedelta(hours=v_dur_h)
        
        disp_s = v_start_dt.strftime("%H:%M")
        disp_e = v_end_dt.strftime("%H:%M")
        
        print(f"| {i} | {name_te} ({name_en}) | {v_ghati} | {dur_h:.2f}h | {ratio:.4f} | {fmt_hms(v_offset_h)} | {fmt_hms(v_dur_h)} | `{v_start_dt.strftime('%m-%d %H:%M:%S')}` – `{v_end_dt.strftime('%m-%d %H:%M:%S')}` | `{disp_s} – {disp_e}` |")

    print("\n---\n")
    print("### AMRITA KALAM (అమృత కాలం) 27-నక్షత్రాల సమగ్ర గణిత ఆడిట్ పట్టిక\n")
    print("| # | నక్షత్రం | మూల ఘడియ | నక్షత్ర నిడివి | నిష్పత్తి (Ratio) | స్కేల్డ్ ఆఫ్‌సెట్ | స్కేల్డ్ వ్యవధి (4 ఘడియలు) | కచ్చితమైన సమయం (Exact Start – End) | ప్రదర్శన సమయం |")
    print("| -: | :--- | -: | -: | -: | -: | -: | :--- | :--- |")

    for i in range(1, 28):
        name_en = NAKSHATRA_NAMES[i - 1]
        name_te = TELUGU_NAKSHATRA_NAMES[i - 1]
        a_ghati = TELUGU_AMRITA_GHATIS[i - 1]
        ev_sample = nak_records.get(i)
        
        if ev_sample and ev_sample.get('source_nakshatra_start') and ev_sample.get('source_nakshatra_end'):
            s_dt = datetime.fromisoformat(ev_sample['source_nakshatra_start'])
            e_dt = datetime.fromisoformat(ev_sample['source_nakshatra_end'])
            dur_h = (e_dt - s_dt).total_seconds() / 3600.0
        else:
            dur_h = 24.0
            s_dt = datetime(2027, 4, 8, 18, 0, 0)
            e_dt = s_dt + timedelta(hours=24)
            
        ratio = (dur_h * 2.5) / 60.0
        a_offset_h = a_ghati * 0.4 * ratio
        a_dur_h = 4.0 * 0.4 * ratio
        
        a_start_dt = s_dt + timedelta(hours=a_offset_h)
        a_end_dt = a_start_dt + timedelta(hours=a_dur_h)
        
        disp_s = a_start_dt.strftime("%H:%M")
        disp_e = a_end_dt.strftime("%H:%M")
        
        print(f"| {i} | {name_te} ({name_en}) | {a_ghati} | {dur_h:.2f}h | {ratio:.4f} | {fmt_hms(a_offset_h)} | {fmt_hms(a_dur_h)} | `{a_start_dt.strftime('%m-%d %H:%M:%S')}` – `{a_end_dt.strftime('%m-%d %H:%M:%S')}` | `{disp_s} – {disp_e}` |")

if __name__ == '__main__':
    asyncio.run(run_27_audit())
