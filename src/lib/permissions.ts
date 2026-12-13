"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";

/**
 * Pages a reception or doctor login may open. Same keys and defaults as the API's
 * lib/permissions.ts, which also closes the routes behind them. The owner always has everything.
 */
export const PERMISSIONS = [
  "queue",
  "patients",
  "doctorDesk",
  "messages",
  "collections",
  "billing",
  "reports",
  "pharmacy",
  "packages",
  "plans",
  "feedback",
  "referrals",
  "attendance",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_DEFAULTS: Record<"receptionist" | "doctor", Permission[]> = {
  receptionist: ["queue", "patients", "doctorDesk", "messages", "collections", "pharmacy", "packages", "plans", "feedback", "referrals", "attendance"],
  doctor: ["queue", "patients", "doctorDesk", "billing", "pharmacy", "plans", "feedback", "attendance"],
};

export const PERMISSION_INFO: Record<Permission, { label: string; detail: string }> = {
  queue: { label: "Queue, walk-ins and bookings", detail: "Add walk-ins, book visits, move the queue, take fees at the desk." },
  doctorDesk: { label: "Doctor desk", detail: "Call next, vitals, prescriptions and notes — the doctor's day board (same patients as the queue)." },
  patients: { label: "Patients", detail: "Patient list, records, history and specialty care." },
  messages: { label: "Messages and inbox", detail: "WhatsApp chats with patients and the clinic inbox." },
  plans: { label: "Treatment plans", detail: "Sittings and payments for dental and physio plans." },
  feedback: { label: "Feedback", detail: "Ratings patients gave after their visit." },
  referrals: { label: "Referrals", detail: "Doctors who send patients, and their counts." },
  collections: { label: "Fees and day close", detail: "Dues, refunds, day close and the settlement sheet." },
  billing: { label: "Billing", detail: "Billed, collected and pending money. A doctor sees only their own." },
  reports: { label: "Reports and lost revenue", detail: "Clinic reports, and asking lost patients back on WhatsApp." },
  pharmacy: { label: "Pharmacy", detail: "Medicine stock, adding and removing it." },
  packages: { label: "Packages", detail: "Selling memberships and using their visits." },
  attendance: { label: "Attendance", detail: "Punching in and out." },
};

export const PERMISSION_GROUPS: Array<{ title: string; keys: Permission[] }> = [
  { title: "Front desk", keys: ["queue", "doctorDesk", "messages"] },
  { title: "Patients", keys: ["patients", "plans", "feedback", "referrals"] },
  { title: "Money", keys: ["collections", "billing", "reports"] },
  { title: "Clinic tools", keys: ["pharmacy", "packages", "attendance"] },
];

type SessionLike = { role?: string; soloDesk?: boolean; permissions?: string[] | null } | undefined;

/** True when this login may open the page. The owner (and anything outside the desk) has no limit. */
export function canUse(session: SessionLike, permission: Permission): boolean {
  if (!session) return false;
  if (session.role !== "receptionist" && session.role !== "doctor") return true;
  if (Array.isArray(session.permissions)) return session.permissions.includes(permission);
  const defaults = session.role === "doctor" && session.soloDesk ? [...ROLE_DEFAULTS.doctor, ...ROLE_DEFAULTS.receptionist] : ROLE_DEFAULTS[session.role];
  return defaults.includes(permission);
}

export function usePermission(permission: Permission) {
  const session = useQuery(sessionQuery);
  return canUse(session.data, permission);
}
