"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { labCasesQuery, labClientsQuery, labInvoicesQuery, labRatesQuery } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote, PanelHead, StatCard } from "@/components/ui/panel-kit";
import { Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, QrCode, Search, Building2, ClipboardList, FileText, Mail, MapPin, Phone, ReceiptIndianRupee, Stethoscope, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay, inr, InvoicePill, isOverdue, StatusPill } from "./case-parts";
import { DetailHeader } from "./detail-header";
import { OrderQrModal } from "./order-qr-modal";
import { ClientModal, StatementModal } from "./lab-clients-screen";

/** One clinic on its own page: contacts, what it owes, its cases and its invoices, its statement and report. */
export function LabClinicScreen({ clientId }: { clientId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const owner = useQuery(sessionQuery).data?.role === "owner";
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const cases = useQuery(labCasesQuery({ clientId }));
  const invoices = useQuery({ ...labInvoicesQuery, enabled: owner });
  const [editing, setEditing] = useState(false);
  const [pdf, setPdf] = useState<"statement" | "report" | null>(null);
  const [qr, setQr] = useState(false);
  const [find, setFind] = useState("");
  const client = clients.data?.clients.find((row) => row.id === clientId);
  const bills = (invoices.data?.invoices ?? []).filter((row) => row.clientId === clientId);
  const live = bills.filter((row) => row.status !== "draft" && row.status !== "cancelled");
  const owes = live.reduce((sum, row) => sum + row.balance, 0);
  const overdue = live.filter((row) => isOverdue(row)).reduce((sum, row) => sum + row.balance, 0);
  const caseRows = cases.data?.cases ?? [];
  // This clinic's cases by order id, patient ref, work or material: "which crown of R. Shah came back?"
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length
    ? caseRows.filter((row) => {
        const hay = [row.orderId ?? "", String(row.caseNo), row.patientName, row.workName, row.material ?? "", row.shade ?? "", row.teeth.join(" ")].join(" ").toLowerCase();
        return words.every((word) => hay.includes(word));
      })
    : caseRows;
  const open = caseRows.filter((row) => !["delivered", "cancelled"].includes(row.status)).length;

  const back = { href: "/dental-lab/clinics", label: "Clinics" };
  if (clients.isPending) {
    return (
      <Page>
        <DetailHeader back={back} title="Clinic" />
        <Skeleton className="h-72 rounded-2xl" />
      </Page>
    );
  }
  if (!client) {
    return (
      <Page>
        <DetailHeader back={back} title="Clinic" />
        <Panel>
          <EmptyNote icon={Building2} title="Clinic not found" hint="It may have been removed, or the link is wrong." />
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <DetailHeader
        back={back}
        title={client.name}
        badge={client.active ? null : <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Not active</span>}
        facts={[client.doctorName, client.phone, client.email].filter(Boolean).join(" · ") || undefined}
        action={
          owner ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setQr(true)}>
                <QrCode className="size-4" /> Order QR
              </Button>
              <Button variant="outline" onClick={() => setPdf("statement")}>
                <FileText className="size-4" /> Statement
              </Button>
              <Button variant="outline" onClick={() => setPdf("report")}>
                <BarChart3 className="size-4" /> Report
              </Button>
              <Button onClick={() => setEditing(true)}>Edit clinic</Button>
            </div>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={ClipboardList} label="Orders" value={cases.data ? caseRows.length : "…"} hint={`${open} open`} />
        <StatCard icon={ReceiptIndianRupee} label="Billed" value={owner ? inr(live.reduce((sum, row) => sum + row.total, 0)) : "-"} hint={`${live.length} invoice${live.length === 1 ? "" : "s"}`} />
        <StatCard icon={Wallet} label="Owes you" value={owner ? inr(owes) : "-"} tone={owes > 0 ? "bad" : "default"} />
        <StatCard icon={Wallet} label="Overdue" value={owner ? inr(overdue) : "-"} tone={overdue > 0 ? "bad" : "default"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel>
          <PanelHead icon={Building2} title="Contact" hint="Updates and invoices go here." />
          <ul className="mt-3 flex flex-col gap-2.5 text-sm">
            <Contact icon={Stethoscope} value={client.doctorName} empty="No doctor name" />
            <Contact icon={Phone} value={client.phone} empty="No phone: no WhatsApp updates" />
            <Contact icon={Mail} value={client.email} empty="No email" />
            <Contact icon={MapPin} value={client.address} empty="No address" />
          </ul>
          {Object.keys(client.rateOverrides).length ? (
            <div className="mt-4 border-t border-border/60 pt-3">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Special rates</p>
              <ul className="flex flex-col gap-1 text-sm">
                {Object.entries(client.rateOverrides).map(([rateId, value]) => (
                  <li key={rateId} className="flex justify-between gap-2">
                    <span className="truncate">{rates.data?.rates.find((rate) => rate.id === rateId)?.name ?? "Item"}</span>
                    <span className="tabular-nums">{inr(value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>

        <Panel>
          <PanelHead icon={ClipboardList} title="Orders" hint="Newest first. Open one for its slip, remake or warranty." />
          {caseRows.length ? (
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Order id, patient ref, item or material…" aria-label="Search this clinic's orders" />
            </div>
          ) : null}
          {cases.isPending ? (
            <Skeleton className="mt-3 h-32" />
          ) : caseRows.length === 0 ? (
            <EmptyNote icon={ClipboardList} title="No orders yet" hint="Orders you enter for this clinic show here." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 py-2 font-medium">No.</th>
                    <th className="py-2 font-medium">Order</th>
                    <th className="py-2 font-medium">Patient ref</th>
                    <th className="py-2 font-medium">Item</th>
                    <th className="py-2 font-medium">Needed by</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {shown.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                        No case of this clinic matches “{find.trim()}”.
                      </td>
                    </tr>
                  ) : null}
                  {shown.slice(0, 50).map((row, index) => (
                    <tr key={row.id} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(`/dental-lab/cases/${row.id}`)}>
                      <td className="py-2 tabular-nums text-muted-foreground">{index + 1}</td>
                      <td className="py-2 font-semibold tabular-nums">{row.orderId ?? `#${row.caseNo}`}</td>
                      <td className="py-2 text-muted-foreground">{row.patientName}</td>
                      <td className="py-2">
                        {row.workName}
                        <span className="text-muted-foreground">{row.material ? ` · ${row.material}` : ""} × {row.units}</span>
                      </td>
                      <td className="py-2 text-xs">{formatDay(row.dueDate)}</td>
                      <td className="py-2">
                        <StatusPill status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length > 50 ? (
                <Link href={`/dental-lab/cases?view=all&clinic=${clientId}`} className="mt-2 inline-block text-xs text-primary hover:underline">
                  See all {shown.length} orders in Orders
                </Link>
              ) : null}
            </div>
          )}
        </Panel>
      </div>

      {owner ? (
        <Panel>
          <PanelHead icon={ReceiptIndianRupee} title="Invoices" />
          {bills.length === 0 ? (
            <EmptyNote icon={ReceiptIndianRupee} title="No invoices yet" hint="Bill this clinic's delivered orders from the Invoices page." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 py-2 font-medium">No.</th>
                    <th className="py-2 font-medium">Invoice</th>
                    <th className="py-2 font-medium">Date</th>
                    <th className="py-2 font-medium">Due</th>
                    <th className="py-2 text-right font-medium">Total</th>
                    <th className="py-2 text-right font-medium">Balance</th>
                    <th className="py-2 pl-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {bills.map((row, index) => (
                    <tr key={row.id} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(`/dental-lab/invoices/${row.id}`)}>
                      <td className="py-2 tabular-nums text-muted-foreground">{index + 1}</td>
                      <td className="py-2 font-semibold">{row.invoiceNo}</td>
                      <td className="py-2 text-xs">{formatDay(row.invoiceDate)}</td>
                      <td className="py-2 text-xs">{formatDay(row.dueDate)}</td>
                      <td className="py-2 text-right tabular-nums">{inr(row.total)}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">{inr(row.balance)}</td>
                      <td className="py-2 pl-4">
                        <InvoicePill status={row.status} overdue={isOverdue(row)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {editing ? (
        <ClientModal client={client} rates={rates.data?.rates ?? []} onClose={() => setEditing(false)} onDone={() => void queryClient.invalidateQueries({ queryKey: ["dental-lab"] })} />
      ) : null}
      {qr ? <OrderQrModal client={client} owner={owner} onClose={() => setQr(false)} /> : null}
      {pdf ? <StatementModal client={client} kind={pdf} onClose={() => setPdf(null)} /> : null}
    </Page>
  );
}

function Contact({ icon: Icon, value, empty }: { icon: typeof Phone; value: string | null; empty: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className={value ? "min-w-0 break-words" : "text-muted-foreground"}>{value || empty}</span>
    </li>
  );
}
