import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const SAMPLE_TYPES = ["blood", "urine", "stool", "swab", "other"] as const;
export type SampleType = (typeof SAMPLE_TYPES)[number];

const testSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  sampleType: z.enum(SAMPLE_TYPES).catch("other"),
  fastingHours: z.number().catch(0),
  reportTime: z.string().catch(""),
  homeCollection: z.boolean().catch(true),
  active: z.boolean().catch(true),
});
export type LabTest = z.infer<typeof testSchema>;

export type LabTestInput = Omit<LabTest, "id" | "active"> & { active?: boolean };

const sampleStatus = z.enum(["booked", "collected", "processing", "ready"]);
export type SampleStatus = z.infer<typeof sampleStatus>;

const visitSchema = z.object({
  id: z.string(),
  tokenNo: z.number(),
  status: z.string(),
  timeSlot: z.string().nullable(),
  patientName: z.string(),
  phoneMasked: z.string().nullable(),
  age: z.number().nullable().catch(null),
  gender: z.string().nullable().catch(null),
  paymentStatus: z.string().catch("pending"),
  paymentMode: z.string().nullable().catch(null),
  total: z.number().catch(0),
  lab: z.object({
    tests: z.array(z.object({ id: z.string(), name: z.string(), price: z.number() })),
    total: z.number(),
    collection: z.enum(["lab", "home"]),
    address: z.object({ line: z.string(), pincode: z.string(), landmark: z.string().nullable() }).nullable(),
    fastingHours: z.number().catch(0),
    sampleStatus,
    collectedAt: z.string().nullable(),
    reportReadyAt: z.string().nullable(),
    reportId: z.string().nullable(),
    assignedTo: z.object({ staffId: z.string(), name: z.string() }).nullable().optional().catch(null),
    onTheWayAt: z.string().nullable().optional().catch(null),
  }),
});
export type LabVisit = z.infer<typeof visitSchema>;

export const labTestsQuery = queryOptions({
  queryKey: ["lab-tests"],
  queryFn: () => apiRequest({ url: "/lab/tests" }, z.object({ tests: z.array(testSchema) })).then((data) => data.tests),
  staleTime: 5 * 60_000,
});

export function labVisitsQuery(date: string) {
  return queryOptions({
    queryKey: ["lab-visits", date],
    queryFn: () => apiRequest({ url: "/lab/visits", params: { date } }, z.object({ visits: z.array(visitSchema) })).then((data) => data.visits),
    // New web bookings arrive while the desk is open.
    refetchInterval: 30_000,
  });
}

export const labTeamQuery = queryOptions({
  queryKey: ["lab-team"],
  queryFn: () => apiRequest({ url: "/lab/team" }, z.object({ team: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() })) })).then((data) => data.team),
  staleTime: 5 * 60_000,
});

/** Sends a team member for a home collection, or clears it with null. */
export function assignCollector(appointmentId: string, staffId: string | null) {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/assign`, data: { staffId } }, z.object({ ok: z.literal(true) }));
}

/** The collector sets out; the patient is told on WhatsApp. */
export function markOnTheWay(appointmentId: string) {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/on-the-way` }, z.object({ ok: z.literal(true), alreadySent: z.boolean() }));
}

export function addLabTest(input: LabTestInput) {
  return apiRequest({ method: "POST", url: "/lab/tests", data: input }, testSchema);
}

export function updateLabTest(id: string, input: LabTestInput) {
  return apiRequest({ method: "PUT", url: `/lab/tests/${id}`, data: input }, testSchema);
}

export function setSampleStatus(appointmentId: string, sampleStatus: "collected" | "processing") {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/status`, data: { sampleStatus } }, z.object({ ok: z.literal(true) }));
}

/** Reads a PDF the lab picked and uploads it; the patient gets the report link on WhatsApp. */
export async function uploadLabReport(appointmentId: string, file: File) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });
  return apiRequest(
    { method: "POST", url: `/lab/visits/${appointmentId}/report`, data: { fileName: file.name, data }, timeout: 60_000 },
    z.object({ ok: z.literal(true), reportId: z.string() }),
  );
}
