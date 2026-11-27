"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { billingQuery, type BillingFilters, type BillingReport } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/features/dashboard/clinic-overview";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", other: "Other", online: "Paid online" };
const SOURCE_LABEL: Record<string, string> = { whatsapp: "WhatsApp", walkin: "Walk-in", web: "QR / online" };
const MODE_COLOR: Record<string, string> = { cash: "bg-chart-2", upi: "bg-primary", card: "bg-chart-3", other: "bg-chart-5", online: "bg-chart-4" };
const hatch = "bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(255_255_255/0.22)_5px_7px)]";

type Preset = "today" | "7d" | "month" | "last-month" | "custom";

function rangeFor(preset: Preset, today: string, custom: { from: string; to: string }) {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7d") return { from: addDays(today, -6), to: today };
  if (preset === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (preset === "last-month") {
    const firstThis = `${today.slice(0, 7)}-01`;
    const lastPrev = addDays(firstThis, -1);
    return { from: `${lastPrev.slice(0, 7)}-01`, to: lastPrev };
  }
  return custom;
}

const selectClass = "h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-[13px] text-foreground outline-none focus-visible:border-primary";

/**
 * Billing: what the clinic (or one doctor) billed, collected and is still owed in a period, with
 * filters for doctor, payment and booking source, each doctor's share, and every visit behind it.
 */
export function BillingScreen() {
  const session = useQuery(sessionQuery);
  const today = useClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const isDoctor = session.data?.role === "doctor";
  const [preset, setPreset] = useState<Preset>("month");
  const [custom, setCustom] = useState({ from: addDays(today, -29), to: today });
  const [doctorId, setDoctorId] = useState("");
  const [status, setStatus] = useState<"" | "paid" | "pending" | "free">("");
  const [mode, setMode] = useState<"" | NonNullable<BillingFilters["mode"]>>("");
  const [source, setSource] = useState<"" | NonNullable<BillingFilters["source"]>>("");
  const range = rangeFor(preset, today, custom);
  const filters: BillingFilters = { ...range, doctorId: doctorId || undefined, status: status || undefined, mode: mode || undefined, source: source || undefined };
  const report = useQuery({ ...billingQuery(filters), placeholderData: keepPreviousData });
  const data = report.data;
  const anyFilter = Boolean(doctorId || status || mode || source);

  return (
    <Page>
      <h1 className="sr-only">Billing</h1>

      {/* Filters */}
      <Card className="flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Period"
            value={preset}
            onChange={setPreset}
            options={[
              { value: "today", label: "Today" },
              { value: "7d", label: "7 days" },
              { value: "month", label: "This month" },
              { value: "last-month", label: "Last month" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {preset === "custom" ? (
            <div className="flex items-center gap-2">
              <Input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={(event) => setCustom({ ...custom, from: event.target.value })} className="h-10 w-40" />
              <span className="text-muted-foreground">–</span>
              <Input type="date" aria-label="To" value={custom.to} min={custom.from} max={today} onChange={(event) => setCustom({ ...custom, to: event.target.value })} className="h-10 w-40" />
            </div>
          ) : (
            <span className="text-[13px] text-muted-foreground">
              {shortDate(range.from)} – {shortDate(range.to)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {!isDoctor ? (
            <select aria-label="Doctor" className={selectClass} value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
              <option value="">All doctors</option>
              {(data?.doctors ?? []).map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.name}
                </option>
              ))}
            </select>
          ) : null}
          <select aria-label="Payment" className={selectClass} value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
            <option value="">Any payment</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="free">Free</option>
          </select>
          <select aria-label="Paid by" className={selectClass} value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
            <option value="">Any mode</option>
            {Object.entries(MODE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="Booked via" className={selectClass} value={source} onChange={(event) => setSource(event.target.value as typeof source)}>
            <option value="">Any source</option>
            {Object.entries(SOURCE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {anyFilter ? (
            <button
              type="button"
              onClick={() => {
                setDoctorId("");
                setStatus("");
                setMode("");
                setSource("");
              }}
              className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
              Clear filters
            </button>
          ) : null}
        </div>
      </Card>

      {report.isError ? <p className="rounded-xl bg-destructive/8 px-4 py-3 text-sm text-destructive">{report.error instanceof ApiError ? report.error.message : "Could not load billing."}</p> : null}

      {/* Headline numbers */}
      <Card className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
        <Figure label="Billed" value={data ? rupees(data.summary.billed) : "—"} note={data ? `${data.summary.seen} patients seen` : ""} loading={!data} />
        <Figure label="Collected" value={data ? rupees(data.summary.collected) : "—"} note="Money received" tone="good" loading={!data} />
        <Figure label="Pending" value={data ? rupees(data.summary.pending) : "—"} note={data ? `${data.summary.pendingVisits} visits to collect` : ""} tone={data?.summary.pending ? "warn" : undefined} loading={!data} />
        <Figure label="Avg per paid visit" value={data ? rupees(data.summary.averagePerPaidVisit) : "—"} note={data ? `${data.summary.visits} visits` : ""} loading={!data} />
        <Figure label="Free visits" value={data ? String(data.summary.free) : "—"} note="No charge" loading={!data} />
        <Figure label="Refunded" value={data ? rupees(data.summary.refunded) : "—"} note={data ? `${data.summary.refundedVisits} visits` : ""} tone={data?.summary.refunded ? "bad" : undefined} loading={!data} />
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <DailyChart data={data} />
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-1">
          <ModeCard data={data} />
          <SourceCard data={data} />
        </div>
      </div>

      {!isDoctor ? <DoctorTable data={data} onPick={(id) => setDoctorId((current) => (current === id ? "" : id))} picked={doctorId} /> : <DoctorTable data={data} />}

      <VisitsTable data={data} loading={report.isPending} />
    </Page>
  );
}

function Figure({ label, value, note, tone, loading }: { label: string; value: string; note: string; tone?: "good" | "warn" | "bad"; loading?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      {loading ? <Skeleton className="mt-2 h-7 w-24 rounded-lg" /> : <p className="mt-1 truncate text-[26px] leading-tight font-semibold tracking-[-0.03em] tabular-nums">{value}</p>}
      <p className={cn("mt-0.5 truncate text-[12px]", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : tone === "bad" ? "text-destructive" : "text-muted-foreground")}>{note}</p>
    </div>
  );
}

function DailyChart({ data }: { data?: BillingReport }) {
  const days = data?.days ?? [];
  const peak = Math.max(1, ...days.map((day) => day.collected + day.pending));
  const every = Math.max(1, Math.ceil(days.length / 10));
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Day by day</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Collected and still pending</p>
        </div>
        <div className="flex gap-4 text-[12.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-[3px] bg-primary" />
            Collected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-[3px] bg-chart-4" />
            Pending
          </span>
        </div>
      </div>
      {!data ? (
        <Skeleton className="mt-5 h-52 rounded-xl" />
      ) : days.every((day) => day.collected + day.pending === 0) ? (
        <p className="mt-5 grid h-52 place-items-center rounded-xl bg-muted/50 text-sm text-muted-foreground">No money in this period.</p>
      ) : (
        <div className="mt-5">
          <div className="flex h-52 items-end gap-[3px] sm:gap-1.5" role="img" aria-label="Collected and pending per day">
            {days.map((day) => {
              const total = day.collected + day.pending;
              return (
                <div key={day.date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${shortDate(day.date)}: ${rupees(day.collected)} collected, ${rupees(day.pending)} pending`}>
                  <div className="absolute inset-0 rounded-md bg-muted/60" />
                  <div className="relative flex flex-col-reverse gap-[2px] overflow-hidden rounded-md" style={{ height: `${(total / peak) * 100}%` }}>
                    {day.collected > 0 ? <span className={cn("w-full rounded-[4px] bg-primary", hatch)} style={{ flexGrow: day.collected }} /> : null}
                    {day.pending > 0 ? <span className={cn("w-full rounded-[4px] bg-chart-4", hatch)} style={{ flexGrow: day.pending }} /> : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-[3px] text-[11px] text-muted-foreground sm:gap-1.5">
            {days.map((day, index) => (
              <span key={day.date} className="relative h-3.5 min-w-0 flex-1">
                {index % every === 0 ? <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap tabular-nums">{shortDate(day.date)}</span> : null}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

function ModeCard({ data }: { data?: BillingReport }) {
  const modes = (data?.byMode ?? []).filter((row) => row.amount > 0);
  const total = modes.reduce((sum, row) => sum + row.amount, 0);
  return (
    <Card>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">How patients paid</h2>
      <p className="mt-0.5 text-[13px] text-muted-foreground">Collected, by mode</p>
      <div className="mt-4 flex h-7 gap-1 overflow-hidden rounded-lg">
        {total === 0 ? <span className="flex-1 rounded-lg bg-muted" /> : null}
        {modes.map((row) => (
          <span key={row.mode} className={cn("rounded-md", MODE_COLOR[row.mode], hatch)} style={{ flexGrow: row.amount }} title={`${MODE_LABEL[row.mode]}: ${rupees(row.amount)}`} />
        ))}
      </div>
      <ul className="mt-4 space-y-2">
        {(data?.byMode ?? []).map((row) => (
          <li key={row.mode} className="flex items-center gap-2.5 text-[13.5px]">
            <i className={cn("size-2.5 rounded-[3px]", MODE_COLOR[row.mode])} />
            <span className="flex-1 text-foreground/85">{MODE_LABEL[row.mode] ?? row.mode}</span>
            <span className="text-muted-foreground tabular-nums">{row.visits}</span>
            <span className="w-24 text-right font-medium tabular-nums">{rupees(row.amount)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SourceCard({ data }: { data?: BillingReport }) {
  return (
    <Card>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Where patients came from</h2>
      <p className="mt-0.5 text-[13px] text-muted-foreground">Visits and money collected</p>
      <ul className="mt-4 space-y-3">
        {(data?.bySource ?? []).map((row) => (
          <li key={row.source} className="flex items-center justify-between gap-3 text-[13.5px]">
            <span className="text-foreground/85">{SOURCE_LABEL[row.source] ?? row.source}</span>
            <span className="tabular-nums text-muted-foreground">{row.visits} visits</span>
            <span className="w-24 text-right font-medium tabular-nums">{rupees(row.collected)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DoctorTable({ data, onPick, picked }: { data?: BillingReport; onPick?: (id: string) => void; picked?: string }) {
  const rows = data?.byDoctor ?? [];
  const anyShare = rows.some((row) => row.sharePercent != null);
  return (
    <Card className="p-0 sm:p-0">
      <div className="px-5 pt-5">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{data?.scope === "doctor" ? "Your billing" : "By doctor"}</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{anyShare ? "Each doctor's share uses the payout % set on their profile" : "Set a payout % on a doctor's profile to see their share"}</p>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13.5px]">
          <thead>
            <tr className="border-y border-border/60 bg-muted/30 text-left text-[12px] text-muted-foreground">
              <th className="px-5 py-2.5 font-medium">Doctor</th>
              <th className="px-3 py-2.5 text-right font-medium">Visits</th>
              <th className="px-3 py-2.5 text-right font-medium">Seen</th>
              <th className="px-3 py-2.5 text-right font-medium">Billed</th>
              <th className="px-3 py-2.5 text-right font-medium">Collected</th>
              <th className="px-3 py-2.5 text-right font-medium">Pending</th>
              <th className="px-3 py-2.5 text-right font-medium">Share</th>
              <th className="px-3 py-2.5 text-right font-medium">Doctor gets</th>
              <th className="px-5 py-2.5 text-right font-medium">Clinic keeps</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {!data
              ? [0, 1, 2].map((row) => (
                  <tr key={row}>
                    <td colSpan={9} className="px-5 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={row.doctorId} onClick={onPick ? () => onPick(row.doctorId) : undefined} className={cn(onPick && "cursor-pointer hover:bg-muted/40", picked === row.doctorId && "bg-primary/6")}>
                    <td className="px-5 py-3 font-medium">{row.name}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.visits}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.seen}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{rupees(row.billed)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-success">{rupees(row.collected)}</td>
                    <td className={cn("px-3 py-3 text-right tabular-nums", row.pending ? "text-warning" : "text-muted-foreground")}>{rupees(row.pending)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">{row.sharePercent != null ? `${row.sharePercent}%` : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.doctorShare != null ? rupees(row.doctorShare) : "—"}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.clinicShare != null ? rupees(row.clinicShare) : "—"}</td>
                  </tr>
                ))}
            {data && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-5 py-8 text-center text-muted-foreground">
                  No visits in this period.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const PAGE = 25;

function VisitsTable({ data, loading }: { data?: BillingReport; loading: boolean }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.rows ?? []).filter((row) => !q || `${row.patientName} ${row.doctorName} ${row.token} ${row.phoneLast4}`.toLowerCase().includes(q));
  }, [data, query]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * PAGE, current * PAGE + PAGE);

  function exportCsv() {
    const header = ["Date", "Token", "Patient", "Phone (last 4)", "Doctor", "Booked via", "Status", "Fee", "Payment", "Mode", "Due", "Refunded"];
    const escape = (value: unknown) => {
      const text = String(value ?? "");
      // Spreadsheet formulas are not run from patient names.
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [header, ...rows.map((row) => [row.date, row.token, row.patientName, row.phoneLast4, row.doctorName, SOURCE_LABEL[row.source] ?? row.source, row.status, row.fee, row.paymentStatus, row.mode ? MODE_LABEL[row.mode] : "", row.due, row.refunded ? "yes" : ""])];
    const blob = new Blob([lines.map((line) => line.map(escape).join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `billing-${data?.from}-to-${data?.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="p-0 sm:p-0">
      <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Visits</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {rows.length} in this view{data?.truncated ? " (newest 1,000)" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl bg-muted px-3 sm:w-64 sm:flex-none">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
              placeholder="Patient, doctor or token"
              aria-label="Search visits"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
            />
          </label>
          <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50">
            <Download className="size-4" />
            CSV
          </button>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13.5px]">
          <thead>
            <tr className="border-y border-border/60 bg-muted/30 text-left text-[12px] text-muted-foreground">
              <th className="px-5 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium">Patient</th>
              <th className="px-3 py-2.5 font-medium">Doctor</th>
              <th className="px-3 py-2.5 font-medium">Via</th>
              <th className="px-3 py-2.5 font-medium">Visit</th>
              <th className="px-3 py-2.5 text-right font-medium">Fee</th>
              <th className="px-5 py-2.5 font-medium">Payment</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {loading && !data
              ? [0, 1, 2, 3].map((row) => (
                  <tr key={row}>
                    <td colSpan={7} className="px-5 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              : shown.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                      {shortDate(row.date)} · #{row.token}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-medium">{row.patientName}</span>
                      {row.phoneLast4 ? <span className="ml-1.5 font-mono text-[11.5px] text-muted-foreground">••{row.phoneLast4}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-foreground/80">{row.doctorName}</td>
                    <td className="px-3 py-3 text-muted-foreground">{SOURCE_LABEL[row.source] ?? row.source}</td>
                    <td className="px-3 py-3 capitalize text-muted-foreground">{row.status.replace("_", " ")}</td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">{row.fee ? rupees(row.fee) : "—"}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11.5px] font-semibold",
                          row.refunded ? "bg-destructive/10 text-destructive" : row.paymentStatus === "paid" ? "bg-success/10 text-success" : row.paymentStatus === "free" ? "bg-muted text-muted-foreground" : "bg-warning/12 text-warning",
                        )}
                      >
                        {row.refunded ? "Refunded" : row.paymentStatus === "paid" ? `Paid${row.mode ? ` · ${MODE_LABEL[row.mode]}` : ""}` : row.paymentStatus === "free" ? "Free" : row.due ? `Due ${rupees(row.due)}` : "Pending"}
                      </span>
                    </td>
                  </tr>
                ))}
            {data && shown.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">
                  No visits match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className="flex items-center justify-between border-t border-border/60 px-5 py-3 text-[13px] text-muted-foreground">
          <span>
            Page {current + 1} of {pages}
          </span>
          <div className="flex gap-1">
            <button type="button" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} className="grid size-9 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="grid size-9 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
