#!/usr/bin/env python3
"""
JPL Horizons - Geocentric apparent RA/DEC ephemeris for the Moon and the Sun.

Settings (as requested):
  Target Bodies    : Moon [301] and Sun [10]
  Observer Location: Geocentric [500@399]
  Time Span        : 2027-03-22 -> 2028-06-22 UT
  Step             : 1 minute
  Quantity         : 2 (apparent RA & DEC)

Each body's full span is ~659,500 rows, which far exceeds the Horizons
per-request cap (~90,000). The script splits the range into 30-day chunks,
fetches each, and appends all rows into one CSV per body.

Outputs:
    moon_radec_2027_2028.csv
    sun_radec_2027_2028.csv

Usage:
    python3 moon_ephemeris.py
Requires: Python 3 + requests  (pip install requests)
"""

import csv
import re
import sys
import time
from datetime import date, timedelta

import requests

URL = "https://ssd.jpl.nasa.gov/api/horizons.api"

# body id -> output filename
BODIES = {
    "301": "moon_radec_2027_2028.csv",   # Moon
    "10": "sun_radec_2027_2028.csv",     # Sun
}

START = date(2027, 3, 22)
STOP = date(2028, 6, 22)
CHUNK_DAYS = 30            # ~43,200 rows per chunk, safely under the cap

BASE_PARAMS = {
    "format": "text",
    "OBJ_DATA": "'NO'",
    "MAKE_EPHEM": "'YES'",
    "EPHEM_TYPE": "'OBSERVER'",
    "CENTER": "'500@399'",           # Geocentric
    "STEP_SIZE": "'1 MINUTES'",
    "QUANTITIES": "'2'",             # Apparent RA & DEC
}

ROW_RE = re.compile(
    r"\s*(\d{4}-\w{3}-\d{2}\s+\d{2}:\d{2})\s+"
    r"([\d ]+\.\d+)\s+([+-]?[\d ]+\.\d+)\s*$"
)


def fetch_chunk(body, start, stop):
    params = dict(BASE_PARAMS)
    params["COMMAND"] = f"'{body}'"
    params["START_TIME"] = f"'{start.isoformat()}'"
    params["STOP_TIME"] = f"'{stop.isoformat()}'"
    r = requests.get(URL, params=params, timeout=180)
    r.raise_for_status()
    text = r.text
    if "$$SOE" not in text or "$$EOE" not in text:
        sys.stderr.write(f"No data block for {body} {start}..{stop}:\n{text[:1500]}\n")
        return []
    block = text.split("$$SOE", 1)[1].split("$$EOE", 1)[0].strip("\n")
    rows = []
    for line in block.splitlines():
        m = ROW_RE.match(line.rstrip())
        if m:
            rows.append([m.group(1), m.group(2).strip(), m.group(3).strip()])
    return rows


def build_body(body, out_csv):
    print(f"\n=== Body {body} -> {out_csv} ===")
    seen = set()
    total = 0
    with open(out_csv, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["Date_UT", "RA_apparent_HMS", "DEC_apparent_DMS"])

        seg_start = START
        while seg_start < STOP:
            seg_stop = min(seg_start + timedelta(days=CHUNK_DAYS), STOP)
            print(f"  Fetching {seg_start} -> {seg_stop} ...", flush=True)
            for row in fetch_chunk(body, seg_start, seg_stop):
                if row[0] in seen:      # de-dup shared chunk boundary
                    continue
                seen.add(row[0])
                w.writerow(row)
                total += 1
            seg_start = seg_stop
            time.sleep(1)              # be polite to the API
    print(f"  Done: {total} rows -> {out_csv}")


def main():
    for body, out_csv in BODIES.items():
        build_body(body, out_csv)
    print("\nAll done.")


if __name__ == "__main__":
    main()
