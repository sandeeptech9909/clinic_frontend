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
  id: z.string().optional(),
  visitDate: z.string(),
  tokenNo: z.number(),
  status: z.string(),
  doctorName: z.string(),
  source: z.string().optional(),
  patientId: z.string().optional(),
  patientName: z.string().optional(),
  timeSlot: z.string().nullable().optional(),
  consultationFee: z.number().nullable().optional(),
  paymentStatus: z.string().nullable().optional(),
  paymentMode: z.string().nullable().optional(),
  advancePaidInr: z.number().nullable().optional(),
  rescheduledFromDate: z.string().nullable().optional(),
  rescheduledFromToken: z.number().nullable().optional(),
  rescheduledToDate: z.string().nullable().optional(),
  rescheduledToToken: z.number().nullable().optional(),
});

export const patientDetailSchema = patientSchema.extend({
  address: z.string().nullable().optional(),
  guardianName: z.string().nullable().optional(),
  birthDate: z.string().nullable().optional().catch(null),
  recallEveryMonths: z.number().nullable().optional(),
  nextRecallDate: z.string().nullable().optional(),
  visits: z.array(patientVisitSchema),
  dues: z
    .object({
      totalDueInr: z.number(),
      openVisits: z.number(),
      items: z.array(
        z.object({
          id: z.string(),
          visitDate: z.string(),
          tokenNo: z.number(),
          doctorName: z.string(),
          dueInr: z.number(),
          status: z.string(),
        }),
      ),
    })
    .optional()
    .catch(undefined),
});

export const patientByPhoneSchema = patientSchema.extend({
  address: z.string().nullable().optional(),
  guardianName: z.string().nullable().optional(),
  birthDate: z.string().nullable().optional().catch(null),
  visitCount: z.number().catch(0),
  lastVisit: patientVisitSchema.nullable().optional().catch(null),
});

export const patientsByPhoneSchema = z.object({
  matched: z.boolean(),
  count: z.number(),
  patients: z.array(patientByPhoneSchema),
});

const phoneSchema = z.object({ phone: z.string() });
const okSchema = z.object({ ok: z.literal(true) });

export type Patient = z.infer<typeof patientSchema>;
export type PatientDetail = z.infer<typeof patientDetailSchema>;
export type PatientVisit = z.infer<typeof patientVisitSchema>;
export type PatientByPhone = z.infer<typeof patientByPhoneSchema>;
export type PatientsByPhone = z.infer<typeof patientsByPhoneSchema>;

export function patientsQuery(query: string) {
  return queryOptions({
    queryKey: ["patients", query],
    queryFn: () => apiRequest({ url: "/patients", params: { q: query } }, z.array(patientSchema)),
  });
}

export type PatientsPageInput = {
  q: string;
  gender: "all" | "male" | "female" | "other";
  sort: "name-asc" | "name-desc" | "age-asc" | "age-desc" | "recent";
  page: number;
  pageSize: number;
};

const patientsPageSchema = z.object({
  items: z.array(
    patientSchema.extend({
      visits: z.number().catch(0).default(0),
      lastVisit: z.string().nullable().catch(null).default(null),
      nextVisit: z.string().nullable().catch(null).default(null),
    }),
  ),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  counts: z.object({ total: z.number(), male: z.number(), female: z.number(), other: z.number() }),
});
export type PatientsPage = z.infer<typeof patientsPageSchema>;

export function fetchPatientsPage(input: PatientsPageInput) {
  return apiRequest({ url: "/patients/page", params: input }, patientsPageSchema);
}

/** One page of the clinic's patients: searched, filtered, sorted, and counted on the server. */
export function patientsPageQuery(input: PatientsPageInput) {
  return queryOptions({
    queryKey: ["patients", "page", input],
    queryFn: () => fetchPatientsPage(input),
    staleTime: 5 * 60_000,
  });
}

/** What the Patients page opens with, so its link can ask for it early. */
export const PATIENTS_PAGE_SIZE = 10;
export const patientsFirstPageQuery = patientsPageQuery({ q: "", gender: "all", sort: "name-asc", page: 1, pageSize: PATIENTS_PAGE_SIZE });

/** Desk lookup: who is already registered on this mobile (siblings / family). */
export function patientsByPhoneQuery(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return queryOptions({
    queryKey: ["patients", "by-phone", digits],
    enabled: digits.length >= 10,
    staleTime: 15_000,
    queryFn: () => apiRequest({ url: "/patients/by-phone", params: { phone: digits } }, patientsByPhoneSchema),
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
  patientId?: string | null;
  forceNewPatient?: boolean;
  age?: number | null;
  address?: string | null;
  guardianName?: string | null;
  birthDate?: string | null;
}) {
  return apiRequest(
    { method: "POST", url: "/patients", data },
    z.object({ id: z.string(), name: z.string(), ok: z.literal(true), existing: z.boolean().optional() }),
  );
}

export function savePatientAddress(patientId: string, address: string | null) {
  return apiRequest(
    { method: "PATCH", url: `/patients/${patientId}/address`, data: { address } },
    z.object({ ok: z.literal(true) }),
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


export const patientAccessLogSchema = z.object({
  access: z.array(z.object({ action: z.string(), by: z.string(), at: z.string() })),
  consent: z.array(
    z.object({
      event: z.enum(["given", "messages_withdrawn", "messages_restored"]),
      channel: z.string(),
      version: z.string().nullable(),
      by: z.string(),
      at: z.string(),
    }),
  ),
});
export type PatientAccessLog = z.infer<typeof patientAccessLogSchema>;

/** Owner only: who opened, unmasked, exported, or deleted this record, plus its consent history. */
export function patientAccessLogQuery(patientId: string | null, enabled: boolean) {
  return {
    queryKey: ["patient-access-log", patientId] as const,
    enabled: Boolean(patientId) && enabled,
    queryFn: () => apiRequest({ url: `/patients/${patientId}/access-log` }, patientAccessLogSchema),
  };
}

/** Owner only: the patient's full record as JSON, for a DPDP access request. The API audits it. */
export function exportPatientData(patientId: string) {
  return apiRequest({ url: `/patients/${patientId}/export` }, z.record(z.string(), z.unknown()));
}

const vitalsPointSchema = z.object({
  bpSystolic: z.number().nullable().optional(),
  bpDiastolic: z.number().nullable().optional(),
  pulse: z.number().nullable().optional(),
  weightKg: z.number().nullable().optional(),
  temperatureF: z.number().nullable().optional(),
  spo2: z.number().nullable().optional(),
});

export const patientMedicalSchema = z.object({
  allergies: z.array(z.string()).catch([]),
  conditions: z.array(z.string()).catch([]),
  bloodGroup: z.string().nullable().catch(null),
  note: z.string().nullable().catch(null),
  updatedAt: z.string().nullable().catch(null),
  updatedByName: z.string().nullable().catch(null),
});
export type PatientMedical = z.infer<typeof patientMedicalSchema>;

export const patientHistorySchema = z.object({
  patient: z.object({ id: z.string(), name: z.string(), age: z.number().nullable(), gender: z.enum(["male", "female", "other"]).nullable(), language: z.string().catch("en") }),
  medical: patientMedicalSchema,
  visits: z.array(
    z.object({
      id: z.string(),
      visitDate: z.string(),
      status: z.string(),
      doctorId: z.string(),
      doctorName: z.string(),
      vitals: vitalsPointSchema.nullable(),
      rx: z
        .object({
          complaints: z.string().nullable().optional(),
          diagnosis: z.string().nullable().optional(),
          advice: z.string().nullable().optional(),
          followUpDays: z.number().nullable().optional(),
          medicines: z.array(
            z.object({
              medicineName: z.string(),
              dosage: z.string(),
              duration: z.string(),
              instruction: z.string(),
              pattern: z.string().nullable().optional().catch(null),
              timing: z.enum(["after_food", "before_food", "empty_stomach", "bedtime", "with_food"]).nullable().optional().catch(null),
              days: z.number().nullable().optional().catch(null),
            }),
          ),
          language: z.enum(["en", "hi", "gu"]).optional().catch(undefined),
        })
        .nullable(),
      notes: z.string().nullable(),
    }),
  ),
  vitalsTrend: z.array(vitalsPointSchema.extend({ visitDate: z.string() })),
  summary: z.object({ visitCount: z.number(), firstVisit: z.string().nullable(), lastVisit: z.string().nullable(), lastDiagnosis: z.string().nullable() }),
});
export type PatientHistory = z.infer<typeof patientHistorySchema>;

export function patientHistoryKey(patientId: string | null | undefined) {
  return ["patient-history", patientId ?? null] as const;
}

/** Allergies, conditions and past visits for the doctor. */
export function patientHistoryQuery(patientId: string | null | undefined) {
  return queryOptions({
    queryKey: patientHistoryKey(patientId),
    queryFn: () => apiRequest({ url: `/patients/${patientId}/history` }, patientHistorySchema),
    enabled: Boolean(patientId),
    staleTime: 60_000,
  });
}

export function savePatientMedical(
  patientId: string,
  data: { allergies: string[]; conditions: string[]; bloodGroup: string | null; note: string | null },
) {
  return apiRequest(
    { method: "PUT", url: `/patients/${patientId}/medical`, data },
    z.object({ ok: z.literal(true), medical: patientMedicalSchema }),
  );
}

export function saveVisitNotes(appointmentId: string, notes: string) {
  return apiRequest(
    { method: "PUT", url: `/appointments/${appointmentId}/notes`, data: { notes } },
    z.object({ ok: z.literal(true), notes: z.string().nullable() }),
  );
}
