import { Crown, Shield, Zap } from "lucide-react";

export type Plan = "starter" | "pro" | "enterprise";
export type Billing = 1 | 12;

/** What each plan unlocks. Kept in line with PLAN_LIMITS in clinic_backend/src/domain.ts. */
export const PLAN_CATALOG: Array<{
  plan: Plan;
  title: string;
  who: string;
  icon: typeof Shield;
  features: string[];
}> = [
  {
    plan: "starter",
    title: "Starter",
    who: "A single doctor",
    icon: Shield,
    features: ["1 doctor", "WhatsApp booking & live queue", "Essential visit messages (fixed set)", "Digital prescriptions", "Owner login only"],
  },
  {
    plan: "pro",
    title: "Pro",
    who: "Most clinics",
    icon: Zap,
    features: [
      "Up to 5 doctors",
      "Up to 2 branches (same owner login)",
      "The clinic's own WhatsApp number",
      "Reception logins & staff inbox",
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
      "Up to 50 doctors · everything in Pro",
      "Up to 5 branches (same owner login)",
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
      "Owner login only",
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
      "Reception logins & staff inbox",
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
      "Up to 25 collectors · everything in Pro",
      "Up to 5 branches (same owner login)",
      "Visit CSV export & longer report ranges",
      "Org money across branches · counter payout ledger",
      "Priority support",
    ],
  },
];

/** A clinic sees doctor plans; a lab sees lab plans. */
export function planCatalogFor(kind: "clinic" | "lab" | null | undefined) {
  return kind === "lab" ? LAB_PLAN_CATALOG : PLAN_CATALOG;
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
