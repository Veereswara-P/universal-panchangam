"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@/lib/i18n";
import { enumerateIsoDates } from "@/lib/date-range";
import { useUrlFilterSync } from "@/lib/url-filters";
import { COVERAGE_MIN, COVERAGE_MAX, clampToCoverage } from "@/lib/coverage";
import { usePanchangLocationId, usePanchangCustomLocation, getSignedCustomCoords } from "@/lib/usePanchangLocation";
import { formatIsoDateEnglish, to12hr, weekdayFromIso } from "@/lib/format-time";
import type { PanchangData, TransitEventRow } from "@/lib/panchang-types";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { dailyPanchangSearchParams, resolvePanchangLocation } from "@/lib/location-presets";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { useDataName } from "@/lib/useDataName";

/**
 * Cap simultaneous requests to the same origin. Unbounded parallel fetches (hundreds of days)
 * exhaust browser connection pools and trigger net::ERR_INSUFFICIENT_RESOURCES.
 */
const MAX_CONCURRENT_FETCHES = 8;

type LonMode = "sayana" | "nirayana" | "both";

/** Which rows appear in the event list: ingress only, boundary crossings only, or both. */
type EventSourceFilter = "ingress" | "crossings" | "both";

type DaySnapshot = {
  queryDate: string;
  data: PanchangData;
};

type TransitEventTableRow = {
  sortKey: string;
  dateDisplay: string;
  dayName: string;
  ayanamsa: string;
  planet: string;
  retrograde: boolean;
  time: string;
  nirayanaDms: string;
  sayanaDms: string;
  nirRasi: string;
  nirNakshatra: string;
  nirPada: string;
  sayRasi: string;
  sayNakshatra: string;
  sayPada: string;
};

/** `null` = include every graha from data. */
function grahaIncluded(name: string, selected: string[] | null): boolean {
  if (selected === null) return true;
  return selected.includes(name);
}

/** Check if a transit row represents a Rashi Ingress (0° of any Rashi, e.g. Sankranti). */
function isRashiIngress(e: TransitEventRow): boolean {
  if (e.nirayana_dms) {
    const cleanDms = e.nirayana_dms.trim();
    if (/^\d{1,3}°00'(00")?$/.test(cleanDms) || cleanDms.endsWith("0°00'00\"") || cleanDms.endsWith("0°00'")) {
      return true;
    }
  }
  if (typeof e.nirayana_deg === "number") {
    const rem = Math.abs(e.nirayana_deg % 30);
    if (rem < 0.01 || rem > 29.99) return true;
  }
  return false;
}

function filterEvent(
  e: TransitEventRow,
  selectedGrahas: string[] | null,
  showNakshatra: boolean,
  showPada: boolean,
  source: EventSourceFilter,
): boolean {
  if (!grahaIncluded(e.planet, selectedGrahas)) return false;

  const isNak = e.kind === "nakshatra" || (e.kind === "ingress" && e.pada === 1);
  const isPada = e.kind === "pada" || (e.kind === "ingress" && e.pada !== 1);
  const isRashi = isRashiIngress(e);

  // If user disabled BOTH nakshatra and pada checkboxes, show ONLY Rashi Ingresses (Sankrantis)
  if (!showNakshatra && !showPada) {
    return isRashi;
  }

  // If user disabled nakshatra crossings, filter out nakshatra-only boundaries (unless it's a Rashi ingress)
  if (!showNakshatra && isNak && !isRashi) {
    return false;
  }

  // If user disabled pada crossings, filter out pada-only boundaries (unless it's a Nakshatra or Rashi ingress)
  if (!showPada && isPada && !isNak && !isRashi) {
    return false;
  }

  if (source === "crossings" && e.kind === "ingress") {
    return false;
  }

  return true;
}

import { Suspense } from "react";

export default function PlanetTransitsPage() {
  return (
    <ErrorBoundary fallbackTitle="Planet Transits Page Error">
      <Suspense>
        <PlanetTransitsPageContent />
      </Suspense>
    </ErrorBoundary>
  );
}

function PlanetTransitsPageContent() {
  // ── All hooks MUST be declared at top before any useEffect (Rules of Hooks) ──
  const t = useTranslations("Transits");
  const te = useLocale() === "te";
  const dn = useDataName();

  const todayIso = () => {
    const d = new Date();
    return d.toISOString().split("T")[0]!;
  };
  const todayPlusFiveIso = () => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split("T")[0]!;
  };

  // Filters are seeded from the URL query so they survive a locale switch (which
  // remounts the page) and are shareable. A mirror effect below writes them back.
  const searchParams = useSearchParams();
  // Dataset covers ~2027-03 onward; if "today" is before the data window, start in-range.
  const [dateFrom, setDateFrom] = useState<string>(() => searchParams.get("from") || clampToCoverage(todayIso()));
  const [dateTo, setDateTo] = useState<string>(() => {
    const fromUrl = searchParams.get("to");
    if (fromUrl) return fromUrl;
    const t = clampToCoverage(todayPlusFiveIso());
    // If "today+5" clamped onto the window start, still show a ~5-day default span.
    return t === COVERAGE_MIN ? clampToCoverage("2027-04-06") : t;
  });
  const [locationPresetId] = usePanchangLocationId();
  const [sharedCustomLocation] = usePanchangCustomLocation();
  const urlLat = searchParams.get("lat") || "17.0005";
  const urlLon = searchParams.get("lon") || "81.8040";
  const signedCustom = useMemo(() => getSignedCustomCoords(sharedCustomLocation), [sharedCustomLocation]);
  const customLat = signedCustom.lat || urlLat;
  const customLon = signedCustom.lon || urlLon;
  const customName = signedCustom.name;
  /** `null` = all grahas; otherwise only listed names (sunrise table + events). */
  const [selectedGrahas, setSelectedGrahas] = useState<string[] | null>(() => {
    const g = searchParams.get("grahas");
    if (g == null) return null; // absent → all
    return g === "none" ? [] : g.split(",");
  });
  const [showNakshatraEvents, setShowNakshatraEvents] = useState(() => searchParams.get("nak") !== "0");
  const [showPadaEvents, setShowPadaEvents] = useState(() => searchParams.get("pada") !== "0");
  const [eventSourceFilter, setEventSourceFilter] = useState<EventSourceFilter>(() => {
    const v = searchParams.get("events");
    return v === "ingress" || v === "crossings" ? v : "both";
  });
  const [lonMode, setLonMode] = useState<LonMode>(() => {
    const v = searchParams.get("lonmode");
    return v === "sayana" || v === "nirayana" ? v : "both";
  });

  // Mirror filters into the URL (no navigation) — non-defaults only, to keep it clean.
  useUrlFilterSync({
    from: dateFrom,
    to: dateTo,
    loc: locationPresetId,
    lat: locationPresetId === "custom" ? customLat : null,
    lon: locationPresetId === "custom" ? customLon : null,
    grahas: selectedGrahas === null ? null : selectedGrahas.length ? selectedGrahas.join(",") : "none",
    events: eventSourceFilter === "both" ? null : eventSourceFilter,
    nak: showNakshatraEvents ? null : "0",
    pada: showPadaEvents ? null : "0",
    lonmode: lonMode === "both" ? null : lonMode,
  });
  const [snapshots, setSnapshots] = useState<DaySnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /** Partial load failures (some days errored). */
  const [fetchWarning, setFetchWarning] = useState("");
  const [fetchProgress, setFetchProgress] = useState<{ done: number; total: number } | null>(null);
  const fetchGenRef = useRef(0);
  /** Abort in-flight fetches when the range changes, Refresh runs, or the effect re-runs (e.g. Strict Mode). */
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Client-side SEO update
  useEffect(() => {
    document.title = "Planet Transits - Universal Almanac Dashboard";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute("content", "Track planetary transits, ingress, and nakshatra boundary crossings dynamically.");
    }
  }, []);

  const dates = useMemo(() => enumerateIsoDates(dateFrom, dateTo), [dateFrom, dateTo]);

  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(() => {
    if (!dateFrom || !dateTo) return;
    if (dates.length === 0) {
      fetchAbortRef.current?.abort();
      fetchGenRef.current += 1;
      setLoading(false);
      setError(tRef.current("errorInvalidRange"));
      setSnapshots([]);
      setFetchWarning("");
      setFetchProgress(null);
      return;
    }
    fetchAbortRef.current?.abort();
    const ac = new AbortController();
    fetchAbortRef.current = ac;
    const { signal } = ac;

    const loc = resolvePanchangLocation(locationPresetId, customLat, customLon, customName);
    if (!loc) {
      fetchAbortRef.current?.abort();
      fetchGenRef.current += 1;
      setLoading(false);
      setError(tRef.current("errorInvalidLatLon"));
      setSnapshots([]);
      setFetchWarning("");
      setFetchProgress(null);
      return;
    }
    const locationQs = dailyPanchangSearchParams(loc);
    const myGen = ++fetchGenRef.current;
    setLoading(true);
    setError("");
    setFetchWarning("");
    setSnapshots([]);
    setFetchProgress({ done: 0, total: dates.length });

    const failures: string[] = [];
    const completedRef = { count: 0 };

    const finishOne = () => {
      if (fetchGenRef.current !== myGen) return;
      completedRef.count += 1;
      setFetchProgress({ done: completedRef.count, total: dates.length });
      if (completedRef.count < dates.length) return;

      setLoading(false);
      setFetchProgress(null);
      if (failures.length === dates.length) {
        setError(tRef.current("errorApiDown"));
        setSnapshots([]);
        return;
      }
      if (failures.length > 0) {
        const sample = failures.slice(0, 5).join(", ");
        setFetchWarning(
          failures.length <= 5
            ? tRef.current("warnPartialFew", { sample })
            : tRef.current("warnPartialMany", { count: failures.length, sample }),
        );
      }
    };

    let nextDayIndex = 0;
    const worker = async () => {
      for (;;) {
        if (fetchGenRef.current !== myGen) return;
        const i = nextDayIndex;
        nextDayIndex += 1;
        if (i >= dates.length) return;
        const queryDate = dates[i]!;
        try {
          const r = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${queryDate}?${locationQs}`, { signal });
          if (fetchGenRef.current !== myGen) return;
          if (!r.ok) {
            failures.push(queryDate);
            continue;
          }
          const d = (await r.json()) as PanchangData;
          if (fetchGenRef.current !== myGen) return;
          setSnapshots((prev) => {
            if (fetchGenRef.current !== myGen) return prev;
            const m = new Map(prev.map((s) => [s.queryDate, s]));
            m.set(queryDate, { queryDate, data: d });
            return dates.map((dt) => m.get(dt)).filter((s): s is DaySnapshot => s != null);
          });
        } catch (e: unknown) {
          if (fetchGenRef.current !== myGen) return;
          if (e instanceof DOMException && e.name === "AbortError") return;
          failures.push(queryDate);
        } finally {
          if (fetchGenRef.current === myGen) finishOne();
        }
      }
    };

    const pool = Math.min(MAX_CONCURRENT_FETCHES, Math.max(1, dates.length));
    for (let w = 0; w < pool; w++) void worker();
  }, [dateFrom, dateTo, dates, locationPresetId, customLat, customLon, customName]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount-and-dep-change
    void load();
    return () => {
      fetchAbortRef.current?.abort();
      fetchGenRef.current += 1;
    };
  }, [load]);

  const grahaNames = useMemo(() => {
    const names = new Set<string>();
    for (const { data } of snapshots) {
      const pt = data.planetary_transits;
      if (!pt) continue;
      for (const p of pt.at_sunrise) names.add(p.name);
      for (const e of pt.events) names.add(e.planet);
    }
    return Array.from(names).sort();
  }, [snapshots]);

  useEffect(() => {
    if (selectedGrahas === null || loading) return;
    const allowed = new Set(grahaNames);
    const pruned = selectedGrahas.filter((n) => allowed.has(n));
    if (pruned.length === selectedGrahas.length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prunes stale selections once the real graha list is known
    setSelectedGrahas(pruned.length ? pruned : null);
  }, [grahaNames, selectedGrahas, loading]);

  const toggleGraha = (name: string) => {
    setSelectedGrahas((prev) => {
      if (prev === null) {
        const allBut = grahaNames.filter((n) => n !== name);
        return allBut.length === grahaNames.length ? [] : allBut;
      }
      if (prev.includes(name)) {
        const next = prev.filter((n) => n !== name);
        return next.length === 0 ? [] : next;
      }
      const next = [...prev, name].sort();
      if (next.length === grahaNames.length) return null;
      return next;
    });
  };

  const selectAllGrahas = () => setSelectedGrahas(null);
  const clearGrahaSelection = () => setSelectedGrahas([]);

  const modeButtons: { id: LonMode; label: string }[] = [
    { id: "sayana", label: t("sayana") },
    { id: "nirayana", label: t("nirayana") },
    { id: "both", label: t("sayanaPlusNirayana") },
  ];

  const gridCols =
    lonMode === "both"
      ? "minmax(6.5rem, 1.1fr) minmax(4.5rem, 0.75fr) minmax(6.5rem, 1.1fr)"
      : "minmax(7rem, 1.2fr) minmax(4.5rem, 0.8fr)";

  const eventSourceButtons: { id: EventSourceFilter; label: string }[] = [
    { id: "ingress", label: t("ingress") },
    { id: "crossings", label: t("crossings") },
    { id: "both", label: t("ingressPlusCrossings") },
  ];

  const eventsSectionTitle =
    eventSourceFilter === "ingress"
      ? t("sectionIngress")
      : eventSourceFilter === "crossings"
        ? t("sectionCrossings")
        : t("sectionCrossingsAndIngress");

  /** Compact day cards (hide sunrise snapshot) when showing filtered event lists (ingress or crossings or dense both). */
  const compactDayCard =
    eventSourceFilter === "ingress" ||
    eventSourceFilter === "crossings" ||
    (eventSourceFilter === "both" && showNakshatraEvents && showPadaEvents);

  const eventTableRows = useMemo((): TransitEventTableRow[] => {
    const uniqueRows = new Map<string, { row: TransitEventTableRow; isSelfDate: boolean }>();
    for (const { queryDate, data } of snapshots) {
      const pt = data.planetary_transits;
      if (!pt) continue;
      const ay = pt.ayanamsa_deg;
      const ayStr = typeof ay === "number" ? ay.toFixed(6) : String(ay);
      for (const e of pt.events) {
        if (!filterEvent(e, selectedGrahas, showNakshatraEvents, showPadaEvents, eventSourceFilter)) continue;
        const dateStr = e.calendar_date ?? queryDate;
        const [hhRaw, mmRaw] = e.time.split(":");
        const hh = String(Number(hhRaw)).padStart(2, "0");
        const mm = String(Number(mmRaw)).padStart(2, "0");
        const timeStr = `${hh}:${mm}`;
        
        const rowKey = `${dateStr}_${timeStr}_${e.planet}`;
        const isSelfDate = queryDate === dateStr;

        const existing = uniqueRows.get(rowKey);
        // If we already have an exact-date record, don't overwrite it with a historical echo from later days
        if (existing && existing.isSelfDate && !isSelfDate) {
          continue;
        }

        const newRow: TransitEventTableRow = {
          sortKey: `${dateStr} ${timeStr} ${e.planet}`,
          dateDisplay: te ? new Date(`${dateStr}T12:00:00`).toLocaleDateString("te-IN", { day: "2-digit", month: "short", year: "numeric" }) : formatIsoDateEnglish(dateStr),
          dayName: te ? new Date(`${dateStr}T12:00:00`).toLocaleDateString("te-IN", { weekday: "short" }) : weekdayFromIso(dateStr),
          ayanamsa: ayStr,
          planet: e.planet,
          retrograde: !!e.retrograde,
          time: to12hr(e.time),
          nirayanaDms: e.nirayana_dms ?? "—",
          sayanaDms: e.sayana_dms ?? "—",
          nirRasi: e.nirayana_rashi ?? "—",
          nirNakshatra: e.nirayana_nakshatra ?? "—",
          nirPada: e.nirayana_pada != null ? String(e.nirayana_pada) : "—",
          sayRasi: e.sayana_rashi ?? "—",
          sayNakshatra: e.sayana_nakshatra ?? "—",
          sayPada: e.sayana_pada != null ? String(e.sayana_pada) : "—",
        };

        uniqueRows.set(rowKey, { row: newRow, isSelfDate });
      }
    }
    const rows = Array.from(uniqueRows.values()).map((v) => v.row);
    rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return rows;
  }, [snapshots, selectedGrahas, showNakshatraEvents, showPadaEvents, eventSourceFilter, te]);

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="astronomy"
        activeKey="transits"
        titleTe="గ్రహ గమనం (గోచారం)"
        titleEn="Planetary Transits & Ingresses"
        subtitleTe="రాశి మరియు నక్షత్ర ప్రవేశాలు, సూర్యోదయ గ్రహ స్థితులు మరియు వక్ర గతులు"
        subtitleEn="Zodiac sign & Nakshatra ingresses, sunrise planetary positions & retrograde motions"
      />

      <main className="pg-page-shell">
        <section
          className="pg-main-card"
          style={{ maxWidth: 960, margin: "0 auto", width: "100%" }}
        >
          <div className="card-header">
            <div className="planet-id">{t("filters")}</div>
            <button
              type="button"
              className="transit-time"
              onClick={() => void load()}
              disabled={loading}
              style={{ cursor: loading ? "wait" : "pointer", border: "none" }}
            >
              {t("refresh")}
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <span className="data-label">{t("from")}</span>
                <input type="date" value={dateFrom} min={COVERAGE_MIN} max={COVERAGE_MAX} onChange={(e) => setDateFrom(e.target.value)} className="date-picker" />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <span className="data-label">{t("to")}</span>
                <input type="date" value={dateTo} min={COVERAGE_MIN} max={COVERAGE_MAX} onChange={(e) => setDateTo(e.target.value)} className="date-picker" />
              </label>
            </div>

            <div>
              <div className="data-label" style={{ marginBottom: "0.5rem" }}>
                {t("grahasMultiSelect")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.65rem" }}>
                <button
                  type="button"
                  className="date-picker"
                  onClick={selectAllGrahas}
                  disabled={!grahaNames.length}
                  style={{ padding: "0.35rem 0.85rem", fontSize: "0.8rem", cursor: grahaNames.length ? "pointer" : "default", opacity: 0.95 }}
                >
                  {t("allGrahas")}
                </button>
                <button
                  type="button"
                  className="date-picker"
                  onClick={clearGrahaSelection}
                  disabled={!grahaNames.length}
                  style={{ padding: "0.35rem 0.85rem", fontSize: "0.8rem", cursor: grahaNames.length ? "pointer" : "default" }}
                >
                  {t("clear")}
                </button>
              </div>
              {!grahaNames.length ? (
                <p style={{ fontSize: "0.78rem", opacity: 0.55, margin: 0 }}>{t("loadRangeToListGrahas")}</p>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "0.45rem 1rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: "12px",
                    border: "1px solid var(--glass-border)",
                    background: "var(--pg-surface-3)",
                    maxHeight: "10rem",
                    overflowY: "auto",
                  }}
                >
                  {grahaNames.map((name) => {
                    const checked = selectedGrahas === null || selectedGrahas.includes(name);
                    return (
                      <label
                        key={name}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.35rem",
                          fontSize: "0.84rem",
                          cursor: "pointer",
                          userSelect: "none",
                        }}
                      >
                        <input type="checkbox" checked={checked} onChange={() => toggleGraha(name)} />
                        <span>{dn("planet", name) || name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="data-label" style={{ marginBottom: "0.5rem" }}>
                {t("eventList")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {eventSourceButtons.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setEventSourceFilter(id)}
                    aria-pressed={eventSourceFilter === id}
                    className="date-picker"
                    style={{
                      padding: "0.5rem 1rem",
                      fontSize: "0.85rem",
                      cursor: "pointer",
                      opacity: eventSourceFilter === id ? 1 : 0.55,
                      borderColor: eventSourceFilter === id ? "var(--accent-secondary)" : "var(--glass-border)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: "0.72rem", opacity: 0.5, margin: "0.45rem 0 0" }}>
                {t.rich("eventListHelp", { strong: (chunks) => <strong>{chunks}</strong> })}
              </p>
            </div>

            <div style={{ opacity: eventSourceFilter === "ingress" ? 0.45 : 1 }}>
              <div className="data-label" style={{ marginBottom: "0.5rem" }}>
                {t("crossingTypes")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontSize: "0.88rem",
                    cursor: eventSourceFilter === "ingress" ? "not-allowed" : "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showNakshatraEvents}
                    disabled={eventSourceFilter === "ingress"}
                    onChange={() => setShowNakshatraEvents((v) => !v)}
                  />
                  {t("nakshatraChange")}
                </label>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontSize: "0.88rem",
                    cursor: eventSourceFilter === "ingress" ? "not-allowed" : "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showPadaEvents}
                    disabled={eventSourceFilter === "ingress"}
                    onChange={() => setShowPadaEvents((v) => !v)}
                  />
                  {t("padaChange")}
                </label>
              </div>
              <p style={{ fontSize: "0.72rem", opacity: 0.5, margin: "0.45rem 0 0" }}>
                {t.rich("crossingTypesHelp", { strong: (chunks) => <strong>{chunks}</strong> })}
              </p>
            </div>

            <div>
              <div className="data-label" style={{ marginBottom: "0.5rem" }}>
                {t("longitudeDisplay")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {modeButtons.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLonMode(id)}
                    aria-pressed={lonMode === id}
                    className="date-picker"
                    style={{
                      padding: "0.5rem 1rem",
                      fontSize: "0.9rem",
                      cursor: "pointer",
                      opacity: lonMode === id ? 1 : 0.55,
                      borderColor: lonMode === id ? "var(--accent-secondary)" : "var(--glass-border)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <p style={{ fontSize: "0.75rem", opacity: 0.55, margin: 0 }}>
              {t("streamHelp")}
            </p>
          </div>
        </section>

        {loading && fetchProgress && (
          <div className="loading" style={{ fontVariantNumeric: "tabular-nums" }}>
            {t("loadingTransits")} {fetchProgress.done}/{fetchProgress.total} {t("calendarDays")}
            {compactDayCard ? (
              <span
                style={{
                  display: "block",
                  fontSize: "0.78rem",
                  opacity: 0.72,
                  marginTop: "0.45rem",
                  maxWidth: "38rem",
                  lineHeight: 1.45,
                }}
              >
                {t.rich("compactDayCardHelp", { strong: (chunks) => <strong>{chunks}</strong> })}
              </span>
            ) : null}
          </div>
        )}
        {loading && !fetchProgress && <div className="loading">{t("loadingTransits")}</div>}
        {error && (
          <div className="loading" style={{ color: "#f87171" }}>
            {error}
          </div>
        )}
        {fetchWarning && !error && (
          <div className="loading" style={{ color: "#fbbf24", opacity: 0.95, padding: "0.5rem 1rem" }}>
            {fetchWarning}
          </div>
        )}

        {!error &&
          !compactDayCard &&
          snapshots.map(({ queryDate, data }) => {
            const pt = data.planetary_transits;
            if (!pt) return null;



            const sunriseRows = pt.at_sunrise.filter((p) => grahaIncluded(p.name, selectedGrahas));

            return (
              <section key={queryDate} className="glass-card" style={{ borderColor: "var(--pg-accent)" }}>
                <div className="card-header">
                  <div className="planet-id">{data.english_date || queryDate}</div>
                  <div className="transit-time">{data.vara}</div>
                </div>

                <>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: "10px 18px",
                        marginBottom: "0.85rem",
                        padding: "10px 14px",
                        borderRadius: "12px",
                        background: "var(--pg-surface-3)",
                        border: "1px solid var(--pg-border)",
                        fontSize: "0.78rem",
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{pt.ayanamsa_system ?? "Chitra Paksha"}</span>
                      <span style={{ opacity: 0.55 }} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        <span style={{ opacity: 0.65 }}>{t("ayanamsa")} </span>
                        <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{pt.ayanamsa_deg}°</span>
                      </span>
                      <span style={{ opacity: 0.55 }} aria-hidden="true">
                        ·
                      </span>
                      <span style={{ opacity: 0.75, fontSize: "0.72rem" }}>{t("sunrise")} {to12hr(data.sunrise)}</span>
                    </div>

                    {pt.vedic_day?.from_sunrise ? (
                      <p style={{ fontSize: "0.68rem", opacity: 0.55, margin: "0 0 0.6rem" }}>
                        {t("vedicDayForCrossings")} {pt.vedic_day.from_sunrise}
                        {pt.vedic_day.to_next_sunrise ? ` → ${pt.vedic_day.to_next_sunrise}` : ""}
                      </p>
                    ) : null}

                    <div style={{ fontSize: "0.72rem", color: "var(--pg-accent)", marginBottom: "0.35rem", letterSpacing: "0.04em" }}>
                      {t("atSunrise")}
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: gridCols,
                        gap: "8px 10px",
                        alignItems: "end",
                        padding: "0 0 6px",
                        borderBottom: "1px solid var(--pg-border)",
                        fontSize: "0.6rem",
                        opacity: 0.55,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {lonMode === "both" ? (
                        <>
                          <span style={{ textAlign: "left" }}>{t("nirayana")}</span>
                          <span style={{ textAlign: "center" }}>{t("graha")}</span>
                          <span style={{ textAlign: "right" }}>{t("sayana")}</span>
                        </>
                      ) : lonMode === "sayana" ? (
                        <>
                          <span style={{ textAlign: "left" }}>{t("sayana")}</span>
                          <span style={{ textAlign: "center" }}>{t("graha")}</span>
                        </>
                      ) : (
                        <>
                          <span style={{ textAlign: "left" }}>{t("nirayana")}</span>
                          <span style={{ textAlign: "center" }}>{t("graha")}</span>
                        </>
                      )}
                    </div>

                    {sunriseRows.map((p) => (
                      <div
                        key={`${queryDate}-${p.pno}`}
                        style={{
                          display: "grid",
                          gridTemplateColumns: gridCols,
                          gap: "8px 10px",
                          alignItems: "center",
                          padding: "10px 0",
                          borderBottom: "1px solid var(--pg-border-soft)",
                          fontSize: "0.8rem",
                        }}
                      >
                        {!p.available ? (
                          <div style={{ gridColumn: "1 / -1" }}>
                            <span style={{ opacity: p.pending_glonpt ? 0.85 : 1 }}>
                              <strong>{dn("planet", p.name) || p.name}</strong>
                              {p.pending_glonpt ? (
                                <span style={{ marginLeft: "6px", fontSize: "0.65rem", opacity: 0.7 }}>{t("glonptPending")}</span>
                              ) : null}
                              {": "}
                              {p.status}
                            </span>
                          </div>
                        ) : lonMode === "both" ? (
                          <>
                            <div style={{ textAlign: "left" }}>
                              <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", fontSize: "0.78rem", lineHeight: 1.3 }}>
                                {p.nirayana_dms ?? `${p.sidereal_deg}°`}
                              </div>
                              <div style={{ fontSize: "0.7rem", opacity: 0.78, marginTop: "4px", lineHeight: 1.35 }}>
                                {dn("rashi", p.nirayana_rashi) || p.nirayana_rashi}, {dn("nakshatra", p.nirayana_nakshatra) || p.nirayana_nakshatra}
                                {p.nirayana_pada != null ? `${t("padaSeparator")}${p.nirayana_pada}` : ""}
                              </div>
                            </div>
                            <div style={{ textAlign: "center", minWidth: 0 }}>
                              <strong style={{ fontSize: "0.84rem" }}>{dn("planet", p.name) || p.name}</strong>
                              <div style={{ marginTop: "5px", fontSize: "0.72rem" }}>
                                {p.motion === "retrograde" ? (
                                  <span style={{ color: "#fbbf24", fontWeight: 600 }}>{t("retrograde")}</span>
                                ) : p.motion === "direct" ? (
                                  <span style={{ opacity: 0.45 }}>{t("direct")}</span>
                                ) : null}
                              </div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", fontSize: "0.78rem", lineHeight: 1.3 }}>
                                {p.sayana_dms ?? `${p.tropical_deg}°`}
                              </div>
                              <div style={{ fontSize: "0.7rem", opacity: 0.78, marginTop: "4px", lineHeight: 1.35 }}>
                                {dn("rashi", p.sayana_rashi) || p.sayana_rashi}, {dn("nakshatra", p.sayana_nakshatra) || p.sayana_nakshatra}
                                {p.sayana_pada != null ? `${t("padaSeparator")}${p.sayana_pada}` : ""}
                              </div>
                            </div>
                          </>
                        ) : lonMode === "sayana" ? (
                          <>
                            <div style={{ textAlign: "left" }}>
                              <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", fontSize: "0.78rem", lineHeight: 1.3 }}>
                                {p.sayana_dms ?? `${p.tropical_deg}°`}
                              </div>
                              <div style={{ fontSize: "0.7rem", opacity: 0.78, marginTop: "4px", lineHeight: 1.35 }}>
                                {dn("rashi", p.sayana_rashi) || p.sayana_rashi}, {dn("nakshatra", p.sayana_nakshatra) || p.sayana_nakshatra}
                                {p.sayana_pada != null ? `${t("padaSeparator")}${p.sayana_pada}` : ""}
                              </div>
                            </div>
                            <div style={{ textAlign: "center", minWidth: 0 }}>
                              <strong style={{ fontSize: "0.84rem" }}>{dn("planet", p.name) || p.name}</strong>
                              <div style={{ marginTop: "5px", fontSize: "0.72rem" }}>
                                {p.motion === "retrograde" ? (
                                  <span style={{ color: "#fbbf24", fontWeight: 600 }}>{t("retrograde")}</span>
                                ) : null}
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ textAlign: "left" }}>
                              <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", fontSize: "0.78rem", lineHeight: 1.3 }}>
                                {p.nirayana_dms ?? `${p.sidereal_deg}°`}
                              </div>
                              <div style={{ fontSize: "0.7rem", opacity: 0.78, marginTop: "4px", lineHeight: 1.35 }}>
                                {dn("rashi", p.nirayana_rashi) || p.nirayana_rashi}, {dn("nakshatra", p.nirayana_nakshatra) || p.nirayana_nakshatra}
                                {p.nirayana_pada != null ? `${t("padaSeparator")}${p.nirayana_pada}` : ""}
                              </div>
                            </div>
                            <div style={{ textAlign: "center", minWidth: 0 }}>
                              <strong style={{ fontSize: "0.84rem" }}>{dn("planet", p.name) || p.name}</strong>
                              <div style={{ marginTop: "5px", fontSize: "0.72rem" }}>
                                {p.motion === "retrograde" ? (
                                  <span style={{ color: "#fbbf24", fontWeight: 600 }}>{t("retrograde")}</span>
                                ) : null}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                </>
              </section>
            );
          })}
        {!error && eventTableRows.length > 0 && (
          <section
            className="glass-card"
            style={{ borderColor: "var(--pg-accent)", maxWidth: "min(1280px, 100%)", margin: "0 auto", width: "100%" }}
          >
            <div className="card-header">
              <div className="planet-id">{eventsSectionTitle}</div>
              <div className="transit-time">
                {t("tabularChitraPaksha")}
                {fetchProgress ? (
                  <span style={{ marginLeft: "10px", opacity: 0.85, fontSize: "0.8rem" }}>
                    ({fetchProgress.done}/{fetchProgress.total} {t("days")})
                  </span>
                ) : null}
              </div>
            </div>
            <p style={{ fontSize: "0.72rem", opacity: 0.55, margin: "0 0 0.75rem", lineHeight: 1.5 }}>
              {t.rich("tableHelp", { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
            <div className="transit-event-table-wrap">
              <table className="transit-event-table">
                <thead>
                  {lonMode === "both" ? (
                    <tr>
                      <th>{t("colDate")}</th>
                      <th>{t("colDay")}</th>
                      <th>{t("colAyanamsa")}</th>
                      <th>{t("graha")}</th>
                      <th>{t("colNirayanaDeg")}</th>
                      <th>{t("colSayanaDeg")}</th>
                      <th>{t("colTime")}</th>
                      <th>{t("colRasiNir")}</th>
                      <th>{t("colNakshatraNir")}</th>
                      <th>{t("colPadaNir")}</th>
                      <th>{t("colRasiSay")}</th>
                      <th>{t("colNakshatraSay")}</th>
                      <th>{t("colPadaSay")}</th>
                    </tr>
                  ) : lonMode === "sayana" ? (
                    <tr>
                      <th>{t("colDate")}</th>
                      <th>{t("colDay")}</th>
                      <th>{t("colAyanamsa")}</th>
                      <th>{t("graha")}</th>
                      <th>{t("colSayanaDeg")}</th>
                      <th>{t("colTime")}</th>
                      <th>{t("colRasiSay")}</th>
                      <th>{t("colNakshatraSay")}</th>
                      <th>{t("colPadaSay")}</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>{t("colDate")}</th>
                      <th>{t("colDay")}</th>
                      <th>{t("colAyanamsa")}</th>
                      <th>{t("graha")}</th>
                      <th>{t("colNirayanaDeg")}</th>
                      <th>{t("colTime")}</th>
                      <th>{t("colRasiNir")}</th>
                      <th>{t("colNakshatraNir")}</th>
                      <th>{t("colPadaNir")}</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {eventTableRows.map((row, i) => (
                    <tr key={`${row.sortKey}-${i}`}>
                      <td>{row.dateDisplay}</td>
                      <td>{row.dayName}</td>
                      <td>{row.ayanamsa}</td>
                      <td>
                        {dn("planet", row.planet) || row.planet}
                        {row.retrograde ? (
                          <span style={{ color: "#fbbf24", fontSize: "0.75rem", fontWeight: 600 }}>{t("retrogradeShort")}</span>
                        ) : null}
                      </td>
                      {lonMode === "both" ? (
                        <>
                          <td className="deg-col">{row.nirayanaDms}</td>
                          <td className="deg-col">{row.sayanaDms}</td>
                          <td>{row.time}</td>
                          <td>{dn("rashi", row.nirRasi) || row.nirRasi}</td>
                          <td>{dn("nakshatra", row.nirNakshatra) || row.nirNakshatra}</td>
                          <td>{row.nirPada}</td>
                          <td>{dn("rashi", row.sayRasi) || row.sayRasi}</td>
                          <td>{dn("nakshatra", row.sayNakshatra) || row.sayNakshatra}</td>
                          <td>{row.sayPada}</td>
                        </>
                      ) : lonMode === "sayana" ? (
                        <>
                          <td className="deg-col">{row.sayanaDms}</td>
                          <td>{row.time}</td>
                          <td>{dn("rashi", row.sayRasi) || row.sayRasi}</td>
                          <td>{dn("nakshatra", row.sayNakshatra) || row.sayNakshatra}</td>
                          <td>{row.sayPada}</td>
                        </>
                      ) : (
                        <>
                          <td className="deg-col">{row.nirayanaDms}</td>
                          <td>{row.time}</td>
                          <td>{dn("rashi", row.nirRasi) || row.nirRasi}</td>
                          <td>{dn("nakshatra", row.nirNakshatra) || row.nirNakshatra}</td>
                          <td>{row.nirPada}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {!loading && !error && snapshots.length > 0 && eventTableRows.length === 0 && (
          <div className="loading" style={{ opacity: 0.8, padding: "2rem 1rem" }}>
            {t("emptyState")}
          </div>
        )}
      </main>
    </div>
  );
}
