"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "@/lib/i18n";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { enumerateIsoDates } from "@/lib/date-range";
import { useUrlFilterSync } from "@/lib/url-filters";
import { clampToCoverage } from "@/lib/coverage";
import { writeSharedLocationId, usePanchangLocationId, usePanchangCustomLocation, getSignedCustomCoords } from "@/lib/usePanchangLocation";
import { dailyPanchangSearchParams, resolvePanchangLocation } from "@/lib/location-presets";
import { PANCHANG_API_BASE, type PanchangData, type TnyItem } from "@/lib/panchang-types";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { useDataName } from "@/lib/useDataName";
import { useNumeralMap } from "@/lib/useNumerals";
import { loadPataEvents } from "@/lib/daily-panchang";
import { resolveFestivalsForDay } from "@/lib/resolve-festivals";
import { DownloadMenu } from "@/components/DownloadMenu";
import type { ExportSection } from "@/lib/table-export";
import { getTeluguPeriod } from "@/lib/telugu-time";
import { extractPanchangaEvents, renderPanchangaEvent } from "@/lib/panchanga-events";
import { subtractGhatiStrings } from "@/lib/limb-format";

const MAX_CONCURRENT_FETCHES = 6;
const LUNAR_BOUNDARY_SCAN_LIMIT_DAYS = 62;

const PLAVANGA_LUNAR_MONTHS = [
  { no: 1, nameTe: "చైత్ర మాసము", nameEn: "Chaitra", range: "7 ఏప్రిల్ – 6 మే 2027", anchor: "2027-04-07" },
  { no: 2, nameTe: "వైశాఖ మాసము", nameEn: "Vaishakha", range: "7 మే – 4 జూన్ 2027", anchor: "2027-05-07" },
  { no: 3, nameTe: "జ్యేష్ఠ మాసము", nameEn: "Jyeshtha", range: "5 జూన్ – 4 జూలై 2027", anchor: "2027-06-05" },
  { no: 4, nameTe: "ఆషాఢ మాసము", nameEn: "Ashadha", range: "5 జూలై – 2 ఆగస్టు 2027", anchor: "2027-07-05" },
  { no: 5, nameTe: "శ్రావణ మాసము", nameEn: "Shravana", range: "3 ఆగస్టు – 31 ఆగస్టు 2027", anchor: "2027-08-03" },
  { no: 6, nameTe: "భాద్రపద మాసము", nameEn: "Bhadrapada", range: "1 సెప్టెంబర్ – 30 సెప్టెంబర్ 2027", anchor: "2027-09-01" },
  { no: 7, nameTe: "ఆశ్వయుజ మాసము", nameEn: "Ashwayuja", range: "1 అక్టోబర్ – 29 అక్టోబర్ 2027", anchor: "2027-10-01" },
  { no: 8, nameTe: "కార్తిక మాసము", nameEn: "Kartika", range: "30 అక్టోబర్ – 28 నవంబర్ 2027", anchor: "2027-10-30" },
  { no: 9, nameTe: "మార్గశిర మాసము", nameEn: "Margashira", range: "29 నవంబర్ – 27 డిసెంబర్ 2027", anchor: "2027-11-29" },
  { no: 10, nameTe: "పుష్య మాసము", nameEn: "Pushya", range: "28 డిసెంబర్ – 26 జనవరి 2028", anchor: "2027-12-28" },
  { no: 11, nameTe: "మాఘ మాసము", nameEn: "Magha", range: "27 జనవరి – 25 ఫిబ్రవరి 2028", anchor: "2028-01-27" },
  { no: 12, nameTe: "ఫాల్గుణ మాసము", nameEn: "Phalguna", range: "26 ఫిబ్రవరి – 26 మార్చి 2028", anchor: "2028-02-26" },
];

type MonthBasis = "lunar" | "saura" | "gregorian" | "whole_year";
type GrahaMode = "sidereal" | "nirayana" | "both";
type BhuktiMode = "dms" | "decimal";
type GrahaEventScope = "ingress" | "crossings" | "both";
const TOTAL_COLUMNS = 20;
type ColumnVisibility = boolean[];
const DEFAULT_COLUMN_ORDER = Array.from({ length: TOTAL_COLUMNS }, (_, index) => index);
type DinaPramanamMode = "gadiyalu" | "hrs";
type ScrollMode = "box" | "page";
type ScrollHeightPreset = "compact" | "standard" | "tall";
type AutoScrollDir = "off" | "vertical" | "horizontal";
type AutoScrollSpeed = "slow" | "medium" | "fast";

type ScrollOptions = {
  fitColumns: boolean;
  mode: ScrollMode;
  height: ScrollHeightPreset;
  stickyHeader: boolean;
  freezeColumns: number;
  topScrollbar: boolean;
  showScrollControls: boolean;
  autoScrollDir: AutoScrollDir;
  autoScrollSpeed: AutoScrollSpeed;
};

const SCROLL_HEIGHT_MAP: Record<ScrollHeightPreset, string> = {
  compact: "52vh",
  standard: "72vh",
  tall: "85vh",
};

const AUTO_SCROLL_PX_PER_SEC: Record<AutoScrollSpeed, number> = {
  slow: 28,
  medium: 65,
  fast: 140,
};

const DEFAULT_SCROLL_OPTIONS: ScrollOptions = {
  fitColumns: true,
  mode: "box",
  height: "standard",
  stickyHeader: true,
  freezeColumns: 3,
  topScrollbar: true,
  showScrollControls: true,
  autoScrollDir: "off",
  autoScrollSpeed: "medium",
};

export type AngaFormatStyle =
  | "traditional"   // ౨౫-౧౯ సా 4:14కు
  | "ghatis_only"    // ౨౫-౧౯
  | "ghatis_ku"      // ౨౫-౧౯ కు
  | "clock_telugu"   // సా 4:14కు
  | "clock12"        // 6:00 AM / 4:14 PM
  | "clock12_plain"  // 6:00 / 4:14
  | "standard"       // 25.19 (04:14 PM)
  | "name_only";     // ఏకాదశి

export type TimeFormatStyle = "telugu" | "clock12" | "clock12_plain" | "clock24";
export type PeriodRangeStyle = "telugu_la" | "clock12" | "clock12_plain" | "clock24" | "ghatis" | "telugu_range" | "telugu_hyphen";
export type DinaPramanamStyle = "ghatis_hyphen" | "ghatis_decimal" | "hours_min" | "hours_decimal";
export type NumeralsStyle = "telugu" | "english";
export type DateFormatStyle = "telugu_long" | "english_long" | "numeric_hyphen" | "numeric_hyphen_te" | "day_month" | "long" | "short" | "short_te";
export type GrahaNameStyle = "full" | "first_letter" | "short";
export type ShakaFormatStyle = "telugu" | "english" | "telugu_label" | "english_label";
export type VaraFormatStyle = "full" | "short";
export type PataluFormatStyle = "telugu_full" | "clock12_full" | "arrows" | "mid_only" | "name_only";
export type GrahaSancharamStyle = "telugu_dms" | "telugu_nodms" | "clock_dms" | "clock_nodms";
export type FestivalFormatStyle = "with_icon" | "plain";

export type ColumnOverrides = {
  angaFormat?: AngaFormatStyle;
  ghatiNumerals?: NumeralsStyle;
  timeNumerals?: NumeralsStyle;
  sunriseFormat?: TimeFormatStyle;
  inauspiciousFormat?: PeriodRangeStyle;
  dinaPramanamFormat?: DinaPramanamStyle;
  dateFormat?: DateFormatStyle;
  numerals?: NumeralsStyle;
  grahaNameFormat?: GrahaNameStyle;
  shakaFormat?: ShakaFormatStyle;
  varaFormat?: VaraFormatStyle;
  pataluFormat?: PataluFormatStyle;
  grahaSancharamFormat?: GrahaSancharamStyle;
  festivalFormat?: FestivalFormatStyle;
  eventLayoutMode?: "chronological" | "dedicated";
};

export type CellFormatSettings = {
  angaFormat: AngaFormatStyle;
  karanaFormat: "traditional" | "clock12" | "name_only";
  ghatiNumerals?: NumeralsStyle;
  timeNumerals?: NumeralsStyle;
  sunriseFormat: TimeFormatStyle;
  inauspiciousFormat: PeriodRangeStyle;
  dinaPramanamFormat: DinaPramanamStyle;
  varjyamFormat: "ghatis_clock" | "clock_only" | "ghatis_only";
  pataluFormat: PataluFormatStyle;
  numerals: NumeralsStyle;
  dateFormat: DateFormatStyle;
  grahaNameFormat: GrahaNameStyle;
  shakaFormat: ShakaFormatStyle;
  varaFormat: VaraFormatStyle;
  grahaSancharamFormat: GrahaSancharamStyle;
  festivalFormat: FestivalFormatStyle;
  eventLayoutMode?: "chronological" | "dedicated";
  colOverrides?: Record<number, ColumnOverrides>;
};

function getEffectiveCellFormats(settings: CellFormatSettings, colIdx?: number): {
  angaFormat: AngaFormatStyle;
  ghatiNumerals: NumeralsStyle;
  timeNumerals: NumeralsStyle;
  sunriseFormat: TimeFormatStyle;
  inauspiciousFormat: PeriodRangeStyle;
  dinaPramanamFormat: DinaPramanamStyle;
  dateFormat: DateFormatStyle;
  numerals: NumeralsStyle;
  grahaNameFormat: GrahaNameStyle;
  shakaFormat: ShakaFormatStyle;
  varaFormat: VaraFormatStyle;
  pataluFormat: PataluFormatStyle;
  grahaSancharamFormat: GrahaSancharamStyle;
  festivalFormat: FestivalFormatStyle;
  eventLayoutMode: "chronological" | "dedicated";
} {
  const o = colIdx != null ? settings.colOverrides?.[colIdx] : undefined;
  const colNumerals = o?.numerals ?? settings.numerals ?? "telugu";
  const ghatiNumerals = o?.ghatiNumerals ?? (o?.numerals ? o.numerals : (settings.ghatiNumerals ?? colNumerals));
  const timeNumerals = o?.timeNumerals ?? (o?.numerals ? o.numerals : (settings.timeNumerals ?? colNumerals));
  return {
    angaFormat: o?.angaFormat ?? settings.angaFormat,
    ghatiNumerals,
    timeNumerals,
    sunriseFormat: o?.sunriseFormat ?? settings.sunriseFormat,
    inauspiciousFormat: o?.inauspiciousFormat ?? settings.inauspiciousFormat,
    dinaPramanamFormat: o?.dinaPramanamFormat ?? settings.dinaPramanamFormat,
    dateFormat: o?.dateFormat ?? settings.dateFormat,
    numerals: colNumerals,
    grahaNameFormat: o?.grahaNameFormat ?? settings.grahaNameFormat ?? "full",
    shakaFormat: o?.shakaFormat ?? settings.shakaFormat ?? "telugu",
    varaFormat: o?.varaFormat ?? settings.varaFormat ?? "full",
    pataluFormat: o?.pataluFormat ?? settings.pataluFormat ?? "telugu_full",
    grahaSancharamFormat: o?.grahaSancharamFormat ?? settings.grahaSancharamFormat ?? "telugu_dms",
    festivalFormat: o?.festivalFormat ?? settings.festivalFormat ?? "with_icon",
    eventLayoutMode: o?.eventLayoutMode ?? settings.eventLayoutMode ?? "chronological",
  };
}

const DEFAULT_CELL_FORMATS: CellFormatSettings = {
  angaFormat: "traditional",
  karanaFormat: "traditional",
  ghatiNumerals: "telugu",
  timeNumerals: "english",
  sunriseFormat: "telugu",
  inauspiciousFormat: "telugu_la",
  dinaPramanamFormat: "ghatis_hyphen",
  varjyamFormat: "ghatis_clock",
  pataluFormat: "telugu_full",
  numerals: "telugu",
  dateFormat: "telugu_long",
  grahaNameFormat: "full",
  shakaFormat: "telugu",
  varaFormat: "full",
  grahaSancharamFormat: "telugu_dms",
  festivalFormat: "with_icon",
  eventLayoutMode: "chronological",
};

const ALL_PLANETS: { key: string; label: string }[] = [
  { key: "Ravi", label: "రవి" },
  { key: "Chandra", label: "చంద్ర" },
  { key: "Budha", label: "బుధ" },
  { key: "Shukra", label: "శుక్ర" },
  { key: "Mangala", label: "కుజ" },
  { key: "Guru", label: "గురు" },
  { key: "Shani", label: "శని" },
  { key: "Rahu", label: "రాహు" },
  { key: "Ketu", label: "కేతు" },
  { key: "Uranus", label: "యురేనస్" },
  { key: "Neptune", label: "నెప్ట్యూన్" },
  { key: "Pluto", label: "ప్లూటో" },
];

type DaySnapshot = {
  queryDate: string;
  data: PanchangData | null;
};

type PeriodInfo = {
  basis: MonthBasis;
  label: string;
  startIso: string;
  endIso: string;
};

const TELUGU_DIGITS = ["౦", "౧", "౨", "౩", "౪", "౫", "౬", "౭", "౮", "౯"] as const;

function toTeluguDigits(val: string | number | null | undefined, english = false): string {
  if (val == null) return "—";
  if (english) return String(val);
  return String(val).replace(/\d/g, (d) => TELUGU_DIGITS[Number(d)] ?? d);
}

function parseClockParts(timeStr: string | null | undefined): { h24: number; h12: number; mins: string; ampm: "AM" | "PM"; nextDay?: string } | null {
  if (!timeStr) return null;
  const m = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?(?:,\s*([A-Za-z0-9\s]+))?/i);
  if (!m) return null;
  const h = parseInt(m[1]!, 10);
  const mins = m[2]!;
  const ampmRaw = m[3]?.toUpperCase();
  const nextDay = m[4]?.trim();

  let h24 = h;
  let ampm: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  if (ampmRaw === "PM") {
    ampm = "PM";
    if (h < 12) h24 = h + 12;
  } else if (ampmRaw === "AM") {
    ampm = "AM";
    if (h === 12) h24 = 0;
  } else {
    h24 = h % 24;
    ampm = h24 >= 12 ? "PM" : "AM";
  }

  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;

  return { h24, h12, mins, ampm, nextDay };
}

function formatGhatis(ghatis: string | number | null | undefined, style: "hyphen" | "dots", english: boolean): string {
  if (ghatis == null) return "";
  const str = String(ghatis).trim();
  const parts = str.split(/[.:]/);
  let res = "";
  if (style === "hyphen") {
    res = parts.length >= 2 ? `${parts[0]}-${parts[1]}` : parts[0] || "";
  } else {
    res = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : parts[0] || "";
  }
  return toTeluguGhatiDigits(res, english);
}

/**
 * Calculates Ghatis and Vighatis from sunrise (sunrise = 00:00 gati in Vedic day).
 * 1 ghati = 24 minutes, 1 vighati = 24 seconds.
 */
function clockTimeToGhatisFromSunrise(
  h24: number,
  min: number,
  sunrise?: string | null,
): { ghati: number; vighati: number; formatted: string } {
  let srMin = 6 * 60; // 06:00 default if not given
  if (sunrise) {
    const p = parseClockParts(sunrise);
    if (p) srMin = p.h24 * 60 + parseInt(p.mins, 10);
  }
  let tMin = h24 * 60 + min;
  if (tMin < srMin) {
    tMin += 1440; // belongs to Vedic day spanning past midnight
  }
  const diffMin = tMin - srMin;
  const totalGhatis = diffMin / 24;
  const ghati = Math.floor(totalGhatis);
  const vighati = Math.round((totalGhatis - ghati) * 60);
  const formatted = `${String(ghati).padStart(2, "0")}-${String(vighati).padStart(2, "0")}`;
  return { ghati, vighati, formatted };
}

function formatSunriseSunset(
  time24: string | null | undefined,
  isSunset: boolean,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
): string {
  if (!time24 || !time24.includes(":")) return time24 ?? "—";
  const p = parseClockParts(time24);
  if (!p) return time24;

  const eff = getEffectiveCellFormats(settings, colIdx ?? (isSunset ? 1 : 0));
  const isEng = (eff.timeNumerals ?? eff.numerals) === "english";

  if (eff.sunriseFormat === "clock24") {
    const s = `${String(p.h24).padStart(2, "0")}:${p.mins}`;
    return toTeluguDigits(s, isEng);
  }
  if (eff.sunriseFormat === "clock12_plain") {
    const s = `${p.h12}:${p.mins}`;
    return toTeluguDigits(s, isEng);
  }
  if (eff.sunriseFormat === "telugu" && te) {
    const per = isSunset ? "సా" : "ఉ";
    const s = `${p.h12}:${p.mins}`;
    return `${per} ${toTeluguDigits(s, isEng)}`;
  }
  const s = `${p.h12}:${p.mins}`;
  return `${toTeluguDigits(s, isEng)} ${p.ampm}`;
}

function formatInauspiciousRange(
  rawStr: string | null | undefined,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
  sunrise?: string | null,
): string {
  if (!rawStr || rawStr === "N/A" || !rawStr.includes("to")) return rawStr || "—";
  const parts = rawStr.split("to").map((s) => s.trim());
  const p1 = parseClockParts(parts[0]);
  const p2 = parseClockParts(parts[1]);
  if (!p1 || !p2) return rawStr;

  const eff = getEffectiveCellFormats(settings, colIdx);
  const isEng = (eff.timeNumerals ?? eff.numerals) === "english";
  const style = eff.inauspiciousFormat;

  if (style === "clock24") {
    const s24 = toTeluguDigits(`${String(p1.h24).padStart(2, "0")}:${p1.mins}`, isEng);
    const e24 = toTeluguDigits(`${String(p2.h24).padStart(2, "0")}:${p2.mins}`, isEng);
    return `${s24} - ${e24}`;
  }
  if (style === "clock12_plain") {
    const s12 = toTeluguDigits(`${String(p1.h12).padStart(2, "0")}:${p1.mins}`, isEng);
    const e12 = toTeluguDigits(`${String(p2.h12).padStart(2, "0")}:${p2.mins}`, isEng);
    return te ? `${s12} ల ${e12}కు` : `${s12} to ${e12}`;
  }
  if (style === "clock12" || !te) {
    const s12 = toTeluguDigits(`${String(p1.h12).padStart(2, "0")}:${p1.mins}`, isEng);
    const e12 = toTeluguDigits(`${String(p2.h12).padStart(2, "0")}:${p2.mins}`, isEng);
    return `${s12} ${p1.ampm} to ${e12} ${p2.ampm}`;
  }
  if (style === "ghatis") {
    const g1 = clockTimeToGhatisFromSunrise(p1.h24, parseInt(p1.mins, 10), sunrise);
    const g2 = clockTimeToGhatisFromSunrise(p2.h24, parseInt(p2.mins, 10), sunrise);
    const sG = toTeluguGhatiDigits(g1.formatted, isEng);
    const eG = toTeluguGhatiDigits(g2.formatted, isEng);
    return `${sG} - ${eG} ఘ`;
  }

  const per1 = getTeluguPeriod(p1.h24, parseInt(p1.mins, 10), sunrise);
  const t1 = toTeluguDigits(`${String(p1.h12).padStart(2, "0")}:${p1.mins}`, isEng);
  const t2 = toTeluguDigits(`${String(p2.h12).padStart(2, "0")}:${p2.mins}`, isEng);

  if (style === "telugu_la") {
    // "ఉ 6:00 ల 9:00 కు"
    return `${per1.short} ${t1} ల ${t2} కు`;
  }
  if (style === "telugu_hyphen") {
    // "ఉ 6:00 - 9:00కు"
    return `${per1.short} ${t1} - ${t2}కు`;
  }
  // Default "telugu_range": "ఉ 6:00 నుండి 9:00 వరకు"
  return `${per1.short} ${t1} నుండి ${t2} వరకు`;
}

function formatDinaPramanamValue(
  data: PanchangData,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
): string {
  if (!data.dina_pramanam) return "—";
  let hours = 0;
  if (typeof data.dina_pramanam === "string") {
    const m = data.dina_pramanam.match(/([\d.]+)\s*hours/);
    if (!m) return data.dina_pramanam;
    hours = parseFloat(m[1]!);
  } else {
    hours = data.dina_pramanam.hours;
  }
  const eff = getEffectiveCellFormats(settings, colIdx ?? 13);
  const isGhatiEng = eff.ghatiNumerals === "english";
  const isTimeEng = eff.timeNumerals === "english";

  if (eff.dinaPramanamFormat === "ghatis_hyphen") {
    const totalGhatis = hours * 2.5;
    const g = Math.floor(totalGhatis);
    const vg = Math.round((totalGhatis - g) * 60);
    const gStr = String(g).padStart(2, "0");
    const vgStr = String(vg).padStart(2, "0");
    return `${toTeluguGhatiDigits(`${gStr}-${vgStr}`, isGhatiEng)} ${te ? "ఘ" : "gh"}`;
  }
  if (eff.dinaPramanamFormat === "ghatis_decimal") {
    const totalGhatis = (hours * 2.5).toFixed(2);
    return `${toTeluguGhatiDigits(totalGhatis, isGhatiEng)} ${te ? "ఘ" : "gh"}`;
  }
  if (eff.dinaPramanamFormat === "hours_min") {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    if (te) {
      return `${toTeluguDigits(h, isTimeEng)}:${toTeluguDigits(String(m).padStart(2, "0"), isTimeEng)}`;
    }
    return `${h}:${String(m).padStart(2, "0")}`;
  }
  return `${toTeluguDigits(hours.toFixed(2), isTimeEng)} ${te ? "గంటలు" : "hrs"}`;
}

const TELUGU_MONTHS = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబరు", "అక్టోబరు", "నవంబరు", "డిసెంబరు"] as const;
const ENGLISH_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

function formatEnglishDateCell(
  value: string | null | undefined,
  settings: CellFormatSettings | DateFormatStyle,
  te: boolean,
  colIdx?: number,
): string {
  if (value == null || !String(value).trim()) return "—";
  const raw = String(value).trim();
  const isoMatch = raw.match(/\d{4}-\d{2}-\d{2}/);
  const d = isoMatch ? new Date(`${isoMatch[0]}T12:00:00`) : new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;

  const eff = typeof settings === "string" ? { dateFormat: settings, numerals: "english" as const } : getEffectiveCellFormats(settings, colIdx ?? 2);
  const style = eff.dateFormat;
  const isEng = eff.numerals === "english";

  const day = d.getDate();
  const monthNum = d.getMonth() + 1;
  const year = d.getFullYear();

  const dayStr = String(day).padStart(2, "0");
  const monthStr = String(monthNum).padStart(2, "0");
  const yearStr = String(year);

  if (style === "short") {
    // 22-03-2027
    return `${dayStr}-${monthStr}-${yearStr}`;
  }
  if (style === "short_te") {
    // ౨౨-౦౩-౨౦౨౭
    return toTeluguDigits(`${dayStr}-${monthStr}-${yearStr}`, false);
  }
  if (style === "numeric_hyphen") {
    // 22 - 03 - 2027
    return `${dayStr} - ${monthStr} - ${yearStr}`;
  }
  if (style === "numeric_hyphen_te") {
    // ౨౨ - ౦౩ - ౨౦౨౭
    return toTeluguDigits(`${dayStr} - ${monthStr} - ${yearStr}`, false);
  }
  if (style === "english_long") {
    // 22 march 2027
    return `${day} ${ENGLISH_MONTHS[d.getMonth()]?.toLowerCase()} ${year}`;
  }
  if (style === "telugu_long") {
    // ౨౨ మార్చి, ౨౦౨౭
    const dTe = toTeluguDigits(dayStr, false);
    const mTe = TELUGU_MONTHS[d.getMonth()] ?? "";
    const yTe = toTeluguDigits(yearStr, false);
    return `${dTe} ${mTe}, ${yTe}`;
  }
  if (style === "day_month") {
    if (!te) return `${day} ${ENGLISH_MONTHS[d.getMonth()]?.slice(0, 3)}`;
    return `${toTeluguDigits(dayStr, isEng)} ${TELUGU_MONTHS[d.getMonth()]}`;
  }
  // Default long:
  if (!te || isEng) {
    return `${day} ${ENGLISH_MONTHS[d.getMonth()]} ${year}`;
  }
  return `${toTeluguDigits(dayStr, false)} ${TELUGU_MONTHS[d.getMonth()]}, ${toTeluguDigits(yearStr, false)}`;
}

function formatShakaCell(
  shakaDay: number | string | null | undefined,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
): string {
  if (shakaDay == null || shakaDay === "") return "—";
  const eff = getEffectiveCellFormats(settings, colIdx ?? 3);
  const style = eff.shakaFormat;
  const numStr = String(shakaDay).trim();

  if (style === "english") {
    return numStr;
  }
  if (style === "english_label") {
    return `Shaka ${numStr}`;
  }
  if (style === "telugu_label") {
    return `శక ${toTeluguDigits(numStr, false)}`;
  }
  // Default: "telugu" -> ౨౨
  return toTeluguDigits(numStr, false);
}

function formatVaraCell(
  rawVara: string | null | undefined,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
  dn?: (category: string, value: string | null | undefined) => string,
): string {
  if (!rawVara) return "—";
  const localized = dn ? (dn("vara", rawVara) || rawVara) : rawVara;
  const eff = getEffectiveCellFormats(settings, colIdx ?? 5);
  const style = eff.varaFormat;

  if (style === "short") {
    if (te) {
      return localized.replace(/వారం$/, "");
    }
    return localized.slice(0, 3);
  }
  return localized;
}

function formatTime12h(time24: string | null | undefined): string {
  if (!time24 || !time24.includes(":")) return time24 ?? "—";
  const parts = time24.split(":");
  let h = parseInt(parts[0]!, 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

const PATA_BASE_NAME: Record<string, { en: string; te: string }> = {
  vyatipata: { en: "Vyatīpāta", te: "వ్యతీపాత" },
  vaidhriti: { en: "Vaidhṛti", te: "వైధృతి" },
};

const KIND_COLOR: Record<string, string> = {
  vyatipata: "#e05244",
  vaidhriti: "#2563eb",
  samanya: "#7c3aed",
  pataabhava: "#6b7280",
};

function formatPataTime(iso: string | null, rowDate: string, te: boolean): string {
  if (!iso) return "—";
  const IST_OFFSET_MS = 5.5 * 3600 * 1000;
  const d = new Date(new Date(iso.endsWith("Z") ? iso : iso + "Z").getTime() + IST_OFFSET_MS);
  if (isNaN(d.getTime())) return iso;
  const istDateIso = d.toISOString().slice(0, 10);
  let h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
  return timeStr;
}

function formatPataTimeWithPeriod(iso: string | null, rowDate: string, te: boolean, sunrise?: string | null): string {
  if (!iso) return "—";
  const IST_OFFSET_MS = 5.5 * 3600 * 1000;
  const d = new Date(new Date(iso.endsWith("Z") ? iso : iso + "Z").getTime() + IST_OFFSET_MS);
  if (isNaN(d.getTime())) return iso;
  const h24 = d.getUTCHours();
  const m = d.getUTCMinutes();
  const minsStr = String(m).padStart(2, "0");
  const period = getTeluguPeriod(h24, m, sunrise);
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  const h12Str = String(h12).padStart(2, "0");
  if (te) {
    return `${period.short} ${h12Str}:${minsStr}`;
  }
  const ampm = h24 >= 12 ? "PM" : "AM";
  return `${h12Str}:${minsStr} ${ampm}`;
}

type PataItem = {
  name: { en: string; te: string };
  kind: string;
  classification: string;
  sparsha: string | null;
  madhya: string;
  moksha: string | null;
  moksha_no_data?: boolean;
};

function formatPataCellText(
  pata: PataItem | undefined,
  settings: CellFormatSettings,
  te: boolean,
  colIdx: number,
  queryDate: string,
  sunrise?: string | null,
): string {
  if (!pata) return "—";
  const eff = getEffectiveCellFormats(settings, colIdx);
  const style = eff.pataluFormat;
  const name = te ? pata.name.te : pata.name.en;

  if (style === "name_only") return name;

  const spClock = formatPataTime(pata.sparsha, queryDate, te);
  const mdClock = formatPataTime(pata.madhya, queryDate, te);
  const mkClock = pata.moksha_no_data ? (te ? "డేటా లేదు" : "No data") : formatPataTime(pata.moksha, queryDate, te);

  if (style === "clock12_full") {
    return `${name} ప్రారంభం: ${spClock}, మధ్య: ${mdClock}, అంత్యం: ${mkClock}`;
  }
  if (style === "arrows") {
    return `${name} (${spClock} → ${mdClock} → ${mkClock})`;
  }
  const spTe = formatPataTimeWithPeriod(pata.sparsha, queryDate, te, sunrise);
  const mdTe = formatPataTimeWithPeriod(pata.madhya, queryDate, te, sunrise);
  const mkTe = pata.moksha_no_data ? (te ? "డేటా లేదు" : "No data") : formatPataTimeWithPeriod(pata.moksha, queryDate, te, sunrise);

  if (style === "mid_only") {
    return `${name} మధ్య: ${mdTe}`;
  }
  // Default "telugu_full":
  return `${name} ప్రారంభం: ${spTe} మధ్య: ${mdTe} అంత్యం: ${mkTe}`;
}

function toTeluguGhatiDigits(value: string | number | null | undefined, english = false): string {
  if (value == null) return "—";
  if (english) return String(value);
  return String(value).replace(/\d/g, (d) => TELUGU_DIGITS[Number(d)] ?? d);
}

/** Year figure: Telugu digits + Latin parenthetical (e.g. ౧౯౪౯ (1949)); plain Latin when english. */
function formatYearTeluguLatin(n: number | null | undefined, english = false): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const latin = String(n);
  return english ? latin : `${toTeluguGhatiDigits(latin)} (${latin})`;
}

function formatMasaHeaderCell(masa: string | null | undefined): string {
  if (masa == null || !String(masa).trim()) return "—";
  const m = String(masa).trim();
  if (m.includes("మాసం")) return m;
  return `${m} మాసం`;
}

function shiftIso(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTnyList(
  items: TnyItem[] | undefined,
  key: "tithi_name" | "nakshatra_name" | "yoga_name",
  localizeName: (value: string | null | undefined) => string,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
  sunrise?: string | null,
): string {
  if (!items?.length) return "—";
  const eff = getEffectiveCellFormats(settings, colIdx);
  const { angaFormat } = eff;
  const isGhatiEnglish = eff.ghatiNumerals === "english";
  const isTimeEnglish = eff.timeNumerals === "english";

  return items
    .map((x, idx) => {
      const rawLabel = x[key] ?? `#${x.no}`;
      const name = localizeName(rawLabel) || rawLabel;
      if (angaFormat === "name_only") return name;

      const isComplete =
        x.is_ahoratram ||
        x.ends_today === false ||
        x.end_time === "పూర్తి" ||
        x.end_time === "రోజంతా" ||
        x.end_time === "Full Day" ||
        x.end_time === "Full" ||
        x.ghatis === "60.00.00" ||
        x.ghatis === "60.00" ||
        x.ghatis === "60" ||
        (typeof x.end_time === "string" && (x.end_time.includes("పూర్తి") || x.end_time.includes("రోజంతా") || x.end_time.toLowerCase().includes("full")));

      if (isComplete) {
        return te ? `${name} పూర్తి` : `${name} Full`;
      }

      const prevGhatis = idx > 0 ? items[idx - 1]?.ghatis : null;
      const durGhatis = idx > 0 ? subtractGhatiStrings(x.ghatis, prevGhatis) : x.ghatis;
      const ghHyphen = formatGhatis(durGhatis, "hyphen", isGhatiEnglish);
      const ghDots = formatGhatis(durGhatis, "dots", isGhatiEnglish);

      if (angaFormat === "ghatis_only") {
        return ghHyphen ? `${name} ${ghHyphen}` : name;
      }
      if (angaFormat === "ghatis_ku") {
        return ghHyphen ? `${name} ${ghHyphen}కు` : name;
      }

      const p = parseClockParts(x.end_time);
      if (!p) {
        return ghHyphen ? `${name} ${ghHyphen}` : name;
      }

      const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), sunrise);
      // User requirement: "(మరుసటి రోజు) it is not required to show"
      const nextDayLabel = "";

      if (angaFormat === "clock_telugu") {
        const timeDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEnglish);
        return `${name} ${period.short} ${timeDigits}కు${nextDayLabel}`;
      }

      if (angaFormat === "clock12_plain") {
        const timeDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEnglish);
        return `${name} ${timeDigits}${nextDayLabel}`;
      }

      if (angaFormat === "clock12") {
        const timeDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEnglish);
        return `${name} ${timeDigits} ${p.ampm}${nextDayLabel}`;
      }

      if (angaFormat === "standard") {
        return `${name} ${ghDots} (${x.end_time})`;
      }

      // Default / Traditional: [తిథి] [ఘ-వి] [ఉ/ప/సా/రా/తె] [HH:MM]కు
      if (te) {
        const timeDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEnglish);
        return `${name} ${ghHyphen} ${period.short} ${timeDigits}కు${nextDayLabel}`;
      } else {
        const pEn = period.short === "ఉ" ? "Morn" : period.short === "ప" ? "Day" : period.short === "సా" ? "Eve" : period.short === "తె" ? "Dawn" : "Night";
        return `${name} ${ghHyphen} ${pEn} ${p.h12}:${p.mins} ${p.ampm}${nextDayLabel}`;
      }
    })
    .join(", ");
}

function formatKaranaList(
  data: PanchangData,
  localizeName: (value: string | null | undefined) => string,
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
): string {
  if (!data.karanas?.length) return "—";
  const eff = getEffectiveCellFormats(settings, colIdx ?? 9);
  const isGhatiEng = eff.ghatiNumerals === "english";
  const isTimeEng = eff.timeNumerals === "english";
  return data.karanas
    .map((k, idx) => {
      const name = localizeName(k.name) || k.name;
      if (eff.angaFormat === "name_only") return name;

      const isComplete =
        (k as any).is_ahoratram ||
        (k as any).ends_today === false ||
        k.end_time === "పూర్తి" ||
        k.end_time === "రోజంతా" ||
        k.end_time === "Full Day" ||
        k.end_time === "Full" ||
        (typeof k.end_time === "string" && (k.end_time.includes("పూర్తి") || k.end_time.includes("రోజంతా") || k.end_time.toLowerCase().includes("full")));

      if (isComplete) {
        return te ? `${name} పూర్తి` : `${name} Full`;
      }

      const p = parseClockParts(k.end_time);
      if (!p) return name;

      const prevP = idx > 0 ? parseClockParts(data.karanas?.[idx - 1]?.end_time) : null;
      const curGh = clockTimeToGhatisFromSunrise(p.h24, parseInt(p.mins, 10), data.sunrise);
      const prevGh = prevP ? clockTimeToGhatisFromSunrise(prevP.h24, parseInt(prevP.mins, 10), data.sunrise) : null;
      const durFormatted = prevGh ? String(subtractGhatiStrings(curGh.formatted, prevGh.formatted) ?? curGh.formatted).replace(".", "-") : curGh.formatted;

      if (eff.angaFormat === "ghatis_only") {
        return `${name} ${toTeluguGhatiDigits(durFormatted, isGhatiEng)}`;
      }
      if (eff.angaFormat === "ghatis_ku") {
        return `${name} ${toTeluguGhatiDigits(durFormatted, isGhatiEng)}కు`;
      }

      if (eff.angaFormat === "clock12_plain") {
        return `${name} ${toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng)}`;
      }
      if (eff.angaFormat === "clock12" || (!te && eff.angaFormat !== "clock_telugu" && eff.angaFormat !== "traditional")) {
        return `${name} ${toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng)} ${p.ampm}`;
      }
      const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), data.sunrise);
      return `${name} ${period.short} ${toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng)}కు`;
    })
    .join(", ");
}

function getColumnDisplayPreview(
  idx: number,
  settings: CellFormatSettings,
  te: boolean,
  bhuktiMode: BhuktiMode,
  dinaPramanamMode: DinaPramanamMode,
): string {
  const eff = getEffectiveCellFormats(settings, idx);
  const isGhatiEng = eff.ghatiNumerals === "english";
  const isTimeEng = eff.timeNumerals === "english";
  const isEng = eff.numerals === "english";
  switch (idx) {
    case 0: // సూ.ఉ
      return formatSunriseSunset("06:00:00", false, settings, te, 0);
    case 1: // సూ.అ
      return formatSunriseSunset("18:17:00", true, settings, te, 1);
    case 2: // ఇం.తే
      return formatEnglishDateCell("2027-03-22", settings, te, 2);
    case 3: // శ.తే
      return formatShakaCell(22, settings, te, 3);
    case 4: { // గ్ర.ప్ర
      const gStyle = eff.grahaNameFormat;
      if (gStyle === "first_letter") return te ? "బు, శు, చ, ర" : "B, Sh, C, R";
      if (gStyle === "short") return te ? "బుధ, శు, చం, ర" : "Me, Ve, Mo, Su";
      return te ? "బుధ, శుక్ర, చంద్ర, రవి" : "Mercury, Venus, Moon, Sun";
    }
    case 5: // వారం
      return formatVaraCell("Monday", settings, te, 5, (_cat, _val) => te ? "సోమవారం" : "Monday");
    case 6: { // తిథి
      const name = te ? "ఏకాదశి" : "Ekadashi";
      if (eff.angaFormat === "name_only") return name;
      if (eff.angaFormat === "ghatis_only") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}`;
      if (eff.angaFormat === "ghatis_ku") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}కు`;
      if (eff.angaFormat === "clock_telugu") return `${name} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
      if (eff.angaFormat === "clock12") return `${name} ${toTeluguDigits("4:14", isTimeEng)} PM`;
      if (eff.angaFormat === "clock12_plain") return `${name} ${toTeluguDigits("4:14", isTimeEng)}`;
      if (eff.angaFormat === "standard") return `${name} ${toTeluguGhatiDigits("25.19", isGhatiEng)} (04:14 PM)`;
      return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
    }
    case 7: { // నక్షత్రం
      const name = te ? "రేవతి" : "Revati";
      if (eff.angaFormat === "name_only") return name;
      if (eff.angaFormat === "ghatis_only") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}`;
      if (eff.angaFormat === "ghatis_ku") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}కు`;
      if (eff.angaFormat === "clock_telugu") return `${name} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
      if (eff.angaFormat === "clock12") return `${name} ${toTeluguDigits("4:14", isTimeEng)} PM`;
      if (eff.angaFormat === "clock12_plain") return `${name} ${toTeluguDigits("4:14", isTimeEng)}`;
      if (eff.angaFormat === "standard") return `${name} ${toTeluguGhatiDigits("25.19", isGhatiEng)} (04:14 PM)`;
      return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
    }
    case 8: { // యోగం
      const name = te ? "విష్కంభ" : "Vishkumbha";
      if (eff.angaFormat === "name_only") return name;
      if (eff.angaFormat === "clock_telugu") return `${name} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
      if (eff.angaFormat === "clock12") return `${name} ${toTeluguDigits("4:14", isTimeEng)} PM`;
      if (eff.angaFormat === "clock12_plain") return `${name} ${toTeluguDigits("4:14", isTimeEng)}`;
      if (eff.angaFormat === "ghatis_only") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}`;
      if (eff.angaFormat === "ghatis_ku") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}కు`;
      if (eff.angaFormat === "standard") return `${name} ${toTeluguGhatiDigits("25.19", isGhatiEng)} (04:14 PM)`;
      return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
    }
    case 9: { // కరణం
      const name = te ? "బవ" : "Bava";
      if (eff.angaFormat === "name_only") return name;
      if (eff.angaFormat === "clock_telugu") return `${name} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
      if (eff.angaFormat === "clock12") return `${name} ${toTeluguDigits("4:14", isTimeEng)} PM`;
      if (eff.angaFormat === "clock12_plain") return `${name} ${toTeluguDigits("4:14", isTimeEng)}`;
      if (eff.angaFormat === "ghatis_only") return `${name} ${toTeluguGhatiDigits("25-19", isGhatiEng)}`;
      if (eff.angaFormat === "standard") return `${name} ${toTeluguGhatiDigits("25.19", isGhatiEng)} (04:14 PM)`;
      return `${name} ${te ? `సా ${toTeluguDigits("4:14", isTimeEng)}కు` : "04:14 PM"}`;
    }
    case 10: { // వర్జ్యం / అమృతం (Merged Column)
      const e1 = renderPanchangaEvent({ type: "amrita", startTime: "07:09", endTime: "08:39" }, te, "06:00", eff.inauspiciousFormat, true, eff.timeNumerals || eff.numerals || "english");
      const e2 = renderPanchangaEvent({ type: "varjyam", startTime: "20:18", endTime: "21:52" }, te, "06:00", eff.inauspiciousFormat, true, eff.timeNumerals || eff.numerals || "english");
      return `${e1}, ${e2}`;
    }
    case 11: { // పాతాలు
      const pStyle = eff.pataluFormat;
      if (pStyle === "name_only") return te ? "వైధృతి పాత" : "Vaidhṛti Pāta";
      if (pStyle === "arrows") return te ? "వైధృతి (09:33 → 10:40 → 12:47)" : "Vaidhṛti (09:33 AM → 10:40 AM → 12:47 PM)";
      if (pStyle === "mid_only") return te ? "వైధృతి మధ్య: ప 10:40" : "Vaidhṛti Mid: 10:40 AM";
      if (pStyle === "clock12_full") {
        return te
          ? "వైధృతి పాత ప్రారంభం: 08:33 AM, మధ్య: 10:40 AM ,అంత్యం: 12:47 PM"
          : "Vaidhṛti Pāta Start: 08:33 AM, Mid: 10:40 AM, End: 12:47 PM";
      }
      return te
        ? "వైధృతి పాత ప్రారంభం: ప 09:33 మధ్య: ప 10:40 అంత్యం: ప 12:47"
        : "Vaidhṛti Pāta Start: 09:33 AM Mid: 10:40 AM End: 12:47 PM";
    }
    case 12: { // గ్రహ సంచారం
      const sStyle = eff.grahaSancharamFormat;
      if (sStyle === "telugu_nodms") return te ? "శతభిష 1 బుధ ప 10.05" : "Shatabhisha 1 Me Day 10.05";
      if (sStyle === "clock_dms") return te ? "శతభిష 1 బుధ 10.05 AM 310°00'00\"" : "Shatabhisha 1 Me 10.05 AM 310°00'00\"";
      if (sStyle === "clock_nodms") return te ? "శతభిష 1 బుధ 10.05 AM" : "Shatabhisha 1 Me 10.05 AM";
      return te ? "శతభిష 1 బుధ ప 10.05 310°00'00\"" : "Shatabhisha 1 Me Day 10.05 310°00'00\"";
    }
    case 13: { // దిన ప్రమాణం
      const isDPEng = eff.ghatiNumerals === "english";
      const isTimeEng = eff.timeNumerals === "english";
      if (dinaPramanamMode === "hrs" || eff.dinaPramanamFormat === "hours_min") {
        return te ? `${toTeluguDigits(12, isTimeEng)}:${toTeluguDigits(24, isTimeEng)}` : "12:24";
      }
      if (eff.dinaPramanamFormat === "ghatis_decimal") {
        return `${toTeluguGhatiDigits("30.98", isDPEng)} ${te ? "ఘ" : "gh"}`;
      }
      if (eff.dinaPramanamFormat === "hours_decimal") {
        return `${toTeluguDigits("12.40", isTimeEng)} ${te ? "గంటలు" : "hrs"}`;
      }
      return `${toTeluguGhatiDigits("30-59", isDPEng)} ${te ? "ఘ" : "gh"}`;
    }
    case 14: // భుక్తి
      return formatBhukti("0° 59′ 08″", bhuktiMode, settings, 14);
    case 15: // పండుగలు
      if (eff.festivalFormat === "plain") {
        return te ? "ఉగాది, వసంత నవరాత్రులు" : "Ugadi, Vasanta Navaratri";
      }
      return te ? "🎉 ఉగాది, వసంత నవరాత్రులు" : "🎉 Ugadi, Vasanta Navaratri";
    case 16: // దుర్ముహూర్తం
      return formatInauspiciousRange("06:00 AM to 09:00 PM", settings, te, 16, "06:00");
    case 17: // రాహుకాలం
      return formatInauspiciousRange("06:00 AM to 09:00 PM", settings, te, 17, "06:00");
    case 18: // యమగండం
      return formatInauspiciousRange("06:00 AM to 09:00 PM", settings, te, 18, "06:00");
    case 19: // గుళిక
      return formatInauspiciousRange("06:00 AM to 09:00 PM", settings, te, 19, "06:00");
    default:
      return "—";
  }
}

function getColumnFormatOptions(
  idx: number,
  formats: CellFormatSettings,
  te: boolean,
  bhuktiMode: BhuktiMode,
  dinaPramanamMode: DinaPramanamMode,
  updateColFormat: (colIdx: number, updates: Partial<ColumnOverrides>, applyToAll?: boolean) => void,
  setDraftBhuktiMode: (mode: BhuktiMode) => void,
  setDraftDinaPramanamMode: (mode: DinaPramanamMode) => void,
): {
  currentValue: string;
  options: { val: string; label: string }[];
  onChange: (val: string) => void;
} {
  const eff = getEffectiveCellFormats(formats, idx);

  switch (idx) {
    case 0: // సూ.ఉ
    case 1: { // సూ.అ
      const isSunset = idx === 1;
      const isEng = (eff.timeNumerals ?? eff.numerals) === "english";
      const currentCombo = `${eff.sunriseFormat}_${isEng ? "english" : "telugu"}`;
      return {
        currentValue: currentCombo,
        options: [
          {
            val: "telugu_english",
            label: isSunset
              ? (te ? "సా 6:17 (ఇంగ్లీష్ అంకెలు + సా)" : "6:17 PM (Telugu / English digits)")
              : (te ? "ఉ 6:00 (ఇంగ్లీష్ అంకెలు + ఉ)" : "6:00 AM (Telugu / English digits)"),
          },
          {
            val: "telugu_telugu",
            label: isSunset
              ? (te ? "సా ౬:౧౭ (తెలుగు అంకెలు + సా)" : "6:17 PM (Telugu digits)")
              : (te ? "ఉ ౬:౦౦ (తెలుగు అంకెలు + ఉ)" : "6:00 AM (Telugu digits)"),
          },
          {
            val: "clock12_plain_english",
            label: isSunset
              ? (te ? "6:17 (కేవలం సమయం / No tag line, No AM/PM - English)" : "6:17 (Plain 12h - English)")
              : (te ? "6:00 (కేవలం సమయం / No tag line, No AM/PM - English)" : "6:00 (Plain 12h - English)"),
          },
          {
            val: "clock12_plain_telugu",
            label: isSunset
              ? (te ? "౬:౧౭ (కేవలం సమయం / No tag line, No AM/PM - Telugu)" : "౬:౧౭ (Plain 12h - Telugu)")
              : (te ? "౬:౦౦ (కేవలం సమయం / No tag line, No AM/PM - Telugu)" : "౬:౦౦ (Plain 12h - Telugu)"),
          },
          {
            val: "clock12_english",
            label: isSunset ? "6:17 PM (12 గంటలు AM/PM - English)" : "6:00 AM (12 గంటలు AM/PM - English)",
          },
          {
            val: "clock12_telugu",
            label: isSunset ? "౬:౧౭ PM (12 గంటలు AM/PM - Telugu)" : "౬:౦౦ AM (12 గంటలు AM/PM - Telugu)",
          },
          {
            val: "clock24_english",
            label: isSunset ? "18:17 (24 గంటలు - English)" : "06:00 (24 గంటలు - English)",
          },
          {
            val: "clock24_telugu",
            label: isSunset ? "౧౮:౧౭ (24 గంటలు - Telugu)" : "౦౬:౦౦ (24 గంటలు - Telugu)",
          },
        ],
        onChange: (val) => {
          if (val === "telugu_english") {
            updateColFormat(idx, { sunriseFormat: "telugu", numerals: "english", timeNumerals: "english" });
          } else if (val === "telugu_telugu") {
            updateColFormat(idx, { sunriseFormat: "telugu", numerals: "telugu", timeNumerals: "telugu" });
          } else if (val === "clock12_plain_english") {
            updateColFormat(idx, { sunriseFormat: "clock12_plain", numerals: "english", timeNumerals: "english" });
          } else if (val === "clock12_plain_telugu") {
            updateColFormat(idx, { sunriseFormat: "clock12_plain", numerals: "telugu", timeNumerals: "telugu" });
          } else if (val === "clock12_english") {
            updateColFormat(idx, { sunriseFormat: "clock12", numerals: "english", timeNumerals: "english" });
          } else if (val === "clock12_telugu") {
            updateColFormat(idx, { sunriseFormat: "clock12", numerals: "telugu", timeNumerals: "telugu" });
          } else if (val === "clock24_english") {
            updateColFormat(idx, { sunriseFormat: "clock24", numerals: "english", timeNumerals: "english" });
          } else if (val === "clock24_telugu") {
            updateColFormat(idx, { sunriseFormat: "clock24", numerals: "telugu", timeNumerals: "telugu" });
          }
        },
      };
    }
    case 2: // ఇం.తే
      return {
        currentValue: eff.dateFormat,
        options: [
          { val: "short", label: "22-03-2027 (ఇంగ్లీష్ అంకెలు)" },
          { val: "short_te", label: "౨౨-౦౩-౨౦౨౭ (తెలుగు అంకెలు)" },
          { val: "numeric_hyphen", label: "22 - 03 - 2027" },
          { val: "numeric_hyphen_te", label: "౨౨ - ౦౩ - ౨౦౨౭" },
          { val: "telugu_long", label: "౨౨ మార్చి, ౨౦౨౭" },
          { val: "english_long", label: "22 march 2027" },
          { val: "day_month", label: te ? "౨౨ మార్చి" : "22 Mar" },
        ],
        onChange: (val) => {
          if (val === "short") {
            updateColFormat(idx, { dateFormat: "short", numerals: "english" });
          } else if (val === "short_te") {
            updateColFormat(idx, { dateFormat: "short_te", numerals: "telugu" });
          } else if (val === "numeric_hyphen") {
            updateColFormat(idx, { dateFormat: "numeric_hyphen", numerals: "english" });
          } else if (val === "numeric_hyphen_te") {
            updateColFormat(idx, { dateFormat: "numeric_hyphen_te", numerals: "telugu" });
          } else if (val === "english_long") {
            updateColFormat(idx, { dateFormat: "english_long", numerals: "english" });
          } else if (val === "telugu_long") {
            updateColFormat(idx, { dateFormat: "telugu_long", numerals: "telugu" });
          } else {
            updateColFormat(idx, { dateFormat: val as any });
          }
        },
      };
    case 3: // శ.తే
      return {
        currentValue: eff.shakaFormat,
        options: [
          { val: "telugu", label: "౨౨ (తెలుగు)" },
          { val: "english", label: "22 (English)" },
          { val: "telugu_label", label: "శక ౨౨" },
          { val: "english_label", label: "Shaka 22" },
        ],
        onChange: (val) => {
          if (val === "english" || val === "english_label") {
            updateColFormat(idx, { shakaFormat: val as any, numerals: "english" });
          } else {
            updateColFormat(idx, { shakaFormat: val as any, numerals: "telugu" });
          }
        },
      };
    case 4: // గ్ర.ప్ర
      return {
        currentValue: eff.grahaNameFormat,
        options: [
          { val: "short", label: te ? "బుధ (సంక్షిప్త)" : "Me (Short)" },
          { val: "first_letter", label: te ? "బు (మొదటి అక్షరం)" : "B (First letter)" },
          { val: "full", label: te ? "బుధుడు (పూర్తి పేరు)" : "Mercury (Full)" },
        ],
        onChange: (val) => updateColFormat(idx, { grahaNameFormat: val as any }),
      };
    case 5: // వారం
      return {
        currentValue: eff.varaFormat,
        options: [
          { val: "full", label: te ? "సోమవారం (పూర్తి)" : "Monday (Full)" },
          { val: "short", label: te ? "సోమ (సంక్షిప్త)" : "Mon (Short)" },
        ],
        onChange: (val) => updateColFormat(idx, { varaFormat: val as any }),
      };
    case 6: // తిథి
    case 7: // నక్షత్రం
    case 8: // యోగం
    case 9: { // కరణం
      const isAngaTimeEng = (eff.timeNumerals ?? eff.numerals) === "english";
      const isAngaGhatiEng = (eff.ghatiNumerals ?? eff.numerals) === "english";
      const currentCombo =
        eff.angaFormat === "name_only"
          ? "name_only"
          : eff.angaFormat === "clock12_plain"
            ? `clock12_plain_${isAngaTimeEng ? "english" : "telugu"}`
            : eff.angaFormat === "ghatis_only"
              ? `ghatis_only_${isAngaGhatiEng ? "english" : "telugu"}`
              : eff.angaFormat === "ghatis_ku"
                ? `ghatis_ku_${isAngaGhatiEng ? "english" : "telugu"}`
                : eff.angaFormat === "clock_telugu"
                  ? `clock_telugu_${isAngaTimeEng ? "english" : "telugu"}`
                  : eff.angaFormat === "clock12"
                    ? "clock12"
                    : `traditional_${isAngaGhatiEng ? "english" : "telugu"}_${isAngaTimeEng ? "english" : "telugu"}`;
      return {
        currentValue: currentCombo,
        options: [
          { val: "traditional_telugu_english", label: "౨౫-౧౯ సా 4:14కు (తెలుగు ఘటీ + ఇంగ్లీష్ సమయం)" },
          { val: "traditional_telugu_telugu", label: "౨౫-౧౯ సా ౪:౧౪కు (తెలుగు ఘటీ + తెలుగు సమయం)" },
          { val: "traditional_english_english", label: "25-19 సా 4:14కు (ఇంగ్లీష్ ఘటీ + ఇంగ్లీష్ సమయం)" },
          { val: "traditional_english_telugu", label: "25-19 సా ౪:౧౪కు (ఇంగ్లీష్ ఘటీ + తెలుగు సమయం)" },
          { val: "clock12_plain_english", label: "4:14 (కేవలం సమయం / No tag line, No AM/PM - English)" },
          { val: "clock12_plain_telugu", label: "౪:౧౪ (కేవలం సమయం / No tag line, No AM/PM - Telugu)" },
          { val: "ghatis_only_telugu", label: "౨౫-౧౯ (ఘటీ మాత్రమే - తెలుగు)" },
          { val: "ghatis_only_english", label: "25-19 (ఘటీ మాత్రమే - ఇంగ్లీష్)" },
          { val: "ghatis_ku_telugu", label: "౨౫-౧౯ కు (తెలుగు అంకెలు)" },
          { val: "ghatis_ku_english", label: "25-19 కు (ఇంగ్లీష్ అంకెలు)" },
          { val: "clock_telugu_english", label: "సా 4:14కు (సమయం మాత్రమే - ఇంగ్లీష్)" },
          { val: "clock_telugu_telugu", label: "సా ౪:౧౪కు (సమయం మాత్రమే - తెలుగు)" },
          { val: "clock12", label: "6:00 AM (12 గంటలు)" },
          { val: "name_only", label: te ? "పేరు మాత్రమే" : "Name only" },
        ],
        onChange: (val) => {
          if (val === "name_only") {
            updateColFormat(idx, { angaFormat: "name_only" });
          } else if (val === "clock12_plain_english") {
            updateColFormat(idx, { angaFormat: "clock12_plain", timeNumerals: "english", numerals: "english" });
          } else if (val === "clock12_plain_telugu") {
            updateColFormat(idx, { angaFormat: "clock12_plain", timeNumerals: "telugu", numerals: "telugu" });
          } else if (val === "traditional_telugu_english") {
            updateColFormat(idx, { angaFormat: "traditional", ghatiNumerals: "telugu", timeNumerals: "english", numerals: "telugu" });
          } else if (val === "traditional_telugu_telugu") {
            updateColFormat(idx, { angaFormat: "traditional", ghatiNumerals: "telugu", timeNumerals: "telugu", numerals: "telugu" });
          } else if (val === "traditional_english_english") {
            updateColFormat(idx, { angaFormat: "traditional", ghatiNumerals: "english", timeNumerals: "english", numerals: "english" });
          } else if (val === "traditional_english_telugu") {
            updateColFormat(idx, { angaFormat: "traditional", ghatiNumerals: "english", timeNumerals: "telugu", numerals: "english" });
          } else if (val === "ghatis_only_telugu") {
            updateColFormat(idx, { angaFormat: "ghatis_only", ghatiNumerals: "telugu", numerals: "telugu" });
          } else if (val === "ghatis_only_english") {
            updateColFormat(idx, { angaFormat: "ghatis_only", ghatiNumerals: "english", numerals: "english" });
          } else if (val === "ghatis_ku_telugu") {
            updateColFormat(idx, { angaFormat: "ghatis_ku", ghatiNumerals: "telugu", numerals: "telugu" });
          } else if (val === "ghatis_ku_english") {
            updateColFormat(idx, { angaFormat: "ghatis_ku", ghatiNumerals: "english", numerals: "english" });
          } else if (val === "clock_telugu_english") {
            updateColFormat(idx, { angaFormat: "clock_telugu", timeNumerals: "english" });
          } else if (val === "clock_telugu_telugu") {
            updateColFormat(idx, { angaFormat: "clock_telugu", timeNumerals: "telugu" });
          } else if (val === "clock12") {
            updateColFormat(idx, { angaFormat: "clock12" });
          }
        },
      };
    }
    case 10: // వర్జ్యం / అమృతం (Merged Column)
      return {
        currentValue: eff.inauspiciousFormat,
        options: [
          { val: "telugu_la", label: te ? "అమృ ఉ 7:09 ల 8:39కు ('ల' శైలి)" : "Amrita 07:09 to 08:39 ('la' style)" },
          { val: "telugu_hyphen", label: te ? "అమృ ఉ 7:09 - 8:39కు (హైఫన్)" : "Amrita 07:09 - 08:39 (Hyphen)" },
          { val: "telugu_range", label: te ? "అమృ ఉ 7:09 నుండి 8:39 వరకు" : "Amrita 07:09 to 08:39 (Range)" },
          { val: "clock12", label: "07:09 AM to 08:39 AM (12h)" },
          { val: "clock24", label: "07:09 - 08:39 (24h)" },
          { val: "ghatis", label: te ? "౦౨-౫౪ - ౦౬-౨౯ ఘ (ఘటీలు)" : "Ghatis" },
        ],
        onChange: (val) => updateColFormat(idx, { inauspiciousFormat: val as any }),
      };
    case 11: // పాతాలు
      return {
        currentValue: eff.pataluFormat,
        options: [
          { val: "telugu_full", label: te ? "ప 09:33 మధ్య: ప 10:40 అంత్యం: ప 12:47" : "Start: 09:33 Mid: 10:40 End: 12:47" },
          { val: "clock12_full", label: te ? "08:33 AM, మధ్య: 10:40 AM, అంత్యం: 12:47 PM" : "08:33 AM, Mid: 10:40 AM, End: 12:47 PM" },
          { val: "arrows", label: "09:33 → 10:40 → 12:47" },
          { val: "mid_only", label: te ? "మధ్య: ప 10:40" : "Mid: 10:40 AM" },
          { val: "name_only", label: te ? "వైధృతి పాత (పేరు మాత్రమే)" : "Name only" },
        ],
        onChange: (val) => updateColFormat(idx, { pataluFormat: val as any }),
      };
    case 12: // గ్రహ సంచారం
      return {
        currentValue: eff.grahaSancharamFormat,
        options: [
          { val: "telugu_dms", label: "శతభిష 1 బుధ ప 10.05 310°00'00\"" },
          { val: "telugu_nodms", label: "శతభిష 1 బుధ ప 10.05" },
          { val: "clock_dms", label: "శతభిష 1 బుధ 10.05 AM 310°00'00\"" },
          { val: "clock_nodms", label: "శతభిష 1 బుధ 10.05 AM" },
        ],
        onChange: (val) => updateColFormat(idx, { grahaSancharamFormat: val as any }),
      };
    case 13: { // దిన ప్రమాణం
      const isDPEng = eff.ghatiNumerals === "english";
      const isTimeEng = eff.timeNumerals === "english";
      const isHours = eff.dinaPramanamFormat === "hours_min" || eff.dinaPramanamFormat === "hours_decimal";
      const currentCombo = isHours
        ? `${eff.dinaPramanamFormat}_${isTimeEng ? "english" : "telugu"}`
        : `${eff.dinaPramanamFormat}_${isDPEng ? "english" : "telugu"}`;
      return {
        currentValue: currentCombo,
        options: [
          { val: "ghatis_hyphen_telugu", label: "ఘటీ-విఘటీ (౩౦-౫౯ ఘ - తెలుగు)" },
          { val: "ghatis_hyphen_english", label: "Ghati-Vighati (30-59 gh - English)" },
          { val: "hours_min_telugu", label: "గంటలు-నిమిషాలు (౧౨:౨౪ - తెలుగు)" },
          { val: "hours_min_english", label: "Hours-Minutes (12:24 hrs - English)" },
          { val: "ghatis_decimal_telugu", label: "దశాంశ ఘటీలు (౩౦.౯౮ ఘ - తెలుగు)" },
          { val: "ghatis_decimal_english", label: "Decimal Ghatis (30.98 gh - English)" },
          { val: "hours_decimal_telugu", label: "దశాంశ గంటలు (౧౨.౪౦ గం - తెలుగు)" },
          { val: "hours_decimal_english", label: "Decimal Hours (12.40 hrs - English)" },
        ],
        onChange: (val) => {
          if (val === "ghatis_hyphen_telugu") {
            updateColFormat(idx, { dinaPramanamFormat: "ghatis_hyphen", numerals: "telugu", ghatiNumerals: "telugu" });
            setDraftDinaPramanamMode("gadiyalu");
          } else if (val === "ghatis_hyphen_english") {
            updateColFormat(idx, { dinaPramanamFormat: "ghatis_hyphen", numerals: "english", ghatiNumerals: "english" });
            setDraftDinaPramanamMode("gadiyalu");
          } else if (val === "hours_min_telugu") {
            updateColFormat(idx, { dinaPramanamFormat: "hours_min", numerals: "telugu", timeNumerals: "telugu" });
            setDraftDinaPramanamMode("hrs");
          } else if (val === "hours_min_english") {
            updateColFormat(idx, { dinaPramanamFormat: "hours_min", numerals: "english", timeNumerals: "english" });
            setDraftDinaPramanamMode("hrs");
          } else if (val === "ghatis_decimal_telugu") {
            updateColFormat(idx, { dinaPramanamFormat: "ghatis_decimal", numerals: "telugu", ghatiNumerals: "telugu" });
            setDraftDinaPramanamMode("gadiyalu");
          } else if (val === "ghatis_decimal_english") {
            updateColFormat(idx, { dinaPramanamFormat: "ghatis_decimal", numerals: "english", ghatiNumerals: "english" });
            setDraftDinaPramanamMode("gadiyalu");
          } else if (val === "hours_decimal_telugu") {
            updateColFormat(idx, { dinaPramanamFormat: "hours_decimal", numerals: "telugu" });
            setDraftDinaPramanamMode("hrs");
          } else if (val === "hours_decimal_english") {
            updateColFormat(idx, { dinaPramanamFormat: "hours_decimal", numerals: "english" });
            setDraftDinaPramanamMode("hrs");
          }
        },
      };
    }
    case 14: // భుక్తి
      return {
        currentValue: eff.numerals,
        options: [
          { val: "telugu", label: bhuktiMode === "dms" ? "౦° ౫౯′ ౦౮″ (తెలుగు అంకెలు)" : "౦.౯౮౫౬° (తెలుగు అంకెలు)" },
          { val: "english", label: bhuktiMode === "dms" ? "0° 59′ 08″ (English)" : "0.9856° (English)" },
        ],
        onChange: (val) => updateColFormat(idx, { numerals: val as any }),
      };
    case 15: // పండుగలు
      return {
        currentValue: eff.festivalFormat,
        options: [
          { val: "with_icon", label: "తెలుగు (పండుగ పేర్లు 🪔)" },
          { val: "simple", label: "English (Festival Names)" },
        ],
        onChange: (val) => updateColFormat(idx, { festivalFormat: val as any }),
      };
    case 16: // దుర్ముహూర్తం
    case 17: // రాహుకాలం
    case 18: // యమగండం
    case 19: // గుళిక
      return {
        currentValue: eff.inauspiciousFormat,
        options: [
          { val: "telugu_la", label: "ఉ 6:00 ల 9:00 కు ('ల' శైలి)" },
          { val: "clock12_plain", label: te ? "6:00 ల 9:00కు (కేవలం సమయం / No AM/PM)" : "6:00 to 9:00 (Plain 12h - No AM/PM)" },
          { val: "clock12", label: "6:00 AM to 9:00 PM" },
          { val: "telugu_hyphen", label: "ఉ 6:00 - 9:00కు" },
          { val: "telugu_range", label: "ఉ 6:00 నుండి 9:00 వరకు" },
          { val: "clock24", label: "06:00 - 21:00 (24 గంటలు)" },
        ],
        onChange: (val) => updateColFormat(idx, { inauspiciousFormat: val as any }),
      };
    default:
      return {
        currentValue: "",
        options: [],
        onChange: () => {},
      };
  }
}

function formatAuspiciousList(
  data: PanchangData,
  key: "varjyam" | "amrita",
  settings: CellFormatSettings,
  te: boolean,
  colIdx?: number,
  sunrise?: string | null,
): string {
  const events = extractPanchangaEvents(data);
  const filtered = events.filter((e) => e.type === key);
  if (filtered.length > 0) {
    const eff = getEffectiveCellFormats(settings, colIdx);
    const style = eff.inauspiciousFormat;
    return filtered
      .map((e) => {
        const sP = parseClockParts(e.startTime);
        const eP = parseClockParts(e.endTime);
        if (!sP || !eP) return `${e.startTime} - ${e.endTime}`;
        const isEng = (eff.timeNumerals ?? eff.numerals) === "english";

        if (style === "clock24") {
          const s24 = toTeluguDigits(`${String(sP.h24).padStart(2, "0")}:${sP.mins}`, isEng);
          const e24 = toTeluguDigits(`${String(eP.h24).padStart(2, "0")}:${eP.mins}`, isEng);
          return `${s24} - ${e24}`;
        }
        if (style === "clock12_plain") {
          const s12 = toTeluguDigits(`${String(sP.h12).padStart(2, "0")}:${sP.mins}`, isEng);
          const e12 = toTeluguDigits(`${String(eP.h12).padStart(2, "0")}:${eP.mins}`, isEng);
          return te ? `${s12} ల ${e12}కు` : `${s12} to ${e12}`;
        }
        if (style === "clock12" || !te) {
          const s12 = toTeluguDigits(`${String(sP.h12).padStart(2, "0")}:${sP.mins}`, isEng);
          const e12 = toTeluguDigits(`${String(eP.h12).padStart(2, "0")}:${eP.mins}`, isEng);
          return `${s12} ${sP.ampm} to ${e12} ${eP.ampm}`;
        }
        const per = getTeluguPeriod(sP.h24, parseInt(sP.mins, 10), sunrise || data.sunrise);
        const t1 = toTeluguDigits(`${String(sP.h12).padStart(2, "0")}:${sP.mins}`, isEng);
        const t2 = toTeluguDigits(`${String(eP.h12).padStart(2, "0")}:${eP.mins}`, isEng);

        if (style === "telugu_hyphen") return `${per.short} ${t1} - ${t2}కు`;
        if (style === "telugu_range") return `${per.short} ${t1} నుండి ${t2} వరకు`;
        // Default "telugu_la": "ఉ 6:00 ల 9:00 కు"
        return `${per.short} ${t1} ల ${t2} కు`;
      })
      .join(", ");
  }

  if (!data.auspicious?.length) return "—";
  const items = data.auspicious
    .map((x) => x[key])
    .filter((v): v is string => Boolean(v && v !== "N/A"));
  if (!items.length) return "—";
  return items.map((raw) => formatInauspiciousRange(raw, settings, te, colIdx, sunrise || data.sunrise)).join(", ");
}

function formatEventClockTelugu(time24: string, sunrise?: string | null): string {
  const [hRaw, mRaw] = time24.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw ?? "0");
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  const period = getTeluguPeriod(h, m, sunrise).short;
  const h12 = h % 12 || 12;
  return `${period} ${h12}.${String(m).padStart(2, "0")}`;
}

const PLANET_FIRST_LETTER_TE: Record<string, string> = {
  Ravi: "ర",
  Sun: "ర",
  Chandra: "చ",
  Moon: "చ",
  Kuja: "కు",
  Mangala: "కు",
  Mars: "కు",
  Budha: "బు",
  Mercury: "బు",
  Guru: "గు",
  Jupiter: "గు",
  Shukra: "శు",
  Venus: "శు",
  Shani: "శ",
  Saturn: "శ",
  Rahu: "రా",
  Ketu: "కే",
  Uranus: "యు",
  Neptune: "నె",
  Pluto: "ప్లూ",
};

const PLANET_SHORT_TE: Record<string, string> = {
  Ravi: "రవి",
  Sun: "రవి",
  Chandra: "చం",
  Moon: "చం",
  Kuja: "కు",
  Mangala: "కు",
  Mars: "కు",
  Budha: "బుధ",
  Mercury: "బుధ",
  Guru: "గురు",
  Jupiter: "గురు",
  Shukra: "శుక్ర",
  Venus: "శుక్ర",
  Shani: "శని",
  Saturn: "శని",
  Rahu: "రాహు",
  Ketu: "కేతు",
  Uranus: "యు",
  Neptune: "నె",
  Pluto: "ప్లూ",
};

const PLANET_FIRST_LETTER_EN: Record<string, string> = {
  Ravi: "R",
  Sun: "S",
  Chandra: "C",
  Moon: "M",
  Kuja: "K",
  Mangala: "M",
  Mars: "Ma",
  Budha: "B",
  Mercury: "Me",
  Guru: "G",
  Jupiter: "J",
  Shukra: "Sh",
  Venus: "V",
  Shani: "Sa",
  Saturn: "Sa",
  Rahu: "Ra",
  Ketu: "Ke",
  Uranus: "U",
  Neptune: "N",
  Pluto: "P",
};

const PLANET_SHORT_EN: Record<string, string> = {
  Ravi: "Su",
  Sun: "Su",
  Chandra: "Mo",
  Moon: "Mo",
  Kuja: "Ma",
  Mangala: "Ma",
  Mars: "Ma",
  Budha: "Me",
  Mercury: "Me",
  Guru: "Ju",
  Jupiter: "Ju",
  Shukra: "Ve",
  Venus: "Ve",
  Shani: "Sa",
  Saturn: "Sa",
  Rahu: "Ra",
  Ketu: "Ke",
  Uranus: "Ur",
  Neptune: "Ne",
  Pluto: "Pl",
};

function formatPlanetName(
  planetKey: string,
  style: GrahaNameStyle,
  translatePlanet: (name: string) => string,
  te: boolean,
): string {
  if (style === "first_letter") {
    if (te) return PLANET_FIRST_LETTER_TE[planetKey] ?? translatePlanet(planetKey).charAt(0);
    return PLANET_FIRST_LETTER_EN[planetKey] ?? planetKey.charAt(0);
  }
  if (style === "short") {
    if (te) return PLANET_SHORT_TE[planetKey] ?? PLANET_FIRST_LETTER_TE[planetKey] ?? translatePlanet(planetKey);
    return PLANET_SHORT_EN[planetKey] ?? planetKey.slice(0, 2);
  }
  return translatePlanet(planetKey);
}

function formatGrahaPravesham(
  data: PanchangData,
  scope: GrahaEventScope,
  selectedPlanets: Set<string>,
  queryDate: string,
  translatePlanet: (name: string) => string,
  style: GrahaNameStyle = "full",
  te = true,
): string {
  const events = data.planetary_transits?.events ?? [];
  const filtered = events.filter((e) => {
    if (!selectedPlanets.has(e.planet)) return false;
    if (e.kind === "ingress" && e.calendar_date && !e.calendar_date.startsWith(queryDate)) return false;
    if (scope === "ingress") return e.kind === "ingress";
    if (scope === "crossings") return e.kind !== "ingress";
    return ["ingress", "nakshatra", "pada"].includes(e.kind);
  });
  if (!filtered.length) return "—";
  const uniq = Array.from(new Set(filtered.map((e) => formatPlanetName(e.planet, style, translatePlanet, te))));
  return uniq.join(", ");
}

function formatGrahaSancharam(
  data: PanchangData,
  mode: GrahaMode,
  scope: GrahaEventScope,
  selectedPlanets: Set<string>,
  queryDate: string,
  translatePlanet: (name: string) => string,
  dn: (category: string, value: string | null | undefined) => string,
  style: GrahaSancharamStyle = "telugu_dms",
): string {
  const events = data.planetary_transits?.events ?? [];
  const chosenMode: GrahaMode = mode === "both" ? "nirayana" : mode;

  const filtered = events.filter((e) => {
    if (!selectedPlanets.has(e.planet)) return false;
    if (e.kind === "ingress" && e.calendar_date && !e.calendar_date.startsWith(queryDate)) return false;
    if (scope === "ingress") return e.kind === "ingress";
    if (scope === "crossings") return e.kind !== "ingress";
    return ["ingress", "nakshatra", "pada"].includes(e.kind);
  });

  if (!filtered.length) return "—";

  const sorted = [...filtered].sort((a, b) => {
    const toMins = (t: string) => {
      const [h = "0", m = "0"] = t.split(":");
      return Number(h) * 60 + Number(m);
    };
    return toMins(a.time) - toMins(b.time);
  });
  const lastByPlanet = new Map<string, (typeof sorted)[number]>();
  for (const e of sorted) {
    lastByPlanet.set(e.planet, e);
  }
  const top = Array.from(lastByPlanet.values()).sort((a, b) => {
    const toMins = (t: string) => {
      const [h = "0", m = "0"] = t.split(":");
      return Number(h) * 60 + Number(m);
    };
    return toMins(a.time) - toMins(b.time);
  });

  const pickDms = (e: (typeof top)[number], m: "sidereal" | "nirayana"): string => {
    if (m === "sidereal") return e.sayana_dms ?? String(e.sayana_deg ?? "");
    return e.nirayana_dms ?? String(e.nirayana_deg ?? "");
  };

  const oneMode = (e: (typeof top)[number], m: "sidereal" | "nirayana"): string => {
    const p = translatePlanet(e.planet);
    const tm = style.startsWith("clock") ? formatTime12h(e.time) : formatEventClockTelugu(e.time, data.sunrise);
    const nakRaw = m === "sidereal" ? (e.sayana_nakshatra ?? e.sayana_rashi ?? "—") : (e.nirayana_nakshatra ?? e.nakshatra ?? "—");
    const nak = nakRaw === "—" ? "—" : dn("nakshatra", nakRaw);
    const pada = m === "sidereal" ? (e.sayana_pada ?? "—") : (e.nirayana_pada ?? e.pada ?? "—");
    const rasiRaw = m === "sidereal" ? (e.sayana_rashi ?? "—") : (e.nirayana_rashi ?? "—");
    const rasi = rasiRaw === "—" ? "—" : dn("rashi", rasiRaw);
    const deg = pickDms(e, m);
    const degStr = style.endsWith("nodms") ? "" : ` ${deg}`;
    if (e.kind === "ingress") {
      return `${nak} ${pada} ${rasi} ${p} ${tm}${degStr}`.trim();
    }
    return `${nak} ${pada} ${p} ${tm}${degStr}`.trim();
  };

  return top
    .map((e) => {
      if (chosenMode === "sidereal") return oneMode(e, "sidereal");
      if (chosenMode === "nirayana") return oneMode(e, "nirayana");
      return `S:${oneMode(e, "sidereal")} / N:${oneMode(e, "nirayana")}`;
    })
    .join("\n");
}

function formatBhukti(
  value: string | null | undefined,
  mode: BhuktiMode,
  settings?: CellFormatSettings,
  colIdx = 14,
): string {
  const raw = value?.trim();
  if (!raw) return "—";
  const eff = settings ? getEffectiveCellFormats(settings, colIdx) : undefined;
  const isEng = eff?.numerals === "english";

  let formatted = raw;
  if (mode === "decimal") {
    const m = raw.match(/(-?\d+)\D+(\d+)\D+(\d+(?:\.\d+)?)/);
    if (m) {
      const d = Number(m[1]);
      const mm = Number(m[2]);
      const ss = Number(m[3]);
      if (Number.isFinite(d) && Number.isFinite(mm) && Number.isFinite(ss)) {
        const sign = d < 0 ? -1 : 1;
        const dec = sign * (Math.abs(d) + mm / 60 + ss / 3600);
        formatted = `${dec.toFixed(6)}°`;
      }
    }
  }
  return toTeluguDigits(formatted, isEng);
}

import { Suspense } from "react";

export type HeadingLayoutMode = "separate" | "single" | "combine_1_2" | "combine_2_3";

function formatHeadingLines(
  lines: string[],
  visibility: boolean[],
  mode: HeadingLayoutMode,
  sep = "   |   "
): string[] {
  const [l1, l2, l3] = lines;
  const [v1, v2, v3] = visibility;

  const item1 = v1 && l1 ? l1 : "";
  const item2 = v2 && l2 ? l2 : "";
  const item3 = v3 && l3 ? l3 : "";

  if (mode === "single") {
    const combined = [item1, item2, item3].filter(Boolean).join(sep);
    return combined ? [combined] : [];
  }

  if (mode === "combine_1_2") {
    const row1 = [item1, item2].filter(Boolean).join(sep);
    const result: string[] = [];
    if (row1) result.push(row1);
    if (item3) result.push(item3);
    return result;
  }

  if (mode === "combine_2_3") {
    const row2 = [item2, item3].filter(Boolean).join(sep);
    const result: string[] = [];
    if (item1) result.push(item1);
    if (row2) result.push(row2);
    return result;
  }

  const result: string[] = [];
  if (item1) result.push(item1);
  if (item2) result.push(item2);
  if (item3) result.push(item3);
  return result;
}

export default function PanchangTablePage() {
  return (
    <ErrorBoundary fallbackTitle="Panchang Table Page Error">
      <Suspense>
        <PanchangTablePageContent />
      </Suspense>
    </ErrorBoundary>
  );
}

function PanchangTablePageContent() {
  const t = useTranslations("PanchangTable");
  const te = useLocale() === "te";
  const dn = useDataName();
  const numerals = useNumeralMap();
  const calEng = numerals.calendar === "english";
  const basisWord = (b: MonthBasis) => b === "whole_year" ? (te ? "సంవత్సరం మొత్తం" : "Whole Year") : b === "lunar" ? (te ? "చాంద్రమాన" : "Lunar") : b === "saura" ? (te ? "సౌరమానం" : "Solar") : (te ? "ఇంగ్లీష్" : "English");
  const translatePlanet = useCallback((name: string) => dn("planet", name), [dn]);

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const searchParams = useSearchParams();
  const oneOf = <T extends string>(v: string | null, allowed: readonly T[], fallback: T): T =>
    (allowed as readonly string[]).includes(v ?? "") ? (v as T) : fallback;

  const [anchorDate, setAnchorDate] = useState<string>(() => searchParams.get("anchor") || clampToCoverage(todayIso()));
  const [monthBasis, setMonthBasis] = useState<MonthBasis>(() => oneOf(searchParams.get("mb"), ["lunar", "saura", "gregorian", "whole_year"], "lunar"));
  const [grahaMode, setGrahaMode] = useState<GrahaMode>(() => oneOf(searchParams.get("gm"), ["sidereal", "nirayana", "both"], "both"));
  const [grahaScope, setGrahaScope] = useState<GrahaEventScope>(() => oneOf(searchParams.get("gs"), ["ingress", "crossings", "both"], "both"));
  const [visibleCols, setVisibleCols] = useState<ColumnVisibility>(() => Array(TOTAL_COLUMNS).fill(true));
  const [columnOrder, setColumnOrder] = useState<number[]>(() => [...DEFAULT_COLUMN_ORDER]);
  const [selectedPlanets, setSelectedPlanets] = useState<Set<string>>(() => new Set(ALL_PLANETS.map((p) => p.key)));
  const [bhuktiMode, setBhuktiMode] = useState<BhuktiMode>(() => oneOf(searchParams.get("bh"), ["dms", "decimal"], "dms"));
  const [dinaPramanamMode, setDinaPramanamMode] = useState<DinaPramanamMode>(() => oneOf(searchParams.get("dp"), ["gadiyalu", "hrs"], "gadiyalu"));

  const [sharedLocId, setSharedLocId] = usePanchangLocationId();
  const [sharedCustomLoc] = usePanchangCustomLocation();

  const [locationPresetId, setLocationPresetId] = useState(() => searchParams.get("loc") || sharedLocId || "rajahmundry");
  const [customLat, setCustomLat] = useState(() => searchParams.get("lat") || sharedCustomLoc.lat || "17.0005");
  const [customLon, setCustomLon] = useState(() => searchParams.get("lon") || sharedCustomLoc.lon || "81.8040");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftMonthBasis, setDraftMonthBasis] = useState<MonthBasis>(monthBasis);
  const [draftGrahaMode, setDraftGrahaMode] = useState<GrahaMode>(grahaMode);
  const [draftGrahaScope, setDraftGrahaScope] = useState<GrahaEventScope>(grahaScope);
  const [draftVisibleCols, setDraftVisibleCols] = useState<ColumnVisibility>(() => Array(TOTAL_COLUMNS).fill(true));
  const [draftColumnOrder, setDraftColumnOrder] = useState<number[]>(() => [...DEFAULT_COLUMN_ORDER]);
  const [metaLines, setMetaLines] = useState([true, true, true]);
  const [draftMetaLines, setDraftMetaLines] = useState([true, true, true]);
  const [metaLayoutMode, setMetaLayoutMode] = useState<HeadingLayoutMode>("separate");
  const [draftMetaLayoutMode, setDraftMetaLayoutMode] = useState<HeadingLayoutMode>("separate");
  const [draggedColumnIndex, setDraggedColumnIndex] = useState<number | null>(null);
  const [draftSelectedPlanets, setDraftSelectedPlanets] = useState<Set<string>>(() => new Set(ALL_PLANETS.map((p) => p.key)));
  const [draftBhuktiMode, setDraftBhuktiMode] = useState<BhuktiMode>(bhuktiMode);
  const [draftDinaPramanamMode, setDraftDinaPramanamMode] = useState<DinaPramanamMode>(dinaPramanamMode);
  const [draftAnchorDate, setDraftAnchorDate] = useState<string>(anchorDate);

  const [cellFormats, setCellFormats] = useState<CellFormatSettings>(() => ({ ...DEFAULT_CELL_FORMATS }));
  const [draftCellFormats, setDraftCellFormats] = useState<CellFormatSettings>(() => ({ ...DEFAULT_CELL_FORMATS }));
  const [editingCol, setEditingCol] = useState<number | null>(null);

  const [scrollOptions, setScrollOptions] = useState<ScrollOptions>(() => ({ ...DEFAULT_SCROLL_OPTIONS }));
  const [scrollOptionsLoaded, setScrollOptionsLoaded] = useState(false);
  const [scrollOptionsOpen, setScrollOptionsOpen] = useState(false);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const [frozenOffsets, setFrozenOffsets] = useState<number[]>([]);

  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const tableElRef = useRef<HTMLTableElement | null>(null);
  const syncingScrollRef = useRef<"top" | "main" | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pt-scroll-options-v2");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          setScrollOptions((prev) => ({
            ...prev,
            fitColumns: typeof parsed.fitColumns === "boolean" ? parsed.fitColumns : prev.fitColumns,
            mode: parsed.mode === "page" ? "page" : "box",
            height: ["compact", "standard", "tall"].includes(parsed.height) ? parsed.height : prev.height,
            stickyHeader: typeof parsed.stickyHeader === "boolean" ? parsed.stickyHeader : prev.stickyHeader,
            freezeColumns: Number.isInteger(parsed.freezeColumns) && parsed.freezeColumns >= 0 && parsed.freezeColumns <= 4 ? parsed.freezeColumns : prev.freezeColumns,
            topScrollbar: typeof parsed.topScrollbar === "boolean" ? parsed.topScrollbar : prev.topScrollbar,
            showScrollControls: typeof parsed.showScrollControls === "boolean" ? parsed.showScrollControls : prev.showScrollControls,
            autoScrollDir: ["off", "vertical", "horizontal"].includes(parsed.autoScrollDir) ? parsed.autoScrollDir : "off",
            autoScrollSpeed: ["slow", "medium", "fast"].includes(parsed.autoScrollSpeed) ? parsed.autoScrollSpeed : prev.autoScrollSpeed,
          }));
        }
      }
    } catch { /* ignore */ }
    setScrollOptionsLoaded(true);
  }, []);

  useEffect(() => {
    if (!scrollOptionsLoaded) return;
    try {
      localStorage.setItem("pt-scroll-options-v2", JSON.stringify(scrollOptions));
    } catch { /* ignore */ }
  }, [scrollOptions, scrollOptionsLoaded]);

  const applyPreset = useCallback((preset: "traditional" | "standard" | "clock" | "ghatis") => {
    if (preset === "traditional") {
      setDraftCellFormats({
        angaFormat: "traditional",
        karanaFormat: "traditional",
        ghatiNumerals: "telugu",
        timeNumerals: "english",
        sunriseFormat: "telugu",
        inauspiciousFormat: "telugu_la",
        dinaPramanamFormat: "ghatis_hyphen",
        varjyamFormat: "ghatis_clock",
        pataluFormat: "telugu_full",
        numerals: "telugu",
        dateFormat: "telugu_long",
        grahaNameFormat: "full",
        shakaFormat: "telugu",
        varaFormat: "full",
        grahaSancharamFormat: "telugu_dms",
        festivalFormat: "with_icon",
        eventLayoutMode: "chronological",
        colOverrides: {},
      });
    } else if (preset === "standard") {
      setDraftCellFormats({
        angaFormat: "standard",
        karanaFormat: "traditional",
        ghatiNumerals: "english",
        timeNumerals: "english",
        sunriseFormat: "clock12",
        inauspiciousFormat: "clock12",
        dinaPramanamFormat: "ghatis_decimal",
        varjyamFormat: "clock_only",
        pataluFormat: "clock12_full",
        numerals: "english",
        dateFormat: "numeric_hyphen",
        grahaNameFormat: "full",
        shakaFormat: "english",
        varaFormat: "full",
        grahaSancharamFormat: "clock_dms",
        festivalFormat: "plain",
        eventLayoutMode: "chronological",
        colOverrides: {},
      });
    } else if (preset === "clock") {
      setDraftCellFormats({
        angaFormat: "clock12",
        karanaFormat: "clock12",
        ghatiNumerals: "english",
        timeNumerals: "english",
        sunriseFormat: "clock12",
        inauspiciousFormat: "clock12",
        dinaPramanamFormat: "hours_min",
        varjyamFormat: "clock_only",
        pataluFormat: "clock12_full",
        numerals: "english",
        dateFormat: "numeric_hyphen",
        grahaNameFormat: "full",
        shakaFormat: "english",
        varaFormat: "short",
        grahaSancharamFormat: "clock_nodms",
        festivalFormat: "plain",
        eventLayoutMode: "chronological",
        colOverrides: {},
      });
    } else if (preset === "ghatis") {
      setDraftCellFormats({
        angaFormat: "ghatis_only",
        karanaFormat: "traditional",
        ghatiNumerals: "telugu",
        timeNumerals: "english",
        sunriseFormat: "telugu",
        inauspiciousFormat: "ghatis",
        dinaPramanamFormat: "ghatis_hyphen",
        varjyamFormat: "ghatis_only",
        pataluFormat: "telugu_full",
        numerals: "telugu",
        dateFormat: "numeric_hyphen_te",
        grahaNameFormat: "first_letter",
        shakaFormat: "telugu",
        varaFormat: "short",
        grahaSancharamFormat: "telugu_nodms",
        festivalFormat: "with_icon",
        eventLayoutMode: "chronological",
        colOverrides: {},
      });
    }
  }, []);

  const updateColFormat = useCallback((colIdx: number, updates: Partial<ColumnOverrides>, applyToAll = false) => {
    setDraftCellFormats((prev) => {
      if (applyToAll) {
        const next = { ...prev };
        if (updates.angaFormat) next.angaFormat = updates.angaFormat;
        if (updates.sunriseFormat) next.sunriseFormat = updates.sunriseFormat;
        if (updates.inauspiciousFormat) next.inauspiciousFormat = updates.inauspiciousFormat;
        if (updates.dinaPramanamFormat) next.dinaPramanamFormat = updates.dinaPramanamFormat;
        if (updates.dateFormat) next.dateFormat = updates.dateFormat;
        if (updates.numerals) {
          next.numerals = updates.numerals;
          if (!updates.timeNumerals) next.timeNumerals = updates.numerals;
          if (!updates.ghatiNumerals) next.ghatiNumerals = updates.numerals;
        }
        if (updates.timeNumerals) next.timeNumerals = updates.timeNumerals;
        if (updates.ghatiNumerals) next.ghatiNumerals = updates.ghatiNumerals;
        if (updates.grahaNameFormat) next.grahaNameFormat = updates.grahaNameFormat;
        if (updates.shakaFormat) next.shakaFormat = updates.shakaFormat;
        if (updates.varaFormat) next.varaFormat = updates.varaFormat;
        if (updates.pataluFormat) next.pataluFormat = updates.pataluFormat;
        if (updates.grahaSancharamFormat) next.grahaSancharamFormat = updates.grahaSancharamFormat;
        if (updates.festivalFormat) next.festivalFormat = updates.festivalFormat;
        const newOverrides = { ...(next.colOverrides || {}) };
        if (colIdx === 0 || colIdx === 1) {
          newOverrides[0] = { ...(newOverrides[0] || {}), ...updates };
          newOverrides[1] = { ...(newOverrides[1] || {}), ...updates };
        } else if (colIdx >= 6 && colIdx <= 9) {
          for (let i = 6; i <= 9; i++) {
            newOverrides[i] = { ...(newOverrides[i] || {}), ...updates };
          }
        } else if (colIdx >= 16 && colIdx <= 19) {
          for (let i = 16; i <= 19; i++) {
            newOverrides[i] = { ...(newOverrides[i] || {}), ...updates };
          }
        } else {
          delete newOverrides[colIdx];
        }
        return { ...next, colOverrides: newOverrides };
      }
      return {
        ...prev,
        colOverrides: {
          ...(prev.colOverrides || {}),
          [colIdx]: { ...(prev.colOverrides?.[colIdx] || {}), ...updates },
        },
      };
    });
  }, []);

  const spLoc = searchParams.get("loc");
  const spAnchor = searchParams.get("anchor");
  const spMb = searchParams.get("mb");
  const spBh = searchParams.get("bh");
  const spDp = searchParams.get("dp");
  const spLat = searchParams.get("lat");
  const spLon = searchParams.get("lon");

  const lastSyncedUrlLocRef = useRef<string | null>(spLoc);
  const lastSyncedAnchorRef = useRef<string>(anchorDate);
  const lastSyncedMbRef = useRef<string>(monthBasis);
  const lastSyncedBhRef = useRef<string>(bhuktiMode);
  const lastSyncedDpRef = useRef<string>(dinaPramanamMode);
  const lastSyncedLatRef = useRef<string>(customLat);
  const lastSyncedLonRef = useRef<string>(customLon);

  // 1a. Listen to global location changes (from TopNav, other tabs, etc.)
  useEffect(() => {
    const onLocChange = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next && next !== locationPresetId) {
        lastSyncedUrlLocRef.current = next;
        setLocationPresetId(next);
        writeSharedLocationId(next);
        setSharedLocId(next);
      }
    };
    const onCustomLocChange = (e: Event) => {
      const next = (e as CustomEvent<any>).detail;
      if (next) {
        const signed = getSignedCustomCoords(next);
        if (signed.lat && signed.lat !== customLat) setCustomLat(signed.lat);
        if (signed.lon && signed.lon !== customLon) setCustomLon(signed.lon);
      }
    };
    window.addEventListener("pg-location-change", onLocChange);
    window.addEventListener("pg-custom-location-change", onCustomLocChange);
    return () => {
      window.removeEventListener("pg-location-change", onLocChange);
      window.removeEventListener("pg-custom-location-change", onCustomLocChange);
    };
  }, [locationPresetId, setSharedLocId, customLat, customLon]);

  // 1b. Sync from sharedLocId or sharedCustomLoc if changed
  useEffect(() => {
    if (sharedLocId && sharedLocId !== locationPresetId) {
      lastSyncedUrlLocRef.current = sharedLocId;
      setLocationPresetId(sharedLocId);
    }
  }, [sharedLocId, locationPresetId]);

  useEffect(() => {
    if (locationPresetId === "custom" && sharedCustomLoc) {
      const signed = getSignedCustomCoords(sharedCustomLoc);
      if (signed.lat && signed.lat !== customLat) setCustomLat(signed.lat);
      if (signed.lon && signed.lon !== customLon) setCustomLon(signed.lon);
    }
  }, [locationPresetId, sharedCustomLoc, customLat, customLon]);

  // 1c. Sync from URL parameters when changed externally
  useEffect(() => {
    if (spLoc && spLoc !== locationPresetId && spLoc !== lastSyncedUrlLocRef.current) {
      lastSyncedUrlLocRef.current = spLoc;
      setLocationPresetId(spLoc);
      writeSharedLocationId(spLoc);
      setSharedLocId(spLoc);
    }
    if (spAnchor && spAnchor !== anchorDate && spAnchor !== lastSyncedAnchorRef.current) {
      const clamped = clampToCoverage(spAnchor);
      lastSyncedAnchorRef.current = clamped;
      setAnchorDate(clamped);
      setDraftAnchorDate(clamped);
    }
    if (spMb && ["lunar", "saura", "gregorian", "whole_year"].includes(spMb) && spMb !== monthBasis && spMb !== lastSyncedMbRef.current) {
      lastSyncedMbRef.current = spMb;
      setMonthBasis(spMb as MonthBasis);
      setDraftMonthBasis(spMb as MonthBasis);
    }
    if (spBh && ["dms", "decimal"].includes(spBh) && spBh !== bhuktiMode && spBh !== lastSyncedBhRef.current) {
      lastSyncedBhRef.current = spBh;
      setBhuktiMode(spBh as BhuktiMode);
      setDraftBhuktiMode(spBh as BhuktiMode);
    }
    if (spDp && ["gadiyalu", "hrs"].includes(spDp) && spDp !== dinaPramanamMode && spDp !== lastSyncedDpRef.current) {
      lastSyncedDpRef.current = spDp;
      setDinaPramanamMode(spDp as DinaPramanamMode);
      setDraftDinaPramanamMode(spDp as DinaPramanamMode);
    }
    if (spLat && spLat !== customLat && spLat !== lastSyncedLatRef.current) {
      lastSyncedLatRef.current = spLat;
      setCustomLat(spLat);
    }
    if (spLon && spLon !== customLon && spLon !== lastSyncedLonRef.current) {
      lastSyncedLonRef.current = spLon;
      setCustomLon(spLon);
    }
  }, [spLoc, spAnchor, spMb, spBh, spDp, spLat, spLon, locationPresetId, anchorDate, monthBasis, bhuktiMode, dinaPramanamMode, customLat, customLon, setSharedLocId]);

  // 2. Keep browser URL parameters in sync smoothly without overwriting intentional changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    let changed = false;

    if (anchorDate && url.searchParams.get("anchor") !== anchorDate) {
      url.searchParams.set("anchor", anchorDate);
      lastSyncedAnchorRef.current = anchorDate;
      changed = true;
    }
    if (locationPresetId && url.searchParams.get("loc") !== locationPresetId) {
      url.searchParams.set("loc", locationPresetId);
      lastSyncedUrlLocRef.current = locationPresetId;
      changed = true;
    }
    if (bhuktiMode && url.searchParams.get("bh") !== bhuktiMode) {
      url.searchParams.set("bh", bhuktiMode);
      lastSyncedBhRef.current = bhuktiMode;
      changed = true;
    }
    if (dinaPramanamMode && url.searchParams.get("dp") !== dinaPramanamMode) {
      url.searchParams.set("dp", dinaPramanamMode);
      lastSyncedDpRef.current = dinaPramanamMode;
      changed = true;
    }
    if (monthBasis && url.searchParams.get("mb") !== monthBasis) {
      url.searchParams.set("mb", monthBasis);
      lastSyncedMbRef.current = monthBasis;
      changed = true;
    }
    if (locationPresetId === "custom") {
      if (customLat && url.searchParams.get("lat") !== customLat) {
        url.searchParams.set("lat", customLat);
        lastSyncedLatRef.current = customLat;
        changed = true;
      }
      if (customLon && url.searchParams.get("lon") !== customLon) {
        url.searchParams.set("lon", customLon);
        lastSyncedLonRef.current = customLon;
        changed = true;
      }
    } else {
      if (url.searchParams.has("lat")) { url.searchParams.delete("lat"); changed = true; }
      if (url.searchParams.has("lon")) { url.searchParams.delete("lon"); changed = true; }
    }

    if (changed) {
      window.history.replaceState(null, "", url.toString());
    }
  }, [anchorDate, locationPresetId, bhuktiMode, dinaPramanamMode, monthBasis, customLat, customLon]);

  useEffect(() => {
    try {
      const c = localStorage.getItem("pt-visiblecols-v4");
      if (c) {
        const arr = JSON.parse(c);
        if (Array.isArray(arr) && arr.length === TOTAL_COLUMNS) {
          const cols = arr.map(Boolean);
          setVisibleCols(cols); setDraftVisibleCols(cols);
        }
      }
      const savedOrder = localStorage.getItem("pt-column-order-v4");
      if (savedOrder) {
        const parsed = JSON.parse(savedOrder);
        if (Array.isArray(parsed) && parsed.length === TOTAL_COLUMNS && parsed.every((v) => Number.isInteger(v) && v >= 0 && v < TOTAL_COLUMNS) && new Set(parsed).size === TOTAL_COLUMNS) {
          setColumnOrder(parsed); setDraftColumnOrder(parsed);
        }
      }
      const p = localStorage.getItem("pt-planets");
      if (p) {
        const arr = JSON.parse(p);
        if (Array.isArray(arr)) {
          const set = new Set<string>(arr);
          setSelectedPlanets(set); setDraftSelectedPlanets(new Set(set));
        }
      }
      const savedFormats = localStorage.getItem("pt-cell-formats-v4");
      if (savedFormats) {
        const parsed = JSON.parse(savedFormats);
        if (parsed && typeof parsed === "object") {
          setCellFormats((prev) => ({ ...prev, ...parsed }));
          setDraftCellFormats((prev) => ({ ...prev, ...parsed }));
        }
      }
      const savedMetaLines = localStorage.getItem("pt-meta-lines");
      if (savedMetaLines) {
        try {
          const parsed = JSON.parse(savedMetaLines);
          if (Array.isArray(parsed) && parsed.length === 3) {
            setMetaLines(parsed);
            setDraftMetaLines(parsed);
          }
        } catch { /* ignore */ }
      }
      const savedLayout = localStorage.getItem("pt-meta-layout");
      if (savedLayout && ["separate", "single", "combine_1_2", "combine_2_3"].includes(savedLayout)) {
        setMetaLayoutMode(savedLayout as HeadingLayoutMode);
        setDraftMetaLayoutMode(savedLayout as HeadingLayoutMode);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem("pt-visiblecols-v4", JSON.stringify(visibleCols)); } catch { /* ignore */ }
  }, [visibleCols]);
  useEffect(() => {
    try { localStorage.setItem("pt-column-order-v4", JSON.stringify(columnOrder)); } catch { /* ignore */ }
  }, [columnOrder]);
  useEffect(() => {
    try { localStorage.setItem("pt-planets", JSON.stringify(Array.from(selectedPlanets))); } catch { /* ignore */ }
  }, [selectedPlanets]);

  useUrlFilterSync({
    anchor: anchorDate,
    loc: locationPresetId,
    lat: locationPresetId === "custom" ? customLat : null,
    lon: locationPresetId === "custom" ? customLon : null,
    mb: monthBasis === "lunar" ? null : monthBasis,
    gm: grahaMode === "both" ? null : grahaMode,
    gs: grahaScope === "both" ? null : grahaScope,
    bh: bhuktiMode === "dms" ? null : bhuktiMode,
    dp: dinaPramanamMode === "gadiyalu" ? null : dinaPramanamMode,
  });

  const [snapshots, setSnapshots] = useState<DaySnapshot[]>([]);
  const [periodInfo, setPeriodInfo] = useState<PeriodInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [progressText, setProgressText] = useState("");

  useEffect(() => {
    document.title = "Universal Almanac Table - Panchangam";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute("content", "Interactive, data-rich monthly Telugu Panchangam table with precise astronomical calculations.");
    }
  }, []);

  const fetchGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, PanchangData | null>>(new Map());
  const cacheLocationRef = useRef<string>("");

  const loadPeriod = useCallback(() => {
    if (!anchorDate) return;
    const loc = resolvePanchangLocation(locationPresetId, customLat, customLon);
    if (!loc) {
      abortRef.current?.abort();
      fetchGenRef.current += 1;
      setLoading(false);
      setError("Enter valid latitude (−90…90) and longitude (−180…180).");
      setWarning("");
      setProgressText("");
      setPeriodInfo(null);
      setSnapshots([]);
      return;
    }

    const locationKey = `${loc.lat}|${loc.lon}|${loc.location_name}`;
    if (cacheLocationRef.current !== locationKey) {
      cacheLocationRef.current = locationKey;
      cacheRef.current.clear();
    }

    const qs = dailyPanchangSearchParams(loc);
    const ac = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ac;
    const { signal } = ac;

    const myGen = ++fetchGenRef.current;
    setLoading(true);
    setError("");
    setWarning("");
    setProgressText(monthBasis === "whole_year" ? (te ? "శ్రీ ప్లవంగ సంవత్సరం సిద్ధమవుతోంది..." : "Preparing Sri Plavanga Year...") : monthBasis === "lunar" ? "Finding lunar month..." : monthBasis === "saura" ? "Finding solar month..." : "Preparing Gregorian month...");

    const getDay = async (queryDate: string): Promise<PanchangData | null> => {
      if (cacheRef.current.has(queryDate)) return cacheRef.current.get(queryDate) ?? null;
      try {
        const r = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${queryDate}?${qs}`, { signal });
        if (!r.ok) {
          cacheRef.current.set(queryDate, null);
          return null;
        }
        const d = (await r.json()) as PanchangData;
        const valid = d?.vara ? d : null;
        cacheRef.current.set(queryDate, valid);
        return valid;
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        cacheRef.current.set(queryDate, null);
        return null;
      }
    };

    const run = async () => {
      try {
        let startIso = "";
        let endIso = "";
        let label = "";

        if (monthBasis === "whole_year") {
          startIso = "2027-04-07";
          endIso = "2028-03-26";
          label = te ? "శ్రీ ప్లవంగ నామ సంవత్సరం (2027–2028) — పూర్తి సంవత్సరం (355 రోజులు)" : "Sri Plavanga Nama Samvatsaram (2027–2028) — Whole Year (355 days)";
        } else if (monthBasis === "lunar" || monthBasis === "saura") {
          const anchor = await getDay(anchorDate);
          if (fetchGenRef.current !== myGen) return;
          if (!anchor) {
            setError(`No data found for anchor date ${anchorDate}.`);
            setPeriodInfo(null);
            setSnapshots([]);
            setProgressText("");
            setLoading(false);
            return;
          }

          const targetMasa = monthBasis === "saura" ? anchor.saura_masa : anchor.masa;
          if (!targetMasa) {
            setError(`No ${monthBasis === "saura" ? "solar" : "lunar"} month found for anchor date ${anchorDate}.`);
            setPeriodInfo(null);
            setSnapshots([]);
            setLoading(false);
            return;
          }
          startIso = anchorDate;
          endIso = anchorDate;

          for (let i = 0; i < LUNAR_BOUNDARY_SCAN_LIMIT_DAYS; i++) {
            const prev = shiftIso(startIso, -1);
            const prevData = await getDay(prev);
            if (fetchGenRef.current !== myGen) return;
            if (!prevData || (monthBasis === "saura" ? prevData.saura_masa : prevData.masa) !== targetMasa) break;
            startIso = prev;
          }

          for (let i = 0; i < LUNAR_BOUNDARY_SCAN_LIMIT_DAYS; i++) {
            const next = shiftIso(endIso, 1);
            const nextData = await getDay(next);
            if (fetchGenRef.current !== myGen) return;
            if (!nextData || (monthBasis === "saura" ? nextData.saura_masa : nextData.masa) !== targetMasa) break;
            endIso = next;
          }

          const localizedMasa = dn("masa", targetMasa) || targetMasa;
          const masaWord = localizedMasa.includes("మాసం") ? localizedMasa : `${localizedMasa} మాసం`;
          label = `${masaWord} (${startIso} to ${endIso})`;
        } else {
          const d = new Date(`${anchorDate}T12:00:00`);
          const y = d.getFullYear();
          const m = d.getMonth();
          const first = new Date(y, m, 1);
          const last = new Date(y, m + 1, 0);
          startIso = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`;
          endIso = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
          label = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
        }

        const dates = enumerateIsoDates(startIso, endIso);
        const results: DaySnapshot[] = [];
        const BATCH = monthBasis === "whole_year" ? 10 : MAX_CONCURRENT_FETCHES;
        for (let i = 0; i < dates.length; i += BATCH) {
          const slice = dates.slice(i, i + BATCH);
          setProgressText(monthBasis === "whole_year"
            ? (te ? `శ్రీ ప్లవంగ సంవత్సరం లోడ్ అవుతోంది... (${i + 1}-${Math.min(i + slice.length, dates.length)} / ${dates.length} రోజులు)`
                  : `Loading Sri Plavanga Year... (${i + 1}-${Math.min(i + slice.length, dates.length)} / ${dates.length} days)`)
            : `Loading ${i + 1}-${Math.min(i + slice.length, dates.length)} of ${dates.length} days...`
          );
          const chunk = await Promise.all(
            slice.map(async (dt) => {
              const data = await getDay(dt);
              return { queryDate: dt, data };
            }),
          );
          if (fetchGenRef.current !== myGen) return;
          results.push(...chunk);
          if (monthBasis === "whole_year") {
            setPeriodInfo({ basis: monthBasis, label, startIso, endIso });
            setSnapshots([...results]);
          }
        }

        setPeriodInfo({ basis: monthBasis, label, startIso, endIso });
        setSnapshots(results);
        setProgressText("");
        setLoading(false);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (fetchGenRef.current !== myGen) return;
        setError(err instanceof Error ? err.message : "Failed to load month data.");
        setPeriodInfo(null);
        setSnapshots([]);
        setProgressText("");
        setLoading(false);
      }
    };

    void run();
  }, [anchorDate, monthBasis, locationPresetId, customLat, customLon, dn]);

  useEffect(() => {
    loadPeriod();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadPeriod]);

  const jumpPrevMonth = useCallback(() => {
    if ((monthBasis === "lunar" || monthBasis === "saura") && periodInfo?.basis === monthBasis) {
      setAnchorDate(clampToCoverage(shiftIso(periodInfo.startIso, -1)));
      return;
    }
    setAnchorDate((iso) => {
      const d = new Date(`${iso}T12:00:00`);
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() - 1);
      const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, max));
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return clampToCoverage(`${y}-${m}-${dd}`);
    });
  }, [monthBasis, periodInfo]);

  const jumpNextMonth = useCallback(() => {
    if ((monthBasis === "lunar" || monthBasis === "saura") && periodInfo?.basis === monthBasis) {
      setAnchorDate(clampToCoverage(shiftIso(periodInfo.endIso, 1)));
      return;
    }
    setAnchorDate((iso) => {
      const d = new Date(`${iso}T12:00:00`);
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, max));
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return clampToCoverage(`${y}-${m}-${dd}`);
    });
  }, [monthBasis, periodInfo]);

  const jumpYear = useCallback((delta: number) => {
    if (monthBasis === "lunar") {
      setAnchorDate((iso) => {
        if (delta < 0) {
          // Jump to prior Samvatsara: Parabhava (2026–2027, covered from 2027-03-22)
          return clampToCoverage("2027-03-22");
        } else {
          // Jump to next Samvatsara: Keelaka (2028–2029, Ugadi 2028-03-27)
          return clampToCoverage("2028-03-27");
        }
      });
      return;
    }
    setAnchorDate((iso) => {
      const d = new Date(`${iso}T12:00:00`);
      const m = d.getMonth();
      const day = d.getDate();
      d.setFullYear(d.getFullYear() + delta, m, 1);
      const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, max));
      const y = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return clampToCoverage(`${y}-${mm}-${dd}`);
    });
  }, [monthBasis]);

  const monthDates = useMemo(() => {
    if (!periodInfo) return [];
    return enumerateIsoDates(periodInfo.startIso, periodInfo.endIso);
  }, [periodInfo]);

  const snapshotByDate = useMemo(() => new Map(snapshots.map((s) => [s.queryDate, s.data])), [snapshots]);

  const [pataEventByDate, setPataEventByDate] = useState<Map<string, PataItem>>(new Map());
  useEffect(() => {
    let cancelled = false;
    loadPataEvents().then((events) => {
      if (cancelled) return;
      const m = new Map<string, PataItem>();
      const IST_OFFSET_MS = 5.5 * 3600 * 1000;
      for (const ev of events) {
        const midDate = new Date(new Date(ev.madhya.endsWith("Z") ? ev.madhya : ev.madhya + "Z").getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
        const b = ev.base ? (PATA_BASE_NAME[ev.base] || { en: ev.base, te: ev.base }) : (PATA_BASE_NAME[ev.kind] || { en: "Pāta", te: "పాత" });
        let enName = `${b.en} Pāta`;
        let teName = `${b.te} పాత`;
        if (ev.kind === "samanya") {
          enName = `Sāmānya ${b.en}`;
          teName = `సామాన్యం ${b.te}`;
        } else if (ev.kind === "pataabhava") {
          enName = `${b.en} Pātābhāva`;
          teName = `${b.te} పాతాభావం`;
        }
        m.set(midDate, {
          name: { en: enName, te: teName },
          kind: ev.kind,
          classification: ev.classification ?? enName,
          sparsha: ev.sparsha,
          madhya: ev.madhya,
          moksha: ev.moksha,
          moksha_no_data: ev.moksha_no_data,
        });
      }
      setPataEventByDate(m);
    });
    return () => { cancelled = true; };
  }, []);

  /**
   * CANONICAL 21 COLUMNS IN EXACT REQUESTED DEFAULT ORDER:
   * 0: సూ.ఉ
   * 1: సూ.అ
   * 2: ఇం.తే
   * 3: శ.తే
   * 4: గ్ర.ప్ర
   * 5: వారం
   * 6: తిథి
   * 7: నక్షత్రం
   * 8: యోగం
   * 9: కరణం
   * 10: వర్జ్యం
   * 11: అమృత
   * 12: పాతాలు
   * 13: గ్రహ సంచారం
   * 14: దిన ప్రమాణం
   * 15: భుక్తి
   * 16: పండుగలు
   * 17: దుర్ముహూర్తం
   * 18: రాహుకాలం
   * 19: యమగండం
   * 20: గుళిక
   */
  const activeHeaders = useMemo(() => {
    return [
      t("headers.sunrise"),        // 0: సూ.ఉ
      t("headers.sunset"),         // 1: సూ.అ
      t("headers.englishDate"),    // 2: ఇం.తే
      t("headers.shakaDate"),      // 3: శ.తే
      t("headers.grahaPravesham"), // 4: గ్ర.ప్ర
      t("headers.vara"),           // 5: వారం
      t("headers.tithi"),          // 6: తిథి
      t("headers.nakshatra"),      // 7: నక్షత్రం
      t("headers.yoga"),           // 8: యోగం
      t("headers.karana"),         // 9: కరణం
      t("headers.varjyamAmrita"),  // 10: వర్జ్యం / అమృతం
      t("headers.patalu"),         // 11: పాతాలు
      t("headers.grahaSancharam"), // 12: గ్రహ సంచారం
      dinaPramanamMode === "gadiyalu" ? t("headers.dinaPramanamGhatis") : t("headers.dinaPramanamHrs"), // 13: దిన ప్రమాణం
      t("headers.bhukti"),         // 14: భుక్తి
      t("headers.festivals"),      // 15: పండుగలు
      t("headers.durmuhurtham"),   // 16: దుర్ముహూర్తం
      t("headers.rahuKalam"),      // 17: రాహుకాలం
      t("headers.yamagandam"),     // 18: యమగండం
      t("headers.gulika"),         // 19: గుళిక
    ];
  }, [dinaPramanamMode, t]);

  const orderedColumnIndexes = useMemo(
    () => columnOrder.filter((index) => visibleCols[index]),
    [columnOrder, visibleCols],
  );

  const measureTableScroll = useCallback(() => {
    const tbl = tableElRef.current;
    if (!tbl) return;
    setTableScrollWidth(tbl.scrollWidth);
    const freezeCount = Math.min(scrollOptions.freezeColumns, orderedColumnIndexes.length);
    if (freezeCount <= 0) {
      setFrozenOffsets([]);
      return;
    }
    const ths = tbl.querySelectorAll("thead th");
    const offsets: number[] = [];
    let acc = 0;
    for (let i = 0; i < freezeCount && i < ths.length; i++) {
      offsets.push(acc);
      acc += ths[i]!.getBoundingClientRect().width;
    }
    setFrozenOffsets(offsets);
  }, [scrollOptions.freezeColumns, orderedColumnIndexes]);

  useLayoutEffect(() => {
    measureTableScroll();
    const tbl = tableElRef.current;
    if (!tbl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureTableScroll());
    ro.observe(tbl);
    return () => ro.disconnect();
  }, [measureTableScroll, snapshots, cellFormats]);

  useEffect(() => {
    if (scrollOptions.autoScrollDir === "off" || autoScrollPaused) return;
    let rafId = 0;
    let lastTs = performance.now();
    const pxPerSec = AUTO_SCROLL_PX_PER_SEC[scrollOptions.autoScrollSpeed];

    const step = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;
      const delta = pxPerSec * dt;
      const box = tableScrollRef.current;
      if (scrollOptions.autoScrollDir === "vertical") {
        if (scrollOptions.mode === "box" && box) {
          const maxTop = box.scrollHeight - box.clientHeight;
          if (box.scrollTop + delta >= maxTop) {
            box.scrollTop = maxTop;
            setScrollOptions((prev) => ({ ...prev, autoScrollDir: "off" }));
            return;
          }
          box.scrollTop += delta;
        } else {
          const maxWin = document.documentElement.scrollHeight - window.innerHeight;
          if (window.scrollY + delta >= maxWin) {
            window.scrollTo({ top: maxWin });
            setScrollOptions((prev) => ({ ...prev, autoScrollDir: "off" }));
            return;
          }
          window.scrollBy(0, delta);
        }
      } else if (scrollOptions.autoScrollDir === "horizontal" && box) {
        const maxLeft = box.scrollWidth - box.clientWidth;
        if (box.scrollLeft + delta >= maxLeft) {
          box.scrollLeft = maxLeft;
          setScrollOptions((prev) => ({ ...prev, autoScrollDir: "off" }));
          return;
        }
        box.scrollLeft += delta;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [scrollOptions.autoScrollDir, scrollOptions.autoScrollSpeed, scrollOptions.mode, autoScrollPaused]);

  const syncScrollFromTop = useCallback(() => {
    if (syncingScrollRef.current === "main") return;
    const topEl = topScrollRef.current;
    const mainEl = tableScrollRef.current;
    if (!topEl || !mainEl) return;
    syncingScrollRef.current = "top";
    mainEl.scrollLeft = topEl.scrollLeft;
    requestAnimationFrame(() => {
      if (syncingScrollRef.current === "top") syncingScrollRef.current = null;
    });
  }, []);

  const syncScrollFromMain = useCallback(() => {
    if (syncingScrollRef.current === "top") return;
    const topEl = topScrollRef.current;
    const mainEl = tableScrollRef.current;
    if (!topEl || !mainEl) return;
    syncingScrollRef.current = "main";
    topEl.scrollLeft = mainEl.scrollLeft;
    requestAnimationFrame(() => {
      if (syncingScrollRef.current === "main") syncingScrollRef.current = null;
    });
  }, []);

  const scrollTableHoriz = useCallback((deltaOrEdge: number | "start" | "end") => {
    const el = tableScrollRef.current;
    if (!el) return;
    if (deltaOrEdge === "start") {
      el.scrollTo({ left: 0, behavior: "smooth" });
    } else if (deltaOrEdge === "end") {
      el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    } else {
      el.scrollBy({ left: deltaOrEdge, behavior: "smooth" });
    }
  }, []);

  const scrollTableVert = useCallback((target: "top" | "bottom" | number) => {
    const el = tableScrollRef.current;
    if (scrollOptions.mode === "box" && el) {
      if (target === "top") el.scrollTo({ top: 0, behavior: "smooth" });
      else if (target === "bottom") el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      else el.scrollBy({ top: target, behavior: "smooth" });
      return;
    }
    if (target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
    else if (target === "bottom") window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    else window.scrollBy({ top: target, behavior: "smooth" });
  }, [scrollOptions.mode]);

  const firstAvailableDate = monthDates.find((iso) => snapshotByDate.get(iso));
  const first = firstAvailableDate ? (snapshotByDate.get(firstAvailableDate) ?? undefined) : undefined;

  const metaHeadingCells = useMemo(() => {
    const samRaw = first?.samvatsara?.trim();
    const sam = samRaw ? dn("samvatsara", samRaw) : "—";
    const col1 = sam === "—" ? "—" : `శ్రీ ${sam} నామసం`;
    return [
      col1,
      t("metaHeaders.samvatsara"),
      formatMasaHeaderCell(first?.masa ? dn("masa", first.masa) : first?.masa),
      t("metaHeaders.shaka"),
      formatYearTeluguLatin(first?.shaka_year, calEng),
      t("metaHeaders.kali"),
      formatYearTeluguLatin(first?.kali_year, calEng),
      t("metaHeaders.hijri"),
      formatYearTeluguLatin(first?.hijri_year, calEng),
      t("metaHeaders.fasali"),
      formatYearTeluguLatin(first?.fasali_year, calEng),
    ];
  }, [first, t, dn, calEng]);

  const metaHeadingLines = useMemo(() => [
    `${metaHeadingCells[0]}  ${formatMasaHeaderCell(first?.masa ? dn("masa", first.masa) : first?.masa)}`,
    `${t("metaHeaders.shaka")} ${formatYearTeluguLatin(first?.shaka_year, calEng)}   ${t("metaHeaders.kali")} ${formatYearTeluguLatin(first?.kali_year, calEng)}`,
    `${t("metaHeaders.hijri")} ${formatYearTeluguLatin(first?.hijri_year, calEng)}   ${t("metaHeaders.fasali")} ${formatYearTeluguLatin(first?.fasali_year, calEng)}`,
  ], [metaHeadingCells, first, t, dn, calEng]);

  const displayedHeadingLines = useMemo(
    () => formatHeadingLines(metaHeadingLines, metaLines, metaLayoutMode),
    [metaHeadingLines, metaLines, metaLayoutMode],
  );

  const monthLabel = periodInfo?.label ?? "—";
  const selectedLocation = useMemo(
    () => resolvePanchangLocation(locationPresetId, customLat, customLon),
    [locationPresetId, customLat, customLon],
  );

  const openFilters = useCallback(() => {
    setDraftAnchorDate(anchorDate);
    setDraftMonthBasis(monthBasis);
    setDraftGrahaMode(grahaMode);
    setDraftGrahaScope(grahaScope);
    setDraftVisibleCols([...visibleCols]);
    setDraftColumnOrder([...columnOrder]);
    setDraftMetaLines([...metaLines]);
    setDraftMetaLayoutMode(metaLayoutMode);
    setDraftSelectedPlanets(new Set(selectedPlanets));
    setDraftBhuktiMode(bhuktiMode);
    setDraftDinaPramanamMode(dinaPramanamMode);
    setDraftCellFormats({ ...cellFormats });
    setEditingCol(null);
    setFiltersOpen(true);
  }, [anchorDate, monthBasis, grahaMode, grahaScope, bhuktiMode, dinaPramanamMode, visibleCols, columnOrder, metaLines, metaLayoutMode, selectedPlanets, cellFormats]);

  const applyFilters = useCallback(() => {
    setError("");
    if (draftAnchorDate && draftAnchorDate !== anchorDate) {
      setAnchorDate(draftAnchorDate);
    }
    setMonthBasis(draftMonthBasis);
    setGrahaMode(draftGrahaMode);
    setGrahaScope(draftGrahaScope);
    setVisibleCols(draftVisibleCols);
    setColumnOrder(draftColumnOrder);
    setMetaLines(draftMetaLines);
    setMetaLayoutMode(draftMetaLayoutMode);
    try {
      localStorage.setItem("pt-meta-lines", JSON.stringify(draftMetaLines));
      localStorage.setItem("pt-meta-layout", draftMetaLayoutMode);
      localStorage.setItem("pt-visiblecols-v4", JSON.stringify(draftVisibleCols));
      localStorage.setItem("pt-column-order-v4", JSON.stringify(draftColumnOrder));
      localStorage.setItem("pt-cell-formats-v4", JSON.stringify(draftCellFormats));
    } catch { /* ignore */ }
    setSelectedPlanets(new Set(draftSelectedPlanets));
    setBhuktiMode(draftBhuktiMode);
    setDinaPramanamMode(draftDinaPramanamMode);
    setCellFormats({ ...draftCellFormats });
    setFiltersOpen(false);
  }, [draftAnchorDate, anchorDate, draftMonthBasis, draftGrahaMode, draftGrahaScope, draftVisibleCols, draftColumnOrder, draftMetaLines, draftMetaLayoutMode, draftSelectedPlanets, draftBhuktiMode, draftDinaPramanamMode, draftCellFormats]);

  const getExportSections = useCallback((): ExportSection[] => {
    const headers = orderedColumnIndexes.map((columnIndex) => activeHeaders[columnIndex]);
    const rows: string[][] = [];

    for (let dayIdx = 0; dayIdx < monthDates.length; dayIdx++) {
      const queryDate = monthDates[dayIdx]!;
      const data = snapshotByDate.get(queryDate);
      const prevDate = dayIdx > 0 ? monthDates[dayIdx - 1] : null;
      const prevData = prevDate ? snapshotByDate.get(prevDate) : null;

      if (data) {
        const isMonthStart = dayIdx === 0 || (Boolean(prevData && prevData.masa && data.masa && prevData.masa !== data.masa)) || PLAVANGA_LUNAR_MONTHS.some((m) => m.anchor === queryDate && dayIdx > 0);
        const isPakshaStart = !isMonthStart && Boolean(prevData && prevData.paksha && data.paksha && prevData.paksha !== data.paksha);

        if (isMonthStart) {
          const isKrishna = data.paksha === "Krishna" || data.paksha?.toLowerCase().includes("krishna") || data.paksha?.includes("కృష్ణ") || data.paksha?.includes("బహుళ");
          const titleText = `✨ ${te ? (data.samvatsara ? `${data.samvatsara} నామ సంవత్సరం` : "శ్రీ ప్లవంగ నామ సంవత్సరం") : "Sri Plavanga"} — ${formatMasaHeaderCell(dn("masa", data.masa) || data.masa)} (${isKrishna ? (te ? "కృష్ణ (బహుళ) పక్షము ప్రారంభం" : "Krishna (Bahula) Paksha Starts") : (te ? "శుక్ల పక్షము ప్రారంభం" : "Shukla Paksha Starts")})`;
          const hr: string[] = Array(orderedColumnIndexes.length).fill("");
          hr[0] = titleText;
          rows.push(hr);
        } else if (isPakshaStart) {
          const isKrishna = data.paksha === "Krishna" || data.paksha?.toLowerCase().includes("krishna") || data.paksha?.includes("కృష్ణ") || data.paksha?.includes("బహుళ");
          const titleText = `✦✦ ${formatMasaHeaderCell(dn("masa", data.masa) || data.masa)} — ${isKrishna ? (te ? "కృష్ణ (బహుళ) పక్షము ప్రారంభం" : "Krishna (Bahula) Paksha Starts") : (te ? "శుక్ల పక్షము ప్రారంభం" : "Shukla Paksha Starts")} ✦✦`;
          const hr: string[] = Array(orderedColumnIndexes.length).fill("");
          hr[0] = titleText;
          rows.push(hr);
        }
      }

      if (!data) {
        rows.push(
          orderedColumnIndexes.map((columnIndex) =>
            columnIndex === 2 ? formatEnglishDateCell(queryDate, cellFormats, te, 2) : "—"
          )
        );
        continue;
      }

      const row: string[] = orderedColumnIndexes.map((columnIndex): string => {
        switch (columnIndex) {
          case 0:
            return formatSunriseSunset(data.sunrise, false, cellFormats, te, 0) ?? "—";
          case 1:
            return formatSunriseSunset(data.sunset, true, cellFormats, te, 1) ?? "—";
          case 2:
            return formatEnglishDateCell(data.english_date ?? queryDate, cellFormats, te, 2) ?? "—";
          case 3:
            return formatShakaCell(data.shaka_day, cellFormats, te, 3) ?? "—";
          case 4:
            return formatGrahaPravesham(
              data,
              grahaScope,
              selectedPlanets,
              queryDate,
              translatePlanet,
              getEffectiveCellFormats(cellFormats, 4).grahaNameFormat,
              te,
            ) ?? "—";
          case 5:
            return formatVaraCell(data.vara, cellFormats, te, 5, dn) ?? "—";
          case 6:
            return formatTnyList(data.tithis, "tithi_name", (v) => dn("tithi", v), cellFormats, te, 6, data.sunrise) ?? "—";
          case 7:
            return formatTnyList(data.nakshatras, "nakshatra_name", (v) => dn("nakshatra", v), cellFormats, te, 7, data.sunrise) ?? "—";
          case 8:
            return formatTnyList(data.yogas, "yoga_name", (v) => dn("yoga", v), cellFormats, te, 8, data.sunrise) ?? "—";
          case 9:
            return formatKaranaList(data, (v) => dn("karana", v), cellFormats, te, 9) ?? "—";
          case 10: {
            const allEvs = extractPanchangaEvents(data);
            if (!allEvs.length) return "—";
            const eff = getEffectiveCellFormats(cellFormats, 10);
            const numStyle = eff.timeNumerals || eff.numerals || "english";
            return allEvs.map((e) => renderPanchangaEvent(e, te, data.sunrise, eff.inauspiciousFormat, true, numStyle)).join("\n");
          }
          case 11: {
            const pata = pataEventByDate.get(queryDate);
            return formatPataCellText(pata, cellFormats, te, 11, queryDate, data.sunrise) ?? "—";
          }
          case 12:
            return formatGrahaSancharam(
              data,
              grahaMode,
              grahaScope,
              selectedPlanets,
              queryDate,
              translatePlanet,
              dn,
              getEffectiveCellFormats(cellFormats, 12).grahaSancharamFormat,
            ) ?? "—";
          case 13:
            return formatDinaPramanamValue(data, cellFormats, te, 13) ?? "—";
          case 14:
            return formatBhukti(data.ravi_bhukti, bhuktiMode, cellFormats, 14) ?? "—";
          case 15: {
            const fests = resolveFestivalsForDay(queryDate, data, te ? "te" : "en");
            return fests.map((f) => f.name).join(", ") || "—";
          }
          case 16:
            return (data.durmuhurthams?.length ? data.durmuhurthams.map((d) => formatInauspiciousRange(d, cellFormats, te, 16, data.sunrise)).join(", ") : "—") ?? "—";
          case 17:
            return formatInauspiciousRange(data.inauspicious_periods?.rahu_kalam, cellFormats, te, 17, data.sunrise) ?? "—";
          case 18:
            return formatInauspiciousRange(data.inauspicious_periods?.yamaganda, cellFormats, te, 18, data.sunrise) ?? "—";
          case 19:
            return formatInauspiciousRange(data.inauspicious_periods?.gulika_kalam, cellFormats, te, 19, data.sunrise) ?? "—";
          default:
            return "—";
        }
      });
      rows.push(row);
    }

    return [
      {
        title: displayedHeadingLines.join(" | ") || monthLabel,
        headers,
        rows,
      },
    ];
  }, [orderedColumnIndexes, activeHeaders, monthDates, snapshotByDate, cellFormats, te, grahaMode, grahaScope, selectedPlanets, translatePlanet, dn, pataEventByDate, bhuktiMode, displayedHeadingLines, monthLabel]);

  const getTraditionalSectionHeading = useCallback(
    (data: PanchangData | null | undefined): string => {
      if (!data) return te ? "శ్రీ పంచాంగం" : "Sri Panchangam";
      const eff = getEffectiveCellFormats(cellFormats);
      const isEngNum = (eff.timeNumerals ?? eff.numerals) === "english";

      const sam = data.samvatsara ? (dn("samvatsara", data.samvatsara) || data.samvatsara) : "";
      const samPart = te ? (sam ? `శ్రీ ${sam} నామసంవత్సర` : "శ్రీ నామసంవత్సర") : (sam ? `Sri ${sam} Nama Samvatsara` : "Sri Nama Samvatsara");

      const rawMasa = data.masa ? (dn("masa", data.masa) || data.masa) : "";
      const masaClean = rawMasa.replace(/మాసం$/, "").replace(/మాస$/, "").trim();
      const masaPart = te ? (masaClean ? `${masaClean}మాస` : "") : (masaClean ? `${masaClean} Masa` : "");

      const isKrishna =
        data.paksha === "Krishna" ||
        data.paksha?.toLowerCase().includes("krishna") ||
        data.paksha?.includes("కృష్ణ") ||
        data.paksha?.includes("బహుళ");

      const pakshaPart = te ? (isKrishna ? "బహుళ(కృష్ణ)పక్షం" : "శుక్లపక్షం") : (isKrishna ? "Krishna Paksha" : "Shukla Paksha");

      const shakaPart = te
        ? `శాలివాహన శకాబ్దం ${toTeluguDigits(data.shaka_year ?? 1949, isEngNum)}`
        : `Salivahana Shakabdam ${data.shaka_year ?? 1949}`;

      const kaliPart = te
        ? `కలియుగాబ్దం ${toTeluguDigits(data.kali_year ?? 5128, isEngNum)}`
        : `Kaliyugabdam ${data.kali_year ?? 5128}`;

      const fasaliPart = te
        ? `ఫసలీ ${toTeluguDigits(data.fasali_year ?? 1436, isEngNum)}`
        : `Fasali ${data.fasali_year ?? 1436}`;

      const parts = [samPart, masaPart, pakshaPart, shakaPart, kaliPart, fasaliPart].filter(Boolean);
      return parts.join(" ");
    },
    [cellFormats, te, dn]
  );

  const formatTraditionalAlmanacRow = useCallback(
    (data: PanchangData, queryDate: string) => {
      // Col 0: సూ.ఉ
      const eff0 = getEffectiveCellFormats(cellFormats, 0);
      const isTimeEng0 = (eff0.timeNumerals ?? eff0.numerals) === "english";
      const p0 = parseClockParts(data.sunrise);
      const suU = p0 ? toTeluguDigits(`${p0.h12}:${p0.mins}`, isTimeEng0) : (data.sunrise || "—");

      // Col 1: సూ.అ
      const eff1 = getEffectiveCellFormats(cellFormats, 1);
      const isTimeEng1 = (eff1.timeNumerals ?? eff1.numerals) === "english";
      const p1 = parseClockParts(data.sunset);
      const suA = p1 ? toTeluguDigits(`${p1.h12}:${p1.mins}`, isTimeEng1) : (data.sunset || "—");

      // Col 2: ఇం.తే
      const engDate = formatEnglishDateCell(data.english_date ?? queryDate, cellFormats, te, 2);

      // Col 3: శ.తే
      const shakaNum = data.shaka_day ?? data.tithis?.[0]?.no ?? 1;
      const shakaDate = formatShakaCell(shakaNum, cellFormats, te, 3);

      // Col 4: గ్ర.ప్ర
      const eff4 = getEffectiveCellFormats(cellFormats, 4);
      const gpEvents = (data.planetary_transits?.events ?? []).filter((e) => {
        if (!selectedPlanets.has(e.planet)) return false;
        if (e.kind === "ingress" && e.calendar_date && !e.calendar_date.startsWith(queryDate)) return false;
        if (grahaScope === "ingress") return e.kind === "ingress";
        if (grahaScope === "crossings") return e.kind !== "ingress";
        return ["ingress", "nakshatra", "pada"].includes(e.kind);
      });
      const gpUniq = Array.from(
        new Set(gpEvents.map((e) => formatPlanetName(e.planet, eff4.grahaNameFormat, translatePlanet, te)))
      );
      const grahaPra = gpUniq.length ? gpUniq.join(",\n") : "—";

      // Col 5: Narrative
      const narrativeSegments: string[] = [];

      // 1. Tithi + Weekday
      const VARA_SHORT_MAP: Record<string, string> = {
        Sunday: "ఆది", "ఆదివారం": "ఆది",
        Monday: "సోమ", "సోమవారం": "సోమ",
        Tuesday: "మంగళ", "మంగళవారం": "మంగళ",
        Wednesday: "బుధ", "బుధవారం": "బుధ",
        Thursday: "గురు", "గురువారం": "గురు",
        Friday: "శుక్ర", "శుక్రవారం": "శుక్ర",
        Saturday: "శని", "శనివారం": "శని",
      };
      const vShort = (te ? VARA_SHORT_MAP[data.vara] : undefined) || formatVaraCell(data.vara, cellFormats, te, 5, dn);
      const eff6 = getEffectiveCellFormats(cellFormats, 6);
      const isGhatiEng = eff6.ghatiNumerals === "english";
      const isTimeEng = eff6.timeNumerals === "english";

      if (data.tithis?.length) {
        const tStrings = data.tithis.map((x, idx) => {
          const rawLabel = x.tithi_name ?? `#${x.no}`;
          const name = (dn ? dn("tithi", rawLabel) : rawLabel) || rawLabel;
          const varaSuffix = idx === 0 && vShort ? ` ${vShort}` : "";

          const isComplete =
            x.is_ahoratram ||
            x.ends_today === false ||
            x.end_time === "పూర్తి" ||
            x.end_time === "రోజంతా" ||
            x.end_time === "Full Day" ||
            x.end_time === "Full" ||
            x.ghatis === "60.00.00" ||
            x.ghatis === "60.00" ||
            x.ghatis === "60" ||
            (typeof x.end_time === "string" && (x.end_time.includes("పూర్తి") || x.end_time.includes("రోజంతా")));

          if (isComplete) {
            return `${name}${varaSuffix} - ${te ? "పూర్తి" : "Full"}`;
          }

          const ghHyphen = formatGhatis(x.ghatis, "hyphen", isGhatiEng);
          const p = parseClockParts(x.end_time);
          if (!p) return `${name}${varaSuffix}${ghHyphen ? ` - ${ghHyphen}` : ""}`;

          const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), data.sunrise);
          const tDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng);
          const timeStr = te ? `${period.short} ${tDigits}కు` : `${p.h12}:${p.mins} ${p.ampm}`;

          return `${name}${varaSuffix} - ${ghHyphen ? `${ghHyphen} ` : ""}${timeStr}`;
        });
        narrativeSegments.push(tStrings.join(", "));
      }

      // 2. Nakshatra
      if (data.nakshatras?.length) {
        const nStrings = data.nakshatras.map((x) => {
          const rawLabel = x.nakshatra_name ?? `#${x.no}`;
          const name = (dn ? dn("nakshatra", rawLabel) : rawLabel) || rawLabel;

          const isComplete =
            x.is_ahoratram ||
            x.ends_today === false ||
            x.end_time === "పూర్తి" ||
            x.end_time === "రోజంతా" ||
            x.ghatis === "60.00.00" ||
            x.ghatis === "60.00" ||
            x.ghatis === "60" ||
            (typeof x.end_time === "string" && (x.end_time.includes("పూర్తి") || x.end_time.includes("రోజంతా")));

          if (isComplete) return `${name} ${te ? "పూర్తి" : "Full"}`;

          const ghHyphen = formatGhatis(x.ghatis, "hyphen", isGhatiEng);
          const p = parseClockParts(x.end_time);
          if (!p) return `${name} ${ghHyphen}`;

          const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), data.sunrise);
          const tDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng);
          const timeStr = te ? `${period.short} ${tDigits}కు` : `${p.h12}:${p.mins} ${p.ampm}`;

          return `${name} ${ghHyphen ? `${ghHyphen} ` : ""}${timeStr}`;
        });
        narrativeSegments.push(nStrings.join(", "));
      }

      // 3. Yoga
      if (data.yogas?.length) {
        const yStrings = data.yogas.map((x) => {
          const rawLabel = x.yoga_name ?? `#${x.no}`;
          const name = (dn ? dn("yoga", rawLabel) : rawLabel) || rawLabel;

          const isComplete =
            x.is_ahoratram ||
            x.ends_today === false ||
            x.end_time === "పూర్తి" ||
            x.end_time === "రోజంతా";

          if (isComplete) return `${name} ${te ? "పూర్తి" : "Full"}`;

          const p = parseClockParts(x.end_time);
          if (!p) return name;

          const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), data.sunrise);
          const tDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng);
          const timeStr = te ? `${period.short} ${tDigits}కు` : `${p.h12}:${p.mins} ${p.ampm}`;

          return `${name} ${timeStr}`;
        });
        narrativeSegments.push(yStrings.join(", "));
      }

      // 4. Karana
      if (data.karanas?.length) {
        const kStrings = data.karanas.map((k) => {
          const name = (dn ? dn("karana", k.name) : k.name) || k.name;
          const p = parseClockParts(k.end_time);
          if (!p) return name;

          const period = getTeluguPeriod(p.h24, parseInt(p.mins, 10), data.sunrise);
          const tDigits = toTeluguDigits(`${p.h12}:${p.mins}`, isTimeEng);
          const timeStr = te ? `${period.short} ${tDigits}కు` : `${p.h12}:${p.mins} ${p.ampm}`;

          return `${name} ${timeStr}`;
        });
        narrativeSegments.push(kStrings.join(", "));
      }

      // 5. Amrutham & Varjyam
      const allEvs = extractPanchangaEvents(data);
      if (allEvs.length > 0) {
        const evStrs = allEvs.map((e) =>
          renderPanchangaEvent(e, te, data.sunrise, "telugu_la", true, isTimeEng ? "english" : "telugu")
        );
        narrativeSegments.push(evStrs.join(", "));
      }

      // 6. Dina Pramanam
      if (data.dina_pramanam) {
        let hours = 0;
        if (typeof data.dina_pramanam === "string") {
          const m = data.dina_pramanam.match(/([\d.]+)\s*hours/);
          hours = m ? parseFloat(m[1]!) : 12;
        } else {
          hours = data.dina_pramanam.hours;
        }
        const totalGhatis = hours * 2.5;
        const g = Math.floor(totalGhatis);
        const vg = Math.round((totalGhatis - g) * 60);
        const gStr = String(g).padStart(2, "0");
        const vgStr = String(vg).padStart(2, "0");
        const dinaDigits = toTeluguGhatiDigits(`${gStr}-${vgStr}`, isGhatiEng);
        narrativeSegments.push(`${te ? "దినం" : "Dina"} ${dinaDigits}`);
      }

      // 7. Festivals
      const fests = resolveFestivalsForDay(queryDate, data, te ? "te" : "en");
      if (fests.length > 0) {
        narrativeSegments.push(`🎉 ${fests.map((f) => f.name).join(", ")}`);
      }

      // 8. Ravi Bhukti
      if (data.ravi_bhukti) {
        const bhStr = formatBhukti(data.ravi_bhukti, bhuktiMode, cellFormats, 14);
        narrativeSegments.push(`${te ? "భుక్తి" : "Bhukti"} ${bhStr}`);
      }

      // 9. Durmuhurtham
      if (data.durmuhurthams?.length) {
        const durStrs = data.durmuhurthams.map((d) =>
          formatInauspiciousRange(d, cellFormats, te, 16, data.sunrise)
        );
        narrativeSegments.push(`${te ? "దు" : "Dur"} ${durStrs.join(", ")}`);
      }

      // 10. Pata (Vyatipata / Vaidhriti)
      const pata = pataEventByDate.get(queryDate);
      if (pata) {
        const pataStr = formatPataCellText(pata, cellFormats, te, 11, queryDate, data.sunrise);
        if (pataStr && pataStr !== "—") {
          narrativeSegments.push(pataStr);
        }
      }

      const narrative = narrativeSegments.length > 0 ? `${narrativeSegments.join(", ")}.` : "—";

      return {
        suU,
        suA,
        engDate,
        shakaDate,
        grahaPra,
        narrative,
      };
    },
    [
      cellFormats,
      te,
      translatePlanet,
      dn,
      bhuktiMode,
      pataEventByDate,
      grahaScope,
      selectedPlanets,
    ]
  );

  const getTraditionalExportSections = useCallback((): ExportSection[] => {
    const sections: ExportSection[] = [];
    let currentSectionRows: string[][] = [];
    let currentHeading = "";

    for (let dayIdx = 0; dayIdx < monthDates.length; dayIdx++) {
      const queryDate = monthDates[dayIdx]!;
      const data = snapshotByDate.get(queryDate);
      const prevDate = dayIdx > 0 ? monthDates[dayIdx - 1] : null;
      const prevData = prevDate ? snapshotByDate.get(prevDate) : null;

      const isMonthStart =
        dayIdx === 0 ||
        Boolean(prevData && prevData.masa && data?.masa && prevData.masa !== data.masa) ||
        PLAVANGA_LUNAR_MONTHS.some((m) => m.anchor === queryDate && dayIdx > 0);
      const isPakshaStart =
        !isMonthStart &&
        Boolean(prevData && prevData.paksha && data?.paksha && prevData.paksha !== data.paksha);

      if (dayIdx === 0 || isMonthStart || isPakshaStart) {
        if (currentSectionRows.length > 0) {
          sections.push({
            headers: [
              te ? "సూ.ఉ" : "Sunrise",
              te ? "సూ.అ" : "Sunset",
              te ? "ఇం.తే" : "Eng. Date",
              te ? "శ.తే" : "Shaka D.",
              te ? "గ్ర.ప్ర" : "Gr.Pra",
              currentHeading,
            ],
            rows: currentSectionRows,
            colWidths: ["7%", "7%", "10%", "5%", "7%", "64%"],
            colAlignments: ["center", "center", "center", "center", "center", "left"],
          });
          currentSectionRows = [];
        }
        currentHeading = getTraditionalSectionHeading(data);
      }

      if (!data) {
        currentSectionRows.push([
          "—",
          "—",
          formatEnglishDateCell(queryDate, cellFormats, te, 2),
          "—",
          "—",
          te ? "డేటా అందుబాటులో లేదు" : "No Data",
        ]);
        continue;
      }

      const rowObj = formatTraditionalAlmanacRow(data, queryDate);

      currentSectionRows.push([
        rowObj.suU,
        rowObj.suA,
        rowObj.engDate,
        rowObj.shakaDate,
        rowObj.grahaPra,
        rowObj.narrative,
      ]);
    }

    if (currentSectionRows.length > 0) {
      sections.push({
        headers: [
          te ? "సూ.ఉ" : "Sunrise",
          te ? "సూ.అ" : "Sunset",
          te ? "ఇం.తే" : "Eng. Date",
          te ? "శ.తే" : "Shaka D.",
          te ? "గ్ర.ప్ర" : "Gr.Pra",
          currentHeading,
        ],
        rows: currentSectionRows,
        colWidths: ["7%", "7%", "10%", "5%", "7%", "64%"],
        colAlignments: ["center", "center", "center", "center", "center", "left"],
      });
    }

    return sections;
  }, [
    monthDates,
    snapshotByDate,
    te,
    cellFormats,
    getTraditionalSectionHeading,
    formatTraditionalAlmanacRow,
  ]);

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="panchang"
        activeKey="table"
        titleTe="మాస పంచాంగ పట్టిక"
        titleEn="Monthly Panchangam Table"
        subtitleTe="సమగ్ర నెలవారీ మరియు వార్షిక పంచాంగ పట్టిక — 20 స్తంభాల వివరాలు, వడపోత మరియు ఎగుమతులు"
        subtitleEn="Comprehensive monthly & annual almanac table with 20 columns, dynamic filtering & multi-format export"
      />

      <main
        className="pg-page-shell"
        style={scrollOptions.fitColumns ? { maxWidth: "100%", paddingInline: "0.5rem" } : undefined}
      >

        <section className="glass-card" style={{ borderColor: "var(--pg-border)", maxWidth: "100%", width: "100%", margin: "0 auto", overflow: "visible", position: "relative", zIndex: 30 }}>
          {/* View Mode Toggle: నెలవారీ (Month Wise) vs సంవత్సరం మొత్తం (Whole Year) */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.85rem", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="date-picker"
              onClick={() => {
                if (monthBasis === "whole_year") setMonthBasis("lunar");
              }}
              style={{
                padding: "0.35rem 0.85rem",
                fontSize: "0.82rem",
                fontWeight: monthBasis !== "whole_year" ? 700 : 400,
                opacity: monthBasis !== "whole_year" ? 1 : 0.65,
                borderColor: monthBasis !== "whole_year" ? "var(--accent-secondary)" : "var(--glass-border)",
                background: monthBasis !== "whole_year" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
              }}
            >
              📅 {te ? "నెలవారీ పట్టిక (Month Wise)" : "Month Wise Table"}
            </button>
            <button
              type="button"
              className="date-picker"
              onClick={() => setMonthBasis("whole_year")}
              style={{
                padding: "0.35rem 0.85rem",
                fontSize: "0.82rem",
                fontWeight: monthBasis === "whole_year" ? 700 : 400,
                opacity: monthBasis === "whole_year" ? 1 : 0.65,
                borderColor: monthBasis === "whole_year" ? "var(--accent-secondary)" : "var(--glass-border)",
                background: monthBasis === "whole_year" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
              }}
            >
              🗓️ {te ? "శ్రీ ప్లవంగ సంవత్సరం మొత్తం (Whole Year 2027–2028)" : "Whole Year (Sri Plavanga 2027–2028)"}
            </button>
            <Link
              href={`/printed-layout?style=traditional_wall&mb=lunar&from=${anchorDate}`}
              className="date-picker"
              style={{
                padding: "0.35rem 0.85rem",
                fontSize: "0.82rem",
                fontWeight: 700,
                borderColor: "#7a1e0b",
                background: "rgba(122,30,11,0.08)",
                color: "var(--pg-ink)",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
              }}
            >
              🖼️ {te ? "సాంప్రదాయ గోడ క్యాలెండర్ (Wall Calendar)" : "Traditional Wall Calendar"}
            </Link>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", justifyContent: "center" }}>
            <button type="button" className="date-picker" onClick={() => jumpYear(-1)} disabled={monthBasis === "whole_year"} style={{ padding: "0.45rem 0.85rem", opacity: monthBasis === "whole_year" ? 0.4 : 1 }}>
              {t("prevYear")}
            </button>
            <button type="button" className="date-picker" onClick={jumpPrevMonth} disabled={monthBasis === "whole_year"} style={{ padding: "0.45rem 0.85rem", opacity: monthBasis === "whole_year" ? 0.4 : 1 }}>
              {t("prevMonth", { basis: basisWord(monthBasis) })}
            </button>
            <span
              style={{
                fontSize: "1rem",
                fontWeight: 700,
                minWidth: "18rem",
                textAlign: "center",
                letterSpacing: "0.03em",
              }}
            >
              {monthLabel}
            </span>
            <button type="button" className="date-picker" onClick={jumpNextMonth} disabled={monthBasis === "whole_year"} style={{ padding: "0.45rem 0.85rem", opacity: monthBasis === "whole_year" ? 0.4 : 1 }}>
              {t("nextMonth", { basis: basisWord(monthBasis) })}
            </button>
            <button type="button" className="date-picker" onClick={() => jumpYear(1)} disabled={monthBasis === "whole_year"} style={{ padding: "0.45rem 0.85rem", opacity: monthBasis === "whole_year" ? 0.4 : 1 }}>
              {t("nextYear")}
            </button>
            <button type="button" className="date-picker" onClick={() => void loadPeriod()} disabled={loading} style={{ padding: "0.45rem 0.85rem" }}>
              {t("refresh")}
            </button>
          </div>

          <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "center", alignItems: "center", gap: "0.65rem", flexWrap: "wrap", position: "relative", zIndex: 50 }}>
            <button type="button" className="date-picker" onClick={openFilters} style={{ padding: "0.45rem 1rem" }}>
              {t("filters")}
            </button>
            <button
              type="button"
              className="date-picker"
              aria-expanded={scrollOptionsOpen}
              onClick={() => setScrollOptionsOpen((v) => !v)}
              style={{
                padding: "0.45rem 1rem",
                borderColor: scrollOptionsOpen ? "var(--accent-secondary)" : undefined,
                background: scrollOptionsOpen ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                fontWeight: scrollOptionsOpen ? 700 : 500,
              }}
            >
              📜 {te ? "స్క్రోలింగ్ ఎంపికలు" : "Scrolling Options"}
            </button>
            <DownloadMenu
              label={te ? "డౌన్‌లోడ్" : "Download"}
              getSections={getExportSections}
              getTraditionalSections={getTraditionalExportSections}
              baseName={`panchangam-${anchorDate}`}
              title={`${displayedHeadingLines[0] || metaHeadingLines[0] || "పంచాంగం"} - ${monthLabel}`}
            />
          </div>

          {scrollOptionsOpen ? (
            <div
              role="region"
              aria-label={te ? "స్క్రోలింగ్ ఎంపికలు" : "Scrolling Options"}
              style={{
                marginTop: "0.9rem",
                padding: "0.85rem 1rem",
                borderRadius: "10px",
                border: "1px solid var(--pg-border)",
                background: "var(--pg-surface-3, rgba(255,255,255,0.04))",
                display: "flex",
                flexDirection: "column",
                gap: "0.7rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <strong style={{ fontSize: "0.88rem" }}>
                  📜 {te ? "పట్టిక స్క్రోలింగ్ ఎంపికలు (Table Scrolling Options)" : "Table Scrolling Options"}
                </strong>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions({ ...DEFAULT_SCROLL_OPTIONS })}
                    style={{ padding: "0.25rem 0.65rem", fontSize: "0.75rem" }}
                  >
                    {te ? "డిఫాల్ట్" : "Reset"}
                  </button>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptionsOpen(false)}
                    style={{ padding: "0.25rem 0.65rem", fontSize: "0.75rem" }}
                  >
                    {te ? "మూసివేయి" : "Close"}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem 1.25rem", alignItems: "center", fontSize: "0.78rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                  <span style={{ opacity: 0.75, fontWeight: 600 }}>{te ? "నిలువు వరుసల అమరిక:" : "Column Layout:"}</span>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions((prev) => ({
                      ...prev,
                      fitColumns: true,
                      autoScrollDir: prev.autoScrollDir === "horizontal" ? "vertical" : prev.autoScrollDir,
                    }))}
                    style={{
                      padding: "0.25rem 0.6rem",
                      fontSize: "0.76rem",
                      fontWeight: scrollOptions.fitColumns ? 700 : 400,
                      borderColor: scrollOptions.fitColumns ? "var(--accent-secondary)" : "var(--glass-border)",
                      background: scrollOptions.fitColumns ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                    }}
                  >
                    {te ? "అన్ని స్తంభాలు ఒకేసారి (Fit All Columns)" : "Fit All Columns (Vertical Only)"}
                  </button>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions((prev) => ({ ...prev, fitColumns: false }))}
                    style={{
                      padding: "0.25rem 0.6rem",
                      fontSize: "0.76rem",
                      fontWeight: !scrollOptions.fitColumns ? 700 : 400,
                      borderColor: !scrollOptions.fitColumns ? "var(--accent-secondary)" : "var(--glass-border)",
                      background: !scrollOptions.fitColumns ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                    }}
                  >
                    {te ? "విశాల పట్టిక (అడ్డు + నిలువు స్క్రోల్)" : "Wide Table (Horiz + Vert Scroll)"}
                  </button>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                  <span style={{ opacity: 0.75, fontWeight: 600 }}>{te ? "స్క్రోల్ విధానం:" : "Scroll Mode:"}</span>
                  {(
                    [
                      { id: "box" as const, label: te ? "స్క్రోల్ బాక్స్ (Scroll Box)" : "Scroll Box" },
                      { id: "page" as const, label: te ? "పూర్తి పేజీ స్క్రోల్ (Full Page)" : "Full Page Scroll" },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="date-picker"
                      onClick={() => setScrollOptions((prev) => ({ ...prev, mode: opt.id }))}
                      style={{
                        padding: "0.25rem 0.6rem",
                        fontSize: "0.76rem",
                        fontWeight: scrollOptions.mode === opt.id ? 700 : 400,
                        borderColor: scrollOptions.mode === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                        background: scrollOptions.mode === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {scrollOptions.mode === "box" ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                    <span style={{ opacity: 0.75, fontWeight: 600 }}>{te ? "పట్టిక ఎత్తు:" : "Viewport Height:"}</span>
                    {(
                      [
                        { id: "compact" as const, label: te ? "చిన్నది (52vh)" : "Compact (52vh)" },
                        { id: "standard" as const, label: te ? "మధ్యస్థం (72vh)" : "Standard (72vh)" },
                        { id: "tall" as const, label: te ? "పెద్దది (85vh)" : "Tall (85vh)" },
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="date-picker"
                        onClick={() => setScrollOptions((prev) => ({ ...prev, height: opt.id }))}
                        style={{
                          padding: "0.25rem 0.55rem",
                          fontSize: "0.76rem",
                          fontWeight: scrollOptions.height === opt.id ? 700 : 400,
                          borderColor: scrollOptions.height === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: scrollOptions.height === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {!scrollOptions.fitColumns ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                    <span style={{ opacity: 0.75, fontWeight: 600 }}>{te ? "మొదటి నిలువు వరుసలు ఫ్రీజ్:" : "Freeze Columns:"}</span>
                    {[0, 1, 2, 3, 4].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className="date-picker"
                        onClick={() => setScrollOptions((prev) => ({ ...prev, freezeColumns: cnt }))}
                        style={{
                          padding: "0.25rem 0.5rem",
                          fontSize: "0.76rem",
                          fontWeight: scrollOptions.freezeColumns === cnt ? 700 : 400,
                          borderColor: scrollOptions.freezeColumns === cnt ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: scrollOptions.freezeColumns === cnt ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                        }}
                      >
                        {cnt === 0 ? (te ? "లేవు" : "Off") : cnt}
                      </button>
                    ))}
                  </div>
                ) : null}

                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={scrollOptions.stickyHeader}
                    onChange={(e) => setScrollOptions((prev) => ({ ...prev, stickyHeader: e.target.checked }))}
                  />
                  <span>{te ? "శీర్షిక స్థిరంగా (Sticky Header)" : "Sticky Header"}</span>
                </label>

                {!scrollOptions.fitColumns ? (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={scrollOptions.topScrollbar}
                      onChange={(e) => setScrollOptions((prev) => ({ ...prev, topScrollbar: e.target.checked }))}
                    />
                    <span>{te ? "పైభాగ అడ్డు స్క్రోల్‌బార్" : "Top Horizontal Scrollbar"}</span>
                  </label>
                ) : null}

                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={scrollOptions.showScrollControls}
                    onChange={(e) => setScrollOptions((prev) => ({ ...prev, showScrollControls: e.target.checked }))}
                  />
                  <span>{te ? "త్వరిత స్క్రోల్ బటన్లు" : "Quick Scroll Bar"}</span>
                </label>

                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                  <span style={{ opacity: 0.75, fontWeight: 600 }}>{te ? "ఆటో-స్క్రోల్:" : "Auto-Scroll:"}</span>
                  {(
                    [
                      { id: "off" as const, label: te ? "ఆఫ్" : "Off" },
                      { id: "vertical" as const, label: te ? "కిందికి ↓" : "Down ↓" },
                      ...(!scrollOptions.fitColumns ? [{ id: "horizontal" as const, label: te ? "కుడికి →" : "Right →" }] : []),
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="date-picker"
                      onClick={() => setScrollOptions((prev) => ({ ...prev, autoScrollDir: opt.id }))}
                      style={{
                        padding: "0.25rem 0.55rem",
                        fontSize: "0.76rem",
                        fontWeight: scrollOptions.autoScrollDir === opt.id ? 700 : 400,
                        borderColor: scrollOptions.autoScrollDir === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                        background: scrollOptions.autoScrollDir === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                  {scrollOptions.autoScrollDir !== "off" ? (
                    <select
                      aria-label={te ? "ఆటో-స్క్రోల్ వేగం" : "Auto-Scroll Speed"}
                      className="date-picker"
                      value={scrollOptions.autoScrollSpeed}
                      onChange={(e) => setScrollOptions((prev) => ({ ...prev, autoScrollSpeed: e.target.value as AutoScrollSpeed }))}
                      style={{ padding: "0.22rem 0.45rem", fontSize: "0.75rem" }}
                    >
                      <option value="slow">{te ? "నెమ్మది" : "Slow"}</option>
                      <option value="medium">{te ? "మధ్యస్థం" : "Medium"}</option>
                      <option value="fast">{te ? "వేగం" : "Fast"}</option>
                    </select>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div
            style={{
              marginTop: "0.85rem",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.55rem",
              justifyContent: "center",
            }}
          >
            {[
              { k: t("filterModal.bhukti"), v: bhuktiMode === "dms" ? t("filterModal.dms") : t("filterModal.decimal") },
              { k: t("filterModal.dinaPramanam"), v: dinaPramanamMode === "gadiyalu" ? t("filterModal.ghatis") : t("filterModal.hours") },
              { k: t("filterModal.monthBasis"), v: basisWord(monthBasis) },
              { k: t("filterModal.grahaSancharam"), v: grahaMode === "sidereal" ? t("filterModal.sidereal") : grahaMode === "nirayana" ? t("filterModal.nirayana") : t("filterModal.both") },
              {
                k: te ? "గ్ర.ప్ర శైలి" : "Graha Pravesham",
                v: getEffectiveCellFormats(cellFormats, 4).grahaNameFormat === "first_letter"
                  ? (te ? "మొదటి అక్షరం (బు, శు, చ, ర)" : "First Letter (B, Sh, C, R)")
                  : getEffectiveCellFormats(cellFormats, 4).grahaNameFormat === "short"
                    ? (te ? "సంక్షిప్తం (బుధ, శు, చం, ర)" : "Short (Me, Ve, Mo, Su)")
                    : (te ? "పూర్తి పేరు" : "Complete Name"),
                onClick: () => {
                  const cur = getEffectiveCellFormats(cellFormats, 4).grahaNameFormat;
                  const next = cur === "full" ? "first_letter" : cur === "first_letter" ? "short" : "full";
                  setCellFormats((prev) => ({
                    ...prev,
                    grahaNameFormat: next,
                    colOverrides: {
                      ...(prev.colOverrides || {}),
                      4: { ...(prev.colOverrides?.[4] || {}), grahaNameFormat: next },
                    },
                  }));
                },
              },
              {
                k: te ? "సంవత్సరం" : "Year",
                v: monthBasis === "lunar"
                  ? (anchorDate >= "2027-04-07" && anchorDate <= "2028-03-26"
                    ? (te ? "శ్రీ ప్లవంగ (2027–2028)" : "Sri Plavanga (2027–2028)")
                    : anchorDate < "2027-04-07"
                      ? (te ? "శ్రీ పరాభవ (2026–2027)" : "Sri Parabhava (2026–2027)")
                      : (te ? "శ్రీ కీలక (2028–2029)" : "Sri Keelaka (2028–2029)"))
                  : anchorDate.slice(0, 4),
                onClick: openFilters,
                title: te ? "క్లిక్ చేసి సంవత్సరం మార్చండి" : "Click to change year",
              },
              {
                k: t("filterModal.location"),
                v: selectedLocation
                  ? `${(() => { const p = dn("place", locationPresetId); return p && p !== locationPresetId ? p : selectedLocation.location_name; })()} (${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lon.toFixed(4)})`
                  : t("filterModal.customLocation"),
                onClick: () => {
                  const el = document.getElementById("topnav-loc") || document.querySelector(".pg-utility-nav");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                },
                title: te ? "టాప్ నావిగేషన్ బార్‌లో లొకేషన్ మార్చండి" : "Change location in top navigation bar",
              },
            ].map((item) => (
              <span
                key={item.k}
                onClick={"onClick" in item ? item.onClick : undefined}
                title={"title" in item && item.title ? item.title : ("onClick" in item ? (te ? "క్లిక్ చేసి మార్చండి" : "Click to change") : undefined)}
                style={{
                  border: "1px solid var(--glass-border)",
                  background: "var(--pg-surface-3)",
                  borderRadius: "16px",
                  padding: "4px 10px",
                  fontSize: "0.76rem",
                  cursor: "onClick" in item ? "pointer" : "default",
                  transition: "all 0.15s ease",
                }}
              >
                <span style={{ opacity: 0.6 }}>{item.k}: </span>
                <strong>{item.v}</strong>
              </span>
            ))}
          </div>
        </section>

        {loading ? (
          <div className="loading" style={{ marginTop: "1rem" }}>
            {progressText || "Loading selected month..."}
          </div>
        ) : null}
        {error ? (
          <div className="loading" style={{ color: "#f87171", marginTop: "1rem" }}>
            {error}
          </div>
        ) : null}
        {warning && !error ? (
          <div className="loading" style={{ color: "#fbbf24", marginTop: "1rem" }}>
            {warning}
          </div>
        ) : null}

        {filtersOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("filterModal.title")}
            onClick={() => setFiltersOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10000,
              background: "rgba(0,0,0,0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "1rem",
            }}
          >
            <section
              className="glass-card"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "min(860px, 96vw)",
                maxHeight: "92vh",
                overflowY: "auto",
                background: "var(--pg-surface)",
                borderColor: "var(--pg-border)",
                backdropFilter: "none",
                WebkitBackdropFilter: "none",
              }}
            >
              <div className="card-header">
                <div className="planet-id">{t("filterModal.title")}</div>
                <button type="button" className="date-picker" onClick={() => setFiltersOpen(false)} style={{ padding: "0.3rem 0.7rem" }}>
                  {t("filterModal.close")}
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {/* సంవత్సరం ఎంపిక (Year Filter) */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", padding: "0.75rem 0.85rem", background: "var(--pg-surface-3, rgba(255,255,255,0.03))", border: "1px solid var(--pg-border-soft)", borderRadius: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                    <span className="data-label" style={{ fontWeight: 700, fontSize: "0.86rem", color: "var(--pg-text)" }}>
                      📅 {te ? "సంవత్సరం ఎంపిక (Year Filter)" : "Year Filter"}
                    </span>
                    <span style={{ fontSize: "0.72rem", opacity: 0.7 }}>
                      {te ? "సంవత్సరం లేదా సంవత్సర మాసాల ఎంపిక" : "Select Samvatsaram or Gregorian Year"}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                    {[
                      { id: "plavanga_whole", label: te ? "శ్రీ ప్లవంగ — సంవత్సరం మొత్తం (Whole Year)" : "Sri Plavanga — Whole Year", anchor: "2027-04-07", mb: "whole_year" as const },
                      { id: "plavanga", label: te ? "శ్రీ ప్లవంగ — నెలవారీ (2027 – 2028)" : "Sri Plavanga — Monthly", anchor: "2027-04-07", mb: "lunar" as const },
                      { id: "y2027", label: te ? "2027 (ఇంగ్లీష్)" : "2027 (Gregorian)", anchor: "2027-04-01", mb: "gregorian" as const },
                      { id: "y2028", label: te ? "2028 (ఇంగ్లీష్)" : "2028 (Gregorian)", anchor: "2028-01-01", mb: "gregorian" as const },
                      { id: "parabhava", label: te ? "శ్రీ పరాభవ (2026 – 2027)" : "Sri Parabhava (2026 – 2027)", anchor: "2027-03-22", mb: "lunar" as const },
                      { id: "keelaka", label: te ? "శ్రీ కీలక (2028 – 2029)" : "Sri Keelaka (2028 – 2029)", anchor: "2028-03-27", mb: "lunar" as const },
                    ].map((yOpt) => {
                      const isPlavanga = draftAnchorDate >= "2027-04-07" && draftAnchorDate <= "2028-03-26";
                      const isParabhava = draftAnchorDate < "2027-04-07";
                      const isKeelaka = draftAnchorDate > "2028-03-26";
                      const is2027 = draftAnchorDate.startsWith("2027");
                      const is2028 = draftAnchorDate.startsWith("2028");

                      let isSelected = false;
                      if (yOpt.id === "plavanga_whole") isSelected = isPlavanga && draftMonthBasis === "whole_year";
                      else if (yOpt.id === "plavanga") isSelected = isPlavanga && draftMonthBasis === "lunar";
                      else if (yOpt.id === "parabhava") isSelected = isParabhava && draftMonthBasis === "lunar";
                      else if (yOpt.id === "keelaka") isSelected = isKeelaka && draftMonthBasis === "lunar";
                      else if (yOpt.id === "y2027") isSelected = is2027 && draftMonthBasis === "gregorian";
                      else if (yOpt.id === "y2028") isSelected = is2028 && draftMonthBasis === "gregorian";

                      return (
                        <button
                          key={yOpt.id}
                          type="button"
                          className="date-picker"
                          onClick={() => {
                            setDraftAnchorDate(yOpt.anchor);
                            if (yOpt.mb) setDraftMonthBasis(yOpt.mb);
                          }}
                          style={{
                            padding: "0.32rem 0.7rem",
                            fontSize: "0.8rem",
                            opacity: isSelected ? 1 : 0.65,
                            borderColor: isSelected ? "var(--accent-secondary)" : "var(--glass-border)",
                            background: isSelected ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                            fontWeight: isSelected ? 700 : 500,
                          }}
                        >
                          {yOpt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 12 Telugu Lunar Months Fast Navigation */}
                  <div style={{ marginTop: "0.35rem", paddingTop: "0.45rem", borderTop: "1px dashed var(--pg-border-soft)" }}>
                    <div style={{ fontSize: "0.76rem", fontWeight: 700, marginBottom: "0.35rem", color: "var(--accent-secondary)" }}>
                      🌙 {te ? "శ్రీ ప్లవంగ నామ సంవత్సర మాసాలు (12 తెలుగు మాసాలు):" : "Sri Plavanga 12 Lunar Months:"}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "0.32rem" }}>
                      {PLAVANGA_LUNAR_MONTHS.map((m) => {
                        const isCurrentMonth = draftAnchorDate === m.anchor;
                        return (
                          <button
                            key={m.no}
                            type="button"
                            className="date-picker"
                            onClick={() => {
                              setDraftAnchorDate(m.anchor);
                              setDraftMonthBasis("lunar");
                            }}
                            style={{
                              padding: "0.3rem 0.5rem",
                              textAlign: "left",
                              display: "flex",
                              flexDirection: "column",
                              gap: "1px",
                              fontSize: "0.73rem",
                              opacity: isCurrentMonth ? 1 : 0.75,
                              borderColor: isCurrentMonth ? "var(--accent-secondary)" : "var(--glass-border)",
                              background: isCurrentMonth ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                              fontWeight: isCurrentMonth ? 700 : 400,
                            }}
                          >
                            <div style={{ color: "var(--pg-text)", fontWeight: 700 }}>
                              {te ? m.nameTe : m.nameEn}
                            </div>
                            <div style={{ fontSize: "0.67rem", opacity: 0.7 }}>
                              {m.range}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Month Basis */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="data-label">{te ? "మాస / కాల ఆధారం:" : "Month / Period Basis:"}</span>
                  {[
                    { id: "lunar" as const, label: t("filterModal.lunarMonth") },
                    { id: "saura" as const, label: te ? "సౌరమానం" : "Solar month" },
                    { id: "gregorian" as const, label: te ? "ఇంగ్లీష్ నెల" : "English month" },
                    { id: "whole_year" as const, label: te ? "🗓️ సంవత్సరం మొత్తం (Whole Year)" : "🗓️ Whole Year" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="date-picker"
                      onClick={() => setDraftMonthBasis(opt.id)}
                      style={{
                        padding: "0.35rem 0.7rem",
                        fontSize: "0.8rem",
                        opacity: draftMonthBasis === opt.id ? 1 : 0.6,
                        borderColor: draftMonthBasis === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                        background: draftMonthBasis === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                        fontWeight: draftMonthBasis === opt.id ? 700 : 400,
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Calendar heading lines */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", padding: "0.75rem 0.85rem", background: "var(--pg-surface-3, rgba(255,255,255,0.03))", border: "1px solid var(--pg-border-soft)", borderRadius: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                    <span className="data-label" style={{ fontWeight: 700, fontSize: "0.86rem", color: "var(--pg-text)" }}>
                      📌 {te ? "క్యాలెండర్ హెడ్డింగ్ వరుసలు (Calendar heading lines)" : "Calendar heading lines"}
                    </span>
                    <span style={{ fontSize: "0.72rem", opacity: 0.7 }}>
                      {te ? "వరుసల క్రమం & అమరిక" : "Layout & Visibility"}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                      {te ? "అమరిక విధానం (Layout Mode):" : "Layout Mode:"}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                      {[
                        { id: "separate" as const, label: te ? "3 వరుసలు (ఒక్కొక్కటి / 3 lines)" : "3 lines (One by one)" },
                        { id: "single" as const, label: te ? "1 వరుస (అన్నీ కలిపి / Single line)" : "1 line (All in single line)" },
                        { id: "combine_1_2" as const, label: te ? "1 & 2 ఒకే వరుసలో, 3 ప్రత్యేకంగా" : "Lines 1+2 single line, 3 single" },
                        { id: "combine_2_3" as const, label: te ? "1 ప్రత్యేకంగా, 2 & 3 ఒకే వరుసలో" : "Line 1 single, 2+3 single line" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className="date-picker"
                          onClick={() => setDraftMetaLayoutMode(opt.id)}
                          style={{
                            padding: "0.26rem 0.6rem",
                            fontSize: "0.75rem",
                            opacity: draftMetaLayoutMode === opt.id ? 1 : 0.65,
                            borderColor: draftMetaLayoutMode === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            background: draftMetaLayoutMode === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                            fontWeight: draftMetaLayoutMode === opt.id ? 700 : 500,
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                      {te ? "ప్రదర్శించాల్సిన అంశాలు (Items):" : "Visible Items:"}
                    </div>
                    {[
                      { label: te ? "1. సంవత్సరం + మాసం (Samvatsara + Masa)" : "1. Samvatsara + Masa", idx: 0 },
                      { label: te ? "2. శాలివాహన శక + కలియుగాబ్దం (Shalivahana Shaka + Kali year)" : "2. Shalivahana Shaka + Kali year", idx: 1 },
                      { label: te ? "3. హిజ్రీ + ఫసలీ సంవత్సరం (Hijri + Fasali year)" : "3. Hijri + Fasali year", idx: 2 },
                    ].map((item) => (
                      <label key={item.idx} style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={draftMetaLines[item.idx] ?? true}
                          onChange={(event) => {
                            const next = [...draftMetaLines];
                            next[item.idx] = event.target.checked;
                            setDraftMetaLines(next);
                          }}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div style={{ background: "rgba(217,119,6,0.06)", border: "1px dashed rgba(217,119,6,0.25)", borderRadius: "6px", padding: "0.45rem 0.65rem", marginTop: "0.15rem" }}>
                    <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--accent-secondary)", marginBottom: "0.25rem", textTransform: "uppercase" }}>
                      {te ? "హెడ్డింగ్ ప్రివ్యూ (Heading Preview):" : "Heading Preview:"}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "0.8rem", fontWeight: 600 }}>
                      {formatHeadingLines(metaHeadingLines, draftMetaLines, draftMetaLayoutMode).map((l, i) => (
                        <div key={i} style={{ color: "var(--pg-text)" }}>{l}</div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Columns Management & In-line Cell Formatters */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <span className="data-label" style={{ fontWeight: 700, fontSize: "0.88rem" }}>{t("filterModal.columns")}</span>
                      <button
                        type="button"
                        className="date-picker"
                        style={{ padding: "0.2rem 0.55rem", fontSize: "0.75rem" }}
                        onClick={() => setDraftVisibleCols(Array(TOTAL_COLUMNS).fill(true))}
                      >
                        {t("filterModal.all")}
                      </button>
                      <button
                        type="button"
                        className="date-picker"
                        style={{ padding: "0.2rem 0.55rem", fontSize: "0.75rem" }}
                        onClick={() => setDraftVisibleCols(Array(TOTAL_COLUMNS).fill(false))}
                      >
                        {t("filterModal.none")}
                      </button>
                      <button
                        type="button"
                        className="date-picker"
                        style={{ padding: "0.2rem 0.55rem", fontSize: "0.75rem" }}
                        onClick={() => setDraftColumnOrder([...DEFAULT_COLUMN_ORDER])}
                        title={te ? "డిఫాల్ట్ క్రమానికి పునరుద్ధరించు" : "Reset to default column order"}
                      >
                        🔄 {te ? "డిఫాల్ట్ క్రమం" : "Default Order"}
                      </button>
                    </div>
                  </div>

                  {/* Quick Presets Bar */}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap", padding: "0.45rem 0.65rem", background: "rgba(217, 119, 6, 0.05)", border: "1px solid rgba(217, 119, 6, 0.22)", borderRadius: "6px" }}>
                    <span className="data-label" style={{ fontWeight: 600, fontSize: "0.76rem" }}>🎨 {t("filterModal.presetsLabel")}:</span>
                    <button
                      type="button"
                      className="date-picker"
                      onClick={() => applyPreset("traditional")}
                      style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                    >
                      🌟 {t("filterModal.presetTraditional")}
                    </button>
                    <button
                      type="button"
                      className="date-picker"
                      onClick={() => applyPreset("standard")}
                      style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                    >
                      {t("filterModal.presetStandard")}
                    </button>
                    <button
                      type="button"
                      className="date-picker"
                      onClick={() => applyPreset("clock")}
                      style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                    >
                      ⏰ {t("filterModal.presetClock")}
                    </button>
                    <button
                      type="button"
                      className="date-picker"
                      onClick={() => applyPreset("ghatis")}
                      style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                    >
                      ⌛ {t("filterModal.presetGhatis")}
                    </button>
                  </div>

                  {/* 21 Columns Inline List: Left (Name), Middle (Live format selector & preview), Right (Edit + Up + Down) */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                    {draftColumnOrder.map((idx, orderIndex) => {
                      const h = activeHeaders[idx];
                      const isEditing = editingCol === idx;
                      const previewStr = getColumnDisplayPreview(idx, draftCellFormats, te, draftBhuktiMode, draftDinaPramanamMode);
                      const colOpts = getColumnFormatOptions(
                        idx,
                        draftCellFormats,
                        te,
                        draftBhuktiMode,
                        draftDinaPramanamMode,
                        updateColFormat,
                        setDraftBhuktiMode,
                        setDraftDinaPramanamMode,
                      );

                      return (
                        <div
                          key={`col-card-${idx}`}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            border: isEditing ? "1px solid var(--accent-secondary)" : "1px solid var(--pg-border-soft)",
                            borderRadius: "6px",
                            background: isEditing ? "var(--pg-surface-2, rgba(255,255,255,0.06))" : "var(--pg-surface-1, #fff)",
                            transition: "all 0.15s ease",
                            boxShadow: isEditing ? "0 2px 8px rgba(0,0,0,0.06)" : "none",
                          }}
                        >
                          {/* Row Header */}
                          <div
                            draggable
                            onDragStart={() => setDraggedColumnIndex(orderIndex)}
                            onDragEnd={() => setDraggedColumnIndex(null)}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                              event.preventDefault();
                              if (draggedColumnIndex == null || draggedColumnIndex === orderIndex) return;
                              const next = [...draftColumnOrder];
                              const [moved] = next.splice(draggedColumnIndex, 1);
                              if (moved == null) return;
                              next.splice(orderIndex, 0, moved);
                              setDraftColumnOrder(next);
                              setDraggedColumnIndex(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "0.5rem",
                              fontSize: "0.82rem",
                              padding: "0.42rem 0.65rem",
                              cursor: "grab",
                              opacity: draggedColumnIndex === orderIndex ? 0.45 : 1,
                            }}
                          >
                            {/* Left: Drag Handle + Checkbox + Column Name */}
                            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: "140px", flexShrink: 0 }}>
                              <span aria-hidden="true" style={{ color: "var(--pg-muted)", fontSize: "0.95rem", cursor: "grab" }}>⋮⋮</span>
                              <input
                                type="checkbox"
                                checked={draftVisibleCols[idx] ?? true}
                                onChange={(e) => {
                                  const next = [...draftVisibleCols];
                                  next[idx] = e.target.checked;
                                  setDraftVisibleCols(next);
                                }}
                              />
                              <span style={{ fontWeight: 600 }}>{h}</span>
                            </div>

                            {/* Middle: Format Style Selector Dropdown + Live Preview Badge */}
                            <div
                              style={{
                                flex: 1,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "0.45rem",
                                minWidth: 0,
                                padding: "0 0.5rem",
                              }}
                            >
                              {colOpts.options.length > 0 && (
                                <select
                                  value={colOpts.currentValue}
                                  onChange={(e) => colOpts.onChange(e.target.value)}
                                  title={te ? "సెల్ ఫార్మాట్ శైలిని ఎంచుకోండి" : "Choose cell format style"}
                                  style={{
                                    padding: "0.22rem 0.5rem",
                                    fontSize: "0.76rem",
                                    fontWeight: 600,
                                    borderRadius: "5px",
                                    border: "1px solid var(--accent-secondary, #b45309)",
                                    background: "var(--pg-surface-1, #fff)",
                                    color: "var(--pg-text)",
                                    maxWidth: "280px",
                                    cursor: "pointer",
                                  }}
                                >
                                  {colOpts.options.map((opt) => (
                                    <option key={opt.val} value={opt.val}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <span
                                onClick={() => setEditingCol(isEditing ? null : idx)}
                                title={te ? "క్లిక్ చేసి మరిన్ని వివరాలు మార్చండి" : "Click to customize style"}
                                style={{
                                  background: "rgba(217, 119, 6, 0.08)",
                                  border: "1px solid rgba(217, 119, 6, 0.25)",
                                  color: "var(--accent-secondary, #b45309)",
                                  padding: "0.22rem 0.65rem",
                                  borderRadius: "9999px",
                                  fontSize: "0.75rem",
                                  fontWeight: 600,
                                  whiteSpace: "nowrap",
                                  textOverflow: "ellipsis",
                                  overflow: "hidden",
                                  maxWidth: "260px",
                                  cursor: "pointer",
                                }}
                              >
                                {previewStr}
                              </span>
                            </div>

                            {/* Right: Edit button + Up + Down */}
                            <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginInlineStart: "auto", flexShrink: 0 }}>
                              <button
                                type="button"
                                className="date-picker"
                                onClick={() => setEditingCol(isEditing ? null : idx)}
                                style={{
                                  padding: "0.22rem 0.6rem",
                                  fontSize: "0.75rem",
                                  background: isEditing ? "var(--accent-secondary)" : undefined,
                                  color: isEditing ? "#ffffff" : undefined,
                                  borderColor: isEditing ? "var(--accent-secondary)" : undefined,
                                  fontWeight: 600,
                                }}
                              >
                                {isEditing ? "✕" : (te ? "🎨 మార్చు" : "🎨 Edit")}
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${h} up`}
                                disabled={orderIndex === 0}
                                onClick={() => {
                                  const next = [...draftColumnOrder];
                                  [next[orderIndex - 1], next[orderIndex]] = [next[orderIndex], next[orderIndex - 1]];
                                  setDraftColumnOrder(next);
                                }}
                                style={{ padding: "0.22rem 0.45rem", fontSize: "0.75rem" }}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${h} down`}
                                disabled={orderIndex === draftColumnOrder.length - 1}
                                onClick={() => {
                                  const next = [...draftColumnOrder];
                                  [next[orderIndex], next[orderIndex + 1]] = [next[orderIndex + 1], next[orderIndex]];
                                  setDraftColumnOrder(next);
                                }}
                                style={{ padding: "0.22rem 0.45rem", fontSize: "0.75rem" }}
                              >
                                ↓
                              </button>
                            </div>
                          </div>

                          {/* Inline Format Drawer (rendered when isEditing) */}
                          {isEditing && (
                            <div
                              style={{
                                padding: "0.6rem 0.8rem",
                                background: "rgba(217, 119, 6, 0.03)",
                                borderTop: "1px dashed var(--pg-border-soft)",
                                display: "flex",
                                flexDirection: "column",
                                gap: "0.45rem",
                              }}
                            >
                              {/* 0: సూ.ఉ & 1: సూ.అ */}
                              {(idx === 0 || idx === 1) && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? `${h} సమయ శైలి:` : `${h} Time Format:`}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "telugu" as const, label: idx === 1 ? (te ? "సా 6:17 (వేదిక్ సమయం)" : "6:17 PM (Vedic tag)") : (te ? "ఉ 6:00 (వేదిక్ సమయం)" : "6:00 AM (Vedic tag)") },
                                        { id: "clock12_plain" as const, label: idx === 1 ? (te ? "6:17 (కేవలం సమయం / No tag line & AM/PM)" : "6:17 (Plain 12h - No tag/AM/PM)") : (te ? "6:00 (కేవలం సమయం / No tag line & AM/PM)" : "6:00 (Plain 12h - No tag/AM/PM)") },
                                        { id: "clock12" as const, label: idx === 1 ? "6:17 PM (12h AM/PM)" : "6:00 AM (12h AM/PM)" },
                                        { id: "clock24" as const, label: idx === 1 ? "18:17 (24h)" : "06:00 (24h)" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.sunriseFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { sunriseFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: "తెలుగు (౦-౯)" },
                                      { id: "english" as const, label: "ఇంగ్లీష్ (0-9)" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = (curEff.timeNumerals ?? curEff.numerals) === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { numerals: numOpt.id, timeNumerals: numOpt.id })}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      className="date-picker"
                                      onClick={() => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        updateColFormat(idx, { sunriseFormat: curEff.sunriseFormat, numerals: curEff.numerals, timeNumerals: curEff.timeNumerals }, true);
                                      }}
                                      style={{ marginInlineStart: "auto", padding: "0.2rem 0.45rem", fontSize: "0.72rem" }}
                                    >
                                      🔗 {te ? "సూర్యోదయం & సూర్యాస్తమయం రెండింటికీ" : "Apply to both"}
                                    </button>
                                  </div>
                                </>
                              )}

                              {/* 2: ఇం.తే (English Date) */}
                              {idx === 2 && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "ఇంగ్లీష్ తేదీ శైలి:" : "English Date Format:"}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "short" as const, num: "english" as const, label: "22-03-2027" },
                                        { id: "short_te" as const, num: "telugu" as const, label: "౨౨-౦౩-౨౦౨౭" },
                                        { id: "numeric_hyphen" as const, num: "english" as const, label: "22 - 03 - 2027" },
                                        { id: "numeric_hyphen_te" as const, num: "telugu" as const, label: "౨౨ - ౦౩ - ౨౦౨౭" },
                                        { id: "telugu_long" as const, num: "telugu" as const, label: "౨౨ మార్చి, ౨౦౨౭" },
                                        { id: "english_long" as const, num: "english" as const, label: "22 march 2027" },
                                        { id: "day_month" as const, num: "telugu" as const, label: te ? "౨౨ మార్చి" : "22 Mar" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.dateFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { dateFormat: opt.id, numerals: opt.num })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: "తెలుగు (౦-౯)" },
                                      { id: "english" as const, label: "ఇంగ్లీష్ (0-9)" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.numerals === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => {
                                            const newDateFormat =
                                              numOpt.id === "english"
                                                ? curEff.dateFormat === "short_te"
                                                  ? "short"
                                                  : curEff.dateFormat === "numeric_hyphen_te"
                                                    ? "numeric_hyphen"
                                                    : curEff.dateFormat
                                                : curEff.dateFormat === "short"
                                                  ? "short_te"
                                                  : curEff.dateFormat === "numeric_hyphen"
                                                    ? "numeric_hyphen_te"
                                                    : curEff.dateFormat;
                                            updateColFormat(idx, { numerals: numOpt.id, dateFormat: newDateFormat });
                                          }}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </>
                              )}

                              {/* 3: శ.తే (Shaka Date) */}
                              {idx === 3 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "శక తేదీ శైలి:" : "Shaka Date Format:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "telugu" as const, label: "౨౨" },
                                      { id: "english" as const, label: "22" },
                                      { id: "telugu_label" as const, label: "శక ౨౨" },
                                      { id: "english_label" as const, label: "Shaka 22" },
                                    ].map((opt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.shakaFormat === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { shakaFormat: opt.id })}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 4: గ్ర.ప్ర (Graha Pravesham) */}
                              {idx === 4 && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "గ్రహ నామ శైలి (గ్రహ ప్రవేశం):" : "Planet Name Style (Graha Pravesham):"}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "full" as const, label: te ? "పూర్తి పేరు (బుధ)" : "Complete Name (Mercury)" },
                                        { id: "first_letter" as const, label: te ? "మొదటి అక్షరం (బు)" : "First Letter (B)" },
                                        { id: "short" as const, label: te ? "సంక్షిప్తం (బుధ, శు, చం, ర)" : "Short (Me, Ve, Mo, Su)" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.grahaNameFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { grahaNameFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "గ్రహ సంచారం రకం:" : "Planetary Motion Scope:"}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "ingress" as const, label: te ? "ప్రవేశం మాత్రమే" : "Ingress only" },
                                        { id: "crossings" as const, label: te ? "దాటడం" : "Crossings only" },
                                        { id: "both" as const, label: te ? "ప్రవేశం + దాటడం" : "Both" },
                                      ].map((opt) => (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => setDraftGrahaScope(opt.id)}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: draftGrahaScope === opt.id ? 1 : 0.65,
                                            borderColor: draftGrahaScope === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: draftGrahaScope === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </>
                              )}

                              {/* 5: వారం (Vara) */}
                              {idx === 5 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "వారం శైలి:" : "Vara Style:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "full" as const, label: te ? "పూర్తి పేరు (సోమవారం)" : "Full (Monday)" },
                                      { id: "short" as const, label: te ? "సంక్షిప్తం (సోమ)" : "Short (Mon)" },
                                    ].map((opt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.varaFormat === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { varaFormat: opt.id })}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 6: తిథి, 7: నక్షత్రం, 8: యోగం, 9: కరణం */}
                              {(idx >= 6 && idx <= 9) && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? `${h} ప్రదర్శన శైలి:` : `${h} Display Style:`}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "traditional" as const, label: "౨౫-౧౯ సా 4:14కు" },
                                        { id: "clock12_plain" as const, label: te ? "4:14 (కేవలం సమయం)" : "4:14 (Plain 12h)" },
                                        { id: "ghatis_only" as const, label: "౨౫-౧౯" },
                                        { id: "ghatis_ku" as const, label: "౨౫-౧౯ కు" },
                                        { id: "clock_telugu" as const, label: "సా 4:14కు" },
                                        { id: "clock12" as const, label: "6:00 AM" },
                                        { id: "name_only" as const, label: te ? "పేరు మాత్రమే" : "Name only" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.angaFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { angaFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: "తెలుగు (౧, ౨, ౩)" },
                                      { id: "english" as const, label: "ఇంగ్లీష్ (1, 2, 3)" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = (curEff.ghatiNumerals ?? curEff.numerals) === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { numerals: numOpt.id, ghatiNumerals: numOpt.id, timeNumerals: numOpt.id })}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      className="date-picker"
                                      onClick={() => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        updateColFormat(idx, {
                                          angaFormat: curEff.angaFormat,
                                          numerals: curEff.numerals,
                                          ghatiNumerals: curEff.ghatiNumerals,
                                          timeNumerals: curEff.timeNumerals,
                                        }, true);
                                      }}
                                      style={{ marginInlineStart: "auto", padding: "0.2rem 0.45rem", fontSize: "0.72rem" }}
                                    >
                                      🔗 {te ? "అన్ని అంగాలకూ వర్తించు" : "Apply to all Angas"}
                                    </button>
                                  </div>
                                </>
                              )}

                              {/* 10: వర్జ్యం / అమృతం (Merged Column) */}
                              {idx === 10 && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? `${h} సమయ పరిధి శైలి:` : `${h} Range Format:`}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "telugu_la" as const, label: "ఉ 6:00 ల 9:00 కు" },
                                        { id: "clock12_plain" as const, label: te ? "6:00 to 9:00 (12 గం - AM/PM లేకుండా)" : "6:00 to 9:00 (12h plain)" },
                                        { id: "clock12" as const, label: "6:00am to 9:00 pm" },
                                        { id: "clock24" as const, label: "06:00 - 21:00" },
                                        { id: "ghatis" as const, label: "12.30 - 15.00 ఘ" },
                                        { id: "telugu_range" as const, label: "ఉ 6:00 నుండి 9:00 వరకు" },
                                        { id: "telugu_hyphen" as const, label: "ఉ 6:00 - 9:00కు" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.inauspiciousFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { inauspiciousFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: "తెలుగు" },
                                      { id: "english" as const, label: "ఇంగ్లీష్" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.numerals === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { numerals: numOpt.id, timeNumerals: numOpt.id })}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </>
                              )}

                              {/* 11: పాతాలు (Patalu) */}
                              {idx === 11 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "పాతాలు ప్రదర్శన శైలి:" : "Patalu Display Style:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "telugu_full" as const, label: "వైధృతి పాత ప్రారంభం: ప 09:33 మధ్య: ప 10:40 అంత్యం: ప 12:47" },
                                      { id: "clock12_full" as const, label: "వైధృతి పాత ప్రారంభం: 08:33 AM, మధ్య: 10:40 AM ,అంత్యం: 12:47 PM" },
                                      { id: "arrows" as const, label: "09:33 → 10:40 → 12:47" },
                                      { id: "mid_only" as const, label: "మధ్య: ప 10:40" },
                                      { id: "name_only" as const, label: "వైధృతి పాత" },
                                    ].map((opt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.pataluFormat === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { pataluFormat: opt.id })}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 12: గ్రహ సంచారం (Graha Sancharam) */}
                              {idx === 12 && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "గ్రహ సంచారం ప్రదర్శన శైలి:" : "Graha Sancharam Style:"}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "telugu_dms" as const, label: "శతభిష 1 బుధ ప 10.05 310°00'00\"" },
                                        { id: "telugu_nodms" as const, label: "శతభిష 1 బుధ ప 10.05" },
                                        { id: "clock_dms" as const, label: "శతభిష 1 బుధ 10.05 AM 310°00'00\"" },
                                        { id: "clock_nodms" as const, label: "శతభిష 1 బుధ 10.05 AM" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.grahaSancharamFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { grahaSancharamFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "గణిత ఆధారం:" : "Calculation Base:"}</span>
                                    {[
                                      { id: "nirayana" as const, label: t("filterModal.nirayana") },
                                      { id: "sidereal" as const, label: t("filterModal.sidereal") },
                                      { id: "both" as const, label: t("filterModal.both") },
                                    ].map((opt) => (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        className="date-picker"
                                        onClick={() => setDraftGrahaMode(opt.id)}
                                        style={{
                                          padding: "0.2rem 0.45rem",
                                          fontSize: "0.72rem",
                                          opacity: draftGrahaMode === opt.id ? 1 : 0.65,
                                          borderColor: draftGrahaMode === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                                          background: draftGrahaMode === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                        }}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}

                              {/* 13: దిన ప్రమాణం (Dina Pramanam) */}
                              {idx === 13 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "దిన ప్రమాణం విధానం:" : "Dina Pramanam Style:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "ghatis_hyphen" as const, mode: "gadiyalu" as const, label: te ? "ఘటీ-విఘటీ (౩౦-౫౯ ఘ)" : "Ghati-Vighati (30-59 gh)" },
                                      { id: "hours_min" as const, mode: "hrs" as const, label: te ? "గంటలు-నిమిషాలు (12:24)" : "Hours-Minutes (12:24)" },
                                      { id: "ghatis_decimal" as const, mode: "gadiyalu" as const, label: te ? "దశాంశ గడియలు (30.98 ఘ)" : "Decimal Ghatis (30.98 gh)" },
                                      { id: "hours_decimal" as const, mode: "hrs" as const, label: te ? "దశాంశ గంటలు (12.40 hrs)" : "Decimal Hours (12.40 hrs)" },
                                    ].map((opt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.dinaPramanamFormat === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => {
                                            setDraftDinaPramanamMode(opt.mode);
                                            updateColFormat(idx, { dinaPramanamFormat: opt.id });
                                          }}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.25rem" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: te ? "తెలుగు (౩౦-౫౯ ఘ)" : "Telugu (౩౦-౫౯)" },
                                      { id: "english" as const, label: te ? "ఇంగ్లీష్ (30-59 gh)" : "English (30-59)" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = (curEff.ghatiNumerals ?? curEff.numerals) === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { numerals: numOpt.id, ghatiNumerals: numOpt.id, timeNumerals: numOpt.id })}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 14: భుక్తి (Bhukti) */}
                              {idx === 14 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "రవి భుక్తి శైలి:" : "Bhukti Style:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "dms" as const, label: "DMS (0° 59′ 08″)" },
                                      { id: "decimal" as const, label: "Decimal (0.9856°)" },
                                    ].map((opt) => (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        className="date-picker"
                                        onClick={() => setDraftBhuktiMode(opt.id)}
                                        style={{
                                          padding: "0.22rem 0.5rem",
                                          fontSize: "0.74rem",
                                          opacity: draftBhuktiMode === opt.id ? 1 : 0.65,
                                          borderColor: draftBhuktiMode === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                                          background: draftBhuktiMode === opt.id ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          fontWeight: draftBhuktiMode === opt.id ? 700 : 400,
                                        }}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* 15: పండుగలు (Festivals) */}
                              {idx === 15 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "పండుగలు శైలి:" : "Festivals Style:"}</div>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                    {[
                                      { id: "with_icon" as const, label: "🎉 పండుగ పేరు (చిహ్నంతో)" },
                                      { id: "plain" as const, label: "పండుగ పేరు (సాధారణ టెక్స్ట్)" },
                                    ].map((opt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = curEff.festivalFormat === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { festivalFormat: opt.id })}
                                          style={{
                                            padding: "0.22rem 0.5rem",
                                            fontSize: "0.74rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                            fontWeight: isActive ? 700 : 400,
                                          }}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 16: దుర్ముహూర్తం, 17: రాహుకాలం, 18: యమగండం, 19: గుళిక */}
                              {(idx >= 16 && idx <= 19) && (
                                <>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                                    <div style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? `${h} సమయ పరిధి శైలి:` : `${h} Range Format:`}</div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                                      {[
                                        { id: "telugu_la" as const, label: "ఉ 6:00 ల 9:00 కు" },
                                        { id: "clock12_plain" as const, label: te ? "6:00 ల 9:00కు (కేవలం సమయం)" : "6:00 to 9:00 (Plain 12h)" },
                                        { id: "clock12" as const, label: "6:00 AM to 9:00 PM" },
                                        { id: "clock24" as const, label: "06:00 - 21:00" },
                                        { id: "ghatis" as const, label: "12.30 - 15.00 ఘ" },
                                        { id: "telugu_range" as const, label: "ఉ 6:00 నుండి 9:00 వరకు" },
                                        { id: "telugu_hyphen" as const, label: "ఉ 6:00 - 9:00కు" },
                                      ].map((opt) => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        const isActive = curEff.inauspiciousFormat === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            className="date-picker"
                                            onClick={() => updateColFormat(idx, { inauspiciousFormat: opt.id })}
                                            style={{
                                              padding: "0.22rem 0.5rem",
                                              fontSize: "0.74rem",
                                              opacity: isActive ? 1 : 0.65,
                                              borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                              background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                              fontWeight: isActive ? 700 : 400,
                                            }}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                    <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{te ? "అంకెలు:" : "Numerals:"}</span>
                                    {[
                                      { id: "telugu" as const, label: "తెలుగు" },
                                      { id: "english" as const, label: "ఇంగ్లీష్" },
                                    ].map((numOpt) => {
                                      const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                      const isActive = (curEff.timeNumerals ?? curEff.numerals) === numOpt.id;
                                      return (
                                        <button
                                          key={numOpt.id}
                                          type="button"
                                          className="date-picker"
                                          onClick={() => updateColFormat(idx, { numerals: numOpt.id, timeNumerals: numOpt.id })}
                                          style={{
                                            padding: "0.2rem 0.45rem",
                                            fontSize: "0.72rem",
                                            opacity: isActive ? 1 : 0.65,
                                            borderColor: isActive ? "var(--accent-secondary)" : "var(--glass-border)",
                                            background: isActive ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                                          }}
                                        >
                                          {numOpt.label}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      className="date-picker"
                                      onClick={() => {
                                        const curEff = getEffectiveCellFormats(draftCellFormats, idx);
                                        updateColFormat(idx, {
                                          inauspiciousFormat: curEff.inauspiciousFormat,
                                          numerals: curEff.numerals,
                                          timeNumerals: curEff.timeNumerals,
                                        }, true);
                                      }}
                                      style={{ marginInlineStart: "auto", padding: "0.2rem 0.45rem", fontSize: "0.72rem" }}
                                    >
                                      🔗 {te ? "అన్ని అశుభ కాలాలకూ వర్తించు" : "Apply to all inauspicious"}
                                    </button>
                                  </div>
                                </>
                              )}

                              {/* Done closing button */}
                              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "0.2rem" }}>
                                <button
                                  type="button"
                                  className="date-picker"
                                  onClick={() => setEditingCol(null)}
                                  style={{ padding: "0.2rem 0.6rem", fontSize: "0.74rem", borderColor: "var(--accent-secondary)", fontWeight: 600 }}
                                >
                                  ✓ {te ? "పూర్తయింది" : "Done"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Planets Selection */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span className="data-label">{t("filterModal.planets")}</span>
                    <button
                      type="button"
                      className="date-picker"
                      style={{ padding: "0.2rem 0.55rem", fontSize: "0.75rem" }}
                      onClick={() => setDraftSelectedPlanets(new Set(ALL_PLANETS.map((p) => p.key)))}
                    >
                      {t("filterModal.all")}
                    </button>
                    <button
                      type="button"
                      className="date-picker"
                      style={{ padding: "0.2rem 0.55rem", fontSize: "0.75rem" }}
                      onClick={() => setDraftSelectedPlanets(new Set())}
                    >
                      {t("filterModal.none")}
                    </button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                    {ALL_PLANETS.map((p) => (
                      <label key={p.key} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.82rem" }}>
                        <input
                          type="checkbox"
                          checked={draftSelectedPlanets.has(p.key)}
                          onChange={(e) => {
                            const next = new Set(draftSelectedPlanets);
                            if (e.target.checked) next.add(p.key);
                            else next.delete(p.key);
                            setDraftSelectedPlanets(next);
                          }}
                        />
                        <span>{p.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                  <button type="button" className="date-picker" onClick={() => setFiltersOpen(false)} style={{ padding: "0.4rem 0.8rem" }}>
                    {t("filterModal.cancel")}
                  </button>
                  <button type="button" className="date-picker" onClick={applyFilters} style={{ padding: "0.4rem 0.8rem", borderColor: "var(--accent-secondary)" }}>
                    {t("filterModal.apply")}
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {!error && monthDates.length > 0 ? (
          <section
            className="glass-card"
            style={{
              marginTop: "1rem",
              width: "100%",
              maxWidth: "100%",
              marginInline: "auto",
              overflow: "visible",
              position: "relative",
              zIndex: 1,
              ...(scrollOptions.fitColumns ? { padding: "0.75rem 0.65rem" } : {}),
            }}
          >
            <div className="pg-panchang-meta-heading" aria-label="Calendar headings">
              {displayedHeadingLines.map((line, index) => (
                <div key={`meta-line-${index}`} className="pg-panchang-meta-line">{line}</div>
              ))}
            </div>

            {scrollOptions.showScrollControls ? (
              <div
                style={{
                  marginTop: "0.75rem",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                  padding: "0.45rem 0.65rem",
                  borderRadius: "8px",
                  border: "1px solid var(--pg-border-soft)",
                  background: "var(--pg-surface-3, rgba(255,255,255,0.03))",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, opacity: 0.75, marginRight: "0.2rem" }}>
                    {te ? "స్క్రోల్:" : "Scroll:"}
                  </span>
                  {!scrollOptions.fitColumns ? (
                    <>
                      <button type="button" className="date-picker" title={te ? "ఎడమ చివరకు" : "Scroll to Start"} onClick={() => scrollTableHoriz("start")} style={{ padding: "0.22rem 0.5rem", fontSize: "0.75rem" }}>
                        ⏮
                      </button>
                      <button type="button" className="date-picker" title={te ? "ఎడమకు" : "Scroll Left"} onClick={() => scrollTableHoriz(-320)} style={{ padding: "0.22rem 0.55rem", fontSize: "0.75rem" }}>
                        ◀ {te ? "ఎడమ" : "Left"}
                      </button>
                      <button type="button" className="date-picker" title={te ? "కుడికి" : "Scroll Right"} onClick={() => scrollTableHoriz(320)} style={{ padding: "0.22rem 0.55rem", fontSize: "0.75rem" }}>
                        {te ? "కుడి" : "Right"} ▶
                      </button>
                      <button type="button" className="date-picker" title={te ? "కుడి చివరకు" : "Scroll to End"} onClick={() => scrollTableHoriz("end")} style={{ padding: "0.22rem 0.5rem", fontSize: "0.75rem" }}>
                        ⏭
                      </button>
                      <span style={{ opacity: 0.3, marginInline: "0.15rem" }}>|</span>
                    </>
                  ) : null}
                  <button type="button" className="date-picker" title={te ? "పైకి" : "Scroll to Top"} onClick={() => scrollTableVert("top")} style={{ padding: "0.22rem 0.55rem", fontSize: "0.75rem" }}>
                    ▲ {te ? "పైకి" : "Top"}
                  </button>
                  <button type="button" className="date-picker" title={te ? "కిందికి" : "Scroll to Bottom"} onClick={() => scrollTableVert("bottom")} style={{ padding: "0.22rem 0.55rem", fontSize: "0.75rem" }}>
                    ▼ {te ? "కిందికి" : "Bottom"}
                  </button>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions((prev) => ({
                      ...prev,
                      fitColumns: !prev.fitColumns,
                      autoScrollDir: prev.fitColumns && prev.autoScrollDir === "horizontal" ? "vertical" : prev.autoScrollDir,
                    }))}
                    style={{
                      padding: "0.22rem 0.55rem",
                      fontSize: "0.74rem",
                      borderColor: scrollOptions.fitColumns ? "var(--accent-secondary)" : undefined,
                      background: scrollOptions.fitColumns ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                      fontWeight: scrollOptions.fitColumns ? 700 : 400,
                    }}
                    title={te ? "అన్ని స్తంభాలు ఒకేసారి vs విశాల పట్టిక" : "Toggle Fit All Columns vs Wide Table"}
                  >
                    {scrollOptions.fitColumns
                      ? (te ? "↔ అన్ని స్తంభాలు (Fit Width)" : "↔ Fit All Columns")
                      : (te ? "⇄ విశాల పట్టిక (Wide)" : "⇄ Wide Table")}
                  </button>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions((prev) => ({ ...prev, mode: prev.mode === "box" ? "page" : "box" }))}
                    style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                    title={te ? "స్క్రోల్ మోడ్ మార్చండి" : "Toggle Scroll Box vs Full Page"}
                  >
                    {scrollOptions.mode === "box"
                      ? (te ? `📦 బాక్స్ (${SCROLL_HEIGHT_MAP[scrollOptions.height]})` : `📦 Box (${SCROLL_HEIGHT_MAP[scrollOptions.height]})`)
                      : (te ? "📄 పూర్తి పేజీ" : "📄 Full Page")}
                  </button>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptions((prev) => ({
                      ...prev,
                      autoScrollDir: prev.autoScrollDir === "off" ? "vertical" : "off",
                    }))}
                    style={{
                      padding: "0.22rem 0.55rem",
                      fontSize: "0.74rem",
                      borderColor: scrollOptions.autoScrollDir !== "off" ? "var(--accent-secondary)" : undefined,
                      background: scrollOptions.autoScrollDir !== "off" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.14))" : undefined,
                      fontWeight: scrollOptions.autoScrollDir !== "off" ? 700 : 400,
                    }}
                  >
                    {scrollOptions.autoScrollDir !== "off"
                      ? (te ? "⏸ ఆటో-స్క్రోల్ ఆపు" : "⏸ Pause Auto")
                      : (te ? "▶ ఆటో-స్క్రోల్" : "▶ Auto-Scroll")}
                  </button>
                  <button
                    type="button"
                    className="date-picker"
                    onClick={() => setScrollOptionsOpen((v) => !v)}
                    style={{ padding: "0.22rem 0.55rem", fontSize: "0.74rem" }}
                  >
                    ⚙️ {te ? "ఎంపికలు" : "Options"}
                  </button>
                </div>
              </div>
            ) : null}

            {!scrollOptions.fitColumns && scrollOptions.topScrollbar && tableScrollWidth > 0 ? (
              <div
                ref={topScrollRef}
                onScroll={syncScrollFromTop}
                aria-label={te ? "పై అడ్డు స్క్రోల్‌బార్" : "Top horizontal scrollbar"}
                style={{
                  marginTop: "0.5rem",
                  overflowX: "auto",
                  overflowY: "hidden",
                  height: "14px",
                  borderRadius: "4px",
                  background: "var(--pg-surface-3, rgba(0,0,0,0.06))",
                }}
              >
                <div style={{ width: `${tableScrollWidth}px`, height: "1px" }} />
              </div>
            ) : null}

            <div
              ref={tableScrollRef}
              onScroll={syncScrollFromMain}
              onMouseEnter={() => { if (scrollOptions.autoScrollDir !== "off") setAutoScrollPaused(true); }}
              onMouseLeave={() => { if (scrollOptions.autoScrollDir !== "off") setAutoScrollPaused(false); }}
              style={{
                marginTop: "0.5rem",
                overflowX: scrollOptions.fitColumns ? "hidden" : "auto",
                overflowY: scrollOptions.mode === "box" ? "auto" : "visible",
                maxHeight: scrollOptions.mode === "box" ? SCROLL_HEIGHT_MAP[scrollOptions.height] : undefined,
                WebkitOverflowScrolling: "touch",
                border: "1px solid var(--pg-border-soft)",
                borderRadius: "8px",
                position: "relative",
              }}
            >
              <table
                ref={tableElRef}
                style={{
                  width: scrollOptions.fitColumns ? "100%" : "max-content",
                  minWidth: "100%",
                  tableLayout: "auto",
                  borderCollapse: "separate",
                  borderSpacing: 0,
                  ...(scrollOptions.fitColumns ? { fontSize: "clamp(9.5px, 0.72vw, 11.5px)", lineHeight: 1.25 } : {}),
                }}
              >
                <thead>
                  <tr>
                    {orderedColumnIndexes.map((columnIndex, visiblePos) => {
                      const h = activeHeaders[columnIndex];
                      const isFrozen = !scrollOptions.fitColumns && visiblePos < scrollOptions.freezeColumns;
                      const isLastFrozen = isFrozen && visiblePos === scrollOptions.freezeColumns - 1;
                      const isStickyTop = scrollOptions.stickyHeader && scrollOptions.mode === "box";
                      const extra = scrollOptions.fitColumns
                        ? { whiteSpace: "normal" as const, overflowWrap: "anywhere" as const, wordBreak: "break-word" as const }
                        : columnIndex === 12 // గ్రహ సంచారం
                          ? { minWidth: "320px" }
                          : columnIndex === 4 // గ్ర.ప్ర
                            ? { minWidth: "110px", maxWidth: "220px", whiteSpace: "pre-wrap" as const, wordBreak: "break-word" as const }
                            : columnIndex === 15 // పండుగలు
                              ? { minWidth: "140px" }
                              : columnIndex === 11 // పాతాలు
                                ? { minWidth: "160px" }
                                : columnIndex === 10 // వర్జ్యం / అమృతం (Merged)
                                  ? { minWidth: "170px" }
                                  : (columnIndex >= 16 && columnIndex <= 19) // దుర్ముహూర్తం, రాహు, యమ, గుళిక
                                    ? { minWidth: "110px" }
                                    : undefined;
                      return (
                        <th
                          key={h}
                          style={{
                            borderRight: "1px solid var(--pg-border)",
                            borderBottom: "1px solid var(--pg-border)",
                            padding: scrollOptions.fitColumns ? "0.3rem 0.22rem" : "0.55rem",
                            textAlign: "left",
                            background: "var(--pg-surface-3)",
                            fontSize: scrollOptions.fitColumns ? "0.95em" : "0.8rem",
                            ...(isStickyTop || isFrozen ? { position: "sticky" as const } : {}),
                            ...(isStickyTop ? { top: 0 } : {}),
                            ...(isFrozen ? { left: `${frozenOffsets[visiblePos] ?? 0}px` } : {}),
                            zIndex: isStickyTop && isFrozen ? 8 : isStickyTop ? 5 : isFrozen ? 4 : undefined,
                            boxShadow: isLastFrozen ? "2px 0 6px rgba(0, 0, 0, 0.12)" : undefined,
                            ...extra,
                          }}
                        >
                          {h}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {monthDates.map((queryDate, dayIdx) => {
                    const data = snapshotByDate.get(queryDate);
                    const prevDate = dayIdx > 0 ? monthDates[dayIdx - 1] : null;
                    const prevData = prevDate ? snapshotByDate.get(prevDate) : null;
                    const isMonthStart = Boolean(
                      data && (
                        dayIdx === 0 ||
                        (prevData && prevData.masa && data.masa && prevData.masa !== data.masa) ||
                        PLAVANGA_LUNAR_MONTHS.some((m) => m.anchor === queryDate && dayIdx > 0)
                      )
                    );
                    const isPakshaStart = Boolean(
                      data && !isMonthStart && prevData && prevData.paksha && data.paksha && prevData.paksha !== data.paksha
                    );

                    if (!data) {
                      return (
                        <React.Fragment key={queryDate}>
                          <tr key={queryDate} style={{ background: "rgba(248, 113, 113, 0.06)" }}>
                            {orderedColumnIndexes.map((columnIndex, visiblePos) => {
                              const isFrozen = !scrollOptions.fitColumns && visiblePos < scrollOptions.freezeColumns;
                              const isLastFrozen = isFrozen && visiblePos === scrollOptions.freezeColumns - 1;
                              return (
                                <td
                                  key={`${queryDate}-empty-${columnIndex}`}
                                  style={{
                                    borderRight: "1px solid var(--pg-border-soft)",
                                    borderBottom: "1px solid var(--pg-border-soft)",
                                    padding: scrollOptions.fitColumns ? "0.26rem 0.22rem" : "0.45rem",
                                    ...(scrollOptions.fitColumns ? { whiteSpace: "normal" as const, overflowWrap: "anywhere" as const, wordBreak: "break-word" as const } : {}),
                                    ...(isFrozen ? {
                                      position: "sticky" as const,
                                      left: `${frozenOffsets[visiblePos] ?? 0}px`,
                                      zIndex: 2,
                                      background: "var(--pg-surface)",
                                      boxShadow: isLastFrozen ? "2px 0 6px rgba(0, 0, 0, 0.1)" : undefined,
                                    } : {}),
                                  }}
                                >
                                  {columnIndex === 2 ? formatEnglishDateCell(queryDate, cellFormats, te, 2) : columnIndex === 4 ? "డేటా లేదు" : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        </React.Fragment>
                      );
                    }

                  const cells: React.ReactNode[] = [
                    // 0: సూ.ఉ
                    formatSunriseSunset(data.sunrise, false, cellFormats, te, 0),
                    // 1: సూ.అ
                    formatSunriseSunset(data.sunset, true, cellFormats, te, 1),
                    // 2: ఇం.తే
                    formatEnglishDateCell(data.english_date ?? queryDate, cellFormats, te, 2),
                    // 3: శ.తే
                    formatShakaCell(data.shaka_day, cellFormats, te, 3),
                    // 4: గ్ర.ప్ర
                    formatGrahaPravesham(
                      data,
                      grahaScope,
                      selectedPlanets,
                      queryDate,
                      translatePlanet,
                      getEffectiveCellFormats(cellFormats, 4).grahaNameFormat,
                      te,
                    ),
                    // 5: వారం
                    formatVaraCell(data.vara, cellFormats, te, 5, dn),
                    // 6: తిథి
                    formatTnyList(data.tithis, "tithi_name", (v) => dn("tithi", v), cellFormats, te, 6, data.sunrise),
                    // 7: నక్షత్రం
                    formatTnyList(data.nakshatras, "nakshatra_name", (v) => dn("nakshatra", v), cellFormats, te, 7, data.sunrise),
                    // 8: యోగం
                    formatTnyList(data.yogas, "yoga_name", (v) => dn("yoga", v), cellFormats, te, 8, data.sunrise),
                    // 9: కరణం
                    formatKaranaList(data, (v) => dn("karana", v), cellFormats, te, 9),
                    // 10: వర్జ్యం / అమృతం (Merged Column)
                    (() => {
                      const eff = getEffectiveCellFormats(cellFormats, 10);
                      const numStyle = eff.timeNumerals || eff.numerals || "english";
                      const allEvs = extractPanchangaEvents(data);
                      if (!allEvs.length) return "—";
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                          {allEvs.map((e, idx) => (
                            <div key={`col10-ev-${idx}`}>
                              {renderPanchangaEvent(e, te, data.sunrise, eff.inauspiciousFormat, true, numStyle)}
                            </div>
                          ))}
                        </div>
                      );
                    })(),
                    // 11: పాతాలు
                    (() => {
                      const pata = pataEventByDate.get(queryDate);
                      if (!pata) return "—";
                      const name = te ? pata.name.te : pata.name.en;
                      const eff = getEffectiveCellFormats(cellFormats, 11);
                      const style = eff.pataluFormat;
                      const color = KIND_COLOR[pata.kind] || "var(--pg-accent)";

                      if (style === "name_only") {
                        return (
                          <span style={{ display: "inline-block", padding: "2px 7px", borderRadius: "4px", fontSize: "0.72rem", fontWeight: 700, color: "#ffffff", background: color }}>
                            {name}
                          </span>
                        );
                      }
                      if (style === "arrows") {
                        const sp = formatPataTime(pata.sparsha, queryDate, te);
                        const md = formatPataTime(pata.madhya, queryDate, te);
                        const mk = pata.moksha_no_data ? (te ? "డేటా లేదు" : "No data") : formatPataTime(pata.moksha, queryDate, te);
                        return (
                          <div style={{ fontSize: "0.78rem" }}>
                            <span style={{ fontWeight: 700, color }}>{name}</span>: {sp} → {md} → {mk}
                          </div>
                        );
                      }
                      if (style === "mid_only") {
                        const md = formatPataTimeWithPeriod(pata.madhya, queryDate, te, data.sunrise);
                        return (
                          <div style={{ fontSize: "0.78rem" }}>
                            <span style={{ fontWeight: 700, color }}>{name}</span> {te ? "మధ్య:" : "Mid:"} {md}
                          </div>
                        );
                      }
                      if (style === "clock12_full") {
                        const sp = formatPataTime(pata.sparsha, queryDate, te);
                        const md = formatPataTime(pata.madhya, queryDate, te);
                        const mk = pata.moksha_no_data ? (te ? "⚠ డేటా లేదు" : "⚠ No data") : formatPataTime(pata.moksha, queryDate, te);
                        return (
                          <div style={{ fontSize: "0.78rem", lineHeight: 1.4 }}>
                            <div style={{ fontWeight: 700, color, marginBottom: "2px" }}>{name}</div>
                            <div>{te ? "ప్రారంభం: " : "Start: "}<strong>{sp}</strong></div>
                            <div>{te ? "మధ్య: " : "Mid: "}<strong>{md}</strong></div>
                            <div>{te ? "అంత్యం: " : "End: "}<strong>{mk}</strong></div>
                          </div>
                        );
                      }
                      // Default "telugu_full":
                      const spTe = formatPataTimeWithPeriod(pata.sparsha, queryDate, te, data.sunrise);
                      const mdTe = formatPataTimeWithPeriod(pata.madhya, queryDate, te, data.sunrise);
                      const mkTe = pata.moksha_no_data ? (te ? "⚠ డేటా లేదు" : "⚠ No data") : formatPataTimeWithPeriod(pata.moksha, queryDate, te, data.sunrise);
                      return (
                        <div style={{ fontSize: "0.78rem", lineHeight: 1.45 }}>
                          <div style={{ marginBottom: "3px" }}>
                            <span style={{ display: "inline-block", padding: "2px 7px", borderRadius: "4px", fontSize: "0.72rem", fontWeight: 700, color: "#ffffff", background: color, whiteSpace: scrollOptions.fitColumns ? "normal" : "nowrap" }}>
                              {name}
                            </span>
                          </div>
                          <div><span style={{ opacity: 0.75 }}>{te ? "ప్రారంభం: " : "Start: "}</span><strong>{spTe}</strong></div>
                          <div><span style={{ opacity: 0.75 }}>{te ? "మధ్య: " : "Mid: "}</span><strong>{mdTe}</strong></div>
                          <div><span style={{ opacity: 0.75 }}>{te ? "అంత్యం: " : "End: "}</span><strong>{mkTe}</strong></div>
                        </div>
                      );
                    })(),
                    // 12: గ్రహ సంచారం
                    formatGrahaSancharam(
                      data,
                      grahaMode,
                      grahaScope,
                      selectedPlanets,
                      queryDate,
                      translatePlanet,
                      dn,
                      getEffectiveCellFormats(cellFormats, 12).grahaSancharamFormat,
                    ),
                    // 13: దిన ప్రమాణం
                    formatDinaPramanamValue(data, cellFormats, te, 13),
                    // 14: భుక్తి
                    formatBhukti(data.ravi_bhukti, bhuktiMode, cellFormats, 14),
                    // 15: పండుగలు
                    (() => {
                      const fests = resolveFestivalsForDay(queryDate, data, te ? "te" : "en");
                      if (fests.length === 0) return "—";
                      const eff = getEffectiveCellFormats(cellFormats, 15);
                      if (eff.festivalFormat === "plain") {
                        return fests.map((f) => f.name).join(", ");
                      }
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          {fests.map((f) => (
                            <span
                              key={f.id}
                              style={{
                                display: "inline-block",
                                background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
                                color: "#ffffff",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                whiteSpace: scrollOptions.fitColumns ? "normal" : "nowrap",
                              }}
                            >
                              🎉 {f.name}
                            </span>
                          ))}
                        </div>
                      );
                    })(),
                    // 16: దుర్ముహూర్తం
                    data.durmuhurthams?.length
                      ? data.durmuhurthams.map((d) => formatInauspiciousRange(d, cellFormats, te, 16, data.sunrise)).join(", ")
                      : "—",
                    // 17: రాహుకాలం
                    formatInauspiciousRange(data.inauspicious_periods?.rahu_kalam, cellFormats, te, 17, data.sunrise),
                    // 18: యమగండం
                    formatInauspiciousRange(data.inauspicious_periods?.yamaganda, cellFormats, te, 18, data.sunrise),
                    // 19: గుళిక
                    formatInauspiciousRange(data.inauspicious_periods?.gulika_kalam, cellFormats, te, 19, data.sunrise),
                  ];

                  return (
                    <React.Fragment key={queryDate}>
                      {isMonthStart && (
                        <tr key={`month-head-${queryDate}`} className="panchang-month-heading-row" style={{
                          background: "linear-gradient(90deg, rgba(234, 88, 12, 0.22) 0%, rgba(124, 58, 237, 0.26) 50%, rgba(234, 88, 12, 0.22) 100%)",
                          borderTop: "2px solid var(--accent-secondary)",
                          borderBottom: "2px solid var(--accent-secondary)",
                        }}>
                          <td
                            colSpan={orderedColumnIndexes.length}
                            style={{
                              padding: "0.65rem 1rem",
                              textAlign: "center",
                              fontWeight: 800,
                              fontSize: "1.02rem",
                              color: "var(--accent-secondary)",
                              letterSpacing: "0.04em",
                            }}
                          >
                            ✨ {te ? (data.samvatsara ? `${data.samvatsara} నామ సంవత్సరం` : "శ్రీ ప్లవంగ నామ సంవత్సరం") : "Sri Plavanga Nama Samvatsaram"} — {formatMasaHeaderCell(dn("masa", data.masa) || data.masa)} ({data.paksha === "Krishna" || data.paksha?.toLowerCase().includes("krishna") || data.paksha?.includes("కృష్ణ") || data.paksha?.includes("బహుళ") ? (te ? "కృష్ణ (బహుళ) పక్షము ప్రారంభం" : "Krishna (Bahula) Paksha Starts") : (te ? "శుక్ల పక్షము ప్రారంభం" : "Shukla Paksha Starts")})
                          </td>
                        </tr>
                      )}
                      {isPakshaStart && (
                        <tr key={`paksha-head-${queryDate}`} className="panchang-paksha-heading-row" style={{
                          background: "linear-gradient(90deg, rgba(59, 130, 246, 0.15) 0%, rgba(147, 51, 234, 0.18) 50%, rgba(59, 130, 246, 0.15) 100%)",
                          borderTop: "1px dashed var(--accent-secondary)",
                          borderBottom: "1px dashed var(--accent-secondary)",
                        }}>
                          <td
                            colSpan={orderedColumnIndexes.length}
                            style={{
                              padding: "0.5rem 1rem",
                              textAlign: "center",
                              fontWeight: 700,
                              fontSize: "0.92rem",
                              color: "var(--pg-text)",
                              letterSpacing: "0.03em",
                            }}
                          >
                            ✦✦ {formatMasaHeaderCell(dn("masa", data.masa) || data.masa)} — {data.paksha === "Krishna" || data.paksha?.toLowerCase().includes("krishna") || data.paksha?.includes("కృష్ణ") || data.paksha?.includes("బహుళ") ? (te ? "కృష్ణ (బహుళ) పక్షము ప్రారంభం" : "Krishna (Bahula) Paksha Starts") : (te ? "శుక్ల పక్షము ప్రారంభం" : "Shukla Paksha Starts")} ✦✦
                          </td>
                        </tr>
                      )}
                      <tr key={queryDate}>
                        {orderedColumnIndexes.map((columnIndex, visiblePos) => {
                          const isFrozen = !scrollOptions.fitColumns && visiblePos < scrollOptions.freezeColumns;
                          const isLastFrozen = isFrozen && visiblePos === scrollOptions.freezeColumns - 1;
                          return (
                            <td
                              key={`${queryDate}-cell-${columnIndex}`}
                              style={{
                                borderRight: "1px solid var(--pg-border-soft)",
                                borderBottom: "1px solid var(--pg-border-soft)",
                                padding: scrollOptions.fitColumns ? "0.26rem 0.22rem" : "0.45rem",
                                ...(scrollOptions.fitColumns ? { whiteSpace: "normal" as const, overflowWrap: "anywhere" as const, wordBreak: "break-word" as const } : {}),
                                ...(isFrozen ? {
                                  position: "sticky" as const,
                                  left: `${frozenOffsets[visiblePos] ?? 0}px`,
                                  zIndex: 2,
                                  background: "var(--pg-surface)",
                                  boxShadow: isLastFrozen ? "2px 0 6px rgba(0, 0, 0, 0.1)" : undefined,
                                } : {}),
                                ...(!scrollOptions.fitColumns && columnIndex === 4
                                  ? { minWidth: "110px", maxWidth: "220px", whiteSpace: "pre-wrap" as const, wordBreak: "break-word" as const }
                                  : {}),
                                ...(!scrollOptions.fitColumns && columnIndex === 10
                                  ? { minWidth: "170px" }
                                  : {}),
                                ...(!scrollOptions.fitColumns && columnIndex === 11
                                  ? { minWidth: "160px" }
                                  : {}),
                                ...(!scrollOptions.fitColumns && columnIndex === 12
                                  ? { minWidth: "320px", whiteSpace: "pre-wrap" as const, wordBreak: "break-word" as const }
                                  : {}),
                                ...(!scrollOptions.fitColumns && columnIndex === 15
                                  ? { minWidth: "140px" }
                                  : {}),
                                ...(!scrollOptions.fitColumns && columnIndex >= 16 && columnIndex <= 19
                                  ? { whiteSpace: "nowrap" as const }
                                  : {}),
                              }}
                            >
                              {cells[columnIndex]}
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
