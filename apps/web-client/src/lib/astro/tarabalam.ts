export interface TaraResult {
  taraNumber: number; // 1 to 9
  taraNameEn: string;
  taraNameTe: string;
  category: "excellent" | "good" | "caution" | "bad";
  score: number; // out of 10
  descriptionEn: string;
  descriptionTe: string;
}

export const NAKSHATRAS = [
  { id: 1, en: "Ashwini", te: "అశ్విని" },
  { id: 2, en: "Bharani", te: "భరణి" },
  { id: 3, en: "Krittika", te: "కృత్తిక" },
  { id: 4, en: "Rohini", te: "రోహిణి" },
  { id: 5, en: "Mrigashira", te: "మృగశిర" },
  { id: 6, en: "Ardra", te: "ఆర్ద్ర" },
  { id: 7, en: "Punarvasu", te: "పునర్వసు" },
  { id: 8, en: "Pushya", te: "పుష్యమి" },
  { id: 9, en: "Ashlesha", te: "ఆశ్లేష" },
  { id: 10, en: "Magha", te: "మఖ" },
  { id: 11, en: "Purva Phalguni", te: "పూర్వఫల్గుణి (పుబ్బ)" },
  { id: 12, en: "Uttara Phalguni", te: "ఉత్తరఫల్గుణి (ఉత్తర)" },
  { id: 13, en: "Hasta", te: "హస్త" },
  { id: 14, en: "Chitra", te: "చిత్త" },
  { id: 15, en: "Swati", te: "స్వాతి" },
  { id: 16, en: "Vishakha", te: "విశాఖ" },
  { id: 17, en: "Anuradha", te: "అనురాధ" },
  { id: 18, en: "Jyeshtha", te: "జ్యేష్ఠ" },
  { id: 19, en: "Mula", te: "మూల" },
  { id: 20, en: "Purva Ashadha", te: "పూర్వాషాడ" },
  { id: 21, en: "Uttara Ashadha", te: "ఉత్తరాషాడ" },
  { id: 22, en: "Shravana", te: "శ్రవణం" },
  { id: 23, en: "Dhanishta", te: "ధనిష్ఠ" },
  { id: 24, en: "Shatabhisha", te: "శతభిషం" },
  { id: 25, en: "Purva Bhadrapada", te: "పూర్వాభాద్ర" },
  { id: 26, en: "Uttara Bhadrapada", te: "ఉత్తరాభాద్ర" },
  { id: 27, en: "Revati", te: "రేవతి" },
];

const TARA_INFO: Record<number, Omit<TaraResult, "taraNumber">> = {
  1: {
    taraNameEn: "Janma Tara",
    taraNameTe: "జన్మ తార",
    category: "caution",
    score: 5,
    descriptionEn: "Indicates body stress or emotional sensitivity. Proceed with caution.",
    descriptionTe: "శారీరక శ్రమ మరియు మానసిక ఒత్తిడి సూచన. జాగ్రత్త వహించాలి.",
  },
  2: {
    taraNameEn: "Sampat Tara",
    taraNameTe: "సంపత్ తార",
    category: "excellent",
    score: 10,
    descriptionEn: "Indicates wealth, gain, prosperity and high success.",
    descriptionTe: "ధన ప్రాప్తి, లాభం మరియు ఉత్తమ జయప్రదం.",
  },
  3: {
    taraNameEn: "Vipat Tara",
    taraNameTe: "విపత్ తార",
    category: "bad",
    score: 2,
    descriptionEn: "Indicates dangers, losses and unexpected obstacles.",
    descriptionTe: "ఆటంకాలు, నష్టాలు మరియు విపత్తుల సూచన.",
  },
  4: {
    taraNameEn: "Kshema Tara",
    taraNameTe: "క్షేమ తార",
    category: "good",
    score: 8.5,
    descriptionEn: "Indicates protection, safety, comfort and general well-being.",
    descriptionTe: "క్షేమకరమైనది, శుభప్రదం మరియు అనుకూల ఫలితం.",
  },
  5: {
    taraNameEn: "Pratyak Tara",
    taraNameTe: "ప్రత్యక్ తార",
    category: "bad",
    score: 3,
    descriptionEn: "Indicates opposition, friction and delays in efforts.",
    descriptionTe: "ప్రతికూలతలు, విఘ్నాలు మరియు శ్రమ హెచ్చు.",
  },
  6: {
    taraNameEn: "Sadhana Tara",
    taraNameTe: "సాధన తార",
    category: "good",
    score: 9,
    descriptionEn: "Indicates accomplishment, fulfillment of goals and work completion.",
    descriptionTe: "కార్య సాధన, విజయం మరియు ఆశయ నెరవేర్పు.",
  },
  7: {
    taraNameEn: "Naidhana Tara",
    taraNameTe: "నైధన (వధ) తార",
    category: "bad",
    score: 0,
    descriptionEn: "Severe risk / death-like trouble. Avoid starting new ventures.",
    descriptionTe: "అత్యంత వర్జ్యమైనది. నూతన కార్యారంభాలు తగవు.",
  },
  8: {
    taraNameEn: "Mitra Tara",
    taraNameTe: "మిత్ర తార",
    category: "good",
    score: 8.5,
    descriptionEn: "Indicates friendly support, happiness and smooth progress.",
    descriptionTe: "స్నేహపూర్వక సహకారం, సంతోషం మరియు సుఖప్రదం.",
  },
  9: {
    taraNameEn: "Parama Mitra Tara",
    taraNameTe: "పరమ మిత్ర తార",
    category: "excellent",
    score: 10,
    descriptionEn: "Indicates extreme favorability, ultimate support and blessing.",
    descriptionTe: "అత్యుత్తమ శుభ ఫలితాలు మరియు పరిపూర్ణ మిత్రత్వ సహాయం.",
  },
};

export function calculateTarabalam(janmaStarIndex: number, targetStarIndex: number): TaraResult {
  let diff = (targetStarIndex - janmaStarIndex + 27) % 27;
  let taraNumber = (diff % 9) + 1;
  return {
    taraNumber,
    ...TARA_INFO[taraNumber],
  };
}
