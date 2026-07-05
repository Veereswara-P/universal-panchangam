import os
import json

def parse_npln(filepath):
    """
    Parses the NPLN file which contains planetary positions and related data.
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()

    for line in lines:
        if not line.strip():
            continue

        parts = line.split()
        if len(parts) >= 12:
            try:
                planet_id = int(parts[0])
                jd = float(parts[1])
                deg = int(parts[2])
                minute = int(parts[3])
                sec = float(parts[4])
                
                val1 = float(parts[5])
                val2 = float(parts[6])
                val3 = float(parts[7])
                
                year = int(parts[8])
                month = parts[9]
                day = int(parts[10])
                day_of_week = parts[11].strip("()")
                
                # Convert degrees, minutes, seconds to decimal degrees
                decimal_degrees = deg + (minute / 60.0) + (sec / 3600.0)
                
                parsed_data.append({
                    "planet_id": planet_id,
                    "julian_date": jd,
                    "position": {
                        "deg": deg,
                        "min": minute,
                        "sec": sec,
                        "decimal_deg": round(decimal_degrees, 6)
                    },
                    "values": [val1, val2, val3],
                    "date": f"{year}-{month}-{day:02d}",
                    "day_of_week": day_of_week
                })
            except Exception as e:
                # Some lines might be headers or irregular
                pass

    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', 'NPLN 2027-28.txt')
    
    data = parse_npln(file_path)
    print(f"Successfully parsed {len(data)} NPLN records.")
    if data:
        print("Sample JSON:")
        print(json.dumps(data[:3], indent=4))
