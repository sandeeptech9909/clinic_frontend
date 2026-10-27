import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const messageSchema = z.object({
  id: z.string(),
  direction: z.string(),
  template: z.string().nullable(),
  status: z.string(),
  attempts: z.number(),
  error: z.string().nullable(),
  body: z.string().nullable(),
  createdAt: z.string(),
  tokenNo: z.number().nullable(),
  patientName: z.string().nullable(),
  to: z.string().nullable().optional(),
});

export const messagesQuery = queryOptions({
  queryKey: ["messages"],
  refetchInterval: 30_000,
  refetchIntervalInBackground: false,
  queryFn: () => apiRequest({ url: "/messages" }, z.array(messageSchema)),
});

export function simulateMessage(phone: string, text: string) {
  return apiRequest({ method: "POST", url: "/whatsapp/simulate", data: { phone, text } }, z.object({ reply: z.string() }));
}
