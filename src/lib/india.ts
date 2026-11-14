import { CITIES_BY_STATE as GENERATED_CITIES_BY_STATE } from "./india-cities.generated";

/** India's 28 states and 8 union territories. The API checks against the same names. */
export const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export type IndianState = (typeof INDIAN_STATES)[number];

/**
 * Full urban local-body city/town list by state
 * (Government of India PMAY ULB list + UT essentials).
 */
export const CITIES_BY_STATE: Record<IndianState, readonly string[]> = GENERATED_CITIES_BY_STATE as Record<
  IndianState,
  readonly string[]
>;

export function citiesForState(state: string): readonly string[] {
  if (!state) return [];
  const key = INDIAN_STATES.find((name) => name.toLowerCase() === state.trim().toLowerCase());
  return key ? CITIES_BY_STATE[key] : [];
}

export type ClinicLocationValue = { addressLine: string; city: string; state: string; pincode: string };
export const emptyLocation: ClinicLocationValue = { addressLine: "", city: "", state: "", pincode: "" };

export const isIndianPincode = (pincode: string) => /^[1-9]\d{5}$/.test(pincode);

export function isLocationEmpty(value: ClinicLocationValue) {
  return !value.addressLine.trim() && !value.city.trim() && !value.state && !value.pincode.trim();
}

export function isLocationComplete(value: { addressLine?: string | null; city?: string | null; state?: string | null; pincode?: string | null } | null | undefined) {
  return Boolean(value?.addressLine && value.city && value.state && value.pincode);
}

/** The first thing to fix, in the same words the API uses, or null when the address is complete. */
export function locationProblem(value: ClinicLocationValue): string | null {
  if (value.addressLine.trim().length < 5) return "Enter the clinic's address: building, street, and area.";
  if (value.city.trim().length < 2) return "Enter the clinic's city or town.";
  if (!value.state) return "Choose the clinic's state.";
  if (!isIndianPincode(value.pincode)) return "Enter the 6-digit PIN code, like 380009.";
  return null;
}
