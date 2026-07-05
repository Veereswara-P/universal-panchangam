import os
import json

def parse_pnm(filepath):
    """
    Parses the PNM.OUT file which contains nutation series coefficients
    and daily precession-nutation matrices.
    """
    parsed_data = {
        "fundamental_coeffs": [],
        "nutation_series": [],
        "daily_matrices": []
    }
    
    if not os.path.exists(filepath):
        print(f"Error: File not found at {filepath}")
        return parsed_data

    with open(filepath, 'r') as file:
        lines = file.readlines()

    mode = "header"
    current_jd = None
    matrix1 = []
    matrix2 = []
    fundamental_names = ["l", "l_prime", "F", "D", "Omega"]
    
    for line in lines:
        if not line.strip() or line.strip() == "1":
            continue
            
        if "coefficients of prec-nutation martix" in line:
            mode = "matrices"
            continue
            
        if mode == "header":
            parts = line.split()
            if len(parts) == 4:
                try:
                    vals = [float(parts[i]) for i in range(4)]
                    idx = len(parsed_data["fundamental_coeffs"])
                    argument_name = fundamental_names[idx] if idx < len(fundamental_names) else f"arg_{idx + 1}"
                    parsed_data["fundamental_coeffs"].append({
                        "row_order": idx + 1,
                        "argument_name": argument_name,
                        "coeff_1": vals[0],
                        "coeff_2": vals[1],
                        "coeff_3": vals[2],
                        "coeff_4": vals[3],
                    })
                    continue
                except ValueError:
                    pass

            # If the line looks like the nutation series: 5 integers, then floats
            if len(parts) >= 10:
                try:
                    # Check if first 5 are floats but represent integers (e.g. "0.", "1.", "-2.")
                    m1 = int(float(parts[0]))
                    m2 = int(float(parts[1]))
                    m3 = int(float(parts[2]))
                    m4 = int(float(parts[3]))
                    m5 = int(float(parts[4]))
                    
                    c1 = float(parts[5])
                    c2 = float(parts[6])
                    c3 = float(parts[7])
                    c4 = float(parts[8])
                    period = float(parts[9])
                    
                    parsed_data["nutation_series"].append({
                        "multipliers": [m1, m2, m3, m4, m5],
                        "coeffs": [c1, c2, c3, c4],
                        "period": period
                    })
                except ValueError:
                    # Probably lines 1-5 which are different
                    pass

        elif mode == "matrices":
            parts = line.split()
            if not parts:
                continue
                
            if len(parts) == 7: # JD + 6 matrix values
                current_jd = float(parts[0])
                matrix1 = [[float(parts[1]), float(parts[2]), float(parts[3])]]
                matrix2 = [[float(parts[4]), float(parts[5]), float(parts[6])]]
            elif len(parts) == 6 and current_jd is not None:
                matrix1.append([float(parts[0]), float(parts[1]), float(parts[2])])
                matrix2.append([float(parts[3]), float(parts[4]), float(parts[5])])
                
                if len(matrix1) == 3:
                    parsed_data["daily_matrices"].append({
                        "julian_date": current_jd,
                        "matrix_1": matrix1,
                        "matrix_2": matrix2
                    })
                    current_jd = None
                    matrix1 = []
                    matrix2 = []

    return parsed_data

if __name__ == "__main__":
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    file_path = os.path.join(base_dir, 'docs', 'Data', 'PNM.OUT')
    
    data = parse_pnm(file_path)
    print(f"Successfully parsed {len(data['fundamental_coeffs'])} fundamental coefficient rows.")
    print(f"Successfully parsed {len(data['nutation_series'])} nutation series terms.")
    print(f"Successfully parsed {len(data['daily_matrices'])} daily matrices.")
    if data['daily_matrices']:
        print("Sample JSON:")
        print(json.dumps(data['daily_matrices'][0], indent=4))
