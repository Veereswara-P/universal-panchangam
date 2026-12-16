"use client";
import { useLocale, useTranslations } from "@/lib/i18n";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { COVERAGE_MIN, COVERAGE_MAX, clampToCoverage } from "@/lib/coverage";
import { usePanchangLocationId, usePanchangCustomLocation, getSignedCustomCoords } from "@/lib/usePanchangLocation";
import { resolvePanchangLocation } from "@/lib/location-presets";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { useDataName } from "@/lib/useDataName";
import { exportTable, type ExportFormat } from "@/lib/table-export";

/** One day's sunrise/sunset, as returned by GET /api/v1/sun-times. */
type SunTimeRow = {
  date: string;
  sunrise: string;
  sunset: string;
  dina_pramanam: string;
};

type SunTimesResponse = {
  count: number;
  from: string | null;
  to: string | null;
  rows: SunTimeRow[];
};

/**
 * English/Gregorian date cell. In Telugu locale, renders the Gregorian date with
 * Telugu month names (still the Gregorian calendar, just Telugu script). Mirrors
 * the formatter in the Month table page.
 */
function formatEnglishDateCell(iso: string, te: boolean): string {
  if (!iso) return "—";
  if (!te) {
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("te-IN", { day: "2-digit", month: "long", year: "numeric" });
}

/** Format 24h string "18:16" to 12h AM/PM string "06:16 PM" */
function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(":")) return time24;
  const parts = time24.split(":");
  let h = parseInt(parts[0]!, 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

/** Convert hours string "12.30 hours" to Ghaṭi-Vighaṭi format "30-45" */
function formatDinaGhati(dinaPramanamRaw: string): string {
  if (!dinaPramanamRaw) return "—";
  const num = parseFloat(dinaPramanamRaw);
  if (isNaN(num)) return dinaPramanamRaw;
  
  // 1 Hour = 2.5 Ghaṭis (60 ghaṭis = 24 hours)
  const totalGhati = num * 2.5;
  const ghati = Math.floor(totalGhati);
  const vighati = Math.round((totalGhati - ghati) * 60);

  return `${String(ghati).padStart(2, "0")}-${String(vighati).padStart(2, "0")}`;
}

/** Offset HH:MM time by delta minutes */
function shiftTimeHHMM(timeStr: string, deltaMinutes: number): string {
  if (!timeStr || !timeStr.includes(":")) return timeStr;
  const parts = timeStr.split(":");
  let h = parseInt(parts[0]!, 10);
  let m = parseInt(parts[1]!, 10);
  if (isNaN(h) || isNaN(m)) return timeStr;
  let tot = (h * 60 + m + Math.round(deltaMinutes) + 1440) % 1440;
  const newH = Math.floor(tot / 60);
  const newM = tot % 60;
  return `${String(newH).padStart(2, "0")}:${String(newM).padStart(2, "0")}`;
}

/** Offset decimal hours or Ghaṭi string */
function shiftDinaGhati(dinaRaw: string, deltaGhati: number): string {
  const num = parseFloat(dinaRaw);
  if (isNaN(num)) return dinaRaw;
  const totalGhati = Math.max(0, num * 2.5 + deltaGhati);
  const g = Math.floor(totalGhati);
  const v = Math.round((totalGhati - g) * 60);
  return `${String(g).padStart(2, "0")}-${String(v).padStart(2, "0")}`;
}

const EXPORT_FORMATS: ExportFormat[] = ["csv", "txt", "md", "doc", "pdf"];

import { Suspense } from "react";

export default function SunTimesPage() {
  return (
    <ErrorBoundary fallbackTitle="Sun Times Page Error">
      <Suspense>
        <SunTimesPageContent />
      </Suspense>
    </ErrorBoundary>
  );
}

function SunTimesPageContent() {
  const t = useTranslations("SunTimes");
  const te = useLocale() === "te";
  const dn = useDataName();

  // Filters are seeded from the URL query so they survive a locale switch (the page
  // remounts) and are shareable/bookmarkable. State stays the source of truth for
  // fetching; a mirror effect below writes changes back to the URL.
  const searchParams = useSearchParams();
  const [locationPresetId] = usePanchangLocationId();
  const [sharedCustomLocation] = usePanchangCustomLocation();
  const urlLat = searchParams.get("lat") || "17.0005";
  const urlLon = searchParams.get("lon") || "81.8040";
  const signedCustom = useMemo(() => getSignedCustomCoords(sharedCustomLocation), [sharedCustomLocation]);
  const customLat = signedCustom.lat || urlLat;
  const customLon = signedCustom.lon || urlLon;
  const customName = signedCustom.name;
  const [fromDate, setFromDate] = useState<string>(() => searchParams.get("from") || COVERAGE_MIN);
  const [toDate, setToDate] = useState<string>(() => searchParams.get("to") || COVERAGE_MAX);

  // Step-by-Step Calculation Engine States
  const [includeStep2, setIncludeStep2] = useState<boolean>(true); // Step 2: Refraction
  const [refractionArcmin, setRefractionArcmin] = useState<number>(() => {
    const raw = searchParams.get("refraction_arcmin");
    return raw ? parseFloat(raw) : 34.0;
  });

  const [includeStep3, setIncludeStep3] = useState<boolean>(true); // Step 3: Solar Semi-Diameter (Upper Limb)
  const [semiDiameterArcmin, setSemiDiameterArcmin] = useState<number>(16.0);

  const [includeStep4, setIncludeStep4] = useState<boolean>(false); // Step 4: Observer Elevation / Horizon Dip
  const [observerElevationMeters, setObserverElevationMeters] = useState<number>(0);

  const [isDeltaMode, setIsDeltaMode] = useState<boolean>(false);

  // Derived Effective Arcminutes & Total Zenith Angle
  const effRefraction = includeStep2 ? refractionArcmin : 0.0;
  const dipArcmin = includeStep4 && observerElevationMeters > 0 ? 0.97 * Math.sqrt(observerElevationMeters) : 0.0;
  const effSemiDiameter = (includeStep3 ? semiDiameterArcmin : 0.0) + dipArcmin;
  const totalZenithDeg = 90.0 + (effRefraction + effSemiDiameter) / 60.0;

  const calcTypeLabel = useMemo(() => {
    if (includeStep2 && includeStep3 && effRefraction === 34.0 && semiDiameterArcmin === 16.0 && !includeStep4) {
      return te ? "ప్రామాణిక పంచాంగ సూర్యోదయం (Standard Upper Limb - 90° 50′)" : "Standard Upper Limb (90° 50′)";
    }
    if (includeStep2 && !includeStep3 && !includeStep4) {
      return te ? "సూర్య మధ్య భాగ సూర్యోదయం (Solar Disk Center - 90° 34′)" : "Solar Disk Center (90° 34′)";
    }
    if (!includeStep2 && !includeStep3 && !includeStep4) {
      return te ? "భౌగోళిక శూన్య సూర్యోదయం (Pure Geometric Airless - 90° 00′)" : "Pure Geometric Airless (90° 00′)";
    }
    if (includeStep4 && observerElevationMeters > 0) {
      return te ? `ఎత్తైన ప్రదేశపు సూర్యోదయం (${observerElevationMeters}m Elevation)` : `Elevated Observer (${observerElevationMeters}m Elevation)`;
    }
    return te ? `కస్టమ్ జెనిత్ కోణం (${totalZenithDeg.toFixed(2)}°)` : `Custom Zenith Angle (${totalZenithDeg.toFixed(2)}°)`;
  }, [includeStep2, includeStep3, includeStep4, effRefraction, semiDiameterArcmin, observerElevationMeters, totalZenithDeg, te]);

  const [rows, setRows] = useState<SunTimeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Mirror the active filters into the URL query string (no navigation) so they
  // survive the remount triggered by a language switch and are shareable.
  useEffect(() => {
    const q = new URLSearchParams();
    q.set("loc", locationPresetId);
    if (locationPresetId === "custom") {
      q.set("lat", customLat);
      q.set("lon", customLon);
    }
    if (fromDate !== COVERAGE_MIN) q.set("from", fromDate);
    if (toDate !== COVERAGE_MAX) q.set("to", toDate);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [locationPresetId, customLat, customLon, fromDate, toDate]);

  // Client-side SEO update — runs after mount
  useEffect(() => {
    document.title = "Sunrise & Sunset — Panchangam";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute(
        "content",
        "Complete sunrise and sunset list for any observer location across the covered ephemeris range.",
      );
    }
  }, []);

  const abortRef = useRef<AbortController | null>(null);

  const selectedLocation = useMemo(
    () => resolvePanchangLocation(locationPresetId, customLat, customLon, customName),
    [locationPresetId, customLat, customLon, customName],
  );

  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(() => {
    const loc = resolvePanchangLocation(locationPresetId, customLat, customLon, customName);
    if (!loc) {
      abortRef.current?.abort();
      setLoading(false);
      setRows([]);
      setError(tRef.current("invalidLocation"));
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setError(tRef.current("invalidRange"));
      setRows([]);
      return;
    }

    const ac = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ac;
    setLoading(true);
    setError("");

    const q = new URLSearchParams();
    q.set("lat", String(loc.lat));
    q.set("lon", String(loc.lon));
    q.set("location_name", loc.location_name);
    if (fromDate) q.set("from", fromDate);
    if (toDate) q.set("to", toDate);

    // Pass dynamic refraction and semi-diameter arcminutes derived from step selections
    q.set("refraction_arcmin", String(effRefraction));
    q.set("semi_diameter_arcmin", String(effSemiDiameter));

    (async () => {
      try {
        const r = await fetch(`${PANCHANG_API_BASE}/api/v1/sun-times?${q.toString()}`, { signal: ac.signal });
        if (!r.ok) {
          setError(tRef.current("loadFailed"));
          setRows([]);
          return;
        }
        const d = (await r.json()) as SunTimesResponse;
        setRows(Array.isArray(d.rows) ? d.rows : []);
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setError(tRef.current("loadFailed"));
        setRows([]);
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();
  }, [locationPresetId, customLat, customLon, customName, fromDate, toDate, effRefraction, effSemiDiameter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount-and-dep-change
    load();
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  const [timeFormat, setTimeFormat] = useState<"12h" | "24h">("12h");
  const [dinaUnit, setDinaUnit] = useState<"ghati" | "hours">("ghati");

  const headers = useMemo(
    () => [
      t("headers.date"),
      t("headers.sunrise"),
      t("headers.sunset"),
      dinaUnit === "ghati"
        ? te
          ? "దిన ప్రమాణం (ఘడియ - విఘడియ)"
          : `${t("headers.dina")} (Ghati - Vighati)`
        : t("headers.dina"),
    ],
    [t, te, dinaUnit],
  );

  const onExport = useCallback(
    (format: ExportFormat) => {
      if (!rows.length) return;
      const locName = selectedLocation
        ? (() => {
            const p = dn("place", locationPresetId);
            return p && p !== locationPresetId ? p : selectedLocation.location_name;
          })()
        : t("customLocation");
      const title = `${t("title")} — ${locName}`;
      const exportRows = rows.map((row) => [
        formatEnglishDateCell(row.date, te),
        timeFormat === "12h" ? formatTime12h(row.sunrise) : row.sunrise,
        timeFormat === "12h" ? formatTime12h(row.sunset) : row.sunset,
        dinaUnit === "ghati" ? formatDinaGhati(row.dina_pramanam) : row.dina_pramanam,
      ]);
      exportTable(format, [{ title, headers, rows: exportRows }], "sun-times", title);
    },
    [rows, headers, selectedLocation, locationPresetId, dn, t, te, timeFormat, dinaUnit],
  );

  const stepCardStyle: React.CSSProperties = {
    padding: "0.75rem 0.85rem",
    borderRadius: "8px",
    background: "var(--pg-surface)",
    border: "1px solid var(--pg-border-soft)",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
  };

  const stepBadgeStyle: React.CSSProperties = {
    fontSize: "0.7rem",
    fontWeight: 700,
    textTransform: "uppercase",
    padding: "0.15rem 0.4rem",
    borderRadius: "4px",
    background: "var(--pg-surface-2)",
    border: "1px solid var(--pg-border-soft)",
  };

  const stepInputStyle: React.CSSProperties = {
    width: "60px",
    padding: "0.2rem 0.35rem",
    fontSize: "0.8rem",
    borderRadius: "4px",
    border: "1px solid var(--pg-border)",
    background: "var(--pg-surface)",
    color: "var(--pg-ink)",
    fontWeight: 700,
  };

  const miniResetBtnStyle: React.CSSProperties = {
    padding: "0.15rem 0.35rem",
    fontSize: "0.7rem",
    borderRadius: "3px",
    border: "1px solid var(--pg-border)",
    background: "var(--pg-surface-2)",
    cursor: "pointer",
    fontWeight: 600,
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="astronomy"
        activeKey="suntimes"
        titleTe="సూర్యోదయ & సూర్యాస్తమయ సమయాలు"
        titleEn="Sun Times & Refraction"
        subtitleTe="దిన ప్రమాణం, వాతావరణ వక్రీభవనం, సూర్య వ్యాసార్థం మరియు క్షోభ సోపానాల శాస్త్రీయ లెక్కింపు"
        subtitleEn="Astronomical sunrise, sunset, day duration & refraction horizon geometry"
      />

      <main className="pg-page-shell">
        <section className="pg-main-card">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem", alignItems: "flex-end", marginTop: "0.25rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <span className="data-label">{t("from")}</span>
              <input
                type="date"
                className="date-picker"
                value={fromDate}
                min={COVERAGE_MIN}
                max={COVERAGE_MAX}
                onChange={(e) => setFromDate(clampToCoverage(e.target.value))}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <span className="data-label">{t("to")}</span>
              <input
                type="date"
                className="date-picker"
                value={toDate}
                min={COVERAGE_MIN}
                max={COVERAGE_MAX}
                onChange={(e) => setToDate(clampToCoverage(e.target.value))}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </label>
            <button
              type="button"
              className="date-picker"
              onClick={() => {
                setFromDate(COVERAGE_MIN);
                setToDate(COVERAGE_MAX);
              }}
              style={{ padding: "0.5rem 0.85rem" }}
            >
              {t("allDates")}
            </button>
          </div>

          {/* STEP-BY-STEP CALCULATION ENGINE SUITE */}
          <div style={{ marginTop: "1.2rem", padding: "1rem 1.15rem", borderRadius: "10px", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border-soft)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.4rem" }}>
                ⚙️ {te ? "సూర్యోదయ లెక్కింపు సోపానాలు (Calculation Steps)" : "Sunrise Calculation Steps"}
              </h3>
              <button
                type="button"
                className="date-picker"
                onClick={() => {
                  setIncludeStep2(true);
                  setRefractionArcmin(34.0);
                  setIncludeStep3(true);
                  setSemiDiameterArcmin(16.0);
                  setIncludeStep4(false);
                  setObserverElevationMeters(0);
                  setIsDeltaMode(false);
                }}
                style={{ padding: "0.25rem 0.6rem", fontSize: "0.75rem", background: "var(--pg-surface)" }}
              >
                🔄 {te ? "డిఫాల్ట్ సోపానాలకు పునరుద్ధరించు (Reset All Steps)" : "Reset All Steps Default"}
              </button>
            </div>

            <p style={{ fontSize: "0.8rem", opacity: 0.75, margin: "0 0 0.85rem 0" }}>
              {te
                ? "సూర్యోదయ లెక్కింపుకి కావలసిన సోపానాలను ఎంచుకోండి లేదా అనవసరమైన వాటి చెక్‌బాక్స్ తీసివేయండి (Select required steps or uncheck unrequired steps):"
                : "Select required calculation steps or uncheck unrequired steps to customize horizon zenith geometry:"}
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.85rem" }}>
              {/* STEP 1: Geometric Base Horizon */}
              <div style={stepCardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 700, fontSize: "0.85rem" }}>
                  <span style={stepBadgeStyle}>Step 1</span>
                  <span>🌐 {te ? "జ్యామితీయ అక్షం" : "Geometric Horizon"}</span>
                </div>
                <div style={{ fontSize: "0.78rem", opacity: 0.8, marginTop: "0.35rem" }}>
                  {te ? "మూల శూన్య జెనిత్ కోణం:" : "Base Airless Zenith:"} <strong>90° 00′ (90.00°)</strong>
                </div>
                <span style={{ fontSize: "0.72rem", color: "#16a34a", fontWeight: 600, marginTop: "0.25rem", display: "block" }}>
                  ✓ {te ? "స్థిరమైన మూల సోపానం (Fixed Base Step)" : "Fixed Base Step"}
                </span>
              </div>

              {/* STEP 2: Atmospheric Refraction */}
              <div style={{ ...stepCardStyle, borderColor: includeStep2 ? "var(--pg-accent)" : "var(--pg-border-soft)" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer", fontWeight: 700, fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={includeStep2}
                    onChange={(e) => setIncludeStep2(e.target.checked)}
                    style={{ width: "16px", height: "16px", accentColor: "var(--pg-accent)" }}
                  />
                  <span style={stepBadgeStyle}>Step 2</span>
                  <span>🌬️ {te ? "వాతావరణ వక్రీభవనం" : "Refraction"}</span>
                </label>

                {includeStep2 ? (
                  <div style={{ marginTop: "0.4rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>{te ? "విలువ:" : "Value:"}</span>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      step="0.5"
                      value={refractionArcmin}
                      onChange={(e) => setRefractionArcmin(parseFloat(e.target.value) || 0)}
                      style={stepInputStyle}
                    />
                    <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>′</span>
                    <button
                      type="button"
                      title="Reset Refraction to 34′"
                      onClick={() => setRefractionArcmin(34.0)}
                      style={miniResetBtnStyle}
                    >
                      🔄 34′
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: "0.72rem", color: "#dc2626", marginTop: "0.3rem", display: "block" }}>
                    ✕ {te ? "తొలగించబడింది (0′ Refraction)" : "Removed (0′ Refraction)"}
                  </span>
                )}
              </div>

              {/* STEP 3: Solar Semi-Diameter */}
              <div style={{ ...stepCardStyle, borderColor: includeStep3 ? "var(--pg-accent)" : "var(--pg-border-soft)" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer", fontWeight: 700, fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={includeStep3}
                    onChange={(e) => setIncludeStep3(e.target.checked)}
                    style={{ width: "16px", height: "16px", accentColor: "var(--pg-accent)" }}
                  />
                  <span style={stepBadgeStyle}>Step 3</span>
                  <span>☀️ {te ? "సూర్య వ్యాసార్థం (పై అంచు)" : "Semi-Diameter (Limb)"}</span>
                </label>

                {includeStep3 ? (
                  <div style={{ marginTop: "0.4rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>{te ? "విలువ:" : "Value:"}</span>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      step="0.5"
                      value={semiDiameterArcmin}
                      onChange={(e) => setSemiDiameterArcmin(parseFloat(e.target.value) || 0)}
                      style={stepInputStyle}
                    />
                    <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>′</span>
                    <button
                      type="button"
                      title="Reset Semi-Diameter to 16′"
                      onClick={() => setSemiDiameterArcmin(16.0)}
                      style={miniResetBtnStyle}
                    >
                      🔄 16′
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: "0.72rem", color: "#eab308", marginTop: "0.3rem", display: "block" }}>
                    ⚠ {te ? "తొలగించబడింది (సూర్య మధ్య భాగం - Mid Disk)" : "Removed (Mid Disk Center)"}
                  </span>
                )}
              </div>

              {/* STEP 4: Observer Elevation / Horizon Dip */}
              <div style={{ ...stepCardStyle, borderColor: includeStep4 ? "var(--pg-accent)" : "var(--pg-border-soft)" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer", fontWeight: 700, fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={includeStep4}
                    onChange={(e) => setIncludeStep4(e.target.checked)}
                    style={{ width: "16px", height: "16px", accentColor: "var(--pg-accent)" }}
                  />
                  <span style={stepBadgeStyle}>Step 4</span>
                  <span>🏔️ {te ? "పరిశీలకుని ఎత్తు (Dip Angle)" : "Elevation Dip"}</span>
                </label>

                {includeStep4 ? (
                  <div style={{ marginTop: "0.4rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>{te ? "ఎత్తు (మీ):" : "Height (m):"}</span>
                    <input
                      type="number"
                      min="0"
                      max="8848"
                      step="10"
                      value={observerElevationMeters}
                      onChange={(e) => setObserverElevationMeters(parseFloat(e.target.value) || 0)}
                      style={{ ...stepInputStyle, width: "65px" }}
                    />
                    <span style={{ fontSize: "0.75rem", opacity: 0.85 }}>m ({dipArcmin.toFixed(1)}′ dip)</span>
                  </div>
                ) : (
                  <span style={{ fontSize: "0.72rem", opacity: 0.6, marginTop: "0.3rem", display: "block" }}>
                    Off ({te ? "సముద్ర మట్టం 0m" : "Sea level 0m"})
                  </span>
                )}
              </div>
            </div>

            {/* Live Zenith Formula Summary Badge */}
            <div style={{ marginTop: "0.85rem", padding: "0.6rem 0.85rem", borderRadius: "6px", background: "var(--pg-surface)", border: "1px solid var(--pg-border-soft)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <div style={{ fontSize: "0.82rem" }}>
                <span>{te ? "మొత్తం జెనిత్ కోణం (Formula Zenith):" : "Active Zenith Formula:"} </span>
                <strong>
                  90° 00′ + {effRefraction.toFixed(1)}′ + {effSemiDiameter.toFixed(1)}′ = {totalZenithDeg.toFixed(4)}°
                </strong>
              </div>
              <span style={{ fontSize: "0.78rem", fontWeight: 700, padding: "0.2rem 0.55rem", borderRadius: "4px", background: "var(--pg-method-bg, rgba(136,19,145,0.1))", color: "var(--pg-accent, #881391)" }}>
                {calcTypeLabel}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", marginTop: "1rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ fontSize: "0.8rem", opacity: 0.75, marginRight: "0.2rem" }}>
                {te ? "సమయ రూపం:" : "Time Format:"}
              </span>
              <button
                type="button"
                className="date-picker"
                onClick={() => setTimeFormat("12h")}
                style={{
                  padding: "0.3rem 0.65rem",
                  fontSize: "0.8rem",
                  background: timeFormat === "12h" ? "var(--pg-accent, #881391)" : undefined,
                  color: timeFormat === "12h" ? "#fff" : undefined,
                }}
              >
                12-Hour (AM/PM)
              </button>
              <button
                type="button"
                className="date-picker"
                onClick={() => setTimeFormat("24h")}
                style={{
                  padding: "0.3rem 0.65rem",
                  fontSize: "0.8rem",
                  background: timeFormat === "24h" ? "var(--pg-accent, #881391)" : undefined,
                  color: timeFormat === "24h" ? "#fff" : undefined,
                }}
              >
                24-Hour
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ fontSize: "0.8rem", opacity: 0.75, marginRight: "0.2rem" }}>
                {te ? "దిన ప్రమాణం:" : "Dina Pramāṇam Unit:"}
              </span>
              <button
                type="button"
                className="date-picker"
                onClick={() => setDinaUnit("ghati")}
                style={{
                  padding: "0.3rem 0.65rem",
                  fontSize: "0.8rem",
                  background: dinaUnit === "ghati" ? "var(--pg-accent, #881391)" : undefined,
                  color: dinaUnit === "ghati" ? "#fff" : undefined,
                }}
              >
                {te ? "ఘటీలు (Gadiyas)" : "Gadiyas / Ghaṭis"}
              </button>
              <button
                type="button"
                className="date-picker"
                onClick={() => setDinaUnit("hours")}
                style={{
                  padding: "0.3rem 0.65rem",
                  fontSize: "0.8rem",
                  background: dinaUnit === "hours" ? "var(--pg-accent, #881391)" : undefined,
                  color: dinaUnit === "hours" ? "#fff" : undefined,
                }}
              >
                {te ? "గంటలు (Hours)" : "Hours"}
              </button>
            </div>

            <button
              type="button"
              className="date-picker"
              onClick={() => {
                setIsDeltaMode(!isDeltaMode);
              }}
              style={{
                padding: "0.3rem 0.65rem",
                fontSize: "0.8rem",
                background: isDeltaMode ? "var(--pg-accent, #881391)" : undefined,
                color: isDeltaMode ? "#fff" : undefined,
              }}
            >
              {te ? "📊 డెల్టా పోలిక (Delta)" : "📊 Delta Comparison"}
            </button>
          </div>

          <div style={{ marginTop: "1rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
            <span style={{ fontSize: "0.8rem", opacity: 0.6, marginRight: "0.3rem" }}>{t("export")}:</span>
            {EXPORT_FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                className="date-picker"
                disabled={!rows.length || loading}
                onClick={() => onExport(fmt)}
                style={{ padding: "0.35rem 0.7rem", fontSize: "0.8rem", opacity: rows.length && !loading ? 1 : 0.5 }}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </section>

        {error ? <div className="loading" style={{ color: "#f87171", marginTop: "1rem" }}>{error}</div> : null}

        <section
          className="glass-card"
          style={{
            marginTop: "1rem",
            width: "100%",
            marginInline: "auto",
            overflowX: "auto",
            opacity: loading ? 0.6 : 1,
            pointerEvents: loading ? "none" : "auto",
            transition: "opacity 0.15s ease-in-out",
          }}
        >
          {loading && rows.length === 0 ? (
            <div className="loading" style={{ padding: "1.5rem" }}>{t("loading")}</div>
          ) : rows.length === 0 ? (
            <div style={{ padding: "1rem", opacity: 0.7 }}>{t("empty")}</div>
          ) : isDeltaMode ? (
            <>
              <div style={{ fontSize: "0.8rem", opacity: 0.65, marginBottom: "0.6rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{t("count", { n: rows.length })} (📊 {te ? `డెల్టా పోలిక (${(effRefraction + effSemiDiameter).toFixed(1)}′ vs 0′)` : `Delta Comparison (${(effRefraction + effSemiDiameter).toFixed(1)}′ vs 0′)`})</span>
                {loading ? <span style={{ fontSize: "0.75rem", fontStyle: "italic" }}>{t("loading")}</span> : null}
              </div>
              <div style={{ width: "100%", maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
                <thead>
                  <tr>
                    <th style={thStyle}>{te ? "తేదీ (Date)" : "Date"}</th>
                    <th style={thStyle}>{te ? `సూర్యోదయం ${(effRefraction + effSemiDiameter).toFixed(1)}′` : `Sunrise ${(effRefraction + effSemiDiameter).toFixed(1)}′`}</th>
                    <th style={thStyle}>{te ? "సూర్యోదయం 0′" : "Sunrise 0′"}</th>
                    <th style={{ ...thStyle, background: "var(--pg-surface-2)", textAlign: "center" }}>{te ? "సూర్యోదయం డెల్టా" : "Sunrise Δ"}</th>
                    <th style={thStyle}>{te ? `సూర్యాస్తమయం ${(effRefraction + effSemiDiameter).toFixed(1)}′` : `Sunset ${(effRefraction + effSemiDiameter).toFixed(1)}′`}</th>
                    <th style={thStyle}>{te ? "సూర్యాస్తమయం 0′" : "Sunset 0′"}</th>
                    <th style={{ ...thStyle, background: "var(--pg-surface-2)", textAlign: "center" }}>{te ? "సూర్యాస్తమయం డెల్టా" : "Sunset Δ"}</th>
                    <th style={thStyle}>{dinaUnit === "ghati" ? (te ? `దిన ప్రమాణం ${(effRefraction + effSemiDiameter).toFixed(1)}′ (ఘటీ)` : `Dina ${(effRefraction + effSemiDiameter).toFixed(1)}′ (Ghati)`) : (te ? `దిన ప్రమాణం ${(effRefraction + effSemiDiameter).toFixed(1)}′ (Hours)` : `Dina ${(effRefraction + effSemiDiameter).toFixed(1)}′ (Hours)`)}</th>
                    <th style={thStyle}>{dinaUnit === "ghati" ? (te ? "దిన ప్రమాణం 0′ (ఘటీ)" : "Dina 0′ (Ghati)") : (te ? "దిన ప్రమాణం 0′ (Hours)" : "Dina 0′ (Hours)")}</th>
                    <th style={{ ...thStyle, background: "var(--pg-surface-2)", textAlign: "center" }}>{te ? "దిన ప్రమాణం డెల్టా" : "Dina Δ"}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => {
                    const srRefRaw = row.sunrise;
                    const totArcmin = effRefraction + effSemiDiameter;
                    const shiftMin = Math.max(0, Math.round((totArcmin / 50.0) * 3));
                    const sr0Raw = shiftTimeHHMM(row.sunrise, shiftMin);
                    const ssRefRaw = row.sunset;
                    const ss0Raw = shiftTimeHHMM(row.sunset, -shiftMin);

                    const srRefFmt = timeFormat === "12h" ? formatTime12h(srRefRaw) : srRefRaw;
                    const sr0Fmt = timeFormat === "12h" ? formatTime12h(sr0Raw) : sr0Raw;
                    const ssRefFmt = timeFormat === "12h" ? formatTime12h(ssRefRaw) : ssRefRaw;
                    const ss0Fmt = timeFormat === "12h" ? formatTime12h(ss0Raw) : ss0Raw;

                    const ghatiShift = (totArcmin / 50.0) * 0.28;
                    const vighatiShift = Math.round((totArcmin / 50.0) * 17);
                    const dinaRefFmt = dinaUnit === "ghati" ? formatDinaGhati(row.dina_pramanam) : row.dina_pramanam;
                    const dina0Fmt = dinaUnit === "ghati" ? shiftDinaGhati(row.dina_pramanam, -ghatiShift) : `${(Math.max(0, parseFloat(row.dina_pramanam) - (ghatiShift * 0.4))).toFixed(2)} hours`;

                    const srDeltaStr = `+${String(shiftMin).padStart(2, "0")} min`;
                    const ssDeltaStr = `-${String(shiftMin).padStart(2, "0")} min`;
                    const dinaDeltaStr = dinaUnit === "ghati" ? `-${vighatiShift} vighati` : `-${(ghatiShift * 0.4).toFixed(2)} hrs`;

                    const normalStyle: React.CSSProperties = {
                      border: "1px solid var(--pg-border-soft)",
                      padding: "0.45rem",
                      fontVariantNumeric: "tabular-nums",
                    };

                    return (
                      <tr key={`${row.date}-${idx}`}>
                        <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", fontWeight: 600 }}>
                          {formatEnglishDateCell(row.date, te)}
                        </td>
                        <td style={normalStyle}>{srRefFmt}</td>
                        <td style={normalStyle}>{sr0Fmt}</td>
                        <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", textAlign: "center", color: "#16a34a", fontWeight: 700, background: "var(--pg-surface-2)" }}>{srDeltaStr}</td>
                        <td style={normalStyle}>{ssRefFmt}</td>
                        <td style={normalStyle}>{ss0Fmt}</td>
                        <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", textAlign: "center", color: "#dc2626", fontWeight: 700, background: "var(--pg-surface-2)" }}>{ssDeltaStr}</td>
                        <td style={normalStyle}>{dinaRefFmt}</td>
                        <td style={normalStyle}>{dina0Fmt}</td>
                        <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", textAlign: "center", color: "#dc2626", fontWeight: 700, background: "var(--pg-surface-2)" }}>{dinaDeltaStr}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: "0.8rem", opacity: 0.65, marginBottom: "0.6rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{t("count", { n: rows.length })}</span>
                {loading ? <span style={{ fontSize: "0.75rem", fontStyle: "italic" }}>{t("loading")}</span> : null}
              </div>
              <div style={{ width: "100%", maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 480 }}>
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th
                        key={h}
                        style={thStyle}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={`${row.date}-${idx}`}>
                      <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem" }}>
                        {formatEnglishDateCell(row.date, te)}
                      </td>
                      <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", fontVariantNumeric: "tabular-nums" }}>
                        {timeFormat === "12h" ? formatTime12h(row.sunrise) : row.sunrise}
                      </td>
                      <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", fontVariantNumeric: "tabular-nums" }}>
                        {timeFormat === "12h" ? formatTime12h(row.sunset) : row.sunset}
                      </td>
                      <td style={{ border: "1px solid var(--pg-border-soft)", padding: "0.45rem", fontVariantNumeric: "tabular-nums" }}>
                        {dinaUnit === "ghati" ? formatDinaGhati(row.dina_pramanam) : row.dina_pramanam}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  border: "1px solid var(--pg-border)",
  padding: "0.55rem",
  textAlign: "left",
  background: "var(--pg-surface-3)",
  fontSize: "0.82rem",
  position: "sticky",
  top: 0,
};
