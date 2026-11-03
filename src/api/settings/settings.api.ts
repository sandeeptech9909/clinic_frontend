import { apiRequest } from "@/api/client";
import { z } from "zod";

const settingsSchema = z.object({
  id: z.string(),
  clinic: z
    .object({
      id: z.string().optional(),
      slug: z.string().optional(),
      name: z.string(),
      address: z.string().nullable().optional(),
      phone: z.string().nullable().optional(),
      turnAlertAhead: z.number(),
      bookingLink: z.string().optional(),
      plan: z.string().optional(),
      googleReviewUrl: z.string().nullable().optional(),
      deskUpiVpa: z.string().nullable().optional(),
      logoUrl: z.string().nullable().optional(),
      bannerUrl: z.string().nullable().optional(),
      country: z.enum(["IN", "US"]).optional(),
      currency: z.enum(["INR", "USD"]).optional(),
      currencySymbol: z.string().optional(),
      dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY"]).optional(),
      timezone: z.string().optional(),
      phoneCountryCode: z.string().optional(),
    })
    .nullable(),
});

export function updateSettings(body: {
  name: string;
  address: string | null;
  phone: string | null;
  turnAlertAhead: number;
  googleMapsUrl?: string | null;
  googleReviewUrl?: string | null;
  deskUpiVpa?: string | null;
  operatingHours?: string | null;
  facilities?: string | null;
  emergencyPhone?: string | null;
  whatsappDisplayPhone?: string | null;
  whatsappPhoneNumberId?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  country?: "IN" | "US";
  currency?: "INR" | "USD";
  currencySymbol?: string;
  dateFormat?: "DD/MM/YYYY" | "MM/DD/YYYY";
  timezone?: string;
  phoneCountryCode?: string;
  automation?: Partial<ClinicAutomation>;
}) {
  return apiRequest({ method: "PATCH", url: "/settings", data: body }, settingsSchema);
}

export type ClinicAutomation = {
  noShowRebook: boolean;
  refillReminders: boolean;
  chronicRecalls: boolean;
  dailySummary: boolean;
};

export function createPlanPaymentLink(plan: "starter" | "pro" | "enterprise", months: 1 | 12) {
  return apiRequest({ method: "POST", url: "/billing/payment-link", data: { plan, months } }, z.object({ url: z.string() }));
}

const uploadResponseSchema = z.object({
  url: z.string(),
  key: z.string(),
  ok: z.literal(true),
});

export function uploadClinicLogo(data: string, mimeType?: string) {
  return apiRequest({ method: "POST", url: "/upload/logo", data: { data, mimeType } }, uploadResponseSchema);
}

export function uploadClinicBanner(data: string, mimeType?: string) {
  return apiRequest({ method: "POST", url: "/upload/banner", data: { data, mimeType } }, uploadResponseSchema);
}
