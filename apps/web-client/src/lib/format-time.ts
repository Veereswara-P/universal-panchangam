import type { TransitEventRow } from "./panchang-types";

/** "HH:MM" or "HH:MM:SS" 24-hr → "H:MM AM/PM". Safe on malformed input. */
export function to12hr(t: string): string {
  if (!t) return t;
  if (t.includes("AM") || t.includes("PM")) return t;
  const parts = t.split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1] ?? "0");
  if (!Number.isFinite(h) || !Number.isFinite(m)) return t;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatTransitWhen(e: TransitEventRow, selectedIsoDate: string): string {
  const t = to12hr(e.time);
  if (e.calendar_date && e.calendar_date !== selectedIsoDate) return `${e.calendar_date} · ${t}`;
  return t;
}

/** ISO date YYYY-MM-DD → weekday name (local noon anchor). */
export function weekdayFromIso(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "long" });
}

/** ISO date → short English date e.g. Mar 22, 2027 */
export function formatIsoDateEnglish(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
