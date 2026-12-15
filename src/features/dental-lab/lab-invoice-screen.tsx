"use client";

import { ApiError } from "@/api/client";
import { cancelLabInvoice, invoicePdf, labInvoiceQuery, recordLabPayment, remindLabInvoice, sendLabInvoice } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, ReceiptIndianRupee, Send, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { formatDay, inr, InvoicePill, isOverdue, PaymentModal } from "./case-parts";
import { DetailHeader } from "./detail-header";

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque", other: "Other" };

/** One invoice on its own page: lines with their cases, totals, payments, and every action on it. */
export function LabInvoiceScreen({ invoiceId }: { invoiceId: string }) {
  const queryClient = useQueryClient();
  const invoice = useQuery(labInvoiceQuery(invoiceId));
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState("");
  const onError = (reason: unknown) => setMessage(reason instanceof ApiError ? reason.message : "That did not work. Try again.");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
  const told = (channel: string | undefined) => (channel === "whatsapp" ? "on WhatsApp" : channel === "email" ? "by email" : "");
  const send = useMutation({
    mutationFn: () => sendLabInvoice(invoiceId),
    onSuccess: (row) => {
      setMessage(row.notified && row.notified !== "none" ? `Sent ${told(row.notified)}.` : "Issued without notification. Check the clinic contact and messaging setup.");
      void refresh();
    },
    onError,
  });
  const remind = useMutation({
    mutationFn: () => remindLabInvoice(invoiceId),
    onSuccess: (row) => {
      setMessage(`Reminder sent ${told(row.notified)}.`);
      void refresh();
    },
    onError,
  });
  const cancel = useMutation({
    mutationFn: () => cancelLabInvoice(invoiceId),
    onSuccess: () => {
      setMessage("Cancelled. Its orders can be billed again.");
      void refresh();
    },
    onError,
  });
  const row = invoice.data;
  const back = { href: "/dental-lab/invoices", label: "Invoices" };

  if (invoice.isError) {
    return (
      <Page>
        <DetailHeader back={back} title="Invoice" />
        <Panel>
          <EmptyNote icon={ReceiptIndianRupee} title="Invoice not found" hint="It may have been removed, or the link is wrong." />
        </Panel>
      </Page>
    );
  }
  if (!row) {
    return (
      <Page>
        <DetailHeader back={back} title="Invoice" />
        <Skeleton className="h-96 rounded-2xl" />
      </Page>
    );
  }
  const overdue = isOverdue(row);
  const gst = row.cgst + row.sgst + row.igst;

  return (
    <Page>
      <DetailHeader
        back={back}
        title={`Invoice ${row.invoiceNo}`}
        badge={<InvoicePill status={row.status} overdue={overdue} />}
        facts={`${row.clientName ?? "Clinic"} · ${formatDay(row.invoiceDate)} · ${inr(row.total)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void invoicePdf(row.id, true).catch(onError)}>
              <Download className="size-4" /> Download PDF
            </Button>
            <Button variant="outline" onClick={() => void invoicePdf(row.id).catch(onError)}>
              <FileText className="size-4" /> Open / print
            </Button>
            {row.status === "draft" || (row.status !== "cancelled" && row.status !== "paid" && !overdue) ? (
              <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate()}>
                <Send className="size-4" /> {row.status === "draft" ? "Send to clinic" : "Send again"}
              </Button>
            ) : null}
            {overdue ? (
              <Button variant="outline" className="border-destructive/30 text-destructive" disabled={remind.isPending} onClick={() => remind.mutate()}>
                <Send className="size-4" /> Remind to pay
              </Button>
            ) : null}
            {row.status !== "draft" && row.status !== "cancelled" && row.balance > 0 ? (
              <Button onClick={() => setPaying(true)}>
                <Wallet className="size-4" /> Record payment
              </Button>
            ) : null}
          </div>
        }
      />
      {message ? (
        <p className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm" role="status">
          {message}
        </p>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_300px] [&>*]:min-w-0">
        <Panel>
          <div className="grid grid-cols-2 gap-2 border-b pb-3 text-sm wrap-anywhere lg:grid-cols-4">
            <Fact label="Billed to">
              <Link href={`/dental-lab/clinics/${row.clientId}`} className="font-medium text-primary hover:underline">
                {row.clientName ?? "Clinic"}
              </Link>
            </Fact>
            <Fact label="Invoice date">{formatDay(row.invoiceDate)}</Fact>
            <Fact label="Due date">
              <span className={overdue ? "font-semibold text-destructive" : undefined}>{formatDay(row.dueDate)}</span>
            </Fact>
            <Fact label="Issued">{row.sentAt ? formatDay(row.sentAt) : "Not yet"}{row.channel&&<span className="block text-xs">{row.channel==="whatsapp"?"WhatsApp queued":row.channel==="email"?"Email sent":"No notification"}</span>}</Fact>
          </div>
          <div className="overflow-x-auto">
            <div className="divide-y xl:hidden">{row.items.map((item,i)=><div className="grid gap-1 py-3 text-sm wrap-anywhere" key={i}><b>{item.service} · {item.orderId}</b><span>{item.patientRef} {item.details}</span><span className="text-xs">{item.deliveryDate?"Delivered "+formatDay(item.deliveryDate):"No delivery recorded"}</span><div className="flex justify-between"><span>{item.units} × {inr(item.rate)}</span><strong>{inr(item.amount)}</strong></div></div>)}</div><table className="mt-2 hidden w-full text-sm xl:table">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 py-2 font-medium">No.</th>
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium">Delivered</th>
                  <th className="py-2 text-right font-medium">Units</th>
                  <th className="py-2 text-right font-medium">Rate</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {row.items.map((item, index) => {
                  // A new order starts: one band with its id, patient ref and how many items it has on this bill.
                  const startsOrder = Boolean(item.groupId) && item.groupId !== row.items[index - 1]?.groupId;
                  const count = item.groupId ? row.items.filter((other) => other.groupId === item.groupId).length : 0;
                  return (
                  <Fragment key={index}>
                  {startsOrder ? (
                    <tr className="bg-muted/50">
                      <td colSpan={6} className="px-2 py-1.5 text-xs font-semibold">
                        Order {item.groupId}
                        <span className="font-normal text-muted-foreground">
                          {item.patientRef ? ` · ref ${item.patientRef}` : ""}
                          {count > 1 ? ` · ${count} items` : ""}
                        </span>
                      </td>
                    </tr>
                  ) : null}
                  <tr>
                    <td className="py-2.5 tabular-nums text-muted-foreground">{index + 1}</td>
                    <td className="py-2.5">
                      <span className="font-medium">{item.service}</span>
                      {item.caseId ? (
                        <Link href={`/dental-lab/cases/${item.caseId}`} className="ml-1.5 text-xs text-primary hover:underline">
                          {item.orderId ?? `#${item.caseNo}`}
                        </Link>
                      ) : null}
                      {item.details ? <span className="block text-xs text-muted-foreground">{item.details}</span> : null}
                    </td>
                    <td className="py-2.5 text-xs">{formatDay(item.deliveryDate)}</td>
                    <td className="py-2.5 text-right tabular-nums">{item.units}</td>
                    <td className="py-2.5 text-right tabular-nums">{inr(item.rate)}</td>
                    <td className="py-2.5 text-right font-medium tabular-nums">{inr(item.amount)}</td>
                  </tr>
                  </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {row.notes ? <p className="mt-4 rounded-xl bg-muted/40 p-3 text-sm">{row.notes}</p> : null}
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel>
            <dl className="flex flex-col gap-2 text-sm">
              <Line label="Subtotal" value={inr(row.subtotal)} />
              {row.discount ? <Line label="Discount" value={`− ${inr(row.discount)}`} /> : null}
              {row.cgst ? <Line label={`CGST (${row.gstRate / 2}%)`} value={inr(row.cgst)} /> : null}
              {row.sgst ? <Line label={`SGST (${row.gstRate / 2}%)`} value={inr(row.sgst)} /> : null}
              {row.igst ? <Line label={`IGST (${row.gstRate}%)`} value={inr(row.igst)} /> : null}
              {!gst ? <Line label="GST" value="None" /> : null}
              <div className="my-1 border-t border-border/60" />
              <Line label="Total" value={inr(row.total)} strong />
              <Line label="Paid" value={inr(row.paid)} />
              <div className="mt-1 flex items-baseline justify-between rounded-xl bg-primary/10 px-3 py-2.5">
                <dt className="font-medium">Balance due</dt>
                <dd className="text-xl font-bold text-primary tabular-nums">{inr(row.balance)}</dd>
              </div>
            </dl>
            {row.lastRemindedAt && row.balance > 0 ? <p className="mt-2 text-xs text-muted-foreground">Last reminded {formatDay(row.lastRemindedAt)}.</p> : null}
          </Panel>
          <Panel>
            <p className="text-sm font-semibold">Payments</p>
            {row.payments.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No payment yet.</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-border/60 text-sm">
                {row.payments.map((payment) => (
                  <li key={payment.id} className="flex items-baseline justify-between gap-2 py-2">
                    <span>
                      {formatDay(payment.date)} · {MODE[payment.mode] ?? payment.mode}
                      {payment.ref ? <span className="block text-xs text-muted-foreground">Ref {payment.ref}</span> : null}
                    </span>
                    <span className="font-medium tabular-nums">{inr(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {row.status !== "cancelled" && row.paid === 0 ? (
            <Button
              variant="ghost"
              className="self-start text-destructive"
              disabled={cancel.isPending}
              onClick={() => {
                if (window.confirm(`Cancel ${row.invoiceNo}? Its orders can then be billed again.`)) cancel.mutate();
              }}
            >
              <Trash2 className="size-4" /> Cancel invoice
            </Button>
          ) : null}
        </div>
      </div>

      {paying ? (
        <PaymentModal
          title={`Payment on ${row.invoiceNo}`}
          balance={row.balance}
          onClose={() => setPaying(false)}
          onSave={async (input) => {
            await recordLabPayment(row.id, input);
            setMessage("Payment saved.");
            await refresh();
          }}
        />
      ) : null}
    </Page>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
      <div className="truncate">{children}</div>
    </div>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? "font-semibold" : ""}`}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
