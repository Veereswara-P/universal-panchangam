import re
from typing import List, Tuple
from bs4 import BeautifulSoup

def clean_label(label: str) -> str:
    """Normalize label text: lower‑case, strip spaces and punctuation."""
    label = label.strip().lower()
    # Remove trailing colon, asterisk, and common symbols
    label = re.sub(r"[:*·•]+$", "", label)
    return label

def clean_value(value: str) -> str:
    """Clean HTML value to plain text, preserving commas between items."""
    # Replace block separators with commas
    value = re.sub(r"</div>|</p>|<br\s*/?>", ", ", value, flags=re.IGNORECASE)
    # Strip remaining tags
    value = re.sub(r"<[^>]+>", " ", value)
    # Collapse whitespace and commas
    value = re.sub(r"\s+", " ", value)
    value = re.sub(r"(?:,\s*)+", ", ", value)
    return value.strip(" ,")

def extract_table_rows(html: str) -> List[Tuple[str, str]]:
    """Parse HTML tables/cards and return a list of (key, value) pairs.

    The Drik Panchang pages use a mixture of <div> based tables and classic <table>.
    This helper extracts rows where a key cell has a class containing "dpTableKey"
    (or similar) and the adjacent value cell has the corresponding value class.
    """
    soup = BeautifulSoup(html, "html.parser")
    results: List[Tuple[str, str]] = []
    # Generic div‑based rows
    for key_div in soup.find_all(class_=re.compile(r"dpTableKey|dpCardKey")):
        # Find the closest value sibling within the same parent block
        parent = key_div.parent
        if not parent:
            continue
        value_div = parent.find(class_=re.compile(r"dpTableValue|dpCardValue|dpValue"))
        if not value_div:
            continue
        key_text = clean_label(key_div.get_text())
        val_text = clean_value(value_div.decode_contents())
        if key_text and val_text:
            results.append((key_text, val_text))
    # Classic <table> fallback for any remaining structures
    for tbl in soup.find_all('table'):
        for row in tbl.find_all('tr'):
            cells = row.find_all(['td', 'th'])
            if len(cells) >= 2:
                key = clean_label(cells[0].get_text())
                val = clean_value(cells[1].decode_contents())
                if key and val:
                    results.append((key, val))
    return results
