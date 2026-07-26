#!/usr/bin/env python3
"""
Builds Docs/Data/Horizons_1min_Sun_Moon.xlsx from the per-minute JPL Horizons
RA/Dec CSVs (sun_radec_2027_2028.csv, moon_radec_2027_2028.csv), in the same
layout pata_engine.py already reads for the 30-minute source
(Docs/Data/Horizons_30min_Sun_Moon.xlsx):

    Date (UT) | Sun Dec (deg) | Sun Dec (DMS) | Moon Dec (deg) | Moon Dec (DMS)

sun_radec_2027_2028.csv and moon_radec_2027_2028.csv share the exact same
Date_UT sequence (verified: both span 2027-03-22 00:00 -> 2028-06-22 00:00 UT
at 1-minute steps, one row per timestamp), so the two files are streamed in
lockstep rather than joined via a lookup.

Usage: python3 build_horizons_1min_xlsx.py
"""

import csv
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook

ROOT = Path(__file__).resolve().parent
SUN_CSV = ROOT / "sun_radec_2027_2028.csv"
MOON_CSV = ROOT / "moon_radec_2027_2028.csv"
OUT_XLSX = ROOT / "Docs" / "Data" / "Horizons_1min_Sun_Moon.xlsx"

SHEET_NAME = "Declination (1 min)"
SOURCE_NOTE = (
    "Source: JPL Horizons, Apparent RA/DEC (True Equator & Equinox of Date), "
    "Geocentric, 1-minute steps, UT"
)


def dms_to_deg(dms: str) -> float:
    """'+00 27 14.0' / '-00 51 58.3' -> signed decimal degrees."""
    sign = -1.0 if dms.strip().startswith("-") else 1.0
    d, m, s = dms.strip().lstrip("+-").split()
    return sign * (int(d) + int(m) / 60.0 + float(s) / 3600.0)


def main():
    wb = Workbook(write_only=True)
    ws = wb.create_sheet(SHEET_NAME)
    ws.append([
        "Date (UT)", "Sun Dec (deg)", "Sun Dec (DMS)",
        "Moon Dec (deg)", "Moon Dec (DMS)", None, SOURCE_NOTE,
    ])

    total = 0
    with open(SUN_CSV, newline="") as sf, open(MOON_CSV, newline="") as mf:
        sun_reader = csv.DictReader(sf)
        moon_reader = csv.DictReader(mf)
        for srow, mrow in zip(sun_reader, moon_reader):
            if srow["Date_UT"] != mrow["Date_UT"]:
                raise ValueError(
                    f"row {total}: date mismatch {srow['Date_UT']!r} != {mrow['Date_UT']!r}"
                )
            dt = datetime.strptime(srow["Date_UT"], "%Y-%b-%d %H:%M")
            sun_dms = srow["DEC_apparent_DMS"]
            moon_dms = mrow["DEC_apparent_DMS"]
            ws.append([
                dt,
                round(dms_to_deg(sun_dms), 5),
                sun_dms,
                round(dms_to_deg(moon_dms), 5),
                moon_dms,
            ])
            total += 1
            if total % 100000 == 0:
                print(f"  {total} rows...", flush=True)

    wb.save(OUT_XLSX)
    print(f"Done: {total} rows -> {OUT_XLSX}")


if __name__ == "__main__":
    main()
