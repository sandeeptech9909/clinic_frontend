import { Crown, Shield, User, Zap } from "lucide-react";

export type Plan = "solo" | "starter" | "pro" | "enterprise";
export type Billing = 1 | 12;

/** Solo, Starter and Pro start with 2 free months; Enterprise is paid from day one. Same rule as planHasTrial in clinic_backend. */
export const planHasTrial = (plan: Plan) => plan !== "enterprise";

/**
 * What each plan unlocks. Kept in line with PLAN_LIMITS in clinic_backend/src/domain.ts. Seats are
 * shared by all of an owner's branches; more can be added as extra seats.
 */
export const PLAN_CATALOG: Array<{
  plan: Plan;
  title: string;
  who: string;
  icon: typeof Shield;
  features: string[];
}> = [
  {
    plan: "solo",
    title: "Solo",
    who: "A doctor working alone",
    icon: User,
    features: [
      "1 doctor login: you, no reception",
      "Patients check in on WhatsApp (waiting-room QR)",
      "One tap Next · See now for walk-ins",
      "WhatsApp booking & live queue",
      "Desk UPI payments",
      "Digital prescriptions",
      "Grow anytime: switch to Starter or Pro",
    ],
  },
  {
    plan: "starter",
    title: "Starter",
    who: "A single doctor",
    icon: Shield,
    features: ["1 doctor + 1 reception login", "The doctor can run it alone, no reception needed", "WhatsApp booking & live queue", "Essential visit messages (fixed set)", "Digital prescriptions"],
  },
  {
    plan: "pro",
    title: "Pro",
    who: "Most clinics",
    icon: Zap,
    features: [
      "Up to 4 doctors + 2 reception logins",
      "Up to 2 branches (same owner login)",
      "The clinic's own WhatsApp number",
      "Staff inbox",
      "Waiting-room TV display",
      "Desk UPI & card payments",
      "Visit insights (footfall & collection)",
      "Patient dues ledger & due aging",
      "Google review requests",
      "Every WhatsApp automation, your choice",
      "Doctors' morning brief & long-wait alerts",
    ],
  },
  {
    plan: "enterprise",
    title: "Enterprise",
    who: "Polyclinics & hospitals",
    icon: Crown,
    features: [
      "Up to 8 doctors + 5 reception logins · everything in Pro",
      "Up to 3 branches (same owner login)",
      "Visit CSV export & longer report ranges",
      "Org money across branches · doctor payout ledger",
      "Priority support",
    ],
  },
];

/** The same three plans for a diagnostic lab, in a lab's words. Kept in line with PLAN_LIMITS too. */
export const LAB_PLAN_CATALOG: typeof PLAN_CATALOG = [
  {
    plan: "starter",
    title: "Starter",
    who: "A small lab or collection centre",
    icon: Shield,
    features: [
      "Lab visits in 15-minute slots",
      "Tests and packages menu with prices",
      "Online booking page & WhatsApp booking",
      "Reports as private WhatsApp links",
      "Essential messages (fixed set)",
      "1 reception login, or the owner runs it alone",
      "Home sample collection with 1 collector login",
    ],
  },
  {
    plan: "pro",
    title: "Pro",
    who: "Most labs",
    icon: Zap,
    features: [
      "Home sample collection in time windows",
      "Up to 3 collector logins on their phone",
      "Up to 2 branches (same owner login)",
      "Live collectors board & cash handover",
      "Up to 2 reception logins",
      "Staff inbox",
      "The lab's own WhatsApp number",
      "Home collection charge, discounts & receipts",
      "Patient dues ledger & due aging",
      "Google review requests",
      "Every WhatsApp automation, your choice",
    ],
  },
  {
    plan: "enterprise",
    title: "Enterprise",
    who: "Lab chains & large centres",
    icon: Crown,
    features: [
      "Up to 5 reception logins",
      "Up to 8 collectors · everything in Pro",
      "Up to 3 branches (same owner login)",
      "Visit CSV export & longer report ranges",
      "Org money across branches · counter payout ledger",
      "Priority support",
    ],
  },
];

export type PlanSeats = { doctors: number; reception: number; collectors: number; branches: number };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * The seat lines of a plan card, from the live seats (Admin → Pricing). The catalog's own seat lines
 * are the defaults and are swapped for these, so a changed number shows without a release.
 */
export function seatFeatures(kind: "clinic" | "lab" | null | undefined, seats: PlanSeats): string[] {
  if (kind === "lab") {
    return [
      seats.reception <= 1 ? `${plural(seats.reception, "reception login")}, or the owner runs it alone` : `Up to ${seats.reception} reception logins`,
      ...(seats.collectors > 0 ? [`Up to ${plural(seats.collectors, "collector login")}`] : []),
      ...(seats.branches > 1 ? [`Up to ${seats.branches} branches (same owner login)`] : []),
    ];
  }
  const doctors = seats.doctors === 1 ? "1 doctor" : `Up to ${seats.doctors} doctors`;
  // Solo: the doctor is the only login, and the line runs on WhatsApp.
  if (seats.reception === 0 && seats.doctors === 1) return ["1 doctor login: you, no reception"];
  return [
    `${doctors} + ${plural(seats.reception, "reception login")}`,
    ...(seats.doctors === 1 ? ["The doctor can run it alone, no reception needed"] : []),
    ...(seats.branches > 1 ? [`Up to ${seats.branches} branches (same owner login)`] : []),
  ];
}

/** One line every plan card ends with: seats are shared by branches, and more can be added. */
export const EXTRA_SEATS_LINE = "Seats shared across branches · add extra seats anytime";

const SEAT_LINE = /no reception|reception login|collector login|collectors ·|branches \(same owner login\)|^1 doctor|^Up to \d+ doctors|run it alone/i;

/** Swap the catalog's default seat lines for the live ones, keeping every other line. */
export function withSeats(features: string[], kind: "clinic" | "lab" | null | undefined, seats: PlanSeats | undefined): string[] {
  if (!seats) return features;
  return [...seatFeatures(kind, seats), ...features.filter((line) => !SEAT_LINE.test(line))];
}

/** A clinic sees doctor plans; a lab sees lab plans. Seats, when given, come from Admin → Pricing. */
export function planCatalogFor(kind: "clinic" | "lab" | null | undefined, seats?: Record<Plan, PlanSeats>) {
  const catalog = kind === "lab" ? LAB_PLAN_CATALOG : PLAN_CATALOG;
  if (!seats) return catalog;
  return catalog.map((row) => ({ ...row, features: withSeats(row.features, kind, seats[row.plan]) }));
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
