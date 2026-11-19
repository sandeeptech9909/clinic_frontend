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
