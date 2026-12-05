import { MEDICINE_BRANDS } from "./medicine-brands";

/**
 * Common Indian OPD medicines with a sensible starting dose, so a doctor picks one and adjusts
 * instead of typing. `also` holds brand and short names people search by. The doctor's own
 * frequent medicines are shown first in the picker; this list fills the rest.
 */
export type RxTiming = "after_food" | "before_food" | "empty_stomach" | "bedtime" | "with_food";

export type MedicineDefault = {
  name: string;
  qty: string;
  pattern: string;
  timing: RxTiming | null;
  days: number | null;
  also?: string;
};

const m = (name: string, qty: string, pattern: string, timing: RxTiming | null, days: number | null, also?: string): MedicineDefault => ({ name, qty, pattern, timing, days, also });

export const MEDICINES: MedicineDefault[] = [
  // Fever and pain
  m("Tab. Paracetamol 650mg", "1 Tab", "1-1-1", "after_food", 3, "dolo crocin calpol pcm"),
  m("Tab. Paracetamol 500mg", "1 Tab", "1-1-1", "after_food", 3, "crocin calpol"),
  m("Syp. Paracetamol 250mg/5ml", "5 ml", "1-1-1", "after_food", 3, "calpol kids child"),
  m("Tab. Ibuprofen 400mg", "1 Tab", "1-0-1", "after_food", 3, "brufen"),
  m("Tab. Ibuprofen + Paracetamol", "1 Tab", "1-0-1", "after_food", 3, "combiflam"),
  m("Tab. Aceclofenac + Paracetamol", "1 Tab", "1-0-1", "after_food", 5, "zerodol p hifenac"),
  m("Tab. Diclofenac 50mg", "1 Tab", "1-0-1", "after_food", 3, "voveran"),
  m("Tab. Mefenamic Acid 500mg", "1 Tab", "1-0-1", "after_food", 3, "meftal"),
  m("Tab. Etoricoxib 90mg", "1 Tab", "1-0-0", "after_food", 5, "etoshine"),
  m("Tab. Tramadol 50mg", "1 Tab", "SOS", "after_food", null, "ultracet"),
  m("Gel Diclofenac", "Apply", "1-0-1", null, 7, "volini voveran gel"),
  // Antibiotics
  m("Tab. Amoxicillin + Clavulanate 625mg", "1 Tab", "1-0-1", "after_food", 5, "augmentin amox clav moxikind cv"),
  m("Cap. Amoxicillin 500mg", "1 Cap", "1-1-1", "after_food", 5, "mox novamox"),
  m("Tab. Azithromycin 500mg", "1 Tab", "1-0-0", "before_food", 3, "azee azithral"),
  m("Syp. Azithromycin 200mg/5ml", "5 ml", "1-0-0", "before_food", 3, "azee kids"),
  m("Tab. Cefixime 200mg", "1 Tab", "1-0-1", "after_food", 5, "taxim o zifi"),
  m("Tab. Cefuroxime 500mg", "1 Tab", "1-0-1", "after_food", 5, "ceftum"),
  m("Cap. Cephalexin 500mg", "1 Cap", "1-1-1", "after_food", 5, "sporidex"),
  m("Tab. Ciprofloxacin 500mg", "1 Tab", "1-0-1", "after_food", 5, "ciplox"),
  m("Tab. Levofloxacin 500mg", "1 Tab", "1-0-0", "after_food", 5, "levoflox"),
  m("Tab. Ofloxacin + Ornidazole", "1 Tab", "1-0-1", "after_food", 5, "o2 oflox oz"),
  m("Tab. Doxycycline 100mg", "1 Tab", "1-0-1", "after_food", 7, "doxy"),
  m("Tab. Metronidazole 400mg", "1 Tab", "1-1-1", "after_food", 5, "flagyl metrogyl"),
  m("Tab. Nitrofurantoin 100mg", "1 Tab", "1-0-1", "after_food", 5, "niftran urinary"),
  m("Tab. Cotrimoxazole DS", "1 Tab", "1-0-1", "after_food", 5, "septran bactrim"),
  // Stomach
  m("Tab. Pantoprazole 40mg", "1 Tab", "1-0-0", "empty_stomach", 7, "pan pantocid"),
  m("Cap. Pantoprazole + Domperidone", "1 Cap", "1-0-0", "empty_stomach", 7, "pan d pantocid dsr"),
  m("Tab. Rabeprazole 20mg", "1 Tab", "1-0-0", "empty_stomach", 7, "razo rablet"),
  m("Cap. Omeprazole 20mg", "1 Cap", "1-0-0", "empty_stomach", 7, "omez"),
  m("Tab. Ranitidine 150mg", "1 Tab", "1-0-1", "before_food", 7, "rantac"),
  m("Tab. Ondansetron 4mg", "1 Tab", "SOS", "before_food", null, "emeset ondem vomiting"),
  m("Tab. Domperidone 10mg", "1 Tab", "1-1-1", "before_food", 3, "domstal"),
  m("Syp. Antacid (Gel)", "10 ml", "1-1-1", "after_food", 5, "digene gelusil mucaine"),
  m("ORS Sachet", "1 Sachet", "1-1-1", null, 3, "electral ors dehydration"),
  m("Cap. Racecadotril 100mg", "1 Cap", "1-1-1", null, 3, "redotil loose motion"),
  m("Sachet Probiotic", "1 Sachet", "1-0-1", "after_food", 5, "sporlac vizylac"),
  m("Tab. Drotaverine 80mg", "1 Tab", "SOS", "after_food", null, "drotin spasm"),
  m("Tab. Dicyclomine + Paracetamol", "1 Tab", "SOS", "after_food", null, "meftal spas cyclopam"),
  m("Syp. Lactulose", "15 ml", "0-0-1", "bedtime", 7, "duphalac constipation"),
  m("Isabgol Husk", "2 tsp", "0-0-1", "bedtime", 7, "sat isabgol"),
  // Cold, cough, allergy
  m("Tab. Cetirizine 10mg", "1 Tab", "0-0-1", "bedtime", 5, "cetzine okacet"),
  m("Tab. Levocetirizine 5mg", "1 Tab", "0-0-1", "bedtime", 5, "levocet xyzal"),
  m("Tab. Montelukast + Levocetirizine", "1 Tab", "0-0-1", "bedtime", 7, "montair lc"),
  m("Tab. Fexofenadine 120mg", "1 Tab", "1-0-0", null, 5, "allegra"),
  m("Tab. Phenylephrine + Paracetamol + CPM", "1 Tab", "1-0-1", "after_food", 3, "sinarest coldact cold"),
  m("Syp. Dextromethorphan (Dry cough)", "10 ml", "1-1-1", null, 5, "benadryl dry cough"),
  m("Syp. Ambroxol + Guaifenesin (Wet cough)", "10 ml", "1-1-1", null, 5, "ascoril mucolite"),
  m("Nasal Spray Oxymetazoline", "2 Drops", "1-0-1", null, 3, "otrivin nasivion"),
  m("Steam Inhalation", "", "1-0-1", null, 5, "steam"),
  // Asthma
  m("Inhaler Salbutamol", "2 Puff", "SOS", null, null, "asthalin"),
  m("Inhaler Budesonide + Formoterol", "2 Puff", "1-0-1", null, 30, "foracort"),
  m("Tab. Deriphyllin", "1 Tab", "1-0-1", "after_food", 5, "theophylline"),
  // Diabetes
  m("Tab. Metformin 500mg", "1 Tab", "1-0-1", "after_food", 30, "glycomet"),
  m("Tab. Metformin SR 1000mg", "1 Tab", "0-0-1", "after_food", 30, "glycomet sr"),
  m("Tab. Glimepiride 1mg", "1 Tab", "1-0-0", "before_food", 30, "amaryl"),
  m("Tab. Glimepiride + Metformin", "1 Tab", "1-0-0", "before_food", 30, "glimy m gemer"),
  m("Tab. Sitagliptin 100mg", "1 Tab", "1-0-0", null, 30, "januvia istavel"),
  m("Tab. Teneligliptin 20mg", "1 Tab", "1-0-0", null, 30, "tenepride"),
  m("Tab. Vildagliptin + Metformin", "1 Tab", "1-0-1", "after_food", 30, "galvus met"),
  m("Tab. Dapagliflozin 10mg", "1 Tab", "1-0-0", null, 30, "forxiga"),
  // Blood pressure and heart
  m("Tab. Telmisartan 40mg", "1 Tab", "1-0-0", null, 30, "telma"),
  m("Tab. Telmisartan + Amlodipine", "1 Tab", "1-0-0", null, 30, "telma am"),
  m("Tab. Amlodipine 5mg", "1 Tab", "1-0-0", null, 30, "amlong stamlo"),
  m("Tab. Losartan 50mg", "1 Tab", "1-0-0", null, 30, "losar repace"),
  m("Tab. Metoprolol 50mg", "1 Tab", "1-0-0", null, 30, "metolar betaloc"),
  m("Tab. Atenolol 50mg", "1 Tab", "1-0-0", null, 30, "aten"),
  m("Tab. Atorvastatin 10mg", "1 Tab", "0-0-1", "bedtime", 30, "atorva storvas cholesterol"),
  m("Tab. Rosuvastatin 10mg", "1 Tab", "0-0-1", "bedtime", 30, "rosuvas"),
  m("Tab. Aspirin 75mg", "1 Tab", "0-1-0", "after_food", 30, "ecosprin"),
  m("Tab. Clopidogrel 75mg", "1 Tab", "0-1-0", "after_food", 30, "clopilet"),
  // Thyroid
  m("Tab. Levothyroxine 50mcg", "1 Tab", "1-0-0", "empty_stomach", 30, "thyronorm eltroxin"),
  m("Tab. Levothyroxine 25mcg", "1 Tab", "1-0-0", "empty_stomach", 30, "thyronorm"),
  // Vitamins and supplements
  m("Cap. Vitamin D3 60000 IU", "1 Cap", "1-0-0", "after_food", 8, "uprise d3 calcirol weekly"),
  m("Tab. Calcium + Vitamin D3", "1 Tab", "0-1-0", "after_food", 30, "shelcal calcimax"),
  m("Tab. Vitamin B12 + Folic Acid", "1 Tab", "1-0-0", "after_food", 30, "neurobion methylcobalamin"),
  m("Cap. B-Complex", "1 Cap", "1-0-0", "after_food", 15, "becosules"),
  m("Tab. Iron + Folic Acid", "1 Tab", "0-1-0", "after_food", 30, "livogen dexorange"),
  m("Tab. Folic Acid 5mg", "1 Tab", "1-0-0", null, 30, "folvite"),
  m("Tab. Multivitamin", "1 Tab", "1-0-0", "after_food", 30, "zincovit revital"),
  m("Tab. Zinc 20mg", "1 Tab", "1-0-0", "after_food", 14, "zinc"),
  // Skin
  m("Cream Clotrimazole", "Apply", "1-0-1", null, 14, "candid fungal"),
  m("Cream Mometasone", "Apply", "0-0-1", null, 7, "momate"),
  m("Cream Fusidic Acid", "Apply", "1-0-1", null, 7, "fucidin"),
  m("Tab. Fluconazole 150mg", "1 Tab", "1-0-0", null, 1, "forcan fungal"),
  m("Lotion Calamine", "Apply", "1-0-1", null, 7, "caladryl itching"),
  // Eye and ear
  m("Eye Drops Moxifloxacin", "1 Drop", "1-1-1", null, 5, "moxicip vigamox"),
  m("Eye Drops Carboxymethylcellulose", "1 Drop", "1-1-1", null, 30, "refresh tears dry eye"),
  m("Ear Drops Ciprofloxacin", "2 Drops", "1-0-1", null, 5, "ciplox ear"),
  // Others
  m("Tab. Prednisolone 10mg", "1 Tab", "1-0-0", "after_food", 5, "wysolone steroid"),
  m("Tab. Methylprednisolone 4mg", "1 Tab", "1-0-1", "after_food", 5, "medrol"),
  m("Tab. Alprazolam 0.25mg", "1 Tab", "0-0-1", "bedtime", 7, "alprax"),
  m("Tab. Betahistine 16mg", "1 Tab", "1-0-1", "after_food", 7, "vertin vertigo"),
  m("Tab. Tranexamic Acid 500mg", "1 Tab", "1-1-1", "after_food", 3, "pause bleeding"),
  m("Tab. Albendazole 400mg", "1 Tab", "0-0-1", "bedtime", 1, "zentel worm"),
];

export const DOSE_PATTERNS = ["1-0-0", "0-1-0", "0-0-1", "1-0-1", "1-1-1", "1-1-1-1", "SOS"] as const;
export const DURATION_DAYS = [1, 3, 5, 7, 10, 15, 30] as const;
export const TIMINGS: Array<{ value: RxTiming; label: string }> = [
  { value: "after_food", label: "After food" },
  { value: "before_food", label: "Before food" },
  { value: "empty_stomach", label: "Empty stomach" },
  { value: "bedtime", label: "At bedtime" },
  { value: "with_food", label: "With food" },
];

export function timingLabel(timing: RxTiming | null | undefined) {
  return TIMINGS.find((row) => row.value === timing)?.label ?? "";
}

/** Plain-English meaning of a pattern, shown under the buttons: "1-0-1" -> "Morning and night". */
export function patternMeaning(pattern: string) {
  if (/^sos$/i.test(pattern)) return "Only when needed";
  const parts = pattern.split("-");
  const names = parts.length === 4 ? ["Morning", "Afternoon", "Evening", "Night"] : ["Morning", "Afternoon", "Night"];
  const on = parts.map((count, index) => (count !== "0" ? names[index] : null)).filter(Boolean) as string[];
  if (!on.length) return "";
  return on.length === 1 ? `${on[0]} only` : `${on.slice(0, -1).join(", ")} and ${on.at(-1)!.toLowerCase()}`;
}

/** Quantity choices that fit the form: tablets, syrups in ml, drops, puffs. */
export function qtyChoices(name: string) {
  const lower = name.toLowerCase();
  if (/^syp|syrup|suspension|susp\b|ors|lactulose/.test(lower)) return ["2.5 ml", "5 ml", "7.5 ml", "10 ml", "15 ml"];
  if (/drop/.test(lower)) return ["1 Drop", "2 Drops", "3 Drops"];
  if (/inhaler|puff/.test(lower)) return ["1 Puff", "2 Puff"];
  if (/cream|gel|lotion|ointment/.test(lower)) return ["Apply"];
  if (/^cap/.test(lower)) return ["1 Cap", "2 Cap"];
  if (/sachet/.test(lower)) return ["1 Sachet"];
  return ["½ Tab", "1 Tab", "2 Tab"];
}

/** Search by name or a brand/short name; every typed word must start a word ("pan d", "amox clav"). */
/** How two lines are compared: the medicine itself, so "Dolo 650 (Tab. Paracetamol 650mg)" and the plain name are the same. */
export function medKey(name: string) {
  return splitBrand(name).name.toLowerCase();
}

/** Brand names for a built-in medicine (empty when none are listed). */
export function brandsFor(name: string) {
  return MEDICINE_BRANDS[name] ?? [];
}

/**
 * A line with a brand reads "Dolo 650 (Tab. Paracetamol 650mg)": brand first, the medicine itself
 * in brackets. Without a brand it is just the medicine.
 */
export function withBrand(name: string, brand: string | null | undefined) {
  const clean = brand?.trim();
  return clean ? `${clean} (${name.trim()})` : name.trim();
}

/** Splits a saved line back into the medicine and its brand, when the medicine is a built-in one. */
export function splitBrand(full: string): { name: string; brand: string | null } {
  const match = /^(.+?) \((.+)\)$/.exec(full.trim());
  if (match && MEDICINES.some((row) => row.name === match[2])) return { name: match[2]!, brand: match[1]! };
  return { name: full.trim(), brand: null };
}

/** Search by medicine, short name or brand. A brand search says which brand matched, so it can be picked. */
export function searchMedicines(query: string, limit = 8): Array<MedicineDefault & { brand?: string }> {
  const tokens = query.toLowerCase().split(/[\s+\-/.]+/).filter(Boolean);
  if (!tokens.length || query.trim().length < 2) return [];
  const scored = MEDICINES.map((row) => {
    const nameWords = row.name.toLowerCase().split(/[\s+\-/.()]+/).filter(Boolean);
    const brands = brandsFor(row.name);
    const brandWords = brands.join(" ").toLowerCase().split(/[\s+\-/.()]+/).filter(Boolean);
    const words = [...nameWords, ...(row.also ?? "").split(" ").filter(Boolean), ...brandWords];
    if (!tokens.every((token) => words.some((word) => word.startsWith(token)))) return { row, score: 0, brand: undefined };
    // Matches on the medicine's own name rank above brand-name matches.
    const onName = tokens.filter((token) => nameWords.some((word) => word.startsWith(token))).length;
    const brand = onName === tokens.length
      ? undefined
      : brands.find((name) => {
          const words = name.toLowerCase().split(/[\s+\-/.()]+/).filter(Boolean);
          return tokens.some((token) => !nameWords.some((word) => word.startsWith(token)) && words.some((word) => word.startsWith(token)));
        });
    return { row, score: 1 + onName, brand };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => (item.brand ? { ...item.row, brand: item.brand } : item.row));
}
