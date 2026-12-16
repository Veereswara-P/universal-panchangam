"use client";

import React, { useMemo, useState } from "react";
import { type PanchangData } from "@/lib/panchang-types";
import { extractPanchangaEvents } from "@/lib/panchanga-events";
import { getTeluguPeriod, parseClockMinutes, splitTeluguPeriodPrefix } from "@/lib/telugu-time";
import { toNativeDigits } from "@/lib/useNumerals";
import {
  convertDaysToMonthExportData,
  buildTraditionalMonthCalendarTableHtml,
  downloadTraditionalCalendarWord,
  downloadTraditionalCalendarExcel,
} from "@/lib/wall-calendar-export";

export type WallCalendarDay = {
  queryDate: string;
  data: PanchangData | null;
  dateNum: number;
  monthTag?: string;
  dow?: number;
  isLeadIn?: boolean;
};

const getDayDow = (d: WallCalendarDay): number =>
  d.dow ?? (d.queryDate ? new Date(d.queryDate + "T12:00:00").getDay() : 0);

export type TraditionalWallCalendarProps = {
  days: WallCalendarDay[];
  periodLabel?: string;
  samvatsaraName?: string;
  ayanaName?: string;
  rituName?: string;
  gregorianMonthYear1?: string;
  gregorianMonthYear2?: string;
  festivalList?: { dayNum: number; dateIso: string; label: string }[];
  onSelectDate?: (dateIso: string) => void;
  selectedDateIso?: string;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  canPrevMonth?: boolean;
  canNextMonth?: boolean;
  onExportWord?: (numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  onExportExcel?: (numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  onExportFullYearWord?: (numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  onExportFullYearExcel?: (numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  numeralMode?: "telugu" | "english";
  initialNumeralMode?: "telugu" | "english";
  onNumeralModeChange?: (mode: "telugu" | "english") => void;
  colorMode?: "bw" | "warm";
  initialColorMode?: "bw" | "warm";
  onColorModeChange?: (mode: "bw" | "warm") => void;
  isFullYear?: boolean;
  fullYearPages?: { label: string; pageIndex: number }[];
  currentFullYearPageIndex?: number;
  onSelectFullYearPage?: (index: number) => void;
  monthBasis?: string;
  onMonthBasisChange?: (basis: string) => void;
  rangeFromMonthIdx?: number;
  onRangeFromMonthIdxChange?: (idx: number) => void;
  rangeToMonthIdx?: number;
  onRangeToMonthIdxChange?: (idx: number) => void;
  allLunarMonths?: { no: number; nameTe: string; nameEn: string; range: string; anchor: string }[];
  selectedMonthAnchor?: string;
  onSelectMonthAnchor?: (anchor: string) => void;
  viewAllStacked?: boolean;
  onViewAllStackedChange?: (val: boolean) => void;
  multiMonthPages?: any[];
  onExportRangeWord?: (fromIdx: number, toIdx: number, numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  onExportRangeExcel?: (fromIdx: number, toIdx: number, numeralMode?: "telugu" | "english", colorMode?: "bw" | "warm") => void;
  hideToolbar?: boolean;
  festivalsInDayCells?: boolean;
  onFestivalsInDayCellsChange?: (val: boolean) => void;
  headerTitleMode?: "telugu" | "gregorian" | "both";
  onHeaderTitleModeChange?: (mode: "telugu" | "gregorian" | "both") => void;
};

// Sanskrit / English to Telugu canonical names
const TELUGU_MASA_MAP: Record<string, string> = {
  Chaitra: "చైత్ర",
  Vaishakha: "వైశాఖ",
  Jyeshtha: "జ్యేష్ఠ",
  Ashadha: "ఆషాఢ",
  Shravana: "శ్రావణ",
  Bhadrapada: "భాద్రపద",
  Ashwayuja: "ఆశ్వయుజ",
  Kartika: "కార్తిక",
  Margashira: "మార్గశిర",
  Pushya: "పుష్య",
  Magha: "మాఘ",
  Phalguna: "ఫాల్గుణ",
};

export const TELUGU_SAMVATSARA_MAP: Record<string, string> = {
  Prabhava: "ప్రభవ",
  Vibhava: "విభవ",
  Shukla: "శుక్ల",
  Pramoduta: "ప్రమోదూత",
  Prajotpatti: "ప్రజోత్పత్తి",
  Angirasa: "ఆంగీరస",
  Shrimukha: "శ్రీముఖ",
  Bhava: "భావ",
  Yuva: "యువ",
  Dhata: "ధాత",
  Ishvara: "ఈశ్వర",
  Bahudhanya: "బహుధాన్య",
  Pramathi: "ప్రమాది",
  Pramadi: "ప్రమాది",
  Vikrama: "విక్రమ",
  Vrisha: "వృష",
  Chitrabhanu: "చిత్రభాను",
  Svabhanu: "స్వభాను",
  Tarana: "తారణ",
  Parthiva: "పార్థివ",
  Vyaya: "వ్యయ",
  Sarvajit: "సర్వజిత్",
  Sarvadhari: "సర్వధారి",
  Virodhi: "విరోధి",
  Vikriti: "వికృతి",
  Khara: "ఖర",
  Nandana: "నందన",
  Vijaya: "విజయ",
  Jaya: "జయ",
  Manmatha: "మన్మథ",
  Durmukhi: "దుర్ముఖి",
  Hevilambi: "హేవిళంబి",
  Hemalambi: "హేమలంబి",
  Vilambi: "విళంబి",
  Vikari: "వికారి",
  Sharvari: "శార్వరి",
  Plava: "ప్లవ",
  Shubhakrit: "శుభకృత్",
  Shobhakrit: "శోభకృత్",
  Krodhi: "క్రోధి",
  Vishvavasu: "విశ్వావసు",
  Parabhava: "పరాభవ",
  Plavanga: "ప్లవంగ",
  "Plavaṅga": "ప్లవంగ",
  Plavang: "ప్లవంగ",
  Kilaka: "కీలక",
  Keelaka: "కీలక",
  Saumya: "సౌమ్య",
  Sadharana: "సాధారణ",
  Virodhikrit: "విరోధికృత్",
  Paridhavi: "పరీధావి",
  Pramadicha: "ప్రమాదీచ",
  Ananda: "ఆనంద",
  Rakshasa: "రాక్షస",
  Nala: "నల",
  Anala: "అనల",
  Pingala: "పింగళ",
  Kalayukta: "కాలయుక్తి",
  Siddharthin: "సిద్ధార్థి",
  Siddharthi: "సిద్ధార్థి",
  Raudra: "రౌద్రి",
  Durmati: "దుర్మతి",
  Dundubhi: "దుందుభి",
  Rudhirodgari: "రుధిరోద్గారి",
  Raktakshi: "రక్తాక్షి",
  Krodhana: "క్రోధన",
  Akshaya: "అక్షయ",
  Kshaya: "క్షయ",
};

export function getTeluguSamvatsara(raw?: string | null): string {
  if (!raw) return "ప్లవంగ";
  let s = raw.trim();
  s = s.replace(/^(?:శ్రీ|sri)\s+/i, "")
       .replace(/\s*(?:నామ\s*సంవత్సర[ంే]?|nama\s*samvatsara[m]?|samvatsara[m]?)\s*$/i, "")
       .trim();

  // 1. Direct match with English key (case-insensitive)
  for (const [en, te] of Object.entries(TELUGU_SAMVATSARA_MAP)) {
    if (s.toLowerCase() === en.toLowerCase()) {
      return te;
    }
  }

  // 2. Exact match with Telugu value
  for (const te of Object.values(TELUGU_SAMVATSARA_MAP)) {
    if (s === te) {
      return te;
    }
  }

  // 3. Substring match sorted by length descending so longer names take precedence
  // (e.g. "Plavanga" / "ప్లవంగ" must match before "Plava" / "ప్లవ")
  const sortedEntries = Object.entries(TELUGU_SAMVATSARA_MAP).sort((a, b) => b[0].length - a[0].length);
  for (const [en, te] of sortedEntries) {
    const enRegex = new RegExp(`\\b${en}\\b`, "i");
    if (enRegex.test(s) || s.includes(te)) {
      return te;
    }
  }

  return s;
}

export function getTeluguAyanaName(raw?: string | null): string {
  if (!raw) return "ఉత్తరాయణే";
  const s = raw.toLowerCase();
  if (s.includes("dakshin") || s.includes("దక్షిణ")) return "దక్షిణాయనే";
  return "ఉత్తరాయణే";
}

export function getTeluguRituName(raw?: string | null): string {
  if (!raw) return "వసంత ఋతౌ";
  const s = raw.toLowerCase();
  if (s.includes("grishma") || s.includes("గ్రీష్మ")) return "గ్రీష్మ ఋతౌ";
  if (s.includes("varsha") || s.includes("వర్ష")) return "వర్ష ఋతౌ";
  if (s.includes("sharad") || s.includes("శరద్")) return "శరద్ ఋతౌ";
  if (s.includes("hemanta") || s.includes("హేమంత")) return "హేమంత ఋతౌ";
  if (s.includes("shishira") || s.includes("శిశిర")) return "శిశిర ఋతౌ";
  return "వసంత ఋతౌ";
}

export function cleanTeluguFestivalLabel(label?: string | null): string {
  if (!label) return "";
  let s = label.trim();
  const wordMap: Record<string, string> = {
    Phalguna: "ఫాల్గుణ",
    Phalguni: "ఫాల్గుణ",
    Chaitra: "చైత్ర",
    Vaishakha: "వైశాఖ",
    Jyeshtha: "జ్యేష్ఠ",
    Ashadha: "ఆషాఢ",
    Shravana: "శ్రావణ",
    Bhadrapada: "భాద్రపద",
    Ashwayuja: "ఆశ్వయుజ",
    Aswayuja: "ఆశ్వయుజ",
    Ashwina: "ఆశ్వయుజ",
    Kartika: "కార్తిక",
    Karthika: "కార్తిక",
    Margashira: "మార్గశిర",
    Margasira: "మార్గశిర",
    Pushya: "పుష్య",
    Pausha: "పుష్య",
    Magha: "మాఘ",
    Pournami: "పూర్ణిమ",
    Purnima: "పూర్ణిమ",
    పౌర్ణమి: "పూర్ణిమ",
    Amavasya: "అమావాస్య",
    Ekadashi: "ఏకాదశి",
    Jayanthi: "జయంతి",
    Jayanti: "జయంతి",
    Plavanga: "ప్లవంగ",
    Parabhava: "పరాభవ",
  };
  for (const [en, te] of Object.entries(wordMap)) {
    const regex = new RegExp(`\\b${en}\\b`, "gi");
    s = s.replace(regex, te);
  }
  return s;
}

export const GREGORIAN_MONTH_TELUGU: Record<number, string> = {
  1: "జనవరి (JANUARY)",
  2: "ఫిబ్రవరి (FEBRUARY)",
  3: "మార్చి (MARCH)",
  4: "ఏప్రిల్ (APRIL)",
  5: "మే (MAY)",
  6: "జూన్ (JUNE)",
  7: "జులై (JULY)",
  8: "ఆగస్టు (AUGUST)",
  9: "సెప్టెంబర్ (SEPTEMBER)",
  10: "అక్టోబర్ (OCTOBER)",
  11: "నవంబర్ (NOVEMBER)",
  12: "డిసెంబర్ (DECEMBER)",
};

function getTeluguGregorianMonthName(dateIso?: string): string {
  if (!dateIso) return "";
  const parts = dateIso.split("-");
  const m = parseInt(parts[1] || "", 10);
  const full = GREGORIAN_MONTH_TELUGU[m];
  return full ? full.split(" ")[0] : "";
}

export function formatTeluguMasaSpanText(
  days: WallCalendarDay[],
  periodLabel: string,
  samvatsaraName: string,
  numeralMode: "telugu" | "english" = "english"
): string {
  if (!days.length) return "";
  const f = days[0];
  const l = days[days.length - 1];

  const rawSam = f.data?.samvatsara || samvatsaraName || "ప్లవంగ";
  const sNameTe = getTeluguSamvatsara(rawSam);

  const fallbackMasa = periodLabel
    .replace(/^\d+\.\s*/, "")
    .replace(/\s*\(.*\)$/, "")
    .replace(" మాసే", "")
    .replace(" మాసం", "")
    .replace(/^❖\s*/, "")
    .replace(/\s*❖$/, "")
    .trim();
  const rawMasa = f.data?.masa || fallbackMasa;
  const mMasaTe = TELUGU_MASA_MAP[rawMasa] || rawMasa;

  const toDigits = (val: number | string) => {
    const s = String(val);
    if (numeralMode !== "telugu") return s;
    const te = ["౦", "౧", "౨", "౩", "౪", "౫", "౬", "౭", "౮", "౯"];
    return s.replace(/\d/g, (d) => te[Number(d)] ?? d);
  };

  const fNum = toDigits(f.dateNum);
  const lNum = toDigits(l.dateNum);
  const fMonthTe = getTeluguGregorianMonthName(f.queryDate);
  const lMonthTe = getTeluguGregorianMonthName(l.queryDate);
  const fDateExpr = fMonthTe ? `(${fMonthTe} ${fNum}వ తేదీ)` : `${fNum}వ తేదీ`;
  const lDateExpr = lMonthTe ? `(${lMonthTe} ${lNum}వ తేదీ)` : `${lNum}వ తేదీ`;

  const isFirstPournami =
    f.data?.tithis?.[0]?.no === 15 ||
    (f.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("pournami") ||
    (f.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("purnima") ||
    (f.data?.tithis?.[0]?.tithi_name || "").includes("పూర్ణిమ");
  const startTithiLabel = isFirstPournami ? "శు. పూర్ణిమ" : "శు. పాడ్యమి";

  return `శ్రీ ${sNameTe} నామ సంవత్సర ${mMasaTe} ${startTithiLabel} ${fDateExpr} నుండి ${mMasaTe} బ. అమావాస్య ${lDateExpr} వరకు`;
}

export function getFestivalMonthLabel(
  f: { dayNum: number; dateIso?: string; isShukla?: boolean },
  days?: { dateNum: number; queryDate: string; data?: any }[]
): string {
  if (f.dateIso) {
    const parts = f.dateIso.split("-");
    const m = parseInt(parts[1], 10);
    if (m && GREGORIAN_MONTH_TELUGU[m]) {
      return GREGORIAN_MONTH_TELUGU[m];
    }
  }

  if (days && days.length > 0) {
    const matchingDay = days.find(
      (d) =>
        d.dateNum === f.dayNum &&
        (f.isShukla === undefined ||
          (f.isShukla
            ? (d.data?.tithis?.[0]?.no ?? 0) <= 15
            : (d.data?.tithis?.[0]?.no ?? 0) > 15))
    ) || days.find((d) => d.dateNum === f.dayNum);

    if (matchingDay?.queryDate) {
      const parts = matchingDay.queryDate.split("-");
      const m = parseInt(parts[1], 10);
      if (m && GREGORIAN_MONTH_TELUGU[m]) {
        return GREGORIAN_MONTH_TELUGU[m];
      }
    }
  }

  return "";
}

// Curated festival and auspicious event annotations for Chaitra Masa (and pilot reference)
export const CHAITRA_FESTIVALS: Record<number, string> = {
  7: "ఉగాది, వసంత నవరాత్ర ప్రారంభం",
  8: "చైత్ర-చంద్రదర్శనం",
  9: "మత్స్య జయంతి",
  10: "వినాయక చతుర్థి",
  11: "శ్రీపంచమి, శ్వేతవరాహకల్పః",
  12: "స్కంద షష్ఠి",
  13: "సూర్య సప్తమి",
  14: "మేష సంక్రమణం ప3.30",
  15: "మతత్రయ శ్రీరామనవమి",
  16: "ధర్మరాజ దశమి",
  17: "మతత్రయ ఏకాదశి",
  18: "వామన ద్వాదశి",
  19: "అనంగ త్రయోదశి, మహా ప్రదోషం",
  20: "చైత్ర పూర్ణిమ, వృషభాయనం ప12.49",
  21: "వైశాఖ స్నాన వ్రతారంభం",
  22: "అశ్వత్థ ప్రదక్షిణ వ్రతం",
  23: "అంగారక తదియ",
  24: "సంకష్టహర చతుర్థి (చం.ఉ. రా 9.35)",
  25: "శ్రీ వల్లభాచార్య జయంతి",
  26: "కృష్ణాంగారక షష్ఠి",
  27: "శీతలా సప్తమి",
  28: "శ్రీ వరాహ జయంతి",
  29: "శ్రీ శంకరాచార్య జయంతి",
  30: "సీతా నవమి (జానకీ నవమి)",
  1: "మేడే (కార్మిక దినోత్సవం), తిరుమల వసంతోత్సవం",
  2: "మతత్రయ ఏకాదశి, వరూధినీ ఏకాదశి",
  3: "గోవత్స ద్వాదశి",
  4: "మాసశివరాత్రిః, వరాహ జయంతి",
  5: "కర్తరి ప్రారంభం తె4.09, శని ప్రదోషం",
  6: "వాసనేయులకు 30%, సర్వ అమావాస్య",
};

// Sanskrit weekday names in classical Telugu script
const SANSKRIT_WEEKDAYS = [
  "భానువాసరే",
  "ఇందువాసరే",
  "భౌమవాసరే",
  "సౌమ్యవాసరే",
  "బృహస్పతివాసరే",
  "భృగువాసరే",
  "స్థిరవాసరే",
];

const TELUGU_WEEKDAYS = [
  "ఆదివారము",
  "సోమవారము",
  "మంగళవారము",
  "బుధవారము",
  "గురువారము",
  "శుక్రవారము",
  "శనివారము",
];

const ENGLISH_WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

const RAHU_TIMINGS = [
  "రా.కా.సా. 4.30ల 6.00కు",
  "రా.కా.ఉ. 7.30ల 9.00కు",
  "రా.కా.మ. 3.00ల 4.30కు",
  "రా.కా.మ. 12.00ల 1.30కు",
  "రా.కా.మ. 1.30ల 3.00కు",
  "రా.కా.ఉ. 10.30ల 12.00కు",
  "రా.కా.ఉ. 9.00ల 10.30కు",
];

// Helper to format Telugu compact time, e.g. "ప9.11", "రా3.36", "ఉ7.30", "మ2.54"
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

// Clean Tithi / Nakshatra name in Telugu
export function cleanTeluguTithi(tName?: string | null, tithiNo?: number): string {
  if (tithiNo && tithiNo >= 1 && tithiNo <= 30) {
    const TELUGU_TITHIS_30 = [
      "పాడ్యమి", "విదియ", "తదియ", "చవితి", "పంచమి",
      "షష్ఠి", "సప్తమి", "అష్టమి", "నవమి", "దశమి",
      "ఏకాదశి", "ద్వాదశి", "త్రయోదశి", "చతుర్దశి", "పూర్ణిమ",
      "పాడ్యమి", "విదియ", "తదియ", "చవితి", "పంచమి",
      "షష్ఠి", "సప్తమి", "అష్టమి", "నవమి", "దశమి",
      "ఏకాదశి", "ద్వాదశి", "త్రయోదశి", "చతుర్దశి", "అమావాస్య"
    ];
    return TELUGU_TITHIS_30[tithiNo - 1];
  }
  if (!tName) return "";
  const s = tName.trim();
  const map: Record<string, string> = {
    Padyami: "పాడ్యమి",
    Prathama: "పాడ్యమి",
    Pratipada: "పాడ్యమి",
    Vidiya: "విదియ",
    Dwitiya: "విదియ",
    Tadiya: "తదియ",
    Tritiya: "తదియ",
    Chavithi: "చవితి",
    Chaturthi: "చవితి",
    Panchami: "పంచమి",
    Shasthi: "షష్ఠి",
    Sashti: "షష్ఠి",
    Shasti: "షష్ఠి",
    Saptami: "సప్తమి",
    Ashtami: "అష్టమి",
    Navami: "నవమి",
    Dashami: "దశమి",
    Ekadashi: "ఏకాదశి",
    Dwadashi: "ద్వాదశి",
    Trayodashi: "త్రయోదశి",
    Chaturdashi: "చతుర్దశి",
    Pournami: "పూర్ణిమ",
    Purnima: "పూర్ణిమ",
    Amavasya: "అమావాస్య",
  };
  for (const [en, te] of Object.entries(map)) {
    if (s.toLowerCase().includes(en.toLowerCase())) return te;
  }
  return s.split(/\s+/)[0] || s;
}

export function cleanTeluguNakshatra(nName?: string | null, nakNo?: number): string {
  if (nakNo && nakNo >= 1 && nakNo <= 27) {
    const TELUGU_NAKSHATRAS_27 = [
      "అశ్విని", "భరణి", "కృత్తిక", "రోహిణి", "మృగశిర", "ఆరుద్ర",
      "పునర్వసు", "పుష్యమి", "ఆశ్లేష", "మఖ", "పుబ్బ", "ఉత్తర",
      "హస్త", "చిత్త", "స్వాతి", "విశాఖ", "అనూరాధ", "జ్యేష్ఠ",
      "మూల", "పూర్వాషాఢ", "ఉత్తరాషాఢ", "శ్రవణం", "ధనిష్ఠ", "శతభిషం",
      "పూర్వాభాద్ర", "ఉత్తరాభాద్ర", "రేవతి"
    ];
    return TELUGU_NAKSHATRAS_27[nakNo - 1];
  }
  if (!nName) return "";
  const s = nName.trim().toLowerCase();
  if (s.includes("ashad") || s.includes("aashad")) {
    if (s.includes("uttar")) return "ఉత్తరాషాఢ";
    return "పూర్వాషాఢ";
  }
  if (s.includes("bhadra")) {
    if (s.includes("uttar")) return "ఉత్తరాభాద్ర";
    return "పూర్వాభాద్ర";
  }
  if (s.includes("phalgun") || s.includes("phalguni")) {
    if (s.includes("uttar")) return "ఉత్తర";
    return "పుబ్బ";
  }
  if (s === "purva" || s.startsWith("purva")) {
    return "పూర్వాషాఢ";
  }
  if (s === "uttara" || s.startsWith("uttara")) {
    return "ఉత్తరాషాఢ";
  }
  const map: Record<string, string> = {
    ashwini: "అశ్విని",
    aswini: "అశ్విని",
    bharani: "భరణి",
    krittika: "కృత్తిక",
    krithika: "కృత్తిక",
    rohini: "రోహిణి",
    mrigashira: "మృగశిర",
    mrigasira: "మృగశిర",
    ardra: "ఆరుద్ర",
    arudra: "ఆరుద్ర",
    punarvasu: "పునర్వసు",
    pushyami: "పుష్యమి",
    pushya: "పుష్యమి",
    ashlesha: "ఆశ్లేష",
    aslesha: "ఆశ్లేష",
    magha: "మఖ",
    makha: "మఖ",
    pubba: "పుబ్బ",
    uttara: "ఉత్తర",
    hasta: "హస్త",
    chitra: "చిత్త",
    swati: "స్వాతి",
    vishakha: "విశాఖ",
    visakha: "విశాఖ",
    anuradha: "అనూరాధ",
    jyeshtha: "జ్యేష్ఠ",
    jyeshta: "జ్యేష్ఠ",
    moola: "మూల",
    mula: "మూల",
    purvashadha: "పూర్వాషాఢ",
    uttarashadha: "ఉత్తరాషాఢ",
    shravana: "శ్రవణం",
    sravana: "శ్రవణం",
    dhanishta: "ధనిష్ఠ",
    shatabhisha: "శతభిషం",
    satabhisha: "శతభిషం",
    purvabhadra: "పూర్వాభాద్ర",
    uttarabhadra: "ఉత్తరాభాద్ర",
    revati: "రేవతి",
  };
  for (const [en, te] of Object.entries(map)) {
    if (s.includes(en)) return te;
  }
  return nName.trim().split(/\s+/)[0] || nName;
}

// Format ALL Varjyam intervals for a Vedic day in chronological order,
// respecting Sunrise-crossing Continuation ("వ.తె4.40ల .....") and Shesha ("శే.వ.ఉ6.11కు").
export function formatVarjyamCompactList(day: WallCalendarDay): string[] {
  if (!day.data) return [];
  const sunrise = day.data.sunrise;
  const varjyamEvents = extractPanchangaEvents(day.data).filter((e) => e.type === "varjyam");

  if (varjyamEvents.length > 0) {
    return varjyamEvents
      .map((varj) => {
        if (varj.isShesha && varj.endTime) {
          const e = formatTradTime(varj.endTime, sunrise);
          return e ? `శే.వ.${e}కు` : "";
        }
        if (varj.isContinuation && varj.startTime) {
          const s = formatTradTime(varj.startTime, sunrise);
          return s ? `వ.${s}ల .....` : "";
        }
        if (varj.startTime && varj.endTime) {
          const s = formatTradTime(varj.startTime, sunrise);
          const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(varj.endTime, sunrise));
          return `వ.${s}ల ${cleanE}కు`;
        }
        return "";
      })
      .filter(Boolean);
  }

  if (Array.isArray(day.data.panchanga_events) || Array.isArray((day.data as any).events)) {
    // Backend already sliced events to this Vedic day [sunrise, next_sunrise);
    // do not leak yesterday's pre-sunrise auspicious[0] entry when a day has no Varjyam (e.g. Apr 30).
    return [];
  }

  const rawVarj = day.data?.auspicious?.[0]?.varjyam;
  if (typeof rawVarj === "string" && rawVarj !== "లేదు" && !rawVarj.toLowerCase().includes("none")) {
    const m = rawVarj.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
    if (m) {
      const s = formatTradTime(m[1], sunrise);
      const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], sunrise));
      return [`వ.${s}ల ${cleanE}కు`];
    }
  }
  return [];
}

// Backwards-compatible joined Varjyam summary
export function formatVarjyamCompact(day: WallCalendarDay): string {
  return formatVarjyamCompactList(day).join(" ");
}

// Format Durmuhurtam intervals as a list e.g. ["సా.దు4.50ల5.40కు"] or ["ప.దు12.47ల1.35కు", "ప.దు3.12ల4.01కు"]
export function formatDurmuhurtamCompactList(day: WallCalendarDay): string[] {
  const durs = day.data?.durmuhurthams || [];
  if (!durs.length) return [];
  return durs.map((raw) => {
    const m = raw.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
    if (!m) return "";
    const { prefix: p, time: cleanS } = splitTeluguPeriodPrefix(formatTradTime(m[1], day.data?.sunrise));
    const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], day.data?.sunrise));
    return `${p}.దు${cleanS}ల${cleanE}కు`;
  }).filter(Boolean);
}

// Format Durmuhurtam interval e.g. "సా.దు4.50ల5.40" or multiple joined
export function formatDurmuhurtamCompact(day: WallCalendarDay): string {
  return formatDurmuhurtamCompactList(day).join(" ");
}

export function TraditionalWallCalendar({
  days,
  periodLabel = "పుష్య మాసే",
  samvatsaraName = "శ్రీ ప్లవంగ నామ సంవత్సరే",
  ayanaName = "ఉత్తరాయణే",
  rituName = "శిశిర ఋతౌ",
  gregorianMonthYear1 = "2027 APR-ఏప్రిల్",
  gregorianMonthYear2 = "2027 MAY-మే",
  festivalList = [],
  onSelectDate,
  selectedDateIso,
  onPrevMonth,
  onNextMonth,
  canPrevMonth = true,
  canNextMonth = true,
  onExportWord,
  onExportExcel,
  onExportFullYearWord,
  onExportFullYearExcel,
  numeralMode: propNumeralMode,
  initialNumeralMode = "telugu",
  onNumeralModeChange,
  colorMode: propColorMode,
  initialColorMode = "warm",
  onColorModeChange,
  isFullYear = false,
  fullYearPages = [],
  currentFullYearPageIndex = 0,
  onSelectFullYearPage,
  monthBasis = "lunar",
  onMonthBasisChange,
  rangeFromMonthIdx = 1,
  onRangeFromMonthIdxChange,
  rangeToMonthIdx = 12,
  onRangeToMonthIdxChange,
  allLunarMonths = [],
  selectedMonthAnchor,
  onSelectMonthAnchor,
  viewAllStacked = false,
  onViewAllStackedChange,
  multiMonthPages = [],
  onExportRangeWord,
  onExportRangeExcel,
  hideToolbar = false,
  festivalsInDayCells: propFestivalsInDayCells,
  onFestivalsInDayCellsChange,
  headerTitleMode: propHeaderTitleMode,
  onHeaderTitleModeChange,
}: TraditionalWallCalendarProps) {
  const [localHeaderTitleMode, setLocalHeaderTitleMode] = useState<"telugu" | "gregorian" | "both">(propHeaderTitleMode || "telugu");
  const headerTitleMode = propHeaderTitleMode || localHeaderTitleMode;
  const handleHeaderTitleModeChange = (mode: "telugu" | "gregorian" | "both") => {
    setLocalHeaderTitleMode(mode);
    onHeaderTitleModeChange?.(mode);
  };
  const [internalFestivalsInDayCells, setInternalFestivalsInDayCells] = useState<boolean>(() => {
    if (propFestivalsInDayCells !== undefined) return propFestivalsInDayCells;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-fests-in-cells");
        if (saved === "true") return true;
        if (saved === "false") return false;
      } catch {}
    }
    return false; // Default: clean cells, festivals in 'ముఖ్య పండుగలు & విశేషములు' box
  });
  const festivalsInDayCells = propFestivalsInDayCells ?? internalFestivalsInDayCells;

  const handleFestivalsInDayCellsToggle = (val: boolean) => {
    setInternalFestivalsInDayCells(val);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-fests-in-cells", String(val));
      }
    } catch {}
    onFestivalsInDayCellsChange?.(val);
  };

  const [internalColorMode, setInternalColorMode] = useState<"bw" | "warm">(() => {
    if (propColorMode) return propColorMode;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-color-mode");
        if (saved === "bw" || saved === "warm") return saved;
      } catch {}
    }
    return initialColorMode;
  });
  const colorMode = propColorMode ?? internalColorMode;

  const handleColorToggle = (mode: "bw" | "warm") => {
    setInternalColorMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-color-mode", mode);
      }
    } catch {}
    onColorModeChange?.(mode);
  };

  const [internalNumeralMode, setInternalNumeralMode] = useState<"telugu" | "english">(() => {
    if (propNumeralMode) return propNumeralMode;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-numeral-mode");
        if (saved === "telugu" || saved === "english") return saved;
      } catch {}
    }
    return initialNumeralMode;
  });
  const numeralMode = propNumeralMode ?? internalNumeralMode;

  const handleNumeralToggle = (mode: "telugu" | "english") => {
    setInternalNumeralMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-numeral-mode", mode);
      }
    } catch {}
    onNumeralModeChange?.(mode);
  };

  const [showDownloadMenu, setShowDownloadMenu] = useState<boolean>(false);

  const handleExportWord = () => {
    if (multiMonthPages && multiMonthPages.length > 1) {
      if (onExportRangeWord) {
        onExportRangeWord(rangeFromMonthIdx ?? 0, rangeToMonthIdx ?? 13, numeralMode, colorMode);
        return;
      } else if (onExportFullYearWord) {
        onExportFullYearWord(numeralMode, colorMode);
        return;
      }
    }
    const monthData = convertDaysToMonthExportData(
      days,
      periodLabel || "చైత్ర మాసం",
      samvatsaraName,
      ayanaName,
      rituName,
      gregorianMonthYear1,
      gregorianMonthYear2,
      numeralMode
    );
    const tableHtml = buildTraditionalMonthCalendarTableHtml(monthData, {
      numeralMode,
      colorMode,
      isExcel: false,
      festivalsInDayCells,
    });
    const filename = `Panchangam_${(periodLabel || "Month").replace(/[^a-zA-Z0-9_\u0C00-\u0C7F]/g, "_")}.doc`;
    downloadTraditionalCalendarWord(filename, periodLabel || "Panchangam", [tableHtml]);
  };

  const handleExportExcel = () => {
    if (multiMonthPages && multiMonthPages.length > 1) {
      if (onExportRangeExcel) {
        onExportRangeExcel(rangeFromMonthIdx ?? 0, rangeToMonthIdx ?? 13, numeralMode, colorMode);
        return;
      } else if (onExportFullYearExcel) {
        onExportFullYearExcel(numeralMode, colorMode);
        return;
      }
    }
    const monthData = convertDaysToMonthExportData(
      days,
      periodLabel || "చైత్ర మాసం",
      samvatsaraName,
      ayanaName,
      rituName,
      gregorianMonthYear1,
      gregorianMonthYear2,
      numeralMode
    );
    const tableHtml = buildTraditionalMonthCalendarTableHtml(monthData, {
      numeralMode,
      colorMode,
      isExcel: true,
    });
    const detailRows: string[][] = [
      [
        "తేదీ (Date)",
        "వారం (Day)",
        "పక్షం (Paksha)",
        "తిథి (Tithi)",
        "నక్షత్రం (Nakshatra)",
        "వర్జ్యం (Varjyam)",
        "దుర్ముహూర్తం (Durmuhurtam)",
        "సూర్యోదయం (Sunrise)",
        "సూర్యాస్తమయం (Sunset)",
        "రాహుకాలం (Rahu)",
        "విశేషాలు (Festivals)",
      ],
    ];
    days.forEach((d) => {
      if (!d.data) return;
      const tStr = (d.data.tithis || [])
        .map((t) => `${cleanTeluguTithi(t?.tithi_name, t?.no)} ${formatTradTime(t?.end_time, d.data?.sunrise)}`.trim())
        .filter(Boolean)
        .join(", ");
      const nStr = (d.data.nakshatras || [])
        .map((n) => `${cleanTeluguNakshatra(n?.nakshatra_name, n?.no)} ${formatTradTime(n?.end_time, d.data?.sunrise)}`.trim())
        .filter(Boolean)
        .join(", ");
      const vStr = formatVarjyamCompactList(d).join(", ");
      const durStr = formatDurmuhurtamCompactList(d).join(", ");
      detailRows.push([
        d.queryDate,
        d.data.vara || "",
        d.data.paksha || "",
        tStr,
        nStr,
        vStr,
        durStr,
        d.data.sunrise || "",
        d.data.sunset || "",
        d.data.inauspicious_periods?.rahu_kalam || "",
        (d.data.festivals || []).join(", "),
      ]);
    });
    const filename = `Panchangam_${(periodLabel || "Month").replace(/[^a-zA-Z0-9_\u0C00-\u0C7F]/g, "_")}.xls`;
    downloadTraditionalCalendarExcel(filename, periodLabel || "Panchangam", [tableHtml], detailRows);
  };

  const getRahuTimingForDow = (dow: number): string => {
    const matchDay = days.find((d) => getDayDow(d) === dow && d.data?.inauspicious_periods?.rahu_kalam);
    if (matchDay?.data?.inauspicious_periods?.rahu_kalam) {
      const raw = matchDay.data.inauspicious_periods.rahu_kalam;
      const m = raw.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:to|-|–|నుండి)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
      if (m) {
        const { prefix: p, time: cleanS } = splitTeluguPeriodPrefix(formatTradTime(m[1], matchDay.data.sunrise));
        const { time: cleanE } = splitTeluguPeriodPrefix(formatTradTime(m[2], matchDay.data.sunrise));
        return `రా.కా.${p}. ${cleanS}ల ${cleanE}కు`;
      }
    }
    return RAHU_TIMINGS[dow] || "";
  };

  // Partition days into Shukla Paksham & Krishna Paksham
  // Rigorous verification: handles all casing, tithi boundary numbers, and Amavasya/Purnima markers
  const { shuklaDays, krishnaDays, sunTableRows } = useMemo(() => {
    const sDays: WallCalendarDay[] = [];
    const kDays: WallCalendarDay[] = [];

    days.forEach((d) => {
      const p = (d.data?.paksha || "").toLowerCase();
      const tName = (d.data?.tithis?.[0]?.tithi_name || "").toLowerCase();
      const tNo = d.data?.tithis?.[0]?.no ?? 1;

      // When Purnima/Pournami is hit, this day completes Shukla Paksha
      const isPournami = tName.includes("pournami") || tName.includes("purnima") || tName.includes("పూర్ణిమ") || tNo === 15;
      const isAmavasya = tName.includes("amavasya") || tName.includes("అమావాస్య") || tNo === 30;

      let isKrishna = false;
      if (isPournami) {
        isKrishna = false;
      } else if (isAmavasya) {
        isKrishna = true;
      } else if (
        p.includes("krishna") ||
        p.includes("kṛṣṇa") ||
        p.includes("కృష్ణ") ||
        p.includes("బహుళ") ||
        p.includes("bahula") ||
        tNo > 15
      ) {
        isKrishna = true;
      } else {
        isKrishna = false;
      }

      if (isKrishna) {
        kDays.push(d);
      } else {
        sDays.push(d);
      }
    });

    // Sun table: 1st date of month/period + all Sundays (maintaining chronological column sequence of the month)
    const targetDays: WallCalendarDay[] = [];
    const seenDates = new Set<string>();
    if (days.length > 0) {
      targetDays.push(days[0]);
      seenDates.add(days[0].queryDate);
      days.forEach((d) => {
        if (getDayDow(d) === 0 && !seenDates.has(d.queryDate)) {
          targetDays.push(d);
          seenDates.add(d.queryDate);
        }
      });
    }
    const stRows = targetDays.map((d) => ({
      dateNum: d.dateNum,
      sunrise: d.data?.sunrise || "06:05",
      sunset: d.data?.sunset || "18:25",
    }));

    return { shuklaDays: sDays, krishnaDays: kDays, sunTableRows: stRows };
  }, [days]);

  // Set of queryDate strings that must show the Paksha Tag:
  // 1. First day of the displayed date range (user-defined range or month start)
  // 2. First day of Shukla Paksham
  // 3. First day of Bahula/Krishna Paksham
  // 4. Any transitions in custom date ranges
  const showPakshaDateSet = useMemo(() => {
    const set = new Set<string>();
    if (!days || days.length === 0) return set;

    // 1. First day of user-defined range or month
    if (days[0]?.queryDate) {
      set.add(days[0].queryDate);
    }

    // 2. First day of Shukla Paksham
    if (shuklaDays.length > 0 && shuklaDays[0]?.queryDate) {
      set.add(shuklaDays[0].queryDate);
    }

    // 3. First day of Bahula / Krishna Paksham
    if (krishnaDays.length > 0 && krishnaDays[0]?.queryDate) {
      set.add(krishnaDays[0].queryDate);
    }

    // 4. Any transitions in custom date ranges
    for (let i = 1; i < days.length; i++) {
      const prevIsKrishna = (days[i - 1].data?.paksha || "").includes("Krishna") || (days[i - 1].data?.paksha || "").includes("కృష్ణ") || (days[i - 1].data?.paksha || "").includes("బహుళ");
      const currIsKrishna = (days[i].data?.paksha || "").includes("Krishna") || (days[i].data?.paksha || "").includes("కృష్ణ") || (days[i].data?.paksha || "").includes("బహుళ");
      if (prevIsKrishna !== currIsKrishna && days[i]?.queryDate) {
        set.add(days[i].queryDate);
      }
    }

    return set;
  }, [days, shuklaDays, krishnaDays]);

  // Comprehensive Month Festivals: combined from festivalList, day festivals, and auto-resolved
  const allMonthFests = useMemo(() => {
    const combined: { dayNum: number; dateIso?: string; label: string; isShukla?: boolean }[] = [];
    const seen = new Set<string>();

    festivalList.forEach((f) => {
      const cleanLabel = cleanTeluguFestivalLabel(f.label);
      const key = `${f.dayNum}_${cleanLabel}`;
      if (!seen.has(key)) {
        seen.add(key);
        const isShukla = shuklaDays.some((sd) => sd.dateNum === f.dayNum || sd.queryDate === f.dateIso);
        combined.push({ dayNum: f.dayNum, dateIso: f.dateIso, label: cleanLabel, isShukla });
      }
    });

    days.forEach((d) => {
      if (d.data?.festivals && Array.isArray(d.data.festivals)) {
        d.data.festivals.forEach((fName) => {
          const cleanLabel = cleanTeluguFestivalLabel(fName);
          const key = `${d.dateNum}_${cleanLabel}`;
          if (!seen.has(key)) {
            seen.add(key);
            const isShukla = shuklaDays.some((sd) => sd.dateNum === d.dateNum || sd.queryDate === d.queryDate);
            combined.push({ dayNum: d.dateNum, dateIso: d.queryDate, label: cleanLabel, isShukla });
          }
        });
      }
    });

    if (combined.length > 0) {
      return combined;
    }

    // Default fallback for Chaitram if empty
    return [
      { dayNum: 7, dateIso: "2027-04-07", label: "ఉగాది, వసంత నవరాత్ర ప్రారంభం", isShukla: true },
      { dayNum: 8, dateIso: "2027-04-08", label: "చైత్ర-చంద్రదర్శనం", isShukla: true },
      { dayNum: 11, dateIso: "2027-04-11", label: "శ్రీపంచమి, శ్వేతవరాహకల్పః", isShukla: true },
      { dayNum: 14, dateIso: "2027-04-14", label: "మేష సంక్రమణం ప3.30", isShukla: true },
      { dayNum: 15, dateIso: "2027-04-15", label: "మతత్రయ శ్రీరామనవమి", isShukla: true },
      { dayNum: 17, dateIso: "2027-04-17", label: "మతత్రయ ఏకాదశి", isShukla: true },
      { dayNum: 20, dateIso: "2027-04-20", label: "చైత్ర పూర్ణిమ, వృషభాయనం ప12.49", isShukla: true },
      { dayNum: 2, dateIso: "2027-05-02", label: "మతత్రయ ఏకాదశి", isShukla: false },
      { dayNum: 4, dateIso: "2027-05-04", label: "మాసశివరాత్రిః, వరాహ జయంతి", isShukla: false },
      { dayNum: 5, dateIso: "2027-05-05", label: "కర్తరి ప్రారంభం తె4.09", isShukla: false },
      { dayNum: 6, dateIso: "2027-05-06", label: "వాసనేయులకు 30%", isShukla: false },
    ];
  }, [festivalList, days, shuklaDays]);

  const shuklaFests = useMemo(() => {
    return allMonthFests.filter((f) => f.isShukla);
  }, [allMonthFests]);

  const krishnaFests = useMemo(() => {
    return allMonthFests.filter((f) => !f.isShukla);
  }, [allMonthFests]);

  // Map days to grid: 7 rows (0 = Sun, 1 = Mon ... 6 = Sat) x 3 Columns per paksham
  // Airtight Guarantee: 100% of days are placed in their correct weekday row.
  // If a paksham begins late in the week (e.g. Sat), week 4 days wrap into empty slots of Col 0.
  const { shuklaGrid, krishnaGrid } = useMemo(() => {
    const sGrid: (WallCalendarDay | null)[][] = Array.from({ length: 7 }, () => [null, null, null]);
    const kGrid: (WallCalendarDay | null)[][] = Array.from({ length: 7 }, () => [null, null, null]);

    if (shuklaDays.length > 0) {
      // When there is only 1 date (or tail dates ending on Pournami) in Shukla, it belongs in the last column (Col 2)
      const lastDay = shuklaDays[shuklaDays.length - 1];
      const isPournamiTail =
        shuklaDays.length <= 2 &&
        (lastDay.data?.tithis?.[0]?.no === 15 ||
          (lastDay.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("pournami") ||
          (lastDay.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("purnima") ||
          (lastDay.data?.tithis?.[0]?.tithi_name || "").includes("పూర్ణిమ"));

      if (isPournamiTail) {
        shuklaDays.forEach((d) => {
          const dow = getDayDow(d);
          sGrid[dow][2] = d;
        });
      } else {
        const startDow = getDayDow(shuklaDays[0]);
        let curRow = startDow;
        let curCol = 0;
        shuklaDays.forEach((d) => {
          const dow = getDayDow(d);
          if (curCol < 3) {
            sGrid[curRow][curCol] = d;
          } else {
            // Overflow: find the first null column in row `dow` (Col 0 was empty before startDow)
            const emptyCol = sGrid[dow].findIndex((c) => c === null);
            if (emptyCol !== -1) {
              sGrid[dow][emptyCol] = d;
            } else {
              sGrid[dow][0] = d;
            }
          }
          curRow++;
          if (curRow > 6) {
            curRow = 0;
            curCol++;
          }
        });
      }
    }

    if (krishnaDays.length > 0) {
      const startDow = getDayDow(krishnaDays[0]);
      let curRow = startDow;
      let curCol = 0;
      krishnaDays.forEach((d) => {
        const dow = getDayDow(d);
        if (curCol < 3) {
          kGrid[curRow][curCol] = d;
        } else {
          // Overflow: find the first null column in row `dow`
          const emptyCol = kGrid[dow].findIndex((c) => c === null);
          if (emptyCol !== -1) {
            kGrid[dow][emptyCol] = d;
          } else {
            kGrid[dow][0] = d;
          }
        }
        curRow++;
        if (curRow > 6) {
          curRow = 0;
          curCol++;
        }
      });
    }

    let sRendered = 0;
    let kRendered = 0;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 3; c++) {
        if (sGrid[r][c]) sRendered++;
        if (kGrid[r][c]) kRendered++;
      }
    }

    return {
      shuklaGrid: sGrid,
      krishnaGrid: kGrid,
      auditInfo: {
        totalDays: days.length,
        shuklaTotal: shuklaDays.length,
        shuklaRendered: sRendered,
        krishnaTotal: krishnaDays.length,
        krishnaRendered: kRendered,
        allVerified: (sRendered + kRendered) === days.length,
      },
    };
  }, [shuklaDays, krishnaDays, days.length]);

  // Pre-calculate festival box mapping for any available non-day slots across the calendar
  const festivalBoxMapping = useMemo(() => {
    const emptyK3 = [0, 1, 2, 3, 4, 5, 6].filter((r) => !krishnaGrid[r]?.[2]);
    const emptyK1 = [0, 1, 2, 3, 4, 5, 6].filter((r) => !krishnaGrid[r]?.[0]);
    const emptyS3 = [0, 1, 2, 3, 4, 5, 6].filter((r) => !shuklaGrid[r]?.[2]);

    const candidates: { colKey: "k3" | "k1" | "s3"; row: number }[] = [];
    emptyK3.forEach((r) => candidates.push({ colKey: "k3", row: r }));
    emptyK1.forEach((r) => candidates.push({ colKey: "k1", row: r }));
    emptyS3.forEach((r) => candidates.push({ colKey: "s3", row: r }));

    const numBoxesNeeded = Math.min(
      candidates.length,
      Math.max(1, Math.ceil(allMonthFests.length / 3.5))
    );
    const chosenBoxes = candidates.slice(0, numBoxesNeeded);

    const mapping = new Map<string, { fests: typeof allMonthFests; isFirst: boolean }>();
    if (chosenBoxes.length > 0 && allMonthFests.length > 0) {
      const perBox = Math.ceil(allMonthFests.length / chosenBoxes.length);
      chosenBoxes.forEach((box, idx) => {
        const chunk = allMonthFests.slice(idx * perBox, (idx + 1) * perBox);
        mapping.set(`${box.colKey}_${box.row}`, {
          fests: chunk,
          isFirst: idx === 0,
        });
      });
    }

    return mapping;
  }, [krishnaGrid, shuklaGrid, allMonthFests]);

  const teluguMasasOnPage = useMemo(() => {
    const set = new Set<string>();
    days.forEach((d) => {
      const m = d.data?.masa;
      if (m) {
        const teName = TELUGU_MASA_MAP[m] || m;
        set.add(teName);
      }
    });
    return Array.from(set);
  }, [days]);

  // Formatted Center Main Arch Title e.g. ❖ పుష్య మాసే ❖ (supports Telugu, Gregorian, or Both)
  const formattedArchTitle = useMemo(() => {
    // 1. Resolve Telugu Masa from daily astronomical snapshots or clean periodLabel
    let rawTeluguMasa = "";
    if (teluguMasasOnPage.length > 0) {
      rawTeluguMasa = teluguMasasOnPage.map((m) => `${m} మాసే`).join(" – ");
    } else if (periodLabel) {
      let base = periodLabel.trim().replace(/^\d+\.\s*/, "").replace(/\s*\(\d{4}\)/, "");
      if (base.endsWith(" మాసం")) {
        base = base.replace(/ మాసం$/, " మాసే");
      } else if (!base.endsWith(" మాసే") && !base.endsWith(" Masa") && !base.includes(" ")) {
        base = `${base} మాసే`;
      }
      rawTeluguMasa = base;
    }

    // 2. Resolve Gregorian month name
    let cleanGregorian = "";
    if (gregorianMonthYear1) {
      cleanGregorian = gregorianMonthYear1.replace(/^\d{4}\s*/, "").trim();
    } else if (periodLabel && (periodLabel.includes("2027") || periodLabel.includes("2028") || /^[A-Z]/.test(periodLabel))) {
      cleanGregorian = periodLabel.trim().replace(/^\d+\.\s*/, "");
    }

    if (headerTitleMode === "telugu") {
      const title = rawTeluguMasa || periodLabel || "";
      return title.startsWith("❖") ? title : `❖ ${title} ❖`;
    } else if (headerTitleMode === "gregorian") {
      const title = cleanGregorian || periodLabel || "";
      return title.startsWith("❖") ? title : `❖ ${title} ❖`;
    } else {
      // both
      const tPart = rawTeluguMasa ? rawTeluguMasa.replace(/^❖\s*/, "").replace(/\s*❖$/, "") : "";
      const gPart = cleanGregorian || "";
      if (tPart && gPart && !tPart.includes(gPart)) {
        return `❖ ${tPart} • ${gPart} ❖`;
      }
      const title = tPart || gPart || periodLabel || "";
      return title.startsWith("❖") ? title : `❖ ${title} ❖`;
    }
  }, [periodLabel, teluguMasasOnPage, gregorianMonthYear1, headerTitleMode]);

  const localizedSamvatsara = useMemo(() => getTeluguSamvatsara(samvatsaraName), [samvatsaraName]);
  const localizedAyana = useMemo(() => getTeluguAyanaName(ayanaName), [ayanaName]);
  const localizedRitu = useMemo(() => getTeluguRituName(rituName), [rituName]);

  // First day and last day span label in pristine Telugu
  const masaSpanText = useMemo(
    () => formatTeluguMasaSpanText(days, periodLabel, samvatsaraName, numeralMode),
    [days, periodLabel, samvatsaraName, numeralMode]
  );

  const isWarm = colorMode === "warm";
  const bgMain = isWarm ? "#fcfbf7" : "#ffffff";
  const borderColor = "#000000";

  return (
    <div
      className="traditional-wall-calendar-wrapper"
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        fontFamily: "'Gautami', 'Mandali', 'Noto Sans Telugu', 'Suranna', 'Tiro Telugu', serif",
        color: "#000000",
      }}
    >
      {/* Action / Settings Toolbar (Hidden on Print) */}
      {!hideToolbar && (
        <div
          className="no-print"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.65rem",
            marginBottom: "1rem",
            padding: "0.75rem 1rem",
            background: isWarm ? "#fdfbf7" : "#f8fafc",
            border: isWarm ? "1.5px solid #d4c5b9" : "1.5px solid #cbd5e1",
            borderRadius: "8px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
          }}
        >
          {/* ROW 1: CALENDAR VIEW SCOPE SELECTOR TABS + STACKED VIEW TOGGLE */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.75rem",
              borderBottom: isWarm ? "1px solid #e7ded5" : "1px solid #e2e8f0",
              paddingBottom: "0.55rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 800, color: isWarm ? "#7a1e0b" : "#0f172a", marginRight: "0.2rem" }}>
                📅 క్యాలెండర్ పరిధి (Scope):
              </span>

              {/* Tab 1: Single Month */}
              <button
                type="button"
                onClick={() => {
                  onMonthBasisChange?.("lunar");
                  onViewAllStackedChange?.(false);
                }}
                style={{
                  padding: "0.3rem 0.75rem",
                  borderRadius: "5px",
                  border: "1.5px solid",
                  borderColor: monthBasis === "lunar" ? (isWarm ? "#7a1e0b" : "#000") : "#cbd5e1",
                  background: monthBasis === "lunar" ? (isWarm ? "#7a1e0b" : "#0f172a") : "#ffffff",
                  color: monthBasis === "lunar" ? "#ffffff" : "#0f172a",
                  fontSize: "0.82rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                🌙 ఈ మాసము (Single Month)
              </button>

              {/* Tab 2: Chaitram to Phalgunam (Full Year 12 Months) */}
              <button
                type="button"
                onClick={() => {
                  onMonthBasisChange?.("year");
                  onRangeFromMonthIdxChange?.(1);
                  onRangeToMonthIdxChange?.(12);
                }}
                style={{
                  padding: "0.3rem 0.85rem",
                  borderRadius: "5px",
                  border: "1.5px solid",
                  borderColor: monthBasis === "year" ? (isWarm ? "#7a1e0b" : "#000") : "#cbd5e1",
                  background: monthBasis === "year" ? (isWarm ? "#7a1e0b" : "#0f172a") : "#ffffff",
                  color: monthBasis === "year" ? "#ffffff" : "#0f172a",
                  fontSize: "0.82rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  boxShadow: monthBasis === "year" ? "0 2px 4px rgba(122,30,11,0.2)" : "none",
                  transition: "all 0.15s ease",
                }}
              >
                🌟 చైత్రం నుండి ఫాల్గుణం వరకు (Full Year)
              </button>

              {/* Tab 3: Custom Month Range */}
              <button
                type="button"
                onClick={() => {
                  onMonthBasisChange?.("month_range");
                }}
                style={{
                  padding: "0.3rem 0.75rem",
                  borderRadius: "5px",
                  border: "1.5px solid",
                  borderColor: monthBasis === "month_range" ? (isWarm ? "#7a1e0b" : "#000") : "#cbd5e1",
                  background: monthBasis === "month_range" ? (isWarm ? "#7a1e0b" : "#0f172a") : "#ffffff",
                  color: monthBasis === "month_range" ? "#ffffff" : "#0f172a",
                  fontSize: "0.82rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                🗓️ నెలల పరిధి (From Month – To Month)
              </button>

              {/* Tab 4: Custom Date Range */}
              <button
                type="button"
                onClick={() => {
                  onMonthBasisChange?.("custom");
                }}
                style={{
                  padding: "0.3rem 0.75rem",
                  borderRadius: "5px",
                  border: "1.5px solid",
                  borderColor: monthBasis === "custom" ? (isWarm ? "#7a1e0b" : "#000") : "#cbd5e1",
                  background: monthBasis === "custom" ? (isWarm ? "#7a1e0b" : "#0f172a") : "#ffffff",
                  color: monthBasis === "custom" ? "#ffffff" : "#0f172a",
                  fontSize: "0.82rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                📆 తేదీల పరిధి (Date Range)
              </button>
            </div>

            {/* Right side of Row 1: View Toggle (Page View vs Stacked All Months) */}
            {(monthBasis === "year" || monthBasis === "month_range") && (
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#64748b" }}>చూసే విధానం:</span>
                <div style={{ display: "flex", border: "1.5px solid #7a1e0b", borderRadius: "5px", overflow: "hidden" }}>
                  <button
                    type="button"
                    onClick={() => onViewAllStackedChange?.(false)}
                    style={{
                      padding: "0.25rem 0.65rem",
                      fontSize: "0.78rem",
                      fontWeight: !viewAllStacked ? 800 : 500,
                      background: !viewAllStacked ? "#7a1e0b" : "#ffffff",
                      color: !viewAllStacked ? "#ffffff" : "#7a1e0b",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    📄 ఒక మాసం (Page)
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewAllStackedChange?.(true)}
                    style={{
                      padding: "0.25rem 0.65rem",
                      fontSize: "0.78rem",
                      fontWeight: viewAllStacked ? 800 : 500,
                      background: viewAllStacked ? "#7a1e0b" : "#ffffff",
                      color: viewAllStacked ? "#ffffff" : "#7a1e0b",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    📜 అన్ని మాసాలు (View All)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ROW 2: ACTIVE MONTH SWITCHER / RANGE PICKERS + NUMERAL TOGGLE + DOWNLOAD MENU */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.75rem",
            }}
          >
            {/* LEFT: MONTH NAVIGATION CONTROLS */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
              {monthBasis === "month_range" ? (
                /* Custom Month Range Pickers (From Month -> To Month) */
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.82rem", fontWeight: 800, color: isWarm ? "#7a1e0b" : "#000" }}>నుండి (From):</span>
                  <select
                    value={rangeFromMonthIdx ?? 1}
                    onChange={(e) => onRangeFromMonthIdxChange?.(Number(e.target.value))}
                    style={{
                      padding: "0.35rem 0.6rem",
                      borderRadius: "5px",
                      border: "1.5px solid #7a1e0b",
                      background: "#fff",
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      cursor: "pointer",
                      color: "#7a1e0b",
                    }}
                  >
                    {(allLunarMonths || []).map((m) => (
                      <option key={m.no} value={m.no}>
                        {m.no}. {m.nameTe}
                      </option>
                    ))}
                  </select>

                  <span style={{ fontSize: "0.82rem", fontWeight: 800, color: isWarm ? "#7a1e0b" : "#000" }}>వరకు (To):</span>
                  <select
                    value={rangeToMonthIdx ?? 12}
                    onChange={(e) => onRangeToMonthIdxChange?.(Number(e.target.value))}
                    style={{
                      padding: "0.35rem 0.6rem",
                      borderRadius: "5px",
                      border: "1.5px solid #7a1e0b",
                      background: "#fff",
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      cursor: "pointer",
                      color: "#7a1e0b",
                    }}
                  >
                    {(allLunarMonths || []).map((m) => (
                      <option key={m.no} value={m.no}>
                        {m.no}. {m.nameTe}
                      </option>
                    ))}
                  </select>

                  {fullYearPages && fullYearPages.length > 0 && !viewAllStacked && (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginLeft: "0.35rem" }}>
                      <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>ప్రదర్శన:</span>
                      <select
                        value={currentFullYearPageIndex}
                        onChange={(e) => onSelectFullYearPage?.(Number(e.target.value))}
                        style={{
                          padding: "0.35rem 0.6rem",
                          borderRadius: "5px",
                          border: "1px solid #cbd5e1",
                          background: "#fff",
                          fontWeight: 700,
                          fontSize: "0.85rem",
                          cursor: "pointer",
                        }}
                      >
                        {fullYearPages.map((pg, idx) => (
                          <option key={idx} value={idx}>
                            {idx + 1}. {pg.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (monthBasis === "year" || isFullYear || (fullYearPages && fullYearPages.length > 1)) ? (
                /* Year / Multi-Page Quick Switcher */
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={onPrevMonth}
                    disabled={!canPrevMonth || currentFullYearPageIndex <= 0}
                    style={{
                      padding: "0.35rem 0.65rem",
                      borderRadius: "5px",
                      border: "1px solid #000",
                      background: "#fff",
                      fontWeight: 700,
                      cursor: canPrevMonth && currentFullYearPageIndex > 0 ? "pointer" : "not-allowed",
                      opacity: canPrevMonth && currentFullYearPageIndex > 0 ? 1 : 0.4,
                    }}
                  >
                    ◀ మునుపటి
                  </button>

                  <select
                    value={currentFullYearPageIndex}
                    onChange={(e) => onSelectFullYearPage?.(Number(e.target.value))}
                    style={{
                      padding: "0.35rem 0.65rem",
                      borderRadius: "5px",
                      border: "1.5px solid #7a1e0b",
                      background: "#fff",
                      fontWeight: 800,
                      fontSize: "0.95rem",
                      cursor: "pointer",
                      color: "#7a1e0b",
                    }}
                  >
                    {(fullYearPages && fullYearPages.length > 0
                      ? fullYearPages
                      : (allLunarMonths || []).filter((m) => m.no >= 1 && m.no <= 12)
                    ).map((pg: any, idx: number) => (
                      <option key={idx} value={idx}>
                        {idx + 1}. {pg.label || pg.nameTe}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={onNextMonth}
                    disabled={!canNextMonth || (fullYearPages && currentFullYearPageIndex >= fullYearPages.length - 1)}
                    style={{
                      padding: "0.35rem 0.65rem",
                      borderRadius: "5px",
                      border: "1px solid #000",
                      background: "#fff",
                      fontWeight: 700,
                      cursor: canNextMonth ? "pointer" : "not-allowed",
                      opacity: canNextMonth ? 1 : 0.4,
                    }}
                  >
                    తదుపరి ▶
                  </button>

                  <span
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: 800,
                      color: "#7a1e0b",
                      background: "rgba(122,30,11,0.08)",
                      padding: "0.25rem 0.55rem",
                      borderRadius: "4px",
                    }}
                  >
                    ({currentFullYearPageIndex + 1} / {fullYearPages?.length || 12} {fullYearPages && fullYearPages.length > 0 ? "మాసాలు / పేజీలు" : "మాసాలు"})
                  </span>
                </div>
              ) : (
                /* Single Lunar Month Switcher with Quick Select */
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={onPrevMonth}
                    disabled={!canPrevMonth}
                    style={{
                      padding: "0.35rem 0.75rem",
                      borderRadius: "5px",
                      border: "1px solid #000",
                      background: "#fff",
                      fontWeight: 700,
                      cursor: canPrevMonth ? "pointer" : "not-allowed",
                      opacity: canPrevMonth ? 1 : 0.4,
                    }}
                  >
                    ◀ మునుపటి మాసం
                  </button>

                  {monthBasis === "lunar" && allLunarMonths && allLunarMonths.length > 0 ? (
                    <select
                      value={selectedMonthAnchor}
                      onChange={(e) => onSelectMonthAnchor?.(e.target.value)}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "1.5px solid #000",
                        background: "#fff",
                        fontWeight: 800,
                        fontSize: "0.95rem",
                        cursor: "pointer",
                      }}
                    >
                      {allLunarMonths.map((m) => (
                        <option key={m.anchor} value={m.anchor}>
                          {m.no}. {m.nameTe} ({m.range})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span style={{ fontWeight: 800, fontSize: "1.05rem", padding: "0.35rem 0.75rem", border: "1.5px solid #000", borderRadius: "5px", background: "#fff" }}>
                      {periodLabel}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={onNextMonth}
                    disabled={!canNextMonth}
                    style={{
                      padding: "0.35rem 0.75rem",
                      borderRadius: "5px",
                      border: "1px solid #000",
                      background: "#fff",
                      fontWeight: 700,
                      cursor: canNextMonth ? "pointer" : "not-allowed",
                      opacity: canNextMonth ? 1 : 0.4,
                    }}
                  >
                    తదుపరి మాసం ▶
                  </button>
                </div>
              )}
            </div>

            {/* RIGHT: FILTERS (NUMERAL ౯/9, COLOR B&W/WARM) + DOWNLOAD MENU */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
              {/* 🌙 / 📅 Header Title Mode Switcher */}
              <div style={{ display: "flex", border: "1.5px solid #000", borderRadius: "5px", overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => handleHeaderTitleModeChange("telugu")}
                  title="శీర్షిక: తెలుగు మాసం (ఉదా: ❖ చైత్ర మాసే ❖)"
                  style={{
                    padding: "0.3rem 0.55rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: headerTitleMode === "telugu" ? 900 : 600,
                    background: headerTitleMode === "telugu" ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: headerTitleMode === "telugu" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  🌙 తెలుగు
                </button>
                <button
                  type="button"
                  onClick={() => handleHeaderTitleModeChange("both")}
                  title="శీర్షిక: ఉభయ మాసములు (తెలుగు + ఇంగ్లీష్)"
                  style={{
                    padding: "0.3rem 0.55rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: headerTitleMode === "both" ? 900 : 600,
                    background: headerTitleMode === "both" ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: headerTitleMode === "both" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  🔄 ఉభయ
                </button>
                <button
                  type="button"
                  onClick={() => handleHeaderTitleModeChange("gregorian")}
                  title="శీర్షిక: ఇంగ్లీష్ గ్రిగోరియన్ మాసం (ఉదా: ❖ ఏప్రిల్ 2027 ❖)"
                  style={{
                    padding: "0.3rem 0.55rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: headerTitleMode === "gregorian" ? 900 : 600,
                    background: headerTitleMode === "gregorian" ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: headerTitleMode === "gregorian" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  📅 Eng
                </button>
              </div>

              {/* 🔢 Numeral System Toggle (తేది ౯ VS 9) */}
              <div style={{ display: "flex", border: "1.5px solid #000", borderRadius: "5px", overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => handleNumeralToggle("telugu")}
                  title="తెలుగు అంకెలు (౧ ౨ ౩ ౪ ౫ ౬ ౭ ౮ ౯)"
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.80rem",
                    fontWeight: numeralMode === "telugu" ? 900 : 600,
                    background: numeralMode === "telugu" ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: numeralMode === "telugu" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.25rem",
                  }}
                >
                  తేది: ౯ (తెలుగు)
                </button>
                <button
                  type="button"
                  onClick={() => handleNumeralToggle("english")}
                  title="English Numerals (1 2 3 4 5 6 7 8 9)"
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.80rem",
                    fontWeight: numeralMode === "english" ? 900 : 600,
                    background: numeralMode === "english" ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: numeralMode === "english" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.25rem",
                  }}
                >
                  9 (English)
                </button>
              </div>

              {/* Color Mode Switcher */}
              <div style={{ display: "flex", border: "1.5px solid #000", borderRadius: "5px", overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => handleColorToggle("bw")}
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: colorMode === "bw" ? 800 : 500,
                    background: colorMode === "bw" ? "#000" : "#fff",
                    color: colorMode === "bw" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  న్యూస్‌ప్రింట్ B&W
                </button>
                <button
                  type="button"
                  onClick={() => handleColorToggle("warm")}
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: colorMode === "warm" ? 800 : 500,
                    background: colorMode === "warm" ? "#7a1e0b" : "#fff",
                    color: colorMode === "warm" ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  సాంప్రదాయ వార్మ్
                </button>
              </div>

              {/* Festival Location Switcher: In Box vs In Day Cells */}
              <div
                style={{
                  display: "flex",
                  border: "1.5px solid #7a1e0b",
                  borderRadius: "5px",
                  overflow: "hidden",
                }}
                title="పండుగల ప్రదర్శన స్థలం ఎంచుకోండి"
              >
                <button
                  type="button"
                  onClick={() => handleFestivalsInDayCellsToggle(false)}
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: !festivalsInDayCells ? 800 : 500,
                    background: !festivalsInDayCells ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: !festivalsInDayCells ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  🚩 పండుగల బాక్స్ (In Box)
                </button>
                <button
                  type="button"
                  onClick={() => handleFestivalsInDayCellsToggle(true)}
                  style={{
                    padding: "0.3rem 0.65rem",
                    minHeight: "34px",
                    fontSize: "0.78rem",
                    fontWeight: festivalsInDayCells ? 800 : 500,
                    background: festivalsInDayCells ? (isWarm ? "#7a1e0b" : "#000") : "#fff",
                    color: festivalsInDayCells ? "#fff" : "#000",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  గడులలో (In Day Cells)
                </button>
              </div>

              {/* Document Download Menu Dropdown */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                  style={{
                    padding: "0.35rem 0.85rem",
                    borderRadius: "5px",
                    border: "1px solid #1e3a8a",
                    background: "#1e3a8a",
                    color: "#ffffff",
                    fontWeight: 800,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.45rem",
                    fontSize: "0.82rem",
                    boxShadow: "0 2px 5px rgba(0,0,0,0.15)",
                  }}
                >
                  📥 డాక్యుమెంట్ డౌన్‌లోడ్ (Download) ▾
                </button>

                {showDownloadMenu && (
                  <div
                    style={{
                      position: "absolute",
                      top: "120%",
                      right: 0,
                      zIndex: 100,
                      background: "#ffffff",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.22)",
                      minWidth: 280,
                      maxWidth: "calc(100vw - 32px)",
                      padding: "0.4rem 0",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {/* SECTION 0: ALL CURRENTLY LOADED PAGES */}
                    {multiMonthPages && multiMonthPages.length > 1 && (
                      <div style={{ background: "#fef2f2", borderBottom: "1.5px solid #fee2e2", paddingBottom: "0.35rem", marginBottom: "0.35rem" }}>
                        <div style={{ padding: "0.45rem 0.95rem 0.2rem", fontSize: "0.72rem", fontWeight: 800, color: "#a6321c", textTransform: "uppercase" }}>
                          📑 అన్ని {multiMonthPages.length} పేజీలు (ALL {multiMonthPages.length} PAGES)
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false);
                            if (onExportRangeWord) {
                              onExportRangeWord(rangeFromMonthIdx ?? 0, rangeToMonthIdx ?? 13, numeralMode, colorMode);
                            } else if (onExportFullYearWord) {
                              onExportFullYearWord(numeralMode, colorMode);
                            }
                          }}
                          style={{
                            padding: "0.5rem 0.95rem",
                            textAlign: "left",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 800,
                            fontSize: "0.88rem",
                            color: "#a6321c",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.55rem",
                          }}
                        >
                          📑 అన్ని {multiMonthPages.length} పేజీలు Word (.doc)
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false);
                            if (onExportRangeExcel) {
                              onExportRangeExcel(rangeFromMonthIdx ?? 0, rangeToMonthIdx ?? 13, numeralMode, colorMode);
                            } else if (onExportFullYearExcel) {
                              onExportFullYearExcel(numeralMode, colorMode);
                            }
                          }}
                          style={{
                            padding: "0.5rem 0.95rem",
                            textAlign: "left",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 800,
                            fontSize: "0.88rem",
                            color: "#15803d",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.55rem",
                          }}
                        >
                          📊 అన్ని {multiMonthPages.length} పేజీలు Excel (.xls)
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false);
                            window.print();
                          }}
                          style={{
                            padding: "0.5rem 0.95rem",
                            textAlign: "left",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 800,
                            fontSize: "0.88rem",
                            color: "#7a1e0b",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.55rem",
                          }}
                        >
                          🖨️ అన్ని {multiMonthPages.length} పేజీలు PDF (.pdf)
                        </button>
                      </div>
                    )}

                    {/* SECTION 1: ACTIVE MONTH */}
                    <div style={{ padding: "0.35rem 0.95rem", fontSize: "0.72rem", fontWeight: 800, color: "#64748b", textTransform: "uppercase", borderBottom: "1px solid #f1f5f9" }}>
                      ఈ మాసము డాక్యుమెంట్ ({periodLabel})
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadMenu(false);
                        if (onExportWord) {
                          onExportWord(numeralMode, colorMode);
                        } else {
                          handleExportWord();
                        }
                      }}
                      style={{
                        padding: "0.5rem 0.95rem",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 700,
                        fontSize: "0.85rem",
                        color: "#0f172a",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                      }}
                    >
                      📝 Word డాక్యుమెంట్ (.doc) - ఈ మాసము
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadMenu(false);
                        if (onExportExcel) {
                          onExportExcel(numeralMode, colorMode);
                        } else {
                          handleExportExcel();
                        }
                      }}
                      style={{
                        padding: "0.5rem 0.95rem",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 700,
                        fontSize: "0.85rem",
                        color: "#0f172a",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      📊 Excel స్ప్రెడ్‌షీట్ (.xls) - ఈ మాసము
                    </button>

                    {/* SECTION 2: CHAITRAM TO PHALGUNAM (FULL YEAR) */}
                    <div style={{ padding: "0.45rem 0.95rem 0.25rem", fontSize: "0.72rem", fontWeight: 800, color: "#7a1e0b", textTransform: "uppercase", background: "#fdf8ed", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9" }}>
                      🔆 చైత్రం నుండి ఫాల్గుణం వరకు (FULL YEAR - 12 మాసాలు)
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadMenu(false);
                        if (onExportRangeWord) {
                          onExportRangeWord(1, 12, numeralMode, colorMode);
                        } else if (onExportFullYearWord) {
                          onExportFullYearWord(numeralMode, colorMode);
                        } else {
                          handleExportWord();
                        }
                      }}
                      style={{
                        padding: "0.5rem 0.95rem",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 800,
                        fontSize: "0.85rem",
                        color: "#7a1e0b",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                      }}
                    >
                      📅 సంవత్సరం Word (.doc) - 12 మాసాలు (చైత్రం – ఫాల్గుణం)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadMenu(false);
                        if (onExportRangeExcel) {
                          onExportRangeExcel(1, 12, numeralMode, colorMode);
                        } else if (onExportFullYearExcel) {
                          onExportFullYearExcel(numeralMode, colorMode);
                        } else {
                          handleExportExcel();
                        }
                      }}
                      style={{
                        padding: "0.5rem 0.95rem",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 800,
                        fontSize: "0.85rem",
                        color: "#1e3a8a",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      📊 సంవత్సరం Excel (.xls) - 12 మాసాలు (354+ దినములు)
                    </button>

                    {/* SECTION 3: USER SELECTED MONTH RANGE */}
                    {monthBasis === "month_range" && (
                      <>
                        <div style={{ padding: "0.45rem 0.95rem 0.25rem", fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", textTransform: "uppercase", background: "#f0fdf4", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9" }}>
                          🗓️ ఎంపిక చేసిన పరిధి (మాసం {rangeFromMonthIdx} నుండి {rangeToMonthIdx} వరకు)
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false);
                            if (onExportRangeWord) {
                              onExportRangeWord(rangeFromMonthIdx ?? 1, rangeToMonthIdx ?? 12, numeralMode, colorMode);
                            }
                          }}
                          style={{
                            padding: "0.5rem 0.95rem",
                            textAlign: "left",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 800,
                            fontSize: "0.85rem",
                            color: "#15803d",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.55rem",
                          }}
                        >
                          📑 నెలల పరిధి Word (.doc) - ఎంపిక చేసిన మాసాలు
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false);
                            if (onExportRangeExcel) {
                              onExportRangeExcel(rangeFromMonthIdx ?? 1, rangeToMonthIdx ?? 12, numeralMode, colorMode);
                            }
                          }}
                          style={{
                            padding: "0.5rem 0.95rem",
                            textAlign: "left",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 800,
                            fontSize: "0.85rem",
                            color: "#15803d",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.55rem",
                            borderBottom: "1px solid #f1f5f9",
                          }}
                        >
                          📊 నెలల పరిధి Excel (.xls) - ఎంపిక చేసిన మాసాలు
                        </button>
                      </>
                    )}

                    {/* SECTION 4: PRINT / SAVE PDF */}
                    <div style={{ borderTop: "1px solid #f1f5f9", marginTop: "0.25rem" }} />
                    <button
                      type="button"
                      onClick={() => {
                        setShowDownloadMenu(false);
                        window.print();
                      }}
                      style={{
                        padding: "0.55rem 0.95rem",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontWeight: 700,
                        fontSize: "0.85rem",
                        color: "#0f172a",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                      }}
                    >
                      🖨️ PDF ప్రింట్ / సేవ్ (.pdf)
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Print Button */}
              <button
                type="button"
                onClick={() => window.print()}
                title="ప్రింట్ లేదా PDF గా సేవ్ చేసుకోండి"
                style={{
                  padding: "0.35rem 0.85rem",
                  borderRadius: "5px",
                  border: "1px solid #7a1e0b",
                  background: "#7a1e0b",
                  color: "#ffffff",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  fontSize: "0.82rem",
                  boxShadow: "0 2px 4px rgba(122,30,11,0.25)",
                }}
              >
                🖨️ ప్రింట్ / PDF (.pdf)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ THE CALENDAR SHEET (Authentic Wall Calendar Canvas) ══════════ */}
      <div
        className="wall-calendar-sheet-container"
        style={{
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
          background: bgMain,
          border: `3px solid ${borderColor}`,
          padding: "6px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.18)",
          boxSizing: "border-box",
        }}
      >
        <div
          className="wall-calendar-sheet-inner"
          style={{
            minWidth: 840,
            border: `1.5px solid ${borderColor}`,
            padding: "8px",
            boxSizing: "border-box",
          }}
        >
          {/* 1. TOP HEADER BANNER: [శుక్ల పక్షే]  పుష్య మాసే  [కృష్ణ పక్షే] */}
          <div
            style={{
              borderBottom: `2.5px solid ${borderColor}`,
              paddingBottom: "6px",
              marginBottom: "6px",
              textAlign: "center",
            }}
          >
            {/* Top Sacred Invocation */}
            <div
              style={{
                fontSize: "0.95rem",
                fontWeight: 900,
                letterSpacing: "0.08em",
                color: "#7a1e0b",
                marginBottom: "4px",
                textAlign: "center",
              }}
            >
              శ్రీరస్తు • శుభమస్తు • అవిఘ్నమస్తు
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 0.5rem",
              }}
            >
              {/* Left Flourish Badge */}
              <div
                style={{
                  border: `2px solid ${borderColor}`,
                  borderRadius: "24px",
                  padding: "0.2rem 1.4rem",
                  fontWeight: 900,
                  fontSize: "1.1rem",
                  letterSpacing: "0.05em",
                  position: "relative",
                  background: isWarm ? "#fef3c7" : "#ffffff",
                }}
              >
                ✦ శుక్ల పక్షే ✦
              </div>

              {/* Center Main Arch Title */}
              <div style={{ flex: 1, textAlign: "center" }}>
                <h1
                  style={{
                    margin: 0,
                    fontSize: "2.55rem",
                    fontWeight: 900,
                    letterSpacing: "0.06em",
                    lineHeight: 1.1,
                    textShadow: "1px 1px 0px #fff",
                  }}
                >
                  {formattedArchTitle}
                </h1>
                {/* Responsive Subtitle: Shows Gregorian span when Telugu is primary, or Telugu Masa when Gregorian is primary */}
                {headerTitleMode === "telugu" && gregorianMonthYear1 && (
                  <div
                    style={{
                      fontSize: "1.12rem",
                      fontWeight: 800,
                      color: isWarm ? "#7a1e0b" : "#000",
                      marginTop: "0.25rem",
                      letterSpacing: "0.04em",
                    }}
                  >
                    ({gregorianMonthYear1} {gregorianMonthYear2 && gregorianMonthYear2 !== gregorianMonthYear1 ? `– ${gregorianMonthYear2}` : ""})
                  </div>
                )}
                {headerTitleMode === "gregorian" && teluguMasasOnPage.length > 0 && (
                  <div
                    style={{
                      fontSize: "1.15rem",
                      fontWeight: 800,
                      color: isWarm ? "#7a1e0b" : "#000",
                      marginTop: "0.25rem",
                      letterSpacing: "0.04em",
                    }}
                  >
                    ({teluguMasasOnPage.map((m) => `${m} మాసం`).join(" – ")})
                  </div>
                )}
              </div>

              {/* Right Flourish Badge */}
              <div
                style={{
                  border: `2px solid ${borderColor}`,
                  borderRadius: "24px",
                  padding: "0.2rem 1.4rem",
                  fontWeight: 900,
                  fontSize: "1.1rem",
                  letterSpacing: "0.05em",
                  position: "relative",
                  background: isWarm ? "#fef3c7" : "#ffffff",
                }}
              >
                ✦ కృష్ణ పక్షే ✦
              </div>
            </div>

            {/* Subtitle Ribbon: స్వస్తిశ్రీ చాంద్రమానేన శ్రీ... */}
            <div
              style={{
                marginTop: "0.35rem",
                padding: "0.25rem 0.5rem",
                borderTop: `1px solid ${borderColor}`,
                borderBottom: `1px solid ${borderColor}`,
                fontSize: "0.85rem",
                fontWeight: 700,
                textAlign: "center",
                letterSpacing: "0.02em",
                background: isWarm ? "rgba(122,30,11,0.04)" : "rgba(0,0,0,0.02)",
              }}
            >
              స్వస్తిశ్రీ చాంద్రమానేన శ్రీ {localizedSamvatsara} నామ సంవత్సరే {localizedAyana} {localizedRitu}
            </div>
          </div>

          {/* ══════════ THE 7-COLUMN TRADITIONAL GRID WITH INTEGRATED 7 SUB-HEADER BOXES ══════════ */}
          {/* Col 0: Shukla Week 1 (~14%) */}
          {/* Col 1: Shukla Week 2 (~14%) */}
          {/* Col 2: Shukla Week 3 Day (18, 19, 20...) OR Engagements & Sri Venkateswara (~14%) */}
          {/* Col 3: Central Weekdays Column (~16%) */}
          {/* Col 4: Krishna Week 1 (~14%) */}
          {/* Col 5: Krishna Week 2 (~14%) */}
          {/* Col 6: Krishna Week 3 Day (until Amavasya) OR Festivals & Sri Mahalakshmi (~14%) */}
          {(() => {
            const renderNonDayBox = (
              colKey: "s1" | "s3" | "k1" | "k3",
              rowIdx: number,
              extraStyle?: React.CSSProperties
            ) => {
              // 1. Check if this cell is allocated for Festivals
              const festData = festivalBoxMapping.get(`${colKey}_${rowIdx}`);
              if (festData && festData.fests.length > 0) {
                return (
                  <div
                    style={{
                      height: "100%",
                      padding: "0.25rem 0.35rem",
                      display: "flex",
                      flexDirection: "column",
                      fontSize: "0.68rem",
                      lineHeight: 1.25,
                      background: "#ffffff",
                      ...extraStyle,
                    }}
                  >
                    {festData.isFirst && (
                      <div
                        style={{
                          fontSize: "0.80rem",
                          fontWeight: 900,
                          textAlign: "center",
                          borderBottom: `1.5px solid ${borderColor}`,
                          paddingBottom: "2px",
                          marginBottom: "3px",
                          color: "#7a1e0b",
                        }}
                      >
                        🚩 ముఖ్య పండుగలు & విశేషములు
                      </div>
                    )}
                    <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                      {(() => {
                        let prevMonth = "";
                        return festData.fests.map((f, fi) => {
                          const monthLabel = getFestivalMonthLabel(f, days);
                          const showMonthHeader = fi === 0 || (monthLabel && monthLabel !== prevMonth);
                          prevMonth = monthLabel;

                          return (
                            <React.Fragment key={fi}>
                              {showMonthHeader && monthLabel && (
                                <div
                                  style={{
                                    fontSize: "0.68rem",
                                    fontWeight: 900,
                                    color: "#7a1e0b",
                                    background: isWarm ? "rgba(122,30,11,0.08)" : "rgba(122,30,11,0.06)",
                                    padding: "2px 4px",
                                    borderRadius: "3px",
                                    marginTop: fi === 0 ? "1px" : "4px",
                                    marginBottom: "2px",
                                    textAlign: "center",
                                    borderTop: `1px solid ${borderColor}`,
                                    borderBottom: `1px solid ${borderColor}`,
                                    letterSpacing: "0.02em",
                                  }}
                                >
                                  ✦ {monthLabel} ✦
                                </div>
                              )}
                              <div style={{ display: "flex", alignItems: "flex-start", gap: "3px" }}>
                                <strong style={{ minWidth: 20, color: "#7a1e0b" }}>
                                  {numeralMode === "telugu" ? toNativeDigits(f.dayNum) : f.dayNum}.
                                </strong>
                                <span style={{ fontWeight: 700, color: "#111", wordBreak: "break-word" }}>{f.label}</span>
                              </div>
                            </React.Fragment>
                          );
                        });
                      })()}
                    </div>
                  </div>
                );
              }

              // 2. Clean, blank white calendar cell for all remaining non-day positions!
              return (
                <div
                  style={{
                    height: "100%",
                    minHeight: 96,
                    background: "#ffffff",
                    ...extraStyle,
                  }}
                />
              );
            };

            return (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "14% 14% 14% 16% 14% 14% 14%",
                  border: `2px solid ${borderColor}`,
                  boxSizing: "border-box",
                }}
              >
                {/* ═════════ ROW 0: SUB-HEADER 7 BOXES (EXACT SAME 7 COLUMNS AS DATES AND DAYS) ═════════ */}
                {/* Col 0: Masa Span */}
                <div
                  style={{
                    borderRight: `1px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.3rem 0.35rem",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    textAlign: "center",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    lineHeight: 1.25,
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  {masaSpanText}
                </div>

                {/* Col 1: Gregorian Year 1 */}
                <div
                  style={{
                    borderRight: `1px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.25rem 0.35rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ fontSize: "1.55rem", fontWeight: 900, letterSpacing: "0.02em", lineHeight: 1 }}>
                    {gregorianMonthYear1.split(" ")[0]}
                  </div>
                </div>

                {/* Col 2: Gregorian Month 1 */}
                <div
                  style={{
                    borderRight: `2px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.25rem 0.35rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ fontSize: "1.15rem", fontWeight: 900, lineHeight: 1.15 }}>
                    {gregorianMonthYear1.split(" ").slice(1).join(" ")}
                  </div>
                </div>

                {/* Col 3: Center Deity (Lord Ganesha Arch) directly above SUN/MON/TUE */}
                <div
                  style={{
                    borderRight: `2px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "2px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    background: isWarm ? "#fef3c7" : "#f7f7f7",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div
                    style={{
                      border: "1.5px solid #000",
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontWeight: 900,
                      fontSize: "1.1rem",
                      lineHeight: 1,
                      background: "#ffffff",
                    }}
                  >
                    ॐ
                  </div>
                  <div style={{ fontSize: "0.72rem", fontWeight: 900, textAlign: "center", marginTop: "4px", color: "#111" }}>
                    శ్రీ విఘ్నేశ్వరాయ నమః
                  </div>
                </div>

                {/* Col 4: Gregorian Year 2 */}
                <div
                  style={{
                    borderRight: `1px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.25rem 0.35rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ fontSize: "1.55rem", fontWeight: 900, letterSpacing: "0.02em", lineHeight: 1 }}>
                    {gregorianMonthYear2.split(" ")[0]}
                  </div>
                </div>

                {/* Col 5: Gregorian Month 2 */}
                <div
                  style={{
                    borderRight: `1px solid ${borderColor}`,
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.25rem 0.35rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ fontSize: "1.15rem", fontWeight: 900, lineHeight: 1.15 }}>
                    {gregorianMonthYear2.split(" ").slice(1).join(" ")}
                  </div>
                </div>

                {/* Col 6: Sun Timings Table */}
                <div
                  style={{
                    borderBottom: `2px solid ${borderColor}`,
                    padding: "0.2rem 0.25rem",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    fontSize: "0.68rem",
                    background: "#ffffff",
                    minHeight: 88,
                    boxSizing: "border-box",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1.2fr 1.2fr",
                      fontWeight: 900,
                      textAlign: "center",
                      borderBottom: `1px solid ${borderColor}`,
                      paddingBottom: "1px",
                      marginBottom: "1px",
                    }}
                  >
                    <span>తేది</span>
                    <span>సూ.ఉ.</span>
                    <span>సూ.అ.</span>
                  </div>
                  {sunTableRows.map((r, i) => (
                    <div
                      key={i}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1.2fr 1.2fr",
                        textAlign: "center",
                        fontWeight: 700,
                        lineHeight: 1.2,
                      }}
                    >
                      <span style={{ fontWeight: 900 }}>{numeralMode === "telugu" ? toNativeDigits(r.dateNum) : r.dateNum}</span>
                      <span>{r.sunrise}</span>
                      <span>{r.sunset}</span>
                    </div>
                  ))}
                </div>
                {[0, 1, 2, 3, 4, 5, 6].map((rowIdx) => {
                  const sDay1 = shuklaGrid[rowIdx]?.[0];
                  const sDay2 = shuklaGrid[rowIdx]?.[1];
                  const sDay3 = shuklaGrid[rowIdx]?.[2];
                  const kDay1 = krishnaGrid[rowIdx]?.[0];
                  const kDay2 = krishnaGrid[rowIdx]?.[1];
                  const kDay3 = krishnaGrid[rowIdx]?.[2];

                  return (
                    <React.Fragment key={rowIdx}>
                      {/* Col 0: Shukla Week 1 */}
                      <div style={{ borderRight: `1px solid ${borderColor}`, borderBottom: `1px solid ${borderColor}`, minHeight: 102, background: "#ffffff" }}>
                        {sDay1 ? (
                          renderDayCell(sDay1, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(sDay1.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("s1", rowIdx)
                        )}
                      </div>

                      {/* Col 1: Shukla Week 2 */}
                      <div style={{ borderRight: `1px solid ${borderColor}`, borderBottom: `1px solid ${borderColor}`, minHeight: 102 }}>
                        {sDay2 ? (
                          renderDayCell(sDay2, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(sDay2.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("s1", rowIdx)
                        )}
                      </div>

                      {/* Col 2: Shukla Week 3 Day (18, 19, 20...) OR Non-day cell */}
                      <div
                        style={{
                          borderRight: `2px solid ${borderColor}`,
                          borderBottom: `1px solid ${borderColor}`,
                          minHeight: 102,
                          background: "#ffffff",
                        }}
                      >
                        {sDay3 ? (
                          renderDayCell(sDay3, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(sDay3.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("s3", rowIdx)
                        )}
                      </div>

                      {/* Col 3: ═════ CENTRAL WEEKDAYS COLUMN (వారముల వరుస) ═════ */}
                      <div
                        style={{
                          borderRight: `2px solid ${borderColor}`,
                          borderBottom: `1px solid ${borderColor}`,
                          minHeight: 102,
                          background: isWarm ? "#fef3c7" : "#f7f7f7",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "0.35rem 0.2rem",
                          textAlign: "center",
                          boxSizing: "border-box",
                        }}
                      >
                        {/* Sanskrit Weekday Name */}
                        <div style={{ fontSize: "0.92rem", fontWeight: 900, letterSpacing: "0.02em", lineHeight: 1.15 }}>
                          {SANSKRIT_WEEKDAYS[rowIdx]}
                        </div>
                        {/* Telugu Weekday Name */}
                        <div style={{ fontSize: "0.85rem", fontWeight: 800, marginTop: "2px", lineHeight: 1.15 }}>
                          {TELUGU_WEEKDAYS[rowIdx]}
                        </div>
                        {/* English 3-Letter Bold Weekday */}
                        <div style={{ fontSize: "1.25rem", fontWeight: 900, letterSpacing: "0.05em", marginTop: "2px", lineHeight: 1 }}>
                          {ENGLISH_WEEKDAYS[rowIdx]}
                        </div>
                        {/* Rahu Kalam Timing */}
                        <div style={{ fontSize: "0.68rem", fontWeight: 700, marginTop: "4px", lineHeight: 1.15 }}>
                          {getRahuTimingForDow(rowIdx)}
                        </div>
                      </div>

                      {/* Col 4: Krishna Week 1 */}
                      <div style={{ borderRight: `1px solid ${borderColor}`, borderBottom: `1px solid ${borderColor}`, minHeight: 102, background: "#ffffff" }}>
                        {kDay1 ? (
                          renderDayCell(kDay1, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(kDay1.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("k1", rowIdx)
                        )}
                      </div>

                      {/* Col 5: Krishna Week 2 */}
                      <div style={{ borderRight: `1px solid ${borderColor}`, borderBottom: `1px solid ${borderColor}`, minHeight: 102 }}>
                        {kDay2 ? (
                          renderDayCell(kDay2, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(kDay2.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("k1", rowIdx)
                        )}
                      </div>

                      {/* Col 6: Krishna Week 3 Day (until Amavasya) OR Festivals */}
                      <div
                        style={{
                          borderBottom: `1px solid ${borderColor}`,
                          minHeight: 102,
                          background: "#ffffff",
                        }}
                      >
                        {kDay3 ? (
                          renderDayCell(kDay3, selectedDateIso, onSelectDate, numeralMode, festivalList, showPakshaDateSet.has(kDay3.queryDate), festivalsInDayCells)
                        ) : (
                          renderNonDayBox("k3", rowIdx)
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

// 🗓️ Renders an authentic Telugu Wall Calendar Day Cell
function renderDayCell(
  day: WallCalendarDay | null | undefined,
  selectedDateIso?: string,
  onSelectDate?: (dateIso: string) => void,
  numeralMode: "telugu" | "english" = "telugu",
  festivalList?: { dayNum: number; dateIso: string; label: string }[],
  showPakshaTag: boolean = false,
  showFestivalsInDayCells: boolean = false,
) {
  if (!day || !day.data) {
    return (
      <div
        style={{
          height: "100%",
          minHeight: 102,
          background: "rgba(0,0,0,0.02)",
        }}
      />
    );
  }

  const isSelected = selectedDateIso === day.queryDate;
  const dow = day.dow ?? (day.queryDate ? new Date(day.queryDate + "T12:00:00").getDay() : 0);
  const isSunday = dow === 0;

  const primaryTithi = day.data.tithis?.[0];
  const tithiItems = (day.data.tithis || [])
    .map((t) => {
      const name = cleanTeluguTithi(t?.tithi_name, t?.no);
      const time = formatTradTime(t?.end_time, day.data?.sunrise);
      return name ? `${name} ${time}`.trim() : "";
    })
    .filter(Boolean);
  const nakItems = (day.data.nakshatras || [])
    .map((n) => {
      const name = cleanTeluguNakshatra(n?.nakshatra_name, n?.no);
      const time = formatTradTime(n?.end_time, day.data?.sunrise);
      return name ? `${name} ${time}`.trim() : "";
    })
    .filter(Boolean);

  const varjyamList = formatVarjyamCompactList(day);
  const durmuhurtaList = formatDurmuhurtamCompactList(day);

  const rawTithiName = (primaryTithi?.tithi_name || "").toLowerCase();
  const isPurnima = primaryTithi?.no === 15 || rawTithiName.includes("purnima") || rawTithiName.includes("pournami") || rawTithiName.includes("పూర్ణిమ");
  const isAmavasya = primaryTithi?.no === 30 || rawTithiName.includes("amavasya") || rawTithiName.includes("అమావాస్య");
  const isEkadashi = primaryTithi?.no === 11 || primaryTithi?.no === 26 || rawTithiName.includes("ekadashi") || rawTithiName.includes("ఏకాదశి");

  const pakshaTag = (day.data.paksha || "").includes("Krishna") || (day.data.paksha || "").includes("కృష్ణ") || (day.data.paksha || "").includes("బహుళ") || (day.data.paksha || "").includes("Bahula")
    ? "బహుళ"
    : "శుద్ధ";

  // Festival note for this day
  const rawFestivalNote = day.data?.festivals?.[0]
    || festivalList?.find((f) => f.dayNum === day.dateNum || f.dateIso === day.queryDate)?.label
    || CHAITRA_FESTIVALS[day.dateNum]
    || null;
  const festivalNote = cleanTeluguFestivalLabel(rawFestivalNote);

  const isMajorHoliday = isSunday
    || (day.dateNum === 7 && pakshaTag === "శుద్ధ")
    || (day.dateNum === 14 && pakshaTag === "శుద్ధ")
    || (day.dateNum === 15 && pakshaTag === "శుద్ధ")
    || (day.dateNum === 20 && pakshaTag === "శుద్ధ")
    || (day.dateNum === 1 && pakshaTag === "బహుళ")
    || (day.dateNum === 6 && pakshaTag === "బహుళ");

  const isLeadIn = !!day.isLeadIn;

  // Background and border colors
  let cellBg = "#ffffff";
  if (isSelected) {
    cellBg = "rgba(122,30,11,0.08)";
  } else if (isLeadIn) {
    cellBg = "rgba(0,0,0,0.02)";
  } else if (isPurnima) {
    cellBg = "#fef3c7"; // Warm gold for Pournami
  } else if (isSunday) {
    cellBg = "#fff5f5"; // Soft red/pink for Sunday
  }

  const dateColor = isLeadIn
    ? "#666666"
    : (isSunday || isMajorHoliday)
    ? "#dc2626" // Bold red for Sunday / Holiday
    : "#000000";

  return (
    <div
      onClick={() => onSelectDate?.(day.queryDate)}
      style={{
        height: "100%",
        minHeight: 102,
        padding: "0.25rem 0.35rem",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        cursor: onSelectDate ? "pointer" : "default",
        background: cellBg,
        boxSizing: "border-box",
        position: "relative",
        opacity: isLeadIn ? 0.78 : 1,
        border: isAmavasya ? "1.5px solid #000000" : undefined,
      }}
    >
      {/* Top Row: [Month Tag / Paksham / Badges] ───────────── [Huge Bold Date Num] */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
          {day.monthTag && (
            <span
              style={{
                fontSize: "0.58rem",
                fontWeight: 900,
                border: "1px solid #777",
                borderRadius: "3px",
                padding: "0.5px 3px",
                background: "#f3f4f6",
                lineHeight: 1.1,
                color: "#333",
              }}
            >
              {day.monthTag}
            </span>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
            {showPakshaTag && (
              <span style={{ fontSize: "0.72rem", fontWeight: 800, color: isSunday ? "#dc2626" : "#111" }}>
                {pakshaTag}
              </span>
            )}
            {isEkadashi && (
              <span
                style={{
                  fontSize: "0.58rem",
                  fontWeight: 900,
                  background: "#ea580c",
                  color: "#fff",
                  borderRadius: "3px",
                  padding: "0.5px 3px",
                  lineHeight: 1.1,
                }}
              >
                ఏకాదశి
              </span>
            )}
          </div>
        </div>

        {/* Big Date Number (Supports Telugu ౯ vs English 9 Toggle) */}
        <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
          {isPurnima && (
            <span style={{ fontSize: "0.85rem", lineHeight: 1, color: "#d97706", fontWeight: 900 }} title="పూర్ణిమ">
              ◯
            </span>
          )}
          {isAmavasya && (
            <span style={{ fontSize: "0.85rem", lineHeight: 1, color: "#000", fontWeight: 900 }} title="అమావాస్య">
              ●
            </span>
          )}
          <span
            style={{
              fontSize: numeralMode === "telugu" ? "1.55rem" : "1.65rem",
              fontWeight: 900,
              lineHeight: 1,
              fontFamily: numeralMode === "telugu"
                ? "'Gautami', 'Mandali', 'Noto Sans Telugu', serif"
                : "Arial, 'Helvetica Neue', sans-serif",
              letterSpacing: numeralMode === "telugu" ? "0.02em" : "-0.03em",
              color: dateColor,
            }}
          >
            {numeralMode === "telugu" ? toNativeDigits(day.dateNum) : day.dateNum}
          </span>
        </div>
      </div>

      {/* Middle Block: Tithi & Nakshatra */}
      <div style={{ fontSize: "0.68rem", lineHeight: 1.22, marginTop: "2px" }}>
        {tithiItems.map((tLine, i) => (
          <div key={`t-${i}`} style={{ fontWeight: 800, color: isPurnima ? "#92400e" : "#000" }}>
            {tLine}
          </div>
        ))}
        {nakItems.map((nLine, i) => (
          <div key={`n-${i}`} style={{ fontWeight: 600, color: "#222" }}>
            {nLine}
          </div>
        ))}
      </div>

      {/* In-Cell Festival / Event Note (Only rendered when user chooses 'గడులలో / In Day Cells') */}
      {showFestivalsInDayCells && festivalNote && (
        <div
          style={{
            fontSize: "0.62rem",
            fontWeight: 800,
            color: isMajorHoliday ? "#b91c1c" : "#7a1e0b",
            marginTop: "1px",
            lineHeight: 1.15,
            borderTop: "1px dashed rgba(0,0,0,0.12)",
            paddingTop: "1px",
            wordBreak: "break-word",
          }}
        >
          🚩 {festivalNote}
        </div>
      )}

      {/* Bottom Block: Varjyam & Durmuhurtam */}
      <div style={{ fontSize: "0.60rem", lineHeight: 1.18, marginTop: "2px", color: "#111", display: "flex", flexDirection: "column", gap: "1px" }}>
        {varjyamList.map((v, i) => (
          <div key={`v-${i}`} style={{ fontWeight: 700, lineHeight: 1.15 }}>{v}</div>
        ))}
        {durmuhurtaList.map((d, i) => (
          <div key={i} style={{ fontWeight: 600, lineHeight: 1.15 }}>{d}</div>
        ))}
      </div>
    </div>
  );
}
