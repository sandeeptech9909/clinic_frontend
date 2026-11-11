import type { PatientByPhone } from "@/api/patients/patients.api";

/** Minimal shape shared by queue cards and appointment rows. */
export type OpenVisitLike = {
  patientId: string;
  patientName: string;
  phoneMasked?: string | null;
  status?: string;
};

/**
 * Display-safe comparable name: lowercase NFC, titles stripped, keep letters/marks/digits/spaces.
 * Combining marks stay so Devanagari vowel signs are not dropped.
 */
export function normalizePatientNameKey(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\b(?:dr|mr|mrs|ms)\b\.?/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactPatientNameKey(name: string | null | undefined): string {
  return normalizePatientNameKey(name).replace(/\s+/g, "");
}

/** Whole-token match (mirrors backend) — "Ravi" ≠ "Ravina", "Ravi" ≈ "Ravi Kumar". */
export function namesLikelySame(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizePatientNameKey(a);
  const right = normalizePatientNameKey(b);
  if (!left || !right) return false;
  if (left === right || compactPatientNameKey(left) === compactPatientNameKey(right)) return true;

  const leftTokens = left.split(" ").filter((token) => token.length >= 2);
  const rightTokens = right.split(" ").filter((token) => token.length >= 2);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;

  const [shorter, longer] =
    leftTokens.length <= rightTokens.length ? [leftTokens, rightTokens] : [rightTokens, leftTokens];
  if (!shorter.every((token) => longer.includes(token))) return false;
  return shorter.some((token) => token.length >= 3) || shorter.length >= 2;
}

function fullNameOf(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`.trim();
}

/**
 * Whether the typed first/last name still describes the selected patient. When it does not, the desk
 * is entering someone else, so the selection must be cleared (the typed name is kept).
 */
export function typedNameMatchesPatient(firstName: string, lastName: string, patient: PatientByPhone): boolean {
  const typed = fullNameOf(firstName, lastName);
  if (!normalizePatientNameKey(typed)) return false;
  const parts = patient.name.trim().split(/\s+/).filter(Boolean);
  const prefilled = fullNameOf(
    patient.firstName?.trim() || parts[0] || patient.name,
    patient.lastName?.trim() ?? (parts.length > 1 ? parts.slice(1).join(" ") : ""),
  );
  return (
    namesLikelySame(typed, patient.name) ||
    namesLikelySame(typed, fullNameOf(patient.firstName ?? "", patient.lastName ?? "")) ||
    namesLikelySame(typed, prefilled)
  );
}

/**
 * A visit already open today for the person the desk is about to add.
 * - With a selected patient: match by patientId only (family members share a number).
 * - Without one: fall back to the last 4 digits, but only when the typed name also looks like the same person.
 */
export function findOpenVisitDuplicate<T extends OpenVisitLike>(
  cards: ReadonlyArray<T>,
  input: { selectedPatientId: string | null; cleanPhone: string; firstName: string; lastName: string },
): T | null {
  if (input.selectedPatientId) {
    return cards.find((card) => card.patientId === input.selectedPatientId) ?? null;
  }
  if (input.cleanPhone.length < 10) return null;
  const typedName = fullNameOf(input.firstName, input.lastName);
  if (normalizePatientNameKey(typedName).length < 3) return null;
  const lastFour = input.cleanPhone.slice(-4);
  return (
    cards.find(
      (card) =>
        Boolean(card.phoneMasked) &&
        card.phoneMasked!.replace(/\D/g, "").endsWith(lastFour) &&
        namesLikelySame(card.patientName, typedName),
    ) ?? null
  );
}

/** Household history: any visit belonging to a different person on the shared number. */
export function hasHouseholdVisits(
  visits: ReadonlyArray<{ patientId?: string | null }>,
  viewedPatientId: string,
): boolean {
  return visits.some((visit) => (visit.patientId ?? viewedPatientId) !== viewedPatientId);
}
