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
      "The clinic's own WhatsApp number",
      "Reception logins & staff inbox",
      "Waiting-room TV display",
      "Desk UPI & card payments",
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
      "Visit reports & CSV export",
      "Priority support",
    ],
  },
];

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
