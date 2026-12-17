/* ─────────────────────────────────────────────────────────────
   daily-panchang.ts — the REAL derivation seam.

   Fetches the computed daily panchāngam from the backend service
   (which parses the raw ephemeris files in Docs/Data) and maps its
   response shape → the locale-agnostic PanchangView the UI consumes.

   No sample / mock data lives here: every value is derived from the
   backend response. Fields the backend cannot supply for a given day
   (e.g. Moon/Rahu/Ketu sunrise longitudes, which GLONPT omits) are
   left empty rather than faked.
   ───────────────────────────────────────────────────────────── */
import { PANCHANG_API_BASE, type PanchangData, type PlanetSunriseRow, type AuspiciousPeriod } from "./panchang-types";
import { formatHoursHHMM } from "./limb-format";
import { dailyPanchangSearchParams, type ResolvedPanchangLocation } from "./location-presets";
import { extractPanchangaEvents } from "./panchanga-events";
import type {
  PanchangView, DayData, BandData, TransitRow, Limb, Clock, Range, Bilingual, PanchangInput, Pata, PataPhase, Graha,
} from "./panchang-view";

type Localize = (category: string, value: string | null | undefined) => string;

/* ── name-by-number tables (English keys match messages/te.json "Data") ── */
const TITHI_BASE = ["Padyami", "Vidiya", "Tadiya", "Chaviti", "Panchami", "Shasthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima"];
const NAK = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
const YOGA = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"];
const KARANA_MOVABLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"];

/** tithi number 1..30 (any offset) → "Base (S|K)" matching the backend/te.json form. */
function tithiName(no: number): string {
  const n = ((((no - 1) % 30) + 30) % 30) + 1; // 1..30
  if (n <= 15) return n === 15 ? "Purnima (S)" : `${TITHI_BASE[n - 1]} (S)`;
  const k = n - 15; // 1..15 within Krishna
  return k === 15 ? "Amavasya (K)" : `${TITHI_BASE[k - 1]} (K)`;
}
const nakName = (no: number) => NAK[(((no - 1) % 27) + 27) % 27];
const yogaName = (no: number) => YOGA[(((no - 1) % 27) + 27) % 27];

/* ── ritu (season) from the lunar māsa → canonical ritu key (localized via dn) ── */
const MASA_RITU: Record<string, string> = {
  Chaitra: "Vasanta", Vaishakha: "Vasanta",
  Jyeshtha: "Grishma", Ashadha: "Grishma",
  Shravana: "Varsha", Bhadrapada: "Varsha",
  Ashwina: "Sharad", Ashwayuja: "Sharad", Aswayuja: "Sharad", Kartika: "Sharad", Karthika: "Sharad",
  Margashira: "Hemanta", Margasira: "Hemanta", Pausha: "Hemanta",
  Magha: "Shishira", Phalguna: "Shishira", Phalguni: "Shishira",
};

/* ── backend planet name → canonical Sanskrit key (chart abbreviations + dn lookup) ── */
const PLANET_CANON: Record<string, string> = {
  Ravi: "Ravi", Surya: "Ravi", Chandra: "Chandra",
  Mangala: "Kuja", Kuja: "Kuja", Budha: "Budha",
  Guru: "Guru", Brihaspati: "Guru", Shukra: "Shukra", Shani: "Shani",
  Rahu: "Rahu", Ketu: "Ketu",
};
/** the nine classical grahas in traditional display order (canonical Sanskrit keys) */
const CLASSICAL_ORDER = ["Ravi", "Chandra", "Kuja", "Budha", "Guru", "Shukra", "Shani", "Rahu", "Ketu"];

const SIGN_FIX: Record<string, string> = { Vrishchika: "Vrischika", Vrushchika: "Vrischika", Vrushabha: "Vrishabha" };
const fixSign = (s: string | undefined) => (s ? (SIGN_FIX[s] ?? s) : "");

/* ── time helpers ── */
/** Parse "HH:MM", "HH:MM AM/PM" (optionally with a trailing ", Mon DD"); tolerate the
    backend's occasional negative minutes (e.g. "04:-10 AM"). Returns 24h {h,m} or null. */
function parseClock(raw: string | null | undefined): { h: number; m: number } | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const ap = s.match(/(\d{1,2}):(-?\d{1,3})\s*(AM|PM)/i);
  const h24 = s.match(/^(\d{1,2}):(-?\d{1,3})/);
  let h: number, m: number, pm: boolean | null = null;
  if (ap) { h = parseInt(ap[1], 10); m = parseInt(ap[2], 10); pm = /pm/i.test(ap[3]); }
  else if (h24) { h = parseInt(h24[1], 10); m = parseInt(h24[2], 10); }
  else return null;
  // normalise stray minutes into the hour (handles negatives and >59)
  while (m < 0) { m += 60; h -= 1; }
  while (m >= 60) { m -= 60; h += 1; }
  if (pm != null) { h = h % 12; if (pm) h += 12; } // 12h → 24h
  h = ((h % 24) + 24) % 24;
  return { h, m };
}

/** 24h {h,m} + this day's sunrise (minutes-from-midnight) → Telugu period-prefixed Clock.
    App-wide period scheme — only తె↔ఉ is sunrise-relative; the rest are fixed clock times:
      తె 4:00→sunrise · ఉ sunrise→9:00 · ప 9:00→16:00 · సా 16:00→19:00 · రా 19:00→4:00 */
function toClock(h: number, m: number, srMin: number): Clock {
  const min = h * 60 + m;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const p =
    min >= 240 && min < srMin ? "తె" :
    min >= srMin && min < 540 ? "ఉ" :
    min >= 540 && min < 960 ? "ప" :
    min >= 960 && min < 1140 ? "సా" : "రా";
  return { p, t: `${h12}.${String(m).padStart(2, "0")}` };
}
/** Inverse of toClock's prefix scheme: (prefix, "H.MM") → minutes-from-midnight.
    Needs no sunrise — తె/ఉ are both morning; ప (9–16h) and రా (19–4h) are
    disambiguated by the displayed 12-hour value. Keeps the ghaṭi axis in sync app-wide. */
export function clockToMinutes(p: string, t: string): number {
  const [hs, ms] = String(t).split(".");
  const hh = parseInt(hs, 10) || 0;                 // 1..12 as displayed
  const mm = ms ? parseInt(ms.padEnd(2, "0"), 10) : 0;
  let h: number;
  if (p === "ప") h = hh === 12 ? 12 : hh >= 9 ? hh : hh + 12;      // 9–11am, 12 noon, 1–3pm
  else if (p === "సా") h = hh + 12;                                 // 4–6pm → 16–18
  else if (p === "రా") h = hh >= 7 ? hh + 12 : hh === 12 ? 0 : hh;  // 7–11pm→19–23, 12→0am, 1–3am
  else h = hh === 12 ? 0 : hh;                                      // తె / ఉ (morning)
  return h * 60 + mm;
}
const clockOf = (raw: string | null | undefined, srMin: number): Clock | null => {
  const p = parseClock(raw); return p ? toClock(p.h, p.m, srMin) : null;
};

/** decimal ghaṭi → "GG.VV" (vighaṭi 0..59), the app's ghaṭi string form. */
function ghStr(decimal: number): string {
  let gh = Math.floor(decimal), vv = Math.round((decimal - gh) * 60);
  if (vv === 60) { gh++; vv = 0; }
  return `${gh}.${String(vv).padStart(2, "0")}`;
}
/** backend ghaṭi token "46.59.00" (GG.VV.SS) → "46.59". */
const ghatisToken = (s: string | null | undefined): string | null => {
  if (!s) return null;
  const parts = String(s).split(".");
  if (parts.length < 2) return String(s);
  return `${parts[0]}.${parts[1]}`;
};
/** minutes-from-sunrise → decimal ghaṭi for a 24h time. */
const ghatiFromClock = (h: number, m: number, srMin: number) => (((h * 60 + m) - srMin + 1440) % 1440) / 24;

/** decimal degrees → D°M' (compact). */
function fmtDeg(deg: number): string {
  const d = Math.floor(deg); const mm = Math.round((deg - d) * 60);
  return mm === 60 ? `${d + 1}°00'` : `${d}°${String(mm).padStart(2, "0")}'`;
}
/** decimal degrees → full D°M'S" */
function fmtDMS(deg: number): string {
  let d = Math.floor(deg);
  const mf = (deg - d) * 60;
  let m = Math.floor(mf);
  let s = Math.round((mf - m) * 60);
  if (s === 60) { s = 0; m += 1; }
  if (m === 60) { m = 0; d += 1; }
  return `${d}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"`;
}

const bi = (en: string, dn: Localize, cat: string): Bilingual => ({ en, te: dn(cat, en) || en });

/* ── pāta (krānti-sāmya) events, cross-referenced into the day ──
   The engine emits UT instants; the almanac shows IST, so each phase is shifted
   +5:30 and rendered with the SAME clock/ghaṭi helpers as every other aṅga. */
export type PataEventLite = {
  index: number; kind: string; base?: "vyatipata" | "vaidhriti"; classification?: string;
  sparsha: string | null; madhya: string; moksha: string | null; moksha_no_data?: boolean;
};
let _pataCache: Promise<PataEventLite[]> | null = null;
/** Load the pre-rendered pāta events once (static /patas.json, always present). */
export function loadPataEvents(): Promise<PataEventLite[]> {
  if (!_pataCache) {
    _pataCache = fetch("/patas.json")
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((j) => (j.events ?? []) as PataEventLite[])
      .catch(() => [] as PataEventLite[]);
  }
  return _pataCache;
}
const IST_MIN = 330; // IST = UT + 5:30
/** UT ISO ("…THH:MM:SS", no zone) → IST {date, h, m}. */
function utToIst(iso: string): { date: string; h: number; m: number } {
  const t = new Date(iso + "Z").getTime() + IST_MIN * 60000;
  const d = new Date(t);
  return { date: d.toISOString().slice(0, 10), h: d.getUTCHours(), m: d.getUTCMinutes() };
}
const PATA_BASE_NAME: Record<string, Bilingual> = {
  vyatipata: { en: "Vyatīpāta", te: "వ్యతీపాత" },
  vaidhriti: { en: "Vaidhṛti", te: "వైధృతి" },
};
/** Classification → bilingual display name (matches the Pātas tab wording). */
function pataName(e: PataEventLite): Bilingual {
  const b = (e.base && PATA_BASE_NAME[e.base]) || PATA_BASE_NAME[e.kind] || { en: "Pāta", te: "పాత" };
  if (e.kind === "samanya") return { en: `Sāmānya ${b.en}`, te: `సామాన్యం ${b.te}` };
  if (e.kind === "pataabhava") return { en: `${b.en} Pātābhāva`, te: `${b.te} పాతాభావం` };
  return { en: `${b.en} Pāta`, te: `${b.te} పాత` };
}
/** The day's Pata (or null) — the event whose madhya (IST) lands on `dateIso`. */
function buildDayPata(events: PataEventLite[], dateIso: string, srMin: number): Pata | null {
  const e = events.find((ev) => utToIst(ev.madhya).date === dateIso);
  if (!e) return null;
  const phase = (iso: string | null): PataPhase => {
    if (!iso) return { ghati: "—", clock: { p: "", t: "—" } };
    const { h, m } = utToIst(iso);
    return { ghati: ghStr(ghatiFromClock(h, m, srMin)), clock: toClock(h, m, srMin) };
  };
  return { name: pataName(e), sparsha: phase(e.sparsha), madhya: phase(e.madhya), moksha: phase(e.moksha) };
}
/** Build a day's Pata from a raw sunrise clock string — for consumers that only hold
    the backend response (e.g. the month table). */
export function pataForDate(events: PataEventLite[], dateIso: string, sunriseRaw: string | null): Pata | null {
  const p = parseClock(sunriseRaw);
  return buildDayPata(events, dateIso, p ? p.h * 60 + p.m : 0);
}

/* ── the mapper ── */
export function panchangDataToView(data: PanchangData, input: PanchangInput, dn: Localize, pataEvents: PataEventLite[] = []): PanchangView {
  const settings = { sunriseModel: input.settings?.sunriseModel ?? "standard-refraction", refractionArcmin: input.settings?.refractionArcmin ?? 34.0, ayanamsa: input.settings?.ayanamsa ?? "mean" } as const;
  const srP = parseClock(data.sunrise);
  const srMin = srP ? srP.h * 60 + srP.m : 0;

  // ── aṅgas: each backend list holds the ending event(s); we add the open-ended NEXT ──
  const isAhoratramCheck = (x: any) =>
    Boolean(x?.is_ahoratram || x?.ends_today === false || x?.end_time === "పూర్తి" || x?.ghatis === "60.00.00" || x?.ghatis === "60.00" || x?.ghatis === 60);

  const tithi: Limb[] = [];
  (data.tithis ?? []).forEach((x) => {
    const isAhoratram = isAhoratramCheck(x);
    tithi.push({
      en: x.tithi_name ?? tithiName(x.no),
      te: dn("tithi", tithiName(x.no)) || (x.tithi_name ?? tithiName(x.no)),
      ghati: isAhoratram ? null : ghatisToken(x.ghatis),
      clock: isAhoratram ? null : clockOf(x.end_time, srMin),
      is_ahoratram: isAhoratram,
    });
  });
  const lastT = data.tithis?.[data.tithis.length - 1];
  if (lastT && !isAhoratramCheck(lastT)) {
    const nm = tithiName(lastT.no + 1);
    tithi.push({ en: nm, te: dn("tithi", nm) || nm, ghati: null, clock: null });
  }

  const nakshatra: Limb[] = [];
  (data.nakshatras ?? []).forEach((x) => {
    const isAhoratram = isAhoratramCheck(x);
    const nm = x.nakshatra_name ?? nakName(x.no);
    nakshatra.push({
      en: nm,
      te: dn("nakshatra", nakName(x.no)) || nm,
      ghati: isAhoratram ? null : ghatisToken(x.ghatis),
      clock: isAhoratram ? null : clockOf(x.end_time, srMin),
      is_ahoratram: isAhoratram,
    });
  });
  const lastN = data.nakshatras?.[data.nakshatras.length - 1];
  if (lastN && !isAhoratramCheck(lastN)) {
    const nm = nakName(lastN.no + 1);
    nakshatra.push({ en: nm, te: dn("nakshatra", nm) || nm, ghati: null, clock: null });
  }

  const yoga: Limb[] = [];
  (data.yogas ?? []).forEach((x) => {
    const isAhoratram = isAhoratramCheck(x);
    const nm = x.yoga_name ?? yogaName(x.no);
    yoga.push({
      en: nm,
      te: dn("yoga", yogaName(x.no)) || nm,
      ghati: isAhoratram ? null : ghatisToken(x.ghatis),
      clock: isAhoratram ? null : clockOf(x.end_time, srMin),
      is_ahoratram: isAhoratram,
    });
  });
  const lastY = data.yogas?.[data.yogas.length - 1];
  if (lastY && !isAhoratramCheck(lastY)) {
    const nm = yogaName(lastY.no + 1);
    yoga.push({ en: nm, te: dn("yoga", nm) || nm, ghati: null, clock: null });
  }

  // karaṇa carries only an end-time → derive its ghaṭi from the clock; append the next movable
  const karana: Limb[] = [];
  (data.karanas ?? []).forEach((k) => {
    const isAhoratram = isAhoratramCheck(k);
    const c = isAhoratram ? null : parseClock(k.end_time);
    karana.push({
      en: k.name,
      te: dn("karana", k.name) || k.name,
      ghati: c ? ghStr(ghatiFromClock(c.h, c.m, srMin)) : null,
      clock: isAhoratram ? null : clockOf(k.end_time, srMin),
      is_ahoratram: isAhoratram,
    });
  });
  const lastK = data.karanas?.[data.karanas.length - 1];
  if (lastK && !isAhoratramCheck(lastK)) {
    const idx = KARANA_MOVABLE.indexOf(lastK.name);
    const nm = idx >= 0 ? KARANA_MOVABLE[(idx + 1) % 7] : "";
    karana.push({ en: nm, te: nm ? (dn("karana", nm) || nm) : "", ghati: null, clock: null });
  }

  // ── muhūrta windows (clock ranges; single shared prefix from the start endpoint) ──
  const toRange = (raw: string | undefined | null): Range => {
    const [f, t] = String(raw ?? "").split(/\s+to\s+/i);
    const cf = clockOf(f, srMin), ct = clockOf(t, srMin);
    return { p: cf?.p ?? "", from: cf?.t ?? "—", to: ct?.t ?? "—", toP: ct?.p ?? cf?.p ?? "" };
  };
  // A window that ENDS before this day's sunrise belongs entirely to the previous vedic
  // day (e.g. the sunrise-nakṣatra's varjyam that fell yesterday evening). Skip those and
  // take the FIRST auspicious entry whose window actually lands in today — i.e. the
  // INCOMING nakṣatra's window — instead of blanking the day to "—" from entry [0] alone.
  const srH = srMin / 60;
  const OMIT: Range = { p: "", from: "—", to: "—", toP: "" };
  const before = (startH: number | undefined, dur: number) => startH != null && startH + dur <= srH;
  const ausps = data.auspicious ?? [];
  const pickWin = (
    win: (a: AuspiciousPeriod) => string | undefined,
    startH: (a: AuspiciousPeriod) => number | undefined,
    dur: number,
  ): Range => {
    const hit = ausps.find((a) => !!win(a) && !before(startH(a), dur));
    return hit ? toRange(win(hit)) : OMIT;
  };
  const hasStructuredEvents = Array.isArray(data.panchanga_events) || Array.isArray(data.events);
  const structuredEvents = hasStructuredEvents ? extractPanchangaEvents(data) : [];
  const ownStructuredEvents = structuredEvents.filter((e) => !e.isShesha);
  const peVarj = ownStructuredEvents.find((e) => e.type === "varjyam");
  const peAmr = ownStructuredEvents.find((e) => e.type === "amrita");

  const varjCandidates = ausps.flatMap((a) => [
    ...(a.extra_varjyam_windows ?? []).map((w) => ({ str: w.varjyam, startH: w.start_h, dur: a.varjyam_duration_hours ?? 1.6 })),
    { str: a.varjyam, startH: a.varjyam_start_h, dur: a.varjyam_duration_hours ?? 1.6 },
  ]).sort((a, b) => (a.startH ?? 99) - (b.startH ?? 99));
  const varjHit = varjCandidates.find((c) => !!c.str && !before(c.startH, c.dur));
  const varjyam = hasStructuredEvents
    ? (peVarj ? toRange(`${peVarj.startTime} to ${peVarj.endTime}`) : OMIT)
    : (varjHit ? toRange(varjHit.str) : OMIT);
  const amrita = hasStructuredEvents
    ? (peAmr ? toRange(`${peAmr.startTime} to ${peAmr.endTime}`) : OMIT)
    : pickWin((a) => a.amrita, (a) => a.amrita_start_h, 1.5);
  const varjyamList: Range[] = hasStructuredEvents
    ? ownStructuredEvents.filter((e) => e.type === "varjyam").map((e) => toRange(`${e.startTime} to ${e.endTime}`))
    : (varjyam.from !== "—" ? [varjyam] : []);
  const amritaList: Range[] = hasStructuredEvents
    ? ownStructuredEvents.filter((e) => e.type === "amrita").map((e) => toRange(`${e.startTime} to ${e.endTime}`))
    : (amrita.from !== "—" ? [amrita] : []);
  // Thursdays (and several vāras) have MORE THAN ONE durmuhūrta — keep them all.
  const durmuhurtam = (data.durmuhurthams ?? []).map(toRange);

  // ── day metrics ──
  const dinaGhatis = typeof data.dina_pramanam === "object" && data.dina_pramanam ? ghStr(data.dina_pramanam.ghatis) : String(data.dina_pramanam ?? "");
  const dinaHoursNum = typeof data.dina_pramanam === "object" && data.dina_pramanam
    ? data.dina_pramanam.hours
    : (() => {
        const m = String(data.dina_pramanam ?? "").match(/([\d.]+)\s*hours/);
        return m ? parseFloat(m[1]!) : undefined;
      })();
  const dinaHours = formatHoursHHMM(dinaHoursNum);
  // total sunrise→next-sunrise span (ahorātra) from the vedic-day timestamps when present
  let ahoratra = "60.00";
  const vd = data.planetary_transits?.vedic_day;
  if (vd?.from_sunrise && vd?.to_next_sunrise) {
    const a = new Date(vd.from_sunrise.replace(" ", "T")); const b = new Date(vd.to_next_sunrise.replace(" ", "T"));
    const mins = (b.getTime() - a.getTime()) / 60000;
    if (Number.isFinite(mins) && mins > 0) ahoratra = ghStr(mins / 24);
  }

  // parva flag on Pūrṇimā / Amāvāsyā
  const flags: DayData["flags"] = [];
  if ((data.tithis ?? []).some((x) => { const n = ((x.no - 1) % 15) + 1; return n === 15; })) {
    flags.push({ ...bi("Parva", dn, "flag"), kind: "note" });
  }

  // graha nakṣatra/pāda crossings during the vedic day (nirāyaṇa) → timeline "గ్రహ సంచారం"
  // track + card. The transit-events feed carries planet, nakṣatra/pāda and the crossing time.
  const graha: Graha[] = (data.planetary_transits?.events ?? [])
    .filter((ev) => ev.kind !== "ingress" && !!ev.time)
    .map((ev) => {
      const canon = PLANET_CANON[ev.planet] ?? ev.planet;
      const nk = ev.nirayana_nakshatra ?? ev.nakshatra ?? "";
      const pd = ev.nirayana_pada ?? ev.pada;
      const c = parseClock(ev.time);
      return {
        p: bi(canon, dn, "planet"),
        nk: bi(nk, dn, "nakshatra"),
        pada: pd != null ? String(pd) : "",
        ghati: c ? ghStr(ghatiFromClock(c.h, c.m, srMin)) : "",
        clock: clockOf(ev.time, srMin) ?? { p: "", t: "—" },
      };
    });

  const day: DayData = {
    weekdayEn: data.vara, weekdayTe: dn("vara", data.vara) || data.vara,
    sunrise: clockOf(data.sunrise, srMin) ?? { p: "ఉ", t: "—" },
    sunset: clockOf(data.sunset, srMin) ?? { p: "సా", t: "—" },
    dinaPramanam: dinaGhatis, dinaHours, raviBhukti: data.ravi_bhukti ?? "—", ahoratra,
    tithi, nakshatra, yoga, karana,
    varjyam, amrita, durmuhurtam,
    varjyamList, amritaList,
    events: structuredEvents.length ? structuredEvents : extractPanchangaEvents(data),
    graha, pata: buildDayPata(pataEvents, input.date, srMin), flags,
  };

  // ── band ──
  const masaKey = data.masa ?? "";
  const rituKey = MASA_RITU[masaKey];
  const ritu: Bilingual = rituKey ? bi(rituKey, dn, "ritu") : { en: "—", te: "—" };
  const sunTropical = data.planetary_transits?.at_sunrise?.find((p) => p.pno === 0)?.tropical_deg;
  const uttarayana = sunTropical == null ? true : (sunTropical >= 270 || sunTropical < 90);
  const pakshaBase = String(data.paksha ?? "").replace(/\s*Paksha\s*$/i, "").trim();
  const band: BandData = {
    masa: bi(masaKey, dn, "masa"),
    paksha: bi(pakshaBase, dn, "paksha"),
    ayana: bi(uttarayana ? "Uttarayana" : "Dakshinayana", dn, "ayana"),
    ritu,
    samvatsara: bi(data.samvatsara ?? "", dn, "samvatsara"),
    shaka: String(data.shaka_year ?? ""),
    hijri: { en: String(data.hijri_year ?? ""), te: String(data.hijri_year ?? "") },
    fasali: String(data.fasali_year ?? ""),
  };

  // ── transit table + ayanāṁśa ──
  // Always emit all nine classical grahas in the traditional order. The Moon,
  // Rāhu and Ketu are not in the GLONPT feed, so their rows appear with blank
  // positions (available:false) rather than being dropped — never fabricated.
  const bySrc = new Map<string, PlanetSunriseRow>();
  for (const p of data.planetary_transits?.at_sunrise ?? []) {
    const canon = PLANET_CANON[p.name] ?? p.name;
    if (!bySrc.has(canon)) bySrc.set(canon, p);
  }
  const ayaDeg = data.planetary_transits?.ayanamsa_deg ?? 0;
  // ayanāṁśa with full D°M'S"
  const ayanamsa = data.planetary_transits?.ayanamsa_deg != null ? fmtDMS(ayaDeg) : "—";
  // Chandra (97AYSM longitude) and Rāhu/Ketu (mean node) are all computed
  // server-side now and returned as available rows with full DMS.
  const transit: TransitRow[] = CLASSICAL_ORDER.map((canon) => {
    const p = bySrc.get(canon);
    if (p && p.available) {
      return {
        planet: bi(canon, dn, "planet"),
        sayanaSign: fixSign(p.sayana_rashi),
        sayanaDeg: p.sayana_dms ?? (p.tropical_deg != null ? fmtDeg(p.tropical_deg) : "—"),
        nirayanaSign: fixSign(p.nirayana_rashi),
        nirayanaDeg: p.nirayana_dms ?? (p.sidereal_deg != null ? fmtDeg(p.sidereal_deg) : "—"),
        retro: !!p.retrograde, available: true,
      };
    }
    return { planet: bi(canon, dn, "planet"), sayanaSign: "", sayanaDeg: "—", nirayanaSign: "", nirayanaDeg: "—", retro: false, available: false };
  });

  return { date: input.date, location: { lat: input.lat, lng: input.lng }, settings, day, band, transit, ayanamsa };
}

/** Fetch + map. Throws on network error; returns null when the backend has no data for the day. */
export async function fetchDailyPanchang(
  input: PanchangInput, loc: ResolvedPanchangLocation, dn: Localize, signal?: AbortSignal,
): Promise<PanchangView | null> {
  const qs = dailyPanchangSearchParams(loc);
  const [r, pataEvents] = await Promise.all([
    fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${input.date}?${qs}`, { signal }),
    loadPataEvents(),
  ]);
  if (!r.ok) return null;
  const data = (await r.json()) as PanchangData;
  if (!data?.vara) return null;
  return panchangDataToView(data, input, dn, pataEvents);
}
