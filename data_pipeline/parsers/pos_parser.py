import os
import re
import json

def parse_pos_out(filepath):
    """
    Parses the highly specific POS.OUT astronomical ephemeris file.
    Extracts Planet Number (pno), Julian Date (jd), Right Ascension (ra), 
    Declination (dec), Distance (dist), and Date.
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()
        
        # Skip the header line
        data_lines = lines[1:]
        
        for line in data_lines:
            line = line.strip()
            if not line:
                continue
            
            # Using regex to carefully match the fixed/spaced structure
            # Example line:
            # 0   61486.5    0  4 11.185   218.547    0 27 12.950  1420.370   .9961566   .0002813    8.8281  964.8884  12  6 55.6715 2027 Mar 22
            # We can split by multiple spaces, but ra and dec have internal spaces.
            
            # A more robust approach: fixed column slicing or greedy regex.
            # Let's use a regex that captures the blocks
            pattern = r"^\s*(\d+)\s+([\d\.]+)\s+(\d+)\s+(\d+)\s+([\d\.]+)\s+([\d\.\-]+)\s+([\-\d]+)\s+(\d+)\s+([\d\.]+)\s+([\d\.\-]+)\s+([\d\.\-]+)\s+([\d\.\-]+)\s+([\d\.\-]+)\s+([\d\.\-]+)\s+(\d+)\s+(\d+)\s+([\d\.]+)\s+(\d{4})\s+([A-Za-z]+)\s+(\d+)$"
            
            # Pre-process line to handle FORTRAN missing spaces on negative numbers
            # e.g., "-22-53-55.680" -> " -22 -53 -55.680"
            line = line.replace("-", " -")
            parts = line.split()
            
            try:
                # pno
                pno = int(parts[0])
                jd = float(parts[1])
                
                # RA is parts 2, 3, 4 (HH MM SS.SSS)
                ra_h = int(parts[2])
                ra_m = abs(int(parts[3]))
                ra_s = abs(float(parts[4]))
                
                # ist dif is part 5
                ist_dif = float(parts[5])
                
                # Dec is parts 6, 7, 8 (DD MM SS.SSS)
                dec_d = int(parts[6])
                dec_m = abs(int(parts[7]))
                dec_s = abs(float(parts[8]))
                
                # dif is part 9
                dec_dif = float(parts[9])
                
                # dist is part 10
                dist = float(parts[10])
                
                # dist dif is part 11
                dist_dif = float(parts[11])
                
                # hp is part 12
                hp = float(parts[12])
                
                # sd is part 13
                sd = float(parts[13])
                
                # e.transit is parts 14, 15, 16 (HH MM SS.SSS)
                et_h = int(parts[14])
                et_m = abs(int(parts[15]))
                et_s = abs(float(parts[16]))
                
                # calr date is parts 17, 18, 19 (YYYY MMM DD)
                year = int(parts[17])
                month_str = parts[18]
                day = int(parts[19])
                
                # Calculate decimal degrees for RA and Dec
                ra_decimal = ra_h + (ra_m / 60.0) + (ra_s / 3600.0)
                # Handle negative declination correctly
                sign = -1 if dec_d < 0 or '-' in parts[6] else 1
                dec_decimal = sign * (abs(dec_d) + (dec_m / 60.0) + (dec_s / 3600.0))
                
                parsed_data.append({
                    "pno": pno,
                    "julian_date": jd,
                    "date": f"{year}-{month_str}-{day:02d}",
                    "right_ascension": {
                        "h": ra_h, "m": ra_m, "s": ra_s, "decimal_hours": ra_decimal
                    },
                    "declination": {
                        "d": dec_d, "m": dec_m, "s": dec_s, "decimal_degrees": dec_decimal
                    },
                    "distance_au": dist,
                    "horizontal_parallax": hp,
                    "semi_diameter": sd,
                    "transit_time": f"{et_h:02d}:{et_m:02d}:{et_s:07.4f}"
                })
            except Exception as e:
                print(f"Error parsing line: {line}\nException: {e}")
                continue
                
    return parsed_data

if __name__ == "__main__":
    # Adjust path relative to where script is executed
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', 'POS.OUT')
    
    print(f"Parsing {file_path}...")
    data = parse_pos_out(file_path)
    
    print(f"Successfully parsed {len(data)} records.")
    if data:
        print("Sample of first 2 records (JSON):")
        print(json.dumps(data[:2], indent=4))
