import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const itemSchema = z.object({
  id: z.string(),
  appointmentId: z.string().nullable(),
  patientId: z.string().nullable(),
  patientName: z.string(),
  doctorId: z.string().nullable(),
  doctorName: z.string().nullable(),
  visitDate: z.string().nullable(),
  phoneLast4: z.string(),
  rating: z.number(),
  comment: z.string().nullable(),
  followedUpAt: z.string().nullable(),
  followedUpBy: z.string().nullable(),
  createdAt: z.string(),
});
export type FeedbackItem = z.infer<typeof itemSchema>;

const feedbackSchema = z.object({
  days: z.number(),
  summary: z.object({
    count: z.number(),
    average: z.number().nullable(),
    happyPercent: z.number().nullable(),
    toFollowUp: z.number(),
    byDoctor: z.array(z.object({ doctorId: z.string().nullable(), doctorName: z.string(), count: z.number(), average: z.number(), unhappy: z.number() })),
  }),
  items: z.array(itemSchema),
});

/** Patients' ratings after their visit, for the last `days` days. */
export const feedbackQuery = (days: number) =>
  queryOptions({ queryKey: ["feedback", days], queryFn: () => apiRequest({ url: "/feedback", params: { days } }, feedbackSchema) });

export function setFeedbackFollowedUp(id: string, followedUp: boolean) {
  return apiRequest({ method: "PATCH", url: `/feedback/${id}`, data: { followedUp } }, z.object({ ok: z.literal(true) }));
}
