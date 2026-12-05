"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  billingQuery,
  type BillingFilters,
  type BillingReport,
} from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { DayBars } from "@/components/ui/day-bars";
import { Donut } from "@/components/ui/donut";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterBar, FilterChip, PeriodPicker } from "@/components/ui/filters";
import {
  Card,
  CardTitle,
  Legend,
  Panel,
} from "@/features/dashboard/clinic-overview";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useIsNarrow } from "@/lib/use-is-mobile";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  BadgeIndianRupee,
  ClipboardCheck,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  Gift,
  ReceiptText,
  RotateCcw,
  Smartphone,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { useMemo, useState, type ComponentType } from "react";

const rupees = (value: number) =>
  `₹${Math.round(value).toLocaleString("en-IN")}`;
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const visitCount = (n: number) => `${n} ${n === 1 ? "visit" : "visits"}`;
const MODE_LABEL: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  other: "Other",
  online: "Paid online",
};
const SOURCE_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  walkin: "Walk-in",
  web: "QR / online",
};
const MODE_TONE: Record<string, { dot: string; stroke: string }> = {
  upi: { dot: "bg-primary", stroke: "stroke-primary" },
  cash: { dot: "bg-chart-2", stroke: "stroke-chart-2" },
  card: { dot: "bg-chart-3", stroke: "stroke-chart-3" },
  online: { dot: "bg-chart-4", stroke: "stroke-chart-4" },
  other: { dot: "bg-chart-5", stroke: "stroke-chart-5" },
};
const SOURCE_TONE: Record<string, string> = {
  whatsapp: "bg-success",
  walkin: "bg-chart-4",
  web: "bg-chart-3",
};

type Preset = "today" | "7d" | "month" | "last-month" | "custom";

function rangeFor(
  preset: Preset,
  today: string,
  custom: { from: string; to: string },
) {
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

/**
 * Billing: what the clinic (or one doctor) billed, collected and is still owed in a period, with
 * filters for doctor, payment and booking source, each doctor's share, and every visit behind it.
 */
export function BillingScreen() {
  const session = useQuery(sessionQuery);
  const today = useClinicToday(
    session.data?.clinic?.timezone || "Asia/Kolkata",
  );
  const isDoctor = session.data?.role === "doctor";
  const [preset, setPreset] = useState<Preset>("month");
  const [custom, setCustom] = useState({
    from: addDays(today, -29),
    to: today,
  });
  const [doctorId, setDoctorId] = useState("");
  const [status, setStatus] = useState<"" | "paid" | "pending" | "free">("");
  const [mode, setMode] = useState<"" | NonNullable<BillingFilters["mode"]>>(
    "",
  );
  const [source, setSource] = useState<
    "" | NonNullable<BillingFilters["source"]>
  >("");
  const [visit, setVisit] = useState<"" | NonNullable<BillingFilters["visit"]>>(
    "",
  );
  const [query, setQuery] = useState("");
  const range = rangeFor(preset, today, custom);
  const filters: BillingFilters = {
    visit: visit || undefined,
    ...range,
    doctorId: doctorId || undefined,
    status: status || undefined,
    mode: mode || undefined,
    source: source || undefined,
  };
  const report = useQuery({
    ...billingQuery(filters),
    placeholderData: keepPreviousData,
  });
  const data = report.data;

  return (
    <Page>
      <h1 className="sr-only">Billing</h1>

      <FilterBar
        search={{
          value: query,
          onChange: setQuery,
          placeholder: "Patient, doctor or queue no.",
        }}
        active={
          [doctorId, status, mode, source, visit, query].filter(Boolean).length
        }
        onClear={() => {
          setDoctorId("");
          setStatus("");
          setMode("");
          setSource("");
          setVisit("");
          setQuery("");
        }}
      >
        <PeriodPicker
          value={preset}
          onChange={setPreset}
          from={range.from}
          to={range.to}
          max={today}
          presets={[
            { value: "today", label: "Today" },
            { value: "7d", label: "Last 7 days" },
            { value: "month", label: "This month" },
            { value: "last-month", label: "Last month" },
            { value: "custom", label: "Custom" },
          ]}
          custom={{ value: "custom", onApply: setCustom }}
        />
        {!isDoctor ? (
          <FilterChip
            label="Doctor"
            icon={Stethoscope}
            value={doctorId}
            onChange={setDoctorId}
            allLabel="All doctors"
            options={(data?.doctors ?? []).map((doctor) => ({
              value: doctor.id,
              label: doctor.name,
            }))}
          />
        ) : null}
        <FilterChip
          label="Payment"
          icon={CircleDollarSign}
          value={status}
          onChange={setStatus}
          options={[
            { value: "paid", label: "Paid" },
            { value: "pending", label: "Pending" },
            { value: "free", label: "Free" },
          ]}
        />
        <FilterChip
          label="Paid by"
          icon={CreditCard}
          value={mode}
          onChange={setMode}
          allLabel="Any mode"
          options={Object.entries(MODE_LABEL).map(([value, label]) => ({
            value: value as NonNullable<BillingFilters["mode"]>,
            label,
          }))}
        />
        <FilterChip
          label="Booked via"
          icon={Smartphone}
          value={source}
          onChange={setSource}
          allLabel="Any source"
          options={Object.entries(SOURCE_LABEL).map(([value, label]) => ({
            value: value as NonNullable<BillingFilters["source"]>,
            label,
          }))}
        />
        <FilterChip
          label="Visit"
          icon={ClipboardCheck}
          value={visit}
          onChange={setVisit}
          allLabel="Any visit"
          options={[
            { value: "done", label: "Seen" },
            { value: "open", label: "Booked / in clinic" },
            { value: "no_show", label: "Missed" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
      </FilterBar>

      {report.isError ? (
        <p className="rounded-xl bg-destructive/8 px-4 py-3 text-sm text-destructive">
          {report.error instanceof ApiError
            ? report.error.message
            : "Could not load billing."}
        </p>
      ) : null}

      {/* The period in six numbers, one card */}
      <Card className="grid shrink-0 grid-cols-2 gap-px overflow-hidden bg-border/60 p-0 sm:grid-cols-3 sm:p-0 xl:grid-cols-6 [&>*]:bg-card">
        <Stat
          label="Billed"
          icon={ReceiptText}
          tint="bg-primary/10 text-primary"
          value={data ? rupees(data.summary.billed) : null}
          note={data ? `${data.summary.seen} seen of ${visitCount(data.summary.visits)}` : ""}
        />
        <Stat
          label="Collected"
          icon={Wallet}
          tint="bg-success/10 text-success"
          value={data ? rupees(data.summary.collected) : null}
          note="Money received"
          tone="good"
        />
        <Stat
          label="Pending"
          icon={Clock3}
          tint="bg-chart-4/15 text-chart-4"
          value={data ? rupees(data.summary.pending) : null}
          note={data ? (data.summary.pendingVisits ? `${data.summary.pendingVisits} ${data.summary.pendingVisits === 1 ? "visit" : "visits"} to collect` : "Nothing to collect") : ""}
          tone={data?.summary.pending ? "warn" : undefined}
        />
        <Stat
          label="Average fee"
          icon={BadgeIndianRupee}
          tint="bg-chart-3/12 text-chart-3"
          value={data ? rupees(data.summary.averagePerPaidVisit) : null}
          note="Per visit that paid"
        />
        <Stat
          label="Free visits"
          icon={Gift}
          tint="bg-muted text-foreground/70"
          value={data ? String(data.summary.free) : null}
          note="Seen at no charge"
        />
        <Stat
          label="Refunded"
          icon={RotateCcw}
          tint="bg-destructive/10 text-destructive"
          value={data ? rupees(data.summary.refunded) : null}
          note={data ? (data.summary.refundedVisits ? `${data.summary.refundedVisits} ${data.summary.refundedVisits === 1 ? "visit" : "visits"}` : "None") : ""}
          tone={data?.summary.refunded ? "bad" : undefined}
        />
      </Card>

      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DailyChart data={data} />
        </div>
        <ModeCard data={data} />
      </div>

      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DoctorTable
            data={data}
            onPick={
              isDoctor
                ? undefined
                : (id) => setDoctorId((current) => (current === id ? "" : id))
            }
            picked={doctorId}
          />
        </div>
        <SourceCard data={data} />
      </div>

      <VisitsTable
        key={query}
        data={data}
        loading={report.isPending}
        query={query}
      />
    </Page>
  );
}

function Stat({
  label,
  value,
  note,
  icon: Icon,
  tint,
  tone,
}: {
  label: string;
  value: string | null;
  note: string;
  icon: ComponentType<{ className?: string }>;
  tint: string;
  tone?: "good" | "warn" | "bad";
}) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-md",
            tint,
          )}
        >
          <Icon className="size-3.5" />
        </span>
        <p className="truncate text-[12px] text-muted-foreground">{label}</p>
      </div>
      {value === null ? (
        <Skeleton className="mt-2 h-6 w-20 rounded-md" />
      ) : (
        <p className="mt-1.5 truncate text-[21px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">
          {value}
        </p>
      )}
      <p
        className={cn(
          "mt-0.5 truncate text-[11.5px]",
          tone === "good"
            ? "text-success"
            : tone === "warn"
              ? "text-warning"
              : tone === "bad"
                ? "text-destructive"
                : "text-muted-foreground",
        )}
      >
        {note || " "}
      </p>
    </div>
  );
}

function DailyChart({ data }: { data?: BillingReport }) {
  const days = data?.days ?? [];
  const every = Math.max(1, Math.ceil(days.length / 8));
  const empty = days.every((day) => day.collected + day.pending === 0);
  return (
    <Panel>
      <CardTitle
        title="Day by day"
        hint="Money collected and still pending"
        action={
          <Legend
            items={[
              { label: "Collected", className: "bg-primary" },
              { label: "Pending", className: "bg-chart-4" },
            ]}
          />
        }
      />
      <div className="mt-4 flex-1">
        {!data ? (
          <Skeleton className="h-52 rounded-xl" />
        ) : empty ? (
          <p className="grid h-52 place-items-center rounded-xl bg-muted/40 text-[13px] text-muted-foreground">
            No money in this period.
          </p>
        ) : days.length === 1 ? (
          <div className="grid h-52 place-items-center">
            <div className="text-center">
              <p className="text-[12px] text-muted-foreground">
                {shortDate(days[0]!.date)}
              </p>
              <p className="text-[26px] font-semibold tabular-nums">
                {rupees(days[0]!.collected)}
              </p>
              <p className="text-[12px] text-warning">
                {rupees(days[0]!.pending)} pending
              </p>
            </div>
          </div>
        ) : (
          <DayBars
            every={every}
            format={rupees}
            days={days.map((day) => ({
              label: shortDate(day.date),
              segments: [
                { name: "Collected", value: day.collected, className: "bg-primary" },
                { name: "Pending", value: day.pending, className: "bg-chart-4" },
              ],
            }))}
          />
        )}
      </div>
    </Panel>
  );
}

function ModeCard({ data }: { data?: BillingReport }) {
  const modes = data?.byMode ?? [];
  const total = modes.reduce((sum, row) => sum + row.amount, 0);
  return (
    <Panel>
      <CardTitle title="How patients paid" hint="Collected, by mode" />
      {!data ? (
        <Skeleton className="mx-auto my-4 size-28 rounded-full" />
      ) : (
        <Donut
          className="mx-auto my-4"
          parts={modes.map((row) => ({
            key: row.mode,
            value: row.amount,
            stroke: MODE_TONE[row.mode]?.stroke ?? "stroke-chart-5",
          }))}
        >
          <p className="text-[16px] leading-none font-semibold tabular-nums">
            {rupees(total)}
          </p>
          <p className="mt-1 text-[10.5px] text-muted-foreground">collected</p>
        </Donut>
      )}
      <ul className="mt-auto space-y-1.5">
        {modes.map((row) => (
          <li key={row.mode} className="flex items-center gap-2 text-[12.5px]">
            <i
              className={cn(
                "size-2 rounded-full",
                MODE_TONE[row.mode]?.dot ?? "bg-chart-5",
              )}
            />
            <span className="flex-1 text-foreground/85">
              {MODE_LABEL[row.mode] ?? row.mode}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {row.visits}
            </span>
            <span className="w-20 text-right font-medium tabular-nums">
              {rupees(row.amount)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function SourceCard({ data }: { data?: BillingReport }) {
  const rows = data?.bySource ?? [];
  const most = Math.max(1, ...rows.map((row) => row.visits));
  return (
    <Panel>
      <CardTitle
        title="Where patients came from"
        hint="Visits and money collected"
      />
      <ul className="mt-4 space-y-3.5">
        {!data ? <Skeleton className="h-24 rounded-xl" /> : null}
        {rows.map((row) => (
          <li key={row.source}>
            <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
              <span className="font-medium text-foreground/85">
                {SOURCE_LABEL[row.source] ?? row.source}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {visitCount(row.visits)} ·{" "}
                <span className="font-medium text-foreground">
                  {rupees(row.collected)}
                </span>
              </span>
            </div>
            <span className="mt-1.5 block h-2 rounded-full bg-muted">
              <span
                className={cn(
                  "block h-full rounded-full",
                  SOURCE_TONE[row.source] ?? "bg-chart-5",
                )}
                style={{
                  width: `${row.visits ? Math.max(4, (row.visits / most) * 100) : 0}%`,
                }}
              />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function DoctorTable({
  data,
  onPick,
  picked,
}: {
  data?: BillingReport;
  onPick?: (id: string) => void;
  picked?: string;
}) {
  const rows = data?.byDoctor ?? [];
  const anyShare = rows.some((row) => row.sharePercent != null);
  const most = Math.max(1, ...rows.map((row) => row.collected));
  const mobile = useIsNarrow();
  if (mobile) {
    return (
      <Panel className="p-0 sm:p-0">
        <div className="px-4 pt-4">
          <CardTitle title={data?.scope === "doctor" ? "Your billing" : "By doctor"} hint={anyShare ? "Shares use each doctor's payout %" : "Set a payout % on a doctor's profile to see their share"} />
        </div>
        <ul className="mt-3 divide-y divide-border/50 border-t border-border/60">
          {!data
            ? [0, 1].map((row) => (
                <li key={row} className="px-4 py-3">
                  <Skeleton className="h-10 w-full" />
                </li>
              ))
            : rows.map((row) => (
                <li key={row.doctorId}>
                  <button
                    type="button"
                    disabled={!onPick}
                    onClick={onPick ? () => onPick(row.doctorId) : undefined}
                    aria-pressed={picked === row.doctorId}
                    className={cn("flex w-full items-start justify-between gap-3 px-4 py-3 text-left", picked === row.doctorId && "bg-primary/6")}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold">{row.name}</span>
                      <span className="block text-[12px] text-muted-foreground">
                        {row.seen} seen · {visitCount(row.visits)}
                        {row.doctorShare != null ? ` · gets ${rupees(row.doctorShare)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[14px] font-semibold tabular-nums">{rupees(row.collected)}</span>
                      {row.pending ? <span className="block text-[12px] text-warning tabular-nums">{rupees(row.pending)} pending</span> : null}
                    </span>
                  </button>
                </li>
              ))}
          {data && rows.length === 0 ? <li className="px-4 py-8 text-center text-[13px] text-muted-foreground">No visits in this period.</li> : null}
        </ul>
      </Panel>
    );
  }
  return (
    <Panel className="p-0 sm:p-0">
      <div className="px-4 pt-4 sm:px-5 sm:pt-5">
        <CardTitle
          title={data?.scope === "doctor" ? "Your billing" : "By doctor"}
          hint={
            anyShare
              ? "Shares use the payout % on each doctor's profile"
              : "Set a payout % on a doctor's profile to see their share"
          }
        />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-[12.5px]">
          <thead>
            <tr className="border-y border-border/60 text-left text-[11px] text-muted-foreground">
              <th className="px-5 py-2 font-medium">Doctor</th>
              <th className="px-3 py-2 text-right font-medium">Seen</th>
              <th className="px-3 py-2 font-medium">Collected</th>
              <th className="px-3 py-2 text-right font-medium">Pending</th>
              <th className="px-3 py-2 text-right font-medium">Doctor gets</th>
              <th className="px-5 py-2 text-right font-medium">Clinic keeps</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {!data
              ? [0, 1, 2].map((row) => (
                  <tr key={row}>
                    <td colSpan={6} className="px-5 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={row.doctorId}
                    onClick={onPick ? () => onPick(row.doctorId) : undefined}
                    className={cn(
                      onPick && "cursor-pointer hover:bg-muted/40",
                      picked === row.doctorId && "bg-primary/6",
                    )}
                  >
                    <td className="px-5 py-2.5">
                      <span className="font-medium">{row.name}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {visitCount(row.visits)} · billed {rupees(row.billed)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {row.seen}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-20 rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{
                              width: `${row.collected ? Math.max(5, (row.collected / most) * 100) : 0}%`,
                            }}
                          />
                        </span>
                        <span className="font-semibold tabular-nums">
                          {rupees(row.collected)}
                        </span>
                      </span>
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2.5 text-right tabular-nums",
                        row.pending ? "text-warning" : "text-muted-foreground",
                      )}
                    >
                      {rupees(row.pending)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {row.doctorShare != null ? rupees(row.doctorShare) : "—"}
                      {row.sharePercent != null ? (
                        <span className="block text-[11px] text-muted-foreground">
                          {row.sharePercent}%
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums">
                      {row.clinicShare != null ? rupees(row.clinicShare) : "—"}
                    </td>
                  </tr>
                ))}
            {data && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-muted-foreground"
                >
                  No visits in this period.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

type BillingRow = BillingReport["rows"][number];

const VISIT_WORD: Record<string, string> = {
  done: "Seen",
  booked: "Booked",
  arrived: "Arrived",
  in_consultation: "With doctor",
  no_show: "Missed",
  cancelled: "Cancelled",
  rescheduled: "Moved",
};
const visitWord = (status: string) => VISIT_WORD[status] ?? status.replace(/_/g, " ");

function PaymentPill({ row }: { row: BillingRow }) {
  // Nothing is owed on a missed or cancelled visit, or on one with no fee set.
  const nothingOwed = row.paymentStatus === "pending" && !row.due && (!row.fee || row.status === "no_show" || row.status === "cancelled");
  if (!row.refunded && nothingOwed) {
    return (
      <span className="inline-flex px-1.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-muted-foreground">
        {row.status === "no_show" || row.status === "cancelled" ? "Not charged" : "No fee set"}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap",
        row.refunded
          ? "bg-destructive/10 text-destructive"
          : row.paymentStatus === "paid"
            ? "bg-success/10 text-success"
            : row.paymentStatus === "free"
              ? "bg-muted text-muted-foreground"
              : "bg-warning/12 text-warning",
      )}
    >
      {row.refunded
        ? "Refunded"
        : row.paymentStatus === "paid"
          ? `Paid${row.mode ? ` · ${MODE_LABEL[row.mode]}` : ""}`
          : row.paymentStatus === "free"
            ? "Free"
            : row.due
              ? `Due ${rupees(row.due)}`
              : "Pending"}
    </span>
  );
}

const PAGE = 25;

function VisitsTable({
  data,
  loading,
  query,
}: {
  data?: BillingReport;
  loading: boolean;
  /** From the search box in the filter card; a new search starts on page one. */
  query: string;
}) {
  const [page, setPage] = useState(0);
  const mobile = useIsNarrow();
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.rows ?? []).filter(
      (row) =>
        !q ||
        `${row.patientName} ${row.doctorName} ${row.token} ${row.phoneLast4}`
          .toLowerCase()
          .includes(q),
    );
  }, [data, query]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * PAGE, current * PAGE + PAGE);

  function exportCsv() {
    const header = [
      "Date",
      "Queue no.",
      "Patient",
      "Phone (last 4)",
      "Doctor",
      "Booked via",
      "Status",
      "Fee",
      "Payment",
      "Mode",
      "Due",
      "Refunded",
    ];
    const escape = (value: unknown) => {
      const text = String(value ?? "");
      // Spreadsheet formulas are not run from patient names.
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [
      header,
      ...rows.map((row) => [
        row.date,
        row.token,
        row.patientName,
        row.phoneLast4,
        row.doctorName,
        SOURCE_LABEL[row.source] ?? row.source,
        visitWord(row.status),
        row.fee,
        row.paymentStatus,
        row.mode ? MODE_LABEL[row.mode] : "",
        row.due,
        row.refunded ? "yes" : "",
      ]),
    ];
    const blob = new Blob(
      [lines.map((line) => line.map(escape).join(",")).join("\n")],
      { type: "text/csv" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `billing-${data?.from}-to-${data?.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Panel className="p-0 sm:p-0">
      <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:pt-5">
        <CardTitle
          title="Visits"
          hint={`${rows.length} in this view${data?.truncated ? " (newest 1,000)" : ""}`}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!rows.length}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50"
          >
            <Download className="size-3.5" />
            Download
          </button>
        </div>
      </div>
      {mobile ? (
        <ul className="mt-3 divide-y divide-border/50 border-t border-border/60">
          {loading && !data
            ? [0, 1, 2, 3].map((row) => (
                <li key={row} className="px-4 py-3">
                  <Skeleton className="h-10 w-full" />
                </li>
              ))
            : shown.map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold">{row.patientName}</p>
                    <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                      {shortDate(row.date)} · #{row.token} · {row.doctorName}
                    </p>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {visitWord(row.status)} · {SOURCE_LABEL[row.source] ?? row.source}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[14px] font-semibold tabular-nums">{row.fee ? rupees(row.fee) : "—"}</span>
                    <PaymentPill row={row} />
                  </div>
                </li>
              ))}
          {data && shown.length === 0 ? <li className="px-4 py-10 text-center text-[13px] text-muted-foreground">No visits match.</li> : null}
        </ul>
      ) : (
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] text-[12.5px]">
          <thead>
            <tr className="border-y border-border/60 text-left text-[11px] text-muted-foreground">
              <th className="px-5 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Patient</th>
              <th className="px-3 py-2 font-medium">Doctor</th>
              <th className="px-3 py-2 font-medium">Via</th>
              <th className="px-3 py-2 font-medium">Visit</th>
              <th className="px-3 py-2 text-right font-medium">Fee</th>
              <th className="px-5 py-2 font-medium">Payment</th>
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
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="px-5 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums">
                      {shortDate(row.date)} · #{row.token}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium">{row.patientName}</span>
                      {row.phoneLast4 ? (
                        <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                          ••{row.phoneLast4}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-foreground/80">
                      {row.doctorName}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {SOURCE_LABEL[row.source] ?? row.source}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {visitWord(row.status)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                      {row.fee ? rupees(row.fee) : "—"}
                    </td>
                    <td className="px-5 py-2.5">
                      <PaymentPill row={row} />
                    </td>
                  </tr>
                ))}
            {data && shown.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-5 py-10 text-center text-muted-foreground"
                >
                  No visits match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-between border-t border-border/60 px-5 py-2.5 text-[12px] text-muted-foreground">
          <span>
            Page {current + 1} of {pages}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              className="grid size-8 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
              className="grid size-8 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </Panel>
  );
}
