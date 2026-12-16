"use client";

import { useCallback, useEffect, useState } from "react";
import { PANCHANG_LOCATION_PRESETS } from "./location-presets";

/**
 * Single source of truth for the chosen location PRESET across every tab
 * (Home / Daily / Calendar / Patas / Transits / Month table). The id is
 * persisted to localStorage under one shared key so picking a place on any
 * tab carries to all the others; a `storage` listener keeps other open
 * windows in sync too. Custom lat/lon (Transits / Month table) stays local
 * to those tabs — only preset ids are shared.
 */
const STORAGE_KEY = "pg-location";
const DEFAULT_ID = "rajahmundry";
const CUSTOM_STORAGE_KEY = "pg-custom-location";

export type CustomPanchangLocation = { name: string; lat: string; lon: string; latDir: "N" | "S"; lonDir: "E" | "W" };

export function usePanchangCustomLocation(): [CustomPanchangLocation, (value: CustomPanchangLocation) => void] {
  const [value, setValue] = useState<CustomPanchangLocation>({ name: "", lat: "", lon: "", latDir: "N", lonDir: "E" });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (stored) {
        const saved = JSON.parse(stored) as Partial<CustomPanchangLocation>;
        setValue({ name: saved.name || "", lat: saved.lat || "", lon: saved.lon || "", latDir: saved.latDir || "N", lonDir: saved.lonDir || "E" });
      }
    } catch { /* ignore malformed or unavailable storage */ }
    const onCustomLocationChange = (e: Event) => {
      const next = (e as CustomEvent<CustomPanchangLocation>).detail;
      if (next) setValue(next);
    };
    const onCustomStorage = (e: StorageEvent) => {
      if (e.key === CUSTOM_STORAGE_KEY && e.newValue) {
        try {
          const saved = JSON.parse(e.newValue) as Partial<CustomPanchangLocation>;
          setValue({ name: saved.name || "", lat: saved.lat || "", lon: saved.lon || "", latDir: saved.latDir || "N", lonDir: saved.lonDir || "E" });
        } catch { /* ignore */ }
      }
    };
    window.addEventListener("pg-custom-location-change", onCustomLocationChange);
    window.addEventListener("storage", onCustomStorage);
    return () => {
      window.removeEventListener("pg-custom-location-change", onCustomLocationChange);
      window.removeEventListener("storage", onCustomStorage);
    };
  }, []);

  const setCustom = useCallback((next: CustomPanchangLocation) => {
    setValue(next);
    try { localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("pg-custom-location-change", { detail: next }));
  }, []);

  return [value, setCustom];
}

export function usePanchangLocationId(): [string, (id: string) => void] {
  const [id, setIdState] = useState<string>(DEFAULT_ID);

  useEffect(() => {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client hydration from localStorage
      if (v) setIdState(v);
    } catch { /* ignore */ }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) setIdState(e.newValue);
    };
    const onLocationChange = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next) setIdState(next);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pg-location-change", onLocationChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pg-location-change", onLocationChange);
    };
  }, []);

  const setId = useCallback((v: string) => {
    setIdState(v);
    try { localStorage.setItem(STORAGE_KEY, v); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("pg-location-change", { detail: v }));
  }, []);

  return [id, setId];
}

/** Read/write the shared preset id without React state (for tabs that keep their
 *  own state, e.g. ones supporting custom coordinates). Skips non-preset ids. */
export const PG_LOCATION_KEY = STORAGE_KEY;
export function readSharedLocationId(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
export function writeSharedLocationId(id: string): void {
  // don't broadcast "custom" — coordinates aren't shareable across tabs
  if (id === "custom") return;
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
}

/** Convert CustomPanchangLocation (unsigned magnitude + N/S/E/W) to signed strings. */
export function getSignedCustomCoords(custom: CustomPanchangLocation): { lat: string; lon: string; name: string } {
  const rawLat = custom.lat?.trim() || "";
  const rawLon = custom.lon?.trim() || "";
  const latNum = Number(rawLat);
  const lonNum = Number(rawLon);
  const lat = rawLat && Number.isFinite(latNum) ? String(custom.latDir === "S" ? -Math.abs(latNum) : Math.abs(latNum)) : "";
  const lon = rawLon && Number.isFinite(lonNum) ? String(custom.lonDir === "W" ? -Math.abs(lonNum) : Math.abs(lonNum)) : "";
  return { lat, lon, name: custom.name?.trim() || "" };
}
