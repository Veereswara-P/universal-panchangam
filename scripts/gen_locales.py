# -*- coding: utf-8 -*-
"""Build the Data namespaces for the three locales: te (Telugu script),
te-en (romanized Telugu), en (true English). Writes te.json (augmented),
te-en.json (new, Data only), and en.json (adds Data)."""
import json, io, os

MSG = os.path.join(os.path.dirname(__file__), "..", "..", "..", "workspace", "project1", "apps", "web-client", "messages")
MSG = r"D:\workspace\project1\apps\web-client\messages"

def load(name):
    with io.open(os.path.join(MSG, name), encoding="utf-8") as f:
        return json.load(f)

def dump(name, obj):
    with io.open(os.path.join(MSG, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")

te = load("te.json")
en = load("en.json")
te_data = te.get("Data", {})

# ── term lists (canonical English keys used as dn lookup keys) ──
VARA = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
VARA_TE = ["ఆదివారం","సోమవారం","మంగళవారం","బుధవారం","గురువారం","శుక్రవారం","శనివారం"]
VARA_ROM = ["Aadivaram","Somavaram","Mangalavaram","Budhavaram","Guruvaram","Shukravaram","Shanivaram"]

TITHI = ["Padyami","Vidiya","Tadiya","Chaviti","Panchami","Shasthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dwadashi","Trayodashi","Chaturdashi","Purnima","Amavasya"]
TITHI_TE = ["పాడ్యమి","విదియ","తదియ","చవితి","పంచమి","షష్ఠి","సప్తమి","అష్టమి","నవమి","దశమి","ఏకాదశి","ద్వాదశి","త్రయోదశి","చతుర్దశి","పూర్ణిమ","అమావాస్య"]
TITHI_EN = ["First","Second","Third","Fourth","Fifth","Sixth","Seventh","Eighth","Ninth","Tenth","Eleventh","Twelfth","Thirteenth","Fourteenth","Full Moon","New Moon"]

NAK = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"]
NAK_TE = ["అశ్విని","భరణి","కృత్తిక","రోహిణి","మృగశిర","ఆర్ద్ర","పునర్వసు","పుష్య","ఆశ్లేష","మఘ","పూర్వ ఫల్గుని","ఉత్తర ఫల్గుని","హస్త","చిత్త","స్వాతి","విశాఖ","అనూరాధ","జ్యేష్ఠ","మూల","పూర్వాషాఢ","ఉత్తరాషాఢ","శ్రవణం","ధనిష్ఠ","శతభిష","పూర్వాభాద్ర","ఉత్తరాభాద్ర","రేవతి"]

YOGA = ["Vishkambha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula","Ganda","Vriddhi","Dhruva","Vyaghata","Harshana","Vajra","Siddhi","Vyatipata","Variyan","Parigha","Shiva","Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"]
YOGA_TE = ["విష్కంభ","ప్రీతి","ఆయుష్మాన్","సౌభాగ్య","శోభన","అతిగండ","సుకర్మ","ధృతి","శూల","గండ","వృద్ధి","ధ్రువ","వ్యాఘాత","హర్షణ","వజ్ర","సిద్ధి","వ్యతీపాత","వరీయాన్","పరిఘ","శివ","సిద్ధ","సాధ్య","శుభ","శుక్ల","బ్రహ్మ","ఇంద్ర","వైధృతి"]

KARANA = ["Bava","Balava","Kaulava","Taitila","Gara","Garaja","Vanija","Vishti","Bhadra","Shakuni","Chatushpada","Naga","Kimstughna"]
KARANA_TE = ["బవ","బాలవ","కౌలవ","తైతిల","గర","గరజ","వణిజ","విష్టి","భద్ర","శకుని","చతుష్పాద","నాగ","కింస్తుघ్న"]

RASHI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya","Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"]
RASHI_TE = ["మేష","వృషభ","మిథున","కర్క","సింహ","కన్య","తుల","వృశ్చిక","ధను","మకర","కుంభ","మీన"]
RASHI_EN = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]

# planet: canonical Sanskrit key (used by mapper/chart)
PLANET = ["Ravi","Chandra","Kuja","Budha","Guru","Shukra","Shani","Rahu","Ketu"]
PLANET_TE = ["రవి","చంద్ర","కుజ","బుధ","గురు","శుక్ర","శని","రాహు","కేతు"]
PLANET_EN = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"]

MASA = ["Chaitra","Vaishakha","Jyeshtha","Ashadha","Shravana","Bhadrapada","Ashwina","Ashwayuja","Kartika","Karthika","Margashira","Pausha","Magha","Phalguna"]
MASA_TE = ["చైత్ర","వైశాఖ","జ్యేష్ఠ","ఆషాఢ","శ్రావణ","భాద్రపద","ఆశ్విన","ఆశ్వయుజ","కార్తిక","కార్తిక","మార్గశిర","పుష్య","మాఘ","ఫాల్గుణ"]

AYANA = ["Uttarayana","Dakshinayana"]
AYANA_TE = ["ఉత్తరాయణ","దక్షిణాయన"]
AYANA_EN = ["Northern Course","Southern Course"]

RITU = ["Vasanta","Grishma","Varsha","Sharad","Hemanta","Shishira"]
RITU_TE = ["వసంత","గ్రీష్మ","వర్ష","శరద్","హేమంత","శిశిర"]
RITU_EN = ["Spring","Summer","Monsoon","Autumn","Pre-winter","Winter"]

PAKSHA_FULL = ["Krishna","Shukla"]
PAKSHA_FULL_TE = ["కృష్ణ","శుక్ల"]
PAKSHA_FULL_EN = ["Waning","Waxing"]

def cat(keys, te_vals, teen_vals, en_vals):
    return (
        {k: v for k, v in zip(keys, te_vals)},
        {k: v for k, v in zip(keys, teen_vals)},
        {k: v for k, v in zip(keys, en_vals)},
    )

def ident(keys):  # romanized = key itself
    return list(keys)

# build each category → (te, te-en, en) dicts
cats = {}
cats["vara"] = cat(VARA, VARA_TE, VARA_ROM, VARA)
cats["tithi"] = cat(TITHI, TITHI_TE, ident(TITHI), TITHI_EN)
cats["nakshatra"] = cat(NAK, NAK_TE, ident(NAK), ident(NAK))
cats["yoga"] = cat(YOGA, YOGA_TE, ident(YOGA), ident(YOGA))
cats["karana"] = cat(KARANA, KARANA_TE, ident(KARANA), ident(KARANA))
cats["rashi"] = cat(RASHI, RASHI_TE, ident(RASHI), RASHI_EN)
cats["planet"] = cat(PLANET, PLANET_TE, ident(PLANET), PLANET_EN)
cats["masa"] = cat(MASA, MASA_TE, ident(MASA), ident(MASA))
cats["ayana"] = cat(AYANA, AYANA_TE, ident(AYANA), AYANA_EN)
cats["ritu"] = cat(RITU, RITU_TE, ident(RITU), RITU_EN)
cats["paksha"] = cat(PAKSHA_FULL, PAKSHA_FULL_TE, ident(PAKSHA_FULL), PAKSHA_FULL_EN)
cats["flag"] = cat(["Parva","Mahapata"], ["పర్వ","మహాపాతం"], ["Parva","Mahapata"], ["Parva","Mahapata"])

# samvatsara + place: keep existing te values; te-en/en = identity of te.json keys.
# (te.json already has these; romanized/en fall back to the English key.)

# ── assemble te Data (merge onto existing so hand-tuned values survive) ──
te_out = dict(te_data)
for c,(tt,_,_) in cats.items():
    base = dict(te_out.get(c, {}))
    base.update(tt)
    te_out[c] = base
# paksha markers K/S in te (append-marker form) — keep existing if present
te_out.setdefault("paksha", {})
te_out["paksha"].setdefault("K", " (బ)")
te_out["paksha"].setdefault("S", " (శు)")

# ── te-en Data ──
teen_out = {}
for c,(_,tn,_) in cats.items():
    teen_out[c] = dict(tn)
teen_out["paksha"] = dict(teen_out.get("paksha", {}))
teen_out["paksha"]["K"] = " (K)"
teen_out["paksha"]["S"] = " (S)"
# romanized samvatsara/place = identity of te.json keys
for c in ("samvatsara","place"):
    if c in te_data:
        teen_out[c] = {k: k for k in te_data[c].keys()}

# ── en Data (true English) ──
en_out = {}
for c,(_,_,ee) in cats.items():
    en_out[c] = dict(ee)
en_out["paksha"] = dict(en_out.get("paksha", {}))
en_out["paksha"]["K"] = " (K)"
en_out["paksha"]["S"] = " (S)"
for c in ("samvatsara","place"):
    if c in te_data:
        en_out[c] = {k: k for k in te_data[c].keys()}

# ── write files ──
te["Data"] = te_out
dump("te.json", te)

teen = {"Data": teen_out}
dump("te-en.json", teen)

en["Data"] = en_out
dump("en.json", en)

print("OK: te.json augmented; te-en.json created; en.json Data added")
print("categories:", ", ".join(cats.keys()))
