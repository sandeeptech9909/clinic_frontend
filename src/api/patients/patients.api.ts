import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const patientSchema = z.object({
  id: z.string(),
  name: z.string(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  age: z.number().nullable(),
  phoneMasked: z.string(),
});

export const patientVisitSchema = z.object({
  visitDate: z.string(),
  tokenNo: z.number(),
  status: z.string(),
  doctorName: z.string(),
  source: z.string().optional(),
  timeSlot: z.string().nullable().optional(),
  consultationFee: z.number().nullable().optional(),
  paymentStatus: z.string().nullable().optional(),
  rescheduledFromDate: z.string().nullable().optional(),
  rescheduledFromToken: z.number().nullable().optional(),
  rescheduledToDate: z.string().nullable().optional(),
  rescheduledToToken: z.number().nullable().optional(),
});

export const patientDetailSchema = patientSchema.extend({
  recallEveryMonths: z.number().nullable().optional(),
  nextRecallDate: z.string().nullable().optional(),
  visits: z.array(patientVisitSchema),
});

const phoneSchema = z.object({ phone: z.string() });
const okSchema = z.object({ ok: z.literal(true) });

export type Patient = z.infer<typeof patientSchema>;
export type PatientDetail = z.infer<typeof patientDetailSchema>;
export type PatientVisit = z.infer<typeof patientVisitSchema>;

export function patientsQuery(query: string) {
  return queryOptions({
    queryKey: ["patients", query],
    queryFn: () => apiRequest({ url: "/patients", params: { q: query } }, z.array(patientSchema)),
  });
}

export function patientDetailQuery(patientId: string | null) {
  return queryOptions({
    queryKey: ["patient-detail", patientId],
    queryFn: () => (patientId ? apiRequest({ url: `/patients/${patientId}` }, patientDetailSchema) : null),
    enabled: Boolean(patientId),
  });
}

export function createPatient(data: {
  firstName?: string;
  lastName?: string;
  name?: string;
  gender?: "male" | "female" | "other" | null;
  phone: string;
  age?: number | null;
  guardianName?: string | null;
}) {
  return apiRequest(
    { method: "POST", url: "/patients", data },
    z.object({ id: z.string(), name: z.string(), ok: z.literal(true) }),
  );
}

export function setPatientRecall(patientId: string, everyMonths: 1 | 3 | 6 | 12 | null) {
  return apiRequest(
    { method: "PATCH", url: `/patients/${patientId}/recall`, data: { everyMonths } },
    z.object({ ok: z.literal(true) }),
  );
}

export function revealPatient(patientId: string) {
  return apiRequest({ method: "POST", url: `/patients/${patientId}/reveal` }, phoneSchema);
}

export function deletePatient(patientId: string) {
  return apiRequest({ method: "DELETE", url: `/patients/${patientId}` }, okSchema);
}

