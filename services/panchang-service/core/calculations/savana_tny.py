"""Sāvana-day windowing for pre-tabulated TNY (Tithi, Nakṣatra, Yoga) tables.

Raw TNY almanac files (``Docs/Data/TNY*``) roll over at ~05:30 IST (00:00 UT):
times from 05:30 through 23:59 appear as ``h = 5..23`` on row ``D``, while
times from 00:00 through 05:29 the next morning appear as ``h = 24..29`` on
row ``D``.  Because observer sunrise varies by latitude, longitude, and
season (typically 05:25–07:15 IST across India), an anga ending between
05:30 and observer sunrise (e.g. 2027-04-23 Vishakha ending 05:32.7 AM before
05:55 AM Hyderabad sunrise) belongs to yesterday's Sāvana day (Apr 22),
leaving Apr 23 as an Ahōrātram ("పూర్తి") of the following anga (Anuradha).

This module maps verbatim TNY entries across neighbouring civil rows into
the observer's true Sāvana day ``[sunrise_h, 24.0 + next_sunrise_h)`` without
recomputing any TNY timestamp.
"""

from __future__ import annotations

from typing import Mapping, Sequence


def _collect_entries(
    records_by_offset: Mapping[int, Sequence[dict] | None],
) -> list[dict]:
    entries: list[dict] = []
    for day_offset, raw_list in records_by_offset.items():
        if not raw_list:
            continue
        for item in raw_list:
            if not isinstance(item, dict):
                continue
            no = item.get("no")
            h = item.get("h")
            m = item.get("m")
            if no is None or h is None or m is None:
                continue
            rel_h = float(h) + float(m) / 60.0 + day_offset * 24.0
            norm_h = int(h) if float(h).is_integer() else float(h)
            entries.append(
                {
                    "no": int(no),
                    "orig_h": norm_h,
                    "m": float(m),
                    "day_offset": day_offset,
                    "rel_h": rel_h,
                }
            )
    entries.sort(key=lambda e: (e["rel_h"], e["day_offset"]))
    return entries


def extract_savana_tny_items(
    records_by_offset: Mapping[int, Sequence[dict] | None],
    sunrise_h: float,
    next_sunrise_h: float,
    cycle_len: int,
    fallback_sunrise_no: int | None = None,
) -> tuple[list[dict], dict | None, dict | None]:
    """Slice verbatim TNY entries into today's Sāvana day ``[sunrise_h, 24 + next_sunrise_h)``.

    Returns:
        ``(items, prior_boundary, next_boundary)`` where:
        - ``items``: list of TNY dicts in today's Sāvana day (hours normalized to today `00:00`,
          or a single ``is_ahoratram=True, ends_today=False`` active limb when empty).
        - ``prior_boundary``: latest entry ending strictly before ``sunrise_h``, formatted
          in ``D - 1`` coordinates (so ``h + m/60 - 24.0`` gives today-relative hour).
        - ``next_boundary``: earliest entry ending at or after ``24 + next_sunrise_h``,
          formatted in ``D + 1`` coordinates (for ``calculate_all_day_varjyam_amrita``).
    """
    window_end = 24.0 + next_sunrise_h
    entries = _collect_entries(records_by_offset)

    before_entries = [e for e in entries if e["rel_h"] < sunrise_h]
    in_window_entries = [e for e in entries if sunrise_h <= e["rel_h"] < window_end]
    after_entries = [e for e in entries if e["rel_h"] >= window_end]

    prior_boundary = None
    if before_entries:
        last_b = before_entries[-1]
        prior_boundary = {
            "no": last_b["no"],
            "h": last_b["orig_h"] + (last_b["day_offset"] + 1) * 24,
            "m": last_b["m"],
        }

    next_boundary = None
    if after_entries:
        first_a = after_entries[0]
        next_boundary = {
            "no": first_a["no"],
            "h": first_a["orig_h"] + (first_a["day_offset"] - 1) * 24,
            "m": first_a["m"],
        }

    if in_window_entries:
        items = [
            {
                "no": e["no"],
                "h": e["orig_h"] + e["day_offset"] * 24,
                "m": e["m"],
                "ends_today": True,
            }
            for e in in_window_entries
        ]
        return items, prior_boundary, next_boundary

    # True Sāvana Ahōrātram: no ending occurs in [sunrise_h, 24 + next_sunrise_h).
    # Determine the active limb spanning today's sunrise and its upcoming end time.
    active_end_entry = after_entries[0] if after_entries else None
    active_no: int | None = None
    if fallback_sunrise_no is not None:
        active_no = int(fallback_sunrise_no)
    elif active_end_entry is not None:
        active_no = active_end_entry["no"]
    elif prior_boundary is not None:
        active_no = (prior_boundary["no"] % cycle_len) + 1

    if active_no is None:
        return [], prior_boundary, next_boundary

    end_h: int | None = None
    end_m: float | None = None
    if active_end_entry is not None and active_end_entry["no"] == active_no:
        # Express in today's non-ending format expected by downstream varjyam.py:
        # <24 means tomorrow (`D+1`), >=24 means exact today-relative hour (e.g. D+2).
        if active_end_entry["rel_h"] < 48.0:
            end_h = int(active_end_entry["rel_h"] - 24.0)
        else:
            end_h = int(active_end_entry["orig_h"] + active_end_entry["day_offset"] * 24)
        end_m = active_end_entry["m"]

    return (
        [
            {
                "no": active_no,
                "ends_today": False,
                "is_ahoratram": True,
                "h": end_h,
                "m": end_m,
            }
        ],
        prior_boundary,
        next_boundary,
    )
