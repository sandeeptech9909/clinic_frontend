import { api, apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const vitalsSchema = z.object({
  bpSystolic: z.number().nullable().optional(),
  bpDiastolic: z.number().nullable().optional(),
  pulse: z.number().nullable().optional(),
  weightKg: z.number().nullable().optional(),
  temperatureF: z.number().nullable().optional(),
  spo2: z.number().nullable().optional(),
});

export const prescriptionItemSchema = z.object({
  medicineName: z.string().catch(""),
  dosage: z.string().catch(""),
  duration: z.string().catch(""),
  instruction: z.string().catch(""),
  pattern: z.string().nullable().optional().catch(null),
  timing: z.enum(["after_food", "before_food", "empty_stomach", "bedtime", "with_food"]).nullable().optional().catch(null),
  days: z.number().nullable().optional().catch(null),
});

export const digitalRxSchema = z.object({
  accentColor: z.string().optional(),
  rxId: z.string().optional(),
  doseReminders: z.boolean().optional(),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  createdAt: z.string().optional(),
  complaints: z.string().nullable().optional(),
  diagnosis: z.string().nullable().optional(),
  advice: z.string().nullable().optional(),
  followUpDays: z.number().nullable().optional().catch(null),
  medicines: z.array(prescriptionItemSchema).catch([]).default([]),
  instructions: z.string().nullable().optional(),
  language: z.enum(["en", "hi", "gu"]).optional().catch(undefined),
});

export const cardSchema = z.object({
  caseId: z.string().optional(),
  patientAddress: z.string().nullable().optional(),
  patientBirthDate: z.string().nullable().optional(),
  patientGuardian: z.string().nullable().optional(),
  id: z.string(),
  tokenNo: z.number(),
  patientName: z.string(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional().catch(null),
  age: z.number().nullable().optional().catch(null),
  source: z.enum(["whatsapp", "walkin", "web"]).catch("walkin"),
  status: z.string(),
  /** Present when the card is built locally (e.g. walk-in receipt) or returned by some queue payloads. */
  doctorId: z.string().optional(),
  visitDate: z.string().optional(),
  phoneMasked: z.string().nullable().optional(),
  patientId: z.string(),
  position: z.number().catch(0),
  waitLabel: z.string().nullable().optional().catch(null),
  arrivedAt: z.string().nullable().optional().catch(null),
  startedAt: z.string().nullable().optional().catch(null),
  followUpDate: z.string().nullable().optional(),
  followUpNotes: z.string().nullable().optional(),
  followUpStatus: z.string().nullable().optional(),
  timeSlot: z.string().nullable().optional(),
  slotState: z.enum(["none", "early", "due", "late"]).optional().catch("none"),
  priority: z.enum(["normal", "high", "emergency"]).catch("normal").default("normal"),
  isHold: z.boolean().catch(false).default(false),
  holdReason: z.string().nullable().optional(),
  patientReply: z.enum(["coming", "on_way", "late"]).nullable().optional().catch(null),
  patientReplyAt: z.string().nullable().optional(),
  online: z.boolean().optional().catch(false),
  phoneVerified: z.boolean().nullable().optional().catch(null),
  /** Waiting list: can they get WhatsApp, and when they were alerted / asked to come in. */
  hasWhatsApp: z.boolean().optional().catch(true),
  alertedAt: z.string().nullable().optional().catch(null),
  remindedAt: z.string().nullable().optional().catch(null),
  consultationFee: z.number().nullable().optional().catch(null),
  paymentStatus: z.enum(["paid", "pending", "free"]).catch("pending").default("pending"),
  paymentMode: z
    .enum(["cash", "upi", "card", "other"])
    .nullable()
    .optional()
    .catch(null),
  advancePaidInr: z.number().nullable().optional().catch(null),
  paymentSource: z.enum(["razorpay", "desk"]).nullable().optional().catch(null),
  paidOnline: z.boolean().optional().catch(false),
  billingLines: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(["consultation", "procedure", "addon", "other"]),
        description: z.string(),
        amountInr: z.number(),
      }),
    )
    .nullable()
    .optional()
    .catch(null),
  refundOutsideAt: z.string().nullable().optional().catch(null),
  refundOutsideNote: z.string().nullable().optional().catch(null),
  creditNoteDocumentId: z.string().nullable().optional().catch(null),
  referredBy: z
    .object({ name: z.string(), phone: z.string().nullable() })
    .nullable()
    .optional()
    .catch(null),
  vitals: vitalsSchema.nullable().optional().catch(null),
  digitalRx: digitalRxSchema.nullable().optional().catch(null),
});

/** Keep the desk usable even if one bad historical card would otherwise fail the whole queue. */
export function cardsFromUnknown(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = cardSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

const queueSchema = z.object({
  doctor: z.object({ id: z.string(), name: z.string() }),
  delayMinutes: z.number().catch(0),
  /** The doctor paused calling patients (rounds, a break) until they resume. */
  paused: z.object({ since: z.string(), note: z.string().nullable() }).nullable().catch(null),
  nowServing: cardSchema.nullable().catch(null),
  waiting: z.unknown().transform(cardsFromUnknown),
  done: z.unknown().transform(cardsFromUnknown),
});

const okSchema = z.object({ ok: z.literal(true) });
export const visitStatusSchema = z.enum(["arrived", "in_consultation", "done", "no_show", "cancelled"]);

export type QueueCard = z.infer<typeof cardSchema>;
export type Queue = z.infer<typeof queueSchema>;
export type VisitStatus = z.infer<typeof visitStatusSchema>;
export type PatientVitals = z.infer<typeof vitalsSchema>;
export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;
export type DigitalRx = z.infer<typeof digitalRxSchema>;
export type ApptPriority = "normal" | "high" | "emergency";
export type PaymentStatus = "paid" | "pending" | "free";
export type PaymentMode = "cash" | "upi" | "card" | "other";

export function applyVisit(queue: Queue, cardId: string, status: VisitStatus): Queue {
  const source = [queue.nowServing, ...queue.waiting, ...queue.done].find((card) => card?.id === cardId);
  if (!source) return queue;
  const next = { ...source, status };
  const waiting = queue.waiting.filter((card) => card.id !== cardId);
  const done = queue.done.filter((card) => card.id !== cardId);
  const nowServing = queue.nowServing?.id === cardId ? null : queue.nowServing;
  if (status === "arrived") {
    // Serving → waiting must re-insert the card; map alone drops it if it was only in nowServing.
    const alreadyWaiting = waiting.some((card) => card.id === cardId);
    return {
      ...queue,
      waiting: alreadyWaiting
        ? waiting.map((card) => (card.id === cardId ? next : card))
        : [...waiting, next],
      nowServing,
      done,
    };
  }
  if (status === "in_consultation") return { ...queue, waiting, nowServing: next, done };
  return { ...queue, waiting, nowServing, done: [next, ...done] };
}

export function queueQuery(doctorId: string, date: string) {
  return queryOptions({
    queryKey: ["queue", doctorId, date],
    // Tokens issued on appointments / walk-in must show up as soon as the desk opens.
    // Fresh until the clinic's data changes: the sync check refetches it then (see useClinicSync).
    staleTime: 5 * 60_000,
    // A slow safety net in case a change was missed while offline.
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: false,
    enabled: Boolean(doctorId && date),
    queryFn: () => apiRequest({ url: "/queue", params: { doctorId, date } }, queueSchema),
  });
}

/** "You are next": asks a waiting patient on WhatsApp to come in now (once per visit). */
export function remindPatient(appointmentId: string) {
  return apiRequest({ method: "POST", url: `/appointments/${appointmentId}/remind` }, z.object({ ok: z.literal(true), alreadySent: z.boolean() }));
}

/** Due fee: WhatsApp pay reminder (once per visit). */
/** Opens the tax invoice / receipt PDF for a paid visit. */
export async function downloadInvoicePdf(appointmentId: string) {
  const response = await api.get(`/appointments/${appointmentId}/invoice.pdf`, { responseType: "blob" });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${appointmentId}.pdf`;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function remindPayment(appointmentId: string) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/remind-payment` },
    z.object({
      ok: z.literal(true),
      alreadySent: z.boolean(),
      delivery: z.enum(["sent", "queued", "failed"]).optional().catch(undefined),
      failReason: z.string().nullable().optional().catch(null),
    }),
  );
}

/** Paid visit: WhatsApp receipt PDF link (once per visit unless Meta failed). */
export function sendReceipt(appointmentId: string) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/send-receipt` },
    z.object({
      ok: z.literal(true),
      alreadySent: z.boolean(),
      delivery: z.enum(["sent", "queued", "failed"]),
      failReason: z.string().nullable(),
    }),
  );
}

const dayCloseSchema = z.object({
  date: z.string(),
  collected: z.number(),
  modes: z.object({
    cash: z.number(),
    upi: z.number(),
    card: z.number(),
    online: z.number(),
    other: z.number(),
  }),
  pending: z.object({ count: z.number(), amount: z.number() }),
  advance: z.number(),
  refundOnline: z.number(),
  refundDesk: z.number(),
  refundOnlineOpen: z.number().catch(0),
  refundDeskOpen: z.number().catch(0),
  visits: z.number(),
  deskTotal: z.number(),
  onlineTotal: z.number(),
  expectedCash: z.number(),
  expenses: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        amountInr: z.number(),
        mode: z.enum(["cash", "upi", "other"]),
        note: z.string().nullable(),
        createdAt: z.string(),
        createdBy: z.string(),
      }),
    )
    .catch([]),
  expensesTotalInr: z.number().catch(0),
  netExpectedCash: z.number().catch(0),
  overpayOpen: z.number().catch(0),
  closed: z
    .object({
      id: z.string(),
      note: z.string().nullable(),
      cashCountedInr: z.number().nullable(),
      expectedCash: z.number(),
      deskTotal: z.number(),
      onlineTotal: z.number(),
      pendingAmount: z.number(),
      closedAt: z.string(),
    })
    .nullable(),
});

export type DayCloseSummary = z.infer<typeof dayCloseSchema>;

export function dayCloseQuery(date: string) {
  return queryOptions({
    queryKey: ["day-close", date],
    queryFn: () => apiRequest({ url: "/dashboard/day-close", params: { date } }, dayCloseSchema),
    staleTime: 30_000,
  });
}

export function closeDay(body: { date?: string; note?: string | null; cashCountedInr?: number | null }) {
  return apiRequest({ method: "POST", url: "/dashboard/day-close", data: body }, dayCloseSchema);
}

export function addDayExpense(body: {
  date?: string;
  label: string;
  amountInr: number;
  mode?: "cash" | "upi" | "other";
  note?: string | null;
}) {
  return apiRequest({ method: "POST", url: "/dashboard/day-expense", data: body }, dayCloseSchema);
}

export function removeDayExpense(body: { date?: string; expenseId: string }) {
  return apiRequest({ method: "POST", url: "/dashboard/day-expense/remove", data: body }, dayCloseSchema);
}

const refundItemSchema = z.object({
  id: z.string(),
  tokenNo: z.number(),
  patientName: z.string(),
  doctorName: z.string(),
  status: z.enum(["cancelled", "no_show"]),
  onlineInr: z.number(),
  deskInr: z.number(),
  amountInr: z.number(),
  refundOutsideAt: z.string().nullable(),
  refundOutsideNote: z.string().nullable(),
  creditNoteDocumentId: z.string().nullable().catch(null),
});

const refundsSchema = z.object({
  date: z.string(),
  openOnline: z.number(),
  openDesk: z.number(),
  items: z.array(refundItemSchema),
});

export type RefundRiskItem = z.infer<typeof refundItemSchema>;

export function refundsQuery(date: string) {
  return queryOptions({
    queryKey: ["refunds", date],
    queryFn: () => apiRequest({ url: "/dashboard/refunds", params: { date } }, refundsSchema),
    staleTime: 20_000,
  });
}

export function markRefundOutside(appointmentId: string, body: { done: boolean; note?: string | null }) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/refund-outside`, data: body },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string(),
      refundOutsideAt: z.string().nullable(),
      refundOutsideNote: z.string().nullable(),
      creditNoteDocumentId: z.string().nullable().catch(null),
      creditNoteNo: z.string().nullable().catch(null),
    }),
  );
}

export function setBillingLines(
  appointmentId: string,
  lines: Array<{ kind?: "consultation" | "procedure" | "addon" | "other"; description: string; amountInr: number }>,
) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/billing-lines`, data: { lines } },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string(),
      billingLines: z.array(
        z.object({
          id: z.string(),
          kind: z.enum(["consultation", "procedure", "addon", "other"]),
          description: z.string(),
          amountInr: z.number(),
        }),
      ),
      consultationFee: z.number(),
    }),
  );
}

export async function downloadCreditNotePdf(appointmentId: string) {
  const response = await api.get(`/appointments/${appointmentId}/credit-note.pdf`, { responseType: "blob" });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = `credit-note-${appointmentId}.pdf`;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const overpaysSchema = z.object({
  date: z.string(),
  openTotal: z.number(),
  items: z.array(
    z.object({
      id: z.string(),
      tokenNo: z.number(),
      patientName: z.string(),
      doctorName: z.string(),
      amountInr: z.number(),
      overpayOpenAt: z.string().nullable(),
      overpayClearedAt: z.string().nullable(),
      overpayClearedNote: z.string().nullable(),
    }),
  ),
});

export function overpaysQuery(date: string) {
  return queryOptions({
    queryKey: ["overpays", date],
    queryFn: () => apiRequest({ url: "/dashboard/overpays", params: { date } }, overpaysSchema),
    staleTime: 20_000,
  });
}

export function markOverpayCleared(appointmentId: string, body: { done: boolean; note?: string | null }) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/overpay-cleared`, data: body },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string(),
      overpayClearedAt: z.string().nullable(),
      overpayClearedNote: z.string().nullable(),
    }),
  );
}

const dueAgingSchema = z.object({
  asOf: z.string(),
  count: z.number(),
  amountInr: z.number(),
  buckets: z.object({
    d0: z.number(),
    d1to7: z.number(),
    d8to30: z.number(),
    d31plus: z.number(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      visitDate: z.string(),
      daysPastDue: z.number(),
      tokenNo: z.number(),
      patientName: z.string(),
      doctorName: z.string(),
      status: z.string(),
      dueInr: z.number(),
      reminderSent: z.boolean(),
      canRemind: z.boolean().catch(true),
    }),
  ),
});

export function dueAgingQuery(enabled = true) {
  return queryOptions({
    queryKey: ["due-aging"],
    queryFn: () => apiRequest({ url: "/dashboard/due-aging" }, dueAgingSchema),
    enabled,
    staleTime: 30_000,
  });
}

const patientDuesSchema = z.object({
  asOf: z.string(),
  count: z.number(),
  amountInr: z.number(),
  patients: z.array(
    z.object({
      patientId: z.string(),
      patientName: z.string(),
      dueInr: z.number(),
      openVisits: z.number(),
      oldestVisitDate: z.string(),
      newestVisitDate: z.string(),
      items: z.array(
        z.object({
          id: z.string(),
          visitDate: z.string(),
          tokenNo: z.number(),
          doctorName: z.string(),
          dueInr: z.number(),
          status: z.string(),
          reminderSent: z.boolean().catch(false),
          canRemind: z.boolean().catch(true),
        }),
      ),
    }),
  ),
});

export function patientDuesQuery(enabled = true) {
  return queryOptions({
    queryKey: ["patient-dues"],
    queryFn: () => apiRequest({ url: "/dashboard/patient-dues" }, patientDuesSchema),
    enabled,
    staleTime: 30_000,
  });
}

export async function downloadSettlementPdf(date: string) {
  const response = await api.get("/dashboard/settlement.pdf", { params: { date }, responseType: "blob" });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = `settlement-${date}.pdf`;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function updateAppointmentStatus(appointmentId: string, status: VisitStatus, expectedStatus?: "booked") {
  return apiRequest({ method: "PATCH", url: `/appointments/${appointmentId}/status`, data: { status, expectedStatus } }, okSchema);
}

export function rescheduleAppointment(
  appointmentId: string,
  visitDate: string,
  timeSlot?: string | null,
) {
  return apiRequest(
    {
      method: "POST",
      url: `/appointments/${appointmentId}/reschedule`,
      data: { visitDate, timeSlot: timeSlot ?? null },
    },
    z.object({ id: z.string() }),
  );
}

export function addWalkIn(body: {
  doctorId: string;
  /** Existing patient on this phone (family / sibling). Omit to match or create by phone + name. */
  patientId?: string | null;
  /** Desk chose "New person" — skip fuzzy name merge. */
  forceNewPatient?: boolean;
  name?: string;
  firstName?: string;
  lastName?: string;
  gender?: "male" | "female" | "other" | null;
  phone: string;
  age: number | null;
  address?: string | null;
  guardianName?: string | null;
  birthDate?: string | null;
  consent: boolean;
  priority?: ApptPriority;
  consultationFee?: number | null;
  paymentStatus?: PaymentStatus;
  paymentMode?: PaymentMode | null;
  vitals?: PatientVitals | null;
  /** Solo doctor: the patient goes straight into the empty room (no queue first). */
  seeNow?: boolean;
}) {
  const data = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== null && value !== undefined));
  return apiRequest(
    { method: "POST", url: "/walk-ins", data },
    z.object({ id: z.string(), caseId: z.string().optional(), tokenNo: z.number(), patientId: z.string(), status: z.string() }),
  );
}

export function finishAppointmentWithFollowUp(
  appointmentId: string,
  body: { followUpDays?: number; followUpDate?: string; notes?: string },
) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/finish`, data: body },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string(),
      followUpDate: z.string().nullable(),
      nextAppointmentId: z.string().nullable().optional().catch(null),
      nextTokenNo: z.number().nullable().optional().catch(null),
      nextBooked: z.boolean().optional().catch(false),
    }),
  );
}

export function handoffAppointment(
  appointmentId: string,
  body: { targetDoctorId: string; notes?: string },
) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/handoff`, data: body },
    z.object({
      ok: z.literal(true),
      targetDoctorName: z.string(),
      tokenNo: z.number(),
      appointmentId: z.string(),
    }),
  );
}

export function updateAppointmentPriority(appointmentId: string, priority: ApptPriority) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/priority`, data: { priority } },
    z.object({ ok: z.literal(true), appointmentId: z.string(), priority: z.string() }),
  );
}

export function updateAppointmentHold(appointmentId: string, isHold: boolean, holdReason?: string | null) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/hold`, data: { isHold, holdReason } },
    z.object({ ok: z.literal(true), appointmentId: z.string(), isHold: z.boolean(), holdReason: z.string().nullable() }),
  );
}

export function updateAppointmentVitals(appointmentId: string, vitals: PatientVitals) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/vitals`, data: vitals },
    z.object({ ok: z.literal(true), appointmentId: z.string(), vitals: vitalsSchema }),
  );
}

export function updateAppointmentPayment(
  appointmentId: string,
  payment: { consultationFee?: number | null; paymentStatus: PaymentStatus; paymentMode?: PaymentMode | null },
) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/payment`, data: payment },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string(),
      payment: z.object({
        consultationFee: z.number().nullable().optional(),
        paymentStatus: z.string(),
        paymentMode: z.string().nullable().optional(),
      }),
    }),
  );
}

const referralSchema = z.object({ name: z.string(), phone: z.string().nullable() }).nullable();

export function updateAppointmentReferral(appointmentId: string, name: string, phone?: string | null) {
  return apiRequest(
    { method: "PATCH", url: `/appointments/${appointmentId}/referral`, data: { name, phone: phone ?? null } },
    z.object({ ok: z.literal(true), referredBy: referralSchema }),
  );
}

const referralsLedgerSchema = z.object({
  month: z.string(),
  patients: z.number(),
  business: z.number(),
  doctors: z.array(
    z.object({
      name: z.string(),
      phone: z.string().nullable(),
      patients: z.number(),
      business: z.number(),
      paid: z.number(),
      lastVisit: z.string(),
    }),
  ),
});

export function clinicReferralsQuery(month: string) {
  return queryOptions({
    queryKey: ["clinic-referrals", month],
    queryFn: () => apiRequest({ url: "/referrals", params: { month } }, referralsLedgerSchema),
  });
}

export function saveAppointmentPrescription(
  appointmentId: string,
  rx: { accentColor?: string; complaints?: string; diagnosis?: string; advice?: string; followUpDays?: number; medicines: PrescriptionItem[]; language?: "en" | "hi" | "gu"; doseReminders?: boolean; registrationNumber?: string },
) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/prescription`, data: rx },
    z.object({ ok: z.literal(true), appointmentId: z.string(), rx: z.any() }),
  );
}
