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
  type OrderItemInput,
} from "@/api/dental-lab/dental-lab.api";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { Minus, Paperclip, Plus } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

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
      <p className="text-[11px] text-muted-foreground">{value.length ? `Teeth: ${value.join(", ")}` : "Tap the teeth for this item (FDI numbers)."}</p>
    </div>
  );
}

export const emptyCase = (): CaseInput => ({ patientName: "", teeth: [], rateId: null, workName: "", shade: "", units: null, dueDate: null, urgent: false, notes: "", doctorName: "" });

/** Patient ref, work, teeth, shade, due date: the same form for a clinic's order and a lab's own entry. */
type RateChoice = Omit<DentalRate, "active" | "rate"> & { rate?: number };

const MAX_UNITS = 64;

function automaticUnits(item: OrderItemInput, rate?: RateChoice) {
  return rate?.unit === "tooth" ? Math.max(1, item.teeth.length) : 1;
}

// null follows the rate's unit. Zero is a cleared draft and must never reach billing.
export function invalidUnits(order: CaseInput) {
  return [order, ...(order.moreItems ?? [])].some(({ units }) =>
    units != null && (!Number.isInteger(units) || units < 1 || units > MAX_UNITS)
  );
}

function OrderUnits({ item, rate, number, change }: {
  item: OrderItemInput;
  rate?: RateChoice;
  number: number;
  change: (units: number | null) => void;
}) {
  const id = useId();
  const automatic = automaticUnits(item, rate);
  const units = item.units ?? automatic;
  const invalid = units < 1 || units > MAX_UNITS;
  const button = "grid size-11 shrink-0 place-items-center text-primary hover:bg-muted disabled:text-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-primary";
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-1 text-[13px] font-medium">
        <label htmlFor={id}>Units</label>
        {item.units != null ? (
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => change(null)}>
            {rate?.unit === "tooth" ? "Use teeth" : "Reset"} ({automatic})
          </button>
        ) : null}
      </div>
      <div className={cn("flex h-11 items-center overflow-hidden rounded-xl border bg-card focus-within:ring-2 focus-within:ring-primary/30", invalid ? "border-destructive" : "border-input")}>
        <button type="button" className={button} disabled={units <= 1} aria-label={`Decrease units for item ${number}`} onClick={() => change(Math.min(MAX_UNITS, units - 1))}>
          <Minus className="size-4" />
        </button>
        <input
          id={id}
          aria-label={`Units for item ${number}`}
          aria-invalid={invalid}
          aria-describedby={id + "-hint"}
          className="h-full min-w-0 flex-1 border-x border-border bg-transparent text-center text-base font-semibold tabular-nums outline-none"
          inputMode="numeric"
          value={units || ""}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const raw = e.target.value;
            change(/^\d{1,2}$/.test(raw) ? Number(raw) : 0);
          }}
        />
        <button type="button" className={button} disabled={units >= MAX_UNITS} aria-label={`Increase units for item ${number}`} onClick={() => change(units + 1)}>
          <Plus className="size-4" />
        </button>
      </div>
      <p id={id + "-hint"} className={cn("mt-1 text-xs", invalid ? "text-destructive" : "text-muted-foreground")}>
        {invalid ? "Enter a whole number from 1 to 64." : item.units == null && rate?.unit === "tooth" ? "Auto · follows selected teeth" : "1–64 units"}
      </p>
    </div>
  );
}

/**
 * The order form, for a clinic's own order and the lab's entry alike: patient ref, doctor, date and notes
 * once, then the items. `allowMore` lets one order carry more items (zirconia crown + PFM bridge…),
 * each with its own teeth, shade and units; each becomes "CDL-0042-1", "-2"… with its own warranty.
 */
export function CaseForm({ value, onChange, rates, head, allowMore = false }: { value: CaseInput; onChange: (next: CaseInput) => void; rates: RateChoice[]; head?: ReactNode; allowMore?: boolean }) {
  const set = (patch: Partial<CaseInput>) => onChange({ ...value, ...patch });
  const rate = rates.find((row) => row.id === value.rateId);
  return (
    <div className="flex flex-col gap-3">
      {head}
      {/* Only a reference: the lab serves the clinic, the name just ties the work (and any later issue with it) to the clinic's patient. */}
      <Field label="Patient ref" hint="The clinic's name for this patient, so both sides know the order and any issue with it later">
        <Input value={value.patientName} maxLength={80} placeholder="e.g. R. Shah" onChange={(event) => set({ patientName: event.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Item" hint={rate ? (typeof rate.rate === "number" ? `${inr(rate.rate)} per ${rate.unit}` : `Charged per ${rate.unit}`) : "Pick from the lab's price list, or type the work."}>
          <select
            className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            value={value.rateId ?? ""}
            onChange={(event) => {
              const picked = rates.find((row) => row.id === event.target.value);
              set({ rateId: picked?.id ?? null, workName: picked?.name ?? value.workName, material: picked?.material ?? value.material ?? null });
            }}
          >
            <option value="">Other item (type below)</option>
            {rates.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
                {row.material ? ` · ${row.material}` : ""}
                {typeof row.rate === "number" ? ` · ${inr(row.rate)}/${row.unit}` : ""}
              </option>
            ))}
          </select>
        </Field>
        {!value.rateId ? (
          <Field label="Item name">
            <Input value={value.workName ?? ""} maxLength={80} placeholder="e.g. PFM crown" onChange={(event) => set({ workName: event.target.value })} />
          </Field>
        ) : (
          <Field label="Doctor">
            <Input value={value.doctorName ?? ""} maxLength={80} placeholder="Dr. name" onChange={(event) => set({ doctorName: event.target.value })} />
          </Field>
        )}
      </div>
      {allowMore && value.moreItems?.length ? <p className="-mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Item 1</p> : null}
      <ToothPicker value={value.teeth} onChange={(teeth) => set({ teeth })} />
      <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Shade">
          <Input value={value.shade ?? ""} maxLength={20} placeholder="A2" onChange={(event) => set({ shade: event.target.value })} />
        </Field>
        <OrderUnits item={value} rate={rate} number={1} change={(units) => set({ units })} />
        <Field label="Needed by">
          <Input type="date" value={value.dueDate ?? ""} onChange={(event) => set({ dueDate: event.target.value || null })} />
        </Field>
        <label className="flex items-center gap-2 sm:mt-8 text-sm font-medium">
          <input type="checkbox" checked={value.urgent ?? false} onChange={(event) => set({ urgent: event.target.checked })} />
          Urgent
        </label>
      </div>
      {!value.rateId ? (
        <Field label="Doctor">
          <Input value={value.doctorName ?? ""} maxLength={80} placeholder="Dr. name" onChange={(event) => set({ doctorName: event.target.value })} />
        </Field>
      ) : null}
      {allowMore ? <MoreItems items={value.moreItems ?? []} rates={rates} shade={value.shade ?? ""} onChange={(moreItems) => set({ moreItems })} /> : null}
      <Field label="Notes for the lab">
        <Textarea rows={2} maxLength={600} value={value.notes ?? ""} onChange={(event) => set({ notes: event.target.value })} />
      </Field>
    </div>
  );
}

const MAX_ITEMS = 10;

/** Items 2, 3… of one order: each its own item, teeth, shade and units. */
function MoreItems({ items, rates, shade, onChange }: { items: OrderItemInput[]; rates: RateChoice[]; shade: string; onChange: (items: OrderItemInput[]) => void }) {
  const setAt = (index: number, patch: Partial<OrderItemInput>) => onChange(items.map((item, at) => (at === index ? { ...item, ...patch } : item)));
  return (
    <div className="flex flex-col gap-3">
      {items.map((item, index) => {
        const rate = rates.find((row) => row.id === item.rateId);
        return (
          <div key={index} className="flex flex-col gap-3 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Item {index + 2}</p>
              <button type="button" className="rounded-lg px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10" onClick={() => onChange(items.filter((_, at) => at !== index))}>
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Item" hint={rate ? (typeof rate.rate === "number" ? `${inr(rate.rate)} per ${rate.unit}` : `Charged per ${rate.unit}`) : "Pick from the price list, or type it."}>
                <select
                  className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
                  value={item.rateId ?? ""}
                  onChange={(event) => {
                    const picked = rates.find((row) => row.id === event.target.value);
                    setAt(index, { rateId: picked?.id ?? null, workName: picked?.name ?? item.workName, material: picked?.material ?? null });
                  }}
                >
                  <option value="">Other item (type below)</option>
                  {rates.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                      {row.material ? ` · ${row.material}` : ""}
                      {typeof row.rate === "number" ? ` · ${inr(row.rate)}/${row.unit}` : ""}
                    </option>
                  ))}
                </select>
              </Field>
              {!item.rateId ? (
                <Field label="Item name">
                  <Input value={item.workName ?? ""} maxLength={80} placeholder="e.g. PFM crown" onChange={(event) => setAt(index, { workName: event.target.value })} />
                </Field>
              ) : null}
            </div>
            <ToothPicker value={item.teeth} onChange={(teeth) => setAt(index, { teeth })} />
            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Shade">
                <Input value={item.shade ?? ""} maxLength={20} placeholder={shade || "A2"} onChange={(event) => setAt(index, { shade: event.target.value })} />
              </Field>
              <OrderUnits item={item} rate={rate} number={index + 2} change={(units) => setAt(index, { units })} />
            </div>
          </div>
        );
      })}
      {items.length + 1 < MAX_ITEMS ? (
        <button
          type="button"
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/50 text-sm font-medium text-primary hover:bg-primary/5"
          onClick={() => onChange([...items, { rateId: null, workName: "", teeth: [], shade: "", units: null }])}
        >
          + Add another item to this order
        </button>
      ) : (
        <p className="text-xs text-muted-foreground">Up to {MAX_ITEMS} items in one order.</p>
      )}
    </div>
  );
}

/** Clean a form before sending: blanks become null, units from the teeth when not typed. */
export function caseBody(value: CaseInput, rates: RateChoice[]): CaseInput {
  const count = (item: OrderItemInput) => item.units ?? automaticUnits(item, rates.find((r) => r.id === item.rateId));
  const blank = (text: string | null | undefined) => (text?.trim() ? text.trim() : null);
  return {
    ...value,
    units: count(value),
    patientName: value.patientName.trim(),
    workName: blank(value.workName),
    doctorName: blank(value.doctorName),
    shade: blank(value.shade),
    notes: blank(value.notes),
    material: blank(value.material),
    // A blank shade on a later item means the same shade as item 1.
    moreItems: value.moreItems?.length
      ? value.moreItems.map((item) => ({ ...item, units: count(item), workName: blank(item.workName), material: blank(item.material), shade: blank(item.shade) ?? blank(value.shade) }))
      : undefined,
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
    ["Clinic", row.clientName],
    ["Patient ref", [row.patientName, row.patientAge ? `${row.patientAge}y` : null, row.patientGender].filter(Boolean).join(" · ")],
    ["Doctor", row.doctorName ?? "-"],
    ["Item", [row.workName, row.material].filter(Boolean).join(" · ")],
    ["Teeth", row.teeth.length ? row.teeth.join(", ") : row.arch ?? "-"],
    ["Shade", row.shade ?? "-"],
    ["Units", row.units],
    ["Needed by", `${formatDay(row.dueDate)}${row.urgent ? " · urgent" : ""}`],
    ...(row.warrantyMonths || row.warranty?.until
      ? ([
          [
            "Warranty",
            (() => {
              const state = warrantyState(row);
              return (
                <span className={WARRANTY_TONE[state.tone]} title={state.detail}>
                  {state.text}
                  {row.warranty?.until ? <span className="text-muted-foreground"> · till {formatDay(row.warranty.until)}</span> : null}
                </span>
              );
            })(),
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
  onSave: (input: { key:string;amount: number; mode: "cash" | "upi" | "bank" | "cheque" | "other"; ref: string | null; date: string | null }) => Promise<unknown>;
}) {
  const receipt=useRef({value:"",key:""});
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
      const fingerprint=JSON.stringify([value,mode,ref,date]);
      if(receipt.current.value!==fingerprint)receipt.current={value:fingerprint,key:crypto.randomUUID()};
      await onSave({key:receipt.current.key, amount: value, mode, ref: ref.trim() || null, date: date || null });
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
/**
 * How the warranty stands, in one line: days left, the last day, or how long ago it ended.
 * tone: good (running), warn (30 days or less left), ended, none (no warranty), waiting (starts on delivery).
 */
export function warrantyState(row: Pick<DentalCase, "warranty" | "warrantyMonths">): { text: string; detail: string; tone: "good" | "warn" | "ended" | "none" | "waiting" } {
  const warranty = row.warranty;
  const months = warranty?.months ?? row.warrantyMonths ?? null;
  if (!warranty?.until) {
    if (!months) return { text: "No warranty", detail: "This item has no warranty on the price list.", tone: "none" };
    return { text: `${warrantyWords(months)} from delivery`, detail: "The warranty is counted from the day the order is delivered.", tone: "waiting" };
  }
  const days = warranty.daysLeft ?? 0;
  const carried = warranty.carried ? " Replacement: covered till the first order's warranty ends." : "";
  if (!warranty.active) {
    const ago = -days;
    return { text: `Ended ${ago === 1 ? "yesterday" : `${ago} days ago`}`, detail: `Warranty ended on ${formatDay(warranty.until)}.${carried}`, tone: "ended" };
  }
  const left = days === 0 ? "Last day today" : `${days} day${days === 1 ? "" : "s"} left`;
  return { text: left, detail: `Under warranty till ${formatDay(warranty.until)}.${carried}`, tone: days <= 30 ? "warn" : "good" };
}

export const WARRANTY_TONE: Record<ReturnType<typeof warrantyState>["tone"], string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-400",
  ended: "text-destructive",
  none: "text-muted-foreground",
  waiting: "text-muted-foreground",
};

export function warrantyWords(months: number | null | undefined) {
  if (!months) return "-";
  if (months % 12 === 0) return `${months / 12} year${months === 12 ? "" : "s"}`;
  return `${months} month${months === 1 ? "" : "s"}`;
}
