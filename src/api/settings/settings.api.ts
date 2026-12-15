import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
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
      bookingWhatsAppPhone: z.string().nullable().optional(),
      plan: z.string().optional(),
      googleReviewUrl: z.string().nullable().optional(),
      deskUpiVpa: z.string().nullable().optional(),
      webBookingHoldEnabled: z.boolean().optional(),
      webBookingHoldAmountInr: z.number().nullable().optional(),
      gstin: z.string().nullable().optional(),
      legalName: z.string().nullable().optional(),
      invoicePrefix: z.string().nullable().optional(),
      gstRatePercent: z.number().optional(),
      defaultWalkInPaymentStatus: z.enum(["free", "pending", "paid"]).optional(),
      clinicOpenTime: z.string().optional(),
      clinicCloseTime: z.string().optional(),
      clinicWeeklyHours: z
        .array(
          z.object({
            weekday: z.number(),
            closed: z.boolean(),
            open24Hours: z.boolean().optional(),
            openTime: z.string().optional(),
            closeTime: z.string().optional(),
            shifts: z.array(z.object({ openTime: z.string(), closeTime: z.string() })).optional(),
          }),
        )
        .optional(),
      clinicHolidays: z
        .array(
          z.object({
            date: z.string(),
            closed: z.boolean(),
            open24Hours: z.boolean().optional(),
            openTime: z.string().optional(),
            closeTime: z.string().optional(),
            label: z.string().optional(),
            shifts: z.array(z.object({ openTime: z.string(), closeTime: z.string() })).optional(),
          }),
        )
        .optional(),
      clinicHoursConfigured: z.boolean().optional(),
      logoUrl: z.string().nullable().optional(),
      bannerUrl: z.string().nullable().optional(),
      country: z.enum(["IN"]).optional(),
      currency: z.enum(["INR"]).optional(),
      currencySymbol: z.string().optional(),
      dateFormat: z.enum(["DD/MM/YYYY"]).optional(),
      timezone: z.string().optional(),
      phoneCountryCode: z.string().optional(),
    })
    .nullable(),
});

export function updateSettings(body: {
  name?: string;
  address?: string | null;
  /** Structured address; the API checks it and builds `address` from it. */
  location?: { addressLine: string; city: string; state: string; pincode: string };
  phone?: string | null;
  specialty?: string | null;
  turnAlertAhead?: number;
  googleMapsUrl?: string | null;
  googleReviewUrl?: string | null;
  deskUpiVpa?: string | null;
  webBookingHoldEnabled?: boolean;
  webBookingHoldAmountInr?: number | null;
  defaultWalkInPaymentStatus?: "free" | "pending" | "paid";
  gstin?: string | null;
  legalName?: string | null;
  invoicePrefix?: string | null;
  gstRatePercent?: number | null;
  operatingHours?: string | null;
  facilities?: string | null;
  clinicOpenTime?: string;
  clinicCloseTime?: string;
  clinicWeeklyHours?: Array<{
    weekday: number;
    closed: boolean;
    open24Hours?: boolean;
    openTime?: string;
    closeTime?: string;
    shifts?: Array<{ openTime: string; closeTime: string }>;
  }>;
  clinicHolidays?: Array<{
    date: string;
    closed: boolean;
    open24Hours?: boolean;
    openTime?: string;
    closeTime?: string;
    label?: string;
    shifts?: Array<{ openTime: string; closeTime: string }>;
  }>;
  emergencyPhone?: string | null;
  whatsappDisplayPhone?: string | null;
  whatsappPhoneNumberId?: string | null;
  whatsappBusinessAccountId?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  country?: "IN";
  currency?: "INR";
  currencySymbol?: string;
  dateFormat?: "DD/MM/YYYY";
  timezone?: string;
  phoneCountryCode?: string;
  automation?: Partial<ClinicAutomation>;
}) {
  return apiRequest({ method: "PATCH", url: "/settings", data: body }, settingsSchema);
}

const clinicRazorpaySchema = z.object({
  connected: z.boolean(),
  keyId: z.string().nullable(),
  webhookConfigured: z.boolean(),
  webhookUrl: z.string(),
});

/** Owner connects/updates the clinic's own Razorpay so patient advances settle to the clinic. */
export function connectClinicRazorpay(body: {
  keyId: string;
  /** Omit when already connected and only updating the webhook secret. */
  keySecret?: string | null;
  webhookSecret?: string | null;
}) {
  return apiRequest({ method: "PUT", url: "/settings/razorpay", data: body }, clinicRazorpaySchema);
}

export function disconnectClinicRazorpay() {
  return apiRequest({ method: "DELETE", url: "/settings/razorpay" }, clinicRazorpaySchema);
}

/** Matches AUTOMATION_KEYS on the API: one switch per automatic WhatsApp message, plus the evening email. */
export const AUTOMATION_KEYS = [
  "bookingConfirmation",
  "reminderEvening",
  "reminderMorning",
  "turnAlert",
  "yourTurn",
  "delayNotice",
  "leaveNotice",
  "bookingCancelled",
  "chamberHandoff",
  "prescriptionSummary",
  "npsFeedback",
  "followUpRecall",
  "noShowRebook",
  "refillReminders",
  "chronicRecalls",
  "doseReminders",
  "paymentReminder",
  "paymentReceipt",
  "dailySummary",
  // Enterprise automations.
  "weeklyReport",
  "doctorBrief",
  "longWaitAlert",
] as const;

export type ClinicAutomation = Record<(typeof AUTOMATION_KEYS)[number], boolean>;

/** Dose reminders are an add-on the owner turns on; every other message is on unless switched off. */
const OFF_BY_DEFAULT = new Set<string>(["doseReminders"]);

export const automationSchema = z.object(
  Object.fromEntries(
    AUTOMATION_KEYS.map((key) => {
      const fallback = !OFF_BY_DEFAULT.has(key);
      return [key, z.boolean().catch(fallback).default(fallback)];
    }),
  ) as Record<
    (typeof AUTOMATION_KEYS)[number],
    z.ZodDefault<z.ZodCatch<z.ZodBoolean>>
  >,
);

const creditPackIdSchema = z.enum(["credits_1k", "credits_5k", "credits_20k"]);

const creditSummarySchema = z.object({
  month: z.string(),
  /** Sends from its own WhatsApp number: Meta bills the clinic, credits do not apply. */
  ownNumber: z.boolean().optional(),
  /** Own number: the Meta balance estimate from what the owner noted and the messages sent. */
  metaFunds: z
    .object({ addedInr: z.number(), spentInr: z.number(), leftInr: z.number(), addedAt: z.string(), blockedAt: z.string().nullable() })
    .nullable()
    .optional(),
  metaAlerts: z.object({ firstInr: z.number(), lastInr: z.number() }).optional(),
  allowance: z.number(),
  used: z.number(),
  planLeft: z.number(),
  extra: z.number(),
  extraUsed: z.number(),
  available: z.number(),
  blocked: z.number(),
  usage: z.record(z.string(), z.number()),
  ledger: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["purchase", "grant", "adjust"]),
      credits: z.number(),
      amountInr: z.number().nullable(),
      note: z.string().nullable(),
      by: z.string(),
      createdAt: z.string(),
    }),
  ),
  packs: z.array(z.object({ id: creditPackIdSchema, credits: z.number(), priceInr: z.number() })),
  marketingCredits: z.number().optional().catch(7),
  manualRateInr: z.number().optional().catch(0.35),
  onlinePaymentAvailable: z.boolean(),
});

export type CreditSummary = z.infer<typeof creditSummarySchema>;
export type CreditPackId = z.infer<typeof creditPackIdSchema>;

export const creditsQuery = queryOptions({
  queryKey: ["clinic-credits"],
  queryFn: () => apiRequest({ url: "/clinic/credits" }, creditSummarySchema),
  staleTime: 5 * 60_000,
});

export function createCreditPaymentLink(input: { packId: CreditPackId } | { credits: number }) {
  return apiRequest({ method: "POST", url: "/clinic/credits/payment-link", data: input }, z.object({ url: z.string() }));
}

const seatCountsSchema = z.object({ doctors: z.number(), reception: z.number(), collectors: z.number(), branches: z.number() });
const seatSummarySchema = z.object({
  kind: z.enum(["clinic", "lab", "dental_lab"]),
  plan: z.enum(["solo", "starter", "pro", "enterprise"]),
  months: z.union([z.literal(1), z.literal(12)]),
  kinds: z.array(z.enum(["doctors", "reception", "collectors", "branches"])),
  planSeats: seatCountsSchema,
  extraSeats: seatCountsSchema,
  bonusSeats: seatCountsSchema,
  total: seatCountsSchema,
  inUse: seatCountsSchema,
  prices: z.object({ doctor: z.number(), reception: z.number(), collector: z.number(), branch: z.number() }),
  planMonthly: z.number(),
  extrasMonthly: z.number(),
  renewal: z.number(),
  canBuy: z.boolean(),
  whyNot: z.string().nullable(),
});
export type SeatSummary = z.infer<typeof seatSummarySchema>;
export type SeatKind = SeatSummary["kinds"][number];

/** Settings → Plan → Extra seats (owner only). */
export const seatsQuery = queryOptions({
  queryKey: ["billing-seats"],
  queryFn: () => apiRequest({ url: "/billing/seats" }, seatSummarySchema),
});

/** Fewer seats apply at once; more return a payment link for the days left in the period. */
export function changeSeats(input: Partial<Record<SeatKind, number>>) {
  return apiRequest(
    { method: "PUT", url: "/billing/seats", data: input },
    z.object({ applied: z.boolean(), url: z.string().nullable(), summary: seatSummarySchema }),
  );
}

/** Own WhatsApp number: the owner notes the money they added in Meta. */
export function saveMetaFunds(addedInr: number) {
  return apiRequest({ method: "PUT", url: "/clinic/credits/meta-funds", data: { addedInr } }, creditSummarySchema);
}

export function createPlanPaymentLink(
  plan: "solo" | "starter" | "pro" | "enterprise",
  months: 1 | 12,
  /** "onboarding" brings the owner back to the signup plan step after paying. */
  returnTo?: "onboarding" | "login",
) {
  return apiRequest({ method: "POST", url: "/billing/payment-link", data: { plan, months, returnTo } }, z.object({ url: z.string() }));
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

const templateStatusRowSchema = z.object({
  name: z.string(),
  language: z.string(),
  category: z.string(),
  mustHave: z.boolean(),
  outreach: z.boolean(),
  trigger: z.string(),
  group: z.string().optional(),
  usedIn: z.string().optional(),
  body: z.string(),
  buttons: z.array(z.string()).default([]),
  sample: z.string(),
  metaBody: z.string().nullable(),
  outdated: z.boolean(),
  status: z.string(),
  metaId: z.string().nullable(),
  rejectedReason: z.string().nullable(),
  quality: z.string().nullable(),
  activeVersion: z.enum(["live", "next"]).default("live"),
  liveMetaName: z.string().optional(),
  liveStatus: z.string().optional(),
  nextMetaName: z.string().nullable().optional(),
  nextStatus: z.string().nullable().optional(),
  nextButtons: z.array(z.string()).default([]),
  nextSample: z.string().nullable().optional(),
  canActivateNext: z.boolean().default(false),
  hasNext: z.boolean().default(false),
});

const templatesListSchema = z.object({
  scope: z.enum(["shared", "clinic"]),
  clinicId: z.string().nullable(),
  clinicName: z.string().nullable(),
  wabaId: z.string().nullable(),
  connected: z.boolean(),
  connectionError: z.string().nullable(),
  templates: z.array(templateStatusRowSchema),
  outreachReady: z.boolean(),
  outreachFlagOn: z.boolean(),
  missingMustHave: z.number(),
  missingTotal: z.number(),
  needsAction: z.number(),
  /** Own number: when it went live (every template approved). */
  ownLineLiveAt: z.string().nullable().optional(),
});

const submitOneTemplateSchema = z.object({
  ok: z.literal(true),
  name: z.string(),
  status: z.string(),
  action: z.enum(["created", "updated", "unchanged"]),
  list: templatesListSchema,
});

const submitMissingTemplatesSchema = z.object({
  ok: z.literal(true),
  submitted: z.number(),
  skipped: z.number(),
  failed: z.number(),
  results: z.array(z.object({ name: z.string(), error: z.string().nullable() })),
  list: templatesListSchema,
});

export type ClinicWhatsAppTemplatesList = z.infer<typeof templatesListSchema>;
export type ClinicWhatsAppTemplateRow = z.infer<typeof templateStatusRowSchema>;

export const clinicWhatsAppTemplatesQuery = queryOptions({
  queryKey: ["clinic-whatsapp-templates"],
  queryFn: () => apiRequest({ url: "/clinic/whatsapp/templates" }, templatesListSchema),
});

export function submitClinicWhatsAppTemplate(name: string) {
  return apiRequest({ method: "POST", url: "/clinic/whatsapp/templates/submit", data: { name } }, submitOneTemplateSchema);
}

export function submitClinicMissingWhatsAppTemplates(input?: { names?: string[]; mustHaveOnly?: boolean }) {
  return apiRequest(
    { method: "POST", url: "/clinic/whatsapp/templates/submit-missing", data: input ?? {} },
    submitMissingTemplatesSchema,
  );
}

const whatsAppCheckSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
  displayPhone: z.string().nullable(),
  verifiedName: z.string().nullable(),
  nameStatus: z.string().nullable(),
  qualityRating: z.string().nullable(),
});
export type WhatsAppCheck = z.infer<typeof whatsAppCheckSchema>;

/** Asks Meta (through the API) whether ClinicTurn can send from this Phone Number ID, in this account. */
export function checkWhatsAppConnection(phoneNumberId: string, businessAccountId?: string) {
  return apiRequest(
    { method: "POST", url: "/settings/whatsapp/check", data: { phoneNumberId, ...(businessAccountId ? { businessAccountId } : {}) } },
    whatsAppCheckSchema,
  );
}
