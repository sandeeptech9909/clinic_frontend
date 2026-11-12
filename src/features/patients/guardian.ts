/** Parse desk age input; empty / invalid → null (backend allows null age without guardian). */
export function parseAgeYears(age: string | number | null | undefined): number | null {
  if (age === null || age === undefined || age === "") return null;
  const n = typeof age === "number" ? age : Number.parseInt(String(age).trim(), 10);
  if (!Number.isFinite(n) || n < 0 || n > 130) return null;
  return n;
}

/** Backend requires a parent/guardian name when age is under 18. */
export function isMinorAge(age: string | number | null | undefined): boolean {
  const n = parseAgeYears(age);
  return n !== null && n < 18;
}

export const GUARDIAN_REQUIRED_MESSAGE = "A parent or guardian name is required";

/**
 * True when the desk must collect a guardian name for this submit.
 * Skips if a selected patient already has one on file (backend reuses it).
 */
export function needsGuardianName(input: {
  age: string | number | null | undefined;
  guardianName?: string | null;
  onFileGuardianName?: string | null;
}): boolean {
  if (!isMinorAge(input.age)) return false;
  if (input.guardianName?.trim()) return false;
  if (input.onFileGuardianName?.trim()) return false;
  return true;
}
