/**
 * Shared pure formatting & event-partitioning helpers for Panchangam limbs
 * and Varjyam / Amrita Kalam sequences.
 */

export function subtractGhatiStrings(
  curGhatis: string | number | null | undefined,
  prevGhatis: string | number | null | undefined,
): string | null {
  if (curGhatis == null) return null;
  if (prevGhatis == null) return String(curGhatis);
  const toVig = (val: string | number) => {
    const [g = "0", v = "0"] = String(val).trim().split(/[.:-]/);
    return Number(g) * 60 + Number(v);
  };
  const diff = toVig(curGhatis) - toVig(prevGhatis);
  if (!Number.isFinite(diff) || diff < 0) return String(curGhatis);
  return `${Math.floor(diff / 60)}.${String(diff % 60).padStart(2, "0")}`;
}

export function limbDurationGhati(
  list: ReadonlyArray<{ ghati: string | null }>,
  index: number,
): string | null {
  const cur = list[index]?.ghati ?? null;
  if (cur == null) return null;
  if (index === 0) return cur;
  const prev = list[index - 1]?.ghati ?? null;
  return subtractGhatiStrings(cur, prev);
}

export function formatLimbPrimaryLabel(params: {
  primary: string | null;
  isAhoratram?: boolean;
  te: boolean;
}): string {
  if (params.isAhoratram) {
    return params.te ? "పూర్తి" : "Full";
  }
  // Open-ended continuation limbs carry no clock/ghati end time -> render name only.
  return params.primary || "";
}

export function partitionOwnEvents<T extends { type?: string; isShesha?: boolean }>(
  events: ReadonlyArray<T>,
): { ownEvents: T[]; sheshaEvents: T[] } {
  const ownEvents: T[] = [];
  const sheshaEvents: T[] = [];
  for (const ev of events) {
    if (ev.type !== "varjyam" && ev.type !== "amrita") continue;
    if (ev.isShesha) sheshaEvents.push(ev);
    else ownEvents.push(ev);
  }
  return { ownEvents, sheshaEvents };
}

export function formatHoursHHMM(hours: number | null | undefined): string | undefined {
  if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0) return undefined;
  let h = Math.floor(hours);
  let m = Math.round((hours - h) * 60);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  return `${h}:${String(m).padStart(2, "0")}`;
}

/**
 * Determine whether a Vedic-day window belonging to `d` wraps past `d`'s next sunrise.
 * Guards against 1-2 minute sunrise rounding jitter where a morning window starting at
 * `sunrise - 1m` would otherwise wrap all the way around to ~59.96 ghatis.
 */
export function doesOwnWindowWrapNextSunrise(startMin: number, endMin: number, sunriseMin: number): boolean {
  const startOffset = ((startMin - sunriseMin) % 1440 + 1440) % 1440;
  const dur = ((endMin - startMin) % 1440 + 1440) % 1440;
  if (dur === 0 || (startOffset >= 1438 && dur <= 180)) return false;
  return startOffset + dur > 1440;
}

/**
 * Determine whether a window belonging to `prevDay` (whose sunrise was `startDaySunriseMin`)
 * actually crosses into `today` (whose sunrise is `nextDaySunriseMin`).
 * Measuring relative to `startDaySunriseMin` prevents morning windows (e.g. Saturday 05:31-07:17
 * when Sunday's sunrise shifts to 05:32) from being misclassified as wrapping into today.
 */
export function doesWindowStraddleNextSunrise(
  startMin: number,
  endMin: number,
  startDaySunriseMin: number,
  nextDaySunriseMin: number
): boolean {
  const startOffset = ((startMin - startDaySunriseMin) % 1440 + 1440) % 1440;
  const dur = ((endMin - startMin) % 1440 + 1440) % 1440;
  if (dur === 0 || (startOffset >= 1438 && dur <= 180)) return false;
  const spanToNextSr = 1440 + (nextDaySunriseMin - startDaySunriseMin);
  return startOffset < spanToNextSr && startOffset + dur > spanToNextSr;
}
