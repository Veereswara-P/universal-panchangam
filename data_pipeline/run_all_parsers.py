import os
import json

# Import all parsers
from parsers.aysm_parser import parse_aysm
from parsers.glonpt_parser import parse_glonpt
from parsers.moonrs_parser import parse_moonrs_multi_lat, parse_moonrs_central
from parsers.npln_parser import parse_npln
from parsers.pnm_parser import parse_pnm
from parsers.pos_parser import parse_pos_out
from parsers.st_parser import parse_st
from parsers.tny_parser import parse_tny, parse_tny_moon_rasi

def get_base_dir():
    return os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))


def get_data_dir(base_dir):
    candidates = [
        os.path.join(base_dir, 'Docs', 'Data'),
        os.path.join(base_dir, 'docs', 'Data'),
    ]
    for c in candidates:
        if os.path.isdir(c):
            return c
    return candidates[0]


def run_all():
    base_dir = get_base_dir()
    data_dir = get_data_dir(base_dir)
    output_dir = os.path.join(base_dir, 'data_pipeline', 'output')

    # Ensure output directory exists
    os.makedirs(output_dir, exist_ok=True)

    print("Starting data extraction pipeline...\n")

    # Define tasks: (parser_function, input_filename, output_filename)
    tasks = [
        (parse_aysm, '97AYSM', '97aysm_parsed.json'),
        (parse_glonpt, 'GLONPT', 'glonpt_parsed.json'),
        (parse_moonrs_multi_lat, 'MOONRS.TXT', 'moonrs_multi_lat_parsed.json'),
        (parse_moonrs_central, 'MONRS central 2027-28.TXT', 'moonrs_central_parsed.json'),
        (parse_npln, 'NPLN 2027-28.txt', 'npln_parsed.json'),
        (parse_pnm, 'PNM.OUT', 'pnm_parsed.json'),
        (parse_pos_out, 'POS.OUT', 'pos_parsed.json'),
        (parse_st, 'ST.OUT', 'st_parsed.json'),
        (parse_tny, 'TNY1', 'tny1_parsed.json'),
        (parse_tny, 'TNY1 2028', 'tny1_2028_parsed.json'),
        (parse_tny, 'TNY2', 'tny2_parsed.json'),
        (parse_tny, 'TNY3', 'tny3_parsed.json'),
        (parse_tny_moon_rasi, 'TNY1', 'tny1_moon_rasi_parsed.json'),
        (parse_tny_moon_rasi, 'TNY1 2028', 'tny1_2028_moon_rasi_parsed.json'),
        (parse_tny_moon_rasi, 'TNY2', 'tny2_moon_rasi_parsed.json'),
        (parse_tny_moon_rasi, 'TNY3', 'tny3_moon_rasi_parsed.json'),
    ]

    for parser_func, in_file, out_file in tasks:
        in_path = os.path.join(data_dir, in_file)
        out_path = os.path.join(output_dir, out_file)
        
        print(f"Parsing: {in_file} ... ", end="")
        try:
            data = parser_func(in_path)
            if data:
                with open(out_path, 'w') as f:
                    json.dump(data, f, indent=2)
                print(f"Success! ({len(data)} records saved to {out_file})")
            else:
                print("Warning: No records found or parsing failed.")
        except Exception as e:
            print(f"ERROR: {e}")

    print("\nData extraction pipeline completed successfully!")

if __name__ == "__main__":
    run_all()
