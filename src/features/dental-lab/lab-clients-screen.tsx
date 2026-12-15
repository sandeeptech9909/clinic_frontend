"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { labClientsQuery, labInvoicesQuery, labRatesQuery, clientReportPdf, clientStatementPdf, saveLabClient, type DentalClient, type DentalRate } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Building2, Download, FileText, Pencil, Plus, QrCode, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { inr } from "./case-parts";
import { OrderQrModal } from "./order-qr-modal";

type View = "active" | "all" | "inactive" | "owing";

/** The clinics the lab works for: contacts, special rates and what each owes. */
export function LabClientsScreen() {
  const session = useQuery(sessionQuery);
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const [editClient, setEditClient] = useState<DentalClient | "new" | null>(null);
  const [qrFor, setQrFor] = useState<DentalClient | null>(null);
  const [statementFor, setStatementFor] = useState<{ client: DentalClient; kind: "statement" | "report" } | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("active");
  const [specialOnly, setSpecialOnly] = useState(false);
  const [missingContact, setMissingContact] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
  const owner = session.data?.role === "owner";
  const invoices = useQuery({ ...labInvoicesQuery, enabled: owner });
  const owes = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of invoices.data?.invoices ?? []) {
      if (row.status === "cancelled" || row.status === "draft") continue;
      map.set(row.clientId, (map.get(row.clientId) ?? 0) + row.balance);
    }
    return map;
  }, [invoices.data?.invoices]);
  const rateList = rates.data?.rates ?? [];
  const all = useMemo(() => clients.data?.clients ?? [], [clients.data?.clients]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((row) => (view === "all" ? true : view === "active" ? row.active : view === "inactive" ? !row.active : (owes.get(row.id) ?? 0) > 0))
      .filter((row) => !specialOnly || Object.keys(row.rateOverrides).length > 0)
      .filter((row) => !missingContact || (!row.phone && !row.email))
      .filter((row) => !q || [row.name, row.doctorName ?? "", row.phone ?? "", row.email ?? ""].some((value) => value.toLowerCase().includes(q)));
  }, [all, search, view, owes, specialOnly, missingContact]);

  const sheetFilters = [specialOnly, missingContact].filter(Boolean).length;

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Clinics</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="flex min-w-0 shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 w-full flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-9 rounded-lg pl-9 sm:h-9"
              placeholder="Search clinic, doctor, phone…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search clinics"
            />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <select
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-sm font-medium sm:h-9 sm:flex-none"
              value={view}
              onChange={(event) => setView(event.target.value as View)}
              aria-label="Show clinics"
            >
              <option value="active">Active</option>
              <option value="all">All</option>
              <option value="inactive">Inactive</option>
              {owner ? <option value="owing">Owes you</option> : null}
            </select>
            <Button
              type="button"
              variant="outline"
              className={cn("relative h-9 shrink-0 gap-1.5 rounded-lg sm:h-9", sheetFilters ? "border-primary/50 text-primary" : "")}
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal className="size-4" />
              <span className="hidden sm:inline">Filters</span>
              {sheetFilters ? (
                <span className="grid size-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{sheetFilters}</span>
              ) : null}
            </Button>
            {(owner||session.data?.role==="receptionist") ? (
              <Button type="button" className="h-9 shrink-0 gap-1.5 rounded-lg sm:h-9" onClick={() => setEditClient("new")}>
                <Plus className="size-4" />
                <span className="hidden sm:inline">Add clinic</span>
                <span className="sm:hidden">Add</span>
              </Button>
            ) : null}
          </div>
        </div>

        {clients.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote
              icon={Building2}
              title={all.length === 0 ? "No clinics yet" : "Nothing here"}
              hint={all.length === 0 ? "Add the clinics you make work for. Orders and invoices go to the phone and email you save." : "Try another filter or spelling."}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-sm md:min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Doctor</th>
                  <th className="hidden border-b border-border px-3 py-2 lg:table-cell">Contact</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Rates</th>
                  {owner ? <th className="hidden border-b border-border px-3 py-2 text-right sm:table-cell">Owes</th> : null}
                  <th className="border-b border-border px-2 py-2 sm:px-3">Status</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((client, index) => {
                  const balance = owes.get(client.id) ?? 0;
                  const contact = [client.phone, client.email].filter(Boolean).join(" · ") || "—";
                  const special = Object.keys(client.rateOverrides).length;
                  return (
                    <tr
                      key={client.id}
                      className="group cursor-pointer hover:bg-muted/50"
                      onClick={() => router.push(`/dental-lab/clinics/${client.id}`)}
                    >
                      <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                      <td className="border-b border-border px-2 py-2 font-semibold sm:px-3">
                        <span className={client.active ? "" : "text-muted-foreground line-through"}>{client.name}</span>
                        <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground md:hidden">{client.doctorName || "No doctor"}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 md:table-cell">{client.doctorName || "—"}</td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs text-muted-foreground lg:table-cell">
                        <span className="block max-w-[220px] truncate">{contact}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs text-muted-foreground md:table-cell">
                        {special ? `${special} special` : "Price list"}
                      </td>
                      {owner ? (
                        <td className={cn("hidden border-b border-border px-3 py-2 text-right text-xs tabular-nums sm:table-cell", balance > 0 && "font-semibold text-warning")}>
                          {balance > 0 ? inr(balance) : "—"}
                        </td>
                      ) : null}
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <span
                          className={cn(
                            "inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                            client.active ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {client.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                        <div className="inline-flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                          {owner ? (
                            <>
                              <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 sm:inline-flex" title="QR code" onClick={() => setQrFor(client)}>
                                <QrCode className="size-3.5" />
                              </Button>
                              <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 md:inline-flex" title="Statement" onClick={() => setStatementFor({ client, kind: "statement" })}>
                                <FileText className="size-3.5" />
                              </Button>
                              <Button type="button" size="sm" variant="ghost" className="hidden h-8 rounded-lg px-2 md:inline-flex" title="Report" onClick={() => setStatementFor({ client, kind: "report" })}>
                                <BarChart3 className="size-3.5" />
                              </Button>
                              <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-2" title="Edit" onClick={() => setEditClient(client)}>
                                <Pencil className="size-3.5" />
                              </Button>
                            </>
                          ) : null}
                          <Link href={`/dental-lab/clinics/${client.id}`} className={cn(buttonVariants({ size: "sm", className: "h-8 rounded-lg px-2.5" }))}>
                            Open
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal
        placement="right"
        open={filtersOpen}
        title="Filters"
        description="Extra filters. Status stays in the dropdown next to search."
        onClose={() => setFiltersOpen(false)}
        footer={
          <div className="flex gap-2">
            {sheetFilters ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 flex-1 rounded-lg"
                onClick={() => {
                  setSpecialOnly(false);
                  setMissingContact(false);
                }}
              >
                Reset
              </Button>
            ) : null}
            <Button type="button" className="h-10 flex-1 rounded-lg" onClick={() => setFiltersOpen(false)}>
              Show results
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <label className="flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={specialOnly} onChange={(event) => setSpecialOnly(event.target.checked)} />
            <span>Only clinics with special rates</span>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={missingContact} onChange={(event) => setMissingContact(event.target.checked)} />
            <span>Missing phone and email</span>
          </label>
        </div>
      </Modal>

      {qrFor ? <OrderQrModal client={qrFor} owner={owner} onClose={() => setQrFor(null)} /> : null}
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
      description="Order updates and invoices go to this clinic's WhatsApp (from your own number) or email."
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
              <label key={rate.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  {rate.name} <span className="text-xs text-muted-foreground">({inr(rate.rate)})</span>
                </span>
                <Input className="h-9 w-24 rounded-lg" inputMode="decimal" value={overrides[rate.id] ?? ""} onChange={(event) => setOverrides({ ...overrides, [rate.id]: event.target.value.replace(/[^\d.]/g, "") })} />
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
          ? "Everything with this clinic in the period: orders, invoices, payments, remakes, warranty and exchanges, and what it owes now."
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
