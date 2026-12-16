"use client";

import { useEffect, useState } from "react";

/* Per-section numeral preference, persisted + shared across the app.
   Each section independently chooses native digits ("telugu", e.g. ౧౨౩) or
   Western Arabic ("english", 123). Default: all native. */
export type Numerals = "telugu" | "english";
export type NumeralSection = "traditional" | "clock" | "calendar" | "dates";
export type NumeralMap = Record<NumeralSection, Numerals>;

export const NUMERAL_SECTIONS: NumeralSection[] = ["traditional", "clock", "calendar", "dates"];

const KEY = "pg-numerals";
const EVT = "pg-numerals-change";
// Defaults: only gaḍiyas (traditional ghaṭi) and the era-year numbers
// (Śaka/Hijrī/Fasalī → "calendar") use Telugu digits; Gregorian dates,
// clock timings/sunrise, and degrees stay Western by default.
const DEFAULT: NumeralMap = { traditional: "telugu", clock: "english", calendar: "telugu", dates: "english" };
const TEL = ["౦", "౧", "౨", "౩", "౪", "౫", "౬", "౭", "౮", "౯"];

export function toNativeDigits(s: string | number | null | undefined): string {
  if (s == null) return "";
  return String(s).replace(/[0-9]/g, (d) => TEL[+d] ?? d);
}

export function getNumeralMap(): NumeralMap {
  try {
    const raw = localStorage.getItem(KEY);
    // migrate the earlier single-value form
    if (raw === "english") return { traditional: "english", clock: "english", calendar: "english", dates: "english" };
    if (raw === "language") return { ...DEFAULT };
    if (raw) {
      const o = JSON.parse(raw) as Partial<NumeralMap>;
      return { ...DEFAULT, ...o };
    }
  } catch { /* ignore */ }
  return { ...DEFAULT };
}

export function setNumeralPref(section: NumeralSection, value: Numerals) {
  const m = getNumeralMap();
  m[section] = value;
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

/** Reactive read of the per-section map. Defaults to all-native on the server +
    first client render (matches SSR), then syncs from storage. */
export function useNumeralMap(): NumeralMap {
  const [m, setM] = useState<NumeralMap>(DEFAULT);
  useEffect(() => {
    const sync = () => setM(getNumeralMap());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return m;
}

/** Build a digit converter bound to a section map: dig(value, section).
    Falls back to English for any section not explicitly set to "telugu". */
export function makeDigits(map: NumeralMap) {
  return (value: string | number | null | undefined, section: NumeralSection): string =>
    map[section] !== "telugu" ? String(value ?? "") : toNativeDigits(value);
}
