"use client";

import { ApiError } from "@/api/client";
import {
  cancelLabInvoice,
  createLabInvoice,
  labCasesQuery,
  labClientsQuery,
  labInvoicesQuery,
  labOverviewQuery,
  labRatesQuery,
  duesReportPdf,
  invoicePdf,
  recordLabPayment,
  remindLabInvoice,
  sendLabInvoice,
  type DentalInvoice,
} from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, FileText, Palette, Plus, ReceiptIndianRupee, Send, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDay, inr, InvoicePill, isOverdue, PaymentModal } from "./case-parts";

/** The lab's invoices to its clinics: made from delivered cases, with GST, sent by WhatsApp or email. */
export function LabInvoicesScreen() {
  const queryClient = useQueryClient();
  const invoices = useQuery(labInvoicesQuery);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<DentalInvoice | null>(null);
  const [message, setMessage] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
  const onError = (reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "That did not work. Try again.");
  const send = useMutation({
    mutationFn: sendLabInvoice,
    onSuccess: (row) => {
      setMessage(row.notified === "whatsapp" ? `${row.invoiceNo} sent on WhatsApp.` : row.notified === "email" ? `${row.invoiceNo} sent by email.` : `${row.invoiceNo} is marked sent. The clinic has no phone or email to send it to.`);
      void refresh();
    },
    onError,
  });
  const remind = useMutation({
    mutationFn: remindLabInvoice,
    onSuccess: (row) => {
      setMessage(`Reminder for ${row.invoiceNo} sent ${row.notified === "whatsapp" ? "on WhatsApp" : "by email"}.`);
      void refresh();
    },
    onError,
  });
  const cancel = useMutation({
    mutationFn: cancelLabInvoice,
    onSuccess: (row) => {
      setMessage(`${row.invoiceNo} cancelled. Its orders can be billed again.`);
      void refresh();
    },
    onError,
  });
  const rows = invoices.data?.invoices ?? [];
  const month = new Date().toISOString().slice(0, 7);
  const live = rows.filter((row) => row.status !== "cancelled" && row.status !== "draft");
  const outstanding = live.reduce((sum, row) => sum + row.balance, 0);
  const overdueRows = live.filter((row) => isOverdue(row));
  const collected = rows.flatMap((row) => row.payments).filter((payment) => payment.date.startsWith(month)).reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <Page>
      <PageHeader
        title="Invoices"
        action={
          <div className="flex gap-2">
            <Button variant="outline" title="Who owes what, and how late, as a PDF" onClick={() => void duesReportPdf(true).catch(onError)}>
              <Download className="size-4" /> Dues report
            </Button>
            <Link href="/dental-lab/settings#invoice" className={buttonVariants({ variant: "outline" })}>
              <Palette className="size-4" /> Invoice design
            </Link>
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" /> New invoice
            </Button>
          </div>
        }
      />
      {rows.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard icon={ReceiptIndianRupee} label="Clinics owe you" value={inr(outstanding)} hint={`${live.filter((row) => row.balance > 0).length} not fully paid`} />
          <StatCard icon={AlertTriangle} label="Overdue" value={inr(overdueRows.reduce((sum, row) => sum + row.balance, 0))} tone={overdueRows.length ? "bad" : "default"} hint={overdueRows.length ? `${overdueRows.length} past the due date — send again to remind` : "Nothing past due"} />
          <StatCard icon={Wallet} label="Collected this month" value={inr(collected)} tone="good" />
        </div>
      ) : null}
      {message ? (
        <p className="rounded-xl border border-border bg-card px-3 py-2 text-sm" role="status">
          {message}
        </p>
      ) : null}
      {invoices.isPending ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : rows.length === 0 ? (
        <section className="rounded-lg border border-border bg-card shadow-card">
          <EmptyNote icon={ReceiptIndianRupee} title="No invoices yet" hint="Make one from a clinic's delivered orders." />
        </section>
      ) : (
        <section className="overflow-x-auto rounded-lg border border-border bg-card shadow-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-12 px-4 py-2.5 font-semibold">No.</th>
                <th className="px-2 py-2.5 font-semibold">Invoice</th>
                <th className="px-2 py-2.5 font-semibold">Clinic</th>
                <th className="px-2 py-2.5 font-semibold">Date</th>
                <th className="px-2 py-2.5 text-right font-semibold">Total</th>
                <th className="px-2 py-2.5 text-right font-semibold">Balance</th>
                <th className="px-2 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-b border-border/40 last:border-0">
                  <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{index + 1}</td>
                  <td className="px-2 py-2.5 font-semibold">
                    <Link href={`/dental-lab/invoices/${row.id}`} className="hover:text-primary hover:underline">
                      {row.invoiceNo}
                    </Link>
                  </td>
                  <td className="px-2 py-2.5">{row.clientName}</td>
                  <td className="px-2 py-2.5 text-xs">{formatDay(row.invoiceDate)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{inr(row.total)}</td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{inr(row.balance)}</td>
                  <td className="px-2 py-2.5">
                    <InvoicePill status={row.status} overdue={isOverdue(row)} />
                    {row.lastRemindedAt && row.balance > 0 ? <span className="mt-0.5 block text-[11px] text-muted-foreground">Reminded {formatDay(row.lastRemindedAt)}</span> : null}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" title="Open PDF (view or print)" aria-label="Open PDF" onClick={() => void invoicePdf(row.id).catch(onError)}>
                        <FileText className="size-4" />
                      </Button>
                      <Button size="icon-sm" variant="ghost" title="Download PDF" aria-label="Download PDF" onClick={() => void invoicePdf(row.id, true).catch(onError)}>
                        <Download className="size-4" />
                      </Button>
                      {isOverdue(row) ? (
                        <Button size="sm" variant="outline" className="border-destructive/30 text-destructive" title="Remind the clinic to pay, with the invoice attached" disabled={remind.isPending} onClick={() => remind.mutate(row.id)}>
                          <Send className="size-3.5" /> Remind
                        </Button>
                      ) : row.status !== "cancelled" && row.status !== "paid" ? (
                        <Button size="icon-sm" variant="ghost" title={row.status === "draft" ? "Send to the clinic" : "Send again"} aria-label="Send" disabled={send.isPending} onClick={() => send.mutate(row.id)}>
                          <Send className="size-4" />
                        </Button>
                      ) : null}
                      {row.status !== "draft" && row.status !== "cancelled" && row.balance > 0 ? (
                        <Button size="sm" variant="outline" onClick={() => setPaying(row)}>
                          Payment
                        </Button>
                      ) : null}
                      {row.status !== "cancelled" && row.paid === 0 ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Cancel invoice"
                          aria-label="Cancel invoice"
                          disabled={cancel.isPending}
                          onClick={() => {
                            if (window.confirm(`Cancel ${row.invoiceNo}? Its orders can then be billed again.`)) cancel.mutate(row.id);
                          }}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {creating ? (
        <CreateInvoiceModal
          onClose={() => setCreating(false)}
          onDone={(row) => {
            setMessage(row.status === "draft" ? `${row.invoiceNo} saved as a draft.` : `${row.invoiceNo} made and sent.`);
            void refresh();
          }}
        />
      ) : null}
      {paying ? (
        <PaymentModal
          title={`Payment on ${paying.invoiceNo}`}
          balance={paying.balance}
          onClose={() => setPaying(null)}
          onSave={async (input) => {
            await recordLabPayment(paying.id, input);
            setMessage(`Payment saved on ${paying.invoiceNo}.`);
            await refresh();
          }}
        />
      ) : null}
    </Page>
  );
}

function CreateInvoiceModal({ onClose, onDone }: { onClose: () => void; onDone: (row: DentalInvoice) => void }) {
  const overview = useQuery(labOverviewQuery);
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const [clientId, setClientId] = useState("");
  const cases = useQuery({ ...labCasesQuery({ clientId, uninvoiced: true }), enabled: Boolean(clientId) });
  const [picked, setPicked] = useState<string[]>([]);
  const [extras, setExtras] = useState<Array<{ service: string; units: string; rate: string }>>([]);
  const [discount, setDiscount] = useState("");
  const [gstRate, setGstRate] = useState(0);
  const [gstMode, setGstMode] = useState<"intra" | "inter">("intra");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const hasGstin = Boolean(overview.data?.lab.gstin);

  const client = clients.data?.clients.find((row) => row.id === clientId);
  const billable = useMemo(() => (cases.data?.cases ?? []).filter((row) => row.status !== "cancelled" && row.status !== "placed"), [cases.data?.cases]);
  const priceOf = (rateId: string | null) => {
    if (!rateId) return 0;
    return client?.rateOverrides[rateId] ?? rates.data?.rates.find((row) => row.id === rateId)?.rate ?? 0;
  };
  const subtotal =
    billable.filter((row) => picked.includes(row.id)).reduce((sum, row) => sum + priceOf(row.rateId) * row.units, 0) +
    extras.reduce((sum, row) => sum + (Number(row.units) || 0) * (Number(row.rate) || 0), 0);
  const taxable = Math.max(0, subtotal - (Number(discount) || 0));
  const tax = Math.round(taxable * gstRate) / 100;

  const create = useMutation({
    mutationFn: (send: boolean) =>
      createLabInvoice({
        clientId,
        caseIds: picked,
        extraItems: extras.filter((row) => row.service.trim()).map((row) => ({ service: row.service.trim(), units: Number(row.units) || 1, rate: Number(row.rate) || 0 })),
        discount: Number(discount) || 0,
        gstRate,
        gstMode,
        dueDate: dueDate || null,
        notes: notes.trim() || null,
        send,
      }),
    onSuccess: (row) => {
      onDone(row);
      onClose();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not make the invoice."),
  });
  const submit = (send: boolean) => {
    if (!clientId) return setError("Pick the clinic.");
    if (!picked.length && !extras.some((row) => row.service.trim())) return setError("Pick at least one order or add a line.");
    setError("");
    create.mutate(send);
  };

  return (
    <Modal
      open
      size="lg"
      title="New invoice"
      description="Orders are priced from your price list, or the clinic's own rate when you set one."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={create.isPending} onClick={() => submit(false)}>
              Save draft
            </Button>
            <Button disabled={create.isPending} onClick={() => submit(true)}>
              {create.isPending ? "Saving…" : "Make & send"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Clinic">
          <select
            className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            value={clientId}
            onChange={(event) => {
              setClientId(event.target.value);
              setPicked([]);
            }}
          >
            <option value="">Pick a clinic</option>
            {(clients.data?.clients ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </Field>

        {clientId ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-xs font-semibold text-muted-foreground">Orders not billed yet</p>
              {billable.length ? (
                <button type="button" className="text-xs font-semibold text-primary" onClick={() => setPicked(picked.length === billable.length ? [] : billable.map((row) => row.id))}>
                  {picked.length === billable.length ? "Clear" : "Pick all"}
                </button>
              ) : null}
            </div>
            {cases.isPending ? (
              <Skeleton className="h-16 rounded-xl" />
            ) : billable.length === 0 ? (
              <p className="text-sm text-muted-foreground">No unbilled orders for this clinic.</p>
            ) : (
              // One block per order: tick the order to bill all its items, or tick items one by one.
              <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                {groupByOrder(billable).map(([groupId, rows]) => {
                  const ids = rows.map((row) => row.id);
                  const all = ids.every((id) => picked.includes(id));
                  const some = !all && ids.some((id) => picked.includes(id));
                  return (
                    <li key={groupId} className="overflow-hidden rounded-xl border border-border/70">
                      {rows.length > 1 ? (
                        <label className="flex items-center gap-3 bg-muted/50 px-3 py-2 text-sm font-semibold">
                          <input
                            type="checkbox"
                            checked={all}
                            ref={(box) => {
                              if (box) box.indeterminate = some;
                            }}
                            onChange={(event) => setPicked(event.target.checked ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)))}
                          />
                          <span className="min-w-0 flex-1">
                            Order {groupId} <span className="font-normal text-muted-foreground">· ref {rows[0]!.patientName} · {rows.length} items</span>
                          </span>
                          <span className="tabular-nums">{inr(rows.reduce((sum, row) => sum + (row.rateId ? priceOf(row.rateId) * row.units : 0), 0))}</span>
                        </label>
                      ) : null}
                      {rows.map((row) => (
                        <label key={row.id} className={cn("flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40", rows.length > 1 && "border-t border-border/60 pl-8")}>
                          <input type="checkbox" checked={picked.includes(row.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))} />
                          <span className="min-w-0 flex-1">
                            {row.orderId ?? `#${row.caseNo}`} · {row.workName} × {row.units}
                            {rows.length > 1 ? "" : ` · ref ${row.patientName}`}
                            <span className="block text-xs text-muted-foreground">
                              {row.teeth.join(", ") || "-"} · {row.status === "delivered" ? `delivered ${formatDay(row.deliveredAt)}` : row.status.replace("_", " ")}
                            </span>
                          </span>
                          <span className="tabular-nums">{row.rateId ? inr(priceOf(row.rateId) * row.units) : "₹0 · no rate, add a line"}</span>
                        </label>
                      ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">Other lines (courier, repairs, orders with no price)</p>
            <button type="button" className="text-xs font-semibold text-primary" onClick={() => setExtras([...extras, { service: "", units: "1", rate: "" }])}>
              + Add line
            </button>
          </div>
          {extras.map((row, index) => (
            <div key={index} className="mb-1.5 grid grid-cols-[1fr_70px_100px_32px] gap-2">
              <Input placeholder="Service" value={row.service} onChange={(event) => setExtras(extras.map((line, i) => (i === index ? { ...line, service: event.target.value } : line)))} />
              <Input inputMode="numeric" aria-label="Units" value={row.units} onChange={(event) => setExtras(extras.map((line, i) => (i === index ? { ...line, units: event.target.value.replace(/\D/g, "") } : line)))} />
              <Input inputMode="decimal" aria-label="Rate" placeholder="Rate" value={row.rate} onChange={(event) => setExtras(extras.map((line, i) => (i === index ? { ...line, rate: event.target.value.replace(/[^\d.]/g, "") } : line)))} />
              <Button size="icon-sm" variant="ghost" aria-label="Remove line" onClick={() => setExtras(extras.filter((_, i) => i !== index))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Discount (₹)">
            <Input inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value.replace(/[^\d.]/g, ""))} />
          </Field>
          <Field label="GST" hint={hasGstin ? undefined : "Add your GSTIN in Settings to charge GST."}>
            <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={gstRate} disabled={!hasGstin} onChange={(event) => setGstRate(Number(event.target.value))}>
              {[0, 5, 12, 18].map((rate) => (
                <option key={rate} value={rate}>
                  {rate ? `${rate}%` : "No GST"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="GST type">
            <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={gstMode} disabled={!gstRate} onChange={(event) => setGstMode(event.target.value as "intra" | "inter")}>
              <option value="intra">Same state (CGST + SGST)</option>
              <option value="inter">Other state (IGST)</option>
            </select>
          </Field>
          <Field label="Due date" hint="Empty: 15 days from today.">
            <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Notes on the invoice (optional)">
          <Input value={notes} maxLength={400} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-sm">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="text-right tabular-nums">{inr(subtotal)}</dd>
          {Number(discount) ? (
            <>
              <dt className="text-muted-foreground">Discount</dt>
              <dd className="text-right tabular-nums">−{inr(Number(discount))}</dd>
            </>
          ) : null}
          {gstRate ? (
            <>
              <dt className="text-muted-foreground">{gstMode === "intra" ? `CGST + SGST (${gstRate}%)` : `IGST (${gstRate}%)`}</dt>
              <dd className="text-right tabular-nums">{inr(tax)}</dd>
            </>
          ) : null}
          <dt className="font-semibold">Total</dt>
          <dd className="text-right font-bold tabular-nums">{inr(taxable + tax)}</dd>
        </dl>
      </div>
    </Modal>
  );
}

/** Unbilled items, grouped by their order ("CDL-0042"), orders in the order they came. */
function groupByOrder<T extends { id: string; orderId?: string; groupId?: string | null; caseNo: number }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.groupId ?? row.orderId ?? `#${row.caseNo}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.entries()];
}
