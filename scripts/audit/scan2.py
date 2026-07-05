import urllib.request, urllib.parse, json, datetime, sys, re
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")

BASE = "http://localhost:8000/api/v1/daily-panchang/"
LAT, LON, LOC = 16.9891, 81.7837, "Rajahmundry"

def fetch(dstr):
    q = urllib.parse.urlencode({"lat": LAT, "lon": LON, "location_name": LOC})
    try:
        with urllib.request.urlopen(f"{BASE}{dstr}?{q}", timeout=25) as r:
            return json.loads(r.read().decode("utf-8")) if r.status == 200 else None
    except Exception:
        return None

def parse_clock(raw):
    if not raw: return None
    s = str(raw).strip()
    ap = re.search(r'(\d{1,2}):(-?\d{1,3})\s*(AM|PM)', s, re.I)
    h24 = re.match(r'^(\d{1,2}):(-?\d{1,3})', s)
    pm = None
    if ap: h = int(ap.group(1)); m = int(ap.group(2)); pm = bool(re.search('pm', ap.group(3), re.I))
    elif h24: h = int(h24.group(1)); m = int(h24.group(2))
    else: return None
    while m < 0: m += 60; h -= 1
    while m >= 60: m -= 60; h += 1
    if pm is not None:
        h = h % 12
        if pm: h += 12
    return (((h % 24) + 24) % 24, m)

def pref(h):  # exact toClock prefix
    if h < 12: return "తె" if h < 4 else "ఉ"
    return "మ" if h < 15 else ("సా" if h < 19 else "రా")

def hm(t): return t[0] * 60 + t[1]
def hhmm(t): return f"{t[0]}:{t[1]:02d}"
def split_win(s):
    if not s: return (None, None)
    p = re.split(r'\s+to\s+', str(s), flags=re.I)
    return (p[0], p[1]) if len(p) >= 2 else (p[0], None)
def valid(d): return bool(d and d.get("sunrise") and parse_clock(d.get("sunrise")) and d.get("tithis"))
def drange(a, b):
    c = a
    while c <= b: yield c; c += datetime.timedelta(days=1)

# range
probe = []; c = datetime.date(2026,6,1); e = datetime.date(2029,1,1)
while c <= e: probe.append(c.isoformat()); c += datetime.timedelta(days=10)
with ThreadPoolExecutor(max_workers=8) as ex:
    vd = [ds for ds, v in ex.map(lambda ds: (ds, valid(fetch(ds))), probe) if v]
mn, mx = min(vd), max(vd)
start = datetime.date.fromisoformat(mn) - datetime.timedelta(days=12)
finish = datetime.date.fromisoformat(mx) + datetime.timedelta(days=12)
alld = [d.isoformat() for d in drange(start, finish)]
with ThreadPoolExecutor(max_workers=8) as ex:
    days = list(ex.map(lambda ds: (ds, fetch(ds)), alld))

# spot checks
print("SPOT CHECKS (raw API):")
for ds, d in days:
    if ds in ("2027-04-01", "2027-04-18") and valid(d):
        a0 = (d.get("auspicious") or [None])[0]
        print(f"  {ds}: sunrise={d['sunrise']}  varjyam={a0 and a0.get('varjyam')}  amrita={a0 and a0.get('amrita')}  #auspicious={len(d.get('auspicious') or [])}")

muh, durm, limb, iss2 = [], [], [], []
scanned = 0
for ds, d in days:
    if not valid(d): continue
    scanned += 1
    srmin = hm(parse_clock(d["sunrise"])); srH = srmin / 60
    wd = datetime.date.fromisoformat(ds).strftime("%a")
    a0 = (d.get("auspicious") or [None])[0]

    # ISSUE 1 — muhurta: window is SHOWN (not omitted) and its start renders ఉ in [4:00,sunrise)
    def straddle_hit(raw, start_h, dur, kind):
        if not raw or start_h is None: return
        if start_h + dur <= srH: return           # omitted -> shown as — (Issue 2)
        st = parse_clock(split_win(raw)[0])
        if st and st[0] >= 4 and hm(st) < srmin:
            muh.append((ds, wd, srmin, kind, hhmm(st)))
    if a0:
        straddle_hit(a0.get("varjyam"), a0.get("varjyam_start_h"), 1.6, "varjyam")
        straddle_hit(a0.get("amrita"), a0.get("amrita_start_h"), 1.5, "amrita")
    for i, dm in enumerate(d.get("durmuhurthams") or []):
        for w in split_win(dm):
            t = parse_clock(w)
            if t and t[0] >= 4 and hm(t) < srmin:
                durm.append((ds, wd, srmin, f"durmuhurtam{i+1}", hhmm(t)))
    # limbs
    lh = []
    for lbl, arr in [("tithi", d.get("tithis")), ("nakṣatra", d.get("nakshatras")), ("yoga", d.get("yogas")), ("karaṇa", d.get("karanas"))]:
        for it in (arr or []):
            t = parse_clock(it.get("end_time"))
            if t and t[0] >= 4 and hm(t) < srmin: lh.append((lbl, hhmm(t)))
    if lh: limb.append((ds, wd, srmin, lh))

    # ISSUE 2 — varjyam renders —
    def before(sh, dur): return sh is not None and sh + dur <= srH
    v_raw = a0.get("varjyam") if a0 else None
    v_sh = a0.get("varjyam_start_h") if a0 else None
    dash = (a0 is None) or before(v_sh, 1.6) or (not v_raw) or (parse_clock(split_win(v_raw)[0]) is None)
    if dash:
        incoming = None
        for a in (d.get("auspicious") or [])[1:]:
            sh = a.get("varjyam_start_h")
            if sh is not None and not before(sh, 1.6): incoming = a.get("varjyam"); break
        iss2.append((ds, wd, len(d.get("auspicious") or []), incoming))

def fmt(x): return f"{x//60}:{x%60:02d}"
print(f"\nScanned {scanned} valid days ({mn} .. {mx}). Sunrise {fmt(min(hm(parse_clock(d['sunrise'])) for _,d in days if valid(d)))}..{fmt(max(hm(parse_clock(d['sunrise'])) for _,d in days if valid(d)))}.")

print("\n" + "="*74)
print(f"ISSUE 1 — muhurta window straddles sunrise, start shows ఉ but should be తె")
print(f"  {len(muh)} days:")
for ds, wd, srmin, kind, t in muh:
    print(f"    {ds} {wd} (sunrise {fmt(srmin)}): {kind} shows 'ఉ {t}' → should be 'తె {t}'")
print(f"\n  durmuhurtam in pre-sunrise zone: {len(durm)} days" + ("" if durm else " (none)"))
for ds, wd, srmin, kind, t in durm[:10]:
    print(f"    {ds} {wd}: {kind} {t}")
print(f"\n  Limb (tithi/nakṣatra/yoga/karaṇa) END times in 4:00..sunrise (also show ఉ, should be తె): {len(limb)} days")
for ds, wd, srmin, lh in limb:
    print(f"    {ds} {wd} (sr {fmt(srmin)}): " + "; ".join(f"{l} {t}" for l, t in lh))

print("\n" + "="*74)
print(f"ISSUE 2 — varjyam renders '—': {len(iss2)} days total")
inc = [x for x in iss2 if x[3]]
print(f"\n  ** {len(inc)} are REAL bugs: '—' shown though a later (incoming) nakṣatra has a varjyam that day: **")
for ds, wd, n, incoming in inc:
    print(f"    {ds} {wd}: app shows '—', but incoming varjyam = {incoming}")
rest = [x for x in iss2 if not x[3]]
from collections import Counter
cnt = Counter(x[2] for x in rest)
print(f"\n  The other {len(rest)} '—' days have NO later varjyam in-day either — likely genuinely varjyam-free vedic days,")
print(f"  not a display bug. (#auspicious-entries distribution: {dict(sorted(cnt.items()))})")

noaus = [(ds, wd) for ds, wd, n, inc in iss2 if n == 0]
print("\n" + "="*74)
print(f"SEPARATE DATA GAP — days with NO auspicious data at all (#auspicious=0): {len(noaus)} days")
for ds, wd in noaus:
    print(f"    {ds} {wd}")
