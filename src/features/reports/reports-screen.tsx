"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { downloadVisitsCsv, reportSummaryQuery } from "@/api/reports/reports.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { addDays, formatClinicDate, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarRange, Download, Lock, TrendingUp, UserPlus, Users, Wallet, XCircle } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type Preset = "7" | "30" | "month" | "custom";

/**
 * Enterprise reports: any range at a glance, and every visit as CSV for the owner's accountant.
 * Other plans see what it offers and where to upgrade.
 */
export function ReportsScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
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

  if (session.data && !allowed) {
    return (
      <Page className="items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl border border-purple-500/25 bg-card p-8 text-center shadow-card">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-purple-500/10 text-purple-700 dark:text-purple-300">
            <Lock className="size-5" />
          </span>
          <p className="mt-4 text-lg font-semibold tracking-tight">Reports are part of Enterprise</p>
          <p className="mt-2 text-sm text-muted-foreground">
            See visits, turn-up rate, new patients and fees for any period, and download every visit as a spreadsheet for your accountant.
          </p>
          <Button render={<Link href="/app/settings" />} nativeButton={false} className="mt-5">
            Compare plans
          </Button>
        </div>
      </Page>
    );
  }

  const data = summary.data;
  // Only visits that are over count: came (done) or did not (no-show). Future bookings are not misses.
  const turnUp = data && data.done + data.noShow > 0 ? Math.round((data.done / (data.done + data.noShow)) * 100) : null;
  const label = (date: string) => formatClinicDate(date, clinic?.dateFormat ?? "DD/MM/YYYY", { monthName: true });
  const maxSeen = Math.max(1, ...(data?.doctors ?? []).map((row) => row.seen));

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
          <Button type="button" size="sm" className="h-9 gap-1.5 text-xs" loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}>
            <Download className="size-3.5" /> Download CSV
          </Button>
        </div>
      </div>
      {exportCsv.isError ? (
        <p className="text-xs text-destructive" role="alert">
          {exportCsv.error instanceof ApiError ? exportCsv.error.message : "The file could not be downloaded."}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Users} label="Visits" value={data?.total} hint={data ? `${data.whatsapp} WhatsApp · ${data.walkIns} walk-in` : undefined} loading={summary.isPending} />
        <Stat icon={TrendingUp} label="Turn-up rate" value={turnUp === null ? undefined : `${turnUp}%`} hint={data ? `${data.done} seen` : undefined} loading={summary.isPending} />
        <Stat icon={UserPlus} label="New patients" value={data?.newPatients} loading={summary.isPending} />
        <Stat
          icon={Wallet}
          label="Fees marked paid"
          value={data ? `₹${data.collected.toLocaleString("en-IN")}` : undefined}
          loading={summary.isPending}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-card" aria-labelledby="by-doctor">
          <p id="by-doctor" className="text-sm font-semibold">
            Patients seen by doctor
          </p>
          {data && data.doctors.length === 0 ? <p className="mt-3 text-xs text-muted-foreground">No finished visits in this period.</p> : null}
          <ul className="mt-3 space-y-2.5">
            {(data?.doctors ?? []).map((row) => (
              <li key={row.name} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{row.name}</span>
                  <span className="tabular-nums text-muted-foreground">{row.seen}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(row.seen / maxSeen) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Busiest day</p>
            <p className="mt-1 text-lg font-semibold">{data?.busiestDay ? label(data.busiestDay.date) : "—"}</p>
            {data?.busiestDay ? <p className="text-xs text-muted-foreground">{data.busiestDay.visits} visits</p> : null}
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-3 text-xs">
            <XCircle className="size-4 text-warning" />
            <span>
              {data ? (
                <>
                  <b>{data.noShow}</b> no-shows · <b>{data.cancelled}</b> cancelled
                </>
              ) : (
                "—"
              )}
            </span>
          </div>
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
}: {
  icon: typeof Users;
  label: string;
  value?: number | string;
  hint?: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{loading ? <span className="inline-block h-7 w-16 animate-pulse rounded bg-muted" /> : (value ?? "—")}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
