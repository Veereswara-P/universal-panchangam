"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@/lib/i18n";
import { PANCHANG_API_BASE } from "@/lib/panchang-types";
import { useUrlFilterSync } from "@/lib/url-filters";
import { PANCHANG_LOCATION_PRESETS } from "@/lib/location-presets";
import { usePanchangLocationId } from "@/lib/usePanchangLocation";
import { COVERAGE_MIN, COVERAGE_MAX } from "@/lib/coverage";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { PanchangLocationPicker } from "@/components/PanchangLocationPicker";

type PataKind = "vyatipata" | "vaidhriti" | "samanya" | "pataabhava";

type KrantiState = {
  sign: string;
  dhana: boolean;
  trend: "vardhamana" | "kshiyamana";
  gola: "Uttara" | "Dakshina";
  ayana: "Uttarayana" | "Dakshinayana";
};

type PataEvent = {
  index: number;
  classification: string;
  kind: PataKind;
  base?: "vyatipata" | "vaidhriti";
  base_end?: "vyatipata" | "vaidhriti" | null;
  reason?: { body?: string; field?: string; from?: string; to?: string; config?: string; turn?: string; after_madhya?: boolean; no_samya?: boolean; min_gap?: number } | null;
  gola: string;
  gola_sandhi: boolean;
  sun?: KrantiState;
  moon?: KrantiState;
  sparsha: string | null;
  madhya: string;
  moksha: string | null;
  moksha_no_data?: boolean;
  math?: {
    bimba: number;
    no_samya?: boolean;
    rows: { t: string; sun: number; moon: number; diff: number }[];
    start: { t0: string; d0: number; t1: string; d1: number; result: string };
    middle?: { t0: string; d0: number; t1: string; d1: number; result: string };
    closest?: { t: string; diff: number };
    stop: { t0: string; d0: number; t1: string; d1: number; result: string } | null;
  };
};

type PataResponse = {
  coverage: { start: string; end: string; rows: number; zero_crossings_scanned: number };
  count: number;
  events: PataEvent[];
};

type EventDayRef = { index: number; kind: PataKind; base?: string; role: string };
type Series = {
  daily: [string, string, number, number][];      // [date, UT time, sun_arcsec, moon_arcsec]
  hourly: [string, number, number][];             // [ISO-minute, sun, moon]
  event_days: Record<string, EventDayRef[]>;
  count: number;
  interp: string;
  hourly_cutoff: string | null;
};
type Verdict = { status: "verified" | "flag" | "note" | ""; note?: string };

const KIND_LABEL: Record<PataKind, string> = {
  vyatipata: "Vyatīpāta",
  vaidhriti: "Vaidhṛti",
  samanya: "Sāmānya",
  pataabhava: "Pātābhāva",
};

const KIND_LABEL_TE: Record<PataKind, string> = {
  vyatipata: "వ్యతీపాత",
  vaidhriti: "వైధృతి",
  samanya: "సామాన్యం",
  pataabhava: "పాతాభావం",
};

// Gola (hemisphere) values come from the engine as English; map for display.
const GOLA_TE: Record<string, string> = {
  "Eka Gola": "ఏక గోళం",
  "Bhinna Gola": "భిన్న గోళం",
  "Gola Sandhi": "గోళ సంధి",
};

const KIND_COLOR: Record<PataKind, string> = {
  vyatipata: "#f87171", // red
  vaidhriti: "#fb923c", // orange
  samanya: "#a78bfa", // violet — Samanya
  pataabhava: "#9ca3af", // gray — pata absent
};

/* Krānti (declination) terminology that drives the pāta classification. */
const KRANTI_TERMS = [
  { te: "ధనక్రాంతి (+)", teDesc: "ఉత్తర క్రాంతి — భూమధ్యరేఖకు ఉత్తరంగా ఉండటం", en: "Dhana Krānti (+)", enDesc: "North declination — being north of the equator" },
  { te: "ఋణక్రాంతి (−)", teDesc: "దక్షిణ క్రాంతి — భూమధ్యరేఖకు దక్షిణంగా ఉండటం", en: "Ṛṇa Krānti (−)", enDesc: "South declination — being south of the equator" },
  { te: "వర్థమానం", teDesc: "క్రాంతి పరిమాణం పెరగడం", en: "Vardhamāna", enDesc: "declination magnitude increasing" },
  { te: "క్షీయమానం", teDesc: "క్రాంతి పరిమాణం తగ్గడం", en: "Kṣīyamāna", enDesc: "declination magnitude decreasing" },
  { te: "రక్రామ్", teDesc: "రవి క్రాంతి", en: "Ra-krām", enDesc: "Sun's declination (ravi krānti)" },
  { te: "చక్రామ్", teDesc: "చంద్ర క్రాంతి", en: "Cha-krām", enDesc: "Moon's declination (candra krānti)" },
];

const KRANTI_STATES = [
  { te: "వర్థమాన ధన క్రాంతి", en: "Increasing north declination", golaTe: "ఉత్తర గోళం", golaEn: "Uttara Gola (N)", ayanaTe: "ఉత్తరాయనం", ayanaEn: "Uttarāyaṇa" },
  { te: "క్షీయమాన ధన క్రాంతి", en: "Decreasing north declination", golaTe: "ఉత్తర గోళం", golaEn: "Uttara Gola (N)", ayanaTe: "దక్షిణాయనం", ayanaEn: "Dakṣiṇāyana" },
  { te: "వర్థమాన ఋణ క్రాంతి", en: "Increasing south declination", golaTe: "దక్షిణ గోళం", golaEn: "Dakṣiṇa Gola (S)", ayanaTe: "దక్షిణాయనం", ayanaEn: "Dakṣiṇāyana" },
  { te: "క్షీయమాన ఋణ క్రాంతి", en: "Decreasing south declination", golaTe: "దక్షిణ గోళం", golaEn: "Dakṣiṇa Gola (S)", ayanaTe: "ఉత్తరాయనం", ayanaEn: "Uttarāyaṇa" },
];

/* Pāta types (kinds) and the gola/ayana rule that defines each. */
const PATA_TYPES: { kind: PataKind; te: string; en: string; teRule: string; enRule: string }[] = [
  { kind: "vaidhriti", te: "వైధృతి", en: "Vaidhṛti Pāta", teRule: "ఏకాయన భిన్న గోళం", enRule: "Eka-ayana, bhinna-gola" },
  { kind: "vyatipata", te: "వ్యతీపాత", en: "Vyatīpāta Pāta", teRule: "ఏక గోళ భిన్నాయనం", enRule: "Eka-gola, bhinnāyana" },
  { kind: "samanya", te: "సామాన్యం", en: "Sāmānya", teRule: "ఇతర క్రాంతి-సామ్య సందర్భాలు", enRule: "Other declination-equality cases" },
];

function fmt(iso: string | null, te = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString(te ? "te-IN" : "en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString("en-GB", { hour12: false });
  return `${date} · ${time}`;
}

/* arc-seconds -> magnitude "D°MM'SS\"" (degrees omitted when 0, as in the hand method) */
function dmsMag(a: number): string {
  a = Math.abs(Math.round(a));
  const d = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = a % 60;
  const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
  return d > 0 ? `${d}°${mm}'${ss}"` : `${m}'${ss}"`;
}
/* signed declination -> "±D°MM'SS\"" */
function decDMS(a: number): string {
  const sign = a < 0 ? "−" : "";
  const v = Math.abs(Math.round(a));
  const d = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), s = v % 60;
  return `${sign}${d}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"`;
}
/* HH:MM only */
function hm(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("en-GB", { hour12: false }).slice(0, 5);
}
/* minute:second offset between two ISO instants */
function offMS(t0: string, t1: string): { m: number; s: number } {
  const tot = Math.round(Math.abs(new Date(t1).getTime() - new Date(t0).getTime()) / 1000);
  return { m: Math.floor(tot / 60), s: tot % 60 };
}

/* Catmull-Rom cubic (matches the engine's _catmull) — for the "how it's calculated" example */
function catmullJS(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

/* Engine times are UT. The krānti-sāmya is found in UTC (the derivation stays UT);
   only the final start/madhya/mokṣa are converted to the location's local mean time
   (deśāntara): local = UT + λ×4 min for a place at longitude λ°E. `localOffsetSec`
   is that full UT→local shift; `desantaraMin` is the intuitive offset from the IST
   meridian (82.5°E), i.e. how far local sits from IST. */
const IST_MERIDIAN = 82.5;
const localOffsetSec = (lonEast: number) => Math.round(lonEast * 240);
const desantaraMin = (lonEast: number) => (lonEast - IST_MERIDIAN) * 4;
/* Static-JSON filename suffix, matching the backend export: cubic+ΔT -> "",
   linear+ΔT -> "-linear", cubic no-ΔT -> "-nodt", linear no-ΔT -> "-linear-nodt". */
const dataSuffix = (interp: string, applyDt: boolean, trueBimba = false, topo = false) =>
  (interp === "linear" ? "-linear" : "") + (applyDt ? "" : "-nodt") + (trueBimba ? "-bimba" : "") + (topo ? "-topo" : "");

function shiftT(iso: string | null, sec: number): string | null {
  if (!iso || !sec) return iso;
  const d = new Date(iso + "Z");
  d.setUTCSeconds(d.getUTCSeconds() + sec);
  return d.toISOString().slice(0, 19);
}
/* Convert ONLY the reported start/madhya/mokṣa to local time; the math derivation
   (rows + interpolation) is left in UT so the "found in UTC, then add location" flow
   is visible. PataPanel adds the explicit UT→local conversion line from `offSec`. */
function shiftEvent(e: PataEvent, sec: number): PataEvent {
  if (!sec) return e;
  return { ...e, sparsha: shiftT(e.sparsha, sec), madhya: shiftT(e.madhya, sec)!, moksha: shiftT(e.moksha, sec) };
}
/* "+5h 13m 57s" style signed h/m/s from a second offset. */
function offLabel(sec: number): string {
  const sign = sec < 0 ? "−" : "+";
  const a = Math.abs(sec);
  const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = a % 60;
  return `${sign}${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

/* Render a luminary's krānti state in the requested "state → gola, ayana" form. */
const TREND_TE = { vardhamana: "వర్థమాన", kshiyamana: "క్షీయమాన" } as const;
const TREND_EN = { vardhamana: "Vardhamāna", kshiyamana: "Kṣīyamāna" } as const;
const GOLA2_TE = { Uttara: "ఉత్తర", Dakshina: "దక్షిణ" } as const;
const GOLA2_EN = { Uttara: "Uttara (N)", Dakshina: "Dakshina (S)" } as const;
const AYANA_TE = { Uttarayana: "ఉత్తరాయనం", Dakshinayana: "దక్షిణాయనం" } as const;
const AYANA_EN = { Uttarayana: "Uttarāyaṇa", Dakshinayana: "Dakṣiṇāyana" } as const;

function krantiText(s: KrantiState, te: boolean): string {
  return te
    ? `${TREND_TE[s.trend]} ${s.dhana ? "ధన" : "ఋణ"} క్రాంతి → ${GOLA2_TE[s.gola]} గోళం, ${AYANA_TE[s.ayana]}`
    : `${TREND_EN[s.trend]} ${s.dhana ? "Dhana" : "Ṛṇa"} Krānti → ${GOLA2_EN[s.gola]} gola, ${AYANA_EN[s.ayana]}`;
}

/* Plain-language derivation of a single pāta event — explains WHY it is the type it is. */
function explain(e: PataEvent, te: boolean): string {
  const baseLbl = e.base ? (te ? KIND_LABEL_TE[e.base] : KIND_LABEL[e.base]) : (te ? KIND_LABEL_TE[e.kind] : KIND_LABEL[e.kind]);
  const golaTe = (g?: string) => (g ? GOLA2_TE[g as "Uttara" | "Dakshina"] : "");
  const golaEn = (g?: string) => (g ? GOLA2_EN[g as "Uttara" | "Dakshina"] : "");
  const ayTe = (a?: string) => (a ? AYANA_TE[a as "Uttarayana" | "Dakshinayana"] : "");
  const ayEn = (a?: string) => (a ? AYANA_EN[a as "Uttarayana" | "Dakshinayana"] : "");
  const parts: string[] = [];

  if (e.kind === "pataabhava") {
    parts.push(te ? `ఈ స్థానంలో ${baseLbl} రావాల్సింది.` : `A ${baseLbl} was due at this slot.`);
    if (e.reason?.no_samya) {
      const mg = e.reason.min_gap ?? 0;
      parts.push(te
        ? `${baseLbl} విన్యాసం ఏర్పడింది (పాత వచ్చేలా కనిపిస్తుంది), కానీ రవి-చంద్ర క్రాంతులు సమానం కాలేదు (కనిష్ఠ అంతరం ${mg}″) — క్రాంతి సామ్యం జరగలేదు.`
        : `The ${baseLbl} config does form (a pāta seems imminent), but the Sun's and Moon's declinations never become equal (closest approach ${mg}″) — no krānti-sāmya.`);
      parts.push(te ? `కాబట్టి పాత లేదు — పాతాభావం.` : `So the pāta does not occur — పాతాభావం.`);
    } else {
      const cfg = e.reason?.config === "eka_eka"
        ? (te ? "ఏక గోళం + ఏక అయనం" : "eka-gola + eka-ayana")
        : (te ? "భిన్న గోళం + భిన్న అయనం" : "bhinna-gola + bhinna-ayana");
      parts.push(te ? `కానీ క్రాంతి సామ్యం వద్ద విన్యాసం ${cfg} — ఇది శుద్ధ పాత నియమాన్ని సంతృప్తిపరచదు.` : `But at the krānti-sāmya the configuration is ${cfg} — which satisfies neither pāta rule.`);
      parts.push(te
        ? `ఈ సమయంలో సూర్యుడే అయన సంధి (solstice — గరిష్ఠ క్రాంతి) వద్ద తన అయనం మారుస్తున్నాడు — కాబట్టి పాతాభావం (పాత లేదు).`
        : `And the Sun itself is at the solstice (its maximum declination), changing its own ayana — so the pāta is absent (పాతాభావం).`);
    }
  } else if (e.kind === "samanya") {
    parts.push(te ? `ఇది ${baseLbl}గా ప్రారంభమైంది.` : `It began as ${baseLbl}.`);
    if (e.reason?.field === "gola") {
      parts.push(te
        ? `కానీ ఘటన మధ్యలో చంద్రుడు భూమధ్యరేఖను దాటి గోళం ${golaTe(e.reason.from)} → ${golaTe(e.reason.to)} మారాడు — కాబట్టి సామాన్య ${baseLbl}.`
        : `But mid-event the Moon crossed the equator, gola ${golaEn(e.reason.from)} → ${golaEn(e.reason.to)} — so it is a Sāmānya ${baseLbl}.`);
    } else if (e.reason?.field === "ayana") {
      parts.push(te
        ? `కానీ ఘటన మధ్యలో చంద్రుని అయనం ${ayTe(e.reason.from)} → ${ayTe(e.reason.to)} మారింది — కాబట్టి సామాన్య ${baseLbl}.`
        : `But mid-event the Moon's ayana changed ${ayEn(e.reason.from)} → ${ayEn(e.reason.to)} — so it is a Sāmānya ${baseLbl}.`);
    } else {
      parts.push(te ? `ఘటన మధ్యలో గోళం/అయనం మారడంతో సామాన్య ${baseLbl} అయింది.` : `A body's gola/ayana changed mid-event, so Sāmānya ${baseLbl}.`);
    }
  } else {
    parts.push(te
      ? `ఇది ${baseLbl} పాత — ${GOLA_TE[e.gola] ?? e.gola}, రవి-చంద్ర అయనాల నియమం ఘటన అంతటా నిలిచింది.`
      : `This is a ${baseLbl} Pāta — ${e.gola}, with the Sun/Moon ayana rule holding through the whole event.`);
  }
  parts.push(te ? `క్రాంతి సామ్యం (మధ్య) ${fmt(e.madhya, te)} వద్ద.` : `Krānti-sāmya (madhya) at ${fmt(e.madhya, te)}.`);
  return parts.join(" ");
}

/* The expandable panel for one pāta: classification (వర్గీకరణ వివరణ) + worked math (గణిత వివరణ).
   Reused by the on-screen table's detail row AND the print-only PDF cards. */
function PataPanel({ e, te, offSec = 0, hideMathRows = false }: { e: PataEvent; te: boolean; offSec?: number; hideMathRows?: boolean }) {
  return (
    <>
      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--pg-accent)", marginBottom: "0.7rem", textTransform: "uppercase", letterSpacing: ".07em" }}>
        {te ? "వర్గీకరణ వివరణ" : "Classification"}
      </div>
      {e.sun && e.moon && (
        <div style={{ marginBottom: "0.8rem", fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: "0.28rem" }}>
          <div><strong style={{ color: "var(--pg-accent)" }}>రక్రామ్</strong> <span style={{ opacity: 0.6 }}>({te ? "రవి క్రాంతి" : "Sun"})</span>: {krantiText(e.sun, te)}</div>
          <div><strong style={{ color: "var(--pg-accent)" }}>చక్రామ్</strong> <span style={{ opacity: 0.6 }}>({te ? "చంద్ర క్రాంతి" : "Moon"})</span>: {krantiText(e.moon, te)}</div>
        </div>
      )}
      <div style={{ marginBottom: "0.8rem", fontSize: "0.85rem" }}>
        <span style={{ opacity: 0.7 }}>⇒ </span>
        <span style={{ display: "inline-block", padding: "0.1rem 0.5rem", borderRadius: 999, fontSize: "0.78rem", fontWeight: 600, color: KIND_COLOR[e.kind], border: `1px solid ${KIND_COLOR[e.kind]}`, whiteSpace: "nowrap" }}>
          {te ? KIND_LABEL_TE[e.kind] : KIND_LABEL[e.kind]}{(e.kind === "samanya" || e.kind === "pataabhava") && e.base ? ` ${te ? KIND_LABEL_TE[e.base] : KIND_LABEL[e.base]}` : ""}
        </span>
        {" — "}
        <span style={{ fontWeight: 600 }}>{PATA_TYPES.find((p) => p.kind === (e.base ?? e.kind))?.[te ? "teRule" : "enRule"]}</span>
        {e.kind === "samanya" && e.base_end && e.base_end !== e.base && (
          <span style={{ opacity: 0.85 }}>{" → "}{PATA_TYPES.find((p) => p.kind === e.base_end)?.[te ? "teRule" : "enRule"]}</span>
        )}
      </div>
      <div style={{ fontSize: "0.8rem", opacity: 0.82, lineHeight: 1.7 }}>
        {explain(e, te)}
      </div>
      {e.math && (() => {
        const M = e.math!;
        const bimba = M.bimba;
        const minDiff = Math.min(...M.rows.map((r) => r.diff));
        const cell: CSSProperties = { padding: "0.12rem 0.6rem 0.12rem 0", textAlign: "right", whiteSpace: "nowrap" };
        const mono: CSSProperties = { fontFamily: "monospace", fontSize: "0.76rem", opacity: 0.9 };
        const step: CSSProperties = { display: "flex", flexDirection: "column", gap: "0.12rem" };
        const offTxt = (t0: string, t1: string) => { const o = offMS(t0, t1); return te ? `${o.m} ని ${o.s} సె` : `${o.m}m ${o.s}s`; };
        const bimbaStr = "32′";
        return (
          <div style={{ marginTop: "0.95rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.75rem" }}>
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--pg-accent)", marginBottom: "0.6rem", textTransform: "uppercase", letterSpacing: ".07em" }}>
              {te ? "📐 గణిత వివరణ" : "📐 Mathematical derivation"}
            </div>
            {!hideMathRows && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", fontFamily: "monospace", fontSize: "0.76rem", marginBottom: "0.8rem" }}>
                <thead>
                  <tr style={{ opacity: 0.6 }}>
                    <th style={{ ...cell, textAlign: "left" }}>{te ? "సమయం" : "Time"}</th>
                    <th style={cell}>{te ? "రవి" : "Sun"}</th>
                    <th style={cell}>{te ? "చంద్ర" : "Moon"}</th>
                    <th style={cell}>{te ? "అంతరం" : "diff"}</th>
                  </tr>
                </thead>
                <tbody>
                  {M.rows.map((r, ri) => {
                    const bigMoon = Math.abs(r.moon) > Math.abs(r.sun);
                    const next = M.rows[ri + 1];
                    const flips = next && bigMoon !== (Math.abs(next.moon) > Math.abs(next.sun));
                    const big = { fontWeight: 700, color: "var(--pg-accent)" };
                    return (
                      <Fragment key={ri}>
                        <tr style={{ background: r.diff === minDiff ? "var(--pg-surface-2)" : "transparent" }}>
                          <td style={{ ...cell, textAlign: "left" }}>{hm(r.t)}</td>
                          <td style={{ ...cell, ...(!bigMoon ? big : {}) }}>{decDMS(r.sun)}</td>
                          <td style={{ ...cell, ...(bigMoon ? big : {}) }}>{decDMS(r.moon)}</td>
                          <td style={{ ...cell, fontWeight: r.diff === minDiff ? 700 : 400 }}>{dmsMag(r.diff)}</td>
                        </tr>
                        {flips && (
                          <tr>
                            <td colSpan={4} style={{ padding: "0.18rem 0", textAlign: "center", color: "var(--pg-accent)", fontWeight: 700, borderTop: "1px dashed var(--pg-accent)", borderBottom: "1px dashed var(--pg-accent)", letterSpacing: ".03em" }}>
                              ✕ {te ? "క్రాంతి సామ్యం (రవి = చంద్ర)" : "krānti-sāmya (Sun = Moon)"}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", fontSize: "0.8rem" }}>
              <div style={step}>
                <div style={{ fontWeight: 600 }}>{te ? "1 · స్పర్శ (ప్రారంభం)" : "1 · Sparśa (start)"}</div>
                <div style={mono}>{dmsMag(M.start.d0)} − {bimbaStr} = {dmsMag(M.start.d0 - bimba)}</div>
                <div style={mono}>{te ? "గంటకు మార్పు" : "per hour"}: {dmsMag(M.start.d0)} − {dmsMag(M.start.d1)} = {dmsMag(M.start.d0 - M.start.d1)}</div>
                <div style={mono}>{dmsMag(M.start.d0 - bimba)} ÷ {dmsMag(M.start.d0 - M.start.d1)} = {offTxt(M.start.t0, M.start.result)}</div>
                <div style={{ opacity: 0.9 }}>⇒ {te ? "స్పర్శ (UT)" : "sparśa (UT)"} = <strong>{fmt(M.start.result, te)}</strong></div>
              </div>
              {M.middle ? (
                <div style={step}>
                  <div style={{ fontWeight: 600 }}>{te ? "2 · మధ్య (క్రాంతి సామ్యం)" : "2 · Madhya (krānti-sāmya)"}</div>
                  <div style={mono}>{dmsMag(M.middle.d0)} + {dmsMag(M.middle.d1)} = {dmsMag(M.middle.d0 + M.middle.d1)}</div>
                  <div style={mono}>{dmsMag(M.middle.d0)} ÷ {dmsMag(M.middle.d0 + M.middle.d1)} = {offTxt(M.middle.t0, M.middle.result)}</div>
                  <div style={{ opacity: 0.9 }}>⇒ {te ? "మధ్య (UT)" : "madhya (UT)"} = <strong>{fmt(M.middle.result, te)}</strong></div>
                </div>
              ) : M.closest ? (
                <div style={step}>
                  <div style={{ fontWeight: 600 }}>{te ? "2 · కనిష్ఠ సామీప్యం" : "2 · Closest approach"}</div>
                  <div style={{ opacity: 0.9 }}>{te ? "అంతరం సున్నాకు చేరలేదు; కనిష్ఠం" : "diff never reaches 0; min"} {dmsMag(M.closest.diff)} {te ? "వద్ద" : "at"} <strong>{fmt(M.closest.t, te)}</strong></div>
                </div>
              ) : null}
              {M.stop && (
                <div style={step}>
                  <div style={{ fontWeight: 600 }}>{te ? "3 · మోక్షం (ముగింపు)" : "3 · Mokṣa (stop)"}</div>
                  <div style={mono}>{bimbaStr} − {dmsMag(M.stop.d0)} = {dmsMag(bimba - M.stop.d0)}</div>
                  <div style={mono}>{te ? "గంటకు మార్పు" : "per hour"}: {dmsMag(M.stop.d1)} − {dmsMag(M.stop.d0)} = {dmsMag(M.stop.d1 - M.stop.d0)}</div>
                  <div style={mono}>{dmsMag(bimba - M.stop.d0)} ÷ {dmsMag(M.stop.d1 - M.stop.d0)} = {offTxt(M.stop.t0, M.stop.result)}</div>
                  <div style={{ opacity: 0.9 }}>⇒ {te ? "మోక్షం (UT)" : "mokṣa (UT)"} = <strong>{fmt(M.stop.result, te)}</strong></div>
                </div>
              )}
              {!M.stop && e.moksha_no_data && (
                <div style={step}>
                  <div style={{ fontWeight: 600 }}>{te ? "3 · మోక్షం (ముగింపు)" : "3 · Mokṣa (stop)"}</div>
                  <div style={{ opacity: 0.9, color: "var(--pg-warn, #f5b301)" }}>⚠ {te ? "తర్వాతి రోజు డేటా అందుబాటులో లేదు" : "next-day data unavailable"} — {te ? "పాత పరిధి ముగియకముందే డేటా అయిపోయింది, కాబట్టి మోక్ష కాలాన్ని లెక్కించలేకపోయాం." : "data ran out before the window closed, so the mokṣa time could not be computed."}</div>
                </div>
              )}
              {offSec !== 0 && (() => {
                const dmin = (offSec - 19800) / 60; // minutes from the IST meridian
                const dLbl = `IST ${dmin >= 0 ? "+" : "−"}${Math.abs(dmin).toFixed(1)} ${te ? "ని" : "min"}`;
                const a = Math.abs(offSec);
                const offStr = `${offSec < 0 ? "−" : "+"}${Math.floor(a / 3600)}:${String(Math.floor((a % 3600) / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
                // one line per phase: UT time + location offset = local time
                const conv = (label: string, utIso: string | null) => utIso ? (
                  <div style={mono}>{label}: {fmt(utIso, te)} {offStr} = <strong>{fmt(shiftT(utIso, offSec), te)}</strong></div>
                ) : null;
                return (
                  <div style={{ ...step, borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.6rem" }}>
                    <div style={{ fontWeight: 600 }}>{te ? "4 · దేశాంతరం → స్థానిక కాలం" : "4 · Deśāntara → local time"}</div>
                    <div style={mono}>{te ? "ప్రదేశ కాలమండలం" : "location offset"}: UT {offLabel(offSec)} ({dLbl})</div>
                    {conv(te ? "స్పర్శ" : "sparśa", M.start.result)}
                    {M.middle && conv(te ? "మధ్య" : "madhya", M.middle.result)}
                    {M.stop && conv(te ? "మోక్షం" : "mokṣa", M.stop.result)}
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}
    </>
  );
}


/* Shared filter styling so every control group (Interp / Output / TT–UT / Location)
   looks identical and wraps cleanly — one full-width pill per group on phones. */
const FILTER_GROUP: CSSProperties = { display: "flex", alignItems: "center", gap: "0.4rem", background: "var(--pg-surface-2)", borderRadius: 14, padding: "0.3rem 0.7rem", flexWrap: "wrap" };
const FILTER_LABEL: CSSProperties = { fontSize: "0.72rem", opacity: 0.55, fontWeight: 600, whiteSpace: "nowrap", marginRight: "0.1rem" };
const filterPill = (active: boolean): CSSProperties => ({
  background: active ? "var(--accent-secondary)" : "transparent",
  color: active ? "var(--pg-on-accent)" : "var(--pg-ink)",
  border: "1px solid var(--accent-secondary)", borderRadius: 999,
  padding: "0.2rem 0.7rem", fontSize: "0.76rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
});

/* Declination source options — shared by the General-mode filter bar and the
   Author-review filter row, so both modes offer the same switch. */
type DecSource = "pos_pdf" | "ours_xlsx" | "horizons_xlsx" | "horizons_30min" | "horizons_1min";
const DEC_SOURCES: { id: DecSource; en: string; te: string; title: string }[] = [
  { id: "pos_pdf", en: "POS.OUT + Moon PDF", te: "POS.OUT + చంద్ర PDF", title: "Sun: POS.OUT (00:00 UT). Moon: apparent-geocentric RA/Dec PDF (00:00 TT)." },
  { id: "ours_xlsx", en: "Our Excel (derived)", te: "మా Excel (ఉత్పన్నం)", title: "Sun_Moon_Declination.xlsx — NOT an independent source: values match POS.OUT + Moon PDF to within ±0.18\" across a 100-date sample, consistent with rounding noise on the same underlying data. Treat as a reformatted copy of pos_pdf, not a cross-check." },
  { id: "horizons_xlsx", en: "Horizons (daily)", te: "Horizons (రోజువారీ)", title: "Horizons_ofdate_Sun_Moon.xlsx — JPL Horizons apparent of-date (00:00 UT)." },
  { id: "horizons_30min", en: "Horizons (30-min)", te: "Horizons (30-ని)", title: "Horizons_30min_Sun_Moon.xlsx — real 30-minute samples (UT), no interpolation." },
  { id: "horizons_1min", en: "Horizons (1-min)", te: "Horizons (1-ని)", title: "Horizons_1min_Sun_Moon.xlsx — real 1-minute samples (UT), no interpolation." },
];

/* Shared mode toggles, each its own pill group: output clock (IST vs local place),
   TT–UT (ΔT applied vs TT=UT), and bimba (fixed 32' vs the day's true disc sizes). */
function ModeToggles({ te, applyDt, setApplyDt, timeBase, setTimeBase, trueBimba, setTrueBimba, topo, setTopo }: {
  te: boolean;
  applyDt: boolean; setApplyDt: (v: boolean) => void;
  timeBase: "ist" | "local"; setTimeBase: (v: "ist" | "local") => void;
  trueBimba: boolean; setTrueBimba: (v: boolean) => void;
  topo: boolean; setTopo: (v: boolean) => void;
}) {
  return (
    <>
      <div style={FILTER_GROUP}>
        <span style={FILTER_LABEL}>{te ? "అవుట్‌పుట్" : "Output"}</span>
        <button type="button" onClick={() => setTimeBase("ist")} style={filterPill(timeBase === "ist")}
          title={te ? "IST (82.5°E, +5:30) — దేశాంతరం లేకుండా" : "IST (82.5°E, +5:30) — no deśāntara"}>IST</button>
        <button type="button" onClick={() => setTimeBase("local")} style={filterPill(timeBase === "local")}
          title={te ? "ఎంచుకున్న ప్రదేశ స్థానిక కాలం (దేశాంతరం)" : "selected place's local mean time (deśāntara)"}>{te ? "స్థానికం" : "Local"}</button>
      </div>
      <div style={FILTER_GROUP}>
        <span style={FILTER_LABEL} title={te ? "చంద్ర TT vs రవి UT — ΔT ≈ 71 సె" : "Moon TT vs Sun UT — ΔT ≈ 71 s"}>TT–UT</span>
        <button type="button" onClick={() => setApplyDt(true)} style={filterPill(applyDt)}
          title={te ? "ΔT సవరణ వర్తించు (భిన్నం, కచ్చితం)" : "apply ΔT (they differ — accurate)"}>{te ? "ΔT (71సె)" : "ΔT (71s)"}</button>
        <button type="button" onClick={() => setApplyDt(false)} style={filterPill(!applyDt)}
          title={te ? "TT, UT లను సమానంగా పరిగణించు" : "treat TT and UT as identical"}>TT=UT</button>
      </div>
      <div style={FILTER_GROUP}>
        <span style={FILTER_LABEL} title={te
          ? "స్పర్శ/మోక్ష సహన పరిమాణం — స్థిర 32′ లేదా ఆ రోజు నిజ రవి+చంద్ర బింబాలు"
          : "contact tolerance for sparśa/mokṣa — flat 32′ or the day's actual Sun+Moon discs"}>{te ? "బింబం" : "Bimba"}</span>
        <button type="button" onClick={() => setTrueBimba(false)} style={filterPill(!trueBimba)}
          title={te ? "సాంప్రదాయ స్థిర 32′ సహనం" : "traditional flat 32′ tolerance"}>32′</button>
        <button type="button" onClick={() => setTrueBimba(true)} style={filterPill(trueBimba)}
          title={te
            ? "ఆ రోజు నిజ బింబాలు: రవి అర్ధవ్యాసం + చంద్ర అర్ధవ్యాసం (JPL Horizons)"
            : "the day's true discs: Sun SD + Moon SD (JPL Horizons)"}>{te ? "నిజ బింబాలు" : "True discs"}</button>
      </div>
      <div style={FILTER_GROUP}>
        <span style={FILTER_LABEL} title={te
          ? "క్రాంతులు భూకేంద్రం నుండా, ఎంచుకున్న ప్రదేశం నుండి చూసినట్టా (చంద్ర లంబన ~1° వరకు)"
          : "declinations from Earth's center, or as seen from the selected place (lunar parallax up to ~1°)"}>{te ? "వీక్షకుడు" : "Observer"}</span>
        <button type="button" onClick={() => setTopo(false)} style={filterPill(!topo)}
          title={te ? "భూకేంద్ర క్రాంతులు — సాంప్రదాయ పద్ధతి, ఒకే ఘటన అందరికీ" : "geocentric declinations — the traditional convention, one instant for everyone"}>{te ? "భూకేంద్రం" : "Geocentric"}</button>
        <button type="button" onClick={() => setTopo(true)} style={filterPill(topo)}
          title={te
            ? "ఎంచుకున్న ప్రదేశం నుండి కనిపించే క్రాంతులు (లంబన సవరణ) — ఘటనలు ప్రదేశానికి మారతాయి"
            : "declinations as seen from the selected place (diurnal parallax) — event times vary by place"}>{te ? "భూపృష్ఠం" : "Topocentric"}</button>
      </div>
    </>
  );
}


/* ---- Author review workspace: 3 columns — raw daily | 3-day hourly | classification ---- */
function AuthorView({ events, series, te, selDate, setSelDate, verify, setVerify, interp, setInterp, decSource, setDecSource, locId, setLocId, offSec, applyDt, setApplyDt, timeBase, setTimeBase, trueBimba, setTrueBimba, topo, setTopo }: {
  events: PataEvent[];
  series: Series;
  te: boolean;
  selDate: string;
  setSelDate: (d: string) => void;
  verify: Record<number, Verdict>;
  setVerify: (fn: (v: Record<number, Verdict>) => Record<number, Verdict>) => void;
  interp: "cubic" | "linear";
  setInterp: (m: "cubic" | "linear") => void;
  decSource: DecSource;
  setDecSource: (s: DecSource) => void;
  locId: string;
  setLocId: (id: string) => void;
  offSec: number;
  applyDt: boolean;
  setApplyDt: (v: boolean) => void;
  timeBase: "ist" | "local";
  setTimeBase: (v: "ist" | "local") => void;
  trueBimba: boolean;
  setTrueBimba: (v: boolean) => void;
  topo: boolean;
  setTopo: (v: boolean) => void;
}) {
  // date -> that date's hourly rows
  const byDate = useMemo(() => {
    const m: Record<string, [string, number, number][]> = {};
    for (const row of series.hourly) (m[row[0].slice(0, 10)] ||= []).push(row);
    return m;
  }, [series]);

  const verifiedCount = events.filter((e) => verify[e.index]?.status === "verified").length;
  const setVerdict = (idx: number, patch: Partial<Verdict>) => {
    const merged = { ...verify[idx], ...patch };
    const nextVerdict: Verdict = { status: merged.status ?? "", note: merged.note ?? "" };
    setVerify((v) => ({ ...v, [idx]: nextVerdict }));
    // persist to the backend (best-effort); localStorage stays a cache / offline fallback
    if (PANCHANG_API_BASE) {
      fetch(`${PANCHANG_API_BASE}/api/v1/patas/verify/${idx}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextVerdict),
      }).catch(() => {});
    }
  };

  // events touching the selected date
  const dayEvents = (series.event_days[selDate] ?? [])
    .filter((r) => r.role === "madhya")
    .map((r) => events.find((e) => e.index === r.index))
    .filter(Boolean) as PataEvent[];
  const shownEvents = dayEvents.length ? dayEvents
    : (series.event_days[selDate] ?? []).map((r) => events.find((e) => e.index === r.index)).filter(Boolean) as PataEvent[];

  // 3-day hourly window (prev, current, next) for the middle panel
  const shift = (d: string, days: number) => {
    const dt = new Date(d + "T00:00:00Z"); dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  };
  // each day's constant per-hour step (daily motion ÷ 24) — shown on the day header
  const dailyByDate = useMemo(() => {
    const mp: Record<string, [number, number]> = {};
    for (const [d, , s, mo] of series.daily) mp[d] = [s, mo];
    return mp;
  }, [series]);
  const sd = (x: number) => (x >= 0 ? "+" : "−") + dmsMag(Math.abs(x));
  const dayRate = (d: string) => {
    const a = dailyByDate[d], b = dailyByDate[shift(d, 1)];
    return a && b ? { sun: (b[0] - a[0]) / 24, moon: (b[1] - a[1]) / 24 } : null;
  };
  const windowRows = selDate
    ? [shift(selDate, -1), selDate, shift(selDate, 1)].flatMap((d) => (byDate[d] ?? []).map((r) => ({ d, r })))
    : [];
  const cellTime = (iso: string) => iso.slice(11, 16);
  const minAbs = (arr: [string, number, number][]) => arr.length ? Math.min(...arr.map((r) => Math.abs(Math.abs(r[1]) - Math.abs(r[2])))) : 0;

  // "How it's calculated" popup — worked example from the selected day's Moon daily values
  const [infoOpen, setInfoOpen] = useState(false);
  const example = useMemo(() => {
    const idx = series.daily.findIndex((d) => d[0] === selDate);
    if (idx < 1 || idx + 2 >= series.daily.length) return null;
    const M = (k: number) => series.daily[k][3];               // Moon arcsec
    const P0 = M(idx - 1), P1 = M(idx), P2 = M(idx + 1), P3 = M(idx + 2);
    const lin = P1 + (P2 - P1) * 0.5;                            // 12:00 = halfway
    const cub = catmullJS(P0, P1, P2, P3, 0.5);
    const isReal = series.hourly_cutoff ? selDate <= series.hourly_cutoff : false;
    return {
      d0: series.daily[idx - 1][0], d1: series.daily[idx][0],
      d2: series.daily[idx + 1][0], d3: series.daily[idx + 2][0],
      P0, P1, P2, P3, lin, cub, diff: Math.abs(lin - cub), isReal,
    };
  }, [series, selDate]);

  // flex-basis 300px + wrap: 3 columns side-by-side on wide screens, gracefully
  // reflowing to 2 then 1 column as the viewport narrows (tablet / phone).
  const colStyle: CSSProperties = { flex: "1 1 300px", minWidth: 260, border: "1px solid var(--pg-border-soft)", borderRadius: "var(--pg-radius-sm, 10px)", background: "var(--pg-surface)", display: "flex", flexDirection: "column", maxHeight: "78vh" };
  const headStyle: CSSProperties = { padding: "0.55rem 0.8rem", borderBottom: "1px solid var(--pg-border-soft)", fontWeight: 700, fontSize: "0.8rem", color: "var(--pg-accent)", textTransform: "uppercase", letterSpacing: ".05em", position: "sticky", top: 0, background: "var(--pg-surface)" };
  const scrollStyle: CSSProperties = { overflowY: "auto", padding: "0.3rem 0" };

  return (
    <section className="glass-card" style={{ maxWidth: 1300, margin: "0 auto", width: "100%" }}>
      {/* Row 1 — verification progress */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.8rem", marginBottom: "0.7rem" }}>
        <strong style={{ fontSize: "0.85rem", whiteSpace: "nowrap" }}>{te ? "సరిచూసినవి" : "Verified"}: {verifiedCount} / {events.length}</strong>
        <div style={{ flex: "1 1 120px", height: 8, background: "var(--pg-surface-2)", borderRadius: 999, overflow: "hidden", minWidth: 100 }}>
          <div style={{ width: `${events.length ? (verifiedCount / events.length) * 100 : 0}%`, height: "100%", background: "var(--accent-secondary)" }} />
        </div>
        <button type="button" className="no-print" onClick={() => window.print()}
          title={te ? "సరిచూసిన పాతలను — వర్గీకరణ, గణితం, తీర్పు & గమనికలతో — PDF గా దింపుకోండి" : "Download reviewed pātas — classification, math, verdict & notes — as PDF"}
          style={{ background: "var(--accent-secondary)", color: "var(--pg-on-accent)", border: "none", borderRadius: 999, padding: "0.3rem 0.85rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
          ⬇ PDF
        </button>
        <button type="button" className="no-print" onClick={downloadAuthorReviewWord}
          title={te ? "సరిచూసిన పాతలను Word (.doc) గా దింపుకోండి" : "Download reviewed pātas as a Word (.doc) file"}
          style={{ background: "transparent", color: "var(--pg-ink)", border: "1px solid var(--accent-secondary)", borderRadius: 999, padding: "0.3rem 0.85rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
          ⬇ Word
        </button>
      </div>
      {/* Row 2 — grouped filter pills (each group is one wrap unit → stacks cleanly on phones) */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap", marginBottom: "0.9rem", paddingBottom: "0.85rem", borderBottom: "1px solid var(--pg-border-soft)" }}>
        <div style={FILTER_GROUP}>
          <span style={FILTER_LABEL}>{te ? "అంతర్వేశనం" : "Interp"}</span>
          {(["cubic", "linear"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setInterp(m)}
              title={m === "cubic" ? (te ? "వక్రం — ~1 నిమిషం కచ్చితత్వం" : "Curved — ~1 min accurate") : (te ? "సరళరేఖ — అయనాంతాల వద్ద తేడా" : "Linear — differs near solstices")}
              style={filterPill(interp === m)}>
              {m === "cubic" ? (te ? "వక్రం" : "Curved") : (te ? "సరళరేఖ" : "Linear")}
            </button>
          ))}
          <button type="button" onClick={() => setInfoOpen(true)}
            title={te ? "ఎలా లెక్కిస్తారు?" : "How is it calculated?"}
            style={{ background: "transparent", color: "var(--pg-accent)", border: "1px solid var(--pg-accent)", borderRadius: "50%", width: 22, height: 22, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", lineHeight: 1 }}>ⓘ</button>
        </div>
        <div style={FILTER_GROUP}>
          <span style={FILTER_LABEL}>{te ? "క్రాంతి మూలం" : "Source"}</span>
          {DEC_SOURCES.map((m) => (
            <button key={m.id} type="button" onClick={() => setDecSource(m.id)} title={m.title} style={filterPill(decSource === m.id)}>
              {te ? m.te : m.en}
            </button>
          ))}
        </div>
        <ModeToggles te={te} applyDt={applyDt} setApplyDt={setApplyDt} timeBase={timeBase} setTimeBase={setTimeBase} trueBimba={trueBimba} setTrueBimba={setTrueBimba} topo={topo} setTopo={setTopo} />
        <div style={{ ...FILTER_GROUP, opacity: timeBase === "ist" ? 0.5 : 1 }}>
          <span style={FILTER_LABEL}>{te ? "ప్రదేశం" : "Location"}</span>
          <select value={locId} onChange={(ev) => setLocId(ev.target.value)} disabled={timeBase === "ist"}
            style={{ background: "var(--pg-surface)", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 8, padding: "0.15rem 0.4rem", fontSize: "0.76rem", maxWidth: "60vw", opacity: timeBase === "ist" ? 0.5 : 1 }}>
            {PANCHANG_LOCATION_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span style={{ fontSize: "0.72rem", opacity: 0.55, whiteSpace: "nowrap" }} title={`UT ${offLabel(offSec)}`}>IST {(() => { const dm = (offSec - 19800) / 60; return `${dm >= 0 ? "+" : "−"}${Math.abs(dm).toFixed(1)}${te ? "ని" : "m"}`; })()}</span>
        </div>
      </div>

      {infoOpen && (
        <div onClick={() => setInfoOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: "var(--pg-surface)", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 12, maxWidth: 620, width: "100%", maxHeight: "85vh", overflowY: "auto", padding: "1.3rem 1.5rem", boxShadow: "0 12px 40px rgba(0,0,0,0.4)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem" }}>
              <strong style={{ fontSize: "1rem", color: "var(--pg-accent)" }}>
                {te ? "గంటవారీ విలువలు ఎలా లెక్కిస్తారు" : "How the hourly values are computed"}
              </strong>
              <button type="button" onClick={() => setInfoOpen(false)} style={{ background: "transparent", border: "none", color: "var(--pg-ink)", fontSize: "1.2rem", cursor: "pointer" }}>×</button>
            </div>
            <p style={{ fontSize: "0.82rem", opacity: 0.85, lineHeight: 1.7, marginBottom: "0.9rem" }}>
              {te
                ? "రోజువారీ డేటా (రోజుకు ఒక విలువ, 00:00 వద్ద — రవి POS.OUT, చంద్ర RA/Dec PDF) నుండి ప్రతి గంట విలువను అంచనా వేయడానికి రెండు పద్ధతులు:"
                : "Two ways to estimate each hour's value from the daily data (one value per day at 00:00 — Sun from POS.OUT, Moon from the RA/Dec PDF):"}
            </p>

            {/* Linear */}
            <div style={{ padding: "0.7rem 0.9rem", border: `1px solid ${interp === "linear" ? "var(--pg-accent)" : "var(--pg-border-soft)"}`, borderRadius: 8, marginBottom: "0.8rem" }}>
              <div style={{ fontWeight: 700, marginBottom: "0.3rem" }}>{te ? "సరళరేఖ (Linear)" : "Linear"}{interp === "linear" ? " ✓" : ""}</div>
              <div style={{ fontSize: "0.82rem", opacity: 0.85, lineHeight: 1.7 }}>
                {te ? "వరుస రెండు రోజుల విలువల మధ్య సరళరేఖ. గంట h వద్ద = రోజు1 + (రోజు2 − రోజు1) × (h/24). సులభం, కానీ చంద్ర క్రాంతి వక్రంగా ఉంటుంది కాబట్టి అయనాంతాల వద్ద క్రాంతి సామ్య సమయం ~1 గంట వరకు తప్పవచ్చు."
                  : "A straight line between two adjacent daily values. Value at hour h = day1 + (day2 − day1) × (h/24). Simple, but the Moon's declination is curved, so near the solstices the krānti-sāmya time can be off by up to ~1 hour."}
              </div>
            </div>

            {/* Curved */}
            <div style={{ padding: "0.7rem 0.9rem", border: `1px solid ${interp === "cubic" ? "var(--pg-accent)" : "var(--pg-border-soft)"}`, borderRadius: 8, marginBottom: "0.8rem" }}>
              <div style={{ fontWeight: 700, marginBottom: "0.3rem" }}>{te ? "వక్రం (Curved / Catmull-Rom cubic)" : "Curved (Catmull-Rom cubic)"}{interp === "cubic" ? " ✓" : ""}</div>
              <div style={{ fontSize: "0.82rem", opacity: 0.85, lineHeight: 1.7 }}>
                {te ? "చుట్టూ ఉన్న నాలుగు రోజుల విలువల (P₀,P₁,P₂,P₃) ద్వారా నునుపైన వక్రం. భిన్నం t (0..1) వద్ద: p(t) = ½[2P₁ + (−P₀+P₂)t + (2P₀−5P₁+4P₂−P₃)t² + (−P₀+3P₁−3P₂+P₃)t³]. చంద్రుని నిజ మార్గాన్ని అనుసరిస్తుంది — సూచన పట్టికతో ~1 నిమిషం లో సరిపోతుంది."
                  : "A smooth curve through the four surrounding daily values (P₀,P₁,P₂,P₃). At fraction t (0..1): p(t) = ½[2P₁ + (−P₀+P₂)t + (2P₀−5P₁+4P₂−P₃)t² + (−P₀+3P₁−3P₂+P₃)t³]. Follows the Moon's real arc — matches the reference to ~1 minute."}
              </div>
            </div>

            {/* Worked example from the selected day */}
            {example && example.isReal && (
              <div style={{ fontSize: "0.82rem", lineHeight: 1.7, background: "#22a06b22", border: "1px solid #22a06b", borderRadius: 8, padding: "0.7rem 0.9rem", marginBottom: "0.8rem" }}>
                {te
                  ? `⚑ ఎంచుకున్న రోజు (${example.d1}) కొలిచిన గంటవారీ డేటా పరిధిలో ఉంది (${series.hourly_cutoff} వరకు) — ఇక్కడ అంతర్వేశనం వాడరు, నిజ గంటవారీ విలువలే వాడతారు. క్రింది ఉదాహరణ ${series.hourly_cutoff} తర్వాతి తేదీలకు (అంతర్వేశన పరిధి) మాత్రమే వర్తిస్తుంది.`
                  : `⚑ The selected day (${example.d1}) is inside the measured hourly range (through ${series.hourly_cutoff}) — no interpolation is used here, the real hourly values are used directly. The example below applies only to dates after ${series.hourly_cutoff} (the interpolated range).`}
              </div>
            )}
            {example ? (
              <div style={{ fontSize: "0.8rem", fontFamily: "monospace", background: "var(--pg-surface-2)", borderRadius: 8, padding: "0.8rem", opacity: example.isReal ? 0.6 : 1 }}>
                <div style={{ fontFamily: "inherit", fontWeight: 700, marginBottom: "0.4rem" }}>{example.isReal ? (te ? "ఉదాహరణ (అంతర్వేశన పరిధికి)" : "Example (interpolated range)") : (te ? "ఉదాహరణ — చంద్ర క్రాంతి, మధ్యాహ్నం 12:00" : "Example — Moon declination at 12:00")} ({example.d1})</div>
                <div>P₀ ({example.d0}) = {decDMS(example.P0)}</div>
                <div>P₁ ({example.d1}) = {decDMS(example.P1)}</div>
                <div>P₂ ({example.d2}) = {decDMS(example.P2)}</div>
                <div>P₃ ({example.d3}) = {decDMS(example.P3)}</div>
                <div style={{ marginTop: "0.5rem" }}>{te ? "సరళరేఖ" : "Linear"} @12:00 = P₁+(P₂−P₁)×0.5 = <strong>{decDMS(example.lin)}</strong></div>
                <div>{te ? "వక్రం" : "Curved"} @12:00 = <strong style={{ color: "var(--pg-accent)" }}>{decDMS(example.cub)}</strong></div>
                <div style={{ marginTop: "0.4rem", opacity: 0.85 }}>{te ? "తేడా" : "difference"} = {dmsMag(example.diff)}</div>
              </div>
            ) : (
              <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>{te ? "ఉదాహరణ కోసం ఎడమవైపు ఒక రోజును ఎంచుకోండి." : "Pick a day on the left to see a worked example."}</div>
            )}
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: "0.8rem", alignItems: "stretch", flexWrap: "wrap" }}>
        {/* ---- Column 1: raw daily data ---- */}
        <div style={colStyle}>
          <div style={headStyle}>{te ? "ముడి డేటా (రోజువారీ)" : "Raw data (daily)"}</div>
          <div style={{ padding: "0.3rem 0.8rem 0", fontSize: "0.66rem", opacity: 0.6, lineHeight: 1.5 }}>
            {series.hourly_cutoff
              ? (te
                  ? `సమయం UT (UTC) లో. ${series.hourly_cutoff} వరకు: నిజ గంటవారీ డేటా. తర్వాత: రోజువారీ డేటా (00:00 UT). స్థానిక కాలం ఘటనల వద్ద మాత్రమే.`
                  : `Times in UT (UTC). Through ${series.hourly_cutoff}: real hourly data. After: day-wise data (00:00 UT). Local time applied only at the events.`)
              : (te
                  ? "సమయం UT (UTC) లో. మూలం: రవి — POS.OUT (00:00 UT), చంద్ర — RA/Dec PDF (00:00 TT). మధ్య గంటవారీ విలువలు అంతర్వేశనం. స్థానిక కాలం ఘటనల వద్ద మాత్రమే జోడిస్తాం."
                  : "Times in UT (UTC). Source: Sun — POS.OUT (00:00 UT), Moon — RA/Dec PDF (00:00 TT). In-between hourly values are interpolated. Local time is added only at the events.")}
          </div>
          <div style={scrollStyle}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "monospace", fontSize: "0.72rem" }}>
              <thead><tr style={{ opacity: 0.6 }}>
                <th style={{ textAlign: "left", padding: "0.12rem 0.5rem" }}>{te ? "తేదీ" : "Date"}</th>
                <th style={{ textAlign: "left", padding: "0.12rem 0.3rem" }}>{te ? "సమయం" : "Time"}</th>
                <th style={{ textAlign: "right", padding: "0.12rem 0.4rem" }}>{te ? "రవి" : "Sun"}</th>
                <th style={{ textAlign: "right", padding: "0.12rem 0.5rem" }}>{te ? "చంద్ర" : "Moon"}</th>
              </tr></thead>
              <tbody>
                {series.daily.map(([d, tm, s, m]) => {
                  const refs = series.event_days[d];
                  const sparsha = refs?.some((r) => r.role === "sparsha");
                  const kind = refs?.[0]?.kind;
                  const sel = d === selDate;
                  return (
                    <tr key={d} onClick={() => setSelDate(d)}
                      style={{ cursor: "pointer",
                        background: sel ? "var(--accent-secondary)" : refs ? `${KIND_COLOR[kind as PataKind]}22` : "transparent",
                        color: sel ? "var(--pg-on-accent)" : "inherit",
                        borderLeft: sparsha ? `3px solid ${KIND_COLOR[(kind as PataKind)]}` : "3px solid transparent" }}>
                      <td style={{ padding: "0.12rem 0.5rem", whiteSpace: "nowrap" }}>{d}</td>
                      <td style={{ padding: "0.12rem 0.3rem", opacity: 0.7 }}>{tm}</td>
                      <td style={{ padding: "0.12rem 0.4rem", textAlign: "right" }}>{decDMS(s)}</td>
                      <td style={{ padding: "0.12rem 0.5rem 0.12rem 0.4rem", textAlign: "right" }}>{decDMS(m)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ---- Column 2: 3-day hourly around the selected day ---- */}
        <div style={colStyle}>
          <div style={headStyle}>{te ? "గంటవారీ (ముందు/ఈ/తర్వాత రోజు)" : "Hourly (prev / this / next day)"}</div>
          <div style={scrollStyle}>
            {!selDate ? (
              <div style={{ padding: "1rem", opacity: 0.6, fontSize: "0.85rem" }}>{te ? "ఎడమవైపు ఒక రోజును ఎంచుకోండి." : "Pick a day on the left."}</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "monospace", fontSize: "0.72rem" }}>
                <thead><tr style={{ opacity: 0.6 }}>
                  <th style={{ textAlign: "left", padding: "0.12rem 0.5rem" }}>{te ? "సమయం" : "Time"}</th>
                  <th style={{ textAlign: "right", padding: "0.12rem 0.4rem" }}>{te ? "రవి" : "Sun"}</th>
                  <th style={{ textAlign: "right", padding: "0.12rem 0.4rem" }}>{te ? "చంద్ర" : "Moon"}</th>
                  <th style={{ textAlign: "right", padding: "0.12rem 0.5rem" }}>{te ? "అంతరం" : "diff"}</th>
                </tr></thead>
                <tbody>
                  {windowRows.map(({ d, r }, i) => {
                    const [iso, s, m] = r;
                    const bigMoon = Math.abs(m) > Math.abs(s);
                    const diff = Math.abs(Math.abs(s) - Math.abs(m));
                    const prev = windowRows[i - 1];
                    const dayStart = !prev || prev.d !== d;
                    const rt = dayStart ? dayRate(d) : null;
                    const gap = Math.abs(s) - Math.abs(m);
                    const nextRow = windowRows[i + 1];
                    const flips = nextRow && ((gap >= 0) !== ((Math.abs(nextRow.r[1]) - Math.abs(nextRow.r[2])) >= 0));
                    const big = { fontWeight: 700, color: "var(--pg-accent)" };
                    return (
                      <Fragment key={iso}>
                        {dayStart && (
                          <tr><td colSpan={4} style={{ padding: "0.25rem 0.5rem", fontWeight: 700, fontSize: "0.7rem", background: "var(--pg-surface-2)", opacity: d === selDate ? 1 : 0.6 }}>
                            {d}{d === selDate ? (te ? " (ఎంచుకున్నది)" : " (selected)") : ""}
                            {rt && <span style={{ fontWeight: 400, opacity: 0.75 }}> · {te ? "గంటకు" : "per hr"}: {te ? "రవి" : "Sun"} {sd(rt.sun)} · {te ? "చంద్ర" : "Moon"} {sd(rt.moon)}</span>}
                          </td></tr>
                        )}
                        <tr>
                          <td style={{ padding: "0.1rem 0.5rem" }}>{cellTime(iso)}</td>
                          <td style={{ padding: "0.1rem 0.4rem", textAlign: "right", ...(!bigMoon ? big : {}) }}>{decDMS(s)}</td>
                          <td style={{ padding: "0.1rem 0.4rem", textAlign: "right", ...(bigMoon ? big : {}) }}>{decDMS(m)}</td>
                          <td style={{ padding: "0.1rem 0.5rem", textAlign: "right" }}>{dmsMag(diff)}</td>
                        </tr>
                        {flips && (
                          <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--pg-accent)", fontWeight: 700, padding: "0.1rem", borderTop: "1px dashed var(--pg-accent)", borderBottom: "1px dashed var(--pg-accent)" }}>✕ {te ? "క్రాంతి సామ్యం (రవి = చంద్ర)" : "krānti-sāmya (Sun = Moon)"}</td></tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* ---- Column 3: classification + verification ---- */}
        <div style={colStyle}>
          <div style={headStyle}>{te ? "వర్గీకరణ & సరిచూత" : "Classification & verify"}</div>
          <div style={{ ...scrollStyle, padding: "0.6rem 0.8rem" }}>
            {shownEvents.length === 0 ? (
              <div style={{ opacity: 0.6, fontSize: "0.85rem" }}>{te ? "ఈ రోజున పాత ఘటన లేదు." : "No pāta event on this day."}</div>
            ) : shownEvents.map((e) => {
              const v = verify[e.index] ?? { status: "", note: "" };
              const btn = (st: Verdict["status"], label: string, col: string) => (
                <button type="button" onClick={() => setVerdict(e.index, { status: v.status === st ? "" : st })}
                  style={{ background: v.status === st ? col : "transparent", color: v.status === st ? "#fff" : "var(--pg-ink)", border: `1px solid ${col}`, borderRadius: 999, padding: "0.2rem 0.6rem", fontSize: "0.76rem", fontWeight: 600, cursor: "pointer" }}>{label}</button>
              );
              return (
                <div key={e.index} style={{ marginBottom: "1rem", paddingBottom: "0.8rem", borderBottom: "1px solid var(--pg-border-soft)" }}>
                  <div style={{ display: "flex", gap: "0.4rem", marginBottom: "0.6rem", flexWrap: "wrap" }}>
                    {btn("verified", te ? "✓ సరిచూసా" : "✓ Verified", "#22a06b")}
                    {btn("flag", te ? "⚠ తేడా" : "⚠ Discrepancy", "#e0902b")}
                  </div>
                  <PataPanel e={e} te={te} offSec={offSec} />
                  <textarea value={v.note ?? ""} onChange={(ev) => setVerdict(e.index, { note: ev.target.value })}
                    placeholder={te ? "గమనిక…" : "Note…"} rows={2}
                    style={{ width: "100%", marginTop: "0.6rem", background: "var(--pg-surface-2)", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 8, padding: "0.4rem", fontSize: "0.8rem", resize: "vertical" }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}


/* Author-review dossier → Word (.doc). Serializes the print-only .author-print
   sections (built by AuthorPrint), resolves theme CSS vars to concrete colours
   (Word has no custom-property support), and downloads one .doc with a page break
   between the three sections. */
function downloadAuthorReviewWord() {
  const root = document.querySelector(".author-print");
  const sections = root ? [...root.querySelectorAll(".author-print-section")] : [];
  if (!sections.length) return;
  const vars: Record<string, string> = {
    "var(--pg-accent)": "#1547d6", "var(--pg-ink)": "#111111", "var(--pg-on-accent)": "#ffffff",
    "var(--pg-surface)": "#ffffff", "var(--pg-surface-2)": "#f3f4f6", "var(--pg-surface-3)": "#f9fafb",
    "var(--pg-border)": "#cbd1d9", "var(--pg-border-soft)": "#e3e6ea", "var(--pg-warn, #f5b301)": "#f5b301",
  };
  const PB = '<br clear="all" style="mso-special-character:line-break;page-break-before:always">';
  let body = sections.map((s, i) => (i ? PB : "") + s.outerHTML).join("");
  for (const [k, v] of Object.entries(vars)) body = body.split(k).join(v);
  const css = `
    body { font-family: 'Nirmala UI','Noto Sans Telugu','Gautami',sans-serif; color:#111; font-size:10pt; }
    .author-print-h { font-size:13pt; color:#1547d6; margin:0 0 8px; }
    .author-print-eh { font-weight:700; border-bottom:1px solid #cbd1d9; padding-bottom:3px; margin:12px 0 4px; }
    .author-print-times span { margin-right:18px; }
    table { border-collapse: collapse; width:100%; }
    th { background:#f3f4f6; border-bottom:1px solid #999; padding:1px 6px; }
    td { padding:1px 6px; }`;
  const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;
  const blob = new Blob(["﻿", html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "patas-review.doc";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


/* Print-only Author-review dossier (used by window.print() from the Author view).
   The three review columns flattened into one flowing document:
     1 · the full raw daily table (continuous flow),
     2 · the 3-day hourly window, event by event,
     3 · the classification + verdict, event by event.
   series is UT; the per-event madhya day comes from series.event_days (also UT). */
function AuthorPrint({ events, series, verify, te, offSec }: {
  events: PataEvent[];
  series: Series;
  verify: Record<number, Verdict>;
  te: boolean;
  offSec: number;
}) {
  const byDate: Record<string, [string, number, number][]> = {};
  for (const row of series.hourly) (byDate[row[0].slice(0, 10)] ||= []).push(row);
  const utDayByIndex: Record<number, string> = {};
  for (const [day, refs] of Object.entries(series.event_days))
    for (const r of refs) if (r.role === "madhya") utDayByIndex[r.index] = day;
  const shiftDay = (d: string, n: number) => {
    const dt = new Date(d + "T00:00:00Z"); dt.setUTCDate(dt.getUTCDate() + n);
    return dt.toISOString().slice(0, 10);
  };
  const kindLabel = (e: PataEvent) =>
    (te ? KIND_LABEL_TE[e.kind] : KIND_LABEL[e.kind]) +
    ((e.kind === "samanya" || e.kind === "pataabhava") && e.base ? ` ${te ? KIND_LABEL_TE[e.base] : KIND_LABEL[e.base]}` : "");
  const utNote = te ? "సమయం UT (UTC)" : "Times in UT (UTC)";
  const cL: CSSProperties = { textAlign: "left", padding: "1px 6px", fontFamily: "monospace", fontSize: "0.7rem" };
  const cR: CSSProperties = { textAlign: "right", padding: "1px 6px", fontFamily: "monospace", fontSize: "0.7rem" };
  const sub: CSSProperties = { fontSize: "0.7rem", opacity: 0.6, margin: "0 0 3mm" };
  // each day's constant per-hour step (daily motion ÷ 24, Linear mode) — shown on the day header
  const dailyByDate: Record<string, [number, number]> = {};
  for (const [d, , s, m] of series.daily) dailyByDate[d] = [s, m];
  const sd = (x: number) => (x >= 0 ? "+" : "−") + dmsMag(Math.abs(x));
  const dayRate = (d: string) => {
    const a = dailyByDate[d], b = dailyByDate[shiftDay(d, 1)];
    return a && b ? { sun: (b[0] - a[0]) / 24, moon: (b[1] - a[1]) / 24 } : null;
  };
  // dates whose madhya (krānti-sāmya) falls on them — highlighted in the raw-daily table
  const madhyaByDay: Record<string, { kind: PataKind; index: number }> = {};
  for (const [d, refs] of Object.entries(series.event_days)) {
    const md = refs.find((r) => r.role === "madhya");
    if (md) madhyaByDay[d] = { kind: md.kind, index: md.index };
  }

  return (
    <div className="author-print" aria-hidden>
      {/* 1 · Raw daily data — complete, in a flow */}
      <section className="author-print-section">
        <h2 className="author-print-h">{te ? "ముడి డేటా (రోజువారీ) — అన్ని రోజులు" : "Raw data (daily) — all days"}</h2>
        <div style={sub}>{utNote}</div>
        <table className="author-print-table">
          <thead><tr>
            <th style={{ textAlign: "left" }}>{te ? "తేదీ" : "Date"}</th>
            <th style={{ textAlign: "left" }}>{te ? "సమయం" : "Time"}</th>
            <th>{te ? "రవి" : "Sun"}</th>
            <th>{te ? "చంద్ర" : "Moon"}</th>
          </tr></thead>
          <tbody>
            {series.daily.map(([d, tm, s, m]) => {
              const ev = madhyaByDay[d];
              return (
                <tr key={d} style={ev ? { background: `${KIND_COLOR[ev.kind]}40` } : undefined}>
                  <td style={ev ? { ...cL, fontWeight: 700, borderLeft: `3px solid ${KIND_COLOR[ev.kind]}` } : cL}>
                    {d}{ev ? <span style={{ color: KIND_COLOR[ev.kind], fontWeight: 700 }}>{"  ✕ #"}{ev.index} {te ? KIND_LABEL_TE[ev.kind] : KIND_LABEL[ev.kind]}</span> : null}
                  </td>
                  <td style={cL}>{tm}</td>
                  <td style={cR}>{decDMS(s)}</td><td style={cR}>{decDMS(m)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Event by event: each event's hourly window + its classification & verdict together */}
      {events.map((e, i) => {
        const day = utDayByIndex[e.index];
        const fullRows = day ? [shiftDay(day, -1), day, shiftDay(day, 1)].flatMap((d) => (byDate[d] ?? []).map((r) => ({ d, r }))) : [];
        // focused window: only the hours within ±WINDOW_H of the madhya (no full day)
        const madhyaMs = new Date((shiftT(e.madhya, -offSec) ?? e.madhya) + "Z").getTime();
        const WINDOW_H = 6;
        const win = fullRows.filter(({ r }) => Math.abs(new Date(r[0] + "Z").getTime() - madhyaMs) <= WINDOW_H * 3600e3);
        const v = verify[e.index];
        const label = v?.status === "verified" ? (te ? "✓ సరిచూసా" : "✓ Verified") : v?.status === "flag" ? (te ? "⚠ తేడా" : "⚠ Discrepancy") : "";
        const col = v?.status === "verified" ? "#22a06b" : v?.status === "flag" ? "#e0902b" : "#888";
        return (
          <section key={e.index} className="author-print-section">
            <h2 className="author-print-h">#{i + 1} · <span style={{ color: KIND_COLOR[e.kind] }}>{kindLabel(e)}</span> · {fmt(e.madhya, te)}</h2>
            <div className="author-print-times">
              <span>{te ? "ప్రారంభం" : "Start"}: <strong>{fmt(e.sparsha, te)}</strong></span>
              <span>{te ? "మధ్య" : "Madhya"}: <strong>{fmt(e.madhya, te)}</strong></span>
              <span>{te ? "అంత్యం" : "End"}: <strong>{e.moksha_no_data ? "⚠" : fmt(e.moksha, te)}</strong></span>
            </div>

            {/* hourly window — focused around the madhya (±6 h); each day header carries that day's per-hour step */}
            <div className="author-print-eh">{te ? "గంటవారీ — మధ్యం చుట్టూ ±6 గం · UT (రోజు శీర్షికలో ఆ రోజు గంట మార్పు)" : "Hourly — ±6 h around madhya · UT (day header shows that day's per-hour step)"}</div>
            <table className="author-print-table">
              <thead><tr>
                <th style={{ textAlign: "left" }}>{te ? "సమయం" : "Time"}</th>
                <th>{te ? "రవి" : "Sun"}</th><th>{te ? "చంద్ర" : "Moon"}</th><th>{te ? "అంతరం" : "diff"}</th>
              </tr></thead>
              <tbody>
                {win.map(({ d, r }, wi) => {
                  const [iso, s, m] = r;
                  const diff = Math.abs(Math.abs(s) - Math.abs(m));
                  const bigMoon = Math.abs(m) > Math.abs(s);   // bold the larger declination of the two
                  const big = { fontWeight: 700, color: "#1547d6" };
                  const dayStart = wi === 0 || win[wi - 1].d !== d;
                  const rt = dayStart ? dayRate(d) : null;
                  const gap = Math.abs(s) - Math.abs(m);
                  const nx = win[wi + 1];
                  const flips = nx && ((gap >= 0) !== ((Math.abs(nx.r[1]) - Math.abs(nx.r[2])) >= 0));
                  return (
                    <Fragment key={iso}>
                      {dayStart && (
                        <tr><td colSpan={4} style={{ padding: "2px 6px", fontWeight: 700, background: "#eef" }}>
                          {d}{d === day ? (te ? " (మధ్య రోజు)" : " (madhya day)") : ""}
                          {rt && <span style={{ fontWeight: 400, opacity: 0.85 }}>{"  ·  "}{te ? "గంటకు" : "per hr"}: {te ? "రవి" : "Sun"} {sd(rt.sun)} · {te ? "చంద్ర" : "Moon"} {sd(rt.moon)}</span>}
                        </td></tr>
                      )}
                      <tr>
                        <td style={cL}>{iso.slice(11, 16)}</td>
                        <td style={{ ...cR, ...(!bigMoon ? big : {}) }}>{decDMS(s)}</td><td style={{ ...cR, ...(bigMoon ? big : {}) }}>{decDMS(m)}</td><td style={cR}>{dmsMag(diff)}</td>
                      </tr>
                      {flips && <tr><td colSpan={4} style={{ textAlign: "center", fontWeight: 700, color: "#1547d6", borderTop: "1px dashed #1547d6", borderBottom: "1px dashed #1547d6", padding: "1px" }}>✕ {te ? "క్రాంతి సామ్యం (రవి = చంద్ర)" : "krānti-sāmya (Sun = Moon)"}</td></tr>}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>

            {/* classification + verdict */}
            <div className="author-print-eh" style={{ marginTop: "5mm" }}>{te ? "వర్గీకరణ & సరిచూత" : "Classification & review"}</div>
            <PataPanel e={e} te={te} offSec={offSec} hideMathRows />
            {v && (v.status || v.note) && (
              <div style={{ marginTop: "0.5rem", paddingTop: "0.4rem", borderTop: "1px solid #e3e6ea" }}>
                {label && <div style={{ fontWeight: 700, color: col }}>{label}</div>}
                {v.note && <div style={{ whiteSpace: "pre-wrap", fontSize: "0.85rem" }}>{te ? "గమనిక" : "Note"}: {v.note}</div>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}


import { Suspense } from "react";

export default function PatasPage() {
  return (
    <Suspense>
      <PatasPageContent />
    </Suspense>
  );
}

function PatasPageContent() {
  const te = useLocale() === "te";
  const t = useTranslations("Patas");
  const [data, setData] = useState<PataResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // filter / interp / date range are seeded from the URL so they survive a locale
  // switch (which remounts the page) and are shareable. The other toggles below
  // (dt, timebase, bimba, topo, source) already persist via localStorage.
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState<"all" | PataKind>(() => {
    const k = searchParams.get("kind");
    return k === "vyatipata" || k === "vaidhriti" || k === "samanya" || k === "pataabhava" ? k : "all";
  });
  const [interp, setInterp] = useState<"cubic" | "linear">(() =>
    searchParams.get("interp") === "cubic" ? "cubic" : "linear",
  );
  const [decSource, setDecSource] = useState<DecSource>("pos_pdf");
  const [applyDt, setApplyDt] = useState(false);          // default: treat TT = UT
  const [timeBase, setTimeBase] = useState<"ist" | "local">("ist"); // default: IST output
  const [trueBimba, setTrueBimba] = useState(false);      // default: flat 32' tolerance
  const [topo, setTopo] = useState(false);                // default: geocentric observer
  const [fromDate, setFromDate] = useState(() => searchParams.get("from") || "");
  const [toDate, setToDate] = useState(() => searchParams.get("to") || "");
  const [locId, setLocId] = usePanchangLocationId();   // shared across all tabs
  const [authorMode, setAuthorMode] = useState(false);
  const [series, setSeries] = useState<Series | null>(null);
  const [seriesErr, setSeriesErr] = useState<string | null>(null);
  const [selDate, setSelDate] = useState("");
  const [verify, setVerify] = useState<Record<number, Verdict>>({});
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const [showGloss, setShowGloss] = useState(false);

  // Mirror filter/interp/date-range into the URL (no navigation) — non-defaults only.
  useUrlFilterSync({
    kind: filter === "all" ? null : filter,
    interp: interp === "linear" ? null : interp,
    from: fromDate,
    to: toDate,
  });

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the loading state for the fetch this effect kicks off
    setLoading(true);
    // Prefer the live backend (local dev / when an API is configured); fall back to
    // the pre-rendered static JSON in /public (so the page works on Vercel with no backend).
    const load = async (): Promise<PataResponse> => {
      if (PANCHANG_API_BASE) {
        try {
          // topocentric events depend on the observer -> pass the selected place
          const p = PANCHANG_LOCATION_PRESETS.find((x) => x.id === locId) ?? PANCHANG_LOCATION_PRESETS[0];
          const obs = topo ? `&topo=1&lat=${p.lat}&lon=${p.lon}` : "";
          const r = await fetch(`${PANCHANG_API_BASE}/api/v1/patas?interp=${interp}&dt=${applyDt ? 1 : 0}&bimba=${trueBimba ? 1 : 0}&source=${decSource}${obs}`);
          if (r.ok) return (await r.json()) as PataResponse;
        } catch {
          /* backend unreachable — use the static export (pos_pdf only, see below) */
        }
      }
      // Pre-rendered static JSON only exists for the pos_pdf source; other sources
      // require the live backend.
      if (decSource !== "pos_pdf") throw new Error(`backend unavailable for source=${decSource} (no static export)`);
      const file = `/patas${dataSuffix(interp, applyDt, trueBimba, topo)}.json`;
      const s = await fetch(file);
      if (!s.ok) throw new Error(`static ${file} ${s.status}`);
      return (await s.json()) as PataResponse;
    };
    load()
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // locId only matters while topocentric (geocentric events are place-independent)
  }, [interp, decSource, applyDt, trueBimba, topo, topo ? locId : ""]);

  const loc = PANCHANG_LOCATION_PRESETS.find((p) => p.id === locId) ?? PANCHANG_LOCATION_PRESETS[0];
  // IST output = fixed 82.5°E meridian (+5:30); local output = deśāntara for the place.
  const offSec = timeBase === "ist" ? 19800 : localOffsetSec(loc.lon);
  const dMin = timeBase === "ist" ? 0 : desantaraMin(loc.lon);
  // Plain derivation (not useMemo): offSec is recomputed each render from loc.lon, so the
  // React Compiler can't prove it's a stable memo dependency — let the compiler's own
  // auto-memoization handle this instead of a manual useMemo it can't preserve.
  const displayEvents = (data?.events ?? []).map((e) => shiftEvent(e, offSec));

  // displayEvents is a fresh array every render (see above), so memoizing anything
  // downstream of it buys nothing — plain derivations, same as displayEvents itself.
  const rangeEvents = displayEvents.filter((e) => {
    const d = e.madhya.slice(0, 10);
    return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  });

  const counts = { vyatipata: 0, vaidhriti: 0, samanya: 0, pataabhava: 0 };
  rangeEvents.forEach((e) => (counts[e.kind] += 1));

  const rows = filter === "all" ? rangeEvents : rangeEvents.filter((e) => e.kind === filter);

  // Author-mode verification status <-> localStorage. Load once on mount; only start
  // persisting AFTER the load so the initial empty state can't clobber saved verdicts.
  const verifyLoaded = useRef(false);
  useEffect(() => {
    let cancelled = false;
    // Prefer the backend (shared, persisted verdicts); fall back to the localStorage cache offline.
    (async () => {
      if (PANCHANG_API_BASE) {
        try {
          const r = await fetch(`${PANCHANG_API_BASE}/api/v1/patas/verify`);
          if (r.ok) { const j = await r.json(); if (!cancelled) { setVerify(j); verifyLoaded.current = true; } return; }
        } catch { /* backend unreachable — use the cache */ }
      }
      try { const raw = localStorage.getItem("pata-verify"); if (raw && !cancelled) setVerify(JSON.parse(raw)); } catch { /* ignore */ }
      verifyLoaded.current = true;
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!verifyLoaded.current) return;
    try { localStorage.setItem("pata-verify", JSON.stringify(verify)); } catch { /* ignore */ }
  }, [verify]);

  // location is shared across tabs via usePanchangLocationId (localStorage "pg-location")

  // ΔT mode + output time base <-> localStorage — one-time client hydration, must run
  // post-mount since localStorage isn't available during render/SSR.
  useEffect(() => {
    try {
      /* eslint-disable react-hooks/set-state-in-effect */
      const d = localStorage.getItem("pata-dt"); if (d != null) setApplyDt(d !== "0");
      const b = localStorage.getItem("pata-timebase"); if (b === "ist" || b === "local") setTimeBase(b);
      const tb = localStorage.getItem("pata-bimba"); if (tb != null) setTrueBimba(tb === "1");
      const tp = localStorage.getItem("pata-topo"); if (tp != null) setTopo(tp === "1");
      const ds = localStorage.getItem("pata-source");
      if (ds === "pos_pdf" || ds === "ours_xlsx" || ds === "horizons_xlsx" || ds === "horizons_30min" || ds === "horizons_1min") setDecSource(ds);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("pata-dt", applyDt ? "1" : "0"); } catch { /* ignore */ }
  }, [applyDt]);
  useEffect(() => {
    try { localStorage.setItem("pata-source", decSource); } catch { /* ignore */ }
  }, [decSource]);
  useEffect(() => {
    try { localStorage.setItem("pata-timebase", timeBase); } catch { /* ignore */ }
  }, [timeBase]);
  useEffect(() => {
    try { localStorage.setItem("pata-bimba", trueBimba ? "1" : "0"); } catch { /* ignore */ }
  }, [trueBimba]);
  useEffect(() => {
    try { localStorage.setItem("pata-topo", topo ? "1" : "0"); } catch { /* ignore */ }
  }, [topo]);

  // the raw series depends on interp + source + ΔT + bimba + observer; drop it so it re-loads for the new mode
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberately invalidates cached series so the next effect re-fetches
    setSeries(null);
  }, [interp, decSource, applyDt, trueBimba, topo, topo ? locId : ""]);

  // lazily load the raw daily+hourly series only when Author mode is opened
  useEffect(() => {
    if (!authorMode || series) return;
    let cancelled = false;
    const load = async (): Promise<Series> => {
      if (PANCHANG_API_BASE) {
        try {
          const p = PANCHANG_LOCATION_PRESETS.find((x) => x.id === locId) ?? PANCHANG_LOCATION_PRESETS[0];
          const obs = topo ? `&topo=1&lat=${p.lat}&lon=${p.lon}` : "";
          const r = await fetch(`${PANCHANG_API_BASE}/api/v1/patas/series?interp=${interp}&dt=${applyDt ? 1 : 0}&bimba=${trueBimba ? 1 : 0}&source=${decSource}${obs}`);
          if (r.ok) return (await r.json()) as Series;
        } catch { /* fall back to static */ }
      }
      if (decSource !== "pos_pdf") throw new Error(`backend unavailable for source=${decSource} (no static export)`);
      const f = `/patas-series${dataSuffix(interp, applyDt, trueBimba, topo)}.json`;
      const s = await fetch(f);
      if (!s.ok) throw new Error(`${f} ${s.status}`);
      return (await s.json()) as Series;
    };
    load().then((s) => { if (!cancelled) { setSeries(s); setSeriesErr(null); } })
          .catch((e) => { if (!cancelled) setSeriesErr(String(e)); });
    return () => { cancelled = true; };
  }, [authorMode, series, interp, decSource, applyDt, trueBimba, topo, topo ? locId : ""]);

  // default the selected day to the first (filtered) event's madhya day
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time default selection once data is ready
    if (authorMode && series && !selDate && rows.length) setSelDate(rows[0].madhya.slice(0, 10));
  }, [authorMode, series, selDate, rows]);

  // Open the browser's print dialog (Save as PDF). The print-only .print-cards
  // (one bordered card per pāta) are always rendered; print CSS shows just those.
  const downloadPdf = () => window.print();

  // Export the same cards as a Word document (.doc). Word opens HTML, renders Telugu
  // via system fonts, and honours page-break-after for one pāta per page. CSS custom
  // properties aren't supported by Word, so we resolve them to concrete colours.
  const downloadWord = () => {
    const cards = [...document.querySelectorAll(".print-card")];
    if (!cards.length) return;
    const vars: Record<string, string> = {
      "var(--pg-accent)": "#1547d6", "var(--pg-ink)": "#111111",
      "var(--pg-on-accent)": "#ffffff", "var(--pg-surface)": "#ffffff",
      "var(--pg-surface-2)": "#f3f4f6", "var(--pg-surface-3)": "#f9fafb",
      "var(--pg-border)": "#cbd1d9", "var(--pg-border-soft)": "#e3e6ea",
    };
    // One pāta per page: Word reliably breaks on the MSO line-break element placed
    // BETWEEN cards (CSS page-break on a div is often ignored by Word).
    const PB = '<br clear="all" style="mso-special-character:line-break;page-break-before:always">';
    let body = cards.map((c, i) => (i ? PB : "") + c.innerHTML).join("");
    for (const [k, v] of Object.entries(vars)) body = body.split(k).join(v);
    const css = `
      body { font-family: 'Nirmala UI','Noto Sans Telugu','Gautami',sans-serif; color:#111; font-size:11pt; }
      div.print-card-box { border:1px solid #c2c7cf; padding:14px; }
      .print-card-head { font-size:13pt; margin-bottom:6px; }
      .print-card-times { font-size:10pt; padding-bottom:6px; margin-bottom:6px; border-bottom:1px solid #e3e6ea; }
      .print-card-times span { margin-right:20px; }
      .print-pageno { text-align:right; margin-top:14px; font-size:9pt; color:#555; }
      table { border-collapse: collapse; }`;
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;
    const blob = new Blob(["﻿", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "patas.doc";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="astronomy"
        activeKey="patas"
        titleTe="క్రాంతి-సామ్య పాతాలు (Pāta)"
        titleEn="Krānti-Sāmya Pātas"
        subtitleTe="వ్యతీపాత, వైధృతి పాత కాల నిర్ణయం — సూర్య-చంద్రుల సమాన క్రాంతి సంపర్క విశ్లేషణ"
        subtitleEn="Vyatīpāta & Vaidhṛti solar-lunar declination equality detection and verification"
        actions={
          <div style={{ display: "inline-flex", gap: "0.4rem", border: "1px solid var(--pg-border)", borderRadius: 999, padding: "0.2rem", background: "var(--pg-surface-2)" }}>
            {([["general", te ? "సాధారణ వీక్షణ" : "General"], ["author", te ? "రచయిత సరిచూత" : "Author review"]] as const).map(([m, lbl]) => {
              const active = (m === "author") === authorMode;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAuthorMode(m === "author")}
                  style={{
                    background: active ? "var(--pg-accent)" : "transparent",
                    color: active ? "#ffffff" : "var(--pg-ink)",
                    border: "none",
                    borderRadius: 999,
                    padding: "0.35rem 0.95rem",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        }
      />

      <main className="pg-page-shell">

        {loading && <p style={{ textAlign: "center", opacity: 0.7 }}>{t("loading")}</p>}

        {error && (
          <section className="glass-card" style={{ maxWidth: 700, margin: "0 auto", borderColor: "rgba(248,113,113,0.4)" }}>
            <div className="card-header">
              <div className="planet-id">{t("errorHeading")}</div>
            </div>
            <p style={{ opacity: 0.8 }}>
              {t.rich("errorBody", {
                error,
                base: PANCHANG_API_BASE || t("sameOrigin"),
                code: (chunks) => <code>{chunks}</code>,
              })}
            </p>
          </section>
        )}

        {data && !error && authorMode && (
          series ? (
            <AuthorView events={rows} series={series} te={te} selDate={selDate} setSelDate={setSelDate} verify={verify} setVerify={setVerify} interp={interp} setInterp={setInterp} decSource={decSource} setDecSource={setDecSource} locId={locId} setLocId={setLocId} offSec={offSec} applyDt={applyDt} setApplyDt={setApplyDt} timeBase={timeBase} setTimeBase={setTimeBase} trueBimba={trueBimba} setTrueBimba={setTrueBimba} topo={topo} setTopo={setTopo} />
          ) : (
            <p style={{ textAlign: "center", opacity: 0.7 }}>{seriesErr ? `${te ? "డేటా లోడ్ కాలేదు" : "Could not load series"}: ${seriesErr}` : (te ? "ముడి డేటా లోడ్ అవుతోంది…" : "Loading raw data…")}</p>
          )
        )}

        {data && !error && !authorMode && (
          <>
            {/* Krānti (declination) glossary */}
            <section className="glass-card" style={{ maxWidth: 1000, margin: "0 auto 1.5rem", width: "100%" }}>
              <div className="card-header" style={{ cursor: "pointer", marginBottom: showGloss ? undefined : 0, paddingBottom: showGloss ? undefined : 0, borderBottom: showGloss ? undefined : "none" }} onClick={() => setShowGloss((v) => !v)}>
                <div className="planet-id">{te ? "పాతాల వివరణ — పదాలు, నియమాలు & గణితం" : "About Pātas — terms, rules & method"}</div>
                <span style={{ fontSize: "0.9rem", opacity: 0.6 }}>{showGloss ? "▾" : "▸"}</span>
              </div>
              {showGloss && (
                <>
                  {/* 🌌 Krānti — motion rules: terms + the four combined states */}
                  <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--pg-ink)", marginBottom: "0.7rem" }}>🌌 {te ? "క్రాంతి – చలన నియమాలు" : "Krānti — Motion Rules"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "0.55rem 1.6rem", fontSize: "0.88rem", lineHeight: 1.6 }}>
                    {KRANTI_TERMS.map((k, i) => (
                      <div key={i}>
                        <strong style={{ color: "var(--pg-accent)" }}>{te ? k.te : k.en}</strong>
                        {!te && <span style={{ opacity: 0.5 }}> ({k.te})</span>}
                        {" — "}
                        <span style={{ opacity: 0.85 }}>{te ? k.teDesc : k.enDesc}</span>
                      </div>
                    ))}
                  </div>
                  <div className="transit-event-table-wrap" style={{ marginTop: "1.1rem" }}>
                    <table className="transit-event-table">
                      <thead>
                        <tr>
                          <th>{te ? "క్రాంతి స్థితి" : "Krānti state"}</th>
                          <th>{te ? "గోళం" : "Hemisphere"}</th>
                          <th>{te ? "అయనం" : "Ayana"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {KRANTI_STATES.map((s, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{te ? s.te : `${s.en} (${s.te})`}</td>
                            <td>{te ? s.golaTe : s.golaEn}</td>
                            <td>{te ? s.ayanaTe : s.ayanaEn}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* ⚡ pāta type rules: the gola/ayana condition for each type */}
                  <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--pg-ink)", margin: "1.5rem 0 0.7rem" }}>⚡ {te ? "పాతాల నియమాలు" : "Pāta Rules"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "0.55rem 1.6rem", fontSize: "0.88rem", lineHeight: 1.6 }}>
                    {PATA_TYPES.map((p, i) => (
                      <div key={i}>
                        <span style={{ display: "inline-block", padding: "0.12rem 0.55rem", borderRadius: 999, fontSize: "0.78rem", fontWeight: 600, color: KIND_COLOR[p.kind], border: `1px solid ${KIND_COLOR[p.kind]}`, whiteSpace: "nowrap" }}>
                          {te ? p.te : p.en}
                        </span>
                        {" — "}
                        <span style={{ opacity: 0.85 }}>{te ? p.teRule : p.enRule}</span>
                      </div>
                    ))}
                  </div>

                  {/* 📐 Mathematical definition of krānti equality */}
                  <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--pg-ink)", margin: "1.5rem 0 0.7rem" }}>📐 {te ? "క్రాంతి సామ్య గణిత నిర్వచనం" : "Krānti Equality — Mathematical Definition"}</div>
                  <div style={{ fontSize: "0.88rem", lineHeight: 1.7 }}>
                    <div>
                      <strong style={{ color: "var(--pg-accent)" }}>|రక్రామ్| = |చక్రామ్|</strong>{" — "}
                      <span style={{ opacity: 0.85 }}>{te ? "రవి క్రాంతి, చంద్ర క్రాంతి యొక్క పరమ విలువలు సమానమవ్వడం." : "the absolute values of the Sun's and Moon's declination become equal."}</span>
                    </div>
                    <div style={{ marginTop: "0.5rem" }}>
                      <strong>{te ? "స్పర్శ (ప్రారంభ కాలం)" : "Sparśa (start)"}:</strong>{" "}
                      <span style={{ opacity: 0.85 }}>{te ? "పాత ప్రభావం మొదలయ్యే సమయం — క్రాంతి సామ్యానికి ముందు పాత పరిధి ప్రారంభమయ్యే క్షణం." : "when the pāta's influence begins — the moment the pāta window opens, before the declination equality."}</span>
                    </div>
                    <div style={{ marginTop: "0.5rem" }}>
                      <strong>{te ? "మధ్య కాలం" : "Madhya (peak)"}:</strong>{" "}
                      <span style={{ opacity: 0.85 }}>{te ? "క్రాంతి సామ్యం ఏర్పడిన ఖచ్చితమైన సమయమే పాత మధ్య కాలం అవుతుంది." : "the exact instant the declination equality forms is the pāta's madhya."}</span>
                    </div>
                    <div style={{ marginTop: "0.5rem" }}>
                      <strong>{te ? "మోక్షం (అంత్య కాలం)" : "Mokṣa (end)"}:</strong>{" "}
                      <span style={{ opacity: 0.85 }}>{te ? "పాత ప్రభావం ముగిసే సమయం — క్రాంతి సామ్యం దాటిన తర్వాత పాత పరిధి ముగిసే క్షణం." : "when the pāta's influence ends — the moment the pāta window closes, after the declination equality."}</span>
                    </div>
                    <div style={{ marginTop: "0.5rem" }}>
                      <strong>{te ? "సాధన ప్రక్రియ" : "Method"}:</strong>{" "}
                      <span style={{ opacity: 0.85 }}>{te ? "పాత ఏర్పడే ఆ రెండు రోజుల మధ్య రవి, చంద్రుల దినగమన వ్యత్యాసాల (daily motion differences) ఆధారంగా ప్రారంభ, మధ్య, అంత్య కాలాలను లెక్కిస్తారు." : "the onset, madhya and release times are computed from the daily motion differences of the Sun and Moon across the two days bracketing the pāta."}</span>
                    </div>
                    {/* worked example */}
                    <div style={{ marginTop: "0.9rem", padding: "0.75rem 1rem", background: "var(--pg-surface-2)", border: "1px solid var(--pg-border-soft)", borderRadius: "var(--pg-radius-sm)", lineHeight: 1.7 }}>
                      <div style={{ fontWeight: 700, opacity: 0.6, marginBottom: "0.35rem", fontSize: "0.8rem" }}>{te ? "ఉదాహరణ" : "Worked example"}</div>
                      <div><strong style={{ color: "var(--pg-accent)" }}>రక్రామ్</strong>: వర్థమాన ధన క్రాంతి → ఉత్తర గోళం, ఉత్తరాయనం</div>
                      <div><strong style={{ color: "var(--pg-accent)" }}>చక్రామ్</strong>: క్షీయమాన ధన క్రాంతి → ఉత్తర గోళం, దక్షిణాయనం</div>
                      <div style={{ marginTop: "0.35rem", fontWeight: 600 }}>⇒ {te ? "వ్యతీపాత పాత: ఏక గోళ భిన్నాయనం (ఒకే గోళం, వేర్వేరు అయనాలు)" : "Vyatīpāta Pāta: eka-gola, bhinnāyana (same hemisphere, opposite ayana)"}</div>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Summary chips + filters */}
            <section
              className="glass-card"
              style={{ maxWidth: 900, margin: "0 auto 1.5rem", width: "100%", borderColor: "var(--pg-border)" }}
            >
              <div className="card-header">
                <div className="planet-id">{t("summary")}</div>
                <span style={{ fontSize: "0.8rem", opacity: 0.6 }}>
                  {t("dailyRows", { count: data.coverage.rows })} · {fmt(data.coverage.start, te).split(" · ")[0]} →{" "}
                  {fmt(data.coverage.end, te).split(" · ")[0]}
                </span>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.75rem" }}>
                <span style={{ fontSize: "0.78rem", opacity: 0.6, marginRight: "0.15rem" }}>{te ? "తేదీ పరిధి" : "Date range"}:</span>
                <input
                  type="date"
                  value={fromDate}
                  min={COVERAGE_MIN}
                  max={COVERAGE_MAX}
                  onChange={(ev) => setFromDate(ev.target.value)}
                  style={{ background: "var(--pg-surface)", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 8, padding: "0.25rem 0.5rem", fontSize: "0.8rem", colorScheme: "light dark" }}
                />
                <span style={{ opacity: 0.5 }}>→</span>
                <input
                  type="date"
                  value={toDate}
                  min={COVERAGE_MIN}
                  max={COVERAGE_MAX}
                  onChange={(ev) => setToDate(ev.target.value)}
                  style={{ background: "var(--pg-surface)", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 8, padding: "0.25rem 0.5rem", fontSize: "0.8rem", colorScheme: "light dark" }}
                />
                {(fromDate || toDate) && (
                  <button
                    type="button"
                    onClick={() => { setFromDate(""); setToDate(""); }}
                    style={{ background: "transparent", color: "var(--pg-ink)", border: "1px solid var(--pg-border)", borderRadius: 999, padding: "0.25rem 0.7rem", fontSize: "0.78rem", fontWeight: 600, cursor: "pointer" }}
                  >
                    {te ? "తీసివేయి" : "Clear"}
                  </button>
                )}
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.75rem" }}>
                <span style={{ fontSize: "0.78rem", opacity: 0.6, marginRight: "0.15rem" }}>{te ? "అంతర్వేశనం" : "Interpolation"}:</span>
                {(["cubic", "linear"] as const).map((m) => {
                  const active = interp === m;
                  const label = m === "cubic" ? (te ? "వక్రం" : "Curved") : (te ? "సరళరేఖ" : "Linear");
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setInterp(m)}
                      title={m === "cubic" ? (te ? "నునుపైన వక్ర అంతర్వేశనం — ~1 నిమిషం కచ్చితత్వం" : "Smooth cubic — ~1 min accurate") : (te ? "సరళరేఖ అంతర్వేశనం — అయనాంతాల వద్ద ~1 గం వరకు తేడా" : "Straight-line — up to ~1h off near solstices")}
                      style={{
                        background: active ? "var(--accent-secondary)" : "transparent",
                        color: active ? "var(--pg-on-accent)" : "var(--pg-ink)",
                        border: "1px solid var(--accent-secondary)",
                        borderRadius: 999, padding: "0.25rem 0.75rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.75rem" }}>
                <span style={{ fontSize: "0.78rem", opacity: 0.6, marginRight: "0.15rem" }}>{te ? "క్రాంతి మూలం" : "Declination source"}:</span>
                {DEC_SOURCES.map((m) => {
                  const active = decSource === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDecSource(m.id)}
                      title={m.title}
                      style={{
                        background: active ? "var(--accent-secondary)" : "transparent",
                        color: active ? "var(--pg-on-accent)" : "var(--pg-ink)",
                        border: "1px solid var(--accent-secondary)",
                        borderRadius: 999, padding: "0.25rem 0.75rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
                      }}
                    >
                      {te ? m.te : m.en}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.5rem" }}>
                <ModeToggles te={te} applyDt={applyDt} setApplyDt={setApplyDt} timeBase={timeBase} setTimeBase={setTimeBase} trueBimba={trueBimba} setTrueBimba={setTrueBimba} topo={topo} setTopo={setTopo} />
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.75rem" }}>
                <span style={{ fontSize: "0.72rem", opacity: 0.6 }} title={`UT ${offLabel(offSec)}`}>
                  {timeBase === "ist"
                    ? (te ? "అవుట్‌పుట్ = IST (UT +5h 30m 00s, 82.5°E)" : "output = IST (UT +5h 30m 00s, 82.5°E)")
                    : `${te ? "స్థానిక కాలం" : "local time"} = UT ${offLabel(offSec)} (IST ${dMin >= 0 ? "+" : "−"}${Math.abs(dMin).toFixed(1)} ${te ? "ని" : "min"} — ${te ? "దేశాంతరం" : "deśāntara"})`}
                </span>
              </div>
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                {(["all", "vyatipata", "vaidhriti", "samanya", "pataabhava"] as const).map((k) => {
                  const active = filter === k;
                  const label =
                    k === "all"
                      ? `${t("all")} (${rangeEvents.length})`
                      : `${te ? KIND_LABEL_TE[k] : KIND_LABEL[k]} (${counts[k]})`;
                  const color = k === "all" ? "var(--accent-secondary)" : KIND_COLOR[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFilter(k)}
                      style={{
                        background: active ? color : "transparent",
                        color: active ? "var(--pg-on-accent)" : "var(--pg-ink)",
                        border: `1px solid ${color}`,
                        padding: "0.3rem 0.8rem",
                        borderRadius: 999,
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Events table */}
            <section id="patas-print-area" className="glass-card" style={{ maxWidth: 1000, margin: "0 auto", width: "100%" }}>
              <div className="card-header">
                <div className="planet-id">{t("pataEvents")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
                  <span style={{ fontSize: "0.8rem", opacity: 0.6 }}>{t("shown", { count: rows.length })}</span>
                  <button
                    type="button"
                    className="no-print"
                    onClick={downloadPdf}
                    title={te ? "ఫిల్టర్ చేసిన అన్ని పాతలను పూర్తి వివరణతో PDF గా దింపుకోండి" : "Download all filtered pātas (fully expanded) as PDF"}
                    style={{ background: "var(--accent-secondary)", color: "var(--pg-on-accent)", border: "none", borderRadius: 999, padding: "0.3rem 0.85rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
                  >
                    ⬇ PDF
                  </button>
                  <button
                    type="button"
                    className="no-print"
                    onClick={downloadWord}
                    title={te ? "ఫిల్టర్ చేసిన అన్ని పాతలను Word (.doc) గా దింపుకోండి" : "Download all filtered pātas as a Word (.doc) file"}
                    style={{ background: "transparent", color: "var(--pg-ink)", border: "1px solid var(--accent-secondary)", borderRadius: 999, padding: "0.3rem 0.85rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
                  >
                    ⬇ Word
                  </button>
                </div>
              </div>
              <div className="transit-event-table-wrap">
                <table className="transit-event-table">
                  <thead>
                    <tr>
                      <th>{t("colIndex")}</th>
                      <th>{t("colType")}</th>
                      <th>{t("colSparsha")}</th>
                      <th>{t("colMadhya")}</th>
                      <th>{t("colMoksha")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e, idx) => (
                      <Fragment key={e.index}>
                      <tr className="pata-summary" onClick={() => toggle(e.index)} style={{ cursor: "pointer" }}>
                        <td><span style={{ opacity: 0.55, marginRight: 6 }}>{open.has(e.index) ? "▾" : "▸"}</span>{idx + 1}</td>
                        <td>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "0.15rem 0.55rem",
                              borderRadius: 999,
                              fontSize: "0.78rem",
                              fontWeight: 600,
                              color: KIND_COLOR[e.kind],
                              border: `1px solid ${KIND_COLOR[e.kind]}`,
                              whiteSpace: "nowrap",
                            }}
                            title={e.classification}
                          >
                            {te ? KIND_LABEL_TE[e.kind] : KIND_LABEL[e.kind]}
                            {(e.kind === "samanya" || e.kind === "pataabhava") && e.base ? ` ${te ? KIND_LABEL_TE[e.base] : KIND_LABEL[e.base]}` : ""}
                          </span>
                        </td>
                        <td>{fmt(e.sparsha, te)}</td>
                        <td style={{ fontWeight: 600 }}>{fmt(e.madhya, te)}</td>
                        <td>
                          {e.moksha_no_data ? (
                            <em style={{ opacity: 0.7, color: "var(--pg-warn, #f5b301)" }} title={t("noNextDayTip")}>⚠ {t("noNextDay")}</em>
                          ) : (
                            fmt(e.moksha, te)
                          )}
                        </td>
                      </tr>
                      {open.has(e.index) && (
                        <tr>
                          <td colSpan={5} style={{ background: "var(--pg-surface-3)", padding: "1rem 1.2rem", borderTop: "1px solid var(--pg-border-soft)" }}>
                            <PataPanel e={e} te={te} offSec={offSec} />
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ opacity: 0.55, fontSize: "0.74rem", marginTop: "0.75rem" }}>
                {t("footnote")}
              </p>
            </section>
          </>
        )}
      </main>
      {/* Print-only (General view): one closed bordered card per pāta (one per A4 page) */}
      {data && !error && !authorMode && rows.length > 0 && (
        <div className="print-cards" aria-hidden>
          {rows.map((e, idx) => (
            <div key={e.index} className="print-card">
              <div className="print-card-box">
                <div className="print-card-head">
                  <strong>#{idx + 1}</strong>{" · "}
                  <span style={{ color: KIND_COLOR[e.kind], fontWeight: 700 }}>
                    {te ? KIND_LABEL_TE[e.kind] : KIND_LABEL[e.kind]}{(e.kind === "samanya" || e.kind === "pataabhava") && e.base ? ` ${te ? KIND_LABEL_TE[e.base] : KIND_LABEL[e.base]}` : ""}
                  </span>
                </div>
                <div className="print-card-times">
                  <span>{te ? "ప్రారంభం" : "Start"}: <strong>{fmt(e.sparsha, te)}</strong></span>
                  <span>{te ? "మధ్య" : "Madhya"}: <strong>{fmt(e.madhya, te)}</strong></span>
                  <span>{te ? "అంత్యం" : "End"}: <strong>{e.moksha_no_data ? `⚠ ${t("noNextDay")}` : fmt(e.moksha, te)}</strong></span>
                </div>
                <PataPanel e={e} te={te} offSec={offSec} />
                {(() => {
                  const v = verify[e.index];
                  if (!v || (!v.status && !v.note)) return null;
                  const label = v.status === "verified" ? (te ? "✓ సరిచూసా" : "✓ Verified")
                    : v.status === "flag" ? (te ? "⚠ తేడా" : "⚠ Discrepancy") : "";
                  const col = v.status === "verified" ? "#22a06b" : v.status === "flag" ? "#e0902b" : "#888";
                  return (
                    <div className="print-verdict" style={{ marginTop: "0.9rem", paddingTop: "0.6rem", borderTop: "1px solid #e3e6ea" }}>
                      <span style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", opacity: 0.6 }}>{te ? "రచయిత సరిచూత" : "Author review"}</span>
                      {label && <div style={{ fontWeight: 700, color: col, marginTop: "0.25rem" }}>{label}</div>}
                      {v.note && <div style={{ marginTop: "0.3rem", whiteSpace: "pre-wrap", fontSize: "0.85rem" }}>{te ? "గమనిక" : "Note"}: {v.note}</div>}
                    </div>
                  );
                })()}
                <div className="print-pageno">{te ? `పేజీ ${idx + 1} / ${rows.length}` : `Page ${idx + 1} / ${rows.length}`}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Print-only (Author view): the 3 review sections in a flow — full daily table,
          then hourly event-by-event, then classification+verdict event-by-event */}
      {data && !error && authorMode && series && (
        <AuthorPrint events={rows} series={series} verify={verify} te={te} offSec={offSec} />
      )}
    </div>
  );
}
