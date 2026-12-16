import asyncio
from datetime import datetime, date, timedelta
import sys
import os

sys.path.insert(0, os.path.abspath('services/panchang-service'))
from main import get_daily_panchang, AsyncSessionLocal

WEEKDAY_TELUGU = {
    'Mon': 'సోమవారం',
    'Tue': 'మంగళవారం',
    'Wed': 'బుధవారం',
    'Thu': 'గురువారం',
    'Fri': 'శుక్రవారం',
    'Sat': 'శనివారం',
    'Sun': 'ఆదివారం'
}

NAK_TELUGU = {
    'Ashwini': 'అశ్విని',
    'Bharani': 'భరణి',
    'Krittika': 'కృత్తిక',
    'Rohini': 'రోహిణి',
    'Mrigashira': 'మృగశిర',
    'Ardra': 'ఆర్ద్ర',
    'Punarvasu': 'పునర్వసు',
    'Pushya': 'పుష్యమి',
    'Ashlesha': 'ఆశ్లేష',
    'Magha': 'మఖ',
    'Purva Phalguni': 'పూర్వఫల్గుణి (పుబ్బ)',
    'Uttara Phalguni': 'ఉత్తరఫల్గుణి (ఉత్తర)',
    'Hasta': 'హస్త',
    'Chitra': 'చిత్త',
    'Swati': 'స్వాతి',
    'Vishakha': 'విశాఖ',
    'Anuradha': 'అనూరాధ',
    'Jyeshtha': 'జ్యేష్ఠ',
    'Mula': 'మూల',
    'Moola': 'మూల',
    'Purva Ashadha': 'పూర్వాషాఢ',
    'Uttara Ashadha': 'ఉత్తరాషాఢ',
    'Shravana': 'శ్రవణం',
    'Dhanishta': 'ధనిష్ఠ',
    'Shatabhisha': 'శతభిషం',
    'Purva Bhadrapada': 'పూర్వాభాద్ర',
    'Uttara Bhadrapada': 'ఉత్తరాభాద్ర',
    'Revati': 'రేవతి'
}

def format_event_badge(ev):
    cls = ev.get("classification", "Primary")
    start_dt = ev.get("start_datetime", "")
    end_dt = ev.get("end_datetime", "")
    
    # Parse dates
    s_dt = datetime.fromisoformat(start_dt) if start_dt else None
    e_dt = datetime.fromisoformat(end_dt) if end_dt else None
    
    s_time = ev.get("startTime", "")
    e_time = ev.get("endTime", "")
    eff_s = ev.get("effective_startTime", s_time)
    eff_e = ev.get("effective_endTime", e_time)
    nak_name = ev.get("nakshatra_name_te") or ev.get("nakshatra_name", "")
    nak_tag = f" [{nak_name}]" if nak_name else ""
    
    s_day_label = ""
    if s_dt and ev.get("panchanga_date"):
        p_d = date.fromisoformat(ev["panchanga_date"])
        if s_dt.date() > p_d:
            s_day_label = f" (రా.తె. {s_dt.strftime('%b %d')})"
        elif s_dt.date() < p_d:
            s_day_label = f" (నిన్న {s_dt.strftime('%b %d')})"
            
    if cls == "Shesha":
        return f"`{eff_s} – {eff_e}` **[← శేషం]**{nak_tag} <small>(మొత్తం: {s_time} – {e_time})</small>"
    elif cls == "Continuation":
        return f"`{eff_s} – {eff_e}` **[కొనసాగింపు →]**{s_day_label}{nak_tag} <small>(మొత్తం: {s_time} – {e_time})</small>"
    else:
        return f"`{s_time} – {e_time}`{s_day_label}{nak_tag}"


async def main():
    start = date(2027, 4, 7)
    end = date(2027, 5, 7)
    cur = start
    rows = []
    
    all_events_by_id = {}
    
    async with AsyncSessionLocal() as session:
        while cur <= end:
            dt_str = cur.isoformat()
            res = await get_daily_panchang(dt_str, db=session)
            
            w_en = cur.strftime('%a')
            w_te = WEEKDAY_TELUGU.get(w_en, w_en)
            
            nak_items = []
            for n in res.get('nakshatras', []):
                name_en = n.get('nakshatra_name', '')
                name_te = NAK_TELUGU.get(name_en, name_en)
                end_t = n.get('end_time', '')
                nak_items.append(f"{name_te} ({end_t})")
            nak_str = ', '.join(nak_items)
            
            p_events = res.get('panchanga_events', [])
            v_events = [e for e in p_events if e.get('type') == 'varjyam']
            a_events = [e for e in p_events if e.get('type') == 'amrita']
            
            for e in p_events:
                eid = e.get("event_id")
                if eid:
                    if eid not in all_events_by_id:
                        all_events_by_id[eid] = []
                    all_events_by_id[eid].append(e)
            
            v_badges = [format_event_badge(e) for e in v_events]
            a_badges = [format_event_badge(e) for e in a_events]
            
            v_display = '<br>'.join(v_badges) if v_badges else '_లేదు_'
            a_display = '<br>'.join(a_badges) if a_badges else '_లేదు_'
            
            rows.append({
                'date': dt_str,
                'weekday': w_te,
                'nakshatra': nak_str,
                'v_display': v_display,
                'a_display': a_display,
                'events': p_events,
                'sunrise': res.get('sunrise')
            })
            cur += timedelta(days=1)

    print("### ఏప్రిల్ 7 – మే 7, 2027 వర్జ్యం మరియు అమృత కాలాల పూర్తి అధికారిక పట్టిక\n")
    print("| పంచాంగ తేదీ | వారం | నక్షత్రం (ముగింపు సమయం) | వర్జ్యం | అమృతం |")
    print("| :--- | :--- | :--- | :--- | :--- |")
    for r in rows:
        print(f"| {r['date']} | {r['weekday']} | {r['nakshatra']} | {r['v_display']} | {r['a_display']} |")
        
    print("\n---")
    print("### EVENT ID & CONTINUATION/SHESHA DEDUPLICATION AUDIT")
    paired_count = 0
    single_count = 0
    for eid, ev_list in all_events_by_id.items():
        if len(ev_list) > 1:
            paired_count += 1
            types = [e.get("classification") for e in ev_list]
            dates = [e.get("panchanga_date") for e in ev_list]
            print(f"- **Event ID `{eid}`**: Assigned to dates {dates} with classifications {types} (Shared Physical Event).")
        else:
            single_count += 1

    # ── 7-Point Anomaly Criteria Audit ───────────────────────────────────────
    # 1. duplicate_event_ids_diff_intervals: distinct physical time intervals reusing the same event_id.
    # 2. events_missing_classification: event missing Primary, Shesha, or Continuation tag.
    # 3. overlapping_events_same_type: distinct events of the same type overlapping on the same day.
    # 4. zero_duration_events: start_datetime == end_datetime.
    # 5. short_duration_events: duration < 5 minutes (rounding/floating point artifact).
    # 6. events_on_multiple_dates_without_flag: same event_id on multiple days without Shesha/Continuation.
    # 7. exact_sunrise_equality_anomalies: misclassification when event boundary coincides with sunrise.

    dup_ids_diff_intervals = 0
    missing_classification = 0
    overlapping_events_same_type = 0
    zero_duration_events = 0
    short_duration_events = 0
    multi_date_no_flag = 0
    exact_sunrise_equality = 0

    for eid, ev_list in all_events_by_id.items():
        first_ev = ev_list[0]
        s_dt = first_ev.get("start_datetime")
        e_dt = first_ev.get("end_datetime")
        dur = first_ev.get("duration", 0.0)

        if dur <= 0:
            zero_duration_events += 1
        elif dur < (5.0 / 60.0):
            short_duration_events += 1

        for ev in ev_list:
            if not ev.get("classification"):
                missing_classification += 1
            if ev.get("start_datetime") != s_dt or ev.get("end_datetime") != e_dt:
                dup_ids_diff_intervals += 1

        if len(ev_list) > 1:
            classes = set(e.get("classification") for e in ev_list)
            if "Primary" in classes:
                multi_date_no_flag += 1

    for r in rows:
        for ev_type in ["varjyam", "amrita"]:
            t_events = [e for e in r['events'] if e.get('type') == ev_type]
            t_events.sort(key=lambda x: x.get('start_h', 0.0))
            for i in range(len(t_events) - 1):
                if t_events[i].get('end_h', 0.0) > t_events[i+1].get('start_h', 0.0):
                    overlapping_events_same_type += 1

        sr_str = r.get('sunrise')
        if sr_str:
            sr_dt_str = f"{r['date']}T{sr_str}:00"
            for e in r['events']:
                if e.get('end_datetime') == sr_dt_str and e.get('classification') == 'Shesha':
                    exact_sunrise_equality += 1
                if e.get('start_datetime') == sr_dt_str and e.get('classification') == 'Shesha':
                    exact_sunrise_equality += 1

    total_anomalies = (
        dup_ids_diff_intervals
        + missing_classification
        + overlapping_events_same_type
        + zero_duration_events
        + short_duration_events
        + multi_date_no_flag
        + exact_sunrise_equality
    )

    print("\n### ANOMALY CRITERIA BREAKDOWN")
    print(f"  1. duplicate_event_ids_on_different_intervals: {dup_ids_diff_intervals}")
    print(f"  2. events_missing_classification: {missing_classification}")
    print(f"  3. overlapping_events_same_type: {overlapping_events_same_type}")
    print(f"  4. zero_duration_events: {zero_duration_events}")
    print(f"  5. short_duration_events (< 5 min): {short_duration_events}")
    print(f"  6. events_on_multiple_dates_without_flag: {multi_date_no_flag}")
    print(f"  7. exact_sunrise_equality_anomalies: {exact_sunrise_equality}")
    print(f"  Total Anomalies: {total_anomalies}")

    print(f"\nAudit Summary: Total Unique Astronomical Events = {len(all_events_by_id)}; Multi-day Boundary Crossings = {paired_count}; Single-day Events = {single_count}; Anomaly Count = {total_anomalies}.")

if __name__ == '__main__':
    asyncio.run(main())
