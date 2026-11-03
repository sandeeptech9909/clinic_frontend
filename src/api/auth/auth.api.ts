import { apiRequest, getToken } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const sessionSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(["owner", "receptionist", "doctor", "superadmin"]),
  clinicId: z.string().nullable(),
  doctorId: z.string().nullable(),
  clinic: z
    .object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      address: z.string().nullable(),
      phone: z.string().nullable(),
      turnAlertAhead: z.number(),
      bookingLink: z.string(),
      plan: z.enum(["starter", "pro", "enterprise"]).default("starter"),
      status: z.enum(["active", "inactive", "suspended"]).default("active"),
      statusReason: z.string().nullable().optional(),
      maxDoctors: z.number().default(1),
      activeDoctorCount: z.number().default(1),
      isDowngradedExceeded: z.boolean().default(false),
      whatsappChannelType: z.enum(["shared", "dedicated"]).default("shared"),
      whatsappPhoneNumberId: z.string().nullable().optional(),
      whatsappBusinessAccountId: z.string().nullable().optional(),
      whatsappDisplayPhone: z.string().nullable().optional(),
      googleReviewUrl: z.string().nullable().optional(),
      deskUpiVpa: z.string().nullable().optional(),
      logoUrl: z.string().nullable().optional(),
      bannerUrl: z.string().nullable().optional(),
      country: z.enum(["IN", "US"]).default("IN"),
      currency: z.enum(["INR", "USD"]).default("INR"),
      currencySymbol: z.string().default("₹"),
      dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY"]).default("DD/MM/YYYY"),
      timezone: z.string().default("Asia/Kolkata"),
      phoneCountryCode: z.string().default("+91"),
      subscriptionStatus: z.enum(["trialing", "active", "past_due", "cancelled"]).default("trialing"),
      trialEndsAt: z.string().nullable().optional(),
      trialDays: z.number().default(60),
      planExpiresAt: z.string().nullable().optional(),
      billingPeriodMonths: z.number().nullable().optional(),
      isTrialExpired: z.boolean().default(false),
      trialDaysRemaining: z.number().default(0),
      planDaysRemaining: z.number().nullable().optional(),
      needsPlanChoice: z.boolean().default(false),
      automation: z
        .object({
          noShowRebook: z.boolean(),
          refillReminders: z.boolean(),
          chronicRecalls: z.boolean(),
          dailySummary: z.boolean(),
        })
        .optional(),
      onlinePaymentAvailable: z.boolean().default(false),
      planRequest: z
        .object({
          plan: z.enum(["starter", "pro", "enterprise"]),
          requestedAt: z.string(),
          requestedByName: z.string(),
          requestedByEmail: z.string().optional(),
        })
        .nullable()
        .optional(),
      allowDedicatedWhatsApp: z.boolean().default(false),
      allowTvDisplay: z.boolean().default(false),
      allowGoogleReview: z.boolean().default(false),
      allowDigitalRx: z.boolean().default(true),
      allowDeskUpi: z.boolean().default(false),
      allowDeskCard: z.boolean().default(false),
      allowPrioritySupport: z.boolean().default(false),
      allowStaffInbox: z.boolean().default(false),
      allowReceptionistLogins: z.boolean().default(false),
      monthlyPrice: z.number().default(1999),
      planPrices: z
        .object({
          starter: z.number(),
          pro: z.number(),
          enterprise: z.number(),
        })
        .optional(),
      lastPaymentAt: z.string().nullable().optional(),
      lastPaymentPlan: z.enum(["starter", "pro", "enterprise"]).nullable().optional(),
      lastPaymentAmount: z.number().nullable().optional(),
      lastPaymentRef: z.string().nullable().optional(),
    })
    .nullable(),
});

const loginSchema = z.object({
  token: z.string(),
  staff: z.object({
    id: z.string(),
    name: z.string(),
    role: z.enum(["owner", "receptionist", "doctor", "superadmin"]),
    clinicId: z.string().nullable(),
    doctorId: z.string().nullable(),
  }),
});

const verifyOutcomeSchema = z.union([
  loginSchema,
  z.object({
    passwordRequired: z.literal(true),
    setupToken: z.string(),
    email: z.string(),
  }),
]);

export const registerResponseSchema = z.object({
  verificationRequired: z.literal(true),
  email: z.string(),
  clinicName: z.string(),
  verificationEmailSent: z.boolean(),
  plan: z.enum(["starter", "pro", "enterprise"]).optional(),
  slug: z.string().optional(),
});

export interface RegisterClinicInput {
  clinicName: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  phone: string;
  specialty?: string;
  address?: string;
  country: "IN" | "US";
  currency: "INR" | "USD";
  currencySymbol: string;
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY";
  timezone: string;
  phoneCountryCode: string;
  plan?: "pro";
}

export type Session = z.infer<typeof sessionSchema>;

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  retry: false,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    if (!getToken()) throw new Error("Sign in");
    return apiRequest({ url: "/auth/me" }, sessionSchema);
  },
});

export function login(email: string, password: string) {
  return apiRequest({ method: "POST", url: "/auth/login", data: { email, password } }, loginSchema);
}

export function changePassword(currentPassword: string, nextPassword: string) {
  return apiRequest(
    { method: "POST", url: "/auth/password", data: { currentPassword, nextPassword } },
    loginSchema,
  );
}

export function requestPasswordReset(email: string) {
  return apiRequest({ method: "POST", url: "/auth/forgot-password", data: { email } }, z.object({ ok: z.literal(true) }));
}

export function resetPassword(token: string, nextPassword: string) {
  return apiRequest({ method: "POST", url: "/auth/reset-password", data: { token, nextPassword } }, loginSchema);
}

export function requestPlanChange(plan: "starter" | "pro" | "enterprise") {
  return apiRequest({ method: "POST", url: "/settings/plan-request", data: { plan } }, sessionSchema);
}

export function choosePlan(plan: "starter" | "pro" | "enterprise") {
  return apiRequest({ method: "POST", url: "/settings/choose-plan", data: { plan } }, sessionSchema);
}

export function verifyClinicEmail(token: string, password?: string) {
  return apiRequest(
    { method: "POST", url: "/auth/verify-email", data: password ? { token, password } : { token } },
    verifyOutcomeSchema,
  );
}

export function verifyClinicCode(email: string, code: string) {
  return apiRequest({ method: "POST", url: "/auth/verify-code", data: { email, code } }, verifyOutcomeSchema);
}

export function setupPassword(setupToken: string, password: string) {
  return apiRequest({ method: "POST", url: "/auth/setup-password", data: { setupToken, password } }, loginSchema);
}

export function registrationStatus(email: string) {
  return apiRequest(
    { method: "POST", url: "/auth/registration-status", data: { email } },
    z.object({ state: z.enum(["new", "pending", "ready", "archived"]) }),
  );
}

export function resendVerification(email: string) {
  return apiRequest(
    { method: "POST", url: "/auth/resend-verification", data: { email } },
    z.object({ ok: z.literal(true), sent: z.boolean().optional() }),
  );
}

export function registerClinic(input: RegisterClinicInput) {
  return apiRequest(
    {
      method: "POST",
      url: "/auth/register",
      data: input,
    },
    registerResponseSchema,
  );
}
