import { apiRequest } from "@/api/client";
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
  medicineName: z.string(),
  dosage: z.string(),
  duration: z.string(),
  instruction: z.string(),
});

export const digitalRxSchema = z.object({
  rxId: z.string().optional(),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  createdAt: z.string().optional(),
  complaints: z.string().nullable().optional(),
  diagnosis: z.string().nullable().optional(),
  advice: z.string().nullable().optional(),
  followUpDays: z.number().nullable().optional(),
  medicines: z.array(prescriptionItemSchema).default([]),
  instructions: z.string().nullable().optional(),
});

export const cardSchema = z.object({
  id: z.string(),
  tokenNo: z.number(),
  patientName: z.string(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  age: z.number().nullable().optional(),
  source: z.enum(["whatsapp", "walkin", "web"]),
  status: z.string(),
  phoneMasked: z.string().nullable().optional(),
  patientId: z.string(),
  position: z.number(),
  waitLabel: z.string().nullable().optional(),
  followUpDate: z.string().nullable().optional(),
  followUpNotes: z.string().nullable().optional(),
  followUpStatus: z.string().nullable().optional(),
  timeSlot: z.string().nullable().optional(),
  priority: z.enum(["normal", "high", "emergency"]).default("normal"),
  isHold: z.boolean().default(false),
  holdReason: z.string().nullable().optional(),
  consultationFee: z.number().nullable().optional(),
  paymentStatus: z.enum(["paid", "pending", "free"]).default("pending"),
  paymentMode: z.enum(["cash", "upi", "card", "zelle", "insurance", "other"]).nullable().optional(),
  vitals: vitalsSchema.nullable().optional(),
  digitalRx: digitalRxSchema.nullable().optional(),
});

const queueSchema = z.object({
  doctor: z.object({ id: z.string(), name: z.string() }),
  delayMinutes: z.number(),
  nowServing: cardSchema.nullable(),
  waiting: z.array(cardSchema),
  done: z.array(cardSchema),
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
export type PaymentMode = "cash" | "upi" | "card" | "zelle" | "insurance" | "other";

export function applyVisit(queue: Queue, cardId: string, status: VisitStatus): Queue {
  const source = [queue.nowServing, ...queue.waiting, ...queue.done].find((card) => card?.id === cardId);
  if (!source) return queue;
  const next = { ...source, status };
  const waiting = queue.waiting.filter((card) => card.id !== cardId);
  const done = queue.done.filter((card) => card.id !== cardId);
  const nowServing = queue.nowServing?.id === cardId ? null : queue.nowServing;
  if (status === "arrived") {
    return {
      ...queue,
      waiting: queue.waiting.map((card) => (card.id === cardId ? next : card)),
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
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    enabled: Boolean(doctorId && date),
    queryFn: () => apiRequest({ url: "/queue", params: { doctorId, date } }, queueSchema),
  });
}

export function updateAppointmentStatus(appointmentId: string, status: VisitStatus) {
  return apiRequest({ method: "PATCH", url: `/appointments/${appointmentId}/status`, data: { status } }, okSchema);
}

export function rescheduleAppointment(appointmentId: string, visitDate: string) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/reschedule`, data: { visitDate } },
    z.object({ id: z.string() }),
  );
}

export function addWalkIn(body: {
  doctorId: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  gender?: "male" | "female" | "other" | null;
  phone: string;
  age: number | null;
  guardianName?: string | null;
  consent: boolean;
  priority?: ApptPriority;
  consultationFee?: number | null;
  paymentStatus?: PaymentStatus;
  paymentMode?: PaymentMode | null;
  vitals?: PatientVitals | null;
}) {
  const data = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== null && value !== undefined));
  return apiRequest({ method: "POST", url: "/walk-ins", data }, z.object({ id: z.string(), tokenNo: z.number() }));
}

export function finishAppointmentWithFollowUp(
  appointmentId: string,
  body: { followUpDays?: number; followUpDate?: string; notes?: string },
) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/finish`, data: body },
    z.object({ ok: z.literal(true), appointmentId: z.string(), followUpDate: z.string().nullable() }),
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

export function saveAppointmentPrescription(
  appointmentId: string,
  rx: { diagnosis?: string; advice?: string; followUpDays?: number; medicines: PrescriptionItem[] },
) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/prescription`, data: rx },
    z.object({ ok: z.literal(true), appointmentId: z.string(), rx: z.any() }),
  );
}
