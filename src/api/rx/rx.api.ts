import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const itemSchema = z.object({
  medicineName: z.string(),
  dosage: z.string(),
  duration: z.string(),
  instruction: z.string(),
  pattern: z.string().nullable().optional().catch(null),
  timing: z.enum(["after_food", "before_food", "empty_stomach", "bedtime", "with_food"]).nullable().optional().catch(null),
  days: z.number().nullable().optional().catch(null),
});

const templateSchema = z.object({
  accentColor: z.string().optional(),
  id: z.string(),
  doctorId: z.string().nullable(),
  name: z.string(),
  diagnosis: z.string().nullable(),
  advice: z.string().nullable(),
  followUpDays: z.number().nullable(),
  medicines: z.array(itemSchema),
  useCount: z.number(),
  updatedAt: z.string(),
});
export type RxTemplate = z.infer<typeof templateSchema>;

export type RxTemplateInput = {
  accentColor?: string;
  name: string;
  diagnosis?: string | null;
  advice?: string | null;
  followUpDays?: number | null;
  medicines: z.infer<typeof itemSchema>[];
  shared?: boolean;
  doctorId?: string | null;
};

/** A doctor's own templates and the clinic's shared ones (the owner passes the doctor). */
export const rxTemplatesQuery = (doctorId?: string) =>
  queryOptions({
    queryKey: ["rx-templates", doctorId ?? "mine"],
    queryFn: () => apiRequest({ url: `/rx-templates${doctorId ? `?doctorId=${encodeURIComponent(doctorId)}` : ""}` }, z.object({ templates: z.array(templateSchema) })),
  });

export function createRxTemplate(input: RxTemplateInput) {
  return apiRequest({ method: "POST", url: "/rx-templates", data: input }, templateSchema);
}

export function updateRxTemplate(id: string, input: RxTemplateInput) {
  return apiRequest({ method: "PUT", url: `/rx-templates/${id}`, data: input }, templateSchema);
}

export function deleteRxTemplate(id: string) {
  return apiRequest({ method: "DELETE", url: `/rx-templates/${id}` }, z.object({ ok: z.literal(true) }));
}

/** Counts a use, so the templates picked most come first. */
export function markRxTemplateUsed(id: string) {
  return apiRequest({ method: "POST", url: `/rx-templates/${id}/used` }, z.object({ ok: z.literal(true) }));
}

/** Voice prescription: the dictated words into a draft. Nothing is saved; the doctor checks and saves. */
export function draftRxFromSpeech(appointmentId: string, text: string) {
  return apiRequest(
    { method: "POST", url: `/appointments/${appointmentId}/rx-draft`, data: { text } },
    z.object({
      complaints: z.string().nullable(),
      diagnosis: z.string().nullable(),
      advice: z.string().nullable(),
      followUpDays: z.number().nullable(),
      medicines: z.array(itemSchema),
    }),
  );
}

/** The patient's previous prescription here, and the medicines this doctor writes most. */
export const rxHelpQuery = (appointmentId: string) =>
  queryOptions({
    queryKey: ["rx-help", appointmentId],
    queryFn: () =>
      apiRequest(
        { url: `/appointments/${appointmentId}/rx-help` },
        z.object({
          last: z
            .object({
              appointmentId: z.string(),
              visitDate: z.string(),
              doctorName: z.string().nullable(),
              rx: z.object({
                accentColor: z.string().optional(),
                diagnosis: z.string().nullable().optional(),
                advice: z.string().nullable().optional(),
                followUpDays: z.number().nullable().optional(),
                medicines: z.array(itemSchema),
              }),
            })
            .nullable(),
          frequent: z.array(itemSchema),
          // What this doctor usually writes per diagnosis; empty against an older server.
          patterns: z
            .array(z.object({ diagnosis: z.string(), count: z.number(), medicines: z.array(itemSchema), advice: z.string().nullable(), followUpDays: z.number().nullable() }))
            .catch([]),
          usualFollowUpDays: z.number().nullable().catch(null),
          // Medicines from earlier visits with days left today.
          running: z.array(z.object({ item: itemSchema, since: z.string(), until: z.string(), doctorName: z.string().nullable() })).catch([]),
          voiceRx: z.boolean().catch(false),
        }),
      ),
  });

const libraryEntrySchema = z.object({
  id: z.string(),
  doctorId: z.string().nullable(),
  kind: z.enum(["medicine", "diagnosis"]),
  name: z.string(),
  item: itemSchema.nullable(),
  updatedAt: z.string(),
});
export type RxLibraryEntry = z.infer<typeof libraryEntrySchema>;
export type RxItem = z.infer<typeof itemSchema>;
type Owner = { shared?: boolean; doctorId?: string | null };

/** The doctor's saved medicines and diagnoses (own and shared), A to Z. The owner passes the doctor. */
export const rxLibraryQuery = (doctorId?: string) =>
  queryOptions({
    queryKey: ["rx-library", doctorId ?? "mine"],
    queryFn: () =>
      apiRequest(
        { url: `/rx-library${doctorId ? `?doctorId=${encodeURIComponent(doctorId)}` : ""}` },
        z.object({ medicines: z.array(libraryEntrySchema), diagnoses: z.array(libraryEntrySchema) }),
      ),
    staleTime: 60_000,
  });

export function saveRxMedicine(id: string | null, input: RxItem & Owner) {
  return apiRequest({ method: id ? "PUT" : "POST", url: id ? `/rx-library/medicines/${id}` : "/rx-library/medicines", data: input }, libraryEntrySchema);
}

export function saveRxDiagnosis(id: string | null, input: { name: string } & Owner) {
  return apiRequest({ method: id ? "PUT" : "POST", url: id ? `/rx-library/diagnoses/${id}` : "/rx-library/diagnoses", data: input }, libraryEntrySchema);
}

export function deleteRxLibraryEntry(id: string) {
  return apiRequest({ method: "DELETE", url: `/rx-library/${id}` }, z.object({ ok: z.literal(true) }));
}
