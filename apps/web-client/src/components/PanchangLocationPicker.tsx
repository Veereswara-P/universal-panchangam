"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "@/lib/i18n";
import {
  COUNTRY_FLAGS,
  CUSTOM_LOCATION_ID,
  PANCHANG_LOCATION_PRESETS,
  PanchangLocationPreset,
  formatLatLonLabel,
  getPresetsGroupedByCountry,
  getSortedCountryNames,
} from "@/lib/location-presets";
import { useDataName } from "@/lib/useDataName";

export type PanchangLocationPickerProps = {
  presetId: string;
  onPresetIdChange: (id: string) => void;
  customLat: string;
  customLon: string;
  customLatDirection?: "N" | "S";
  customLonDirection?: "E" | "W";
  onCustomLatChange: (v: string) => void;
  onCustomLonChange: (v: string) => void;
  onCustomLatDirectionChange?: (v: "N" | "S") => void;
  onCustomLonDirectionChange?: (v: "E" | "W") => void;
  onCustomContinue?: () => void;
  customName?: string;
  onCustomNameChange?: (v: string) => void;
  disabled?: boolean;
  idPrefix?: string;
  hideLabel?: boolean;
  compact?: boolean;
};

const FEATURED_QUICK_LOCATIONS = [
  { id: "rajahmundry", flag: "🇮🇳" },
  { id: "hyderabad", flag: "🇮🇳" },
  { id: "newyork", flag: "🇺🇸" },
  { id: "washingtondc", flag: "🇺🇸" },
  { id: "losangeles", flag: "🇺🇸" },
  { id: "kualalumpur", flag: "🇲🇾" },
];

export function PanchangLocationPicker({
  presetId,
  onPresetIdChange,
  customLat,
  customLon,
  customLatDirection = "N",
  customLonDirection = "E",
  onCustomLatChange,
  onCustomLonChange,
  onCustomLatDirectionChange,
  onCustomLonDirectionChange,
  onCustomContinue,
  customName,
  onCustomNameChange,
  disabled = false,
  idPrefix = "loc",
  hideLabel = false,
  compact = false,
}: PanchangLocationPickerProps) {
  const t = useTranslations("Location");
  const dn = useDataName();
  const localizeCountry = (country: string) => dn("country", country);

  const [isOpen, setIsOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState("");
  const [customFormOpen, setCustomFormOpen] = useState(presetId === CUSTOM_LOCATION_ID);

  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const customFormRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectedCityRef = useRef<HTMLButtonElement>(null);
  const locationListRef = useRef<HTMLDivElement>(null);
  const previousPresetRef = useRef(presetId);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selId = `${idPrefix}-preset`;
  const latId = `${idPrefix}-lat`;
  const lonId = `${idPrefix}-lon`;
  const nameId = `${idPrefix}-name`;

  // Sorted list of country names
  const countries = useMemo(() => getSortedCountryNames(), []);
  const groupedPresets = useMemo(() => getPresetsGroupedByCountry(), []);

  // Currently active preset
  const activePreset = useMemo(
    () => PANCHANG_LOCATION_PRESETS.find((p) => p.id === presetId) || null,
    [presetId]
  );

  const citiesForSelectedCountry = useMemo(() => {
    if (!selectedCountry) return [];
    return groupedPresets[selectedCountry] || [];
  }, [groupedPresets, selectedCountry]);

  useEffect(() => {
    if (activePreset) setSelectedCountry(activePreset.country);
  }, [activePreset]);

  useEffect(() => {
    if (isOpen && selectedCountry && selectedCityRef.current) {
      requestAnimationFrame(() => selectedCityRef.current?.scrollIntoView({ block: "nearest" }));
    }
  }, [isOpen, presetId, selectedCountry]);

  useEffect(() => {
    if (isOpen && !selectedCountry && locationListRef.current) {
      locationListRef.current.scrollTop = 0;
    }
  }, [isOpen, selectedCountry, searchQuery]);

  // Close popover when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target)) &&
        (!customFormRef.current || !customFormRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  // Focus search input when popover opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pg-location-menu", { detail: { open: isOpen } }));
    return () => {
      window.dispatchEvent(new CustomEvent("pg-location-menu", { detail: { open: false } }));
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen]);

  // Filtered search results across all presets and country names
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    return PANCHANG_LOCATION_PRESETS.filter((p) => {
      const localizedPlace = dn("place", p.id) || "";
      return (
        p.name.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        localizeCountry(p.country).toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        localizedPlace.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, dn]);

  const handleSelectPreset = (id: string) => {
    onPresetIdChange(id);
    setCustomFormOpen(id === CUSTOM_LOCATION_ID);
    setIsOpen(false);
    setSearchQuery("");
  };

  const togglePicker = () => {
    if (!isOpen && containerRef.current) {
      previousPresetRef.current = presetId;
      setCustomFormOpen(false);
      const rect = containerRef.current.getBoundingClientRect();
      setOpenAbove(rect.bottom + 430 > window.innerHeight - 16);
      setSelectedCountry(activePreset?.country || null);
    }
    setIsOpen((open) => !open);
  };

  const cancelPicker = () => {
    onPresetIdChange(previousPresetRef.current);
    setIsOpen(false);
    setSearchQuery("");
    setSelectedCountry(null);
  };

  const continuePicker = () => {
    setIsOpen(false);
    setSearchQuery("");
    setSelectedCountry(null);
  };

  const cancelCustomForm = () => {
    onPresetIdChange(previousPresetRef.current);
    setCustomFormOpen(false);
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setDetectError(t("detectUnsupported"));
      return;
    }
    setDetecting(true);
    setDetectError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nearest = PANCHANG_LOCATION_PRESETS.reduce((best, preset) => {
          const distance = Math.hypot(preset.lat - coords.latitude, preset.lon - coords.longitude);
          return distance < best.distance ? { preset, distance } : best;
        }, { preset: PANCHANG_LOCATION_PRESETS[0], distance: Number.POSITIVE_INFINITY });
        onPresetIdChange(nearest.preset.id);
        setSelectedCountry(nearest.preset.country);
        setDetecting(false);
        setIsOpen(false);
      },
      () => {
        setDetecting(false);
        setDetectError(t("detectDenied"));
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  };

  // Label text for trigger button
  const triggerLabel = useMemo(() => {
    if (presetId === CUSTOM_LOCATION_ID) {
      return customName?.trim()
        ? `⚙ ${customName}`
        : `⚙ ${t("custom")}`;
    }
    if (activePreset) {
      const localizedPlace = dn("place", activePreset.id);
      const flag = COUNTRY_FLAGS[activePreset.country] || "📍";
      const displayName = localizedPlace && localizedPlace !== activePreset.id ? localizedPlace : activePreset.name;
      return `${flag} ${displayName}`;
    }
    return t("label");
  }, [presetId, activePreset, customName, t, dn]);

  return (
    <div className={compact ? "pg-location-picker pg-location-picker-compact" : "pg-location-picker"} style={{ display: "flex", flexDirection: "column", gap: compact ? "0" : "0.65rem", position: "relative" }} ref={containerRef}>
      {!hideLabel && (
        <span className="data-label" style={{ color: "var(--pg-ink, inherit)", fontWeight: 600 }}>
          {t("label")}
        </span>
      )}

      {/* Main Location Picker Row & Quick Picks */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
        {/* Main Trigger Button */}
        <button
          id={selId}
          type="button"
          disabled={disabled}
          onClick={togglePicker}
          className="date-picker"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.4rem",
            padding: compact ? "5px 12px" : "0.55rem 0.85rem",
            maxWidth: compact ? 190 : 420,
            width: "auto",
            minWidth: compact ? 120 : 220,
            cursor: disabled ? "not-allowed" : "pointer",
            textAlign: "left",
            fontSize: compact ? "0.82rem" : "0.9rem",
            fontWeight: 700,
            borderRadius: compact ? "6px" : "8px",
            background: "var(--pg-surface-2, #ffffff)",
            border: "1px solid var(--pg-border, #d8cfbe)",
            color: compact ? "var(--pg-accent, #a6321c)" : "var(--pg-ink, #211b16)",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
            transition: "all 0.15s ease",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {triggerLabel}
          </span>
          <span style={{ fontSize: "0.75rem", color: "var(--pg-muted, #5e5346)" }}>{isOpen ? "▲" : "▼"}</span>
        </button>

        {/* Featured Quick Pick Buttons */}
        {!compact && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", alignItems: "center" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--pg-muted, #5e5346)", whiteSpace: "nowrap" }}>
              {t("quickSelect")}
            </span>
            {FEATURED_QUICK_LOCATIONS.map((loc) => {
              const isSelected = presetId === loc.id;
              const preset = PANCHANG_LOCATION_PRESETS.find((p) => p.id === loc.id);
              const localized = preset ? dn("place", preset.id) : "";
              const label = preset ? (localized && localized !== preset.id ? localized : preset.name) : loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectPreset(loc.id)}
                  style={{
                    padding: compact ? "2px 8px" : "4px 10px",
                    borderRadius: "14px",
                    border: isSelected ? "1.5px solid var(--pg-accent, #a6321c)" : "1px solid var(--pg-border, #d8cfbe)",
                    background: isSelected ? "var(--pg-method-bg, rgba(166,50,28,0.12))" : "var(--pg-surface-2, #ffffff)",
                    color: isSelected ? "var(--pg-accent, #a6321c)" : "var(--pg-ink, #211b16)",
                    fontSize: compact ? "0.74rem" : "0.78rem",
                    fontWeight: isSelected ? 700 : 500,
                    cursor: disabled ? "not-allowed" : "pointer",
                    transition: "all 0.15s ease",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.25rem",
                    boxShadow: isSelected ? "0 1px 2px rgba(166,50,28,0.15)" : "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span>{loc.flag}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Dropdown Popover (portaled to body so sticky/blur ancestors never clip or trap fixed positioning) */}
      {isOpen && mounted && createPortal(
        <>
          <div className="pg-location-backdrop" aria-hidden="true" onMouseDown={() => setIsOpen(false)} />
          <div
            ref={popoverRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("label")}
            className={`pg-location-popover${openAbove ? " pg-location-popover-above" : ""}`}
            style={{
              position: "fixed",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              zIndex: 9999,
              width: "min(720px, calc(100vw - 32px))",
              maxHeight: "calc(100dvh - 32px)",
              background: "var(--pg-surface, #ffffff)",
              border: "1px solid var(--pg-border, #d8cfbe)",
              borderRadius: "10px",
              boxShadow: "0 12px 36px rgba(0,0,0,0.22)",
              color: "var(--pg-ink, #211b16)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              whiteSpace: "nowrap",
            }}
          >
          {/* Search Bar Input */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.6rem 0.75rem", borderBottom: "1px solid var(--pg-border-soft, #efe8d8)", background: "var(--pg-surface-3, #faf6ec)", whiteSpace: "nowrap" }}>
            <div style={{ position: "relative", display: "flex", alignItems: "center", flex: 1, minWidth: 0 }}>
              <span style={{ position: "absolute", left: "0.6rem", color: "var(--pg-muted, #5e5346)", fontSize: "0.85rem" }}>🔍</span>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                style={{
                  width: "100%",
                  padding: "0.45rem 0.65rem 0.45rem 2rem",
                  fontSize: "0.85rem",
                  borderRadius: "6px",
                  border: "1px solid var(--pg-border, #d8cfbe)",
                  background: "var(--pg-surface-2, #ffffff)",
                  color: "var(--pg-ink, #211b16)",
                  outline: "none",
                  whiteSpace: "nowrap",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  style={{
                    position: "absolute",
                    right: "0.5rem",
                    background: "none",
                    border: "none",
                    color: "var(--pg-muted, #5e5346)",
                    cursor: "pointer",
                    padding: "0.2rem",
                  }}
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={t("close")}
              style={{ flex: "0 0 auto", width: "34px", height: "34px", border: "1px solid var(--pg-border)", borderRadius: "6px", background: "var(--pg-surface-2)", color: "var(--pg-ink)", fontSize: "1rem", cursor: "pointer" }}
            >
              ×
            </button>
          </div>

          <div className="pg-location-detect-row">
            <button type="button" onClick={detectLocation} disabled={detecting}>
              {detecting ? t("detecting") : `⌖ ${t("detect")}`}
            </button>
            {detectError && <span role="status">{detectError}</span>}
          </div>

          {/* List Content Container (Responsive Vertical Scroller based on screen height) */}
          <div
            className={`pg-location-scroll${selectedCountry ? " pg-location-country-view" : ""}`}
            ref={locationListRef}
            style={{
              padding: "0.35rem 0",
              whiteSpace: "nowrap",
              maxHeight: "min(360px, 55vh)",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {/* SEARCH RESULTS MODE */}
            {searchResults !== null ? (
              searchResults.length > 0 ? (
                searchResults.map((p) => {
                  const localizedPlace = dn("place", p.id);
                  const flag = COUNTRY_FLAGS[p.country] || "📍";
                  const name = localizedPlace && localizedPlace !== p.id ? localizedPlace : p.name;
                  const isSelected = presetId === p.id;
                  const isHovered = hoveredId === `sr-${p.id}`;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onMouseEnter={() => setHoveredId(`sr-${p.id}`)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => handleSelectPreset(p.id)}
                      style={{
                        width: "100%",
                        padding: "0.55rem 0.85rem",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        border: "none",
                        background: isSelected
                          ? "var(--pg-method-bg, rgba(166,50,28,0.12))"
                          : isHovered
                          ? "var(--pg-surface-3, #faf6ec)"
                          : "transparent",
                        color: isSelected ? "var(--pg-accent, #a6321c)" : "var(--pg-ink, #211b16)",
                        cursor: "pointer",
                        fontSize: "0.85rem",
                        textAlign: "left",
                        transition: "background 0.1s ease",
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 600 }}>{flag} {name}</span>
                        <div style={{ fontSize: "0.74rem", color: "var(--pg-muted, #5e5346)" }}>
                          {localizeCountry(p.country)} • {formatLatLonLabel(p.lat, p.lon)}
                        </div>
                      </div>
                      {isSelected && <span style={{ fontWeight: 700 }}>✓</span>}
                    </button>
                  );
                })
              ) : (
                <div style={{ padding: "1rem", textAlign: "center", color: "var(--pg-muted, #5e5346)", fontSize: "0.85rem" }}>
                  {t("noResults")}
                </div>
              )
            ) : selectedCountry ? (
              /* LEVEL 2: CITY LIST INSIDE SELECTED COUNTRY */
              <div style={{ display: "flex", flexDirection: "column" }}>
                {/* Sticky Header for Back Button & Country Name */}
                <div style={{ position: "sticky", top: 0, zIndex: 10, background: "var(--pg-surface, #ffffff)", borderBottom: "1px solid var(--pg-border-soft, #efe8d8)" }}>
                  <button
                    type="button"
                    onClick={() => setSelectedCountry(null)}
                    onMouseEnter={() => setHoveredId("back-btn")}
                    onMouseLeave={() => setHoveredId(null)}
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.85rem",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      border: "none",
                      borderBottom: "1px solid var(--pg-border-soft, #efe8d8)",
                      background: hoveredId === "back-btn" ? "var(--pg-surface-3, #faf6ec)" : "var(--pg-method-bg, #f0e9da)",
                      color: "var(--pg-accent, #a6321c)",
                      cursor: "pointer",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                    }}
                  >
                    <span>⬅ {t("backCountries")}</span>
                  </button>

                  <div
                    style={{
                      padding: "0.45rem 0.85rem 0.3rem",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "var(--pg-muted, #5e5346)",
                      textTransform: "uppercase",
                      letterSpacing: "0.03em",
                    }}
                  >
                    {COUNTRY_FLAGS[selectedCountry]} {localizeCountry(selectedCountry)} ({groupedPresets[selectedCountry]?.length || 0} {t("cities")})
                  </div>
                </div>

                {/* Cities List Container with Vertical Scroller */}
                <div
                  className="pg-location-scroll"
                  style={{
                    maxHeight: "min(300px, 45vh)",
                    overflowY: "auto",
                    WebkitOverflowScrolling: "touch",
                  }}
                >
                  {citiesForSelectedCountry.map((p) => {
                    const localizedPlace = dn("place", p.id);
                    const name = localizedPlace && localizedPlace !== p.id ? localizedPlace : p.name;
                    const isSelected = presetId === p.id;
                    const isHovered = hoveredId === `ct-${p.id}`;

                    return (
                      <button
                        key={p.id}
                        ref={p.id === presetId ? selectedCityRef : undefined}
                        type="button"
                        onMouseEnter={() => setHoveredId(`ct-${p.id}`)}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={() => handleSelectPreset(p.id)}
                        style={{
                          width: "100%",
                          padding: "0.55rem 0.85rem",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          border: "none",
                          background: isSelected
                            ? "var(--pg-method-bg, rgba(166,50,28,0.12))"
                            : isHovered
                            ? "var(--pg-surface-3, #faf6ec)"
                            : "transparent",
                          color: isSelected ? "var(--pg-accent, #a6321c)" : "var(--pg-ink, #211b16)",
                          cursor: "pointer",
                          fontSize: "0.85rem",
                          textAlign: "left",
                          transition: "background 0.1s ease",
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 500 }}>{name}</span>
                          <div style={{ fontSize: "0.73rem", color: "var(--pg-muted, #5e5346)" }}>
                            {formatLatLonLabel(p.lat, p.lon)}
                          </div>
                        </div>
                        {isSelected && <span style={{ fontWeight: 700 }}>✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* LEVEL 1: ALPHABETICAL COUNTRY LIST */
              <div>
                {countries.map((country) => {
                  const count = groupedPresets[country]?.length || 0;
                  const flag = COUNTRY_FLAGS[country] || "🌐";
                  const isCurrentCountry = activePreset?.country === country;
                  const isHovered = hoveredId === `cy-${country}`;

                  return (
                    <button
                      key={country}
                      type="button"
                      onMouseEnter={() => setHoveredId(`cy-${country}`)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => setSelectedCountry(country)}
                      style={{
                        width: "100%",
                        padding: "0.55rem 0.85rem",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        border: "none",
                        background: isCurrentCountry
                          ? "var(--pg-method-bg, rgba(166,50,28,0.08))"
                          : isHovered
                          ? "var(--pg-surface-3, #faf6ec)"
                          : "transparent",
                        color: "var(--pg-ink, #211b16)",
                        cursor: "pointer",
                        fontSize: "0.86rem",
                        textAlign: "left",
                        transition: "background 0.1s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
                        <span style={{ fontSize: "1.05rem" }}>{flag}</span>
                        <span style={{ fontWeight: isCurrentCountry ? 700 : 500 }}>{localizeCountry(country)}</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--pg-muted, #5e5346)", fontSize: "0.78rem" }}>
                        <span>{count} {count === 1 ? t("city") : t("cities")}</span>
                        <span>›</span>
                      </div>
                    </button>
                  );
                })}

              </div>
            )}
          </div>
          {!searchResults && !selectedCountry && (
            <div className="pg-location-custom-footer">
              <button
                type="button"
                onClick={() => handleSelectPreset(CUSTOM_LOCATION_ID)}
                className={presetId === CUSTOM_LOCATION_ID ? "pg-location-custom-option pg-location-custom-option-active" : "pg-location-custom-option"}
              >
                <span>⚙ {t("custom")}</span>
                {presetId === CUSTOM_LOCATION_ID && <span aria-hidden="true">✓</span>}
              </button>
            </div>
          )}
          </div>
        </>,
        document.body
      )}

      {/* Compact Manual Input Fields when CUSTOM_LOCATION_ID selected */}
      {presetId === CUSTOM_LOCATION_ID && customFormOpen && mounted ? createPortal(
        <>
        <div className="pg-custom-location-backdrop" aria-hidden="true" onMouseDown={cancelCustomForm} />
        <div
          ref={customFormRef}
          className="pg-custom-location-form"
          role="dialog"
          aria-modal="true"
          aria-label={t("customLocation")}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "0.5rem",
            alignItems: "center",
            background: "var(--pg-surface-3, #faf6ec)",
            padding: "0.45rem 0.65rem",
            borderRadius: "6px",
            border: "1px solid var(--pg-border-soft, #efe8d8)",
            marginTop: "0.15rem",
          }}
        >
          {onCustomNameChange && (
            <label className="pg-custom-location-field pg-custom-location-name" htmlFor={nameId} style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.78rem", fontWeight: 600 }}>
              <span>{t("areaLocation")}</span>
              <input
                id={nameId}
                type="text"
                value={customName || ""}
                disabled={disabled}
                onChange={(e) => onCustomNameChange(e.target.value)}
                placeholder={t("placeNamePlaceholder")}
                style={{
                  width: "11rem",
                  padding: "0.25rem 0.45rem",
                  fontSize: "0.8rem",
                  borderRadius: "4px",
                  background: "var(--pg-surface-2, #ffffff)",
                  color: "var(--pg-ink, #211b16)",
                  border: "1px solid var(--pg-border, #d8cfbe)",
                }}
              />
            </label>
          )}
          <label className="pg-custom-location-field" htmlFor={latId} style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.78rem", fontWeight: 600 }}>
              <span>{t("latitude")}</span>
            <input
              id={latId}
              type="text"
              inputMode="decimal"
              value={customLat}
              disabled={disabled}
              onChange={(e) => {
                const val = e.target.value;
                if (/^-?\d*\.?\d*$/.test(val)) {
                  onCustomLatChange(val);
                }
              }}
              placeholder="17.0005"
              style={{
                width: "5.5rem",
                padding: "0.25rem 0.45rem",
                fontSize: "0.8rem",
                borderRadius: "4px",
                background: "var(--pg-surface-2, #ffffff)",
                color: "var(--pg-ink, #211b16)",
                border: "1px solid var(--pg-border, #d8cfbe)",
              }}
              />
            <select className="pg-coordinate-direction" value={customLatDirection} onChange={(e) => onCustomLatDirectionChange?.(e.target.value as "N" | "S")} aria-label={t("latitudeDirection")}>
              <option value="N">N</option><option value="S">S</option>
            </select>
          </label>
          <label className="pg-custom-location-field" htmlFor={lonId} style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.78rem", fontWeight: 600 }}>
            <span>{t("longitude")}</span>
            <input
              id={lonId}
              type="text"
              inputMode="decimal"
              value={customLon}
              disabled={disabled}
              onChange={(e) => {
                const val = e.target.value;
                if (/^-?\d*\.?\d*$/.test(val)) {
                  onCustomLonChange(val);
                }
              }}
              placeholder={t("longitudePlaceholder")}
              style={{
                width: "5.5rem",
                padding: "0.25rem 0.45rem",
                fontSize: "0.8rem",
                borderRadius: "4px",
                background: "var(--pg-surface-2, #ffffff)",
                color: "var(--pg-ink, #211b16)",
                border: "1px solid var(--pg-border, #d8cfbe)",
              }}
              />
            <select className="pg-coordinate-direction" value={customLonDirection} onChange={(e) => onCustomLonDirectionChange?.(e.target.value as "E" | "W")} aria-label={t("longitudeDirection")}>
              <option value="E">E</option><option value="W">W</option>
            </select>
          </label>
          <div className="pg-custom-location-actions">
            <button type="button" className="pg-custom-location-cancel" onClick={cancelCustomForm}>{t("cancel")}</button>
            <button type="button" className="pg-custom-location-continue" onClick={() => { onCustomContinue?.(); setCustomFormOpen(false); setIsOpen(false); }}>{t("continue")}</button>
          </div>
        </div>
        </>,
        document.body
      ) : null}
    </div>
  );
}
