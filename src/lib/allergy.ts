/**
 * Does a medicine on the prescription clash with a recorded allergy? A plain name match first,
 * then common drug families, so "Penicillin" also flags Amoxicillin or Augmentin.
 * It only warns: the doctor decides.
 */
const FAMILIES: Array<{ allergy: RegExp; medicines: RegExp }> = [
  { allergy: /penicillin|amoxi|beta.?lactam/i, medicines: /penicillin|amoxi|amox|ampicillin|augmentin|clavul|cloxacillin|piperacillin|moxikind|mox\b/i },
  { allergy: /cephalo|cef/i, medicines: /\bcef|ceph|cefixime|ceftriaxone|cefuroxime|cefpodoxime|cephalexin/i },
  { allergy: /sulfa|sulpha|sulfon/i, medicines: /sulfa|sulpha|cotrimoxazole|co-?trimoxazole|septran|bactrim|sulfamethoxazole/i },
  { allergy: /nsaid|ibuprofen|diclofenac|painkiller/i, medicines: /ibuprofen|brufen|combiflam|diclofenac|voveran|aceclofenac|zerodol|naproxen|ketorolac|mefenamic|meftal|piroxicam|etoricoxib|nimesulide/i },
  { allergy: /aspirin|salicyl/i, medicines: /aspirin|ecosprin|disprin|salicyl/i },
  { allergy: /paracetamol|acetaminophen/i, medicines: /paracetamol|acetaminophen|crocin|dolo|calpol|pcm\b/i },
  { allergy: /macrolide|azithro|erythro|clarithro/i, medicines: /azithro|azee|erythro|clarithro|roxithro/i },
  { allergy: /quinolone|cipro|levoflox|oflox/i, medicines: /floxacin|cipro|levoflox|oflox|norflox|moxiflox/i },
  { allergy: /tetracycline|doxy/i, medicines: /tetracycline|doxycycline|minocycline/i },
  { allergy: /metronidazole|flagyl/i, medicines: /metronidazole|flagyl|metrogyl|tinidazole|ornidazole/i },
  { allergy: /codeine|opioid|tramadol/i, medicines: /codeine|tramadol|morphine|tapentadol|opioid/i },
];

function words(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((word) => word.length >= 4);
}

/** The allergies (as recorded) that this medicine may clash with. */
export function allergyClashes(medicineName: string, allergies: string[]): string[] {
  const name = medicineName.toLowerCase();
  return allergies.filter((allergy) => {
    const lower = allergy.toLowerCase().trim();
    if (!lower) return false;
    if (words(lower).some((word) => name.includes(word))) return true;
    return FAMILIES.some((family) => family.allergy.test(lower) && family.medicines.test(name));
  });
}

export const COMMON_ALLERGIES = ["Penicillin", "Sulfa drugs", "NSAIDs (Ibuprofen)", "Aspirin", "Cephalosporins", "Dust", "Peanuts", "Latex", "Egg", "Seafood"];
export const COMMON_CONDITIONS = ["Diabetes", "High BP", "Thyroid", "Asthma", "Heart disease", "Kidney disease", "Liver disease", "Epilepsy", "Pregnant", "Breastfeeding"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
