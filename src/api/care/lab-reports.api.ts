import { api, apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

/** Lab reports on a patient's file; with the AI add-on, read into values. */
const valueSchema = z.object({ test: z.string(), value: z.string(), unit: z.string().nullable(), range: z.string().nullable(), flag: z.enum(["high", "low", "normal", "unknown"]) });
export type LabValue = z.infer<typeof valueSchema>;

const reportSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number(),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
  status: z.enum(["stored", "read", "failed"]),
  reportDate: z.string().nullable(),
  labName: z.string().nullable(),
  results: z.array(valueSchema),
});
export type LabReport = z.infer<typeof reportSchema>;

export const labReportsKey = (patientId: string) => ["lab-reports", patientId] as const;

export function labReportsQuery(patientId: string) {
  return queryOptions({
    queryKey: labReportsKey(patientId),
    queryFn: () => apiRequest({ url: `/patients/${patientId}/lab-reports` }, z.object({ aiReady: z.boolean(), reports: z.array(reportSchema) })),
    staleTime: 30_000,
  });
}

export const LAB_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_LAB_FILE_BYTES = 5 * 1024 * 1024;

export async function toBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

export async function uploadLabReport(patientId: string, file: File) {
  return apiRequest(
    { url: `/patients/${patientId}/lab-reports`, method: "POST", data: { fileName: file.name, mimeType: file.type, dataBase64: await toBase64(file) }, timeout: 90_000 },
    reportSchema,
  );
}

export function readLabReport(patientId: string, reportId: string) {
  return apiRequest({ url: `/patients/${patientId}/lab-reports/${reportId}/read`, method: "POST", timeout: 90_000 }, reportSchema);
}

export function deleteLabReport(patientId: string, reportId: string) {
  return apiRequest({ url: `/patients/${patientId}/lab-reports/${reportId}`, method: "DELETE" }, z.object({ ok: z.literal(true) }));
}

/** Opens the original file in a new tab (signed-in request; the file is never on a public link). */
export async function openLabReportFile(patientId: string, reportId: string) {
  const tab = window.open("", "_blank");
  const response = await api.get<Blob>(`/patients/${patientId}/lab-reports/${reportId}/file`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  if (tab) tab.location.href = url;
  else window.location.assign(url);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
