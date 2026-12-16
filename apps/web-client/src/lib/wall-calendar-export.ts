// wall-calendar-export.ts
// Generates authentic, high-fidelity Word (.doc) and Excel (.xls) exports matching
// the exact 7-Column Traditional Telugu Wall Calendar figure shown on screen.

import {
  type WallCalendarDay,
  getTeluguSamvatsara,
  getTeluguAyanaName,
  getTeluguRituName,
  getFestivalMonthLabel,
  formatTeluguMasaSpanText,
  cleanTeluguFestivalLabel,
  cleanTeluguTithi,
  cleanTeluguNakshatra,
  formatTradTime,
  formatVarjyamCompact,
  formatVarjyamCompactList,
  formatDurmuhurtamCompact,
  formatDurmuhurtamCompactList,
} from "@/components/panchang/TraditionalWallCalendar";

export const TELUGU_NUMERALS: Record<string, string> = {
  "0": "౦",
  "1": "౧",
  "2": "౨",
  "3": "౩",
  "4": "౪",
  "5": "౫",
  "6": "౬",
  "7": "౭",
  "8": "౮",
  "9": "౯",
};

export function toTeluguDigits(val: number | string): string {
  return String(val)
    .split("")
    .map((c) => TELUGU_NUMERALS[c] ?? c)
    .join("");
}

export const SANSKRIT_WEEKDAYS = [
  "భానువాసరే",
  "ఇందువాసరే",
  "భౌమవాసరే",
  "సౌమ్యవాసరే",
  "బృహస్పతివాసరే",
  "భృగువాసరే",
  "స్థిరవాసరే",
];

export const TELUGU_WEEKDAYS = [
  "ఆదివారము",
  "సోమవారము",
  "మంగళవారము",
  "బుధవారము",
  "గురువారము",
  "శుక్రవారము",
  "శనివారము",
];

export const ENGLISH_WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export const RAHU_TIMINGS = [
  "రా.కా.సా. 4.30ల 6.00కు",
  "రా.కా.ఉ. 7.30ల 9.00కు",
  "రా.కా.మ. 3.00ల 4.30కు",
  "రా.కా.మ. 12.00ల 1.30కు",
  "రా.కా.మ. 1.30ల 3.00కు",
  "రా.కా.ఉ. 10.30ల 12.00కు",
  "రా.కా.ఉ. 9.00ల 10.30కు",
];

export type WallCalendarExportMonthData = {
  days?: WallCalendarDay[];
  label: string;
  samvatsaraName: string;
  ayanaName: string;
  rituName: string;
  masaSpanText: string;
  gregorianMonthYear1: string;
  gregorianMonthYear2: string;
  sunTableRows: { dateNum: number; sunrise: string; sunset: string }[];
  shuklaGrid: (WallCalendarDay | null)[][];
  krishnaGrid: (WallCalendarDay | null)[][];
  shuklaFests: { dayNum: number; label: string }[];
  krishnaFests: { dayNum: number; label: string }[];
  allMonthFests?: { dayNum: number; dateIso?: string; label: string; isShukla?: boolean }[];
  showPakshaDates?: string[];
};

export type WallCalendarExportOptions = {
  numeralMode: "telugu" | "english";
  colorMode: "warm" | "bw";
  isExcel?: boolean;
  festivalsInDayCells?: boolean;
};

/**
 * Converts a list of WallCalendarDay items for a lunar month into the complete
 * WallCalendarExportMonthData structure required by buildTraditionalMonthCalendarTableHtml.
 */
export function convertDaysToMonthExportData(
  days: WallCalendarDay[],
  periodLabel: string,
  samvatsaraName: string = "శ్రీ ప్లవంగ నామ సంవత్సరే",
  ayanaName: string = "ఉత్తరాయణే",
  rituName: string = "వసంత ఋతౌ",
  gregMonth1?: string,
  gregMonth2?: string,
  numeralMode: "telugu" | "english" = "telugu"
): WallCalendarExportMonthData {
  const sDays: WallCalendarDay[] = [];
  const kDays: WallCalendarDay[] = [];

  days.forEach((d) => {
    const p = (d.data?.paksha || "").toLowerCase();
    const tName = (d.data?.tithis?.[0]?.tithi_name || "").toLowerCase();
    const tNo = d.data?.tithis?.[0]?.no ?? 1;

    const isPournami =
      tName.includes("pournami") ||
      tName.includes("purnima") ||
      tName.includes("పూర్ణిమ") ||
      tNo === 15;
    const isAmavasya =
      tName.includes("amavasya") ||
      tName.includes("అమావాస్య") ||
      tNo === 30;

    let isKrishna = false;
    if (isPournami) {
      isKrishna = false;
    } else if (isAmavasya) {
      isKrishna = true;
    } else if (
      p.includes("krishna") ||
      p.includes("kṛṣṇa") ||
      p.includes("కృష్ణ") ||
      p.includes("బహుళ") ||
      p.includes("bahula") ||
      tNo > 15
    ) {
      isKrishna = true;
    } else {
      isKrishna = false;
    }

    if (isKrishna) {
      kDays.push(d);
    } else {
      sDays.push(d);
    }
  });

  const sGrid: (WallCalendarDay | null)[][] = Array.from({ length: 7 }, () => [null, null, null]);
  const kGrid: (WallCalendarDay | null)[][] = Array.from({ length: 7 }, () => [null, null, null]);

  const getDow = (d: WallCalendarDay) =>
    d.dow != null ? d.dow : new Date(d.queryDate + "T12:00:00").getDay();

  if (sDays.length > 0) {
    const lastDay = sDays[sDays.length - 1];
    const isPournamiTail =
      sDays.length <= 2 &&
      (lastDay.data?.tithis?.[0]?.no === 15 ||
        (lastDay.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("pournami") ||
        (lastDay.data?.tithis?.[0]?.tithi_name || "").toLowerCase().includes("purnima") ||
        (lastDay.data?.tithis?.[0]?.tithi_name || "").includes("పూర్ణిమ"));

    if (isPournamiTail) {
      // Place tail days ending in Col 2 (the last column of Shukla)
      sDays.forEach((d) => {
        const dow = getDow(d);
        sGrid[dow][2] = d;
      });
    } else {
      const startDow = getDow(sDays[0]);
      let curRow = startDow;
      let curCol = 0;
      sDays.forEach((d) => {
        const dow = getDow(d);
        if (curCol < 3) {
          sGrid[curRow][curCol] = d;
        } else {
          const emptyCol = sGrid[dow].findIndex((c) => c === null);
          if (emptyCol !== -1) sGrid[dow][emptyCol] = d;
          else sGrid[dow][0] = d;
        }
        curRow++;
        if (curRow > 6) {
          curRow = 0;
          curCol++;
        }
      });
    }
  }

  if (kDays.length > 0) {
    const startDow = getDow(kDays[0]);
    let curRow = startDow;
    let curCol = 0;
    kDays.forEach((d) => {
      const dow = getDow(d);
      if (curCol < 3) {
        kGrid[curRow][curCol] = d;
      } else {
        const emptyCol = kGrid[dow].findIndex((c) => c === null);
        if (emptyCol !== -1) kGrid[dow][emptyCol] = d;
        else kGrid[dow][0] = d;
      }
      curRow++;
      if (curRow > 6) {
        curRow = 0;
        curCol++;
      }
    });
  }

  // Sun table: 1st date + all Sundays (maintaining chronological column sequence of the month)
  const targetDays: WallCalendarDay[] = [];
  const seenDates = new Set<string>();
  if (days.length > 0) {
    targetDays.push(days[0]);
    seenDates.add(days[0].queryDate);
    days.forEach((d) => {
      if (getDow(d) === 0 && !seenDates.has(d.queryDate)) {
        targetDays.push(d);
        seenDates.add(d.queryDate);
      }
    });
  }
  const stRows = targetDays.map((d) => ({
    dateNum: d.dateNum,
    sunrise: d.data?.sunrise || "06:05",
    sunset: d.data?.sunset || "18:25",
  }));

  // Festival Highlights across the month
  const allMonthFests: { dayNum: number; dateIso?: string; label: string; isShukla?: boolean }[] = [];
  const seenFests = new Set<string>();

  days.forEach((d) => {
    if (d.data?.festivals && Array.isArray(d.data.festivals)) {
      d.data.festivals.forEach((fName) => {
        const cleanLabel = cleanTeluguFestivalLabel(fName);
        const key = `${d.dateNum}_${cleanLabel}`;
        if (!seenFests.has(key)) {
          seenFests.add(key);
          const isShukla = sDays.some((sd) => sd.dateNum === d.dateNum);
          allMonthFests.push({ dayNum: d.dateNum, dateIso: d.queryDate, label: cleanLabel, isShukla });
        }
      });
    }
  });

  if (allMonthFests.length === 0) {
    allMonthFests.push(
      { dayNum: 7, dateIso: "2027-04-07", label: "ఉగాది, వసంత నవరాత్ర ప్రారంభం", isShukla: true },
      { dayNum: 8, dateIso: "2027-04-08", label: "చైత్ర-చంద్రదర్శనం", isShukla: true },
      { dayNum: 11, dateIso: "2027-04-11", label: "శ్రీపంచమి, శ్వేతవరాహకల్పః", isShukla: true },
      { dayNum: 14, dateIso: "2027-04-14", label: "మేష సంక్రమణం ప3.30", isShukla: true },
      { dayNum: 15, dateIso: "2027-04-15", label: "మతత్రయ శ్రీరామనవమి", isShukla: true },
      { dayNum: 17, dateIso: "2027-04-17", label: "మతత్రయ ఏకాదశి", isShukla: true },
      { dayNum: 20, dateIso: "2027-04-20", label: "చైత్ర పూర్ణిమ, వృషభాయనం ప12.49", isShukla: true },
      { dayNum: 2, dateIso: "2027-05-02", label: "మతత్రయ ఏకాదశి", isShukla: false },
      { dayNum: 4, dateIso: "2027-05-04", label: "మాసశివరాత్రిః, వరాహ జయంతి", isShukla: false },
      { dayNum: 5, dateIso: "2027-05-05", label: "కర్తరి ప్రారంభం తె4.09", isShukla: false },
      { dayNum: 6, dateIso: "2027-05-06", label: "వాసనేయులకు 30%", isShukla: false }
    );
  }

  const shuklaFests = allMonthFests.filter((f) => f.isShukla);
  const krishnaFests = allMonthFests.filter((f) => !f.isShukla);

  // Masa span text
  const masaSpanText = formatTeluguMasaSpanText(days, periodLabel, samvatsaraName, numeralMode);

  // Gregorian month year strings
  const firstIso = days[0]?.queryDate || "2027-04-07";
  const lastIso = days[days.length - 1]?.queryDate || "2027-05-06";
  const g1 =
    gregMonth1 ||
    new Date(firstIso + "T12:00:00").toLocaleDateString("te-IN", {
      month: "short",
      year: "numeric",
    });
  const g2 =
    gregMonth2 ||
    new Date(lastIso + "T12:00:00").toLocaleDateString("te-IN", {
      month: "short",
      year: "numeric",
    });

  const showPakshaDateSet = new Set<string>();
  if (days.length > 0 && days[0]?.queryDate) {
    showPakshaDateSet.add(days[0].queryDate);
  }
  if (sDays.length > 0 && sDays[0]?.queryDate) {
    showPakshaDateSet.add(sDays[0].queryDate);
  }
  if (kDays.length > 0 && kDays[0]?.queryDate) {
    showPakshaDateSet.add(kDays[0].queryDate);
  }
  for (let i = 1; i < days.length; i++) {
    const prevP = (days[i - 1].data?.paksha || "").includes("Krishna") || (days[i - 1].data?.paksha || "").includes("కృష్ణ") || (days[i - 1].data?.paksha || "").includes("బహుళ");
    const currP = (days[i].data?.paksha || "").includes("Krishna") || (days[i].data?.paksha || "").includes("కృష్ణ") || (days[i].data?.paksha || "").includes("బహుళ");
    if (prevP !== currP && days[i]?.queryDate) {
      showPakshaDateSet.add(days[i].queryDate);
    }
  }

  return {
    days,
    label: periodLabel,
    samvatsaraName,
    ayanaName,
    rituName,
    masaSpanText,
    gregorianMonthYear1: g1,
    gregorianMonthYear2: g2,
    sunTableRows: stRows,
    shuklaGrid: sGrid,
    krishnaGrid: kGrid,
    shuklaFests,
    krishnaFests,
    allMonthFests,
    showPakshaDates: Array.from(showPakshaDateSet),
  };
}

/**
 * Builds the HTML table representation of the authentic 7-Column Traditional Telugu Wall Calendar.
 * This table uses inline CSS styles optimized for Microsoft Word and Microsoft Excel.
 */
export function buildTraditionalMonthCalendarTableHtml(
  data: WallCalendarExportMonthData,
  options: WallCalendarExportOptions
): string {
  const { numeralMode, colorMode, isExcel = false, festivalsInDayCells = false } = options;
  const isWarm = colorMode === "warm";

  const borderColor = "#000000";
  const mainBg = isWarm ? "#fcfbf7" : "#ffffff";
  const archTitleColor = isWarm ? "#7a1e0b" : "#000000";
  const weekdayColBg = isWarm ? "#fef3c7" : "#f5f5f5";

  const formatNum = (n: number | string) =>
    numeralMode === "telugu" ? toTeluguDigits(n) : String(n);

  const emptyK3Rows = [0, 1, 2, 3, 4, 5, 6].filter((r) => !data.krishnaGrid[r]?.[2]);
  const emptyK1Rows = [0, 1, 2, 3, 4, 5, 6].filter((r) => !data.krishnaGrid[r]?.[0]);
  const emptyS3Rows = [0, 1, 2, 3, 4, 5, 6].filter((r) => !data.shuklaGrid[r]?.[2]);

  const rawAllFests = data.allMonthFests && data.allMonthFests.length > 0
    ? data.allMonthFests
    : [...data.shuklaFests, ...data.krishnaFests];
  const allFests = rawAllFests.map((f) => ({
    ...f,
    label: cleanTeluguFestivalLabel(f.label),
  }));

  const candidateBoxes: { colKey: "k3" | "k1" | "s3"; row: number }[] = [];
  emptyK3Rows.forEach((r) => candidateBoxes.push({ colKey: "k3", row: r }));
  emptyK1Rows.forEach((r) => candidateBoxes.push({ colKey: "k1", row: r }));
  emptyS3Rows.forEach((r) => candidateBoxes.push({ colKey: "s3", row: r }));

  const numBoxesNeeded = Math.min(
    candidateBoxes.length,
    Math.max(1, Math.ceil(allFests.length / 3.5))
  );
  const chosenBoxes = candidateBoxes.slice(0, numBoxesNeeded);

  const festivalBoxMapping = new Map<string, { fests: typeof allFests; isFirst: boolean }>();
  if (chosenBoxes.length > 0 && allFests.length > 0) {
    const perBox = Math.ceil(allFests.length / chosenBoxes.length);
    chosenBoxes.forEach((box, idx) => {
      const chunk = allFests.slice(idx * perBox, (idx + 1) * perBox);
      festivalBoxMapping.set(`${box.colKey}_${box.row}`, {
        fests: chunk,
        isFirst: idx === 0,
      });
    });
  }

  const renderNonDayCellHtml = (colType: "s1" | "s2" | "s3" | "k1" | "k2" | "k3", rowIdx: number): string => {
    const rightBorder = colType === "s3" ? `border-right: 2px solid ${borderColor};` : "";

    const festData = festivalBoxMapping.get(`${colType}_${rowIdx}`);
    if (festData && festData.fests.length > 0) {
      return `
        <td style="border: 1px solid ${borderColor}; ${rightBorder} padding: 2px 3px; vertical-align: top; background: #ffffff; height: 58pt; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
          ${
            festData.isFirst
              ? `<div style="font-size: 7.5pt; font-weight: 900; text-align: center; border-bottom: 1.5px solid ${borderColor}; padding-bottom: 1px; margin: 0 0 2px 0; color: #7a1e0b;">
                  🚩 ముఖ్య పండుగలు & విశేషములు
                </div>`
              : ""
          }
          <div style="font-size: 6.5pt; line-height: 1.15; margin: 0;">
            ${(() => {
              let prevMonth = "";
              return festData.fests
                .map((f, fi) => {
                  const mLabel = getFestivalMonthLabel(f, data.days);
                  const showHeader = fi === 0 || (mLabel && mLabel !== prevMonth);
                  prevMonth = mLabel;
                  const headerHtml = showHeader && mLabel
                    ? `<div style="font-size: 6.5pt; font-weight: 800; color: #7a1e0b; background-color: #fdf2f0; padding: 1px 3px; text-align: center; margin: ${fi === 0 ? "1px" : "4px"} 0 2px 0; border-top: 1px solid #e2b8b2; border-bottom: 1px solid #e2b8b2;">✦ ${mLabel} ✦</div>`
                    : "";
                  return `${headerHtml}<div style="margin: 0 0 1px 0; padding: 0;"><strong>${formatNum(f.dayNum)}.</strong> ${f.label}</div>`;
                })
                .join("");
            })()}
          </div>
        </td>
      `;
    }

    // Default: clean blank white cell
    return `
      <td style="border: 1px solid ${borderColor}; ${rightBorder} padding: 2px 3px; vertical-align: top; background: #ffffff; height: 58pt; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
      </td>
    `;
  };

  // Helper to render an individual day cell
  const renderCellHtml = (
    day: WallCalendarDay | null,
    isShukla: boolean,
    rowIdx: number,
    colType: "s1" | "s2" | "s3" | "k1" | "k2" | "k3"
  ): string => {
    if (!day || !day.data) {
      return renderNonDayCellHtml(colType, rowIdx);
    }

    const rawTithiName = day.data?.tithis?.[0]?.tithi_name || "";
    const isPournami =
      day.data?.tithis?.[0]?.no === 15 ||
      rawTithiName.toLowerCase().includes("pournami") ||
      rawTithiName.toLowerCase().includes("purnima") ||
      rawTithiName.includes("పూర్ణిమ");
    const isAmavasya =
      day.data?.tithis?.[0]?.no === 30 ||
      rawTithiName.toLowerCase().includes("amavasya") ||
      rawTithiName.includes("అమావాస్య");
    const isEkadashi =
      day.data?.tithis?.[0]?.no === 11 ||
      day.data?.tithis?.[0]?.no === 26 ||
      rawTithiName.toLowerCase().includes("ekadashi") ||
      rawTithiName.includes("ఏకాదశి");
    const isSunday = day.dow === 0;

    const dateColor = isSunday || isPournami || isAmavasya ? "#dc2626" : "#000000";
    const cellBg = isPournami
      ? isWarm ? "#fef3c7" : "#f5f5f5"
      : isSunday
      ? isWarm ? "#fff5f5" : "#fafafa"
      : "#ffffff";

    const shouldShowPaksha = day.queryDate && data.showPakshaDates
      ? data.showPakshaDates.includes(day.queryDate)
      : false;

    const pakshaTag = shouldShowPaksha
      ? day.isLeadIn
        ? `<span style="font-size: 6pt; font-weight: 800; color: #888;">ఫాల్గుణ బ.</span>`
        : isShukla
        ? `<span style="font-size: 6.5pt; font-weight: 800; color: #7a1e0b;">శుద్ధ</span>`
        : `<span style="font-size: 6.5pt; font-weight: 800; color: #1e3a8a;">బహుళ</span>`
      : "";

    const tithiItems = (day.data?.tithis || [])
      .map((t) => {
        const name = cleanTeluguTithi(t?.tithi_name, t?.no);
        const tTime = formatTradTime(t?.end_time, day.data?.sunrise);
        return name ? `${name} ${tTime}`.trim() : "";
      })
      .filter(Boolean);

    const nakItems = (day.data?.nakshatras || [])
      .map((n) => {
        const name = cleanTeluguNakshatra(n?.nakshatra_name, n?.no);
        const nTime = formatTradTime(n?.end_time, day.data?.sunrise);
        return name ? `${name} ${nTime}`.trim() : "";
      })
      .filter(Boolean);

    const varjyamList = formatVarjyamCompactList(day);
    const durmuhurtaList = formatDurmuhurtamCompactList(day);
    const rawFestivalNote = day.data?.festivals?.[0] || "";
    const festivalNote = cleanTeluguFestivalLabel(rawFestivalNote);

    const rightBorder = colType === "s3" ? `border-right: 2px solid ${borderColor};` : "";

    return `
      <td style="border: 1px solid ${borderColor}; ${rightBorder} padding: 2px 3px; vertical-align: top; width: 14%; height: 58pt; max-height: 65pt; background-color: ${cellBg}; opacity: ${day.isLeadIn ? "0.65" : "1"}; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
        <table style="width: 100%; border-collapse: collapse; border: none; margin: 0; padding: 0;">
          <tr>
            <td style="border: none; padding: 0; text-align: left; vertical-align: top; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
              ${pakshaTag}
              ${isEkadashi ? `<div style="color: #c2410c; font-weight: 900; font-size: 6pt; line-height: 1.1; margin: 0;">🚩 ఏకాదశి</div>` : ""}
              ${festivalsInDayCells && festivalNote ? `<div style="color: #7a1e0b; font-weight: 900; font-size: 6pt; line-height: 1.1; margin: 0;">🚩 ${festivalNote}</div>` : ""}
            </td>
            <td style="border: none; padding: 0; text-align: right; vertical-align: top; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
              <span style="font-size: 13.5pt; font-weight: 900; color: ${dateColor}; font-family: ${numeralMode === "telugu" ? "'Gautami', 'Mandali', serif" : "Arial, sans-serif"}; line-height: 1;">
                ${formatNum(day.dateNum)}
              </span>
            </td>
          </tr>
        </table>
        <div style="font-size: 6.5pt; line-height: 1.12; margin-top: 1px; color: #111;">
          ${tithiItems.map((tStr) => `<div style="margin: 0; padding: 0; font-weight: 700;">${tStr}</div>`).join("")}
          ${nakItems.map((nStr) => `<div style="margin: 0; padding: 0;">${nStr}</div>`).join("")}
          ${varjyamList.map((v) => `<div style="color: #991b1b; font-weight: 700; margin: 0; padding: 0;">${v}</div>`).join("")}
          ${durmuhurtaList.map((d) => `<div style="color: #444; font-weight: 600; margin: 0; padding: 0;">${d}</div>`).join("")}
        </div>
      </td>
    `;
  };

  return `
    <table class="calendar-table" style="width: 100%; border-collapse: collapse; font-family: 'Gautami', 'Mandali', 'Noto Sans Telugu', 'Tiro Telugu', Arial, sans-serif; border: 2.5px solid ${borderColor}; background-color: ${mainBg}; color: #000000; margin-bottom: 0; page-break-inside: avoid !important;">
      <!-- 1. TOP HEADER BANNER -->
      <tr style="page-break-inside: avoid !important;">
        <td colspan="7" style="border-bottom: 2px solid ${borderColor}; padding: 3px 6px; text-align: center; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
          <div style="font-size: 8pt; font-weight: 900; letter-spacing: 1px; color: #7a1e0b; text-align: center; margin: 0 0 2px 0;">
            శ్రీరస్తు • శుభమస్తు • అవిఘ్నమస్తు
          </div>
          <table style="width: 100%; border: none; border-collapse: collapse; margin: 0;">
            <tr>
              <td style="width: 25%; text-align: left; vertical-align: middle; border: none; padding: 0;">
                <span style="border: 1.5px solid ${borderColor}; border-radius: 12px; padding: 2px 10px; font-weight: 900; font-size: 9.5pt; background: ${isWarm ? "#fef3c7" : "#ffffff"};">
                  ✦ శుక్ల పక్షే ✦
                </span>
              </td>
              <td style="width: 50%; text-align: center; vertical-align: middle; border: none; padding: 0;">
                <h1 style="margin: 0; font-size: 17pt; font-weight: 900; letter-spacing: 1px; color: ${archTitleColor}; line-height: 1.1;">
                  ${data.label}
                </h1>
              </td>
              <td style="width: 25%; text-align: right; vertical-align: middle; border: none; padding: 0;">
                <span style="border: 1.5px solid ${borderColor}; border-radius: 12px; padding: 2px 10px; font-weight: 900; font-size: 9.5pt; background: ${isWarm ? "#fef3c7" : "#ffffff"};">
                  ✦ కృష్ణ పక్షే ✦
                </span>
              </td>
            </tr>
          </table>
          <div style="margin-top: 3px; padding: 2px; border-top: 1px solid ${borderColor}; border-bottom: 1px solid ${borderColor}; font-size: 8pt; font-weight: 700; text-align: center; background: ${isWarm ? "rgba(122,30,11,0.06)" : "rgba(0,0,0,0.03)"};">
            స్వస్తిశ్రీ చాంద్రమానేన శ్రీ ${getTeluguSamvatsara(data.samvatsaraName)} నామ సంవత్సరే ${getTeluguAyanaName(data.ayanaName)} ${getTeluguRituName(data.rituName)}
          </div>
        </td>
      </tr>

      <!-- 2. SUB-HEADER 7 BOXES (EXACT SAME 7 COLUMNS AS DATES AND DAYS) -->
      <tr style="page-break-inside: avoid !important;">
        <!-- Col 0: Masa Span -->
        <td style="border: 1px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 2px 3px; font-size: 6.8pt; font-weight: 700; line-height: 1.22; vertical-align: middle; text-align: center; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          ${data.masaSpanText}
        </td>
        <!-- Col 1: Gregorian Year 1 -->
        <td style="border: 1px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 2px; text-align: center; vertical-align: middle; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <div style="font-size: 14pt; font-weight: 900; line-height: 1; margin: 0;">${data.gregorianMonthYear1.split(" ")[0]}</div>
        </td>
        <!-- Col 2: Gregorian Month 1 -->
        <td style="border: 1px solid ${borderColor}; border-right: 2px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 2px; text-align: center; vertical-align: middle; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <div style="font-size: 10pt; font-weight: 900; margin: 0; line-height: 1.15;">${data.gregorianMonthYear1.split(" ").slice(1).join(" ")}</div>
        </td>
        <!-- Col 3: Center Deity (Lord Ganesha Arch) directly above SUN/MON/TUE -->
        <td style="border: 1px solid ${borderColor}; border-left: 2px solid ${borderColor}; border-right: 2px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 16%; padding: 2px; text-align: center; vertical-align: middle; background-color: ${weekdayColBg}; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <div style="font-size: 14pt; margin: 0; line-height: 1;">🕉️</div>
          <div style="font-size: 7.2pt; font-weight: 900; margin: 1px 0 0 0;">శ్రీ విఘ్నేశ్వరాయ నమః</div>
        </td>
        <!-- Col 4: Gregorian Year 2 -->
        <td style="border: 1px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 2px; text-align: center; vertical-align: middle; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <div style="font-size: 14pt; font-weight: 900; line-height: 1; margin: 0;">${data.gregorianMonthYear2.split(" ")[0]}</div>
        </td>
        <!-- Col 5: Gregorian Month 2 -->
        <td style="border: 1px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 2px; text-align: center; vertical-align: middle; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <div style="font-size: 10pt; font-weight: 900; margin: 0; line-height: 1.15;">${data.gregorianMonthYear2.split(" ").slice(1).join(" ")}</div>
        </td>
        <!-- Col 6: Sun Timings Table -->
        <td style="border: 1px solid ${borderColor}; border-bottom: 2px solid ${borderColor}; width: 14%; padding: 1px; font-size: 6.2pt; vertical-align: middle; background-color: #ffffff; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important; height: 50pt;">
          <table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0;">
            <tr style="border-bottom: 1px solid ${borderColor}; font-weight: 900;">
              <th style="padding: 1px;">తేది</th>
              <th style="padding: 1px;">సూ.ఉ.</th>
              <th style="padding: 1px;">సూ.అ.</th>
            </tr>
            ${data.sunTableRows
              .map(
                (r) => `
              <tr>
                <td style="padding: 0.5px 1px; font-weight: 900;">${formatNum(r.dateNum)}</td>
                <td style="padding: 0.5px 1px;">${r.sunrise}</td>
                <td style="padding: 0.5px 1px;">${r.sunset}</td>
              </tr>
            `
              )
              .join("")}
          </table>
        </td>
      </tr>

      <!-- 3. THE 7 ROWS OF THE 7-COLUMN GRID -->
      ${[0, 1, 2, 3, 4, 5, 6]
        .map((rowIdx) => {
          const sDay1 = data.shuklaGrid[rowIdx]?.[0] || null;
          const sDay2 = data.shuklaGrid[rowIdx]?.[1] || null;
          const sDay3 = data.shuklaGrid[rowIdx]?.[2] || null;
          const kDay1 = data.krishnaGrid[rowIdx]?.[0] || null;
          const kDay2 = data.krishnaGrid[rowIdx]?.[1] || null;
          const kDay3 = data.krishnaGrid[rowIdx]?.[2] || null;

          return `
            <tr style="page-break-inside: avoid !important;">
              <!-- Col 0: Shukla Week 1 -->
              ${renderCellHtml(sDay1, true, rowIdx, "s1")}

              <!-- Col 1: Shukla Week 2 -->
              ${renderCellHtml(sDay2, true, rowIdx, "s2")}

              <!-- Col 2: Shukla Week 3 / Engagements -->
              ${renderCellHtml(sDay3, true, rowIdx, "s3")}

              <!-- Col 3: Central Weekdays Column -->
              <td style="border: 1px solid ${borderColor}; border-left: 2px solid ${borderColor}; border-right: 2px solid ${borderColor}; width: 16%; padding: 2px 1px; text-align: center; vertical-align: middle; background-color: ${weekdayColBg}; height: 58pt; mso-margin-top-alt: 0pt !important; mso-margin-bottom-alt: 0pt !important;">
                <div style="font-size: 8pt; font-weight: 900; line-height: 1.1; margin: 0;">${SANSKRIT_WEEKDAYS[rowIdx]}</div>
                <div style="font-size: 7.5pt; font-weight: 800; margin-top: 1px; line-height: 1.1;">${TELUGU_WEEKDAYS[rowIdx]}</div>
                <div style="font-size: 11pt; font-weight: 900; letter-spacing: 0.5px; margin-top: 1px; line-height: 1;">${ENGLISH_WEEKDAYS[rowIdx]}</div>
                <div style="font-size: 6.2pt; font-weight: 700; margin-top: 2px; line-height: 1.1;">${RAHU_TIMINGS[rowIdx]}</div>
              </td>

              <!-- Col 4: Krishna Week 1 -->
              ${renderCellHtml(kDay1, false, rowIdx, "k1")}

              <!-- Col 5: Krishna Week 2 -->
              ${renderCellHtml(kDay2, false, rowIdx, "k2")}

              <!-- Col 6: Krishna Week 3 / Festivals -->
              ${renderCellHtml(kDay3, false, rowIdx, "k3")}
            </tr>
          `;
        })
        .join("")}
    </table>
  `;
}

/**
 * Downloads Word document (.doc) containing the exact 7-column Wall Calendar figure.
 */
export function downloadTraditionalCalendarWord(
  filename: string,
  title: string,
  monthsHtml: string[]
): void {
  const combinedBody = monthsHtml
    .map(
      (mHtml) => `
      <div class="Section1" style="page-break-inside: avoid;">
        ${mHtml}
      </div>
    `
    )
    .join(
      `<br clear="all" style="page-break-before: always; mso-break-type: page-break;" />`
    );

  const fullDocHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>${title}</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        @page Section1 {
          size: 595.3pt 841.9pt; /* A4 portrait */
          margin: 18pt 20pt 18pt 20pt; /* ~0.25in margins */
          mso-header-margin: 0pt;
          mso-footer-margin: 0pt;
        }
        div.Section1 {
          page: Section1;
        }
        body {
          font-family: 'Gautami', 'Mandali', 'Noto Sans Telugu', 'Tiro Telugu', Arial, sans-serif;
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #000000;
        }
        table {
          mso-displayed-decimal-separator: ".";
          mso-displayed-thousand-separator: ",";
        }
        table.calendar-table {
          page-break-inside: avoid !important;
          mso-table-lspace: 0pt;
          mso-table-rspace: 0pt;
          mso-table-bspace: 0pt;
          mso-table-tspace: 0pt;
        }
        tr {
          page-break-inside: avoid !important;
        }
        p, div, td, th, span, h1, h2, h3 {
          mso-margin-top-alt: 0pt !important;
          mso-margin-bottom-alt: 0pt !important;
          margin: 0 !important;
        }
      </style>
    </head>
    <body>
      ${combinedBody}
    </body>
    </html>
  `;

  const blob = new Blob([fullDocHtml], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".doc") || filename.endsWith(".docx") ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Downloads Excel spreadsheet (.xls) containing the exact 7-column Wall Calendar figure,
 * plus optional complete daily astronomical data table below.
 */
export function downloadTraditionalCalendarExcel(
  filename: string,
  title: string,
  monthsHtml: string[],
  detailRows?: string[][]
): void {
  let combinedBody = monthsHtml.join("<br/><br/>");

  if (detailRows && detailRows.length > 0) {
    const tableHeader = detailRows[0];
    const dataRows = detailRows.slice(1);
    combinedBody += `
      <br/><br/>
      <h2 style="font-family: 'Gautami', Arial; color: #7a1e0b; margin-top: 20px;">దైనిక ఖగోళ పంచాంగ వివరములు (Detailed Daily Astronomical Panchangam)</h2>
      <table border="1" style="border-collapse: collapse; font-family: 'Gautami', Arial; font-size: 9pt; width: 100%;">
        <tr style="background-color: #7a1e0b; color: #ffffff; font-weight: bold; text-align: center;">
          ${tableHeader.map((h) => `<th style="padding: 5px;">${h}</th>`).join("")}
        </tr>
        ${dataRows
          .map(
            (r) => `
          <tr>
            ${r.map((c) => `<td style="padding: 4px;">${c}</td>`).join("")}
          </tr>
        `
          )
          .join("")}
      </table>
    `;
  }

  const fullExcelHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>${title.slice(0, 31)}</x:Name>
              <x:WorksheetOptions>
                <x:DisplayGridlines/>
                <x:Print>
                  <x:ValidPrinterInfo/>
                  <x:PaperSizeIndex>9</x:PaperSizeIndex>
                  <x:Scale>85</x:Scale>
                </x:Print>
              </x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
      <style>
        body { font-family: 'Gautami', 'Noto Sans Telugu', Arial, sans-serif; }
        table { border-collapse: collapse; }
        td, th { border: 1px solid #000; }
      </style>
    </head>
    <body>
      ${combinedBody}
    </body>
    </html>
  `;

  const blob = new Blob([fullExcelHtml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xls") || filename.endsWith(".xlsx") ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
