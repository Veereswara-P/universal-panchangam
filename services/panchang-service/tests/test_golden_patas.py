"""Golden-file guard for the pre-rendered pāta assets.

Vercel serves the committed apps/web-client/public/patas*.json with no backend, so if
someone edits the engine and forgets to re-run `python export_patas.py`, the site
silently drifts from the code. These tests assert the committed JSON is byte-for-byte
what a fresh engine run produces — for all four (interp × ΔT) modes.
"""
import json
from pathlib import Path

import pytest

from core.pata_engine import get_pata_events, get_pata_series

PUB = Path(__file__).resolve().parents[3] / "apps" / "web-client" / "public"

# suffix ↔ (interp, apply_dt) — must mirror export_patas.py._suffix
MODES = [
    ("", "cubic", True),
    ("-nodt", "cubic", False),
    ("-linear", "linear", True),
    ("-linear-nodt", "linear", False),
]


def _load(name: str):
    path = PUB / name
    assert path.exists(), f"{name} missing — run `python export_patas.py`"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.mark.parametrize("sfx,interp,dt", MODES)
def test_events_json_matches_engine(sfx, interp, dt):
    committed = _load(f"patas{sfx}.json")
    fresh = get_pata_events(use_cache=False, interp=interp, apply_dt=dt)
    assert committed == fresh, f"patas{sfx}.json is stale — re-run `python export_patas.py`"


@pytest.mark.parametrize("sfx,interp,dt", MODES)
def test_series_json_matches_engine(sfx, interp, dt):
    committed = _load(f"patas-series{sfx}.json")
    fresh = get_pata_series(use_cache=False, interp=interp, apply_dt=dt)
    assert committed == fresh, f"patas-series{sfx}.json is stale — re-run `python export_patas.py`"
