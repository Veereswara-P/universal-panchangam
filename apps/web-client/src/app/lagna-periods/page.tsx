"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@/lib/i18n";
import { COVERAGE_MIN, COVERAGE_MAX, clampToCoverage } from "@/lib/coverage";
import { useUrlFilterSync } from "@/lib/url-filters";
import { enumerateIsoDates } from "@/lib/date-range";
import { usePanchangLocationId, usePanchangCustomLocation, getSignedCustomCoords } from "@/lib/usePanchangLocation";
import { resolvePanchangLocation } from "@/lib/location-presets";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { DownloadMenu } from "@/components/DownloadMenu";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import type { LagnaPeriod } from "@/lib/panchang-types";
import type { ExportSection } from "@/lib/table-export";

type Method = "analytic" | "skyfield";
type CellMode = "both" | "start" | "end";
/** "24plus": Vedic-day continuous clock — hours keep climbing past 24 instead of
 * wrapping at midnight (e.g. "25:42"), so a whole Vedic day's times stay
 * monotonically increasing on one row (classic printed-almanac convention).
 * "12hr": wraps 1-12 repeating, NO am/pm — matches the reference table exactly;
 * relies on the day/night section header (rendered only in this mode) to
 * disambiguate which half of the cycle a value falls in. */
type TimeFormat = "24plus" | "12hr";

/** Cap simultaneous requests to the same origin (same guard as the Transits page). */
const MAX_CONCURRENT_FETCHES = 8;

/** Column order for the pivoted (date x Rāśi) view — matches the backend's RASHI_NAMES
 * (core/calculations/planetary_transits.py), i.e. rasi_no 0..11. */
const RASHI_ORDER = [
  "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
  "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena",
];

const RASHI_TELUGU: Record<string, string> = {
  Mesha: "మేషం", Vrishabha: "వృషభం", Mithuna: "మిథునం", Karka: "కర్కాటకం",
  Simha: "సింహం", Kanya: "కన్యా", Tula: "తులా", Vrishchika: "వృశ్చికం", Vrischika: "వృశ్చికం",
  Dhanu: "ధనుస్సు", Makara: "మకరం", Kumbha: "కుంభం", Meena: "మీనం",
};

/** Vertical divider between the Daytime (cols 1-6) and Nighttime (cols 7-12) halves
 * in 12hr mode — a heavier line than the regular cell borders so the split is
 * unmistakable at a glance, not just implied by the spanning header above it. */
const DAY_NIGHT_SEPARATOR = "3px solid var(--pg-accent, #b45309)";

/** Full cell grid, every side — matches the reference sheet's fully-ruled table
 * (border-collapse merges adjacent cells' borders into single lines). */
const GRID_BORDER = "1px solid var(--pg-border)";

/** The pivoted table's leading column holds dates, not Rasi names — label it
 * accordingly (the reference sheet uses this exact literal "DATE" heading). */
const PIVOT_DATE_HEADING = "DATE";

/** messages/*.json's "rashi" keys spell Scorpio "Vrischika" (no h); the backend
 * (and RASHI_ORDER above) spells it "Vrishchika" — same mismatch worked around
 * via SIGN_FIX in lib/daily-panchang.ts. */
const RASHI_KEY_FIX: Record<string, string> = { Vrishchika: "Vrischika" };

/** Each row is one Vedic day (sunrise -> next sunrise): 12 columns, but rotated so
 * column 1 is whichever Rasi is actually rising AT SUNRISE that day (`anchorRasiNo`,
 * from the backend's `anchor_rasi_no` — the Sun's own Nirayana Rasi at the sunrise
 * instant, since Udaya Lagna = Surya Rasi by definition: the Sun IS the body rising
 * at sunrise). anchorRasiNo only changes at Sankranti (~monthly); it does NOT vary
 * day-to-day otherwise, which is why the header only needs to be redrawn when it
 * changes block-to-block, not on every row (see toBlocks). */
type PivotRow = {
  dateIso: string; dateLabel: string; anchorRasiNo: number; cells: LagnaPeriod[];
  /** Amanta lunar month + fortnight this date falls in (from /api/v1/daily-panchang,
   * "" if that best-effort fetch didn't resolve — see masaPakshaByDate below). */
  masa: string; paksha: string;
};
type PivotBlock = { anchorRasiNo: number; rows: PivotRow[] };
/** Top-level grouping, above the Sankranti-anchor blocks: one caption per
 * (Masa, Paksha) span (changes roughly every ~15 days at each Paksha boundary,
 * i.e. more often than the ~monthly Sankranti-anchor change), matching the
 * reference sheet's "Chaitra Masa, Shukla Paksha ..." caption per table. */
type MasaPakshaSection = { masa: string; paksha: string; blocks: PivotBlock[] };

/** "2027-04-15" -> "15-Apr" — built straight from the ISO string (no Date/timezone
 * parsing needed; `d` is already the plain calendar date we requested). */
function dateLabelFromIso(iso: string): string {
  const [, m, day] = iso.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${day}-${months[Number(m) - 1]}`;
}

type LagnaDayEntry = {
  periods: LagnaPeriod[];
  anchorRasiNo: number;
};

/** For each requested date, build a PivotRow if its lagna data has loaded. */
function buildPivotRows(
  dates: string[],
  lagnaByDate: Map<string, LagnaDayEntry>,
  masaPakshaByDate: Map<string, { masa: string; paksha: string }>
): PivotRow[] {
  const rows: PivotRow[] = [];
  for (const d of dates) {
    const entry = lagnaByDate.get(d);
    if (!entry) continue;
    const mp = masaPakshaByDate.get(d);
    rows.push({
      dateIso: d,
      dateLabel: dateLabelFromIso(d),
      anchorRasiNo: entry.anchorRasiNo,
      cells: entry.periods,
      masa: mp?.masa ?? "",
      paksha: mp?.paksha ?? "",
    });
  }
  return rows;
}

/** Group consecutive rows sharing the same anchor into blocks — the header is
 * redrawn only when the anchor actually changes (i.e. at a Sankranti), matching
 * the reference layout. */
function toBlocks(rows: PivotRow[]): PivotBlock[] {
  const blocks: PivotBlock[] = [];
  for (const r of rows) {
    const last = blocks[blocks.length - 1];
    if (last && last.anchorRasiNo === r.anchorRasiNo) last.rows.push(r);
    else blocks.push({ anchorRasiNo: r.anchorRasiNo, rows: [r] });
  }
  return blocks;
}

/** Group consecutive rows sharing the same (Masa, Paksha) into top-level sections,
 * each further split into its own Sankranti-anchor blocks. */
function toMasaPakshaSections(rows: PivotRow[]): MasaPakshaSection[] {
  const groups: { masa: string; paksha: string; rows: PivotRow[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last && last.masa === r.masa && last.paksha === r.paksha) last.rows.push(r);
    else groups.push({ masa: r.masa, paksha: r.paksha, rows: [r] });
  }
  return groups.map((g) => ({ masa: g.masa, paksha: g.paksha, blocks: toBlocks(g.rows) }));
}

/** Traditional Telugu Pancangam month names (the standalone noun form, "-ము"
 * ending — e.g. "చైత్రము", not the app-wide Data.masa dictionary's short stem
 * "చైత్ర" used when a separate "మాసం" word follows). Kept local to this caption
 * rather than edited into messages/*.json's shared Data.masa, since that
 * dictionary is also used elsewhere (e.g. the home page calendar) with its own
 * already-reviewed convention this page shouldn't change unasked. */
const MASA_TELUGU_SUFFIXED: Record<string, string> = {
  Chaitra: "చైత్రము", Vaishakha: "వైశాఖము", Jyeshtha: "జ్యేష్ఠము", Ashadha: "ఆషాఢము",
  Shravana: "శ్రావణము", Bhadrapada: "భాద్రపదము", Ashwija: "ఆశ్వయుజము", Ashwayuja: "ఆశ్వయుజము",
  Kartika: "కార్తీకము", Margashira: "మార్గశిరము", Margasira: "మార్గశిరము",
  Pushya: "పుష్యము", Pausha: "పుష్యము", Magha: "మాఘము", Phalguna: "ఫాల్గుణము", Phalguni: "ఫాల్గుణము",
};

/** Traditional Telugu Pancangam term for the waning fortnight is "బహుళ పక్షం",
 * not "కృష్ణ పక్షం" (the Sanskrit/pan-Indian term the shared Data.paksha
 * dictionary uses) — same reasoning as MASA_TELUGU_SUFFIXED above. */
const PAKSHA_TELUGU: Record<string, string> = { Shukla: "శుక్ల పక్షం", Krishna: "బహుళ పక్షం" };

/** "చైత్రము - శుక్ల పక్షం నిరయణ లగ్నాంత కాలములు (గం॥-నిమిషాలు)" — matches the
 * reference sheet's caption. `paksha` arrives as "Shukla Paksha" / "Krishna
 * Paksha" from /api/v1/daily-panchang; strip the trailing word first. */
function masaPakshaCaption(masa: string, paksha: string, te: boolean): string {
  if (!masa || !paksha) return "";
  const pakshaKey = paksha.replace(/\s*Paksha\s*$/i, "");
  if (te) {
    const masaTe = MASA_TELUGU_SUFFIXED[masa] ?? masa;
    const pakshaTe = PAKSHA_TELUGU[pakshaKey] ?? pakshaKey;
    return `${masaTe} - ${pakshaTe} నిరయణ లగ్నాంత కాలములు (గం॥-నిమిషాలు)`;
  }
  return `${masa} Masa, ${pakshaKey} Paksha — Nirayana Lagna-end times (Hours-Minutes)`;
}

/** RASHI_ORDER rotated so index 0 is `anchor` — the header for one block. */
function rotatedHeader(anchor: number): string[] {
  return [...RASHI_ORDER.slice(anchor), ...RASHI_ORDER.slice(0, anchor)];
}

/** ISO date + n days (UTC-anchored at noon to dodge DST edge cases). */
function addDaysIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  dt.setUTCDate(dt.getUTCDate() + n);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function todayIso(): string {
  const d = new Date();
  return d.toISOString().split("T")[0]!;
}

/** UTC ISO instant -> UTC calendar date (YYYY-MM-DD) — used to attribute a period
 * to the single day whose query produced it (periods near midnight are returned by
 * both the day before and after, since each day's window includes a buffer). */
function utcDateOnly(iso: string): string {
  return iso.slice(0, 10);
}

/** UTC ISO instant -> "dd Mon HH:MM:SS" in IST (UTC+5:30) — periods can straddle midnight. */
function toIstDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });
  const timePart = d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  return `${datePart}, ${timePart}`;
}

/** UTC ISO instant -> "HH:MM:SS" in IST, no date (for the single-day long table). */
function toIstTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
}

/** UTC ISO instant -> IST {hour: 0-23, minute}. */
function toIstHM(iso: string): { h: number; m: number } {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24; // en-GB midnight can read "24"
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { h, m };
}

/** One instant, per the selected Vedic-day time format, relative to its row's date
 * (needed only for "24plus": an instant that's landed on the day AFTER the row's
 * own date — i.e. past midnight — gets +24h added instead of wrapping to 00:xx). */
function formatVedicTime(iso: string, format: TimeFormat, rowDateIso: string): string {
  const { h, m } = toIstHM(iso);
  const mm = String(m).padStart(2, "0");
  if (format === "12hr") {
    const h12 = h % 12 || 12;
    return `${h12}:${mm}`;
  }
  const dayOffset = toIstDateIso(iso) === rowDateIso ? 0 : 24;
  return `${h + dayOffset}:${mm}`;
}

/** Pivoted-table cell text for the selected mode: full range, start only, or end only. */
function formatCell(p: LagnaPeriod, mode: CellMode, timeFormat: TimeFormat, rowDateIso: string): string {
  const s = formatVedicTime(p.start_utc, timeFormat, rowDateIso);
  const e = formatVedicTime(p.end_utc, timeFormat, rowDateIso);
  if (mode === "start") return s;
  if (mode === "end") return e;
  return `${s}–${e}`;
}

/** UTC ISO instant -> IST calendar date as YYYY-MM-DD (keys periods to a calendar day). */
function toIstDateIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

import { Suspense } from "react";

export default function LagnaPeriodsPage() {
  return (
    <ErrorBoundary fallbackTitle="Lagna Periods Page Error">
      <Suspense>
        <LagnaPeriodsPageContent />
      </Suspense>
    </ErrorBoundary>
  );
}

function LagnaPeriodsPageContent() {
  const t = useTranslations("Nav");
  const tRashi = useTranslations("Data.rashi");
  const rashiLabel = (name: string) => {
    const key = RASHI_KEY_FIX[name] ?? name;
    return te ? (RASHI_TELUGU[key] || tRashi(key)) : tRashi(key);
  };
  const rashiTeluguLabel = (name: string) => RASHI_TELUGU[RASHI_KEY_FIX[name] ?? name] || name;
  const te = useLocale() === "te";

  // Date range + location are seeded from the URL so they survive a locale switch
  // and are shareable; method/cellMode/timeFormat persist via localStorage below.
  const searchParams = useSearchParams();
  const [dateFrom, setDateFrom] = useState<string>(() => searchParams.get("from") || clampToCoverage(todayIso()));
  const [dateTo, setDateTo] = useState<string>(() => searchParams.get("to") || clampToCoverage(todayIso()));
  const [method, setMethod] = useState<Method>("analytic");
  const [cellMode, setCellMode] = useState<CellMode>("both");
  const [timeFormat, setTimeFormat] = useState<TimeFormat>("24plus");
  const [locationPresetId] = usePanchangLocationId();
  const [sharedCustomLocation] = usePanchangCustomLocation();
  const urlLat = searchParams.get("lat") || "17.0005";
  const urlLon = searchParams.get("lon") || "81.8040";
  const signedCustom = useMemo(() => getSignedCustomCoords(sharedCustomLocation), [sharedCustomLocation]);
  const customLat = signedCustom.lat || urlLat;
  const customLon = signedCustom.lon || urlLon;
  const customName = signedCustom.name;

  // Mirror date range + location into the URL (no navigation) — non-defaults only.
  useUrlFilterSync({
    from: dateFrom,
    to: dateTo,
    loc: locationPresetId,
    lat: locationPresetId === "custom" ? customLat : null,
    lon: locationPresetId === "custom" ? customLon : null,
  });
  const [lagnaByDate, setLagnaByDate] = useState<Map<string, LagnaDayEntry>>(new Map());
  const [masaPakshaByDate, setMasaPakshaByDate] = useState<Map<string, { masa: string; paksha: string }>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fetchWarning, setFetchWarning] = useState("");
  const fetchGenRef = useRef(0);

  // method toggle <-> localStorage (same pattern as the Pātas "source" toggle)
  useEffect(() => {
    try {
      const m = localStorage.getItem("lagna-method");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client hydration from localStorage
      if (m === "analytic" || m === "skyfield") setMethod(m);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("lagna-method", method); } catch { /* ignore */ }
  }, [method]);

  // pivoted-table cell mode <-> localStorage
  useEffect(() => {
    try {
      const c = localStorage.getItem("lagna-cellmode");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client hydration from localStorage
      if (c === "both" || c === "start" || c === "end") setCellMode(c);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("lagna-cellmode", cellMode); } catch { /* ignore */ }
  }, [cellMode]);

  // Vedic-day time format (24+ continuous vs 12hr wrap) <-> localStorage
  useEffect(() => {
    try {
      const f = localStorage.getItem("lagna-timeformat");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client hydration from localStorage
      if (f === "24plus" || f === "12hr") setTimeFormat(f);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("lagna-timeformat", timeFormat); } catch { /* ignore */ }
  }, [timeFormat]);

  const loc = resolvePanchangLocation(locationPresetId, customLat, customLon, customName);
  const dates = useMemo(() => enumerateIsoDates(dateFrom, dateTo), [dateFrom, dateTo]);
  const isMultiDay = dates.length > 1;
  const masaPakshaSections = useMemo(
    () => (isMultiDay ? toMasaPakshaSections(buildPivotRows(dates, lagnaByDate, masaPakshaByDate)) : []),
    [isMultiDay, dates, lagnaByDate, masaPakshaByDate]
  );
  const singleDayPeriods = useMemo(
    () => (isMultiDay ? [] : lagnaByDate.get(dateFrom)?.periods ?? []),
    [isMultiDay, dateFrom, lagnaByDate]
  );

  const rashiHeading = te ? "రాశి" : "Rāśi";
  const hasData = !error && (isMultiDay ? masaPakshaSections.length > 0 : singleDayPeriods.length > 0);
  const exportBaseName = isMultiDay ? `lagna-periods_${dateFrom}_to_${dateTo}` : `lagna-periods_${dateFrom}`;
  const exportTitle = `${t("lagna")} · ${isMultiDay ? `${dateFrom} → ${dateTo}` : dateFrom}`;

  /** Snapshot the currently-shown table (pivoted multi-day OR single-day) as
   * export sections. Called at download-click time so it reflects live state. */
  function buildExportSections(): ExportSection[] {
    if (isMultiDay) {
      return masaPakshaSections.flatMap((section) => {
        const caption = masaPakshaCaption(section.masa, section.paksha, te);
        return section.blocks.map((block, bi) => ({
          title: bi === 0 && caption ? caption : undefined,
          groupHeaders: timeFormat === "12hr"
            ? [
                { label: "", span: 1 },
                { label: te ? "పగటియందు లగ్నాంత కాలములు" : "Daytime", span: 6 },
                { label: te ? "రాత్రి యందు లగ్నాంత కాలములు" : "Nighttime", span: 6 },
              ]
            : undefined,
          headers: [PIVOT_DATE_HEADING, ...rotatedHeader(block.anchorRasiNo).map(rashiTeluguLabel)],
          rows: block.rows.map((row) => [row.dateLabel, ...row.cells.map((p) => formatCell(p, cellMode, timeFormat, row.dateIso))]),
        }));
      });
    }
    return [
      {
        headers: [
          rashiHeading,
          te ? "ప్రారంభం (IST)" : "Start (IST)",
          te ? "అంతం (IST)" : "End (IST)",
          te ? "వ్యవధి" : "Duration",
        ],
        rows: singleDayPeriods.map((p) => [
          rashiTeluguLabel(p.rasi_name),
          toIstDisplay(p.start_utc),
          toIstDisplay(p.end_utc),
          `${Math.floor(p.duration_minutes / 60)}h ${Math.round(p.duration_minutes % 60)}m`,
        ]),
      },
    ];
  }

  useEffect(() => {
    if (!loc) return;
    if (dates.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing derived state when the date range itself is invalid
      setLagnaByDate(new Map());
      setError(te ? "తేదీల పరిధి చెల్లదు." : "Invalid date range.");
      return;
    }
    fetchGenRef.current += 1;
    const gen = fetchGenRef.current;
    setLoading(true);
    setError("");
    setFetchWarning("");
    setLagnaByDate(new Map());
    setMasaPakshaByDate(new Map());

    (async () => {
      const lagnaMap = new Map<string, LagnaDayEntry>();
      const masaPaksha = new Map<string, { masa: string; paksha: string }>();
      let failures = 0;

      let updateScheduled = false;
      const triggerProgressiveUpdate = () => {
        if (updateScheduled || fetchGenRef.current !== gen) return;
        updateScheduled = true;
        setTimeout(() => {
          updateScheduled = false;
          if (fetchGenRef.current !== gen) return;
          setLagnaByDate(new Map(lagnaMap));
          setMasaPakshaByDate(new Map(masaPaksha));
        }, 60);
      };

      let di = 0;
      async function dayWorker() {
        while (di < dates.length) {
          if (fetchGenRef.current !== gen) return;
          const d = dates[di++];
          if (!d) continue;
          const lagnaUrl = `${PANCHANG_API_BASE}/api/v1/lagna?date_str=${d}&method=${method}&lat=${loc!.lat}&lon=${loc!.lon}`;

          let success = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (fetchGenRef.current !== gen) return;
            try {
              const rLagna = await fetch(lagnaUrl);
              if (rLagna && rLagna.ok) {
                const jsonLagna = (await rLagna.json()) as {
                  lagna_periods: LagnaPeriod[];
                  anchor_rasi_no: number | null;
                  masa?: string | null;
                  paksha?: string | null;
                };
                if (jsonLagna.lagna_periods && jsonLagna.lagna_periods.length > 0) {
                  const anchor = jsonLagna.anchor_rasi_no ?? jsonLagna.lagna_periods[0].rasi_no;
                  lagnaMap.set(d, {
                    periods: jsonLagna.lagna_periods.slice(0, 12),
                    anchorRasiNo: anchor,
                  });
                  if (jsonLagna.masa && jsonLagna.paksha) {
                    masaPaksha.set(d, { masa: jsonLagna.masa, paksha: jsonLagna.paksha });
                  }
                  success = true;
                  break;
                }
              }
            } catch {
              // Retry on transient fetch errors
            }
            await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
          }

          if (!success) {
            failures++;
          }
          triggerProgressiveUpdate();
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(MAX_CONCURRENT_FETCHES, dates.length) }, dayWorker)
      );
      if (fetchGenRef.current !== gen) return;
      setLagnaByDate(new Map(lagnaMap));
      setMasaPakshaByDate(new Map(masaPaksha));
      if (failures > 0) {
        setFetchWarning(
          te ? `${failures} రోజుల డేటా లోడ్ కాలేదు.` : `${failures} day(s) failed to load.`
        );
      }
      setLoading(false);
    })();
  }, [dates, method, loc?.lat, loc?.lon, isMultiDay]);

  return (
    <>
      <TopNav />
      <PageHeader
        category="astronomy"
        activeKey="lagna"
        titleTe="లగ్న కాలములు"
        titleEn="Ascendant (Lagna) Periods"
        subtitleTe="ఎంచుకున్న ప్రాంతంలో ప్రతి రాశి లగ్నంగా ఎంతసేపు ఉంటుందో నిరూపించే సమగ్ర ఖగోళ గణన (IST)"
        subtitleEn="Duration of each Zodiac Sign holding the Ascendant (Lagna) at the observer location"
        actions={
          hasData ? (
            <DownloadMenu getSections={buildExportSections} baseName={exportBaseName} title={exportTitle} />
          ) : undefined
        }
      />
      <main className="pg-page-shell">
        <section className="pg-main-card">
        

        <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", marginBottom: "1.25rem" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <span className="data-label">{te ? "నుండి తేదీ" : "From date"}</span>
            <input
              type="date"
              className="date-picker"
              value={dateFrom}
              min={COVERAGE_MIN}
              max={COVERAGE_MAX}
              onChange={(e) => {
                const v = clampToCoverage(e.target.value);
                setDateFrom(v);
                if (v > dateTo) setDateTo(v);
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <span className="data-label">{te ? "వరకు తేదీ" : "To date"}</span>
            <input
              type="date"
              className="date-picker"
              value={dateTo}
              min={COVERAGE_MIN}
              max={COVERAGE_MAX}
              onChange={(e) => {
                const v = clampToCoverage(e.target.value);
                setDateTo(v);
                if (v < dateFrom) setDateFrom(v);
              }}
            />
          </label>

          <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
            <legend className="data-label" style={{ marginBottom: "0.35rem" }}>
              {te ? "గణన పద్ధతి" : "Method"}
            </legend>
            <div style={{ display: "flex", gap: "1rem" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <input type="radio" name="lagna-method" checked={method === "analytic"} onChange={() => setMethod("analytic")} />
                {te ? "విశ్లేషణాత్మకం" : "Analytic"}
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <input type="radio" name="lagna-method" checked={method === "skyfield"} onChange={() => setMethod("skyfield")} />
                Skyfield
              </label>
            </div>
          </fieldset>

          {isMultiDay && (
            <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
              <legend className="data-label" style={{ marginBottom: "0.35rem" }}>
                {te ? "సమయం చూపు" : "Show time"}
              </legend>
              <div style={{ display: "flex", gap: "1rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <input type="radio" name="lagna-cellmode" checked={cellMode === "both"} onChange={() => setCellMode("both")} />
                  {te ? "ప్రారంభం - ముగింపు" : "Start – End"}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <input type="radio" name="lagna-cellmode" checked={cellMode === "start"} onChange={() => setCellMode("start")} />
                  {te ? "ప్రారంభం మాత్రమే" : "Only Start"}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <input type="radio" name="lagna-cellmode" checked={cellMode === "end"} onChange={() => setCellMode("end")} />
                  {te ? "ముగింపు మాత్రమే" : "Only End"}
                </label>
              </div>
            </fieldset>
          )}

          {isMultiDay && (
            <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
              <legend className="data-label" style={{ marginBottom: "0.35rem" }}>
                {te ? "దిన ఆకృతి" : "Day format"}
              </legend>
              <div style={{ display: "flex", gap: "1rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <input type="radio" name="lagna-timeformat" checked={timeFormat === "24plus"} onChange={() => setTimeFormat("24plus")} />
                  {te ? "వేదిక దినం (24+)" : "Vedic day (24+)"}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <input type="radio" name="lagna-timeformat" checked={timeFormat === "12hr"} onChange={() => setTimeFormat("12hr")} />
                  {te ? "వేదిక దినం (12 గం.)" : "Vedic day (12hr)"}
                </label>
              </div>
            </fieldset>
          )}
        </div>

        {loading && (
          <p style={{ fontStyle: "italic", opacity: 0.85, margin: "0.5rem 0" }}>
            {te
              ? isMultiDay
                ? `డేటా లోడ్ అవుతోంది… (${lagnaByDate.size} / ${dates.length} రోజులు)`
                : "డేటా లోడ్ అవుతోంది…"
              : isMultiDay
                ? `Loading data… (${lagnaByDate.size} / ${dates.length} days)`
                : "Loading data…"}
          </p>
        )}
        {error && <p style={{ color: "#e0554a" }}>{te ? "లోపం" : "Error"}: {error}</p>}
        {fetchWarning && !error && <p style={{ color: "#e0902b" }}>{fetchWarning}</p>}

        {hasData && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem", position: "relative", zIndex: 30 }}>
            <DownloadMenu getSections={buildExportSections} baseName={exportBaseName} title={exportTitle} />
          </div>
        )}

        {!error && isMultiDay && masaPakshaSections.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.74rem", tableLayout: "fixed" }}>
              <tbody>
                {masaPakshaSections.map((section, si) => (
                  <Fragment key={si}>
                    {masaPakshaCaption(section.masa, section.paksha, te) && (
                      <tr>
                        <th colSpan={13} style={{
                          padding: "0.5rem 0.3rem", textAlign: "center", fontWeight: 700, fontSize: "0.85rem",
                          background: "var(--pg-surface-2)", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: GRID_BORDER,
                        }}>
                          {masaPakshaCaption(section.masa, section.paksha, te)}
                        </th>
                      </tr>
                    )}
                    {timeFormat === "12hr" && (
                      <tr style={{ textAlign: "left" }}>
                        <th style={{ padding: "0.35rem 0.3rem", background: "var(--pg-surface-2)", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: GRID_BORDER }} />
                        <th colSpan={6} style={{
                          padding: "0.35rem 0.3rem", textAlign: "center", fontWeight: 700, fontSize: "0.8rem",
                          background: "var(--pg-surface-2)", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: DAY_NIGHT_SEPARATOR,
                        }}>
                          {te ? "పగటియందు లగ్నాంత కాలములు" : "Daytime"}
                        </th>
                        <th colSpan={6} style={{
                          padding: "0.35rem 0.3rem", textAlign: "center", fontWeight: 700, fontSize: "0.8rem",
                          background: "var(--pg-surface-2)", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: GRID_BORDER,
                        }}>
                          {te ? "రాత్రి యందు లగ్నాంత కాలములు" : "Nighttime"}
                        </th>
                      </tr>
                    )}
                    {section.blocks.map((block, bi) => (
                  <Fragment key={bi}>
                    <tr style={{ textAlign: "left" }}>
                      <th style={{ padding: "0.3rem 0.3rem", width: "5.5%", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: GRID_BORDER }}>{PIVOT_DATE_HEADING}</th>
                      {rotatedHeader(block.anchorRasiNo).map((name, ci) => (
                        <th key={ci} style={{
                          padding: "0.3rem 0.3rem", whiteSpace: "nowrap",
                          borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER,
                          borderRight: timeFormat === "12hr" && ci === 5 ? DAY_NIGHT_SEPARATOR : GRID_BORDER,
                        }}>{rashiLabel(name)}</th>
                      ))}
                    </tr>
                    {block.rows.map((row, i) => (
                      <tr key={i}>
                        <td style={{ padding: "0.3rem 0.3rem", fontWeight: 600, whiteSpace: "nowrap", borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER, borderRight: GRID_BORDER }}>{row.dateLabel}</td>
                        {row.cells.map((p, ci) => (
                          <td key={ci} style={{
                            padding: "0.3rem 0.3rem", whiteSpace: "nowrap",
                            borderTop: GRID_BORDER, borderBottom: GRID_BORDER, borderLeft: GRID_BORDER,
                            borderRight: timeFormat === "12hr" && ci === 5 ? DAY_NIGHT_SEPARATOR : GRID_BORDER,
                          }}>
                            {formatCell(p, cellMode, timeFormat, row.dateIso)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!error && !isMultiDay && singleDayPeriods.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid currentColor" }}>
                  <th style={{ padding: "0.4rem 0.6rem" }}>{te ? "రాశి" : "Rāśi"}</th>
                  <th style={{ padding: "0.4rem 0.6rem" }}>{te ? "ప్రారంభం (IST)" : "Start (IST)"}</th>
                  <th style={{ padding: "0.4rem 0.6rem" }}>{te ? "అంతం (IST)" : "End (IST)"}</th>
                  <th style={{ padding: "0.4rem 0.6rem" }}>{te ? "వ్యవధి" : "Duration"}</th>
                </tr>
              </thead>
              <tbody>
                {singleDayPeriods.map((p, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid rgba(128,128,128,0.25)" }}>
                    <td style={{ padding: "0.4rem 0.6rem", fontWeight: 600 }}>{rashiLabel(p.rasi_name)}</td>
                    <td style={{ padding: "0.4rem 0.6rem" }}>{toIstDisplay(p.start_utc)}</td>
                    <td style={{ padding: "0.4rem 0.6rem" }}>{toIstDisplay(p.end_utc)}</td>
                    <td style={{ padding: "0.4rem 0.6rem" }}>
                      {Math.floor(p.duration_minutes / 60)}h {Math.round(p.duration_minutes % 60)}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </section>
      </main>
    </>
  );
}
