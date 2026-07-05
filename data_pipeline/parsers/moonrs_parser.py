import os
import json
import re

def parse_time(time_str):
    """Parse time string like '1-41' or ' 2 17' into minutes. Returns None if missing."""
    time_str = time_str.strip()
    if not time_str or time_str.startswith('-'):
        return None
        
    parts = re.split(r'[- ]+', time_str)
    if len(parts) == 2:
        try:
            return int(parts[0]) * 60 + int(parts[1])
        except ValueError:
            return None
    return None

def parse_moonrs_multi_lat(filepath):
    """
    Parses MOONRS.TXT format with multiple latitudes (0, 10, 20, 30, 40, 50).
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()

    latitudes = [0, 10, 20, 30, 40, 50]
    
    for line in lines:
        if not line.strip() or line.startswith('-') or "rise" in line or "h. m." in line or "LAT" in line or "Longitude" in line:
            continue

        parts = line.split()
        
        # A valid line will have Year/Month/Day + 12 time strings (some might be ----)
        # However, split() splits by whitespace, and a missing date might be combined?
        # Let's extract date first
        match = re.match(r'\s*(\d{4})/\s*(\d{1,2})/\s*(\d{1,2})\s+(.*)', line)
        if match:
            year, month, day, times_str = match.groups()
            times = re.findall(r'(\d+[- ]\d+|----+)', times_str)
            
            if len(times) == 12:
                daily_data = {
                    "date": f"{year}-{int(month):02d}-{int(day):02d}",
                    "latitudes": {}
                }
                
                for i, lat in enumerate(latitudes):
                    rise_str = times[i*2]
                    set_str = times[i*2 + 1]
                    
                    daily_data["latitudes"][str(lat)] = {
                        "rise": parse_time(rise_str),
                        "set": parse_time(set_str)
                    }
                    
                parsed_data.append(daily_data)

    return parsed_data

def parse_moonrs_central(filepath):
    """
    Parses MONRS central format for a specific location.
    """
    parsed_data = []
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return []

    with open(filepath, 'r') as file:
        lines = file.readlines()

    for line in lines:
        if not line.strip() or line.startswith('-') or "Location" in line or "Latitude" in line or "Date" in line or "h. m." in line or "all times" in line:
            continue

        match = re.match(r'\s*(\d{4})/\s*(\d{1,2})/\s*(\d{1,2})\s+(.*)', line)
        if match:
            year, month, day, times_str = match.groups()
            times = re.findall(r'(\d+[- ]\d+|----+)', times_str)
            
            if len(times) == 2:
                parsed_data.append({
                    "date": f"{year}-{int(month):02d}-{int(day):02d}",
                    "rise": parse_time(times[0]),
                    "set": parse_time(times[1])
                })

    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    
    multi_path = os.path.join(base_dir, 'docs', 'Data', 'MOONRS.TXT')
    multi_data = parse_moonrs_multi_lat(multi_path)
    print(f"Successfully parsed {len(multi_data)} multi-latitude MOONRS records.")
    
    central_path = os.path.join(base_dir, 'docs', 'Data', 'MONRS central 2027-28.TXT')
    central_data = parse_moonrs_central(central_path)
    print(f"Successfully parsed {len(central_data)} central MONRS records.")
    
    if multi_data:
        print("\nSample Multi-Lat JSON:")
        print(json.dumps(multi_data[0], indent=4))
        
    if central_data:
        print("\nSample Central JSON:")
        print(json.dumps(central_data[0], indent=4))
