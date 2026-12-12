"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { labClientsQuery, labInvoicesQuery, labRatesQuery, clientReportPdf, clientStatementPdf, saveLabClient, type DentalClient, type DentalRate } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, PanelHead } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Building2, Download, FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { inr } from "./case-parts";

/** The clinics the lab works for: contacts, special rates and what each owes. */
export function LabClientsScreen() {
  const session = useQuery(sessionQuery);
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const queryClient = useQueryClient();
  const [editClient, setEditClient] = useState<DentalClient | "new" | null>(null);
  const [statementFor, setStatementFor] = useState<{ client: DentalClient; kind: "statement" | "report" } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
  const owner = session.data?.role === "owner";
  // What each clinic still owes (owner only: lab staff do not see money).
  const invoices = useQuery({ ...labInvoicesQuery, enabled: owner });
  const owes = new Map<string, number>();
  for (const row of invoices.data?.invoices ?? []) {
    if (row.status === "cancelled" || row.status === "draft") continue;
    owes.set(row.clientId, (owes.get(row.clientId) ?? 0) + row.balance);
  }
  const rateList = rates.data?.rates ?? [];

  return (
    <Page>
      <PageHeader title="Clinics" />
        <Panel>
          <PanelHead
            icon={Building2}
            title="Clinics"
            hint="The clinics you make work for. Cases, invoices and updates go to the phone and email saved here."
            action={
              owner ? (
                <Button size="sm" variant="outline" onClick={() => setEditClient("new")}>
                  <Plus className="size-4" /> Add clinic
                </Button>
              ) : null
            }
          />
          {clients.isPending ? (
            <Skeleton className="mt-4 h-32 rounded-xl" />
          ) : (clients.data?.clients ?? []).length === 0 ? (
            <EmptyNote icon={Building2} title="No clinics yet" hint="Add the clinics you make work for. Cases and invoices go to the phone and email you save." />
          ) : (
            <ul className="mt-4 flex flex-col divide-y divide-border/60">
              {(clients.data?.clients ?? []).map((client) => (
                <li key={client.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0">
                    <Link href={`/dental-lab/clinics/${client.id}`} className={client.active ? "font-medium hover:text-primary hover:underline" : "font-medium text-muted-foreground line-through"}>
                      {client.name}
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[client.doctorName, client.phone, client.email].filter(Boolean).join(" · ") || "No phone or email yet: invoices cannot be sent"}
                      {Object.keys(client.rateOverrides).length ? ` · ${Object.keys(client.rateOverrides).length} special rates` : ""}
                    </span>
                  </span>
                  {owner && (owes.get(client.id) ?? 0) > 0 ? (
                    <span className="shrink-0 text-xs font-semibold text-warning tabular-nums">owes {inr(owes.get(client.id) ?? 0)}</span>
                  ) : null}
                  {owner ? (
                    <span className="flex shrink-0 gap-1">
                      <Button size="xs" variant="ghost" title="Brought forward, invoices, payments and balance" onClick={() => setStatementFor({ client, kind: "statement" })}>
                        <FileText className="size-3.5" /> Statement
                      </Button>
                      <Button size="xs" variant="ghost" title="Cases, billing, payments, remakes and warranty" onClick={() => setStatementFor({ client, kind: "report" })}>
                        <BarChart3 className="size-3.5" /> Report
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setEditClient(client)}>
                        Edit
                      </Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      {statementFor ? <StatementModal client={statementFor.client} kind={statementFor.kind} onClose={() => setStatementFor(null)} /> : null}
      {editClient ? <ClientModal client={editClient === "new" ? null : editClient} rates={rateList} onClose={() => setEditClient(null)} onDone={refresh} /> : null}
    </Page>
  );
}

export function ClientModal({ client, rates, onClose, onDone }: { client: DentalClient | null; rates: DentalRate[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(client?.name ?? "");
  const [doctorName, setDoctorName] = useState(client?.doctorName ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [address, setAddress] = useState(client?.address ?? "");
  const [active, setActive] = useState(client?.active ?? true);
  const [overrides, setOverrides] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(client?.rateOverrides ?? {}).map(([key, value]) => [key, String(value)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (name.trim().length < 2) return setError("Enter the clinic's name.");
    setBusy(true);
    setError("");
    const blank = (text: string) => text.trim() || null;
    const rateOverrides = Object.fromEntries(Object.entries(overrides).filter(([, value]) => value.trim() !== "").map(([key, value]) => [key, Number(value)]));
    try {
      await saveLabClient(client?.id ?? null, {
        name: name.trim(),
        doctorName: blank(doctorName),
        phone: blank(phone),
        email: blank(email),
        address: blank(address),
        ...(client ? { active, rateOverrides } : {}),
      });
      onDone();
      onClose();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="lg"
      title={client ? client.name : "Add a clinic"}
      description="Case updates and invoices go to this clinic's WhatsApp (from your own number) or email."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Clinic name">
          <Input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Doctor">
          <Input value={doctorName} maxLength={80} onChange={(event) => setDoctorName(event.target.value)} />
        </Field>
        <Field label="WhatsApp / phone">
          <Input value={phone} maxLength={20} inputMode="tel" onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <Field label="Email">
          <Input value={email} maxLength={160} type="email" onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Address (printed on invoices)" className="sm:col-span-2">
          <Input value={address} maxLength={200} onChange={(event) => setAddress(event.target.value)} />
        </Field>
      </div>
      {client && rates.length ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Special rates for this clinic (empty = price list)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {rates.map((rate) => (
              <label key={rate.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  {rate.name} <span className="text-xs text-muted-foreground">({inr(rate.rate)})</span>
                </span>
                <Input className="h-9 w-24" inputMode="decimal" value={overrides[rate.id] ?? ""} onChange={(event) => setOverrides({ ...overrides, [rate.id]: event.target.value.replace(/[^\d.]/g, "") })} />
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {client ? (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Active
        </label>
      ) : null}
    </Modal>
  );
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** A clinic's statement for a period: this month, last month, this financial year, or any dates. */
export function StatementModal({ client, kind, onClose }: { client: DentalClient; kind: "statement" | "report"; onClose: () => void }) {
  const today = todayIso();
  const [year, month] = today.split("-").map(Number) as [number, number];
  const lastMonthStart = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
  const lastMonthEnd = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
  const fyStart = `${month >= 4 ? year : year - 1}-04-01`;
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presets: Array<[string, string, string]> = [
    ["This month", `${today.slice(0, 7)}-01`, today],
    ["Last month", lastMonthStart, lastMonthEnd],
    ["This financial year", fyStart, today],
  ];
  const open = async (download: boolean) => {
    if (from > to) return setError("The start date is after the end date.");
    setBusy(true);
    setError("");
    try {
      await (kind === "report" ? clientReportPdf : clientStatementPdf)(client.id, from, to, download);
      onClose();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not open the statement.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={`${kind === "report" ? "Clinic report" : "Statement"} · ${client.name}`}
      description={
        kind === "report"
          ? "Everything with this clinic in the period: cases, invoices, payments, remakes, warranty and exchanges, and what it owes now."
          : "Brought-forward balance, every invoice and payment in the period, and what the clinic owes. Share the PDF with the clinic."
      }
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void open(true)} disabled={busy}>
              <Download className="size-4" /> Download
            </Button>
            <Button onClick={() => void open(false)} disabled={busy}>
              <FileText className="size-4" /> {busy ? "Opening…" : "Open PDF"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {presets.map(([label, start, end]) => (
          <button
            key={label}
            type="button"
            onClick={() => (setFrom(start), setTo(end))}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${from === start && to === end ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted/50"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="From">
          <Input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label="To">
          <Input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
