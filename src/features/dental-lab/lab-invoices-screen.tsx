"use client";

import {sessionQuery} from "@/api/auth/auth.api";
import {useClinicToday} from "@/lib/clinic-clock";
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
import { Page, Panel } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, FileText, Palette, Pencil, Plus, ReceiptIndianRupee, Search, Send, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatDay, inr, InvoicePill, isOverdue, PaymentModal } from "./case-parts";

type View = "all" | "unpaid" | "overdue" | "draft" | "paid" | "cancelled";

/** The lab's invoices to its clinics: made from delivered cases, with GST, sent by WhatsApp or email. */
export function LabInvoicesScreen() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const invoices = useQuery(labInvoicesQuery);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<DentalInvoice | null>(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("all");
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
  const all = useMemo(() => invoices.data?.invoices ?? [], [invoices.data?.invoices]);
  const zone=useQuery(sessionQuery).data?.clinic?.timezone || "Asia/Kolkata";
  const month=useClinicToday(zone).slice(0,7);
  const live = all.filter((row) => row.status !== "cancelled" && row.status !== "draft");
  const outstanding = live.reduce((sum, row) => sum + row.balance, 0);
  const overdueRows = live.filter((row) => isOverdue(row));
  const collected = (invoices.data?.deposits??[]).filter(e=>e.date.startsWith(month)).reduce((n,e)=>n+e.delta,0)+all.flatMap((row) => row.payments).filter((payment) => !payment.nonCash && payment.date.startsWith(month)).reduce((sum, payment) => sum + payment.amount, 0);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((row) => {
        if (view === "all") return true;
        if (view === "unpaid") return row.status !== "cancelled" && row.status !== "draft" && row.balance > 0;
        if (view === "overdue") return isOverdue(row);
        if (view === "draft") return row.status === "draft";
        if (view === "paid") return row.status === "paid";
        return row.status === "cancelled";
      })
      .filter((row) => !q || [row.invoiceNo, row.clientName ?? "", row.status].some((value) => value.toLowerCase().includes(q)));
  }, [all, search, view]);

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Invoices</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="shrink-0 space-y-2">
          {all.length ? (
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
              <StatCard
                compact
                icon={ReceiptIndianRupee}
                label={
                  <>
                    <span className="sm:hidden">Owes</span>
                    <span className="hidden sm:inline">Clinics owe you</span>
                  </>
                }
                value={inr(outstanding)}
                hint={`${live.filter((row) => row.balance > 0).length} not fully paid`}
                className="rounded-lg border-border shadow-none"
              />
              <StatCard
                compact
                icon={AlertTriangle}
                label="Overdue"
                value={inr(overdueRows.reduce((sum, row) => sum + row.balance, 0))}
                tone={overdueRows.length ? "bad" : "default"}
                hint={overdueRows.length ? `${overdueRows.length} past due` : "Nothing past due"}
                className="rounded-lg border-border shadow-none"
              />
              <StatCard
                compact
                icon={Wallet}
                label={
                  <>
                    <span className="sm:hidden">In</span>
                    <span className="hidden sm:inline">Collected this month</span>
                  </>
                }
                value={inr(collected)}
                tone="good"
                className="rounded-lg border-border shadow-none"
              />
            </div>
          ) : null}

          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 rounded-lg pl-9 sm:h-9"
                placeholder="Search invoice, clinic…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search invoices"
              />
            </div>
            <select
              className="h-9 w-[7.5rem] shrink-0 rounded-lg border border-border bg-card px-1.5 text-xs font-medium sm:h-9 sm:w-auto sm:max-w-[160px] sm:px-2.5 sm:text-sm"
              value={view}
              onChange={(event) => setView(event.target.value as View)}
              aria-label="Show invoices"
            >
              <option value="all">All</option>
              <option value="unpaid">Unpaid</option>
              <option value="overdue">Overdue{overdueRows.length ? ` (${overdueRows.length})` : ""}</option>
              <option value="draft">Draft</option>
              <option value="paid">Paid</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <Button
              type="button"
              variant="outline"
              className="hidden h-9 shrink-0 gap-1.5 rounded-lg sm:inline-flex sm:h-9"
              title="Who owes what, and how late, as a PDF"
              onClick={() => void duesReportPdf(true).catch(onError)}
            >
              <Download className="size-4" />
              <span className="hidden md:inline">Dues</span>
            </Button>
            <Link href="/dental-lab/settings#invoice" className={cn(buttonVariants({ variant: "outline", className: "hidden size-9 shrink-0 justify-center rounded-lg px-0 sm:inline-flex sm:h-9 sm:w-auto sm:px-3" }))} title="Invoice design">
              <Palette className="size-4" />
            </Link>
            <Button type="button" className="size-9 shrink-0 justify-center rounded-lg px-0 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3" onClick={() => setCreating(true)} aria-label="New invoice">
              <Plus className="size-4" />
              <span className="hidden sm:inline">New invoice</span>
            </Button>
          </div>
        </div>

        {message ? (
          <p className="shrink-0 text-sm text-muted-foreground" role="status">
            {message}
          </p>
        ) : null}

        {invoices.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote
              icon={ReceiptIndianRupee}
              title={all.length === 0 ? "No invoices yet" : "Nothing here"}
              hint={all.length === 0 ? "Make one from a clinic's delivered orders." : "Try another filter or spelling."}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <div className="divide-y md:hidden">{rows.map(row=><button key={row.id} onClick={()=>router.push("/dental-lab/invoices/"+row.id)} className="grid w-full gap-1 p-3 text-left text-sm wrap-anywhere"><b>{row.invoiceNo} · {row.status==="sent"&&row.channel==="none"?"Issued · not sent":row.status.replaceAll("_"," ")}</b><span>{row.clientName}</span><span className="text-xs">{formatDay(row.invoiceDate)} · {inr(row.total)} total</span><strong className="text-primary">{inr(row.balance)} due</strong></button>)}</div>
            <table className="hidden md:table w-full min-w-[520px] border-separate border-spacing-0 text-sm md:min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Invoice</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                  <th className="hidden border-b border-border px-3 py-2 sm:table-cell">Date</th>
                  <th className="hidden border-b border-border px-3 py-2 text-right md:table-cell">Total</th>
                  <th className="border-b border-border px-2 py-2 text-right sm:px-3">Balance</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Status</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr
                    key={row.id}
                    className="group cursor-pointer hover:bg-muted/50"
                    onClick={() => router.push(`/dental-lab/invoices/${row.id}`)}
                  >
                    <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                    <td className="border-b border-border px-2 py-2 font-semibold sm:px-3">
                      {row.invoiceNo}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">{formatDay(row.invoiceDate)}</span>
                    </td>
                    <td className="border-b border-border px-2 py-2 sm:px-3">
                      <span className="block max-w-[140px] truncate sm:max-w-[220px]">{row.clientName}</span>
                    </td>
                    <td className="hidden border-b border-border px-3 py-2 text-xs tabular-nums sm:table-cell">{formatDay(row.invoiceDate)}</td>
                    <td className="hidden border-b border-border px-3 py-2 text-right tabular-nums md:table-cell">{inr(row.total)}</td>
                    <td className="border-b border-border px-2 py-2 text-right font-semibold tabular-nums sm:px-3">{inr(row.balance)}</td>
                    <td className="border-b border-border px-2 py-2 sm:px-3">
                      <InvoicePill status={row.status} overdue={isOverdue(row)} />
                      {row.lastRemindedAt && row.balance > 0 ? (
                        <span className="mt-0.5 hidden text-[11px] text-muted-foreground md:block">Reminded {formatDay(row.lastRemindedAt)}</span>
                      ) : null}
                    </td>
                    <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                      <div className="inline-flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                        <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 md:inline-flex" title="Open PDF" aria-label="Open PDF" onClick={() => void invoicePdf(row.id).catch(onError)}>
                          <FileText className="size-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 lg:inline-flex" title="Download PDF" aria-label="Download PDF" onClick={() => void invoicePdf(row.id, true).catch(onError)}>
                          <Download className="size-3.5" />
                        </Button>
                        {isOverdue(row) ? (
                          <Button type="button" size="sm" variant="outline" className="hidden h-8 gap-1 rounded-lg border-destructive/30 px-2 text-destructive sm:inline-flex" title="Remind the clinic" disabled={remind.isPending} onClick={() => remind.mutate(row.id)}>
                            <Send className="size-3.5" />
                            <span className="hidden lg:inline">Remind</span>
                          </Button>
                        ) : row.status !== "cancelled" && row.status !== "paid" ? (
                          <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 sm:inline-flex" title={row.status === "draft" ? "Send to the clinic" : "Send again"} aria-label="Send" disabled={send.isPending} onClick={() => send.mutate(row.id)}>
                            <Send className="size-3.5" />
                          </Button>
                        ) : null}
                        {row.status !== "draft" && row.status !== "cancelled" && row.balance > 0 ? (
                          <Button type="button" size="sm" variant="outline" className="hidden h-8 rounded-lg px-2 md:inline-flex" onClick={() => setPaying(row)}>
                            Pay
                          </Button>
                        ) : null}
                        {row.status !== "cancelled" && row.paid === 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="hidden h-8 rounded-lg px-2 lg:inline-flex"
                            title="Cancel invoice"
                            aria-label="Cancel invoice"
                            disabled={cancel.isPending}
                            onClick={() => {
                              if (window.confirm(`Cancel ${row.invoiceNo}? Its orders can then be billed again.`)) cancel.mutate(row.id);
                            }}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3"
                          onClick={() => router.push(`/dental-lab/invoices/${row.id}`)}
                        >
                          <Pencil className="size-3.5" />
                          <span className="sr-only sm:not-sr-only">Open</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {creating ? (
        <CreateInvoiceModal
          onClose={() => setCreating(false)}
          onDone={(row) => {
            setMessage(row.status === "draft" ? `${row.invoiceNo} saved as a draft.` : row.notified==="whatsapp" ? `${row.invoiceNo} issued · WhatsApp queued.` : row.notified==="email" ? `${row.invoiceNo} issued · email sent.` : `${row.invoiceNo} issued, not sent. Check clinic contact details.`);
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
    billable.filter((row) => picked.includes(row.id)).reduce((sum, row) => sum + (row.remakeOf && !row.remakeOf.chargeable ? 0 : row.agreedRate ?? priceOf(row.rateId)) * row.units, 0) +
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
      description="Uses the rate saved with each item. Undelivered work has no delivery date."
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
                          <span className="tabular-nums">{inr(rows.reduce((sum, row) => sum + (row.rateId ? (row.remakeOf && !row.remakeOf.chargeable ? 0 : row.agreedRate ?? priceOf(row.rateId)) * row.units : 0), 0))}</span>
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
                          <span className="tabular-nums">{row.rateId ? inr((row.remakeOf && !row.remakeOf.chargeable ? 0 : row.agreedRate ?? priceOf(row.rateId)) * row.units) : "₹0 · no rate, add a line"}</span>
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
