import type { PaymentMode } from "@/api/queue/queue.api";

export function allowedDeskModes(input: {
  country?: "IN";
  plan?: "solo" | "starter" | "pro" | "enterprise";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
}): PaymentMode[] {
  const modes: PaymentMode[] = ["cash"];
  if (input.allowDeskUpi) modes.push("upi");
  if (input.allowDeskCard) modes.push("card");
  return modes;
}

export function formatPlanPrice(amount: number, symbol = "₹"): string {
  return `${symbol}${amount.toLocaleString("en-IN")}`;
}

export function defaultPlanPrices(): { solo: number; starter: number; pro: number; enterprise: number } {
  return { solo: 999, starter: 1999, pro: 4499, enterprise: 9999 };
}
