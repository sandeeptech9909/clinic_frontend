"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  downloadInvoicesCsv,
  downloadVisitsCsv,
  reportSummaryQuery,
  type ReportSummary,
} from "@/api/reports/reports.api";
import { DoctorPayoutPanel } from "./doctor-payout-panel";
import { OrgMoneyPanel } from "./org-money-panel";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { addDays, formatClinicDate, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarRange, Clock, Download, Hourglass, Lock, TrendingUp, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type Preset = "7" | "30" | "month" | "custom";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/**
 * Pro+ insights: visits, money and patients for a period. Enterprise can also download CSV
 * and look back further than 31 days.
 */
export function ReportsScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const canCsv = Boolean(clinic?.allowReportsCsv);
  const [preset, setPreset] = useState<Preset>("30");
  const [customFrom, setCustomFrom] = useState(addDays(today, -6));
  const [customTo, setCustomTo] = useState(today);
  const allowed = Boolean(clinic?.allowReports);

  const { from, to } = useMemo(() => {
    if (preset === "7") return { from: addDays(today, -6), to: today };
    if (preset === "30") return { from: addDays(today, -29), to: today };
    if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
    return { from: customFrom, to: customTo };
  }, [preset, today, customFrom, customTo]);

  const summary = useQuery(reportSummaryQuery(from, to, allowed && from <= to));
  const exportCsv = useMutation({
    mutationFn: () => downloadVisitsCsv(from, to, `${clinic?.slug ?? "clinic"}-visits-${from}-to-${to}.csv`),
  });
  const exportInvoices = useMutation({
    mutationFn: () =>
      downloadInvoicesCsv(from, to, `${clinic?.slug ?? "clinic"}-gst-register-${from}-to-${to}.csv`),
  });

  if (session.data && !allowed) {
    return (
      <Page className="items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-8 text-center shadow-card">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Lock className="size-5" />
          </span>
          <p className="mt-4 text-lg font-semibold tracking-tight">Insights are part of Pro</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Visits per day, collection by cash, UPI and card, pending fees, busiest hours, average wait, and each doctor&apos;s numbers. Enterprise adds CSV export and longer ranges.
          </p>
          <Button render={<Link href="/app/settings" />} nativeButton={false} className="mt-5">
            Compare plans
          </Button>
        </div>
      </Page>
    );
  }

  const data = summary.data;
  const loading = summary.isPending;
  // Only visits that are over count: came (done) or did not (no-show). Future bookings are not misses.
  const turnUp = data && data.done + data.noShow > 0 ? percent(data.done, data.done + data.noShow) : null;
  const label = (date: string) => formatClinicDate(date, clinic?.dateFormat ?? "DD/MM/YYYY", { monthName: true });

  return (
    <Page>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1" role="radiogroup" aria-label="Period">
          {(
            [
              ["7", "Last 7 days"],
              ["30", "Last 30 days"],
              ["month", "This month"],
              ["custom", "Custom"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preset === value}
              onClick={() => setPreset(value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                preset === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {text}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {preset === "custom" ? (
            <div className="flex items-center gap-1.5 text-xs">
              <CalendarRange className="size-4 text-muted-foreground" />
              <input type="date" className="field h-9 py-1 text-xs" aria-label="From" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} />
              <span className="text-muted-foreground">to</span>
              <input type="date" className="field h-9 py-1 text-xs" aria-label="To" value={customTo} min={customFrom} max={today} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              {label(from)} – {label(to)}
            </span>
          )}
          {canCsv ? (
            <>
              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5 text-xs"
                loading={exportCsv.isPending}
                onClick={() => exportCsv.mutate()}
              >
                <Download className="size-3.5" /> Visits CSV
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 text-xs"
                loading={exportInvoices.isPending}
                onClick={() => exportInvoices.mutate()}
              >
                <Download className="size-3.5" /> GST register
              </Button>
            </>
          ) : (
            <Button render={<Link href="/app/settings#plan" />} nativeButton={false} variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
              <Lock className="size-3.5" /> CSV on Enterprise
            </Button>
          )}
        </div>
      </div>
      {exportCsv.isError ? (
        <p className="text-xs text-destructive" role="alert">
          {exportCsv.error instanceof ApiError ? exportCsv.error.message : "The file could not be downloaded."}
        </p>
      ) : null}
      {exportInvoices.isError ? (
        <p className="text-xs text-destructive" role="alert">
          {exportInvoices.error instanceof ApiError
            ? exportInvoices.error.message
            : "GST register could not be downloaded."}
        </p>
      ) : null}

      {canCsv ? <OrgMoneyPanel from={from} to={to} enabled={allowed && from <= to} /> : null}
      {canCsv ? <DoctorPayoutPanel from={from} to={to} enabled={allowed && from <= to} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat icon={Users} label="Visits" value={data?.total} hint={data ? `${data.done} seen` : undefined} loading={loading} />
        <Stat icon={TrendingUp} label="Turn-up rate" value={turnUp === null ? undefined : `${turnUp}%`} hint={data ? `${data.noShow} no-shows` : undefined} loading={loading} />
        <Stat icon={Wallet} label="Collected" value={data ? rupees(data.collected) : undefined} hint="Fees marked paid" loading={loading} tone="good" />
        <Stat icon={Wallet} label="Pending" value={data ? rupees(data.pending.amount) : undefined} hint={data ? `${data.pending.count} visit${data.pending.count === 1 ? "" : "s"} not paid` : undefined} loading={loading} tone={data && data.pending.amount > 0 ? "warn" : undefined} />
        <Stat icon={Hourglass} label="Average wait" value={data?.avgWaitMinutes != null ? `${data.avgWaitMinutes} min` : undefined} hint="Arrived to called in" loading={loading} />
        <Stat icon={Clock} label="Consultation" value={data?.avgConsultMinutes != null ? `${data.avgConsultMinutes} min` : undefined} hint="Average time in room" loading={loading} />
      </div>

      <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card" aria-labelledby="trend">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p id="trend" className="text-sm font-semibold">Visits per day</p>
          {data?.busiestDay ? (
            <p className="text-xs text-muted-foreground">
              Busiest: <b className="text-foreground">{label(data.busiestDay.date)}</b> · {data.busiestDay.visits} visits
            </p>
          ) : null}
        </div>
        <DailyChart days={data?.days ?? []} loading={loading} label={label} />
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
          <p className="text-sm font-semibold">How patients booked</p>
          <Split
            loading={loading}
            parts={[
              { label: "WhatsApp", value: data?.whatsapp ?? 0, color: "var(--color-chart-1)" },
              { label: "Walk-in", value: data?.walkIns ?? 0, color: "var(--color-chart-2)" },
              { label: "QR / online", value: data?.web ?? 0, color: "var(--color-chart-4)" },
            ]}
            format={(value) => String(value)}
          />
        </section>
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
          <p className="text-sm font-semibold">How patients paid</p>
          <Split
            loading={loading}
            parts={[
              { label: "Cash", value: data?.paymentModes.cash ?? 0, color: "var(--color-chart-2)" },
              { label: "UPI", value: data?.paymentModes.upi ?? 0, color: "var(--color-chart-1)" },
              { label: "Card", value: data?.paymentModes.card ?? 0, color: "var(--color-chart-4)" },
              { label: "Other", value: data?.paymentModes.other ?? 0, color: "var(--color-chart-5)" },
            ]}
            format={rupees}
          />
        </section>
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
          <p className="text-sm font-semibold">Patients</p>
          <Split
            loading={loading}
            parts={[
              { label: "New", value: data?.newPatients ?? 0, color: "var(--color-chart-1)" },
              { label: "Returning", value: data?.returningPatients ?? 0, color: "var(--color-chart-3)" },
            ]}
            format={(value) => String(value)}
          />
          <p className="mt-3 text-[11px] text-muted-foreground">{data ? `${data.cancelled} cancelled in this period.` : ""}</p>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1.3fr]">
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card" aria-labelledby="peak">
          <p id="peak" className="text-sm font-semibold">Busiest hours</p>
          <p className="text-[11px] text-muted-foreground">When patients arrive at the clinic</p>
          <HourChart hours={data?.peakHours ?? []} loading={loading} />
        </section>
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card" aria-labelledby="by-doctor">
          <p id="by-doctor" className="text-sm font-semibold">By doctor</p>
          <DoctorTable rows={data?.doctors ?? []} loading={loading} />
        </section>
      </div>

      {summary.isError ? (
        <p className="text-xs text-destructive" role="alert">
          {summary.error instanceof ApiError ? summary.error.message : "The report could not load."}
        </p>
      ) : null}
    </Page>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  loading,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value?: number | string;
  hint?: string;
  loading: boolean;
  tone?: "good" | "warn";
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className={cn("size-4", tone === "warn" ? "text-warning" : tone === "good" ? "text-success" : "text-primary")} />
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums tracking-tight sm:text-2xl">
        {loading ? <span className="inline-block h-7 w-16 animate-pulse rounded bg-muted" /> : (value ?? "—")}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Visits per day as bars; the done part is darker. Labels thin out on long ranges. */
function DailyChart({ days, loading, label }: { days: ReportSummary["days"]; loading: boolean; label: (date: string) => string }) {
  if (loading) return <div className="mt-4 h-44 animate-pulse rounded-xl bg-muted/60" />;
  if (days.length === 0 || days.every((day) => day.visits === 0)) {
    return <p className="mt-4 rounded-xl bg-muted/40 p-6 text-center text-xs text-muted-foreground">No visits in this period.</p>;
  }
  const max = Math.max(1, ...days.map((day) => day.visits));
  const every = Math.max(1, Math.ceil(days.length / 8));
  return (
    <div className="mt-4">
      <div className="flex h-44 items-end gap-[3px] border-b border-border" role="img" aria-label={`Visits per day, highest ${max}`}>
        {days.map((day) => (
          <div key={day.date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${label(day.date)}: ${day.visits} visits, ${day.done} seen, ${rupees(day.collected)}`}>
            <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-[4px] bg-primary/25" style={{ height: `${(day.visits / max) * 100}%` }}>
              <div className="w-full bg-primary" style={{ height: `${day.visits ? (day.done / day.visits) * 100 : 0}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[10px] text-muted-foreground">
        {days.map((day, index) => (
          <span key={day.date} className="min-w-0 flex-1 truncate text-center tabular-nums">
            {index % every === 0 ? day.date.slice(8, 10) + "/" + day.date.slice(5, 7) : ""}
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-primary" />Seen</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-primary/25" />Booked, not seen</span>
      </div>
    </div>
  );
}

/** One stacked bar with a legend: share of each part, and its value. */
function Split({ parts, loading, format }: { parts: Array<{ label: string; value: number; color: string }>; loading: boolean; format: (value: number) => string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (loading) return <div className="mt-4 h-24 animate-pulse rounded-xl bg-muted/60" />;
  return (
    <div className="mt-3">
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={parts.map((part) => `${part.label} ${format(part.value)}`).join(", ")}>
        {total > 0 ? parts.map((part) => <div key={part.label} style={{ width: `${percent(part.value, total)}%`, background: part.color }} />) : null}
      </div>
      <ul className="mt-3 space-y-1.5">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2 text-xs">
            <i className="size-2.5 shrink-0 rounded-sm" style={{ background: part.color }} />
            <span className="flex-1 text-foreground">{part.label}</span>
            <span className="tabular-nums font-semibold">{format(part.value)}</span>
            <span className="w-9 text-right tabular-nums text-muted-foreground">{percent(part.value, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Arrivals by hour from 8 am to 9 pm; the busiest hour is highlighted. */
function HourChart({ hours, loading }: { hours: ReportSummary["peakHours"]; loading: boolean }) {
  if (loading) return <div className="mt-4 h-36 animate-pulse rounded-xl bg-muted/60" />;
  const byHour = new Map(hours.map((row) => [row.hour, row.arrivals]));
  const known = hours.map((row) => row.hour);
  const first = Math.min(8, ...known);
  const last = Math.max(21, ...known);
  const range = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  const max = Math.max(1, ...hours.map((row) => row.arrivals));
  const peak = hours.length ? hours.reduce((best, row) => (row.arrivals > best.arrivals ? row : best)) : null;
  if (!peak) return <p className="mt-4 rounded-xl bg-muted/40 p-6 text-center text-xs text-muted-foreground">No check-ins recorded yet.</p>;
  const hourLabel = (hour: number) => `${hour % 12 || 12}${hour < 12 ? "am" : "pm"}`;
  return (
    <div className="mt-3">
      <p className="text-xs">
        Peak: <b>{hourLabel(peak.hour)}–{hourLabel(peak.hour + 1)}</b> <span className="text-muted-foreground">· {peak.arrivals} arrivals</span>
      </p>
      <div className="mt-3 flex h-28 items-end gap-1 border-b border-border" role="img" aria-label={`Arrivals by hour, peak at ${hourLabel(peak.hour)}`}>
        {range.map((hour) => {
          const value = byHour.get(hour) ?? 0;
          return (
            <div
              key={hour}
              title={`${hourLabel(hour)}: ${value}`}
              className={cn("min-w-0 flex-1 rounded-t-[4px]", hour === peak.hour ? "bg-warning" : "bg-primary/70")}
              style={{ height: `${Math.max(value ? 4 : 0, (value / max) * 100)}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex gap-1 text-[9.5px] text-muted-foreground">
        {range.map((hour) => (
          <span key={hour} className="min-w-0 flex-1 text-center">{hour % 3 === 0 ? hourLabel(hour) : ""}</span>
        ))}
      </div>
    </div>
  );
}

function DoctorTable({ rows, loading }: { rows: ReportSummary["doctors"]; loading: boolean }) {
  if (loading) return <div className="mt-4 h-28 animate-pulse rounded-xl bg-muted/60" />;
  if (rows.length === 0) return <p className="mt-3 text-xs text-muted-foreground">No visits in this period.</p>;
  const maxCollected = Math.max(1, ...rows.map((row) => row.collected));
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
            <th className="pb-2 font-semibold">Doctor</th>
            <th className="pb-2 text-right font-semibold">Visits</th>
            <th className="pb-2 text-right font-semibold">Seen</th>
            <th className="pb-2 pl-3 font-semibold">Collected</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="py-2 pr-2 font-medium text-foreground">{row.name}</td>
              <td className="py-2 text-right tabular-nums">{row.visits}</td>
              <td className="py-2 text-right tabular-nums">{row.seen}</td>
              <td className="py-2 pl-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 min-w-[3rem] flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-success" style={{ width: `${(row.collected / maxCollected) * 100}%` }} />
                  </div>
                  <span className="w-16 text-right tabular-nums font-semibold">{rupees(row.collected)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
