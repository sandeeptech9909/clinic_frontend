"use client";

import { ApiError } from "@/api/client";
import {
  fileToBase64,
  openCaseFile,
  STATUS_LABEL,
  uploadCaseFile,
  type CaseInput,
  type CaseStatus,
  type DentalCase,
  type DentalInvoice,
  type DentalRate,
} from "@/api/dental-lab/dental-lab.api";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { Paperclip } from "lucide-react";
import { useState, type ReactNode } from "react";

export const inr = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** A date ("2026-12-12") as is, or a moment (an ISO timestamp) on the India calendar. */
export function formatDay(iso: string | null | undefined) {
  if (!iso) return "-";
  const options = { day: "numeric", month: "short", year: "numeric" } as const;
  if (iso.length > 10) return new Date(iso).toLocaleDateString("en-IN", { ...options, timeZone: "Asia/Kolkata" });
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
}

const STATUS_TONE: Record<CaseStatus, string> = {
  placed: "border-primary/30 bg-primary/10 text-primary",
  received: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  in_progress: "border-warning/30 bg-warning/10 text-warning",
  trial: "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
  dispatched: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  delivered: "border-success/30 bg-success/10 text-success",
  rework: "border-destructive/30 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-muted text-muted-foreground",
};

export function StatusPill({ status }: { status: CaseStatus }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold", STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>;
}

/** FDI quadrants as a dentist reads them: upper right, upper left / lower right, lower left. */
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

export function ToothPicker({ value, onChange }: { value: number[]; onChange: (teeth: number[]) => void }) {
  const toggle = (tooth: number) => onChange(value.includes(tooth) ? value.filter((t) => t !== tooth) : [...value, tooth].sort((a, b) => a - b));
  const row = (teeth: number[]) => (
    <div className="grid grid-cols-16 gap-0.5">
      {teeth.map((tooth, index) => (
        <button
          key={tooth}
          type="button"
          aria-pressed={value.includes(tooth)}
          onClick={() => toggle(tooth)}
          className={cn(
            "h-8 rounded-md border text-[11px] font-semibold tabular-nums transition-colors",
            index === 8 && "ml-1",
            value.includes(tooth) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted",
          )}
        >
          {tooth}
        </button>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-1 overflow-x-auto" role="group" aria-label="Teeth (FDI)">
      {row(UPPER)}
      <div className="h-px bg-border" />
      {row(LOWER)}
      <p className="text-[11px] text-muted-foreground">{value.length ? `Teeth: ${value.join(", ")}` : "Tap the teeth for this work (FDI numbers)."}</p>
    </div>
  );
}

export const emptyCase = (): CaseInput => ({ patientName: "", teeth: [], rateId: null, workName: "", shade: "", units: null, dueDate: null, urgent: false, notes: "", doctorName: "" });

/** Patient, work, teeth, shade, due date: the same form for a clinic's order and a lab's own entry. */
export function CaseForm({ value, onChange, rates, head }: { value: CaseInput; onChange: (next: CaseInput) => void; rates: Array<Omit<DentalRate, "active">>; head?: ReactNode }) {
  const set = (patch: Partial<CaseInput>) => onChange({ ...value, ...patch });
  const rate = rates.find((row) => row.id === value.rateId);
  const units = value.units ?? (rate?.unit === "tooth" ? Math.max(1, value.teeth.length) : 1);
  return (
    <div className="flex flex-col gap-3">
      {head}
      <div className="grid gap-3 sm:grid-cols-[1fr_90px_120px]">
        <Field label="Patient name">
          <Input value={value.patientName} maxLength={80} onChange={(event) => set({ patientName: event.target.value })} />
        </Field>
        <Field label="Age">
          <Input inputMode="numeric" value={value.patientAge ?? ""} onChange={(event) => set({ patientAge: Number(event.target.value.replace(/\D/g, "")) || null })} />
        </Field>
        <Field label="Gender">
          <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={value.patientGender ?? ""} onChange={(event) => set({ patientGender: (event.target.value || null) as CaseInput["patientGender"] })}>
            <option value="">-</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Work" hint={rate ? `${inr(rate.rate)} per ${rate.unit}` : "Pick from the lab's price list, or type the work."}>
          <select
            className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            value={value.rateId ?? ""}
            onChange={(event) => {
              const picked = rates.find((row) => row.id === event.target.value);
              set({ rateId: picked?.id ?? null, workName: picked?.name ?? value.workName, material: picked?.material ?? value.material ?? null });
            }}
          >
            <option value="">Other work (type below)</option>
            {rates.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
                {row.material ? ` · ${row.material}` : ""} · {inr(row.rate)}/{row.unit}
              </option>
            ))}
          </select>
        </Field>
        {!value.rateId ? (
          <Field label="Work name">
            <Input value={value.workName ?? ""} maxLength={80} placeholder="e.g. PFM crown" onChange={(event) => set({ workName: event.target.value })} />
          </Field>
        ) : (
          <Field label="Doctor">
            <Input value={value.doctorName ?? ""} maxLength={80} placeholder="Dr. name" onChange={(event) => set({ doctorName: event.target.value })} />
          </Field>
        )}
      </div>
      <ToothPicker value={value.teeth} onChange={(teeth) => set({ teeth })} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Shade">
          <Input value={value.shade ?? ""} maxLength={20} placeholder="A2" onChange={(event) => set({ shade: event.target.value })} />
        </Field>
        <Field label="Units">
          <Input inputMode="numeric" value={units} onChange={(event) => set({ units: Number(event.target.value.replace(/\D/g, "")) || null })} />
        </Field>
        <Field label="Needed by">
          <Input type="date" value={value.dueDate ?? ""} onChange={(event) => set({ dueDate: event.target.value || null })} />
        </Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm font-medium">
          <input type="checkbox" checked={value.urgent ?? false} onChange={(event) => set({ urgent: event.target.checked })} />
          Urgent
        </label>
      </div>
      {!value.rateId ? (
        <Field label="Doctor">
          <Input value={value.doctorName ?? ""} maxLength={80} placeholder="Dr. name" onChange={(event) => set({ doctorName: event.target.value })} />
        </Field>
      ) : null}
      <Field label="Notes for the lab">
        <Textarea rows={2} maxLength={600} value={value.notes ?? ""} onChange={(event) => set({ notes: event.target.value })} />
      </Field>
    </div>
  );
}

/** Clean a form before sending: blanks become null, units from the teeth when not typed. */
export function caseBody(value: CaseInput): CaseInput {
  const blank = (text: string | null | undefined) => (text?.trim() ? text.trim() : null);
  return {
    ...value,
    patientName: value.patientName.trim(),
    workName: blank(value.workName),
    doctorName: blank(value.doctorName),
    shade: blank(value.shade),
    notes: blank(value.notes),
    material: blank(value.material),
  };
}

/** One case: details, timeline, files. `actions` holds what the lab may do next. */
export const FAULT_LABEL = { lab: "Lab", clinic: "Clinic", other: "Other" } as const;

export function CaseDetail({ row, actions, onChanged }: { row: DentalCase; actions?: ReactNode; onChanged: () => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return setError("Files up to 8 MB.");
    setError("");
    setUploading(true);
    try {
      await uploadCaseFile(row.id, { fileName: file.name, data: await fileToBase64(file) });
      onChanged();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not upload the file.");
    } finally {
      setUploading(false);
    }
  };
  const facts: Array<[string, ReactNode]> = [
    ["Patient", [row.patientName, row.patientAge ? `${row.patientAge}y` : null, row.patientGender].filter(Boolean).join(" · ")],
    ["Clinic", row.clientName],
    ["Doctor", row.doctorName ?? "-"],
    ["Work", [row.workName, row.material].filter(Boolean).join(" · ")],
    ["Teeth", row.teeth.length ? row.teeth.join(", ") : row.arch ?? "-"],
    ["Shade", row.shade ?? "-"],
    ["Units", row.units],
    ["Needed by", `${formatDay(row.dueDate)}${row.urgent ? " · urgent" : ""}`],
    ...(row.warrantyMonths
      ? ([
          [
            "Warranty",
            row.warranty?.until ? (
              <span className={row.warranty.active ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                {row.warranty.active ? "Till" : "Ended"} {formatDay(row.warranty.until)}
              </span>
            ) : (
              `${warrantyWords(row.warrantyMonths)} from delivery`
            ),
          ],
        ] as Array<[string, ReactNode]>)
      : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={row.status} />
        {row.invoiceId ? <span className="text-xs text-muted-foreground">Billed</span> : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11px] font-semibold text-muted-foreground">{label}</dt>
            <dd className="truncate">{value}</dd>
          </div>
        ))}
      </dl>
      {row.remakeOf ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          <span className="font-semibold">
            {row.remakeOf.type === "warranty" ? "Warranty replacement" : row.remakeOf.type === "exchange" ? "Exchange" : "Remake"} of case #{row.remakeOf.caseNo}
          </span> · {row.remakeOf.reason} · {FAULT_LABEL[row.remakeOf.fault]}&apos;s fault ·{" "}
          {row.remakeOf.chargeable ? "charged" : "no charge"}
        </p>
      ) : null}
      {row.remadeAs?.length ? <p className="text-xs text-muted-foreground">Made again as case {row.remadeAs.map((no) => `#${no}`).join(", ")}.</p> : null}
      {row.notes ? <p className="rounded-xl bg-muted/40 p-3 text-sm">{row.notes}</p> : null}
      {actions}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Files (photos, scans, STL)</p>
        <div className="flex flex-wrap items-center gap-2">
          {row.files.map((file) => (
            <button key={file.id} type="button" className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-muted" onClick={() => void openCaseFile(row.id, file.id)}>
              <Paperclip className="size-3" /> {file.fileName}
            </button>
          ))}
          {row.status !== "cancelled" && row.files.length < 10 ? (
            <label className={cn("inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-primary/40 px-2 py-1 text-xs font-semibold text-primary", uploading && "opacity-50")}>
              <input type="file" className="sr-only" accept=".jpg,.jpeg,.png,.webp,.pdf,.stl" disabled={uploading} onChange={(event) => void upload(event.target.files?.[0])} />
              {uploading ? "Uploading…" : "+ Add file"}
            </label>
          ) : null}
        </div>
        {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Timeline</p>
        <ol className="flex flex-col gap-1.5">
          {row.timeline.map((event, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2 text-xs">
              <StatusPill status={event.status} />
              <span className="text-muted-foreground">
                {new Date(event.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {event.byName}
              </span>
              {event.note ? <span>“{event.note}”</span> : null}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Record a payment a clinic made on an invoice. */
export function PaymentModal({
  title,
  balance,
  onClose,
  onSave,
}: {
  title: string;
  balance: number;
  onClose: () => void;
  onSave: (input: { amount: number; mode: "cash" | "upi" | "bank" | "cheque" | "other"; ref: string | null; date: string | null }) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState(String(balance));
  const [mode, setMode] = useState<"cash" | "upi" | "bank" | "cheque" | "other">("upi");
  const [ref, setRef] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    const value = Number(amount);
    if (!(value > 0)) return setError("Enter the amount.");
    if (value > balance + 0.001) return setError(`The balance is ${inr(balance)}.`);
    setBusy(true);
    setError("");
    try {
      await onSave({ amount: value, mode, ref: ref.trim() || null, date: date || null });
      onClose();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not save the payment.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={title}
      description={`Balance ${inr(balance)}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save payment"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (₹)">
          <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
        <Field label="Paid by">
          <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank transfer</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Reference (optional)">
          <Input value={ref} maxLength={60} onChange={(event) => setRef(event.target.value)} />
        </Field>
        <Field label="Date" hint="Leave empty for today.">
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </div>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </Modal>
  );
}

const INVOICE_TONE: Record<DentalInvoice["status"], string> = {
  draft: "border-border bg-muted text-muted-foreground",
  sent: "border-primary/30 bg-primary/10 text-primary",
  partially_paid: "border-warning/30 bg-warning/10 text-warning",
  paid: "border-success/30 bg-success/10 text-success",
  cancelled: "border-border bg-muted text-muted-foreground line-through",
};

const INVOICE_WORD: Record<DentalInvoice["status"], string> = { draft: "Draft", sent: "Sent", partially_paid: "Part paid", paid: "Paid", cancelled: "Cancelled" };

/** Sent, not fully paid, and past its due date. */
export function isOverdue(row: Pick<DentalInvoice, "status" | "balance" | "dueDate">, today = new Date().toISOString().slice(0, 10)) {
  return (row.status === "sent" || row.status === "partially_paid") && row.balance > 0 && Boolean(row.dueDate) && row.dueDate! < today;
}

export function InvoicePill({ status, overdue = false }: { status: DentalInvoice["status"]; overdue?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold", INVOICE_TONE[status])}>{INVOICE_WORD[status]}</span>
      {overdue ? <span className="inline-flex rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">Overdue</span> : null}
    </span>
  );
}

/** "6 months", "1 year", "5 years". */
export function warrantyWords(months: number | null | undefined) {
  if (!months) return "-";
  if (months % 12 === 0) return `${months / 12} year${months === 12 ? "" : "s"}`;
  return `${months} month${months === 1 ? "" : "s"}`;
}
