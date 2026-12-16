"use client";

import { useCallback } from "react";
import { useI18n } from "./i18n";

/**
 * Returns a localizer for backend DATA values (weekday, tithi, nakshatra, yoga,
 * karana, rāśi, planet, masa, samvatsara, place). The backend returns these as
 * ENGLISH strings; this maps them to the active locale via the "Data" namespace.
 *
 * English locale has no "Data" namespace, so every lookup misses and the raw
 * value is returned unchanged.
 *
 * Tithi names may carry a trailing paksha marker, e.g. "Padyami (K)" / "Purnima (S)".
 * The base name is translated and a localized paksha tag is re-appended.
 *
 * The returned function is memoized on the messages object so its identity is
 * stable across renders (callers put it in effect/memo deps).
 */
const EMPTY: Record<string, Record<string, string>> = {};

export function useDataName() {
  const { messages } = useI18n();
  const data = (messages as unknown as { Data?: Record<string, Record<string, string>> })?.Data ?? EMPTY;

  return useCallback(
    (category: string, value: string | null | undefined): string => {
      if (value == null) return "";
      const raw = String(value);
      if (!raw.trim()) return "";

      const cat = data[category];
      const lookup = (k: string): string | undefined => cat?.[k] ?? cat?.[k.replace(/\./g, "")];

      // 1. Detect a trailing paksha marker for tithi or other terms: "Base (K)" / "Base (S)".
      const m = raw.match(/^(.*?)\s*\((K|S)\)\s*$/);
      if (m) {
        const base = m[1]!.trim();
        const marker = m[2]!; // "K" | "S"
        const translatedBase = lookup(base) ?? base;
        if (category === "tithi") {
          // Traditional Telugu Panchangam convention: Paksham precedes Tithi, e.g. "(బ) షష్ఠి"
          const prefix = marker === "K" ? "(బ) " : "(శు) ";
          if (!data || Object.keys(data).length === 0) {
            return `${marker === "K" ? "(Ba) " : "(Shu) "}${translatedBase}`;
          }
          return `${prefix}${translatedBase}`;
        }
        const pakshaTag = data.paksha?.[marker] ?? ` (${marker})`;
        return `${translatedBase}${pakshaTag}`;
      }

      // 2. Direct lookup
      const direct = lookup(raw);
      if (direct != null) return direct;

      return raw;
    },
    [data],
  );
}
