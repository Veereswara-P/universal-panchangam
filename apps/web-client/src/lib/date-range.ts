/** Inclusive ISO date strings (YYYY-MM-DD); steps UTC calendar days (noon anchor for DST safety). */
export function enumerateIsoDates(fromIso: string, toIso: string): string[] {
  const fp = fromIso.split("-").map(Number);
  const tp = toIso.split("-").map(Number);
  if (fp.length !== 3 || tp.length !== 3) return [];
  const [fy, fm, fd] = fp;
  const [ty, tm, td] = tp;
  // Use UTC to avoid daylight saving time transitions or local timezone shifts
  const a = new Date(Date.UTC(fy, fm - 1, fd, 12, 0, 0, 0));
  const b = new Date(Date.UTC(ty, tm - 1, td, 12, 0, 0, 0));
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return [];
  if (b < a) return [];
  const out: string[] = [];
  const cur = new Date(a.getTime());
  
  // Security guard: limit max date range to 366 days
  let count = 0;
  while (cur <= b && count < 366) {
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
    const d = String(cur.getUTCDate()).padStart(2, "0");
    out.push(`${y}-${m}-${d}`);
    cur.setUTCDate(cur.getUTCDate() + 1);
    count++;
  }
  return out;
}
