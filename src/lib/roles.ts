export type ClinicRole = "owner" | "receptionist" | "doctor";

export type StaffRole = ClinicRole | "collector" | "superadmin";

export function isClinicRole(role: string | undefined | null): role is ClinicRole {
  return role === "owner" || role === "receptionist" || role === "doctor";
}

/**
 * Owner and reception run the desk. So does a doctor running the clinic alone (`soloDesk`: no
 * reception login and the only doctor), since patients walk in one after another and nobody else
 * takes the fee or sends the receipt.
 */
export function isDeskRole(role: string | undefined | null, soloDesk = false): boolean {
  return role === "owner" || role === "receptionist" || (role === "doctor" && soloDesk);
}

export function isOwnerRole(role: string | undefined | null): boolean {
  return role === "owner";
}

/** Canonical route access for clinic desk pages. */
export const ROUTE_ROLES = {
  dashboard: ["owner", "receptionist", "doctor"] as const,
  queue: ["owner", "receptionist", "doctor"] as const,
  walkIn: ["owner", "receptionist", "doctor"] as const,
  doctor: ["owner", "receptionist", "doctor"] as const,
  messages: ["owner", "receptionist"] as const,
  appointments: ["owner", "receptionist", "doctor"] as const,
  history: ["owner", "receptionist", "doctor"] as const,
  patients: ["owner", "receptionist", "doctor"] as const,
  doctors: ["owner"] as const,
  team: ["owner"] as const,
  settings: ["owner"] as const,
  reports: ["owner"] as const,
  lab: ["owner", "receptionist"] as const,
  support: ["owner", "receptionist"] as const,
  inbox: ["owner", "receptionist"] as const,
  feedback: ["owner", "receptionist", "doctor"] as const,
  // Prescription templates: only those who write prescriptions.
  rxLibrary: ["owner", "doctor"] as const,
} satisfies Record<string, readonly ClinicRole[]>;

export function canAccessRoles(
  role: string | undefined | null,
  allowed: readonly ClinicRole[],
  soloDesk = false,
): boolean {
  if (isClinicRole(role) && allowed.includes(role)) return true;
  // A solo doctor gets the desk's pages; the clinic inbox stays the desk's (they get their own alerts).
  return role === "doctor" && soloDesk && allowed.includes("receptionist") && allowed !== ROUTE_ROLES.inbox;
}

/** True when the owner is also the clinic's only doctor: one login runs the whole clinic. */
export function isSoloOwner(
  session: { role?: string; doctorId?: string | null } | undefined,
  doctors: Array<{ id: string; isActive: boolean }> | undefined,
): boolean {
  if (session?.role !== "owner" || !session.doctorId) return false;
  const active = (doctors ?? []).filter((doctor) => doctor.isActive);
  return active.length === 1 && active[0]?.id === session.doctorId;
}
