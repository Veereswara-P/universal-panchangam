"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "@/lib/i18n";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";
import { PANCHANG_LOCATION_PRESETS } from "@/lib/location-presets";
import { usePanchangLocationId, usePanchangCustomLocation, getSignedCustomCoords } from "@/lib/usePanchangLocation";
import { exportTable } from "@/lib/table-export";

type ViewMode = "view" | "compare";
type DateMode = "single" | "range";

type SourceItem = {
  id: string;
  name: string;
  base_url: string;
  description: string;
  supported_fields: string[];
};

type ComparisonField = {
  key: string;
  label: string;
  scraped_value: any;
  calculated_value: any;
  status: "match" | "discrepancy" | "scraped_missing" | "calc_missing";
};

type ComparisonResult = {
  date: string;
  source_id: string;
  target_url: string;
  discrepancy_count: number;
  comparisons: ComparisonField[];
};

type ScrapedResponse = {
  status: string;
  source_id: string;
  target_url?: string;
  date: string;
  scraped_at?: string;
  message?: string;
  remaining_seconds?: number;
  blocked_until_epoch?: number;
  elements?: Record<string, any>;
};

type RangeDayItem = {
  scraped_data: ScrapedResponse;
  calculated_panchang: Record<string, any>;
  comparison: ComparisonResult;
};

type RangeComparisonResult = {
  source_id: string;
  from_date: string;
  to_date: string;
  count: number;
  total_discrepancies: number;
  days: RangeDayItem[];
};

type RangeDataResult = {
  source_id: string;
  from_date: string;
  to_date: string;
  count: number;
  days: ScrapedResponse[];
};

const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const ALL_FIELD_OPTIONS = [
  // 🌅 Astronomical Timings
  { id: "sunrise", label: "Sunrise (సూర్యోదయం)" },
  { id: "sunset", label: "Sunset (సూర్యాస్తమయం)" },
  { id: "moonrise", label: "Moonrise (చంద్రోదయం)" },
  { id: "moonset", label: "Moonset (చంద్రాస్తమయం)" },

  // 📖 Panchang Core
  { id: "tithi", label: "Tithi (తిథి)" },
  { id: "nakshatra", label: "Nakshatra (నక్షత్రం)" },
  { id: "yoga", label: "Yoga (యోగం)" },
  { id: "karana", label: "Karana (కరణం)" },
  { id: "weekday", label: "Weekday (వారము)" },
  { id: "paksha", label: "Paksha (పక్షం)" },

  // 📆 Calendars & Samvatsara
  { id: "vikram_samvat", label: "Vikram Samvat (విక్రమ సంపత్)" },
  { id: "shaka_samvat", label: "Shaka Samvat (శక సంపత్)" },
  { id: "gujarati_samvat", label: "Gujarati Samvat" },
  { id: "chandramasa_purnimanta", label: "Chandramasa Purnimanta" },
  { id: "chandramasa_amanta", label: "Chandramasa Amanta" },
  { id: "pravishte_gate", label: "Pravishte / Gate" },
  { id: "samvatsara", label: "Samvatsara (సంవత్సరం)" },
  { id: "brihaspati_samvatsara", label: "Brihaspati Samvatsara" },

  // 👑 Mantri Mandala
  { id: "mantri_mandala", label: "Mantri Mandala (మంత్రి మండలం)" },

  // 🌙 Rashi & Nakshatra Details
  { id: "moonsign", label: "Moonsign (చంద్ర రాశి)" },
  { id: "sunsign", label: "Sunsign (సూర్య రాశి)" },
  { id: "surya_nakshatra", label: "Surya Nakshatra" },
  { id: "nakshatra_pada", label: "Nakshatra Pada" },
  { id: "surya_pada", label: "Surya Pada" },

  // 🍂 Ritu & Ayana
  { id: "drik_ritu", label: "Drik Ritu (ఋతువు)" },
  { id: "vedic_ritu", label: "Vedic Ritu" },
  { id: "dinamana", label: "Dinamana (దినమానం)" },
  { id: "ratrimana", label: "Ratrimana (రాత్రిమానం)" },
  { id: "drik_ayana", label: "Drik Ayana" },
  { id: "vedic_ayana", label: "Vedic Ayana" },

  // ✨ Auspicious Timings
  { id: "brahma_muhurta", label: "Brahma Muhurta (బ్రహ్మ ముహూర్తం)" },
  { id: "pratah_sandhya", label: "Pratah Sandhya" },
  { id: "abhijit", label: "Abhijit Muhurta (అభిజిత్)" },
  { id: "vijaya_muhurta", label: "Vijaya Muhurta" },
  { id: "godhuli_muhurta", label: "Godhuli Muhurta" },
  { id: "sayahna_sandhya", label: "Sayahna Sandhya" },
  { id: "amrit_kalam", label: "Amrit Kalam" },
  { id: "nishita_muhurta", label: "Nishita Muhurta" },
  { id: "ravi_yoga", label: "Ravi Yoga" },

  // ⚠️ Inauspicious Timings
  { id: "rahu_kalam", label: "Rahu Kalam (రాహు కాలం)" },
  { id: "yamaganda", label: "Yamaganda (యమగండం)" },
  { id: "gulikai_kalam", label: "Gulikai Kalam (గుళికా కాలం)" },
  { id: "varjyam", label: "Varjyam (వర్జ్యం)" },
  { id: "dur_muhurtam", label: "Dur Muhurtam (దుర్ముహూర్తం)" },
  { id: "vidaal_yoga", label: "Vidaal Yoga" },
  { id: "baana", label: "Baana" },
  { id: "bhadra", label: "Bhadra" },

  // ♌ Udaya Lagna & Muhurtas
  { id: "udaya_lagna_muhurta", label: "Udaya Lagna (ఉదయ లగ్నం)" },
  { id: "panchaka_rahita_muhurta", label: "Panchaka Rahita Muhurta" },
  { id: "chandrabalam", label: "Chandrabalam (చంద్రబలం)" },
  { id: "tarabalam", label: "Tarabalam (తారాబలం)" },

  // 🧭 Nivas & Shool
  { id: "disha_shool", label: "Disha Shool" },
  { id: "chandra_vasa", label: "Chandra Vasa" },
  { id: "agnivasa", label: "Agnivasa" },
  { id: "rahu_vasa", label: "Rahu Vasa" },
  { id: "kumbha_chakra", label: "Kumbha Chakra" },
  { id: "bhadravasa", label: "Bhadravasa" },
  { id: "shivavasa", label: "Shivavasa" },

  // 🌐 Epochs & Technical
  { id: "lahiri_ayanamsha", label: "Lahiri Ayanamsha (ఆయనాంశం)" },
  { id: "julian_date", label: "Julian Date" },
  { id: "julian_day", label: "Julian Day (జూలియన్ డే)" },
  { id: "national_civil_date", label: "National Civil Date" },
  { id: "modified_julian_day", label: "Modified Julian Day" },
  { id: "national_nirayana_date", label: "National Nirayana Date" },
  { id: "festivals_and_events", label: "Festivals & Events (పండుగలు)" }
] as const;

function renderValueCell(val: any) {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "object") {
    if (Array.isArray(val)) {
      if (val.length === 0) return "—";
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {val.map((item: any, idx: number) => (
            <div key={idx} style={{ fontSize: "0.85rem", background: "var(--pg-bg-subtle, #f8fafc)", padding: "4px 8px", borderRadius: "4px", border: "1px solid var(--pg-border-soft, #e2e8f0)" }}>
              {typeof item === "object" && item !== null
                ? (item.rashi ? `♌ ${item.rashi}: ${item.start} → ${item.end}` : (item.type ? `✨ ${item.type}: ${item.start} → ${item.end}` : JSON.stringify(item)))
                : String(item)}
            </div>
          ))}
        </div>
      );
    } else {
      const entries = Object.entries(val);
      if (entries.length === 0) return "—";
      return (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "6px" }}>
          {entries.map(([k, v]) => (
            <div key={k} style={{ fontSize: "0.82rem", background: "var(--pg-bg-subtle, #f8fafc)", padding: "4px 8px", borderRadius: "4px", border: "1px solid var(--pg-border-soft, #e2e8f0)" }}>
              <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{k.replace(/_/g, " ")}:</span> {String(v || "—")}
            </div>
          ))}
        </div>
      );
    }
  }
  return String(val);
}

function WebScrapingContent() {
  const t = useTranslations("WebScraping");
  const navT = useTranslations("Nav");
  const searchParams = useSearchParams();
  
  const [activeMode, setActiveMode] = useState<ViewMode>(() => {
    const m = searchParams.get("mode");
    return (m === "view" || m === "compare") ? m : "compare";
  });
  const [dateMode, setDateMode] = useState<DateMode>(() => {
    const dm = searchParams.get("date_mode");
    return (dm === "single" || dm === "range") ? dm : "single";
  });
  const [selectedDate, setSelectedDate] = useState<string>(() => searchParams.get("date") || getTodayString());
  const [fromDate, setFromDate] = useState<string>(() => searchParams.get("from") || getTodayString());
  const [toDate, setToDate] = useState<string>(() => searchParams.get("to") || getTodayString());
  
  const [selectedSource, setSelectedSource] = useState<string>(() => searchParams.get("source") || "drik_panchang");
  const [sunriseMode, setSunriseMode] = useState<string>(() => searchParams.get("sunrise_mode") || "edge");
  const [selectedFields, setSelectedFields] = useState<string[]>(() => {
    const f = searchParams.get("fields");
    return f ? f.split(",") : ALL_FIELD_OPTIONS.map((field) => field.id);
  });
  const [customUrl, setCustomUrl] = useState<string>("");
  const [sources, setSources] = useState<SourceItem[]>([
    {
      id: "drik_panchang",
      name: "Drik Panchang (డ్రిక్ పంచాంగ్)",
      base_url: "https://www.drikpanchang.com",
      description: "Standard online Drik Ganita Panchangam reference.",
      supported_fields: ["sunrise", "sunset", "tithi", "nakshatra", "yoga", "karana"]
    },
    {
      id: "astrosage",
      name: "AstroSage Web Panchang (ఆస్ట్రోసేజ్)",
      base_url: "https://www.astrosage.com",
      description: "AstroSage daily Vedic Panchang.",
      supported_fields: ["sunrise", "sunset", "tithi", "nakshatra", "yoga", "karana"]
    },
    {
      id: "custom_url",
      name: "Custom Web Source (కస్టమ్ వెబ్ లొకేషన్)",
      base_url: "",
      description: "Scrape and parse custom target URL.",
      supported_fields: ["sunrise", "sunset", "tithi", "nakshatra", "yoga", "karana"]
    }
  ]);
  
  const [locationPresetId] = usePanchangLocationId();
  const [sharedCustomLocation] = usePanchangCustomLocation();
  const urlLat = searchParams.get("lat") || "17.00";
  const urlLon = searchParams.get("lon") || "81.78";
  const signedCustom = useMemo(() => getSignedCustomCoords(sharedCustomLocation), [sharedCustomLocation]);
  const customLat = signedCustom.lat || urlLat;
  const customLon = signedCustom.lon || urlLon;

  const [rangeFilter, setRangeFilter] = useState<"all" | "discrepancies" | "matches">("all");
  const [displayLimit, setDisplayLimit] = useState<number>(50);

  // Sync active filters to URL search string for deep linking
  useEffect(() => {
    const q = new URLSearchParams();
    if (locationPresetId) q.set("loc", locationPresetId);
    if (locationPresetId === "custom") {
      q.set("lat", customLat);
      q.set("lon", customLon);
    }
    if (selectedSource !== "drik_panchang") q.set("source", selectedSource);
    if (dateMode !== "single") q.set("date_mode", dateMode);
    if (activeMode !== "compare") q.set("mode", activeMode);
    if (dateMode === "single" && selectedDate !== getTodayString()) q.set("date", selectedDate);
    if (dateMode === "range") {
      if (fromDate !== getTodayString()) q.set("from", fromDate);
      if (toDate !== getTodayString()) q.set("to", toDate);
    }
    if (selectedFields.length > 0 && selectedFields.length < ALL_FIELD_OPTIONS.length) {
      q.set("fields", selectedFields.join(","));
    }
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [locationPresetId, customLat, customLon, selectedSource, dateMode, activeMode, selectedDate, fromDate, toDate, selectedFields]);

  const defaultPreset = PANCHANG_LOCATION_PRESETS.find((p) => p.id === "rajahmundry") || PANCHANG_LOCATION_PRESETS[0]!;
  const currentPreset = PANCHANG_LOCATION_PRESETS.find((p) => p.id === locationPresetId) || defaultPreset;
  const calcLat = locationPresetId === "custom" ? (parseFloat(customLat) || currentPreset.lat) : currentPreset.lat;
  const calcLon = locationPresetId === "custom" ? (parseFloat(customLon) || currentPreset.lon) : currentPreset.lon;
  const calcName = locationPresetId === "custom" ? "Custom Location" : currentPreset.name;

  const isSinglePilotRange = selectedDate >= "2027-03-22" && selectedDate <= "2028-04-14";
  const isRangePilotRange = fromDate >= "2027-03-22" && toDate <= "2028-04-14";
  const isPilotRange = dateMode === "single" ? isSinglePilotRange : isRangePilotRange;

  const [loading, setLoading] = useState<boolean>(false);
  const [scrapedData, setScrapedData] = useState<ScrapedResponse | null>(null);
  const [comparisonData, setComparisonData] = useState<ComparisonResult | null>(null);
  const [rangeData, setRangeData] = useState<RangeDataResult | null>(null);
  const [rangeComparisonData, setRangeComparisonData] = useState<RangeComparisonResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Live countdown for IP circuit breaker. Seeded from backend remaining_seconds.
  const [countdownSecs, setCountdownSecs] = useState<number>(0);
  // Circuit breaker status: polled from backend on mount and after any reset action.
  const [cbActive, setCbActive] = useState<boolean>(false);
  const [cbResetting, setCbResetting] = useState<boolean>(false);

  // Poll circuit breaker status once on mount so the indicator is accurate
  // even when the page loads mid-block (without needing to trigger a scrape first).
  useEffect(() => {
    async function pollCb() {
      try {
        const r = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/circuit-breaker/status`);
        if (r.ok) {
          const body = await r.json();
          setCbActive(!!body.circuit_breaker_active);
          if (body.remaining_seconds > 0) setCountdownSecs(body.remaining_seconds);
        }
      } catch { /* backend may be unreachable — silently skip */ }
    }
    pollCb();
  }, []);

  // Keep cbActive in sync with the live countdown.
  useEffect(() => {
    if (countdownSecs <= 0) setCbActive(false);
  }, [countdownSecs]);

  const handleCbReset = async () => {
    setCbResetting(true);
    try {
      await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/circuit-breaker/reset`, { method: "POST" });
      setCbActive(false);
      setCountdownSecs(0);
      handleFetch();
    } catch {
      alert("Failed to reach the backend. Is it running?");
    } finally {
      setCbResetting(false);
    }
  };

  const handleCbForceBlock = async () => {
    // Manually engage the circuit breaker for 60 s so the user can test
    // the blocked UX without hitting the real site. Uses an artificial
    // block window — the backend does not have a "force block" endpoint so
    // we simulate client-side only (the real guard lives in the engine).
    setCbActive(true);
    setCountdownSecs(60);
  };


  // Load available sources on mount
  useEffect(() => {
    async function fetchSources() {
      try {
        const res = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/sources`);
        if (res.ok) {
          const body = await res.json();
          if (body.sources) {
            const mapped = body.sources.map((s: SourceItem) => {
              if (s.id === "drik_panchang") return { ...s, name: "Drik Panchang (డ్రిక్ పంచాంగ్)" };
              if (s.id === "astrosage") return { ...s, name: "AstroSage Web Panchang (ఆస్ట్రోసేజ్)" };
              if (s.id === "custom_url") return { ...s, name: "Custom Web Source (కస్టమ్ వెబ్)" };
              return s;
            });
            setSources(mapped);
          }
        }
      } catch (err) {
        // Keep initial state fallback
      }
    }
    fetchSources();
  }, []);

  const [progressMsg, setProgressMsg] = useState<string | null>(null);

  const handleFetch = async () => {
    setLoading(true);
    setErrorMsg(null);
    setProgressMsg(null);

    const commonParams = new URLSearchParams({
      source_id: selectedSource,
      lat: calcLat.toString(),
      lon: calcLon.toString(),
      location_name: calcName,
      sunrise_mode: sunriseMode
    });
    if (selectedFields.length > 0) {
      commonParams.set("fields", selectedFields.join(","));
    }

    if (selectedSource === "custom_url" && customUrl.trim()) {
      commonParams.set("target_url", customUrl.trim());
    }

    try {
      if (dateMode === "single") {
        const queryParams = new URLSearchParams(commonParams);
        queryParams.set("date_str", selectedDate);

        if (activeMode === "view") {
          const res = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/data?${queryParams.toString()}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          setScrapedData(data);
        } else {
          const res = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/compare?${queryParams.toString()}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          setScrapedData(data.scraped_data);
          setComparisonData(data.comparison);
        }
      } else {
        // Range mode: Progressive live streaming update into state as batches arrive
        const queryParams = new URLSearchParams(commonParams);
        queryParams.set("from_date", fromDate);
        queryParams.set("to_date", toDate);

        if (activeMode === "view") {
          setProgressMsg("⏳ Loading live range data...");
          const res = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/range-data?${queryParams.toString()}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          setRangeData(data);
        } else {
          setProgressMsg("⏳ Loading live range comparisons...");
          const res = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/range-compare?${queryParams.toString()}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          setRangeComparisonData(data);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to fetch web scraping data.");
    } finally {
      setLoading(false);
      setProgressMsg(null);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    handleFetch();
    // selectedFields joined as string so the dep array stays a fixed length
    // and React can compare by value instead of array reference.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateMode, selectedDate, fromDate, toDate, selectedSource, activeMode, sunriseMode, locationPresetId, customLat, customLon, selectedFields.join(",")]);

  // Live countdown timer — ticks every second while circuit breaker is active.
  // Seeds from scrapedData.remaining_seconds on each new ip_blocked response.
  // Auto-resets circuit breaker and re-fetches when countdown reaches 0.
  useEffect(() => {
    if (scrapedData?.status !== "ip_blocked" || !scrapedData.remaining_seconds) {
      setCountdownSecs(0);
      return;
    }
    // Seed from backend value
    setCountdownSecs(scrapedData.remaining_seconds);

    const interval = setInterval(() => {
      setCountdownSecs((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          // Auto-reset circuit breaker then refetch
          fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/circuit-breaker/reset`, { method: "POST" })
            .then(() => handleFetch())
            .catch(() => handleFetch());
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrapedData?.status, scrapedData?.remaining_seconds]);

  const handleExportJson = () => {
    let exportObj: any;
    if (dateMode === "single") {
      exportObj = activeMode === "view" ? scrapedData : { scrapedData, comparisonData };
    } else {
      exportObj = activeMode === "view" ? rangeData : rangeComparisonData;
    }
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `web_scraping_${selectedSource}_${dateMode === "single" ? selectedDate : `${fromDate}_to_${toDate}`}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (dateMode === "single") {
      if (!comparisonData?.comparisons) return;
      const headers = ["Limb", "Scraped Value", "Calculated Value", "Status"];
      const rows = comparisonData.comparisons.map(c => [
        c.label,
        c.scraped_value || "N/A",
        c.calculated_value || "N/A",
        c.status
      ]);
      exportTable("csv", [{ headers, rows }], `web_scraping_comparison_${selectedDate}`, "Web Scraping Data Comparison");
    } else {
      if (!rangeComparisonData?.days) return;
      const headers = ["Date", "Limb", "Scraped Value", "Calculated Value", "Status"];
      const rows: string[][] = [];
      rangeComparisonData.days.forEach(day => {
        if (day.comparison?.comparisons) {
          day.comparison.comparisons.forEach(c => {
            rows.push([
              day.comparison.date,
              c.label,
              c.scraped_value || "N/A",
              c.calculated_value || "N/A",
              c.status
            ]);
          });
        }
      });
      exportTable("csv", [{ headers, rows }], `web_scraping_range_${fromDate}_to_${toDate}`, "Web Scraping Date Range Comparison");
    }
  };

  return (
    <div className="web-scraping-container" style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="tools"
        activeKey="webScraping"
        titleTe="బాహ్య మూలాల సరిపోలిక & ధృవీకరణ"
        titleEn="External Scraper Verification"
        subtitleTe="బాహ్య ఆన్‌లైన్ పంచాంగాలతో మన గణిత ఇంజిన్ ఫలితాల ప్రత్యక్ష సరిపోలిక మరియు ఖచ్చితత్వ విశ్లేషణ"
        subtitleEn="Automated live cross-validation against external ephemeris and panchang platforms"
      />

      <main className="pg-page-shell">

        {/* Controls Bar */}
        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "1rem",
          alignItems: "center",
          justifyContent: "space-between",
          background: "var(--pg-surface)",
          padding: "1rem 1.25rem",
          borderRadius: "var(--pg-radius, 8px)",
          border: "1px solid var(--pg-border)",
          boxShadow: "var(--pg-elev, 0 1px 3px rgba(0,0,0,0.06))",
          marginBottom: "1.5rem"
        }}>
          {/* Mode Switcher */}
          <div style={{ display: "flex", flexWrap: "wrap", maxWidth: "100%", gap: "0.5rem", background: "var(--pg-surface-3)", padding: "4px", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border-soft)" }}>
            <button
              onClick={() => setActiveMode("compare")}
              style={{
                padding: "0.45rem 0.95rem",
                borderRadius: "4px",
                border: "none",
                fontWeight: activeMode === "compare" ? 700 : 500,
                fontSize: "0.85rem",
                cursor: "pointer",
                background: activeMode === "compare" ? "var(--pg-accent)" : "transparent",
                color: activeMode === "compare" ? "var(--pg-on-accent)" : "var(--pg-ink)",
                transition: "all 0.15s ease"
              }}
            >
              📊 {t("compareMode")}
            </button>
            <button
              onClick={() => setActiveMode("view")}
              style={{
                padding: "0.45rem 0.95rem",
                borderRadius: "4px",
                border: "none",
                fontWeight: activeMode === "view" ? 700 : 500,
                fontSize: "0.85rem",
                cursor: "pointer",
                background: activeMode === "view" ? "var(--pg-accent)" : "transparent",
                color: activeMode === "view" ? "var(--pg-on-accent)" : "var(--pg-ink)",
                transition: "all 0.15s ease"
              }}
            >
              👁️ {t("viewMode")}
            </button>
          </div>

          {/* Form Inputs */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", minWidth: 0, maxWidth: "100%" }}>
            {/* Date Selection Mode Switcher */}
            <div style={{ display: "flex", flexWrap: "wrap", maxWidth: "100%", gap: "0.4rem", background: "var(--pg-surface-3)", padding: "3px", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border-soft)" }}>
              <button
                onClick={() => setDateMode("single")}
                style={{
                  padding: "0.4rem 0.8rem",
                  borderRadius: "4px",
                  border: "none",
                  fontWeight: dateMode === "single" ? 700 : 500,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  background: dateMode === "single" ? "var(--pg-surface-2)" : "transparent",
                  color: "var(--pg-ink)",
                  boxShadow: dateMode === "single" ? "0 1px 2px rgba(0,0,0,0.08)" : "none"
                }}
              >
                📅 {t("singleDate")}
              </button>
              <button
                onClick={() => setDateMode("range")}
                style={{
                  padding: "0.4rem 0.8rem",
                  borderRadius: "4px",
                  border: "none",
                  fontWeight: dateMode === "range" ? 700 : 500,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  background: dateMode === "range" ? "var(--pg-surface-2)" : "transparent",
                  color: "var(--pg-ink)",
                  boxShadow: dateMode === "range" ? "0 1px 2px rgba(0,0,0,0.08)" : "none"
                }}
              >
                📆 {t("dateRange")}
              </button>
            </div>

            {/* Date Inputs depending on dateMode */}
            {dateMode === "single" ? (
              <div style={{ minWidth: 0, maxWidth: "100%" }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: "3px", opacity: 0.8 }}>Date</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center", maxWidth: "100%" }}>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    style={{
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--pg-border-soft, #cbd5e1)",
                      fontSize: "0.9rem",
                      maxWidth: "100%"
                    }}
                  />
                  {!isPilotRange && (
                    <button
                      onClick={() => setSelectedDate("2027-08-29")}
                      title="Switch to a valid date within the 2027-2028 pilot dataset to view calculated engine values"
                      style={{
                        padding: "0.45rem 0.75rem",
                        borderRadius: "6px",
                        border: "1px solid #3b82f6",
                        background: "#eff6ff",
                        color: "#1d4ed8",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        maxWidth: "100%"
                      }}
                    >
                      📅 2027 Pilot Date
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", minWidth: 0, maxWidth: "100%" }}>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: "3px", opacity: 0.8 }}>{t("fromDate")}</label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFromDate(val);
                      if (toDate < val) setToDate(val);
                    }}
                    style={{
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--pg-border-soft, #cbd5e1)",
                      fontSize: "0.9rem"
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: "3px", opacity: 0.8 }}>{t("toDate")}</label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setToDate(val);
                      if (val < fromDate) setFromDate(val);
                    }}
                    style={{
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--pg-border-soft, #cbd5e1)",
                      fontSize: "0.9rem"
                    }}
                  />
                </div>
                <div style={{ display: "flex", gap: "0.4rem", alignSelf: "flex-end" }}>
                  <button
                    onClick={() => {
                      setFromDate("2027-03-22");
                      setToDate("2028-03-22");
                    }}
                    title="Compare 1 Full Year (2027-03-22 to 2028-03-22)"
                    style={{
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid #166534",
                      background: "#f0fdf4",
                      color: "#166534",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      whiteSpace: "nowrap"
                    }}
                  >
                    📅 1-Year Pilot Range
                  </button>
                  <button
                    onClick={() => {
                      setFromDate("2027-08-25");
                      setToDate("2027-08-29");
                    }}
                    title="Switch to 5-day pilot sample (2027-08-25 to 2027-08-29)"
                    style={{
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid #3b82f6",
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      whiteSpace: "nowrap"
                    }}
                  >
                    📅 5-Day Sample
                  </button>
                </div>
              </div>
            )}

            {/* Source Selection */}
            <div style={{ minWidth: 0, maxWidth: "100%", flex: "1 1 220px" }}>
              <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: "3px", opacity: 0.8 }}>{t("selectSource")}</label>
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                style={{
                  padding: "0.45rem 0.75rem",
                  borderRadius: "6px",
                  border: "1px solid var(--pg-border-soft, #cbd5e1)",
                  fontSize: "0.9rem",
                  width: "100%",
                  maxWidth: "100%",
                  boxSizing: "border-box"
                }}
              >
                {sources.map((src) => (
                  <option key={src.id} value={src.id}>{src.name}</option>
                ))}
              </select>
            </div>



            {/* Custom URL Input if custom source */}
            {selectedSource === "custom_url" && (
              <div style={{ minWidth: 0, maxWidth: "100%", flex: "1 1 220px" }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: "3px", opacity: 0.8 }}>{t("customUrl")}</label>
                <input
                  type="url"
                  placeholder="https://example.com/panchang"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  style={{
                    padding: "0.45rem 0.75rem",
                    borderRadius: "6px",
                    border: "1px solid var(--pg-border-soft, #cbd5e1)",
                    fontSize: "0.9rem",
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box"
                  }}
                />
              </div>
            )}

            {/* Fetch Button */}
            <div style={{ alignSelf: "flex-end", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.6rem", maxWidth: "100%" }}>

              {/* ── Circuit Breaker Indicator / Toggle ── */}
              <div style={{
                display: "inline-flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "0.45rem",
                padding: "0.35rem 0.75rem",
                borderRadius: "20px",
                fontSize: "0.78rem",
                fontWeight: 700,
                border: cbActive ? "1.5px solid #fca5a5" : "1.5px solid #bbf7d0",
                background: cbActive ? "#fff1f2" : "#f0fdf4",
                color: cbActive ? "#991b1b" : "#15803d",
                userSelect: "none",
                maxWidth: "100%",
              }}>
                {/* Status dot */}
                <span style={{
                  display: "inline-block",
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: cbActive ? "#ef4444" : "#22c55e",
                  boxShadow: cbActive ? "0 0 0 3px #fca5a5" : "0 0 0 3px #bbf7d0",
                  flexShrink: 0,
                  animation: cbActive ? "pulse 1s ease-in-out infinite" : "none",
                }} />

                {cbActive ? (
                  <>
                    <span>🛡️ Blocked</span>
                    {countdownSecs > 0 && (
                      <span style={{ fontFamily: "monospace", letterSpacing: "0.05em" }}>
                        {String(Math.floor(countdownSecs / 60)).padStart(2, "0")}:{String(countdownSecs % 60).padStart(2, "0")}
                      </span>
                    )}
                    <button
                      onClick={handleCbReset}
                      disabled={cbResetting}
                      title="Manually reset the IP Safety Circuit Breaker"
                      style={{
                        padding: "0.15rem 0.5rem",
                        borderRadius: "12px",
                        border: "none",
                        background: "#ea580c",
                        color: "#fff",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        cursor: cbResetting ? "not-allowed" : "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {cbResetting ? "Resetting…" : "🔓 Reset"}
                    </button>
                  </>
                ) : (
                  <>
                    <span>✅ Clear</span>
                    <button
                      onClick={handleCbForceBlock}
                      title="Simulate a circuit breaker trip (60 s test block — no real HTTP calls made)"
                      style={{
                        padding: "0.15rem 0.5rem",
                        borderRadius: "12px",
                        border: "1px solid #fca5a5",
                        background: "transparent",
                        color: "#dc2626",
                        fontSize: "0.7rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      🔒 Test Block
                    </button>
                  </>
                )}
              </div>

              <button
                onClick={handleFetch}
                disabled={loading || selectedFields.length === 0 || countdownSecs > 0}
                title={
                  countdownSecs > 0
                    ? `IP Safety Circuit Breaker Active — Paused for ${String(Math.floor(countdownSecs / 60)).padStart(2, "0")}:${String(countdownSecs % 60).padStart(2, "0")}`
                    : undefined
                }
                style={{
                  padding: "0.5rem 1.25rem",
                  borderRadius: "6px",
                  border: "none",
                  background: countdownSecs > 0 ? "#64748b" : "var(--pg-btn-primary, #0f172a)",
                  color: "#ffffff",
                  fontWeight: 600,
                  fontSize: "0.88rem",
                  cursor: (loading || selectedFields.length === 0 || countdownSecs > 0) ? "not-allowed" : "pointer",
                  opacity: (loading || selectedFields.length === 0 || countdownSecs > 0) ? 0.65 : 1,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.45rem"
                }}
              >
                {loading ? (
                  t("comparing")
                ) : countdownSecs > 0 ? (
                  <>
                    <span>🛡️ {t("fetchData")}</span>
                    <span style={{ fontSize: "0.78rem", background: "rgba(255,255,255,0.22)", padding: "0.1rem 0.4rem", borderRadius: "4px", fontFamily: "monospace" }}>
                      ⏱ {String(Math.floor(countdownSecs / 60)).padStart(2, "0")}:{String(countdownSecs % 60).padStart(2, "0")}
                    </span>
                  </>
                ) : (
                  t("fetchData")
                )}
              </button>
            </div>
          </div>

          {/* Fields Selection Bar */}
          <div style={{ marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap", gap: "0.5rem" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 700, color: "#1e293b" }}>
                📋 Fields to Watch & Compare (ప్రదర్శించవలసిన / పోల్చవలసిన అంశాలు):
              </label>
              <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => setSelectedFields(ALL_FIELD_OPTIONS.map((f) => f.id))}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields([])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #fecaca", background: "#fef2f2", color: "#991b1b", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields(["sunrise", "sunset", "moonrise", "moonset"])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Sun & Moon Times
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields(["tithi", "nakshatra", "yoga", "karana", "weekday", "paksha"])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Panchang Limbs
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields(["udaya_lagna_muhurta", "panchaka_rahita_muhurta", "brahma_muhurta", "abhijit", "rahu_kalam", "yamaganda", "gulikai_kalam", "varjyam", "dur_muhurtam"])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Lagna & Muhurtas
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields(["mantri_mandala"])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Mantri Mandala
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFields(["vikram_samvat", "shaka_samvat", "lahiri_ayanamsha", "julian_day"])}
                  style={{ padding: "0.2rem 0.5rem", borderRadius: "4px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                >
                  Samvat & Epochs
                </button>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {ALL_FIELD_OPTIONS.map((field) => {
                const isChecked = selectedFields.includes(field.id);
                return (
                  <label
                    key={field.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.35rem",
                      padding: "0.3rem 0.65rem",
                      borderRadius: "16px",
                      border: `1px solid ${isChecked ? "#3b82f6" : "#cbd5e1"}`,
                      background: isChecked ? "#eff6ff" : "#ffffff",
                      color: isChecked ? "#1d4ed8" : "#475569",
                      fontSize: "0.82rem",
                      fontWeight: isChecked ? 600 : 400,
                      cursor: "pointer"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedFields([...selectedFields, field.id]);
                        } else {
                          setSelectedFields(selectedFields.filter((id) => id !== field.id));
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    />
                    {field.label}
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pilot Dataset Window Notice Banner */}
        {!isPilotRange && (
          <div style={{
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            color: "#1e40af",
            padding: "0.85rem 1.15rem",
            borderRadius: "8px",
            marginBottom: "1.5rem",
            fontSize: "0.88rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "0.75rem"
          }}>
            <div>
              ℹ️ {t("pilotWindowNotice", { date: dateMode === "single" ? selectedDate : `${fromDate} to ${toDate}` })}
            </div>
            <button
              onClick={() => {
                if (dateMode === "single") {
                  setSelectedDate("2027-08-29");
                } else {
                  setFromDate("2027-08-25");
                  setToDate("2027-08-29");
                }
              }}
              style={{
                padding: "0.4rem 0.85rem",
                borderRadius: "6px",
                border: "none",
                background: "#2563eb",
                color: "#ffffff",
                fontSize: "0.82rem",
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "normal",
                textAlign: "center",
                maxWidth: "100%"
              }}
            >
              📅 {dateMode === "single" ? t("jumpToPilotDate") : t("jumpToPilotRange")}
            </button>
          </div>
        )}

        {/* Error Banner */}
        {errorMsg && (
          <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", padding: "1rem", borderRadius: "8px", marginBottom: "1.5rem" }}>
            ⚠️ {errorMsg}
          </div>
        )}

        {/* IP Blocked Banner — DrikPanchang returned 403, circuit breaker active */}
        {!loading && (scrapedData?.status === "ip_blocked" || scrapedData?.status === "rate_limited" || scrapedData?.status === "unavailable") && (
          <div style={{
            background: "#fff7ed",
            border: "1px solid #fed7aa",
            color: "#7c2d12",
            padding: "0.85rem 1.15rem",
            borderRadius: "8px",
            marginBottom: "1.5rem",
            fontSize: "0.88rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "0.75rem"
          }}>
            <div>
              🛡️ <strong>IP Safety Circuit Breaker Active</strong> — DrikPanchang returned HTTP 403 and blocked live requests.
              <div style={{ marginTop: "0.35rem", display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                <span style={{ opacity: 0.85, fontSize: "0.82rem" }}>
                  Live requests paused to protect your IP. Auto-resumes in:
                </span>
                {countdownSecs > 0 ? (
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    background: "#dc2626",
                    color: "#ffffff",
                    fontFamily: "monospace",
                    fontWeight: 700,
                    fontSize: "1rem",
                    padding: "0.15rem 0.55rem",
                    borderRadius: "6px",
                    letterSpacing: "0.04em",
                    boxShadow: "0 0 0 2px #fca5a5",
                    animation: "pulse 1s ease-in-out infinite"
                  }}>
                    ⏱ {String(Math.floor(countdownSecs / 60)).padStart(2, "0")}:{String(countdownSecs % 60).padStart(2, "0")}
                  </span>
                ) : (
                  <span style={{ color: "#16a34a", fontWeight: 700, fontSize: "0.85rem" }}>
                    ✅ Expired — auto-retrying...
                  </span>
                )}
              </div>
              <div style={{ marginTop: "0.4rem", fontSize: "0.8rem", fontWeight: 600, color: "#9a3412" }}>
                💡 Tip: Use dates in the 2027-03-22 → 2028-04-14 pilot window — those load instantly from local cache (0 live requests).
              </div>
            </div>
            <button
              onClick={async () => {
                try {
                  const r = await fetch(`${PANCHANG_API_BASE}/api/v1/web-scraping/circuit-breaker/reset`, { method: "POST" });
                  const body = await r.json();
                  alert(body.message || "Circuit Breaker Reset!");
                  handleFetch();
                } catch (e) {
                  alert("Failed to reset circuit breaker. Is the backend running?");
                }
              }}
              style={{
                padding: "0.4rem 0.85rem",
                borderRadius: "6px",
                border: "none",
                background: "#ea580c",
                color: "#ffffff",
                fontSize: "0.82rem",
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap"
              }}
            >
              🔓 Reset Circuit Breaker
            </button>
          </div>
        )}

        {/* No-Cache Banner — date outside pilot window, no data available */}
        {!loading && scrapedData?.status === "no_cache" && (
          <div style={{
            background: "#faf5ff",
            border: "1px solid #d8b4fe",
            color: "#581c87",
            padding: "0.85rem 1.15rem",
            borderRadius: "8px",
            marginBottom: "1.5rem",
            fontSize: "0.88rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "0.75rem"
          }}>
            <div>
              📅 <strong>Date Outside Pilot Window</strong> — No cached reference data for <code style={{ background: "#ede9fe", padding: "1px 5px", borderRadius: "3px" }}>{selectedDate}</code>.
              <div style={{ marginTop: "0.25rem", opacity: 0.85, fontSize: "0.82rem" }}>
                {scrapedData?.message}
              </div>
            </div>
            <button
              onClick={() => {
                if (dateMode === "single") setSelectedDate("2027-08-13");
                else { setFromDate("2027-08-25"); setToDate("2027-08-29"); }
              }}
              style={{
                padding: "0.4rem 0.85rem",
                borderRadius: "6px",
                border: "none",
                background: "#7c3aed",
                color: "#ffffff",
                fontSize: "0.82rem",
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap"
              }}
            >
              📅 Use Pilot Date
            </button>
          </div>
        )}



        {/* View Mode Component */}
        {activeMode === "view" && (
          <div style={{ background: "var(--pg-surface, #ffffff)", borderRadius: "10px", padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>
                {t("viewMode")} ({dateMode === "single" ? selectedDate : `${fromDate} → ${toDate}`})
              </h2>
              <button
                onClick={handleExportJson}
                style={{ padding: "0.4rem 0.8rem", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#f8fafc", fontSize: "0.82rem", cursor: "pointer" }}
              >
                📥 {t("exportJson")}
              </button>
            </div>

            {dateMode === "single" ? (
              <>
                {scrapedData?.target_url && (
                  <p style={{ fontSize: "0.85rem", color: "var(--pg-text-muted, #64748b)", marginBottom: "1rem" }}>
                    {t("targetUrl")}: <a href={scrapedData.target_url} target="_blank" rel="noreferrer" style={{ color: "#2563eb" }}>{scrapedData.target_url}</a>
                  </p>
                )}

                {scrapedData?.status === "unavailable" && (
                  <div style={{ background: "#fffbe6", border: "1px solid #ffe58f", color: "#873800", padding: "0.75rem 1rem", borderRadius: "6px", marginBottom: "1rem", fontSize: "0.9rem" }}>
                    ℹ️ {scrapedData.message || "External web request failed or live page unavailable."}
                  </div>
                )}

                <div style={{ width: "100%", maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem", marginTop: "0.5rem" }}>
                  <thead>
                    <tr style={{ background: "var(--pg-bg-subtle, #f8fafc)", borderBottom: "2px solid #e2e8f0" }}>
                      <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>{t("limb")}</th>
                      <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>{t("scrapedValue")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const fieldsToRender = (selectedFields.length > 0)
                        ? ALL_FIELD_OPTIONS.filter((f) => selectedFields.includes(f.id))
                        : ALL_FIELD_OPTIONS;

                      if (fieldsToRender.length === 0) {
                        return (
                          <tr>
                            <td colSpan={2} style={{ padding: "1.5rem", textAlign: "center", color: "#64748b" }}>
                              No fields selected. Choose fields from "Fields to Watch & Compare".
                            </td>
                          </tr>
                        );
                      }

                      return fieldsToRender.map((field) => {
                        const key = field.id;
                        const fieldLabel = field.label;
                        const val = scrapedData?.elements ? scrapedData.elements[key] : null;

                        return (
                          <tr key={key} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>{fieldLabel}</td>
                            <td style={{ padding: "0.75rem 1rem", color: val ? "inherit" : "#94a3b8" }}>
                              {renderValueCell(val)}
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
                </div>
              </>
            ) : (
              /* Range View Table */
              <div style={{ overflowX: "auto", maxWidth: "100%", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem", whiteSpace: "nowrap" }}>
                  <thead>
                    <tr style={{ background: "var(--pg-bg-subtle, #f8fafc)", borderBottom: "2px solid #e2e8f0" }}>
                      <th style={{ textAlign: "left", padding: "0.75rem 1rem", position: "sticky", left: 0, background: "#f8fafc", zIndex: 1, boxShadow: "2px 0 4px rgba(0,0,0,0.05)" }}>Date</th>
                      <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>Sunrise / Sunset</th>
                      {(() => {
                        const allFieldIds = ALL_FIELD_OPTIONS.map(f => f.id);
                        const effectiveFields = (selectedFields.length > 0) ? selectedFields : allFieldIds;
                        const fieldsToRender = ALL_FIELD_OPTIONS.filter((f) => effectiveFields.includes(f.id) && f.id !== "sunrise" && f.id !== "sunset");
                        return fieldsToRender.map((f) => (
                          <th key={f.id} style={{ textAlign: "left", padding: "0.75rem 1rem" }}>{f.label}</th>
                        ));
                      })()}
                    </tr>
                  </thead>
                  <tbody>
                    {rangeData?.days && rangeData.days.length > 0 ? (
                      rangeData.days.map((day, dIdx) => {
                        const rowKey = day.date ? `day_${day.date}_${dIdx}` : `day_idx_${dIdx}`;
                        const allFieldIds = ALL_FIELD_OPTIONS.map(f => f.id);
                        const effectiveFields = (selectedFields.length > 0) ? selectedFields : allFieldIds;
                        const fieldsToRender = ALL_FIELD_OPTIONS.filter((f) => effectiveFields.includes(f.id) && f.id !== "sunrise" && f.id !== "sunset");

                        return (
                          <tr key={rowKey} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "0.75rem 1rem", fontWeight: 700, position: "sticky", left: 0, background: "#ffffff", zIndex: 1, boxShadow: "2px 0 4px rgba(0,0,0,0.05)" }}>
                              {day.date}
                            </td>
                            <td style={{ padding: "0.75rem 1rem" }}>
                              🌅 {day.elements?.sunrise || "—"}<br />🌇 {day.elements?.sunset || "—"}
                            </td>
                            {fieldsToRender.map((field) => {
                              const val = day.elements ? day.elements[field.id] : null;
                              return (
                                <td key={`${rowKey}_${field.id}`} style={{ padding: "0.75rem 1rem" }}>
                                  {renderValueCell(val)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={20} style={{ padding: "1.5rem", textAlign: "center", color: "#64748b" }}>
                          {loading ? "Fetching range data..." : "No range scraped data available."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Compare Mode Component */}
        {activeMode === "compare" && (
          <div>
            {dateMode === "single" ? (
              /* Single Date Compare View */
              <>
                {comparisonData && (() => {
                  const allCalcMissing = comparisonData.comparisons.every(c => c.status === "calc_missing");
                  const isWarning = comparisonData.discrepancy_count > 0;
                  
                  return (
                    <div style={{
                      background: allCalcMissing ? "#fffbe6" : (isWarning ? "#fefce8" : "#f0fdf4"),
                      border: `1px solid ${allCalcMissing ? "#ffe58f" : (isWarning ? "#fef08a" : "#bbf7d0")}`,
                      padding: "1rem 1.25rem",
                      borderRadius: "10px",
                      marginBottom: "1.5rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: allCalcMissing ? "#873800" : (isWarning ? "#854d0e" : "#166534") }}>
                          {allCalcMissing
                            ? `ℹ️ ${t("calcMissingNotice", { date: selectedDate })}`
                            : (isWarning
                                ? (comparisonData.discrepancy_count === 1
                                    ? t("discrepancyFound", { count: comparisonData.discrepancy_count })
                                    : t("discrepanciesFound", { count: comparisonData.discrepancy_count }))
                                : `✓ ${t("allMatch")}`)}
                        </h3>
                        <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", opacity: 0.85 }}>
                          Side-by-side comparison for {selectedDate} ({currentPreset.name}).
                        </p>
                      </div>

                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button
                          onClick={handleExportCsv}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.82rem", cursor: "pointer", fontWeight: 600 }}
                        >
                          📄 {t("exportCsv")}
                        </button>
                        <button
                          onClick={handleExportJson}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "0.82rem", cursor: "pointer", fontWeight: 600 }}
                        >
                          📥 {t("exportJson")}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Single Comparison Matrix Table */}
                <div style={{ background: "var(--pg-surface, #ffffff)", borderRadius: "10px", padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", overflowX: "auto", maxWidth: "100%", WebkitOverflowScrolling: "touch" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem" }}>
                    <thead>
                      <tr style={{ background: "var(--pg-bg-subtle, #f8fafc)", borderBottom: "2px solid #e2e8f0" }}>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>{t("limb")}</th>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>🌐 {t("scrapedValue")}</th>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>⚙️ {t("calculatedValue")}</th>
                        <th style={{ textAlign: "center", padding: "0.75rem 1rem" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonData?.comparisons ? (
                        comparisonData.comparisons.map((c) => {
                          const isMatch = c.status === "match";
                          const isDiscrepancy = c.status === "discrepancy";
                          
                          return (
                            <tr key={c.key} style={{
                              borderBottom: "1px solid #f1f5f9",
                              background: isDiscrepancy ? "#fff1f2" : "transparent"
                            }}>
                              <td style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>{c.label}</td>
                              <td style={{ padding: "0.85rem 1rem", color: c.scraped_value ? "inherit" : "#94a3b8" }}>
                                {renderValueCell(c.scraped_value)}
                              </td>
                              <td style={{ padding: "0.85rem 1rem", fontWeight: 500 }}>
                                {renderValueCell(c.calculated_value)}
                              </td>
                              <td style={{ padding: "0.85rem 1rem", textAlign: "center" }}>
                                <span style={{
                                  display: "inline-block",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  fontSize: "0.78rem",
                                  fontWeight: 700,
                                  background: isMatch ? "#dcfce7" : (isDiscrepancy ? "#ffe4e6" : "#f1f5f9"),
                                  color: isMatch ? "#15803d" : (isDiscrepancy ? "#be123c" : "#64748b")
                                }}>
                                  {isMatch ? `✓ ${t("statusMatch")}` : (isDiscrepancy ? `⚠️ ${t("statusDiscrepancy")}` : t("statusMissing"))}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                            {loading ? t("comparing") : "Click Fetch & Parse to perform data comparison."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              /* Date Range Compare View */
              <>
                {/* IP Protection Notice */}
                <div style={{
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  color: "#166534",
                  padding: "0.75rem 1rem",
                  borderRadius: "8px",
                  marginBottom: "1.25rem",
                  fontSize: "0.85rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem"
                }}>
                  <span>🛡️</span>
                  <span><strong>IP Safety Guard Active:</strong> Range comparisons use persistent disk caching and rate-limit circuit breakers to protect your IP address from external website 403 bans.</span>
                </div>

                {rangeComparisonData && (() => {
                  const hasDiscrepancy = rangeComparisonData.total_discrepancies > 0;
                  const totalDays = rangeComparisonData.count;
                  const totalDisc = rangeComparisonData.total_discrepancies;
                  const matchingDays = rangeComparisonData.days.filter(d => (d.comparison.discrepancy_count || 0) === 0).length;
                  const accuracyPct = totalDays > 0 ? ((matchingDays / totalDays) * 100).toFixed(1) : "100.0";

                  return (
                    <div>
                      {/* Metric Summary Cards */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "1.25rem" }}>
                        <div style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", borderRadius: "var(--pg-radius, 8px)", padding: "1rem", boxShadow: "var(--pg-elev, 0 1px 3px rgba(0,0,0,0.05))" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--pg-muted)", textTransform: "uppercase" }}>Total Days</span>
                          <div style={{ fontSize: "1.5rem", fontWeight: 700, marginTop: "4px", color: "var(--pg-ink)" }}>{totalDays}</div>
                          <span style={{ fontSize: "0.78rem", color: "var(--pg-muted)" }}>{fromDate} → {toDate}</span>
                        </div>
                        <div style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", borderRadius: "var(--pg-radius, 8px)", padding: "1rem", boxShadow: "var(--pg-elev, 0 1px 3px rgba(0,0,0,0.05))" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#16a34a", textTransform: "uppercase" }}>Matching Days</span>
                          <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "#16a34a", marginTop: "4px" }}>{matchingDays}</div>
                          <span style={{ fontSize: "0.78rem", color: "#16a34a" }}>Zero discrepancies</span>
                        </div>
                        <div style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", borderRadius: "var(--pg-radius, 8px)", padding: "1rem", boxShadow: "var(--pg-elev, 0 1px 3px rgba(0,0,0,0.05))" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--pg-accent)", textTransform: "uppercase" }}>Total Discrepancies</span>
                          <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--pg-accent)", marginTop: "4px" }}>{totalDisc}</div>
                          <span style={{ fontSize: "0.78rem", color: "var(--pg-accent)" }}>Across all 6 limbs</span>
                        </div>
                        <div style={{ background: "var(--pg-surface)", border: "1px solid var(--pg-border)", borderRadius: "var(--pg-radius, 8px)", padding: "1rem", boxShadow: "var(--pg-elev, 0 1px 3px rgba(0,0,0,0.05))" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--pg-muted)", textTransform: "uppercase" }}>Match Accuracy</span>
                          <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--pg-ink)", marginTop: "4px" }}>{accuracyPct}%</div>
                          <span style={{ fontSize: "0.78rem", color: "var(--pg-muted)" }}>{matchingDays} of {totalDays} days match</span>
                        </div>
                      </div>

                      {/* Header bar with Filter Tabs & Exports */}
                      <div style={{
                        background: "var(--pg-surface)",
                        border: "1px solid var(--pg-border)",
                        padding: "1rem 1.25rem",
                        borderRadius: "var(--pg-radius, 8px)",
                        marginBottom: "1.25rem",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "0.75rem"
                      }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: hasDiscrepancy ? "var(--pg-accent)" : "#16a34a" }}>
                            {hasDiscrepancy
                              ? t("discrepanciesFound", { count: rangeComparisonData.total_discrepancies })
                              : `✓ ${t("allMatch")}`}
                          </h3>
                          <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", opacity: 0.85, color: "var(--pg-muted)" }}>
                            {t("rangeSummary", { count: rangeComparisonData.count, from: fromDate, to: toDate })} ({currentPreset.name}).
                          </p>
                        </div>

                        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                          {/* Filter Tabs */}
                          <div style={{ display: "flex", border: "1px solid var(--pg-border)", borderRadius: "var(--pg-radius-sm, 6px)", overflow: "hidden", background: "var(--pg-surface-2)" }}>
                            <button
                              onClick={() => setRangeFilter("all")}
                              style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem", fontWeight: 600, border: "none", background: rangeFilter === "all" ? "var(--pg-accent)" : "transparent", color: rangeFilter === "all" ? "var(--pg-on-accent)" : "var(--pg-ink)", cursor: "pointer" }}
                            >
                              All ({totalDays})
                            </button>
                            <button
                              onClick={() => setRangeFilter("discrepancies")}
                              style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem", fontWeight: 600, border: "none", background: rangeFilter === "discrepancies" ? "var(--pg-accent)" : "transparent", color: rangeFilter === "discrepancies" ? "var(--pg-on-accent)" : "var(--pg-accent)", cursor: "pointer" }}
                            >
                              Discrepancies Only ({totalDays - matchingDays})
                            </button>
                            <button
                              onClick={() => setRangeFilter("matches")}
                              style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem", fontWeight: 600, border: "none", background: rangeFilter === "matches" ? "#16a34a" : "transparent", color: rangeFilter === "matches" ? "#ffffff" : "#16a34a", cursor: "pointer" }}
                            >
                              Matches Only ({matchingDays})
                            </button>
                          </div>

                          {/* Display Limit Dropdown */}
                          <select
                            value={displayLimit}
                            onChange={(e) => setDisplayLimit(Number(e.target.value))}
                            style={{ padding: "0.35rem 0.5rem", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border)", fontSize: "0.78rem", background: "var(--pg-surface-2)", color: "var(--pg-ink)" }}
                          >
                            <option value={50}>Show 50 days</option>
                            <option value={100}>Show 100 days</option>
                            <option value={500}>Show All days</option>
                          </select>

                          <button
                            onClick={handleExportCsv}
                            style={{ padding: "0.35rem 0.65rem", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "var(--pg-ink)", fontSize: "0.78rem", cursor: "pointer", fontWeight: 600 }}
                          >
                            📄 {t("exportCsv")}
                          </button>
                          <button
                            onClick={handleExportJson}
                            style={{ padding: "0.35rem 0.65rem", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "var(--pg-ink)", fontSize: "0.78rem", cursor: "pointer", fontWeight: 600 }}
                          >
                            📥 {t("exportJson")}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Multi-Day Comparison Matrix Table */}
                <div style={{ background: "var(--pg-surface, #ffffff)", borderRadius: "10px", padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", overflowX: "auto", maxWidth: "100%", WebkitOverflowScrolling: "touch" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem" }}>
                    <thead>
                      <tr style={{ background: "var(--pg-bg-subtle, #f8fafc)", borderBottom: "2px solid #e2e8f0" }}>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>Date</th>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>{t("limb")}</th>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>🌐 {t("scrapedValue")}</th>
                        <th style={{ textAlign: "left", padding: "0.75rem 1rem" }}>⚙️ {t("calculatedValue")}</th>
                        <th style={{ textAlign: "center", padding: "0.75rem 1rem" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rangeComparisonData?.days && rangeComparisonData.days.length > 0 ? (
                        rangeComparisonData.days
                          .filter((dayItem) => {
                            const discCount = dayItem.comparison.discrepancy_count || 0;
                            if (rangeFilter === "discrepancies") return discCount > 0;
                            if (rangeFilter === "matches") return discCount === 0;
                            return true;
                          })
                          .slice(0, displayLimit)
                          .flatMap((dayItem, dIdx) => {
                            const dateStr = dayItem.comparison.date || `day_${dIdx}`;
                            return (dayItem.comparison.comparisons || []).map((c, idx) => {
                              const isMatch = c.status === "match";
                              const isDiscrepancy = c.status === "discrepancy";
                              return (
                                <tr key={`cmp_${dateStr}_${c.key}_${dIdx}_${idx}`} style={{
                                  borderBottom: idx === (dayItem.comparison.comparisons.length - 1) ? "2px solid #cbd5e1" : "1px solid #f1f5f9",
                                  background: isDiscrepancy ? "#fff1f2" : "transparent"
                                }}>
                                  {idx === 0 ? (
                                    <td rowSpan={dayItem.comparison.comparisons.length} style={{ padding: "0.85rem 1rem", fontWeight: 700, verticalAlign: "top", borderRight: "1px solid #e2e8f0", background: "#f8fafc" }}>
                                      {dateStr}
                                    </td>
                                  ) : null}
                                  <td style={{ padding: "0.85rem 1rem", fontWeight: 600 }}>{c.label}</td>
                                  <td style={{ padding: "0.85rem 1rem", color: c.scraped_value ? "inherit" : "#94a3b8" }}>
                                    {c.scraped_value || "—"}
                                  </td>
                                  <td style={{ padding: "0.85rem 1rem", fontWeight: 500 }}>
                                    {c.calculated_value || "—"}
                                  </td>
                                  <td style={{ padding: "0.85rem 1rem", textAlign: "center" }}>
                                    <span style={{
                                      display: "inline-block",
                                      padding: "0.25rem 0.65rem",
                                      borderRadius: "12px",
                                      fontSize: "0.78rem",
                                      fontWeight: 700,
                                      background: isMatch ? "#dcfce7" : (isDiscrepancy ? "#ffe4e6" : "#f1f5f9"),
                                      color: isMatch ? "#15803d" : (isDiscrepancy ? "#be123c" : "#64748b")
                                    }}>
                                      {isMatch ? `✓ ${t("statusMatch")}` : (isDiscrepancy ? `⚠️ ${t("statusDiscrepancy")}` : t("statusMissing"))}
                                    </span>
                                  </td>
                                </tr>
                              );
                            });
                          })
                      ) : (
                        <tr>
                          <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                            {loading ? t("comparing") : "Click Fetch & Parse to perform range data comparison."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function WebScrapingPage() {
  return (
    <Suspense>
      <WebScrapingContent />
    </Suspense>
  );
}
