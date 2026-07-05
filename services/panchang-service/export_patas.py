"""Export the computed pāta events to a static JSON for the web client.

The pāta engine is deterministic over fixed data files, so the result can be
pre-rendered and served as a static asset (e.g. on Vercel) with no backend.
Run after the data files change:

    python export_patas.py
"""

import json
from pathlib import Path

from core.pata_engine import get_pata_events, get_pata_series

PUB = Path(__file__).resolve().parent.parent.parent / "apps" / "web-client" / "public"


def _suffix(interp: str, apply_dt: bool) -> str:
    """Static-file suffix matching the client's fetch fallback:
    cubic+ΔT -> "", linear+ΔT -> "-linear", cubic no-ΔT -> "-nodt", linear no-ΔT -> "-linear-nodt"."""
    return ("" if interp == "cubic" else "-linear") + ("" if apply_dt else "-nodt")


def main() -> None:
    PUB.mkdir(parents=True, exist_ok=True)
    # Full matrix: interpolation (cubic/linear) x ΔT (on/off).
    for interp in ("cubic", "linear"):
        for apply_dt in (True, False):
            sfx = _suffix(interp, apply_dt)
            data = get_pata_events(use_cache=False, interp=interp, apply_dt=apply_dt)
            out = PUB / f"patas{sfx}.json"
            out.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            print(f"wrote {out}  ({interp}, dt={'on' if apply_dt else 'off'}, {data['count']} events, {out.stat().st_size} bytes)")
            s = get_pata_series(use_cache=False, interp=interp, apply_dt=apply_dt)
            outs = PUB / f"patas-series{sfx}.json"
            outs.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
            print(f"wrote {outs}  ({interp}, dt={'on' if apply_dt else 'off'}, {s['count']} days, {outs.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
