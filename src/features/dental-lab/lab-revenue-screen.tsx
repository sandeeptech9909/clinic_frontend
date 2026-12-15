"use client";

import { duesReportPdf, labRevenueQuery, revenueReportPdf, type LabRevenue } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote, PanelHead, Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { AlarmClock, BarChart3, Building2, Download, FileText, Hammer, IndianRupee, ReceiptIndianRupee, RotateCcw, Truck, Wallet } from "lucide-react";
import { useState } from "react";
import { inr } from "./case-parts";

type Span = "6" | "12" | "24";

// Two series, categorical slots 1 and 2 (validated pair), each with its own dark-mode step.
const BILLED = "bg-[#257de0] dark:bg-[#338ced]";
const COLLECTED = "bg-[#f47230] dark:bg-[#e76624]";

const monthLabel = (key: string, year = false) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", ...(year ? { year: "2-digit" } : {}), timeZone: "UTC" });

/** The dental lab owner's revenue: what was billed and collected, who owes and how late, best work, delivery speed. */
export function LabRevenueScreen() {
  const [span, setSpan] = useState<Span>("12");
  const report = useQuery(labRevenueQuery(Number(span)));
  const data = report.data;
  const change = data && data.totals.lastMonthBilled > 0 ? Math.round(((data.totals.thisMonthBilled - data.totals.lastMonthBilled) / data.totals.lastMonthBilled) * 100) : null;

  return (
    <Page>
      <PageHeader
        title="Revenue"
        action={
          data ? (
            <div className="grid min-w-0 grid-cols-2 gap-2 max-sm:w-full lg:flex lg:flex-wrap [&_button]:px-2 [&_button]:text-xs">
              <Button variant="outline" onClick={() => downloadCsv(data)}>
                <Download className="size-4" /> CSV
              </Button>
              <Button variant="outline" title="Download the dues report: who owes what, and how late" onClick={() => void duesReportPdf(true)}>
                <Download className="size-4" /> Dues report
              </Button>
              <Button variant="outline" title="Download the revenue report for this period" onClick={() => void revenueReportPdf(Number(span), true)}>
                <Download className="size-4" /> Revenue report
              </Button>
              <Button onClick={() => void revenueReportPdf(Number(span))}>
                <FileText className="size-4" /> Open report
              </Button>
            </div>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 [&>*]:min-w-0">
        <StatCard
          icon={ReceiptIndianRupee}
          label="Billed this month"
          value={data ? inr(data.totals.thisMonthBilled) : "…"}
          hint={change === null ? "Invoices sent this month" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% vs last month`}
        />
        <StatCard icon={Wallet} label="Collected this month" value={data ? inr(data.totals.thisMonthCollected) : "…"} tone="good" />
        <StatCard icon={IndianRupee} label="Clinics owe you" value={data ? inr(data.totals.outstanding) : "…"} tone={data?.totals.outstanding ? "warn" : "default"} />
        <StatCard
          icon={Hammer}
          label="Delivered, not billed"
          value={data?.totals.unbilledCases ?? "…"}
          tone={data?.totals.unbilledCases ? "warn" : "default"}
          hint={data?.totals.unbilledCases ? "Make an invoice so you get paid" : "Every delivered order is billed"}
        />
      </div>

      <Panel>
        <PanelHead
          icon={BarChart3}
          title="Billed and collected by month"
          action={
            <Segmented<Span>
              value={span}
              onChange={setSpan}
              label="Months"
              options={[
                { value: "6", label: "6 months" },
                { value: "12", label: "12 months" },
                { value: "24", label: "24 months" },
              ]}
            />
          }
        />
        {report.isLoading ? <Skeleton className="mt-4 h-56" /> : data ? <MonthlyChart data={data} /> : null}
      </Panel>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel>
          <PanelHead icon={AlarmClock} title="What clinics owe, by how late" hint="Days past the invoice's due date." />
          {data ? <Ageing ageing={data.ageing} /> : <Skeleton className="mt-4 h-32" />}
        </Panel>
        <Panel>
          <PanelHead icon={Truck} title="Delivery" hint="From entering an order to delivering it." />
          {data ? (
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
              <Fact label="Delivered" value={String(data.delivery.delivered)} />
              <Fact label="Average days" value={data.delivery.averageDays === null ? "-" : String(data.delivery.averageDays)} />
              <Fact label="On time" value={data.delivery.onTimePercent === null ? "-" : `${data.delivery.onTimePercent}%`} hint={data.delivery.late ? `${data.delivery.late} late` : undefined} />
            </dl>
          ) : (
            <Skeleton className="mt-4 h-24" />
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel>
          <PanelHead icon={Building2} title="Clinics" hint="All time, biggest first." />
          {data && !data.clients.length ? <EmptyNote icon={Building2} title="No invoices yet" hint="Clinics show here once you send them an invoice." /> : null}
          {data?.clients.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 py-2 font-medium">No.</th>
                    <th className="py-2 font-medium">Clinic</th>
                    <th className="py-2 text-right font-medium">Billed</th>
                    <th className="py-2 text-right font-medium">Paid</th>
                    <th className="py-2 text-right font-medium">Owes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.clients.map((row, index) => (
                    <tr key={row.clientId}>
                      <td className="py-2 tabular-nums text-muted-foreground">{index + 1}</td>
                      <td className="py-2">
                        <span className="font-medium">{row.name}</span>
                        <span className="block text-xs text-muted-foreground">{row.invoices} invoice{row.invoices === 1 ? "" : "s"}</span>
                      </td>
                      <td className="py-2 text-right tabular-nums">{inr(row.billed)}</td>
                      <td className="py-2 text-right tabular-nums">{inr(row.paid)}</td>
                      <td className="py-2 text-right tabular-nums">
                        {inr(row.outstanding)}
                        {row.overdue > 0 ? <span className="block text-xs font-semibold text-destructive">{inr(row.overdue)} overdue</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Panel>
        <Panel>
          <PanelHead icon={Hammer} title="Top items" hint="What earns the most, all time." />
          {data && !data.works.length ? <EmptyNote icon={Hammer} title="Nothing billed yet" hint="Your best-selling items show here." /> : null}
          {data?.works.length ? (
            <ul className="mt-3 flex flex-col gap-2.5">
              {data.works.map((row) => {
                const top = data.works[0]!.amount || 1;
                return (
                  <li key={row.work} className="text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{row.work}</span>
                      <span className="shrink-0 tabular-nums">
                        {inr(row.amount)} <span className="text-xs text-muted-foreground">· {row.units} unit{row.units === 1 ? "" : "s"}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", BILLED)} style={{ width: `${Math.max(2, (row.amount / top) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Panel>
      </div>
      <Panel>
        <PanelHead icon={RotateCcw} title="Remakes" hint={`Orders made again, in the last ${span} months.`} />
        {data?.remakes ? <Remakes remakes={data.remakes} /> : <Skeleton className="mt-4 h-32" />}
      </Panel>
      {data ? <p className="text-xs text-muted-foreground">All time: billed {inr(data.totals.billed)} · collected {inr(data.totals.collected)} · GST charged {inr(data.totals.gst)}.</p> : null}
    </Page>
  );
}

function MonthlyChart({ data }: { data: LabRevenue }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...data.monthly.flatMap((row) => [row.billed, row.collected]));
  const shown = data.monthly.find((row) => row.month === hover) ?? data.monthly.at(-1)!;
  const crowded = data.monthly.length > 12;
  return (
    <div className="mt-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-sm", BILLED)} /> Billed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-sm", COLLECTED)} /> Collected
        </span>
        <span className="ml-auto text-foreground" aria-live="polite">
          {monthLabel(shown.month, true)}: billed <b className="tabular-nums">{inr(shown.billed)}</b> · collected <b className="tabular-nums">{inr(shown.collected)}</b> · {shown.cases} delivered
        </span>
      </div>
      <div className="flex h-48 items-end gap-1 border-b border-border sm:gap-2" role="img" aria-label="Billed and collected by month">
        {data.monthly.map((row) => (
          <button
            key={row.month}
            type="button"
            className={cn("flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-t-md px-0.5", hover === row.month && "bg-muted/60")}
            onMouseEnter={() => setHover(row.month)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(row.month)}
            onBlur={() => setHover(null)}
            aria-label={`${monthLabel(row.month, true)}: billed ${inr(row.billed)}, collected ${inr(row.collected)}`}
          >
            <span className={cn("w-full max-w-4 rounded-t", BILLED)} style={{ height: `${row.billed ? Math.max(2, (row.billed / max) * 100) : 0}%` }} />
            <span className={cn("w-full max-w-4 rounded-t", COLLECTED)} style={{ height: `${row.collected ? Math.max(2, (row.collected / max) * 100) : 0}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1 sm:gap-2">
        {data.monthly.map((row, index) => (
          <span key={row.month} className="min-w-0 flex-1 truncate text-center text-[10px] text-muted-foreground">
            {!crowded || index % 3 === 0 ? monthLabel(row.month, row.month.endsWith("-01")) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function Ageing({ ageing }: { ageing: LabRevenue["ageing"] }) {
  const rows = [
    { label: "Not due yet", value: ageing.current, tone: "text-foreground" },
    { label: "1–30 days late", value: ageing.days1to30, tone: "text-warning" },
    { label: "31–60 days late", value: ageing.days31to60, tone: "text-destructive" },
    { label: "Over 60 days late", value: ageing.over60, tone: "text-destructive" },
  ];
  return (
    <ul className="mt-3 divide-y divide-border text-sm">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center justify-between py-2">
          <span className="text-muted-foreground">{row.label}</span>
          <span className={cn("font-semibold tabular-nums", row.value > 0 ? row.tone : "text-muted-foreground")}>{inr(row.value)}</span>
        </li>
      ))}
    </ul>
  );
}

const FAULT = { lab: "Lab", clinic: "Clinic", other: "Other" } as const;

/** How often work is made again, why, whose fault, and what the free remakes cost. */
function Remakes({ remakes }: { remakes: NonNullable<LabRevenue["remakes"]> }) {
  if (!remakes.total) return <EmptyNote icon={RotateCcw} title="No remakes" hint="Use Remake on an order that came back. Reasons and costs show here." />;
  const lists: Array<[string, Array<{ name: string; count: number }>]> = [
    ["Top reasons", remakes.reasons],
    ["By item", remakes.works],
    ["By clinic", remakes.clinics],
  ];
  return (
    <div className="mt-4 flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        <Fact label="Remakes" value={String(remakes.total)} />
        <Fact label="Remake rate" value={remakes.percent === null ? "-" : `${remakes.percent}%`} />
        <Fact label="Lab / clinic / other" value={`${remakes.byFault.lab} / ${remakes.byFault.clinic} / ${remakes.byFault.other}`} />
        <Fact label="Free remakes given" value={inr(remakes.freeValue)} />
      </dl>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        {lists.map(([title, rows]) => (
          <div key={title}>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{title}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {rows.map((row) => (
                <li key={row.name} className="flex justify-between gap-2">
                  <span className="truncate">{row.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{row.count}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-10 py-2 font-medium">No.</th>
              <th className="py-2 font-medium">Order</th>
              <th className="py-2 font-medium">Clinic · item · material</th>
              <th className="py-2 font-medium">Reason</th>
              <th className="py-2 font-medium">Fault</th>
              <th className="py-2 text-right font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {remakes.recent.map((row, index) => (
              <tr key={row.id}>
                <td className="py-2 tabular-nums text-muted-foreground">{index + 1}</td>
                <td className="py-2 tabular-nums">
                  #{row.caseNo} <span className="text-xs text-muted-foreground">of #{row.of}</span>
                </td>
                <td className="py-2">
                  <span className="block font-medium">{row.clinic}</span>
                  <span className="block text-xs text-muted-foreground">{[row.work, row.material, `ref ${row.patient}`].filter(Boolean).join(" · ")}</span>
                </td>
                <td className="py-2">{row.reason}</td>
                <td className="py-2">
                  {FAULT[row.fault]} <span className="text-xs text-muted-foreground">· {row.chargeable ? "charged" : "free"}</span>
                </td>
                <td className="py-2 text-right text-xs tabular-nums">{new Date(`${row.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-muted/40 p-3">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{value}</dd>
      {hint ? <dd className="text-[11px] text-destructive">{hint}</dd> : null}
    </div>
  );
}

function downloadCsv(data: LabRevenue) {
  const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const lines = [
    ["Month", "Billed", "GST", "Collected", "Invoices", "Orders delivered"].map(cell).join(","),
    ...data.monthly.map((row) => [row.month, row.billed, row.gst, row.collected, row.invoices, row.cases].map(cell).join(",")),
    "",
    ["Clinic", "Billed", "Paid", "Owes", "Overdue", "Invoices"].map(cell).join(","),
    ...data.clients.map((row) => [row.name, row.billed, row.paid, row.outstanding, row.overdue, row.invoices].map(cell).join(",")),
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `lab-revenue-${data.today}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
