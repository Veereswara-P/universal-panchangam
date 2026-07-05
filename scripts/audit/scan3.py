import urllib.request, urllib.parse, json, datetime, sys, re
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")

BASE="http://localhost:8000/api/v1/daily-panchang/"
LAT,LON,LOC=16.9891,81.7837,"Rajahmundry"

def fetch(dstr):
    q=urllib.parse.urlencode({"lat":LAT,"lon":LON,"location_name":LOC})
    try:
        with urllib.request.urlopen(f"{BASE}{dstr}?{q}",timeout=25) as r:
            return json.loads(r.read().decode("utf-8")) if r.status==200 else None
    except Exception: return None

def pc(raw):
    if not raw: return None
    s=str(raw).strip(); ap=re.search(r'(\d{1,2}):(-?\d{1,3})\s*(AM|PM)',s,re.I); h24=re.match(r'^(\d{1,2}):(-?\d{1,3})',s); pm=None
    if ap: h=int(ap.group(1)); m=int(ap.group(2)); pm=bool(re.search('pm',ap.group(3),re.I))
    elif h24: h=int(h24.group(1)); m=int(h24.group(2))
    else: return None
    while m<0: m+=60;h-=1
    while m>=60: m-=60;h+=1
    if pm is not None: h=h%12;  h=h+12 if pm else h
    return (((h%24)+24)%24)*60+m

def valid(d): return bool(d and d.get("sunrise") and pc(d.get("sunrise")) and d.get("tithis"))
def drange(a,b):
    c=a
    while c<=b: yield c; c+=datetime.timedelta(days=1)

# range
probe=[];c=datetime.date(2027,3,20);e=datetime.date(2028,4,25)
while c<=e: probe.append(c.isoformat()); c+=datetime.timedelta(days=1)
with ThreadPoolExecutor(max_workers=8) as ex:
    days=list(ex.map(lambda ds:(ds,fetch(ds)),probe))

def before(sh,dur,srH): return sh is not None and sh+dur<=srH
def old_win(ausps,wk,shk,dur,srH):
    a0=ausps[0] if ausps else None
    if not a0: return "—"
    raw=a0.get(wk)
    if before(a0.get(shk),dur,srH) or not raw: return "—"
    return raw
def new_win(ausps,wk,shk,dur,srH):
    for a in ausps:
        raw=a.get(wk)
        if raw and not before(a.get(shk),dur,srH): return raw
    return "—"

vch=[]; ach=[]; scanned=0
for ds,d in days:
    if not valid(d): continue
    scanned+=1
    srH=pc(d["sunrise"])/60
    ausps=d.get("auspicious") or []
    wd=datetime.date.fromisoformat(ds).strftime("%a")
    ov=old_win(ausps,"varjyam","varjyam_start_h",1.6,srH); nv=new_win(ausps,"varjyam","varjyam_start_h",1.6,srH)
    if ov!=nv: vch.append((ds,wd,ov,nv))
    oa=old_win(ausps,"amrita","amrita_start_h",1.5,srH); na=new_win(ausps,"amrita","amrita_start_h",1.5,srH)
    if oa!=na: ach.append((ds,wd,oa,na))

print(f"Scanned {scanned} valid days.\n")
print("="*74)
print(f"VARJYAM changed by the fix: {len(vch)} days (old → new)")
for ds,wd,o,n in vch: print(f"  {ds} {wd}:  {o}   →   {n}")
print("\n"+"="*74)
print(f"AMRITA changed by the fix: {len(ach)} days (old → new)")
for ds,wd,o,n in ach: print(f"  {ds} {wd}:  {o}   →   {n}")
