"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@/lib/i18n";
import { useDataName } from "@/lib/useDataName";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { clampToCoverage, PLAVANGA_LUNAR_MONTHS, PLAVANGA_SAURA_MONTHS, ALL_COVERED_LUNAR_MONTHS } from "@/lib/coverage";
import { enumerateIsoDates } from "@/lib/date-range";
import {
  PANCHANG_LOCATION_PRESETS,
  resolvePanchangLocation,
  dailyPanchangSearchParams,
  type ResolvedPanchangLocation,
  CUSTOM_LOCATION_ID,
  formatLatLonLabel,
  findClosestPreset,
  reverseGeocodeLatLon,
} from "@/lib/location-presets";
import { usePanchangLocationId, writeSharedLocationId, usePanchangCustomLocation } from "@/lib/usePanchangLocation";
import { PANCHANG_API_BASE, type PanchangData, type TnyItem } from "@/lib/panchang-types";
import { resolveFestivalsForDay } from "@/lib/resolve-festivals";
import {
  getTeluguPeriod,
  parseClockMinutes,
  formatTradTime,
  formatVarjyamVedic,
  formatDurmuhurtamVedic,
  formatDurmuhurtamVedicList,
  formatRahuVedic,
} from "@/lib/telugu-time";
import { extractPanchangaEvents, renderPanchangaEvent, renderPanchangaEventsList } from "@/lib/panchanga-events";
import {
  TraditionalWallCalendar,
  getTeluguSamvatsara,
  getTeluguAyanaName,
  getTeluguRituName,
} from "./TraditionalWallCalendar";
import {
  convertDaysToMonthExportData,
  buildTraditionalMonthCalendarTableHtml,
  downloadTraditionalCalendarWord,
  downloadTraditionalCalendarExcel,
} from "@/lib/wall-calendar-export";

export type MonthBasis = "gregorian" | "lunar" | "solar" | "custom" | "year" | "month_range";
export type LayoutTheme = "traditional" | "vibrant" | "classic";
export type WeekdayPosition = "top" | "left" | "middle" | "right";
export type TimingMode = "weekday" | "daywise" | "both";
export type BottomAppendixLayoutMode = "side-by-side" | "festivals-only" | "sun-table-only" | "hidden";

const TELUGU_GREGORIAN_MONTHS: Record<number, { en: string; te: string }> = {
  1: { en: "JAN", te: "జనవరి" },
  2: { en: "FEB", te: "ఫిబ్రవరి" },
  3: { en: "MAR", te: "మార్చి" },
  4: { en: "APR", te: "ఏప్రిల్" },
  5: { en: "MAY", te: "మే" },
  6: { en: "JUN", te: "జూన్" },
  7: { en: "JUL", te: "జులై" },
  8: { en: "AUG", te: "ఆగస్టు" },
  9: { en: "SEP", te: "సెప్టెంబర్" },
  10: { en: "OCT", te: "అక్టోబర్" },
  11: { en: "NOV", te: "నవంబర్" },
  12: { en: "DEC", te: "డిసెంబర్" },
};

function formatGregMonthYear(isoDate?: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  const y = parts[0];
  const m = parseInt(parts[1], 10);
  const meta = TELUGU_GREGORIAN_MONTHS[m] || { en: "", te: "" };
  return `${y} ${meta.en}-${meta.te}`;
}

export type FieldZone = "available" | "emptyGrid" | "dayCell" | "weekdayHeader" | "appendix";

export type FieldConfigItem = {
  id: string;
  baseId?: string;
  labelTe: string;
  labelEn: string;
  zone: FieldZone;
  isDuplicate?: boolean;
};

export const FIELD_ALLOWED_ZONES: Record<string, FieldZone[]> = {
  // Daily Angas / Periods (Belong in Day Cells)
  tithi: ["available", "dayCell"],
  nakshatra: ["available", "dayCell"],
  varjyam: ["available", "dayCell"],
  amrita: ["available", "dayCell"],
  panchanga_events: ["available", "dayCell"],
  yoga: ["available", "dayCell"],
  karana: ["available", "dayCell"],
  muhurtham: ["available", "dayCell"],

  // Weekday Timings (Belong in Day Cell OR Weekday Header)
  rahu: ["available", "dayCell", "weekdayHeader"],
  yama: ["available", "dayCell", "weekdayHeader"],
  durmuhurtam: ["available", "dayCell", "weekdayHeader"],

  // Multi / Universal Items
  sunrise: ["available", "dayCell", "weekdayHeader", "appendix", "emptyGrid"],
  dina: ["available", "dayCell", "appendix", "emptyGrid"],
  shaka: ["available", "dayCell", "appendix", "emptyGrid"],
  hijri: ["available", "dayCell", "appendix", "emptyGrid"],

  // Transits, Festivals & Header & Notes
  transits: ["available", "dayCell", "emptyGrid"],
  festivals: ["available", "dayCell", "appendix", "emptyGrid"],
  header: ["available", "appendix"],
  notes: ["available", "appendix", "emptyGrid"],
};

export function isZoneAllowedForField(fieldId: string, targetZone: FieldZone, fieldConfig: FieldConfigItem[]): boolean {
  if (targetZone === "available") return true;
  const item = fieldConfig.find((f) => f.id === fieldId);
  if (!item) return false;
  const baseId = item.baseId || item.id;
  const allowed = FIELD_ALLOWED_ZONES[baseId] || ["available", "emptyGrid", "dayCell", "weekdayHeader", "appendix"];
  return allowed.includes(targetZone);
}

const DEFAULT_FIELD_CONFIG: FieldConfigItem[] = [
  { id: "tithi", labelTe: "తిథి", labelEn: "Tithi", zone: "dayCell" },
  { id: "nakshatra", labelTe: "నక్షత్రం", labelEn: "Nakshatra", zone: "dayCell" },
  { id: "varjyam", labelTe: "వర్జ్యం", labelEn: "Varjyam", zone: "dayCell" },
  { id: "muhurtham", labelTe: "ముహూర్త సమయాలు (అభిజిత్)", labelEn: "Auspicious Muhurtham", zone: "dayCell" },
  { id: "sunrise", labelTe: "సూర్యోదయ/అస్తమయం పట్టిక", labelEn: "Sunrise/Sunset Table", zone: "appendix" },
  { id: "shaka", labelTe: "శక సంవత్సరం", labelEn: "Shaka Year", zone: "dayCell" },

  { id: "rahu", labelTe: "రాహు కాలం", labelEn: "Rahu Kalam", zone: "weekdayHeader" },
  { id: "yama", labelTe: "యమగండం", labelEn: "Yama Gandam", zone: "weekdayHeader" },
  { id: "durmuhurtam", labelTe: "దుర్ముహూర్తం", labelEn: "Durmuhurtam", zone: "weekdayHeader" },

  { id: "transits", labelTe: "రాశి సంక్రమణాలు", labelEn: "Planetary Transits", zone: "available" },
  { id: "festivals", labelTe: "పండుగలు - ముఖ్యదినములు", labelEn: "Festivals", zone: "appendix" },
  { id: "header", labelTe: "శీర్షిక బ్యానర్", labelEn: "Header Banner", zone: "appendix" },
  { id: "notes", labelTe: "గమనికలు & సంతకం పరిధి", labelEn: "Notes & Reminders", zone: "appendix" },

  { id: "amrita", labelTe: "అమృత కాలం", labelEn: "Amrita Kalam", zone: "available" },
  { id: "panchanga_events", labelTe: "వర్జ్యం & అమృతం (కాల క్రమంలో)", labelEn: "Events (Varjyam & Amrita)", zone: "available" },
  { id: "yoga", labelTe: "యోగం", labelEn: "Yoga", zone: "available" },
  { id: "karana", labelTe: "కరణం", labelEn: "Karana", zone: "available" },
  { id: "dina", labelTe: "దిన ప్రమాణం", labelEn: "Dina Pramanam", zone: "available" },
  { id: "hijri", labelTe: "హిజ్రీ / ఫసలీ", labelEn: "Hijri / Fasali", zone: "available" },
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

export type PeriodPageData = {
  pageIndex: number;
  basis: MonthBasis;
  label: string;
  startIso: string;
  endIso: string;
  snapshots: DaySnapshot[];
  sunTableRows: any[];
  festivalList: any[];
  firstDayWeekdayIndex: number;
};

function buildPageData(
  snapshots: DaySnapshot[],
  isTe: boolean,
  dn: any,
  locale: string,
  basis: MonthBasis,
  label: string,
  startIso: string,
  endIso: string,
  pageIndex: number,
  refractionMode: string = "standard"
): PeriodPageData {
  const firstDayWeekdayIndex = startIso
    ? new Date(startIso + "T12:00:00").getDay()
    : 0;

  // Collect 1st day of month/period + all Sundays (maintaining chronological column sequence of the month)
  const targetSnaps: any[] = [];
  const seenSnapDates = new Set<string>();
  if (snapshots.length > 0) {
    targetSnaps.push(snapshots[0]);
    seenSnapDates.add(snapshots[0].queryDate);

    snapshots.forEach((s) => {
      const dt = new Date(s.queryDate + "T12:00:00");
      if (dt.getDay() === 0 && !seenSnapDates.has(s.queryDate)) {
        targetSnaps.push(s);
        seenSnapDates.add(s.queryDate);
      }
    });
  }

  const srDelta = refractionMode === "geometric" ? 4 : refractionMode === "airless-limb" ? 2 : 0;
  const ssDelta = refractionMode === "geometric" ? -4 : refractionMode === "airless-limb" ? -2 : 0;

  const sunTableRows = targetSnaps
    .map((snap) => {
      if (!snap || !snap.data) return null;
      const dt = new Date(snap.queryDate + "T12:00:00");
      const dtNum = dt.getDate();
      let sr = snap.data.sunrise;
      let ss = snap.data.sunset;
      if (srDelta !== 0 && sr && sr.includes(":")) {
        const [h, m] = sr.split(":").map(Number);
        const tot = (h * 60 + m + srDelta + 1440) % 1440;
        sr = `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
      }
      if (ssDelta !== 0 && ss && ss.includes(":")) {
        const [h, m] = ss.split(":").map(Number);
        const tot = (h * 60 + m + ssDelta + 1440) % 1440;
        ss = `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
      }
      return {
        dateNum: dtNum,
        dayIdx: dt.getDay(),
        queryDate: snap.queryDate,
        sunrise: sr,
        sunset: ss,
      };
    })
    .filter(Boolean);

  const festivalList: { dayNum: number; dateIso: string; label: string }[] = [];
  snapshots.forEach((s) => {
    if (!s.data) return;
    const d = new Date(s.queryDate + "T12:00:00").getDate();
    const resolved = resolveFestivalsForDay(s.queryDate, s.data, isTe ? "te" : "en");
    resolved.forEach((fest) => {
      festivalList.push({ dayNum: d, dateIso: s.queryDate, label: fest.name });
    });
  });

  return {
    pageIndex,
    basis,
    label,
    startIso,
    endIso,
    snapshots,
    sunTableRows,
    festivalList,
    firstDayWeekdayIndex,
  };
}

function partitionCustomRange(startIso: string, endIso: string, locale: string): { startIso: string; endIso: string; label: string }[] {
  const chunks: { startIso: string; endIso: string; label: string }[] = [];
  const start = new Date(`${startIso}T12:00:00`);
  const end = new Date(`${endIso}T12:00:00`);

  let curY = start.getFullYear();
  let curM = start.getMonth();

  const endY = end.getFullYear();
  const endM = end.getMonth();

  while (curY < endY || (curY === endY && curM <= endM)) {
    const monthStartIso = `${curY}-${String(curM + 1).padStart(2, "0")}-01`;
    const lastDayNum = new Date(curY, curM + 1, 0).getDate();
    const monthEndIso = `${curY}-${String(curM + 1).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;

    const chunkStartIso = monthStartIso < startIso ? startIso : monthStartIso;
    const chunkEndIso = monthEndIso > endIso ? endIso : monthEndIso;

    const dObj = new Date(curY, curM, 1);
    const monthName = dObj.toLocaleDateString(locale === "te" ? "te-IN" : "en-US", { month: "long", year: "numeric" });

    chunks.push({
      startIso: chunkStartIso,
      endIso: chunkEndIso,
      label: monthName,
    });

    curM++;
    if (curM > 11) {
      curM = 0;
      curY++;
    }
  }

  return chunks;
}

const WEEKDAY_NAMES_TE = ["ఆది", "సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని"];
const WEEKDAY_NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_NAMES_TE_EN = ["Adi", "Soma", "Mangala", "Budha", "Guru", "Shukra", "Shani"];

const TELUGU_DIGITS = ["౦", "౧", "౨", "౩", "౪", "౫", "౬", "౭", "౮", "౯"] as const;
function toTeluguDigits(val: string | number | null | undefined): string {
  if (val == null) return "";
  return String(val).replace(/\d/g, (d) => TELUGU_DIGITS[Number(d)] ?? d);
}

function shiftIso(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function partitionCustomRangeByLunarMonths(
  startIso: string,
  endIso: string,
  isTe: boolean
): { startIso: string; endIso: string; label: string; basis: MonthBasis }[] {
  const chunks: { startIso: string; endIso: string; label: string; basis: MonthBasis }[] = [];
  for (let i = 0; i < ALL_COVERED_LUNAR_MONTHS.length; i++) {
    const m = ALL_COVERED_LUNAR_MONTHS[i];
    const mStart = m.anchor;
    const nextM = ALL_COVERED_LUNAR_MONTHS[i + 1];
    const mEnd = nextM ? shiftIso(nextM.anchor, -1) : "2028-04-19";

    if (mStart <= endIso && mEnd >= startIso) {
      const chunkStart = mStart < startIso ? startIso : mStart;
      const chunkEnd = mEnd > endIso ? endIso : mEnd;
      const label = isTe ? `${m.no}. ${m.nameTe}` : `${m.no}. ${m.nameEn} Masa`;
      chunks.push({
        startIso: chunkStart,
        endIso: chunkEnd,
        label,
        basis: "lunar",
      });
    }
  }

  if (chunks.length === 0) {
    chunks.push({
      startIso,
      endIso,
      label: isTe ? "స్వీయ పరిధి" : "Custom Range",
      basis: "lunar",
    });
  }

  return chunks;
}

function partitionCustomRangeBySolarMonths(
  startIso: string,
  endIso: string,
  isTe: boolean
): { startIso: string; endIso: string; label: string; basis: MonthBasis }[] {
  const chunks: { startIso: string; endIso: string; label: string; basis: MonthBasis }[] = [];
  for (let i = 0; i < PLAVANGA_SAURA_MONTHS.length; i++) {
    const m = PLAVANGA_SAURA_MONTHS[i];
    const mStart = m.anchor;
    const nextM = PLAVANGA_SAURA_MONTHS[i + 1];
    const mEnd = nextM ? shiftIso(nextM.anchor, -1) : "2028-04-14";

    if (mStart <= endIso && mEnd >= startIso) {
      const chunkStart = mStart < startIso ? startIso : mStart;
      const chunkEnd = mEnd > endIso ? endIso : mEnd;
      const label = isTe ? `${m.no}. ${m.nameTe}` : `${m.no}. ${m.nameEn}`;
      chunks.push({
        startIso: chunkStart,
        endIso: chunkEnd,
        label,
        basis: "solar",
      });
    }
  }

  if (chunks.length === 0) {
    chunks.push({
      startIso,
      endIso,
      label: isTe ? "సౌర మాస పరిధి" : "Solar Range",
      basis: "solar",
    });
  }

  return chunks;
}

export function PrintedLayoutView() {
  const t = useTranslations("PrintedLayout");
  const dn = useDataName();
  const locale = useLocale();
  const isTe = locale === "te";
  const searchParams = useSearchParams();

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const [anchorDate, setAnchorDate] = useState<string>(() => searchParams.get("anchor") || clampToCoverage(todayIso()));
  const [monthBasis, setMonthBasis] = useState<MonthBasis>(() => {
    const mb = searchParams.get("mb");
    return mb === "gregorian" || mb === "solar" || mb === "lunar" || mb === "custom" || mb === "year" || mb === "month_range" ? (mb as MonthBasis) : "lunar";
  });
  const [lastNonCustomBasis, setLastNonCustomBasis] = useState<MonthBasis>(() => {
    const mb = searchParams.get("mb");
    return mb === "solar" || mb === "lunar" || mb === "year" || mb === "month_range" ? (mb as MonthBasis) : "lunar";
  });
  const [customRangePartition, setCustomRangePartition] = useState<"lunar" | "gregorian" | "solar" | "single">(() => {
    const p = searchParams.get("partition");
    return p === "gregorian" || p === "solar" || p === "single" ? p : "lunar";
  });
  const [customFromDate, setCustomFromDate] = useState<string>(() => searchParams.get("from") || "2027-04-01");
  const [customToDate, setCustomToDate] = useState<string>(() => searchParams.get("to") || "2027-04-30");
  const [theme, setTheme] = useState<LayoutTheme>("traditional");
  const [weekdayPos, setWeekdayPos] = useState<WeekdayPosition>("left");
  const [timingMode, setTimingMode] = useState<TimingMode>("both");
  const [viewStyle, setViewStyle] = useState<"traditional_wall" | "custom_grid">(() => {
    const s = searchParams.get("style");
    return s === "custom_grid" ? "custom_grid" : "traditional_wall";
  });

  // 4-Column Drag & Drop Field Configuration State
  const [fieldConfig, setFieldConfig] = useState<FieldConfigItem[]>(DEFAULT_FIELD_CONFIG);
  const [showFieldModal, setShowFieldModal] = useState(false);

  // Custom Header Banner Fields State
  const [customHeaderYear, setCustomHeaderYear] = useState<string>("");
  const [customHeaderTitle, setCustomHeaderTitle] = useState<string>("");
  const [customHeaderSubtitle, setCustomHeaderSubtitle] = useState<string>("");
  const [customHeaderLocation, setCustomHeaderLocation] = useState<string>("");
  const [showLocationLine, setShowLocationLine] = useState<boolean>(true);
  const [showHeaderEditor, setShowHeaderEditor] = useState<boolean>(false);

  // Calendar Branding & Header State
  const [customCalendarName, setCustomCalendarName] = useState<string>("");
  const [customAuthorName, setCustomAuthorName] = useState<string>("");
  const [customLogoUrl, setCustomLogoUrl] = useState<string>("");
  const [customLogoSymbol, setCustomLogoSymbol] = useState<string>("🕉️");
  const [customContactLine, setCustomContactLine] = useState<string>("");

  // Paper Size & Section Proportions State
  const [pageSize, setPageSize] = useState<"a4" | "a3">("a4");
  const [showPaperSizeModal, setShowPaperSizeModal] = useState<boolean>(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    active: boolean;
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [showFooter, setShowFooter] = useState<boolean>(true);
  const [customFooterText, setCustomFooterText] = useState<string>("");
  const [customNotesText, setCustomNotesText] = useState<string>("");
  const [gridCellHeightMode, setGridCellHeightMode] = useState<"compact" | "optimal" | "spacious">("optimal");
  const [headerHeightMode, setHeaderHeightMode] = useState<"compact" | "normal" | "spacious">("normal");
  const [festivalsWidthMode, setFestivalsWidthMode] = useState<"compact" | "optimal" | "wide">("optimal");
  const [bottomAppendixLayout, setBottomAppendixLayout] = useState<BottomAppendixLayoutMode>("side-by-side");
  const [sunrisePlacement, setSunrisePlacement] = useState<"appendix" | "empty-grid" | "hidden">("appendix");
  const [refractionMode, setRefractionMode] = useState<"standard" | "geometric" | "airless-limb">("standard");
  const [festivalsPlacement, setFestivalsPlacement] = useState<"appendix" | "empty-grid" | "hidden">("appendix");
  const [showPageEditSidebar, setShowPageEditSidebar] = useState<boolean>(false);
  const [inlineEditMode, setInlineEditMode] = useState<boolean>(true);
  const [showPageMakerRulers, setShowPageMakerRulers] = useState<boolean>(false);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverZone, setDragOverZone] = useState<FieldZone | null>(null);

  useEffect(() => {
    if (monthBasis === "gregorian" && weekdayPos === "middle") {
      setWeekdayPos("left");
    } else if (monthBasis === "lunar" && (weekdayPos === "left" || weekdayPos === "right")) {
      setWeekdayPos("middle");
    }
  }, [monthBasis, weekdayPos]);

  const moveFieldToZone = (id: string, targetZone: FieldZone) => {
    if (!isZoneAllowedForField(id, targetZone, fieldConfig)) return;
    setFieldConfig((prev) => {
      const item = prev.find((f) => f.id === id);
      if (!item) return prev;
      const filtered = prev.filter((f) => f.id !== id);
      return [...filtered, { ...item, zone: targetZone }];
    });

    const item = fieldConfig.find((f) => f.id === id);
    const baseId = item?.baseId || item?.id || id;
    if (baseId === "sunrise") {
      if (targetZone === "appendix") setSunrisePlacement("appendix");
      else if (targetZone === "emptyGrid") setSunrisePlacement("empty-grid");
      else if (targetZone === "available") setSunrisePlacement("hidden");
    }
    if (baseId === "festivals") {
      if (targetZone === "appendix") setFestivalsPlacement("appendix");
      else if (targetZone === "emptyGrid") setFestivalsPlacement("empty-grid");
      else if (targetZone === "available") setFestivalsPlacement("hidden");
    }
  };

  const reorderFieldWithinZone = (id: string, direction: -1 | 1) => {
    setFieldConfig((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      if (idx === -1) return prev;
      const item = prev[idx];
      const sameZoneIndices = prev
        .map((f, i) => (f.zone === item.zone ? i : -1))
        .filter((i) => i !== -1);

      const posInZone = sameZoneIndices.indexOf(idx);
      const targetPosInZone = posInZone + direction;
      if (targetPosInZone < 0 || targetPosInZone >= sameZoneIndices.length) return prev;

      const targetIdx = sameZoneIndices[targetPosInZone];
      const newArr = [...prev];
      newArr[idx] = prev[targetIdx];
      newArr[targetIdx] = item;
      return newArr;
    });
  };

  const duplicateField = (id: string) => {
    setFieldConfig((prev) => {
      const original = prev.find((f) => f.id === id);
      if (!original) return prev;
      const baseId = original.baseId || original.id;
      const copyCount = prev.filter((f) => (f.baseId || f.id) === baseId).length;
      const newId = `${baseId}_copy_${Date.now()}`;
      const copyItem: FieldConfigItem = {
        id: newId,
        baseId: baseId,
        labelTe: `${original.labelTe.replace(/\s*\(కాపీ(\s*\d+)?\)/g, "")} (కాపీ ${copyCount})`,
        labelEn: `${original.labelEn.replace(/\s*\(Copy(\s*\d+)?\)/g, "")} (Copy ${copyCount})`,
        zone: "available",
        isDuplicate: true,
      };
      return [...prev, copyItem];
    });
  };

  const removeDuplicateField = (id: string) => {
    setFieldConfig((prev) => prev.filter((f) => f.id !== id));
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id);
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragOver = (e: React.DragEvent, zone: FieldZone) => {
    e.preventDefault();
    setDragOverZone(zone);
  };

  const handleDrop = (e: React.DragEvent, zone: FieldZone) => {
    e.preventDefault();
    const id = draggedId || e.dataTransfer.getData("text/plain");
    if (id && isZoneAllowedForField(id, zone, fieldConfig)) {
      moveFieldToZone(id, zone);
    }
    setDraggedId(null);
    setDragOverZone(null);
  };

  const [locationPresetId, setLocationPresetId] = usePanchangLocationId();
  const [customLocation, setCustomLocation] = usePanchangCustomLocation();
  const [customLat, setCustomLat] = useState(() => searchParams.get("lat") || "17.0005");
  const [customLon, setCustomLon] = useState(() => searchParams.get("lon") || "81.8040");
  const [customName, setCustomName] = useState(() => searchParams.get("location_name") || "");
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locMsg, setLocMsg] = useState("");

  const effectiveCustomLat = customLocation.lat || customLat;
  const effectiveCustomLon = customLocation.lon || customLon;
  const effectiveCustomName = customLocation.name || customName;

  const [snapshots, setSnapshots] = useState<DaySnapshot[]>([]);
  const [periodInfo, setPeriodInfo] = useState<PeriodInfo | null>(null);
  const [periodPages, setPeriodPages] = useState<PeriodPageData[]>([]);
  const [selectedPageIndex, setSelectedPageIndex] = useState<number>(0);
  const [rangeFromMonthIdx, setRangeFromMonthIdx] = useState<number>(1);
  const [rangeToMonthIdx, setRangeToMonthIdx] = useState<number>(12);
  const [viewAllStacked, setViewAllStacked] = useState<boolean>(false);
  const [printSingleOnly, setPrintSingleOnly] = useState<boolean>(false);

  const handlePrintAll = () => {
    setPrintSingleOnly(false);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handlePrintSingle = () => {
    setPrintSingleOnly(true);
    setTimeout(() => {
      window.print();
    }, 60);
  };
  const [wallNumeralMode, setWallNumeralMode] = useState<"telugu" | "english">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-numeral-mode");
        if (saved === "telugu" || saved === "english") return saved;
      } catch { }
    }
    return "telugu";
  });
  const [wallColorMode, setWallColorMode] = useState<"bw" | "warm">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-color-mode");
        if (saved === "bw" || saved === "warm") return saved;
      } catch { }
    }
    return "warm";
  });

  const handleWallNumeralModeChange = (mode: "telugu" | "english") => {
    setWallNumeralMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-numeral-mode", mode);
      }
    } catch { }
  };

  const handleWallColorModeChange = (mode: "bw" | "warm") => {
    setWallColorMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-color-mode", mode);
      }
    } catch { }
  };

  const [wallHeaderTitleMode, setWallHeaderTitleMode] = useState<"telugu" | "gregorian" | "both">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-title-mode");
        if (saved === "telugu" || saved === "gregorian" || saved === "both") return saved;
      } catch {}
    }
    return "telugu";
  });

  const handleWallHeaderTitleModeChange = (mode: "telugu" | "gregorian" | "both") => {
    setWallHeaderTitleMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-title-mode", mode);
      }
    } catch {}
  };

  const [wallFestivalsInDayCells, setWallFestivalsInDayCells] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-wall-fests-in-cells");
        if (saved === "true") return true;
        if (saved === "false") return false;
      } catch { }
    }
    return false; // Default: clean day cells, festivals listed in 'ముఖ్య పండుగలు & విశేషములు' box
  });

  const handleWallFestivalsInDayCellsChange = (val: boolean) => {
    setWallFestivalsInDayCells(val);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("pg-wall-fests-in-cells", String(val));
      }
    } catch { }
  };
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, PanchangData | null>>(new Map());
  const cacheLocationRef = useRef<string>("");

  // 📍 Geolocation Auto-Detection with Place/Area Name Resolution
  const handleAutoDetectLocation = () => {
    if (!navigator.geolocation) {
      setLocMsg(t("detectFailed"));
      return;
    }
    setDetectingLoc(true);
    setLocMsg(t("detecting"));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        const { preset, distanceDeg } = findClosestPreset(lat, lon);
        let placeName = preset.name;

        // Attempt client reverse geocoding for exact city/town/area name
        const geocodedArea = await reverseGeocodeLatLon(lat, lon);
        if (geocodedArea) {
          placeName = geocodedArea;
        }

        setCustomLat(lat.toFixed(4));
        setCustomLon(lon.toFixed(4));
        setCustomName(placeName);
        setCustomLocation({
          name: placeName,
          lat: lat.toFixed(4),
          lon: lon.toFixed(4),
          latDir: lat >= 0 ? "N" : "S",
          lonDir: lon >= 0 ? "E" : "W",
        });

        if (distanceDeg <= 0.25) {
          setLocationPresetId(preset.id);
          writeSharedLocationId(preset.id);
        } else {
          setLocationPresetId(CUSTOM_LOCATION_ID);
        }

        setDetectingLoc(false);
        setLocMsg(`Detected Area: ${placeName} (${lat.toFixed(4)}°, ${lon.toFixed(4)}°)`);
      },
      () => {
        setDetectingLoc(false);
        setLocMsg(t("detectFailed"));
      },
      { timeout: 10000 }
    );
  };

  const handlePresetChange = (id: string) => {
    setLocationPresetId(id);
    writeSharedLocationId(id);
    if (id !== CUSTOM_LOCATION_ID) {
      setCustomName("");
    }
  };

  // Month Period Derivation & Page Generation
  const loadPeriod = useCallback(() => {
    if (!anchorDate) return;
    const loc = resolvePanchangLocation(locationPresetId, effectiveCustomLat, effectiveCustomLon, effectiveCustomName);
    if (!loc) {
      setError("Please enter valid coordinates.");
      return;
    }

    const locationKey = `${loc.lat.toFixed(4)}|${loc.lon.toFixed(4)}|${loc.location_name}|${loc.tz_offset ?? ""}`;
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

    const getDay = async (queryDate: string): Promise<PanchangData | null> => {
      const cacheKey = `${queryDate}:${locationKey}`;
      if (cacheRef.current.has(cacheKey)) return cacheRef.current.get(cacheKey) ?? null;
      try {
        const r = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${queryDate}?${qs}`, { signal });
        if (!r.ok) {
          cacheRef.current.set(cacheKey, null);
          return null;
        }
        const d = (await r.json()) as PanchangData;
        const valid = d?.vara ? d : null;
        cacheRef.current.set(cacheKey, valid);
        return valid;
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        cacheRef.current.set(cacheKey, null);
        return null;
      }
    };

    const run = async () => {
      try {
        let startIso = "";
        let endIso = "";
        let globalLabel = "";

        if (monthBasis === "year" || monthBasis === "month_range") {
          const fromIdx = monthBasis === "year" ? 1 : Math.min(rangeFromMonthIdx, rangeToMonthIdx);
          const toIdx = monthBasis === "year" ? 12 : Math.max(rangeFromMonthIdx, rangeToMonthIdx);

          const targetMonths = ALL_COVERED_LUNAR_MONTHS.filter(
            (m) => m.no >= fromIdx && m.no <= toIdx
          );

          if (targetMonths.length === 0) return;

          startIso = targetMonths[0].anchor;
          const lastMonth = targetMonths[targetMonths.length - 1];
          const nextM = ALL_COVERED_LUNAR_MONTHS.find((m) => m.no === lastMonth.no + 1);
          endIso = nextM ? shiftIso(nextM.anchor, -1) : "2028-04-19";

          const isFullYear = fromIdx === 1 && toIdx === 12;
          const isChaitraToChaitra = fromIdx === 1 && toIdx === 13;
          globalLabel = isChaitraToChaitra
            ? (isTe ? "శ్రీ ప్లవంగ నామ సంవత్సరం (చైత్రం నుండి చైత్రం వరకు • 13 మాసాలు)" : "Sri Plavanga (Chaitram to Chaitram • 13 Months)")
            : isFullYear
              ? (isTe ? "శ్రీ ప్లవంగ నామ సంవత్సరం (చైత్రం – ఫాల్గుణం • 12 మాసాలు)" : "Sri Plavanga Nama Samvatsaram (12 Lunar Months)")
              : (isTe ? `${targetMonths[0].nameTe} నుండి ${lastMonth.nameTe} వరకు (${targetMonths.length} మాసాలు)` : `${targetMonths[0].nameEn} to ${lastMonth.nameEn} (${targetMonths.length} Months)`);

          const chunks = targetMonths.map((m) => {
            const nm = ALL_COVERED_LUNAR_MONTHS.find((x) => x.no === m.no + 1);
            const chunkEnd = nm ? shiftIso(nm.anchor, -1) : "2028-04-19";
            return {
              startIso: m.anchor,
              endIso: chunkEnd,
              label: isTe ? `${m.no}. ${m.nameTe}` : `${m.no}. ${m.nameEn} Masa`,
            };
          });

          const dateList = enumerateIsoDates(startIso, endIso);
          const fetchedSnapshots: DaySnapshot[] = [];
          const BATCH_SIZE = 35;
          for (let i = 0; i < dateList.length; i += BATCH_SIZE) {
            const batchDates = dateList.slice(i, i + BATCH_SIZE);
            const batchSnaps = await Promise.all(
              batchDates.map(async (iso) => ({ queryDate: iso, data: await getDay(iso) }))
            );
            if (fetchGenRef.current !== myGen) return;
            fetchedSnapshots.push(...batchSnaps);
          }

          const generatedPages: PeriodPageData[] = chunks.map((chunk, idx) => {
            const pageSnaps = fetchedSnapshots.filter(
              (s) => s.queryDate >= chunk.startIso && s.queryDate <= chunk.endIso
            );
            return buildPageData(pageSnaps, isTe, dn, locale, "lunar", chunk.label, chunk.startIso, chunk.endIso, idx, refractionMode);
          });

          setPeriodInfo({ basis: monthBasis, label: globalLabel, startIso, endIso });
          setSnapshots(fetchedSnapshots);
          setPeriodPages(generatedPages);
          const matchIdx = chunks.findIndex((c) => anchorDate >= c.startIso && anchorDate <= c.endIso);
          setSelectedPageIndex(matchIdx >= 0 ? matchIdx : 0);
          setLoading(false);
          return;
        } else if (monthBasis === "lunar") {
          const anchor = await getDay(anchorDate);
          if (fetchGenRef.current !== myGen) return;
          if (!anchor) {
            setError(`No panchang data for ${anchorDate}`);
            setLoading(false);
            return;
          }
          const targetMasa = anchor.masa;
          startIso = anchorDate;
          endIso = anchorDate;

          let cur = anchorDate;
          for (let i = 0; i < 32; i++) {
            const prevIso = shiftIso(cur, -1);
            const prevData = await getDay(prevIso);
            if (fetchGenRef.current !== myGen) return;
            if (!prevData || prevData.masa !== targetMasa) break;
            startIso = prevIso;
            cur = prevIso;
          }
          cur = anchorDate;
          for (let i = 0; i < 32; i++) {
            const nextIso = shiftIso(cur, 1);
            const nextData = await getDay(nextIso);
            if (fetchGenRef.current !== myGen) return;
            if (!nextData || nextData.masa !== targetMasa) break;
            endIso = nextIso;
            cur = nextIso;
          }
          const localizedMasa = dn("masa", targetMasa) || targetMasa;
          globalLabel = isTe ? `${localizedMasa} మాసం` : `${targetMasa} Masa`;
        } else if (monthBasis === "solar") {
          const anchor = await getDay(anchorDate);
          if (fetchGenRef.current !== myGen) return;
          if (!anchor) {
            setError(`No panchang data for ${anchorDate}`);
            setLoading(false);
            return;
          }
          const targetSaura = anchor.saura_masa || anchor.masa;
          startIso = anchorDate;
          endIso = anchorDate;

          let cur = anchorDate;
          for (let i = 0; i < 32; i++) {
            const prevIso = shiftIso(cur, -1);
            const prevData = await getDay(prevIso);
            if (fetchGenRef.current !== myGen) return;
            if (!prevData || (prevData.saura_masa || prevData.masa) !== targetSaura) break;
            startIso = prevIso;
            cur = prevIso;
          }
          cur = anchorDate;
          for (let i = 0; i < 32; i++) {
            const nextIso = shiftIso(cur, 1);
            const nextData = await getDay(nextIso);
            if (fetchGenRef.current !== myGen) return;
            if (!nextData || (nextData.saura_masa || nextData.masa) !== targetSaura) break;
            endIso = nextIso;
            cur = nextIso;
          }
          const localizedRasi = dn("rashi", targetSaura) || targetSaura;
          globalLabel = isTe ? `${localizedRasi} సౌర మాసం` : `${targetSaura} Saura Masa`;
        } else if (monthBasis === "custom") {
          let sIso = clampToCoverage(customFromDate || anchorDate);
          let eIso = clampToCoverage(customToDate || anchorDate);
          if (sIso > eIso) {
            const tmp = sIso;
            sIso = eIso;
            eIso = tmp;
          }
          startIso = sIso;
          endIso = eIso;
          const sObj = new Date(`${startIso}T12:00:00`);
          const eObj = new Date(`${endIso}T12:00:00`);
          const sFmt = sObj.toLocaleDateString(locale === "te" ? "te-IN" : "en-US", { day: "2-digit", month: "short", year: "numeric" });
          const eFmt = eObj.toLocaleDateString(locale === "te" ? "te-IN" : "en-US", { day: "2-digit", month: "short", year: "numeric" });
          globalLabel = `${sFmt} — ${eFmt}`;
        } else {
          const [y, m] = anchorDate.split("-").map(Number);
          startIso = `${y}-${String(m).padStart(2, "0")}-01`;
          const maxDays = new Date(y, m, 0).getDate();
          endIso = `${y}-${String(m).padStart(2, "0")}-${String(maxDays).padStart(2, "0")}`;
          const dateObj = new Date(y, m - 1, 1);
          globalLabel = dateObj.toLocaleDateString(locale === "te" ? "te-IN" : "en-US", { month: "long", year: "numeric" });
        }

        const dateList = enumerateIsoDates(startIso, endIso);
        const fetchedSnapshots: DaySnapshot[] = await Promise.all(
          dateList.map(async (iso) => ({ queryDate: iso, data: await getDay(iso) }))
        );

        if (fetchGenRef.current !== myGen) return;

        // Partition full date range into page chunks
        let pageChunks: { startIso: string; endIso: string; label: string; basis?: MonthBasis }[] = [];
        if (monthBasis === "custom") {
          if (customRangePartition === "lunar") {
            pageChunks = partitionCustomRangeByLunarMonths(startIso, endIso, isTe);
          } else if (customRangePartition === "solar") {
            pageChunks = partitionCustomRangeBySolarMonths(startIso, endIso, isTe);
          } else if (customRangePartition === "single") {
            pageChunks = [{ startIso, endIso, label: globalLabel, basis: "custom" }];
          } else {
            pageChunks = partitionCustomRange(startIso, endIso, locale).map((c) => ({ ...c, basis: "gregorian" as MonthBasis }));
          }
        } else {
          pageChunks = [{ startIso, endIso, label: globalLabel, basis: monthBasis }];
        }

        const generatedPages: PeriodPageData[] = pageChunks.map((chunk, idx) => {
          const pageSnaps = fetchedSnapshots.filter(
            (s) => s.queryDate >= chunk.startIso && s.queryDate <= chunk.endIso
          );
          return buildPageData(pageSnaps, isTe, dn, locale, chunk.basis || monthBasis, chunk.label, chunk.startIso, chunk.endIso, idx, refractionMode);
        });

        setPeriodInfo({ basis: monthBasis, label: globalLabel, startIso, endIso });
        setSnapshots(fetchedSnapshots);
        setPeriodPages(generatedPages);
        setSelectedPageIndex(0);
        setLoading(false);
      } catch (e) {
        if (fetchGenRef.current === myGen) {
          setError("Failed to load month data.");
          setLoading(false);
        }
      }
    };

    run();
  }, [
    anchorDate,
    monthBasis,
    customRangePartition,
    rangeFromMonthIdx,
    rangeToMonthIdx,
    customFromDate,
    customToDate,
    locationPresetId,
    effectiveCustomLat,
    effectiveCustomLon,
    effectiveCustomName,
    isTe,
    dn,
    locale,
    refractionMode,
  ]);

  useEffect(() => {
    loadPeriod();
  }, [loadPeriod]);

  const activeLoc = useMemo(() => {
    return resolvePanchangLocation(locationPresetId, effectiveCustomLat, effectiveCustomLon, effectiveCustomName);
  }, [locationPresetId, effectiveCustomLat, effectiveCustomLon, effectiveCustomName]);

  const currentPage = useMemo(() => {
    if (periodPages.length === 0) return null;
    const idx = Math.min(Math.max(0, selectedPageIndex), periodPages.length - 1);
    return periodPages[idx];
  }, [periodPages, selectedPageIndex]);

  const firstDayWeekdayIndex = useMemo(() => {
    if (!periodInfo?.startIso) return 0;
    const d = new Date(periodInfo.startIso + "T12:00:00");
    return d.getDay();
  }, [periodInfo]);

  const currentLunarMonth = useMemo(() => {
    let found = ALL_COVERED_LUNAR_MONTHS[1] || ALL_COVERED_LUNAR_MONTHS[0];
    for (const m of ALL_COVERED_LUNAR_MONTHS) {
      if (anchorDate >= m.anchor) {
        found = m;
      } else {
        break;
      }
    }
    return found;
  }, [anchorDate]);

  const currentSauraMonth = useMemo(() => {
    let found = PLAVANGA_SAURA_MONTHS[0];
    for (const m of PLAVANGA_SAURA_MONTHS) {
      if (anchorDate >= m.anchor) {
        found = m;
      } else {
        break;
      }
    }
    return found;
  }, [anchorDate]);

  const shiftMonth = (delta: number) => {
    if (monthBasis === "year" || monthBasis === "month_range" || periodPages.length > 1) {
      const maxPages = periodPages.length > 0 ? periodPages.length : 12;
      const nextIdx = Math.max(0, Math.min(maxPages - 1, selectedPageIndex + delta));
      setSelectedPageIndex(nextIdx);
      if (periodPages[nextIdx]) {
        setAnchorDate(periodPages[nextIdx].startIso);
      }
      return;
    }
    if (monthBasis === "lunar") {
      const curIdx = ALL_COVERED_LUNAR_MONTHS.findIndex((m) => m.anchor === currentLunarMonth.anchor);
      const nextIdx = Math.max(0, Math.min(ALL_COVERED_LUNAR_MONTHS.length - 1, (curIdx >= 0 ? curIdx : 1) + delta));
      setAnchorDate(ALL_COVERED_LUNAR_MONTHS[nextIdx].anchor);
      return;
    }
    if (monthBasis === "solar") {
      const curIdx = PLAVANGA_SAURA_MONTHS.findIndex((m) => m.anchor === currentSauraMonth.anchor);
      const nextIdx = Math.max(0, Math.min(PLAVANGA_SAURA_MONTHS.length - 1, (curIdx >= 0 ? curIdx : 0) + delta));
      setAnchorDate(PLAVANGA_SAURA_MONTHS[nextIdx].anchor);
      return;
    }
    const cur = new Date(anchorDate + "T12:00:00");
    cur.setMonth(cur.getMonth() + delta);
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    setAnchorDate(clampToCoverage(`${y}-${m}-01`));
  };

  const getWeekdayName = (idx: number) => {
    if (locale === "te") return WEEKDAY_NAMES_TE[idx];
    if (locale === "te-en") return WEEKDAY_NAMES_TE_EN[idx];
    return WEEKDAY_NAMES_EN[idx];
  };

  // 📊 Excel / CSV Export Function
  const exportToExcel = (optNumeralMode?: "telugu" | "english", optColorMode?: "bw" | "warm", singlePageOnly: boolean = false) => {
    if (!singlePageOnly && periodPages.length > 1) {
      exportAllPagesExcel(optNumeralMode, optColorMode);
      return;
    }
    if (!currentPage) return;
    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    if (viewStyle === "traditional_wall") {
      const days = currentPage.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const monthData = convertDaysToMonthExportData(
        days,
        customHeaderTitle || currentPage.label,
        currentPage.snapshots[0]?.data?.samvatsara
          ? `శ్రీ ${getTeluguSamvatsara(currentPage.snapshots[0].data.samvatsara)} నామ సంవత్సరే`
          : "శ్రీ ప్లవంగ నామ సంవత్సరే",
        (currentPage.snapshots[0]?.data as any)?.ayanam || "ఉత్తరాయణే",
        (currentPage.snapshots[0]?.data as any)?.rutu || "వసంత ఋతౌ",
        formatGregMonthYear(currentPage.startIso),
        formatGregMonthYear(currentPage.endIso),
        effNumeral
      );

      const tableHtml = buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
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

      currentPage.snapshots.forEach((snap) => {
        const d = snap.data;
        const dObj = new Date(snap.queryDate + "T12:00:00");
        const dayName = getWeekdayName(dObj.getDay());
        const { tithiText, nakText, vTime, durTime } = getExportDaySummary(d, dn, isTe);

        detailRows.push([
          snap.queryDate,
          dayName,
          d?.paksha || "",
          tithiText,
          nakText,
          vTime,
          durTime,
          d?.sunrise || "",
          d?.sunset || "",
          isTe ? formatRahuVedic(d?.inauspicious_periods?.rahu_kalam, d?.sunrise) : (d?.inauspicious_periods?.rahu_kalam || ""),
          (d?.festivals || []).join(", "),
        ]);
      });

      const cleanTitle = (customHeaderTitle || currentPage.label).replace(/[^a-zA-Z0-9_\u0C00-\u0C7F]/g, "_");
      downloadTraditionalCalendarExcel(
        `Panchangam_${cleanTitle}.xls`,
        customHeaderTitle || currentPage.label,
        [tableHtml],
        detailRows
      );
      setShowDownloadMenu(false);
      return;
    }

    const rows: string[][] = [];

    // Headers
    rows.push([
      "Date",
      "Weekday",
      "Tithi",
      "Tithi End Time",
      "Nakshatra",
      "Nakshatra End Time",
      "Varjyam",
      "Abhijit Muhurtham",
      "Sunrise",
      "Sunset",
      "Shaka Date",
      "Rahu Kalam",
      "Yama Gandam",
      "Durmuhurtam",
    ]);

    currentPage.snapshots.forEach((snap) => {
      const data = snap.data;
      const dObj = new Date(snap.queryDate + "T12:00:00");
      const dateStr = snap.queryDate;
      const dayName = getWeekdayName(dObj.getDay());

      const { tithiName, tithiTime, nakName, nakTime, vTime: rawVarjyam, durTime: durmuhurtam } = getExportDaySummary(data, dn, isTe);
      const rawAbhijit = isTe ? formatVarjyamVedic(data?.auspicious?.[0]?.abhijit_muhurta, data?.sunrise) : (data?.auspicious?.[0]?.abhijit_muhurta || "");
      const sunrise = data?.sunrise || "";
      const sunset = data?.sunset || "";
      const shaka = data?.shaka_date_str || "";
      const rahu = isTe ? formatRahuVedic(data?.inauspicious_periods?.rahu_kalam, data?.sunrise) : (data?.inauspicious_periods?.rahu_kalam || "");
      const yama = data?.inauspicious_periods?.yamaganda || (data?.inauspicious_periods as any)?.yamagandam || "";

      rows.push([
        dateStr,
        dayName,
        tithiName,
        tithiTime,
        nakName,
        nakTime,
        rawVarjyam,
        rawAbhijit,
        sunrise,
        sunset,
        shaka,
        rahu,
        yama,
        durmuhurtam,
      ]);
    });

    const csvContent = "\uFEFF" + rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const fileName = `Panchangam_${currentPage.label.replace(/[^a-zA-Z0-9_\-]/g, "_")}.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setShowDownloadMenu(false);
  };

  // Helper to fetch day panchang on-demand for multi-month exports
  const fetchDay = async (queryDate: string): Promise<PanchangData | null> => {
    const loc = resolvePanchangLocation(locationPresetId, effectiveCustomLat, effectiveCustomLon, effectiveCustomName);
    if (!loc) return null;
    const locationKey = `${loc.lat.toFixed(4)}|${loc.lon.toFixed(4)}|${loc.location_name}|${loc.tz_offset ?? ""}`;
    const cacheKey = `${queryDate}:${locationKey}`;
    if (cacheRef.current.has(cacheKey)) return cacheRef.current.get(cacheKey) ?? null;
    try {
      const qs = dailyPanchangSearchParams(loc);
      const r = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${queryDate}?${qs}`);
      if (!r.ok) {
        cacheRef.current.set(cacheKey, null);
        return null;
      }
      const d = (await r.json()) as PanchangData;
      const valid = d?.vara ? d : null;
      cacheRef.current.set(cacheKey, valid);
      return valid;
    } catch {
      cacheRef.current.set(cacheKey, null);
      return null;
    }
  };

  // 📊 Export Range / Full Year to Excel (.xls)
  const exportRangeExcel = async (
    fromMonthIdx: number = 0,
    toMonthIdx: number = 13,
    optNumeralMode?: "telugu" | "english",
    optColorMode?: "bw" | "warm"
  ) => {
    if (periodPages.length > 1) {
      exportAllPagesExcel(optNumeralMode, optColorMode);
      return;
    }

    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    const fromIdx = Math.min(fromMonthIdx, toMonthIdx);
    const toIdx = Math.max(fromMonthIdx, toMonthIdx);
    const targetMonths = ALL_COVERED_LUNAR_MONTHS.filter((m) => m.no >= fromIdx && m.no <= toIdx);
    if (!targetMonths.length) return;

    let pagesToExport: PeriodPageData[] = [];
    const isAlreadyLoaded =
      (monthBasis === "year" || monthBasis === "month_range") &&
      periodPages.length === targetMonths.length &&
      periodPages[0]?.startIso === targetMonths[0].anchor;

    if (isAlreadyLoaded && periodPages.length > 0) {
      pagesToExport = periodPages;
    } else {
      const startIso = targetMonths[0].anchor;
      const lastMonth = targetMonths[targetMonths.length - 1];
      const nextM = ALL_COVERED_LUNAR_MONTHS.find((m) => m.no === lastMonth.no + 1);
      const endIso = nextM ? shiftIso(nextM.anchor, -1) : "2028-04-19";

      const chunks = targetMonths.map((m) => {
        const nm = ALL_COVERED_LUNAR_MONTHS.find((x) => x.no === m.no + 1);
        const cEnd = nm ? shiftIso(nm.anchor, -1) : "2028-04-19";
        return {
          startIso: m.anchor,
          endIso: cEnd,
          label: isTe ? `${m.no}. ${m.nameTe}` : `${m.no}. ${m.nameEn} Masa`,
        };
      });

      const dateList = enumerateIsoDates(startIso, endIso);
      const fetchedSnapshots: DaySnapshot[] = [];
      setDownloadProgress({
        active: true,
        current: 0,
        total: dateList.length,
        label: isTe ? "సంవత్సర పంచాంగం సేకరిస్తున్నాము..." : "Gathering Full Year Panchangam...",
      });

      const BATCH_SIZE = 45;
      for (let i = 0; i < dateList.length; i += BATCH_SIZE) {
        const batchDates = dateList.slice(i, i + BATCH_SIZE);
        const batchSnaps = await Promise.all(
          batchDates.map(async (iso) => ({ queryDate: iso, data: await fetchDay(iso) }))
        );
        fetchedSnapshots.push(...batchSnaps);
        setDownloadProgress({
          active: true,
          current: fetchedSnapshots.length,
          total: dateList.length,
          label: isTe ? `పంచాంగ దినములు సేకరిస్తున్నాము (${fetchedSnapshots.length}/${dateList.length})...` : `Fetching data (${fetchedSnapshots.length}/${dateList.length})...`,
        });
      }

      setDownloadProgress({
        active: true,
        current: dateList.length,
        total: dateList.length,
        label: isTe ? "ఎక్సెల్ (.xls) రూపొందిస్తున్నాము..." : "Building Excel spreadsheet...",
      });

      pagesToExport = chunks.map((chunk, idx) => {
        const pageSnaps = fetchedSnapshots.filter(
          (s) => s.queryDate >= chunk.startIso && s.queryDate <= chunk.endIso
        );
        return buildPageData(pageSnaps, isTe, dn, locale, "lunar", chunk.label, chunk.startIso, chunk.endIso, idx, refractionMode);
      });
    }

    const monthsHtml: string[] = pagesToExport.map((pg) => {
      const days = pg.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const rawSamvatsara = pg.snapshots[0]?.data?.samvatsara;
      const localizedSamvatsara = getTeluguSamvatsara(rawSamvatsara);
      const localizedAyana = getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana);
      const localizedRitu = getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu);

      const monthData = convertDaysToMonthExportData(
        days,
        pg.label,
        `శ్రీ ${localizedSamvatsara} నామ సంవత్సరే`,
        localizedAyana,
        localizedRitu,
        formatGregMonthYear(pg.startIso),
        formatGregMonthYear(pg.endIso),
        effNumeral
      );

      return buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
        isExcel: true,
      });
    });

    const detailRows: string[][] = [
      [
        "మాసం (Masa)",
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
        "యమగండం (Yama)",
        "విశేషాలు (Festivals)",
      ],
    ];

    pagesToExport.forEach((pg) => {
      pg.snapshots.forEach((snap) => {
        const d = snap.data;
        const dObj = new Date(snap.queryDate + "T12:00:00");
        const dayName = getWeekdayName(dObj.getDay());
        const { tithiText, nakText, vTime, durTime } = getExportDaySummary(d, dn, isTe);

        detailRows.push([
          pg.label,
          snap.queryDate,
          dayName,
          d?.paksha || "",
          tithiText,
          nakText,
          vTime,
          durTime,
          d?.sunrise || "",
          d?.sunset || "",
          isTe ? formatRahuVedic(d?.inauspicious_periods?.rahu_kalam, d?.sunrise) : (d?.inauspicious_periods?.rahu_kalam || ""),
          d?.inauspicious_periods?.yamaganda || (d?.inauspicious_periods as any)?.yamagandam || "",
          (d?.festivals || []).join(", "),
        ]);
      });
    });

    const isAllCoveredMonths = fromIdx === 0 && toIdx === 13;
    const isFullYear = fromIdx === 1 && toIdx === 12;
    const isChaitraToChaitra = fromIdx === 1 && toIdx === 13;
    const docTitle = isAllCoveredMonths
      ? "శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగ క్యాలెండర్ (సంపూర్ణ 14 మాసాలు • 2027-2028)"
      : isChaitraToChaitra
        ? "శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగ క్యాలెండర్ (చైత్రం నుండి చైత్రం వరకు - 13 మాసాలు)"
        : isFullYear
          ? "సంపూర్ణ శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగం (చైత్రం – ఫాల్గుణం / 12 మాసాలు)"
          : `పంచాంగ క్యాలెండర్ (${targetMonths[0].nameTe} నుండి ${targetMonths[targetMonths.length - 1].nameTe} వరకు)`;

    const fileName = isAllCoveredMonths
      ? "Panchangam_All_14_Months_2027_2028.xls"
      : isChaitraToChaitra
        ? "Panchangam_Chaitram_to_Chaitram_2027_2028.xls"
        : isFullYear
          ? "Panchangam_Sri_Plavanga_Full_Year_2027_2028.xls"
          : `Panchangam_${targetMonths[0].nameEn}_to_${targetMonths[targetMonths.length - 1].nameEn}.xls`;

    downloadTraditionalCalendarExcel(fileName, docTitle, monthsHtml, detailRows);
    setShowDownloadMenu(false);
    setDownloadProgress(null);
  };

  // 📊 Full Year (All 12-14 Months) Excel Export
  const exportFullYearExcel = (optNumeralMode?: "telugu" | "english", optColorMode?: "bw" | "warm") => {
    if (periodPages.length > 1) {
      return exportAllPagesExcel(optNumeralMode, optColorMode);
    }
    return exportRangeExcel(0, 13, optNumeralMode, optColorMode);
  };

  // 📝 Word Document (.doc / .docx) Export Function (Matches exact Web Application Wall Calendar Grid Layout)
  const exportToWord = (optNumeralMode?: "telugu" | "english", optColorMode?: "bw" | "warm", singlePageOnly: boolean = false) => {
    if (!singlePageOnly && periodPages.length > 1) {
      exportAllPagesWord(optNumeralMode, optColorMode);
      return;
    }
    if (!currentPage || !currentPage.snapshots.length) return;
    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    if (viewStyle === "traditional_wall") {
      const days = currentPage.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const monthData = convertDaysToMonthExportData(
        days,
        customHeaderTitle || currentPage.label,
        currentPage.snapshots[0]?.data?.samvatsara
          ? `శ్రీ ${getTeluguSamvatsara(currentPage.snapshots[0].data.samvatsara)} నామ సంవత్సరే`
          : "శ్రీ ప్లవంగ నామ సంవత్సరే",
        (currentPage.snapshots[0]?.data as any)?.ayanam || "ఉత్తరాయణే",
        (currentPage.snapshots[0]?.data as any)?.rutu || "వసంత ఋతౌ",
        formatGregMonthYear(currentPage.startIso),
        formatGregMonthYear(currentPage.endIso),
        effNumeral
      );

      const tableHtml = buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
        isExcel: false,
        festivalsInDayCells: wallFestivalsInDayCells,
      });

      const cleanTitle = (customHeaderTitle || currentPage.label).replace(/[^a-zA-Z0-9_\u0C00-\u0C7F]/g, "_");
      downloadTraditionalCalendarWord(
        `Panchangam_${cleanTitle}.doc`,
        customHeaderTitle || currentPage.label,
        [tableHtml]
      );
      setShowDownloadMenu(false);
      return;
    }

    const headerTitle = customHeaderTitle || currentPage.label;
    const headerSubtitle = customHeaderSubtitle || (isTe ? "శ్రీ క్రోధి నామ సంవత్సరం - దైనిక పంచాంగము" : "Daily Panchangam Almanac");
    const brandName = customCalendarName || (isTe ? "శ్రీ వేంకటేశ్వర సిద్ధాంత పంచాంగము" : "Universal Panchangam Almanac");

    const isTraditional = theme === "traditional";
    const isVibrant = theme === "vibrant";
    const isClassic = theme === "classic";
    const sheetBg = isTraditional ? "#fdf8ed" : isVibrant ? "#ffffff" : "#fffde7";
    const headerBg = isTraditional ? "#795548" : isVibrant ? "#0288d1" : "#d32f2f";
    const headerTextColor = isTraditional ? "#fff" : isVibrant ? "#fff" : "#ffeb3b";
    const gridBorderColor = isTraditional ? "#8d6e63" : isVibrant ? "#0288d1" : "#d32f2f";

    const dayCellFields = fieldConfig.filter((f) => f.zone === "dayCell");
    const weekdayHeaderFields = fieldConfig.filter((f) => f.zone === "weekdayHeader");
    const hasHeader = fieldConfig.find((f) => f.id === "header")?.zone !== "available";
    const hasFestivals = fieldConfig.find((f) => f.id === "festivals")?.zone !== "available";
    const hasSunTable = (dayCellFields.some((f) => f.id === "sunrise") || weekdayHeaderFields.some((f) => f.id === "sunrise")) && (timingMode === "weekday" || timingMode === "both");

    const snaps = currentPage.snapshots;
    const firstDay = new Date(snaps[0].queryDate + "T12:00:00");
    const w0 = firstDay.getDay();
    const numWeeks = Math.ceil((w0 + snaps.length) / 7);

    const gridMatrix: (DaySnapshot | null)[][] = Array.from({ length: 7 }, () =>
      Array.from({ length: numWeeks }, () => null)
    );
    snaps.forEach((snap, idx) => {
      const absPos = w0 + idx;
      const row = absPos % 7;
      const col = Math.floor(absPos / 7);
      if (gridMatrix[row] && col < numWeeks) {
        gridMatrix[row][col] = snap;
      }
    });

    const yearStr = snaps[0]?.data?.shaka_year ? String(snaps[0].data.shaka_year + 78) : "2027";
    const yearDisplay = isTe ? toTeluguDigits(yearStr) : yearStr;

    const getWeekdayFieldText = (fieldId: string, wIdx: number) => {
      switch (fieldId) {
        case "rahu": return `రాహు: ${getWeekdayRahuTiming(wIdx)}`;
        case "yama": return `యమ: ${getWeekdayYamaTiming(wIdx)}`;
        case "durmuhurtam": return `దుర్ము: ${getWeekdayDurmuhurtamTiming(wIdx)}`;
        case "muhurtham": return `అభిజిత్: మ.11:48 - 12:36`;
        case "varjyam": return `వర్జ్యం: పగలు / రాత్రి`;
        case "amrita": return `అమృతం`;
        case "sunrise": return `సూ.ఉ: 06:00`;
        default: return "";
      }
    };

    const buildWordCellInnerHtml = (snap: DaySnapshot | null, dateNum: number) => {
      if (!snap || !snap.data) return `<td style="border: 1px solid ${gridBorderColor}; background: rgba(0,0,0,0.02); min-height: 80px;"></td>`;

      const data = snap.data;
      const tithis = data?.tithis || [];
      const nakshatras = data?.nakshatras || [];
      const primaryTithiObj = tithis[0];
      const primaryNakObj = nakshatras[0];

      const primaryTithiName = primaryTithiObj?.tithi_name || "";
      const isSunday = new Date(snap.queryDate + "T12:00:00").getDay() === 0;
      const isAmavasya = primaryTithiName.includes("Amavasya") || primaryTithiName.includes("అమావాస్య");
      const isPournami = primaryTithiName.includes("Purnima") || primaryTithiName.includes("Pournami") || primaryTithiName.includes("పూర్ణిమ");
      const isRedDate = isSunday || isAmavasya || isPournami;
      const dateColor = theme === "classic" ? (isRedDate ? "#d32f2f" : "#1976d2") : (isRedDate ? "#c62828" : "#111");

      let cellHtml = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 2px;">`;
      cellHtml += `<span style="font-size: 15px; font-weight: 900; color: ${dateColor};">${isTe ? toTeluguDigits(dateNum) : dateNum}</span>`;
      if (isAmavasya) cellHtml += `<span style="font-size: 12px; color: #000;">●</span>`;
      if (isPournami) cellHtml += `<span style="font-size: 12px; color: #d32f2f;">◯</span>`;
      cellHtml += `</div>`;

      cellHtml += `<div style="font-size: 10px; line-height: 1.25;">`;

      dayCellFields.forEach((field) => {
        const baseId = field.baseId || field.id;
        switch (baseId) {
          case "tithi": {
            const tName = getLocalizedTithiName(primaryTithiObj, dn, isTe);
            const tTime = formatCleanTime(primaryTithiObj?.end_time, isTe, data?.sunrise);
            if (tName) {
              const timeDisplay = (tTime === "పూర్తి" || tTime === "Full") ? ` ${tTime}` : (tTime ? ` <span style="font-weight: normal; font-size: 9px; opacity: 0.85;">(${tTime})</span>` : "");
              cellHtml += `<div style="font-weight: bold; color: #111; margin-bottom: 1px;">${tName}${timeDisplay}</div>`;
            }
            break;
          }
          case "nakshatra": {
            const nName = getLocalizedNakshatraName(primaryNakObj, dn);
            const nTime = formatCleanTime(primaryNakObj?.end_time, isTe, data?.sunrise);
            if (nName) {
              const timeDisplay = (nTime === "పూర్తి" || nTime === "Full") ? ` ${nTime}` : (nTime ? ` <span style="font-size: 9px; opacity: 0.85;">(${nTime})</span>` : "");
              cellHtml += `<div style="color: #333; margin-bottom: 1px;">${nName}${timeDisplay}</div>`;
            }
            break;
          }
          case "panchanga_events": {
            const evList = extractPanchangaEvents(data);
            if (evList.length > 0) {
              cellHtml += `<div style="font-weight: 600; font-size: 9px; line-height: 1.2;">${renderPanchangaEventsList(evList, isTe, data?.sunrise)}</div>`;
            }
            break;
          }
          case "varjyam": {
            const evList = extractPanchangaEvents(data).filter((e) => e.type === "varjyam");
            if (evList.length > 0) {
              for (const ev of evList) {
                cellHtml += `<div style="color: #b71c1c; font-weight: 600; font-size: 9px;">${renderPanchangaEvent(ev, isTe, data?.sunrise)}</div>`;
              }
            } else if (!Array.isArray(data?.panchanga_events) && !Array.isArray((data as any)?.events)) {
              const vTime = formatCleanTime(data?.auspicious?.[0]?.varjyam, isTe, data?.sunrise);
              if (vTime) {
                cellHtml += `<div style="color: #b71c1c; font-weight: 600; font-size: 9px;">వర్జ్యం: ${vTime}</div>`;
              }
            }
            break;
          }
          case "muhurtham": {
            const mTime = formatCleanTime(data?.auspicious?.[0]?.abhijit_muhurta || "11:48 AM to 12:36 PM", isTe, data?.sunrise);
            if (mTime) {
              cellHtml += `<div style="color: #2e7d32; font-weight: 700; font-size: 9px;">అభిజిత్: ${mTime}</div>`;
            }
            break;
          }
          case "amrita": {
            const evList = extractPanchangaEvents(data).filter((e) => e.type === "amrita");
            if (evList.length > 0) {
              for (const ev of evList) {
                cellHtml += `<div style="color: #1565c0; font-weight: 600; font-size: 9px;">${renderPanchangaEvent(ev, isTe, data?.sunrise)}</div>`;
              }
            } else if (!Array.isArray(data?.panchanga_events) && !Array.isArray((data as any)?.events)) {
              const aTime = formatCleanTime(data?.auspicious?.[0]?.amrita_kalam || data?.auspicious?.[0]?.amrita, isTe, data?.sunrise);
              if (aTime) {
                cellHtml += `<div style="color: #1565c0; font-weight: 600; font-size: 9px;">అమృతం: ${aTime}</div>`;
              }
            }
            break;
          }
          case "sunrise": {
            if (data?.sunrise) {
              cellHtml += `<div style="color: #444; font-size: 9px; opacity: 0.85;">సూ.ఉ: ${data.sunrise} | సూ.అ: ${data.sunset}</div>`;
            }
            break;
          }
          case "rahu": {
            if (data?.inauspicious_periods?.rahu_kalam) {
              const rTime = isTe ? formatRahuVedic(data.inauspicious_periods.rahu_kalam, data.sunrise) : data.inauspicious_periods.rahu_kalam;
              cellHtml += `<div style="color: #c62828; font-size: 9px;">${rTime}</div>`;
            }
            break;
          }
          case "yama": {
            const yTime = data?.inauspicious_periods?.yamaganda || (data?.inauspicious_periods as any)?.yamagandam;
            if (yTime) {
              cellHtml += `<div style="color: #e65100; font-size: 9px;">యమ: ${yTime}</div>`;
            }
            break;
          }
          case "durmuhurtam": {
            const durTime = data?.durmuhurthams?.[0] || (data?.inauspicious_periods as any)?.durmuhurtam;
            if (durTime) {
              cellHtml += `<div style="color: #4a148c; font-size: 9px;">దుర్ము: ${durTime}</div>`;
            }
            break;
          }
          case "yoga": {
            const yName = dn("yoga", data?.yogas?.[0]?.yoga_name) || data?.yogas?.[0]?.yoga_name;
            if (yName) {
              cellHtml += `<div style="font-size: 9px; opacity: 0.85;">యోగం: ${yName}</div>`;
            }
            break;
          }
          case "karana": {
            const kNameRaw = data?.karanas?.[0]?.name || data?.karanas?.[0]?.karana_name;
            const kName = dn("karana", kNameRaw) || kNameRaw;
            if (kName) {
              cellHtml += `<div style="font-size: 9px; opacity: 0.85;">కరణం: ${kName}</div>`;
            }
            break;
          }
          case "dina": {
            const dp = typeof data?.dina_pramanam === "string" ? data.dina_pramanam : data?.dina_pramanam ? `${data.dina_pramanam.hours}గం ${data.dina_pramanam.ghatis}ఘ` : "";
            if (dp) {
              cellHtml += `<div style="font-size: 9px; opacity: 0.85;">దిన ప్ర: ${dp}</div>`;
            }
            break;
          }
          case "shaka": {
            if (data?.shaka_date_str) {
              cellHtml += `<div style="font-size: 9px; opacity: 0.7;">శక: ${data.shaka_date_str}</div>`;
            }
            break;
          }
          case "hijri": {
            const hStr = data?.hijri_date_str || (data?.hijri_year ? `${data.hijri_year} హిజ్రీ` : "");
            if (hStr) {
              cellHtml += `<div style="font-size: 9px; opacity: 0.7;">హిజ్రీ: ${hStr}</div>`;
            }
            break;
          }
          case "festivals": {
            const fest = currentPage.festivalList.find((f: any) => f.dateIso === snap.queryDate);
            if (fest) {
              cellHtml += `<div style="color: #c62828; font-weight: bold; font-size: 9px;">🎉 ${fest.label}</div>`;
            }
            break;
          }
          case "transits": {
            const transits = data?.transits || [];
            const events = data?.planetary_transits?.events || [];
            if (transits.length > 0 || events.length > 0) {
              const labelStr = transits.length > 0 ? transits.join(", ") : events.map((e: any) => e.summary).join(", ");
              cellHtml += `<div style="color: #6a1b9a; font-weight: 600; font-size: 9px;">🪐 ${labelStr}</div>`;
            }
            break;
          }
        }
      });

      cellHtml += `</div>`;
      return `<td style="border: 1px solid ${gridBorderColor}; padding: 6px; vertical-align: top; background: ${isAmavasya ? "rgba(0,0,0,0.03)" : "#ffffff"};">${cellHtml}</td>`;
    };

    let docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>${headerTitle}</title>
        <!--[if gte mso 9]>
        <xml>
         <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
         </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          @page { size: ${pageSize === "a3" ? "A3" : "A4"} portrait; margin: 0.25in; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; color: #111; background: ${sheetBg}; max-height: 100vh; overflow: hidden; }
          .calendar-box { border: 2px solid ${gridBorderColor}; border-radius: 6px; overflow: hidden; margin-bottom: 8px; page-break-inside: avoid; break-inside: avoid; }
          .header-box { background: ${headerBg}; color: ${headerTextColor}; padding: 8px 12px; text-align: center; border-bottom: 2px solid ${gridBorderColor}; }
          .header-box h1 { margin: 0; font-size: 18px; font-weight: 900; }
          .header-box h2 { margin: 2px 0; font-size: 14px; font-weight: 800; }
          .header-box p { margin: 2px 0 0 0; font-size: 10px; opacity: 0.95; }
          .header-badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 2px 10px; border-radius: 10px; font-weight: 800; font-size: 11px; margin-bottom: 3px; }
          table.grid-table { width: 100%; border-collapse: collapse; table-layout: fixed; page-break-inside: avoid; break-inside: avoid; }
          th.hdr-cell { background: ${isVibrant ? "#01579b" : isClassic ? "#b71c1c" : "#5d4037"}; color: #ffffff; border: 1px solid ${gridBorderColor}; padding: 4px 2px; text-align: center; vertical-align: middle; }
          td.lbl-cell { background: ${isVibrant ? "#0277bd" : isClassic ? "#d32f2f" : "#6d4c41"}; color: #ffffff; border: 1px solid ${gridBorderColor}; padding: 4px 2px; text-align: center; vertical-align: middle; width: 95px; }
        </style>
      </head>
      <body>
        <div class="calendar-box">
          ${hasHeader ? `
            <div class="header-box">
              ${(customCalendarName || customAuthorName) ? `
                <div style="font-size: 16px; font-weight: bold; margin-bottom: 4px;">
                  ${customCalendarName || ""} ${customAuthorName ? `(${customAuthorName})` : ""}
                </div>
              ` : ""}
              <div class="header-badge">${customHeaderYear?.trim() || yearDisplay}</div>
              <h2>${headerTitle}</h2>
              <p>${customHeaderSubtitle?.trim() || (isTe ? "ఇందలి తిథులు నక్షత్రముల అంత్యములు, వర్జ్యం ఆద్యంతములను గంటలు, నిమిషములలో తెలుపును." : "All timings computed accurately.")}</p>
              ${showLocationLine ? `<p style="font-style: italic; opacity: 0.85;">${customHeaderLocation?.trim() || (activeLoc ? `ప్రదేశము: ${activeLoc.location_name} (${formatLatLonLabel(activeLoc.lat, activeLoc.lon)})` : "")}</p>` : ""}
              ${customContactLine ? `<p style="font-weight: 600; margin-top: 4px;">${customContactLine}</p>` : ""}
            </div>
          ` : ""}

          <table class="grid-table">
    `;

    if (weekdayPos === "top") {
      docHtml += `
        <thead>
          <tr>
            ${[0, 1, 2, 3, 4, 5, 6].map((idx) => `
              <th class="hdr-cell">
                <div style="font-size: 13px; font-weight: 800;">${getWeekdayName(idx)}</div>
                ${weekdayHeaderFields.map((f) => `<div style="font-size: 9px; font-weight: normal; opacity: 0.9;">${getWeekdayFieldText(f.id, idx)}</div>`).join("")}
              </th>
            `).join("")}
          </tr>
        </thead>
        <tbody>
      `;

      let curCol = 0;
      docHtml += `<tr>`;
      for (let i = 0; i < w0; i++) {
        docHtml += `<td style="border: 1px solid ${gridBorderColor}; background: rgba(0,0,0,0.02);"></td>`;
        curCol++;
      }

      currentPage.snapshots.forEach((snap, idx) => {
        if (curCol === 7) {
          docHtml += `</tr><tr>`;
          curCol = 0;
        }
        docHtml += buildWordCellInnerHtml(snap, idx + 1);
        curCol++;
      });

      while (curCol > 0 && curCol < 7) {
        docHtml += `<td style="border: 1px solid ${gridBorderColor}; background: rgba(0,0,0,0.02);"></td>`;
        curCol++;
      }
      docHtml += `</tr></tbody>`;
    } else {
      // Traditional 7-Row Grid aligned by weekday matrix
      docHtml += `<tbody>`;
      [0, 1, 2, 3, 4, 5, 6].forEach((wIdx) => {
        const rowCells = gridMatrix[wIdx] || [];
        const dayName = getWeekdayName(wIdx);

        const labelTd = `
          <td class="lbl-cell">
            <div style="font-size: 13px; font-weight: 800;">${dayName}</div>
            ${weekdayHeaderFields.map((f) => `<div style="font-size: 9px; font-weight: normal; opacity: 0.9;">${getWeekdayFieldText(f.id, wIdx)}</div>`).join("")}
          </td>
        `;

        docHtml += `<tr>`;
        if (weekdayPos === "left") docHtml += labelTd;

        rowCells.forEach((snap, cIdx) => {
          if (snap) {
            const dateNum = new Date(snap.queryDate + "T12:00:00").getDate();
            docHtml += buildWordCellInnerHtml(snap, dateNum);
          } else {
            docHtml += `<td style="border: 1px solid ${gridBorderColor}; background: rgba(0,0,0,0.02);"></td>`;
          }
        });

        if (weekdayPos === "right") docHtml += labelTd;
        docHtml += `</tr>`;
      });
      docHtml += `</tbody>`;
    }

    docHtml += `</table>`;

    // Festivals section
    if (hasFestivals && currentPage.festivalList.length > 0) {
      docHtml += `
        <div style="margin-top: 15px; padding: 12px; background: ${isVibrant ? "#e1f5fe" : isClassic ? "#fffde7" : "#f5ebe0"}; border-top: 2px solid ${gridBorderColor};">
          <h3 style="margin: 0 0 8px 0; color: ${gridBorderColor}; font-size: 14px; text-align: center;">
            ${isTe ? "పండుగలు - ముఖ్యదినములు" : "Festivals & Special Days"}
          </h3>
          <table style="width: 100%; border: none;">
            ${currentPage.festivalList.map((f: any) => `
              <tr>
                <td style="border: none; width: 35px; font-weight: bold; color: ${gridBorderColor}; text-align: right; padding-right: 6px;">${isTe ? toTeluguDigits(f.dayNum) : f.dayNum}:</td>
                <td style="border: none; font-weight: 600; font-size: 11px;">${f.label}</td>
              </tr>
            `).join("")}
          </table>
          ${currentPage.festivalList.length <= 8 ? `
            <div style="margin-top: 10px; padding-top: 6px; border-top: 1px dashed ${gridBorderColor}; font-size: 10px; color: ${gridBorderColor}; font-weight: bold;">
              📌 ${isTe ? "గమనిక / సొంత వివరములు" : "Notes & Personal Reminders"}:
              <div style="font-weight: normal; font-size: 9.5px; color: #333; margin-top: 3px;">
                ${customNotesText && customNotesText.trim() ? customNotesText.replace(/\n/g, "<br/>") : isTe ? "• తిథులు, నక్షత్రముల ముగింపు సమయములు సూర్యోదయము ఆధారముగా గంటలలో ఇవ్వబడినవి." : "• End times of Tithi & Nakshatra are measured from Sunrise in IST."}
              </div>
              <div style="margin-top: 6px; font-size: 9.5px; color: #888;">
                <div>${isTe ? "౧." : "1."} _____________________________________________</div>
                <div>${isTe ? "౨." : "2."} _____________________________________________</div>
                <div>${isTe ? "౩." : "3."} _____________________________________________</div>
              </div>
            </div>
          ` : ""}
        </div>
      `;
    }

    docHtml += `
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(["\ufeff", docHtml], { type: "application/msword;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const fileName = `Panchangam_${currentPage.label.replace(/[^a-zA-Z0-9_\-]/g, "_")}.doc`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setShowDownloadMenu(false);
  };

  // 📝 Range / Full Year Word Document (.doc / .docx) Export
  const exportRangeWord = async (
    fromMonthIdx: number = 0,
    toMonthIdx: number = 13,
    optNumeralMode?: "telugu" | "english",
    optColorMode?: "bw" | "warm"
  ) => {
    if (periodPages.length > 1) {
      exportAllPagesWord(optNumeralMode, optColorMode);
      return;
    }

    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    const fromIdx = Math.min(fromMonthIdx, toMonthIdx);
    const toIdx = Math.max(fromMonthIdx, toMonthIdx);
    const targetMonths = ALL_COVERED_LUNAR_MONTHS.filter((m) => m.no >= fromIdx && m.no <= toIdx);
    if (!targetMonths.length) return;

    let pagesToExport: PeriodPageData[] = [];
    const isAlreadyLoaded =
      (monthBasis === "year" || monthBasis === "month_range") &&
      periodPages.length === targetMonths.length &&
      periodPages[0]?.startIso === targetMonths[0].anchor;

    if (isAlreadyLoaded && periodPages.length > 0) {
      pagesToExport = periodPages;
    } else {
      const startIso = targetMonths[0].anchor;
      const lastMonth = targetMonths[targetMonths.length - 1];
      const nextM = ALL_COVERED_LUNAR_MONTHS.find((m) => m.no === lastMonth.no + 1);
      const endIso = nextM ? shiftIso(nextM.anchor, -1) : "2028-04-19";

      const chunks = targetMonths.map((m) => {
        const nm = ALL_COVERED_LUNAR_MONTHS.find((x) => x.no === m.no + 1);
        const cEnd = nm ? shiftIso(nm.anchor, -1) : "2028-04-19";
        return {
          startIso: m.anchor,
          endIso: cEnd,
          label: isTe ? `${m.no}. ${m.nameTe}` : `${m.no}. ${m.nameEn} Masa`,
        };
      });

      const dateList = enumerateIsoDates(startIso, endIso);
      const fetchedSnapshots: DaySnapshot[] = [];
      setDownloadProgress({
        active: true,
        current: 0,
        total: dateList.length,
        label: isTe ? "సంవత్సర పంచాంగం సేకరిస్తున్నాము..." : "Gathering Full Year Panchangam...",
      });

      const BATCH_SIZE = 45;
      for (let i = 0; i < dateList.length; i += BATCH_SIZE) {
        const batchDates = dateList.slice(i, i + BATCH_SIZE);
        const batchSnaps = await Promise.all(
          batchDates.map(async (iso) => ({ queryDate: iso, data: await fetchDay(iso) }))
        );
        fetchedSnapshots.push(...batchSnaps);
        setDownloadProgress({
          active: true,
          current: fetchedSnapshots.length,
          total: dateList.length,
          label: isTe ? `పంచాంగ దినములు సేకరిస్తున్నాము (${fetchedSnapshots.length}/${dateList.length})...` : `Fetching data (${fetchedSnapshots.length}/${dateList.length})...`,
        });
      }

      setDownloadProgress({
        active: true,
        current: dateList.length,
        total: dateList.length,
        label: isTe ? "Word డాక్యుమెంట్ (.doc) రూపొందిస్తున్నాము..." : "Building Word document...",
      });

      pagesToExport = chunks.map((chunk, idx) => {
        const pageSnaps = fetchedSnapshots.filter(
          (s) => s.queryDate >= chunk.startIso && s.queryDate <= chunk.endIso
        );
        return buildPageData(pageSnaps, isTe, dn, locale, "lunar", chunk.label, chunk.startIso, chunk.endIso, idx, refractionMode);
      });
    }

    const monthsHtml: string[] = pagesToExport.map((pg) => {
      const days = pg.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const rawSamvatsara = pg.snapshots[0]?.data?.samvatsara;
      const localizedSamvatsara = getTeluguSamvatsara(rawSamvatsara);
      const localizedAyana = getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana);
      const localizedRitu = getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu);

      const monthData = convertDaysToMonthExportData(
        days,
        pg.label,
        `శ్రీ ${localizedSamvatsara} నామ సంవత్సరే`,
        localizedAyana,
        localizedRitu,
        formatGregMonthYear(pg.startIso),
        formatGregMonthYear(pg.endIso),
        effNumeral
      );

      return buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
        isExcel: false,
        festivalsInDayCells: wallFestivalsInDayCells,
      });
    });

    const isAllCoveredMonths = fromIdx === 0 && toIdx === 13;
    const isFullYear = fromIdx === 1 && toIdx === 12;
    const isChaitraToChaitra = fromIdx === 1 && toIdx === 13;
    const docTitle = isAllCoveredMonths
      ? "శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగ క్యాలెండర్ (సంపూర్ణ 14 మాసాలు • 2027-2028)"
      : isChaitraToChaitra
        ? "శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగ క్యాలెండర్ (చైత్రం నుండి చైత్రం వరకు - 13 మాసాలు)"
        : isFullYear
          ? "సంపూర్ణ శ్రీ ప్లవంగ నామ సంవత్సర పంచాంగ క్యాలెండర్ (చైత్రం – ఫాల్గుణం / 12 మాసాలు)"
          : `పంచాంగ క్యాలెండర్ (${targetMonths[0].nameTe} నుండి ${targetMonths[targetMonths.length - 1].nameTe} వరకు)`;

    const fileName = isAllCoveredMonths
      ? "Panchangam_All_14_Months_2027_2028.doc"
      : isChaitraToChaitra
        ? "Panchangam_Chaitram_to_Chaitram_2027_2028.doc"
        : isFullYear
          ? "Panchangam_Sri_Plavanga_Full_Year_2027_2028.doc"
          : `Panchangam_${targetMonths[0].nameEn}_to_${targetMonths[targetMonths.length - 1].nameEn}.doc`;

    downloadTraditionalCalendarWord(fileName, docTitle, monthsHtml);
    setShowDownloadMenu(false);
    setDownloadProgress(null);
  };

  // 📊 Full Year (All 12-14 Months) Word Document (.doc / .docx) Export
  const exportFullYearWord = (optNumeralMode?: "telugu" | "english", optColorMode?: "bw" | "warm") => {
    if (periodPages.length > 1) {
      return exportAllPagesWord(optNumeralMode, optColorMode);
    }
    return exportRangeWord(0, 13, optNumeralMode, optColorMode);
  };

  // 📝 Export ALL currently loaded periodPages to a single multi-page Word document (.doc)
  const exportAllPagesWord = (
    optNumeralMode?: "telugu" | "english",
    optColorMode?: "bw" | "warm"
  ) => {
    const pages = periodPages.length > 0 ? periodPages : (currentPage ? [currentPage] : []);
    if (!pages.length) return;
    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    const monthsHtml: string[] = pages.map((pg) => {
      const days = pg.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const rawSamvatsara = pg.snapshots[0]?.data?.samvatsara;
      const localizedSamvatsara = getTeluguSamvatsara(rawSamvatsara);
      const localizedAyana = getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana);
      const localizedRitu = getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu);

      const monthData = convertDaysToMonthExportData(
        days,
        pg.label,
        `శ్రీ ${localizedSamvatsara} నామ సంవత్సరే`,
        localizedAyana,
        localizedRitu,
        formatGregMonthYear(pg.startIso),
        formatGregMonthYear(pg.endIso),
        effNumeral
      );

      return buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
        isExcel: false,
        festivalsInDayCells: wallFestivalsInDayCells,
      });
    });

    const firstLabel = pages[0]?.label || "";
    const lastLabel = pages[pages.length - 1]?.label || "";
    const docTitle = `పంచాంగ క్యాలెండర్ (${pages.length} మాసాలు • ${firstLabel} నుండి ${lastLabel} వరకు)`;
    const safeTitle = `Panchangam_All_${pages.length}_Pages.doc`;

    downloadTraditionalCalendarWord(safeTitle, docTitle, monthsHtml);
    setShowDownloadMenu(false);
  };

  // 📊 Export ALL currently loaded periodPages to Excel (.xls)
  const exportAllPagesExcel = (
    optNumeralMode?: "telugu" | "english",
    optColorMode?: "bw" | "warm"
  ) => {
    const pages = periodPages.length > 0 ? periodPages : (currentPage ? [currentPage] : []);
    if (!pages.length) return;
    const effNumeral = optNumeralMode || wallNumeralMode;
    const effColor = optColorMode || wallColorMode;

    const monthsHtml: string[] = pages.map((pg) => {
      const days = pg.snapshots.map((s) => ({
        queryDate: s.queryDate,
        data: s.data,
        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
        dow: new Date(s.queryDate + "T12:00:00").getDay(),
      }));

      const rawSamvatsara = pg.snapshots[0]?.data?.samvatsara;
      const localizedSamvatsara = getTeluguSamvatsara(rawSamvatsara);
      const localizedAyana = getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana);
      const localizedRitu = getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu);

      const monthData = convertDaysToMonthExportData(
        days,
        pg.label,
        `శ్రీ ${localizedSamvatsara} నామ సంవత్సరే`,
        localizedAyana,
        localizedRitu,
        formatGregMonthYear(pg.startIso),
        formatGregMonthYear(pg.endIso),
        effNumeral
      );

      return buildTraditionalMonthCalendarTableHtml(monthData, {
        numeralMode: effNumeral,
        colorMode: effColor,
        isExcel: true,
      });
    });

    const detailRows: string[][] = [
      [
        "మాసం (Masa)",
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
        "యమగండం (Yama)",
        "విశేషాలు (Festivals)",
      ],
    ];

    pages.forEach((pg) => {
      pg.snapshots.forEach((snap) => {
        const d = snap.data;
        const dObj = new Date(snap.queryDate + "T12:00:00");
        const dayName = getWeekdayName(dObj.getDay());
        const { tithiText, nakText, vTime, durTime } = getExportDaySummary(d, dn, isTe);

        detailRows.push([
          pg.label,
          snap.queryDate,
          dayName,
          d?.paksha || "",
          tithiText,
          nakText,
          vTime,
          durTime,
          d?.sunrise || "",
          d?.sunset || "",
          isTe ? formatRahuVedic(d?.inauspicious_periods?.rahu_kalam, d?.sunrise) : (d?.inauspicious_periods?.rahu_kalam || ""),
          d?.inauspicious_periods?.yamaganda || (d?.inauspicious_periods as any)?.yamagandam || "",
          (d?.festivals || []).join(", "),
        ]);
      });
    });

    const firstLabel = pages[0]?.label || "";
    const lastLabel = pages[pages.length - 1]?.label || "";
    const docTitle = `పంచాంగ క్యాలెండర్ (${pages.length} మాసాలు • ${firstLabel} నుండి ${lastLabel} వరకు)`;
    const safeTitle = `Panchangam_All_${pages.length}_Pages.xls`;

    downloadTraditionalCalendarExcel(safeTitle, docTitle, monthsHtml, detailRows);
    setShowDownloadMenu(false);
  };




  return (
    <div className="printed-view-container" style={{ minHeight: "100vh", background: "var(--pg-surface)", color: "var(--pg-ink)" }}>
      <TopNav />

      {/* Controls Header (Hidden on Print) */}
      <div className="no-print printed-controls-header" style={{ background: "var(--pg-surface-2)", borderBottom: "1px solid var(--pg-border)", padding: "1rem 2rem" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", display: "flex", flexDirection: "column", gap: "1rem" }}>

          <PageHeader
            category="tools"
            activeKey={viewStyle === "traditional_wall" ? "wallCalendar" : "printed"}
            titleTe={isTe ? "ముద్రిత పంచాంగం & వాల్ క్యాలెండర్" : "Printed Layout & Wall Calendar"}
            titleEn="Printed Layout & Wall Calendar"
            subtitleTe="A4 / A3 సాంప్రదాయ గోడ పంచాంగం రూపకల్పన, ముద్రణ & ఎగుమతి"
            subtitleEn="A4 / A3 Traditional Wall Calendar design, print & multi-format export"
          />

            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", position: "relative", zIndex: 40 }}>
              <button
                type="button"
                onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                style={{
                  padding: "0.55rem 1.25rem",
                  background: "var(--pg-accent)",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: 700,
                  fontSize: "0.95rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                }}
              >
                📥 {isTe ? "డౌన్‌లోడ్ / ఎగుమతి (Download)" : "Download & Export"} ▾
              </button>

              {showDownloadMenu && (
                <div
                  style={{
                    position: "absolute",
                    top: "115%",
                    right: 0,
                    zIndex: 90,
                    background: "var(--pg-surface)",
                    border: "1px solid var(--pg-border)",
                    borderRadius: "8px",
                    boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
                    minWidth: 280,
                    padding: "0.4rem 0",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  {periodPages.length > 1 && (
                    <div style={{ borderBottom: "1.5px solid var(--pg-border-soft)", paddingBottom: "0.35rem", marginBottom: "0.35rem" }}>
                      <div style={{ padding: "0.35rem 1.1rem 0.15rem", fontSize: "0.72rem", fontWeight: 800, color: "var(--pg-accent)", textTransform: "uppercase" }}>
                        📑 {isTe ? `అన్ని ${periodPages.length} పేజీలు (All ${periodPages.length} Pages)` : `All ${periodPages.length} Pages`}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowDownloadMenu(false);
                          exportAllPagesWord();
                        }}
                        style={{
                          padding: "0.55rem 1.1rem",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          fontWeight: 800,
                          fontSize: "0.88rem",
                          color: "var(--pg-accent)",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.6rem",
                        }}
                      >
                        📑 {isTe ? `అన్ని ${periodPages.length} పేజీలు Word (.docx)` : `All ${periodPages.length} Pages Word`}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowDownloadMenu(false);
                          exportAllPagesExcel();
                        }}
                        style={{
                          padding: "0.55rem 1.1rem",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          fontWeight: 800,
                          fontSize: "0.88rem",
                          color: "#15803d",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.6rem",
                        }}
                      >
                        📊 {isTe ? `అన్ని ${periodPages.length} పేజీలు Excel (.xlsx)` : `All ${periodPages.length} Pages Excel`}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowDownloadMenu(false);
                          handlePrintAll();
                        }}
                        style={{
                          padding: "0.55rem 1.1rem",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          fontWeight: 800,
                          fontSize: "0.88rem",
                          color: "var(--pg-ink)",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.6rem",
                        }}
                      >
                        🖨️ {isTe ? `అన్ని ${periodPages.length} పేజీలు PDF (ప్రింట్)` : `All ${periodPages.length} Pages PDF`}
                      </button>
                    </div>
                  )}

                  {periodPages.length > 1 && (
                    <div style={{ padding: "0.35rem 1.1rem 0.15rem", fontSize: "0.72rem", fontWeight: 800, color: "var(--pg-ink)", opacity: 0.65, textTransform: "uppercase" }}>
                      {isTe ? `ఈ ఒక్క పేజీ మాత్రమే (${currentPage?.label || ""})` : `Current Page Only (${currentPage?.label || ""})`}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      if (periodPages.length > 1) {
                        handlePrintSingle();
                      } else {
                        handlePrintAll();
                      }
                    }}
                    style={{
                      padding: "0.65rem 1.1rem",
                      textAlign: "left",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      color: "var(--pg-ink)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      borderBottom: "1px solid var(--pg-border-soft)",
                    }}
                  >
                    📄 {isTe ? `PDF Document (${periodPages.length > 1 ? "ఈ పేజీ మాత్రమే" : "ప్రింట్ / పిడిఎఫ్"})` : `PDF Document (${periodPages.length > 1 ? "This Page Only" : "Print / PDF"})`}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      exportToWord(undefined, undefined, periodPages.length > 1);
                    }}
                    style={{
                      padding: "0.65rem 1.1rem",
                      textAlign: "left",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      color: "var(--pg-ink)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      borderBottom: "1px solid var(--pg-border-soft)",
                    }}
                  >
                    📝 Word Document (.doc / .docx) {periodPages.length > 1 ? (isTe ? "- ఈ పేజీ మాత్రమే" : "- This Page Only") : ""}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      exportToExcel(undefined, undefined, periodPages.length > 1);
                    }}
                    style={{
                      padding: "0.65rem 1.1rem",
                      textAlign: "left",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      color: "var(--pg-ink)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                    }}
                  >
                    📊 Excel Spreadsheet (.xlsx / .csv) {periodPages.length > 1 ? (isTe ? "- ఈ పేజీ" : "- This Page") : ""}
                  </button>
                </div>
              )}
            </div>

          {/* Primary Toolbar Controls */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", background: "var(--pg-surface)", padding: "0.85rem 1.15rem", borderRadius: "8px", border: "1px solid var(--pg-border)", position: "relative", zIndex: 1 }}>

            {/* Calendar View Mode Switcher */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: 220, flex: "1 1 auto" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--pg-accent)" }}>
                {isTe ? "క్యాలెండర్ వీక్షణ (View Style)" : "Calendar View Style"}
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", background: "var(--pg-surface-2)", padding: "3px", borderRadius: "6px", border: "1px solid var(--pg-border)" }}>
                <button
                  type="button"
                  onClick={() => setViewStyle("traditional_wall")}
                  style={{
                    padding: "0.35rem 0.75rem",
                    borderRadius: "4px",
                    border: "none",
                    background: viewStyle === "traditional_wall" ? "var(--pg-accent, #a6321c)" : "transparent",
                    color: viewStyle === "traditional_wall" ? "#ffffff" : "inherit",
                    fontWeight: viewStyle === "traditional_wall" ? 800 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  🌟 {isTe ? "సాంప్రదాయ వాల్ క్యాలెండర్" : "Traditional Wall Calendar"}
                </button>
                <button
                  type="button"
                  onClick={() => setViewStyle("custom_grid")}
                  style={{
                    padding: "0.35rem 0.75rem",
                    borderRadius: "4px",
                    border: "none",
                    background: viewStyle === "custom_grid" ? "var(--pg-accent, #a6321c)" : "transparent",
                    color: viewStyle === "custom_grid" ? "#ffffff" : "inherit",
                    fontWeight: viewStyle === "custom_grid" ? 800 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  📄 {isTe ? "అనుకూల గ్రిడ్" : "Custom Grid"}
                </button>
              </div>
            </div>

            {/* Calendar Type */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: 0, maxWidth: "100%", flex: "1 1 220px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>{t("monthBasis")}</span>
              <select
                value={monthBasis}
                onChange={(e) => {
                  const next = e.target.value as MonthBasis;
                  setMonthBasis(next);
                  if (next !== "custom") {
                    setLastNonCustomBasis(next);
                    if (next === "lunar") {
                      setAnchorDate(currentLunarMonth.anchor);
                    } else if (next === "year" || next === "month_range") {
                      setAnchorDate("2027-04-07");
                    } else if (next === "solar") {
                      setAnchorDate(currentSauraMonth.anchor);
                    }
                  }
                }}
                style={{ padding: "0.4rem 0.75rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 600, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
              >
                <option value="lunar">{t("lunar")}</option>
                <option value="year">{isTe ? "📅 శ్రీ ప్లవంగ సంవత్సరం (12 మాసాలు - Full Year)" : "📅 Sri Plavanga Full Year (12 Months)"}</option>
                <option value="month_range">{isTe ? "🗓️ తెలుగు మాసాల పరిధి (Telugu Month Range)" : "🗓️ Telugu Month Range"}</option>
                <option value="gregorian">{t("gregorian")}</option>
                <option value="solar">{t("solar")}</option>
                <option value="custom">{isTe ? "స్వీయ తేదీ పరిధి (Custom Date Range)" : "Custom Date Range"}</option>
              </select>
            </div>


            {/* Paper Size & Cell Height Settings Modal Trigger Button */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>
                {isTe ? "కాగితం సైజు & గడి ఎత్తు" : "Paper Size & Cell Height"}
              </span>
              <button
                type="button"
                onClick={() => setShowPaperSizeModal(true)}
                style={{
                  padding: "0.4rem 0.85rem",
                  borderRadius: "5px",
                  border: "1px solid var(--pg-accent)",
                  background: "var(--pg-accent)",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.45rem",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                }}
              >
                📄 {pageSize === "a4" ? "A4 Standard" : "A3 Large"} • {gridCellHeightMode === "compact" ? "100px (Compact)" : gridCellHeightMode === "spacious" ? "165px (Spacious)" : "135px (Optimal)"} ⚙️
              </button>
            </div>



            {/* Weekday Placement */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: 0, maxWidth: "100%", flex: "1 1 180px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>{t("weekdayPosition")}</span>
              <select
                value={weekdayPos}
                onChange={(e) => setWeekdayPos(e.target.value as WeekdayPosition)}
                style={{ padding: "0.4rem 0.75rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 600, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
              >
                {monthBasis !== "lunar" && <option value="left">{t("weekdayLeft")}</option>}
                <option value="top">{t("weekdayTop")}</option>
                {monthBasis !== "gregorian" && (
                  <option value="middle">{t("weekdayMiddle")}</option>
                )}
                {monthBasis !== "lunar" && <option value="right">{t("weekdayRight")}</option>}
              </select>
            </div>

            {/* Header Title Mode Switcher [🌙 తెలుగు / 🔄 ఉభయ / 📅 Eng] */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", minWidth: 200, flex: "1 1 auto" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>{isTe ? "క్యాలెండర్ శీర్షిక (Header)" : "Calendar Header"}</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", background: "var(--pg-surface-2)", padding: "3px", borderRadius: "6px", border: "1px solid var(--pg-border)" }}>
                <button
                  type="button"
                  onClick={() => handleWallHeaderTitleModeChange("telugu")}
                  title={isTe ? "క్యాలెండర్ శీర్షిక: తెలుగు మాసం (ఉదా: ❖ చైత్ర మాసే ❖)" : "Header: Telugu Lunar Month"}
                  style={{
                    padding: "0.35rem 0.65rem",
                    borderRadius: "4px",
                    border: "none",
                    background: wallHeaderTitleMode === "telugu" ? "var(--pg-accent, #a6321c)" : "transparent",
                    color: wallHeaderTitleMode === "telugu" ? "#ffffff" : "inherit",
                    fontWeight: wallHeaderTitleMode === "telugu" ? 800 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  🌙 {isTe ? "తెలుగు" : "Telugu"}
                </button>
                <button
                  type="button"
                  onClick={() => handleWallHeaderTitleModeChange("both")}
                  title={isTe ? "క్యాలెండర్ శీర్షిక: ఉభయ మాసములు (తెలుగు + ఇంగ్లీష్)" : "Header: Both Telugu & English Months"}
                  style={{
                    padding: "0.35rem 0.65rem",
                    borderRadius: "4px",
                    border: "none",
                    background: wallHeaderTitleMode === "both" ? "var(--pg-accent, #a6321c)" : "transparent",
                    color: wallHeaderTitleMode === "both" ? "#ffffff" : "inherit",
                    fontWeight: wallHeaderTitleMode === "both" ? 800 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  🔄 {isTe ? "ఉభయ" : "Both"}
                </button>
                <button
                  type="button"
                  onClick={() => handleWallHeaderTitleModeChange("gregorian")}
                  title={isTe ? "క్యాలెండర్ శీర్షిక: ఇంగ్లీష్ గ్రిగోరియన్ మాసం (ఉదా: ❖ ఏప్రిల్ 2027 ❖)" : "Header: Gregorian Month"}
                  style={{
                    padding: "0.35rem 0.65rem",
                    borderRadius: "4px",
                    border: "none",
                    background: wallHeaderTitleMode === "gregorian" ? "var(--pg-accent, #a6321c)" : "transparent",
                    color: wallHeaderTitleMode === "gregorian" ? "#ffffff" : "inherit",
                    fontWeight: wallHeaderTitleMode === "gregorian" ? 800 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  📅 {isTe ? "ఇంగ్లీష్" : "English"}
                </button>
              </div>
            </div>


            {/* Period Controls (Direct Month/Year Selectors + From-To Date Range) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", width: "100%" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, opacity: 0.75 }}>
                {isTe ? "కాలపరిమితి / Period" : "Period"}
              </span>

              {/* Period Mode Toggle Pill */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", background: "var(--pg-surface-2, #faf6ec)", padding: "3px", borderRadius: "6px", border: "1px solid var(--pg-border, #d8cfbe)" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthBasis("lunar");
                      setLastNonCustomBasis("lunar");
                      setAnchorDate(currentLunarMonth.anchor);
                    }}
                    style={{
                      padding: "0.15rem 0.55rem",
                      borderRadius: "4px",
                      border: "none",
                      background: monthBasis === "lunar" ? "var(--pg-accent, #a6321c)" : "transparent",
                      color: monthBasis === "lunar" ? "#ffffff" : "var(--pg-ink, #211b16)",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    🌙 {isTe ? "చాంద్రమాసం (మాసం)" : "Lunar Month"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthBasis("year");
                      setLastNonCustomBasis("year");
                      setAnchorDate("2027-04-07");
                    }}
                    style={{
                      padding: "0.15rem 0.55rem",
                      borderRadius: "4px",
                      border: "none",
                      background: monthBasis === "year" ? "var(--pg-accent, #a6321c)" : "transparent",
                      color: monthBasis === "year" ? "#ffffff" : "var(--pg-ink, #211b16)",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    📅 {isTe ? "సంవత్సరం (12 మాసాలు)" : "Full Year (12 Months)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthBasis("month_range");
                      setLastNonCustomBasis("month_range");
                      setAnchorDate("2027-04-07");
                    }}
                    style={{
                      padding: "0.15rem 0.55rem",
                      borderRadius: "4px",
                      border: "none",
                      background: monthBasis === "month_range" ? "var(--pg-accent, #a6321c)" : "transparent",
                      color: monthBasis === "month_range" ? "#ffffff" : "var(--pg-ink, #211b16)",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    🗓️ {isTe ? "మాసాల పరిధి (Range)" : "Month Range"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonthBasis("custom")}
                    style={{
                      padding: "0.15rem 0.55rem",
                      borderRadius: "4px",
                      border: "none",
                      background: monthBasis === "custom" ? "var(--pg-accent, #a6321c)" : "transparent",
                      color: monthBasis === "custom" ? "#ffffff" : "var(--pg-ink, #211b16)",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    📆 {isTe ? "తేదీల పరిధి (From - To)" : "Date Range"}
                  </button>
                </div>

              {monthBasis === "custom" ? (
                /* CUSTOM DATE RANGE PICKERS (FROM DATE -> TO DATE) + PARTITION MODE */
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.78rem", opacity: 0.85, fontWeight: 700 }}>{isTe ? "నుండి (From):" : "From:"}</span>
                    <input
                      type="date"
                      value={customFromDate}
                      min="2027-03-22"
                      max="2028-04-19"
                      onChange={(e) => {
                        setCustomFromDate(e.target.value);
                        if (monthBasis !== "custom") setMonthBasis("custom");
                      }}
                      style={{ padding: "0.35rem 0.55rem", borderRadius: "5px", border: "1px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                    />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.78rem", opacity: 0.85, fontWeight: 700 }}>{isTe ? "వరకు (To):" : "To:"}</span>
                    <input
                      type="date"
                      value={customToDate}
                      min="2027-03-22"
                      max="2028-04-19"
                      onChange={(e) => {
                        setCustomToDate(e.target.value);
                        if (monthBasis !== "custom") setMonthBasis("custom");
                      }}
                      style={{ padding: "0.35rem 0.55rem", borderRadius: "5px", border: "1px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                    />
                  </div>

                  {/* Custom Range Partition Selector Pill */}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", marginLeft: "0.35rem" }}>
                    <span style={{ fontSize: "0.76rem", fontWeight: 700, opacity: 0.8 }}>
                      {isTe ? "పేజీ విభజన (Partition):" : "Partition:"}
                    </span>
                    <div style={{ display: "flex", background: "var(--pg-surface, #ffffff)", padding: "2px", borderRadius: "6px", border: "1.5px solid var(--pg-accent, #a6321c)" }}>
                      <button
                        type="button"
                        onClick={() => setCustomRangePartition("lunar")}
                        title={isTe ? "తెలుగు చాంద్రమాసాల ప్రకారం పేజీలు విభజించండి (చైత్రం, వైశాఖం...)" : "Partition by Telugu Lunar Months"}
                        style={{
                          padding: "0.2rem 0.55rem",
                          borderRadius: "4px",
                          border: "none",
                          background: customRangePartition === "lunar" ? "var(--pg-accent, #a6321c)" : "transparent",
                          color: customRangePartition === "lunar" ? "#ffffff" : "var(--pg-ink, #211b16)",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        🌙 {isTe ? "తెలుగు చాంద్రమాసాలు" : "Telugu Months"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomRangePartition("gregorian")}
                        title={isTe ? "గ్రిగోరియన్ ఇంగ్లీష్ మాసాల ప్రకారం పేజీలు విభజించండి (ఏప్రిల్, మే...)" : "Partition by Gregorian Months"}
                        style={{
                          padding: "0.2rem 0.55rem",
                          borderRadius: "4px",
                          border: "none",
                          background: customRangePartition === "gregorian" ? "var(--pg-accent, #a6321c)" : "transparent",
                          color: customRangePartition === "gregorian" ? "#ffffff" : "var(--pg-ink, #211b16)",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        📅 {isTe ? "గ్రిగోరియన్ మాసాలు" : "Gregorian Months"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomRangePartition("solar")}
                        title={isTe ? "సౌర మాసాల ప్రకారం పేజీలు విభజించండి (మేషం, వృషభం...)" : "Partition by Solar Months"}
                        style={{
                          padding: "0.2rem 0.55rem",
                          borderRadius: "4px",
                          border: "none",
                          background: customRangePartition === "solar" ? "var(--pg-accent, #a6321c)" : "transparent",
                          color: customRangePartition === "solar" ? "#ffffff" : "var(--pg-ink, #211b16)",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        ☀️ {isTe ? "సౌర మాసాలు" : "Solar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomRangePartition("single")}
                        title={isTe ? "ఎంచుకున్న అన్ని తేదీలను ఒకే నిరంతర పేజీలో ఉంచండి" : "Single continuous page for all dates"}
                        style={{
                          padding: "0.2rem 0.55rem",
                          borderRadius: "4px",
                          border: "none",
                          background: customRangePartition === "single" ? "var(--pg-accent, #a6321c)" : "transparent",
                          color: customRangePartition === "single" ? "#ffffff" : "var(--pg-ink, #211b16)",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        📄 {isTe ? "ఒకే పేజీ" : "Single Page"}
                      </button>
                    </div>
                  </div>

                  {periodInfo?.label && (
                    <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--pg-accent)" }}>
                      ({periodInfo.label})
                    </span>
                  )}
                </div>
              ) : (
                /* DIRECT MONTH & YEAR DROPDOWN SELECTORS + SHIFT ARROWS */
                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                  <button onClick={() => shiftMonth(-1)} title="Previous Month" style={{ padding: "0.35rem 0.65rem", borderRadius: "4px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", cursor: "pointer", fontWeight: 700 }}>‹</button>

                  {monthBasis === "year" || monthBasis === "month_range" ? (
                    <>
                      {monthBasis === "month_range" && (
                        <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginRight: "0.35rem" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 700 }}>{isTe ? "నుండి:" : "From:"}</span>
                          <select
                            value={rangeFromMonthIdx}
                            onChange={(e) => setRangeFromMonthIdx(Number(e.target.value))}
                            style={{ padding: "0.35rem 0.5rem", borderRadius: "5px", border: "1px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.82rem" }}
                          >
                            {ALL_COVERED_LUNAR_MONTHS.map((m) => (
                              <option key={m.no} value={m.no}>
                                {m.no}. {isTe ? m.nameTe : m.nameEn}
                              </option>
                            ))}
                          </select>
                          <span style={{ fontSize: "0.78rem", fontWeight: 700 }}>{isTe ? "వరకు:" : "To:"}</span>
                          <select
                            value={rangeToMonthIdx}
                            onChange={(e) => setRangeToMonthIdx(Number(e.target.value))}
                            style={{ padding: "0.35rem 0.5rem", borderRadius: "5px", border: "1px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.82rem" }}
                          >
                            {ALL_COVERED_LUNAR_MONTHS.map((m) => (
                              <option key={m.no} value={m.no}>
                                {m.no}. {isTe ? m.nameTe : m.nameEn}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {/* Year / Month Range Quick Switcher Dropdown */}
                      <select
                        value={periodPages[selectedPageIndex]?.startIso || currentLunarMonth.anchor}
                        onChange={(e) => {
                          const targetAnchor = e.target.value;
                          const foundIdx = periodPages.findIndex((p) => p.startIso === targetAnchor);
                          if (foundIdx >= 0) {
                            setSelectedPageIndex(foundIdx);
                          }
                          setAnchorDate(targetAnchor);
                        }}
                        style={{ padding: "0.35rem 0.6rem", borderRadius: "5px", border: "1.5px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                      >
                        {periodPages.length > 0 ? (
                          periodPages.map((pg, idx) => (
                            <option key={pg.startIso} value={pg.startIso}>
                              {idx + 1}. {pg.label}
                            </option>
                          ))
                        ) : (
                          PLAVANGA_LUNAR_MONTHS.map((m, idx) => (
                            <option key={m.no} value={m.anchor}>
                              {idx + 1}. {isTe ? `${m.nameTe} (${m.nameEn})` : `${m.nameEn} Masa`}
                            </option>
                          ))
                        )}
                      </select>

                      <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--pg-accent)", marginLeft: "0.35rem" }}>
                        {monthBasis === "year"
                          ? (isTe ? "శ్రీ ప్లవంగ సం॥ (2027–28) • 12 మాసాలు" : "Sri Plavanga (2027–28) • 12 Months")
                          : (isTe ? `తెలుగు మాసాల పరిధి (${periodPages.length} మాసాలు)` : `Telugu Month Range (${periodPages.length} Months)`)}
                      </span>
                    </>
                  ) : monthBasis === "lunar" ? (
                    <>
                      {/* Select Lunar Month Dropdown */}
                      <select
                        value={currentLunarMonth.anchor}
                        onChange={(e) => setAnchorDate(e.target.value)}
                        style={{ padding: "0.35rem 0.6rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                      >
                        {PLAVANGA_LUNAR_MONTHS.map((m, idx) => (
                          <option key={m.no} value={m.anchor}>
                            {idx + 1}. {isTe ? `${m.nameTe} (${m.nameEn})` : `${m.nameEn} Masa`}
                          </option>
                        ))}
                      </select>

                      {/* Select Year Dropdown for Lunar */}
                      <select
                        disabled
                        value="2027-28"
                        style={{ padding: "0.35rem 0.60rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem", opacity: 0.9 }}
                      >
                        <option value="2027-28">{isTe ? "శ్రీ ప్లవంగ సం॥ (2027–28)" : "Sri Plavanga (2027–28)"}</option>
                      </select>
                    </>
                  ) : monthBasis === "solar" ? (
                    <>
                      {/* Select Solar Month Dropdown */}
                      <select
                        value={currentSauraMonth.anchor}
                        onChange={(e) => setAnchorDate(e.target.value)}
                        style={{ padding: "0.35rem 0.6rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                      >
                        {PLAVANGA_SAURA_MONTHS.map((m) => (
                          <option key={m.no} value={m.anchor}>
                            {isTe ? `${m.nameTe}` : `${m.nameEn}`}
                          </option>
                        ))}
                      </select>

                      {/* Select Year Dropdown for Solar */}
                      <select
                        disabled
                        value="2027-28"
                        style={{ padding: "0.35rem 0.60rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem", opacity: 0.9 }}
                      >
                        <option value="2027-28">{isTe ? "సౌర సం॥ (2027–28)" : "Solar Year (2027–28)"}</option>
                      </select>
                    </>
                  ) : (
                    <>
                      {/* Select Gregorian Month Dropdown */}
                      <select
                        value={anchorDate.split("-")[1] || "04"}
                        onChange={(e) => {
                          const m = e.target.value;
                          const y = anchorDate.split("-")[0] || "2027";
                          setAnchorDate(clampToCoverage(`${y}-${m}-01`));
                        }}
                        style={{ padding: "0.35rem 0.6rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                      >
                        <option value="01">{isTe ? "జనవరి (Jan)" : "January"}</option>
                        <option value="02">{isTe ? "ఫిబ్రవరి (Feb)" : "February"}</option>
                        <option value="03">{isTe ? "మార్చి (Mar)" : "March"}</option>
                        <option value="04">{isTe ? "ఏప్రిల్ (Apr)" : "April"}</option>
                        <option value="05">{isTe ? "మే (May)" : "May"}</option>
                        <option value="06">{isTe ? "జూన్ (Jun)" : "June"}</option>
                        <option value="07">{isTe ? "జులై (Jul)" : "July"}</option>
                        <option value="08">{isTe ? "ఆగస్టు (Aug)" : "August"}</option>
                        <option value="09">{isTe ? "సెప్టెంబర్ (Sep)" : "September"}</option>
                        <option value="10">{isTe ? "అక్టోబర్ (Oct)" : "October"}</option>
                        <option value="11">{isTe ? "నవంబర్ (Nov)" : "November"}</option>
                        <option value="12">{isTe ? "డిసెంబర్ (Dec)" : "December"}</option>
                      </select>

                      {/* Select Year Dropdown */}
                      <select
                        value={anchorDate.split("-")[0] || "2027"}
                        onChange={(e) => {
                          const y = e.target.value;
                          const m = anchorDate.split("-")[1] || "04";
                          setAnchorDate(clampToCoverage(`${y}-${m}-01`));
                        }}
                        style={{ padding: "0.35rem 0.60rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "inherit", fontWeight: 700, fontSize: "0.85rem" }}
                      >
                        <option value="2027">2027</option>
                        <option value="2028">2028</option>
                      </select>
                    </>
                  )}

                  <button onClick={() => shiftMonth(1)} title="Next Month" style={{ padding: "0.35rem 0.65rem", borderRadius: "4px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", cursor: "pointer", fontWeight: 700 }}>›</button>
                </div>
              )}
            </div>

            {/* Header Customization Trigger */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", marginLeft: "auto" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>Header Customization</span>
              <button
                onClick={() => setShowHeaderEditor(!showHeaderEditor)}
                style={{
                  padding: "0.4rem 0.85rem",
                  borderRadius: "5px",
                  border: "1px solid var(--pg-accent)",
                  background: showHeaderEditor ? "var(--pg-accent)" : "var(--pg-surface-2)",
                  color: showHeaderEditor ? "#fff" : "var(--pg-accent)",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                ✏️ Customize Header (శీర్షిక మార్పు)
              </button>
            </div>

            {/* Fields Modal Trigger */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.65 }}>Display Fields</span>
              <button
                onClick={() => setShowFieldModal(true)}
                style={{ padding: "0.4rem 0.85rem", borderRadius: "5px", border: "1px solid var(--pg-accent)", background: "var(--pg-surface-2)", color: "var(--pg-accent)", fontWeight: 600, cursor: "pointer" }}
              >
                ⚙️ {t("fieldsToggle")}
              </button>
            </div>

          </div>

          {/* Expandable Header Customization Panel */}
          {showHeaderEditor && (
            <div
              style={{
                background: "var(--pg-surface-3, #faf6ec)",
                border: "1px solid var(--pg-border)",
                borderRadius: "8px",
                padding: "1rem 1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.95rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--pg-border-soft)", paddingBottom: "0.5rem" }}>
                <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--pg-accent)" }}>
                  🎨 Header & Branding Customizer (శీర్షిక, లోగో & ప్రచురణకర్త సమాచారం)
                </div>
                <button
                  onClick={() => {
                    setCustomHeaderYear("");
                    setCustomHeaderTitle("");
                    setCustomHeaderSubtitle("");
                    setCustomHeaderLocation("");
                    setCustomCalendarName("");
                    setCustomAuthorName("");
                    setCustomLogoUrl("");
                    setCustomLogoSymbol("🕉️");
                    setCustomContactLine("");
                    setShowLocationLine(true);
                  }}
                  style={{
                    padding: "0.25rem 0.65rem",
                    borderRadius: "4px",
                    border: "1px solid var(--pg-border)",
                    background: "var(--pg-surface-2)",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                  }}
                >
                  🔄 Reset All Header Defaults
                </button>
              </div>

              {/* SECTION A: LOGO & BRANDING */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.85rem" }}>
                {/* Symbol Selector */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Sacred Symbol / Emoji Logo (చిహ్నం)</span>
                  <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                    {["🕉️", "🚩", "🪔", "☀️", "🌸", "☸️", "✝️", "☪️", ""].map((sym) => (
                      <button
                        key={sym || "none"}
                        type="button"
                        onClick={() => setCustomLogoSymbol(sym)}
                        style={{
                          padding: "0.2rem 0.5rem",
                          borderRadius: "4px",
                          border: customLogoSymbol === sym ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                          background: customLogoSymbol === sym ? "var(--pg-method-bg)" : "var(--pg-surface-2)",
                          cursor: "pointer",
                          fontSize: "1rem",
                        }}
                      >
                        {sym || "None"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Image Logo Upload */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Upload Image Logo (చిత్ర లోగో అప్‌లోడ్)</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            if (ev.target?.result) setCustomLogoUrl(String(ev.target.result));
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                      style={{ fontSize: "0.75rem" }}
                    />
                    {customLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomLogoUrl("")}
                        style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #d32f2f", color: "#d32f2f", background: "none", fontSize: "0.72rem", cursor: "pointer" }}
                      >
                        ✕ Remove Logo
                      </button>
                    )}
                  </div>
                </div>

                {/* Calendar / Brand Name */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Calendar Name (క్యాలెండర్ / సంస్థ పేరు)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customCalendarName}
                    onChange={(e) => setCustomCalendarName(e.target.value)}
                    placeholder="e.g. శ్రీ వేంకటేశ్వర సిద్ధాంత పంచాంగము"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>

                {/* Author / Siddhanti Name */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Author / Siddhanti Name (సిద్ధాంతి / రచయిత పేరు)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customAuthorName}
                    onChange={(e) => setCustomAuthorName(e.target.value)}
                    placeholder="e.g. సిద్ధాంతకర్త: డా॥ శ్రీపతి రామశర్మ"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>
              </div>

              {/* SECTION B: DATES & HEADER TEXTS */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.75rem" }}>
                {/* 1. Year Badge */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Year Badge (సంవత్సరం బాడ్జ్)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customHeaderYear}
                    onChange={(e) => setCustomHeaderYear(e.target.value)}
                    placeholder="e.g. 2026 or 2027"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>

                {/* 2. Header Title */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Header Month Title (ముఖ్య శీర్షిక)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customHeaderTitle}
                    onChange={(e) => setCustomHeaderTitle(e.target.value)}
                    placeholder="e.g. April 2027 or ఏప్రిల్ 2027"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>

                {/* 3. Subtitle / Note */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Subtitle / Timing Note (వివరణ సుభాషితం)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customHeaderSubtitle}
                    onChange={(e) => setCustomHeaderSubtitle(e.target.value)}
                    placeholder="e.g. All timings computed accurately..."
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>

                {/* 4. Location Line */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Location Line (ప్రదేశము శీర్షిక)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customHeaderLocation}
                    onChange={(e) => setCustomHeaderLocation(e.target.value)}
                    disabled={!showLocationLine}
                    placeholder="e.g. ప్రదేశము: Rajahmundry, AP (17.0005°N, 81.804°E)"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", opacity: showLocationLine ? 1 : 0.5 }}
                  />
                </label>

                {/* 5. Contact / Website Line */}
                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Contact / Website (సంప్రదింపులు / వెబ్‌సైట్)</span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customContactLine}
                    onChange={(e) => setCustomContactLine(e.target.value)}
                    placeholder="e.g. Ph: +91 9876543210 • www.panchangam.org"
                    style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </label>
              </div>

              {/* SECTION C: FOOTER, PAPER SIZE & LAYOUT PROPORTIONS */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.85rem" }}>
                <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "var(--pg-accent)" }}>
                  📄 Page Format, Footer & Section Spacing Controls (కాగితపు సైజు, ఫుటర్ & విభాగాల పరిమాణాలు)
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem" }}>
                  {/* Paper Size Select */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Paper Size (కాగితపు సైజు)</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(e.target.value as "a4" | "a3")}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="a4">📄 A4 Standard (210 × 297 mm)</option>
                      <option value="a3">📜 A3 Large (297 × 420 mm)</option>
                    </select>
                  </label>

                  {/* Header Height Mode */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Header Spacing / Height (శీర్షిక పరిమాణం)</span>
                    <select
                      value={headerHeightMode}
                      onChange={(e) => setHeaderHeightMode(e.target.value as "compact" | "normal" | "spacious")}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="compact">⚡ Compact (చిన్న శీర్షిక)</option>
                      <option value="normal">⭐ Normal / Balanced (సాధారణ)</option>
                      <option value="spacious">↔ Spacious (పెద్ద శీర్షిక)</option>
                    </select>
                  </label>

                  {/* Grid Cell Row Height */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Grid Cell Row Height (గడుల వరుస ఎత్తు)</span>
                    <select
                      value={gridCellHeightMode}
                      onChange={(e) => setGridCellHeightMode(e.target.value as "compact" | "optimal" | "spacious")}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="compact">⚡ Compact (100px - చిన్న గడులు)</option>
                      <option value="optimal">⭐ Optimal (135px - ఉత్తమ ఎత్తు - Recommended)</option>
                      <option value="spacious">↔ Spacious (165px - విశాలమైన గడులు)</option>
                    </select>
                  </label>

                  {/* Festivals Panel Width */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Festivals Panel Width (పండుగల ప్యానెల్ వెడల్పు)</span>
                    <select
                      value={festivalsWidthMode}
                      onChange={(e) => setFestivalsWidthMode(e.target.value as "compact" | "optimal" | "wide")}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="compact">⚡ Compact Width (220px)</option>
                      <option value="optimal">⭐ Optimal Width (260px)</option>
                      <option value="wide">↔ Wide Width (320px)</option>
                    </select>
                  </label>

                  {/* Bottom Appendix Layout */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Bottom Appendix Layout (అడుగు భాగం అమరిక)</span>
                    <select
                      value={bottomAppendixLayout}
                      onChange={(e) => setBottomAppendixLayout(e.target.value as BottomAppendixLayoutMode)}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="side-by-side">↔ Side-by-Side (పండుగలు & సూర్యోదయ పట్టిక పక్కపక్కనే)</option>
                      <option value="festivals-only">🎉 Festivals Only (పండుగలు మాత్రమే - సూర్యోదయ పట్టిక దాచు)</option>
                      <option value="sun-table-only">☀️ Sunrise Table Only (సూర్యోదయ పట్టిక మాత్రమే - పండుగలు దాచు)</option>
                      <option value="hidden">🙈 Hidden (పండుగలు & సూర్యోదయ పట్టిక రెండూ దాచు)</option>
                    </select>
                    <span style={{ fontSize: "0.7rem", opacity: 0.8, color: "var(--pg-accent)", fontWeight: 600 }}>
                      {isTe
                        ? bottomAppendixLayout === "hidden"
                          ? "ℹ️ పండుగలు మరియు సూర్యోదయ పట్టిక రెండూ దాచబడతాయి (Both Hidden)."
                          : bottomAppendixLayout === "festivals-only"
                            ? "ℹ️ పండుగలు మాత్రమే కనిపిస్తాయి, సూర్యోదయ పట్టిక దాచబడుతుంది."
                            : bottomAppendixLayout === "sun-table-only"
                              ? "ℹ️ సూర్యోదయ పట్టిక మాత్రమే కనిపిస్తుంది, పండుగలు దాచబడతాయి."
                              : "ℹ️ పండుగలు మరియు సూర్యోదయ పట్టిక రెండూ పక్కపక్కనే కనిపిస్తాయి."
                        : bottomAppendixLayout === "hidden"
                          ? "ℹ️ Both Festivals & Sunrise Table are hidden from the sheet."
                          : bottomAppendixLayout === "festivals-only"
                            ? "ℹ️ Only Festivals are shown; Sunrise table is hidden."
                            : bottomAppendixLayout === "sun-table-only"
                              ? "ℹ️ Only Sunrise table is shown; Festivals are hidden."
                              : "ℹ️ Both Festivals and Sunrise Table are displayed side-by-side."}
                    </span>
                  </label>

                  {/* Sunrise Placement Selector */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.4rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>{isTe ? "సూర్యోదయ పట్టిక స్థానం (Sunrise Table Placement):" : "Sunrise Table Placement:"}</span>
                    <select
                      className="date-picker"
                      value={sunrisePlacement}
                      onChange={(e) => setSunrisePlacement(e.target.value as any)}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="appendix">🌅 In Bottom Appendix (అడుగు భాగంలో పట్టిక)</option>
                      <option value="empty-grid">📅 In Empty Day Grids (ఖాళీ గడులలో)</option>
                      <option value="hidden">🙈 Hidden (దాచు)</option>
                    </select>
                  </label>

                  {/* Atmospheric Refraction Selector */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.4rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>
                      {isTe ? "వాతావరణ వక్రీభవనం (Atmospheric Refraction):" : "Atmospheric Refraction Filter:"}
                    </span>
                    <select
                      className="date-picker"
                      value={refractionMode}
                      onChange={(e) => setRefractionMode(e.target.value as any)}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="standard">{isTe ? "🌅 Standard (34′ వక్రీభవనం + 16′ పై అంచు - 90°50′)" : "🌅 Standard (34′ Refraction + 16′ Upper Limb - 90°50′)"}</option>
                      <option value="geometric">{isTe ? "📐 Geometric Center (0′ వక్రీభవనం - 90°00′)" : "📐 Geometric Center (0′ Refraction - 90°00′)"}</option>
                      <option value="airless-limb">{isTe ? "🌤️ Upper Limb Airless (0′ వక్రీభవనం + 16′ పై అంచు - 90°16′)" : "🌤️ Upper Limb Airless (0′ Refraction + 16′ Limb - 90°16′)"}</option>
                      <option value="delta">{isTe ? "📊 Delta Comparison (34′ vs 0′ డెల్టా పోలిక)" : "📊 Delta Comparison (34′ vs 0′ Delta)"}</option>
                    </select>
                  </label>

                  {/* Festivals Placement Selector */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.4rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>{isTe ? "పండుగల జాబితా స్థానం (Festivals Placement):" : "Festivals Placement:"}</span>
                    <select
                      className="date-picker"
                      value={festivalsPlacement}
                      onChange={(e) => setFestivalsPlacement(e.target.value as any)}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}
                    >
                      <option value="appendix">📋 In Bottom Appendix (అడుగు భాగంలో)</option>
                      <option value="empty-grid">📅 In Empty Day Grids (ఖాళీ గడులలో)</option>
                      <option value="hidden">🙈 Hidden (దాచు)</option>
                    </select>
                  </label>
                </div>

                {/* Footer Controls */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.65rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <input
                      type="checkbox"
                      id="toggle-sheet-footer"
                      checked={showFooter}
                      onChange={(e) => setShowFooter(e.target.checked)}
                      style={{ cursor: "pointer" }}
                    />
                    <label htmlFor="toggle-sheet-footer" style={{ fontSize: "0.82rem", fontWeight: 700, cursor: "pointer" }}>
                      Show Sheet Footer Bar (అడుగు భాగం / ఫుటర్ బావుటా చూపించు)
                    </label>
                  </div>

                  {showFooter && (
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.2rem" }}>
                      <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>Custom Footer / Copyright Note (ఫుటర్ కాపీరైట్ వాక్యం)</span>
                      <input
                        type="text"
                        className="date-picker"
                        value={customFooterText}
                        onChange={(e) => setCustomFooterText(e.target.value)}
                        placeholder="e.g. © 2027 Panchāngam Almanac • Computed per Dṛk-Siddhānta Astronomical Rules"
                        style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.85rem" }}
                      />
                    </label>
                  )}

                  {/* Appendix Notes Control */}
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.3rem" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>{isTe ? "గమనికలు / విశేషముల వాక్యం (పండుగలు <= 7 ఉన్నప్పుడు డిస్ప్లే అవుతుంది)" : "Appendix Notes (Shown when festivals <= 7)"}</span>
                    <textarea
                      rows={2}
                      className="date-picker"
                      value={customNotesText}
                      onChange={(e) => setCustomNotesText(e.target.value)}
                      placeholder={isTe ? "ఉదా: తిథి/నక్షత్రముల సమయములు సూర్యోదయం నుండి పరిగణించబడినవి..." : "e.g. End times of Tithi & Nakshatra are measured from Sunrise..."}
                      style={{ width: "100%", padding: "0.4rem 0.65rem", fontSize: "0.82rem", resize: "vertical" }}
                    />
                    <span style={{ fontSize: "0.7rem", opacity: 0.6 }}>
                      ℹ️ {isTe ? "పండుగలు తక్కువగా (<= 7) ఉన్నప్పుడు ఈ గమనికలు పండుగల క్రింద ఖాళీ స్థలంలో కనిపిస్తాయి. పండుగలు ఎక్కువగా ఉంటే ఖాళీ లేకపోవడం వల్ల ఇవి తీసివేయబడతాయి." : "Notes are dynamically rendered in empty space when festivals are 7 or fewer, and hidden when festivals exceed 7."}
                    </span>
                  </label>
                </div>
              </div>

              {/* Location Toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.5rem" }}>
                <input
                  type="checkbox"
                  id="toggle-header-loc"
                  checked={showLocationLine}
                  onChange={(e) => setShowLocationLine(e.target.checked)}
                  style={{ cursor: "pointer" }}
                />
                <label htmlFor="toggle-header-loc" style={{ fontSize: "0.8rem", fontWeight: 600, cursor: "pointer" }}>
                  Show Location Line in Header (శీర్షికలో ప్రదేశం సమాచారం చూపించు)
                </label>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Field Customization 4-Column Drag & Drop Modal */}
      {showFieldModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "center", alignItems: "center", padding: "1rem" }}>
          <div style={{ background: "var(--pg-surface)", borderRadius: "12px", padding: "1.5rem", maxWidth: 1100, width: "100%", maxHeight: "90vh", display: "flex", flexDirection: "column", border: "1px solid var(--pg-border)", boxShadow: "0 20px 50px rgba(0,0,0,0.4)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800 }}>రంగముల అమరిక & ప్రదర్శన (Display Fields Organizer)</h3>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", opacity: 0.7 }}>
                  రంగాలను ఒక నిలువు వరుస నుండి మరొక దానికి డ్రాగ్ (Drag) చేయండి లేదా క్రమం మార్చడానికి ▲/▼ ఉపయోగించండి.
                </p>
              </div>
              <button onClick={() => setShowFieldModal(false)} style={{ border: "none", background: "none", fontSize: "1.4rem", cursor: "pointer", opacity: 0.7 }}>✕</button>
            </div>

            {/* 5 Columns Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "0.75rem", overflowY: "auto", flex: 1, padding: "0.25rem" }}>
              <ZoneColumnCard zone="available" titleTe="1. దాచు / రంగాలు" titleEn="Available Palette" icon="📦" draggedId={draggedId} fieldConfig={fieldConfig} dragOverZone={dragOverZone} handleDragOver={handleDragOver} handleDrop={handleDrop} handleDragStart={handleDragStart} reorderFieldWithinZone={reorderFieldWithinZone} moveFieldToZone={moveFieldToZone} duplicateField={duplicateField} removeDuplicateField={removeDuplicateField} />
              <ZoneColumnCard zone="dayCell" titleTe="2. ప్రతి రోజు గడిలో" titleEn="Every Day Cell" icon="📅" draggedId={draggedId} fieldConfig={fieldConfig} dragOverZone={dragOverZone} handleDragOver={handleDragOver} handleDrop={handleDrop} handleDragStart={handleDragStart} reorderFieldWithinZone={reorderFieldWithinZone} moveFieldToZone={moveFieldToZone} duplicateField={duplicateField} removeDuplicateField={removeDuplicateField} />
              <ZoneColumnCard zone="weekdayHeader" titleTe="3. వారం శీర్షికలో" titleEn="In Weekday Header" icon="🏷️" draggedId={draggedId} fieldConfig={fieldConfig} dragOverZone={dragOverZone} handleDragOver={handleDragOver} handleDrop={handleDrop} handleDragStart={handleDragStart} reorderFieldWithinZone={reorderFieldWithinZone} moveFieldToZone={moveFieldToZone} duplicateField={duplicateField} removeDuplicateField={removeDuplicateField} />
              <ZoneColumnCard zone="appendix" titleTe="4. అడుగు భాగంలో" titleEn="Sheet Appendix" icon="📜" draggedId={draggedId} fieldConfig={fieldConfig} dragOverZone={dragOverZone} handleDragOver={handleDragOver} handleDrop={handleDrop} handleDragStart={handleDragStart} reorderFieldWithinZone={reorderFieldWithinZone} moveFieldToZone={moveFieldToZone} duplicateField={duplicateField} removeDuplicateField={removeDuplicateField} />
              <ZoneColumnCard zone="emptyGrid" titleTe="5. ఖాళీ గడులలో" titleEn="In Empty Day Cells" icon="📆" draggedId={draggedId} fieldConfig={fieldConfig} dragOverZone={dragOverZone} handleDragOver={handleDragOver} handleDrop={handleDrop} handleDragStart={handleDragStart} reorderFieldWithinZone={reorderFieldWithinZone} moveFieldToZone={moveFieldToZone} duplicateField={duplicateField} removeDuplicateField={removeDuplicateField} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.25rem", paddingTop: "0.75rem", borderTop: "1px solid var(--pg-border)" }}>
              <button
                onClick={() => setFieldConfig(DEFAULT_FIELD_CONFIG)}
                style={{ padding: "0.45rem 1rem", borderRadius: "6px", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", fontSize: "0.82rem", cursor: "pointer" }}
              >
                🔄 రీసెట్ (Reset to Defaults)
              </button>
              <button
                onClick={() => setShowFieldModal(false)}
                style={{ padding: "0.5rem 1.5rem", borderRadius: "6px", background: "var(--pg-accent)", color: "#fff", border: "none", fontWeight: 700, cursor: "pointer" }}
              >
                పూర్తయింది (Done)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paper Size & Page Settings Popup Modal */}
      {showPaperSizeModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.65)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "center", alignItems: "center", padding: "1rem" }}>
          <div style={{ background: "var(--pg-surface)", borderRadius: "12px", padding: "1.75rem", maxWidth: 750, width: "100%", maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "1.25rem", border: "1px solid var(--pg-border)", boxShadow: "0 20px 50px rgba(0,0,0,0.4)" }}>

            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--pg-border-soft)", paddingBottom: "0.85rem" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--pg-accent)" }}>
                  📄 {isTe ? "కాగితపు సైజు & ముద్రణ లేఅవుట్ సెట్టింగ్‌లు" : "Paper Size & Print Layout Settings"}
                </h3>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.82rem", opacity: 0.75 }}>
                  {isTe ? "A4/A3 కాగితం సైజులు, గడుల వరుస ఎత్తు, మార్జిన్లు మరియు ఫుటర్ విభాగాలను సరిచేసుకోండి." : "Configure paper dimensions, row heights, margins, and sheet footer bar for printable sheets."}
                </p>
              </div>
              <button onClick={() => setShowPaperSizeModal(false)} style={{ border: "none", background: "none", fontSize: "1.5rem", cursor: "pointer", opacity: 0.7 }}>✕</button>
            </div>

            {/* SECTION 1: PAPER FORMAT SELECTION (A4 / A3) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <label style={{ fontSize: "0.88rem", fontWeight: 800 }}>
                1. {isTe ? "కాగితం పరిమాణం (Paper Format)" : "Paper Format & Dimensions"}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>

                {/* A4 Option */}
                <div
                  onClick={() => setPageSize("a4")}
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    border: pageSize === "a4" ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                    background: pageSize === "a4" ? "var(--pg-method-bg, rgba(166,50,28,0.06))" : "var(--pg-surface-2)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.3rem",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>📄 A4 Standard</span>
                    {pageSize === "a4" && <span style={{ color: "var(--pg-accent)", fontWeight: 800 }}>✓</span>}
                  </div>
                  <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>210 × 297 mm (8.27 × 11.69 in)</span>
                  <span style={{ fontSize: "0.72rem", color: "var(--pg-accent)", fontWeight: 600 }}>{isTe ? "సాధారణ హోమ్/ఆఫీస్ ప్రింటింగ్" : "Ideal for standard home & office printers"}</span>
                </div>

                {/* A3 Option */}
                <div
                  onClick={() => setPageSize("a3")}
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    border: pageSize === "a3" ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                    background: pageSize === "a3" ? "var(--pg-method-bg, rgba(166,50,28,0.06))" : "var(--pg-surface-2)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.3rem",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>📜 A3 Large Wall</span>
                    {pageSize === "a3" && <span style={{ color: "var(--pg-accent)", fontWeight: 800 }}>✓</span>}
                  </div>
                  <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>297 × 420 mm (11.69 × 16.54 in)</span>
                  <span style={{ fontSize: "0.72rem", color: "var(--pg-accent)", fontWeight: 600 }}>{isTe ? "గోడ పంచాంగము (పెద్ద సైజు ప్రింట్)" : "Ideal for large hanging wall calendars"}</span>
                </div>

              </div>
            </div>

            {/* SECTION 2: ROW CELL HEIGHT PROPORTIONS */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.85rem" }}>
              <label style={{ fontSize: "0.88rem", fontWeight: 800 }}>
                2. {isTe ? "గడుల వరుస ఎత్తు (Grid Cell Row Height)" : "Grid Cell Row Height & Length"}
              </label>
              <p style={{ margin: 0, fontSize: "0.8rem", opacity: 0.75 }}>
                {isTe ? "రోజువారీ గడుల పాఠ్యం (తిథి, నక్షత్రం, వర్జ్యం, సూ.ఉ, శక) సరిగ్గా కత్తిరించబడకుండా ఉండటానికి వరుస ఎత్తును ఎంచుకోండి." : "Select the optimal row height so daily text items (Tithi, Nakshatra, Varjyam, Sunrise, Shaka date) do not clip or overflow."}
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.65rem" }}>

                {/* Compact Height */}
                <div
                  onClick={() => setGridCellHeightMode("compact")}
                  style={{
                    padding: "0.75rem",
                    borderRadius: "6px",
                    border: gridCellHeightMode === "compact" ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                    background: gridCellHeightMode === "compact" ? "var(--pg-method-bg)" : "var(--pg-surface-2)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.88rem" }}>⚡ Compact (100px)</div>
                  <div style={{ fontSize: "0.75rem", opacity: 0.8, marginTop: "0.2rem" }}>Print Height: ~28mm</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.65 }}>Best for 35-day dense grids</div>
                </div>

                {/* Optimal Height */}
                <div
                  onClick={() => setGridCellHeightMode("optimal")}
                  style={{
                    padding: "0.75rem",
                    borderRadius: "6px",
                    border: gridCellHeightMode === "optimal" ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                    background: gridCellHeightMode === "optimal" ? "var(--pg-method-bg)" : "var(--pg-surface-2)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.88rem", color: "var(--pg-accent)" }}>⭐ Optimal (135px Recommended)</div>
                  <div style={{ fontSize: "0.75rem", opacity: 0.8, marginTop: "0.2rem" }}>Print Height: ~35mm</div>
                  <div style={{ fontSize: "0.7rem", color: "var(--pg-accent)", fontWeight: 600 }}>Perfect spacing for 6-8 text lines</div>
                </div>

                {/* Spacious Height */}
                <div
                  onClick={() => setGridCellHeightMode("spacious")}
                  style={{
                    padding: "0.75rem",
                    borderRadius: "6px",
                    border: gridCellHeightMode === "spacious" ? "2px solid var(--pg-accent)" : "1px solid var(--pg-border)",
                    background: gridCellHeightMode === "spacious" ? "var(--pg-method-bg)" : "var(--pg-surface-2)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.88rem" }}>↔ Spacious (165px)</div>
                  <div style={{ fontSize: "0.75rem", opacity: 0.8, marginTop: "0.2rem" }}>Print Height: ~45mm</div>
                  <div style={{ fontSize: "0.7rem", opacity: 0.65 }}>Extra line spacing for A3 sheets</div>
                </div>

              </div>
            </div>

            {/* SECTION 3: HEADER HEIGHT, WEEKDAY POSITIONS & FESTIVALS PANEL WIDTH */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.85rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.85rem" }}>

              {/* Header Height */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  3. {isTe ? "శీర్షిక పరిమాణం (Header Height)" : "Header Banner Spacing"}
                </label>
                <select
                  value={headerHeightMode}
                  onChange={(e) => setHeaderHeightMode(e.target.value as "compact" | "normal" | "spacious")}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="compact">⚡ Compact (చిన్న శీర్షిక)</option>
                  <option value="normal">⭐ Normal / Balanced (సాధారణ)</option>
                  <option value="spacious">↔ Spacious (పెద్ద శీర్షిక)</option>
                </select>
              </div>

              {/* Weekday Position Selection */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  4. {isTe ? "వారం శీర్షికల అమరిక (Weekday Placement)" : "Weekday Header Placement"}
                </label>
                <select
                  value={weekdayPos}
                  onChange={(e) => setWeekdayPos(e.target.value as WeekdayPosition)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="top">⬆️ పైన (Top Header Bar)</option>
                  <option value="left">⬅️ ఎడమవైపు (Left Vertical Column)</option>
                  <option value="middle">↔️ మధ్యలో - శుక్ల/కృష్ణ పక్షము (Middle Split)</option>
                  <option value="right">➡️ కుడివైపు (Right Vertical Column)</option>
                </select>
              </div>

              {/* Festivals Box Width */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  5. {isTe ? "పండుగల ప్యానెల్ వెడల్పు (Festivals Width)" : "Festivals Box Width"}
                </label>
                <select
                  value={festivalsWidthMode}
                  onChange={(e) => setFestivalsWidthMode(e.target.value as "compact" | "optimal" | "wide")}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="compact">⚡ Compact Width (220px)</option>
                  <option value="optimal">⭐ Optimal Width (260px Recommended)</option>
                  <option value="wide">↔ Wide Width (320px)</option>
                </select>
              </div>

              {/* Bottom Appendix Layout */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  6. {isTe ? "అడుగు భాగం అమరిక (Bottom Appendix Layout)" : "Bottom Appendix Layout"}
                </label>
                <select
                  value={bottomAppendixLayout}
                  onChange={(e) => setBottomAppendixLayout(e.target.value as BottomAppendixLayoutMode)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="side-by-side">↔ Side-by-Side (పండుగలు & సూర్యోదయ పట్టిక పక్కపక్కనే)</option>
                  <option value="festivals-only">🎉 Festivals Only (పండుగలు మాత్రమే - సూర్యోదయ పట్టిక దాచు)</option>
                  <option value="sun-table-only">☀️ Sunrise Table Only (సూర్యోదయ పట్టిక మాత్రమే - పండుగలు దాచు)</option>
                  <option value="hidden">🙈 Hidden (పండుగలు & సూర్యోదయ పట్టిక రెండూ దాచు)</option>
                </select>
                <span style={{ fontSize: "0.74rem", opacity: 0.8, color: "var(--pg-accent)", fontWeight: 600 }}>
                  {isTe
                    ? bottomAppendixLayout === "hidden"
                      ? "ℹ️ పండుగలు మరియు సూర్యోదయ పట్టిక రెండూ దాచబడతాయి (Both Hidden)."
                      : bottomAppendixLayout === "festivals-only"
                        ? "ℹ️ పండుగలు మాత్రమే కనిపిస్తాయి, సూర్యోదయ పట్టిక దాచబడుతుంది."
                        : bottomAppendixLayout === "sun-table-only"
                          ? "ℹ️ సూర్యోదయ పట్టిక మాత్రమే కనిపిస్తుంది, పండుగలు దాచబడతాయి."
                          : "ℹ️ పండుగలు మరియు సూర్యోదయ పట్టిక రెండూ పక్కపక్కనే కనిపిస్తాయి."
                    : bottomAppendixLayout === "hidden"
                      ? "ℹ️ Both Festivals & Sunrise Table are hidden from the sheet."
                      : bottomAppendixLayout === "festivals-only"
                        ? "ℹ️ Only Festivals are shown; Sunrise table is hidden."
                        : bottomAppendixLayout === "sun-table-only"
                          ? "ℹ️ Only Sunrise table is shown; Festivals are hidden."
                          : "ℹ️ Both Festivals and Sunrise Table are displayed side-by-side."}
                </span>
              </div>

              {/* Sunrise Placement */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  7. {isTe ? "సూర్యోదయ పట్టిక స్థానం (Sunrise Placement)" : "Sunrise Table Placement"}
                </label>
                <select
                  value={sunrisePlacement}
                  onChange={(e) => setSunrisePlacement(e.target.value as any)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="appendix">🌅 In Bottom Appendix (అడుగు భాగంలో పట్టిక)</option>
                  <option value="empty-grid">📅 In Empty Day Grids (ఖాళీ గడులలో)</option>
                  <option value="hidden">🙈 Hidden (దాచు)</option>
                </select>
              </div>

              {/* Atmospheric Refraction Model */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  7b. {isTe ? "వాతావరణ వక్రీభవనం (Atmospheric Refraction Filter)" : "Atmospheric Refraction Filter"}
                </label>
                <select
                  value={refractionMode}
                  onChange={(e) => setRefractionMode(e.target.value as any)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="standard">{isTe ? "🌅 Standard (34′ వక్రీభవనం + 16′ పై అంచు - 90°50′)" : "🌅 Standard (34′ Refraction + 16′ Upper Limb - 90°50′)"}</option>
                  <option value="geometric">{isTe ? "📐 Geometric Center (0′ వక్రీభవనం - 90°00′)" : "📐 Geometric Center (0′ Refraction - 90°00′)"}</option>
                  <option value="airless-limb">{isTe ? "🌤️ Upper Limb Airless (0′ వక్రీభవనం + 16′ పై అంచు - 90°16′)" : "🌤️ Upper Limb Airless (0′ Refraction + 16′ Limb - 90°16′)"}</option>
                  <option value="delta">{isTe ? "📊 Delta Comparison (34′ vs 0′ డెల్టా పోలిక)" : "📊 Delta Comparison (34′ vs 0′ Delta)"}</option>
                </select>
              </div>

              {/* Festivals Placement */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <label style={{ fontSize: "0.82rem", fontWeight: 800 }}>
                  8. {isTe ? "పండుగల జాబితా స్థానం (Festivals Placement)" : "Festivals List Placement"}
                </label>
                <select
                  value={festivalsPlacement}
                  onChange={(e) => setFestivalsPlacement(e.target.value as any)}
                  style={{ padding: "0.45rem 0.65rem", borderRadius: "5px", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", fontWeight: 600, fontSize: "0.85rem" }}
                >
                  <option value="appendix">📋 In Bottom Appendix (అడుగు భాగంలో)</option>
                  <option value="empty-grid">📅 In Empty Day Grids (ఖాళీ గడులలో)</option>
                  <option value="hidden">🙈 Hidden (దాచు)</option>
                </select>
              </div>

            </div>

            {/* SECTION 4: SHEET FOOTER BAR CONTROLS */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.85rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <input
                  type="checkbox"
                  id="modal-toggle-sheet-footer"
                  checked={showFooter}
                  onChange={(e) => setShowFooter(e.target.checked)}
                  style={{ width: 16, height: 16, cursor: "pointer" }}
                />
                <label htmlFor="modal-toggle-sheet-footer" style={{ fontSize: "0.88rem", fontWeight: 800, cursor: "pointer" }}>
                  5. {isTe ? "కాగితం అడుగు భాగం ఫుటర్ బావుటా చూపించు (Show Sheet Footer Bar)" : "Show Sheet Footer Bar"}
                </label>
              </div>

              {showFooter && (
                <div style={{ paddingLeft: "1.5rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.8 }}>
                    {isTe ? "ఫుటర్ కాపీరైట్ వాక్యం / ప్రచురణకర్త వివరణ:" : "Custom Footer Note / Copyright:"}
                  </span>
                  <input
                    type="text"
                    className="date-picker"
                    value={customFooterText}
                    onChange={(e) => setCustomFooterText(e.target.value)}
                    placeholder="e.g. © 2027 Panchāngam Almanac • Computed per Dṛk-Siddhānta Astronomical Rules"
                    style={{ width: "100%", padding: "0.45rem 0.65rem", fontSize: "0.85rem" }}
                  />
                </div>
              )}

              {/* Appendix Dynamic Notes Control */}
              <div style={{ paddingLeft: "1.5rem", display: "flex", flexDirection: "column", gap: "0.3rem", marginTop: "0.4rem" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.8 }}>
                  {isTe ? "అడుగు భాగపు గమనికలు / విశేషములు (పండుగలు <= 7 ఉన్నప్పుడు డిస్ప్లే అవుతాయి):" : "Appendix Notes (Displayed dynamically when festivals <= 7):"}
                </span>
                <textarea
                  rows={2}
                  className="date-picker"
                  value={customNotesText}
                  onChange={(e) => setCustomNotesText(e.target.value)}
                  placeholder={isTe ? "ఉదా: తిథి/నక్షత్రముల సమయములు సూర్యోదయం నుండి లేక్కించబడినవి..." : "e.g. End times of Tithi & Nakshatra are measured from Sunrise..."}
                  style={{ width: "100%", padding: "0.45rem 0.65rem", fontSize: "0.82rem", resize: "vertical" }}
                />
                <span style={{ fontSize: "0.7rem", opacity: 0.6 }}>
                  ℹ️ {isTe ? "పండుగలు తక్కువగా (<= 7) ఉన్నప్పుడు ఈ గమనికల బాక్స్ స్వయంచాలకంగా కనిపిస్తుంది. పండుగలు 7 కంటే ఎక్కువగా ఉంటే తీసివేయబడుతుంది." : "Notes block automatically appears when festivals are 7 or fewer, and is hidden when festivals exceed 7."}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--pg-border)", paddingTop: "1rem", marginTop: "0.5rem" }}>
              <button
                onClick={() => {
                  setPageSize("a4");
                  setGridCellHeightMode("optimal");
                  setHeaderHeightMode("normal");
                  setFestivalsWidthMode("optimal");
                  setBottomAppendixLayout("side-by-side");
                  setShowFooter(true);
                  setCustomFooterText("");
                  setCustomNotesText("");
                }}
                style={{ padding: "0.45rem 1rem", borderRadius: "6px", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", fontSize: "0.82rem", cursor: "pointer" }}
              >
                🔄 {isTe ? "రీసెట్ (Reset Defaults)" : "Reset Defaults"}
              </button>
              <button
                onClick={() => setShowPaperSizeModal(false)}
                style={{ padding: "0.55rem 1.75rem", borderRadius: "6px", background: "var(--pg-accent)", color: "#fff", border: "none", fontWeight: 800, fontSize: "0.92rem", cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.15)" }}
              >
                {isTe ? "పూర్తయింది (Apply & Close)" : "Apply & Close"}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Main Wall Calendar Sheet Rendering & Multi-Page Google Docs Style Navigation */}
      <div style={{ padding: "1.5rem 1rem", maxWidth: 1400, margin: "0 auto", position: "relative" }}>
        {loading && !currentPage ? (
          <div style={{ padding: "4rem", textAlign: "center", fontSize: "1.1rem", opacity: 0.7 }}>
            Loading monthly Panchāngam layout data...
          </div>
        ) : error ? (
          <div style={{ padding: "2rem", textAlign: "center", color: "#d32f2f", background: "#ffebee", borderRadius: "8px" }}>
            {error}
          </div>
        ) : periodPages.length === 0 || !currentPage ? (
          <div style={{ padding: "4rem", textAlign: "center", opacity: 0.7 }}>
            No pages generated for selected period.
          </div>
        ) : (
          <div className="printed-workspace-layout" style={{ maxWidth: 1380, margin: "0 auto", padding: "0 1rem 3rem" }}>
            {loading && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(255,255,255,0.55)",
                  zIndex: 45,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "8px",
                  backdropFilter: "blur(1px)",
                }}
              >
                <div style={{ padding: "0.65rem 1.25rem", background: "#1e293b", color: "#fff", borderRadius: "6px", fontWeight: 700, fontSize: "0.85rem", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
                  ⏳ {isTe ? "మాసం డేటా లోడ్ అవుతోంది..." : "Loading month data..."}
                </div>
              </div>
            )}

            {/* LEFT SIDEBAR: DRAG & DROP WIDGETS DOCK (COLLAPSIBLE / STICKY) */}
            {!showPageEditSidebar ? (
              <button
                type="button"
                className="no-print"
                onClick={() => setShowPageEditSidebar(true)}
                title={isTe ? "లేఅవుట్ & డ్రాగ్ ప్యానెల్ తెరువు (Expand)" : "Expand Layout & Drag Panel"}
                style={{
                  position: "sticky",
                  top: "3.75rem",
                  zIndex: 40,
                  padding: "0.95rem 0.45rem",
                  writingMode: "vertical-rl",
                  transform: "rotate(180deg)",
                  background: "var(--pg-surface-2, #ffffff)",
                  border: "1.5px solid var(--pg-accent, #a6321c)",
                  borderRadius: "8px",
                  color: "var(--pg-accent, #a6321c)",
                  fontWeight: 800,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.45rem",
                  whiteSpace: "nowrap",
                  letterSpacing: "0.03em",
                }}
              >
                <span>🎨 {isTe ? "లేఅవుట్ & డ్రాగ్ ప్యానెల్" : "Layout & Drag Panel"}</span>
                <span style={{ fontSize: "0.85rem" }}>▶</span>
              </button>
            ) : (
              <div
                className="no-print printed-sidebar-dock"
                style={{
                  width: 300,
                  flexShrink: 0,
                  position: "sticky",
                  top: "3.75rem",
                  zIndex: 40,
                  maxHeight: "calc(100vh - 4.5rem)",
                  overflowY: "auto",
                  background: "var(--pg-surface-2, #ffffff)",
                  border: "1px solid var(--pg-border, #d8cfbe)",
                  borderRadius: "10px",
                  padding: "0.85rem",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.75rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--pg-border-soft)", paddingBottom: "0.45rem" }}>
                  <div style={{ fontWeight: 800, fontSize: "0.88rem", color: "var(--pg-accent)", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    <span>🎨</span>
                    <span>{isTe ? "లేఅవుట్ & డ్రాగ్ ప్యానెల్" : "Layout & Drag Panel"}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPageEditSidebar(false)}
                    title={isTe ? "ప్యానెల్ దాచు (Collapse)" : "Collapse sidebar"}
                    style={{
                      background: "var(--pg-surface-3, rgba(0,0,0,0.05))",
                      border: "1px solid var(--pg-border)",
                      borderRadius: "5px",
                      cursor: "pointer",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      padding: "0.2rem 0.5rem",
                      color: "var(--pg-ink)",
                    }}
                  >
                    ◀ {isTe ? "దాచు" : "Collapse"}
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: "0.74rem", opacity: 0.8, lineHeight: 1.35 }}>
                  {isTe
                    ? "డ్రాగ్ అండ్ డ్రాప్ (Drag & Drop) ద్వారా సూర్యోదయం, పండుగలు, తిథులను మీకిష్టమైన విభాగానికి అమర్చండి:"
                    : "Drag & Drop boxes into your preferred target zones:"}
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {fieldConfig.map((item) => {
                    return (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, item.id)}
                        style={{
                          background: "var(--pg-surface)",
                          border: "1px solid var(--pg-border)",
                          borderRadius: "7px",
                          padding: "0.55rem 0.6rem",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                          cursor: "grab",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", overflow: "hidden" }}>
                          <span style={{ opacity: 0.5, cursor: "grab", fontSize: "0.85rem" }}>⋮⋮</span>
                          <span style={{ fontWeight: 800, fontSize: "0.8rem", color: "var(--pg-ink)" }}>
                            {item.labelTe}
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: "0.62rem",
                            padding: "1px 5px",
                            borderRadius: "4px",
                            fontWeight: 700,
                            background:
                              item.zone === "appendix"
                                ? "rgba(166,50,28,0.12)"
                                : item.zone === "emptyGrid"
                                  ? "rgba(2,136,209,0.12)"
                                  : item.zone === "dayCell"
                                    ? "rgba(46,125,50,0.12)"
                                    : item.zone === "weekdayHeader"
                                      ? "rgba(230,81,0,0.12)"
                                      : "rgba(0,0,0,0.06)",
                            color:
                              item.zone === "appendix"
                                ? "#a6321c"
                                : item.zone === "emptyGrid"
                                  ? "#0288d1"
                                  : item.zone === "dayCell"
                                    ? "#2e7d32"
                                    : item.zone === "weekdayHeader"
                                      ? "#e65100"
                                      : "#666",
                          }}
                        >
                          {item.zone === "appendix"
                            ? "📜 అడుగు భాగం"
                            : item.zone === "emptyGrid"
                              ? "📆 ఖాళీ గడి"
                              : item.zone === "dayCell"
                                ? "📅 రోజు గడి"
                                : item.zone === "weekdayHeader"
                                  ? "🏷️ శీర్షిక"
                                  : "📦 Palette"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MAIN CANVAS AREA (LEFT / CENTER) */}
            <div className="printed-sheet-column" style={{ flex: 1, minWidth: 0, width: "100%", maxWidth: "100%" }}>

              {/* Toolbar for Multi-Page Navigator (STICKY ON SCROLL) */}
              {periodPages.length > 1 && (
                <div
                  className="no-print"
                  style={{
                    position: "sticky",
                    top: "3.75rem",
                    zIndex: 40,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "0.75rem",
                    background: "var(--pg-surface-2, #ffffff)",
                    padding: "0.6rem 1rem",
                    borderRadius: "8px",
                    marginBottom: "1rem",
                    border: "1px solid var(--pg-border, #d8cfbe)",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                    <button
                      disabled={selectedPageIndex === 0}
                      onClick={() => setSelectedPageIndex((prev) => Math.max(0, prev - 1))}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "1px solid var(--pg-border)",
                        background: "var(--pg-surface)",
                        cursor: selectedPageIndex === 0 ? "not-allowed" : "pointer",
                        opacity: selectedPageIndex === 0 ? 0.4 : 1,
                        fontWeight: 600,
                        fontSize: "0.85rem",
                      }}
                    >
                      ← {isTe ? "మునుపటి (Prev)" : "Previous"}
                    </button>

                    <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--pg-accent)" }}>
                      {isTe ? `పేజీ ${selectedPageIndex + 1} / ${periodPages.length}` : `Page ${selectedPageIndex + 1} of ${periodPages.length}`}
                      <span style={{ color: "var(--pg-ink)", opacity: 0.8, marginLeft: "0.5rem", fontWeight: 600 }}>
                        ({currentPage.label})
                      </span>
                    </span>

                    <button
                      disabled={selectedPageIndex === periodPages.length - 1}
                      onClick={() => setSelectedPageIndex((prev) => Math.min(periodPages.length - 1, prev + 1))}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "1px solid var(--pg-border)",
                        background: "var(--pg-surface)",
                        cursor: selectedPageIndex === periodPages.length - 1 ? "not-allowed" : "pointer",
                        opacity: selectedPageIndex === periodPages.length - 1 ? 0.4 : 1,
                        fontWeight: 600,
                        fontSize: "0.85rem",
                      }}
                    >
                      {isTe ? "తరువాతి (Next)" : "Next"} →
                    </button>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                    <button
                      onClick={() => exportAllPagesWord()}
                      title={`Export all ${periodPages.length} months to a single Word document`}
                      style={{
                        padding: "0.4rem 0.85rem",
                        background: "var(--pg-accent, #a6321c)",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "6px",
                        fontWeight: 800,
                        fontSize: "0.82rem",
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(166,50,28,0.25)",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      📑 {isTe ? `అన్ని ${periodPages.length} పేజీలు Word (.docx)` : `All ${periodPages.length} Pages Word`}
                    </button>

                    <button
                      onClick={() => exportAllPagesExcel()}
                      title={`Export all ${periodPages.length} months to a single Excel spreadsheet`}
                      style={{
                        padding: "0.4rem 0.85rem",
                        background: "#15803d",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "6px",
                        fontWeight: 800,
                        fontSize: "0.82rem",
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(21,128,61,0.25)",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      📊 {isTe ? `అన్ని ${periodPages.length} పేజీలు Excel (.xlsx)` : `All ${periodPages.length} Pages Excel`}
                    </button>

                    <button
                      onClick={() => handlePrintAll()}
                      title={`Print / save all ${periodPages.length} months to PDF`}
                      style={{
                        padding: "0.4rem 0.85rem",
                        background: "var(--pg-accent, #a6321c)",
                        color: "#fff",
                        border: "none",
                        borderRadius: "6px",
                        fontWeight: 700,
                        fontSize: "0.82rem",
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      🖨️ {isTe ? `అన్ని ${periodPages.length} పేజీలు PDF (ప్రింట్)` : `All ${periodPages.length} Pages PDF`}
                    </button>

                    <button
                      onClick={() => exportToWord(undefined, undefined, true)}
                      title="Export only current active page to Word"
                      style={{
                        padding: "0.4rem 0.65rem",
                        background: "var(--pg-surface)",
                        color: "var(--pg-ink)",
                        border: "1px solid var(--pg-border)",
                        borderRadius: "6px",
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        cursor: "pointer",
                      }}
                    >
                      📝 {isTe ? "ఈ ఒక్క పేజీ Word" : "This Page Word"}
                    </button>

                    <button
                      onClick={() => exportToExcel(undefined, undefined, true)}
                      title="Export only current active page to Excel"
                      style={{
                        padding: "0.4rem 0.65rem",
                        background: "var(--pg-surface)",
                        color: "var(--pg-ink)",
                        border: "1px solid var(--pg-border)",
                        borderRadius: "6px",
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        cursor: "pointer",
                      }}
                    >
                      📊 {isTe ? "ఈ ఒక్క పేజీ Excel" : "This Page Excel"}
                    </button>

                    <button
                      onClick={() => handlePrintSingle()}
                      title="Print only current active page to PDF"
                      style={{
                        padding: "0.4rem 0.65rem",
                        background: "var(--pg-surface)",
                        color: "var(--pg-ink)",
                        border: "1px solid var(--pg-border)",
                        borderRadius: "6px",
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        cursor: "pointer",
                      }}
                    >
                      📄 {isTe ? "ఈ ఒక్క పేజీ PDF" : "This Page PDF"}
                    </button>
                  </div>
                </div>
              )}

              {/* Display Currently Selected Page Sheet on Screen */}
              <div className="screen-active-sheet" style={{ position: "relative", width: "100%", maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>

                {/* PAGEMAKER FLOATING CANVAS EDITOR TOOLBAR */}
                <div
                  className="no-print pagemaker-floating-toolbar"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "0.5rem",
                    background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                    color: "#f8fafc",
                    padding: "0.65rem 1.1rem",
                    borderRadius: "8px",
                    marginBottom: "0.85rem",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
                    border: "1px solid rgba(255,255,255,0.15)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: 800, fontSize: "0.92rem", color: "#38bdf8" }}>
                      <span>📑</span>
                      <span>PageMaker Inline Editor</span>
                    </div>

                    {/* Inline Edit Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setInlineEditMode(!inlineEditMode)}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "none",
                        background: inlineEditMode ? "#0288d1" : "rgba(255,255,255,0.15)",
                        color: "#fff",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      ✏️ {isTe ? "ఇన్‌లైన్ టెక్స్ట్ ఎడిటర్" : "Inline Text Editing"} {inlineEditMode ? "✓ (ON)" : "(OFF)"}
                    </button>

                    {/* PageMaker Rulers & Alignment Guides Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setShowPageMakerRulers(!showPageMakerRulers)}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "none",
                        background: showPageMakerRulers ? "#7b1fa2" : "rgba(255,255,255,0.15)",
                        color: "#fff",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      📏 {isTe ? "రూలర్లు & గైడ్‌లు" : "Rulers & Grid Guides"} {showPageMakerRulers ? "✓ (ON)" : "(OFF)"}
                    </button>

                    {/* Left Drag Dock Expand/Collapse Button */}
                    <button
                      type="button"
                      onClick={() => setShowPageEditSidebar(!showPageEditSidebar)}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "none",
                        background: showPageEditSidebar ? "#e65100" : "rgba(255,255,255,0.15)",
                        color: "#fff",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      🎨 {isTe ? "లేఅవుట్ & డ్రాగ్ ప్యానెల్" : "Layout & Drag Panel"} {showPageEditSidebar ? "◀ (Collapse)" : "▶ (Expand)"}
                    </button>

                    {/* 5-Zones Board Quick Modal Trigger */}
                    <button
                      type="button"
                      onClick={() => setShowFieldModal(true)}
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "5px",
                        border: "none",
                        background: "rgba(255,255,255,0.15)",
                        color: "#fff",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      ⚙️ {isTe ? "5-విభాగాలు బోర్డు" : "5-Zones Board"}
                    </button>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "0.74rem", opacity: 0.85, fontWeight: 600, color: "#cbd5e1" }}>
                      💡 {isTe ? "పాఠ్యాన్ని మార్చడానికి పేజీ పై ఉన్న టెక్స్ట్‌పై నేరుగా టైప్ చేయండి!" : "Click and type directly on any text on the sheet canvas!"}
                    </span>
                  </div>
                </div>

                {viewStyle === "traditional_wall" ? (
                  viewAllStacked && periodPages.length > 1 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
                      {periodPages.map((pg, pIdx) => (
                        <div key={pg.startIso || pIdx} style={{ pageBreakAfter: "always", breakAfter: "page" }}>
                          <TraditionalWallCalendar
                            days={pg.snapshots.map((s) => ({
                              queryDate: s.queryDate,
                              data: s.data,
                              dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
                              dow: new Date(s.queryDate + "T12:00:00").getDay(),
                            }))}
                            periodLabel={pg.label}
                            samvatsaraName={`శ్రీ ${getTeluguSamvatsara(pg.snapshots[0]?.data?.samvatsara)} నామ సంవత్సరే`}
                            ayanaName={getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana)}
                            rituName={getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu)}
                            gregorianMonthYear1={formatGregMonthYear(pg.startIso)}
                            gregorianMonthYear2={formatGregMonthYear(pg.endIso)}
                            festivalList={pg.festivalList}
                            numeralMode={wallNumeralMode}
                            onNumeralModeChange={handleWallNumeralModeChange}
                            colorMode={wallColorMode}
                            onColorModeChange={handleWallColorModeChange}
                            festivalsInDayCells={wallFestivalsInDayCells}
                            onFestivalsInDayCellsChange={handleWallFestivalsInDayCellsChange}
                            headerTitleMode={wallHeaderTitleMode}
                            onHeaderTitleModeChange={handleWallHeaderTitleModeChange}
                            onExportWord={(num, col) => periodPages.length > 1 ? exportAllPagesWord(num, col) : exportToWord(num, col)}
                            onExportExcel={(num, col) => periodPages.length > 1 ? exportAllPagesExcel(num, col) : exportToExcel(num, col)}
                            onExportFullYearWord={exportFullYearWord}
                            onExportFullYearExcel={exportFullYearExcel}
                            isFullYear={monthBasis === "year" || monthBasis === "month_range" || periodPages.length > 1}
                            fullYearPages={periodPages.map((p, idx) => ({ label: p.label, pageIndex: idx }))}
                            currentFullYearPageIndex={pIdx}
                            onSelectFullYearPage={(idx) => {
                              setSelectedPageIndex(idx);
                              if (periodPages[idx]) setAnchorDate(periodPages[idx].startIso);
                            }}
                            monthBasis={monthBasis}
                            onMonthBasisChange={(b) => setMonthBasis(b as any)}
                            rangeFromMonthIdx={rangeFromMonthIdx}
                            onRangeFromMonthIdxChange={(idx) => setRangeFromMonthIdx(idx)}
                            rangeToMonthIdx={rangeToMonthIdx}
                            onRangeToMonthIdxChange={(idx) => setRangeToMonthIdx(idx)}
                            allLunarMonths={ALL_COVERED_LUNAR_MONTHS}
                            selectedMonthAnchor={currentLunarMonth.anchor}
                            onSelectMonthAnchor={(anchor) => setAnchorDate(anchor)}
                            viewAllStacked={viewAllStacked}
                            onViewAllStackedChange={(v) => setViewAllStacked(v)}
                            multiMonthPages={periodPages}
                            onExportRangeWord={exportRangeWord}
                            onExportRangeExcel={exportRangeExcel}
                            hideToolbar={pIdx > 0}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <TraditionalWallCalendar
                      days={(currentPage || periodPages[0])?.snapshots.map((s) => ({
                        queryDate: s.queryDate,
                        data: s.data,
                        dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
                        dow: new Date(s.queryDate + "T12:00:00").getDay(),
                      })) || []}
                      periodLabel={customHeaderTitle || (currentPage || periodPages[0])?.label}
                      samvatsaraName={`శ్రీ ${getTeluguSamvatsara((currentPage || periodPages[0])?.snapshots[0]?.data?.samvatsara)} నామ సంవత్సరే`}
                      ayanaName={getTeluguAyanaName(((currentPage || periodPages[0])?.snapshots[0]?.data as any)?.ayanam || ((currentPage || periodPages[0])?.snapshots[0]?.data as any)?.ayana)}
                      rituName={getTeluguRituName(((currentPage || periodPages[0])?.snapshots[0]?.data as any)?.rutu || ((currentPage || periodPages[0])?.snapshots[0]?.data as any)?.ritu)}
                      gregorianMonthYear1={formatGregMonthYear((currentPage || periodPages[0])?.startIso)}
                      gregorianMonthYear2={formatGregMonthYear((currentPage || periodPages[0])?.endIso)}
                      festivalList={(currentPage || periodPages[0])?.festivalList}
                      onPrevMonth={() => shiftMonth(-1)}
                      onNextMonth={() => shiftMonth(1)}
                      canPrevMonth={true}
                      canNextMonth={true}
                      numeralMode={wallNumeralMode}
                      onNumeralModeChange={handleWallNumeralModeChange}
                      colorMode={wallColorMode}
                      onColorModeChange={handleWallColorModeChange}
                      festivalsInDayCells={wallFestivalsInDayCells}
                      onFestivalsInDayCellsChange={handleWallFestivalsInDayCellsChange}
                      headerTitleMode={wallHeaderTitleMode}
                      onHeaderTitleModeChange={handleWallHeaderTitleModeChange}
                      onExportWord={(num, col) => periodPages.length > 1 ? exportAllPagesWord(num, col) : exportToWord(num, col)}
                      onExportExcel={(num, col) => periodPages.length > 1 ? exportAllPagesExcel(num, col) : exportToExcel(num, col)}
                      onExportFullYearWord={exportAllPagesWord}
                      onExportFullYearExcel={exportAllPagesExcel}
                      isFullYear={monthBasis === "year" || monthBasis === "month_range" || periodPages.length > 1}
                      fullYearPages={periodPages.map((p, idx) => ({ label: p.label, pageIndex: idx }))}
                      currentFullYearPageIndex={selectedPageIndex}
                      onSelectFullYearPage={(idx) => {
                        setSelectedPageIndex(idx);
                        if (periodPages[idx]) setAnchorDate(periodPages[idx].startIso);
                      }}
                      monthBasis={monthBasis}
                      onMonthBasisChange={(b) => setMonthBasis(b as any)}
                      rangeFromMonthIdx={rangeFromMonthIdx}
                      onRangeFromMonthIdxChange={(idx) => setRangeFromMonthIdx(idx)}
                      rangeToMonthIdx={rangeToMonthIdx}
                      onRangeToMonthIdxChange={(idx) => setRangeToMonthIdx(idx)}
                      allLunarMonths={ALL_COVERED_LUNAR_MONTHS}
                      selectedMonthAnchor={currentLunarMonth.anchor}
                      onSelectMonthAnchor={(anchor) => setAnchorDate(anchor)}
                      viewAllStacked={viewAllStacked}
                      onViewAllStackedChange={(v) => setViewAllStacked(v)}
                      multiMonthPages={periodPages}
                      onExportRangeWord={exportRangeWord}
                      onExportRangeExcel={exportRangeExcel}
                    />
                  )
                ) : (
                  <WallCalendarSheet
                    monthBasis={monthBasis}
                    theme={theme}
                    weekdayPos={weekdayPos}
                    timingMode={timingMode}
                    fieldConfig={fieldConfig}
                    periodInfo={{ basis: monthBasis, label: currentPage.label, startIso: currentPage.startIso, endIso: currentPage.endIso }}
                    snapshots={currentPage.snapshots}
                    sunTableRows={currentPage.sunTableRows}
                    festivalList={currentPage.festivalList}
                    activeLoc={activeLoc}
                    firstDayWeekdayIndex={currentPage.firstDayWeekdayIndex}
                    isTe={isTe}
                    getWeekdayName={getWeekdayName}
                    customHeaderYear={customHeaderYear}
                    customHeaderTitle={customHeaderTitle}
                    customHeaderSubtitle={customHeaderSubtitle}
                    customHeaderLocation={customHeaderLocation}
                    showLocationLine={showLocationLine}
                    customCalendarName={customCalendarName}
                    customAuthorName={customAuthorName}
                    customLogoUrl={customLogoUrl}
                    customLogoSymbol={customLogoSymbol}
                    customContactLine={customContactLine}
                    pageSize={pageSize}
                    showFooter={showFooter}
                    customFooterText={customFooterText}
                    customNotesText={customNotesText}
                    gridCellHeightMode={gridCellHeightMode}
                    headerHeightMode={headerHeightMode}
                    festivalsWidthMode={festivalsWidthMode}
                    bottomAppendixLayout={bottomAppendixLayout}
                    sunrisePlacement={sunrisePlacement}
                    festivalsPlacement={festivalsPlacement}
                    inlineEditMode={inlineEditMode}
                    showPageMakerRulers={showPageMakerRulers}
                    onUpdateHeaderYear={setCustomHeaderYear}
                    onUpdateHeaderTitle={setCustomHeaderTitle}
                    onUpdateHeaderSubtitle={setCustomHeaderSubtitle}
                    onUpdateHeaderLocation={setCustomHeaderLocation}
                    onUpdateCalendarName={setCustomCalendarName}
                    onUpdateAuthorName={setCustomAuthorName}
                    onUpdateContactLine={setCustomContactLine}
                    onUpdateFooterText={setCustomFooterText}
                    onUpdateNotesText={setCustomNotesText}
                  />
                )}
              </div>

            </div>

            {/* RIGHT SIDEBAR: GOOGLE DOCS / PDF STYLE THUMBNAIL NAVIGATOR (COLLAPSIBLE & STICKY) */}
            {periodPages.length > 1 && (
              isSidebarCollapsed ? (
                /* COLLAPSED VERTICAL TAB MODE */
                <div
                  className="no-print pages-sidebar-panel"
                  style={{
                    width: 42,
                    flexShrink: 0,
                    position: "sticky",
                    top: "3.75rem",
                    zIndex: 40,
                    background: "var(--pg-surface-2, #ffffff)",
                    border: "1px solid var(--pg-border, #d8cfbe)",
                    borderRadius: "10px",
                    padding: "0.75rem 0.35rem",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "0.85rem",
                    cursor: "pointer",
                  }}
                  onClick={() => setIsSidebarCollapsed(false)}
                  title="Expand page thumbnails sidebar (విస్తరించండి)"
                >
                  <button
                    type="button"
                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.95rem", color: "var(--pg-accent)" }}
                  >
                    ◀
                  </button>
                  <div
                    style={{
                      writingMode: "vertical-rl",
                      transform: "rotate(180deg)",
                      fontWeight: 800,
                      fontSize: "0.8rem",
                      color: "var(--pg-accent)",
                      letterSpacing: "0.05em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    📄 Pages ({periodPages.length})
                  </div>
                </div>
              ) : (
                /* EXPANDED FULL SIDEBAR MODE */
                <div
                  className="no-print pages-sidebar-panel"
                  style={{
                    width: 250,
                    flexShrink: 0,
                    position: "sticky",
                    top: "3.75rem",
                    zIndex: 40,
                    maxHeight: "calc(100vh - 4.5rem)",
                    overflowY: "auto",
                    background: "var(--pg-surface-2, #ffffff)",
                    border: "1px solid var(--pg-border, #d8cfbe)",
                    borderRadius: "10px",
                    padding: "0.75rem",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.65rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--pg-border-soft)", paddingBottom: "0.45rem" }}>
                    <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "var(--pg-accent)" }}>
                      📄 {isTe ? `పేజీలు (${periodPages.length})` : `Pages (${periodPages.length})`}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSidebarCollapsed(true)}
                      title="Collapse sidebar"
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--pg-muted, #5e5346)",
                        cursor: "pointer",
                        fontSize: "0.85rem",
                        fontWeight: 700,
                        padding: "2px 6px",
                        borderRadius: "4px",
                      }}
                    >
                      ▶
                    </button>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                    {periodPages.map((pg, idx) => {
                      const isSelected = selectedPageIndex === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            setSelectedPageIndex(idx);
                            if (periodPages[idx]) setAnchorDate(periodPages[idx].startIso);
                          }}
                          style={{
                            cursor: "pointer",
                            borderRadius: "8px",
                            border: isSelected ? "2px solid var(--pg-accent, #a6321c)" : "1px solid var(--pg-border, #d8cfbe)",
                            background: isSelected ? "var(--pg-method-bg, rgba(166,50,28,0.08))" : "var(--pg-surface, #ffffff)",
                            padding: "0.45rem",
                            boxShadow: isSelected ? "0 4px 12px rgba(166,50,28,0.18)" : "0 2px 4px rgba(0,0,0,0.03)",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem", fontSize: "0.72rem", fontWeight: 700 }}>
                            <span>{isTe ? `పేజీ ${idx + 1}` : `Page ${idx + 1}`}</span>
                            {isSelected && <span style={{ color: "var(--pg-accent)", fontSize: "0.68rem" }}>● Selected</span>}
                          </div>

                          {/* Miniature Calendar Sheet Preview Thumbnail */}
                          <div
                            style={{
                              background: "var(--pg-surface, #fff)",
                              border: "1px solid var(--pg-border-soft, #ddd)",
                              borderRadius: "4px",
                              padding: "0.35rem",
                              fontSize: "0.6rem",
                              height: 95,
                              overflow: "hidden",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              boxShadow: "inset 0 0 4px rgba(0,0,0,0.04)",
                            }}
                          >
                            <div style={{ borderBottom: "1px dashed var(--pg-border-soft)", paddingBottom: "2px", fontWeight: 700, color: "var(--pg-accent)", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                              {pg.label}
                            </div>

                            {/* Mini Grid visual simulation */}
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "1.5px", margin: "3px 0", flex: 1 }}>
                              {Array.from({ length: 28 }).map((_, cellIdx) => (
                                <div
                                  key={cellIdx}
                                  style={{
                                    background: cellIdx % 7 === 0 ? "rgba(166,50,28,0.12)" : "rgba(0,0,0,0.05)",
                                    borderRadius: "1px",
                                    height: "100%",
                                  }}
                                />
                              ))}
                            </div>

                            <div style={{ fontSize: "0.58rem", opacity: 0.65, display: "flex", justifyContent: "space-between" }}>
                              <span>{pg.snapshots.length} days</span>
                              <span>{pg.festivalList.length} fests</span>
                            </div>
                          </div>

                          <div style={{ marginTop: "0.35rem", fontSize: "0.73rem", fontWeight: 600, color: "var(--pg-ink)", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                            {pg.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            )}

          </div>
        )}
      </div>

      {/* PRINT STACK (RENDERS ALL PAGES IN YEAR/MULTI-PAGE MODE, OR SINGLE PAGE) */}
      <div className="only-print">
        {(printSingleOnly ? (currentPage ? [currentPage] : []) : ((monthBasis === "year" || monthBasis === "month_range" || periodPages.length > 1) && periodPages.length > 0 ? periodPages : (currentPage ? [currentPage] : []))).map((pg, idx) => (
          <div key={idx} className="print-page-wrapper" style={{ pageBreakAfter: "always", breakAfter: "page" }}>
            {viewStyle === "traditional_wall" ? (
              <TraditionalWallCalendar
                days={pg.snapshots.map((s) => ({
                  queryDate: s.queryDate,
                  data: s.data,
                  dateNum: new Date(s.queryDate + "T12:00:00").getDate(),
                  dow: new Date(s.queryDate + "T12:00:00").getDay(),
                }))}
                periodLabel={customHeaderTitle || pg.label}
                samvatsaraName={`శ్రీ ${getTeluguSamvatsara(pg.snapshots[0]?.data?.samvatsara)} నామ సంవత్సరే`}
                ayanaName={getTeluguAyanaName((pg.snapshots[0]?.data as any)?.ayanam || (pg.snapshots[0]?.data as any)?.ayana)}
                rituName={getTeluguRituName((pg.snapshots[0]?.data as any)?.rutu || (pg.snapshots[0]?.data as any)?.ritu)}
                gregorianMonthYear1={formatGregMonthYear(pg.startIso)}
                gregorianMonthYear2={formatGregMonthYear(pg.endIso)}
                festivalList={pg.festivalList}
                numeralMode={wallNumeralMode}
                colorMode={wallColorMode}
                festivalsInDayCells={wallFestivalsInDayCells}
                hideToolbar={true}
              />
            ) : (
              <WallCalendarSheet
                monthBasis={monthBasis}
                theme={theme}
                weekdayPos={weekdayPos}
                timingMode={timingMode}
                fieldConfig={fieldConfig}
                periodInfo={{ basis: monthBasis, label: pg.label, startIso: pg.startIso, endIso: pg.endIso }}
                snapshots={pg.snapshots}
                sunTableRows={pg.sunTableRows}
                festivalList={pg.festivalList}
                activeLoc={activeLoc}
                firstDayWeekdayIndex={pg.firstDayWeekdayIndex}
                isTe={isTe}
                getWeekdayName={getWeekdayName}
                customHeaderYear={customHeaderYear}
                customHeaderTitle={customHeaderTitle}
                customHeaderSubtitle={customHeaderSubtitle}
                customHeaderLocation={customHeaderLocation}
                showLocationLine={showLocationLine}
                customCalendarName={customCalendarName}
                customAuthorName={customAuthorName}
                customLogoUrl={customLogoUrl}
                customLogoSymbol={customLogoSymbol}
                customContactLine={customContactLine}
                pageSize={pageSize}
                showFooter={showFooter}
                customFooterText={customFooterText}
                customNotesText={customNotesText}
                gridCellHeightMode={gridCellHeightMode}
                headerHeightMode={headerHeightMode}
                festivalsWidthMode={festivalsWidthMode}
                bottomAppendixLayout={bottomAppendixLayout}
                sunrisePlacement={sunrisePlacement}
                festivalsPlacement={festivalsPlacement}
              />
            )}
          </div>
        ))}
      </div>

      <style jsx global>{`
        .only-print {
          display: none;
        }
        @media print {
          @page {
            size: ${pageSize === "a3" ? "A3 portrait" : "A4 portrait"};
            margin: ${pageSize === "a3" ? "5mm" : "3mm"};
          }
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            visibility: visible !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print, nav, header, footer, .pg-bar, .pages-sidebar-panel, .screen-active-sheet {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            overflow: hidden !important;
          }
          .only-print {
            display: block !important;
            visibility: visible !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
          }
          .only-print * {
            visibility: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .printed-view-container {
            min-height: auto !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            background: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          .wall-calendar-sheet-container {
            overflow: visible !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .wall-calendar-sheet-inner {
            min-width: 100% !important;
          }
          .print-page-wrapper {
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: always !important;
            break-after: page !important;
          }
          .print-page-wrapper:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .wall-calendar-sheet {
            box-shadow: none !important;
            border: 1.5px solid #000000 !important;
            margin: 0 auto !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Floating Download Progress Toast */}
      {downloadProgress && downloadProgress.active && (
        <div
          className="no-print"
          style={{
            position: "fixed",
            bottom: "2rem",
            right: "2rem",
            zIndex: 9999,
            background: "#0f172a",
            color: "#ffffff",
            padding: "1rem 1.25rem",
            borderRadius: "10px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
            display: "flex",
            flexDirection: "column",
            gap: "0.6rem",
            minWidth: 320,
            border: "1px solid rgba(255,255,255,0.2)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontWeight: 700, fontSize: "0.95rem" }}>
            <span style={{ fontSize: "1.2rem" }}>⏳</span>
            <span>{downloadProgress.label}</span>
          </div>
          <div style={{ background: "rgba(255,255,255,0.2)", borderRadius: "4px", height: "8px", overflow: "hidden" }}>
            <div
              style={{
                background: "#22c55e",
                height: "100%",
                width: `${downloadProgress.total > 0 ? Math.round((downloadProgress.current / downloadProgress.total) * 100) : 0}%`,
                transition: "width 0.2s ease",
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", opacity: 0.9 }}>
            <span>{downloadProgress.current} / {downloadProgress.total} దినములు</span>
            <span style={{ fontWeight: 700 }}>
              {downloadProgress.total > 0 ? Math.round((downloadProgress.current / downloadProgress.total) * 100) : 0}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function getFieldCategoryLabel(baseId: string): string {
  const allowed = FIELD_ALLOWED_ZONES[baseId] || ["available", "dayCell", "weekdayHeader", "appendix"];
  const hasDay = allowed.includes("dayCell");
  const hasWeek = allowed.includes("weekdayHeader");
  const hasApp = allowed.includes("appendix");

  if (hasDay && !hasWeek && !hasApp) return "గడిలో మాత్రమే";
  if (hasDay && hasWeek && !hasApp) return "గడి / వారం శీర్షిక";
  if (hasDay && hasApp && !hasWeek) return "గడి / అనుబంధం";
  if (hasApp && !hasDay && !hasWeek) return "అనుబంధం మాత్రమే";
  return "అన్ని విభాగాలు";
}

function ZoneColumnCard({
  zone,
  titleTe,
  titleEn,
  icon,
  draggedId,
  fieldConfig,
  dragOverZone,
  handleDragOver,
  handleDrop,
  handleDragStart,
  reorderFieldWithinZone,
  moveFieldToZone,
  duplicateField,
  removeDuplicateField,
}: {
  zone: FieldZone;
  titleTe: string;
  titleEn: string;
  icon: string;
  draggedId: string | null;
  fieldConfig: FieldConfigItem[];
  dragOverZone: FieldZone | null;
  handleDragOver: (e: React.DragEvent, zone: FieldZone) => void;
  handleDrop: (e: React.DragEvent, zone: FieldZone) => void;
  handleDragStart: (e: React.DragEvent, id: string) => void;
  reorderFieldWithinZone: (id: string, direction: -1 | 1) => void;
  moveFieldToZone: (id: string, targetZone: FieldZone) => void;
  duplicateField: (id: string) => void;
  removeDuplicateField: (id: string) => void;
}) {
  const items = fieldConfig.filter((f) => f.zone === zone);
  const isOver = dragOverZone === zone;
  const isDraggedAllowed = draggedId ? isZoneAllowedForField(draggedId, zone, fieldConfig) : true;
  const showRejectStyle = isOver && !isDraggedAllowed;
  const showAcceptStyle = isOver && isDraggedAllowed;

  const getZoneCategoryDescription = (z: FieldZone) => {
    switch (z) {
      case "available":
        return "ఉపయోగించని రంగాలు (Unassigned)";
      case "emptyGrid":
        return "గడుల ఖాళీ బాక్స్‌లు (Empty Grid Cells)";
      case "dayCell":
        return "రోజువారీ తిథి, నక్షత్రం, వర్జ్యాదులు (Daily Angas)";
      case "weekdayHeader":
        return "రాహు, యమ, దుర్ము స్థిర సమయాలు (Weekday Timings)";
      case "appendix":
        return "పండుగలు, సంక్రమణాలు & శీర్షిక (Appendix Panels)";
    }
  };

  const allowedTargetZones: { key: FieldZone; labelTe: string }[] = [
    { key: "available", labelTe: "📦 1. దాచు / రంగాలు" },
    { key: "dayCell", labelTe: "📅 2. ప్రతి రోజు గడిలో" },
    { key: "weekdayHeader", labelTe: "🏷️ 3. వారం శీర్షికలో" },
    { key: "appendix", labelTe: "📜 4. అడుగు భాగంలో" },
    { key: "emptyGrid", labelTe: "📆 5. ఖాళీ గడులలో" },
  ];

  return (
    <div
      onDragOver={(e) => handleDragOver(e, zone)}
      onDrop={(e) => handleDrop(e, zone)}
      style={{
        flex: 1,
        minWidth: 200,
        background: showRejectStyle ? "rgba(211, 47, 47, 0.08)" : showAcceptStyle ? "rgba(2, 136, 209, 0.08)" : "var(--pg-surface-2)",
        border: showRejectStyle ? "2px dashed #d32f2f" : showAcceptStyle ? "2px dashed var(--pg-accent)" : "1px solid var(--pg-border)",
        borderRadius: "8px",
        padding: "0.75rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.5rem",
        transition: "all 0.15s ease",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--pg-border)", paddingBottom: "0.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
          <span style={{ fontSize: "1.1rem" }}>{icon}</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: "0.85rem" }}>{titleTe}</div>
            <div style={{ fontSize: "0.68rem", opacity: 0.7, color: "var(--pg-accent)", fontWeight: 600 }}>{getZoneCategoryDescription(zone)}</div>
          </div>
        </div>
        <span style={{ fontSize: "0.72rem", background: "var(--pg-surface)", padding: "0.15rem 0.45rem", borderRadius: "10px", border: "1px solid var(--pg-border)", fontWeight: 700 }}>
          {items.length}
        </span>
      </div>

      {showRejectStyle && (
        <div style={{ fontSize: "0.7rem", color: "#d32f2f", fontWeight: 700, textAlign: "center", padding: "0.2rem", background: "rgba(211,47,47,0.1)", borderRadius: "4px" }}>
          ⚠️ ఈ రంగం ఈ విభాగానికి చెందదు (Cannot drop here)
        </div>
      )}

      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.45rem", minHeight: 220, maxHeight: 380, padding: "0.25rem 0" }}>
        {items.length === 0 ? (
          <div style={{ fontSize: "0.78rem", opacity: 0.5, fontStyle: "italic", textAlign: "center", padding: "2rem 0.5rem" }}>
            ఈ విభాగానికి రంగాలు జతచేయలేదు. (Drag fields here)
          </div>
        ) : (
          items.map((item) => {
            const baseId = item.baseId || item.id;
            const categoryTag = getFieldCategoryLabel(baseId);
            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => handleDragStart(e, item.id)}
                style={{
                  padding: "0.5rem 0.6rem",
                  borderRadius: "6px",
                  background: "var(--pg-surface)",
                  border: "1px solid var(--pg-border)",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.35rem",
                  cursor: "grab",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.35rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", overflow: "hidden" }}>
                    <span style={{ cursor: "grab", opacity: 0.5, userSelect: "none", fontSize: "0.85rem" }}>⋮⋮</span>
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: "0.8rem", fontWeight: 700 }}>{item.labelTe}</div>
                      <div style={{ fontSize: "0.62rem", opacity: 0.7, display: "flex", alignItems: "center", gap: "0.25rem" }}>
                        <span>{item.labelEn}</span>
                        <span style={{ background: "rgba(0,0,0,0.06)", padding: "1px 4px", borderRadius: "3px", fontWeight: 600 }}>
                          {categoryTag}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.15rem", flexShrink: 0 }}>
                    <button
                      onClick={() => duplicateField(item.id)}
                      title="Duplicate field (కాపీ చేయండి)"
                      style={{ border: "none", background: "none", cursor: "pointer", fontSize: "0.75rem", padding: "0.1rem 0.25rem", opacity: 0.8 }}
                    >
                      📋
                    </button>

                    {item.isDuplicate && (
                      <button
                        onClick={() => removeDuplicateField(item.id)}
                        title="Remove copy (తొలగించండి)"
                        style={{ border: "none", background: "none", cursor: "pointer", fontSize: "0.75rem", padding: "0.1rem 0.25rem", color: "#d32f2f" }}
                      >
                        🗑️
                      </button>
                    )}

                    <button
                      onClick={() => reorderFieldWithinZone(item.id, -1)}
                      title="Move Up"
                      style={{ border: "none", background: "none", cursor: "pointer", fontSize: "0.75rem", padding: "0.1rem 0.2rem", opacity: 0.7 }}
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => reorderFieldWithinZone(item.id, 1)}
                      title="Move Down"
                      style={{ border: "none", background: "none", cursor: "pointer", fontSize: "0.75rem", padding: "0.1rem 0.2rem", opacity: 0.7 }}
                    >
                      ▼
                    </button>
                  </div>
                </div>

              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function splitPakshams(snapshots: DaySnapshot[]): { suklaSnapshots: DaySnapshot[]; krishnaSnapshots: DaySnapshot[] } {
  const suklaSnapshots: DaySnapshot[] = [];
  const krishnaSnapshots: DaySnapshot[] = [];

  snapshots.forEach((snap) => {
    const p = (snap.data?.paksha || "").toLowerCase();
    const tName = (snap.data?.tithis?.[0]?.tithi_name || "").toLowerCase();
    const tNo = snap.data?.tithis?.[0]?.no ?? 1;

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
      krishnaSnapshots.push(snap);
    } else {
      suklaSnapshots.push(snap);
    }
  });

  return { suklaSnapshots, krishnaSnapshots };
}

function WallCalendarSheet({
  monthBasis,
  theme,
  weekdayPos,
  timingMode,
  fieldConfig,
  periodInfo,
  snapshots,
  sunTableRows,
  festivalList,
  activeLoc,
  firstDayWeekdayIndex,
  isTe,
  getWeekdayName,
  customHeaderYear,
  customHeaderTitle,
  customHeaderSubtitle,
  customHeaderLocation,
  showLocationLine = true,
  customCalendarName,
  customAuthorName,
  customLogoUrl,
  customLogoSymbol = "🕉️",
  customContactLine,
  pageSize = "a4",
  showFooter = true,
  customFooterText,
  customNotesText,
  gridCellHeightMode = "optimal",
  headerHeightMode = "normal",
  festivalsWidthMode = "optimal",
  bottomAppendixLayout = "side-by-side",
  sunrisePlacement = "appendix",
  festivalsPlacement = "appendix",
  inlineEditMode = false,
  showPageMakerRulers = false,
  onUpdateHeaderYear,
  onUpdateHeaderTitle,
  onUpdateHeaderSubtitle,
  onUpdateHeaderLocation,
  onUpdateCalendarName,
  onUpdateAuthorName,
  onUpdateContactLine,
  onUpdateFooterText,
  onUpdateNotesText,
}: {
  monthBasis: MonthBasis;
  theme: LayoutTheme;
  weekdayPos: WeekdayPosition;
  timingMode: TimingMode;
  fieldConfig: FieldConfigItem[];
  periodInfo: PeriodInfo | null;
  snapshots: DaySnapshot[];
  sunTableRows: any[];
  festivalList: any[];
  activeLoc: ResolvedPanchangLocation | null;
  firstDayWeekdayIndex: number;
  isTe: boolean;
  getWeekdayName: (idx: number) => string;
  customHeaderYear?: string;
  customHeaderTitle?: string;
  customHeaderSubtitle?: string;
  customHeaderLocation?: string;
  showLocationLine?: boolean;
  customCalendarName?: string;
  customAuthorName?: string;
  customLogoUrl?: string;
  customLogoSymbol?: string;
  customContactLine?: string;
  pageSize?: "a4" | "a3";
  showFooter?: boolean;
  customFooterText?: string;
  customNotesText?: string;
  gridCellHeightMode?: "compact" | "optimal" | "spacious";
  headerHeightMode?: "compact" | "normal" | "spacious";
  festivalsWidthMode?: "compact" | "optimal" | "wide";
  bottomAppendixLayout?: BottomAppendixLayoutMode;
  sunrisePlacement?: "appendix" | "empty-grid" | "hidden";
  festivalsPlacement?: "appendix" | "empty-grid" | "hidden";
  inlineEditMode?: boolean;
  showPageMakerRulers?: boolean;
  onUpdateHeaderYear?: (val: string) => void;
  onUpdateHeaderTitle?: (val: string) => void;
  onUpdateHeaderSubtitle?: (val: string) => void;
  onUpdateHeaderLocation?: (val: string) => void;
  onUpdateCalendarName?: (val: string) => void;
  onUpdateAuthorName?: (val: string) => void;
  onUpdateContactLine?: (val: string) => void;
  onUpdateFooterText?: (val: string) => void;
  onUpdateNotesText?: (val: string) => void;
}) {
  const isTraditional = theme === "traditional";
  const isVibrant = theme === "vibrant";
  const isClassic = theme === "classic";

  const sheetBg = isTraditional ? "#fdf8ed" : isVibrant ? "#ffffff" : "#fffde7";
  const headerBg = isTraditional ? "#795548" : isVibrant ? "#0288d1" : "#d32f2f";
  const headerTextColor = isTraditional ? "#fff" : isVibrant ? "#fff" : "#ffeb3b";
  const gridBorderColor = isTraditional ? "#8d6e63" : isVibrant ? "#0288d1" : "#d32f2f";

  const isA3 = pageSize === "a3";
  const sheetMaxWidth = isA3 ? 1360 : 1020;

  const cellMinHeight = useMemo(() => {
    if (gridCellHeightMode === "compact") return isA3 ? 140 : 105;
    if (gridCellHeightMode === "spacious") return isA3 ? 200 : 155;
    return isA3 ? 165 : 122; // optimal recommended row height
  }, [gridCellHeightMode, isA3]);

  const headerPadding = useMemo(() => {
    if (headerHeightMode === "compact") return isA3 ? "0.5rem 1rem" : "0.35rem 0.7rem";
    if (headerHeightMode === "spacious") return isA3 ? "1.4rem 2.2rem" : "1rem 1.5rem";
    return isA3 ? "0.85rem 1.4rem" : "0.55rem 1rem";
  }, [headerHeightMode, isA3]);

  const computedFestivalsWidth = useMemo(() => {
    if (festivalsWidthMode === "compact") return isA3 ? 280 : 220;
    if (festivalsWidthMode === "wide") return isA3 ? 380 : 310;
    return isA3 ? 320 : 260;
  }, [festivalsWidthMode, isA3]);

  const dayCellFields = useMemo(() => fieldConfig.filter((f) => f.zone === "dayCell"), [fieldConfig]);
  const weekdayHeaderFields = useMemo(() => fieldConfig.filter((f) => f.zone === "weekdayHeader"), [fieldConfig]);
  const appendixFields = useMemo(() => fieldConfig.filter((f) => f.zone === "appendix"), [fieldConfig]);

  const hasHeader = fieldConfig.find((f) => f.id === "header")?.zone !== "available";
  const hasFestivals = fieldConfig.find((f) => f.id === "festivals")?.zone !== "available";
  const hasTransits = fieldConfig.find((f) => f.id === "transits")?.zone !== "available";
  const hasSunTable = (dayCellFields.some((f) => f.id === "sunrise") || weekdayHeaderFields.some((f) => f.id === "sunrise") || appendixFields.some((f) => f.id === "sunrise")) && (timingMode === "weekday" || timingMode === "both") && sunTableRows.length > 0;

  const yearStr = useMemo(() => {
    if (!snapshots.length) return "2027";
    const sample = snapshots[0]?.data;
    return sample?.shaka_year ? String(sample.shaka_year + 78) : "2027";
  }, [snapshots]);

  const yearDisplay = isTe ? toTeluguDigits(yearStr) : yearStr;

  // Derive 7-row x numWeeks matrix aligned by calendar week columns
  const gridMatrix = useMemo(() => {
    if (!snapshots.length) return { matrix: [], numWeeks: 5 };
    const firstDay = new Date(snapshots[0].queryDate + "T12:00:00");
    const w0 = firstDay.getDay();
    const totalDays = snapshots.length;
    const numWeeks = Math.ceil((w0 + totalDays) / 7);

    const matrix: (DaySnapshot | null)[][] = Array.from({ length: 7 }, () =>
      Array.from({ length: numWeeks }, () => null)
    );

    snapshots.forEach((snap, idx) => {
      const absPos = w0 + idx;
      const row = absPos % 7;
      const col = Math.floor(absPos / 7);
      if (matrix[row] && col < numWeeks) {
        matrix[row][col] = snap;
      }
    });

    return { matrix, numWeeks };
  }, [snapshots]);

  // Derive Śukla Pakṣam (Śukla Pāḍyami to Pūrṇimā) and Kṛṣṇa Pakṣam (Bahula Pāḍyami to Amāvasyā) matrices
  const pakshaMatrices = useMemo(() => {
    if (!snapshots.length || (monthBasis !== "lunar" && monthBasis !== "solar" && monthBasis !== "year")) return null;

    const { suklaSnapshots, krishnaSnapshots } = splitPakshams(snapshots);

    const buildPakshaMatrix = (snaps: DaySnapshot[]) => {
      if (!snaps.length) return { matrix: Array.from({ length: 7 }, () => []), numWeeks: 0 };
      const firstDay = new Date(snaps[0].queryDate + "T12:00:00");
      const w0 = firstDay.getDay();
      const numWeeks = Math.ceil((w0 + snaps.length) / 7);
      const matrix: (DaySnapshot | null)[][] = Array.from({ length: 7 }, () =>
        Array.from({ length: numWeeks }, () => null)
      );
      snaps.forEach((snap, idx) => {
        const absPos = w0 + idx;
        const row = absPos % 7;
        const col = Math.floor(absPos / 7);
        if (matrix[row] && col < numWeeks) {
          matrix[row][col] = snap;
        }
      });
      return { matrix, numWeeks };
    };

    return {
      sukla: buildPakshaMatrix(suklaSnapshots),
      krishna: buildPakshaMatrix(krishnaSnapshots),
    };
  }, [snapshots, monthBasis]);



  const renderWeekdayHeaderField = (fieldId: string, wIdx: number) => {
    const snapForWIdx = snapshots.find((s) => {
      if (!s.data) return false;
      const dt = new Date(s.queryDate + "T12:00:00");
      return dt.getDay() === wIdx;
    });

    switch (fieldId) {
      case "rahu": {
        const rawRahu = snapForWIdx?.data?.inauspicious_periods?.rahu_kalam;
        const rahuStr = rawRahu ? formatCleanTime(rawRahu, isTe, snapForWIdx?.data?.sunrise) : getWeekdayRahuTiming(wIdx);
        return (
          <span key="rahu" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.15rem", textAlign: "center", whiteSpace: "nowrap" }}>
            రాహు: {rahuStr}
          </span>
        );
      }
      case "yama": {
        const rawYama = snapForWIdx?.data?.inauspicious_periods?.yamaganda || (snapForWIdx?.data?.inauspicious_periods as any)?.yamagandam;
        const yamaStr = rawYama ? formatCleanTime(rawYama, isTe, snapForWIdx?.data?.sunrise) : getWeekdayYamaTiming(wIdx);
        return (
          <span key="yama" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            యమ: {yamaStr}
          </span>
        );
      }
      case "durmuhurtam": {
        const rawDur = snapForWIdx?.data?.durmuhurthams?.[0];
        const durStr = rawDur ? formatCleanTime(rawDur, isTe, snapForWIdx?.data?.sunrise) : getWeekdayDurmuhurtamTiming(wIdx);
        return (
          <span key="durmuhurtam" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            దుర్ము: {durStr}
          </span>
        );
      }
      case "muhurtham":
        return (
          <span key="muhurtham" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            అభిజిత్: మ.11:48 - 12:36
          </span>
        );
      case "varjyam":
        return (
          <span key="varjyam" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            వర్జ్యం: పగలు / రాత్రి
          </span>
        );
      case "amrita":
        return (
          <span key="amrita" style={{ fontSize: "0.68rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            అమృతం
          </span>
        );
      case "sunrise":
        return (
          <span key="sunrise" style={{ fontSize: "0.65rem", opacity: 0.95, marginTop: "0.1rem", textAlign: "center", whiteSpace: "nowrap" }}>
            సూ.ఉ: 06:00
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div
      className="wall-calendar-sheet"
      style={{
        position: "relative",
        background: sheetBg,
        border: `2px solid ${gridBorderColor}`,
        borderRadius: "8px",
        boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
        maxWidth: sheetMaxWidth,
        margin: "0 auto",
        boxSizing: "border-box",
        overflow: "hidden",
        fontFamily: isTe ? "var(--font-noto-telugu), serif" : "inherit",
        color: "#111",
      }}
    >
      {/* PAGEMAKER RULERS & ALIGNMENT GUIDES OVERLAY */}
      {showPageMakerRulers && (
        <div
          className="no-print pagemaker-rulers-overlay"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 30,
            border: "2px dashed #0288d1",
            borderRadius: "8px",
          }}
        >
          {/* Top Horizontal Measurement Ruler */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 18,
              background: "rgba(2,136,209,0.9)",
              color: "#fff",
              fontSize: "0.62rem",
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 12px",
              letterSpacing: "0.05em",
              boxShadow: "0 2px 4px rgba(0,0,0,0.15)",
            }}
          >
            <span>0mm</span>
            <span>50mm</span>
            <span>100mm</span>
            <span>150mm</span>
            <span>200mm</span>
            <span>250mm</span>
          </div>

          {/* Left Vertical Measurement Ruler */}
          <div
            style={{
              position: "absolute",
              top: 18,
              left: 0,
              bottom: 0,
              width: 18,
              background: "rgba(2,136,209,0.9)",
              color: "#fff",
              fontSize: "0.62rem",
              fontWeight: 800,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 0",
              boxShadow: "2px 0 4px rgba(0,0,0,0.15)",
            }}
          >
            <span>0</span>
            <span>50</span>
            <span>100</span>
            <span>150</span>
            <span>200</span>
            <span>250</span>
            <span>300</span>
          </div>

          {/* Center Column Alignment Grid Lines */}
          <div
            style={{
              position: "absolute",
              inset: 18,
              border: "1px dashed rgba(2,136,209,0.35)",
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
            }}
          >
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} style={{ borderRight: "1px dashed rgba(2,136,209,0.25)", height: "100%" }} />
            ))}
          </div>
        </div>
      )}

      {/* 1. Sheet Header Banner */}
      {hasHeader && (
        <div style={{ background: headerBg, color: headerTextColor, padding: headerPadding, textAlign: "center", borderBottom: `2px solid ${gridBorderColor}` }}>

          {/* Logo & Siddhanti Custom Branding Line */}
          {(customCalendarName || customAuthorName || customLogoUrl || customLogoSymbol || inlineEditMode) && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: customLogoSymbol || customLogoUrl ? "flex-start" : "center", gap: "0.75rem", marginBottom: "0.45rem", borderBottom: "1px dashed rgba(255,255,255,0.3)", paddingBottom: "0.45rem" }}>
              {customLogoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={customLogoUrl} alt="Logo" style={{ height: 38, width: "auto", objectFit: "contain", borderRadius: "4px" }} />
              ) : customLogoSymbol ? (
                <span style={{ fontSize: "1.6rem", lineHeight: 1 }}>{customLogoSymbol}</span>
              ) : null}

              <div style={{ textAlign: customLogoSymbol || customLogoUrl ? "left" : "center", width: "100%" }}>
                {inlineEditMode ? (
                  <input
                    type="text"
                    value={customCalendarName}
                    onChange={(e) => onUpdateCalendarName?.(e.target.value)}
                    placeholder="శ్రీ వేంకటేశ్వర సిద్ధాంత పంచాంగము (Calendar Name)"
                    style={{
                      fontSize: "1.35rem",
                      fontWeight: 900,
                      background: "rgba(255,255,255,0.18)",
                      color: headerTextColor,
                      border: "1.5px dashed rgba(255,255,255,0.6)",
                      borderRadius: "4px",
                      textAlign: customLogoSymbol || customLogoUrl ? "left" : "center",
                      width: "95%",
                      padding: "0.15rem 0.4rem",
                    }}
                  />
                ) : (
                  customCalendarName && (
                    <h1 style={{ fontSize: "1.5rem", fontWeight: 900, margin: 0, letterSpacing: "0.02em", color: headerTextColor }}>
                      {customCalendarName}
                    </h1>
                  )
                )}

                {inlineEditMode ? (
                  <input
                    type="text"
                    value={customAuthorName}
                    onChange={(e) => onUpdateAuthorName?.(e.target.value)}
                    placeholder="సిద్ధాంతకర్త: డా॥ శ్రీపతి రామశర్మ (Author / Siddhanti)"
                    style={{
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      background: "rgba(255,255,255,0.18)",
                      color: headerTextColor,
                      border: "1px dashed rgba(255,255,255,0.6)",
                      borderRadius: "4px",
                      textAlign: customLogoSymbol || customLogoUrl ? "left" : "center",
                      width: "95%",
                      padding: "0.15rem 0.4rem",
                      marginTop: "0.2rem",
                    }}
                  />
                ) : (
                  customAuthorName && (
                    <div style={{ fontSize: "0.85rem", fontWeight: 700, opacity: 0.9, marginTop: "0.15rem" }}>
                      {customAuthorName}
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {/* Year Badge */}
          {inlineEditMode ? (
            <div style={{ display: "inline-block", marginBottom: "0.4rem" }}>
              <input
                type="text"
                value={customHeaderYear !== undefined && customHeaderYear !== "" ? customHeaderYear : yearDisplay}
                onChange={(e) => onUpdateHeaderYear?.(e.target.value)}
                style={{
                  background: isClassic ? "#ffe082" : "rgba(255,255,255,0.25)",
                  color: isClassic ? "#b71c1c" : headerTextColor,
                  padding: "0.2rem 0.6rem",
                  borderRadius: "20px",
                  fontWeight: 800,
                  fontSize: "1.02rem",
                  border: "1.5px dashed #fff",
                  textAlign: "center",
                  width: 110,
                }}
              />
            </div>
          ) : (
            <div style={{ display: "inline-block", background: isClassic ? "#ffe082" : "rgba(255,255,255,0.2)", color: isClassic ? "#b71c1c" : headerTextColor, padding: "0.25rem 1.2rem", borderRadius: "20px", fontWeight: 800, fontSize: "1.05rem", marginBottom: "0.4rem", border: "1px solid rgba(255,255,255,0.4)" }}>
              {customHeaderYear?.trim() || yearDisplay}
            </div>
          )}

          {/* Main Month / Period Title */}
          {inlineEditMode ? (
            <div style={{ margin: "0.2rem 0" }}>
              <input
                type="text"
                value={customHeaderTitle !== undefined && customHeaderTitle !== "" ? customHeaderTitle : (periodInfo?.label || "పంచాంగము")}
                onChange={(e) => onUpdateHeaderTitle?.(e.target.value)}
                style={{
                  fontSize: "1.6rem",
                  fontWeight: 800,
                  background: "rgba(255,255,255,0.22)",
                  color: headerTextColor,
                  border: "1.5px dashed #fff",
                  borderRadius: "4px",
                  textAlign: "center",
                  width: "90%",
                  padding: "0.2rem 0.5rem",
                }}
              />
            </div>
          ) : (
            <h2 style={{ fontSize: "1.75rem", fontWeight: 800, margin: "0.2rem 0" }}>
              {customHeaderTitle?.trim() || periodInfo?.label || "పంచాంగము"}
            </h2>
          )}

          {/* Tagline / Subtitle */}
          {inlineEditMode ? (
            <div style={{ margin: "0.3rem 0 0" }}>
              <input
                type="text"
                value={customHeaderSubtitle}
                onChange={(e) => onUpdateHeaderSubtitle?.(e.target.value)}
                placeholder={isTe ? "ఇందలి తిథులు నక్షత్రముల అంత్యములు..." : "All timings computed accurately."}
                style={{
                  fontSize: "0.82rem",
                  background: "rgba(255,255,255,0.18)",
                  color: headerTextColor,
                  border: "1px dashed rgba(255,255,255,0.6)",
                  borderRadius: "4px",
                  textAlign: "center",
                  width: "95%",
                  padding: "0.15rem 0.4rem",
                }}
              />
            </div>
          ) : (
            <p style={{ fontSize: "0.85rem", opacity: 0.95, margin: "0.3rem 0 0", lineHeight: 1.4 }}>
              {customHeaderSubtitle?.trim() ||
                (isTe
                  ? "ఇందలి తిథులు నక్షత్రముల అంత్యములు, వర్జ్యం ఆద్యంతములను గంటలు, నిమిషములలో తెలుపును."
                  : "All timings for Tithi, Nakshatra, and Varjyam computed accurately.")}
            </p>
          )}

          {/* Location Line */}
          {showLocationLine && (
            inlineEditMode ? (
              <div style={{ marginTop: "0.3rem" }}>
                <input
                  type="text"
                  value={customHeaderLocation}
                  onChange={(e) => onUpdateHeaderLocation?.(e.target.value)}
                  placeholder={activeLoc ? `ప్రదేశము: ${activeLoc.location_name} (${formatLatLonLabel(activeLoc.lat, activeLoc.lon)})` : "ప్రదేశము ఎంటర్ చేయండి"}
                  style={{
                    fontSize: "0.78rem",
                    background: "rgba(255,255,255,0.18)",
                    color: headerTextColor,
                    border: "1px dashed rgba(255,255,255,0.6)",
                    borderRadius: "4px",
                    textAlign: "center",
                    width: "90%",
                    padding: "0.15rem 0.4rem",
                    fontStyle: "italic",
                  }}
                />
              </div>
            ) : (
              <div style={{ fontSize: "0.8rem", opacity: 0.85, marginTop: "0.35rem", fontStyle: "italic" }}>
                {customHeaderLocation?.trim() || (activeLoc ? `ప్రదేశము: ${activeLoc.location_name} (${formatLatLonLabel(activeLoc.lat, activeLoc.lon)})` : "")}
              </div>
            )
          )}

          {/* Contact Line */}
          {inlineEditMode ? (
            <div style={{ marginTop: "0.35rem" }}>
              <input
                type="text"
                value={customContactLine}
                onChange={(e) => onUpdateContactLine?.(e.target.value)}
                placeholder="Ph: +91 9876543210 • www.panchangam.org (Contact Line)"
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  background: "rgba(255,255,255,0.18)",
                  color: headerTextColor,
                  border: "1px dashed rgba(255,255,255,0.6)",
                  borderRadius: "4px",
                  textAlign: "center",
                  width: "90%",
                  padding: "0.15rem 0.4rem",
                }}
              />
            </div>
          ) : (
            customContactLine && (
              <div style={{ fontSize: "0.78rem", opacity: 0.9, marginTop: "0.45rem", fontWeight: 600, borderTop: "1px dashed rgba(255,255,255,0.35)", paddingTop: "0.35rem", display: "inline-block" }}>
                {customContactLine}
              </div>
            )
          )}
        </div>
      )}

      {/* 2. Grid & Panel Content */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
        <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>

          {/* Top Weekday Header Bar (If Weekday Pos === Top) */}
          {weekdayPos === "top" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", background: isVibrant ? "#01579b" : isClassic ? "#b71c1c" : "#5d4037", color: "#fff", fontWeight: 700, textAlign: "center", fontSize: "0.95rem", width: "100%" }}>
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} style={{ padding: "0.6rem 0.2rem", borderRight: idx < 6 ? "1px solid rgba(255,255,255,0.3)" : "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 0 }}>
                  <span style={{ fontSize: "1.05rem", fontWeight: 800 }}>{getWeekdayName(idx)}</span>
                  {weekdayHeaderFields.map((field) => renderWeekdayHeaderField(field.id, idx))}
                </div>
              ))}
            </div>
          )}

          {/* Paksham Header Bar for Middle Column Lunar/Solar Layout */}
          {weekdayPos === "middle" && (monthBasis === "lunar" || monthBasis === "solar") && (
            <div style={{ display: "flex", background: isVibrant ? "#01579b" : isClassic ? "#b71c1c" : "#5d4037", color: "#fff", fontWeight: 800, textAlign: "center", borderBottom: `2px solid ${gridBorderColor}`, width: "100%" }}>
              <div style={{ flex: pakshaMatrices ? (pakshaMatrices.sukla.numWeeks || 1) : Math.floor((gridMatrix.numWeeks || 5) / 2), padding: "0.65rem 0.2rem", borderRight: `1px solid ${gridBorderColor}`, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", minWidth: 0 }}>
                <span style={{ fontSize: "1.05rem", fontWeight: 800 }}>
                  {isTe ? "శుక్ల పక్షము" : "Shukla Paksha"}
                </span>
                <span style={{ fontSize: "0.75rem", opacity: 0.85, fontWeight: 500, marginTop: "0.15rem" }}>
                  {isTe ? "(శుక్ల పక్షం)" : "(Waxing Moon Phase)"}
                </span>
              </div>

              <div style={{ width: isA3 ? 150 : 105, minWidth: isA3 ? 140 : 100, flexShrink: 0, padding: "0.65rem 0.2rem", borderRight: `1px solid ${gridBorderColor}`, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: "rgba(0,0,0,0.15)" }}>
                <span style={{ fontSize: "1.05rem", fontWeight: 800, borderBottom: "2px solid rgba(255,255,255,0.7)", paddingBottom: "2px", display: "inline-block" }}>
                  {isTe ? "వారములు" : "Weekdays"}
                </span>
              </div>

              <div style={{ flex: pakshaMatrices ? (pakshaMatrices.krishna.numWeeks || 1) : ((gridMatrix.numWeeks || 5) - Math.floor((gridMatrix.numWeeks || 5) / 2)), padding: "0.65rem 0.2rem", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", minWidth: 0 }}>
                <span style={{ fontSize: "1.05rem", fontWeight: 800 }}>
                  {isTe ? "కృష్ణ పక్షము" : "Krishna Paksh"}
                </span>
                <span style={{ fontSize: "0.75rem", opacity: 0.85, fontWeight: 500, marginTop: "0.15rem" }}>
                  {isTe ? "(కృష్ణ పక్షం)" : "(Waning Moon Phase)"}
                </span>
              </div>
            </div>
          )}

          {/* Embedded Helpers for Empty Grid Cell Placement */}
          {(() => {
            let sunRowIndex = 0;
            let festItemIndex = 0;

            const getShortWeekdayName = (dayIdx: number) => {
              const full = getWeekdayName(dayIdx);
              if (!isTe) return full.slice(0, 3);
              const shortTeNames = ["ఆది", "సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని"];
              return shortTeNames[dayIdx % 7] || full.replace("వారము", "").replace("వారం", "");
            };

            const renderEmbeddedSunTable = (startIdx: number, boxSpan: number = 1) => {
              const rowsSlice = sunTableRows.slice(startIdx, startIdx + 6);
              const isContinuation = startIdx > 0;
              const title = isTe
                ? (isContinuation ? "🌅 సూర్యోదయాస్తమయములు (2)" : "🌅 సూర్యోదయాస్తమయములు")
                : (isContinuation ? "🌅 Sun Timings (contd.)" : "🌅 Sunrise & Sunset");

              return (
                <div
                  style={{
                    gridColumn: `span ${boxSpan}`,
                    padding: "0.15rem 0.2rem",
                    background: isVibrant ? "#e1f5fe" : isClassic ? "#fffde7" : "#f5ebe0",
                    borderRight: `1px solid ${gridBorderColor}`,
                    borderBottom: `1px solid ${gridBorderColor}`,
                    height: cellMinHeight,
                    maxHeight: cellMinHeight,
                    minHeight: cellMinHeight,
                    boxSizing: "border-box",
                    overflowY: "hidden",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.70rem", color: gridBorderColor, marginBottom: "0.1rem", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", letterSpacing: "-0.01em" }}>
                    {title}
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.62rem", textAlign: "center", tableLayout: "fixed" }}>
                    <thead>
                      <tr style={{ background: isVibrant ? "#0288d1" : isClassic ? "#d32f2f" : "#795548", color: "#fff", fontWeight: 800 }}>
                        <th style={{ padding: "0.08rem 0.05rem", border: `1px solid ${gridBorderColor}`, width: "35%" }}>{isTe ? "తేదీ-వారం" : "Date-Day"}</th>
                        <th style={{ padding: "0.08rem 0.05rem", border: `1px solid ${gridBorderColor}`, width: "65%" }}>{isTe ? "సూ.ఉ | సూ.అ" : "Sunrise | Sunset"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsSlice.map((row, idx) => {
                        const shortDay = getShortWeekdayName(row.dayIdx ?? 0);
                        const dateFormatted = isTe ? `${toTeluguDigits(row.dateNum)}-${shortDay}` : `${row.dateNum}-${shortDay}`;
                        return (
                          <tr key={row.dateNum} style={{ background: idx % 2 === 0 ? "transparent" : "rgba(0,0,0,0.03)" }}>
                            <td style={{ padding: "0.05rem 0.05rem", border: `1px solid ${gridBorderColor}`, fontWeight: 800, color: gridBorderColor, whiteSpace: "nowrap", overflow: "hidden" }}>
                              {dateFormatted}
                            </td>
                            <td style={{ padding: "0.05rem 0.05rem", border: `1px solid ${gridBorderColor}`, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", fontSize: "0.60rem", letterSpacing: "-0.02em" }}>
                              {isTe ? `ఉ.${row.sunrise} | సా.${row.sunset}` : `M:${row.sunrise} | E:${row.sunset}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            };

            const renderEmbeddedFestivals = (startIdx: number, boxSpan: number = 1) => {
              const itemsSlice = festivalList.slice(startIdx, startIdx + 4);
              const isContinuation = startIdx > 0;
              const title = isTe
                ? (isContinuation ? "📋 పండుగలు (మిగతావి)" : "📋 పండుగలు - ముఖ్యదినములు")
                : (isContinuation ? "📋 Festivals (contd.)" : "📋 Festivals & Special Days");

              return (
                <div
                  style={{
                    gridColumn: `span ${boxSpan}`,
                    padding: "0.3rem",
                    background: isVibrant ? "#e1f5fe" : isClassic ? "#fffde7" : "#f5ebe0",
                    borderRight: `1px solid ${gridBorderColor}`,
                    borderBottom: `1px solid ${gridBorderColor}`,
                    height: cellMinHeight,
                    maxHeight: cellMinHeight,
                    minHeight: cellMinHeight,
                    boxSizing: "border-box",
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: "0.75rem", color: gridBorderColor, marginBottom: "0.2rem", textAlign: "center", borderBottom: `1px solid ${gridBorderColor}`, paddingBottom: "0.1rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {title}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.18rem", fontSize: "0.7rem", lineHeight: 1.2, whiteSpace: "normal", wordBreak: "break-word" }}>
                    {festivalList.length === 0 ? (
                      <div style={{ opacity: 0.6, fontStyle: "italic", textAlign: "center" }}>
                        {isTe ? "ఈ నెలకు పండుగలు లేవు" : "No major festivals"}
                      </div>
                    ) : (
                      itemsSlice.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", gap: "0.25rem" }}>
                          <span style={{ fontWeight: 800, color: gridBorderColor, minWidth: 16, textAlign: "right", flexShrink: 0 }}>
                            {isTe ? toTeluguDigits(item.dayNum) : item.dayNum}:
                          </span>
                          <span style={{ fontWeight: 600 }}>{item.label}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            };

            return weekdayPos === "top" ? (
              /* Standard 7-Column Grid */
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: `1px solid ${gridBorderColor}`, width: "100%" }}>
                {(() => {
                  const leadingEmpty = firstDayWeekdayIndex;
                  const totalFilled = leadingEmpty + snapshots.length;
                  const totalRowsNeeded = Math.ceil(totalFilled / 7);
                  const totalGridCells = totalRowsNeeded * 7;
                  const trailingEmpty = totalGridCells - totalFilled;

                  const cells: React.ReactNode[] = [];

                  // Helper function to fill one empty cell slot
                  const fillEmptyCell = (keyPrefix: string, index: number): React.ReactNode => {
                    if (sunrisePlacement === "empty-grid" && sunRowIndex < sunTableRows.length) {
                      const curIdx = sunRowIndex;
                      sunRowIndex += 6;
                      return <React.Fragment key={`${keyPrefix}-sun-${curIdx}`}>{renderEmbeddedSunTable(curIdx)}</React.Fragment>;
                    }
                    if (festivalsPlacement === "empty-grid" && (festItemIndex < festivalList.length || (festivalList.length === 0 && festItemIndex === 0))) {
                      const curIdx = festItemIndex;
                      festItemIndex += Math.max(1, festivalList.length === 0 ? 1 : 4);
                      return <React.Fragment key={`${keyPrefix}-fest-${curIdx}`}>{renderEmbeddedFestivals(curIdx)}</React.Fragment>;
                    }
                    return (
                      <div
                        key={`${keyPrefix}-pad-${index}`}
                        style={{
                          height: cellMinHeight,
                          maxHeight: cellMinHeight,
                          minHeight: cellMinHeight,
                          borderRight: `1px solid ${gridBorderColor}`,
                          borderBottom: `1px solid ${gridBorderColor}`,
                          background: "rgba(0,0,0,0.02)",
                          minWidth: 0,
                          boxSizing: "border-box",
                        }}
                      />
                    );
                  };

                  // Leading empty cells
                  for (let i = 0; i < leadingEmpty; i++) {
                    cells.push(fillEmptyCell("lead", i));
                  }

                  // Day Snapshots
                  snapshots.forEach((snap, idx) => {
                    cells.push(
                      <CalendarGridCell
                        key={snap.queryDate}
                        snap={snap}
                        dateNum={idx + 1}
                        dayCellFields={dayCellFields}
                        timingMode={timingMode}
                        theme={theme}
                        isTe={isTe}
                        gridBorderColor={gridBorderColor}
                        festivalList={festivalList}
                        cellMinHeight={cellMinHeight}
                      />
                    );
                  });

                  // Trailing empty cells
                  for (let j = 0; j < trailingEmpty; j++) {
                    cells.push(fillEmptyCell("trail", j));
                  }

                  return cells;
                })()}
              </div>
            ) : (
              /* Traditional 7-Row Grid (aligned by calendar week columns) */
              <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
                {[0, 1, 2, 3, 4, 5, 6].map((wIdx) => {
                  const rowCells = gridMatrix.matrix[wIdx] || [];
                  const dayName = getWeekdayName(wIdx);
                  const numWeeks = gridMatrix.numWeeks || 5;
                  const midColIndex = Math.floor(numWeeks / 2);

                  const weekdayLabelCell = (
                    <div style={{ width: isA3 ? 150 : 105, minWidth: isA3 ? 140 : 100, flexShrink: 0, minHeight: cellMinHeight, padding: "0.5rem 0.2rem", background: isVibrant ? "#0277bd" : isClassic ? "#d32f2f" : "#6d4c41", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", borderRight: `1px solid ${gridBorderColor}`, borderBottom: `1px solid ${gridBorderColor}`, boxSizing: "border-box" }}>
                      <span style={{ fontSize: "1.02rem", fontWeight: 800 }}>{dayName}</span>
                      {weekdayHeaderFields.map((field) => renderWeekdayHeaderField(field.id, wIdx))}
                    </div>
                  );

                  const renderCell = (snap: DaySnapshot | null, colIdx: number) => {
                    const cellKey = snap ? snap.queryDate : `empty-${wIdx}-${colIdx}`;
                    if (snap) {
                      return (
                        <CalendarGridCell
                          key={cellKey}
                          snap={snap}
                          dateNum={new Date(snap.queryDate + "T12:00:00").getDate()}
                          dayCellFields={dayCellFields}
                          timingMode={timingMode}
                          theme={theme}
                          isTe={isTe}
                          gridBorderColor={gridBorderColor}
                          festivalList={festivalList}
                          cellMinHeight={cellMinHeight}
                        />
                      );
                    }

                    if (sunrisePlacement === "empty-grid" && sunRowIndex < sunTableRows.length) {
                      const curIdx = sunRowIndex;
                      sunRowIndex += 6;
                      return <React.Fragment key={cellKey}>{renderEmbeddedSunTable(curIdx)}</React.Fragment>;
                    }

                    if (festivalsPlacement === "empty-grid" && (festItemIndex < festivalList.length || (festivalList.length === 0 && festItemIndex === 0))) {
                      const curIdx = festItemIndex;
                      festItemIndex += Math.max(1, festivalList.length === 0 ? 1 : 4);
                      return <React.Fragment key={cellKey}>{renderEmbeddedFestivals(curIdx)}</React.Fragment>;
                    }

                    return (
                      <div
                        key={cellKey}
                        style={{
                          borderRight: `1px solid ${gridBorderColor}`,
                          borderBottom: `1px solid ${gridBorderColor}`,
                          height: cellMinHeight,
                          maxHeight: cellMinHeight,
                          minHeight: cellMinHeight,
                          background: "rgba(0,0,0,0.02)",
                          boxSizing: "border-box",
                          minWidth: 0,
                        }}
                      />
                    );
                  };

                  const usePakshamSplit = weekdayPos === "middle" && pakshaMatrices != null;
                  const leftCells = rowCells.slice(0, midColIndex);
                  const rightCells = rowCells.slice(midColIndex);

                  const suklaRowCells = usePakshamSplit ? (pakshaMatrices.sukla.matrix[wIdx] || []) : leftCells;
                  const krishnaRowCells = usePakshamSplit ? (pakshaMatrices.krishna.matrix[wIdx] || []) : rightCells;
                  const leftColsCount = usePakshamSplit ? (pakshaMatrices.sukla.numWeeks || 1) : midColIndex;
                  const rightColsCount = usePakshamSplit ? (pakshaMatrices.krishna.numWeeks || 1) : (numWeeks - midColIndex);

                  return (
                    <div key={wIdx} style={{ display: "flex", borderBottom: `1px solid ${gridBorderColor}`, minHeight: cellMinHeight, width: "100%" }}>
                      {weekdayPos === "left" && weekdayLabelCell}

                      {weekdayPos === "middle" ? (
                        <>
                          <div style={{ display: "grid", gridTemplateColumns: `repeat(${leftColsCount}, 1fr)`, flex: leftColsCount, minHeight: cellMinHeight, minWidth: 0 }}>
                            {suklaRowCells.map((snap, cIdx) => renderCell(snap, cIdx))}
                          </div>
                          {weekdayLabelCell}
                          <div style={{ display: "grid", gridTemplateColumns: `repeat(${rightColsCount}, 1fr)`, flex: rightColsCount, minHeight: cellMinHeight, minWidth: 0 }}>
                            {krishnaRowCells.map((snap, cIdx) => renderCell(snap, leftColsCount + cIdx))}
                          </div>
                        </>
                      ) : (
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(${numWeeks}, 1fr)`, flex: 1, minHeight: cellMinHeight, minWidth: 0 }}>
                          {rowCells.map((snap, cIdx) => renderCell(snap, cIdx))}
                        </div>
                      )}

                      {weekdayPos === "right" && weekdayLabelCell}
                    </div>
                  );
                })}
              </div>
            );
          })()}

        </div>

        {/* 3. Bottom Appendix Section: Configurable Festivals & Sunrise Table Layout */}
        {(() => {
          const showFestivalsInAppendix = (bottomAppendixLayout === "side-by-side" || bottomAppendixLayout === "festivals-only") && hasFestivals && festivalsPlacement === "appendix";
          const showSunTableInAppendix = (bottomAppendixLayout === "side-by-side" || bottomAppendixLayout === "sun-table-only") && hasSunTable && sunrisePlacement === "appendix";

          if (!showFestivalsInAppendix && !showSunTableInAppendix) return null;

          const isSideBySide = bottomAppendixLayout === "side-by-side" && showFestivalsInAppendix && showSunTableInAppendix;

          return (
            <div
              style={{
                borderTop: `2px solid ${gridBorderColor}`,
                background: isVibrant ? "#e1f5fe" : isClassic ? "#fffde7" : "#f5ebe0",
                display: "flex",
                flexDirection: "row",
                flexWrap: isSideBySide ? "wrap" : "nowrap",
                alignItems: "stretch",
                width: "100%",
                boxSizing: "border-box",
              }}
            >
              {/* Festivals & Important Days */}
              {showFestivalsInAppendix && (
                <div
                  style={{
                    flex: isSideBySide ? "1 1 50%" : "1 1 100%",
                    width: !showSunTableInAppendix ? "100%" : undefined,
                    minWidth: isSideBySide ? 280 : undefined,
                    padding: isA3 ? "1rem 1.25rem" : "0.75rem 1rem",
                    borderRight: isSideBySide ? `2px solid ${gridBorderColor}` : "none",
                    borderBottom: "none",
                    boxSizing: "border-box",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ borderBottom: `1.5px solid ${gridBorderColor}`, paddingBottom: "0.4rem", marginBottom: "0.6rem", textAlign: "center" }}>
                      <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0, color: gridBorderColor }}>
                        {isTe ? "పండుగలు - ముఖ్యదినములు" : "Festivals & Special Days"}
                      </h3>
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: festivalList.length > 6 ? "repeat(auto-fit, minmax(170px, 1fr))" : "1fr",
                        gap: "0.35rem 0.8rem",
                        fontSize: "0.78rem",
                      }}
                    >
                      {festivalList.length === 0 ? (
                        <div style={{ opacity: 0.6, fontStyle: "italic", textAlign: "center", gridColumn: "1 / -1" }}>
                          {isTe ? "ఈ నెలకు పండుగలు లేవు" : "No major festivals this month"}
                        </div>
                      ) : (
                        festivalList.map((item, idx) => (
                          <div key={idx} style={{ display: "flex", gap: "0.4rem", lineHeight: 1.25 }}>
                            <span style={{ fontWeight: 800, color: gridBorderColor, minWidth: 22, textAlign: "right" }}>
                              {isTe ? toTeluguDigits(item.dayNum) : item.dayNum}:
                            </span>
                            <span style={{ fontWeight: 600 }}>{item.label}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Dynamic Notes & Blank Write-in Lines Section */}
                  {festivalList.length <= 8 && (
                    <div
                      style={{
                        marginTop: "0.8rem",
                        paddingTop: "0.5rem",
                        borderTop: `1.5px dashed ${gridBorderColor}`,
                        fontSize: "0.75rem",
                        background: "rgba(0,0,0,0.025)",
                        padding: "0.5rem 0.65rem",
                        borderRadius: "4px",
                      }}
                    >
                      <div style={{ fontWeight: 800, color: gridBorderColor, marginBottom: "0.25rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                        <span>📌</span> {isTe ? "గమనిక / సొంత వివరములు" : "Notes & Personal Reminders"}
                      </div>
                      <div style={{ opacity: 0.88, lineHeight: 1.35, whiteSpace: "pre-line" }}>
                        {inlineEditMode ? (
                          <textarea
                            value={customNotesText || ""}
                            onChange={(e) => onUpdateNotesText?.(e.target.value)}
                            placeholder={isTe ? "గమనికలు ఎంటర్ చేయండి..." : "Enter custom notes here..."}
                            rows={2}
                            style={{
                              width: "100%",
                              fontSize: "0.75rem",
                              padding: "0.3rem",
                              borderRadius: "4px",
                              border: `1.5px dashed ${gridBorderColor}`,
                              background: "rgba(255,255,255,0.85)",
                              color: "#1a1a1a",
                              boxSizing: "border-box",
                              resize: "vertical",
                              fontFamily: "inherit",
                            }}
                          />
                        ) : customNotesText && customNotesText.trim() ? (
                          customNotesText
                        ) : isTe ? (
                          "• తిథులు, నక్షత్రముల ముగింపు సమయములు సూర్యోదయము ఆధారముగా గంటలలో ఇవ్వబడినవి."
                        ) : (
                          "• End times of Tithi & Nakshatra are measured from Sunrise in IST."
                        )}
                      </div>

                      {/* Printable Blank Lines */}
                      <div style={{ marginTop: "0.4rem", display: "flex", flexDirection: "column", gap: "0.35rem", opacity: 0.7 }}>
                        <div style={{ borderBottom: `1px dotted ${gridBorderColor}`, height: "14px", display: "flex", alignItems: "flex-end", fontSize: "0.7rem", color: gridBorderColor }}>
                          {isTe ? "౧." : "1."}
                        </div>
                        <div style={{ borderBottom: `1px dotted ${gridBorderColor}`, height: "14px", display: "flex", alignItems: "flex-end", fontSize: "0.7rem", color: gridBorderColor }}>
                          {isTe ? "౨." : "2."}
                        </div>
                        <div style={{ borderBottom: `1px dotted ${gridBorderColor}`, height: "14px", display: "flex", alignItems: "flex-end", fontSize: "0.7rem", color: gridBorderColor }}>
                          {isTe ? "౩." : "3."}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Sunrise & Sunset Table (Compact 2-Column Layout) */}
              {showSunTableInAppendix && (
                <div
                  style={{
                    flex: isSideBySide ? "1 1 50%" : "1 1 100%",
                    width: !showFestivalsInAppendix ? "100%" : undefined,
                    minWidth: isSideBySide ? 280 : undefined,
                    padding: isA3 ? "1rem 1.25rem" : "0.75rem 1rem",
                    boxSizing: "border-box",
                  }}
                >
                  <div style={{ borderBottom: `1.5px solid ${gridBorderColor}`, paddingBottom: "0.4rem", marginBottom: "0.6rem", textAlign: "center" }}>
                    <h4 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0, color: gridBorderColor }}>
                      {isTe ? "సూర్యోదయ అస్తమయములు" : "Sunrise & Sunset Timings"}
                    </h4>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem", textAlign: "center" }}>
                      <thead>
                        <tr style={{ background: isVibrant ? "#0288d1" : isClassic ? "#d32f2f" : "#795548", color: "#fff", fontWeight: 800 }}>
                          <th style={{ padding: "0.3rem 0.4rem", border: `1px solid ${gridBorderColor}`, width: "38%" }}>{isTe ? "తేదీ - వారము" : "Date - Day"}</th>
                          <th style={{ padding: "0.3rem 0.4rem", border: `1px solid ${gridBorderColor}` }}>{isTe ? "సూ.ఉ | సూ.అ" : "Sunrise | Sunset"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sunTableRows.map((row, idx) => {
                          const shortTeNames = ["ఆది", "సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని"];
                          const shortDay = isTe ? (shortTeNames[(row.dayIdx ?? 0) % 7] || getWeekdayName(row.dayIdx ?? 0)) : getWeekdayName(row.dayIdx ?? 0).slice(0, 3);
                          const dateFormatted = isTe ? `${toTeluguDigits(row.dateNum)}-${shortDay}` : `${row.dateNum}-${shortDay}`;
                          return (
                            <tr key={row.dateNum} style={{ background: idx % 2 === 0 ? "transparent" : "rgba(0,0,0,0.03)" }}>
                              <td style={{ padding: "0.25rem 0.4rem", border: `1px solid ${gridBorderColor}`, fontWeight: 800, color: gridBorderColor }}>
                                {dateFormatted}
                              </td>
                              <td style={{ padding: "0.25rem 0.4rem", border: `1px solid ${gridBorderColor}`, fontWeight: 600 }}>
                                {isTe ? `ఉ. ${row.sunrise} | సా. ${row.sunset}` : `M: ${row.sunrise} | E: ${row.sunset}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 4. Sheet Footer Copyright & Publisher Bar */}
        {(showFooter || inlineEditMode) && (
          <div
            style={{
              borderTop: `1.5px solid ${gridBorderColor}`,
              background: headerBg,
              color: headerTextColor,
              textAlign: "center",
              padding: "0.35rem 0.8rem",
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
          >
            {inlineEditMode ? (
              <input
                type="text"
                value={customFooterText || ""}
                onChange={(e) => onUpdateFooterText?.(e.target.value)}
                placeholder={isTe ? "© 2027 పంచాంగము ప్రచురణకర్త • సర్వ హక్కులు ప్రత్యేకించబడినవి" : "© 2027 Panchangam Publisher • All Rights Reserved"}
                style={{
                  width: "90%",
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  background: "rgba(255,255,255,0.18)",
                  color: headerTextColor,
                  border: "1px dashed rgba(255,255,255,0.6)",
                  borderRadius: "4px",
                  textAlign: "center",
                  padding: "0.15rem 0.4rem",
                }}
              />
            ) : (
              customFooterText?.trim() || (isTe ? "© 2027 పంచాంగము ప్రచురణకర్త • సర్వ హక్కులు ప్రత్యేకించబడినవి" : "© 2027 Panchangam Publisher • All Rights Reserved")
            )}
          </div>
        )}

      </div>
    </div>
  );
}

function formatCleanTime(timeStr: string | undefined | null, isTe: boolean, sunrise?: string | null): string {
  if (!timeStr) return "";
  let cleaned = timeStr.replace(/,\s*[A-Za-z]{3}\s*\d{1,2}/g, "").trim();
  if (cleaned === "పూర్తి" || cleaned === "రోజంతా" || cleaned.toLowerCase().includes("full")) {
    return isTe ? "పూర్తి" : "Full";
  }
  if (!isTe) {
    return cleaned.replace(/\s+to\s+/gi, " - ");
  }
  const rangeParts = cleaned.split(/\s+(?:to|-)\s+/i);
  if (rangeParts.length === 2) {
    return formatVarjyamVedic(cleaned, sunrise);
  }
  return formatTradTime(cleaned, sunrise);
}

function getLocalizedTithiName(tithiItem: TnyItem | undefined, dn: (category: string, key?: string) => string, isTe: boolean): string {
  if (!tithiItem) return "";
  const rawName = tithiItem.tithi_name || "";
  let baseName = rawName.replace(/\s*\([K|S]\)/gi, "").trim();
  let localized = dn("tithi", baseName) || baseName;

  let pakshaSuffix = "";
  if (rawName.includes("(K)") || rawName.includes("Krishna")) {
    pakshaSuffix = isTe ? " (కృ)" : " (K)";
  } else if (rawName.includes("(S)") || rawName.includes("Sukla")) {
    pakshaSuffix = isTe ? " (శు)" : " (S)";
  }

  return `${localized}${pakshaSuffix}`;
}

function getLocalizedNakshatraName(nakItem: TnyItem | undefined, dn: (category: string, key?: string) => string): string {
  if (!nakItem) return "";
  const rawName = nakItem.nakshatra_name || "";
  return dn("nakshatra", rawName) || rawName;
}

function getExportDaySummary(
  data: PanchangData | null | undefined,
  dn: (category: string, key?: string) => string,
  isTe: boolean
): {
  tithiText: string;
  nakText: string;
  tithiName: string;
  tithiTime: string;
  nakName: string;
  nakTime: string;
  vTime: string;
  durTime: string;
} {
  const tithis = data?.tithis || [];
  const naks = data?.nakshatras || [];
  const tithiText = tithis
    .map((t) => {
      const nm = getLocalizedTithiName(t, dn, isTe);
      const tm = isTe ? formatTradTime(t?.end_time, data?.sunrise) : (t?.end_time || "");
      return `${nm} ${tm}`.trim();
    })
    .filter(Boolean)
    .join(" / ");
  const nakText = naks
    .map((n) => {
      const nm = getLocalizedNakshatraName(n, dn);
      const tm = isTe ? formatTradTime(n?.end_time, data?.sunrise) : (n?.end_time || "");
      return `${nm} ${tm}`.trim();
    })
    .filter(Boolean)
    .join(" / ");
  const primaryTithi = tithis[0];
  const primaryNak = naks[0];
  const tithiName = getLocalizedTithiName(primaryTithi, dn, isTe);
  const tithiTime = tithis
    .map((t) => (isTe ? formatTradTime(t?.end_time, data?.sunrise) : (t?.end_time || "")))
    .filter(Boolean)
    .join(" / ");
  const nakName = getLocalizedNakshatraName(primaryNak, dn);
  const nakTime = naks
    .map((n) => (isTe ? formatTradTime(n?.end_time, data?.sunrise) : (n?.end_time || "")))
    .filter(Boolean)
    .join(" / ");

  const varjEvs = extractPanchangaEvents(data).filter((e) => e.type === "varjyam");
  let vTime = "";
  if (varjEvs.length > 0) {
    vTime = varjEvs.map((ev) => renderPanchangaEvent(ev, isTe, data?.sunrise)).filter(Boolean).join("; ");
  } else if (!Array.isArray(data?.panchanga_events) && !Array.isArray((data as any)?.events)) {
    vTime = isTe ? formatVarjyamVedic(data?.auspicious?.[0]?.varjyam, data?.sunrise) : (data?.auspicious?.[0]?.varjyam || "");
  }

  const durTime = isTe
    ? formatDurmuhurtamVedic(data?.durmuhurthams, data?.sunrise)
    : (data?.durmuhurthams || []).join("; ");

  return { tithiText, nakText, tithiName, tithiTime, nakName, nakTime, vTime, durTime };
}

function CalendarGridCell({
  snap,
  dateNum,
  dayCellFields,
  timingMode,
  theme,
  isTe,
  gridBorderColor,
  festivalList,
  cellMinHeight,
}: {
  snap: DaySnapshot;
  dateNum: number;
  dayCellFields: FieldConfigItem[];
  timingMode: TimingMode;
  theme: LayoutTheme;
  isTe: boolean;
  gridBorderColor: string;
  festivalList?: { dayNum: number; dateIso: string; label: string }[];
  cellMinHeight?: number;
}) {
  const dn = useDataName();
  const data = snap.data;
  const tithis = data?.tithis || [];
  const nakshatras = data?.nakshatras || [];

  const primaryTithiObj = tithis[0];
  const primaryNakObj = nakshatras[0];

  const primaryTithiName = primaryTithiObj?.tithi_name || "";
  const isSunday = new Date(snap.queryDate + "T12:00:00").getDay() === 0;
  const isAmavasya = primaryTithiName.includes("Amavasya") || primaryTithiName.includes("అమావాస్య");
  const isPournami = primaryTithiName.includes("Purnima") || primaryTithiName.includes("Pournami") || primaryTithiName.includes("పూర్ణిమ");

  const isRedDate = isSunday || isAmavasya || isPournami;
  const dateColor = theme === "classic" ? (isRedDate ? "#d32f2f" : "#1976d2") : (isRedDate ? "#c62828" : "#111");

  const isSpacious = cellMinHeight != null && cellMinHeight >= 160;
  const isCompact = cellMinHeight != null && cellMinHeight <= 105;

  const dateNumFontSize = isSpacious ? "1.45rem" : isCompact ? "1.1rem" : "1.25rem";
  const primaryFontSize = isSpacious ? "0.80rem" : isCompact ? "0.66rem" : "0.72rem";
  const secondaryFontSize = isSpacious ? "0.74rem" : isCompact ? "0.60rem" : "0.66rem";
  const detailFontSize = isSpacious ? "0.70rem" : isCompact ? "0.56rem" : "0.62rem";

  return (
    <div
      style={{
        padding: isSpacious ? "0.45rem 0.45rem" : "0.3rem 0.35rem",
        borderRight: `1px solid ${gridBorderColor}`,
        borderBottom: `1px solid ${gridBorderColor}`,
        minHeight: cellMinHeight || 120,
        height: cellMinHeight || 120,
        maxHeight: cellMinHeight || 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-start",
        background: isAmavasya ? "rgba(0,0,0,0.03)" : "none",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.15rem" }}>
        <span style={{ fontSize: dateNumFontSize, fontWeight: 900, color: dateColor, lineHeight: 1, letterSpacing: "0.01em" }}>
          {isTe ? toTeluguDigits(dateNum) : dateNum}
        </span>

        {isAmavasya && <span style={{ fontSize: "0.85rem", color: "#000" }} title="Amavasya">●</span>}
        {isPournami && <span style={{ fontSize: "0.85rem", color: "#d32f2f" }} title="Pournami">◯</span>}
      </div>

      <div style={{ fontSize: secondaryFontSize, lineHeight: 1.2, display: "flex", flexDirection: "column", gap: isSpacious ? "0.2rem" : "0.1rem" }}>
        {dayCellFields.map((field) => {
          const baseId = field.baseId || field.id;
          switch (baseId) {
            case "tithi": {
              const items = tithis
                .map((obj) => ({
                  name: getLocalizedTithiName(obj, dn, isTe),
                  time: formatCleanTime(obj?.end_time, isTe, data?.sunrise),
                }))
                .filter((x) => Boolean(x.name));
              return items.length > 0 ? (
                <div key={field.id} style={{ fontWeight: 700, color: "var(--pg-ink)", fontSize: primaryFontSize, lineHeight: 1.15, overflowWrap: "anywhere" }}>
                  {items.map((item, idx) => (
                    <div key={idx}>
                      <span>{item.name}</span>{" "}
                      {item.time ? (
                        item.time === "పూర్తి" || item.time === "Full" ? (
                          <span style={{ fontWeight: 600, fontSize: detailFontSize, color: "var(--accent-secondary, #b45309)" }}>
                            {item.time}
                          </span>
                        ) : (
                          <span style={{ fontWeight: 500, fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                            ({item.time})
                          </span>
                        )
                      ) : ""}
                    </div>
                  ))}
                </div>
              ) : null;
            }
            case "nakshatra": {
              const items = nakshatras
                .map((obj) => ({
                  name: getLocalizedNakshatraName(obj, dn),
                  time: formatCleanTime(obj?.end_time, isTe, data?.sunrise),
                }))
                .filter((x) => Boolean(x.name));
              return items.length > 0 ? (
                <div key={field.id} style={{ color: "#333", fontSize: secondaryFontSize, lineHeight: 1.15, overflowWrap: "anywhere" }}>
                  {items.map((item, idx) => (
                    <div key={idx}>
                      <span>{item.name}</span>{" "}
                      {item.time ? (
                        item.time === "పూర్తి" || item.time === "Full" ? (
                          <span style={{ fontWeight: 600, fontSize: detailFontSize, color: "var(--accent-secondary, #b45309)" }}>
                            {item.time}
                          </span>
                        ) : (
                          <span style={{ fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                            ({item.time})
                          </span>
                        )
                      ) : ""}
                    </div>
                  ))}
                </div>
              ) : null;
            }
            case "panchanga_events": {
              const evList = extractPanchangaEvents(data);
              return evList.length > 0 ? (
                <div key={field.id} style={{ fontSize: detailFontSize, fontWeight: 600, lineHeight: 1.2 }}>
                  {evList.map((ev, i) => {
                    const isAmr = ev.type === "amrita";
                    return (
                      <span key={i} style={{ color: isAmr ? "#1565c0" : "#b71c1c", marginRight: "0.3rem", display: "inline-block" }}>
                        {renderPanchangaEvent(ev, isTe, data?.sunrise)}
                      </span>
                    );
                  })}
                </div>
              ) : null;
            }
            case "varjyam": {
              const evList = extractPanchangaEvents(data).filter((e) => e.type === "varjyam");
              if (evList.length > 0) {
                return (
                  <div key={field.id} style={{ fontSize: detailFontSize, color: "#b71c1c", fontWeight: 600, lineHeight: 1.15 }}>
                    {evList.map((ev, i) => (
                      <div key={i} style={{ whiteSpace: "nowrap" }}>
                        {renderPanchangaEvent(ev, isTe, data?.sunrise)}
                      </div>
                    ))}
                  </div>
                );
              }
              if (Array.isArray(data?.panchanga_events) || Array.isArray((data as any)?.events)) {
                return null;
              }
              const rawVarjyam = data?.auspicious?.[0]?.varjyam;
              const vTime = formatCleanTime(rawVarjyam, isTe, data?.sunrise);
              return vTime ? (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#b71c1c", fontWeight: 600, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>వర్జ్యం:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{vTime}</span>
                </div>
              ) : null;
            }
            case "muhurtham": {
              const rawAbhijit = data?.auspicious?.[0]?.abhijit_muhurta || "11:48 AM to 12:36 PM";
              const mTime = formatCleanTime(rawAbhijit, isTe, data?.sunrise);
              return (
                <div key={field.id} style={{ fontSize: detailFontSize, fontWeight: 700, color: "#2e7d32", lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>అభిజిత్:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{mTime}</span>
                </div>
              );
            }
            case "amrita": {
              const evList = extractPanchangaEvents(data).filter((e) => e.type === "amrita");
              if (evList.length > 0) {
                return (
                  <div key={field.id} style={{ fontSize: detailFontSize, color: "#1565c0", fontWeight: 600, lineHeight: 1.15 }}>
                    {evList.map((ev, i) => (
                      <div key={i} style={{ whiteSpace: "nowrap" }}>
                        {renderPanchangaEvent(ev, isTe, data?.sunrise)}
                      </div>
                    ))}
                  </div>
                );
              }
              if (Array.isArray(data?.panchanga_events) || Array.isArray((data as any)?.events)) {
                return null;
              }
              const rawAmr = data?.auspicious?.[0]?.amrita_kalam || data?.auspicious?.[0]?.amrita;
              const aTime = formatCleanTime(rawAmr, isTe, data?.sunrise);
              return aTime ? (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#1565c0", fontWeight: 600, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>అమృతం:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{aTime}</span>
                </div>
              ) : null;
            }
            case "sunrise":
              return data?.sunrise ? (
                <div key={field.id} style={{ fontSize: detailFontSize, opacity: 0.85, color: "#444", lineHeight: 1.15, display: "flex", flexWrap: "wrap", gap: "0.2rem" }}>
                  <span style={{ whiteSpace: "nowrap" }}>సూ.ఉ: {data.sunrise}</span>
                  <span style={{ opacity: 0.4 }}>|</span>
                  <span style={{ whiteSpace: "nowrap" }}>సూ.అ: {data.sunset}</span>
                </div>
              ) : null;
            case "rahu": {
              const rawRahu = data?.inauspicious_periods?.rahu_kalam;
              const rTime = isTe ? formatRahuVedic(rawRahu, data?.sunrise) : rawRahu;
              return rTime ? (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#c62828", lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>{rTime}</span>
                </div>
              ) : null;
            }
            case "yama": {
              const yamaTime = data?.inauspicious_periods?.yamaganda || (data?.inauspicious_periods as any)?.yamagandam;
              return yamaTime ? (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#e65100", lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>యమ:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{yamaTime}</span>
                </div>
              ) : null;
            }
            case "durmuhurtam": {
              const durs = data?.durmuhurthams?.length
                ? data.durmuhurthams
                : (data?.inauspicious_periods as any)?.durmuhurtam
                  ? [(data?.inauspicious_periods as any)?.durmuhurtam]
                  : [];
              return durs.length > 0 ? (
                <div key="durmuhurtam" style={{ fontSize: detailFontSize, color: "#4a148c", lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>దుర్ము:</span>{" "}
                  <span style={{ display: "inline-block" }}>{durs.join(", ")}</span>
                </div>
              ) : null;
            }
            case "yoga": {
              const yName = dn("yoga", data?.yogas?.[0]?.yoga_name) || data?.yogas?.[0]?.yoga_name;
              return yName ? (
                <div key="yoga" style={{ fontSize: detailFontSize, opacity: 0.85, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>యోగం:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{yName}</span>
                </div>
              ) : null;
            }
            case "karana": {
              const kNameRaw = data?.karanas?.[0]?.name || data?.karanas?.[0]?.karana_name;
              const kName = dn("karana", kNameRaw) || kNameRaw;
              return kName ? (
                <div key="karana" style={{ fontSize: detailFontSize, opacity: 0.85, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>కరణం:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{kName}</span>
                </div>
              ) : null;
            }
            case "dina": {
              const dp = typeof data?.dina_pramanam === "string" ? data.dina_pramanam : data?.dina_pramanam ? `${data.dina_pramanam.hours}గం ${data.dina_pramanam.ghatis}ఘ` : "";
              return dp ? (
                <div key="dina" style={{ fontSize: detailFontSize, opacity: 0.85, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>దిన ప్ర:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{dp}</span>
                </div>
              ) : null;
            }
            case "shaka":
              return data?.shaka_date_str ? (
                <div key="shaka" style={{ fontSize: detailFontSize, opacity: 0.7, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>శక:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{data.shaka_date_str}</span>
                </div>
              ) : null;
            case "hijri": {
              const hStr = data?.hijri_date_str || (data?.hijri_year ? `${data.hijri_year} హిజ్రీ` : "");
              return hStr ? (
                <div key={field.id} style={{ fontSize: detailFontSize, opacity: 0.7, lineHeight: 1.15 }}>
                  <span style={{ whiteSpace: "nowrap" }}>హిజ్రీ:</span>{" "}
                  <span style={{ whiteSpace: "nowrap", display: "inline-block" }}>{hStr}</span>
                </div>
              ) : null;
            }
            case "festivals": {
              const dayFests = festivalList?.filter((f) => f.dateIso === snap.queryDate) || [];
              return dayFests.length > 0 ? (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#c62828", fontWeight: 700, lineHeight: 1.15 }}>
                  🎉 {dayFests.map((f) => f.label).join(", ")}
                </div>
              ) : null;
            }
            case "transits": {
              const transits = data?.transits || [];
              const events = data?.planetary_transits?.events || [];
              const hasTransits = transits.length > 0 || events.length > 0;
              if (!hasTransits) return null;
              const labelStr = transits.length > 0 ? transits.join(", ") : events.map((e) => e.summary).join(", ");
              return (
                <div key={field.id} style={{ fontSize: detailFontSize, color: "#6a1b9a", fontWeight: 600, lineHeight: 1.15 }}>
                  🪐 {labelStr}
                </div>
              );
            }
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
}

function getWeekdayRahuTiming(wIdx: number): string {
  const timings = [
    "సా.4.30 - 6.00కు",
    "ఉ.7.30 - 9.00కు",
    "మ.3.00 - 4.30కు",
    "మ.12.00 - 1.30కు",
    "మ.1.30 - 3.00కు",
    "ఉ.10.30 - 12.00కు",
    "ఉ.9.00 - 10.30కు",
  ];
  return timings[wIdx] || "";
}

function getWeekdayYamaTiming(wIdx: number): string {
  const timings = [
    "మ.12.00 - 1.30",
    "ఉ.10.30 - 12.00",
    "ఉ.9.00 - 10.30",
    "ఉ.7.30 - 9.00",
    "ఉ.6.00 - 7.30",
    "సా.3.00 - 4.30",
    "మ.1.30 - 3.00",
  ];
  return timings[wIdx] || "";
}

function getWeekdayDurmuhurtamTiming(wIdx: number): string {
  const timings = [
    "సా.4.30 - 5.18",
    "మ.12.48 - 1.36",
    "ఉ.8.48 - 9.36",
    "మ.12.00 - 12.48",
    "ఉ.10.24 - 11.12",
    "ఉ.8.48 - 9.36",
    "ఉ.7.36 - 8.24",
  ];
  return timings[wIdx] || "";
}
