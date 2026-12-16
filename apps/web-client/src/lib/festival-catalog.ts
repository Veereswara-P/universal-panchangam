export type FestivalRule =
  | "lunar-tithi"
  | "lunar-month"
  | "solar-ingress"
  | "observance"
  | "local-event";

export type FestivalCategory =
  | "monthly"
  | "tithi-special"
  | "solar"
  | "astronomical"
  | "pitru"
  | "temple-utsavam"
  | "sacred-bath"
  | "regional"
  | "deity"
  | "vrata"
  | "upakarma"
  | "ekadashi"
  | "local"
  | "seasonal";

export type PanchangaEventClassification = {
  id: string;
  nameTe: string;
  children?: { id: string; nameTe: string }[];
};

// Extracted into strongly-typed objects to resolve TypeScript implicit index errors
const deityNames = { rama: "రామ", krishna: "కృష్ణ", narasimha: "నరసింహ", shiva: "శివ", ganesha: "గణేశ", devi: "దేవి", other: "ఇతర" } as const;
const tithiSpecialNames = { ekadashi: "ఏకాదశి", chaturthi: "చతుర్థి", ashtami: "అష్టమి", navami: "నవమి", dwadashi: "ద్వాదశి", "purnima-amavasya": "పూర్ణిమ / అమావాస్య" } as const;

export const PANCHANGA_EVENT_CLASSIFICATION: PanchangaEventClassification[] = [
  {
    id: "deity",
    nameTe: "దేవతా జయంతులు",
    children: (Object.keys(deityNames) as (keyof typeof deityNames)[]).map((id) => ({
      id,
      nameTe: deityNames[id],
    })),
  },
  {
    id: "tithi-special",
    nameTe: "విశేష తిథులు",
    children: (Object.keys(tithiSpecialNames) as (keyof typeof tithiSpecialNames)[]).map((id) => ({
      id,
      nameTe: tithiSpecialNames[id],
    })),
  },
  { id: "vrata", nameTe: "వ్రతాలు" },
  { id: "nakshatra", nameTe: "నక్షత్ర ఉత్సవాలు" },
  { 
    id: "solar", 
    nameTe: "సౌర సంఘటనలు", 
    children: [
      { id: "sankranti", nameTe: "సంక్రాంతి" }, 
      { id: "ayana", nameTe: "అయనం" }, 
      { id: "vishuva", nameTe: "విషువ" }
    ] 
  },
  { 
    id: "astronomical", 
    nameTe: "ఖగోళ సంఘటనలు", 
    children: [
      { id: "eclipse", nameTe: "గ్రహణం" }, 
      { id: "conjunction", nameTe: "యుతి" }, 
      { id: "visibility", nameTe: "దర్శనీయత" }
    ] 
  },
  { id: "pitru", nameTe: "పితృకర్మలు" },
  { id: "temple-utsavam", nameTe: "దేవాలయ ఉత్సవాలు" },
  { id: "sacred-bath", nameTe: "స్నాన / పుణ్యకాలాలు" },
  { id: "regional", nameTe: "ప్రాంతీయ పండుగలు" },
];

export type FestivalDefinition = {
  id: string;
  nameTe: string;
  category: FestivalCategory;
  rule: FestivalRule;
  lunarMonth?: string;
  notesTe?: string;
};

// Separated the raw data from the map function to ensure clean type checking
const monthlyData: [string, string, string, FestivalRule][] = [
  ["chaitra-chandradarshana", "చైత్ర చంద్రదర్శనం", "చైత్ర", "lunar-tithi"],
  ["chaitra-amavasya", "చైత్ర అమావాస్య", "చైత్ర", "lunar-tithi"],
  ["vaishakha-chandradarshana", "వైశాఖ చంద్రదర్శనం", "వైశాఖ", "lunar-tithi"],
  ["vaishakha-purnima", "వైశాఖ పూర్ణిమ", "వైశాఖ", "lunar-tithi"],
  ["vaishakha-amavasya", "వైశాఖ అమావాస్య", "వైశాఖ", "lunar-tithi"],
  ["jyeshtha-chandradarshana", "జ్యేష్ఠ చంద్రదర్శనం", "జ్యేష్ఠ", "lunar-tithi"],
  ["jyeshtha-purnima", "జ్యేష్ఠ పూర్ణిమ", "జ్యేష్ఠ", "lunar-tithi"],
  ["jyeshtha-amavasya", "జ్యేష్ఠ అమావాస్య", "జ్యేష్ఠ", "lunar-tithi"],
  ["ashadha-chandradarshana", "ఆషాఢ చంద్రదర్శనం", "ఆషాఢ", "lunar-tithi"],
  ["ashadha-purnima", "ఆషాఢ పూర్ణిమ", "ఆషాఢ", "lunar-tithi"],
  ["ashadha-amavasya", "ఆషాఢ అమావాస్య", "ఆషాఢ", "lunar-tithi"],
  ["shravan-chandradarshana", "శ్రావణ చంద్రదర్శనం", "శ్రావణ", "lunar-tithi"],
  ["shravan-amavasya", "శ్రావణ అమావాస్య (తర్పణదినం)", "శ్రావణ", "lunar-tithi"],
  ["bhadrapada-chandradarshana", "భాద్రపద చంద్రదర్శనం", "భాద్రపద", "lunar-tithi"],
  ["bhadrapada-purnima", "భాద్రపద పూర్ణిమ", "భాద్రపద", "lunar-tithi"],
  ["ashwayuja-chandradarshana", "ఆశ్వయుజ చంద్రదర్శనం", "ఆశ్వయుజ", "lunar-tithi"],
  ["ashwayuja-purnima", "ఆశ్వయుజ పూర్ణిమ", "ఆశ్వయుజ", "lunar-tithi"],
  ["ashwayuja-amavasya", "ఆశ్వయుజ అమావాస్య (తర్పణదినం)", "ఆశ్వయుజ", "lunar-tithi"],
  ["kartika-chandradarshana", "కార్తీక చంద్రదర్శనం", "కార్తీక", "lunar-tithi"],
  ["kartika-amavasya", "కార్తీక అమావాస్య", "కార్తీక", "lunar-tithi"],
  ["margashira-chandradarshana", "మార్గశిర చంద్రదర్శనం", "మార్గశిర", "lunar-tithi"],
  ["margashira-purnima", "మార్గశిర పూర్ణిమ", "మార్గశిర", "lunar-tithi"],
  ["margashira-amavasya", "మార్గశిర అమావాస్య", "మార్గశిర", "lunar-tithi"],
  ["pushya-chandradarshana", "పౌష చంద్రదర్శనం", "పౌష", "lunar-tithi"],
  ["pushya-amavasya", "పౌష అమావాస్య", "పౌష", "lunar-tithi"],
  ["magha-chandradarshana", "మాఘ చంద్రదర్శనం", "మాఘ", "lunar-tithi"],
  ["magha-purnima", "మాఘ పూర్ణిమ", "మాఘ", "lunar-tithi"],
  ["magha-amavasya", "మాఘ అమావాస్య", "మాఘ", "lunar-tithi"],
  ["phalguna-chandradarshana", "ఫాల్గున చంద్రదర్శనం", "ఫాల్గున", "lunar-tithi"],
  ["phalguna-purnima", "ఫాల్గున పూర్ణిమ", "ఫాల్గున", "lunar-tithi"],
  ["phalguna-amavasya", "ఫాల్గున అమావాస్య", "ఫాల్గున", "lunar-tithi"],
];

const monthly: FestivalDefinition[] = monthlyData.map(
  ([id, nameTe, lunarMonth, rule]) => ({
    id,
    nameTe,
    lunarMonth,
    rule,
    category: "monthly",
  })
);

const named = (
  category: FestivalCategory,
  rule: FestivalRule,
  values: [string, string][]
): FestivalDefinition[] => values.map(([id, nameTe]) => ({ id, nameTe, category, rule }));

export const FESTIVAL_CATALOG: FestivalDefinition[] = [
  ...monthly,
  ...named("seasonal", "lunar-tithi", [
    ["ugadi", "ఉగాది, వసంత నవరాత్ర ప్రారంభం"], ["sri-panchami-seasonal", "శ్రీపంచమి, శ్వేతవరాహకల్పః"],
    ["rama-navami", "శ్రీరామనవమి (స్మార్త, వైష్ణవ, మాధ్వ)"], ["matsya-jayanti", "మత్స్య జయంతి"],
    ["varaha-jayanti", "వరాహ జయంతి"], ["kurma-jayanti", "కూర్మ జయంతి"], ["balarama-jayanti", "బలరామ జయంతి"],
    ["akshaya-tritiya", "అక్షయ తృతీయ"], ["narasimha-jayanti", "శ్రీనృసింహ జయంతి (స్మార్త, వైష్ణవ)"],
    ["hanuman-jayanti", "హనుమజ్జయంతి"], ["vinayaka-chavithi", "వినాయక చతుర్థి"], ["vaman-jayanti", "వామన జయంతి"],
    ["ananta-chaturdashi-seasonal", "అనంత పద్మనాభ చతుర్దశి"], ["subrahmanya-shashthi", "సుబ్రహ్మణ్య షష్ఠి"],
    ["gita-jayanti-seasonal", "గీతా జయంతి"], ["dattatreya-jayanti", "దత్త జయంతి"], ["ratha-saptami", "రథసప్తమి, సూర్యజయంతి"],
    ["bheeshma-ashtami", "భీష్మాష్టమి"], ["sri-kantha-jayanti", "శ్రీకంఠ జయంతి"],
  ]),
  ...named("solar", "solar-ingress", [
    ["mesha-sankramana", "మేష సంక్రమణం"], ["vrishabha-sankramana", "వృషభ సంక్రమణం"],
    ["mithuna-sankramana", "మిథున సంక్రమణం"], ["karkataka-sankramana", "కర్కాటక సంక్రమణం"],
    ["simha-sankramana", "సింహ సంక్రమణం"], ["kanya-sankramana", "కన్యా సంక్రమణం"],
    ["tula-sankramana", "తులా సంక్రమణం"], ["vrischika-sankramana", "వృశ్చిక సంక్రమణం"],
    ["dhanus-sankramana", "ధను సంక్రమణం"], ["makara-sankramana", "మకర సంక్రమణం"],
    ["kumbha-sankramana", "కుంభ సంక్రమణం"], ["meena-sankramana", "మీన సంక్రమణం"],
    ["uttarayana", "ఉత్తరాయణ పుణ్యకాలం"], ["dakshinayana", "దక్షిణాయన పుణ్యకాలం"],
    ["vishuva", "విషువ పుణ్యకాలాలు"],
  ]),
  ...named("vrata", "lunar-tithi", [
    ["sankashta-chaturthi", "సంకష్టహర చతుర్థి"], ["vat-savitri", "వటసావిత్రి వ్రతం, వటసావిత్రి పూజ"],
    ["mangala-gauri", "మంగళగౌరీ వ్రతం"], ["varalakshmi", "వరలక్ష్మీ వ్రతం"], ["polala-vrata", "పోలాల వ్రతం"],
    ["devi-triratra", "దేవీ త్రిరాత్ర వ్రతం"], ["vishnu-triratra", "విష్ణు త్రిరాత్ర వ్రతం"],
    ["hanumad-vrata", "హనుమద్వ్రతం"], ["putra-ganapati", "పుత్రగణపతి వ్రతం"], ["amavasya-somavara", "అమాసోమవార వ్రతం"],
  ]),
  ...named("upakarma", "observance", [
    ["rigveda-upakarma", "ఋగ్వేద ఉపాకర్మ"], ["vajasaneya-upakarma", "వాజసనేయ ఉపాకర్మ"],
    ["yajurveda-upakarma", "యజుర్వేద ఉపాకర్మ"], ["samaveda-upakarma", "సామవేద ఉపాకర్మ"],
    ["saraswati-avahana", "పుస్తకరూప సరస్వతీ ఆవాహన"], ["saraswati-udvasana", "పుస్తకరూప సరస్వత్యుద్వాసన"],
  ]),
  ...named("ekadashi", "lunar-tithi", [
    ["matatraya-ekadashi", "మతత్రయులకు ఏకాదశి"], ["smartta-ekadashi", "స్మార్త ఏకాదశి"],
    ["vaishnava-madhwa-ekadashi", "శ్రీ వైష్ణవ మాధ్వ ఏకాదశి"], ["vaikuntha-ekadashi", "మతత్రయ వైకుంఠ ముక్కోటి ఏకాదశి"],
  ]),
  ...named("local", "local-event", [
    ["poleramma-jatara", "పాడగట్లపల్లి పోలేరమ్మవారి జాతర"], ["simhachalam-chandanotsavam", "సింహాచల చందనోత్సవం"],
    ["annavaram-kalyanam", "అన్నవరంలో కళ్యాణ మహోత్సవం"], ["jagannatha-rathotsavam", "శ్రీజగన్నాథస్వామి రథోత్సవం"],
    ["lalita-devi-yatra", "లలితాదేవీ యాత్ర"], ["deepavali", "దీపావళి"], ["nagula-chavithi-local", "నాగులచవితి, నాగపంచమి"],
  ]),
  ...named("deity", "lunar-tithi", [
    ["vaishnava-rama-jayanti", "శ్రీవైష్ణవ శ్రీరామజయంతి"], ["smartta-narasimha-jayanti", "స్మార్తానాం శ్రీనృసింహజయంతి"],
    ["vaishnava-narasimha-jayanti", "శ్రీవైష్ణవ శ్రీనృసింహజయంతి"], ["krishna-janmashtami", "శ్రీకృష్ణ జన్మాష్టమి"],
    ["buddha-jayanti", "బుద్ధ జయంతి"], ["shankara-jayanti", "శంకర జయంతి"], ["ramanuja-jayanti", "రామానుజ జయంతి"],
    ["madhwacharya-jayanti", "మధ్వాచార్య జయంతి"], ["vedavyasa-jayanti", "వేదవ్యాస జయంతి"],
    ["parashurama-jayanti", "పరశురామ జయంతి"], ["gita-jayanti", "గీతాజయంతి"],
  ]),
  ...named("vrata", "lunar-tithi", [
    ["dashapapa-hara-dashami", "దశపాప హరదశమి"], ["seeta-navami", "సీతా నవమి"], ["parashurama-dwadashi", "పరశురామ ద్వాదశి"],
    ["nirjala-ekadashi", "నిర్జల ఏకాదశి"], ["shayana-ekadashi", "శయన ఏకాదశి"], ["prabodhini-ekadashi", "ప్రబోధిని / ఉత్తాన ఏకాదశి"],
    ["mokshada-ekadashi", "మోక్షదా ఏకాదశి"], ["maha-shivaratri", "మహాశివరాత్రి"], ["pradosha-vrata", "ప్రదోష వ్రతం"],
    ["soubhagya-gauri", "సౌభాగ్య గౌరీ వ్రతం"], ["haridra-gauri", "హరిద్రా గౌరీ వ్రతం"], ["tulasi-vivaha", "తులసీ వివాహం"],
    ["kedara-gauri", "కేదార గౌరీ వ్రతం"], ["karva-chauth", "కర్వా చౌత్"], ["haritalika-teej", "హరిదాళికా తీజ్"],
  ]),
  ...named("tithi-special", "lunar-tithi", [
    ["chaitra-purnima", "చైత్ర పూర్ణిమ"],
    ["dharmic-chandradarshana", "అమావాస్య అనంతరం ప్రతిపద చంద్రదర్శనం"], ["vinayaka-chandra-darshana", "వినాయక చవితి చంద్రదర్శనం"],
  ]),
  ...named("deity", "lunar-tithi", [
    ["sri-panchami", "శ్రీపంచమి"], ["subrahmanya-kumara-shashthi", "సుబ్రహ్మణ్య షష్టి / కుమార షష్టి"],
    ["nagapanchami", "నాగపంచమి"], ["nagula-chavithi", "నాగుల చవితి"], ["sharannavaratri", "శరన్నవరాత్రి / దేవీ నవరాత్రులు"],
    ["durga-ashtami", "దుర్గాష్టమి"], ["mahanavami", "మహానవమి"], ["vijayadashami", "విజయదశమి"],
    ["kartika-deepotsava", "కార్తీక దీపోత్సవం"], ["mukkoti-ekadashi", "ముక్కోటి ఏకాదశి ఉత్సవం"],
  ]),
  ...named("local", "local-event", [
    ["vadapalli-teertham", "వాడపల్లితీర్థం"], ["pushkara-snana", "పుష్కర / పుష్కరిణీ స్నానాలు"],
    ["arunachala-deepotsava", "అరుణాచల గిరిప్రదక్షిణ / దీపోత్సవం"], ["srisailam-utsavams", "శ్రీశైల మల్లికార్జున స్వామి ఉత్సవాలు"],
    ["tirumala-brahmotsavams", "తిరుమల బ్రహ్మోత్సవాలు"], ["srikurmam-utsavams", "శ్రీకూర్మం ప్రత్యేక ఉత్సవాలు"],
  ]),
  ...named("tithi-special", "lunar-tithi", [
    ["krittika-gauri-chaturdashi", "కృత్తికాగౌర చతుర్దశి"], ["rishi-panchami", "ఋషిపంచమి"],
    ["kshirabdhi-dwadashi", "క్షీరాబ్ధి ద్వాదశి"], ["vaikuntha-chaturdashi", "వైకుంఠ చతుర్దశి"],
    ["kalabhairava-ashtami", "కాలభైరవాష్టమి"], ["bhishma-ashtami", "భీష్మాష్టమి"], ["ananta-chaturdashi", "అనంత పద్మనాభ చతుర్దశి"],
    ["adra-madhyashtami", "అద్రా-మధ్యాష్టమి"],
  ]),
  ...named("ekadashi", "lunar-tithi", [
    ["kamada-ekadashi", "కామదా ఏకాదశి"], ["varuthini-ekadashi", "వరూధినీ ఏకాదశి"], ["mohini-ekadashi", "మోహినీ ఏకాదశి"],
    ["apara-ekadashi", "అపరా ఏకాదశి"], ["yogini-ekadashi", "యోగినీ ఏకాదశి"], ["devashayani-ekadashi", "దేవశయనీ ఏకాదశి"],
    ["kamika-ekadashi", "కామికా ఏకాదశి"], ["shravan-putrada-ekadashi", "శ్రావణ పుత్రదా ఏకాదశి"], ["aja-ekadashi", "అజా ఏకాదశి"],
    ["parivartini-ekadashi", "పరివర్తినీ ఏకాదశి"], ["indira-ekadashi", "ఇందిరా ఏకాదశి"], ["pashankusha-ekadashi", "పాశాంకుశ ఏకాదశి"],
    ["rama-ekadashi", "రమా ఏకాదశి"], ["utpanna-ekadashi", "ఉత్పన్న ఏకాదశి"], ["saphala-ekadashi", "సఫలా ఏకాదశి"],
    ["putrada-ekadashi", "పుత్రదా ఏకాదశి"], ["shattila-ekadashi", "షట్తిలా ఏకాదశి"], ["jaya-ekadashi", "జయా ఏకాదశి"],
    ["vijaya-ekadashi", "విజయా ఏకాదశి"], ["amalaki-ekadashi", "ఆమలకీ ఏకాదశి"], ["papamochini-ekadashi", "పాపమోచినీ ఏకాదశి"],
    ["padmini-ekadashi", "పద్మినీ ఏకాదశి"], ["parama-ekadashi", "పరమా ఏకాదశి"],
  ]),
  ...named("deity", "observance", [
    ["arudra-darshana", "ఆరుద్ర దర్శనం"], ["vaishakha-vishakha", "వైశాఖ విశాఖ"], ["rohini-kartika", "రోహిణీ కార్తిక"],
    ["mrigashira-karte", "మృగశిర కార్తె"], ["shravana-dwadashi", "శ్రవణ ద్వాదశి"], ["tirunakshatram", "తిరునక్షత్రాలు"],
    ["acharya-janma-nakshatra", "ఆచార్యుల జన్మ నక్షత్ర ఉత్సవాలు"], ["devata-kalyanam-nakshatra", "దేవతా కళ్యాణ నక్షత్ర దినాలు"],
  ]),
  ...named("seasonal", "lunar-tithi", [
    ["bhogi", "భోగి"], ["kanuma", "కనుమ"], ["mukkanuma", "ముక్కనుమ"], ["dhanurmasa-start", "ధనుర్మాస ప్రారంభం"],
    ["dhanurmasa-end", "ధనుర్మాస ముగింపు"], ["holika-dahana", "హోలికా దహనం / కామదహనం"], ["vasantotsava", "వసంతోత్సవం"],
  ]),
  ...named("pitru", "lunar-tithi", [
    ["mahalaya-paksha", "మహాలయ పక్షం"], ["pitru-paksha", "పితృపక్షం"], ["mahalaya-amavasya", "మహాలయ అమావాస్య"],
    ["sarva-pitru-amavasya", "సర్వపితృ అమావాస్య"], ["matru-navami", "మాతృ నవమి"], ["avidhava-navami", "అవిధవా నవమి"],
    ["pitru-dwitiya", "పితృ ద్వితీయ"], ["pitru-tritiya", "పితృ తృతీయ"], ["pitru-panchami", "పితృ పంచమి"],
    ["pitru-ashtami", "పితృ అష్టమి"], ["pitru-ekadashi", "పితృ ఏకాదశి"], ["pitru-dwadashi", "పితృ ద్వాదశి"],
    ["pitru-trayodashi", "పితృ త్రయోదశి"], ["pitru-chaturdashi", "పితృ చతుర్దశి"], ["bhishma-tarpana", "భీష్మ తర్పణం"],
  ]),
  ...named("seasonal", "observance", [
    ["magha-snana", "మాఘ స్నానం"], ["kartika-snana", "కార్తీక స్నానం"], ["vaishakha-snana", "వైశాఖ స్నానం"],
    ["ganga-dashahara", "గంగా దశహరా"], ["ganga-snana", "గంగాస్నానం"], ["amavasya-snana", "అమావాస్య స్నానం"],
    ["sankranti-snana", "సంక్రాంతి పుణ్యకాల స్నానం"], ["grahana-snana", "గ్రహణ స్నానం"], ["surya-grahana-snana", "సూర్యగ్రహణ స్నానం"],
    ["chandra-grahana-snana", "చంద్రగ్రహణ స్నానం"], ["vasanta-navaratri", "వసంత నవరాత్రులు"], ["ashadha-gupta-navaratri", "ఆషాఢ గుప్త నవరాత్రులు"],
    ["magha-gupta-navaratri", "మాఘ గుప్త నవరాత్రులు"],
  ]),
];
