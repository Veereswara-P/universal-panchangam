import urllib.request, urllib.parse, json, sys, datetime
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")
BASE="http://localhost:8000/api/v1/daily-panchang/"
LAT,LON,LOC=16.9891,81.7837,"Rajahmundry"
def fetch(ds):
    q=urllib.parse.urlencode({"lat":LAT,"lon":LON,"location_name":LOC})
    try:
        with urllib.request.urlopen(f"{BASE}{ds}?{q}",timeout=25) as r:
            return json.loads(r.read().decode("utf-8")) if r.status==200 else None
    except Exception: return None
def valid(d): return bool(d and d.get("sunrise") and d.get("tithis") is not None)
c=datetime.date(2027,3,20); e=datetime.date(2028,4,20); ds=[]
while c<=e: ds.append(c.isoformat()); c+=datetime.timedelta(days=1)
with ThreadPoolExecutor(max_workers=8) as ex:
    days=list(ex.map(lambda x:(x,fetch(x)),ds))
zt=[];zn=[];zy=[];zk=[];scanned=0
for x,d in days:
    if not valid(d): continue
    scanned+=1
    wd=datetime.date.fromisoformat(x).strftime("%a")
    if len(d.get("tithis") or [])==0: zt.append(x+" "+wd)
    if len(d.get("nakshatras") or [])==0: zn.append(x+" "+wd)
    if len(d.get("yogas") or [])==0: zy.append(x+" "+wd)
    if len(d.get("karanas") or [])==0: zk.append(x+" "+wd)
print(f"Scanned {scanned} valid days.\n")
print(f"EMPTY TITHI rows:     {len(zt)}  {zt}")
print(f"EMPTY NAKSHATRA rows: {len(zn)}")
for v in zn: print("   ",v)
print(f"EMPTY YOGA rows:      {len(zy)}")
for v in zy: print("   ",v)
print(f"EMPTY KARANA rows:    {len(zk)}  {zk}")
