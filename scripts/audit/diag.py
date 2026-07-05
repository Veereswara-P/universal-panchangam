import urllib.request, urllib.parse, json, sys
sys.stdout.reconfigure(encoding="utf-8")
BASE="http://localhost:8000/api/v1/daily-panchang/"
LAT,LON,LOC=16.9891,81.7837,"Rajahmundry"
DAYS=["2027-03-30","2027-04-22","2027-06-21","2027-07-15","2027-07-26","2027-08-19",
      "2027-09-12","2027-11-10","2027-12-03","2027-12-28","2028-01-31","2028-02-25","2028-03-21"]

def fetch(ds):
    q=urllib.parse.urlencode({"lat":LAT,"lon":LON,"location_name":LOC})
    with urllib.request.urlopen(f"{BASE}{ds}?{q}",timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))

for ds in DAYS:
    d=fetch(ds)
    naks=d.get("nakshatras") or []
    tith=d.get("tithis") or []
    ausp=d.get("auspicious") or []
    nlist=[f"no{n.get('no')}@{n.get('h')}:{str(n.get('m')).zfill(2)}({n.get('ghatis')})" for n in naks]
    print(f"{ds}: sunrise={d.get('sunrise')}  #nak={len(naks)} #tithi={len(tith)} #ausp={len(ausp)}")
    print(f"    nakshatras: {nlist}")
    if not naks:
        print(f"    !! NO NAKSHATRAS  tithis={[t.get('no') for t in tith]}")
