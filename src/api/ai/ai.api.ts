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
  packs: z.array(z.object({ id: z.string(), credits: z.number(), priceInr: z.number(), label: z.string(), bonus: z.string().nullable() })),
  packValidDays: z.number(),
  canBuyOnline: z.boolean(),
  ledger: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["purchase", "grant", "deduct", "validity"]),
      credits: z.number(),
      amountInr: z.number().nullable(),
      activeUntil: z.string().nullable(),
      note: z.string().nullable(),
      by: z.string(),
      createdAt: z.string(),
    }),
  ),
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

/** Opens Razorpay for a credit pack; the credits arrive once the payment is confirmed. */
export function buyAiPack(packId: string) {
  return apiRequest({ url: "/settings/ai/payment-link", method: "POST", data: { packId } }, z.object({ url: z.string() }));
}
