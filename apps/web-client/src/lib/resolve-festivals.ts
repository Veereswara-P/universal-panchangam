import {
  FESTIVAL_CATALOG,
  type FestivalDefinition,
} from "./festival-catalog";
import {
  getFinalisedFestival,
} from "./finalised-festivals";

export type ResolvedFestival = {
  id: string;
  definition?: FestivalDefinition;
  name: string; // Localized name based on active lang
  category: string;
  rule: string;
  dateIso: string;
};

const FESTIVAL_TRANSLATIONS: Record<string, { te: string; en: string }> = {
  "ugadi": { te: "ఉగాది, వసంత నవరాత్రులు", en: "Ugadi, Vasanta Navaratri" },
  "vasanta navaratri": { te: "వసంత నవరాత్రులు", en: "Vasanta Navaratri" },
  "sri rama navami": { te: "శ్రీరామ నవమి", en: "Sri Rama Navami" },
  "rama navami": { te: "శ్రీరామ నవమి", en: "Sri Rama Navami" },
  "akshaya tritiya": { te: "అక్షయ తృతీయ", en: "Akshaya Tritiya" },
  "vinayaka chavithi": { te: "వినాయక చవితి", en: "Vinayaka Chavithi" },
  "vinayaka chaturthi": { te: "వినాయక చతుర్థి", en: "Vinayaka Chaturthi" },
  "sri krishna janmashtami": { te: "శ్రీకృష్ణ జన్మాష్టమి", en: "Sri Krishna Janmashtami" },
  "krishna janmashtami": { te: "శ్రీకృష్ణ జన్మాష్టమి", en: "Sri Krishna Janmashtami" },
  "gokulashtami": { te: "గోకులాష్టమి", en: "Gokulashtami" },
  "vijaya dashami": { te: "విజయదశమి", en: "Vijaya Dashami" },
  "vijayadashami": { te: "విజయదశమి", en: "Vijaya Dashami" },
  "dussehra": { te: "దసరా", en: "Dussehra" },
  "deepavali": { te: "దీపావళి", en: "Deepavali" },
  "diwali": { te: "దీపావళి", en: "Diwali" },
  "maha shivaratri": { te: "మహాశివరాత్రి", en: "Maha Shivaratri" },
  "shivaratri": { te: "శివరాత్రి", en: "Shivaratri" },
  "masashivaratri": { te: "మాసశివరాత్రి", en: "Masa Shivaratri" },
  "ekadashi": { te: "ఏకాదశి", en: "Ekadashi" },
  "sarva ekadashi": { te: "సర్వ ఏకాదశి", en: "Sarva Ekadashi" },
  "mukkoti ekadashi": { te: "ముక్కోటి ఏకాదశి", en: "Mukkoti Ekadashi" },
  "vaikunta ekadashi": { te: "వైకుంఠ ఏకాదశి", en: "Vaikunta Ekadashi" },
  "pournami": { te: "పౌర్ణమి", en: "Pournami" },
  "purnima": { te: "పూర్ణిమ", en: "Purnima" },
  "amavasya": { te: "అమావాస్య", en: "Amavasya" },
  "hanuman jayanti": { te: "హనుమజ్జయంతి", en: "Hanuman Jayanti" },
  "narasimha jayanti": { te: "శ్రీనృసింహ జయంతి", en: "Narasimha Jayanti" },
  "buddha purnima": { te: "బుద్ధ పూర్ణిమ", en: "Buddha Purnima" },
  "guru purnima": { te: "గురు పూర్ణిమ", en: "Guru Purnima" },
  "vyasa purnima": { te: "వ్యాస పూర్ణిమ", en: "Vyasa Purnima" },
  "naga panchami": { te: "నాగపంచమి", en: "Naga Panchami" },
  "nagula chavithi": { te: "నాగుల చవితి", en: "Nagula Chavithi" },
  "varalakshmi vratam": { te: "వరలక్ష్మీ వ్రతం", en: "Varalakshmi Vratam" },
  "rakhi": { te: "రాఖీ పౌర్ణమి", en: "Rakhi Pournami" },
  "raksha bandhan": { te: "రక్షాబంధన్", en: "Raksha Bandhan" },
  "rishi panchami": { te: "ఋషిపంచమి", en: "Rishi Panchami" },
  "ananta chaturdashi": { te: "అనంత చతుర్దశి", en: "Ananta Chaturdashi" },
  "mahalaya amavasya": { te: "మహాలయ అమావాస్య", en: "Mahalaya Amavasya" },
  "durga ashtami": { te: "దుర్గాష్టమి", en: "Durga Ashtami" },
  "maha navami": { te: "మహానవమి", en: "Maha Navami" },
  "naraka chaturdashi": { te: "నరక చతుర్దశి", en: "Naraka Chaturdashi" },
  "kartika purnima": { te: "కార్తీక పౌర్ణమి", en: "Kartika Purnima" },
  "kartika deepotsavam": { te: "కార్తీక దీపోత్సవం", en: "Kartika Deepotsavam" },
  "kshirabdhi dwadashi": { te: "క్షీరాబ్ధి ద్వాదశి", en: "Kshirabdhi Dwadashi" },
  "subrahmanya shashthi": { te: "సుబ్రహ్మణ్య షష్ఠి", en: "Subrahmanya Shashthi" },
  "skanda sashti": { te: "స్కంద షష్ఠి", en: "Skanda Sashti" },
  "gita jayanti": { te: "గీతా జయంతి", en: "Gita Jayanti" },
  "bhogi": { te: "భోగి", en: "Bhogi" },
  "makara sankranti": { te: "మకర సంక్రాంతి", en: "Makara Sankranti" },
  "kanuma": { te: "కనుమ", en: "Kanuma" },
  "mukkanuma": { te: "ముక్కనుమ", en: "Mukkanuma" },
  "ratha saptami": { te: "రథసప్తమి", en: "Ratha Saptami" },
  "bheeshma ashtami": { te: "భీష్మాష్టమి", en: "Bheeshma Ashtami" },
  "bheeshma ekadashi": { te: "భీష్మ ఏకాదశి", en: "Bheeshma Ekadashi" },
  "vasanta panchami": { te: "వసంత పంచమి", en: "Vasanta Panchami" },
  "sri panchami": { te: "శ్రీపంచమి", en: "Sri Panchami" },
  "holi": { te: "హోళీ", en: "Holi" },
  "kamadahana": { te: "కామదహనం", en: "Kamadahana" },
  "chandra darshanam": { te: "చంద్రదర్శనం", en: "Chandra Darshanam" },
};

const MASA_TE: Record<string, string> = {
  "chaitra": "చైత్ర",
  "vaishakha": "వైశాఖ",
  "jyeshtha": "జ్యేష్ఠ",
  "ashadha": "ఆషాఢ",
  "shravana": "శ్రావణ",
  "bhadrapada": "భాద్రపద",
  "ashwayuja": "ఆశ్వయుజ",
  "kartika": "కార్తీక",
  "margashira": "మార్గశిర",
  "pushya": "పుష్య",
  "magha": "మాఘ",
  "phalguna": "ఫాల్గున",
};

export function localizeFestivalName(rawName: string, lang = "te"): string {
  if (!rawName) return "";
  if (lang !== "te") return rawName;

  // If already contains Telugu characters, return directly
  if (/[\u0C00-\u0C7F]/.test(rawName)) return rawName;

  const lower = rawName.trim().toLowerCase();

  // Direct dictionary match
  if (FESTIVAL_TRANSLATIONS[lower]) {
    return FESTIVAL_TRANSLATIONS[lower].te;
  }

  // Check FESTIVAL_CATALOG
  const def = FESTIVAL_CATALOG.find(
    (f) => f.id.toLowerCase() === lower
  );
  if (def) return def.nameTe;

  // Handle "{Masa} Pournami" / "{Masa} Amavasya"
  const parts = lower.split(/\s+/);
  if (parts.length >= 2) {
    const masaPart = MASA_TE[parts[0]];
    if (masaPart) {
      if (parts[1].includes("pournami") || parts[1].includes("purnima")) {
        return `${masaPart} పౌర్ణమి`;
      }
      if (parts[1].includes("amavasya")) {
        return `${masaPart} అమావాస్య`;
      }
    }
  }

  return rawName;
}

/**
 * Normalizes Telugu/English month names to a canonical standard string.
 */
function normalizeMasa(rawMasa: string | null | undefined): string {
  if (!rawMasa) return "";
  const s = rawMasa.trim().toLowerCase();
  if (s.includes("chaitra") || s.includes("చైత్ర")) return "Chaitra";
  if (s.includes("vaishakha") || s.includes("వైశాఖ")) return "Vaishakha";
  if (s.includes("jyeshtha") || s.includes("జ్యేష్ఠ")) return "Jyeshtha";
  if (s.includes("ashadha") || s.includes("ఆషాఢ")) return "Ashadha";
  if (s.includes("shravan") || s.includes("శ్రావణ")) return "Shravana";
  if (s.includes("bhadrapada") || s.includes("భాద్రపద")) return "Bhadrapada";
  if (s.includes("ashwayuja") || s.includes("ఆశ్వయుజ")) return "Ashwayuja";
  if (s.includes("kartika") || s.includes("కార్తీక")) return "Kartika";
  if (s.includes("margashira") || s.includes("మార్గశిర")) return "Margashira";
  if (s.includes("pushya") || s.includes("పౌష") || s.includes("పుష్య")) return "Pushya";
  if (s.includes("magha") || s.includes("మాఘ")) return "Magha";
  if (s.includes("phalguna") || s.includes("ఫాల్గున")) return "Phalguna";
  return rawMasa;
}

/**
 * Resolves active festivals for a given daily Panchang snapshot based on
 * astronomical rules and the 213-item FESTIVAL_CATALOG.
 */
export function resolveFestivalsForDay(
  dateIso: string,
  snapshotData: any,
  lang: string = "te"
): ResolvedFestival[] {
  if (!snapshotData) return [];

  // 0. Primary Source: Authoritative Finalised Festival Calendar (2027-2028 Pilot Window)
  const finalisedFest = getFinalisedFestival(dateIso);
  if (finalisedFest) {
    const matchingDef = FESTIVAL_CATALOG.find((f) =>
      finalisedFest.toLowerCase().includes(f.nameTe.toLowerCase()) ||
      (f.id === "ugadi" && finalisedFest.includes("ఉగాది")) ||
      (f.id === "deepavali" && finalisedFest.includes("దీపావళి")) ||
      (f.id === "akshaya-tritiya" && finalisedFest.includes("అక్షయ తృతీయ")) ||
      (f.id === "vinayaka-chavithi" && finalisedFest.includes("వినాయక చతుర్థి")) ||
      (f.id === "maha-shivaratri" && finalisedFest.includes("మహాశివరాత్రి")) ||
      (f.id === "rama-navami" && (finalisedFest.includes("రామ నవమి") || finalisedFest.includes("రామనవమి"))) ||
      (f.id === "hanuman-jayanti" && finalisedFest.includes("హనుమజ్జయంతి"))
    );

    return [
      {
        id: matchingDef ? matchingDef.id : `finalised-${dateIso}`,
        definition: matchingDef,
        name: finalisedFest,
        category: matchingDef?.category || "finalised",
        rule: matchingDef?.rule || "canonical-panchang",
        dateIso,
      },
    ];
  }

  // 0b. Backend returned festivals check
  if (Array.isArray(snapshotData.festivals) && snapshotData.festivals.length > 0) {
    return snapshotData.festivals.map((festName: string, idx: number) => ({
      id: `backend-${dateIso}-${idx}`,
      name: lang === "te" ? localizeFestivalName(festName, "te") : festName,
      category: "general",
      rule: "backend-almanac",
      dateIso,
    }));
  }

  const results: ResolvedFestival[] = [];
  const addedIds = new Set<string>();

  const masa = normalizeMasa(snapshotData.masa);
  const tithis = snapshotData.tithis || [];
  const primaryTithiObj = tithis[0] || {};
  const tithiNo: number = primaryTithiObj.tithi_no || primaryTithiObj.no || 0;
  const tithiName: string = primaryTithiObj.tithi_name || "";
  
  const isAmavasya = tithiNo === 30 || tithiName.includes("Amavasya") || tithiName.includes("అమావాస్య");
  const isPurnima = tithiNo === 15 && !tithiName.includes("K") || tithiName.includes("Purnima") || tithiName.includes("Pournami") || tithiName.includes("పూర్ణిమ");
  const isEkadashi = tithiNo === 11 || tithiNo === 26 || tithiName.includes("Ekadashi") || tithiName.includes("ఏకాదశి");

  // Helper to append a festival match
  const pushFest = (festId: string, customLabelTe?: string, customLabelEn?: string) => {
    if (addedIds.has(festId)) return;
    const def = FESTIVAL_CATALOG.find((f) => f.id === festId);
    let name = "";
    if (def) {
      name = lang === "en" ? (customLabelEn || def.nameTe) : def.nameTe;
    } else {
      name = (lang === "en" ? customLabelEn : customLabelTe) || customLabelTe || customLabelEn || festId;
    }

    if (name) {
      addedIds.add(festId);
      results.push({
        id: festId,
        definition: def,
        name,
        category: def?.category || "general",
        rule: def?.rule || "lunar-tithi",
        dateIso,
      });
    }
  };

  // 1. Ugadi (Chaitra Sukla Padyami)
  if (snapshotData.ugadi_date === dateIso || (masa === "Chaitra" && tithiNo === 1)) {
    pushFest(
      "ugadi",
      "శ్రీ క్రోధి/ప్లవంగనామ ఉగాది పండుగ",
      "Ugadi (Vasanta Navaratri Start)"
    );
  }

  // 2. Specific Lunar Festivals
  if (masa === "Chaitra") {
    if (tithiNo === 9) pushFest("rama-navami", "శ్రీరామ నవమి", "Sri Rama Navami");
    if (tithiNo === 15) pushFest("hanuman-jayanti", "హనుమజ్జయంతి", "Hanuman Jayanti");
  } else if (masa === "Vaishakha") {
    if (tithiNo === 3) pushFest("akshaya-tritiya", "అక్షయ తృతీయ", "Akshaya Tritiya");
    if (tithiNo === 14) pushFest("narasimha-jayanti", "శ్రీనృసింహ జయంతి", "Narasimha Jayanti");
    if (isPurnima) pushFest("buddha-jayanti", "బుద్ధ పూర్ణిమ / జయంతి", "Buddha Purnima");
  } else if (masa === "Bhadrapada") {
    if (tithiNo === 4) pushFest("vinayaka-chavithi", "వినాయక చతుర్థి", "Vinayaka Chavithi");
    if (tithiNo === 5) pushFest("rishi-panchami", "ఋషిపంచమి", "Rishi Panchami");
    if (tithiNo === 14) pushFest("ananta-chaturdashi-seasonal", "అనంత పద్మనాభ చతుర్దశి", "Ananta Chaturdashi");
  } else if (masa === "Shravana") {
    if (tithiNo === 23 || (tithiNo === 8 && tithiName.includes("K"))) pushFest("krishna-janmashtami", "శ్రీకృష్ణ జన్మాష్టమి", "Sri Krishna Janmashtami");
    if (tithiNo === 5) pushFest("nagapanchami", "నాగపంచమి", "Naga Panchami");
  } else if (masa === "Ashwayuja") {
    if (tithiNo === 8) pushFest("durga-ashtami", "దుర్గాష్టమి", "Durga Ashtami");
    if (tithiNo === 9) pushFest("mahanavami", "మహానవమి", "Maha Navami");
    if (tithiNo === 10) pushFest("vijayadashami", "విజయదశమి / దసరా", "Vijaya Dashami / Dussehra");
    if (isAmavasya) pushFest("deepavali", "దీపావళి లక్ష్మీపూజ", "Deepavali Laxmi Puja");
  } else if (masa === "Kartika") {
    if (tithiNo === 4) pushFest("nagula-chavithi-local", "నాగుల చవితి", "Nagula Chavithi");
    if (tithiNo === 12) pushFest("kshirabdhi-dwadashi", "క్షీరాబ్ధి ద్వాదశి", "Kshirabdhi Dwadashi");
    if (isPurnima) pushFest("kartika-deepotsava", "కార్తీక పౌర్ణమి / దీపోత్సవం", "Kartika Purnima / Deepotsavam");
  } else if (masa === "Margashira") {
    if (tithiNo === 6) pushFest("subrahmanya-shashthi", "సుబ్రహ్మణ్య షష్ఠి", "Subrahmanya Shashthi");
    if (tithiNo === 11) pushFest("gita-jayanti-seasonal", "గీతా జయంతి", "Gita Jayanti");
  } else if (masa === "Magha") {
    if (tithiNo === 5) pushFest("sri-panchami-seasonal", "శ్రీపంచమి / వసంత పంచమి", "Sri Panchami / Vasanta Panchami");
    if (tithiNo === 7) pushFest("ratha-saptami", "రథసప్తమి / సూర్యజయంతి", "Ratha Saptami");
    if (tithiNo === 8) pushFest("bheeshma-ashtami", "భీష్మాష్టమి", "Bheeshma Ashtami");
    if (tithiNo === 29 || tithiNo === 14) pushFest("maha-shivaratri", "మహాశివరాత్రి", "Maha Shivaratri");
  }

  // 3. Ekadashi, Purnima, Amavasya Fallbacks
  if (isEkadashi && results.length === 0) {
    pushFest("smartta-ekadashi", "సర్వ ఏకాదశి వ్రతం", "Sarva Ekadashi Vratam");
  } else if (isPurnima && results.length === 0) {
    const purnimaId = `${masa.toLowerCase()}-purnima`;
    pushFest(purnimaId, `${masa} పౌర్ణమి`, `${masa} Pournami`);
  } else if (isAmavasya && results.length === 0) {
    const amavasyaId = `${masa.toLowerCase()}-amavasya`;
    pushFest(amavasyaId, `${masa} అమావాస్య`, `${masa} Amavasya`);
  }

  return results;
}
