import os
import json

def parse_glonpt(filepath):
    """
    Parses the GLONPT file which contains Geocentric Apparent Longitude and Latitude.
    Extracts pno, jd, apparent longitude, varn, latitude, and date.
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
                
            # Pre-process line for missing spaces on negative signs
            line = line.replace("-", " -")
            parts = line.split()
            
            try:
                pno = int(parts[0])
                jd = float(parts[1])
                
                # Apparent Longitude: D M S.SSS
                lon_d = int(parts[2])
                lon_m = abs(int(parts[3]))
                lon_s = abs(float(parts[4]))
                
                # Varn: D M S.SSS
                varn_d = int(parts[5])
                varn_m = abs(int(parts[6]))
                varn_s = abs(float(parts[7]))
                
                # Latitude: D M S.SSS
                lat_d = int(parts[8])
                lat_m = abs(int(parts[9]))
                lat_s = abs(float(parts[10]))
                
                # Date
                year = int(parts[11])
                month_str = parts[12]
                day = int(parts[13])
                
                # Convert to Decimal Degrees
                lon_dec = lon_d + (lon_m / 60.0) + (lon_s / 3600.0)
                
                # Handle negative latitude
                lat_sign = -1 if lat_d < 0 or '-' in parts[8] else 1
                lat_dec = lat_sign * (abs(lat_d) + (lat_m / 60.0) + (lat_s / 3600.0))

                varn_sign = -1 if varn_d < 0 or "-" in parts[5] else 1
                varn_dec = varn_sign * (abs(varn_d) + (varn_m / 60.0) + (varn_s / 3600.0))

                parsed_data.append({
                    "pno": pno,
                    "julian_date": jd,
                    "date": f"{year}-{month_str}-{day:02d}",
                    "apparent_longitude_deg": lon_dec,
                    "latitude_deg": lat_dec,
                    "varn_deg_per_day": varn_dec,
                    "raw_longitude": {"d": lon_d, "m": lon_m, "s": lon_s},
                    "raw_varn": {"d": varn_d, "m": varn_m, "s": varn_s},
                    "raw_latitude": {"d": lat_d, "m": lat_m, "s": lat_s}
                })
            except Exception as e:
                pass # Ignore headers like "pno jd app longitude..."
                
    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', 'GLONPT')
    
    data = parse_glonpt(file_path)
    print(f"Successfully parsed {len(data)} GLONPT records.")
    if data:
        print("Sample JSON:")
        print(json.dumps(data[:1], indent=4))
