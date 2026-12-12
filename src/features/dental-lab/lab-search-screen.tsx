"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { clientReportPdf, labCaseSearchQuery, labClientsQuery, labProfileQuery, type CaseSearch } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { EmptyNote, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, FileText, Search, ShieldCheck } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { formatDay, StatusPill } from "./case-parts";
import { useRouter } from "next/navigation";

type Warranty = "any" | "active" | "ended";
const select = "h-11 w-full rounded-xl border border-border bg-card px-3 text-sm";

/**
 * Find any work the lab ever made: for a patient, clinic, tooth or material, and when it was
 * entered or delivered. Shows the warranty, the invoice, and opens the case to remake, replace
 * under warranty or exchange it.
 */
export function LabSearchScreen() {
  const session = useQuery(sessionQuery);
  const owner = session.data?.role === "owner";
  const clients = useQuery(labClientsQuery);
  const profile = useQuery(labProfileQuery);
  const [text, setText] = useState("");
  const [clientId, setClientId] = useState("");
  const [tooth, setTooth] = useState("");
  const [material, setMaterial] = useState("");
  const [on, setOn] = useState<"entered" | "delivered">("delivered");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [warranty, setWarranty] = useState<Warranty>("any");
  const [claims, setClaims] = useState(false);
  const router = useRouter();
  const [error, setError] = useState("");
  const q = useDeferredValue(text.trim());
  const toothNo = Number(tooth);
  const filter: CaseSearch = {
    q: q || undefined,
    clientId: clientId || undefined,
    tooth: toothNo >= 11 && toothNo <= 85 ? toothNo : undefined,
    material: material || undefined,
    from: from || undefined,
    to: to || undefined,
    on,
    warranty: warranty === "any" ? undefined : warranty,
    claims: claims || undefined,
  };
  const results = useQuery({ ...labCaseSearchQuery(filter), placeholderData: keepPreviousData });
  const rows = results.data?.cases ?? [];
  const clearable = Boolean(text || clientId || tooth || material || from || to || warranty !== "any" || claims);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const report = (download: boolean) => {
    setError("");
    clientReportPdf(clientId, from || `${today.slice(0, 4)}-01-01`, to || today, download).catch((reason) => setError(reason instanceof ApiError ? reason.message : "Could not make the report."));
  };

  return (
    <Page>
      <PageHeader
        title="Search work"
        action={
          owner && clientId ? (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => report(true)}>
                <Download className="size-4" /> Clinic report
              </Button>
              <Button onClick={() => report(false)}>
                <FileText className="size-4" /> Open report
              </Button>
            </div>
          ) : null
        }
      />

      <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-12 pl-10 text-base" autoFocus placeholder="Search patient, doctor, work, shade, case no. or invoice no." value={text} onChange={(event) => setText(event.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Field label="Clinic">
            <select className={select} value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">All clinics</option>
              {(clients.data?.clients ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Material">
            <select className={select} value={material} onChange={(event) => setMaterial(event.target.value)}>
              <option value="">Any material</option>
              {(profile.data?.materials ?? []).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tooth (FDI)">
            <Input inputMode="numeric" maxLength={2} placeholder="e.g. 36" value={tooth} onChange={(event) => setTooth(event.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Warranty">
            <select className={select} value={warranty} onChange={(event) => setWarranty(event.target.value as Warranty)}>
              <option value="any">Any</option>
              <option value="active">Under warranty now</option>
              <option value="ended">Warranty ended</option>
            </select>
          </Field>
          <Field label={on === "delivered" ? "Delivered from" : "Entered from"}>
            <Input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <Segmented<"entered" | "delivered">
              value={on}
              onChange={setOn}
              label="Dates are"
              options={[
                { value: "delivered", label: "By delivery date" },
                { value: "entered", label: "By entry date" },
              ]}
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={claims} onChange={(event) => setClaims(event.target.checked)} /> Only remakes, warranty and exchanges
            </label>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {results.data ? (results.data.capped ? "First 300 matches" : `${results.data.total} match${results.data.total === 1 ? "" : "es"}`) : ""}
            </span>
            {clearable ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setText("");
                  setClientId("");
                  setTooth("");
                  setMaterial("");
                  setFrom("");
                  setTo("");
                  setWarranty("any");
                  setClaims(false);
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </section>

      {results.isPending ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : rows.length === 0 ? (
        <section className="rounded-2xl border border-border/60 bg-card shadow-card">
          <EmptyNote icon={Search} title="Nothing found" hint="Try fewer filters, or another spelling." />
        </section>
      ) : (
        <section className="overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-card">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Case</th>
                <th className="px-2 py-2.5 font-semibold">Clinic · patient</th>
                <th className="px-2 py-2.5 font-semibold">Work</th>
                <th className="px-2 py-2.5 font-semibold">Teeth · shade</th>
                <th className="px-2 py-2.5 font-semibold">Entered</th>
                <th className="px-2 py-2.5 font-semibold">Delivered</th>
                <th className="px-2 py-2.5 font-semibold">Warranty</th>
                <th className="px-2 py-2.5 font-semibold">Invoice</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-muted/40" onClick={() => router.push(`/dental-lab/cases/${row.id}`)}>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">
                    #{row.caseNo}
                    {row.remakeOf ? (
                      <span className="block text-[10px] font-bold text-amber-600">
                        {row.remakeOf.type === "warranty" ? "WARRANTY" : row.remakeOf.type === "exchange" ? "EXCHANGE" : "REMAKE"} of #{row.remakeOf.caseNo}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2 py-2.5">
                    {row.clientName}
                    <span className="block text-xs text-muted-foreground">{row.patientName}</span>
                  </td>
                  <td className="px-2 py-2.5">
                    {row.workName}
                    <span className="block text-xs text-muted-foreground">
                      {[row.material, `${row.units} unit${row.units === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-xs tabular-nums">
                    {row.teeth.join(", ") || row.arch || "-"}
                    {row.shade ? <span className="block text-muted-foreground">Shade {row.shade}</span> : null}
                  </td>
                  <td className="px-2 py-2.5 text-xs">{formatDay(row.enteredOn)}</td>
                  <td className="px-2 py-2.5 text-xs">{formatDay(row.deliveredOn)}</td>
                  <td className="px-2 py-2.5 text-xs">
                    {row.warranty?.until ? (
                      <span className={row.warranty.active ? "inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                        {row.warranty.active ? <ShieldCheck className="size-3.5" /> : null}
                        {row.warranty.active ? "Till" : "Ended"} {formatDay(row.warranty.until)}
                      </span>
                    ) : row.warrantyMonths ? (
                      <span className="text-muted-foreground">After delivery</span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-xs">{row.invoiceNo ?? "-"}</td>
                  <td className="px-4 py-2.5">
                    <StatusPill status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

    </Page>
  );
}
