"use client";

import { useEffect, useMemo, useRef, useState, Fragment } from "react";
import { useI18n, useLocale, useTranslations } from "@/lib/i18n";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { TopNav, NAV_CATEGORIES } from "./TopNav";

export type FontSizeScale = "normal" | "large" | "xlarge";
import { useNumeralMap, setNumeralPref, makeDigits, type Numerals, type NumeralMap, type NumeralSection } from "@/lib/useNumerals";
import { PANCHANG_LOCATION_PRESETS, dailyPanchangSearchParams } from "@/lib/location-presets";
import { usePanchangCustomLocation, usePanchangLocationId } from "@/lib/usePanchangLocation";
import { useDataName } from "@/lib/useDataName";
import { COVERAGE_MIN, COVERAGE_MAX, clampToCoverage } from "@/lib/coverage";
import { KundaliChart } from "./KundaliChart";
import { PrintedLayoutView } from "./PrintedLayoutView";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import {
  type Bilingual, type Clock, type DayData, type Limb, type PataPhase, type Range, type TransitRow, type PanchangView,
} from "@/lib/panchang-view";
import { fetchDailyPanchang, clockToMinutes } from "@/lib/daily-panchang";
import {
  doesOwnWindowWrapNextSunrise,
  doesWindowStraddleNextSunrise,
  formatLimbPrimaryLabel,
  limbDurationGhati,
  partitionOwnEvents,
} from "@/lib/limb-format";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { resolveFestivalsForDay } from "@/lib/resolve-festivals";
import { FestivalCatalogView } from "./FestivalCatalogView";

/* ─────────────────────────────────────────────────────────────
   Panchāngam app — structure & flow ported from the finalized
   design mock (panchangam-bc.html). All colors come from CSS
   variables (--pg-*) so the Settings theme switch recolors the
   whole UI between "paper" (HTML version) and "dark" (glass).
   Data is REAL: fetched per date+location from the backend
   (which parses the Docs/Data ephemeris files) via fetchDailyPanchang().
   ───────────────────────────────────────────────────────────── */

type Screen = "home" | "daily" | "calendar" | "printed" | "settings";
type Lang = "en" | "te" | "te-en";
type Unit = "ghati" | "clock";
type Theme = "paper" | "dark";
type Font = "default" | "serif" | "sans" | "inter" | "telugu";

/* ── real-date helpers (all noon-anchored to dodge DST) ── */
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDaysIso = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days); return isoOf(d); };
const addMonthsIso = (iso: string, months: number) => {
  const d = new Date(`${iso}T12:00:00`);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, max));
  return isoOf(d);
};
/** Default view date: first 29th inside the pilot window (rich sample day). */
const DEFAULT_DATE = "2027-04-29";

/** Rāśi (sidereal sign) English → Telugu, for the transit table. */

const FONT_STACK: Record<Font, string> = {
  default: "var(--pg-font)",
  serif: "var(--font-spectral), var(--font-noto-telugu), Georgia, serif",
  sans: "var(--font-space-grotesk), var(--font-noto-telugu), system-ui, sans-serif",
  inter: "var(--font-inter), var(--font-noto-telugu), system-ui, sans-serif",
  telugu: "var(--font-noto-telugu), Georgia, serif",
};

type Labels = {
  home: string; daily: string; calendar: string; settings: string;
  transitsNav: string; tableNav: string; patasNav: string;
  tithi: string; weekday: string; nakshatra: string;
  pada: string; yoga: string; karana: string;
  varjyam: string; amrita: string;
  dina: string; ravi: string;
  durmuhurtam: string; graha: string;
  sparsha: string; madhya: string; moksha: string;
  sunrise: string; sunset: string;
  masa: string; paksha: string; ayana: string; ritu: string;
  samvatsara: string; shaka: string; hijri: string; fasali: string;
  transit: string;
  sayana: string; nirayana: string;
  planet: string; today: string; openDaily: string;
  prevDay: string; nextDay: string; viewCheck: string; viewDetailed: string;
  kundaliHeading: string; limbsTimingsHeading: string; noCrossingsToday: string;
  timelineShow: string; timelineHide: string;
  primaryUnit: string; language: string; location: string;
  ghati: string; clock: string; both: string; then: string; next: string; filter: string; gowri: string; // both kept for timeline card toggle
  ayanamsa: string; pickTitle: string; dateLbl: string;
  tapDate: string;
  timeline: string; details: string;
  theme: string; paper: string;
  dark: string;
  font: string; fontDefault: string; fontTelugu: string;
  showSecondary: string;
  on: string; off: string;
  prefsTitle: string;
  numerals: string;
  secTraditional: string; secClock: string; secCalendar: string; secDates: string;
};

function buildLabels(t: ReturnType<typeof useTranslations>): Labels {
  return {
    home: t("home"), daily: t("daily"),
    calendar: t("calendar"), settings: t("settings"),
    transitsNav: t("transitsNav"), tableNav: t("tableNav"), patasNav: t("patasNav"),
    tithi: t("tithi"), weekday: t("weekday"), nakshatra: t("nakshatra"),
    pada: t("pada"), yoga: t("yoga"), karana: t("karana"),
    varjyam: t("varjyam"), amrita: t("amrita"),
    dina: t("dina"), ravi: t("ravi"),
    durmuhurtam: t("durmuhurtam"), graha: t("graha"),
    sparsha: t("sparsha"), madhya: t("madhya"), moksha: t("moksha"),
    sunrise: t("sunrise"), sunset: t("sunset"),
    masa: t("masa"), paksha: t("paksha"), ayana: t("ayana"), ritu: t("ritu"),
    samvatsara: t("samvatsara"), shaka: t("shaka"), hijri: t("hijri"), fasali: t("fasali"),
    transit: t("transit"),
    sayana: t("sayana"), nirayana: t("nirayana"),
    planet: t("planet"), today: t("today"), openDaily: t("openDaily"),
    prevDay: t("prevDay"), nextDay: t("nextDay"), viewCheck: t("viewCheck"), viewDetailed: t("viewDetailed"),
    kundaliHeading: t("kundaliHeading"), limbsTimingsHeading: t("limbsTimingsHeading"),
    noCrossingsToday: t("noCrossingsToday"), timelineShow: t("timelineShow"), timelineHide: t("timelineHide"),
    primaryUnit: t("primaryUnit"), language: t("language"), location: t("location"),
    ghati: t("ghati"), clock: t("clock"), both: t("both"), then: t("then"), next: t("next"), filter: t("filter"), gowri: t("gowri"),
    ayanamsa: t("ayanamsa"), pickTitle: t("pickTitle"), dateLbl: t("dateLbl"),
    tapDate: t("tapDate"),
    timeline: t("timeline"), details: t("details"),
    theme: t("theme"), paper: t("settingsPanel.themePaper"),
    dark: t("settingsPanel.themeDark"),
    font: t("font"), fontDefault: t("settingsPanel.fontDefault"), fontTelugu: t("settingsPanel.fontTelugu"),
    showSecondary: t("showSecondary"),
    on: t("on"), off: t("off"),
    prefsTitle: t("prefsTitle"),
    numerals: t("numerals"),
    secTraditional: t("settingsPanel.secTraditional"), secClock: t("settingsPanel.secClock"),
    secCalendar: t("settingsPanel.secCalendar"), secDates: t("settingsPanel.secDates"),
  };
}

export function PanchangApp() {
  const { lang, setLang } = useI18n();
  const t = useTranslations("App");
  const numerals = useNumeralMap();
  const dig = makeDigits(numerals);
  const router = useRouter();
  const sp = useSearchParams();
  const screen: Screen = (sp.get("s") as Screen) || "daily";
  const goScreen = (s: Screen) => router.replace(s === "daily" ? "/" : `/?s=${s}`);
  const [unit, setUnit] = useState<Unit>("clock");
  // theme is persisted; layout sets data-theme from localStorage before paint
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document !== "undefined"
      ? (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "paper")
      : "paper",
  );
  const [font, setFont] = useState<Font>(() =>
    typeof document !== "undefined"
      ? ((document.documentElement.getAttribute("data-font") as Font) ?? "default")
      : "default",
  );
  const [fontSize, setFontSize] = useState<FontSizeScale>(() =>
    typeof document !== "undefined"
      ? ((document.documentElement.getAttribute("data-font-size") as FontSizeScale) || "normal")
      : "normal",
  );
  const [showSecondary, setShowSecondary] = useState(true);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [degMode, setDegMode] = useState<"full" | "rasi">("full");
  const [dailyLayout, setDailyLayout] = useState<"check" | "detailed">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-daily-layout");
        if (saved === "detailed" || saved === "check") return saved;
      } catch { /* ignore */ }
    }
    return "check";
  });
  const [showCheckTimeline, setShowCheckTimeline] = useState(false);
  const [eventOrderMode, setEventOrderMode] = useState<"chronological" | "grouped">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-event-order-mode");
        if (saved === "grouped" || saved === "chronological") return saved;
      } catch { /* ignore */ }
    }
    return "chronological";
  });
  const switchEventOrderMode = (next: "chronological" | "grouped") => {
    setEventOrderMode(next);
    try { localStorage.setItem("pg-event-order-mode", next); } catch { /* ignore */ }
  };
  const switchDailyLayout = (next: "check" | "detailed") => {
    setDailyLayout(next);
    try { localStorage.setItem("pg-daily-layout", next); } catch { /* ignore */ }
  };
  const viewCacheRef = useRef<Map<string, PanchangView>>(new Map());
  const [dateIso, setDateIso] = useState(DEFAULT_DATE);
  const [todayIso, setTodayIso] = useState<string | null>(null);
  // On mount (client only, avoids SSR hydration mismatch): resolve the real
  // current date and open on it, clamped into the pilot window.
  useEffect(() => {
    const today = isoOf(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- real "today" is client-only, resolved post-mount to avoid an SSR hydration mismatch
    setTodayIso(today);
    setDateIso(clampToCoverage(today));
  }, []);

  useEffect(() => {
    const handleLocationMenu = (event: Event) => {
      setLocationMenuOpen((event as CustomEvent<{ open: boolean }>).detail.open);
    };
    window.addEventListener("pg-location-menu", handleLocationMenu);
    return () => window.removeEventListener("pg-location-menu", handleLocationMenu);
  }, []);

  useEffect(() => {
    try {
      const th = localStorage.getItem("pg-theme");
      const active = th === "dark" ? "dark" : "paper";
      document.documentElement.setAttribute("data-theme", active);
      setTheme(active);
      const f = localStorage.getItem("pg-font");
      if (f && f !== "default") { document.documentElement.setAttribute("data-font", f); setFont(f as Font); }
      const fs = localStorage.getItem("pg-font-size") as FontSizeScale;
      if (fs && ["normal", "large", "xlarge"].includes(fs)) {
        document.documentElement.setAttribute("data-font-size", fs);
        setFontSize(fs);
      }
    } catch { /* ignore */ }
  }, [lang]);

  useEffect(() => {
    const handleThemeChange = () => {
      const current = document.documentElement.getAttribute("data-theme");
      setTheme(current === "dark" ? "dark" : "paper");
    };
    const handleFontScaleChange = () => {
      const cur = (document.documentElement.getAttribute("data-font-size") as FontSizeScale) || "normal";
      setFontSize(["normal", "large", "xlarge"].includes(cur) ? cur : "normal");
    };
    window.addEventListener("pg-theme-change", handleThemeChange);
    window.addEventListener("pg-font-size-change", handleFontScaleChange);
    return () => {
      window.removeEventListener("pg-theme-change", handleThemeChange);
      window.removeEventListener("pg-font-size-change", handleFontScaleChange);
    };
  }, []);

  const setDate = (iso: string) => { if (iso) setDateIso(iso); };
  const shiftDay = (delta: number) => setDateIso((iso) => addDaysIso(iso, delta));
  const shiftMonth = (delta: number) => setDateIso((iso) => addMonthsIso(iso, delta));
  const shiftYear = (delta: number) => setDateIso((iso) => addMonthsIso(iso, delta * 12));

  useEffect(() => {
    const handleDateShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, select, textarea, button, a, [contenteditable='true']")) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        shiftDay(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        shiftDay(1);
      } else if (event.code === "PageUp") {
        event.preventDefault();
        event.shiftKey ? shiftYear(-1) : shiftMonth(-1);
      } else if (event.code === "PageDown") {
        event.preventDefault();
        event.shiftKey ? shiftYear(1) : shiftMonth(1);
      }
    };

    window.addEventListener("keydown", handleDateShortcut, true);
    return () => window.removeEventListener("keydown", handleDateShortcut, true);
  }, []);
  const [loc, setLoc] = usePanchangLocationId();   // shared across all tabs
  const [customLocation] = usePanchangCustomLocation();
  const dn = useDataName();
  // localized place label (Telugu via Data.place, English preset name otherwise)
  const placeLabel = (id: string) => {
    if (id === "custom") return customLocation.name || t("location");
    const p = PANCHANG_LOCATION_PRESETS.find((x) => x.id === id);
    const tr = dn("place", id);
    return tr && tr !== id ? tr : (p?.name ?? id);
  };

  function applyTheme(t: Theme) {
    setTheme(t);
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("pg-theme", t); } catch { /* ignore */ }
    window.dispatchEvent(new Event("pg-theme-change"));
  }
  function applyFont(f: Font) {
    setFont(f);
    const el = document.documentElement;
    if (f === "default") el.removeAttribute("data-font");
    else el.setAttribute("data-font", f);
    try { localStorage.setItem("pg-font", f); } catch { /* ignore */ }
  }
  function applyFontSize(scale: FontSizeScale) {
    setFontSize(scale);
    document.documentElement.setAttribute("data-font-size", scale);
    try { localStorage.setItem("pg-font-size", scale); } catch { /* ignore */ }
    window.dispatchEvent(new Event("pg-font-size-change"));
  }
  const applyLang = (l: Lang) => setLang(l);
  const applyUnit = setUnit;

  const te = lang === "te";
  const L = buildLabels(t);
  // Single derivation seam — real data fetched from the backend (which parses
  // the raw ephemeris files in Docs/Data). No sample/mock fallback.
  const presetLocInfo = PANCHANG_LOCATION_PRESETS.find((p) => p.id === loc) ?? PANCHANG_LOCATION_PRESETS[0];
  const locInfo = loc === "custom" && Number.isFinite(Number(customLocation.lat)) && Number.isFinite(Number(customLocation.lon))
    ? { name: customLocation.name || "Custom location", lat: (customLocation.latDir === "S" ? -1 : 1) * Number(customLocation.lat), lon: (customLocation.lonDir === "W" ? -1 : 1) * Number(customLocation.lon) }
    : presetLocInfo;
  const [view, setView] = useState<PanchangView | null>(null);
  // previous day's view — a muhūrta window that straddles sunrise shows its start on
  // its own day (→) and its śeṣam (remainder) on the NEXT day, which needs yesterday's data.
  const [prevView, setPrevView] = useState<PanchangView | null>(null);
  const [dataError, setDataError] = useState<"" | "nodata" | "network">("");
  useEffect(() => {
    const resolved = { lat: locInfo.lat, lon: locInfo.lon, location_name: locInfo.name };
    const mkInput = (date: string) => ({ date, lat: locInfo.lat, lng: locInfo.lon, settings: { sunriseModel: "disc-center" as const, ayanamsa: "mean" as const } });
    const cacheKey = (iso: string) => `${iso}|${locInfo.lat}|${locInfo.lon}|${locInfo.name}|${lang}`;
    const cachePut = (iso: string, val: PanchangView) => {
      const m = viewCacheRef.current;
      const k = cacheKey(iso);
      if (m.has(k)) m.delete(k);
      m.set(k, val);
      if (m.size > 90) {
        const oldest = m.keys().next().value;
        if (oldest !== undefined) m.delete(oldest);
      }
    };
    const ac = new AbortController();
    const prevIso = addDaysIso(dateIso, -1);
    const nextIso = addDaysIso(dateIso, 1);

    const cachedCur = viewCacheRef.current.get(cacheKey(dateIso));
    const cachedPrev = viewCacheRef.current.get(cacheKey(prevIso));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears any stale error and hydrates instantly from cache when stepping days
    setDataError("");
    if (cachedCur) setView(cachedCur);
    if (cachedPrev) setPrevView(cachedPrev);

    const loadOne = (iso: string, onOk: (v: PanchangView | null) => void, onErr?: (e: unknown) => void) => {
      const hit = viewCacheRef.current.get(cacheKey(iso));
      if (hit) {
        onOk(hit);
        return Promise.resolve();
      }
      return fetchDailyPanchang(mkInput(iso), resolved, dn, ac.signal)
        .then((v) => {
          if (ac.signal.aborted) return;
          if (v) cachePut(iso, v);
          onOk(v);
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          onErr?.(e);
        });
    };

    void loadOne(
      dateIso,
      (v) => {
        if (v) { setView(v); setDataError(""); }
        else { setView(null); setDataError("nodata"); }
      },
      () => setDataError("network"),
    ).then(() => {
      if (ac.signal.aborted) return;
      // Prefetch tomorrow in the background so Next Day renders instantaneously
      if (nextIso <= COVERAGE_MAX && !viewCacheRef.current.has(cacheKey(nextIso))) {
        void fetchDailyPanchang(mkInput(nextIso), resolved, dn, ac.signal)
          .then((nv) => { if (!ac.signal.aborted && nv) cachePut(nextIso, nv); })
          .catch(() => {});
      }
    });

    void loadOne(prevIso, (pv) => setPrevView(pv));

    return () => ac.abort();
  }, [dateIso, locInfo.lat, locInfo.lon, locInfo.name, dn, lang]);
  const d = view?.day;
  const b = view?.band;
  const prevDay = prevView?.day ?? null;
  // real day-of-month / month / weekday derived from the picked date
  const dateObj = new Date(`${dateIso}T12:00:00`);
  const dayNum = dateObj.getDate();
  const yearNum = dateObj.getFullYear();
  // "Today" highlight only when the picked date IS the real current date (which,
  // for now, falls outside the 2027–28 pilot window, so it simply won't show).
  const isToday = dateIso === todayIso;

  // ── formatting helpers (locale wall: applied only here) ──
  // Section-aware digit helpers (locale wall: numeral system applied only here).
  const trad = (s: string | number) => dig(s, "traditional");
  const cal = (s: string | number) => dig(s, "calendar");
  const dat = (s: string | number) => dig(s, "dates");
  // o.te holds the active localized display for te / te-en; o.en holds English.
  const locOf = (o: Bilingual) => {
    if (!o) return "";
    if (lang === "en") return o.en || o.te;
    return o.te || o.en;
  };
  // ghaṭi unit label — Telugu "ఘ", English "gh"
  const ghU = te ? "ఘ" : "gh";
  // Telugu keeps the period prefix (ఉ/సా/…); other locales use AM/PM with a colon.
  // AM/PM is derived by inverting the prefix scheme (ప & రా straddle noon/midnight).
  const isPM = (p: string, t: string) => clockToMinutes(p, t) >= 720;
  const clk = (v: string) => dig(v, "clock").replace(".", te ? "." : ":");
  const fmtC = (c: Clock | null) => (c == null ? null : te ? `${c.p} ${clk(c.t)}` : `${clk(c.t)} ${isPM(c.p, c.t) ? "PM" : "AM"}`);
  const fmtRange = (r: Range | null) => {
    if (r == null) return null;
    const toP = r.toP || r.p;
    if (te) return `${r.p} ${clk(r.from)}–${toP === r.p ? clk(r.to) : `${toP} ${clk(r.to)}`}`;
    const ap = (p: string, t: string) => (isPM(p, t) ? "PM" : "AM");
    return ap(r.p, r.from) === ap(toP, r.to) ? `${clk(r.from)}–${clk(r.to)} ${ap(r.p, r.from)}` : `${clk(r.from)} ${ap(r.p, r.from)}–${clk(r.to)} ${ap(toP, r.to)}`;
  };
  // derive the gaḍiya range for a clock window (amṛta/varjya/durmuhūrta carry clock only) — measured from sunrise
  const rangeToGhati = (r: Range | null): string | null => {
    if (r == null || !d) return null;
    const srM = clockToMinutes(d.sunrise.p, d.sunrise.t);
    const toG = (t: string, p: string) => {
      const g = ((clockToMinutes(p, t) - srM + 1440) % 1440) / 24;
      let gh = Math.floor(g), vv = Math.round((g - gh) * 60);
      if (vv === 60) { gh++; vv = 0; }
      return trad(`${gh}.${String(vv).padStart(2, "0")}`);
    };
    return `${toG(r.from, r.p)}–${toG(r.to, r.toP || r.p)}`;
  };
  // Does a window straddle this day's next sunrise?
  const winWraps = (r: Range): boolean => {
    if (!d) return false;
    const srM = clockToMinutes(d.sunrise.p, d.sunrise.t);
    return doesOwnWindowWrapNextSunrise(
      clockToMinutes(r.p, r.from),
      clockToMinutes(r.toP || r.p, r.to),
      srM,
    );
  };
  // Ledger formatter for a day's OWN window: a straddling one shows the START "→"
  // (it runs to the vedic-day end); the śeṣam is shown on the NEXT day (see fmtWinPrev).
  const fmtWin = (r: Range | null): { primary: string | null; secondary: string | null } => {
    if (r == null || !d) return { primary: null, secondary: null };
    if (r.from === "—") return { primary: "—", secondary: null };
    if (winWraps(r)) {
      const startClock = te ? `${r.p} ${clk(r.from)}` : `${clk(r.from)} ${isPM(r.p, r.from) ? "PM" : "AM"}`;
      const startG = (rangeToGhati(r) || "").split("–")[0] || "";
      return { primary: `${startClock} →`, secondary: startG ? `${startG} →` : null };
    }
    return { primary: fmtRange(r), secondary: rangeToGhati(r) };
  };
  // yesterday's straddling window → its śeṣam (remainder) belongs to today
  const fmtWinPrev = (
    r: Range | null | undefined,
    assumeShesha = false,
  ): { primary: string; secondary: string | null } | null => {
    if (r == null || !d || r.from === "—") return null;
    const todaySrM = clockToMinutes(d.sunrise.p, d.sunrise.t);
    const startM = clockToMinutes(r.p, r.from);
    const endM = clockToMinutes(r.toP || r.p, r.to);
    const wraps = prevDay
      ? doesWindowStraddleNextSunrise(startM, endM, clockToMinutes(prevDay.sunrise.p, prevDay.sunrise.t), todaySrM)
      : assumeShesha;
    if (!wraps) return null;
    const toP = r.toP || r.p;
    const endClock = te ? `${toP} ${clk(r.to)}` : `${clk(r.to)} ${isPM(toP, r.to) ? "PM" : "AM"}`;
    const endG = (rangeToGhati(r) || "").split("–")[1] || "";
    return { primary: `${te ? "శే" : "rem"} ${endClock}`, secondary: endG ? `${te ? "శే" : "rem"} ${endG}` : null };
  };
  const ghatiNum = (g: string | null) => {
    if (g == null) return null;
    const p = String(g).split(".");
    return Number(p[0]) + (p[1] ? Number(p[1]) / 60 : 0);
  };
  const pair = (s: { ghati: string | null; clock: Clock | null; is_ahoratram?: boolean }) => {
    if (s.is_ahoratram) {
      return { primary: formatLimbPrimaryLabel({ primary: null, isAhoratram: true, te }), secondary: null, pg: false, secPg: false };
    }
    const g = s.ghati == null ? null : trad(s.ghati);
    const c = fmtC(s.clock);
    let primary: string | null, secondary: string | null, pg: boolean, secPg: boolean;
    // pg → the primary value is a ghaṭi (gets a "gh" tag); secPg → the secondary is a ghaṭi.
    if (unit === "clock") { primary = c || g; secondary = c ? g : null; pg = !c && !!g; secPg = !!c && !!g; }
    else { primary = g || c; secondary = g ? c : null; pg = !!g; secPg = false; }
    // an open-ended aṅga (no end within the day) has no time → show just the name with no trailing label
    return { primary: formatLimbPrimaryLabel({ primary, isAhoratram: false, te }), secondary: showSecondary ? secondary : null, pg, secPg };
  };

  // ── derived display values (real date via locale formatting) ──
  const localeTag = lang === "te" ? "te-IN" : "en-GB";
  const monthName = dateObj.toLocaleDateString(localeTag, { month: "long" });
  const weekday = lang === "te"
    ? dateObj.toLocaleDateString("te-IN", { weekday: "long" })
    : lang === "te-en"
      ? (dn("vara", dateObj.toLocaleDateString("en-US", { weekday: "long" })) || dateObj.toLocaleDateString("en-GB", { weekday: "long" }))
      : dateObj.toLocaleDateString("en-GB", { weekday: "long" });
  const dateLine = `${weekday} · ${dat(dayNum)} ${monthName} ${dat(yearNum)}`;
  const pickerDate = `${dat(dayNum)} ${monthName} ${dat(yearNum)}`;
  const shakaLine = `${L.shaka} ${cal(dayNum)}`;
  const locName = placeLabel(loc);
  const method = t("methodLine", { place: locName });
  // transit rows (graha positions) — rendered on the Daily screen
  const sgn = (n: string) => dn("rashi", n) || n;
  // rāśi-bhāga toggle: "full" shows absolute ecliptic longitude (347°02'25");
  // "rasi" shows the degree WITHIN the sign (bhāga·liptā·viliptā), e.g. 17°02'25".
  const withinSign = (dms: string) => { const m = dms.match(/^(\d+)(.*)$/); return m ? `${parseInt(m[1], 10) % 30}${m[2]}` : dms; };
  const degShown = (dms: string) => (degMode === "rasi" ? withinSign(dms) : dms);
  // sign + degree, dropping a missing degree (e.g. Chandra from TNY has rāśi only)
  const cell = (sign: string, deg: string) => {
    const s = sign ? sgn(sign) : "";
    const d = deg && deg !== "—" ? dat(degShown(deg)) : "";
    return `${s} ${d}`.trim() || "—";
  };
  const transitRows = (view?.transit ?? []).map((tr) => ({
    planet: locOf(tr.planet),
    sayana: tr.available ? cell(tr.sayanaSign, tr.sayanaDeg) : "—",
    nirayana: tr.available ? cell(tr.nirayanaSign, tr.nirayanaDeg) : "—",
    retro: tr.retro,
    available: tr.available,
  }));
  const ayanamsaTxt = view ? dat(view.ayanamsa) : "";
  const transitColHead: React.CSSProperties = { padding: "6px 12px", fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".08em", color: "var(--pg-muted)", fontWeight: 700 };

  // ── shared style atoms ──
  const seg = (active: boolean): React.CSSProperties => ({
    padding: "7px 13px",
    border: `1px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
    background: active ? "var(--pg-accent)" : "var(--pg-surface-2)",
    color: active ? "var(--pg-on-accent)" : "var(--pg-muted)",
    fontSize: "0.8125rem", fontWeight: 600, cursor: "pointer", marginLeft: -1, fontFamily: "inherit",
  });
  const lbl: React.CSSProperties = { fontSize: "0.625rem", textTransform: "uppercase", letterSpacing: ".12em", color: "var(--pg-faint)" };
  if (screen === "printed") {
    return <PrintedLayoutView />;
  }

  const isCheckMode = screen === "daily" && dailyLayout === "check";
  const defaultKundaliStyle = lang === "te" || lang === "te-en" ? "south" : "east";

  return (
    <div className={`pg-app${isCheckMode ? " pg-daily-check-mode" : ""}`} style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", fontFamily: "var(--pg-font)", position: "relative" }}>
      <div className="pg-orb pg-orb-1" />
      <div className="pg-orb pg-orb-2" />
      {/* ───── sticky header: nav + controls stay pinned; only content scrolls ───── */}
      <header style={{ position: "sticky", top: 0, zIndex: 30 }}>
      {/* shared header: logo + tabs + theme & language controls */}
      <TopNav />

      {/* ───── unified controls bar — the ONE place for location · date · unit · language.
             Individual screens no longer repeat any of these. ───── */}
      {screen !== "settings" && (() => {
        const nb = (dis: boolean): React.CSSProperties => ({ ...navBtn, opacity: dis ? 0.35 : 1, cursor: dis ? "not-allowed" : "pointer" });
        return (
          <div className={`pg-bar pg-unified-date-bar${locationMenuOpen ? " pg-unified-date-bar-muted" : ""}`} style={{ borderBottom: "1px solid var(--pg-border)", background: "var(--pg-surface)" }}>
            <div className="pg-date-toolbar" style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", margin: "0 auto", padding: isCheckMode ? "7px 18px" : "10px 20px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div className="pg-date-controls" style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", maxWidth: "100%" }}>
                <span style={lbl}>{L.dateLbl}</span>
                <button type="button" className="pg-step-btn pg-step-icon-btn" onClick={() => shiftYear(-1)} title={te ? "గత సంవత్సరం" : "previous year"} style={nb(false)}>⟪</button>
                <button type="button" className="pg-step-btn pg-step-icon-btn" onClick={() => shiftMonth(-1)} title={te ? "గత నెల" : "previous month"} style={nb(false)}>«</button>
                <button type="button" className="pg-step-btn" onClick={() => shiftDay(-1)} title={te ? "గత రోజు (←)" : "previous day (←)"} aria-label={te ? "గత రోజు" : "previous day"}>
                  <span aria-hidden="true">‹</span>
                  <span>{L.prevDay}</span>
                </button>
                <div className="pg-date-input-wrap">
                  <span className="pg-date-leading-icon" aria-hidden="true">📅</span>
                  <input type="date" className="date-picker pg-date-input" value={dateIso}
                    onChange={(e) => setDate(e.target.value)} aria-label={L.dateLbl}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    style={{ padding: "8px 10px 8px 30px", border: "1px solid var(--pg-border)", background: "var(--pg-surface)", color: "var(--pg-ink)", fontSize: "0.875rem", fontFamily: "inherit", colorScheme: "light" }} />
                </div>
                <button type="button" className="pg-step-btn pg-step-btn-primary" onClick={() => shiftDay(1)} title={te ? "తర్వాతి రోజు (→)" : "next day (→)"} aria-label={te ? "తర్వాతి రోజు" : "next day"}>
                  <span>{L.nextDay}</span>
                  <span aria-hidden="true">›</span>
                </button>
                <button type="button" className="pg-step-btn pg-step-icon-btn" onClick={() => shiftMonth(1)} title={te ? "తర్వాతి నెల" : "next month"} style={nb(false)}>»</button>
                <button type="button" className="pg-step-btn pg-step-icon-btn" onClick={() => shiftYear(1)} title={te ? "తర్వాతి సంవత్సరం" : "next year"} style={nb(false)}>⟫</button>
              </div>
              <div style={{ flex: 1 }} />
              {screen === "daily" && (
                <div role="group" aria-label={te ? "వీక్షణ నమూనా" : "Layout mode"} style={{ display: "inline-flex" }}>
                  <button
                    type="button"
                    aria-pressed={dailyLayout === "check"}
                    onClick={() => switchDailyLayout("check")}
                    style={{ ...seg(dailyLayout === "check"), padding: "6px 11px", fontSize: "0.78rem" }}
                  >
                    {L.viewCheck}
                  </button>
                  <button
                    type="button"
                    aria-pressed={dailyLayout === "detailed"}
                    onClick={() => switchDailyLayout("detailed")}
                    style={{ ...seg(dailyLayout === "detailed"), padding: "6px 11px", fontSize: "0.78rem" }}
                  >
                    {L.viewDetailed}
                  </button>
                </div>
              )}
              <button
                type="button"
                className="pg-today-button"
                style={{ height: 36 }}
                disabled={!todayIso}
                onClick={() => todayIso && setDateIso(todayIso)}
              >
                {L.today}
              </button>
            </div>
          </div>
        );
      })()}
      </header>

      <main id="main-content" style={{ width: "100%", maxWidth: isCheckMode ? 1480 : "100%", boxSizing: "border-box", margin: "0 auto", padding: isCheckMode ? "12px 18px 28px" : "22px 20px 70px", position: "relative", zIndex: 1 }}>
                {/* Panchangam Sister Sub-Navigation Strip */}
        {screen === "daily" && (
          <div className="pg-sister-nav-wrap" style={{ maxWidth: 1380, margin: "0 auto 1.25rem", padding: "0" }}>
            <nav className="pg-sister-nav" aria-label="Panchangam Sub-Navigation" style={{ marginTop: 0 }}>
              <div className="pg-sister-nav-scroll">
                {NAV_CATEGORIES[0].items.map((item) => {
                  const isSelected = item.key === "daily";
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={`pg-sister-tab${isSelected ? " pg-sister-tab-active" : ""}`}
                      aria-current={isSelected ? "page" : undefined}
                    >
                      <span className="pg-sister-tab-icon">{item.icon}</span>
                      <span className="pg-sister-tab-label">{lang === "te" || lang === "te-en" ? item.labelTe : item.labelEn}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>
        )}

        {/* ═════ DAILY ═════ */}
        {screen === "daily" && d && b && view && (() => {
          const rows = buildRows(d, L, te, pair, trad, fmtRange, dat, locOf, pickerDate, rangeToGhati, fmtWin, fmtWinPrev, prevDay, lang, eventOrderMode, unit, showSecondary, (v) => dig(v, "clock"));
          const angas = rows.filter((r) => r.tone === "anga");
          const periods = rows.filter((r) => r.tone !== "anga");
          const activeFests = resolveFestivalsForDay(dateIso, { masa: b.masa?.en || b.masa?.te, tithis: d.tithi, ugadi_date: (b as any).ugadi_date }, lang);
          const eventOrderFilter = (
            <div role="group" aria-label={te ? "వర్జ్యం అమృతం క్రమం" : "Varjyam Amritam order"} style={{ display: "inline-flex", alignItems: "center" }}>
              <button
                type="button"
                aria-pressed={eventOrderMode === "chronological"}
                onClick={() => switchEventOrderMode("chronological")}
                style={{ ...seg(eventOrderMode === "chronological"), padding: "3px 8px", fontSize: "0.68rem", borderRadius: "4px 0 0 4px" }}
                title={te ? "సమయ క్రమంలో (వర్జ్యం / అమృతం)" : "Chronological order (Varjyam / Amritam)"}
              >
                {te ? "కాలక్రమం" : "Chronological"}
              </button>
              <button
                type="button"
                aria-pressed={eventOrderMode === "grouped"}
                onClick={() => switchEventOrderMode("grouped")}
                style={{ ...seg(eventOrderMode === "grouped"), padding: "3px 8px", fontSize: "0.68rem", borderRadius: "0 4px 4px 0" }}
                title={te ? "వేరు వేరు వరుసలలో" : "Grouped rows"}
              >
                {te ? "విడిగా" : "Grouped"}
              </button>
            </div>
          );

          const renderRowCard = (r: Row, ri: number, compact: boolean) => {
            const bar = r.tone === "good" ? "#22c55e" : r.tone === "avoid" ? "#ef4444" : r.tone === "metric" ? "var(--pg-faint)" : "var(--pg-accent)";
            return (
              <div key={ri} style={{ display: "grid", gridTemplateColumns: compact ? "minmax(68px,84px) 1fr" : "minmax(78px,96px) 1fr", gap: compact ? 8 : 10, alignItems: "center", border: "1px solid var(--pg-border-soft)", borderLeft: `4px solid ${bar}`, background: "var(--pg-surface-2)", borderRadius: 8, padding: compact ? "5px 9px" : "8px 12px" }}>
                <div style={{ fontSize: compact ? "0.625rem" : "0.6875rem", textTransform: "uppercase", letterSpacing: ".04em", color: "var(--pg-muted)", fontWeight: 700 }}>{r.label}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {r.items.map((it, ii) => (
                    <div key={ii} style={{ display: "flex", alignItems: "baseline", gap: compact ? 6 : 8, flexWrap: "wrap" }}>
                      {it.name && <span style={{ fontSize: compact ? "0.875rem" : "0.9375rem", fontWeight: 600, color: "var(--pg-ink)" }}>{it.name}</span>}
                      {it.sub && <span style={{ fontSize: "0.6875rem", color: "var(--pg-faint)" }}>{it.sub}</span>}
                      {it.primary && (
                        <span style={{ fontSize: compact ? "0.84rem" : "0.9375rem", fontWeight: 600, color: "var(--pg-accent)", overflowWrap: "anywhere" }}>
                          <span style={{ whiteSpace: "nowrap" }}>{it.primary}{it.pg ? ` ${ghU}` : ""}{it.secondary ? ";" : ""}</span>
                          {it.secondary && <>{" "}<span style={{ whiteSpace: "nowrap" }}>{it.secondary}{it.secPg ? ` ${ghU}` : ""}</span></>}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          };

          const renderPataCard = (compact: boolean) => d.pata ? (
            <div style={{ border: "1px solid var(--pg-border-soft)", borderLeft: "4px solid var(--pg-accent)", background: "var(--pg-surface-2)", borderRadius: 8, padding: compact ? "6px 9px" : "8px 12px" }}>
              <div style={{ fontSize: compact ? "0.625rem" : "0.6875rem", textTransform: "uppercase", letterSpacing: ".05em", color: "var(--pg-accent)", fontWeight: 700, marginBottom: compact ? 3 : 5 }}>{locOf(d.pata.name)}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {([[L.sparsha, d.pata.sparsha], [L.madhya, d.pata.madhya], [L.moksha, d.pata.moksha]] as [string, PataPhase][]).map(([k, ph], i) => {
                  const pr = pair(ph);
                  return (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: compact ? "0.75rem" : "0.8125rem", color: "var(--pg-muted)" }}>{k}</span>
                      <span style={{ fontSize: compact ? "0.84rem" : "0.9375rem", fontWeight: 600, color: "var(--pg-accent)", whiteSpace: "nowrap" }}>{pr.primary}{pr.secondary ? `; ${pr.secondary}${pr.secPg ? ` ${ghU}` : ""}` : ""}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null;

          const renderPlanetsCard = (compact: boolean) => (
            <div style={{ minWidth: 0 }}>
              <div className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", overflow: "hidden" }}>
                <div style={{ padding: compact ? "7px 10px" : "10px 14px", borderBottom: "1px solid var(--pg-border-soft)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {compact && (
                      <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: ".08em", color: "var(--pg-ink)", fontWeight: 700 }}>{L.transit}</span>
                    )}
                    <div style={{ display: "flex" }}>
                      <button type="button" onClick={() => setDegMode("rasi")} style={{ ...seg(degMode === "rasi"), padding: compact ? "3px 9px" : "7px 13px", fontSize: compact ? "0.72rem" : "0.8125rem" }}>{te ? "రాశి·భాగ" : "Rāśi°"}</button>
                      <button type="button" onClick={() => setDegMode("full")} style={{ ...seg(degMode === "full"), padding: compact ? "3px 9px" : "7px 13px", fontSize: compact ? "0.72rem" : "0.8125rem" }}>{te ? "పూర్ణ" : "Full"}</button>
                    </div>
                  </div>
                  <span style={{ fontSize: compact ? "0.75rem" : "0.8125rem", color: "var(--pg-muted)" }}>{L.ayanamsa} {ayanamsaTxt}</span>
                </div>
                <div className="pg-transit-scroll">
                  <table className="pg-transit-table">
                    <thead>
                      <tr style={{ background: "var(--pg-surface-3)" }}>
                        <th scope="col" className="pg-transit-sticky pg-transit-sticky-head" style={{ ...transitColHead, padding: compact ? "5px 9px" : "6px 12px", textAlign: "left" }}>{L.planet}</th>
                        <th scope="col" style={{ ...transitColHead, padding: compact ? "5px 9px" : "6px 12px", textAlign: "left" }}>{L.nirayana}</th>
                        <th scope="col" style={{ ...transitColHead, padding: compact ? "5px 9px" : "6px 12px", textAlign: "left", borderLeft: "1px solid var(--pg-border-soft)" }}>{L.sayana}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transitRows.map((tr, i) => (
                        <tr key={i} style={{ borderTop: "1px solid var(--pg-border-soft)", opacity: tr.available ? 1 : 0.6 }}>
                          <th scope="row" className="pg-transit-sticky" style={{ padding: compact ? "4px 9px" : "6px 12px", fontSize: compact ? "0.8125rem" : "0.875rem", fontWeight: 600, color: "var(--pg-ink)", textAlign: "left", whiteSpace: "nowrap" }}>
                            {tr.planet}{tr.retro && <span style={{ color: "var(--pg-accent)", fontSize: "0.6875rem", marginLeft: 5 }}>{te ? "(వ)" : "(R)"}</span>}
                          </th>
                          <td style={{ padding: compact ? "4px 9px" : "6px 12px", fontSize: compact ? "0.78rem" : "0.8125rem", color: "var(--pg-muted)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{tr.nirayana}</td>
                          <td style={{ padding: compact ? "4px 9px" : "6px 12px", fontSize: compact ? "0.78rem" : "0.8125rem", color: "var(--pg-muted)", borderLeft: "1px solid var(--pg-border-soft)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{tr.sayana}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div style={{ marginTop: 6, fontSize: "0.72rem", color: "var(--pg-faint)", fontStyle: "italic" }}>
                {te ? "గమనిక: సాయన (ఉష్ణమండల) కేవలం తెలుసుకోవడానికి; పంచాంగం నిరయణ ఆధారితం." : "Note: Sāyana (tropical) is shown for reference only; the panchāngam uses nirāyaṇa."}
              </div>
            </div>
          );

          const renderCrossingsCard = (compact: boolean) => (
            <div className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", overflow: "hidden" }}>
              <div style={{ ...evHead, padding: compact ? "7px 11px" : "12px 16px", fontSize: compact ? "0.72rem" : "0.75rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{L.graha}</span>
                {d.graha.length > 0 && <span style={{ color: "var(--pg-accent)", fontVariantNumeric: "tabular-nums" }}>{dat(d.graha.length)}</span>}
              </div>
              {d.graha.length === 0 ? (
                <div style={{ padding: compact ? "10px 11px" : "14px 16px", fontSize: "0.8125rem", color: "var(--pg-faint)" }}>
                  {L.noCrossingsToday}
                </div>
              ) : (
                <div style={compact ? { maxHeight: 196, overflowY: "auto" } : undefined}>
                  {d.graha.map((g, i) => {
                    const p = pair(g);
                    return (
                      <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: compact ? "6px 11px" : "11px 16px", borderTop: "1px solid var(--pg-border-soft)" }}>
                        <div style={{ minWidth: 0 }}>
                          <span style={{ fontSize: compact ? "0.875rem" : "1.0625rem", fontWeight: 600, color: "var(--pg-ink)" }}>{locOf(g.p)}</span>{" "}
                          <span style={{ color: "var(--pg-accent)" }}>→</span>{" "}
                          <span style={{ fontSize: compact ? "0.84rem" : "1rem", color: "var(--pg-muted)" }}>{locOf(g.nk)}</span>{" "}
                          <span style={{ fontSize: "0.75rem", color: "var(--pg-faint)" }}>{L.pada} {dat(g.pada)}</span>
                        </div>
                        <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <span style={{ fontSize: compact ? "0.875rem" : "1.0625rem", fontWeight: 600, color: "var(--pg-accent)" }}>{p.primary}</span>
                          {p.secondary && <span style={{ display: "block", fontSize: "0.7rem", color: "var(--pg-faint)" }}>{p.secondary}{p.secPg ? ` ${ghU}` : ""}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );

          if (dailyLayout === "check") {
            return (
              <div>
                {/* Compact context ribbon: Date + Location + Sunrise/Sunset + Period Chips + Festivals */}
                <div className="pg-card" style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", padding: "9px 14px", marginBottom: 10, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px" }}>
                  <div style={{ minWidth: 200, flex: "1 1 280px" }}>
                    <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "4px 10px" }}>
                      <h1 className="pg-title" style={{ fontSize: "clamp(17px, 2vw, 22px)", fontWeight: 700, color: "var(--pg-ink)", margin: 0 }}>{dateLine}</h1>
                      <span style={{ fontSize: "0.8125rem", color: "var(--pg-muted)" }}>{shakaLine} · {locName}</span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 10px", marginTop: 3, fontSize: "0.75rem", color: "var(--pg-muted)" }}>
                      <span><strong>{L.masa}:</strong> {locOf(b.masa)}</span>
                      <span><strong>{L.paksha}:</strong> {locOf(b.paksha)}</span>
                      <span><strong>{L.samvatsara}:</strong> {locOf(b.samvatsara)}</span>
                      <span><strong>{L.ayana}:</strong> {locOf(b.ayana)}</span>
                      <span><strong>{L.ritu}:</strong> {locOf(b.ritu)}</span>
                      <span><strong>{L.shaka}:</strong> {cal(b.shaka)}</span>
                      <span><strong>{L.hijri}:</strong> {cal(locOf(b.hijri))}</span>
                      <span><strong>{L.fasali}:</strong> {cal(b.fasali)}</span>
                    </div>
                  </div>
                  {(activeFests.length > 0 || d.flags.length > 0) && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                      {d.flags.map((f, i) => (
                        <span key={`fl-${i}`} style={{ padding: "3px 9px", borderRadius: 999, background: "var(--pg-accent)", color: "var(--pg-on-accent)", fontSize: "0.75rem", fontWeight: 600 }}>
                          {locOf(f)}
                        </span>
                      ))}
                      {activeFests.map((f) => (
                        <span key={f.id} style={{ padding: "3px 10px", borderRadius: 999, background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)", color: "#ffffff", fontSize: "0.75rem", fontWeight: 600 }}>
                          🎉 {f.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 14, paddingLeft: 12, borderLeft: "1px solid var(--pg-border-soft)" }}>
                    <SunCell label={L.sunrise} value={fmtC(d.sunrise)} />
                    <SunCell label={L.sunset} value={fmtC(d.sunset)} />
                  </div>
                </div>

                {/* 3-Column No-Scroll Bento Cockpit */}
                <div className="pg-verify-grid">
                  {/* Col 1: Limbs + Muhurthams */}
                  <div className="pg-verify-col">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-accent)", fontWeight: 700 }}>
                        {L.limbsTimingsHeading}
                      </div>
                      {eventOrderFilter}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      {angas.map((r, ri) => renderRowCard(r, ri, true))}
                      {periods.map((r, ri) => renderRowCard(r, ri + angas.length, true))}
                      {renderPataCard(true)}
                    </div>
                  </div>

                  {/* Col 2: Kundali + Graha Crossings */}
                  <div className="pg-verify-col">
                    <KundaliChart transit={view.transit} te={te} lang={lang} defaultStyle={defaultKundaliStyle} compact />
                    {renderCrossingsCard(true)}
                  </div>

                  {/* Col 3: Planetary Positions + Optional Timeline Drawer */}
                  <div className="pg-verify-col">
                    {renderPlanetsCard(true)}
                    <button
                      type="button"
                      onClick={() => setShowCheckTimeline((v) => !v)}
                      aria-expanded={showCheckTimeline}
                      className="pg-step-btn"
                      style={{ alignSelf: "flex-start", fontSize: "0.78rem", minHeight: 32 }}
                    >
                      <span>⏱</span>
                      <span>{showCheckTimeline ? L.timelineHide : L.timelineShow}</span>
                    </button>
                  </div>
                </div>

                {showCheckTimeline && (
                  <div style={{ marginTop: 14 }}>
                    <SectionLabel>{L.timeline}</SectionLabel>
                    <Timeline d={d} prevDay={prevDay} L={L} te={te} unit={unit} trad={trad} fmtC={fmtC} clockDig={(v) => dig(v, "clock")} locOf={locOf} ghatiNum={ghatiNum} isToday={isToday} />
                  </div>
                )}

                {/* Sticky Bottom Day Stepper on mobile/tablet */}
                <div className="pg-floating-day-nav" aria-label={te ? "రోజు మార్పు" : "Quick day navigation"}>
                  <button type="button" className="pg-step-btn" onClick={() => shiftDay(-1)}>‹ {L.prevDay}</button>
                  <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--pg-ink)", padding: "0 6px", whiteSpace: "nowrap" }}>{pickerDate}</span>
                  <button type="button" className="pg-step-btn pg-step-btn-primary" onClick={() => shiftDay(1)}>{L.nextDay} ›</button>
                </div>
              </div>
            );
          }

          return (
          <div>
            {/* date/context header (date & location are chosen in the unified bar above) */}
            <div className="pg-card" style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", padding: "15px 18px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <h1 className="pg-title" style={{ fontSize: "clamp(20px,3vw,29px)", fontWeight: 600, color: "var(--pg-ink)", letterSpacing: ".01em", margin: 0 }}>{dateLine}</h1>
                <div style={{ fontSize: "0.875rem", color: "var(--pg-muted)", marginTop: 3 }}>{shakaLine} &nbsp;·&nbsp; {locName}</div>
              </div>
              <div style={{ display: "flex", gap: 22, paddingLeft: 18, borderLeft: "1px solid var(--pg-border-soft)" }}>
                <SunCell label={L.sunrise} value={fmtC(d.sunrise)} />
                <SunCell label={L.sunset} value={fmtC(d.sunset)} />
              </div>
            </div>

            {/* period band */}
            <div className="pg-card pg-band" style={{ marginTop: 14, border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", overflow: "hidden" }}>
              {([[L.masa, b.masa], [L.paksha, b.paksha], [L.ayana, b.ayana], [L.ritu, b.ritu], [L.samvatsara, b.samvatsara]] as [string, Bilingual][]).map(([k, v]) => (
                <BandCell key={k} k={k} v={locOf(v)} />
              ))}
              <BandCell k={L.shaka} v={cal(b.shaka)} />
              <BandCell k={L.hijri} v={cal(locOf(b.hijri))} />
              <BandCell k={L.fasali} v={cal(b.fasali)} />
            </div>

            {/* flags */}
            {d.flags.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 13 }}>
                {d.flags.map((f, i) => (
                  <span key={i} style={f.kind === "warn"
                    ? { padding: "7px 13px", background: "var(--pg-accent)", color: "var(--pg-on-accent)", fontSize: "0.8125rem", fontWeight: 600, letterSpacing: ".03em" }
                    : { padding: "7px 13px", background: "var(--pg-surface-2)", border: "1px solid var(--pg-flag-note-border)", color: "var(--pg-flag-note-color)", fontSize: "0.8125rem", fontWeight: 600 }}>
                    {locOf(f)}
                  </span>
                ))}
              </div>
            )}

            {/* Active Festivals Bar */}
            {activeFests.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, alignItems: "center" }}>
                <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--pg-accent)" }}>🎉 {te ? "విశేష పండుగలు:" : "Festivals:"}</span>
                {activeFests.map((f) => (
                  <span
                    key={f.id}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "20px",
                      background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
                      color: "#ffffff",
                      fontSize: "0.8125rem",
                      fontWeight: 600,
                      boxShadow: "0 2px 6px rgba(124, 58, 237, 0.25)",
                    }}
                  >
                    {f.name}
                  </span>
                ))}
              </div>
            )}

            {/* ① timeline */}
            <SectionLabel>{L.timeline}</SectionLabel>
            <Timeline d={d} prevDay={prevDay} L={L} te={te} unit={unit} trad={trad} fmtC={fmtC} clockDig={(v) => dig(v, "clock")} locOf={locOf} ghatiNum={ghatiNum} isToday={isToday} />

            {/* ④ ledger — two grouped columns: aṅgas | periods & metrics */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 22, marginBottom: 9 }}>
              <div style={{ fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".14em", color: "var(--pg-accent)", fontWeight: 700 }}>{L.details}</div>
              {eventOrderFilter}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(300px,100%),1fr))", gap: 8, alignItems: "start" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>{angas.map((r, ri) => renderRowCard(r, ri, false))}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                {periods.map((r, ri) => renderRowCard(r, ri, false))}
                {renderPataCard(false)}
              </div>
            </div>

            {/* kundali + graha positions — side by side on laptop/tablet, stacked on phones */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(330px,100%),1fr))", gap: 16, alignItems: "start" }}>
              <div style={{ minWidth: 0 }}>
                <SectionLabel>{L.kundaliHeading}</SectionLabel>
                <KundaliChart transit={view.transit} te={te} lang={lang} defaultStyle={defaultKundaliStyle} />
              </div>
              <div style={{ minWidth: 0 }}>
                <SectionLabel>{L.transit}</SectionLabel>
                {renderPlanetsCard(false)}
              </div>
            </div>

            {/* ③ graha nakṣatra/pāda crossings (only when the day has them) */}
            {d.graha.length > 0 && (
              <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(280px,100%),1fr))", gap: 14, alignItems: "start" }}>
                {renderCrossingsCard(false)}
              </div>
            )}

            {/* Sticky Bottom Day Stepper */}
            <div className="pg-floating-day-nav" aria-label={te ? "రోజు మార్పు" : "Quick day navigation"}>
              <button type="button" className="pg-step-btn" onClick={() => shiftDay(-1)}>‹ {L.prevDay}</button>
              <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--pg-ink)", padding: "0 6px", whiteSpace: "nowrap" }}>{pickerDate}</span>
              <button type="button" className="pg-step-btn pg-step-btn-primary" onClick={() => shiftDay(1)}>{L.nextDay} ›</button>
            </div>
          </div>
          );
        })()}

        {/* Daily — loading / no-data / network states (no sample fallback) */}
        {screen === "daily" && !(d && b && view) && (
          <div className="pg-card" style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", padding: "40px 22px", textAlign: "center", marginTop: 4 }}>
            <h1 className="pg-title" style={{ fontSize: "clamp(18px,2.4vw,24px)", fontWeight: 600, color: "var(--pg-ink)", margin: 0 }}>{dateLine}</h1>
            <div style={{ fontSize: "0.875rem", color: "var(--pg-muted)", marginTop: 4 }}>{locName}</div>
            <div style={{ marginTop: 20, fontSize: "0.9375rem", color: dataError ? "var(--pg-accent)" : "var(--pg-muted)" }}>
              {dataError === "network"
                ? (te ? "సేవ అందుబాటులో లేదు — పంచాంగ సేవను ప్రారంభించండి (localhost:8000)." : "Service unavailable — start the panchāngam backend (localhost:8000).")
                : dataError === "nodata"
                  ? (te ? "ఈ తేదీకి / ప్రాంతానికి డేటా అందుబాటులో లేదు (కవరేజ్: 2027 ఏప్రిల్ – 2028 ఏప్రిల్)." : "No data for this date / location (coverage: Apr 2027 – Apr 2028).")
                  : (te ? "పంచాంగం లోడ్ అవుతోంది…" : "Loading panchāngam…")}
            </div>
          </div>
        )}

        {/* ═════ HOME ═════ */}
        {screen === "home" && d && (
          <HomeScreen
            L={L} te={te} d={d} dateLine={dateLine} shakaLine={shakaLine} locName={locName} pickerDate={pickerDate}
            locOf={locOf} dat={dat} fmtC={fmtC} pair={pair} method={method}
            onOpenDaily={() => goScreen("daily")} onOpenCal={() => goScreen("calendar")}
            isToday={isToday}
          />
        )}

        {/* ═════ CALENDAR ═════ */}
        {screen === "calendar" && (
          <CalendarScreen L={L} te={te} locName={locName} dateIso={dateIso} todayIso={todayIso} dat={dat}
            location={{ lat: locInfo.lat, lon: locInfo.lon, location_name: locInfo.name }} onPick={(iso) => { setDate(iso); goScreen("daily"); }} />
        )}

        {/* ═════ SETTINGS ═════ */}
        {screen === "settings" && (
          <SettingsScreen
            L={L} theme={theme} onTheme={applyTheme} font={font} onFont={applyFont}
            fontSize={fontSize} onFontSize={applyFontSize}
            lang={lang} onLang={applyLang} unit={unit} onUnit={applyUnit}
            numerals={numerals} onNumeral={setNumeralPref}
            showSecondary={showSecondary} onShowSecondary={setShowSecondary}
            eventOrderMode={eventOrderMode} onEventOrderMode={switchEventOrderMode}
            seg={seg}
          />
        )}
      </main>

      {/* ───── footer ───── */}
      <footer className="pg-bar" style={{ borderTop: "1px solid var(--pg-border)", background: "var(--pg-surface)", position: "relative", zIndex: 1 }}>
        <div style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", margin: "0 auto", padding: "22px 20px 30px" }}>
          <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--pg-accent)", fontStyle: "italic" }}>
            {t("footerTagline")}
          </div>
          <div style={{ marginTop: 8, fontSize: "0.75rem", lineHeight: 1.6, color: "var(--pg-muted)", maxWidth: 760 }}>
            {t("footerDisclaimer", { place: locName })}
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ─── small style atoms / subcomponents ─── */

const navBtn: React.CSSProperties = {
  width: 42, height: 42, border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)",
  fontSize: "1.375rem", lineHeight: 1, color: "var(--pg-muted)", cursor: "pointer", fontFamily: "inherit",
};
const evHead: React.CSSProperties = {
  padding: "12px 16px", background: "var(--pg-surface-3)", fontSize: "0.75rem", textTransform: "uppercase",
  letterSpacing: ".09em", color: "var(--pg-muted)", fontWeight: 700,
};

function SunCell({ label, value }: { label: string; value: string | null }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: "0.625rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-faint)" }}>{label}</div>
      <div style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--pg-ink)", marginTop: 3, whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}
function BandCell({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ padding: "10px 14px", borderRight: "1px solid var(--pg-border-soft)", borderBottom: "1px solid var(--pg-border-soft)" }}>
      <div style={{ fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: ".12em", color: "var(--pg-faint)", fontWeight: 600 }}>{k}</div>
      <div style={{ fontSize: "1rem", fontWeight: 600, color: "var(--pg-ink)", marginTop: 3 }}>{v}</div>
    </div>
  );
}
function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ marginTop: 22, marginBottom: 9, fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".14em", color: "var(--pg-accent)", fontWeight: 700 }}>{children}</div>;
}

/* ───────── ledger rows builder ───────── */
type RowTone = "anga" | "good" | "avoid" | "metric";
type Row = { label: string; tone: RowTone; items: { name: string | null; sub: string | null; primary: string | null; secondary: string | null; pg: boolean; secPg?: boolean }[] };

function buildRows(
  d: DayData, L: Labels, te: boolean,
  pair: (s: { ghati: string | null; clock: Clock | null; is_ahoratram?: boolean }) => { primary: string; secondary: string | null; pg: boolean },
  trad: (s: string | number) => string, fmtRange: (r: Range | null) => string | null,
  dat: (s: string | number) => string, locOf: (o: Bilingual) => string, dateStr: string,
  rangeToGhati: (r: Range | null) => string | null,
  fmtWin: (r: Range | null) => { primary: string | null; secondary: string | null },
  fmtWinPrev: (r: Range | null | undefined, assumeShesha?: boolean) => { primary: string; secondary: string | null } | null,
  prevDay: DayData | null,
  lang: Lang,
  eventOrderMode: "chronological" | "grouped",
  unit: Unit,
  showSecondary: boolean,
  clockDig: (v: string | number) => string,
): Row[] {
  const limb = (x: Limb, sub: string | null, durGhati: string | null) => ({ name: locOf(x), sub, ...pair({ ...x, ghati: durGhati }) });
  type It = { name: string | null; sub: string | null; primary: string | null; secondary: string | null; pg: boolean; secPg?: boolean };
  const it = (primary: string | null, secondary: string | null): It => ({ name: null, sub: null, primary, secondary, pg: false, secPg: true });
  // each window row: yesterday's śeṣam (if it crosses into today) then today's own; all durmuhūrtas share the row
  const winItems = (own: Range[], prev: Range[] | undefined): It[] => {
    const items: It[] = [];
    (prev ?? []).forEach((r) => { const p = fmtWinPrev(r); if (p) items.push(it(p.primary, p.secondary)); });
    own.forEach((r) => { const w = fmtWin(r); if (w.primary && w.primary !== "—") items.push(it(w.primary, w.secondary)); });
    return items.length ? items : [{ name: null, sub: null, primary: "—", secondary: null, pg: false }];
  };
  const ownAmrita = d.amritaList ?? (d.amrita.from !== "—" ? [d.amrita] : []);
  const ownVarjyam = d.varjyamList ?? (d.varjyam.from !== "—" ? [d.varjyam] : []);
  const prevAmrita = prevDay ? (prevDay.amritaList ?? [prevDay.amrita]) : undefined;
  const prevVarjyam = prevDay ? (prevDay.varjyamList ?? [prevDay.varjyam]) : undefined;

  const varjAmrRows: Row[] = (() => {
    if (eventOrderMode === "grouped") {
      return [
        { label: L.amrita, tone: "good", items: winItems(ownAmrita, prevAmrita) },
        { label: L.varjyam, tone: "avoid", items: winItems(ownVarjyam, prevVarjyam) },
      ];
    }
    // Chronological mode: render yesterday's straddling śeṣam first, then today's Varjyam/Amrita
    // windows in strict Vedic-day sequence (e.g. Varjyam 1 -> Amritam 1 -> Varjyam 2).
    const rows: Row[] = [];
    const srMin = clockToMinutes(d.sunrise.p, d.sunrise.t);
    const toEventRange = (startTime: string, endTime: string): Range => {
      const toClk = (raw: string): Clock => {
        const m = String(raw ?? "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
        if (!m) return { p: "", t: "—" };
        let h = parseInt(m[1], 10);
        const mins = parseInt(m[2], 10);
        const ap = m[3]?.toUpperCase();
        if (ap === "PM" && h < 12) h += 12;
        else if (ap === "AM" && h === 12) h = 0;
        h = ((h % 24) + 24) % 24;
        const total = h * 60 + mins;
        const h12 = h % 12 === 0 ? 12 : h % 12;
        const p =
          total >= 240 && total < srMin ? "తె" :
          total >= srMin && total < 540 ? "ఉ" :
          total >= 540 && total < 960 ? "ప" :
          total >= 960 && total < 1140 ? "సా" : "రా";
        return { p, t: `${h12}.${String(mins).padStart(2, "0")}` };
      };
      const cf = toClk(startTime);
      const ct = toClk(endTime);
      return { p: cf.p, from: cf.t, to: ct.t, toP: ct.p || cf.p };
    };
    (prevAmrita ?? []).forEach((r) => {
      const p = fmtWinPrev(r);
      if (p) rows.push({ label: L.amrita, tone: "good", items: [it(p.primary, p.secondary)] });
    });
    (prevVarjyam ?? []).forEach((r) => {
      const p = fmtWinPrev(r);
      if (p) rows.push({ label: L.varjyam, tone: "avoid", items: [it(p.primary, p.secondary)] });
    });
    const { ownEvents: evs, sheshaEvents } = partitionOwnEvents(d.events ?? []);
    // If prevDay isn't loaded yet, fall back to any isShesha event on today's feed
    if (!prevDay) {
      sheshaEvents.forEach((ev) => {
        const p = fmtWinPrev(toEventRange(ev.startTime, ev.endTime), true);
        if (p) {
          const isAmr = ev.type === "amrita";
          rows.push({ label: isAmr ? L.amrita : L.varjyam, tone: isAmr ? "good" : "avoid", items: [it(p.primary, p.secondary)] });
        }
      });
    }
    let hasAmrita = rows.some((r) => r.label === L.amrita);
    let hasVarjyam = rows.some((r) => r.label === L.varjyam);
    if (evs.length > 0) {
      evs.forEach((ev) => {
        const rng = toEventRange(ev.startTime, ev.endTime);
        const w = fmtWin(rng);
        if (!w.primary || w.primary === "—") return;
        const isAmr = ev.type === "amrita";
        if (isAmr) hasAmrita = true;
        else hasVarjyam = true;
        rows.push({
          label: isAmr ? L.amrita : L.varjyam,
          tone: isAmr ? "good" : "avoid",
          items: [it(w.primary, w.secondary)],
        });
      });
    } else {
      ownVarjyam.forEach((r) => {
        const w = fmtWin(r);
        if (w.primary && w.primary !== "—") {
          hasVarjyam = true;
          rows.push({ label: L.varjyam, tone: "avoid", items: [it(w.primary, w.secondary)] });
        }
      });
      ownAmrita.forEach((r) => {
        const w = fmtWin(r);
        if (w.primary && w.primary !== "—") {
          hasAmrita = true;
          rows.push({ label: L.amrita, tone: "good", items: [it(w.primary, w.secondary)] });
        }
      });
    }
    if (!hasAmrita) rows.push({ label: L.amrita, tone: "good", items: [{ name: null, sub: null, primary: "—", secondary: null, pg: false }] });
    if (!hasVarjyam) rows.push({ label: L.varjyam, tone: "avoid", items: [{ name: null, sub: null, primary: "—", secondary: null, pg: false }] });
    return rows;
  })();

  return [
    // Column 1 — the five aṅgas (vara first); the weekday row also carries the Gregorian date
    { label: L.weekday, tone: "anga", items: [{ name: lang === "en" ? d.weekdayEn : d.weekdayTe, sub: dateStr, primary: null, secondary: null, pg: false }] },
    { label: L.tithi, tone: "anga", items: d.tithi.map((x, i) => limb(x, null, limbDurationGhati(d.tithi, i))) },
    { label: L.nakshatra, tone: "anga", items: d.nakshatra.map((x, i) => limb(x, x.pada ? `${L.pada} ${dat(x.pada)}` : null, limbDurationGhati(d.nakshatra, i))) },
    { label: L.yoga, tone: "anga", items: d.yoga.map((x, i) => limb(x, null, limbDurationGhati(d.yoga, i))) },
    { label: L.karana, tone: "anga", items: d.karana.map((x, i) => limb(x, null, limbDurationGhati(d.karana, i))) },
    // Column 2 — periods & day metrics (chronological or grouped Varjyam/Amritam + Durmuhurtam)
    ...varjAmrRows,
    { label: L.durmuhurtam, tone: "avoid", items: winItems(d.durmuhurtam, undefined) },
    {
      label: L.dina,
      tone: "metric",
      items: [(() => {
        const gVal = trad(d.dinaPramanam);
        const hVal = d.dinaHours ? `${clockDig(d.dinaHours)} hrs` : null;
        if (!hVal) return { name: null, sub: null, primary: gVal, secondary: null, pg: true };
        if (unit === "clock") {
          return { name: null, sub: null, primary: hVal, secondary: showSecondary ? gVal : null, pg: false, secPg: true };
        }
        return { name: null, sub: null, primary: gVal, secondary: showSecondary ? hVal : null, pg: true, secPg: false };
      })()],
    },
    { label: L.ravi, tone: "metric", items: [{ name: null, sub: null, primary: trad(d.raviBhukti), secondary: null, pg: false }] },
  ];
}

/* ───────── timeline ───────── */
function Timeline({ d, prevDay, L, te, unit, trad, fmtC, clockDig, locOf, ghatiNum, isToday }: {
  d: DayData; prevDay: DayData | null; L: Labels; te: boolean; unit: Unit;
  trad: (s: string | number) => string; fmtC: (c: Clock | null) => string | null;
  clockDig: (v: string | number) => string;
  locOf: (o: Bilingual) => string; ghatiNum: (g: string | null) => number | null;
  isToday: boolean;
}) {
  // Total ghaṭi sunrise→next sunrise is data-driven — days are NOT all exactly 60 ghaṭi.
  const totalGhati = ghatiNum(d.ahoratra) ?? 60;
  const SEG = [["var(--pg-seg-1a)", "var(--pg-seg-1b)"], ["var(--pg-seg-2a)", "var(--pg-seg-2b)"], ["var(--pg-seg-3a)", "var(--pg-seg-3b)"], ["var(--pg-seg-4a)", "var(--pg-seg-4b)"]];
  const mkTrack = (segs: Limb[], pi: number) => {
    // pure prefix-sum over ghati ends (0..totalGhati) — no mutated closure state
    const ends = segs.map((x) => { const e = ghatiNum(x.ghati); return e == null ? totalGhati : e; });
    const starts = ends.map((_, i) => (i === 0 ? 0 : ends[i - 1]));
    const built = segs.map((x, i) => ({
      left: `${(starts[i] / totalGhati) * 100}%`,
      width: `${((ends[i] - starts[i]) / totalGhati) * 100}%`,
      color: SEG[pi][i % 2],
      name: locOf(x),
      // show BOTH the clock time and the gaḍiya end together (e.g. "ప 9.57; ౧౦.౧౩ ఘ")
      primary: [fmtC(x.clock), x.ghati ? `${trad(x.ghati)} ${te ? "ఘ" : "gh"}` : null].filter(Boolean).join("; "),
    }));
    // Fallback only if the data didn't supply an open-ended next period
    const last = ends.length ? ends[ends.length - 1] : 0;
    return last < totalGhati - 0.5
      ? [...built, { left: `${(last / totalGhati) * 100}%`, width: `${((totalGhati - last) / totalGhati) * 100}%`, color: "var(--pg-track-fill)", name: L.next, primary: "" }]
      : built;
  };
  const tracks = [
    { id: "tithi", label: L.tithi, segs: mkTrack(d.tithi, 0) },
    { id: "nakshatra", label: L.nakshatra, segs: mkTrack(d.nakshatra, 1) },
    { id: "yoga", label: L.yoga, segs: mkTrack(d.yoga, 2) },
    { id: "karana", label: L.karana, segs: mkTrack(d.karana, 3) },
  ];
  // Sunrise in minutes from midnight — shared reference for both ghati and clock alignment
  const srParts = d.sunrise.t.split(".");
  const srMin = parseInt(srParts[0], 10) * 60 + (srParts[1] ? parseInt(srParts[1].padEnd(2, "0"), 10) : 0);
  // Convert a clock value (period prefix + "H.MM") → minutes-from-midnight → 0-100% position on the ghati axis
  const clock24 = (p: string, t: string) => clockToMinutes(p, t);
  const ghatiOf = (min24: number) => ((min24 - srMin + 1440) % 1440) / 24;
  // Inverse: a ghaṭi offset from sunrise → clock label (24h, matching the axis ticks)
  const ghatiToClock = (g: number) => {
    const m = ((Math.round(srMin + g * 24) % 1440) + 1440) % 1440;
    return `${clockDig(Math.floor(m / 60))}.${clockDig(String(m % 60).padStart(2, "0"))}`;
  };
  // Sunset dot is DYNAMIC — placed at the actual sunset clock time, not the static dinaPramanam ghati
  const sunsetGhati = ghatiOf(clock24(d.sunset.p, d.sunset.t));
  const sunsetFrac = sunsetGhati / totalGhati;
  const sunsetLeft = `${sunsetFrac * 100}%`;
  // The track area starts after the row-label column + gap; shading must align to it.
  const TRACK_X = "calc(var(--pg-tl-label) + var(--pg-tl-gap))";
  const sunsetX = `calc(${TRACK_X} + (100% - ${TRACK_X}) * ${sunsetFrac})`;
  // Muhurta windows (auspicious/avoid) positioned from their clock from/to on the same axis
  // A muhūrta window may straddle sunrise (startG > endG on the ghaṭi axis). The day
  // it BEGINS shows the start "→" running to its own vedic-day end; the NEXT day shows
  // the śeṣam (remainder) sunrise → end. So an "own" wrap renders the start tail here,
  // and yesterday's ("prev") wrap renders the śeṣam head here.
  type WinSeg = { left: string; width: string; mode: "normal" | "cont" | "sesam"; range: Range };
  const prevSrMin = prevDay ? clockToMinutes(prevDay.sunrise.p, prevDay.sunrise.t) : srMin;
  const segOf = (r: Range | null | undefined, role: "own" | "prev"): WinSeg | null => {
    if (!r || r.from === "—") return null;
    const startM = clock24(r.p, r.from);
    const endM = clock24(r.toP || r.p, r.to);
    const startG = ghatiOf(startM);
    const endG = ghatiOf(endM);
    if (role === "prev") {
      if (!prevDay || !doesWindowStraddleNextSunrise(startM, endM, prevSrMin, srMin)) return null;
      return { left: "0%", width: `${Math.max((endG / totalGhati) * 100, 0.8)}%`, mode: "sesam", range: r };
    }
    const wraps = doesOwnWindowWrapNextSunrise(startM, endM, srMin);
    if (wraps) return { left: `${(startG / totalGhati) * 100}%`, width: `${Math.max(((totalGhati - startG) / totalGhati) * 100, 0.8)}%`, mode: "cont", range: r };
    return { left: `${(startG / totalGhati) * 100}%`, width: `${Math.max(((endG - startG) / totalGhati) * 100, 0.8)}%`, mode: "normal", range: r };
  };
  // Flank the coloured region with its START time (left) and END time (right), so the
  // label stays tied to its own bar and never overlaps a neighbouring region.
  // cont (starts today, runs to vedic-day end) → start only, "→"; śeṣam → end only, "శే".
  const winStart = (r: Range, mode: "sesam" | "cont" | "normal") =>
    mode === "sesam" ? null : `${r.p} ${clockDig(r.from)}${mode === "cont" ? " →" : ""}`;
  const winEnd = (r: Range, mode: "sesam" | "cont" | "normal") => {
    if (mode === "cont") return null;
    const toP = r.toP || r.p;
    // śeṣam has no start shown → always print the end's prefix; normal → only if it differs from the start
    if (mode === "sesam") return `శే ${toP} ${clockDig(r.to)}`;
    return toP !== r.p ? `${toP} ${clockDig(r.to)}` : clockDig(r.to);
  };
  // one row each; durmuhūrta row holds ALL durmuhūrtas (Thursday has two).
  // yesterday's straddling window contributes its śeṣam (head) at the left.
  const ownAmritaTl = d.amritaList ?? (d.amrita.from !== "—" ? [d.amrita] : []);
  const ownVarjyamTl = d.varjyamList ?? (d.varjyam.from !== "—" ? [d.varjyam] : []);
  const prevAmritaTl = prevDay ? (prevDay.amritaList ?? [prevDay.amrita]) : [];
  const prevVarjyamTl = prevDay ? (prevDay.varjyamList ?? [prevDay.varjyam]) : [];
  const windowRows = [
    { id: "amrita", label: L.amrita, color: "rgba(34,197,94,0.85)", segs: [...prevAmritaTl.map((r) => segOf(r, "prev")), ...ownAmritaTl.map((r) => segOf(r, "own"))].filter(Boolean) as WinSeg[] },
    { id: "varjyam", label: L.varjyam, color: "rgba(239,68,68,0.82)", segs: [...prevVarjyamTl.map((r) => segOf(r, "prev")), ...ownVarjyamTl.map((r) => segOf(r, "own"))].filter(Boolean) as WinSeg[] },
    { id: "durmuhurtam", label: L.durmuhurtam, color: "rgba(245,158,11,0.85)", segs: d.durmuhurtam.map((r) => segOf(r, "own")).filter(Boolean) as WinSeg[] },
  ];
  // Pāta band: sparśa → mokṣa span with a madhya (krānti-sāmya) tick, on the same axis.
  const pataBand = d.pata ? (() => {
    const s = ghatiNum(d.pata.sparsha.ghati), m = ghatiNum(d.pata.madhya.ghati), e = ghatiNum(d.pata.moksha.ghati);
    if (s == null || e == null) return null;
    const clk = (ph: PataPhase) => (unit === "clock" ? (fmtC(ph.clock) ?? "") : trad(ph.ghati));
    return {
      name: locOf(d.pata.name),
      left: `${(s / totalGhati) * 100}%`,
      width: `${Math.max(((e - s) / totalGhati) * 100, 0.8)}%`,
      midPct: m == null ? null : `${(m / totalGhati) * 100}%`,
      start: clk(d.pata.sparsha), mid: m == null ? null : clk(d.pata.madhya), end: clk(d.pata.moksha),
    };
  })() : null;
  // Gowri (Choghadiya) — day & night each split into 8 periods; the cyclic name
  // sequence is anchored per weekday. Each period is auspicious or inauspicious.
  const CHO = [
    { en: "Udvega", te: "ఉద్వేగ", bad: true },
    { en: "Chara", te: "చర", bad: false },
    { en: "Labha", te: "లాభ", bad: false },
    { en: "Amrita", te: "అమృత", bad: false },
    { en: "Kala", te: "కాల", bad: true },
    { en: "Shubha", te: "శుభ", bad: false },
    { en: "Roga", te: "రోగ", bad: true },
  ];
  const DAY_START: Record<string, number> = { Sunday: 0, Monday: 3, Tuesday: 6, Wednesday: 2, Thursday: 5, Friday: 1, Saturday: 4 };
  const dayStart = DAY_START[d.weekdayEn] ?? 0;
  const nightStart = (dayStart + 5) % 7;
  const gowri = [
    ...Array.from({ length: 8 }, (_, i) => ({ ...CHO[(dayStart + i) % 7], a: (sunsetGhati * i) / 8, b: (sunsetGhati * (i + 1)) / 8 })),
    ...Array.from({ length: 8 }, (_, i) => ({ ...CHO[(nightStart + i) % 7], a: sunsetGhati + ((totalGhati - sunsetGhati) * i) / 8, b: sunsetGhati + ((totalGhati - sunsetGhati) * (i + 1)) / 8 })),
  ].map((g) => ({ ...g, left: `${(g.a / totalGhati) * 100}%`, width: `${((g.b - g.a) / totalGhati) * 100}%` }));
  // Dual-label ticks every 10 ghaṭi plus the actual day end — each also shows the matching clock time
  const tickVals = [0, 10, 20, 30, 40, 50].filter((g) => g < totalGhati - 1.5);
  tickVals.push(totalGhati);
  const ticks = tickVals.map((g) => {
    const totalMin = Math.round(srMin + g * 24) % 1440;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    const mPadded = m < 10 ? `0${m}` : `${m}`;
    const gLabel = Number.isInteger(g) ? trad(g) : trad(g.toFixed(2));
    return { pct: `${(g / totalGhati) * 100}%`, ghatiLabel: gLabel, clockLabel: `${clockDig(h)}.${clockDig(mPadded)}` };
  });
  const pins = d.graha.map((g) => ({ left: `${((ghatiNum(g.ghati) ?? 0) / totalGhati) * 100}%`, label: locOf(g.p), time: unit === "clock" ? (fmtC(g.clock) ?? "") : trad(g.ghati) }));

  // Row visibility filter — all rows shown by default; user can toggle any off
  const ROWS = [...tracks.map((t) => ({ id: t.id, label: t.label })), ...windowRows.map((w) => ({ id: w.id, label: w.label })), ...(pataBand ? [{ id: "pata", label: pataBand.name }] : []), { id: "graha", label: L.graha }, { id: "gowri", label: L.gowri }];
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const isOn = (id: string) => visible[id] !== false;
  const toggle = (id: string) => setVisible((v) => ({ ...v, [id]: v[id] === false }));

  // Live "now" line — only on the present day. Starts null (SSR-safe), then ticks each minute.
  const [nowMin, setNowMin] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the live-now line when the shown day isn't today
    if (!isToday) { setNowMin(null); return; }
    const tick = () => { const n = new Date(); setNowMin(n.getHours() * 60 + n.getMinutes()); };
    tick();
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [isToday]);
  const nowLeft = nowMin == null ? null : `${(ghatiOf(nowMin) / totalGhati) * 100}%`;
  const nowLabel = nowMin == null ? "" : `${clockDig(Math.floor(nowMin / 60))}.${clockDig(String(nowMin % 60).padStart(2, "0"))}`;

  return (
    <div className="pg-card" style={{ position: "relative", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", padding: "18px 20px 22px" }}>
      {/* Filter — toggle which rows appear on the timeline */}
      <div style={{ position: "absolute", top: -34, right: 0, zIndex: 5 }}>
        <button
          onClick={() => setFilterOpen((o) => !o)}
          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.6875rem", padding: "4px 10px", border: `1px solid ${filterOpen ? "var(--pg-accent)" : "var(--pg-border)"}`, background: filterOpen ? "var(--pg-accent)" : "var(--pg-surface-3)", color: filterOpen ? "var(--pg-on-accent)" : "var(--pg-faint)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600, letterSpacing: ".04em", borderRadius: 4 }}
        >
          <span style={{ fontSize: "0.75rem", lineHeight: 1 }}>⛃</span>{L.filter}
        </button>
        {filterOpen && (
          <div style={{ position: "absolute", top: "calc(100% + 4px)", right: 0, minWidth: 170, background: "var(--pg-surface)", border: "1px solid var(--pg-border)", borderRadius: 6, boxShadow: "0 8px 24px rgba(0,0,0,.45)", padding: "6px 0" }}>
            {ROWS.map((r) => (
              <button
                key={r.id}
                onClick={() => toggle(r.id)}
                style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", textAlign: "left", padding: "6px 14px", border: "none", background: "transparent", color: "var(--pg-ink)", cursor: "pointer", fontFamily: "inherit", fontSize: "0.78rem" }}
              >
                <span style={{ width: 15, height: 15, flexShrink: 0, borderRadius: 3, border: `1.5px solid ${isOn(r.id) ? "var(--pg-accent)" : "var(--pg-border)"}`, background: isOn(r.id) ? "var(--pg-accent)" : "transparent", color: "var(--pg-on-accent)", fontSize: "0.6875rem", lineHeight: "13px", textAlign: "center", fontWeight: 700 }}>{isOn(r.id) ? "✓" : ""}</span>
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {/* timeline body — day/night shaded (day = sunrise→sunset warm, night = sunset→next sunrise cool) */}
      <div className="pg-timeline-inner" style={{ position: "relative", background: `linear-gradient(to right, transparent 0, transparent ${TRACK_X}, var(--pg-day-shade) ${TRACK_X}, var(--pg-day-shade) ${sunsetX}, var(--pg-night-shade) ${sunsetX}, var(--pg-night-shade) 100%)` }}>
      {/* Live "now" marker — vertical dotted line at the current time, only on the present day */}
      {nowLeft && (
        <div style={{ position: "absolute", inset: 0, display: "flex", gap: "var(--pg-tl-gap)", pointerEvents: "none", zIndex: 4 }}>
          <div style={{ width: "var(--pg-tl-label)", flexShrink: 0 }} />
          <div style={{ position: "relative", flex: 1 }}>
            <div style={{ position: "absolute", top: 18, bottom: 0, left: nowLeft, borderLeft: "2px dotted var(--pg-accent)", transform: "translateX(-1px)" }}>
              {/* dot on the axis baseline (the time pill lives in its own lane below the axis) */}
              <div style={{ position: "absolute", top: -4, left: -5, width: 8, height: 8, borderRadius: "50%", background: "var(--pg-accent)", boxShadow: "0 0 0 3px var(--pg-surface-2)" }} />
            </div>
          </div>
        </div>
      )}
      {/* Combined Ghaṭi + Clock axis — dual tick labels share the same x-positions */}
      <div style={{ display: "flex", gap: "var(--pg-tl-gap)", alignItems: "flex-start", marginBottom: 8 }}>
        <div style={{ width: "var(--pg-tl-label)", flexShrink: 0, textAlign: "right" }}>
          <div style={{ fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: ".08em", color: "var(--pg-faint)", fontWeight: 700, paddingTop: 28, lineHeight: 1 }}>GHAṬI</div>
          <div style={{ fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--pg-faint)", fontWeight: 700, marginTop: 8, lineHeight: 1 }}>{L.clock}</div>
        </div>
        <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
          <div className="pg-tl-axis-labels">
            <span style={{ fontSize: "0.6875rem", color: "var(--pg-muted)", fontWeight: 600 }}>↑ {L.sunrise} <span style={{ color: "var(--pg-accent)" }}>{fmtC(d.sunrise)}</span></span>
            <span style={{ fontSize: "0.6875rem", color: "var(--pg-accent)", fontWeight: 700 }}>{L.sunset} {fmtC(d.sunset)}</span>
            <span style={{ fontSize: "0.6875rem", color: "var(--pg-muted)", fontWeight: 600 }}>{L.sunrise} <span style={{ color: "var(--pg-accent)" }}>{fmtC(d.sunrise)}</span> →</span>
          </div>
          <div style={{ position: "relative", height: 34 }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 3, height: 2, background: "var(--pg-border-soft)" }} />
            {/* sunrise (start), sunset (dynamic), next-sunrise (end) markers */}
            <div style={{ position: "absolute", top: 0, left: 0, width: 8, height: 8, borderRadius: "50%", background: "var(--pg-accent)" }} />
            <div style={{ position: "absolute", top: 0, width: 8, height: 8, borderRadius: "50%", background: "var(--pg-accent)", transform: "translateX(-50%)", left: sunsetLeft }} />
            <div style={{ position: "absolute", top: 0, right: 0, width: 8, height: 8, borderRadius: "50%", background: "var(--pg-accent)" }} />
            {ticks.map((tk, i) => {
              const tx = i === 0 ? "none" : i === ticks.length - 1 ? "translateX(-100%)" : "translateX(-50%)";
              return (
                <div key={i} style={{ position: "absolute", top: 5, left: tk.pct, transform: tx, textAlign: i === 0 ? "left" : i === ticks.length - 1 ? "right" : "center" }}>
                  <div style={{ width: 1, height: 6, background: "var(--pg-border)", margin: i === 0 ? "0 0 2px" : i === ticks.length - 1 ? "0 0 2px auto" : "0 auto 2px" }} />
                  <div style={{ fontSize: "0.625rem", color: "var(--pg-faint)", lineHeight: 1 }}>{tk.ghatiLabel}</div>
                  <div style={{ fontSize: "0.5625rem", color: "var(--pg-faint)", lineHeight: 1, marginTop: 3, opacity: 0.75 }}>{tk.clockLabel}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* now-lane — dedicated band for the present-time pill so it never overlaps any segment */}
      {nowLeft && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--pg-tl-gap)", marginTop: 2, height: 16 }}>
          <div style={{ width: "var(--pg-tl-label)", flexShrink: 0 }} />
          <div style={{ position: "relative", flex: 1, height: 16, minWidth: 0 }}>
            <div style={{ position: "absolute", top: 0, left: nowLeft, transform: "translateX(-50%)", fontSize: "0.6rem", fontWeight: 700, color: "var(--pg-on-accent)", background: "var(--pg-accent)", padding: "1px 6px", borderRadius: 3, whiteSpace: "nowrap" }}>{nowLabel}</div>
          </div>
        </div>
      )}
      {tracks.filter((tr) => isOn(tr.id)).map((tr, ti) => (
        <div key={ti} style={{ display: "flex", alignItems: "center", gap: "var(--pg-tl-gap)", marginTop: 7 }}>
          <div className="pg-timeline-label" style={{ width: "var(--pg-tl-label)", flexShrink: 0, fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: ".07em", color: "var(--pg-muted)", fontWeight: 700 }}>{tr.label}</div>
          <div style={{ position: "relative", flex: 1, minWidth: 0, height: 42, background: "var(--pg-track-bg)" }}>
            {tr.segs.map((g, gi) => {
              // Too thin to hold its name? Show the colored sliver and float the label into the
              // neighbour's empty space, bounded inside the track so narrow phones never overflow.
              const narrow = parseFloat(g.width) < 9;
              const toLeft = parseFloat(g.left) > 40;
              // A wide segment preceded by a right-floating sliver must clear that floated name.
              const prev = tr.segs[gi - 1];
              const prevFloatsRight = prev && parseFloat(prev.width) < 9 && parseFloat(prev.left) <= 40;
              const padLeft = prevFloatsRight ? prev.name.length * 10 + (prev.primary ? prev.primary.length * 7 + 12 : 0) + 64 : 11;
              if (narrow) {
                return (
                  <Fragment key={gi}>
                    <div title={g.primary ? `${g.name} · ${g.primary}` : g.name}
                      style={{ position: "absolute", top: 0, height: 42, boxShadow: "inset -1px 0 0 var(--pg-surface-2)", left: g.left, width: g.width, background: g.color, zIndex: 2 }} />
                    {!toLeft ? (
                      <div style={{ position: "absolute", top: 0, height: 42, left: g.left, right: 0, display: "flex", alignItems: "center", zIndex: 3, pointerEvents: "none" }}>
                        <div className="pg-tl-sliver-line" />
                        <div style={{ width: 0, height: 0, flexShrink: 0, borderTop: "5px solid transparent", borderBottom: "5px solid transparent", borderLeft: "8px solid var(--pg-seg-text)", opacity: 0.7, marginRight: 4 }} />
                        <div className="pg-tl-sliver-text" style={{ minWidth: 0, flex: 1, display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "1px 5px", whiteSpace: "nowrap", textShadow: "0 0 3px var(--pg-surface-2), 0 1px 2px var(--pg-surface-2)" }}>
                          <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--pg-seg-text)", lineHeight: 1.15 }}>{g.name}</span>
                          {g.primary && <span className="pg-tl-sliver-time" style={{ fontSize: "0.6875rem", color: "var(--pg-seg-text)", opacity: 0.8 }}>{g.primary}</span>}
                        </div>
                      </div>
                    ) : (
                      <div style={{ position: "absolute", top: 0, height: 42, left: 0, right: `calc(100% - ${g.left})`, display: "flex", alignItems: "center", justifyContent: "flex-end", zIndex: 3, pointerEvents: "none" }}>
                        <div className="pg-tl-sliver-text" style={{ minWidth: 0, flex: 1, display: "flex", alignItems: "baseline", justifyContent: "flex-end", flexWrap: "wrap", gap: "1px 5px", whiteSpace: "nowrap", textShadow: "0 0 3px var(--pg-surface-2), 0 1px 2px var(--pg-surface-2)" }}>
                          <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--pg-seg-text)", lineHeight: 1.15 }}>{g.name}</span>
                          {g.primary && <span className="pg-tl-sliver-time" style={{ fontSize: "0.6875rem", color: "var(--pg-seg-text)", opacity: 0.8 }}>{g.primary}</span>}
                        </div>
                        <div style={{ width: 0, height: 0, flexShrink: 0, borderTop: "5px solid transparent", borderBottom: "5px solid transparent", borderRight: "8px solid var(--pg-seg-text)", opacity: 0.7, marginLeft: 4 }} />
                        <div className="pg-tl-sliver-line" />
                      </div>
                    )}
                  </Fragment>
                );
              }
              return (
                <div key={gi} title={g.primary ? `${g.name} · ${g.primary}` : g.name}
                  style={{ position: "absolute", top: 0, height: 42, overflow: "hidden", boxShadow: "inset -1px 0 0 var(--pg-surface-2)", padding: "5px 11px", left: g.left, width: g.width, background: g.color, zIndex: 1 }}>
                  <div className={prevFloatsRight ? "pg-tl-seg-cleared" : undefined} style={{ paddingLeft: Math.max(0, padLeft - 11) }}>
                    <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--pg-seg-text)", whiteSpace: "nowrap", lineHeight: 1.15 }}>{g.name}</div>
                    <div style={{ fontSize: "0.6875rem", color: "var(--pg-seg-text)", opacity: 0.8, whiteSpace: "nowrap", marginTop: 1 }}>{g.primary}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {/* Muhurta windows — Amrita / Varjyam / Durmuhurtam (one row each; all durmuhūrtas share a row).
          Consecutive regions alternate their times ABOVE / BELOW the bar line so the end-time of one
          and the start-time of the next can never collide, however close the regions are. */}
      {windowRows.filter((w) => isOn(w.id) && w.segs.length > 0).map((w, wi) => {
        const staggered = w.segs.length > 1;   // only durmuhūrta rows can hold ≥2 regions
        return (
          <div key={`w${wi}`} style={{ display: "flex", alignItems: "center", gap: "var(--pg-tl-gap)", marginTop: 6 }}>
            <div className="pg-timeline-label" style={{ width: "var(--pg-tl-label)", flexShrink: 0, fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--pg-muted)", fontWeight: 700 }}>{w.label}</div>
            <div style={{ position: "relative", flex: 1, minWidth: 0, height: staggered ? 36 : 22, background: "transparent" }}>
              {w.segs.map((s, si) => {
                const startTxt = winStart(s.range, s.mode);
                const endTxt = winEnd(s.range, s.mode);
                const barTop = staggered ? 12 : 0;   // bar sits on the middle line when staggered
                const lblTop = !staggered ? 0 : (si % 2 === 0 ? -2 : 24);   // even → above, odd → below
                const lblStyle: React.CSSProperties = { fontSize: "0.75rem", fontWeight: 600, color: "var(--pg-ink)", whiteSpace: "nowrap" };
                return (
                  <Fragment key={si}>
                    {startTxt && (
                      <div style={{ position: "absolute", top: lblTop, height: staggered ? 14 : 22, left: 0, right: `calc(100% - ${s.left})`, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 6, overflow: "hidden" }}>
                        <span style={lblStyle}>{startTxt}</span>
                      </div>
                    )}
                    <div style={{ position: "absolute", top: barTop, height: staggered ? 12 : 22, left: s.left, width: s.width, background: w.color }} />
                    {endTxt && (
                      <div style={{ position: "absolute", top: lblTop, height: staggered ? 14 : 22, left: `calc(${s.left} + ${s.width})`, right: 0, display: "flex", alignItems: "center", paddingLeft: 6, overflow: "hidden" }}>
                        <span style={lblStyle}>{endTxt}</span>
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </div>
        );
      })}
      {pataBand && isOn("pata") && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--pg-tl-gap)", marginTop: 6 }}>
          <div className="pg-timeline-label" style={{ width: "var(--pg-tl-label)", flexShrink: 0, fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--pg-accent)", fontWeight: 700 }}>{pataBand.name}</div>
          <div style={{ position: "relative", flex: 1, minWidth: 0, height: 22 }}>
            <div style={{ position: "absolute", top: 0, height: 22, left: pataBand.left, width: pataBand.width, background: "rgba(56,189,248,0.28)", border: "1px solid var(--pg-accent)" }} />
            {/* start edge marker */}
            <div style={{ position: "absolute", top: -13, left: pataBand.left, fontSize: "0.5625rem", color: "var(--pg-faint)", whiteSpace: "nowrap" }}>{te ? "ప్రారంభం" : "start"}</div>
            {/* madhya (krānti-sāmya) tick + label */}
            {pataBand.midPct && <>
              <div style={{ position: "absolute", top: -2, height: 26, left: pataBand.midPct, borderLeft: "2px solid var(--pg-accent)", transform: "translateX(-1px)" }} />
              <div style={{ position: "absolute", top: -13, left: pataBand.midPct, transform: "translateX(-50%)", fontSize: "0.5625rem", color: "var(--pg-accent)", fontWeight: 700, whiteSpace: "nowrap" }}>{te ? "మధ్య" : "mid"}</div>
            </>}
            <div style={{ position: "absolute", top: 0, height: 22, left: `calc(${pataBand.left} + ${pataBand.width})`, right: 0, display: "flex", alignItems: "center", paddingLeft: 7 }}>
              <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--pg-ink)", overflowWrap: "anywhere" }}>
                {te ? "ప్రా" : "S"} {pataBand.start}{pataBand.mid ? ` · ${te ? "మ" : "M"} ${pataBand.mid}` : ""} · {te ? "అం" : "E"} {pataBand.end}
              </span>
            </div>
          </div>
        </div>
      )}
      {pins.length > 0 && isOn("graha") && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--pg-tl-gap)", marginTop: 16 }}>
          <div className="pg-timeline-label" style={{ width: "var(--pg-tl-label)", flexShrink: 0, fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: ".07em", color: "var(--pg-muted)", fontWeight: 700, paddingTop: 6 }}>{L.graha}</div>
          <div style={{ position: "relative", flex: 1, minWidth: 0, height: 64, borderTop: "1px dashed var(--pg-border)" }}>
            {pins.map((p, pi) => {
              // pins are in chronological (= x-position) order; drop every other label into a
              // lower lane (with a short connector) so neighbours close in time don't collide.
              const low = pi % 2 === 1;
              return (
                <div key={pi} style={{ position: "absolute", top: 4, transform: "translateX(-50%)", left: p.left, textAlign: "center" }}>
                  <div style={{ width: 9, height: 9, background: "var(--pg-pin)", borderRadius: "50%", margin: "0 auto" }} />
                  {low && <div style={{ width: 1, height: 26, background: "var(--pg-border-soft)", margin: "2px auto 0" }} />}
                  <div style={{ marginTop: low ? 2 : 4, fontSize: "0.6875rem", fontWeight: 600, color: "var(--pg-ink)", whiteSpace: "nowrap" }}>{p.label}</div>
                  <div style={{ fontSize: "0.625rem", color: "var(--pg-faint)", whiteSpace: "nowrap" }}>{p.time}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* Gowri (Choghadiya) — last row; 8 day + 8 night periods, green = auspicious, red = inauspicious; local names + start time */}
      {isOn("gowri") && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--pg-tl-gap)", marginTop: 12 }}>
          <div className="pg-timeline-label" style={{ width: "var(--pg-tl-label)", flexShrink: 0, fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--pg-muted)", fontWeight: 700 }}>{L.gowri}</div>
          <div className="pg-gowri-track" style={{ position: "relative", flex: 1, minWidth: 0, height: 34 }}>
            {gowri.map((g, gi) => {
              const start = ghatiToClock(g.a);
              const end = ghatiToClock(g.b);
              return (
                <div className="pg-gowri-cell" key={gi} title={`${g.te} · ${start}–${end}`} style={{ position: "absolute", top: 0, height: 34, left: g.left, width: g.width, background: g.bad ? "rgba(239,68,68,0.55)" : "rgba(34,197,94,0.5)", boxShadow: "inset -1px 0 0 var(--pg-surface-2)", overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.15 }}>
                  <span style={{ fontSize: "0.5625rem", fontWeight: 700, color: "var(--pg-on-band)", whiteSpace: "nowrap" }}>{g.te}</span>
                  <span style={{ fontSize: "0.5rem", color: "var(--pg-on-band)", opacity: 0.8, whiteSpace: "nowrap", marginTop: 1 }}>{start}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
/* ───────── home ───────── */
function HomeScreen(props: {
  L: Labels; te: boolean; d: DayData; dateLine: string; shakaLine: string; locName: string; pickerDate: string;
  locOf: (o: Bilingual) => string; dat: (s: string | number) => string;
  fmtC: (c: Clock | null) => string | null; pair: (s: { ghati: string | null; clock: Clock | null }) => { primary: string; secondary: string | null; pg: boolean };
  method: string;
  onOpenDaily: () => void; onOpenCal: () => void;
  isToday: boolean;
}) {
  const { L, te, d, dateLine, shakaLine, locName, pickerDate, locOf, dat, fmtC, pair, method, onOpenDaily, onOpenCal, isToday } = props;
  const homeFields = [
    { label: L.tithi, name: locOf(d.tithi[0]), val: pair(d.tithi[0]).primary },
    { label: L.nakshatra, name: `${locOf(d.nakshatra[0])} · ${L.pada} ${dat(d.nakshatra[0].pada ?? "")}`, val: pair(d.nakshatra[0]).primary },
  ];
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16, alignItems: "start" }}>
        <div className="pg-card" style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", padding: "22px 24px" }}>
          <div style={{ fontSize: "0.6875rem", letterSpacing: ".14em", textTransform: "uppercase", color: "var(--pg-accent)", fontWeight: 700 }}>{isToday ? L.today : L.dateLbl}</div>
          <h1 className="pg-title" style={{ fontSize: "clamp(24px,4vw,34px)", fontWeight: 700, color: "var(--pg-ink)", marginTop: 7, lineHeight: 1.1 }}>{dateLine}</h1>
          <div style={{ color: "var(--pg-muted)", marginTop: 4, fontSize: "0.9375rem" }}>{shakaLine} &nbsp;·&nbsp; {locName}</div>
          <div style={{ marginTop: 18, display: "flex", gap: 30, flexWrap: "wrap" }}>
            {homeFields.map((h, i) => (
              <div key={i}>
                <div style={{ fontSize: "0.625rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-faint)", fontWeight: 600 }}>{h.label}</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 600, color: "var(--pg-ink)", marginTop: 3 }}>{h.name}</div>
                <div style={{ fontSize: "0.9375rem", color: "var(--pg-accent)", fontWeight: 600, marginTop: 1 }}>{h.val}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 18, display: "flex", gap: 24, borderTop: "1px solid var(--pg-border-soft)", paddingTop: 14 }}>
            <div><span style={{ fontSize: "0.625rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-faint)" }}>{L.sunrise}</span><div style={{ fontSize: "1.0625rem", fontWeight: 600 }}>{fmtC(d.sunrise)}</div></div>
            <div><span style={{ fontSize: "0.625rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-faint)" }}>{L.sunset}</span><div style={{ fontSize: "1.0625rem", fontWeight: 600 }}>{fmtC(d.sunset)}</div></div>
          </div>
          <button onClick={onOpenDaily} style={{ marginTop: 20, padding: "12px 22px", background: "var(--pg-accent)", color: "var(--pg-on-accent)", border: "none", fontSize: "1rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{L.openDaily} →</button>
        </div>

        <div className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", padding: "14px 15px", alignSelf: "start" }}>
          <div style={{ fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".1em", color: "var(--pg-muted)", fontWeight: 700 }}>{L.pickTitle}</div>
          <div style={{ marginTop: 8, fontSize: "0.8125rem", color: "var(--pg-muted)", lineHeight: 1.5 }}>{pickerDate} · {locName}</div>
          <button onClick={onOpenCal} style={{ marginTop: 12, width: "100%", padding: 8, background: "var(--pg-surface-2)", color: "var(--pg-accent)", border: "1px solid var(--pg-accent)", fontSize: "0.875rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{L.calendar} →</button>
        </div>
      </div>

      <div style={{ marginTop: 16, padding: "9px 14px", background: "var(--pg-method-bg)", borderLeft: "3px solid var(--pg-accent)", fontSize: "0.8125rem", color: "var(--pg-muted)", fontStyle: "italic" }}>{method}</div>
    </div>
  );
}

/* ───────── calendar ───────── */
function CalendarScreen({ L, te, locName, dateIso, todayIso, dat, location, onPick }: {
  L: Labels; te: boolean; locName: string; dateIso: string; todayIso: string | null;
  dat: (s: string | number) => string;
  location: { lat: number; lon: number; location_name: string };
  onPick: (iso: string) => void;
}) {
  const t = useTranslations("App");
  const router = useRouter();
  const sp = useSearchParams();
  const calTab = sp.get("tab") === "festivals" ? "festivals" : "calendar";
  const goTab = (tab: "calendar" | "festivals") =>
    router.replace(tab === "calendar" ? "/?s=calendar" : "/?s=calendar&tab=festivals");
  const [calendarSystem, setCalendarSystem] = useState<"saura" | "chandra" | "gregorian" | "vedic">("gregorian");
  const [rangeMode, setRangeMode] = useState<"month" | "range" | "year">("month");
  const currentMonthStart = `${dateIso.slice(0, 7)}-01`;
  const currentMonthEndDate = new Date(`${currentMonthStart}T12:00:00`);
  currentMonthEndDate.setMonth(currentMonthEndDate.getMonth() + 1, 0);
  const currentMonthEnd = `${currentMonthEndDate.getFullYear()}-${String(currentMonthEndDate.getMonth() + 1).padStart(2, "0")}-${String(currentMonthEndDate.getDate()).padStart(2, "0")}`;
  const [rangeStart, setRangeStart] = useState(currentMonthStart);
  const [rangeEnd, setRangeEnd] = useState(currentMonthEnd);
  const [rangeYear, setRangeYear] = useState(Number(dateIso.slice(0, 4)));
  const sel = new Date(`${dateIso}T12:00:00`);
  const year = sel.getFullYear();
  const month = sel.getMonth();               // 0-11
  const firstDow = new Date(year, month, 1).getDay();     // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = sel.toLocaleDateString(te ? "te-IN" : "en-GB", { month: "long", year: "numeric" });
  const pad = (n: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
  const inWindow = (n: number) => { const iso = pad(n); return iso >= COVERAGE_MIN && iso <= COVERAGE_MAX; };
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const dows = [t("dow.sun"), t("dow.mon"), t("dow.tue"), t("dow.wed"), t("dow.thu"), t("dow.fri"), t("dow.sat")];
  const selectedRange = useMemo(() => {
    if (rangeMode === "year") return { start: `${rangeYear}-01-01`, end: `${rangeYear}-12-31` };
    if (rangeMode === "month") return { start: rangeStart.slice(0, 7) + "-01", end: rangeEnd };
    return rangeStart <= rangeEnd ? { start: rangeStart, end: rangeEnd } : { start: rangeEnd, end: rangeStart };
  }, [rangeEnd, rangeMode, rangeStart, rangeYear]);
  const [calendarDays, setCalendarDays] = useState<{ date: string; masa?: string; saura_masa?: string }[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const loadCalendarDays = async () => {
      setCalendarLoading(true);
      const dates: string[] = [];
      const lookupStart = new Date(`${selectedRange.start}T12:00:00`);
      const lookupEnd = new Date(`${selectedRange.end}T12:00:00`);
      if (calendarSystem !== "gregorian") {
        lookupStart.setDate(lookupStart.getDate() - 45);
        lookupEnd.setDate(lookupEnd.getDate() + 45);
      }
      const coverageStart = new Date(`${COVERAGE_MIN}T12:00:00`);
      const coverageEnd = new Date(`${COVERAGE_MAX}T12:00:00`);
      if (lookupStart < coverageStart) lookupStart.setTime(coverageStart.getTime());
      if (lookupEnd > coverageEnd) lookupEnd.setTime(coverageEnd.getTime());
      const cursor = lookupStart;
      const end = lookupEnd;
      while (cursor <= end && dates.length < 400) {
        dates.push(cursor.toISOString().slice(0, 10));
        cursor.setDate(cursor.getDate() + 1);
      }
      try {
        const qs = dailyPanchangSearchParams(location);
        const rows: ({ date: string; masa?: string; saura_masa?: string } | null)[] = [];
        for (let offset = 0; offset < dates.length; offset += 8) {
          const batch = dates.slice(offset, offset + 8);
          const batchRows = await Promise.all(batch.map(async (date) => {
            try {
              const controller = new AbortController();
              const timeout = window.setTimeout(() => controller.abort(), 6000);
              const response = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${date}?${qs}`, { signal: controller.signal });
              window.clearTimeout(timeout);
              if (!response.ok) return null;
              const value = await response.json() as { masa?: string; saura_masa?: string };
              return { date, masa: value.masa, saura_masa: value.saura_masa };
            } catch {
              return null;
            }
          }));
          rows.push(...batchRows);
        }
        if (!cancelled) setCalendarDays(rows.filter((row) => row !== null));
      } finally {
        if (!cancelled) setCalendarLoading(false);
      }
    };
    void loadCalendarDays();
    return () => { cancelled = true; };
  }, [location.lat, location.lon, location.location_name, selectedRange.start, selectedRange.end, calendarSystem]);
  const monthRange = useMemo(() => {
    const chandraNames = te ? ["చైత్రము", "వైశాఖము", "జ్యేష్ఠము", "ఆషాఢము", "శ్రావణము", "భాద్రపదము", "ఆశ్వయుజము", "కార్తీకము", "మార్గశిరము", "పుష్యము", "మాఘము", "ఫాల్గుణము"] : ["Chaitra", "Vaiśākha", "Jyeṣṭha", "Āṣāḍha", "Śrāvaṇa", "Bhādrapada", "Āśvayuja", "Kārtika", "Mārgaśīrṣa", "Pauṣa", "Māgha", "Phālguna"];
    const sauraNames = te ? ["మేష మాసం", "వృషభ మాసం", "మిథున మాసం", "కర్కాటక మాసం", "సింహ మాసం", "కన్యా మాసం", "తులా మాసం", "వృశ్చిక మాసం", "ధనుర్మాసం", "మకర మాసం", "కుంభ మాసం", "మీన మాసం"] : ["Mesha", "Vrishabha", "Mithuna", "Karkataka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanur", "Makara", "Kumbha", "Meena"];
    const vedicNames = te ? ["మధు", "మాధవ", "శుక్ర", "శుచి", "నభస్", "నభస్య", "ఇష", "ఊర్జ", "సహస్", "సహస్య", "తపస్", "తపస్య"] : ["Madhu", "Mādhava", "Śukra", "Śuchi", "Nabhas", "Nabhasya", "Iṣa", "Ūrja", "Sahas", "Sahasya", "Tapas", "Tapasya"];
    const result: { label: string; start: string; end: string }[] = [];
    if (calendarDays.length > 0 && calendarSystem !== "gregorian") {
      const names = calendarSystem === "saura" ? sauraNames : calendarSystem === "vedic" ? vedicNames : chandraNames;
      const groups = new Map<string, { start: string; end: string }>();
      for (const row of calendarDays) {
        const key = calendarSystem === "saura" ? row.saura_masa : row.masa;
        if (!key) continue;
        const item = groups.get(key);
        if (item) item.end = row.date;
        else groups.set(key, { start: row.date, end: row.date });
      }
      for (const [key, dates] of groups) {
        if (dates.end < selectedRange.start || dates.start > selectedRange.end) continue;
        const index = Math.max(0, ["Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashwayuja", "Kartika", "Margashira", "Pushya", "Magha", "Phalguna", "Mesha", "Vrishabha", "Mithuna", "Karkataka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanur", "Makara", "Kumbha", "Meena"].findIndex((name) => key.toLowerCase().includes(name.toLowerCase())));
        result.push({ label: calendarSystem === "vedic" ? (names[index % 12] || key) : key, start: dates.start, end: dates.end });
      }
      if (rangeMode === "month" && selectedRange.start === selectedRange.end) {
        const anchor = selectedRange.start;
        const anchorRow = calendarDays.find((row) => row.date === anchor);
        const anchorKey = anchorRow && (calendarSystem === "saura" ? anchorRow.saura_masa : anchorRow.masa);
        const exact = anchorKey ? groups.get(anchorKey) : undefined;
        return [{
          label: names[Math.max(0, ["Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashwayuja", "Kartika", "Margashira", "Pushya", "Magha", "Phalguna", "Mesha", "Vrishabha", "Mithuna", "Karkataka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanur", "Makara", "Kumbha", "Meena"].findIndex((name) => anchorKey?.toLowerCase().includes(name.toLowerCase()))) % 12] || anchorKey || "—",
          start: exact?.start || "",
          end: exact?.end || "",
        }];
      }
      return result;
    }
    if (calendarSystem !== "gregorian") {
      return [{ label: te ? "డేటా అందుబాటులో లేదు" : "Data unavailable", start: "", end: "" }];
    }
    const cursor = new Date(`${selectedRange.start.slice(0, 7)}-01T12:00:00`);
    const last = new Date(`${selectedRange.end.slice(0, 7)}-01T12:00:00`);
    while (cursor <= last) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const first = `${y}-${String(m + 1).padStart(2, "0")}-01`;
      const endDate = new Date(y, m + 1, 0);
      const end = `${y}-${String(m + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
      const label = cursor.toLocaleDateString(te ? "te-IN" : "en-GB", { month: "long", year: "numeric" });
      result.push({ label, start: first < selectedRange.start ? selectedRange.start : first, end: end > selectedRange.end ? selectedRange.end : end });
      cursor.setMonth(m + 1, 1);
    }
    return result;
  }, [calendarDays, calendarSystem, selectedRange, te]);
  const visualPeriods = useMemo(() => monthRange.flatMap((period) => {
    if (!period.start || !period.end) return [];
    const parts: { label: string; start: string; end: string }[] = [];
    const cursor = new Date(`${period.start.slice(0, 7)}-01T12:00:00`);
    const last = new Date(`${period.end.slice(0, 7)}-01T12:00:00`);
    while (cursor <= last) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const first = `${y}-${String(m + 1).padStart(2, "0")}-01`;
      const lastDate = new Date(y, m + 1, 0);
      const lastIso = `${y}-${String(m + 1).padStart(2, "0")}-${String(lastDate.getDate()).padStart(2, "0")}`;
      const partStart = first < period.start ? period.start : first;
      const partEnd = lastIso > period.end ? period.end : lastIso;
      const clippedStart = partStart < selectedRange.start ? selectedRange.start : partStart;
      const clippedEnd = partEnd > selectedRange.end ? selectedRange.end : partEnd;
      if (clippedStart <= clippedEnd) {
        parts.push({ label: `${period.label} · ${cursor.toLocaleDateString(te ? "te-IN" : "en-GB", { month: "long", year: "numeric" })}`, start: clippedStart, end: clippedEnd });
      }
      cursor.setMonth(m + 1, 1);
    }
    return parts;
  }), [monthRange, te]);
  return (
    <div>
      {/* ── Tab switcher: Calendar | Festivals | Wall Calendar ── */}
      <div style={{ display: "flex", gap: 6, marginBottom: 18, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 4, padding: "4px", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", borderRadius: 10, width: "fit-content" }}>
          {(["calendar", "festivals"] as const).map((tab) => {
            const active = calTab === tab;
            const label = tab === "calendar"
              ? (te ? "సాధారణ క్యాలెండర్" : "Standard Calendar")
              : (te ? "పండుగలు / జాబితా" : "Festival Catalog");
            return (
              <button
                key={tab}
                type="button"
                onClick={() => goTab(tab)}
                style={{
                  padding: "8px 20px",
                  borderRadius: 7,
                  border: "none",
                  fontSize: "0.875rem",
                  fontWeight: active ? 700 : 500,
                  cursor: "pointer",
                  background: active ? "var(--pg-accent)" : "transparent",
                  color: active ? "var(--pg-on-accent)" : "var(--pg-ink)",
                  transition: "background 0.18s, color 0.18s",
                }}
              >
                {tab === "festivals" && <span style={{ marginInlineEnd: 6 }}>🎉</span>}{label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => router.push(`/printed-layout?style=traditional_wall&mb=lunar&from=${dateIso}`)}
          style={{
            padding: "8px 18px",
            borderRadius: 10,
            border: "1.5px solid var(--pg-accent)",
            fontSize: "0.875rem",
            fontWeight: 800,
            cursor: "pointer",
            background: "var(--pg-method-bg, rgba(166,50,28,0.08))",
            color: "var(--pg-accent)",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.45rem",
            boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
          }}
        >
          🖼️ {te ? "సాంప్రదాయ గోడ క్యాలెండర్ (Wall Calendar)" : "Traditional Wall Calendar"} →
        </button>
      </div>

      {/* ── Festivals tab ── */}
      {calTab === "festivals" && (
        <div style={{ margin: "0 -4px" }}>
          <FestivalCatalogView />
        </div>
      )}

      {/* ── Calendar tab ── */}
      {calTab === "calendar" && <>
      <div className="pg-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14, padding: 12, background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)" }}>
        <strong style={{ marginInlineEnd: 4 }}>{te ? "క్యాలెండర్ విధానం" : "Calendar system"}</strong>
        {[{ id: "saura" as const, label: te ? "సౌరమాసం" : "Sauramāsa" }, { id: "chandra" as const, label: te ? "చాంద్రమానం" : "Chāndra" }, { id: "gregorian" as const, label: te ? "గ్రెగోరియన్" : "Gregorian" }, { id: "vedic" as const, label: te ? "వేద మాసాలు" : "Vedic months" }].map((option) => (
          <button key={option.id} type="button" className="date-picker" onClick={() => setCalendarSystem(option.id)} style={{ padding: "7px 12px", borderColor: calendarSystem === option.id ? "var(--pg-accent)" : "var(--pg-border)", color: calendarSystem === option.id ? "var(--pg-accent)" : "var(--pg-ink)", fontWeight: calendarSystem === option.id ? 700 : 500 }}>{option.label}</button>
        ))}
      </div>
      {/* month is driven by the unified filter bar's ‹ › above */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <h1 className="pg-title" style={{ fontSize: "clamp(20px,3vw,27px)", fontWeight: 700, color: "var(--pg-ink)", margin: 0 }}>{monthLabel}</h1>
        <span style={{ fontSize: "0.875rem", color: "var(--pg-muted)" }}>{locName}</span>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: "0.8125rem", color: "var(--pg-faint)", fontStyle: "italic" }}>{L.tapDate}</span>
      </div>
      <div className="pg-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14, padding: 12, background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)" }}>
        {[{ id: "month" as const, label: te ? "నెల పరిధి" : "Month to month" }, { id: "range" as const, label: te ? "తేదీ పరిధి" : "Date to date" }, { id: "year" as const, label: te ? "సంవత్సరం" : "Full year" }].map((option) => (
          <button key={option.id} type="button" className="date-picker" onClick={() => setRangeMode(option.id)} style={{ padding: "7px 12px", borderColor: rangeMode === option.id ? "var(--pg-accent)" : "var(--pg-border)", color: rangeMode === option.id ? "var(--pg-accent)" : "var(--pg-ink)", fontWeight: rangeMode === option.id ? 700 : 500 }}>{option.label}</button>
        ))}
        {rangeMode === "year" ? (
          <input aria-label="Calendar year" type="number" min="2027" max="2028" value={rangeYear} onChange={(event) => setRangeYear(Number(event.target.value) || rangeYear)} style={{ width: 100, padding: "7px 9px", border: "1px solid var(--pg-border)", borderRadius: 6, font: "inherit" }} />
        ) : (
          <>
            <input aria-label="Range start" type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} style={{ padding: "7px 9px", border: "1px solid var(--pg-border)", borderRadius: 6, font: "inherit" }} />
            <span aria-hidden="true">→</span>
            <input aria-label="Range end" type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} style={{ padding: "7px 9px", border: "1px solid var(--pg-border)", borderRadius: 6, font: "inherit" }} />
          </>
        )}
      </div>
      <section className="pg-card" style={{ marginBottom: 14, padding: 14, background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)" }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>{te ? "ఎంచుకున్న కాలం" : "Selected period"}</div>
        {calendarLoading ? <div style={{ color: "var(--pg-muted)", marginBottom: 8 }}>{te ? "కాలం లెక్కిస్తోంది…" : "Calculating period boundaries…"}</div> : null}
        <div style={{ display: "grid", gap: 6 }}>
          {monthRange.map((item) => <div key={item.label} style={{ display: "grid", gridTemplateColumns: "minmax(150px, 1fr) minmax(110px, auto) minmax(110px, auto)", gap: 10, alignItems: "center", padding: "8px 10px", borderBottom: "1px solid var(--pg-border-soft)" }}><strong>{item.label}</strong><span>{item.start || "—"}</span><span>{item.end || "—"}</span></div>)}
        </div>
      </section>
      {calendarSystem === "gregorian" && monthRange.length <= 1 && <div className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>
          {dows.map((w) => <div key={w} style={{ padding: "11px 6px", textAlign: "center", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--pg-faint)", fontWeight: 600, borderBottom: "1px solid var(--pg-border-soft)" }}>{w}</div>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>
          {cells.map((c, i) => {
            const cellIso = c ? pad(c) : "";
            const isSel = c != null && cellIso === dateIso;
            const isToday = c != null && cellIso === todayIso;
            const enabled = c != null && inWindow(c);
            return (
              <div key={i} onClick={enabled ? () => onPick(cellIso) : undefined} style={{
                minHeight: 66, padding: 8, borderRight: "1px solid var(--pg-border-soft)", borderBottom: "1px solid var(--pg-border-soft)",
                cursor: enabled ? "pointer" : "default",
                background: isSel ? "var(--pg-accent)" : c ? "var(--pg-surface-2)" : "var(--pg-surface-3)",
                opacity: c && !enabled ? 0.3 : 1,
              }}>
                {c && <span style={{ fontSize: "1rem", fontWeight: 600, color: isSel ? "var(--pg-on-accent)" : "var(--pg-ink)" }}>{dat(c)}</span>}
                {isToday && <span style={{ display: "block", marginTop: 4, fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: ".08em", color: isSel ? "var(--pg-on-accent)" : "var(--pg-accent)", fontWeight: 700 }}>{L.today}</span>}
                {isSel && !isToday && <span style={{ display: "block", marginTop: 4, fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: ".08em", color: "var(--pg-on-accent)", opacity: 0.8 }}>{t("calendarSelected")}</span>}
              </div>
            );
          })}
        </div>
      </div>}
      {calendarSystem !== "gregorian" && visualPeriods.length === 1 && visualPeriods[0]?.start && visualPeriods[0]?.end && (() => {
        const period = visualPeriods[0];
        const startDate = new Date(`${period.start}T12:00:00`);
        const endDate = new Date(`${period.end}T12:00:00`);
        const y = startDate.getFullYear();
        const m = startDate.getMonth();
        const first = new Date(y, m, 1).getDay();
        const count = new Date(y, m + 1, 0).getDate();
        const days = [...Array.from({ length: first }, () => null), ...Array.from({ length: count }, (_, i) => i + 1)];
        return <div className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", fontWeight: 700, borderBottom: "1px solid var(--pg-border-soft)" }}>{period.label} ({period.start} → {period.end})</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>{dows.map((w) => <div key={w} style={{ padding: "8px 4px", textAlign: "center", fontSize: "0.6875rem", color: "var(--pg-faint)", borderBottom: "1px solid var(--pg-border-soft)" }}>{w}</div>)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>{days.map((day, i) => {
            const iso = day ? `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "";
            const inPeriod = Boolean(day) && iso >= period.start && iso <= period.end;
            return <div key={i} onClick={inPeriod ? () => onPick(iso) : undefined} style={{ minHeight: 58, padding: 7, borderRight: "1px solid var(--pg-border-soft)", borderBottom: "1px solid var(--pg-border-soft)", cursor: inPeriod ? "pointer" : "default", background: iso === dateIso ? "var(--pg-accent)" : "var(--pg-surface-2)" }}><span style={{ color: iso === dateIso ? "var(--pg-on-accent)" : "var(--pg-ink)", fontWeight: 600 }}>{inPeriod ? dat(day as number) : ""}</span></div>;
          })}</div>
        </div>;
      })()}
      {(monthRange.length > 1 || (calendarSystem !== "gregorian" && visualPeriods.length > 1)) && (
        <div style={{ display: "grid", gap: 14 }}>
          {visualPeriods.map((period) => {
            const monthDate = new Date(`${period.start || dateIso}T12:00:00`);
            const y = monthDate.getFullYear();
            const m = monthDate.getMonth();
            const first = new Date(y, m, 1).getDay();
            const count = new Date(y, m + 1, 0).getDate();
            const days = [...Array.from({ length: first }, () => null), ...Array.from({ length: count }, (_, i) => i + 1)];
            return <div key={period.label} className="pg-card" style={{ background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", overflow: "hidden" }}>
              <div style={{ padding: "10px 14px", fontWeight: 700, borderBottom: "1px solid var(--pg-border-soft)" }}>{period.label} <span style={{ fontWeight: 400, color: "var(--pg-muted)", fontSize: "0.75rem" }}>({period.start || "—"} → {period.end || "—"})</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>{dows.map((w) => <div key={w} style={{ padding: "8px 4px", textAlign: "center", fontSize: "0.6875rem", color: "var(--pg-faint)", borderBottom: "1px solid var(--pg-border-soft)" }}>{w}</div>)}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)" }}>{days.map((day, i) => {
                const iso = day ? `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "";
                const enabled = Boolean(day) && iso >= COVERAGE_MIN && iso <= COVERAGE_MAX && iso >= period.start && iso <= period.end;
                return <div key={i} onClick={enabled ? () => onPick(iso) : undefined} style={{ minHeight: 52, padding: 7, borderRight: "1px solid var(--pg-border-soft)", borderBottom: "1px solid var(--pg-border-soft)", cursor: enabled ? "pointer" : "default", background: iso === dateIso ? "var(--pg-accent)" : day ? "var(--pg-surface-2)" : "var(--pg-surface-3)" }}><span style={{ color: iso === dateIso ? "var(--pg-on-accent)" : "var(--pg-ink)", fontWeight: 600 }}>{enabled ? dat(day as number) : ""}</span></div>;
              })}</div>
            </div>;
          })}
        </div>
      )}
      </>}
    </div>
  );
}

/* ───────── settings ───────── */
function SettingsScreen({ L, theme, onTheme, font, onFont, fontSize = "normal", onFontSize, lang, onLang, unit, onUnit, numerals, onNumeral, showSecondary, onShowSecondary, eventOrderMode, onEventOrderMode, seg }: {
  L: Labels; theme: Theme; onTheme: (t: Theme) => void;
  font: Font; onFont: (f: Font) => void;
  fontSize?: FontSizeScale; onFontSize?: (s: FontSizeScale) => void;
  lang: Lang; onLang: (l: Lang) => void; unit: Unit; onUnit: (u: Unit) => void;
  numerals: NumeralMap; onNumeral: (section: NumeralSection, n: Numerals) => void;
  showSecondary: boolean; onShowSecondary: (b: boolean) => void;
  eventOrderMode: "chronological" | "grouped"; onEventOrderMode: (m: "chronological" | "grouped") => void;
  seg: (a: boolean) => React.CSSProperties;
}) {
  const t = useTranslations("App");
  const isTe = lang === "te" || lang === "te-en";
  const themeCard = (themeKey: Theme, title: string, swatches: string[]) => {
    const active = theme === themeKey;
    return (
      <button className="pg-card" onClick={() => onTheme(themeKey)} style={{
        textAlign: "left", cursor: "pointer", fontFamily: "inherit", padding: 16, flex: "1 1 200px",
        background: "var(--pg-surface-2)", border: `2px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
      }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          {swatches.map((c, i) => <span key={i} style={{ width: 26, height: 26, borderRadius: 4, background: c, border: "1px solid rgba(0,0,0,0.15)" }} />)}
        </div>
        <div style={{ fontSize: "0.9375rem", fontWeight: 700, color: "var(--pg-ink)" }}>{title}</div>
        <div style={{ marginTop: 6, fontSize: "0.75rem", color: active ? "var(--pg-accent)" : "var(--pg-faint)", fontWeight: 600 }}>{active ? t("settingsPanel.selected") : t("settingsPanel.choose")}</div>
      </button>
    );
  };
  const block: React.CSSProperties = { background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", padding: "16px 18px", marginTop: 14 };
  const headStyle: React.CSSProperties = { fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: ".12em", color: "var(--pg-accent)", fontWeight: 700, marginBottom: 12 };
  const rowStyle: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "8px 0" };
  const rowLbl: React.CSSProperties = { fontSize: "0.875rem", color: "var(--pg-ink)", fontWeight: 600 };

  return (
    <div style={{ maxWidth: 640 }}>
      <h1 className="pg-title" style={{ fontSize: "clamp(20px,3vw,27px)", fontWeight: 700, color: "var(--pg-ink)", margin: "2px 0 4px" }}>{L.settings}</h1>

      <div className="pg-card" style={block}>
        <div style={headStyle}>{L.theme}</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {themeCard("paper", L.paper, ["#F4EEE1", "#A6321C", "#211B16"])}
          {themeCard("dark", L.dark, ["#11141F", "#00D2FF", "#FFFFFF"])}
        </div>
        <div style={{ marginTop: 10, fontSize: "0.75rem", color: "var(--pg-faint)" }}>
          {t("settingsPanel.themeNote")}
        </div>
      </div>

      {/* Font Size Scaling (Accessible Senior Options) */}
      <div className="pg-card" style={block}>
        <div style={headStyle}>
          {isTe ? "అక్షర పరిమాణం (Text Scaling — Senior Friendly)" : "Text Scaling (Senior Friendly)"}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            { scale: "normal" as const, title: isTe ? "సాధారణం (100%)" : "Standard (100%)", sub: isTe ? "ప్రామాణిక పరిమాణం" : "Default 16px font", sz: "1rem" },
            { scale: "large" as const, title: isTe ? "పెద్దది (115%)" : "Large (115%)", sub: isTe ? "సులభ పఠనం (Senior / 50+)" : "18.4px comfortable reading", sz: "1.15rem" },
            { scale: "xlarge" as const, title: isTe ? "చాలా పెద్దది (130%)" : "Extra Large (130%)", sub: isTe ? "స్పష్టమైన దృశ్యరూపం (Senior / 65+)" : "20.8px high-visibility mode", sz: "1.3rem" },
          ].map((item) => {
            const active = fontSize === item.scale;
            return (
              <button
                key={item.scale}
                type="button"
                className="pg-card"
                onClick={() => onFontSize?.(item.scale)}
                style={{
                  cursor: "pointer",
                  textAlign: "left",
                  padding: "12px 14px",
                  flex: "1 1 180px",
                  minWidth: 160,
                  background: "var(--pg-surface-2)",
                  border: `2px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
                }}
              >
                <div style={{ fontSize: item.sz, fontWeight: 700, color: "var(--pg-ink)", lineHeight: 1.25 }}>
                  {item.title}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--pg-muted)", marginTop: 4 }}>
                  {item.sub}
                </div>
                <div style={{ marginTop: 6, fontSize: "0.7rem", fontWeight: 750, color: active ? "var(--pg-accent)" : "var(--pg-faint)" }}>
                  {active ? "✓ " + (isTe ? "ప్రస్తుతం ఎంపికైంది" : "Active") : (isTe ? "ఎంచుకోండి" : "Select")}
                </div>
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: 10, fontSize: "0.75rem", color: "var(--pg-faint)" }}>
          {isTe
            ? "పెద్ద వయస్కుల సౌకర్యార్థం అక్షరాల పరిమాణం యాప్ మొత్తంలో ఒకేసారి మారుతుంది."
            : "Senior accessibility: increases readability across the entire application instantly."}
        </div>
      </div>

      <div className="pg-card" style={block}>
        <div style={headStyle}>{L.font}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {([["default", L.fontDefault], ["serif", "Spectral"], ["sans", "Space Grotesk"], ["inter", "Inter"], ["telugu", L.fontTelugu]] as [Font, string][]).map(([f, name]) => {
            const active = font === f;
            return (
              <button key={f} className="pg-card" onClick={() => onFont(f)} style={{
                cursor: "pointer", textAlign: "left", padding: "10px 14px", flex: "1 1 150px", minWidth: 140,
                background: "var(--pg-surface-2)", border: `2px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
                fontFamily: FONT_STACK[f],
              }}>
                <div style={{ fontSize: "1.25rem", fontWeight: 600, color: "var(--pg-ink)", lineHeight: 1.2 }}>పంచాంగం</div>
                <div style={{ fontSize: "0.875rem", color: "var(--pg-muted)", marginTop: 2 }}>Panchāngam 123</div>
                <div style={{ marginTop: 6, fontSize: "0.6875rem", fontWeight: 700, color: active ? "var(--pg-accent)" : "var(--pg-faint)" }}>{name}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pg-card" style={block}>
        <div style={headStyle}>{L.prefsTitle}</div>
        <div style={rowStyle}>
          <span style={rowLbl}>{L.language}</span>
          <div style={{ display: "flex" }}>
            <button onClick={() => onLang("te")} style={seg(lang === "te")}>తెలుగు</button>
            <button onClick={() => onLang("te-en")} style={seg(lang === "te-en")}>Telugu (Roman)</button>
            <button onClick={() => onLang("en")} style={seg(lang === "en")}>English</button>
          </div>
        </div>
        <div style={rowStyle}>
          <span style={rowLbl}>{L.primaryUnit}</span>
          <div style={{ display: "flex" }}>
            <button onClick={() => onUnit("ghati")} style={seg(unit === "ghati")}>{L.ghati}</button>
            <button onClick={() => onUnit("clock")} style={seg(unit === "clock")}>{L.clock}</button>
          </div>
        </div>
        <div style={{ ...rowStyle, borderTop: "1px solid var(--pg-border-soft)", marginTop: 4, paddingTop: 12 }}>
          <span style={{ ...rowLbl, opacity: 0.75 }}>{L.numerals}</span>
        </div>
        {([["traditional", L.secTraditional], ["clock", L.secClock], ["calendar", L.secCalendar], ["dates", L.secDates]] as [NumeralSection, string][]).map(([sec, label]) => (
          <div key={sec} style={rowStyle}>
            <span style={{ ...rowLbl, paddingLeft: 12, fontWeight: 500 }}>{label}</span>
            <div style={{ display: "flex" }}>
              <button onClick={() => onNumeral(sec, "telugu")} style={seg(numerals[sec] === "telugu")}>౧౨౩</button>
              <button onClick={() => onNumeral(sec, "english")} style={seg(numerals[sec] === "english")}>123</button>
            </div>
          </div>
        ))}
        <div style={rowStyle}>
          <span style={rowLbl}>{L.showSecondary}</span>
          <div style={{ display: "flex" }}>
            <button onClick={() => onShowSecondary(true)} style={seg(showSecondary)}>{L.on}</button>
            <button onClick={() => onShowSecondary(false)} style={seg(!showSecondary)}>{L.off}</button>
          </div>
        </div>
        <div style={rowStyle}>
          <span style={rowLbl}>{isTe ? "వర్జ్యం / అమృతం క్రమం" : "Varjyam / Amritam Order"}</span>
          <div style={{ display: "flex" }}>
            <button onClick={() => onEventOrderMode("chronological")} style={seg(eventOrderMode === "chronological")}>
              {isTe ? "కాలక్రమానుసారం" : "Chronological"}
            </button>
            <button onClick={() => onEventOrderMode("grouped")} style={seg(eventOrderMode === "grouped")}>
              {isTe ? "విడివిడి వరుసలు" : "Grouped Rows"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
