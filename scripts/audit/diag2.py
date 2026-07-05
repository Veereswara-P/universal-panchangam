import urllib.request, urllib.parse, json, sys, datetime
sys.stdout.reconfigure(encoding="utf-8")
BASE="http://localhost:8000/api/v1/daily-panchang/"
LAT,LON,LOC=16.9891,81.7837,"Rajahmundry"
def fetch(ds):
    q=urllib.parse.urlencode({"lat":LAT,"lon":LON,"location_name":LOC})
    with urllib.request.urlopen(f"{BASE}{ds}?{q}",timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))
# For each empty day, show day-1, day, day+1 nakshatra end events to prove the span
for center in ["2027-03-30","2027-11-10","2028-01-31"]:
    c=datetime.date.fromisoformat(center)
    print(f"=== around {center} ===")
    for off in (-1,0,1):
        ds=(c+datetime.timedelta(days=off)).isoformat()
        d=fetch(ds)
        naks=d.get("nakshatras") or []
        nl=[f"nak#{n.get('no')} ends {n.get('h')}:{str(n.get('m')).zfill(2)}" for n in naks]
        print(f"  {ds}: sunrise {d.get('sunrise')}  nak_endings={nl if nl else 'NONE'}")
    print()
