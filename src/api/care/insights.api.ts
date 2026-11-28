import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

/** The owner's lost-money report and the doctor's 30-second patient brief. */

export const LOST_KINDS = ["followup", "noshow", "membership", "plan"] as const;
export type LostKind = (typeof LOST_KINDS)[number];
export const LOST_PERIODS = [30, 60, 90, 180] as const;

const lostItemSchema = z.object({
  kind: z.enum(LOST_KINDS),
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  phone: z.string(),
  doctorName: z.string().nullable(),
  date: z.string(),
  value: z.number(),
  detail: z.string(),
  recalledAt: z.string().nullable(),
  blocked: z.string().nullable(),
});
export type LostItem = z.infer<typeof lostItemSchema>;

const lostReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  days: z.number(),
  total: z.number(),
  patients: z.number(),
  kinds: z.record(z.enum(LOST_KINDS), z.object({ count: z.number(), value: z.number() })),
  shownKinds: z.array(z.enum(LOST_KINDS)),
  recalledThisPeriod: z.number(),
  items: z.array(lostItemSchema),
});
export type LostReport = z.infer<typeof lostReportSchema>;

export function lostRevenueQuery(days: number) {
  return queryOptions({
    queryKey: ["lost-revenue", days],
    queryFn: () => apiRequest({ method: "GET", url: "/lost-revenue", params: { days } }, lostReportSchema),
    staleTime: 60_000,
  });
}

export function recallLost(days: number, items: Array<{ kind: LostKind; id: string }>) {
  return apiRequest(
    { method: "POST", url: "/lost-revenue/recall", data: { days, items } },
    z.object({ ok: z.literal(true), sent: z.number(), skipped: z.number() }),
  );
}

const trendSchema = z.object({
  kind: z.enum(["bp", "sugar", "weight", "pulse"]),
  latest: z.string(),
  unit: z.string(),
  at: z.string(),
  source: z.enum(["visit", "home"]),
  high: z.boolean(),
  direction: z.enum(["up", "down", "steady"]).nullable(),
  points: z.array(z.object({ at: z.string(), value: z.number(), value2: z.number().nullable() })),
});
export type BriefTrend = z.infer<typeof trendSchema>;

const briefSchema = z.object({
  patient: z.object({ id: z.string(), name: z.string(), age: z.number().nullable(), gender: z.string().nullable() }),
  medical: z.object({ allergies: z.array(z.string()), conditions: z.array(z.string()), bloodGroup: z.string().nullable(), note: z.string().nullable() }),
  visitCount: z.number(),
  firstVisit: z.string().nullable(),
  lastVisit: z.string().nullable(),
  lastVisits: z.array(
    z.object({ id: z.string(), date: z.string(), doctorName: z.string().nullable(), complaints: z.string().nullable(), diagnosis: z.string().nullable(), medicines: z.array(z.string()) }),
  ),
  currentMeds: z.array(z.object({ name: z.string(), dose: z.string().nullable(), until: z.string(), since: z.string(), doctorName: z.string().nullable() })),
  trends: z.array(trendSchema),
  due: z.array(z.string()),
});
export type PatientBrief = z.infer<typeof briefSchema>;

export function patientBriefQuery(patientId: string | null | undefined, visitId?: string | null) {
  return queryOptions({
    queryKey: ["patient-brief", patientId, visitId ?? null],
    queryFn: () => apiRequest({ method: "GET", url: `/patients/${patientId}/brief`, params: visitId ? { visitId } : undefined }, briefSchema),
    enabled: Boolean(patientId),
    staleTime: 60_000,
  });
}

// --- Activity log (owner) -------------------------------------------------------------------

export const ACTIVITY_GROUPS = ["visits", "payments", "patients", "prescriptions", "staff", "attendance", "settings"] as const;
export type ActivityGroup = (typeof ACTIVITY_GROUPS)[number];

const activitySchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  people: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() })),
  items: z.array(
    z.object({
      id: z.string(),
      at: z.string(),
      action: z.string(),
      label: z.string(),
      group: z.string(),
      detail: z.string().nullable(),
      actor: z.object({ id: z.string(), name: z.string(), role: z.string().nullable() }).nullable(),
      about: z.object({ kind: z.enum(["patient", "visit", "doctor", "staff"]), patientId: z.string().nullable(), label: z.string() }).nullable(),
    }),
  ),
});
export type ActivityPage = z.infer<typeof activitySchema>;

export function activityQuery(filter: { from: string; to: string; staffId?: string; group?: ActivityGroup; patientId?: string; page: number }) {
  const params = Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== undefined && value !== ""));
  return queryOptions({
    queryKey: ["activity", params] as const,
    queryFn: () => apiRequest({ url: "/activity", params }, activitySchema),
    staleTime: 15_000,
  });
}
