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
  busiestDay: z.object({ date: z.string(), visits: z.number() }).nullable(),
  doctors: z.array(z.object({ name: z.string(), seen: z.number() })),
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
