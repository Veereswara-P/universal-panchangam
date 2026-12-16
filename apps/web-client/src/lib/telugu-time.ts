/**
 * Telugu Day-Part Period Definitions:
 * ఉ (ఉదయం / Morning): sunrise to 09:00 AM
 * ప (పగలు / Forenoon): 09:00 AM to 12:00 PM
 * మ (మధ్యాహ్నం / Afternoon): 12:00 PM to 04:00 PM (16:00)
 * సా (సాయంత్రం / Evening): 04:00 PM (16:00) to 07:00 PM (19:00)
 * రా (రాత్రి / Night): 07:00 PM (19:00) to next day 04:00 AM
 * తె (తెల్లవారుజాము / Dawn / Early Morning): 04:00 AM to sunrise (next day)
 */

export type TeluguPeriod = {
  short: "ఉ" | "ప" | "మ" | "సా" | "రా" | "తె";
  full: "ఉదయం" | "పగలు" | "మధ్యాహ్నం" | "సాయంత్రం" | "రాత్రి" | "తెల్లవారుజాము";
};

export function parseClockMinutes(
  timeStr: string | null | undefined,
): { h24: number; mins: number; h12: number; ampm: string; totalMins: number } | null {
  if (!timeStr) return null;
  // Handles: "10:45 AM", "04:29 AM, Apr 08", "16:30", "11:40 PM", "05:53"
  const m = timeStr.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!m) return null;
  const h = parseInt(m[1]!, 10);
  const mins = parseInt(m[2]!, 10);
  const ampm = m[3]?.toUpperCase();

  let h24 = h;
  if (ampm) {
    if (ampm === "PM" && h < 12) h24 = h + 12;
    else if (ampm === "AM" && h === 12) h24 = 0;
  }
  const h12 = h24 % 12 || 12;
  const calcAmpm = h24 >= 12 ? "PM" : "AM";
  const norm24 = ((h24 % 24) + 24) % 24;
  return {
    h24,
    mins,
    h12,
    ampm: ampm || calcAmpm,
    totalMins: norm24 * 60 + mins,
  };
}

export function parseSunriseMinutes(sunriseTime?: string | number | null): number {
  if (typeof sunriseTime === "number" && !isNaN(sunriseTime)) return sunriseTime;
  if (typeof sunriseTime === "string") {
    const sm = sunriseTime.match(/(\d{1,2}):(\d{2})/);
    if (sm) {
      return parseInt(sm[1]!, 10) * 60 + parseInt(sm[2]!, 10);
    }
  }
  return 5 * 60 + 30; // 05:30 AM default if not provided
}

export function getTeluguPeriod(
  h24: number,
  mins = 0,
  sunriseTime?: string | number | null,
): TeluguPeriod {
  const curMins = (((h24 % 24) + 24) % 24) * 60 + mins;
  const srMins = parseSunriseMinutes(sunriseTime);

  // 1. ఉ (ఉదయం / Morning): sunrise to 9:00 AM (540 mins)
  if (curMins >= srMins && curMins < 9 * 60) {
    return { short: "ఉ", full: "ఉదయం" };
  }

  // 2. ప (పగలు / Forenoon): 9:00 AM (540 mins) to 12:00 PM (720 mins)
  if (curMins >= 9 * 60 && curMins < 12 * 60) {
    return { short: "ప", full: "పగలు" };
  }

  // 3. మ (మధ్యాహ్నం / Afternoon): 12:00 PM (720 mins) to 4:00 PM (16:00 = 960 mins)
  if (curMins >= 12 * 60 && curMins < 16 * 60) {
    return { short: "మ", full: "మధ్యాహ్నం" };
  }

  // 4. సా (సాయంత్రం / Evening): 4:00 PM (960 mins) to 7:00 PM (19:00 = 1140 mins)
  if (curMins >= 16 * 60 && curMins < 19 * 60) {
    return { short: "సా", full: "సాయంత్రం" };
  }

  // 5. తె (తెల్లవారుజాము / Dawn / Early Morning): 4:00 AM (240 mins) to sunrise
  if (curMins >= 4 * 60 && curMins < srMins) {
    return { short: "తె", full: "తెల్లవారుజాము" };
  }

  // 6. రా (రాత్రి / Night): 7:00 PM (1140 mins) to next day 4:00 AM (240 mins)
  return { short: "రా", full: "రాత్రి" };
}

/**
 * Formats a time string into Telugu prefix + clock format
 * e.g. "10:45 AM" -> "ప 10:45కు"
 *      "04:29 AM, Apr 08" -> "తె 4:29కు"
 *      "11:40 PM" -> "రా 11:40కు"
 *      "04:52 PM" -> "సా 4:52కు"
 *      "07:30 AM" -> "ఉ 7:30కు"
 */
export function formatTeluguClock(
  timeStr: string | null | undefined,
  sunriseTime?: string | number | null,
  options?: { shortPrefix?: boolean; addKuSuffix?: boolean; padHour?: boolean },
): string {
  const p = parseClockMinutes(timeStr);
  if (!p) return timeStr || "";
  const period = getTeluguPeriod(p.h24, p.mins, sunriseTime);
  const pref = options?.shortPrefix === false ? period.full : period.short;
  const suffix = options?.addKuSuffix !== false ? "కు" : "";
  const hourStr = options?.padHour ? String(p.h12).padStart(2, "0") : String(p.h12);
  const minsStr = String(p.mins).padStart(2, "0");
  return `${pref} ${hourStr}:${minsStr}${suffix}`;
}

/**
 * Formats a clock time into compact traditional Telugu Panchangam format:
 * e.g. "09:40 PM" -> "రా9.40"
 *      "02:54 PM" -> "మ2.54"
 *      "07:41 AM" -> "ఉ7.41"
 *      "04:50 PM" -> "సా4.50"
 *      "05:14 AM" -> "తె5.14"
 */
export function formatTradTime(timeStr?: string | null, sunrise?: string | null): string {
  if (!timeStr) return "";
  const cleaned = timeStr.replace(/,\s*[A-Za-z]{3}\s*\d{1,2}/g, "").trim();
  if (cleaned === "పూర్తి" || cleaned === "రోజంతా" || cleaned.toLowerCase().includes("full")) {
    return "పూర్తి";
  }
  const p = parseClockMinutes(cleaned);
  if (!p) return cleaned.replace(/\s*[A-Z]{2}.*$/i, "");
  const period = getTeluguPeriod(p.h24, p.mins, sunrise);
  const minStr = String(p.mins).padStart(2, "0");
  return `${period.short}${p.h12}.${minStr}`;
}

const TELUGU_PERIOD_PREFIX_RE = /^(?:సా|రా|తె|ఉ|ప|మ)/;

/** Splits a compact Telugu period prefix (ఉ, ప, మ, సా, రా, తె) from its clock digits without splitting Unicode matras. */
export function splitTeluguPeriodPrefix(tradTime: string): { prefix: string; time: string } {
  const match = tradTime.match(TELUGU_PERIOD_PREFIX_RE);
  const prefix = match ? match[0] : "";
  return { prefix, time: tradTime.slice(prefix.length) };
}

/**
 * Formats a Varjyam interval string into compact Vedic Panchangam notation with "కు" suffix:
 * e.g. "07:41 AM to 09:17 AM" -> "వ.ఉ7.41ల 9.17కు"
 *      "05:14 AM to 06:50 AM" -> "వ.తె5.14ల 6.50కు"
 *      "01:18 PM to 02:54 PM" -> "వ.మ1.18ల 2.54కు"
 */
export function formatVarjyamVedic(rawVarjyam?: string | null, sunrise?: string | null): string {
  if (!rawVarjyam) return "";
  if (rawVarjyam === "లేదు" || rawVarjyam.toLowerCase().includes("none")) return "";
  const m = rawVarjyam.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
  if (m) {
    const { prefix: p, time: cleanS } = splitTeluguPeriodPrefix(formatTradTime(m[1], sunrise));
    const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], sunrise));
    return `వ.${p}${cleanS}ల ${cleanE}కు`;
  }
  return rawVarjyam.endsWith("కు") ? rawVarjyam : `${rawVarjyam}కు`;
}

/**
 * Formats Durmuhurtam intervals into compact Vedic Panchangam notation list with "కు" suffix:
 * e.g. "04:50 PM to 05:40 PM" -> ["సా.దు4.50ల5.40కు"]
 *      "12:47 PM to 01:35 PM" -> ["మ.దు12.47ల1.35కు"]
 *      "08:40 AM to 09:29 AM" -> ["ఉ.దు8.40ల9.29కు"]
 *      "11:07 PM to 11:53 PM" -> ["రా.దు11.07ల11.53కు"]
 */
export function formatDurmuhurtamVedicList(durs?: string[] | string | null, sunrise?: string | null): string[] {
  if (!durs) return [];
  const list = Array.isArray(durs) ? durs : [durs];
  return list.map((raw) => {
    if (!raw) return "";
    const m = raw.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
    if (!m) return "";
    const { prefix: p, time: cleanS } = splitTeluguPeriodPrefix(formatTradTime(m[1], sunrise));
    const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], sunrise));
    return `${p}.దు${cleanS}ల${cleanE}కు`;
  }).filter(Boolean);
}

/**
 * Formats Durmuhurtam intervals into space-separated compact Vedic Panchangam notation with "కు" suffix
 */
export function formatDurmuhurtamVedic(durs?: string[] | string | null, sunrise?: string | null): string {
  return formatDurmuhurtamVedicList(durs, sunrise).join(" ");
}

/**
 * Formats Rahukalam intervals into compact Vedic Panchangam notation with "కు" suffix:
 * e.g. "04:30 PM to 06:00 PM" -> "రా.కా.సా. 4.30ల 6.00కు"
 *      "07:30 AM to 09:00 AM" -> "రా.కా.ఉ. 7.30ల 9.00కు"
 */
export function formatRahuVedic(rawRahu?: string | null, sunrise?: string | null): string {
  if (!rawRahu) return "";
  const m = rawRahu.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
  if (m) {
    const { prefix: p, time: cleanS } = splitTeluguPeriodPrefix(formatTradTime(m[1], sunrise));
    const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], sunrise));
    return `రా.కా.${p}. ${cleanS}ల ${cleanE}కు`;
  }
  return rawRahu.endsWith("కు") ? rawRahu : `${rawRahu}కు`;
}


