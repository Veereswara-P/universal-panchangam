/* ─────────────────────────────────────────────────────────────
   getPanchang() — the single derivation seam (spec §6.1).

   The signature is "dynamic-shaped from day one": it takes a date +
   lat/lng + method settings, even though the v1 body returns the
   reference SAMPLE for 29 Aug 2026. When the real engine lands, ONLY
   this function changes — every consumer downstream stays frozen.

   The view model is locale-AGNOSTIC (bilingual {en,te}, raw ghati/clock
   values, plain numbers): the locale wall lives at the render edge, so
   nothing here knows about the active language or numeral script.
   ───────────────────────────────────────────────────────────── */

export interface Clock { p: string; t: string }
export interface Bilingual { en: string; te: string }
export interface Limb { en: string; te: string; pada?: string; ghati: string | null; clock: Clock | null; is_ahoratram?: boolean }
export interface Range { p: string; from: string; to: string; toP?: string }
export interface Graha { p: Bilingual; nk: Bilingual; pada: string; ghati: string; clock: Clock }
export interface PataPhase { ghati: string; clock: Clock }
export interface Pata { name: Bilingual; sparsha: PataPhase; madhya: PataPhase; moksha: PataPhase }
import type { PanchangaEvent } from "./panchang-types";

export interface Flag { en: string; te: string; kind: "warn" | "note" }

export interface DayData {
  weekdayEn: string; weekdayTe: string;
  sunrise: Clock; sunset: Clock;
  dinaPramanam: string; dinaHours?: string; raviBhukti: string;
  ahoratra: string;   // total ghaṭi sunrise→next sunrise (≈60, varies day to day)
  tithi: Limb[]; nakshatra: Limb[]; yoga: Limb[]; karana: Limb[];
  varjyam: Range; amrita: Range; durmuhurtam: Range[];
  varjyamList?: Range[]; amritaList?: Range[];
  events?: PanchangaEvent[];
  graha: Graha[]; pata: Pata | null; flags: Flag[];
}

export interface BandData {
  masa: Bilingual; paksha: Bilingual; ayana: Bilingual; ritu: Bilingual;
  samvatsara: Bilingual; shaka: string; hijri: Bilingual; fasali: string;
}

export interface TransitRow {
  planet: Bilingual;
  sayanaSign: string; sayanaDeg: string;
  nirayanaSign: string; nirayanaDeg: string;
  retro: boolean;
  available: boolean;   // false ⇒ not in the GLONPT feed (Moon/Rāhu/Ketu) — shown but positions blank
}

export type SunriseModel = "standard-refraction" | "disc-center" | "disc-center-airless" | "upper-limb-airless" | "custom";
export type AyanamsaMode = "mean" | "true";

export interface PanchangSettings {
  sunriseModel?: SunriseModel;   // §5: default standard-refraction (34' refraction + 16' upper limb)
  refractionArcmin?: number;     // atmospheric refraction in arcminutes (default 34.0)
  ayanamsa?: AyanamsaMode;       // §5: v1 = mean (Chitrapaksha)
}

export interface PanchangInput {
  date: string;                  // ISO YYYY-MM-DD (Vedic day anchor)
  lat: number;
  lng: number;
  settings?: PanchangSettings;
}

export interface PanchangView {
  date: string;
  location: { lat: number; lng: number };
  settings: Required<PanchangSettings>;
  day: DayData;
  band: BandData;
  transit: TransitRow[];
  ayanamsa: string;              // raw, e.g. "24°09'"
}

const DEFAULT_SETTINGS: Required<PanchangSettings> = { sunriseModel: "standard-refraction", refractionArcmin: 34.0, ayanamsa: "mean" };

// ── reference sample (pilot data; replaced by the real engine here) ──
function sampleDay(dense: boolean): DayData {
  const base: DayData = {
    weekdayEn: "Saturday", weekdayTe: "శనివారం",
    sunrise: { p: "ఉ", t: "5.50" }, sunset: { p: "సా", t: "6.18" },
    dinaPramanam: "30.09", raviBhukti: "2.01", ahoratra: "60.00",
    // each limb array ends with the NEXT period (open-ended ghati=null) so the
    // timeline shows the real following name, never a generic "next" filler.
    tithi: [
      { en: "Bahula Padyami", te: "బహుళ పాడ్యమి", ghati: "10.13", clock: { p: "ప", t: "9.57" } },
      { en: "Bahula Vidiya", te: "బహుళ విదియ", ghati: null, clock: null },
    ],
    nakshatra: [
      { en: "Purvabhadra", te: "పూర్వాభాద్ర", pada: "1", ghati: "57.40", clock: { p: "రా", t: "3.42" } },
      { en: "Uttarabhadra", te: "ఉత్తరాభాద్ర", pada: "1", ghati: null, clock: null },
    ],
    yoga: [
      { en: "Sukarma", te: "సుకర్మ", ghati: "1.55", clock: { p: "ఉ", t: "6.36" } },
      { en: "Dhriti", te: "ధృతి", ghati: null, clock: null },
    ],
    karana: [
      { en: "Kaulava", te: "కౌలవ", ghati: "10.13", clock: { p: "ప", t: "9.57" } },
      { en: "Taitula", te: "తైతిల", ghati: "39.52", clock: { p: "రా", t: "9.47" } },
      { en: "Garaja", te: "గరజ", ghati: null, clock: null },
    ],
    varjyam: { p: "ప.వ", from: "9.45", to: "11.23" },
    amrita: { p: "సా", from: "7.32", to: "9.10" },
    durmuhurtam: [{ p: "ఉ.దు", from: "5.50", to: "7.30" }],
    graha: [], pata: null, flags: [],
  };
  if (dense) {
    base.karana = [
      { en: "Kaulava", te: "కౌలవ", ghati: "10.13", clock: { p: "ప", t: "9.57" } },
      { en: "Taitula", te: "తైతిల", ghati: "39.52", clock: { p: "రా", t: "9.47" } },
      { en: "Garaja", te: "గరజ", ghati: "50.20", clock: { p: "తె", t: "4.30" } },
      { en: "Vanija", te: "వణిజ", ghati: null, clock: null },
    ];
    base.graha = [
      { p: { en: "Budha", te: "బుధ" }, nk: { en: "Magha", te: "మఘ" }, pada: "2", ghati: "18.40", clock: { p: "ప", t: "11.20" } },
      { p: { en: "Shukra", te: "శుక్ర" }, nk: { en: "U. Phalguni", te: "ఉత్తర" }, pada: "4", ghati: "46.10", clock: { p: "రా", t: "8.05" } },
      { p: { en: "Kuja", te: "కుజ" }, nk: { en: "Chitra", te: "చిత్త" }, pada: "1", ghati: "52.30", clock: { p: "తె", t: "10.40" } },
    ];
    base.pata = {
      name: { en: "Vaidhṛti Pāta", te: "వైధృతి పాత" },
      sparsha: { ghati: "10.20", clock: { p: "ప", t: "10.00" } },
      madhya: { ghati: "15.30", clock: { p: "ప", t: "12.05" } },
      moksha: { ghati: "20.10", clock: { p: "రా", t: "1.40" } },
    };
    base.flags = [
      { en: "Mahāpāta", te: "మహాపాత", kind: "warn" },
      { en: "Parva", te: "పర్వ", kind: "note" },
    ];
  }
  return base;
}

function sampleBand(): BandData {
  return {
    masa: { en: "Shravana", te: "శ్రావణ" }, paksha: { en: "Krishna", te: "కృష్ణ" },
    ayana: { en: "Dakshinayana", te: "దక్షిణాయన" }, ritu: { en: "Varsha", te: "వర్ష" },
    samvatsara: { en: "Parabhava", te: "పరాభవ" }, shaka: "1948",
    hijri: { en: "Rabiʿ I 1448", te: "రబీ I 1448" }, fasali: "1436",
  };
}

const SAMPLE_TRANSIT: TransitRow[] = [
  { planet: { en: "Ravi", te: "రవి" }, sayanaSign: "Kanya", sayanaDeg: "6°12'", nirayanaSign: "Simha", nirayanaDeg: "12°03'", retro: false, available: true },
  { planet: { en: "Chandra", te: "చంద్ర" }, sayanaSign: "Meena", sayanaDeg: "20°50'", nirayanaSign: "Kumbha", nirayanaDeg: "26°41'", retro: false, available: true },
  { planet: { en: "Kuja", te: "కుజ" }, sayanaSign: "Tula", sayanaDeg: "8°15'", nirayanaSign: "Kanya", nirayanaDeg: "14°06'", retro: false, available: true },
  { planet: { en: "Budha", te: "బుధ" }, sayanaSign: "Kanya", sayanaDeg: "22°30'", nirayanaSign: "Simha", nirayanaDeg: "28°21'", retro: false, available: true },
  { planet: { en: "Guru", te: "గురు" }, sayanaSign: "Simha", sayanaDeg: "12°40'", nirayanaSign: "Karka", nirayanaDeg: "18°31'", retro: false, available: true },
  { planet: { en: "Shukra", te: "శుక్ర" }, sayanaSign: "Kanya", sayanaDeg: "29°05'", nirayanaSign: "Kanya", nirayanaDeg: "4°56'", retro: false, available: true },
  { planet: { en: "Shani", te: "శని" }, sayanaSign: "Mesha", sayanaDeg: "2°10'", nirayanaSign: "Meena", nirayanaDeg: "8°01'", retro: true, available: true },
  { planet: { en: "Rahu", te: "రాహు" }, sayanaSign: "Meena", sayanaDeg: "20°20'", nirayanaSign: "Kumbha", nirayanaDeg: "26°11'", retro: false, available: true },
  { planet: { en: "Ketu", te: "కేతు" }, sayanaSign: "Kanya", sayanaDeg: "20°20'", nirayanaSign: "Simha", nirayanaDeg: "26°11'", retro: false, available: true },
];

/**
 * The derivation seam. v1 body returns the reference sample; lat/lng/settings
 * are accepted and echoed so the contract is dynamic-ready. To go live, swap
 * the sample* calls for the real ephemeris pipeline — nothing else changes.
 */
export function getPanchang(input: PanchangInput): PanchangView {
  const settings = { ...DEFAULT_SETTINGS, ...(input.settings ?? {}) };
  // Reference day (29) carries the rich/dense fixture; other days render calm.
  const dense = Number(input.date.slice(-2)) === 29;
  return {
    date: input.date,
    location: { lat: input.lat, lng: input.lng },
    settings,
    day: sampleDay(dense),
    band: sampleBand(),
    transit: SAMPLE_TRANSIT,
    ayanamsa: "24°09'",
  };
}
