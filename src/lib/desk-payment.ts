import type { PaymentMode } from "@/api/queue/queue.api";

export function allowedDeskModes(input: {
  country?: "IN" | "US";
  plan?: "starter" | "pro" | "enterprise";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
}): PaymentMode[] {
  const country = input.country ?? "IN";
  const modes: PaymentMode[] = ["cash"];
  if (country === "US") {
    if (input.allowDeskUpi) modes.push("zelle");
    if (input.allowDeskCard) modes.push("card");
    if (input.plan === "enterprise") modes.push("insurance");
  } else {
    if (input.allowDeskUpi) modes.push("upi");
    if (input.allowDeskCard) modes.push("card");
  }
  return modes;
}

export function formatPlanPrice(amount: number, symbol: string, country: "IN" | "US" = "IN"): string {
  return `${symbol}${amount.toLocaleString(country === "US" ? "en-US" : "en-IN")}`;
}

export function defaultPlanPrices(country: "IN" | "US" = "IN"): {
  starter: number;
  pro: number;
  enterprise: number;
} {
  return country === "US"
    ? { starter: 29, pro: 79, enterprise: 199 }
    : { starter: 1999, pro: 4999, enterprise: 9999 };
}
