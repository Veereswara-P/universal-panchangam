"use client";

import { useEffect, useState } from "react";
import type { TransitRow } from "@/lib/panchang-view";

/* ─────────────────────────────────────────────────────────────
   Kundali (D1 rāśi chart) for the day, cast at SUNRISE.

   Planets are placed by their nirāyaṇa rāśi (sidereal sign). Three
   regional drawing styles are offered:
     • south  — fixed-sign 4×4 square grid (Telugu / South Indian)
     • east   — fixed-sign square, Bengali/East-Indian frame
     • north  — house-based diamond, anchored to the lagna
   South & East are sign-fixed (same placement, different frame);
   North is house-based, so it needs the ascendant (lagna).

   Lagna note: a true ascendant needs the exact rising degree. At
   SUNRISE the Sun sits on the eastern horizon, so the lagna rāśi ≈
   the Sun's rāśi — we use that as the sunrise-chart ascendant until
   the real engine supplies the computed lagna.
   ───────────────────────────────────────────────────────────── */

export type KundaliStyle = "east" | "south" | "north";

const SIGN_INDEX: Record<string, number> = {
  Mesha: 0, Vrishabha: 1, Mithuna: 2, Karka: 3, Simha: 4, Kanya: 5,
  Tula: 6, Vrischika: 7, Dhanu: 8, Makara: 9, Kumbha: 10, Meena: 11,
};
const SIGN_SHORT: { en: string; te: string }[] = [
  { en: "Ar", te: "మే" }, { en: "Ta", te: "వృ" }, { en: "Ge", te: "మి" }, { en: "Cn", te: "కర్" },
  { en: "Le", te: "సిం" }, { en: "Vi", te: "కన్" }, { en: "Li", te: "తు" }, { en: "Sc", te: "వృశ్" },
  { en: "Sg", te: "ధ" }, { en: "Cp", te: "మక" }, { en: "Aq", te: "కుం" }, { en: "Pi", te: "మీ" },
];
// planet abbreviations keyed by the English planet name in TransitRow
const PLANET_ABBR: Record<string, { en: string; te: string }> = {
  Ravi: { en: "Su", te: "ర" }, Chandra: { en: "Mo", te: "చం" }, Kuja: { en: "Ma", te: "కు" },
  Budha: { en: "Me", te: "బు" }, Guru: { en: "Ju", te: "గు" }, Shukra: { en: "Ve", te: "శు" },
  Shani: { en: "Sa", te: "శ" }, Rahu: { en: "Ra", te: "రా" }, Ketu: { en: "Ke", te: "కే" },
};

// legend: abbreviation → full planet name, so a first-time reader can decode the chart
const PLANET_LEGEND: { abbr: { en: string; te: string }; name: { en: string; rom: string; te: string } }[] = [
  { abbr: { en: "Su", te: "ర" }, name: { en: "Sun", rom: "Ravi", te: "రవి" } },
  { abbr: { en: "Mo", te: "చం" }, name: { en: "Moon", rom: "Chandra", te: "చంద్ర" } },
  { abbr: { en: "Ma", te: "కు" }, name: { en: "Mars", rom: "Kuja", te: "కుజ" } },
  { abbr: { en: "Me", te: "బు" }, name: { en: "Mercury", rom: "Budha", te: "బుధ" } },
  { abbr: { en: "Ju", te: "గు" }, name: { en: "Jupiter", rom: "Guru", te: "గురు" } },
  { abbr: { en: "Ve", te: "శు" }, name: { en: "Venus", rom: "Shukra", te: "శుక్ర" } },
  { abbr: { en: "Sa", te: "శ" }, name: { en: "Saturn", rom: "Shani", te: "శని" } },
  { abbr: { en: "Ra", te: "రా" }, name: { en: "Rahu", rom: "Rahu", te: "రాహు" } },
  { abbr: { en: "Ke", te: "కే" }, name: { en: "Ketu", rom: "Ketu", te: "కేతు" } },
];

const STYLE_LABEL: Record<KundaliStyle, { en: string; te: string }> = {
  east: { en: "East", te: "తూర్పు" },
  south: { en: "South", te: "దక్షిణ" },
  north: { en: "North", te: "ఉత్తర" },
};

// diamond (North / — geometry reused) house polygons + label centroids, 320×320
const DIAMOND: { pts: string; cx: number; cy: number }[] = [
  { pts: "160,0 80,80 160,160 240,80", cx: 160, cy: 62 },     // 0 top
  { pts: "0,0 160,0 80,80", cx: 80, cy: 26 },                 // 1 top-left
  { pts: "0,0 80,80 0,160", cx: 26, cy: 80 },                 // 2 left-top
  { pts: "0,160 80,80 160,160 80,240", cx: 80, cy: 160 },     // 3 left
  { pts: "0,160 80,240 0,320", cx: 26, cy: 240 },             // 4 left-bottom
  { pts: "0,320 80,240 160,320", cx: 80, cy: 294 },           // 5 bottom-left
  { pts: "160,320 80,240 160,160 240,240", cx: 160, cy: 258 },// 6 bottom
  { pts: "160,320 240,240 320,320", cx: 240, cy: 294 },       // 7 bottom-right
  { pts: "320,320 240,240 320,160", cx: 294, cy: 240 },       // 8 right-bottom
  { pts: "320,160 240,240 160,160 240,80", cx: 240, cy: 160 },// 9 right
  { pts: "320,160 240,80 320,0", cx: 294, cy: 80 },           // 10 right-top
  { pts: "320,0 240,80 160,0", cx: 240, cy: 26 },             // 11 top-right
];
// South fixed-sign 4×4 grid: signIndex → {row,col}
const GRID_CELL: Record<number, { r: number; c: number }> = {
  11: { r: 0, c: 0 }, 0: { r: 0, c: 1 }, 1: { r: 0, c: 2 }, 2: { r: 0, c: 3 },
  10: { r: 1, c: 0 }, 3: { r: 1, c: 3 },
  9: { r: 2, c: 0 }, 4: { r: 2, c: 3 },
  8: { r: 3, c: 0 }, 7: { r: 3, c: 1 }, 6: { r: 3, c: 2 }, 5: { r: 3, c: 3 },
};
// East-Indian region polygons (300 scale) — edge cells are rectangles, corner
// cells are split by a diagonal into two triangles. Index = sign (0=Aries…11=Pisces).
const EAST_REGION: string[] = [
  "100,0 200,0 200,100 100,100",      // 0 Aries — top-centre
  "0,0 100,0 100,100",                // 1 Taurus — TL upper triangle
  "0,0 100,100 0,100",                // 2 Gemini — TL lower triangle
  "0,100 100,100 100,200 0,200",      // 3 Cancer — left-centre
  "0,200 100,200 0,300",              // 4 Leo — BL upper triangle
  "100,200 100,300 0,300",            // 5 Virgo — BL lower triangle
  "100,200 200,200 200,300 100,300",  // 6 Libra — bottom-centre
  "200,200 300,300 200,300",          // 7 Scorpio — BR lower triangle
  "200,200 300,200 300,300",          // 8 Sagittarius — BR upper triangle
  "200,100 300,100 300,200 200,200",  // 9 Capricorn — right-centre
  "300,0 300,100 200,100",            // 10 Aquarius — TR right triangle
  "200,0 300,0 200,100",              // 11 Pisces — TR left triangle
];
// East-Indian (Bengali) 3×3 frame with corner diagonals — fixed-sign centroids (300 scale).
const EAST_POS: { x: number; y: number }[] = [
  { x: 150, y: 46 },  // 0 Aries  — top centre
  { x: 62, y: 26 },   // 1 Taurus — TL upper
  { x: 30, y: 66 },   // 2 Gemini — TL left
  { x: 50, y: 150 },  // 3 Cancer — left centre
  { x: 30, y: 234 },  // 4 Leo    — BL left
  { x: 62, y: 274 },  // 5 Virgo  — BL lower
  { x: 150, y: 254 }, // 6 Libra  — bottom centre
  { x: 238, y: 274 }, // 7 Scorpio— BR lower
  { x: 270, y: 234 }, // 8 Sagitt.— BR right
  { x: 250, y: 150 }, // 9 Capr.  — right centre
  { x: 270, y: 66 },  // 10 Aquar.— TR right
  { x: 238, y: 26 },  // 11 Pisces— TR upper
];

export function KundaliChart({ transit, te, lang = "en", defaultStyle = "east", compact = false }: {
  transit: TransitRow[];
  te: boolean;
  lang?: "te" | "te-en" | "en";
  defaultStyle?: KundaliStyle;
  compact?: boolean;
}) {
  const [style, setStyle] = useState<KundaliStyle>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("pg-kundali-style");
        if (saved === "east" || saved === "south" || saved === "north") return saved;
      } catch { /* ignore */ }
    }
    return defaultStyle;
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pg-kundali-style");
      if (!saved) setStyle(defaultStyle);
    } catch { /* ignore */ }
  }, [defaultStyle]);

  const chooseStyle = (next: KundaliStyle) => {
    setStyle(next);
    try { localStorage.setItem("pg-kundali-style", next); } catch { /* ignore */ }
  };

  // group planet abbreviations by sidereal sign index
  const bySign: string[][] = Array.from({ length: 12 }, () => []);
  let lagnaIdx = 0;
  for (const tr of transit) {
    const si = SIGN_INDEX[tr.nirayanaSign];
    if (si == null) continue;
    const ab = PLANET_ABBR[tr.planet.en];
    // a retrograde planet is shown parenthesised, e.g. (శ) / (Sa)
    if (ab) { const lab = te ? ab.te : ab.en; bySign[si].push(tr.retro ? `(${lab})` : lab); }
    if (tr.planet.en === "Ravi") lagnaIdx = si; // sunrise lagna ≈ Sun's sign
  }
  const signLabel = (i: number) => (te ? SIGN_SHORT[i].te : SIGN_SHORT[i].en);
  const laTxt = te ? "ల" : "La";

  const stroke = "var(--pg-border)";
  const S = 320;

  const svgMaxW = compact ? "min(246px, 100%)" : "min(340px, 100%)";

  const svg = (() => {
    if (style === "north") {
      // house-based diamond: pos p shows sign (lagna + p) % 12; house 1 (p=0) = lagna
      return (
        <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: svgMaxW, height: "auto", display: "block", margin: "0 auto" }}>
          <rect x="0.5" y="0.5" width={S - 1} height={S - 1} fill="var(--pg-surface)" stroke={stroke} />
          {/* highlight the lagna (1st) house so the ascendant is unmistakable */}
          <polygon points={DIAMOND[0].pts} fill="var(--pg-lagna-hl)" stroke="var(--pg-accent)" strokeWidth="2" />
          <line x1="0" y1="0" x2={S} y2={S} stroke={stroke} />
          <line x1={S} y1="0" x2="0" y2={S} stroke={stroke} />
          <polygon points={`160,0 320,160 160,320 0,160`} fill="none" stroke={stroke} />
          {DIAMOND.map((h, p) => {
            const si = (lagnaIdx + p) % 12;
            const planets = bySign[si];
            const isLagna = p === 0;
            return (
              <g key={p}>
                <text x={h.cx} y={h.cy - 7} textAnchor="middle" fontSize={isLagna ? "10.5" : "10"} fontWeight={isLagna ? "700" : "400"} fill={isLagna ? "var(--pg-accent)" : "var(--pg-faint)"}>
                  {signLabel(si)}{isLagna ? ` ${laTxt}` : ""}
                </text>
                <text x={h.cx} y={h.cy + 10} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--pg-accent)">{planets.join(" ")}</text>
              </g>
            );
          })}
        </svg>
      );
    }
    if (style === "east") {
      // East-Indian (Bengali): 3×3 frame + corner diagonals; signs fixed (Aries top-centre)
      const E = 300;
      return (
        <svg viewBox={`0 0 ${E} ${E}`} width="100%" style={{ maxWidth: svgMaxW, height: "auto", display: "block", margin: "0 auto" }}>
          <rect x="0.5" y="0.5" width={E - 1} height={E - 1} fill="var(--pg-surface)" stroke={stroke} />
          {/* lagna cell highlight (its exact triangle/rectangle) — drawn under the grid lines */}
          <polygon points={EAST_REGION[lagnaIdx]} fill="var(--pg-lagna-hl)" stroke="var(--pg-accent)" strokeWidth="2" />
          <line x1="100" y1="0" x2="100" y2={E} stroke={stroke} />
          <line x1="200" y1="0" x2="200" y2={E} stroke={stroke} />
          <line x1="0" y1="100" x2={E} y2="100" stroke={stroke} />
          <line x1="0" y1="200" x2={E} y2="200" stroke={stroke} />
          {/* corner diagonals */}
          <line x1="0" y1="0" x2="100" y2="100" stroke={stroke} />
          <line x1="300" y1="0" x2="200" y2="100" stroke={stroke} />
          <line x1="0" y1="300" x2="100" y2="200" stroke={stroke} />
          <line x1="300" y1="300" x2="200" y2="200" stroke={stroke} />
          <text x="150" y="150" textAnchor="middle" fontSize="11" fill="var(--pg-faint)">{te ? "రాశి" : "Rāśi"}</text>
          {EAST_POS.map((pos, si) => {
            const planets = bySign[si];
            const isLagna = si === lagnaIdx;
            return (
              <g key={si}>
                <text x={pos.x} y={pos.y} textAnchor="middle" fontSize="9.5" fontWeight={isLagna ? "700" : "400"} fill={isLagna ? "var(--pg-accent)" : "var(--pg-faint)"}>
                  {signLabel(si)}{isLagna ? ` ${laTxt}` : ""}
                </text>
                {planets.length > 0 && <text x={pos.x} y={pos.y + 15} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--pg-accent)">{planets.join(" ")}</text>}
              </g>
            );
          })}
        </svg>
      );
    }
    // south: fixed-sign 4×4 square grid (Telugu / South Indian)
    const cs = S / 4;
    return (
      <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: svgMaxW, height: "auto", display: "block", margin: "0 auto" }}>
        <rect x="0.5" y="0.5" width={S - 1} height={S - 1} fill="var(--pg-surface)" stroke={stroke} />
        {[1, 2, 3].map((i) => <line key={`v${i}`} x1={i * cs} y1="0" x2={i * cs} y2={S} stroke={stroke} />)}
        {[1, 2, 3].map((i) => <line key={`h${i}`} x1="0" y1={i * cs} x2={S} y2={i * cs} stroke={stroke} />)}
        {/* clean merged centre (no cross-lines, no label) */}
        <rect x={cs} y={cs} width={cs * 2} height={cs * 2} fill="var(--pg-surface)" stroke={stroke} />
        {Object.entries(GRID_CELL).map(([siStr, cell]) => {
          const si = Number(siStr);
          const x = cell.c * cs, y = cell.r * cs;
          const planets = bySign[si];
          const isLagna = si === lagnaIdx;
          return (
            <g key={si}>
              {isLagna && <rect x={x + 1} y={y + 1} width={cs - 2} height={cs - 2} fill="var(--pg-lagna-hl)" stroke="var(--pg-accent)" strokeWidth="2" />}
              <text x={x + 5} y={y + 13} fontSize="10" fontWeight={isLagna ? "700" : "400"} fill={isLagna ? "var(--pg-accent)" : "var(--pg-faint)"}>{signLabel(si)}{isLagna ? ` ${laTxt}` : ""}</text>
              <text x={x + cs / 2} y={y + cs / 2 + 8} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--pg-accent)">{planets.join(" ")}</text>
            </g>
          );
        })}
      </svg>
    );
  })();

  const seg = (active: boolean): React.CSSProperties => ({
    padding: compact ? "3px 9px" : "5px 12px", border: `1px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
    background: active ? "var(--pg-accent)" : "var(--pg-surface-2)", color: active ? "var(--pg-on-accent)" : "var(--pg-muted)",
    fontSize: compact ? "0.72rem" : "0.78rem", fontWeight: 600, cursor: "pointer", marginLeft: -1, fontFamily: "inherit",
  });

  return (
    <div className="pg-card" style={{ marginTop: compact ? 0 : 18, background: "var(--pg-surface-2)", border: "1px solid var(--pg-border)", padding: compact ? "10px 12px" : "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: compact ? 8 : 12 }}>
        <span style={{ fontSize: compact ? "0.75rem" : "0.8125rem", textTransform: "uppercase", letterSpacing: ".08em", color: "var(--pg-ink)", fontWeight: 700 }}>
          {te ? "కుండలి · సూర్యోదయ లగ్నం" : "Kundali · Sunrise chart"}
        </span>
        <div style={{ display: "flex" }}>
          {(["south", "east", "north"] as KundaliStyle[]).map((s) => (
            <button key={s} type="button" onClick={() => chooseStyle(s)} style={seg(style === s)}>
              {te ? STYLE_LABEL[s].te : STYLE_LABEL[s].en}
            </button>
          ))}
        </div>
      </div>
      {svg}
      {/* legend — decode the planet abbreviations shown in the cells */}
      <div style={{ marginTop: compact ? 8 : 12, display: "flex", flexWrap: "wrap", gap: compact ? "3px 9px" : "5px 12px" }}>
        {PLANET_LEGEND.map((p) => (
          <span key={p.abbr.en} style={{ fontSize: compact ? "0.68rem" : "0.72rem", color: "var(--pg-muted)", whiteSpace: "nowrap" }}>
            <span style={{ fontWeight: 700, color: "var(--pg-accent)" }}>{te ? p.abbr.te : p.abbr.en}</span>
            {" = "}{lang === "te" ? p.name.te : lang === "te-en" ? p.name.rom : p.name.en}
          </span>
        ))}
        <span style={{ fontSize: compact ? "0.68rem" : "0.72rem", color: "var(--pg-muted)", whiteSpace: "nowrap" }}>
          <span style={{ fontWeight: 700, color: "var(--pg-accent)" }}>( )</span>
          {" = "}{te ? "వక్రం" : "retrograde"}
        </span>
      </div>
      {!compact && (
        <div style={{ marginTop: 10, fontSize: "0.6875rem", color: "var(--pg-faint)", lineHeight: 1.5 }}>
          {te
            ? "నిరయణ (చిత్రపక్ష) రాశుల ఆధారంగా గ్రహ స్థానాలు. లగ్నం ≈ సూర్యోదయ సమయాన సూర్యుని రాశి (సుమారు)."
            : "Planets by nirāyaṇa (Chitrapaksha) sign. Lagna ≈ the Sun's sign at sunrise (approx.)."}
        </div>
      )}
    </div>
  );
}
