import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const supportCategorySchema = z.enum(["billing", "whatsapp", "queue", "account", "other"]);
export const supportStatusSchema = z.enum(["open", "waiting", "resolved"]);

const replySchema = z.object({
  id: z.string(),
  authorRole: z.enum(["owner", "receptionist", "superadmin"]),
  authorName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

const ticketSchema = z.object({
  id: z.string(),
  clinicId: z.string(),
  clinicName: z.string().optional(),
  subject: z.string(),
  body: z.string(),
  category: supportCategorySchema,
  status: supportStatusSchema,
  createdByName: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  replies: z.array(replySchema),
});

const listSchema = z.object({
  tickets: z.array(ticketSchema),
  openCount: z.number(),
});

const oneSchema = z.object({ ticket: ticketSchema });

export type SupportTicket = z.infer<typeof ticketSchema>;
export type SupportCategory = z.infer<typeof supportCategorySchema>;
export type SupportStatus = z.infer<typeof supportStatusSchema>;

export const supportTicketsQuery = queryOptions({
  queryKey: ["support-tickets"],
  refetchInterval: 30_000,
  refetchIntervalInBackground: false,
  queryFn: () => apiRequest({ url: "/support/tickets" }, listSchema),
});

export function createSupportTicket(input: { subject: string; body: string; category: SupportCategory }) {
  return apiRequest({ method: "POST", url: "/support/tickets", data: input }, oneSchema);
}

export function replySupportTicket(ticketId: string, body: string) {
  return apiRequest({ method: "POST", url: `/support/tickets/${ticketId}/replies`, data: { body } }, oneSchema);
}
