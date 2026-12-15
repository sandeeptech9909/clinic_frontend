"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { clientReportPdf, labCaseSearchQuery, labClientsQuery, labOverviewQuery, labProfileQuery, type CaseSearch, type OrdersView } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { EmptyNote, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, FileText, Pencil, Plus, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { formatDay, StatusPill, WARRANTY_TONE, warrantyState } from "./case-parts";
import { LabPlanBanner } from "./lab-plan-banner";

type Warranty = "any" | "active" | "ended";
const select = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm";

/**
 * Find any work the lab ever made: for a patient, clinic, tooth or material, and when it was
 * entered or delivered. Shows the warranty, the invoice, and opens the case to remake, replace
 * under warranty or exchange it.
 */
export function LabSearchScreen() {
  const params = useSearchParams();
  const [view, setView] = useState<OrdersView>(() => {
    const asked = params.get("view");
    return asked === "new" || asked === "open" || asked === "late" || asked === "delivered" || asked === "all" ? asked : "open";
  });
  const overview = useQuery(labOverviewQuery);
  const placed = useQuery({ ...labCaseSearchQuery({ view: "new", page: 1, pageSize: 10 }), select: (data) => data.total });
  const session = useQuery(sessionQuery);
  const owner = session.data?.role === "owner";
  const clients = useQuery(labClientsQuery);
  const profile = useQuery(labProfileQuery);
  const [text, setText] = useState("");
  const [clientId, setClientId] = useState(() => params.get("clinic") ?? "");
  const [tooth, setTooth] = useState("");
  const [material, setMaterial] = useState("");
  const [on, setOn] = useState<"entered" | "delivered">("delivered");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [warranty, setWarranty] = useState<Warranty>("any");
  const [claims, setClaims] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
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
    view,
    page,
    pageSize,
  };
  // Open work shows when it is needed; finished work when it was delivered.
  const benchView = view === "new" || view === "open" || view === "late";
  const results = useQuery({ ...labCaseSearchQuery(filter), placeholderData: keepPreviousData });
  const rows = results.data?.cases ?? [];
  const total = results.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIndex = (page - 1) * pageSize;
  const endIndex = startIndex + rows.length;
  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let startPage = Math.max(1, page - 2);
    const endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) startPage = Math.max(1, endPage - maxButtons + 1);
    for (let p = startPage; p <= endPage; p++) pages.push(p);
    return pages;
  }, [page, totalPages]);

  // Clinic + warranty stay outside; badge counts only sheet filters.
  const sheetFilters = [tooth, material, from, to, claims ? "1" : "", on !== "delivered" ? on : ""].filter(Boolean).length;
  const outsideFilters = [clientId, warranty !== "any" ? warranty : ""].filter(Boolean).length;
  const clearable = Boolean(text || sheetFilters || outsideFilters);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  useEffect(() => {
    setPage(1);
  }, [q, clientId, tooth, material, from, to, on, warranty, claims, pageSize, view]);

  function clearSheetFilters() {
    setTooth("");
    setMaterial("");
    setFrom("");
    setTo("");
    setClaims(false);
    setOn("delivered");
  }

  function clearAll() {
    setText("");
    setClientId("");
    setWarranty("any");
    clearSheetFilters();
  }

  const report = (download: boolean) => {
    setError("");
    clientReportPdf(clientId, from || `${today.slice(0, 4)}-01-01`, to || today, download).catch((reason) => setError(reason instanceof ApiError ? reason.message : "Could not make the report."));
  };

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Orders</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <LabPlanBanner />
        <div className="flex min-w-0 shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 w-full flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-9 w-full rounded-lg pl-9 sm:h-9"
              autoFocus
              placeholder="Search order id, clinic, doctor, patient ref…"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-label="Search by order id, clinic, doctor or patient ref"
            />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <select
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-sm font-medium sm:h-9 sm:max-w-[180px] sm:flex-none"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              aria-label="Clinic"
            >
              <option value="">All clinics</option>
              {(clients.data?.clients ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <select
              className="hidden h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-sm font-medium sm:block sm:h-9 sm:max-w-[160px] sm:flex-none"
              value={warranty}
              onChange={(event) => setWarranty(event.target.value as Warranty)}
              aria-label="Warranty"
            >
              <option value="any">Any warranty</option>
              <option value="active">Under warranty</option>
              <option value="ended">Warranty ended</option>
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
            {owner && clientId ? (
              <>
                <Button type="button" variant="outline" className="hidden h-9 shrink-0 gap-1.5 rounded-lg sm:h-9 md:inline-flex" onClick={() => report(true)}>
                  <Download className="size-4" />
                  Report
                </Button>
                <Button type="button" className="hidden h-9 shrink-0 gap-1.5 rounded-lg sm:h-9 lg:inline-flex" onClick={() => report(false)}>
                  <FileText className="size-4" />
                  Open
                </Button>
              </>
            ) : null}
            <Link href="/dental-lab/cases/new" className={cn(buttonVariants({ className: "h-9 shrink-0 gap-1.5 rounded-lg px-3" }))} aria-label="New order">
              <Plus className="size-4" />
              <span className="hidden sm:inline">New order</span>
              <span className="sm:hidden">New</span>
            </Link>
            {clearable ? (
              <button type="button" className="shrink-0 px-1.5 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={clearAll}>
                Clear
              </button>
            ) : null}
          </div>
        </div>
        <div className="w-full min-w-0 shrink-0">
          <Segmented
            label="Show orders"
            value={view}
            onChange={setView}
            className="w-full max-lg:[&_button]:shrink-0 max-lg:[&_button]:min-w-max"
            options={[
              ...(placed.data ? [{ value: "new" as const, label: "To accept", count: placed.data }] : []),
              { value: "open", label: "On the bench", count: overview.data?.openCases },
              { value: "late", label: "Due or late", count: overview.data?.dueToday || undefined },
              { value: "delivered", label: "Delivered" },
              { value: "all", label: "All" },
            ]}
          />
        </div>

        {error ? <p className="shrink-0 text-sm text-destructive">{error}</p> : null}

        {results.isPending && !results.data ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote icon={Search} title="Nothing found" hint="Try fewer filters, or another spelling." />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border">
            <div className="min-h-0 flex-1 overflow-auto [-webkit-overflow-scrolling:touch]">
              <div className="divide-y xl:hidden">{rows.map(row=><button key={row.id} className="grid w-full gap-1 p-3 text-left text-sm wrap-anywhere" onClick={()=>router.push("/dental-lab/cases/"+row.id)}><b>{row.orderId} · {row.workName}</b><span>{row.clientName} · {row.patientName}</span><span className="text-xs text-muted-foreground">{row.status.replaceAll("_"," ")} · {row.urgent?"Urgent · ":""}{row.dueDate?formatDay(row.dueDate):"No due date"}</span></button>)}</div>
                  <table className="hidden xl:table w-full min-w-[480px] border-separate border-spacing-0 text-sm xl:min-w-[900px]">
                <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                    <th className="border-b border-border px-2 py-2 sm:px-3">Order</th>
                    <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                    <th className="hidden border-b border-border px-3 py-2 md:table-cell">Item</th>
                    <th className="hidden border-b border-border px-3 py-2 lg:table-cell">Teeth</th>
                    <th className="hidden border-b border-border px-3 py-2 md:table-cell">{benchView ? "Needed by" : "Delivered"}</th>
                    <th className="hidden border-b border-border px-3 py-2 lg:table-cell">Warranty</th>
                    <th className="border-b border-border px-2 py-2 sm:px-3">Status</th>
                    <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.id} className="group cursor-pointer hover:bg-muted/50" onClick={() => router.push(`/dental-lab/cases/${row.id}`)}>
                      <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{startIndex + index + 1}</td>
                      <td className="border-b border-border px-2 py-2 font-semibold tabular-nums sm:px-3">
                        {row.orderId ?? `#${row.caseNo}`}
                        {row.remakeOf ? (
                          <span className="ml-1.5 rounded bg-amber-500/10 px-1 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                            {row.remakeOf.type === "warranty" ? "WARRANTY" : row.remakeOf.type === "exchange" ? "EXCHANGE" : "REMAKE"}
                          </span>
                        ) : null}
                        <span className="mt-0.5 block max-w-[140px] truncate text-xs font-normal text-muted-foreground md:hidden">{row.workName}</span>
                      </td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <span className="block font-medium">{row.clientName || "—"}</span>
                        <span className="block max-w-[140px] truncate text-xs text-muted-foreground sm:max-w-[220px]">Ref: {row.patientName}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 md:table-cell">
                        <span className="block max-w-[220px] truncate">{row.workName}</span>
                        <span className="text-xs text-muted-foreground">{[row.material, `× ${row.units}`].filter(Boolean).join(" · ")}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs tabular-nums text-muted-foreground lg:table-cell">
                        {row.teeth.join(", ") || row.arch || "—"}
                        {row.shade ? <span className="block">Shade {row.shade}</span> : null}
                      </td>
                      <td
                        className={cn(
                          "hidden border-b border-border px-3 py-2 text-xs tabular-nums md:table-cell",
                          benchView && row.dueDate && row.dueDate <= today && !["delivered", "cancelled"].includes(row.status) && "font-semibold text-destructive",
                        )}
                      >
                        {benchView ? (row.dueDate ? formatDay(row.dueDate) : "-") : formatDay(row.deliveredOn)}
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs lg:table-cell">
                        {row.warranty?.until ? (
                          <span className={cn("inline-flex flex-col", WARRANTY_TONE[warrantyState(row).tone])} title={warrantyState(row).detail}>
                            <span className="inline-flex items-center gap-1 font-medium">
                              {row.warranty.active ? <ShieldCheck className="size-3.5" /> : null}
                              {warrantyState(row).text}
                            </span>
                            <span className="text-muted-foreground">till {formatDay(row.warranty.until)}</span>
                          </span>
                        ) : row.warrantyMonths ? (
                          <span className="text-muted-foreground">After delivery</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3"
                          onClick={(event) => {
                            event.stopPropagation();
                            router.push(`/dental-lab/cases/${row.id}`);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          <span className="sr-only sm:not-sr-only">Open</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              noun="orders"
              total={total}
              startIndex={startIndex}
              endIndex={endIndex}
              currentPage={page}
              totalPages={totalPages}
              pageNumbers={pageNumbers}
              pageSize={pageSize}
              onPage={setPage}
              onPageSize={setPageSize}
            />
          </div>
        )}
      </Panel>

      <Modal
        placement="right"
        open={filtersOpen}
        title="Filters"
        description="Clinic stays next to search. Extra filters are here."
        onClose={() => setFiltersOpen(false)}
        footer={
          <div className="flex gap-2">
            {sheetFilters ? (
              <Button type="button" variant="outline" className="h-10 flex-1 rounded-lg" onClick={clearSheetFilters}>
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
          <Field label="Warranty" className="sm:hidden">
            <select className={select} value={warranty} onChange={(event) => setWarranty(event.target.value as Warranty)}>
              <option value="any">Any</option>
              <option value="active">Under warranty now</option>
              <option value="ended">Warranty ended</option>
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
            <Input className="h-10 rounded-lg" inputMode="numeric" maxLength={2} placeholder="e.g. 36" value={tooth} onChange={(event) => setTooth(event.target.value.replace(/\D/g, ""))} />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Dates are</p>
            <Segmented<"entered" | "delivered">
              className="w-full rounded-lg border border-border"
              value={on}
              onChange={setOn}
              label="Dates are"
              options={[
                { value: "delivered", label: "Delivery date" },
                { value: "entered", label: "Entry date" },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={on === "delivered" ? "From" : "Entered from"}>
              <Input className="h-10 rounded-lg" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="To">
              <Input className="h-10 rounded-lg" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </div>
          <label className="flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={claims} onChange={(event) => setClaims(event.target.checked)} />
            <span>Only remakes, warranty and exchanges</span>
          </label>
          {owner && clientId ? (
            <div className="flex flex-col gap-2 border-t border-border pt-3 md:hidden">
              <Button type="button" variant="outline" className="h-10 w-full rounded-lg" onClick={() => report(true)}>
                <Download className="size-4" /> Clinic report
              </Button>
              <Button type="button" className="h-10 w-full rounded-lg" onClick={() => report(false)}>
                <FileText className="size-4" /> Open report
              </Button>
            </div>
          ) : null}
        </div>
      </Modal>
    </Page>
  );
}
