import { api, apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

/** The dental lab's desk (/dental-lab). A product of its own: nothing here is shared with a clinic. Same shapes as the API. */

export const CASE_STATUSES = ["placed", "received", "in_progress", "trial", "dispatched", "delivered", "rework", "cancelled"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  placed: "Order placed",
  received: "Received at lab",
  in_progress: "In progress",
  trial: "Ready for trial",
  dispatched: "Dispatched",
  delivered: "Delivered",
  rework: "Sent back for rework",
  cancelled: "Cancelled",
};

export const PAYMENT_MODES = ["cash", "upi", "bank", "cheque", "other"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

const status = z.enum(CASE_STATUSES).catch("placed");

const caseSchema = z.object({
  id: z.string(),
  labId: z.string(),
  clientId: z.string(),
  caseNo: z.number(),
  patientName: z.string(),
  patientAge: z.number().nullable().catch(null),
  patientGender: z.enum(["male", "female", "other"]).nullable().catch(null),
  doctorName: z.string().nullable(),
  rateId: z.string().nullable(),
  workName: z.string(),
  material: z.string().nullable(),
  teeth: z.array(z.number()).catch([]),
  arch: z.enum(["upper", "lower", "both"]).nullable().catch(null),
  shade: z.string().nullable(),
  units: z.number(),
  dueDate: z.string().nullable(),
  urgent: z.boolean().catch(false),
  notes: z.string().nullable(),
  status,
  timeline: z.array(z.object({ status, at: z.string(), byName: z.string(), note: z.string().nullable() })).catch([]),
  files: z.array(z.object({ id: z.string(), fileName: z.string(), contentType: z.string(), size: z.number(), uploadedAt: z.string() })).catch([]),
  invoiceId: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  remakeOf: z
    .object({ type: z.enum(["remake", "warranty", "exchange"]).optional().catch("remake"), caseId: z.string(), caseNo: z.number(), reason: z.string(), fault: z.enum(["lab", "clinic", "other"]), chargeable: z.boolean() })
    .nullable()
    .optional()
    .catch(null),
  remadeAs: z.array(z.number()).optional().catch([]),
  warrantyMonths: z.number().nullable().optional().catch(null),
  warranty: z.object({ months: z.number().nullable(), until: z.string().nullable(), active: z.boolean() }).optional().catch(undefined),
  invoiceNo: z.string().nullable().optional(),
  enteredOn: z.string().optional(),
  deliveredOn: z.string().nullable().optional(),
  createdAt: z.string(),
  nextSteps: z.array(status).catch([]),
  clientName: z.string().optional(),
  labName: z.string().optional(),
  notified: z.enum(["whatsapp", "email", "none"]).optional().catch(undefined),
});
export type DentalCase = z.infer<typeof caseSchema>;

const invoiceSchema = z.object({
  id: z.string(),
  labId: z.string(),
  clientId: z.string(),
  invoiceNo: z.string(),
  invoiceDate: z.string(),
  dueDate: z.string().nullable(),
  items: z.array(
    z.object({
      caseId: z.string().nullable(),
      caseNo: z.number().nullable(),
      service: z.string(),
      details: z.string().nullable(),
      deliveryDate: z.string().nullable(),
      units: z.number(),
      rate: z.number(),
      amount: z.number(),
    }),
  ),
  subtotal: z.number(),
  discount: z.number(),
  gstRate: z.number(),
  gstMode: z.enum(["intra", "inter"]),
  cgst: z.number(),
  sgst: z.number(),
  igst: z.number(),
  total: z.number(),
  payments: z.array(z.object({ id: z.string(), date: z.string(), amount: z.number(), mode: z.string(), ref: z.string().nullable(), recordedBy: z.string(), recordedByName: z.string() })).catch([]),
  paid: z.number(),
  balance: z.number(),
  status: z.enum(["draft", "sent", "partially_paid", "paid", "cancelled"]),
  notes: z.string().nullable(),
  sentAt: z.string().nullable(),
  reminderCount: z.number().optional(),
  lastRemindedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  clientName: z.string().optional(),
  labName: z.string().optional(),
  notified: z.enum(["whatsapp", "email", "none"]).optional().catch(undefined),
});
export type DentalInvoice = z.infer<typeof invoiceSchema>;

const clientSchema = z.object({
  id: z.string(),
  name: z.string(),
  doctorName: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  address: z.string().nullable(),
  rateOverrides: z.record(z.string(), z.number()).catch({}),
  active: z.boolean(),
});
export type DentalClient = z.infer<typeof clientSchema>;

const unit = z.enum(["tooth", "arch", "set", "piece"]).catch("tooth");
const rateSchema = z.object({ id: z.string(), name: z.string(), material: z.string().nullable(), unit, rate: z.number(), active: z.boolean().catch(true), warrantyMonths: z.number().nullable().optional().catch(null) });
export type DentalRate = z.infer<typeof rateSchema>;

export type CaseInput = {
  patientName: string;
  patientAge?: number | null;
  patientGender?: "male" | "female" | "other" | null;
  doctorName?: string | null;
  rateId?: string | null;
  workName?: string | null;
  material?: string | null;
  teeth: number[];
  arch?: "upper" | "lower" | "both" | null;
  shade?: string | null;
  units?: number | null;
  dueDate?: string | null;
  urgent?: boolean;
  notes?: string | null;
};

export type PaymentInput = { amount: number; date?: string | null; mode: PaymentMode; ref?: string | null };

// ——— Lab desk ———

export const labOverviewQuery = queryOptions({
  queryKey: ["dental-lab", "overview"],
  queryFn: () =>
    apiRequest(
      { url: "/dental-lab/overview" },
      z.object({
        lab: z.object({ id: z.string(), name: z.string(), whatsappLive: z.boolean(), gstin: z.string().nullable().catch(null), upi: z.string().nullable().catch(null) }),
        deliveredThisMonth: z.number(),
        openCases: z.number(),
        dueToday: z.number(),
        readyToBill: z.number(),
        outstanding: z.number(),
        clients: z.number(),
      }),
    ),
});

const revenueSchema = z.object({
  today: z.string(),
  totals: z.object({
    billed: z.number(),
    collected: z.number(),
    outstanding: z.number(),
    gst: z.number(),
    thisMonthBilled: z.number(),
    thisMonthCollected: z.number(),
    lastMonthBilled: z.number(),
    unbilledCases: z.number(),
  }),
  monthly: z.array(z.object({ month: z.string(), billed: z.number(), gst: z.number(), collected: z.number(), invoices: z.number(), cases: z.number() })),
  ageing: z.object({ current: z.number(), days1to30: z.number(), days31to60: z.number(), over60: z.number() }),
  clients: z.array(z.object({ clientId: z.string(), name: z.string(), billed: z.number(), paid: z.number(), outstanding: z.number(), overdue: z.number(), invoices: z.number() })),
  works: z.array(z.object({ work: z.string(), units: z.number(), amount: z.number() })),
  delivery: z.object({ delivered: z.number(), averageDays: z.number().nullable(), late: z.number(), onTimePercent: z.number().nullable() }),
  remakes: z
    .object({
      total: z.number(),
      percent: z.number().nullable(),
      byFault: z.object({ lab: z.number(), clinic: z.number(), other: z.number() }),
      freeValue: z.number(),
      reasons: z.array(z.object({ name: z.string(), count: z.number() })),
      works: z.array(z.object({ name: z.string(), count: z.number() })),
      clinics: z.array(z.object({ name: z.string(), count: z.number() })),
      recent: z.array(
        z.object({ id: z.string(), caseNo: z.number(), of: z.number(), clinic: z.string(), patient: z.string(), work: z.string(), reason: z.string(), fault: z.enum(["lab", "clinic", "other"]), chargeable: z.boolean(), date: z.string() }),
      ),
    })
    .optional(),
});
export type LabRevenue = z.infer<typeof revenueSchema>;

/** The owner's money view: billed and collected by month, who owes, best work, delivery speed. */
export function labRevenueQuery(months: number) {
  return queryOptions({
    queryKey: ["dental-lab", "revenue", months],
    queryFn: () => apiRequest({ url: `/dental-lab/revenue?months=${months}` }, revenueSchema),
  });
}

export const labClientsQuery = queryOptions({
  queryKey: ["dental-lab", "clients"],
  queryFn: () => apiRequest({ url: "/dental-lab/clients" }, z.object({ clients: z.array(clientSchema) })),
});

export function saveLabClient(clientId: string | null, body: Partial<Omit<DentalClient, "id" | "clinicId">>) {
  return apiRequest(clientId ? { method: "PUT", url: `/dental-lab/clients/${clientId}`, data: body } : { method: "POST", url: "/dental-lab/clients", data: body }, clientSchema);
}

export const labRatesQuery = queryOptions({
  queryKey: ["dental-lab", "rates"],
  queryFn: () => apiRequest({ url: "/dental-lab/rates" }, z.object({ rates: z.array(rateSchema) })),
});

export function saveLabRate(rateId: string | null, body: Omit<DentalRate, "id" | "active"> & { active?: boolean }) {
  return apiRequest(rateId ? { method: "PUT", url: `/dental-lab/rates/${rateId}`, data: body } : { method: "POST", url: "/dental-lab/rates", data: body }, rateSchema);
}

export function labCasesQuery(filter: { status?: CaseStatus; clientId?: string; uninvoiced?: boolean } = {}) {
  return queryOptions({
    queryKey: ["dental-lab", "cases", filter],
    queryFn: () =>
      apiRequest(
        { url: "/dental-lab/cases", params: { status: filter.status, clientId: filter.clientId, uninvoiced: filter.uninvoiced ? "1" : undefined } },
        z.object({ cases: z.array(caseSchema) }),
      ),
  });
}

export function labCaseQuery(caseId: string) {
  return queryOptions({ queryKey: ["dental-lab", "case", caseId], queryFn: () => apiRequest({ url: `/dental-lab/cases/${caseId}` }, caseSchema) });
}

export function addLabCase(body: CaseInput & { clientId: string }) {
  return apiRequest({ method: "POST", url: "/dental-lab/cases", data: body }, caseSchema);
}

export function setCaseStatus(caseId: string, next: CaseStatus, note: string | null) {
  return apiRequest({ method: "POST", url: `/dental-lab/cases/${caseId}/status`, data: { status: next, note } }, caseSchema);
}

export const labInvoicesQuery = queryOptions({
  queryKey: ["dental-lab", "invoices"],
  queryFn: () => apiRequest({ url: "/dental-lab/invoices" }, z.object({ invoices: z.array(invoiceSchema) })),
});

export function labInvoiceQuery(invoiceId: string) {
  return queryOptions({ queryKey: ["dental-lab", "invoice", invoiceId], queryFn: () => apiRequest({ url: `/dental-lab/invoices/${invoiceId}` }, invoiceSchema) });
}

export type InvoiceInput = {
  clientId: string;
  caseIds: string[];
  extraItems?: Array<{ service: string; details?: string | null; units: number; rate: number }>;
  invoiceDate?: string | null;
  dueDate?: string | null;
  discount?: number;
  gstRate?: number;
  gstMode?: "intra" | "inter";
  notes?: string | null;
  send?: boolean;
};

export function createLabInvoice(body: InvoiceInput) {
  return apiRequest({ method: "POST", url: "/dental-lab/invoices", data: body }, invoiceSchema);
}

export function sendLabInvoice(invoiceId: string) {
  return apiRequest({ method: "POST", url: `/dental-lab/invoices/${invoiceId}/send` }, invoiceSchema);
}

/** Remind the clinic of an unpaid invoice now (WhatsApp from the lab's number, else email). */
export function remindLabInvoice(invoiceId: string) {
  return apiRequest({ method: "POST", url: `/dental-lab/invoices/${invoiceId}/remind` }, invoiceSchema);
}

/** A clinic's statement for a period, opened or downloaded as a PDF. */
export function clientStatementPdf(clientId: string, from: string, to: string, download = false) {
  return labPdf(`/dental-lab/clients/${clientId}/statement`, { params: { from, to }, download });
}

export function recordLabPayment(invoiceId: string, body: PaymentInput) {
  return apiRequest({ method: "POST", url: `/dental-lab/invoices/${invoiceId}/payments`, data: body }, invoiceSchema);
}

export function cancelLabInvoice(invoiceId: string) {
  return apiRequest({ method: "POST", url: `/dental-lab/invoices/${invoiceId}/cancel` }, invoiceSchema);
}

// ——— Files and PDFs ———

export function uploadCaseFile(caseId: string, file: { fileName: string; data: string }) {
  return apiRequest({ method: "POST", url: `/dental-lab/cases/${caseId}/files`, data: file }, z.object({ id: z.string(), fileName: z.string() }));
}

export type RemakeType = "remake" | "warranty" | "exchange";
export type RemakeInput = { type?: RemakeType; reason: string; fault: "lab" | "clinic" | "other"; chargeable?: boolean; rateId?: string | null; dueDate?: string | null; urgent?: boolean; notes?: string | null };

export type CaseSearch = { q?: string; clientId?: string; tooth?: number; material?: string; from?: string; to?: string; on?: "entered" | "delivered"; warranty?: "active" | "ended"; claims?: boolean };

/** Find any work the lab made: patient, work, material, tooth, clinic, dates, warranty. */
export function labCaseSearchQuery(filter: CaseSearch) {
  return queryOptions({
    queryKey: ["dental-lab", "search", filter],
    queryFn: () =>
      apiRequest(
        { url: "/dental-lab/cases/search", params: { ...filter, claims: filter.claims ? "1" : undefined } },
        z.object({ cases: z.array(caseSchema), total: z.number(), capped: z.boolean() }),
      ),
  });
}

/** Everything with one clinic in a period: cases, billing, payments, remakes and warranty. */
export function clientReportPdf(clientId: string, from: string, to: string, download = false) {
  return labPdf(`/dental-lab/clients/${clientId}/report`, { params: { from, to }, download });
}

export function duesReportPdf(download = false) {
  return labPdf("/dental-lab/reports/dues", { download });
}

export function revenueReportPdf(months: number, download = false) {
  return labPdf("/dental-lab/reports/revenue", { params: { months }, download });
}

/** Make the work again: a new case linked to this one. */
export function remakeLabCase(caseId: string, body: RemakeInput) {
  return apiRequest({ method: "POST", url: `/dental-lab/cases/${caseId}/remake`, data: body }, caseSchema);
}

/** The printable case slip, opened (to print) or downloaded. */
export function caseSlipPdf(caseId: string, download = false) {
  return labPdf(`/dental-lab/cases/${caseId}/slip`, { download });
}

export async function openCaseFile(caseId: string, fileId: string) {
  const response = await api.get<Blob>(`/dental-lab/cases/${caseId}/files/${fileId}`, { responseType: "blob" });
  window.open(URL.createObjectURL(response.data), "_blank", "noopener");
}

export function invoicePdf(invoiceId: string, download = false) {
  return labPdf(`/dental-lab/invoices/${invoiceId}/pdf`, { download });
}

/**
 * A PDF from the lab's desk: opened in a new tab (to view or print) or saved as a file with the
 * name the server gives it. The tab is opened before the request, so it is not blocked as a popup.
 */
export async function labPdf(path: string, options: { params?: Record<string, string | number>; download?: boolean } = {}) {
  const tab = options.download ? null : window.open("", "_blank");
  try {
    const response = await api.get<Blob>(path, { params: options.params, responseType: "blob" });
    const url = URL.createObjectURL(response.data);
    if (options.download) {
      const disposition = String(response.headers["content-disposition"] ?? "");
      const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "document.pdf";
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener");
  } catch (error) {
    tab?.close();
    throw error;
  }
}

/** Read a picked file as base64 (no data: prefix), for the upload body. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// ——— The lab's setup: materials and how its invoice looks ———

const invoiceStyleSchema = z.object({
  accent: z.string(),
  layout: z.enum(["left", "center"]),
  tagline: z.string().nullable(),
  bankDetails: z.string().nullable(),
  terms: z.string().nullable(),
  signatory: z.string().nullable(),
  autoReminders: z.boolean().default(false),
});
export type LabInvoiceStyle = z.infer<typeof invoiceStyleSchema>;

const profileSchema = z.object({
  materials: z.array(z.string()),
  suggestedMaterials: z.array(z.string()),
  invoice: invoiceStyleSchema,
  automation: z.object({ dailyDigest: z.boolean(), weeklyDues: z.boolean(), monthlyDrafts: z.boolean() }).catch({ dailyDigest: false, weeklyDues: false, monthlyDrafts: false }),
  logoUrl: z.string().nullable(),
});

export type LabAutomation = z.infer<typeof profileSchema>["automation"];

export function saveLabAutomation(body: Partial<LabAutomation>) {
  return apiRequest({ method: "PUT", url: "/dental-lab/profile/automation", data: body }, z.object({ dailyDigest: z.boolean(), weeklyDues: z.boolean(), monthlyDrafts: z.boolean() }));
}

export const labProfileQuery = queryOptions({
  queryKey: ["dental-lab", "profile"],
  queryFn: () => apiRequest({ url: "/dental-lab/profile" }, profileSchema),
});

export function saveLabMaterials(materials: string[]) {
  return apiRequest({ method: "PUT", url: "/dental-lab/profile/materials", data: { materials } }, profileSchema);
}

export function saveLabInvoiceStyle(style: LabInvoiceStyle) {
  return apiRequest({ method: "PUT", url: "/dental-lab/profile/invoice", data: style }, profileSchema);
}

/** A sample invoice in this style (saved or not yet), opened in a new tab. */
export async function openInvoicePreview(style?: LabInvoiceStyle) {
  // Open the tab first: a tab opened after an await is often blocked as a popup.
  const tab = window.open("", "_blank");
  try {
    const response = await api.post<Blob>("/dental-lab/profile/invoice/preview", style ?? {}, { responseType: "blob" });
    const url = URL.createObjectURL(response.data);
    if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener");
  } catch (error) {
    tab?.close();
    throw error;
  }
}
