import os
import json

def parse_aysm(filepath):
    """
    Parses the 97AYSM file which contains multiple columns of Julian Dates
    and coordinates (degrees, minutes, seconds) representing some astronomical values.
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()

    for line in lines:
        if not line.strip() or line.strip() == "1":
            continue

        parts = line.split()
        # Each line has JD, D, M, S repeated 3 times + Date info
        if len(parts) >= 16:
            try:
                jd = float(parts[0])
                
                # Coordinate 1
                deg1 = int(parts[1])
                min1 = int(parts[2])
                sec1 = float(parts[3])
                dec1 = round(deg1 + (min1 / 60.0) + (sec1 / 3600.0), 6)
                
                # Coordinate 2
                jd2 = float(parts[4])
                deg2 = int(parts[5])
                min2 = int(parts[6])
                sec2 = float(parts[7])
                dec2 = round(deg2 + (min2 / 60.0) + (sec2 / 3600.0), 6)
                
                # Coordinate 3
                jd3 = float(parts[8])
                deg3 = int(parts[9])
                min3 = int(parts[10])
                sec3 = float(parts[11])
                dec3 = round(deg3 + (min3 / 60.0) + (sec3 / 3600.0), 6)
                
                year = int(parts[12])
                month = parts[13]
                day = int(parts[14])
                day_of_week = parts[15].strip("()")
                
                parsed_data.append({
                    "julian_date": jd,
                    "coord_1": {"deg": deg1, "min": min1, "sec": sec1, "decimal_deg": dec1},
                    "coord_2": {"deg": deg2, "min": min2, "sec": sec2, "decimal_deg": dec2},
                    "coord_3": {"deg": deg3, "min": min3, "sec": sec3, "decimal_deg": dec3},
                    "date": f"{year}-{month}-{day:02d}",
                    "day_of_week": day_of_week
                })
            except ValueError:
                pass

    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', '97AYSM')
    
    data = parse_aysm(file_path)
    print(f"Successfully parsed {len(data)} AYSM records.")
    if data:
        print("Sample JSON:")
        print(json.dumps(data[:3], indent=4))
