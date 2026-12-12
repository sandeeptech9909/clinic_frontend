import { api, apiRequest } from "@/api/client";
import { z } from "zod";

const summarySchema = z.object({
  total: z.number(),
  done: z.number(),
  noShow: z.number(),
  cancelled: z.number(),
  whatsapp: z.number(),
  walkIns: z.number(),
  collected: z.number(),
  newPatients: z.number(),
  web: z.number().catch(0),
  returningPatients: z.number().catch(0),
  busiestDay: z.object({ date: z.string(), visits: z.number() }).nullable(),
  doctors: z.array(z.object({ name: z.string(), seen: z.number(), collected: z.number().catch(0), visits: z.number().catch(0) })),
  days: z.array(z.object({ date: z.string(), visits: z.number(), done: z.number(), collected: z.number() })).catch([]),
  paymentModes: z.object({ cash: z.number(), upi: z.number(), card: z.number(), other: z.number() }).catch({ cash: 0, upi: 0, card: 0, other: 0 }),
  pending: z.object({ count: z.number(), amount: z.number() }).catch({ count: 0, amount: 0 }),
  peakHours: z.array(z.object({ hour: z.number(), arrivals: z.number() })).catch([]),
  avgWaitMinutes: z.number().nullable().catch(null),
  avgConsultMinutes: z.number().nullable().catch(null),
});
export type ReportSummary = z.infer<typeof summarySchema>;

export function reportSummaryQuery(from: string, to: string, enabled: boolean) {
  return {
    queryKey: ["report-summary", from, to] as const,
    enabled,
    queryFn: () => apiRequest({ url: "/reports/summary", params: { from, to } }, summarySchema),
  };
}

/** Downloads every visit in the range as a CSV file (Enterprise owner). */
export async function downloadVisitsCsv(from: string, to: string, filename: string) {
  const response = await api.get<Blob>("/reports/visits.csv", { params: { from, to }, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** GST invoice + credit note register CSV (Enterprise owner). */
export async function downloadInvoicesCsv(from: string, to: string, filename: string) {
  const response = await api.get<Blob>("/reports/invoices.csv", { params: { from, to }, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const doctorPayoutsSchema = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(["clinic", "lab", "dental_lab"]).optional().catch(undefined),
  doctors: z.array(
    z.object({
      doctorId: z.string(),
      doctorName: z.string(),
      sharePercent: z.number().nullable(),
      shareConfigured: z.boolean().optional().catch(undefined),
      grossInr: z.number(),
      doctorShareInr: z.number(),
      alreadyPaidInr: z.number(),
      balanceInr: z.number(),
    }),
  ),
  history: z.array(
    z.object({
      id: z.string(),
      doctorId: z.string(),
      doctorName: z.string(),
      fromDate: z.string(),
      toDate: z.string(),
      grossInr: z.number(),
      sharePercent: z.number(),
      doctorShareInr: z.number(),
      amountPaidInr: z.number(),
      note: z.string().nullable(),
      paidAt: z.string(),
    }),
  ),
  totals: z.object({
    grossInr: z.number(),
    doctorShareInr: z.number(),
    alreadyPaidInr: z.number(),
    balanceInr: z.number(),
  }),
});

export type DoctorPayouts = z.infer<typeof doctorPayoutsSchema>;

export function doctorPayoutsQuery(from: string, to: string, enabled: boolean) {
  return {
    queryKey: ["doctor-payouts", from, to] as const,
    enabled,
    queryFn: () => apiRequest({ url: "/reports/doctor-payouts", params: { from, to } }, doctorPayoutsSchema),
  };
}

export function markDoctorPayoutPaid(body: {
  doctorId: string;
  from: string;
  to: string;
  amountInr?: number | null;
  note?: string | null;
}) {
  return apiRequest(
    { method: "POST", url: "/reports/doctor-payouts/mark-paid", data: body },
    z.object({
      ok: z.literal(true),
      payout: z
        .object({
          id: z.string(),
          doctorId: z.string(),
          fromDate: z.string(),
          toDate: z.string(),
          amountPaidInr: z.number(),
          paidAt: z.string(),
        })
        .nullable(),
    }),
  );
}
