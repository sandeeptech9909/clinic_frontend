import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const inboxTypeSchema = z.enum(["booking", "arrival", "whatsapp_failed", "support", "plan", "leave", "system"]);

const itemSchema = z.object({
  id: z.string(),
  type: inboxTypeSchema,
  title: z.string(),
  body: z.string(),
  href: z.string(),
  clinicId: z.string().nullable(),
  appointmentId: z.string().nullable().optional(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

const listSchema = z.object({
  items: z.array(itemSchema),
  unreadCount: z.number(),
});

const oneSchema = z.object({ item: itemSchema });
const readAllSchema = z.object({ ok: z.literal(true), unreadCount: z.number() });

export type InboxItem = z.infer<typeof itemSchema>;
export type InboxType = z.infer<typeof inboxTypeSchema>;

export const inboxQuery = queryOptions({
  queryKey: ["inbox"],
  queryFn: () => apiRequest({ url: "/inbox" }, listSchema),
});

export function markInboxRead(itemId: string) {
  return apiRequest({ method: "POST", url: `/inbox/${itemId}/read` }, oneSchema);
}

export function markInboxReadAll() {
  return apiRequest({ method: "POST", url: "/inbox/read-all" }, readAllSchema);
}

/** Older alerts were written with "token"; the desk now says "queue number". */
export function inboxWords(text: string) {
  return text.replace(/^New token$/, "New booking").replace(/\bToken (\d+)/g, "Queue no. $1");
}
