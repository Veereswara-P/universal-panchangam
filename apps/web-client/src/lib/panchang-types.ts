export type PanchangaEvent = {
  type: "amrita" | "varjyam" | string;
  startTime: string; // "HH:MM" 24h
  endTime: string;   // "HH:MM" 24h
  start_h?: number;
  end_h?: number;
  label?: string;
  name?: string;
  isShesha?: boolean;
  isContinuation?: boolean;
};

export type KaranaTiming = { name: string; end_time: string; karana_name?: string };
export type TnyItem = {
  no: number;
  h?: number;
  m?: number;
  tithi_name?: string;
  nakshatra_name?: string;
  yoga_name?: string;
  ghatis?: string;
  end_time?: string;
  ends_today?: boolean;
  is_ahoratram?: boolean;
};

export type AuspiciousPeriod = {
  nakshatra_no: number; varjyam: string; amrita: string;
  /** decimal hours from the civil day's 00:00 (negative ⇒ previous day, ≥24 ⇒ next day) */
  varjyam_start_h?: number; amrita_start_h?: number;
  varjyam_duration_hours?: number; amrita_duration_hours?: number;
  extra_varjyam_windows?: Array<{ offset_ghati: number; start_h: number; end_h: number; varjyam: string }>;
  abhijit_muhurta?: string;
  amrita_kalam?: string;
};

export type PlanetSunriseRow = {
  pno: number;
  name: string;
  available: boolean;
  status?: string;
  retrograde?: boolean;
  motion?: string;
  tropical_deg?: number;
  sidereal_deg?: number;
  sayana_dms?: string;
  sayana_rashi?: string;
  sayana_nakshatra?: string;
  sayana_pada?: number;
  nirayana_dms?: string;
  nirayana_rashi?: string;
  nirayana_nakshatra?: string;
  nirayana_pada?: number;
  rashi?: string;
  nakshatra?: string;
  pada?: number;
  pending_glonpt?: boolean;
};

export type TransitEventRow = {
  planet: string;
  retrograde?: boolean;
  kind: "nakshatra" | "pada" | "ingress";
  time: string;
  calendar_date?: string;
  nakshatra: string;
  pada: number;
  summary: string;
  sayana_dms?: string;
  sayana_rashi?: string;
  sayana_nakshatra?: string;
  sayana_pada?: number;
  sayana_deg?: number;
  nirayana_dms?: string;
  nirayana_rashi?: string;
  nirayana_nakshatra?: string;
  nirayana_pada?: number;
  nirayana_deg?: number;
};

export type PlanetaryTransitsBundle = {
  ayanamsa_system?: string;
  ayanamsa_deg: number;
  vedic_day?: { from_sunrise?: string; to_next_sunrise?: string | null };
  at_sunrise: PlanetSunriseRow[];
  events: TransitEventRow[];
};

export type LocationContext = {
  calculation_source?: "server_default" | "api_query" | string;
  calculation_location: {
    name: string;
    longitude_east_deg: number;
    latitude_north_deg: number;
  };
  source_reference_location: {
    name: string;
    longitude_east_deg: number;
    latitude_north_deg: number;
  };
  notes?: Record<string, string>;
};

export type PanchangData = {
  english_date: string;
  english_day: number;
  shaka_date_str: string;
  shaka_year: number;
  shaka_month: string;
  shaka_day: number;
  samvatsara: string;
  masa: string;
  paksha: string;
  kali_year: number;
  hijri_year: number;
  fasali_year: number;
  hijri_date_str?: string;
  /** Solar month from Sun's rāśi (Nirayana); `masa` is amānta lunar when TNY chain covers Ugādhi. */
  saura_masa?: string;
  calendar_note?: string | null;
  /** ISO date of the Ugādhi that started this traditional Śaka year when known. */
  ugadi_date?: string | null;
  julian_date: number;
  vara: string;
  sunrise: string;
  sunset: string;
  dina_pramanam: string | { hours: number; ghatis: number };
  ravi_bhukti: string;
  tithis: TnyItem[];
  nakshatras: TnyItem[];
  yogas: TnyItem[];
  karanas: KaranaTiming[];
  durmuhurthams: string[];
  inauspicious_periods?: {
    rahu_kalam: string;
    yamaganda: string;
    gulika_kalam: string;
  };
  auspicious: AuspiciousPeriod[];
  festivals?: string[];
  events?: PanchangaEvent[];
  panchanga_events?: PanchangaEvent[];
  transits: string[];
  planetary_transits?: PlanetaryTransitsBundle;
  /** Observer / dataset traceability from API */
  location_context?: LocationContext;
};

export type LagnaPeriod = {
  rasi_no: number;
  rasi_name: string;
  start_utc: string;
  end_utc: string;
  duration_minutes: number;
};

export type LagnaResponse = {
  date: string;
  method: "analytic" | "skyfield";
  ayanamsha_deg: number;
  lagna_periods: LagnaPeriod[];
  location_context?: LocationContext;
};

export const PANCHANG_API_BASE =
  typeof process !== "undefined" && process.env.NEXT_PUBLIC_PANCHANG_API
    ? process.env.NEXT_PUBLIC_PANCHANG_API.replace(/\/$/, "")
    : typeof window !== "undefined" && window.location.hostname !== "localhost"
      ? ""
      : "http://localhost:8000";
