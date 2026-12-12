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
  /** A package: the ids of the tests inside it. */
  includes: z.array(z.string()).catch([]),
});
export type LabTest = z.infer<typeof testSchema>;

export type LabTestInput = Omit<LabTest, "id" | "active" | "includes"> & { active?: boolean; includes?: string[] };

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
    tests: z.array(z.object({ id: z.string(), name: z.string(), price: z.number(), includes: z.array(z.string()).optional() })),
    total: z.number(),
    subtotal: z.number().catch(0),
    homeCharge: z.number().catch(0),
    discount: z.object({ amount: z.number(), reason: z.string(), by: z.string() }).nullable().catch(null),
    referredBy: z.object({ name: z.string(), phone: z.string().nullable() }).nullable().catch(null),
    paidTo: z.object({ staffId: z.string(), name: z.string() }).nullable().catch(null),
    collection: z.enum(["lab", "home"]),
    address: z.object({ line: z.string(), pincode: z.string(), landmark: z.string().nullable() }).nullable(),
    fastingHours: z.number().catch(0),
    sampleStatus,
    collectedAt: z.string().nullable(),
    reportReadyAt: z.string().nullable(),
    reportId: z.string().nullable(),
    assignedTo: z.object({ staffId: z.string(), name: z.string() }).nullable().optional().catch(null),
    onTheWayAt: z.string().nullable().optional().catch(null),
    reachedAt: z.string().nullable().optional().catch(null),
    handedOverAt: z.string().nullable().optional().catch(null),
    cashHandedOverAt: z.string().nullable().optional().catch(null),
  }),
});
export type LabVisit = z.infer<typeof visitSchema>;

/** A collector's visit: its own, so it comes with the full phone number to call. */
const myVisitSchema = visitSchema.omit({ phoneMasked: true }).extend({ phone: z.string().nullable() });
export type MyLabVisit = z.infer<typeof myVisitSchema>;

export function myLabVisitsQuery(date: string) {
  return queryOptions({
    queryKey: ["lab-my-visits", date],
    queryFn: () => apiRequest({ url: "/lab/my-visits", params: { date } }, z.object({ visits: z.array(myVisitSchema) })).then((data) => data.visits),
    refetchInterval: 30_000,
  });
}

/** Money taken for a lab visit. A collector takes cash or UPI at the door. */
export function markLabPaid(appointmentId: string, mode: "cash" | "upi" | "card") {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/paid`, data: { mode } }, z.object({ ok: z.literal(true), total: z.number() }));
}

export function giveLabDiscount(appointmentId: string, amount: number, reason: string) {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/discount`, data: { amount, reason } }, z.object({ ok: z.literal(true), total: z.number() }));
}

export function setLabReferral(appointmentId: string, name: string, phone: string | null) {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/referral`, data: { name, phone } }, z.object({ ok: z.literal(true) }));
}

const referralsSchema = z.object({
  month: z.string(),
  patients: z.number(),
  business: z.number(),
  doctors: z.array(z.object({ name: z.string(), phone: z.string().nullable(), patients: z.number(), business: z.number(), paid: z.number(), lastVisit: z.string() })),
});
export type LabReferrals = z.infer<typeof referralsSchema>;

export function labReferralsQuery(month: string) {
  return queryOptions({
    queryKey: ["lab-referrals", month],
    queryFn: () => apiRequest({ url: "/lab/referrals", params: { month } }, referralsSchema),
  });
}

const settingsSchema = z.object({
  homeCharge: z.number(),
  freeAbove: z.number().nullable(),
  blockReportUntilPaid: z.boolean().catch(false),
});
export type LabSettings = z.infer<typeof settingsSchema>;

export const labSettingsQuery = queryOptions({
  queryKey: ["lab-settings"],
  queryFn: () => apiRequest({ url: "/lab/settings" }, settingsSchema),
  staleTime: 5 * 60_000,
});

export function saveLabSettings(input: LabSettings) {
  return apiRequest({ method: "PUT", url: "/lab/settings", data: input }, settingsSchema);
}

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

/** The collector is at the patient's door. */
export function markReached(appointmentId: string) {
  return apiRequest({ method: "POST", url: `/lab/visits/${appointmentId}/reached` }, z.object({ ok: z.literal(true) }));
}

const fieldStop = z.object({ appointmentId: z.string(), patientName: z.string(), area: z.string(), timeSlot: z.string().nullable() });
const fieldSchema = z.object({
  people: z.array(
    z.object({
      staffId: z.string(),
      name: z.string(),
      role: z.string(),
      state: z.enum(["at_patient", "on_the_way", "returning", "at_lab"]),
      since: z.string().nullable(),
      current: fieldStop.nullable(),
      next: z.array(fieldStop),
      assigned: z.number(),
      collected: z.number(),
      samplesWithThem: z.number(),
      cashWithThem: z.number(),
    }),
  ),
  unassigned: z.number(),
  homeVisits: z.number(),
});
export type LabField = z.infer<typeof fieldSchema>;

/** Where the lab's people are today: at the lab, on the way, at a patient's home, or coming back. */
export function labFieldQuery(date: string) {
  return queryOptions({
    queryKey: ["lab-field", date],
    queryFn: () => apiRequest({ url: "/lab/field", params: { date } }, fieldSchema),
    refetchInterval: 20_000,
  });
}

/** Samples and cash handed in at the lab: a collector's own, or anyone's when the desk takes them in. */
export function labHandover(date: string, staffId?: string) {
  return apiRequest({ method: "POST", url: "/lab/handover", data: { date, staffId: staffId ?? null } }, z.object({ ok: z.literal(true), samples: z.number(), cash: z.number() }));
}

/** The visit's test order slip (PDF, in the lab's letterhead), opened in a new tab to print. */
export async function openLabOrderSlip(appointmentId: string) {
  const { api } = await import("@/api/client");
  const tab = window.open("", "_blank");
  try {
    const response = await api.get<Blob>(`/lab/visits/${appointmentId}/slip`, { responseType: "blob" });
    const url = URL.createObjectURL(response.data);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
