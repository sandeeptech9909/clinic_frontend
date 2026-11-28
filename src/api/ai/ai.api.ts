import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

/** The AI add-on: its own subscription, switched on by the owner, paid with credits. */
const aiSchema = z.object({
  enabled: z.boolean(),
  activeUntil: z.string().nullable(),
  credits: z.number(),
  ready: z.boolean(),
  reason: z.enum(["off", "expired", "no_subscription", "no_credits", "not_configured", "unavailable"]).nullable(),
  serverReady: z.boolean(),
  costs: z.record(z.string(), z.number()),
  limits: z.object({ messagesPerPatientPerDay: z.number() }),
  last30Days: z.object({
    calls: z.number(),
    credits: z.number(),
    byFeature: z.record(z.string(), z.object({ calls: z.number(), credits: z.number() })),
    byOutcome: z.record(z.string(), z.number()),
  }),
});
export type AiAddon = z.infer<typeof aiSchema>;

export const aiAddonQuery = queryOptions({
  queryKey: ["ai-addon"],
  queryFn: () => apiRequest({ url: "/settings/ai" }, aiSchema),
  staleTime: 30_000,
});

export function setAiEnabled(enabled: boolean) {
  return apiRequest({ url: "/settings/ai", method: "PUT", data: { enabled } }, aiSchema);
}
