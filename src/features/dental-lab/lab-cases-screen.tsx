"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { labCasesQuery, labOverviewQuery } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyNote, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ClipboardList, Inbox, Pencil, Plus, ReceiptIndianRupee, Smile } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { formatDay, inr, StatusPill } from "./case-parts";
import { LabPlanBanner } from "./lab-plan-banner";

type View = "new" | "open" | "late" | "delivered" | "all";

/** The dental lab's home: new orders from clinics, work on the bench, and what is due. */
export function LabCasesScreen() {
  const session = useQuery(sessionQuery);
  const owner = session.data?.role === "owner";
  const overview = useQuery(labOverviewQuery);
  const cases = useQuery(labCasesQuery());
  const params = useSearchParams();
  const [view, setView] = useState<View>(() => (["new", "open", "late", "delivered", "all"].includes(params.get("view") ?? "") ? (params.get("view") as View) : "open"));
  const [search, setSearch] = useState("");
  const router = useRouter();

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const rows = useMemo(() => {
    const all = cases.data?.cases ?? [];
    const q = search.trim().toLowerCase();
    return all
      .filter((row) =>
        view === "all" ? true : view === "new" ? row.status === "placed" : view === "open" ? !["delivered", "cancelled"].includes(row.status) : view === "late" ? !["delivered", "cancelled"].includes(row.status) && Boolean(row.dueDate) && row.dueDate! <= today : row.status === "delivered",
      )
      .filter((row) => !q || [row.patientName, row.clientName ?? "", row.workName, String(row.caseNo), row.orderId ?? ""].some((value) => value.toLowerCase().includes(q)));
  }, [cases.data?.cases, search, view, today]);

  const data = overview.data;
  const newOrders = (cases.data?.cases ?? []).filter((row) => row.status === "placed").length;
  const late = Boolean(data?.dueToday);

  return (
    <Page className="min-h-0 gap-0 p-0">
      {/* Title lives in the shell header; keep one for screen readers only. */}
      <h1 className="sr-only">Orders</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="shrink-0 space-y-2">
          <LabPlanBanner />

          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
            <StatCard
              compact
              icon={Inbox}
              label={
                <>
                  <span className="sm:hidden">Done</span>
                  <span className="hidden sm:inline">Delivered this month</span>
                </>
              }
              value={data?.deliveredThisMonth ?? "…"}
              tone="good"
              className="rounded-lg border-border shadow-none"
            />
            <StatCard
              compact
              icon={ClipboardList}
              label={
                <>
                  <span className="sm:hidden">Bench</span>
                  <span className="hidden sm:inline">On the bench</span>
                </>
              }
              value={data?.openCases ?? "…"}
              hint="Open orders"
              className="rounded-lg border-border shadow-none"
            />
            <StatCard
              compact
              icon={CalendarClock}
              label={
                <>
                  <span className="sm:hidden">Due</span>
                  <span className="hidden sm:inline">Due today or late</span>
                </>
              }
              value={data?.dueToday ?? "…"}
              tone={late ? "bad" : "default"}
              className="rounded-lg border-border shadow-none"
            />
            {owner ? (
              <StatCard
                compact
                icon={ReceiptIndianRupee}
                label={
                  <>
                    <span className="sm:hidden">Owes</span>
                    <span className="hidden sm:inline">Clinics owe you</span>
                  </>
                }
                value={data ? inr(data.outstanding) : "…"}
                hint={data?.readyToBill ? `${data.readyToBill} to bill` : "Unpaid invoices"}
                className="rounded-lg border-border shadow-none"
              />
            ) : (
              <StatCard compact icon={Smile} label="Clinics" value={data?.clients ?? "…"} className="rounded-lg border-border shadow-none" />
            )}
          </div>

          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Input
              className="h-9 min-w-0 flex-1 rounded-lg sm:h-9"
              placeholder="Search orders…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search by order id, clinic, doctor or patient ref"
            />
            <select
              className="h-9 w-[7.25rem] shrink-0 rounded-lg border border-border bg-card px-1.5 text-xs font-medium sm:h-9 sm:w-auto sm:max-w-[200px] sm:px-2.5 sm:text-sm"
              value={view}
              onChange={(event) => setView(event.target.value as View)}
              aria-label="Show orders"
            >
              {newOrders ? <option value="new">To accept ({newOrders})</option> : null}
              <option value="open">On the bench</option>
              <option value="late">Due or late{data?.dueToday ? ` (${data.dueToday})` : ""}</option>
              <option value="delivered">Delivered</option>
              <option value="all">All</option>
            </select>
            <Link href="/dental-lab/cases/new" className={cn(buttonVariants({ className: "size-9 shrink-0 justify-center rounded-lg px-0 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3" }))} aria-label="New order">
              <Plus className="size-4" />
              <span className="hidden sm:inline">New order</span>
            </Link>
          </div>
        </div>

        {cases.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote icon={ClipboardList} title="No orders here" hint="Add an order when work reaches you from a clinic." />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm md:min-w-[860px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Order</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Item</th>
                  <th className="hidden border-b border-border px-3 py-2 lg:table-cell">Teeth</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Needed by</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Status</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const overdue = Boolean(row.dueDate) && row.dueDate! <= today && !["delivered", "cancelled"].includes(row.status);
                  return (
                    <tr
                      key={row.id}
                      className="group cursor-pointer hover:bg-muted/50"
                      onClick={() => router.push(`/dental-lab/cases/${row.id}`)}
                    >
                      <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                      <td className="border-b border-border px-2 py-2 font-semibold tabular-nums sm:px-3">
                        {row.orderId ?? `#${row.caseNo}`}
                        {row.urgent ? <span className="ml-1.5 rounded bg-destructive/10 px-1 py-0.5 text-[10px] font-bold text-destructive">URGENT</span> : null}
                        {row.remakeOf ? (
                          <span className="ml-1.5 rounded bg-amber-500/10 px-1 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                            {row.remakeOf.type === "warranty" ? "WARRANTY" : row.remakeOf.type === "exchange" ? "EXCHANGE" : "REMAKE"}
                          </span>
                        ) : null}
                        <span className="mt-0.5 block max-w-[160px] truncate text-xs font-normal text-muted-foreground md:hidden">{row.workName}</span>
                      </td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <span className="block font-medium">{row.clientName || "—"}</span>
                        <span className="block max-w-[140px] truncate text-xs text-muted-foreground sm:max-w-[220px]">Ref: {row.patientName}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 md:table-cell">
                        <span className="block max-w-[220px] truncate">{row.workName}</span>
                        <span className="text-xs text-muted-foreground">× {row.units}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs tabular-nums text-muted-foreground lg:table-cell">{row.teeth.join(", ") || "—"}</td>
                      <td className={cn("hidden border-b border-border px-3 py-2 text-xs tabular-nums md:table-cell", overdue && "font-semibold text-destructive")}>{formatDay(row.dueDate)}</td>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Page>
  );
}
