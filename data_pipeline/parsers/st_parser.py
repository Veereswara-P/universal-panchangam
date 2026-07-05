import os
import json

def parse_st(filepath):
    """
    Parses the ST.OUT file which contains daily Sidereal Time and related data.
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
        if len(parts) >= 10:
            try:
                year = int(parts[0])
                month = parts[1]
                day = int(parts[2])
                
                # First time block
                h1 = int(parts[3])
                m1 = int(parts[4])
                s1 = float(parts[5])
                
                # Middle decimal value
                delta = float(parts[6])
                
                # Second time block
                h2 = int(parts[7])
                m2 = int(parts[8])
                s2 = float(parts[9])
                
                parsed_data.append({
                    "date": f"{year}-{month}-{day:02d}",
                    "val1_hms": {"h": h1, "m": m1, "s": s1},
                    "delta": delta,
                    "val2_hms": {"h": h2, "m": m2, "s": s2}
                })
            except Exception as e:
                print(f"Failed to parse line: {line.strip()} - {e}")
                
    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', 'ST.OUT')
    
    data = parse_st(file_path)
    print(f"Successfully parsed {len(data)} ST.OUT records.")
    if data:
        print("Sample JSON:")
        print(json.dumps(data[:3], indent=4))
