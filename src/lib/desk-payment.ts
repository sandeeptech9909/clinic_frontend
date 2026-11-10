import type { PaymentMode } from "@/api/queue/queue.api";

export function allowedDeskModes(input: {
  country?: "IN";
  plan?: "starter" | "pro" | "enterprise";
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

export function defaultPlanPrices(): { starter: number; pro: number; enterprise: number } {
  return { starter: 1999, pro: 4999, enterprise: 9999 };
}
