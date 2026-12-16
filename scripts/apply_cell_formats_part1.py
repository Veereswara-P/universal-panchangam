import re

path = 'apps/web-client/src/app/panchang-table/page.tsx'
with open(path, 'r', encoding='utf-8') as f:
    text = f.read()

# 1. Type definitions
type_target = '''const TOTAL_COLUMNS = 21;
type ColumnVisibility = boolean[];
const DEFAULT_COLUMN_ORDER = Array.from({ length: TOTAL_COLUMNS }, (_, index) => index);
type DinaPramanamMode = "gadiyalu" | "hrs";'''

type_replacement = '''const TOTAL_COLUMNS = 21;
type ColumnVisibility = boolean[];
const DEFAULT_COLUMN_ORDER = Array.from({ length: TOTAL_COLUMNS }, (_, index) => index);
type DinaPramanamMode = "gadiyalu" | "hrs";

export type AngaFormatStyle = "traditional" | "standard" | "clock" | "ghatis" | "name_only";
export type TimeFormatStyle = "telugu" | "clock12" | "clock24";
export type PeriodRangeStyle = "telugu_range" | "telugu_hyphen" | "clock12" | "clock24";
export type DinaPramanamStyle = "ghatis_hyphen" | "ghatis_decimal" | "hours_min" | "hours_decimal";
export type NumeralsStyle = "telugu" | "english";
export type DateFormatStyle = "long" | "short" | "day_month";

export type CellFormatSettings = {
  angaFormat: AngaFormatStyle;
  karanaFormat: "traditional" | "clock12" | "name_only";
  sunriseFormat: TimeFormatStyle;
  inauspiciousFormat: PeriodRangeStyle;
  dinaPramanamFormat: DinaPramanamStyle;
  varjyamFormat: "ghatis_clock" | "clock_only" | "ghatis_only";
  pataluFormat: "full" | "mid_only" | "name_only";
  numerals: NumeralsStyle;
  dateFormat: DateFormatStyle;
};

const DEFAULT_CELL_FORMATS: CellFormatSettings = {
  angaFormat: "traditional",
  karanaFormat: "traditional",
  sunriseFormat: "clock12",
  inauspiciousFormat: "telugu_range",
  dinaPramanamFormat: "ghatis_hyphen",
  varjyamFormat: "ghatis_clock",
  pataluFormat: "full",
  numerals: "telugu",
  dateFormat: "long",
};'''

assert type_target in text, "type_target not found"
text = text.replace(type_target, type_replacement, 1)

# 2. Helpers block
old_helpers_target = '''function formatTime12h(time24: string | null | undefined): string {
  if (!time24 || !time24.includes(":")) return time24 ?? "—";
  const parts = time24.split(":");
  let h = parseInt(parts[0]!, 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}'''

new_helpers_block = '''function toTeluguDigits(val: string | number | null | undefined, english = false): string {
  if (val == null) return "—";
  if (english) return String(val);
  return String(val).replace(/\\d/g, (d) => TELUGU_DIGITS[Number(d)] ?? d);
}

function parseClockParts(timeStr: string | null | undefined): { h24: number; h12: number; mins: string; ampm: "AM" | "PM"; nextDay?: string } | null {
  if (!timeStr) return null;
  const m = timeStr.match(/(\\d{1,2}):(\\d{2})\\s*(AM|PM)?(?:,\\s*([A-Za-z0-9\\s]+))?/i);
  if (!m) return null;
  let h = parseInt(m[1]!, 10);
  const mins = m[2]!;
  const ampmRaw = m[3]?.toUpperCase();
  const nextDay = m[4]?.trim();

  let h24 = h;
  let ampm: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  if (ampmRaw === "PM") {
    ampm = "PM";
    if (h < 12) h24 = h + 12;
  } else if (ampmRaw === "AM") {
    ampm = "AM";
    if (h === 12) h24 = 0;
  } else {
    h24 = h % 24;
    ampm = h24 >= 12 ? "PM" : "AM";
  }

  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;

  return { h24, h12, mins, ampm, nextDay };
}

function getTeluguPeriod(h24: number): { short: string; full: string } {
  // ఉ = ఉదయం (02:00 - 11:59)
  // మ = మధ్యాహ్నం (12:00 - 15:59)
  // సా = సాయంత్రం (16:00 - 19:59)
  // రా = రాత్రి (20:00 - 01:59)
  if (h24 >= 2 && h24 < 12) {
    return { short: "ఉ", full: "ఉదయం" };
  } else if (h24 >= 12 && h24 < 16) {
    return { short: "మ", full: "మధ్యాహ్నం" };
  } else if (h24 >= 16 && h24 < 20) {
    return { short: "సా", full: "సాయంత్రం" };
  } else {
    return { short: "రా", full: "రాత్రి" };
  }
}

function formatGhatis(ghatis: string | number | null | undefined, style: "hyphen" | "dots", english: boolean): string {
  if (ghatis == null) return "";
  const str = String(ghatis).trim();
  const parts = str.split(/[.:]/);
  let res = "";
  if (style === "hyphen") {
    res = parts.length >= 2 ? `${parts[0]}-${parts[1]}` : parts[0] || "";
  } else {
    res = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : parts[0] || "";
  }
  return toTeluguGhatiDigits(res, english);
}

function formatSunriseSunset(
  time24: string | null | undefined,
  isSunset: boolean,
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!time24 || !time24.includes(":")) return time24 ?? "—";
  const p = parseClockParts(time24);
  if (!p) return time24;

  if (settings.sunriseFormat === "clock24") {
    return `${String(p.h24).padStart(2, "0")}:${p.mins}`;
  }
  if (settings.sunriseFormat === "telugu" && te) {
    const per = isSunset ? "సా" : "ఉ";
    return `${per} ${String(p.h12).padStart(2, "0")}:${p.mins}కు`;
  }
  return `${String(p.h12).padStart(2, "0")}:${p.mins} ${p.ampm}`;
}

function formatInauspiciousRange(
  rawStr: string | null | undefined,
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!rawStr || rawStr === "N/A" || !rawStr.includes("to")) return rawStr || "—";
  const parts = rawStr.split("to").map((s) => s.trim());
  const p1 = parseClockParts(parts[0]);
  const p2 = parseClockParts(parts[1]);
  if (!p1 || !p2) return rawStr;

  if (settings.inauspiciousFormat === "clock24") {
    const s24 = `${String(p1.h24).padStart(2, "0")}:${p1.mins}`;
    const e24 = `${String(p2.h24).padStart(2, "0")}:${p2.mins}`;
    return `${s24} - ${e24}`;
  }
  if (settings.inauspiciousFormat === "clock12" || !te) {
    return `${String(p1.h12).padStart(2, "0")}:${p1.mins} ${p1.ampm} to ${String(p2.h12).padStart(2, "0")}:${p2.mins} ${p2.ampm}`;
  }
  const per1 = getTeluguPeriod(p1.h24);
  const t1 = `${String(p1.h12).padStart(2, "0")}:${p1.mins}`;
  const t2 = `${String(p2.h12).padStart(2, "0")}:${p2.mins}`;
  if (settings.inauspiciousFormat === "telugu_hyphen") {
    return `${per1.short} ${t1} - ${t2}కు`;
  }
  return `${per1.short} ${t1} నుండి ${t2} వరకు`;
}

function formatDinaPramanamValue(
  data: PanchangData,
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!data.dina_pramanam) return "—";
  let hours = 0;
  if (typeof data.dina_pramanam === "string") {
    const m = data.dina_pramanam.match(/([\\d.]+)\\s*hours/);
    if (!m) return data.dina_pramanam;
    hours = parseFloat(m[1]!);
  } else {
    hours = data.dina_pramanam.hours;
  }
  const isEng = settings.numerals === "english";

  if (settings.dinaPramanamFormat === "ghatis_hyphen") {
    const totalGhatis = hours * 2.5;
    const g = Math.floor(totalGhatis);
    const vg = Math.round((totalGhatis - g) * 60);
    const gStr = String(g).padStart(2, "0");
    const vgStr = String(vg).padStart(2, "0");
    return toTeluguGhatiDigits(`${gStr}-${vgStr}`, isEng);
  }
  if (settings.dinaPramanamFormat === "ghatis_decimal") {
    const totalGhatis = (hours * 2.5).toFixed(2);
    return toTeluguGhatiDigits(totalGhatis, isEng);
  }
  if (settings.dinaPramanamFormat === "hours_min") {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    if (te) {
      return `${toTeluguGhatiDigits(h, isEng)}గం ${toTeluguGhatiDigits(m, isEng)}ని`;
    }
    return `${h}h ${m}m`;
  }
  return `${toTeluguGhatiDigits(hours.toFixed(2), isEng)} ${te ? "గంటలు" : "hrs"}`;
}

function formatEnglishDateCell(value: string | null | undefined, style: DateFormatStyle, te: boolean): string {
  if (value == null || !String(value).trim()) return "—";
  const raw = String(value).trim();
  const isoMatch = raw.match(/\\d{4}-\\d{2}-\\d{2}/);
  const d = isoMatch ? new Date(`${isoMatch[0]}T12:00:00`) : new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;

  if (style === "short") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${day}-${m}-${y}`;
  }
  if (style === "day_month") {
    if (!te) return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    return d.toLocaleDateString("te-IN", { day: "2-digit", month: "short" });
  }
  if (!te) return d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  return d.toLocaleDateString("te-IN", { day: "2-digit", month: "long", year: "numeric" });
}

function formatTime12h(time24: string | null | undefined): string {
  if (!time24 || !time24.includes(":")) return time24 ?? "—";
  const parts = time24.split(":");
  let h = parseInt(parts[0]!, 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}'''

assert old_helpers_target in text, "old_helpers_target not found"
text = text.replace(old_helpers_target, new_helpers_block, 1)

# 3. Replace formatTnyList, formatKaranaList, formatAuspiciousList
old_anga_funcs = '''function formatTnyList(
  items: TnyItem[] | undefined,
  key: "tithi_name" | "nakshatra_name" | "yoga_name",
  localizeName: (value: string | null | undefined) => string,
  english = false,
): string {
  if (!items?.length) return "—";
  return items
    .map((x) => {
      const rawLabel = x[key] ?? `#${x.no}`;
      const label = localizeName(rawLabel) || rawLabel;
      const gh = x.ghatis ? ` ${toTeluguGhatiDigits(x.ghatis, english)}` : "";
      const when = x.end_time ? ` (${x.end_time})` : "";
      return `${label}${gh}${when}`;
    })
    .join(", ");
}

function formatKaranaList(data: PanchangData, localizeName: (value: string | null | undefined) => string): string {
  if (!data.karanas?.length) return "—";
  return data.karanas.map((k) => `${localizeName(k.name) || k.name} ${k.end_time}`).join(", ");
}

function formatAuspiciousList(data: PanchangData, key: "varjyam" | "amrita"): string {
  if (!data.auspicious?.length) return "—";
  return data.auspicious.map((x) => x[key]).filter(Boolean).join(", ") || "—";
}'''

new_anga_funcs = '''function formatTnyList(
  items: TnyItem[] | undefined,
  key: "tithi_name" | "nakshatra_name" | "yoga_name",
  localizeName: (value: string | null | undefined) => string,
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!items?.length) return "—";
  const { angaFormat, numerals } = settings;
  const isEnglishDigits = numerals === "english";

  return items
    .map((x) => {
      const rawLabel = x[key] ?? `#${x.no}`;
      const name = localizeName(rawLabel) || rawLabel;
      if (angaFormat === "name_only") return name;

      const ghHyphen = formatGhatis(x.ghatis, "hyphen", isEnglishDigits);
      const ghDots = formatGhatis(x.ghatis, "dots", isEnglishDigits);

      if (angaFormat === "ghatis") {
        return ghHyphen ? `${name} ${ghHyphen}` : name;
      }

      const p = parseClockParts(x.end_time);
      if (!p) {
        return ghHyphen ? `${name} ${ghHyphen}` : name;
      }

      const period = getTeluguPeriod(p.h24);
      const nextDayLabel = p.nextDay ? ` (${te ? "మరుసటి రోజు" : p.nextDay})` : "";

      if (angaFormat === "clock") {
        if (te) {
          return `${name} ${period.short} ${p.h12}:${p.mins}కు${nextDayLabel}`;
        } else {
          return `${name} ${p.h12}:${p.mins} ${p.ampm}${nextDayLabel}`;
        }
      }

      if (angaFormat === "standard") {
        return `${name} ${ghDots} (${x.end_time})`;
      }

      // Default / Traditional: [తిథి] [ఘ-వి] [ఉ/మ/సా/రా] [HH:MM]కు
      if (te) {
        return `${name} ${ghHyphen} ${period.short} ${p.h12}:${p.mins}కు${nextDayLabel}`;
      } else {
        const pEn = p.h24 >= 12 && p.h24 < 16 ? "Aft" : p.h24 >= 16 && p.h24 < 20 ? "Eve" : p.h24 >= 20 || p.h24 < 2 ? "Night" : "Morn";
        return `${name} ${ghHyphen} ${pEn} ${p.h12}:${p.mins} ${p.ampm}${nextDayLabel}`;
      }
    })
    .join(", ");
}

function formatKaranaList(
  data: PanchangData,
  localizeName: (value: string | null | undefined) => string,
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!data.karanas?.length) return "—";
  return data.karanas
    .map((k) => {
      const name = localizeName(k.name) || k.name;
      if (settings.karanaFormat === "name_only") return name;
      const p = parseClockParts(k.end_time);
      if (!p) return `${name} ${k.end_time}`;
      if (settings.karanaFormat === "clock12" || !te) {
        return `${name} ${p.h12}:${p.mins} ${p.ampm}`;
      }
      const period = getTeluguPeriod(p.h24);
      return `${name} ${period.short} ${p.h12}:${p.mins}కు`;
    })
    .join(", ");
}

function formatAuspiciousList(
  data: PanchangData,
  key: "varjyam" | "amrita",
  settings: CellFormatSettings,
  te: boolean,
): string {
  if (!data.auspicious?.length) return "—";
  const items = data.auspicious
    .map((x) => x[key])
    .filter((v): v is string => Boolean(v && v !== "N/A"));
  if (!items.length) return "—";
  return items.map((raw) => formatInauspiciousRange(raw, settings, te)).join(", ");
}'''

assert old_anga_funcs in text, "old_anga_funcs not found"
text = text.replace(old_anga_funcs, new_anga_funcs, 1)

# 4. Add state for cellFormats
state_target = '''  const [draftLocationPresetId, setDraftLocationPresetId] = useState(locationPresetId);
  const [draftCustomLat, setDraftCustomLat] = useState(customLat);
  const [draftCustomLon, setDraftCustomLon] = useState(customLon);'''

state_replacement = '''  const [draftLocationPresetId, setDraftLocationPresetId] = useState(locationPresetId);
  const [draftCustomLat, setDraftCustomLat] = useState(customLat);
  const [draftCustomLon, setDraftCustomLon] = useState(customLon);

  const [cellFormats, setCellFormats] = useState<CellFormatSettings>(() => ({ ...DEFAULT_CELL_FORMATS }));
  const [draftCellFormats, setDraftCellFormats] = useState<CellFormatSettings>(() => ({ ...DEFAULT_CELL_FORMATS }));'''

assert state_target in text, "state_target not found"
text = text.replace(state_target, state_replacement, 1)

# 5. Hydration from localStorage
hydration_target = '''      const p = localStorage.getItem("pt-planets");
      if (p) {
        const arr = JSON.parse(p);
        if (Array.isArray(arr)) {
          const set = new Set<string>(arr);
          setSelectedPlanets(set); setDraftSelectedPlanets(new Set(set));
        }
      }'''

hydration_replacement = '''      const p = localStorage.getItem("pt-planets");
      if (p) {
        const arr = JSON.parse(p);
        if (Array.isArray(arr)) {
          const set = new Set<string>(arr);
          setSelectedPlanets(set); setDraftSelectedPlanets(new Set(set));
        }
      }
      const savedFormats = localStorage.getItem("pt-cell-formats");
      if (savedFormats) {
        const parsed = JSON.parse(savedFormats);
        if (parsed && typeof parsed === "object") {
          setCellFormats((prev) => ({ ...prev, ...parsed }));
          setDraftCellFormats((prev) => ({ ...prev, ...parsed }));
        }
      }'''

assert hydration_target in text, "hydration_target not found"
text = text.replace(hydration_target, hydration_replacement, 1)

# 6. openFilters update
open_target = '''    setDraftLocationPresetId(locationPresetId);
    setDraftCustomLat(customLat);
    setDraftCustomLon(customLon);
    setFiltersOpen(true);
  }, [monthBasis, grahaMode, grahaScope, bhuktiMode, dinaPramanamMode, locationPresetId, customLat, customLon, visibleCols, columnOrder, metaLines, selectedPlanets]);'''

open_replacement = '''    setDraftLocationPresetId(locationPresetId);
    setDraftCustomLat(customLat);
    setDraftCustomLon(customLon);
    setDraftCellFormats({ ...cellFormats });
    setFiltersOpen(true);
  }, [monthBasis, grahaMode, grahaScope, bhuktiMode, dinaPramanamMode, locationPresetId, customLat, customLon, visibleCols, columnOrder, metaLines, selectedPlanets, cellFormats]);'''

assert open_target in text, "open_target not found"
text = text.replace(open_target, open_replacement, 1)

# 7. applyFilters update
apply_target = '''    setLocationPresetId(draftLocationPresetId);
    writeSharedLocationId(draftLocationPresetId);   // share across tabs
    setSharedLocId(draftLocationPresetId);
    setCustomLat(draftCustomLat);
    setCustomLon(draftCustomLon);
    setFiltersOpen(false);
  }, [draftMonthBasis, draftGrahaMode, draftGrahaScope, draftVisibleCols, draftColumnOrder, draftMetaLines, draftSelectedPlanets, draftBhuktiMode, draftDinaPramanamMode, draftLocationPresetId, draftCustomLat, draftCustomLon, setSharedLocId]);'''

apply_replacement = '''    setLocationPresetId(draftLocationPresetId);
    writeSharedLocationId(draftLocationPresetId);   // share across tabs
    setSharedLocId(draftLocationPresetId);
    setCustomLat(draftCustomLat);
    setCustomLon(draftCustomLon);
    setCellFormats({ ...draftCellFormats });
    try {
      localStorage.setItem("pt-cell-formats", JSON.stringify(draftCellFormats));
    } catch { /* ignore */ }
    setFiltersOpen(false);
  }, [draftMonthBasis, draftGrahaMode, draftGrahaScope, draftVisibleCols, draftColumnOrder, draftMetaLines, draftSelectedPlanets, draftBhuktiMode, draftDinaPramanamMode, draftLocationPresetId, draftCustomLat, draftCustomLon, draftCellFormats, setSharedLocId]);'''

assert apply_target in text, "apply_target not found"
text = text.replace(apply_target, apply_replacement, 1)

with open(path, 'w', encoding='utf-8') as f:
    f.write(text)

print("Part 1: Types, helpers, state and hooks successfully updated!")

