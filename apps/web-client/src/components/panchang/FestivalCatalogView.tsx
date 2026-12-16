"use client";

import { PageHeader } from "./PageHeader";

import React, { useState, useMemo, useEffect } from "react";
import { useLocale, useTranslations } from "@/lib/i18n";
import {
  FESTIVAL_CATALOG,
  PANCHANGA_EVENT_CLASSIFICATION,
  type FestivalDefinition,
  type FestivalCategory,
} from "@/lib/festival-catalog";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { dailyPanchangSearchParams, PANCHANG_LOCATION_PRESETS } from "@/lib/location-presets";
import { resolveFestivalsForDay } from "@/lib/resolve-festivals";

export function FestivalCatalogView() {
  const lang = useLocale();
  const isTe = lang === "te" || lang === "te-en";
  const tFest = useTranslations("Festivals");
  const tCat = useTranslations("FestivalCategories");

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [infoFestival, setInfoFestival] = useState<FestivalDefinition | null>(null);
  const [nextDates, setNextDates] = useState<Record<string, string>>({});
  const [dateStatus, setDateStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    const loc = PANCHANG_LOCATION_PRESETS.find((p) => p.id === "rajahmundry") || PANCHANG_LOCATION_PRESETS[0];
    const location = { lat: loc.lat, lon: loc.lon, location_name: loc.name };
    const start = new Date("2027-03-22T00:00:00");
    const end = new Date("2028-04-14T00:00:00");
    const dates: string[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) dates.push(d.toISOString().slice(0, 10));

    (async () => {
      try {
        const found: Record<string, string> = {};
        for (let i = 0; i < dates.length && Object.keys(found).length < FESTIVAL_CATALOG.length; i += 8) {
          const batch = await Promise.all(dates.slice(i, i + 8).map(async (date) => {
            const response = await fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${date}?${dailyPanchangSearchParams(location)}`, { signal: controller.signal });
            if (!response.ok) return [];
            return resolveFestivalsForDay(date, await response.json(), lang);
          }));
          for (const day of batch.flat()) if (!found[day.id]) found[day.id] = day.dateIso;
          setNextDates({ ...found });
        }
        setDateStatus("ready");
      } catch (error) {
        if (!controller.signal.aborted) setDateStatus("error");
      }
    })();
    return () => controller.abort();
  }, [lang]);

  const formatEventDate = (iso?: string) => iso ? iso.split("-").reverse().join("-") : "";

  // Helper for localized festival name
  const getFestName = (fest: FestivalDefinition) => {
    const translated = tFest(fest.id);
    return translated !== fest.id ? translated : fest.nameTe;
  };

  // Helper for localized category name
  const getCatName = (catId: string, fallbackTe: string) => {
    const translated = tCat(catId);
    return translated !== catId ? translated : fallbackTe;
  };

  // Category statistics
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: FESTIVAL_CATALOG.length };
    FESTIVAL_CATALOG.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });
    return counts;
  }, []);

  // Filtered festivals
  const filteredFestivals = useMemo(() => {
    return FESTIVAL_CATALOG.filter((item) => {
      // Category filter
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      // Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const teName = (item.nameTe || "").toLowerCase();
        const locName = getFestName(item).toLowerCase();
        const idStr = item.id.toLowerCase();
        const monthStr = (item.lunarMonth || "").toLowerCase();

        return (
          teName.includes(q) ||
          locName.includes(q) ||
          idStr.includes(q) ||
          monthStr.includes(q)
        );
      }
      return true;
    });
  }, [selectedCategory, searchQuery, tFest]);

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <PageHeader
        category="panchang"
        activeKey="festivals"
        titleTe="పండుగల కేటలాగ్ & విశేష దినాలు"
        titleEn="Festival & Vratam Catalog"
        subtitleTe="శ్రీ ప్లవంగ నామ సంవత్సర పండుగలు, ఏకాదశులు, వ్రతాలు మరియు జయంతి విశేషాలు"
        subtitleEn="Annual directory of major festivals, Ekadashis, Vratams and observances"
      />

      <div className="pg-page-shell">
        {/* Header Search Box Card */}
        <div className="pg-main-card" style={{ marginBottom: "1rem" }}>
          <div className="festival-catalog-header-content" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(280px, 0.55fr)", alignItems: "center", gap: "1rem" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--pg-ink)" }}>
                {tFest("catalogTitle")}
              </h2>
            </div>
            <input
            type="text"
            placeholder={
              isTe
                ? tFest("searchPlaceholder")
                : tFest("searchPlaceholder")
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "0.6rem 0.85rem",
              fontSize: "0.9rem",
              borderRadius: "var(--pg-radius-sm, 6px)",
              border: "1px solid var(--pg-border)",
              background: "var(--pg-surface-2)",
              color: "var(--pg-ink)",
              outline: "none",
            }}
          />
        </div>
      </div>

      {/* Category Pills */}
      <div style={{ display: "flex", gap: "0.5rem", overflowX: "auto", paddingBottom: "0.75rem", marginBottom: "1.25rem" }}>
        <button
          onClick={() => setSelectedCategory("all")}
          style={{
            padding: "0.45rem 0.95rem",
            borderRadius: "9999px",
            fontSize: "0.85rem",
            fontWeight: 600,
            whiteSpace: "nowrap",
            cursor: "pointer",
            border: "1px solid",
            borderColor: selectedCategory === "all" ? "var(--pg-accent)" : "var(--pg-border)",
            background: selectedCategory === "all" ? "var(--pg-accent)" : "var(--pg-surface-2)",
            color: selectedCategory === "all" ? "var(--pg-on-accent)" : "var(--pg-ink)",
            transition: "all 0.15s ease",
          }}
        >
          {tFest("allFestivals")} ({categoryCounts.all || 0})
        </button>

        {PANCHANGA_EVENT_CLASSIFICATION.map((cat) => {
          const count = categoryCounts[cat.id] || 0;
          const label = getCatName(cat.id, cat.nameTe);
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              style={{
                padding: "0.45rem 0.95rem",
                borderRadius: "9999px",
                fontSize: "0.85rem",
                fontWeight: 600,
                whiteSpace: "nowrap",
                cursor: "pointer",
                border: "1px solid",
                borderColor: isSelected ? "var(--pg-accent)" : "var(--pg-border)",
                background: isSelected ? "var(--pg-accent)" : "var(--pg-surface-2)",
                color: isSelected ? "var(--pg-on-accent)" : "var(--pg-ink)",
                transition: "all 0.15s ease",
              }}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {/* Results Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <span style={{ fontSize: "0.88rem", color: "var(--pg-muted)", fontWeight: 600 }}>
          {tFest("resultsCount", { count: filteredFestivals.length })}
        </span>
      </div>

      {/* Festival Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: "1rem",
        }}
      >
        {filteredFestivals.map((fest) => {
          const name = getFestName(fest);
          const catDef = PANCHANGA_EVENT_CLASSIFICATION.find((c) => c.id === fest.category);
          const catLabel = getCatName(fest.category, catDef?.nameTe || fest.category);

          return (
            <div
              key={fest.id}
              style={{
                background: "var(--pg-surface)",
                borderRadius: "var(--pg-radius, 8px)",
                padding: "1.15rem",
                border: "1px solid var(--pg-border)",
                boxShadow: "var(--pg-elev, 0 2px 8px rgba(0, 0, 0, 0.04))",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                position: "relative",
                transition: "transform 0.15s ease, box-shadow 0.15s ease",
              }}
            >
              <button
                type="button"
                onClick={() => setInfoFestival(fest)}
                aria-label={tFest("showRules")}
                title={tFest("showRules")}
                style={{ position: "absolute", top: "0.75rem", right: "0.75rem", width: 28, height: 28, borderRadius: "50%", border: "1px solid var(--pg-border)", background: "var(--pg-surface-2)", color: "var(--pg-muted)", fontWeight: 800, cursor: "pointer" }}
              >
                i
              </button>
              <div>
                {/* Badges */}
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginBottom: "0.65rem" }}>
                  <span
                    style={{
                      background: "var(--pg-method-bg)",
                      color: "var(--pg-accent)",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      padding: "0.2rem 0.55rem",
                      borderRadius: "4px",
                      border: "1px solid var(--pg-border-soft)",
                    }}
                  >
                    {catLabel}
                  </span>
                  {fest.lunarMonth && (
                    <span
                      style={{
                        background: "var(--pg-surface-3)",
                        color: "var(--pg-ink)",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        padding: "0.2rem 0.55rem",
                        borderRadius: "4px",
                        border: "1px solid var(--pg-border-soft)",
                      }}
                    >
                      {fest.lunarMonth}
                    </span>
                  )}
                  <span
                    style={{
                      background: "var(--pg-surface-2)",
                      color: "var(--pg-muted)",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      padding: "0.2rem 0.55rem",
                      borderRadius: "4px",
                      border: "1px solid var(--pg-border-soft)",
                    }}
                  >
                    {fest.rule}
                  </span>
                </div>

                {/* Festival Title */}
                <h3 style={{ margin: "0 0 0.4rem 0", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "0.65rem", flexWrap: "wrap", fontSize: "1.05rem", fontWeight: 700, color: "var(--pg-ink)" }}>
                  <span>{name}</span>
                  {nextDates[fest.id] && (
                    <span style={{ color: "var(--pg-accent)", fontWeight: 700, fontSize: "0.85rem", whiteSpace: "nowrap" }}>
                      {formatEventDate(nextDates[fest.id])}
                    </span>
                  )}
                </h3>

                {fest.nameTe !== name && (
                  <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--pg-muted)" }}>{fest.nameTe}</p>
                )}
              </div>

              {/* ID Footer */}
              <div style={{ marginTop: "0.85rem", paddingTop: "0.65rem", borderTop: "1px solid var(--pg-border-soft)", display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--pg-muted)" }}>
                <span>{tFest("idLabel")}: {fest.id}</span>
              </div>
            </div>
          );
        })}
      </div>

      {infoFestival && (
        <div role="dialog" aria-modal="true" aria-label={tFest("rulesTitle")} onClick={() => setInfoFestival(null)} style={{ position: "fixed", inset: 0, zIndex: 10000, display: "grid", placeItems: "center", padding: "1rem", background: "rgba(0, 0, 0, 0.55)" }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(560px, 100%)", maxHeight: "min(680px, 90vh)", overflowY: "auto", borderRadius: "var(--pg-radius, 8px)", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", color: "var(--pg-ink)", padding: "1.25rem", boxShadow: "0 20px 60px rgba(0,0,0,.35)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "start" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--pg-ink)" }}>{getFestName(infoFestival)}</h2>
                <p style={{ margin: "0.35rem 0 0", color: "var(--pg-muted)", fontSize: "0.85rem" }}>{infoFestival.rule}</p>
              </div>
              <button type="button" onClick={() => setInfoFestival(null)} aria-label={tFest("closeInfo")} style={{ border: "1px solid var(--pg-border)", background: "var(--pg-surface)", color: "var(--pg-ink)", borderRadius: 6, width: 32, height: 32, cursor: "pointer", fontSize: "1.1rem" }}>×</button>
            </div>
            <h3 style={{ margin: "1rem 0 0.5rem", color: "var(--pg-ink)" }}>{tFest("rulesTitle")}</h3>
            <ul style={{ margin: 0, paddingInlineStart: "1.25rem", color: "var(--pg-ink)", lineHeight: 1.65 }}>
              <li>{tFest("ruleTithi")}</li>
              <li>{tFest("ruleLocation")}</li>
              <li>{tFest("ruleSunrise")}</li>
              <li>{tFest("ruleNoGuess")}</li>
            </ul>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
