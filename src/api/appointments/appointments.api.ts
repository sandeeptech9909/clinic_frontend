import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const appointmentItemSchema = z.object({
  caseId: z.string().optional(),
  id: z.string(),
  tokenNo: z.number(),
  doctorId: z.string(),
  doctorName: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientFirstName: z.string().nullable().optional(),
  patientLastName: z.string().nullable().optional(),
  patientGender: z.enum(["male", "female", "other"]).nullable().optional(),
  patientAge: z.number().nullable().optional(),
  patientPhoneMasked: z.string().nullable().optional(),
  source: z.enum(["whatsapp", "walkin", "web"]),
  status: z.string(),
  visitDate: z.string(),
  estWaitMinutes: z.number().optional().default(0),
  avgConsultMinutes: z.number().optional().default(8),
  followUpDate: z.string().nullable().optional(),
  timeSlot: z.string().nullable().optional(),
  online: z.boolean().optional().catch(false),
  phoneVerified: z.boolean().nullable().optional().catch(null),
  consultationFee: z.number().nullable().optional().catch(null),
  paymentStatus: z.enum(["paid", "pending", "free"]).optional().catch("pending"),
  paymentMode: z.enum(["cash", "upi", "card", "other"]).nullable().optional().catch(null),
  advancePaidInr: z.number().nullable().optional().catch(null),
  paymentSource: z.enum(["razorpay", "desk"]).nullable().optional().catch(null),
  paidOnline: z.boolean().optional().catch(false),
});

export type AppointmentItem = z.infer<typeof appointmentItemSchema>;

export const availableDaySchema = z.object({
  date: z.string(),
  remaining: z.number(),
});

export type AvailableDay = z.infer<typeof availableDaySchema>;

export function appointmentsQuery(filter: {
  doctorId?: string;
  visitDate?: string;
  fromDate?: string;
  toDate?: string;
}) {
  return queryOptions({
    queryKey: ["appointments", filter],
    queryFn: () =>
      apiRequest(
        {
          url: "/appointments",
          params: {
            doctorId: filter.doctorId && filter.doctorId !== "all" ? filter.doctorId : undefined,
            visitDate: filter.visitDate,
            fromDate: filter.fromDate,
            toDate: filter.toDate,
          },
        },
        z.array(appointmentItemSchema),
      ),
  });
}

export function doctorAvailableDaysQuery(doctorId: string) {
  return queryOptions({
    queryKey: ["doctor-available-days", doctorId],
    queryFn: () => apiRequest({ url: `/doctors/${doctorId}/available-days` }, z.array(availableDaySchema)),
    enabled: Boolean(doctorId && doctorId !== "all"),
  });
}

export function bookAppointment(data: {
  doctorId: string;
  /** Existing patient on this phone (family / sibling). */
  patientId?: string | null;
  /** Desk chose "New person" — skip fuzzy name merge. */
  forceNewPatient?: boolean;
  visitDate: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  gender?: "male" | "female" | "other" | null;
  phone: string;
  age?: number | null;
  guardianName?: string | null;
  birthDate?: string | null;
  source?: "whatsapp" | "walkin" | "web";
  consent?: boolean;
  timeSlot?: string | null;
}) {
  return apiRequest(
    {
      method: "POST",
      url: "/appointments",
      data,
    },
    z.object({
      id: z.string(),
      tokenNo: z.number(),
      visitDate: z.string(),
      doctorName: z.string(),
      patientName: z.string(),
      estWaitMinutes: z.number(),
    }),
  );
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

export function cancelAppointment(appointmentId: string) {
  return apiRequest(
    {
      method: "POST",
      url: `/appointments/${appointmentId}/cancel`,
    },
    z.object({ ok: z.literal(true) }),
  );
}

export const visitHistoryItemSchema = z.object({
  caseId: z.string().optional(),
  id: z.string(),
  tokenNo: z.number(),
  visitDate: z.string(),
  timeSlot: z.string().nullable(),
  doctorId: z.string(),
  doctorName: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientGender: z.string().nullable(),
  patientAge: z.number().nullable(),
  patientPhoneMasked: z.string(),
  source: z.string(),
  online: z.boolean(),
  status: z.string(),
  priority: z.string(),
  consultationFee: z.number().nullable(),
  paymentStatus: z.string(),
  paymentMode: z.string().nullable(),
  createdAt: z.string(),
  arrivedAt: z.string().nullable(),
});

export type VisitHistoryItem = z.infer<typeof visitHistoryItemSchema>;

const visitHistorySchema = z.object({
  items: z.array(visitHistoryItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  byStatus: z.record(z.string(), z.number()),
  bySource: z.record(z.string(), z.number()),
});

export type VisitHistoryFilter = {
  fromDate: string;
  toDate: string;
  doctorId?: string;
  status?: string;
  source?: string;
  payment?: string;
  q?: string;
  page: number;
  pageSize: number;
};

export function fetchVisitHistory(filter: VisitHistoryFilter) {
  return apiRequest(
    {
      url: "/appointments/history",
      params: {
        ...filter,
        doctorId: filter.doctorId || undefined,
        status: filter.status || undefined,
        source: filter.source || undefined,
        payment: filter.payment || undefined,
        q: filter.q?.trim() || undefined,
      },
    },
    visitHistorySchema,
  );
}

/** Every visit in a range, newest first, one page at a time (the History table). */
export function visitHistoryQuery(filter: VisitHistoryFilter) {
  return queryOptions({
    queryKey: ["appointments", "history", filter],
    queryFn: () => fetchVisitHistory(filter),
  });
}
