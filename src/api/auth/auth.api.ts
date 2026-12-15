import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { automationSchema } from "@/api/settings/settings.api";

const sessionSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  role: z.enum(["owner", "receptionist", "doctor", "collector", "superadmin"]),
  clinicId: z.string().nullable(),
  doctorId: z.string().nullable(),
  /** A doctor with no reception login who is the only doctor: they also run the desk. */
  dentalRole:z.string().optional(),
  soloDesk: z.boolean().optional(),
  /** Pages this login may open (the owner's choice, or the role's defaults). Null: everything. */
  permissions: z.array(z.string()).nullable().optional(),
  clinic: z
    .object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      address: z.string().nullable(),
      addressLine: z.string().nullable().optional(),
      city: z.string().nullable().optional(),
      state: z.string().nullable().optional(),
      pincode: z.string().nullable().optional(),
      phone: z.string().nullable(),
      specialty: z.string().nullable().optional(),
      googleMapsUrl: z.string().nullable().optional(),
      facilities: z.string().nullable().optional(),
      /** Specialty tools this clinic shows (vaccines, pregnancy, plans, readings, packages, attendance). */
      careTools: z.array(z.string()).optional().default([]),
      careToolsRecommended: z.array(z.string()).optional().default([]),
      careToolsCustom: z.boolean().optional().default(false),
      emergencyPhone: z.string().nullable().optional(),
      turnAlertAhead: z.number(),
      bookingLink: z.string(),
      /** The page the QR stand opens: book in the browser, confirmation on WhatsApp. */
      bookingPageUrl: z.string().optional(),
      /** Waiting-room QR: opens WhatsApp with "HERE <code>" so a patient checks themself in. */
      checkInLink: z.string().optional(),
      /** Digits for the WhatsApp line in bookingLink (shared platform or dedicated). */
      bookingWhatsAppPhone: z.string().nullable().optional(),
      plan: z.enum(["solo", "starter", "pro", "enterprise"]).default("starter"),
      status: z.enum(["active", "inactive", "suspended"]).default("active"),
      statusReason: z.string().nullable().optional(),
      maxDoctors: z.number().default(1),
      activeDoctorCount: z.number().default(1),
      isDowngradedExceeded: z.boolean().default(false),
      whatsappChannelType: z.enum(["shared", "dedicated"]).default("shared"),
      /** Every message goes from the clinic's own number (Meta approved all its templates). */
      whatsappOwnLineLive: z.boolean().default(false),
      whatsappPhoneNumberId: z.string().nullable().optional(),
      whatsappBusinessAccountId: z.string().nullable().optional(),
      whatsappDisplayPhone: z.string().nullable().optional(),
      googleReviewUrl: z.string().nullable().optional(),
      deskUpiVpa: z.string().nullable().optional(),
      webBookingHoldEnabled: z.boolean().default(false),
      webBookingHoldAmountInr: z.number().nullable().optional(),
      gstin: z.string().nullable().optional(),
      legalName: z.string().nullable().optional(),
      invoicePrefix: z.string().nullable().optional(),
      gstRatePercent: z.number().catch(0).optional(),
      razorpayConnected: z.boolean().default(false),
      razorpayKeyId: z.string().nullable().optional(),
      razorpayWebhookConfigured: z.boolean().default(false),
      razorpayWebhookUrl: z.string().optional(),
      defaultWalkInPaymentStatus: z.enum(["free", "pending", "paid"]).default("paid"),
      clinicOpenTime: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
      clinicCloseTime: z.string().regex(/^\d{2}:\d{2}$/).default("21:00"),
      clinicWeeklyHours: z
        .array(
          z.object({
            weekday: z.number().int().min(0).max(6),
            closed: z.boolean(),
            open24Hours: z.boolean().optional().default(false),
            openTime: z.string().optional(),
            closeTime: z.string().optional(),
            shifts: z
              .array(z.object({ openTime: z.string(), closeTime: z.string() }))
              .optional()
              .default([]),
          }),
        )
        .default([]),
      clinicHolidays: z
        .array(
          z.object({
            date: z.string(),
            closed: z.boolean(),
            open24Hours: z.boolean().optional().default(false),
            openTime: z.string().optional(),
            closeTime: z.string().optional(),
            label: z.string().optional(),
            shifts: z
              .array(z.object({ openTime: z.string(), closeTime: z.string() }))
              .optional()
              .default([]),
          }),
        )
        .optional()
        .default([]),
      clinicHoursConfigured: z.boolean().default(false),
      logoUrl: z.string().nullable().optional(),
      bannerUrl: z.string().nullable().optional(),
      country: z.enum(["IN"]).default("IN"),
      currency: z.enum(["INR"]).default("INR"),
      currencySymbol: z.string().default("₹"),
      dateFormat: z.enum(["DD/MM/YYYY"]).default("DD/MM/YYYY"),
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
      requiresAdminApproval: z.boolean().default(false),
      approvalContact: z
        .object({
          name: z.string(),
          phone: z.string(),
          phoneDisplay: z.string(),
        })
        .nullable()
        .optional(),
      needsPlanChoice: z.boolean().default(false),
      /** First-run setup still open: "clinic" (address and hours), then "doctor" (the first doctor). */
      setupStep: z.enum(["clinic", "doctor"]).nullable().default(null),
      /** A clinic with doctors, or a diagnostic lab with collection counters. */
      kind: z.enum(["clinic", "lab", "dental_lab"]).catch("clinic").default("clinic"),
      allowHomeCollection: z.boolean().default(false),
      maxBranches: z.number().default(1),
      maxCollectors: z.number().default(0),
      orgId: z.string().optional(),
      orgPrimary: z.boolean().optional(),
      orgFrozen: z.boolean().optional(),
      automation: automationSchema.optional(),
      onlinePaymentAvailable: z.boolean().default(false),
      planRequest: z
        .object({
          plan: z.enum(["solo", "starter", "pro", "enterprise"]),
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
      allowOwnWhatsAppNumber: z.boolean().default(false),
      allowAdvancedAutomation: z.boolean().default(false),
      allowChooseAutomation: z.boolean().default(false),
      allowReports: z.boolean().default(false),
      allowReportsCsv: z.boolean().default(false),
      allowStaffInbox: z.boolean().default(false),
      allowReceptionistLogins: z.boolean().default(false),
      maxReceptionists: z.number().default(1),
      customSeats: z.boolean().default(false),
      monthlyPrice: z.number().default(1999),
      planSeats: z.object({ solo: z.object({ doctors: z.number(), reception: z.number(), collectors: z.number(), branches: z.number() }), starter: z.object({ doctors: z.number(), reception: z.number(), collectors: z.number(), branches: z.number() }), pro: z.object({ doctors: z.number(), reception: z.number(), collectors: z.number(), branches: z.number() }), enterprise: z.object({ doctors: z.number(), reception: z.number(), collectors: z.number(), branches: z.number() }) }).optional(),
      planMessages: z.object({ solo: z.number(), starter: z.number(), pro: z.number(), enterprise: z.number() }).optional(),
      planAnnualPrices: z.object({ solo: z.number(), starter: z.number(), pro: z.number(), enterprise: z.number() }).optional(),
      planPrices: z
        .object({
          solo: z.number(),
          starter: z.number(),
          pro: z.number(),
          enterprise: z.number(),
        })
        .optional(),
      lastPaymentAt: z.string().nullable().optional(),
      lastPaymentPlan: z.enum(["solo", "starter", "pro", "enterprise"]).nullable().optional(),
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
    role: z.enum(["owner", "receptionist", "doctor", "collector", "superadmin"]),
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
  plan: z.enum(["solo", "starter", "pro", "enterprise"]).optional(),
  slug: z.string().optional(),
  /** Undoes this browser's own unverified signup when the email was typed wrong. */
  cancelToken: z.string().optional(),
  /** Local development only: the emailed code, because no mail provider is configured. */
  devCode: z.string().optional(),
});

export interface RegisterClinicInput {
  kind?: "clinic" | "lab";
  clinicName: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  phone: string;
  specialty?: string;
  country: "IN";
  currency: "INR";
  currencySymbol: string;
  dateFormat: "DD/MM/YYYY";
  timezone: string;
  phoneCountryCode: string;
  plan?: "pro";
}

export type Session = z.infer<typeof sessionSchema>;

/** Desk only after signup’s last step (plan). Until then owners stay on /onboarding/plan. */
export function deskEntryPath(
  session: Pick<Session, "role" | "dentalRole"> & { clinic?: { kind?: string; needsPlanChoice?: boolean; setupStep?: "clinic" | "doctor" | null } | null },
) {
  // A lab's collector has one screen: the home visits it is sent on.
  if (session.role === "collector") return "/collect";
  if (session.role === "owner" && session.clinic?.needsPlanChoice) return "/onboarding/plan";
  // A new clinic sets its address, hours, and first doctor before the desk opens.
  if (session.role === "owner" && session.clinic?.setupStep) return "/onboarding/setup";
  // A dental lab has its own desk, apart from a clinic's.
  if (session.clinic?.kind === "dental_lab") return ["technician","delivery","accounts"].includes(session.dentalRole??"") ? "/dental-lab/work" : "/dental-lab/dashboard";
  return "/app";
}

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  retry: false,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    // Marker is optional; HttpOnly cookie alone can authenticate via /backend proxy.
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

export function requestPlanChange(plan: "solo" | "starter" | "pro" | "enterprise") {
  return apiRequest({ method: "POST", url: "/settings/plan-request", data: { plan } }, sessionSchema);
}

export function choosePlan(plan: "solo" | "starter" | "pro" | "enterprise") {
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

/** The clinic mobile's WhatsApp code at signup; the API says whether it is switched on. */
export const signupPhoneApi = {
  status: (setupToken: string) =>
    apiRequest({ method: "POST", url: "/auth/register/phone/status", data: { setupToken } }, z.object({ required: z.boolean(), verified: z.boolean(), phone: z.string() })),
  send: (setupToken: string) =>
    apiRequest(
      { method: "POST", url: "/auth/register/phone/send", data: { setupToken } },
      z.object({ sent: z.boolean(), required: z.boolean(), phone: z.string().optional(), devCode: z.string().optional() }),
    ),
  verify: (setupToken: string, code: string) =>
    apiRequest({ method: "POST", url: "/auth/register/phone/verify", data: { setupToken, code } }, z.object({ verified: z.literal(true) })),
};

export function registrationStatus(email: string) {
  return apiRequest(
    { method: "POST", url: "/auth/registration-status", data: { email } },
    z.object({ state: z.enum(["new", "pending", "ready", "archived"]) }),
  );
}

export function resendVerification(email: string) {
  return apiRequest(
    { method: "POST", url: "/auth/resend-verification", data: { email } },
    z.object({
      ok: z.literal(true),
      sent: z.boolean().optional(),
      cancelToken: z.string().optional(),
      devCode: z.string().optional(),
    }),
  );
}

const availabilitySchema = z.object({
  slug: z.object({ available: z.boolean(), suggestion: z.string().nullable() }).optional(),
  phone: z.object({ available: z.boolean() }).optional(),
});
export type RegisterAvailability = z.infer<typeof availabilitySchema>;

/** Whether a booking code or clinic mobile is still free, before anything is created. */
export function registerAvailability(input: { slug?: string; phone?: string }) {
  return apiRequest({ method: "POST", url: "/auth/register/availability", data: input }, availabilitySchema);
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

export function cancelRegistration(token: string) {
  return apiRequest({ method: "POST", url: "/auth/register/cancel", data: { token } }, z.object({ ok: z.literal(true) }));
}

/** Releases phone/email when cancel token expired but signup never finished. */
export function abandonPendingRegistration(email: string) {
  return apiRequest(
    { method: "POST", url: "/auth/register/abandon", data: { email } },
    z.object({ ok: z.literal(true) }),
  );
}
