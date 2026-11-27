import { emailProblem, nameProblem } from "@/lib/signup-checks";

/** Shared shapes and rules for the clinic signup flow. */

/** Common Indian clinic / OPD specialties for signup and Settings. */
export const SPECIALTIES = [
  "General Physician / Internal Medicine",
  "Family Medicine",
  "General Surgery",
  "Laparoscopic Surgery",
  "Pediatrics / Child Specialist",
  "Neonatology",
  "Pediatric Surgery",
  "Obstetrics & Gynecology",
  "IVF / Fertility",
  "Orthopedics",
  "Spine Surgery",
  "Sports Medicine",
  "ENT (Ear, Nose & Throat)",
  "Ophthalmology / Eye",
  "Dermatology / Skin & Hair",
  "Cosmetology",
  "Dental / Oral Surgery",
  "Orthodontics",
  "Pediatric Dentistry",
  "Cardiology",
  "Cardiac Surgery",
  "Pulmonology / Chest",
  "Gastroenterology",
  "Hepatology / Liver",
  "Neurology",
  "Neurosurgery",
  "Nephrology / Kidney",
  "Urology",
  "Andrology",
  "Endocrinology / Diabetology",
  "Psychiatry / Mental Health",
  "Psychology / Counseling",
  "Oncology",
  "Surgical Oncology",
  "Rheumatology",
  "Hematology",
  "Infectious Diseases",
  "Allergy & Immunology",
  "Pain Management",
  "Anesthesiology",
  "Critical Care / ICU",
  "Emergency Medicine",
  "Radiology / Imaging",
  "Pathology / Lab Medicine",
  "Geriatrics",
  "Vascular Surgery",
  "Plastic / Cosmetic Surgery",
  "Hand Surgery",
  "Proctology",
  "Physiotherapy & Rehab",
  "Occupational Therapy",
  "Nutrition / Dietetics",
  "Speech & Audiology",
  "Ayurveda (BAMS)",
  "Homeopathy (BHMS)",
  "Unani / Siddha",
  "Yoga & Naturopathy",
  "Sexology",
  "Multi-specialty",
] as const;

/** "mobile" is the clinic mobile's WhatsApp code: only once Meta approves booking_otp. */
export type RegisterStep = "clinic" | "owner" | "verify" | "mobile" | "password";
/** The plan is chosen last at /onboarding/plan, once the account exists — before the desk opens. */
export const STEPS: Array<{ id: RegisterStep | "plan"; label: string }> = [
  { id: "clinic", label: "Clinic" },
  { id: "owner", label: "You" },
  { id: "verify", label: "Email" },
  { id: "mobile", label: "Mobile" },
  { id: "password", label: "Password" },
  { id: "plan", label: "Plan" },
];

/** The steps this signup shows: the mobile step only when it is switched on. */
export const stepsFor = (withMobile: boolean) => STEPS.filter((step) => withMobile || step.id !== "mobile");

export type ClinicDetails = {
  /** A clinic with doctors, or a diagnostic lab. */
  kind: "clinic" | "lab";
  clinicName: string;
  slug: string;
  slugTouched: boolean;
  specialty: string;
  phone: string;
};

export type OwnerDetails = { firstName: string; lastName: string; ownerEmail: string };

export const emptyClinic: ClinicDetails = {
  kind: "clinic",
  clinicName: "",
  slug: "",
  slugTouched: false,
  specialty: SPECIALTIES[0],
  phone: "",
};
export const emptyOwner: OwnerDetails = { firstName: "", lastName: "", ownerEmail: "" };

/** "Dr." and the like are part of how the owner is addressed, not their first name. */
export const ownerFullName = (owner: OwnerDetails) => `${owner.firstName.trim()} ${owner.lastName.trim()}`.replace(/\s+/g, " ").trim();

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Keeps the 10 digits of an Indian mobile however it was typed or pasted. */
export function normalizeIndianMobile(value: string): string {
  const trimmed = value.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+91") || (digits.length >= 12 && digits.startsWith("91"))) digits = digits.replace(/^91/, "");
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

export const isValidMobile = (phone: string) => /^[6-9]\d{9}$/.test(phone);
export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

export function clinicProblem(details: ClinicDetails): string | null {
  const name = nameProblem(details.clinicName, "clinic");
  if (name) return details.kind === "lab" ? name.replace(/clinic/g, "lab") : name;
  if (!isValidMobile(details.phone)) return "Enter the clinic's 10-digit mobile number, starting with 6, 7, 8, or 9.";
  return null;
}

export function ownerProblem(owner: OwnerDetails): string | null {
  if (owner.firstName.trim().length < 2) return "Enter your first name.";
  if (owner.lastName.trim().length < 1) return "Enter your last name (surname).";
  const name = nameProblem(ownerFullName(owner), "person");
  if (name) return name;
  if (!isValidEmail(owner.ownerEmail)) return "Enter a valid email address, like name@clinic.com.";
  return emailProblem(owner.ownerEmail);
  return null;
}
