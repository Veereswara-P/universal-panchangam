"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useI18n, useTranslations, type Lang } from "@/lib/i18n";
import { usePanchangCustomLocation, usePanchangLocationId } from "@/lib/usePanchangLocation";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";

export type NavItem = {
  key: string;
  href: string;
  icon: string;
  labelTe: string;
  labelEn: string;
  descTe: string;
  descEn: string;
};

export type NavCategory = {
  key: string;
  icon: string;
  labelTe: string;
  labelEn: string;
  items: NavItem[];
};

export const NAV_CATEGORIES: NavCategory[] = [
  {
    key: "panchang",
    icon: "🪔",
    labelTe: "పంచాంగం",
    labelEn: "Panchangam",
    items: [
      {
        key: "daily",
        href: "/",
        icon: "📅",
        labelTe: "దైనిక పంచాంగం",
        labelEn: "Daily Panchangam",
        descTe: "నేటి తిథి, నక్షత్రం, యోగం, కరణం, ముహూర్తాలు",
        descEn: "Today's Tithi, Nakshatra, Yoga, Muhurthams",
      },
      {
        key: "table",
        href: "/panchang-table",
        icon: "🗓️",
        labelTe: "మాస పంచాంగ పట్టిక",
        labelEn: "Monthly Table",
        descTe: "నెలవారీ సమగ్ర పట్టిక, వడపోత & ఎగుమతులు",
        descEn: "Comprehensive monthly table & exports",
      },
      {
        key: "wallCalendar",
        href: "/printed-layout",
        icon: "🌟",
        labelTe: "సాంప్రదాయ గోడ క్యాలెండర్",
        labelEn: "Wall Calendar Studio",
        descTe: "ముద్రణ స్థాయి వాల్ క్యాలెండర్ & పబ్లిషింగ్ డెస్క్",
        descEn: "Print-ready wall calendar publishing desk",
      },
      {
        key: "festivals",
        href: "/festival-catalog",
        icon: "🪔",
        labelTe: "పండుగల కేటలాగ్",
        labelEn: "Festival Catalog",
        descTe: "సంవత్సర పండుగలు, వ్రతాలు & విశేష దినాలు",
        descEn: "Annual festivals, vratams & observances",
      },
      {
        key: "varshaDanyadhi",
        href: "/varsha-danyadhi",
        icon: "🌾",
        labelTe: "వర్ష ధాన్యాదులు",
        labelEn: "Annual Forecast (Varsha Phalam)",
        descTe: "నవనాయకులు, మేఘాధిపతి, జగల్లగ్నం & ఫలాలు",
        descEn: "Navanayakas, monsoon & annual forecasts",
      },
    ],
  },
  {
    key: "astronomy",
    icon: "🪐",
    labelTe: "గ్రహాలు & ఖగోళం",
    labelEn: "Astronomy & Transits",
    items: [
      {
        key: "transits",
        href: "/planet-transits",
        icon: "🪐",
        labelTe: "గ్రహ గమనం (Transits)",
        labelEn: "Planetary Transits",
        descTe: "రాశి & నక్షత్ర సంచారాలు (గోచారం)",
        descEn: "Zodiac sign & Nakshatra ingresses (Gocharam)",
      },
      {
        key: "patas",
        href: "/patas",
        icon: "⚖️",
        labelTe: "క్రాంతి-సామ్య పాతాలు (Pāta)",
        labelEn: "Kranti-Samya Patas",
        descTe: "వ్యతీపాత, వైధృతి పాత కాల నిర్ణయం",
        descEn: "Vyatipata & Vaidhriti contact windows",
      },
      {
        key: "lagna",
        href: "/lagna-periods",
        icon: "🌅",
        labelTe: "లగ్న కాలములు (Lagna)",
        labelEn: "Ascendant Periods",
        descTe: "సూర్యోదయ లగ్నం మరియు ద్వాదశ లగ్నాలు",
        descEn: "Sunrise Lagna & 12 Ascendant timings",
      },
      {
        key: "suntimes",
        href: "/sun-times",
        icon: "☀️",
        labelTe: "సూర్యోదయ సమయాలు",
        labelEn: "Sun Times & Refraction",
        descTe: "దిన ప్రమాణం, సూర్యాస్తమయాలు & వక్రీభవనం",
        descEn: "Day length, sunset & refraction models",
      },
    ],
  },
  {
    key: "tools",
    icon: "🛠️",
    labelTe: "ముద్రణ & డెస్క్",
    labelEn: "Publishing & Tools",
    items: [
      {
        key: "desk",
        href: "/ephemeris-desk",
        icon: "📐",
        labelTe: "ఎఫెమరిస్ డెస్క్ (Ephemeris)",
        labelEn: "Ephemeris Calculation Desk",
        descTe: "సూర్య-చంద్రాది గ్రహ నికర రేఖాంశాలు & గణిత పద్ధతులు",
        descEn: "Precise solar, lunar & planetary coordinates & derivations",
      },
      {
        key: "webScraping",
        href: "/web-scraping",
        icon: "🔍",
        labelTe: "బాహ్య మూలాల పోలిక (Scraper)",
        labelEn: "External Validation Desk",
        descTe: "ఆన్‌లైన్ పంచాంగాలతో ప్రత్యక్ష సరిపోలిక & ధృవీకరణ",
        descEn: "Live cross-validation against external sources",
      },
      {
        key: "settings",
        href: "/?s=settings",
        icon: "⚙",
        labelTe: "సిస్టమ్ అమరికలు (Settings)",
        labelEn: "System Settings",
        descTe: "లొకేషన్, భాష, ఫాంట్ సైజు & ప్రదర్శన నియమాలు",
        descEn: "Location, font size, language & display preferences",
      },
    ],
  },
];

const ROUTE_KEY_MAP: Record<string, string> = {
  "/printed-layout": "wallCalendar",
  "/planet-transits": "transits",
  "/panchang-table": "table",
  "/sun-times": "suntimes",
  "/patas": "patas",
  "/lagna-periods": "lagna",
  "/ephemeris-desk": "desk",
  "/web-scraping": "webScraping",
  "/varsha-danyadhi": "varshaDanyadhi",
  "/festival-catalog": "festivals",
};

export function TopNav({
  right,
  hideLang,
  hideLocation,
}: {
  right?: ReactNode;
  hideLang?: boolean;
  hideLocation?: boolean;
}) {
  const [locId, setLocId] = usePanchangLocationId();
  const [customLocation, setCustomLocation] = usePanchangCustomLocation();
  const { lang, setLang } = useI18n();
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const sp = useSearchParams();

  const isTe = lang === "te" || lang === "te-en";
  const [openCategoryKey, setOpenCategoryKey] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpandedGroup, setMobileExpandedGroup] = useState<string>("panchang");

  const navRef = useRef<HTMLDivElement>(null);

  // Active item determination
  const onApp = pathname === "/" || pathname === "";
  const activeKey = onApp
    ? sp.get("s") === "settings"
      ? "settings"
      : "daily"
    : ROUTE_KEY_MAP[pathname] ?? "";

  // Active category determination
  let activeCategoryKey = "panchang";
  for (const cat of NAV_CATEGORIES) {
    if (cat.items.some((item) => item.key === activeKey)) {
      activeCategoryKey = cat.key;
      break;
    }
  }

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenCategoryKey(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenCategoryKey(null);
        setMobileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Reset dropdown state on navigation
  useEffect(() => {
    setOpenCategoryKey(null);
    setMobileOpen(false);
    setMobileExpandedGroup(activeCategoryKey);
  }, [pathname, sp, activeCategoryKey]);

  const switchLocale = (l: Lang) => {
    setLang(l);
  };

  return (
    <div
      ref={navRef}
      className={`pg-bar${mobileOpen ? " pg-nav-menu-open" : ""}`}
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        borderBottom: "1px solid var(--pg-border, #d8cfbe)",
        boxShadow: "0 4px 16px rgba(52, 39, 25, 0.05)",
      }}
    >
      {/* UNIFIED SINGLE-TIER APP BAR (54px Height) */}
      <div
        className="pg-bar-main"
        style={{
          width: "100%",
          maxWidth: 1440,
          margin: "0 auto",
          padding: "6px 20px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          minHeight: 54,
          height: 54,
          overflow: "visible",
        }}
      >
        {/* 1. LEFT BRAND LOGO */}
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.55rem",
            textDecoration: "none",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: "1.45rem", lineHeight: 1 }}>🕉️</span>
          <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
            <span style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--pg-accent, #a6321c)", whiteSpace: "nowrap" }}>
              {isTe ? "పంచాంగం" : "Panchāngam"}
            </span>
            <span style={{ fontSize: "0.62rem", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--pg-ink, #211b16)", opacity: 0.75, fontWeight: 700 }}>
              SRI PLAVANGA 2027–28
            </span>
          </div>
        </Link>

        {/* 2. CENTER DESKTOP DROPDOWN MENUS (Hick's Law & Progressive Disclosure) */}
        <nav
          className="pg-category-nav"
          aria-label="Main Navigation"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            margin: "0 auto",
            position: "relative",
          }}
        >
          {NAV_CATEGORIES.map((category) => {
            const isCatActive = category.key === activeCategoryKey;
            const isCatOpen = category.key === openCategoryKey;
            const label = isTe ? category.labelTe : category.labelEn;

            return (
              <div key={category.key} style={{ position: "relative" }}>
                {/* Category Button Trigger */}
                <button
                  type="button"
                  aria-expanded={isCatOpen}
                  aria-haspopup="true"
                  onClick={() => setOpenCategoryKey(isCatOpen ? null : category.key)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 14px",
                    borderRadius: "8px",
                    border: isCatActive
                      ? "1.5px solid var(--pg-accent, #a6321c)"
                      : isCatOpen
                      ? "1px solid var(--pg-border, #d8cfbe)"
                      : "1px solid transparent",
                    background: isCatActive
                      ? "var(--pg-method-bg, rgba(166,50,28,0.08))"
                      : isCatOpen
                      ? "var(--pg-surface-2, #f4eee2)"
                      : "transparent",
                    color: isCatActive
                      ? "var(--pg-accent, #a6321c)"
                      : "var(--pg-ink, #211b16)",
                    fontWeight: isCatActive ? 800 : 600,
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span style={{ fontSize: "1rem" }}>{category.icon}</span>
                  <span>{label}</span>
                  <span
                    style={{
                      fontSize: "0.68rem",
                      opacity: 0.75,
                      transform: isCatOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 0.2s ease",
                      marginLeft: 2,
                    }}
                  >
                    ▾
                  </span>
                </button>

                {/* Popover Dropdown Card */}
                {isCatOpen && (
                  <div
                    role="menu"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 8px)",
                      left: 0,
                      zIndex: 1000,
                      background: "var(--pg-surface, #ffffff)",
                      border: "1.5px solid var(--pg-border, #d8cfbe)",
                      borderRadius: "12px",
                      boxShadow: "0 14px 40px rgba(52, 39, 25, 0.16)",
                      minWidth: 320,
                      maxWidth: 380,
                      padding: "6px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                      animation: "fadeIn 0.15s ease-out",
                    }}
                  >
                    {category.items.map((item) => {
                      const isItemActive = item.key === activeKey;
                      const itemTitle = isTe ? item.labelTe : item.labelEn;
                      const itemDesc = isTe ? item.descTe : item.descEn;

                      return (
                        <Link
                          key={item.key}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenCategoryKey(null)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "8px 12px",
                            borderRadius: "8px",
                            textDecoration: "none",
                            background: isItemActive
                              ? "var(--pg-method-bg, rgba(166,50,28,0.08))"
                              : "transparent",
                            color: isItemActive
                              ? "var(--pg-accent, #a6321c)"
                              : "var(--pg-ink, #211b16)",
                            transition: "background 0.12s ease",
                            border: isItemActive
                              ? "1px solid var(--pg-accent, #a6321c)"
                              : "1px solid transparent",
                          }}
                          onMouseEnter={(e) => {
                            if (!isItemActive) e.currentTarget.style.background = "var(--pg-surface-2, #faf6ee)";
                          }}
                          onMouseLeave={(e) => {
                            if (!isItemActive) e.currentTarget.style.background = "transparent";
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
                            <span style={{ fontSize: "1.15rem", marginTop: 2, flexShrink: 0 }}>{item.icon}</span>
                            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                              <span style={{ fontWeight: 700, fontSize: "0.88rem", lineHeight: 1.25 }}>
                                {itemTitle}
                              </span>
                              <span
                                style={{
                                  fontSize: "0.72rem",
                                  opacity: 0.72,
                                  marginTop: 2,
                                  lineHeight: 1.2,
                                  whiteSpace: "normal",
                                }}
                              >
                                {itemDesc}
                              </span>
                            </div>
                          </div>
                          {isItemActive && (
                            <span style={{ color: "var(--pg-accent, #a6321c)", fontWeight: 800, fontSize: "0.95rem", marginLeft: 8 }}>
                              ✓
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* 3. RIGHT UTILITY CONTROLS (Fitts's Law Compliant Touch Targets) */}
        <div
          className="pg-utility-nav"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "nowrap",
            flexShrink: 0,
            marginLeft: "auto",
          }}
        >
          {right}

          {/* Location Picker */}
          {!hideLocation && (
            <PanchangLocationPicker
              idPrefix="topnav-loc"
              presetId={locId}
              onPresetIdChange={setLocId}
              customName={customLocation.name}
              onCustomNameChange={(name) => setCustomLocation({ ...customLocation, name })}
              customLat={customLocation.lat}
              customLon={customLocation.lon}
              onCustomLatChange={(lat) => setCustomLocation({ ...customLocation, lat })}
              onCustomLonChange={(lon) => setCustomLocation({ ...customLocation, lon })}
              customLatDirection={customLocation.latDir}
              customLonDirection={customLocation.lonDir}
              onCustomLatDirectionChange={(latDir) => setCustomLocation({ ...customLocation, latDir })}
              onCustomLonDirectionChange={(lonDir) => setCustomLocation({ ...customLocation, lonDir })}
              onCustomContinue={() => window.dispatchEvent(new CustomEvent("pg-custom-location-continue"))}
              compact
              hideLabel
            />
          )}

          {/* Theme Toggle (Light / Dark) */}
          <ThemeToggle />

          {/* Language Dropdown */}
          {!hideLang && (
            <LanguageDropdown lang={lang} onSelect={switchLocale} />
          )}

          {/* Quick Settings Icon */}
          <Link
            href="/?s=settings"
            className="pg-settings-control"
            title={isTe ? "సిస్టమ్ అమరికలు (Settings)" : "Settings"}
            aria-label="Settings"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 38,
              height: 38,
              borderRadius: "8px",
              border: "1px solid var(--pg-border, #d8cfbe)",
              background: activeKey === "settings" ? "var(--pg-accent, #a6321c)" : "var(--pg-surface-2, #ffffff)",
              color: activeKey === "settings" ? "#ffffff" : "var(--pg-accent, #a6321c)",
              fontWeight: 700,
              fontSize: "0.95rem",
              textDecoration: "none",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              flexShrink: 0,
            }}
          >
            <span>⚙</span>
          </Link>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            className="pg-mobile-toggle"
            aria-expanded={mobileOpen}
            aria-controls="pg-mobile-menu"
            aria-label={t("menu")}
            onClick={() => setMobileOpen((open) => !open)}
            style={{
              alignItems: "center",
              justifyContent: "center",
              width: 40,
              height: 40,
              borderRadius: "8px",
              border: "1px solid var(--pg-border, #d8cfbe)",
              background: "var(--pg-surface-2, #ffffff)",
              color: "var(--pg-ink, #211b16)",
              fontSize: "1.25rem",
              cursor: "pointer",
            }}
          >
            <span aria-hidden="true">{mobileOpen ? "✕" : "☰"}</span>
          </button>
        </div>
      </div>

      {/* MOBILE CONTEXT BAR (Visible on mobile/tablet screens for instant access to tools) */}
      <div className="pg-mobile-context-bar">
        {!hideLocation && (
          <div className="pg-mobile-context-loc" style={{ flex: 1, minWidth: 0 }}>
            <PanchangLocationPicker
              idPrefix="mob-context-loc"
              presetId={locId}
              onPresetIdChange={setLocId}
              customName={customLocation.name}
              onCustomNameChange={(name) => setCustomLocation({ ...customLocation, name })}
              customLat={customLocation.lat}
              customLon={customLocation.lon}
              onCustomLatChange={(lat) => setCustomLocation({ ...customLocation, lat })}
              onCustomLonChange={(lon) => setCustomLocation({ ...customLocation, lon })}
              customLatDirection={customLocation.latDir}
              customLonDirection={customLocation.lonDir}
              onCustomLatDirectionChange={(latDir) => setCustomLocation({ ...customLocation, latDir })}
              onCustomLonDirectionChange={(lonDir) => setCustomLocation({ ...customLocation, lonDir })}
              onCustomContinue={() => window.dispatchEvent(new CustomEvent("pg-custom-location-continue"))}
              compact
              hideLabel
            />
          </div>
        )}
        <div className="pg-mobile-context-control">
          <ThemeToggle />
        </div>
        {!hideLang && (
          <div className="pg-mobile-context-control">
            <LanguageDropdown lang={lang} onSelect={switchLocale} />
          </div>
        )}
        <Link
          href="/?s=settings"
          className="pg-mobile-context-button"
          title={isTe ? "సిస్టమ్ అమరికలు (Settings)" : "Settings"}
          aria-label="Settings"
        >
          ⚙
        </Link>
      </div>

      {/* MOBILE ACCORDION MENU (Shown when mobileOpen is true on small screens) */}
      <div
        id="pg-mobile-menu"
        className={`pg-mobile-menu${mobileOpen ? " pg-mobile-menu-open" : ""}`}
        style={{
          display: mobileOpen ? "block" : "none",
          maxHeight: "calc(100vh - 60px)",
          overflowY: "auto",
          background: "var(--pg-surface, #ffffff)",
          borderTop: "1px solid var(--pg-border, #d8cfbe)",
          padding: "1rem",
          boxShadow: "0 14px 30px rgba(0,0,0,0.15)",
        }}
      >
        <div style={{ maxWidth: 600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }}>
          {NAV_CATEGORIES.map((category) => {
            const isExpanded = mobileExpandedGroup === category.key;
            const isGroupActive = category.key === activeCategoryKey;
            const catLabel = isTe ? category.labelTe : category.labelEn;

            return (
              <div
                key={category.key}
                style={{
                  border: "1px solid var(--pg-border, #d8cfbe)",
                  borderRadius: "10px",
                  overflow: "hidden",
                  background: "var(--pg-surface-2, #faf6ee)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setMobileExpandedGroup(isExpanded ? "" : category.key)}
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    background: isGroupActive ? "var(--pg-method-bg, rgba(166,50,28,0.08))" : "transparent",
                    color: isGroupActive ? "var(--pg-accent, #a6321c)" : "var(--pg-ink, #211b16)",
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span>{category.icon}</span>
                    <span>{catLabel}</span>
                  </span>
                  <span style={{ fontSize: "0.85rem", opacity: 0.7 }}>
                    {isExpanded ? "▲" : "▼"}
                  </span>
                </button>

                {isExpanded && (
                  <div style={{ padding: "6px 8px 10px", display: "flex", flexDirection: "column", gap: 4 }}>
                    {category.items.map((item) => {
                      const isItemActive = item.key === activeKey;
                      const title = isTe ? item.labelTe : item.labelEn;
                      const desc = isTe ? item.descTe : item.descEn;

                      return (
                        <Link
                          key={item.key}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "9px 12px",
                            borderRadius: "7px",
                            textDecoration: "none",
                            background: isItemActive ? "var(--pg-accent, #a6321c)" : "var(--pg-surface, #ffffff)",
                            color: isItemActive ? "#ffffff" : "var(--pg-ink, #211b16)",
                            border: "1px solid var(--pg-border, #d8cfbe)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <span style={{ fontSize: "1.1rem" }}>{item.icon}</span>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                              <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>{title}</span>
                              <span style={{ fontSize: "0.72rem", opacity: isItemActive ? 0.9 : 0.7 }}>{desc}</span>
                            </div>
                          </div>
                          {isItemActive && <span style={{ fontWeight: 800 }}>✓</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<"paper" | "dark">("paper");
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      const current = document.documentElement.getAttribute("data-theme");
      setTheme(current === "dark" ? "dark" : "paper");
    };

    syncTheme();
    window.addEventListener("pg-theme-change", syncTheme);
    return () => window.removeEventListener("pg-theme-change", syncTheme);
  }, []);

  const toggleTheme = () => {
    setAnimating(true);
    const next = theme === "dark" ? "paper" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("pg-theme", next);
    } catch { /* ignore */ }
    window.dispatchEvent(new Event("pg-theme-change"));

    setTimeout(() => setAnimating(false), 300);
  };

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "డార్క్ (ఫ్లాట్) — కాగితం రూపానికి మార్చండి" : "కాగితం (HTML) — డార్క్ రూపానికి మార్చండి"}
      aria-label="Toggle Light/Dark Theme"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 38,
        height: 38,
        borderRadius: "8px",
        border: "1px solid var(--pg-border, #d8cfbe)",
        background: "var(--pg-surface-2, #ffffff)",
        color: "var(--pg-accent, #a6321c)",
        cursor: "pointer",
        outline: "none",
        transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        fontSize: "1rem",
        lineHeight: 1,
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      <span
        style={{
          display: "inline-block",
          transition: "transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease",
          transform: animating ? "rotate(180deg) scale(0.7)" : "rotate(0deg) scale(1)",
        }}
      >
        {isDark ? "🌙" : "☀️"}
      </span>
    </button>
  );
}

function LanguageDropdown({ lang, onSelect }: { lang: Lang; onSelect: (l: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const shortLabels: Record<Lang, string> = {
    te: "🌐 తె",
    "te-en": "🌐 Te-En",
    en: "🌐 EN",
  };

  const fullOptions: { value: Lang; label: string }[] = [
    { value: "te", label: "🌐 తెలుగు (తె)" },
    { value: "te-en", label: "🌐 Te-En (Romanised)" },
    { value: "en", label: "🌐 English (EN)" },
  ];

  return (
    <div ref={dropdownRef} style={{ position: "relative", flexShrink: 0 }}>
      <button
        type="button"
        className="pg-language-trigger"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          height: 38,
          padding: "0 10px",
          borderRadius: "8px",
          border: "1px solid var(--pg-border, #d8cfbe)",
          background: "var(--pg-surface-2, #ffffff)",
          color: "var(--pg-accent, #a6321c)",
          fontWeight: 700,
          fontSize: "0.82rem",
          cursor: "pointer",
          outline: "none",
          whiteSpace: "nowrap",
          display: "flex",
          alignItems: "center",
          gap: "4px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
      >
        <span>{shortLabels[lang] || "🌐 EN"}</span>
        <span style={{ fontSize: "0.65rem", marginLeft: 2, opacity: 0.8 }}>▾</span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 1000,
            background: "var(--pg-surface, #ffffff)",
            border: "1.5px solid var(--pg-border, #d8cfbe)",
            borderRadius: "10px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
            padding: "5px",
            minWidth: 175,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {fullOptions.map((opt) => {
            const isSelected = lang === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className="pg-language-option"
                onClick={() => {
                  onSelect(opt.value);
                  setOpen(false);
                }}
                style={{
                  padding: "7px 12px",
                  border: "none",
                  borderRadius: "6px",
                  background: isSelected ? "var(--pg-accent, #a6321c)" : "transparent",
                  color: isSelected ? "#ffffff" : "var(--pg-ink, #211b16)",
                  fontWeight: isSelected ? 800 : 500,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <span style={{ fontSize: "0.75rem" }}>✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
