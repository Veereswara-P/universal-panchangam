import urllib.request, urllib.parse, json, sys
sys.stdout.reconfigure(encoding="utf-8")
BASE="http://localhost:8000/api/v1/daily-panchang/"
LAT,LON,LOC=16.9891,81.7837,"Rajahmundry"
def fetch(ds):
    q=urllib.parse.urlencode({"lat":LAT,"lon":LON,"location_name":LOC})
    with urllib.request.urlopen(f"{BASE}{ds}?{q}",timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))
CHECK=["2027-07-04","2027-09-30","2027-11-28","2028-03-26",
       "2028-04-11","2028-04-14","2028-04-15","2028-04-16","2028-04-17","2028-04-18","2028-04-19","2028-04-20"]
for ds in CHECK:
    d=fetch(ds)
    print(f"{ds}: #tithi={len(d.get('tithis') or [])} #nak={len(d.get('nakshatras') or [])} "
          f"#yoga={len(d.get('yogas') or [])} #karana={len(d.get('karanas') or [])}  sunrise={d.get('sunrise')}")
