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
  /** What the patient saw or sent. Clinical detail is left out by the server. */
  text: z.string().catch(""),
  buttons: z.array(z.string()).catch([]),
  /** One patient's chat. The phone itself stays masked. */
  thread: z.string().nullable().catch(null),
  author: z.enum(["patient", "bot", "automatic", "desk"]).catch("bot"),
  createdAt: z.string(),
  /** The AI add-on's label on a patient message (null without it). */
  triage: z.object({ category: z.string(), urgent: z.boolean(), summary: z.string().nullable(), by: z.enum(["ai", "bot"]) }).nullable().optional().catch(null),
  tokenNo: z.number().nullable(),
  patientName: z.string().nullable(),
  to: z.string().nullable().optional(),
});

export type ChatMessage = z.infer<typeof messageSchema>;

export const messagesQuery = queryOptions({
  queryKey: ["messages"],
  // New messages arrive through the sync check, not a timer.
  staleTime: 5 * 60_000,
  queryFn: () => apiRequest({ url: "/messages" }, z.array(messageSchema)),
});

export function replyInChat(thread: string, text: string) {
  return apiRequest(
    { method: "POST", url: "/messages/reply", data: { thread, text } },
    z.object({ ok: z.literal(true), id: z.string().optional() }),
  );
}

/** The full number behind a chat. Audited on the server, like unmasking a patient. */
export function revealChatPhone(thread: string) {
  return apiRequest({ method: "POST", url: "/messages/reveal", data: { thread } }, z.object({ phone: z.string() }));
}

export function simulateMessage(phone: string, text: string) {
  return apiRequest({ method: "POST", url: "/whatsapp/simulate", data: { phone, text } }, z.object({ reply: z.string() }));
}
