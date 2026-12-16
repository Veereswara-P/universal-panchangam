import { getTeluguPeriod, parseClockMinutes } from "./telugu-time";
import { toNativeDigits } from "./useNumerals";

export interface PanchangaEvent {
  type: "amrita" | "varjyam" | string;
  startTime: string; // "HH:MM" 24h
  endTime: string;   // "HH:MM" 24h
  start_h?: number;
  end_h?: number;
  label?: string;
  name?: string;
  isShesha?: boolean;
  isContinuation?: boolean;
}

/**
 * Converts a "HH:MM" or "H:MM" time string to clock minutes from midnight (0 - 1439).
 */
export function timeToMinutes(timeStr: string | null | undefined): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(":");
  const h = parseInt(parts[0] || "0", 10);
  const m = parseInt(parts[1] || "0", 10);
  return (h % 24) * 60 + (m % 60);
}

/**
 * Calculates effective sorting minutes from sunrise for a Vedic day (Sāvana Dina).
 * Events starting between 00:00 midnight and sunrise belong to the night of the Vedic day
 * (unless they span across sunrise, in which case they begin at dawn).
 */
export function getVedicEventMinutes(
  startTime: string,
  endTime: string,
  sunriseStr?: string | null,
  isShesha?: boolean,
  isContinuation?: boolean,
  startH?: number,
): number {
  if (typeof startH === "number" && Number.isFinite(startH)) {
    return isShesha ? Math.min(0, startH * 60) : startH * 60;
  }
  if (isShesha) {
    return 0; // Active right at sunrise, sorted first
  }
  const sP = parseClockMinutes(startTime);
  const eP = parseClockMinutes(endTime);
  if (!sP) return 0;
  const sMin = sP.h24 * 60 + sP.mins;
  const eMin = eP ? eP.h24 * 60 + eP.mins : sMin;

  const srP = parseClockMinutes(sunriseStr || "06:00");
  const srMin = srP ? srP.h24 * 60 + srP.mins : 360;

  // Continuation events start in the late night / pre-dawn hours before NEXT sunrise (+1440)
  if (isContinuation) {
    return sMin < srMin ? sMin + 1440 : sMin;
  }
  // If the window ends at or before sunrise, it belongs to the post-midnight hours of the day (+1440)
  if (eMin <= srMin) {
    return sMin + 1440;
  }
  // Untagged legacy Shesha spanning today's sunrise
  if (sMin < srMin && eMin > srMin) {
    return sMin;
  }
  if (sMin < srMin) {
    return sMin + 1440;
  }
  // Standard daytime/evening event
  return sMin;
}

function compareVedicEvents(a: PanchangaEvent, b: PanchangaEvent, sunrise: string): number {
  return (
    getVedicEventMinutes(a.startTime, a.endTime, sunrise, a.isShesha, a.isContinuation, a.start_h) -
    getVedicEventMinutes(b.startTime, b.endTime, sunrise, b.isShesha, b.isContinuation, b.start_h)
  );
}

/**
 * Splits Panchanga events (Varjyam / Amritam) across two columns:
 * - Col 10: Event 1 (Varjyam / Amritam)
 * - Col 11: Event 2 (Varjyam / Amritam)
 *
 * Requirements:
 * - If there is 1 event : Event 1 in Col 10, Col 11 is "—"
 * - If there are 2 events: Event 1 in Col 10, Event 2 in Col 11
 * - If there are 3 events: Events 1, 2 in Col 10, Event 3 in Col 11
 * - If there are 4 events: Events 1, 2 in Col 10, Events 3, 4 in Col 11
 * - If N events: Col 10 has first ceil(N/2), Col 11 has remaining floor(N/2)
 */
export function splitPanchangaEventsForColumns(allEvs: PanchangaEvent[]): {
  col10: PanchangaEvent[];
  col11: PanchangaEvent[];
} {
  if (!allEvs || allEvs.length === 0) {
    return { col10: [], col11: [] };
  }
  const n = allEvs.length;
  if (n === 1) {
    return { col10: [allEvs[0]!], col11: [] };
  }
  if (n === 2) {
    return { col10: [allEvs[0]!], col11: [allEvs[1]!] };
  }
  if (n === 3) {
    return { col10: [allEvs[0]!, allEvs[1]!], col11: [allEvs[2]!] };
  }
  if (n === 4) {
    return { col10: [allEvs[0]!, allEvs[1]!], col11: [allEvs[2]!, allEvs[3]!] };
  }
  const splitIdx = Math.ceil(n / 2);
  return {
    col10: allEvs.slice(0, splitIdx),
    col11: allEvs.slice(splitIdx),
  };
}

/**
 * Extracts and sorts Panchanga events (Amritam, Varjyam, etc.) in strict chronological order.
 * Reads from data.events or data.panchanga_events if provided by backend,
 * or falls back to data.auspicious.
 */
export function extractPanchangaEvents(data: any): PanchangaEvent[] {
  if (!data) return [];
  const sunrise = data.sunrise || data.sun_times?.sunrise || "06:00";

  // 1. If backend provided pre-built events list:
  const rawEvents = data.events || data.panchanga_events;
  if (Array.isArray(rawEvents) && rawEvents.length > 0) {
    const list: PanchangaEvent[] = rawEvents.map((e: any) => ({
      type: e.type || (e.name && e.name.toLowerCase().includes("amrit") ? "amrita" : "varjyam"),
      startTime: e.startTime || e.start_time || "00:00",
      endTime: e.endTime || e.end_time || "00:00",
      start_h: e.start_h,
      end_h: e.end_h,
      label: e.label,
      isShesha: Boolean(e.isShesha),
      isContinuation: Boolean(e.isContinuation),
    }));

    // Sort strictly by Vedic day sequence
    list.sort((a, b) => compareVedicEvents(a, b, sunrise));
    return list;
  }

  // 2. Fallback: extract from data.auspicious
  const list: PanchangaEvent[] = [];
  const ausp = data.auspicious;
  if (ausp) {
    const srMin = timeToMinutes(sunrise);

    // Helper to add windows
    const addWindows = (arr: any[] | undefined, type: "varjyam" | "amrita") => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (!item || !item.start || !item.end) continue;
        const sP = parseClockMinutes(item.start);
        const eP = parseClockMinutes(item.end);
        if (!sP || !eP) continue;

        // Skip windows completed before sunrise
        const endTotal = eP.h24 * 60 + eP.mins;
        if (endTotal < srMin && sP.h24 < 12 && eP.h24 < 12) {
          continue;
        }

        let isShesha = false;
        let isContinuation = false;
        if (item.varjyam_start_h != null && item.varjyam_end_h != null) {
          const s_h = item.varjyam_start_h;
          const e_h = item.varjyam_end_h;
          const sr_h = srMin / 60.0;
          const next_sr_h = sr_h + 24.0;
          if (s_h < sr_h && e_h > sr_h) isShesha = true;
          else if (sr_h <= s_h && s_h < next_sr_h && e_h > next_sr_h) isContinuation = true;
        } else if (item.amrita_start_h != null && item.amrita_end_h != null) {
          const s_h = item.amrita_start_h;
          const e_h = item.amrita_end_h;
          const sr_h = srMin / 60.0;
          const next_sr_h = sr_h + 24.0;
          if (s_h < sr_h && e_h > sr_h) isShesha = true;
          else if (sr_h <= s_h && s_h < next_sr_h && e_h > next_sr_h) isContinuation = true;
        }

        const sStr = `${String(sP.h24).padStart(2, "0")}:${String(sP.mins).padStart(2, "0")}`;
        const eStr = `${String(eP.h24).padStart(2, "0")}:${String(eP.mins).padStart(2, "0")}`;
        list.push({
          type,
          startTime: sStr,
          endTime: eStr,
          isShesha,
          isContinuation,
        });
      }
    };

    addWindows(ausp.varjyam, "varjyam");
    addWindows(ausp.amrita, "amrita");
  }

  // Sort strictly by Vedic day sequence
  list.sort((a, b) => compareVedicEvents(a, b, sunrise));
  return list;
}

/**
 * Formats a single Panchanga event into traditional Telugu or English format.
 * Telugu format: "అమృ ఉ 7:12 ల 8:54కు" or "వర్జ్యం రా 8:18 ల 9:52కు"
 * English format: "Amrita 07:12 to 08:54" or "Varjyam 20:18 to 21:52"
 */
export function renderPanchangaEvent(
  event: PanchangaEvent,
  te: boolean,
  sunrise?: string | null,
  style = "telugu_la",
  showTypeLabel = true,
  numerals: "telugu" | "english" = "english",
): string {
  const isAmrita = event.type === "amrita" || event.type === "amritam";
  const typeTag = showTypeLabel ? (te ? (isAmrita ? "అమృ " : "వర్జ్యం ") : (isAmrita ? "Amrita " : "Varjyam ")) : "";

  const sP = parseClockMinutes(event.startTime);
  const eP = parseClockMinutes(event.endTime);
  if (!sP || !eP) {
    const raw = `${typeTag}${event.startTime} - ${event.endTime}`.trim();
    return numerals === "telugu" ? toNativeDigits(raw) : raw;
  }

  const period = getTeluguPeriod(sP.h24, sP.mins, sunrise);
  const sh = String(sP.h12);
  const sm = String(sP.mins).padStart(2, "0");
  const eh = String(eP.h12);
  const em = String(eP.mins).padStart(2, "0");

  if (event.isShesha) {
    if (te) {
      const typeWord = showTypeLabel ? (isAmrita ? "అమృతం " : "వర్జ్యం ") : "";
      const sheshaWord = isAmrita ? "శేష అమృతం " : "శేష వర్జ్యం ";
      const ehStr = numerals === "telugu" ? toNativeDigits(eh) : eh;
      const emStr = numerals === "telugu" ? toNativeDigits(em) : em;
      return `${typeWord}${sheshaWord}${ehStr}:${emStr}కు`.trim();
    } else {
      const typeWord = showTypeLabel ? (isAmrita ? "Amrita " : "Varjyam ") : "";
      const e12 = `${eP.h12}:${em} ${eP.ampm}`;
      return `${typeWord}(Shesha) to ${e12}`.trim();
    }
  }

  if (event.isContinuation) {
    if (te) {
      const typeWord = showTypeLabel ? (isAmrita ? "అమృ " : "వర్జ్యం ") : "";
      const shStr = numerals === "telugu" ? toNativeDigits(sh) : sh;
      const smStr = numerals === "telugu" ? toNativeDigits(sm) : sm;
      return `${typeWord}${period.short} ${shStr}:${smStr} ల...`.trim();
    } else {
      const typeWord = showTypeLabel ? (isAmrita ? "Amrita " : "Varjyam ") : "";
      const s12 = `${sP.h12}:${sm} ${sP.ampm}`;
      return `${typeWord}${s12} to...`.trim();
    }
  }

  let out = "";
  if (style === "clock24") {
    out = `${typeTag}${event.startTime} - ${event.endTime}`.trim();
  } else if (style === "clock12") {
    const s12 = `${sP.h12}:${sm} ${sP.ampm}`;
    const e12 = `${eP.h12}:${em} ${eP.ampm}`;
    out = `${typeTag}${s12} to ${e12}`.trim();
  } else if (style === "clock12_plain") {
    out = te
      ? `${typeTag}${sh}:${sm} ల ${eh}:${em}కు`.trim()
      : `${typeTag}${sh}:${sm} to ${eh}:${em}`.trim();
  } else if (style === "telugu_hyphen") {
    out = te
      ? `${typeTag}${period.short} ${sh}:${sm} - ${eh}:${em}కు`.trim()
      : `${typeTag}${sh}:${sm} - ${eh}:${em}`.trim();
  } else if (style === "telugu_range") {
    out = te
      ? `${typeTag}${period.short} ${sh}:${sm} నుండి ${eh}:${em} వరకు`.trim()
      : `${typeTag}${sh}:${sm} to ${eh}:${em}`.trim();
  } else {
    // Default "telugu_la": "అమృ ఉ 7:12 ల 8:54కు"
    if (te) {
      out = `${typeTag}${period.short} ${sh}:${sm} ల ${eh}:${em}కు`.trim();
    } else {
      const s12 = `${sP.h12}:${sm} ${sP.ampm}`;
      const e12 = `${eP.h12}:${em} ${eP.ampm}`;
      out = `${typeTag}${s12} to ${e12}`.trim();
    }
  }

  return numerals === "telugu" ? toNativeDigits(out) : out;
}

/**
 * Formats a list of Panchanga events in strict chronological order with the requested delimiter.
 * Example rendered string:
 * "అమృ ఉ 7:12 ల 8:54కు, వర్జ్యం రా 8:18 ల 9:52కు"
 */
export function renderPanchangaEventsList(
  events: PanchangaEvent[],
  te: boolean,
  sunrise?: string | null,
  style = "telugu_la",
  separator = ", ",
): string {
  if (!events || events.length === 0) return te ? "లేదు" : "None";
  return events.map((e) => renderPanchangaEvent(e, te, sunrise, style)).join(separator);
}
