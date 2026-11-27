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

export function deleteRxTemplate(id: string) {
  return apiRequest({ method: "DELETE", url: `/rx-templates/${id}` }, z.object({ ok: z.literal(true) }));
}

/** Counts a use, so the templates picked most come first. */
export function markRxTemplateUsed(id: string) {
  return apiRequest({ method: "POST", url: `/rx-templates/${id}/used` }, z.object({ ok: z.literal(true) }));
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
                diagnosis: z.string().nullable().optional(),
                advice: z.string().nullable().optional(),
                followUpDays: z.number().nullable().optional(),
                medicines: z.array(itemSchema),
              }),
            })
            .nullable(),
          frequent: z.array(itemSchema),
        }),
      ),
  });
