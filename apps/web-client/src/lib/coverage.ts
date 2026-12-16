/**
 * Pilot coverage window the whole application currently handles.
 *
 * Data (Sun POS.OUT + Moon RA/Dec PDF) is only reliable in this span, so every
 * date/month picker across the app is clamped to it. Widen these two constants
 * when the ephemeris coverage grows — all pickers pick it up automatically.
 */
export const COVERAGE_MIN = "2027-04-01"; // inclusive ISO date (YYYY-MM-DD)
export const COVERAGE_MAX = "2028-04-17";

/** `<input type="month">` bounds (YYYY-MM), derived from the day bounds. */
export const COVERAGE_MONTH_MIN = COVERAGE_MIN.slice(0, 7);
export const COVERAGE_MONTH_MAX = COVERAGE_MAX.slice(0, 7);

/** Clamp an ISO date string into [COVERAGE_MIN, COVERAGE_MAX]. Empty stays empty. */
export function clampToCoverage(iso: string): string {
  if (!iso) return iso;
  if (iso < COVERAGE_MIN) return COVERAGE_MIN;
  if (iso > COVERAGE_MAX) return COVERAGE_MAX;
  return iso;
}

/** True when an ISO date falls within the handled window. */
export function isWithinCoverage(iso: string): boolean {
  return !!iso && iso >= COVERAGE_MIN && iso <= COVERAGE_MAX;
}

export type LunarMonthMeta = {
  no: number;
  nameTe: string;
  nameEn: string;
  range: string;
  anchor: string;
};

export const PLAVANGA_LUNAR_MONTHS: LunarMonthMeta[] = [
  { no: 1, nameTe: "చైత్ర మాసం", nameEn: "Chaitra", range: "7 ఏప్రిల్ – 6 మే 2027", anchor: "2027-04-07" },
  { no: 2, nameTe: "వైశాఖ మాసం", nameEn: "Vaishakha", range: "7 మే – 4 జూన్ 2027", anchor: "2027-05-07" },
  { no: 3, nameTe: "జ్యేష్ఠ మాసం", nameEn: "Jyeshtha", range: "5 జూన్ – 4 జూలై 2027", anchor: "2027-06-05" },
  { no: 4, nameTe: "ఆషాఢ మాసం", nameEn: "Ashadha", range: "5 జూలై – 2 ఆగస్టు 2027", anchor: "2027-07-05" },
  { no: 5, nameTe: "శ్రావణ మాసం", nameEn: "Shravana", range: "3 ఆగస్టు – 31 ఆగస్టు 2027", anchor: "2027-08-03" },
  { no: 6, nameTe: "భాద్రపద మాసం", nameEn: "Bhadrapada", range: "1 సెప్టెంబర్ – 30 సెప్టెంబర్ 2027", anchor: "2027-09-01" },
  { no: 7, nameTe: "ఆశ్వయుజ మాసం", nameEn: "Ashwayuja", range: "1 అక్టోబర్ – 29 అక్టోబర్ 2027", anchor: "2027-10-01" },
  { no: 8, nameTe: "కార్తిక మాసం", nameEn: "Kartika", range: "30 అక్టోబర్ – 28 నవంబర్ 2027", anchor: "2027-10-30" },
  { no: 9, nameTe: "మార్గశిర మాసం", nameEn: "Margashira", range: "29 నవంబర్ – 27 డిసెంబర్ 2027", anchor: "2027-11-29" },
  { no: 10, nameTe: "పుష్య మాసం", nameEn: "Pushya", range: "28 డిసెంబర్ – 26 జనవరి 2028", anchor: "2027-12-28" },
  { no: 11, nameTe: "మాఘ మాసం", nameEn: "Magha", range: "27 జనవరి – 25 ఫిబ్రవరి 2028", anchor: "2028-01-27" },
  { no: 12, nameTe: "ఫాల్గుణ మాసం", nameEn: "Phalguna", range: "26 ఫిబ్రవరి – 26 మార్చి 2028", anchor: "2028-02-26" },
];

/** Full list of all lunar months covered in the ephemeris window (March 2027 to April 2028) */
export const ALL_COVERED_LUNAR_MONTHS: LunarMonthMeta[] = [
  { no: 0, nameTe: "ఫాల్గుణ మాసం (2027)", nameEn: "Phalguna (2027)", range: "22 మార్చి – 6 ఏప్రిల్ 2027", anchor: "2027-03-22" },
  { no: 1, nameTe: "చైత్ర మాసం", nameEn: "Chaitra", range: "7 ఏప్రిల్ – 6 మే 2027", anchor: "2027-04-07" },
  { no: 2, nameTe: "వైశాఖ మాసం", nameEn: "Vaishakha", range: "7 మే – 4 జూన్ 2027", anchor: "2027-05-07" },
  { no: 3, nameTe: "జ్యేష్ఠ మాసం", nameEn: "Jyeshtha", range: "5 జూన్ – 4 జూలై 2027", anchor: "2027-06-05" },
  { no: 4, nameTe: "ఆషాఢ మాసం", nameEn: "Ashadha", range: "5 జూలై – 2 ఆగస్టు 2027", anchor: "2027-07-05" },
  { no: 5, nameTe: "శ్రావణ మాసం", nameEn: "Shravana", range: "3 ఆగస్టు – 31 ఆగస్టు 2027", anchor: "2027-08-03" },
  { no: 6, nameTe: "భాద్రపద మాసం", nameEn: "Bhadrapada", range: "1 సెప్టెంబర్ – 30 సెప్టెంబర్ 2027", anchor: "2027-09-01" },
  { no: 7, nameTe: "ఆశ్వయుజ మాసం", nameEn: "Ashwayuja", range: "1 అక్టోబర్ – 29 అక్టోబర్ 2027", anchor: "2027-10-01" },
  { no: 8, nameTe: "కార్తిక మాసం", nameEn: "Kartika", range: "30 అక్టోబర్ – 28 నవంబర్ 2027", anchor: "2027-10-30" },
  { no: 9, nameTe: "మార్గశిర మాసం", nameEn: "Margashira", range: "29 నవంబర్ – 27 డిసెంబర్ 2027", anchor: "2027-11-29" },
  { no: 10, nameTe: "పుష్య మాసం", nameEn: "Pushya", range: "28 డిసెంబర్ – 26 జనవరి 2028", anchor: "2027-12-28" },
  { no: 11, nameTe: "మాఘ మాసం", nameEn: "Magha", range: "27 జనవరి – 25 ఫిబ్రవరి 2028", anchor: "2028-01-27" },
  { no: 12, nameTe: "ఫాల్గుణ మాసం", nameEn: "Phalguna", range: "26 ఫిబ్రవరి – 26 మార్చి 2028", anchor: "2028-02-26" },
  { no: 13, nameTe: "చైత్ర మాసం (2028)", nameEn: "Chaitra (2028)", range: "27 మార్చి – 19 ఏప్రిల్ 2028", anchor: "2028-03-27" },
];

export const PLAVANGA_SAURA_MONTHS = [
  { no: 1, nameTe: "మేషం (సౌర)", nameEn: "Mesha (Aries)", anchor: "2027-04-15" },
  { no: 2, nameTe: "వృషభం (సౌర)", nameEn: "Vrishabha (Taurus)", anchor: "2027-05-15" },
  { no: 3, nameTe: "మిథునం (సౌర)", nameEn: "Mithuna (Gemini)", anchor: "2027-06-16" },
  { no: 4, nameTe: "కర్కాటకం (సౌర)", nameEn: "Karka (Cancer)", anchor: "2027-07-17" },
  { no: 5, nameTe: "సింహం (సౌర)", nameEn: "Simha (Leo)", anchor: "2027-08-17" },
  { no: 6, nameTe: "కన్య (సౌర)", nameEn: "Kanya (Virgo)", anchor: "2027-09-17" },
  { no: 7, nameTe: "తుల (సౌర)", nameEn: "Tula (Libra)", anchor: "2027-10-18" },
  { no: 8, nameTe: "వృశ్చికం (సౌర)", nameEn: "Vrischika (Scorpio)", anchor: "2027-11-17" },
  { no: 9, nameTe: "ధనుస్సు (సౌర)", nameEn: "Dhanu (Sagittarius)", anchor: "2027-12-16" },
  { no: 10, nameTe: "మకరం (సౌర)", nameEn: "Makara (Capricorn)", anchor: "2028-01-15" },
  { no: 11, nameTe: "కుంభం (సౌర)", nameEn: "Kumbha (Aquarius)", anchor: "2028-02-14" },
  { no: 12, nameTe: "మీనం (సౌర)", nameEn: "Meena (Pisces)", anchor: "2028-03-14" },
];
