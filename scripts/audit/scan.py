import urllib.request, urllib.parse, json, datetime, sys, re
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")

BASE = "http://localhost:8000/api/v1/daily-panchang/"
LAT, LON, LOC = 16.9891, 81.7837, "Rajahmundry"

def fetch(dstr):
    q = urllib.parse.urlencode({"lat": LAT, "lon": LON, "location_name": LOC})
    try:
        with urllib.request.urlopen(f"{BASE}{dstr}?{q}", timeout=25) as r:
            if r.status != 200: return None
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return None

def parse_clock(raw):
    if not raw: return None
    s = str(raw).strip()
    ap = re.search(r'(\d{1,2}):(-?\d{1,3})\s*(AM|PM)', s, re.I)
    h24 = re.match(r'^(\d{1,2}):(-?\d{1,3})', s)
    pm = None
    if ap:
        h = int(ap.group(1)); m = int(ap.group(2)); pm = bool(re.search('pm', ap.group(3), re.I))
    elif h24:
        h = int(h24.group(1)); m = int(h24.group(2))
    else:
        return None
    while m < 0: m += 60; h -= 1
    while m >= 60: m -= 60; h += 1
    if pm is not None:
        h = h % 12
        if pm: h += 12
    h = ((h % 24) + 24) % 24
    return (h, m)

def prefix(h):
    if h < 12: return "TE" if h < 4 else "U"          # తె / ఉ
    return "MA" if h < 15 else ("SA" if h < 19 else "RA")

def hm(t): return t[0] * 60 + t[1]

def split_window(s):
    if not s: return (None, None)
    parts = re.split(r'\s+to\s+', str(s), flags=re.I)
    return (parts[0], parts[1]) if len(parts) >= 2 else (parts[0], None)

def valid(d):
    return bool(d and d.get("sunrise") and parse_clock(d.get("sunrise")) and d.get("tithis"))

def drange(a, b):
    cur = a
    while cur <= b:
        yield cur; cur += datetime.timedelta(days=1)

# ---- coarse probe to find the data's valid date range ----
probe = []
c = datetime.date(2026, 6, 1); end = datetime.date(2029, 1, 1)
while c <= end:
    probe.append(c.isoformat()); c += datetime.timedelta(days=10)
with ThreadPoolExecutor(max_workers=8) as ex:
    res = list(ex.map(lambda ds: (ds, valid(fetch(ds))), probe))
valids = [ds for ds, v in res if v]
if not valids:
    print("No valid dates — backend down or data missing?"); sys.exit()
mn, mx = min(valids), max(valids)
start = datetime.date.fromisoformat(mn) - datetime.timedelta(days=12)
finish = datetime.date.fromisoformat(mx) + datetime.timedelta(days=12)
print(f"Coarse valid range: {mn} .. {mx}  -> daily scan {start} .. {finish}")

all_dates = [d.isoformat() for d in drange(start, finish)]
with ThreadPoolExecutor(max_workers=8) as ex:
    days = list(ex.map(lambda ds: (ds, fetch(ds)), all_dates))

issue1_muh, issue1_limb = [], []
issue2 = []
scanned = 0; sr_lo, sr_hi = 24 * 60, 0

for ds, d in days:
    if not valid(d): continue
    scanned += 1
    sr = parse_clock(d["sunrise"]); srmin = hm(sr)
    sr_lo = min(sr_lo, srmin); sr_hi = max(sr_hi, srmin)
    wd = datetime.date.fromisoformat(ds).strftime("%a")

    # ---- Issue 1: time in [4:00, sunrise) renders ఉ, should be తె ----
    muh_hits, limb_hits = [], []
    def check(bucket, label, raw):
        t = parse_clock(raw)
        if t and t[0] >= 4 and hm(t) < srmin:
            bucket.append((label, f"{t[0]:d}:{t[1]:02d}"))
    ausp0 = (d.get("auspicious") or [None])[0]
    if ausp0:
        vs, ve = split_window(ausp0.get("varjyam")); check(muh_hits, "varjyam", vs); check(muh_hits, "varjyam-end", ve)
        a1, a2 = split_window(ausp0.get("amrita")); check(muh_hits, "amrita", a1); check(muh_hits, "amrita-end", a2)
    for i, dm in enumerate(d.get("durmuhurthams") or []):
        s, e = split_window(dm); check(muh_hits, f"durmuhurtam{i+1}", s); check(muh_hits, f"durmuhurtam{i+1}-end", e)
    for lbl, arr in [("tithi", d.get("tithis")), ("nak", d.get("nakshatras")), ("yoga", d.get("yogas")), ("karana", d.get("karanas"))]:
        for it in (arr or []):
            check(limb_hits, f"{lbl}", it.get("end_time"))
    if muh_hits: issue1_muh.append((ds, wd, srmin, muh_hits))
    elif limb_hits: issue1_limb.append((ds, wd, srmin, limb_hits))

    # ---- Issue 2: varjyam renders '—' ----
    srH = srmin / 60
    def before(sh, dur): return sh is not None and (sh + dur) <= srH
    v_raw = ausp0.get("varjyam") if ausp0 else None
    v_sh = ausp0.get("varjyam_start_h") if ausp0 else None
    dash = (ausp0 is None) or before(v_sh, 1.6) or (not v_raw) or (parse_clock(split_window(v_raw)[0]) is None)
    if dash:
        why = "no-auspicious" if ausp0 is None else ("ends-before-sunrise" if before(v_sh, 1.6) else "empty")
        incoming = None
        for a in (d.get("auspicious") or [])[1:]:
            sh = a.get("varjyam_start_h")
            if sh is not None and not before(sh, 1.6):
                incoming = a.get("varjyam"); break
        issue2.append((ds, wd, why, incoming))

def fmt(mn): return f"{mn//60:d}:{mn%60:02d}"
print(f"\nScanned {scanned} valid days. Sunrise ranges {fmt(sr_lo)}..{fmt(sr_hi)} (so the 'wrong prefix' zone is 4:00 .. sunrise).")

print("\n" + "=" * 72)
print(f"ISSUE 1  (pre-sunrise time shows ఉ, should show తె)")
print(f"  Muhurta-window days (amrita/varjyam/durmuhurtam in zone): {len(issue1_muh)}")
for ds, wd, srmin, hits in issue1_muh:
    s = "; ".join(f"{l} {hh}" for l, hh in hits)
    print(f"    {ds} {wd} (sunrise {fmt(srmin)}): {s}")
print(f"  Limb-only days (tithi/nakṣatra/yoga/karana end in zone, no muhurta): {len(issue1_limb)}")
for ds, wd, srmin, hits in issue1_limb[:12]:
    s = "; ".join(f"{l} {hh}" for l, hh in hits[:3])
    print(f"    {ds} {wd} (sunrise {fmt(srmin)}): {s}")
if len(issue1_limb) > 12: print(f"    ... +{len(issue1_limb) - 12} more limb-only days")

print("\n" + "=" * 72)
print(f"ISSUE 2  (varjyam renders '—')  : {len(issue2)} days")
inc = [x for x in issue2 if x[3]]
print(f"  of which {len(inc)} have an INCOMING-nakṣatra varjyam that would fill the '—':")
for ds, wd, why, incoming in inc[:30]:
    print(f"    {ds} {wd}: incoming varjyam = {incoming}   ({why})")
if len(inc) > 30: print(f"    ... +{len(inc) - 30} more")
other = [x for x in issue2 if not x[3]]
if other:
    print(f"  {len(other)} more '—' days with no later varjyam either (reasons): " +
          ", ".join(sorted({x[2] for x in other})))
