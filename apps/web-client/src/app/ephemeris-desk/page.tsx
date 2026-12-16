"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useLocale, useTranslations } from "@/lib/i18n";
import { TopNav } from "@/components/panchang/TopNav";
import { PageHeader } from "@/components/panchang/PageHeader";
import { PANCHANG_API_BASE, type PanchangData } from "@/lib/panchang-types";
import { usePanchangLocationId } from "@/lib/usePanchangLocation";
import { resolvePanchangLocation, dailyPanchangSearchParams } from "@/lib/location-presets";
import { clampToCoverage } from "@/lib/coverage";

/* "The Ephemeris Desk" — the lecture-notes tab: plain-language derivations for every
   calculation the app performs, gathered in one place instead of scattered across
   each feature's own "how is this calculated?" popup. Static reference content —
   no data fetching — so it stays correct even if a source file or API is offline.

   Layout: a roadmap-style accordion nav on the left (modules that expand to reveal
   topics) and the selected topic's content in the pane on the right — same pattern
   as a course roadmap sidebar, restyled with this app's own theme tokens so it still
   works in paper/dark/glass mode instead of a fixed color scheme. */

type Topic = { id: string; title: string; body: ReactNode };
type Module = { id: string; title: string; body?: ReactNode; children?: Topic[] };

const mono = { fontFamily: "monospace", fontSize: "0.82rem" } as const;
const formula: CSSProperties = {
  fontFamily: "monospace",
  fontSize: "0.82rem",
  background: "var(--pg-surface-2)",
  border: "1px solid var(--pg-border-soft)",
  borderRadius: 8,
  padding: "0.6rem 0.85rem",
  margin: "0.6rem 0",
  overflowX: "auto",
  whiteSpace: "pre-wrap",
};
const p: CSSProperties = { fontSize: "0.88rem", lineHeight: 1.75, opacity: 0.88, margin: "0.5rem 0" };

/* ── worked-example scaffolding shared by every dynamic derivation below: a boxed
   panel that shows the live computation when data is available, and falls back to
   a fixed, clearly-labeled illustrative walkthrough when it isn't. */
const workedBox: CSSProperties = {
  marginTop: "0.9rem", border: "1px dashed var(--pg-border)", borderRadius: 8,
  padding: "0.8rem 1rem", background: "var(--pg-surface)",
};
const stepLabel: CSSProperties = { fontSize: "0.78rem", fontWeight: 700, color: "var(--pg-ink)", margin: "0.7rem 0 0.2rem" };

/* ── dynamic sunrise/sunset derivation: fetches the REAL Sun declination + transit
   time for the shown date from /api/v1/ephemeris/{date} (pno 0, straight from
   POS.OUT) and runs the hour-angle formula live, so every number in every step is
   the actual computation for that date — not a fixed illustrative example. Falls
   back to a static, clearly-labeled illustrative walkthrough if the API is down. */
type SunEphem = { dec: number; transitHours: number };

/** "HH:MM:SS.sss" (as stored by the backend) -> decimal hours. */
function parseTransitToHours(raw: string): number | null {
  const m = raw.match(/^(\d{1,2}):(\d{1,2}):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600;
}

/** decimal hours (any range) -> "HH:MM", wrapped into a 24h clock. */
function hoursToHHMM(decHours: number): string {
  const total = ((decHours % 24) + 24) % 24;
  let h = Math.floor(total);
  let m = Math.round((total - h) * 60);
  if (m === 60) { m = 0; h = (h + 1) % 24; }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** The exact hour-angle derivation from core/calculations/sunrise_sunset.py, run in JS
    with real inputs so every intermediate value shown is the actual computation. */
function sunriseSunsetDerivation(decDeg: number, transitHours: number, latDeg: number, lonDeg: number, refractionArcmin: number = 34.0, semiDiameterArcmin: number = 16.0) {
  const Z = 90.0 + (refractionArcmin + semiDiameterArcmin) / 60.0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const localTransit = transitHours + (lonDeg - 82.5) / 15;
  const cosZ = Math.cos(toRad(Z));
  const sinLat = Math.sin(toRad(latDeg));
  const sinDec = Math.sin(toRad(decDeg));
  const cosLat = Math.cos(toRad(latDeg));
  const cosDec = Math.cos(toRad(decDeg));
  const numerator = cosZ - sinLat * sinDec;
  const denominator = cosLat * cosDec;
  const cosH = numerator / denominator;
  const outOfRange = Math.abs(cosH) > 1; // polar day/night — not reachable at Indian latitudes
  const Hdeg = toDeg(Math.acos(Math.max(-1, Math.min(1, cosH))));
  const h = Hdeg / 15;
  const sunriseDec = localTransit - h;
  const sunsetDec = localTransit + h;
  return { Z, cosZ, sinLat, sinDec, cosLat, cosDec, numerator, denominator, cosH, Hdeg, h, localTransit, sunriseDec, sunsetDec, outOfRange, refractionArcmin, semiDiameterArcmin };
}

/** The original fixed illustrative walkthrough — shown ONLY as a fallback when the
    live derivation can't be fetched, so the topic never renders empty. */
function SunriseStaticFallback() {
  return (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — live derivation unavailable, so here is a fixed worked
        example with assumed (not real) inputs: lat = 17.0° (Rajahmundry), longitude = 81.8°, Sun&apos;s
        declination = 4.7°, source transit = 12.05 h.
      </p>
      <div style={stepLabel}>Step 1 — Local transit time</div>
      <div style={formula}>
        {"local transit = 12.05 + (81.8° − 82.5°) / 15\n"}
        {"              = 12.05 − 0.04667 = 12.0033 h  (≈ 12:00 PM)"}
      </div>
      <div style={stepLabel}>Step 2 — cos(H)</div>
      <div style={formula}>
        {"numerator   = −0.0145 − (0.2924 × 0.0819) = −0.0384\n"}
        {"denominator = 0.9563 × 0.9966 = 0.9531\n"}
        {"cos(H) = −0.0384 / 0.9531 ≈ −0.0403"}
      </div>
      <div style={stepLabel}>Step 3 — Half daylight, h</div>
      <div style={formula}>{"h = degrees(acos(−0.0403)) / 15 = 92.31° / 15 = 6.154 h"}</div>
      <div style={stepLabel}>Step 4 — Sunrise & sunset (decimal hours)</div>
      <div style={formula}>
        {"sunrise = 12.0033 − 6.154 = 5.8493 h\n"}
        {"sunset  = 12.0033 + 6.154 = 18.1573 h"}
      </div>
      <div style={stepLabel}>Step 5 — Convert to HH:MM</div>
      <div style={formula}>{"sunrise ≈ 05:51\nsunset  ≈ 18:09  (6:09 PM)"}</div>
    </>
  );
}

function SunriseWorkedLive({ status, dateLabel, error, ephem, lat, lon, locationName }: {
  status: Fetched<SunEphem>["status"]; dateLabel: string; error?: string;
  ephem?: SunEphem; lat: number; lon: number; locationName: string;
}) {
  const d = ephem ? sunriseSunsetDerivation(ephem.dec, ephem.transitHours, lat, lon) : null;
  return (
    <div style={workedBox}>
      <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--pg-accent)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: "0.3rem" }}>
        {status === "ok" ? `Worked example — live, ${dateLabel}` : status === "loading" ? "Worked example — loading…" : "Worked example — fallback"}
      </div>
      {status === "ok" && (
        <p style={{ ...p, opacity: 0.6, fontSize: "0.78rem", margin: "0 0 0.5rem" }}>
          Every number below is the REAL Sun declination and transit time for {dateLabel} at {locationName},
          read live from <code style={mono}>POS.OUT</code> — this recomputes automatically as the date or
          location changes.
        </p>
      )}

      {status === "loading" && <p style={{ ...p, opacity: 0.5, margin: 0 }}>Fetching today&apos;s real declination and transit time…</p>}

      {status === "error" && (
        <>
          <p style={{ ...p, opacity: 0.6, fontSize: "0.78rem", margin: "0 0 0.5rem" }}>
            Live derivation unavailable ({error ?? "panchang-service unreachable"}) — start the backend at{" "}
            <code style={mono}>{PANCHANG_API_BASE || "the API origin"}</code> to see this computed for {dateLabel}.
          </p>
          <SunriseStaticFallback />
        </>
      )}

      {status === "ok" && d && !d.outOfRange && (
        <>
          <p style={{ ...p, fontSize: "0.82rem" }}>
            Real inputs for {dateLabel}: declination = {ephem!.dec.toFixed(4)}°, source transit ={" "}
            {ephem!.transitHours.toFixed(4)} h; observer = {locationName} (lat {lat.toFixed(2)}°, lon {lon.toFixed(2)}°).
          </p>

          <div style={stepLabel}>Step 1 — Local transit time</div>
          <div style={formula}>
            {`local transit = ${ephem!.transitHours.toFixed(4)} + (${lon.toFixed(2)}° − 82.5°) / 15\n`}
            {`              = ${d.localTransit.toFixed(4)} h`}
          </div>

          <div style={stepLabel}>Step 2 — cos(H)</div>
          <div style={formula}>
            {`cos(${d.Z}°) ≈ ${d.cosZ.toFixed(4)} · sin(${lat.toFixed(2)}°) ≈ ${d.sinLat.toFixed(4)} · sin(${ephem!.dec.toFixed(2)}°) ≈ ${d.sinDec.toFixed(4)}\n`}
            {`cos(${lat.toFixed(2)}°) ≈ ${d.cosLat.toFixed(4)} · cos(${ephem!.dec.toFixed(2)}°) ≈ ${d.cosDec.toFixed(4)}\n\n`}
            {`numerator   = ${d.cosZ.toFixed(4)} − (${d.sinLat.toFixed(4)} × ${d.sinDec.toFixed(4)}) = ${d.numerator.toFixed(4)}\n`}
            {`denominator = ${d.cosLat.toFixed(4)} × ${d.cosDec.toFixed(4)} = ${d.denominator.toFixed(4)}\n\n`}
            {`cos(H) = ${d.numerator.toFixed(4)} / ${d.denominator.toFixed(4)} ≈ ${d.cosH.toFixed(4)}`}
          </div>

          <div style={stepLabel}>Step 3 — Half daylight, h</div>
          <div style={formula}>
            {`h = degrees(acos(${d.cosH.toFixed(4)})) / 15\n`}
            {`  = ${d.Hdeg.toFixed(2)}° / 15 = ${d.h.toFixed(4)} h`}
          </div>

          <div style={stepLabel}>Step 4 — Sunrise & sunset (decimal hours)</div>
          <div style={formula}>
            {`sunrise = ${d.localTransit.toFixed(4)} − ${d.h.toFixed(4)} = ${d.sunriseDec.toFixed(4)} h\n`}
            {`sunset  = ${d.localTransit.toFixed(4)} + ${d.h.toFixed(4)} = ${d.sunsetDec.toFixed(4)} h`}
          </div>

          <div style={stepLabel}>Step 5 — Convert to HH:MM</div>
          <div style={formula}>
            {`sunrise ≈ ${hoursToHHMM(d.sunriseDec)}\n`}
            {`sunset  ≈ ${hoursToHHMM(d.sunsetDec)}`}
          </div>
        </>
      )}
    </div>
  );
}

/* ── live examples: today's actual computed values (and the next upcoming Pāta),
   fetched from the same panchang-service API every other tab uses. If the
   service is unreachable the box below says so plainly — it never fabricates
   a stand-in number, per this project's "never guess an astronomical value" rule. */
type Fetched<T> = { status: "loading" | "ok" | "error"; value?: T; error?: string };

type LivePataEvent = {
  index: number;
  kind: "vyatipata" | "vaidhriti" | "samanya" | "pataabhava";
  base?: "vyatipata" | "vaidhriti";
  sparsha: string | null;
  madhya: string;
  moksha: string | null;
  math?: LivePataMath;
};

const PATA_KIND_LABEL: Record<string, string> = {
  vyatipata: "Vyatīpāta Pāta", vaidhriti: "Vaidhṛti Pāta", samanya: "Sāmānya", pataabhava: "Pātābhāva",
};

/** UT ISO (no zone suffix) -> "DD Mon HH:MM IST". */
function istFromUt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso + "Z");
  if (Number.isNaN(d.getTime())) return iso;
  const t = new Date(d.getTime() + 330 * 60000); // IST = UT + 5:30
  const date = t.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const time = `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
  return `${date}, ${time} IST`;
}

/** Moon's rāśi at sunrise from the daily-panchang response's planetary-transits bundle. */
function moonRasi(data?: PanchangData): string | null {
  const row = data?.planetary_transits?.at_sunrise?.find((r) => r.name === "Chandra" || r.name === "Moon");
  return row?.nirayana_rashi ?? null;
}

/** Generic worked-example box: live derivation when data is available, a clearly-labeled
    static fallback when it isn't. Shared by every dynamic worked example below. */
function WorkedLive({ status, dateLabel, error, fallback, children }: {
  status: Fetched<unknown>["status"]; dateLabel: string; error?: string; fallback: ReactNode; children?: ReactNode;
}) {
  return (
    <div style={workedBox}>
      <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--pg-accent)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: "0.3rem" }}>
        {status === "ok" ? `Worked example — live, ${dateLabel}` : status === "loading" ? "Worked example — loading…" : "Worked example — fallback"}
      </div>
      {status === "ok" && (
        <p style={{ ...p, opacity: 0.6, fontSize: "0.78rem", margin: "0 0 0.5rem" }}>
          Every number below is real, computed live for {dateLabel} — recomputes automatically as the date or
          location changes.
        </p>
      )}
      {status === "loading" && <p style={{ ...p, opacity: 0.5, margin: 0 }}>Fetching real data for {dateLabel}…</p>}
      {status === "error" && (
        <>
          <p style={{ ...p, opacity: 0.6, fontSize: "0.78rem", margin: "0 0 0.5rem" }}>
            Live derivation unavailable ({error ?? "panchang-service unreachable"}) — start the backend at{" "}
            <code style={mono}>{PANCHANG_API_BASE || "the API origin"}</code> to see this computed for {dateLabel}.
          </p>
          {fallback}
        </>
      )}
      {status === "ok" && children}
    </div>
  );
}

/* ── shared astronomy helpers for the dynamic worked examples below — small, self
   contained re-implementations of the backend's real formulas (GMST: Meeus 12.4 /
   IAU 1982; mean obliquity: Meeus 22.2 / IAU 1980; ascendant: the same ramc/D/atan2
   formula as core/lagna_engine.py), run client-side against live-fetched inputs. */
const RASI_NAMES = ["Meṣa", "Vṛṣabha", "Mithuna", "Karka", "Siṃha", "Kanyā", "Tulā", "Vṛścika", "Dhanu", "Makara", "Kumbha", "Mīna"];

/** ecliptic longitude (any range) -> which of the 12 signs, and how far into it. */
function degreeWithinSign(deg: number): { idx: number; name: string; d: number; m: number } {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.floor(norm / 30);
  const rem = norm - idx * 30;
  const d = Math.floor(rem);
  const m = Math.round((rem - d) * 60);
  return { idx: idx + 1, name: RASI_NAMES[idx], d, m };
}

/** arcseconds -> "D°MM'SS\"" (degrees omitted when 0) — matches the Pātas tab's own dmsMag. */
function dmsMag(arcsec: number): string {
  const a = Math.abs(Math.round(arcsec));
  const dg = Math.floor(a / 3600), mn = Math.floor((a % 3600) / 60), sc = a % 60;
  return dg > 0 ? `${dg}°${String(mn).padStart(2, "0")}'${String(sc).padStart(2, "0")}"` : `${mn}'${String(sc).padStart(2, "0")}"`;
}

/** UT ISO (no zone suffix) -> "HH:MM" in UT, no date/conversion (for hourly declination rows). */
function utHM(iso: string): string {
  const d = new Date(iso + "Z");
  return Number.isNaN(d.getTime()) ? iso : `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Julian Date -> Greenwich Mean Sidereal Time, degrees, mod 360 (Meeus 12.4 / IAU 1982). */
function gmstDeg(jd: number): number {
  const dT = jd - 2451545;
  const T = dT / 36525;
  const raw = 280.46061837 + 360.98564736629 * dT + 0.000387933 * T * T - (T * T * T) / 38710000;
  return ((raw % 360) + 360) % 360;
}

/** Julian centuries from J2000 -> mean obliquity of the ecliptic, degrees (Meeus 22.2 / IAU 1980). */
function meanObliquityDeg(T: number): number {
  const arcsec = 84381.448 - 46.815 * T - 0.00059 * T * T + 0.001813 * T * T * T;
  return arcsec / 3600;
}

/** "HH:MM AM/PM" -> decimal hours (0..24). */
function parseClockAmPm(raw: string): number | null {
  const m = raw.match(/(\d{1,2}):(\d{1,2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = m[3]?.toUpperCase();
  if (ap === "PM" && h !== 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return h + min / 60;
}

/** The exact ramc/D/atan2 ascendant formula from core/lagna_engine.py's _ascendant_longitude. */
function ascendantDerivation(gastDeg: number, latDeg: number, lonDeg: number, epsDeg: number) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const ramc = ((gastDeg + lonDeg) % 360 + 360) % 360;
  const ramcRad = toRad(ramc);
  const sinRamc = Math.sin(ramcRad), cosRamc = Math.cos(ramcRad);
  const cosEps = Math.cos(toRad(epsDeg)), sinEps = Math.sin(toRad(epsDeg));
  const tanLat = Math.tan(toRad(latDeg));
  const D = sinRamc * cosEps + tanLat * sinEps;
  const ascSayana = ((toDeg(Math.atan2(cosRamc, -D)) % 360) + 360) % 360;
  return { ramc, sinRamc, cosRamc, cosEps, sinEps, tanLat, D, ascSayana };
}

/* ── Ayanamsha: dynamic worked example ── */
function AyanamshaStaticFallback() {
  return (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — assumed inputs: Sāyana longitude = 44.00°, ayanāṃśa = 24.17°.
      </p>
      <div style={formula}>
        {"Nirāyana = 44.00° − 24.17° = 19.83°\n"}
        {"19.83° = 19° + 0.83×60′ = 19°50′  →  within Meṣa (0°–30°), 19°50′ into the sign"}
      </div>
    </>
  );
}
function AyanamshaWorkedLive({ status, dateLabel, error, sunSayana, ayanamsaDeg }: {
  status: Fetched<unknown>["status"]; dateLabel: string; error?: string; sunSayana?: number; ayanamsaDeg?: number;
}) {
  const ready = status === "ok" && sunSayana != null && ayanamsaDeg != null;
  const effStatus = status === "ok" && !ready ? "error" : status;
  const effError = status === "ok" && !ready ? "Sun's tropical longitude not available for this date" : error;
  return (
    <WorkedLive status={effStatus} dateLabel={dateLabel} error={effError} fallback={<AyanamshaStaticFallback />}>
      {ready && (() => {
        const nir = sunSayana! - ayanamsaDeg!;
        const sign = degreeWithinSign(nir);
        return (
          <>
            <p style={{ ...p, fontSize: "0.82rem" }}>
              Real inputs for {dateLabel}: Sun&apos;s Sāyana longitude = {sunSayana!.toFixed(4)}°, ayanāṃśa ={" "}
              {ayanamsaDeg!.toFixed(4)}°.
            </p>
            <div style={formula}>
              {`Nirāyana = ${sunSayana!.toFixed(4)}° − ${ayanamsaDeg!.toFixed(4)}° = ${nir.toFixed(4)}°\n`}
              {`= ${sign.name} (sign ${sign.idx} of 12), ${sign.d}°${String(sign.m).padStart(2, "0")}′ into it`}
            </div>
          </>
        );
      })()}
    </WorkedLive>
  );
}

/* ── Five Aṅgas: dynamic worked example (one component, keyed by which aṅga) ── */
type AngaKey = "tithi" | "nakshatra" | "yoga" | "karana" | "rasi";
const ANGA_FALLBACK: Record<AngaKey, ReactNode> = {
  tithi: (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — assumed: Sun&apos;s Nirāyana longitude = 20.0°, Moon&apos;s = 95.0°.
      </p>
      <div style={formula}>
        {"Tithi = floor[(95.0° − 20.0°) / 12°] + 1\n"}
        {"      = floor[6.25] + 1 = 7   →   Saptamī (Śukla)   [7 ≤ 15, so Śukla Pakṣa]"}
      </div>
    </>
  ),
  nakshatra: (
    <div style={formula}>
      {"Nakshatra = floor[95.0° / 13.333°] + 1\n"}
      {"          = floor[7.125] + 1 = 8   →   Puṣya   (8th of 27)"}
    </div>
  ),
  yoga: (
    <div style={formula}>
      {"Yoga = floor[(20.0° + 95.0°) / 13.333°] + 1\n"}
      {"     = floor[8.625] + 1 = 9   →   Śūla   (9th of 27)"}
    </div>
  ),
  karana: (
    <>
      <div style={formula}>{"index = floor[(95.0° − 20.0°) / 6°] + 1 = floor[12.5] + 1 = 13"}</div>
      <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
        Assuming index 13 falls within the repeating movable portion of the month: position-in-cycle =
        (13 − 1) mod 7 = 5 → 6th movable karana, <strong>Vaṇija</strong>.
      </p>
    </>
  ),
  rasi: (
    <div style={formula}>
      {"Rasi = floor[95.0° / 30°] + 1\n"}
      {"     = floor[3.167] + 1 = 4   →   Karka"}
    </div>
  ),
};
function AngaWorkedLive({ angaKey, status, dateLabel, error, sunNir, moonNir, realLabel }: {
  angaKey: AngaKey; status: Fetched<unknown>["status"]; dateLabel: string; error?: string;
  sunNir?: number; moonNir?: number; realLabel?: string;
}) {
  const needSun = angaKey === "tithi" || angaKey === "yoga" || angaKey === "karana";
  const ready = status === "ok" && moonNir != null && (!needSun || sunNir != null);
  const effStatus = status === "ok" && !ready ? "error" : status;
  const effError = status === "ok" && !ready ? "Sun/Moon longitude not available for this date" : error;
  return (
    <WorkedLive status={effStatus} dateLabel={dateLabel} error={effError} fallback={ANGA_FALLBACK[angaKey]}>
      {ready && (() => {
        const sun = sunNir ?? 0, moon = moonNir!;
        const intro = (
          <p style={{ ...p, fontSize: "0.82rem" }}>
            Real longitudes for {dateLabel}: {needSun ? `Sun = ${sun.toFixed(4)}°, ` : ""}Moon = {moon.toFixed(4)}°.
          </p>
        );
        const matchNote = realLabel && (
          <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>App&apos;s tabulated value for {dateLabel}: <strong>{realLabel}</strong>.</p>
        );
        if (angaKey === "tithi") {
          const raw = (moon - sun) / 12;
          const idx = Math.floor(raw) + 1;
          return (
            <>
              {intro}
              <div style={formula}>
                {`Tithi = floor[(${moon.toFixed(4)}° − ${sun.toFixed(4)}°) / 12°] + 1\n`}
                {`      = floor[${raw.toFixed(4)}] + 1 = ${idx}`}
              </div>
              {matchNote}
            </>
          );
        }
        if (angaKey === "nakshatra") {
          const raw = moon / 13.3333;
          const idx = Math.floor(raw) + 1;
          return (
            <>
              {intro}
              <div style={formula}>
                {`Nakshatra = floor[${moon.toFixed(4)}° / 13.333°] + 1\n`}
                {`          = floor[${raw.toFixed(4)}] + 1 = ${idx}`}
              </div>
              {matchNote}
            </>
          );
        }
        if (angaKey === "yoga") {
          const raw = (sun + moon) / 13.3333;
          const idx = Math.floor(raw) + 1;
          return (
            <>
              {intro}
              <div style={formula}>
                {`Yoga = floor[(${sun.toFixed(4)}° + ${moon.toFixed(4)}°) / 13.333°] + 1\n`}
                {`     = floor[${raw.toFixed(4)}] + 1 = ${idx}`}
              </div>
              {matchNote}
            </>
          );
        }
        if (angaKey === "karana") {
          const raw = (moon - sun) / 6;
          const idx = Math.floor(raw) + 1;
          return (
            <>
              {intro}
              <div style={formula}>
                {`index = floor[(${moon.toFixed(4)}° − ${sun.toFixed(4)}°) / 6°] + 1\n`}
                {`      = floor[${raw.toFixed(4)}] + 1 = ${idx}`}
              </div>
              <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
                The app maps this raw index to a named karana via its own lookup table, rather than a
                fixed/movable rule reconstructed by hand here.
              </p>
              {matchNote}
            </>
          );
        }
        // rasi
        const raw = moon / 30;
        const idx = Math.floor(raw) + 1;
        const sign = degreeWithinSign(moon);
        return (
          <>
            {intro}
            <div style={formula}>
              {`Rasi = floor[${moon.toFixed(4)}° / 30°] + 1\n`}
              {`     = floor[${raw.toFixed(4)}] + 1 = ${idx}   →   ${sign.name}`}
            </div>
            {matchNote}
          </>
        );
      })()}
    </WorkedLive>
  );
}

/* ── Sidereal Time: dynamic worked example ── */
function SiderealStaticFallback() {
  return (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — assumed JD − 2451545 = 5000 days, observer longitude = 81.8°.
      </p>
      <div style={formula}>
        {"T = 5000 / 36525 = 0.13689\n"}
        {"GMST = 280.46062 + 360.98565×5000 = 1,805,208.697°  mod 360° = 168.698°\n\n"}
        {"LST° = 168.698° + 81.8° = 250.498°  →  16.700 h ≈ 16h 42m"}
      </div>
    </>
  );
}
function SiderealWorkedLive({ status, dateLabel, error, jd, lon }: {
  status: Fetched<unknown>["status"]; dateLabel: string; error?: string; jd?: number; lon?: number;
}) {
  const ready = status === "ok" && jd != null && lon != null;
  const effStatus = status === "ok" && !ready ? "error" : status;
  const effError = status === "ok" && !ready ? "Julian Date not available for this date" : error;
  return (
    <WorkedLive status={effStatus} dateLabel={dateLabel} error={effError} fallback={<SiderealStaticFallback />}>
      {ready && (() => {
        const gmst = gmstDeg(jd!);
        const lstDeg = ((gmst + lon!) % 360 + 360) % 360;
        const lstHours = lstDeg / 15;
        return (
          <>
            <p style={{ ...p, fontSize: "0.82rem" }}>Real inputs for {dateLabel}: JD = {jd!.toFixed(2)}, longitude = {lon!.toFixed(2)}°.</p>
            <div style={stepLabel}>Step 1 — GMST</div>
            <div style={formula}>
              {`T = (${jd!.toFixed(2)} − 2451545) / 36525\n`}
              {`GMST (mod 360°) = ${gmst.toFixed(4)}°`}
            </div>
            <div style={stepLabel}>Step 2 — Local Sidereal Time at {lon!.toFixed(2)}°E</div>
            <div style={formula}>
              {`LST° = ${gmst.toFixed(4)}° + ${lon!.toFixed(2)}° = ${lstDeg.toFixed(4)}°\n`}
              {`LST (time) = ${lstDeg.toFixed(4)}° / 15 = ${lstHours.toFixed(4)} h ≈ ${hoursToHHMM(lstHours)}`}
            </div>
            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>
              Uses GMST, not full GAST — the nutation-based equation-of-equinoxes correction (usually under 1.2
              seconds) needs a nutation series this API doesn&apos;t expose, so it&apos;s omitted here.
            </p>
          </>
        );
      })()}
    </WorkedLive>
  );
}

/* ── Lagna: dynamic worked example, cross-checked against the Sun's own tabulated Rasi ── */
function LagnaStaticFallback() {
  return (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — assumed: GAST = 168.698°, longitude = 81.8°, latitude = 17.0°,
        true obliquity ε = 23.4368°, ayanāṃśa = 24.17°.
      </p>
      <div style={formula}>
        {"RAMC = (168.698° + 81.8°) mod 360° = 250.498°\n"}
        {"D = (sin(250.498°)×cos(ε)) + (tan(17.0°)×sin(ε)) ≈ −0.7432\n"}
        {"ascendant (Sāyana) = atan2(cos(250.498°), −D) ≈ 335.81°\n"}
        {"Nirāyana = 335.81° − 24.17° = 311.64°  →  Rasi 11, Kumbha (11°38′ into the sign)"}
      </div>
    </>
  );
}
function LagnaWorkedLive({ status, dateLabel, error, jd, sunriseStr, lat, lon, ayanamsaDeg, sunNir }: {
  status: Fetched<unknown>["status"]; dateLabel: string; error?: string;
  jd?: number; sunriseStr?: string; lat?: number; lon?: number; ayanamsaDeg?: number; sunNir?: number;
}) {
  const sunriseHoursIst = sunriseStr ? parseClockAmPm(sunriseStr) : null;
  const ready = status === "ok" && jd != null && sunriseHoursIst != null && lat != null && lon != null && ayanamsaDeg != null;
  const effStatus = status === "ok" && !ready ? "error" : status;
  const effError = status === "ok" && !ready ? "sunrise, JD, or location not available for this date" : error;
  return (
    <WorkedLive status={effStatus} dateLabel={dateLabel} error={effError} fallback={<LagnaStaticFallback />}>
      {ready && (() => {
        const sunriseUt = sunriseHoursIst! - 5.5;
        const jdAtSunrise = jd! + sunriseUt / 24;
        const T = (jdAtSunrise - 2451545) / 36525;
        const gast = gmstDeg(jdAtSunrise); // GMST used as a GAST proxy — see the Sidereal Time note
        const eps = meanObliquityDeg(T);
        const der = ascendantDerivation(gast, lat!, lon!, eps);
        const nirayana = ((der.ascSayana - ayanamsaDeg!) % 360 + 360) % 360;
        const sign = degreeWithinSign(nirayana);
        const sunSign = sunNir != null ? degreeWithinSign(sunNir) : null;
        return (
          <>
            <p style={{ ...p, fontSize: "0.82rem" }}>
              Real inputs for {dateLabel}: JD = {jd!.toFixed(2)}, sunrise = {sunriseStr} IST, lat = {lat!.toFixed(2)}°,
              lon = {lon!.toFixed(2)}°, ayanāṃśa = {ayanamsaDeg!.toFixed(4)}°.
            </p>

            <div style={stepLabel}>Step 1 — JD at sunrise (UT), obliquity</div>
            <div style={formula}>
              {`sunrise UT = ${sunriseHoursIst!.toFixed(4)} h IST − 5.5 = ${sunriseUt.toFixed(4)} h\n`}
              {`JD(sunrise) = ${jd!.toFixed(2)} + ${sunriseUt.toFixed(4)}/24 = ${jdAtSunrise.toFixed(4)}\n`}
              {`mean obliquity ε ≈ ${eps.toFixed(4)}°   (standard IAU-1980 series; nutation correction omitted)`}
            </div>

            <div style={stepLabel}>Step 2 — GAST (via GMST) and RAMC</div>
            <div style={formula}>
              {`GAST ≈ GMST = ${gast.toFixed(4)}°\n`}
              {`RAMC = (${gast.toFixed(4)}° + ${lon!.toFixed(2)}°) mod 360° = ${der.ramc.toFixed(4)}°`}
            </div>

            <div style={stepLabel}>Step 3 — D and Ascendant (Sāyana)</div>
            <div style={formula}>
              {`sin(RAMC) ≈ ${der.sinRamc.toFixed(4)} · cos(ε) ≈ ${der.cosEps.toFixed(4)} · tan(lat) ≈ ${der.tanLat.toFixed(4)} · sin(ε) ≈ ${der.sinEps.toFixed(4)}\n`}
              {`D = ${der.sinRamc.toFixed(4)}×${der.cosEps.toFixed(4)} + ${der.tanLat.toFixed(4)}×${der.sinEps.toFixed(4)} = ${der.D.toFixed(4)}\n\n`}
              {`cos(RAMC) ≈ ${der.cosRamc.toFixed(4)}\n`}
              {`ascendant = atan2(${der.cosRamc.toFixed(4)}, ${(-der.D).toFixed(4)}) mod 360° = ${der.ascSayana.toFixed(4)}°`}
            </div>

            <div style={stepLabel}>Step 4 — Nirāyana & Rasi</div>
            <div style={formula}>
              {`Nirāyana = ${der.ascSayana.toFixed(4)}° − ${ayanamsaDeg!.toFixed(4)}° = ${nirayana.toFixed(4)}°\n`}
              {`Rasi = floor(${nirayana.toFixed(4)}° / 30°) + 1 = ${sign.idx}  →  ${sign.name} (${sign.d}°${String(sign.m).padStart(2, "0")}′ into it)`}
            </div>

            {sunSign && (
              <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
                Cross-check: the Sun&apos;s own tabulated Nirāyana Rasi today is <strong>{sunSign.name}</strong> —
                at sunrise, Udaya Lagna should equal Sūrya Rāśi; small gaps here come from using mean (not true)
                obliquity and omitting GAST&apos;s nutation correction.
              </p>
            )}
          </>
        );
      })()}
    </WorkedLive>
  );
}

/* ── Pāta: dynamic worked example from the next real upcoming event's math ── */
type LivePataMathRow = { t: string; sun: number; moon: number; diff: number };
type LivePataMathPhase = { t0: string; d0: number; t1: string; d1: number; result: string };
type LivePataMath = {
  bimba: number;
  rows: LivePataMathRow[];
  start: LivePataMathPhase;
  middle?: LivePataMathPhase;
  closest?: { t: string; diff: number };
  stop: LivePataMathPhase | null;
};
type PataKindFull = "vaidhriti" | "vyatipata" | "samanya" | "pataabhava";
const PATA_KIND_RULE: Record<PataKindFull, string> = {
  vaidhriti: "eka-ayana, bhinna-gola — same ayana trend, opposite hemispheres",
  vyatipata: "eka-gola, bhinnāyana — same hemisphere, opposite ayana trend",
  samanya: "the gola or ayana of a body flips mid-event",
  pataabhava: "neither rule holds, or krānti-sāmya never actually occurs",
};

/** One illustrative fallback per classification, each matching its own rule above. */
function pataFallbackFor(kind: PataKindFull): ReactNode {
  if (kind === "vaidhriti") {
    return (
      <>
        <p style={{ ...p, fontSize: "0.82rem" }}>
          <strong>Illustrative fallback</strong> — assumed bimba = 32′, samples: 02:00→40′, 03:00→20′,
          04:00→+15′, 05:00→−25′ (sign flip), 06:00→10′, 07:00→30′.
        </p>
        <div style={stepLabel}>Sparśa</div>
        <div style={formula}>{"(40′−32′)/(40′−20′) = 0.4 h = 24 min  →  02:24 UT"}</div>
        <div style={stepLabel}>Madhya</div>
        <div style={formula}>{"15′/(15′+25′) = 0.375 h = 22.5 min  →  ≈04:22:30 UT"}</div>
        <div style={stepLabel}>Mokṣa</div>
        <div style={formula}>{"(32′−10′)/(30′−10′) = 1.1 h = 66 min  →  07:06 UT"}</div>
        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
          At madhya: Sun is Vardhamāna Dhana Krānti (Uttara Gola), Moon is Vardhamāna Ṛṇa Krānti (Dakṣiṇa
          Gola) — opposite hemispheres, same increasing trend → <strong>Vaidhṛti Pāta</strong>.
        </p>
      </>
    );
  }
  if (kind === "vyatipata") {
    return (
      <>
        <p style={{ ...p, fontSize: "0.82rem" }}>
          <strong>Illustrative fallback</strong> — assumed bimba = 32′, samples: 10:00→38′, 11:00→18′,
          12:00→+12′, 13:00→−22′, 14:00→8′, 15:00→28′.
        </p>
        <div style={stepLabel}>Sparśa</div>
        <div style={formula}>{"(38′−32′)/(38′−18′) = 0.3 h = 18 min  →  10:18 UT"}</div>
        <div style={stepLabel}>Madhya</div>
        <div style={formula}>{"12′/(12′+22′) = 0.353 h ≈ 21 min  →  ≈12:21 UT"}</div>
        <div style={stepLabel}>Mokṣa</div>
        <div style={formula}>{"(32′−8′)/(28′−8′) = 1.2 h = 72 min  →  15:12 UT"}</div>
        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
          At madhya: Sun is Vardhamāna Dhana Krānti (Uttara Gola, increasing), Moon is Kṣīyamāna Dhana Krānti
          (Uttara Gola, decreasing) — same hemisphere, opposite trend → <strong>Vyatīpāta Pāta</strong>.
        </p>
      </>
    );
  }
  if (kind === "samanya") {
    return (
      <>
        <p style={{ ...p, fontSize: "0.82rem" }}>
          <strong>Illustrative fallback</strong> — same samples as the Vaidhṛti example (bimba = 32′): 02:00→40′,
          03:00→20′, 04:00→+15′, 05:00→−25′, 06:00→10′, 07:00→30′ — sparśa 02:24 UT, madhya ≈04:22:30 UT,
          mokṣa 07:06 UT, as before.
        </p>
        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
          But suppose at ≈03:30 UT, mid-event, the Moon&apos;s declination crosses the equator — gola flips
          Dakṣiṇa → Uttara. The event began as a Vaidhṛti configuration, but a body&apos;s gola/ayana changed
          partway through, so it is reclassified as <strong>Sāmānya Vaidhṛti</strong> rather than a pure
          Vaidhṛti Pāta.
        </p>
      </>
    );
  }
  return (
    <>
      <p style={{ ...p, fontSize: "0.82rem" }}>
        <strong>Illustrative fallback</strong> — assumed krānti-sāmya (closest approach) found at 05:00 UT,
        min diff ≈ 2′.
      </p>
      <div style={stepLabel}>Krānti-sāmya (closest approach)</div>
      <div style={formula}>{"min diff = 2′ at 05:00 UT"}</div>
      <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>
        A pāta configuration seems to form at this crossing, but at this exact instant the Sun itself is at
        the solstice — its own declination trend is reversing (turning ayana). Since the Sun is changing its
        own ayana right at krānti-sāmya, the pāta is absent: <strong>Pātābhāva</strong>.
      </p>
    </>
  );
}

/** Real math rendering shared by all four kinds — Sparśa / Madhya-or-Closest / Mokṣa, exactly as computed
    by the live Pātas engine. */
function PataMathSteps({ math }: { math: LivePataMath }) {
  return (
    <>
      <p style={{ ...p, fontSize: "0.8rem", opacity: 0.75 }}>Real hourly |Sun−Moon| samples (bimba = {dmsMag(math.bimba)}):</p>
      <div style={formula}>{math.rows.map((r) => `${utHM(r.t)} UT → ${dmsMag(r.diff)}`).join("\n")}</div>

      <div style={stepLabel}>Sparśa (start)</div>
      <div style={formula}>
        {`(d₀ − bimba) = ${dmsMag(math.start.d0)} − ${dmsMag(math.bimba)} = ${dmsMag(math.start.d0 - math.bimba)}\n`}
        {`per-hour rate = ${dmsMag(math.start.d0)} − ${dmsMag(math.start.d1)} = ${dmsMag(math.start.d0 - math.start.d1)}\n`}
        {`sparśa (UT) = ${utHM(math.start.result)}`}
      </div>

      {math.middle ? (
        <>
          <div style={stepLabel}>Madhya (krānti-sāmya)</div>
          <div style={formula}>
            {`d₀ + d₁ = ${dmsMag(math.middle.d0)} + ${dmsMag(math.middle.d1)} = ${dmsMag(math.middle.d0 + math.middle.d1)}\n`}
            {`madhya (UT) = ${utHM(math.middle.result)}`}
          </div>
        </>
      ) : math.closest ? (
        <>
          <div style={stepLabel}>Closest approach (no exact crossing)</div>
          <div style={formula}>{`min diff = ${dmsMag(math.closest.diff)} at ${utHM(math.closest.t)}`}</div>
        </>
      ) : null}

      {math.stop && (
        <>
          <div style={stepLabel}>Mokṣa (end)</div>
          <div style={formula}>
            {`(bimba − d₀) = ${dmsMag(math.bimba)} − ${dmsMag(math.stop.d0)} = ${dmsMag(math.bimba - math.stop.d0)}\n`}
            {`mokṣa (UT) = ${utHM(math.stop.result)}`}
          </div>
        </>
      )}
    </>
  );
}

/** From the next-in-range event to the LAST-in-range event of `kind` (so a rare kind that only occurred
    earlier in the dataset window still shows a real example instead of always falling back). */
function findPataExample(events: LivePataEvent[] | undefined, kind: PataKindFull, ref: string): LivePataEvent | undefined {
  if (!events?.length) return undefined;
  return events.find((e) => e.kind === kind && e.madhya >= ref) ?? [...events].reverse().find((e) => e.kind === kind);
}

function PataKindWorkedLive({ kind, status, dateLabel, error, event }: {
  kind: PataKindFull; status: Fetched<unknown>["status"]; dateLabel: string; error?: string; event?: LivePataEvent;
}) {
  const math = event?.math;
  const ready = status === "ok" && !!event && !!math;
  const noneFound = status === "ok" && !event;
  const effStatus = status === "ok" && !ready ? "error" : status;
  const effError = noneFound
    ? `no ${PATA_KIND_LABEL[kind]} event found in the covered date range`
    : status === "ok" && !ready ? "detailed math not available for this event" : error;
  return (
    <div style={{ marginBottom: "0.9rem" }}>
      <div style={{ fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.15rem" }}>
        {PATA_KIND_LABEL[kind]} <span style={{ opacity: 0.6, fontWeight: 400, fontSize: "0.76rem" }}>— {PATA_KIND_RULE[kind]}</span>
      </div>
      <WorkedLive status={effStatus} dateLabel={dateLabel} error={effError} fallback={pataFallbackFor(kind)}>
        {ready && math && event && (
          <>
            <p style={{ ...p, fontSize: "0.82rem" }}>
              Nearest occurring example — sparśa {istFromUt(event.sparsha)}, madhya {istFromUt(event.madhya)},
              mokṣa {istFromUt(event.moksha)}.
            </p>
            <PataMathSteps math={math} />
          </>
        )}
      </WorkedLive>
    </div>
  );
}

const MODULES: Module[] = [
  {
    id: "jd",
    title: "1 · Julian Date — the canonical clock",
    body: (
      <>
        <p style={p}>
          Every source file in <code style={mono}>docs/Data/</code> is keyed by Julian Date (JD) —
          a continuous day count from 1 Jan 4713 BC noon, not a calendar date. JD is used because it
          removes leap years, month lengths, and calendar-reform quirks from time arithmetic: the
          gap between any two JDs is always exactly that many days.
        </p>
        <div style={formula}>JD = day count since 4713-01-01 BC, 12:00 UT (noon epoch)</div>
        <p style={p}>
          Calendar dates are a display concern only. Internally, every table — <code style={mono}>POS.OUT</code>,{" "}
          <code style={mono}>GLONPT</code>, <code style={mono}>ST.OUT</code>, <code style={mono}>PNM.OUT</code> —
          is indexed by JD first and converted to a human date last.
        </p>
      </>
    ),
  },
  {
    id: "sidereal-time",
    title: "2 · Sidereal Time",
    body: (
      <>
        <p style={p}>
          Sidereal time measures Earth&apos;s rotation relative to the fixed stars rather than the Sun,
          so it advances about 3m 56s per solar day — roughly 4 minutes/day against clock time.{" "}
          <code style={mono}>ST.OUT</code> tabulates it at 00:00 UT for each date in range.
        </p>
        <div style={formula}>Local Sidereal Time (LST) = Sidereal Time(00:00 UT) + elapsed-time correction + longitude/15°</div>
        <p style={p}>LST is the input to ascendant (Lagna) and house-cusp calculations further down.</p>
        <p style={p}>
          The Lagna and Pāta engines don&apos;t read <code style={mono}>ST.OUT</code> for this — they compute
          Greenwich Apparent Sidereal Time (GAST) directly from JD with the standard GMST polynomial (Meeus
          12.4 / IAU 1982), then add the small equation-of-the-equinoxes correction for nutation:
        </p>
        <div style={formula}>
          {"T = (JD − 2451545) / 36525\n"}
          {"GMST° = 280.46061837 + 360.98564736629×(JD−2451545) + 0.000387933×T² − T³/38710000   (mod 360)\n\n"}
          {"eq. of equinoxes = Δψ · cos(ε_true)          (Δψ = nutation in longitude, from a Meeus low-precision series)\n"}
          {"GAST° = GMST° + eq. of equinoxes"}
        </div>

        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Julian Date follows below.</p>
      </>
    ),
  },
  {
    id: "ayanamsha",
    title: "3 · Ayanamsha — Sāyana vs Nirāyana",
    body: (
      <>
        <p style={p}>
          Western (tropical/Sāyana) longitude measures from the moving vernal equinox; Indian
          (sidereal/Nirāyana) longitude measures from a fixed point among the stars. The gap between
          them — the ayanamsha — grows by about 50&quot; per year due to precession, and currently sits
          near 24°.
        </p>
        <div style={formula}>Nirāyana longitude = Sāyana longitude − Ayanamsha</div>
        <p style={p}>
          <code style={mono}>GLONPT</code> is read as Chitra Pakṣa Nirāyana longitude — confirmed by checking
          that the Sun&apos;s tropical crossing of 0° (~21 Mar, the equinox) lands ~24° away from its
          tabulated sidereal 0° crossing.
        </p>

        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A full derivation, using today&apos;s real Sun longitude and ayanāṃśa, follows below.</p>
      </>
    ),
  },
  {
    id: "sunrise-sunset",
    title: "4 · Sunrise & Sunset",
    body: (
      <>
        <p style={p}>
          Sunrise and sunset are found with the standard hour-angle equation, using the Sun&apos;s
          declination and transit (local noon) time for the day — both read directly from{" "}
          <code style={mono}>POS.OUT</code> (pno 0), not computed from scratch here.
        </p>
        <div style={formula}>
          {"cos(H) = [cos(Z) − sin(lat)·sin(dec)] / [cos(lat)·cos(dec)]\n"}
          {"h = degrees(acos(cos H)) / 15                      (half the day's daylight, in hours)\n\n"}
          {"sunrise = transit − h\n"}
          {"sunset  = transit + h"}
        </div>
        <p style={p}>
          <strong>Z = 90.8333° (90°50′)</strong> — the standard geometric horizon (90°) plus a single
          combined correction of 34′ (atmospheric refraction) + 16′ (the Sun&apos;s angular semi-diameter),
          lumped into one constant rather than applied as two separate steps. Solar parallax is
          omitted — at the Sun&apos;s distance it&apos;s a fraction of an arcsecond, well below the
          precision this correction already targets.
        </p>
        <p style={p}>
          <code style={mono}>POS.OUT</code>&apos;s transit times are anchored to its source meridian,
          82.5°E. For any other observer longitude, that transit time is shifted before the hour-angle
          step:
        </p>
        <div style={formula}>local transit = source transit + (observer longitude − 82.5°) / 15 hours</div>
        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>
          A full step-by-step derivation follows below, using the real declination and transit time for
          today&apos;s date — recomputed live, not a fixed illustrative example.
        </p>
      </>
    ),
  },
  {
    id: "angas",
    title: "5 · The Five Aṅgas of the Panchāngam",
    children: [
      {
        id: "tithi",
        title: "Tithi",
        body: (
          <>
            <p style={p}>
              A lunar day — 1/30th of the synodic month, spanning 12° of Moon-Sun elongation. Built from
              the same two longitudes as every other aṅga: the Sun&apos;s and Moon&apos;s Nirāyana
              longitude, both from <code style={mono}>GLONPT</code>.
            </p>
            <div style={formula}>Tithi = floor[(Moon° − Sun°) / 12°] + 1{"\n"}30 tithis per lunar month (15 Śukla + 15 Kṛṣṇa)</div>
            <p style={p}>
              <code style={mono}>TNY1</code> tabulates only the moment each tithi *ends* — the tithi in
              force at any clock time is whatever one was current just before the next end-time on or
              after it.
            </p>

            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Sun/Moon longitudes follows below.</p>
          </>
        ),
      },
      {
        id: "nakshatra",
        title: "Nakshatra",
        body: (
          <>
            <p style={p}>
              The lunar mansion — the Moon&apos;s position within one of 27 equal divisions of the
              ecliptic, each spanning 13°20′ (800′).
            </p>
            <div style={formula}>Nakshatra = floor[Moon° / 13°20′] + 1{"\n"}27 nakshatras of 800′ each — Aśvinī through Revatī</div>
            <p style={p}>Depends only on the Moon&apos;s longitude, unlike Tithi and Yoga which need the Sun too.</p>
            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Moon longitude follows below.</p>
          </>
        ),
      },
      {
        id: "yoga",
        title: "Yoga",
        body: (
          <>
            <p style={p}>
              The sum of the Sun&apos;s and Moon&apos;s longitudes, divided into the same 27 equal spans
              used for Nakshatra — a different quantity from either body&apos;s individual motion.
            </p>
            <div style={formula}>Yoga = floor[(Sun° + Moon°) / 13°20′] + 1{"\n"}27 yogas, same 800′ span as a nakshatra</div>
            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Sun/Moon longitudes follows below.</p>
          </>
        ),
      },
      {
        id: "karana",
        title: "Karana",
        body: (
          <>
            <p style={p}>Half of a Tithi — so a karana spans 6° of elongation, and there are 2 per tithi (60 per month).</p>
            <div style={formula}>Karana index = floor[(Moon° − Sun°) / 6°] + 1{"\n"}11 named karanas: 7 movable ones repeat 8× through the month, 4 are fixed (occur once, only at month start/end)</div>
            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Sun/Moon longitudes follows below.</p>
          </>
        ),
      },
      {
        id: "rasi",
        title: "Rasi",
        body: (
          <>
            <p style={p}>The zodiac sign — a 30° division of the sidereal (Nirāyana) ecliptic. 12 rasis in total.</p>
            <div style={formula}>Rasi = floor[Moon° / 30°] + 1{"\n"}12 rasis: Mesha … Meena</div>
            <p style={p}>
              The Moon&apos;s rasi changes roughly every 2¼ days; the Sun&apos;s changes roughly monthly
              (Sankranti). The Lagna Periods tab tracks the same 30° division applied to the ascendant
              instead, which changes roughly every 2 hours.
            </p>
            <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>A live derivation using today&apos;s real Moon longitude follows below.</p>
          </>
        ),
      },
    ],
  },
  {
    id: "interpolation",
    title: "6 · Moon Position Between Tabulated Points",
    body: (
      <>
        <p style={p}>
          Source tables give one value per day (usually 00:00). Anything computed for a time in
          between — an aṅga boundary, a pāta&apos;s krānti-sāmya — needs an estimate of the Moon&apos;s
          position at that instant. Two methods are used across the app:
        </p>
        <div style={formula}>Linear:  value(h) = P₁ + (P₂ − P₁) × (h / 24)</div>
        <p style={p}>
          Simple, but the Moon&apos;s motion is curved — linear interpolation can be off by up to ~1
          hour near the solstices, where the rate of change itself is changing fastest.
        </p>
        <div style={formula}>
          {"Curved (Catmull-Rom cubic), fraction t ∈ [0,1] between P₁ and P₂, using neighbors P₀ and P₃:\n\n"}
          {"p(t) = ½[ 2P₁ + (−P₀+P₂)t + (2P₀−5P₁+4P₂−P₃)t² + (−P₀+3P₁−3P₂+P₃)t³ ]"}
        </div>
        <p style={p}>
          Fits a smooth curve through four consecutive daily values and tracks the Moon&apos;s real arc
          to within about a minute — this is the method the Pātas tab uses by default. Both modes are
          exposed there as a toggle (Curved / Linear) with a worked example for the selected day.
        </p>
      </>
    ),
  },
  {
    id: "pata",
    title: "7 · Pāta — Vyatīpāta & Vaidhṛti",
    body: (
      <>
        <p style={p}>
          A pāta occurs when the Sun&apos;s and Moon&apos;s declinations (krānti) become numerically
          equal — krānti-sāmya. What that moment is *called* depends on the gola (hemisphere: which
          side of the equator each body is on) and ayana (whether each body&apos;s declination is
          increasing or decreasing) of the two bodies at that instant:
        </p>
        <div style={formula}>
          {"Vaidhṛti Pāta   →  eka-ayana,  bhinna-gola   (same ayana trend, opposite hemispheres)\n"}
          {"Vyatīpāta Pāta  →  eka-gola,   bhinnāyana     (same hemisphere, opposite ayana trend)\n"}
          {"Sāmānya          →  the gola or ayana of a body flips mid-event\n"}
          {"Pātābhāva        →  neither rule holds, or krānti-sāmya never actually occurs"}
        </div>
        <p style={p}>
          Sparśa (start) and mokṣa (end) are found the same way a hand calculation would: take the
          gap between the day&apos;s declination difference and the disc-contact tolerance (32′, or the
          day&apos;s true Sun+Moon semi-diameters), divide by the hourly rate of change, and convert
          that fraction of a day into a clock offset from midnight. See the Pātas tab&apos;s{" "}
          <strong>ⓘ</strong> button and expandable rows for a fully worked example on any date.
        </p>

        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>
          Four live worked examples follow below — one per classification — each using the nearest real
          occurrence of that type (real hourly declination samples, sparśa, madhya, mokṣa).
        </p>
      </>
    ),
  },
  {
    id: "lagna",
    title: "8 · Lagna — the Rising Sign",
    body: (
      <>
        <p style={p}>
          The Lagna (ascendant) is whatever point of the ecliptic is crossing the eastern horizon at
          a given moment — it changes roughly every two hours as Earth rotates, cycling through all
          12 Rasis once per sidereal day. At sunrise specifically, the Lagna is by definition the
          Sun&apos;s own Rasi (Udaya Lagna = Sūrya Rāśi), since the Sun is the body rising at that instant.
        </p>
        <p style={p}>The exact spherical-trigonometry (oblique-ascension) formula the backend runs:</p>
        <div style={formula}>
          {"RAMC = (GAST + observer longitude) mod 360°          (Local Sidereal Time, in degrees)\n"}
          {"D = sin(RAMC)·cos(ε) + tan(lat)·sin(ε)                (ε = true obliquity of the ecliptic)\n\n"}
          {"ascendant (Sāyana) = atan2(cos(RAMC), −D)  mod 360°\n"}
          {"ascendant (Nirāyana) = ascendant (Sāyana) − ayanāṃśa"}
        </div>
        <p style={p}>
          The Lagna Periods tab tabulates every Rasi-to-Rasi transition — i.e. every Lagna change —
          across a date range, anchored each day to the sunrise Rasi so the 12-column rotation lines
          up with the traditional layout.
        </p>

        <p style={{ ...p, fontSize: "0.8rem", opacity: 0.7 }}>
          A live derivation for today&apos;s sunrise instant — using the real JD, sunrise time, location, and
          ayanāṃśa — follows below, cross-checked against the Sun&apos;s own tabulated Rasi.
        </p>
      </>
    ),
  },
  {
    id: "pnm",
    title: "9 · Precession-Nutation — J2000 to “of-date”",
    body: (
      <>
        <p style={p}>
          Catalog positions (RA/Dec) are usually given for a fixed reference epoch, J2000.0. To get
          the *apparent* position on a specific date, that fixed-frame coordinate has to be rotated
          to account for precession (the slow ~26,000-year wobble of Earth&apos;s axis) and nutation
          (a smaller, faster wobble on top of it).
        </p>
        <div style={formula}>{"[RA, Dec]_of-date  =  PNM(JD) × [RA, Dec]_J2000"}</div>
        <p style={p}>
          <code style={mono}>PNM.OUT</code> tabulates that 3×3 rotation matrix per JD. It is an internal
          transformation only — the app never exposes raw matrix coefficients in its public API or UI,
          only the resulting apparent positions.
        </p>
      </>
    ),
  },
];

/* Flat lookup id -> topic/module content, so the content pane can render whatever
   is currently selected regardless of nesting depth. */
const CONTENT: Record<string, { title: string; body: ReactNode }> = {};
for (const m of MODULES) {
  if (m.children) for (const c of m.children) CONTENT[c.id] = { title: `${m.title.split(" · ")[1] ?? m.title} — ${c.title}`, body: c.body };
  else if (m.body) CONTENT[m.id] = { title: m.title, body: m.body };
}

const moduleIcon: CSSProperties = {
  width: 26, height: 26, borderRadius: "50%", border: "2px solid var(--pg-accent)",
  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  color: "var(--pg-accent)", fontSize: "0.6875rem",
};
const childDot = (active: boolean): CSSProperties => ({
  width: 9, height: 9, borderRadius: "50%", flexShrink: 0,
  border: `2px solid ${active ? "var(--pg-accent)" : "var(--pg-border)"}`,
  background: active ? "var(--pg-accent)" : "transparent",
});

import { Suspense } from "react";

export default function EphemerisDeskPage() {
  return (
    <Suspense>
      <EphemerisDeskPageContent />
    </Suspense>
  );
}

function EphemerisDeskPageContent() {
  const rawLocale = useLocale();
  const te = rawLocale === "te";
  const t = useTranslations("Nav");

  const firstLeaf = MODULES[0]?.children?.[0]?.id ?? MODULES[0]?.id ?? "";
  const [active, setActive] = useState<string>(firstLeaf);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ [MODULES[0]?.id ?? ""]: true });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggle = (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] }));
  const selected = CONTENT[active];

  const handleSelectTopic = (topicId: string) => {
    setActive(topicId);
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 120, behavior: "smooth" });
    }
  };

  // "Today" clamped into the dataset's actual coverage window (2027-04-01..2028-04-17) —
  // the same rule every date-picker in the app already follows (see lib/coverage.ts).
  const today = clampToCoverage(new Date().toISOString().slice(0, 10));
  const [locId] = usePanchangLocationId();
  const loc = resolvePanchangLocation(locId, "", "");

  const [daily, setDaily] = useState<Fetched<PanchangData>>({ status: "loading" });
  const [pataEvents, setPataEvents] = useState<Fetched<LivePataEvent[]>>({ status: "loading" });
  const [sunEphem, setSunEphem] = useState<Fetched<SunEphem>>({ status: "loading" });

  useEffect(() => {
    if (!loc) return;
    const ctrl = new AbortController();
    const qs = dailyPanchangSearchParams(loc);
    fetch(`${PANCHANG_API_BASE}/api/v1/daily-panchang/${today}?${qs}`, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data: PanchangData) => setDaily({ status: "ok", value: data }))
      .catch((e: unknown) => { if ((e as Error)?.name !== "AbortError") setDaily({ status: "error", error: String((e as Error)?.message ?? e) }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc?.lat, loc?.lon, today]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${PANCHANG_API_BASE}/api/v1/patas?interp=cubic&dt=1&bimba=0&source=pos_pdf`, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((j: { events?: LivePataEvent[] }) => setPataEvents({ status: "ok", value: j.events ?? [] }))
      .catch((e: unknown) => { if ((e as Error)?.name !== "AbortError") setPataEvents({ status: "error", error: String((e as Error)?.message ?? e) }); });
    return () => ctrl.abort();
  }, [today]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${PANCHANG_API_BASE}/api/v1/ephemeris/${today}`, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((j: { records?: { pno: number; declination_degrees: number; transit_time: string }[] }) => {
        const sun = (j.records ?? []).find((r) => r.pno === 0);
        if (!sun) throw new Error("no Sun record for this date");
        const transitHours = parseTransitToHours(sun.transit_time);
        if (transitHours == null) throw new Error("could not parse transit time");
        setSunEphem({ status: "ok", value: { dec: sun.declination_degrees, transitHours } });
      })
      .catch((e: unknown) => { if ((e as Error)?.name !== "AbortError") setSunEphem({ status: "error", error: String((e as Error)?.message ?? e) }); });
    return () => ctrl.abort();
  }, [today]);

  const tithi0 = daily.value?.tithis?.[0];
  const nak0 = daily.value?.nakshatras?.[0];
  const yoga0 = daily.value?.yogas?.[0];
  const karana0 = daily.value?.karanas?.[0];
  const ayanamsaDeg = daily.value?.planetary_transits?.ayanamsa_deg;
  const atSunrise = daily.value?.planetary_transits?.at_sunrise;
  const sunRow = atSunrise?.find((r) => r.pno === 0);
  const moonRow = atSunrise?.find((r) => r.name === "Chandra" || r.name === "Moon");
  const sunNir = sunRow?.sidereal_deg;
  const sunSayana = sunRow?.tropical_deg;
  const moonNir = moonRow?.sidereal_deg;
  const jd = daily.value?.julian_date;
  const sunriseStr = daily.value?.sunrise;

  const renderOutlineItems = (onItemClick?: (id: string) => void) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.4rem 0.6rem", borderBottom: "1px solid var(--pg-border-soft)", marginBottom: "0.35rem" }}>
        <span style={{ fontSize: "1rem" }}>📑</span>
        <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--pg-ink)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
          {te ? "విషయసూచిక (Document Outline)" : "Document Outline"}
        </span>
      </div>
      {MODULES.map((m) => {
        const hasChildren = !!m.children?.length;
        const isExpanded = !!expanded[m.id];
        const isActiveLeaf = !hasChildren && active === m.id;
        return (
          <div key={m.id} style={{ borderBottom: "1px solid var(--pg-border-soft)" }}>
            <button
              type="button"
              onClick={() => {
                if (hasChildren) {
                  toggle(m.id);
                } else {
                  if (onItemClick) onItemClick(m.id);
                  else handleSelectTopic(m.id);
                }
              }}
              style={{
                display: "flex", alignItems: "center", gap: "0.65rem", width: "100%",
                padding: "0.6rem 0.6rem", background: isActiveLeaf ? "var(--pg-surface-2)" : "transparent",
                border: "none", borderRadius: 6, cursor: "pointer", textAlign: "left", fontFamily: "inherit",
                borderLeft: isActiveLeaf ? "3px solid var(--pg-accent)" : "3px solid transparent",
              }}
            >
              <span style={moduleIcon}>▶</span>
              <span style={{ flex: 1, fontSize: "0.88rem", fontWeight: 700, color: isActiveLeaf ? "var(--pg-accent)" : "var(--pg-ink)" }}>
                {m.title}
              </span>
              {hasChildren && (
                <span style={{ opacity: 0.6, transform: isExpanded ? "rotate(90deg)" : "none", transition: "transform 0.15s", fontSize: "0.8rem" }}>
                  ›
                </span>
              )}
            </button>
            {hasChildren && isExpanded && (
              <div style={{ borderLeft: "1.5px solid var(--pg-border-soft)", marginLeft: "1.15rem", paddingLeft: "0.7rem", paddingBottom: "0.4rem", marginTop: "0.2rem" }}>
                {m.children!.map((c, i) => {
                  const isActive = active === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        if (onItemClick) onItemClick(c.id);
                        else handleSelectTopic(c.id);
                      }}
                      style={{
                        display: "flex", alignItems: "center", gap: "0.6rem", width: "100%",
                        padding: "0.45rem 0.5rem", background: isActive ? "var(--pg-surface-2)" : "transparent",
                        border: "none", borderRadius: 6, cursor: "pointer", textAlign: "left", fontFamily: "inherit",
                        borderLeft: isActive ? "3px solid var(--pg-accent)" : "3px solid transparent",
                      }}
                    >
                      <span style={childDot(isActive)} />
                      <span style={{ fontSize: "0.68rem", opacity: 0.45, fontVariantNumeric: "tabular-nums" }}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span style={{ flex: 1, fontSize: "0.83rem", fontWeight: isActive ? 700 : 500, color: isActive ? "var(--pg-accent)" : "var(--pg-ink)" }}>
                        {c.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)", paddingBottom: "4rem" }}>
      <TopNav />

      <PageHeader
        category="tools"
        activeKey="desk"
        titleTe="ఎఫెమరిస్ డెస్క్ & ఖగోళ నిరూపణలు"
        titleEn="Ephemeris Calculation Desk"
        subtitleTe="ఈ పంచాంగంలోని ప్రతి గణన వెనుక ఉన్న ఖగోళ పద్ధతులు, గణిత సూత్రాలు మరియు ప్రత్యక్ష సోపానాల నిరూపణ గైడ్"
        subtitleEn="Mathematical derivations, astronomical formulas & live worked examples behind every limb"
      />

      <main className="pg-page-shell">

        {/* ---- Mobile Screen Menu Bar Trigger ---- */}
        <div className="ephem-mobile-trigger no-print">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0.75rem 1rem",
              borderRadius: "8px",
              background: "var(--pg-surface-2)",
              border: "1px solid var(--pg-accent)",
              color: "var(--pg-ink)",
              fontWeight: 700,
              fontSize: "0.9rem",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
              marginBottom: "1rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", overflow: "hidden" }}>
              <span style={{ fontSize: "1.1rem" }}>📑</span>
              <span style={{ color: "var(--pg-accent)", fontWeight: 800, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                {selected?.title || (te ? "విషయసూచిక మెనూ" : "Document Outline")}
              </span>
            </div>
            <span style={{ fontSize: "0.78rem", background: "var(--pg-accent)", color: "#fff", padding: "0.25rem 0.65rem", borderRadius: "12px", flexShrink: 0, fontWeight: 700 }}>
              ☰ {te ? "విషయాలు (1-9)" : "Topics (1-9)"}
            </span>
          </button>
        </div>

        {/* ---- Mobile Modal Bottom Drawer ---- */}
        {mobileMenuOpen && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 300,
              background: "rgba(0,0,0,0.6)",
              backdropFilter: "blur(4px)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
            }}
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "var(--pg-surface)",
                borderTopLeftRadius: "16px",
                borderTopRightRadius: "16px",
                maxHeight: "82vh",
                display: "flex",
                flexDirection: "column",
                padding: "1rem",
                borderTop: "3px solid var(--pg-accent)",
                boxShadow: "0 -10px 30px rgba(0,0,0,0.3)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", paddingBottom: "0.5rem", borderBottom: "1px solid var(--pg-border)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 800, fontSize: "1.05rem", color: "var(--pg-accent)" }}>
                  <span>📑</span> {te ? "విషయసూచిక (Document Outline)" : "Document Outline"}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ border: "none", background: "none", fontSize: "1.3rem", cursor: "pointer", opacity: 0.7, padding: "0.2rem 0.5rem" }}
                >
                  ✕
                </button>
              </div>

              <div style={{ overflowY: "auto", flex: 1, paddingRight: "0.25rem" }}>
                {renderOutlineItems((id) => handleSelectTopic(id))}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "1.1rem", alignItems: "flex-start", flexWrap: "wrap" }}>
          {/* ---- Left: Desktop GDocs-style roadmap accordion nav ---- */}
          <nav
            className="glass-card ephem-desktop-nav no-print"
            style={{
              flex: "1 1 320px", minWidth: 280, maxWidth: 380,
              padding: "0.5rem", position: "sticky", top: 84,
              maxHeight: "calc(100vh - 110px)", overflowY: "auto",
            }}
          >
            {renderOutlineItems()}
          </nav>

          {/* ---- Right: content pane for whatever is selected ---- */}
          <section className="glass-card" style={{ flex: "3 1 560px", minWidth: 300, padding: "1.1rem 1.4rem" }}>
            {selected ? (
              <>
                <h2 style={{ fontSize: "1.05rem", color: "var(--pg-accent)", marginTop: 0, marginBottom: "0.6rem" }}>{selected.title}</h2>
                {selected.body}

                {active === "sunrise-sunset" && (
                  <SunriseWorkedLive
                    status={sunEphem.status}
                    dateLabel={today}
                    error={sunEphem.error}
                    ephem={sunEphem.value}
                    lat={loc?.lat ?? 0}
                    lon={loc?.lon ?? 0}
                    locationName={loc?.location_name ?? ""}
                  />
                )}

                {active === "tithi" && (
                  <AngaWorkedLive angaKey="tithi" status={daily.status} dateLabel={today} error={daily.error}
                    sunNir={sunNir} moonNir={moonNir} realLabel={tithi0 ? `${tithi0.tithi_name ?? `#${tithi0.no}`} (ends ${tithi0.end_time ?? "—"})` : undefined} />
                )}
                {active === "nakshatra" && (
                  <AngaWorkedLive angaKey="nakshatra" status={daily.status} dateLabel={today} error={daily.error}
                    sunNir={sunNir} moonNir={moonNir} realLabel={nak0 ? `${nak0.nakshatra_name ?? `#${nak0.no}`} (ends ${nak0.end_time ?? "—"})` : undefined} />
                )}
                {active === "yoga" && (
                  <AngaWorkedLive angaKey="yoga" status={daily.status} dateLabel={today} error={daily.error}
                    sunNir={sunNir} moonNir={moonNir} realLabel={yoga0 ? `${yoga0.yoga_name ?? `#${yoga0.no}`} (ends ${yoga0.end_time ?? "—"})` : undefined} />
                )}
                {active === "karana" && (
                  <AngaWorkedLive angaKey="karana" status={daily.status} dateLabel={today} error={daily.error}
                    sunNir={sunNir} moonNir={moonNir} realLabel={karana0 ? `${karana0.name} (ends ${karana0.end_time ?? "—"})` : undefined} />
                )}
                {active === "rasi" && (
                  <AngaWorkedLive angaKey="rasi" status={daily.status} dateLabel={today} error={daily.error}
                    sunNir={sunNir} moonNir={moonNir} realLabel={moonRasi(daily.value) ?? undefined} />
                )}

                {active === "ayanamsha" && (
                  <AyanamshaWorkedLive status={daily.status} dateLabel={today} error={daily.error} sunSayana={sunSayana} ayanamsaDeg={ayanamsaDeg} />
                )}

                {active === "sidereal-time" && (
                  <SiderealWorkedLive status={daily.status} dateLabel={today} error={daily.error} jd={jd} lon={loc?.lon} />
                )}

                {active === "lagna" && (
                  <LagnaWorkedLive status={daily.status} dateLabel={today} error={daily.error}
                    jd={jd} sunriseStr={sunriseStr} lat={loc?.lat} lon={loc?.lon} ayanamsaDeg={ayanamsaDeg} sunNir={sunNir} />
                )}

                {active === "pata" && (() => {
                  const ref = `${today}T00:00:00`;
                  const kinds: PataKindFull[] = ["vaidhriti", "vyatipata", "samanya", "pataabhava"];
                  return kinds.map((k) => (
                    <PataKindWorkedLive
                      key={k}
                      kind={k}
                      status={pataEvents.status}
                      dateLabel={today}
                      error={pataEvents.error}
                      event={findPataExample(pataEvents.value, k, ref)}
                    />
                  ));
                })()}
              </>
            ) : (
              <p style={p}>{te ? "ఎడమవైపు ఒక అంశాన్ని ఎంచుకోండి." : "Pick a topic on the left."}</p>
            )}
            <p style={{ fontSize: "0.75rem", opacity: 0.5, marginTop: "1.5rem", borderTop: "1px dashed var(--pg-border-soft)", paddingTop: "0.8rem" }}>
              Reference only — every number the app actually reports is computed from the source files in{" "}
              <code style={mono}>docs/Data/</code>, never interpolated or estimated beyond what those files cover.
            </p>
          </section>
        </div>
      </main>

      <style jsx global>{`
        @media (max-width: 840px) {
          .ephem-desktop-nav {
            display: none !important;
          }
          .ephem-mobile-trigger {
            display: block !important;
          }
        }
        @media (min-width: 841px) {
          .ephem-mobile-trigger {
            display: none !important;
          }
          .ephem-desktop-nav {
            display: block !important;
          }
        }
      `}</style>
    </div>
  );
}
