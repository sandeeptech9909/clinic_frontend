import { api, apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

/**
 * Specialty care on a patient's file (a child's vaccines and growth, a pregnancy, home readings,
 * treatment plans) and the clinic's packages, medicine stock and attendance.
 */

const vaccineSchema = z.object({
  code: z.string(),
  name: z.string(),
  ageLabel: z.string(),
  dueOn: z.string(),
  status: z.enum(["given", "overdue", "due", "upcoming"]),
  givenOn: z.string().nullable(),
  note: z.string().nullable(),
});

const growthSchema = z.object({ date: z.string(), weightKg: z.number().nullable(), heightCm: z.number().nullable(), headCm: z.number().nullable() });

const scanSchema = z.object({
  code: z.string(),
  name: z.string(),
  weeks: z.string(),
  from: z.string(),
  to: z.string(),
  status: z.enum(["done", "missed", "now", "upcoming"]),
  doneOn: z.string().nullable(),
});

export const readingSchema = z.object({
  id: z.string(),
  at: z.string(),
  kind: z.enum(["bp", "sugar", "weight", "spo2", "temp"]),
  value: z.number(),
  value2: z.number().nullable(),
  label: z.string().nullable(),
  source: z.enum(["whatsapp", "desk"]),
  high: z.boolean(),
});
export type HomeReading = z.infer<typeof readingSchema>;

export const planSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  title: z.string(),
  totalSittings: z.number(),
  done: z.number(),
  fee: z.number(),
  advance: z.number(),
  paid: z.number(),
  balance: z.number(),
  nextDate: z.string().nullable(),
  status: z.enum(["active", "done", "stopped"]),
  note: z.string().nullable(),
  sittings: z.array(z.object({ id: z.string(), date: z.string(), note: z.string().nullable(), paid: z.number() })),
  createdAt: z.string(),
});
export type TreatmentPlan = z.infer<typeof planSchema>;

export const claimSchema = z.object({
  id: z.string(),
  date: z.string(),
  amount: z.number(),
  approved: z.number().nullable(),
  claimNo: z.string().nullable(),
  status: z.enum(["draft", "submitted", "query", "approved", "rejected", "paid"]),
  note: z.string().nullable(),
  updatedAt: z.string(),
});
export type Claim = z.infer<typeof claimSchema>;

export const insuranceSchema = z.object({
  insurer: z.string(),
  policyNo: z.string(),
  tpa: z.string().nullable(),
  validTill: z.string().nullable(),
  sumInsured: z.number().nullable(),
  cashless: z.boolean(),
  note: z.string().nullable(),
  expired: z.boolean(),
});
export type Insurance = z.infer<typeof insuranceSchema>;

export const careSchema = z.object({
  today: z.string(),
  remindersOn: z.boolean(),
  abha: z.object({ number: z.string().nullable(), address: z.string().nullable() }).nullable().default(null),
  insurance: insuranceSchema.nullable().default(null),
  claims: z.array(claimSchema).default([]),
  child: z.object({ dob: z.string(), vaccines: z.array(vaccineSchema), growth: z.array(growthSchema) }).nullable(),
  pregnancy: z
    .object({
      lmp: z.string(),
      note: z.string().nullable(),
      edd: z.string(),
      weeks: z.number(),
      days: z.number(),
      trimester: z.number(),
      daysToGo: z.number(),
      scans: z.array(scanSchema),
    })
    .nullable(),
  readings: z.array(readingSchema),
  plans: z.array(planSchema),
});
export type PatientCare = z.infer<typeof careSchema>;

export const careKey = (patientId: string | null | undefined) => ["patient-care", patientId ?? null] as const;

export function patientCareQuery(patientId: string | null | undefined) {
  return queryOptions({
    queryKey: careKey(patientId),
    queryFn: () => apiRequest({ url: `/patients/${patientId}/care` }, careSchema),
    enabled: Boolean(patientId),
    staleTime: 30_000,
  });
}

const put = (url: string, data: unknown) => apiRequest({ method: "PUT", url, data }, careSchema);
const post = (url: string, data: unknown) => apiRequest({ method: "POST", url, data }, careSchema);

export const careApi = {
  setAbha: (patientId: string, data: { number: string | null; address: string | null }) => put(`/patients/${patientId}/care/abha`, data),
  setInsurance: (patientId: string, data: Omit<Insurance, "expired"> | null) => put(`/patients/${patientId}/care/insurance`, data),
  addClaim: (patientId: string, data: { date: string; amount: number; claimNo?: string | null; note?: string | null }) => post(`/patients/${patientId}/care/claims`, data),
  updateClaim: (patientId: string, claimId: string, data: { status: Claim["status"]; approved?: number | null; claimNo?: string | null; note?: string | null }) =>
    apiRequest({ method: "PATCH", url: `/patients/${patientId}/care/claims/${claimId}`, data }, careSchema),
  videoLink: (appointmentId: string) =>
    apiRequest({ method: "POST", url: `/appointments/${appointmentId}/video`, data: {} }, z.object({ url: z.string(), appointmentId: z.string(), patientId: z.string() })),
  setChild: (patientId: string, dob: string | null) => put(`/patients/${patientId}/care/child`, { dob }),
  setVaccine: (patientId: string, code: string, givenOn: string | null) => put(`/patients/${patientId}/care/vaccines/${code}`, { givenOn }),
  addGrowth: (patientId: string, entry: z.infer<typeof growthSchema>) => post(`/patients/${patientId}/care/growth`, entry),
  removeGrowth: (patientId: string, date: string) => apiRequest({ method: "DELETE", url: `/patients/${patientId}/care/growth/${date}` }, careSchema),
  setPregnancy: (patientId: string, data: { lmp: string | null; note?: string | null; closed?: boolean }) => put(`/patients/${patientId}/care/pregnancy`, data),
  setScan: (patientId: string, code: string, doneOn: string | null) => put(`/patients/${patientId}/care/scans/${code}`, { doneOn }),
  setReminders: (patientId: string, on: boolean) => put(`/patients/${patientId}/care/reminders`, { on }),
  addReading: (patientId: string, data: { kind: HomeReading["kind"]; value: number; value2?: number | null; label?: string | null }) =>
    post(`/patients/${patientId}/care/readings`, data),
  removeReading: (patientId: string, readingId: string) =>
    apiRequest({ method: "DELETE", url: `/patients/${patientId}/care/readings/${readingId}` }, careSchema),
  createPlan: (patientId: string, data: { title: string; totalSittings: number; fee: number; advance?: number; nextDate?: string | null; note?: string | null }) =>
    apiRequest({ method: "POST", url: `/patients/${patientId}/treatment-plans`, data }, planSchema),
  addSitting: (planId: string, data: { date: string; paid: number; note?: string | null; nextDate?: string | null }) =>
    apiRequest({ method: "POST", url: `/treatment-plans/${planId}/sittings`, data }, planSchema),
  updatePlan: (planId: string, data: { nextDate?: string | null; status?: "active" | "done" | "stopped"; payment?: number }) =>
    apiRequest({ method: "PATCH", url: `/treatment-plans/${planId}`, data }, planSchema),
};

export const activePlansQuery = queryOptions({
  queryKey: ["treatment-plans"] as const,
  queryFn: () => apiRequest({ url: "/treatment-plans" }, z.object({ plans: z.array(planSchema), balance: z.number() })),
  staleTime: 30_000,
});

export const careAlertsQuery = queryOptions({
  queryKey: ["care-alerts"] as const,
  queryFn: () =>
    apiRequest({ url: "/care/alerts" }, z.object({ readings: z.array(readingSchema.extend({ patientId: z.string(), patientName: z.string(), text: z.string() })) })),
  staleTime: 60_000,
});

// --- Packages and memberships ---------------------------------------------------------------

export const packageSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  visits: z.number().nullable(),
  validityDays: z.number(),
  members: z.number(),
  discountPercent: z.number(),
  description: z.string().nullable(),
  active: z.boolean(),
});
export type CarePackage = z.infer<typeof packageSchema>;

export const membershipSchema = z.object({
  id: z.string(),
  packageId: z.string(),
  packageName: z.string(),
  holderPatientId: z.string(),
  holderName: z.string(),
  phoneLast4: z.string(),
  memberNames: z.array(z.string()),
  startsOn: z.string(),
  endsOn: z.string(),
  visitsTotal: z.number().nullable(),
  uses: z.array(z.object({ id: z.string(), date: z.string(), memberName: z.string(), note: z.string().nullable(), by: z.string() })),
  discountPercent: z.number(),
  price: z.number(),
  paidMode: z.string(),
  used: z.number(),
  left: z.number().nullable(),
  state: z.enum(["active", "expired", "used_up", "cancelled"]),
  createdAt: z.string(),
});
export type Membership = z.infer<typeof membershipSchema>;

export const packagesQuery = queryOptions({
  queryKey: ["packages"] as const,
  queryFn: () =>
    apiRequest(
      { url: "/packages" },
      z.object({
        packages: z.array(packageSchema),
        memberships: z.array(membershipSchema),
        summary: z.object({ active: z.number(), expiringSoon: z.number(), soldThisMonth: z.number() }),
      }),
    ),
  staleTime: 30_000,
});

export type PackageInput = Omit<CarePackage, "id">;

export const opsApi = {
  savePackage: (id: string | null, data: PackageInput) =>
    apiRequest({ method: id ? "PUT" : "POST", url: id ? `/packages/${id}` : "/packages", data }, packageSchema),
  sell: (data: { packageId: string; patientId: string; memberNames: string[]; paidMode: "cash" | "upi" | "card" | "other" }) =>
    apiRequest({ method: "POST", url: "/memberships", data }, membershipSchema),
  useVisit: (id: string, memberName: string) => apiRequest({ method: "POST", url: `/memberships/${id}/use`, data: { memberName } }, membershipSchema),
  cancel: (id: string) => apiRequest({ method: "POST", url: `/memberships/${id}/cancel`, data: {} }, membershipSchema),
  saveItem: (id: string | null, data: StockItemInput) =>
    apiRequest({ method: id ? "PUT" : "POST", url: id ? `/pharmacy/items/${id}` : "/pharmacy/items", data }, stockItemSchema),
  removeItem: (id: string) => apiRequest({ method: "DELETE", url: `/pharmacy/items/${id}` }, z.object({ ok: z.literal(true) })),
  move: (id: string, data: { qty: number; reason: "purchase" | "sale" | "adjust" | "expired"; note?: string | null; patientName?: string | null; batch?: string | null; expiry?: string | null }) =>
    apiRequest({ method: "POST", url: `/pharmacy/items/${id}/moves`, data }, stockItemSchema),
  punch: (action: "in" | "out") => apiRequest({ method: "POST", url: "/attendance/punch", data: { action } }, attendanceDaySchema),
  markDay: (data: { staffId: string; date: string; mark: "present" | "leave" | "absent" | "half"; note?: string | null }) =>
    apiRequest({ method: "PUT", url: "/attendance/mark", data }, attendanceDaySchema),
};

export function patientMembershipsQuery(patientId: string | null | undefined) {
  return queryOptions({
    queryKey: ["patient-memberships", patientId ?? null] as const,
    queryFn: () => apiRequest({ url: `/patients/${patientId}/memberships` }, z.object({ memberships: z.array(membershipSchema) })),
    enabled: Boolean(patientId),
    staleTime: 30_000,
  });
}

// --- Pharmacy -------------------------------------------------------------------------------

export const stockItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  unit: z.string(),
  stock: z.number(),
  reorderAt: z.number(),
  price: z.number(),
  batch: z.string().nullable(),
  expiry: z.string().nullable(),
  low: z.boolean(),
  expiring: z.boolean(),
  expired: z.boolean(),
});
export type StockItem = z.infer<typeof stockItemSchema>;
export type StockItemInput = { name: string; unit: string; reorderAt: number; price: number; batch?: string | null; expiry?: string | null; openingStock?: number };

export const pharmacyQuery = queryOptions({
  queryKey: ["pharmacy"] as const,
  queryFn: () =>
    apiRequest(
      { url: "/pharmacy" },
      z.object({
        items: z.array(stockItemSchema),
        moves: z.array(
          z.object({
            id: z.string(),
            itemName: z.string(),
            qty: z.number(),
            reason: z.enum(["purchase", "sale", "adjust", "expired"]),
            amount: z.number(),
            note: z.string().nullable(),
            patientName: z.string().nullable(),
            at: z.string(),
            byName: z.string(),
          }),
        ),
        summary: z.object({ items: z.number(), low: z.number(), expiring: z.number(), stockValue: z.number(), salesThisMonth: z.number(), salesRecent: z.number() }),
      }),
    ),
  staleTime: 15_000,
});

// --- Attendance -----------------------------------------------------------------------------

export const attendanceDaySchema = z.object({
  staffId: z.string(),
  staffName: z.string(),
  role: z.string(),
  date: z.string(),
  inAt: z.string().nullable(),
  outAt: z.string().nullable(),
  mark: z.enum(["present", "leave", "absent", "half"]),
  note: z.string().nullable(),
});
export type AttendanceDay = z.infer<typeof attendanceDaySchema>;

const attendanceRowSchema = z.object({
  date: z.string(),
  weekday: z.number(),
  status: z.enum(["present", "late", "half", "leave", "absent", "off", "holiday", "upcoming", "not_in", "unmarked"]),
  shift: z.object({ start: z.string(), end: z.string() }).nullable(),
  inTime: z.string().nullable(),
  outTime: z.string().nullable(),
  lateMinutes: z.number(),
  earlyMinutes: z.number(),
  workedMinutes: z.number(),
  note: z.string().nullable(),
});
export type AttendanceRow = z.infer<typeof attendanceRowSchema>;

const monthSummarySchema = z.object({
  dueDays: z.number(),
  present: z.number(),
  late: z.number(),
  lateMinutes: z.number(),
  half: z.number(),
  leave: z.number(),
  absent: z.number(),
  earlyDays: z.number(),
  workedMinutes: z.number(),
});

const paySchema = z
  .object({
    salary: z.number(),
    workingDays: z.number(),
    perDay: z.number(),
    lines: z.array(z.object({ label: z.string(), days: z.number(), amount: z.number() })),
    deductions: z.number(),
    net: z.number(),
  })
  .nullable();

const attendanceReportSchema = z.object({
  staffId: z.string(),
  name: z.string(),
  role: z.string(),
  shiftLabel: z.string(),
  summary: monthSummarySchema,
  days: z.array(attendanceRowSchema),
  today: attendanceRowSchema.nullable(),
  pay: paySchema,
});
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;

export function attendanceQuery(month: string | null) {
  return queryOptions({
    queryKey: ["attendance", month] as const,
    queryFn: () =>
      apiRequest(
        { url: "/attendance", params: month ? { month } : undefined },
        z.object({
          today: z.string(),
          month: z.string(),
          me: attendanceDaySchema.nullable(),
          /** Owner: everyone's month against their shift, with pay. */
          people: z.array(attendanceReportSchema),
          days: z.array(attendanceDaySchema),
          /** Everyone else: their own month. */
          report: attendanceReportSchema.nullable().optional(),
        }),
      ),
    staleTime: 15_000,
  });
}

/** Owner only: a staff member's salary slip for a month, opened as a PDF to print or save. */
export async function openSalarySlip(staffId: string, month: string) {
  const tab = window.open("", "_blank");
  const response = await api.get<Blob>("/attendance/salary-slip.pdf", { params: { staffId, month }, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  if (tab) tab.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Opens the visit's prescription PDF (letterhead, logo, doctor, medicines) in a new tab to print or save. */
export async function openPrescriptionPdf(appointmentId: string) {
  // The tab opens first, inside the click, so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  const response = await api.get<Blob>(`/appointments/${appointmentId}/prescription.pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  if (tab) tab.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// --- Billing report -------------------------------------------------------------------------

export type BillingFilters = { from: string; to: string; doctorId?: string; status?: "paid" | "pending" | "free"; mode?: "cash" | "upi" | "card" | "other" | "online"; source?: "whatsapp" | "walkin" | "web"; visit?: "done" | "no_show" | "cancelled" | "open" };

const billingSchema = z.object({
  from: z.string(),
  to: z.string(),
  scope: z.enum(["clinic", "doctor"]),
  doctors: z.array(z.object({ id: z.string(), name: z.string() })),
  summary: z.object({
    visits: z.number(),
    seen: z.number(),
    billed: z.number(),
    collected: z.number(),
    pending: z.number(),
    pendingVisits: z.number(),
    free: z.number(),
    refunded: z.number(),
    refundedVisits: z.number(),
    averagePerPaidVisit: z.number(),
  }),
  days: z.array(z.object({ date: z.string(), visits: z.number(), billed: z.number(), collected: z.number(), pending: z.number() })),
  byDoctor: z.array(
    z.object({
      doctorId: z.string(),
      name: z.string(),
      visits: z.number(),
      seen: z.number(),
      billed: z.number(),
      collected: z.number(),
      pending: z.number(),
      sharePercent: z.number().nullable(),
      doctorShare: z.number().nullable(),
      clinicShare: z.number().nullable(),
    }),
  ),
  byMode: z.array(z.object({ mode: z.string(), amount: z.number(), visits: z.number() })),
  bySource: z.array(z.object({ source: z.string(), visits: z.number(), collected: z.number() })),
  rows: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      token: z.number(),
      patientName: z.string(),
      phoneLast4: z.string(),
      doctorName: z.string(),
      status: z.string(),
      source: z.string(),
      fee: z.number(),
      paymentStatus: z.string(),
      mode: z.string().nullable(),
      refunded: z.boolean(),
      due: z.number(),
    }),
  ),
  truncated: z.boolean(),
});
export type BillingReport = z.infer<typeof billingSchema>;

export function billingQuery(filters: BillingFilters) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
  return queryOptions({
    queryKey: ["billing", params] as const,
    queryFn: () => apiRequest({ url: "/billing", params }, billingSchema),
    staleTime: 30_000,
  });
}
