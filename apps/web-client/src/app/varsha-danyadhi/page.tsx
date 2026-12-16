"use client";

import { useState, useMemo, useEffect, Suspense } from "react";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { useTranslations } from "@/lib/i18n";
import { exportTable } from "@/lib/table-export";
import {
  generateAllPanchangamTablesTS,
  TABLE_SLOKAS,
  TableRowItem,
  VarshaDanyadhiTables,
} from "@/lib/varsha-danyadhi";

// Formulas metadata for professional UI headers
const TABLE_FORMULAS: Record<string, { formula: string; note: string; color: string; icon: string }> = {
  "వర్షధాన్యాదులు": { formula: "(Base × 3) ÷ 7 | Rem × 2 + 5", note: "12 elements", color: "#a6321c", icon: "🌧️" },
  "వ్యాధ్యాదులు": { formula: "(Base × 8) ÷ 9 | Rem × 2 + 3", note: "50 elements", color: "#c2410c", icon: "🩺" },
  "సస్యవృద్ధ్యాదులు": { formula: "(Base × 2) ÷ 5 | Rem × 1 + 4", note: "8 elements", color: "#15803d", icon: "🌾" },
  "క్షుధాతృష్ణాదులు": { formula: "(Base × 4) ÷ 7 | Rem × 2 + 1", note: "13 elements", color: "#b45309", icon: "🍲" },
  "జ్ఞానాజ్ఞానాదులు": { formula: "(Base × 2) ÷ 9 | Rem × 2 + 1", note: "6 elements", color: "#6b21a8", icon: "🧠" },
  "గోమాయువృద్ధ్యాదులు": { formula: "(Base × 3) ÷ 5 | Rem × 2 + 1", note: "14 elements", color: "#4338ca", icon: "🐾" },
  "పక్షివృద్ధ్యాదులు": { formula: "(Kali × 4) ÷ 5 | Rem × 1 + 1", note: "40 elements", color: "#0369a1", icon: "🦅" },
  "సువర్ణాదులు": { formula: "(Base × 3) ÷ 7 | Rem × 2 + 0", note: "9 elements", color: "#b45309", icon: "🪙" },
  "వ్రీహ్యాదులు": { formula: "(Kali × 5) ÷ 8 | Rem × 2 + 2", note: "17 elements", color: "#047857", icon: "🌱" },
  "పనసాదులు": { formula: "(Base × 4) ÷ 9 | Rem × 3 + 1", note: "10 elements", color: "#a16207", icon: "🌴" },
  "అతివృష్ట్యాదులు": { formula: "(Base × 5) ÷ 8 | Rem × 2 + 3", note: "7 elements", color: "#1d4ed8", icon: "⛈️" },
  "స్వప్నాదులు": { formula: "(Base × 3) ÷ 7 | Rem × 2 + 0", note: "8 elements", color: "#7e22ce", icon: "🌙" },
  "అండజాదులు": { formula: "(Base × 3) ÷ 7 | Rem × 2 + 5", note: "6 elements", color: "#be185d", icon: "🥚" },
  "విద్యుదాదులు": { formula: "(Base × 3) ÷ [8, 7, 6]", note: "3 elements", color: "#0284c7", icon: "⚡" },
};

function VarshaDanyadhiContent() {
  const tNav = useTranslations("Nav");

  // Dynamic Year State (defaults to current present year)
  const currentYear = typeof window !== "undefined" ? new Date().getFullYear() : 2026;
  const initialShakaYear = currentYear - 78;

  const [shakaYear, setShakaYear] = useState<number>(initialShakaYear);
  const [gregorianYearInput, setGregorianYearInput] = useState<string>(`${currentYear}–${currentYear + 1}`);
  const [kaliYearInput, setKaliYearInput] = useState<string>(String(initialShakaYear + 3179));
  const [isEditingGregorian, setIsEditingGregorian] = useState<boolean>(false);

  const [activeTableKey, setActiveTableKey] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [viewMode, setViewMode] = useState<"detailed" | "simple">("simple");

  // State to track expanded śloka dropdowns for each table card (default: all collapsed)
  const [expandedSlokas, setExpandedSlokas] = useState<Record<string, boolean>>({});

  // Synchronize derived inputs when shakaYear changes
  useEffect(() => {
    if (!isEditingGregorian) {
      const startYear = shakaYear + 78;
      setGregorianYearInput(`${startYear}–${startYear + 1}`);
    }
    setKaliYearInput(String(shakaYear + 3179));
  }, [shakaYear, isEditingGregorian]);

  const kaliyugaYear = shakaYear + 3179;
  const gregorianApprox = shakaYear + 78;

  // Real-time recalculated tables
  const allTables: VarshaDanyadhiTables = useMemo(() => {
    return generateAllPanchangamTablesTS(shakaYear);
  }, [shakaYear]);

  const tableKeys = Object.keys(allTables);

  // Handlers for direct inputs
  const handleShakaInput = (val: string) => {
    const num = parseInt(val);
    if (!isNaN(num)) {
      setShakaYear(num);
    }
  };

  const handleGregorianInput = (val: string) => {
    setGregorianYearInput(val);
    // Extracts the starting 3 or 4 digit year from formats like "2026-2027", "2026 - 2027", "2026"
    const match = val.trim().match(/^(\d{3,4})/);
    if (match) {
      const num = parseInt(match[1]);
      if (!isNaN(num) && num > 78) {
        setShakaYear(num - 78);
      }
    }
  };

  const handleKaliInput = (val: string) => {
    setKaliYearInput(val);
    const num = parseInt(val);
    if (!isNaN(num) && num > 3179) {
      setShakaYear(num - 3179);
    }
  };

  const toggleSloka = (key: string) => {
    setExpandedSlokas((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Handle Export CSV
  const handleExportCsv = () => {
    const tableSections: { headers: string[]; rows: string[][] }[] = [];
    const keysToExport = activeTableKey === "ALL" ? tableKeys : [activeTableKey];

    keysToExport.forEach((key) => {
      const rows = allTables[key]?.map((row, idx) => [
        String(idx + 1),
        key,
        row.అంశము,
        String(row.లబ్ధం),
        String(row.శేషం),
        String(row.పాళ్లు),
      ]) || [];

      tableSections.push({
        headers: ["#", "వర్గము (Category)", "అంశము (Item)", "లబ్ధం (Quotient)", "శేషం (Remainder)", "పాళ్లు (Pallu/Shares)"],
        rows,
      });
    });

    exportTable("csv", tableSections, `Varsha_Danyadhi_Shaka_${shakaYear}`, `Varsha Danyadhi Calculations - Shaka ${shakaYear}`);
  };

  // Handle Export JSON
  const handleExportJson = () => {
    const data = {
      shaka_year: shakaYear,
      kaliyuga_year: kaliyugaYear,
      gregorian_approx_year: gregorianApprox,
      tables: allTables,
      slokas: TABLE_SLOKAS,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Varsha_Danyadhi_Shaka_${shakaYear}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "5rem" }}>
      <TopNav />

      <PageHeader
        category="panchang"
        activeKey="varshaDanyadhi"
        titleTe="వర్షధాన్యాదులు"
        titleEn="Annual Forecast (Varsha Phalam)"
        subtitleTe="సాంప్రదాయ నవనాయకులు, మేఘాధిపతి, జగల్లగ్నం మరియు పంచాంగ 14 వర్గాల ఫలాల గణనలు"
        subtitleEn="Traditional Navanayakas, Monsoon Lords & 14-Table Mathematical Forecast"
        badge={`శక ${shakaYear} • కలి ${kaliyugaYear}`}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="pg-btn pg-btn-secondary"
            >
              <span>📥</span> Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="pg-btn pg-btn-primary"
            >
              <span>📦</span> Export JSON
            </button>
          </>
        }
      />

      <main className="pg-page-shell">

        {/* CONCISE 3-ERA YEAR CONTROLLER WITH STEPPERS & FORMULA LABELS */}
        <div style={{
          background: "var(--pg-surface)",
          padding: "1rem 1.25rem",
          borderRadius: "var(--pg-radius, 8px)",
          boxShadow: "var(--pg-elev, 0 2px 8px rgba(0,0,0,0.04))",
          border: "1px solid var(--pg-border)",
          marginBottom: "1.25rem",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1.25rem",
        }}>
          {/* 1. SHAKA YEAR CONTROLLER */}
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--pg-accent)", display: "flex", alignItems: "center", gap: "4px" }}>
              <span>🗓️</span> శాలివాహన శకము (Shaka):
            </span>
            <div style={{ display: "flex", alignItems: "center", border: "1.5px solid var(--pg-border)", borderRadius: "var(--pg-radius-sm, 6px)", overflow: "hidden", background: "var(--pg-surface-2)" }}>
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear - 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderRight: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Previous Shaka Year"
              >
                −
              </button>
              <input
                type="number"
                value={shakaYear}
                onChange={(e) => handleShakaInput(e.target.value)}
                style={{ width: "75px", padding: "0.3rem 0.4rem", border: "none", textAlign: "center", fontSize: "1.05rem", fontWeight: 800, color: "var(--pg-ink)", background: "transparent", outline: "none" }}
              />
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear + 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderLeft: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Next Shaka Year"
              >
                +
              </button>
            </div>
            <span style={{ fontSize: "0.72rem", color: "var(--pg-muted)", fontWeight: 600, textAlign: "center" }}>
              Base Year
            </span>
          </div>

          {/* 2. KALIYUGA YEAR CONTROLLER */}
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--pg-accent)", display: "flex", alignItems: "center", gap: "4px" }}>
              <span>🏛️</span> కల్యాబ్దములు (Kaliyuga):
            </span>
            <div style={{ display: "flex", alignItems: "center", border: "1.5px solid var(--pg-border)", borderRadius: "var(--pg-radius-sm, 6px)", overflow: "hidden", background: "var(--pg-surface-2)" }}>
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear - 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderRight: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Previous Kaliyuga Year"
              >
                −
              </button>
              <input
                type="number"
                value={kaliYearInput}
                onChange={(e) => handleKaliInput(e.target.value)}
                style={{ width: "75px", padding: "0.3rem 0.4rem", border: "none", textAlign: "center", fontSize: "1.05rem", fontWeight: 800, color: "var(--pg-ink)", background: "transparent", outline: "none" }}
              />
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear + 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderLeft: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Next Kaliyuga Year"
              >
                +
              </button>
            </div>
            <span style={{ fontSize: "0.72rem", color: "var(--pg-muted)", fontWeight: 600, textAlign: "center" }}>
              శకము + 3179
            </span>
          </div>

          {/* 3. GREGORIAN AD / ALMANAC YEAR CONTROLLER */}
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--pg-accent)", display: "flex", alignItems: "center", gap: "4px" }}>
              <span>🌐</span> ఆంగ్ల సంవత్సరం (Gregorian):
            </span>
            <div style={{ display: "flex", alignItems: "center", border: "1.5px solid var(--pg-border)", borderRadius: "var(--pg-radius-sm, 6px)", overflow: "hidden", background: "var(--pg-surface-2)" }}>
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear - 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderRight: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Previous Almanac Year"
              >
                −
              </button>
              <input
                type="text"
                value={gregorianYearInput}
                onChange={(e) => handleGregorianInput(e.target.value)}
                onFocus={() => setIsEditingGregorian(true)}
                onBlur={() => {
                  setIsEditingGregorian(false);
                  const startYear = shakaYear + 78;
                  setGregorianYearInput(`${startYear}–${startYear + 1}`);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="2026-2027"
                style={{ width: "115px", padding: "0.3rem 0.4rem", border: "none", textAlign: "center", fontSize: "1.02rem", fontWeight: 800, color: "var(--pg-ink)", background: "transparent", outline: "none" }}
              />
              <button
                type="button"
                onClick={() => setShakaYear(shakaYear + 1)}
                style={{ padding: "0.3rem 0.6rem", background: "var(--pg-surface-3)", border: "none", borderLeft: "1px solid var(--pg-border-soft)", color: "var(--pg-ink)", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer" }}
                title="Next Almanac Year"
              >
                +
              </button>
            </div>
            <span style={{ fontSize: "0.72rem", color: "var(--pg-muted)", fontWeight: 600, textAlign: "center" }}>
              శకము + 78 ({gregorianApprox}–{gregorianApprox + 1})
            </span>
          </div>
        </div>

        {/* DASHBOARD CONTROLS BAR: SEARCH, FILTER & LAYOUT SWITCHER */}
        <div style={{
          background: "var(--pg-surface)",
          padding: "1rem 1.25rem",
          borderRadius: "var(--pg-radius, 8px)",
          boxShadow: "var(--pg-elev, 0 2px 8px rgba(0,0,0,0.04))",
          border: "1px solid var(--pg-border)",
          marginBottom: "1.25rem",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1rem",
        }}>
          {/* CATEGORY TABS */}
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              onClick={() => setActiveTableKey("ALL")}
              style={{
                padding: "0.45rem 0.95rem",
                borderRadius: "var(--pg-radius-sm, 6px)",
                border: "1px solid",
                borderColor: activeTableKey === "ALL" ? "var(--pg-accent)" : "var(--pg-border)",
                fontWeight: activeTableKey === "ALL" ? 700 : 600,
                fontSize: "0.85rem",
                cursor: "pointer",
                background: activeTableKey === "ALL" ? "var(--pg-accent)" : "var(--pg-surface-2)",
                color: activeTableKey === "ALL" ? "var(--pg-on-accent)" : "var(--pg-ink)",
              }}
            >
              All Series ({tableKeys.length})
            </button>
            {tableKeys.map((key) => {
              const meta = TABLE_FORMULAS[key];
              const isSelected = activeTableKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTableKey(key)}
                  style={{
                    padding: "0.45rem 0.85rem",
                    borderRadius: "var(--pg-radius-sm, 6px)",
                    border: "1px solid",
                    borderColor: isSelected ? "var(--pg-accent)" : "var(--pg-border)",
                    fontWeight: isSelected ? 700 : 500,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    background: isSelected ? "var(--pg-accent)" : "var(--pg-surface-2)",
                    color: isSelected ? "var(--pg-on-accent)" : "var(--pg-ink)",
                    display: "flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  <span>{meta?.icon || "📋"}</span> {key}
                </button>
              );
            })}
          </div>

          {/* SEARCH & VIEW MODE CONTROLS */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            {/* Search Input */}
            <div style={{ position: "relative" }}>
              <input
                type="text"
                placeholder="🔍 Search element (e.g. వర్షం, సువర్ణం)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  padding: "0.5rem 0.9rem",
                  paddingRight: searchTerm ? "2rem" : "0.9rem",
                  borderRadius: "var(--pg-radius-sm, 6px)",
                  border: "1px solid var(--pg-border)",
                  background: "var(--pg-surface-2)",
                  color: "var(--pg-ink)",
                  fontSize: "0.88rem",
                  width: "240px",
                  boxSizing: "border-box",
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  style={{
                    position: "absolute",
                    right: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "var(--pg-muted)",
                    cursor: "pointer",
                    fontSize: "0.9rem",
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* View Mode Toggle (Detailed vs Simple) */}
            <div style={{ display: "flex", background: "var(--pg-surface-3)", padding: "3px", borderRadius: "var(--pg-radius-sm, 6px)", border: "1px solid var(--pg-border)" }}>
              <button
                type="button"
                onClick={() => setViewMode("detailed")}
                title="Detailed View (Item, Quotient, Remainder, Shares)"
                style={{
                  padding: "0.45rem 0.8rem",
                  borderRadius: "4px",
                  border: "none",
                  background: viewMode === "detailed" ? "var(--pg-accent)" : "transparent",
                  color: viewMode === "detailed" ? "var(--pg-on-accent)" : "var(--pg-ink)",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <span>📊</span> Detailed View
              </button>
              <button
                type="button"
                onClick={() => setViewMode("simple")}
                title="Simple View (Item, Shares)"
                style={{
                  padding: "0.45rem 0.8rem",
                  borderRadius: "4px",
                  border: "none",
                  background: viewMode === "simple" ? "var(--pg-accent)" : "transparent",
                  color: viewMode === "simple" ? "var(--pg-on-accent)" : "var(--pg-ink)",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <span>📋</span> Simple View
              </button>
            </div>
          </div>
        </div>

        {/* VERTICAL SINGLE-COLUMN TABLES DISPLAY (ONE BY ONE) */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: "1.25rem",
          alignItems: "start",
        }}>
          {tableKeys
            .filter((key) => activeTableKey === "ALL" || activeTableKey === key)
            .map((tableKey) => {
              const rows = allTables[tableKey] || [];
              const filteredRows = rows.filter((r) =>
                r.అంశము.toLowerCase().includes(searchTerm.toLowerCase().trim())
              );

              if (filteredRows.length === 0 && searchTerm) return null;

              const meta = TABLE_FORMULAS[tableKey];
              const slokaText = TABLE_SLOKAS[tableKey];
              const isSlokaExpanded = !!expandedSlokas[tableKey];

              return (
                <div
                  key={tableKey}
                  style={{
                    background: "var(--pg-surface)",
                    borderRadius: "var(--pg-radius, 8px)",
                    border: "1px solid var(--pg-border)",
                    boxShadow: "var(--pg-elev, 0 2px 8px rgba(0, 0, 0, 0.04))",
                    overflow: "hidden",
                    transition: "transform 0.15s ease, box-shadow 0.15s ease",
                  }}
                >
                  {/* CARD HEADER */}
                  <div style={{
                    padding: "1rem 1.25rem",
                    background: "var(--pg-surface-2)",
                    borderBottom: "1px solid var(--pg-border-soft)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span style={{ fontSize: "1.3rem" }}>{meta?.icon || "📜"}</span>
                      <div>
                        <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800, color: "var(--pg-ink)" }}>
                          {tableKey}
                        </h3>
                        <span style={{ fontSize: "0.75rem", color: "var(--pg-muted)", fontWeight: 500 }}>
                          {meta?.note}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* COLLAPSIBLE ŚLOKAM DROPDOWN (DEFAULT: COLLAPSED) */}
                  {slokaText && (
                    <div style={{ borderBottom: "1px solid var(--pg-border-soft)" }}>
                      <button
                        type="button"
                        onClick={() => toggleSloka(tableKey)}
                        style={{
                          width: "100%",
                          padding: "0.5rem 1.25rem",
                          border: "none",
                          background: isSlokaExpanded ? "var(--pg-method-bg)" : "var(--pg-surface-3)",
                          color: "var(--pg-ink)",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          textAlign: "left",
                          transition: "background 0.15s ease",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span>📜</span> శ్లోకం (Sanskrit Reference Śloka)
                        </span>
                        <span style={{ fontSize: "0.75rem", transform: isSlokaExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                          ▼
                        </span>
                      </button>

                      {/* EXPANDABLE ŚLOKA CONTENT */}
                      {isSlokaExpanded && (
                        <div style={{
                          padding: "0.85rem 1.25rem",
                          background: "var(--pg-surface-3)",
                          borderTop: "1px solid var(--pg-border-soft)",
                          borderLeft: `4px solid var(--pg-accent)`,
                        }}>
                          {meta?.formula && (
                            <div style={{ marginBottom: "0.6rem" }}>
                              <span style={{
                                fontSize: "0.76rem",
                                fontWeight: 700,
                                padding: "3px 10px",
                                borderRadius: "4px",
                                background: "var(--pg-surface-2)",
                                color: "var(--pg-accent)",
                                border: "1px solid var(--pg-border)",
                                display: "inline-block",
                                fontFamily: "monospace",
                              }}>
                                📐 గణన సూత్రము (Formula): {meta.formula}
                              </span>
                            </div>
                          )}
                          <pre style={{
                            margin: 0,
                            whiteSpace: "pre-wrap",
                            fontFamily: "var(--pg-font)",
                            fontSize: "0.92rem",
                            lineHeight: 1.6,
                            color: "var(--pg-ink)",
                            fontWeight: 500,
                          }}>
                            {slokaText}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* RESPONSIVE COLUMN-WISE ITEMS (ITEMS FILL VERTICALLY DOWN COLUMN 1, THEN COLUMN 2...) */}
                  <div style={{
                    padding: "1rem",
                    columnWidth: viewMode === "detailed" ? "310px" : "210px",
                    columnGap: "0.75rem",
                    background: "var(--pg-surface)",
                  }}>
                    {filteredRows.map((row, idx) => (
                      <div
                        key={idx}
                        style={{
                          breakInside: "avoid",
                          marginBottom: "0.65rem",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "0.65rem 0.85rem",
                          borderRadius: "var(--pg-radius-sm, 6px)",
                          background: idx % 2 === 0 ? "var(--pg-surface-2)" : "var(--pg-surface)",
                          border: "1px solid var(--pg-border-soft)",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
                          fontSize: "0.88rem",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                          <span style={{ fontSize: "0.75rem", color: "var(--pg-muted)", fontWeight: 600, minWidth: "22px" }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontWeight: 700, color: "var(--pg-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {row.అంశము}
                          </span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                          {viewMode === "detailed" && (
                            <div style={{ display: "flex", gap: "5px", fontSize: "0.78rem" }}>
                              <span title="లబ్ధం (Quotient)" style={{ background: "var(--pg-surface-3)", color: "var(--pg-ink)", padding: "2px 6px", borderRadius: "4px", fontFamily: "monospace", border: "1px solid var(--pg-border-soft)" }}>
                                ల: <strong>{row.లబ్ధం.toLocaleString()}</strong>
                              </span>
                              <span title="శేషం (Remainder)" style={{ background: "var(--pg-method-bg)", color: "var(--pg-accent)", padding: "2px 6px", borderRadius: "4px", fontFamily: "monospace", border: "1px solid var(--pg-border-soft)" }}>
                                శే: <strong>{row.శేషం}</strong>
                              </span>
                            </div>
                          )}
                          <span style={{
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: meta?.color ? `${meta.color}15` : "#fef2f2",
                            color: meta?.color || "#a6321c",
                            fontFamily: "monospace",
                            fontWeight: 800,
                            fontSize: "0.92rem",
                            border: `1px solid ${meta?.color ? `${meta.color}30` : "#fecaca"}`,
                          }}>
                            {row.పాళ్లు}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>

      </main>
    </div>
  );
}

export default function VarshaDanyadhiPage() {
  return (
    <Suspense fallback={<div style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>Loading Varsha Danyadhi...</div>}>
      <VarshaDanyadhiContent />
    </Suspense>
  );
}
