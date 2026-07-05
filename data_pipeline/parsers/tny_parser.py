import os
import json


def resolve_data_dir(base_dir: str) -> str:
    """Prefer `Docs/Data`, fall back to `docs/Data` for case-sensitive systems."""
    candidates = [
        os.path.join(base_dir, "Docs", "Data"),
        os.path.join(base_dir, "docs", "Data"),
    ]
    for c in candidates:
        if os.path.isdir(c):
            return c
    return candidates[0]


def parse_tny(filepath):
    """
    Parses the highly irregular TNY files (TNY1, TNY2, TNY3, etc.) which contain Tithi,
    Nakshatra, and Yoga ending times.
    Handles multi-line day events and missing endpoints (e.g., 999999100.0).
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()

    current_jd = None
    current_date_str = ""
    current_data = False

    for line in lines:
        if "MOONS RASI TRANSITS" in line or "MOON'S RASI TRANSITS" in line:
            break # Section 2 parser will be separate

        if "JUL DATE" in line or "No  h  m" in line or not line.strip() or line.startswith('-'):
            continue

        parts = line.split()
        if not parts:
            continue
            
        # Check if this line starts with a Julian Date (e.g., 2461486.5)
        is_new_day = False
        try:
            if "." in parts[0] and float(parts[0]) > 2400000:
                is_new_day = True
        except:
            pass

        try:
            if is_new_day:
                current_jd = float(parts[0])
                # A standard complete row has: JD, T(no,h,m), N(no,h,m), Y(no,h,m), Year, Month, Day, (DayOfWeek)
                
                # Extract date from the end of the line
                date_parts = parts[-4:]
                current_date_str = " ".join(date_parts)
                
                # Helper to parse T/N/Y blocks which can be '999999100.0' or 'No h m'
                idx = 1
                
                def parse_block():
                    nonlocal idx
                    if idx >= len(parts): return None
                    if "999999" in parts[idx]:
                        idx += 1
                        return {"no": None, "ends_today": False}
                    else:
                        no = int(parts[idx])
                        h = int(parts[idx+1])
                        m = float(parts[idx+2])
                        idx += 3
                        return {"no": no, "h": h, "m": m, "ends_today": True}

                tithi = parse_block()
                nakshatra = parse_block()
                yoga = parse_block()

                parsed_data.append({
                    "julian_date": current_jd,
                    "date_str": current_date_str,
                    "tithis": [tithi] if tithi and tithi["ends_today"] else [],
                    "nakshatras": [nakshatra] if nakshatra and nakshatra["ends_today"] else [],
                    "yogas": [yoga] if yoga and yoga["ends_today"] else []
                })
                current_data = True
            else:
                # This is a continuation line for the current_jd (multiple endings on same day)
                # We need to figure out which column it belongs to based on character padding.
                # Tithi usually starts around col 12, Nakshatra col 25, Yoga col 38
                
                if len(parts) >= 3 and current_data:
                    col_idx = line.find(parts[0])
                    event = {"no": int(parts[0]), "h": int(parts[1]), "m": float(parts[2]), "ends_today": True}
                    
                    if col_idx < 20:
                        parsed_data[-1]["tithis"].append(event)
                    elif col_idx < 33:
                        parsed_data[-1]["nakshatras"].append(event)
                    else:
                        parsed_data[-1]["yogas"].append(event)
        except Exception as e:
            # Silently skip complex/broken edge cases for the MVP
            pass
            
    return parsed_data


def parse_tny_moon_rasi(filepath):
    """
    Parses the 'MOONS RASI TRANSITS' section from TNY files.

    Returns one row per date, including sentinel rows (`999999 ...`) to preserve raw coverage.
    """
    parsed_data = []

    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, "r") as file:
        lines = file.readlines()

    in_rasi_section = False

    for line in lines:
        if "MOONS RASI TRANSITS" in line or "MOON'S RASI TRANSITS" in line:
            in_rasi_section = True
            continue
        if not in_rasi_section:
            continue
        if "No  h  m" in line or not line.strip() or line.startswith("-"):
            continue

        parts = line.split()
        if len(parts) < 2:
            continue

        try:
            jd = float(parts[0])
            date_parts = parts[-4:]
            date_str = " ".join(date_parts)

            # Sentinel row: "999999 99.999"
            if "999999" in parts[1]:
                parsed_data.append(
                    {
                        "julian_date": jd,
                        "date_str": date_str,
                        "rasi_no": None,
                        "h": None,
                        "m": None,
                        "ends_today": False,
                    }
                )
                continue

            # Event row: "<rasi_no> <h> <m.xxx>"
            if len(parts) >= 4:
                parsed_data.append(
                    {
                        "julian_date": jd,
                        "date_str": date_str,
                        "rasi_no": int(parts[1]),
                        "h": int(parts[2]),
                        "m": float(parts[3]),
                        "ends_today": True,
                    }
                )
        except Exception:
            # Keep parser tolerant to occasional malformed footer/control lines.
            pass

    return parsed_data


if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    data_dir = resolve_data_dir(base_dir)

    tny_files = ['TNY1', 'TNY1 2028', 'TNY2', 'TNY3']
    for file_name in tny_files:
        file_path = os.path.join(data_dir, file_name)
        data = parse_tny(file_path)
        moon_rasi = parse_tny_moon_rasi(file_path)
        print(f"Successfully parsed {len(data)} main rows from {file_name}.")
        print(f"Successfully parsed {len(moon_rasi)} moon-rasi rows from {file_name}.")
