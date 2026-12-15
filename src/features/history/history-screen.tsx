"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  fetchVisitHistory,
  visitHistoryQuery,
  type VisitHistoryItem,
} from "@/api/appointments/appointments.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { Page } from "@/components/shell/page";
import { FilterBar, FilterChip, PeriodPicker } from "@/components/ui/filters";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { bookingSourceLabel } from "@/lib/booking-source";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CircleDollarSign,
  ClipboardCheck,
  Copy,
  Download,
  History,
  Loader2,
  Smartphone,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Preset =
  "today" | "7d" | "30d" | "month" | "last-month" | "90d" | "custom";

function rangeFor(
  preset: Preset,
  today: string,
  custom: { from: string; to: string },
) {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7d") return { from: addDays(today, -6), to: today };
  if (preset === "30d") return { from: addDays(today, -29), to: today };
  if (preset === "90d") return { from: addDays(today, -89), to: today };
  if (preset === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (preset === "last-month") {
    const lastPrev = addDays(`${today.slice(0, 7)}-01`, -1);
    return { from: `${lastPrev.slice(0, 7)}-01`, to: lastPrev };
  }
  return custom;
}

const STATUS: Record<string, { label: string; tone: string }> = {
  booked: { label: "Booked", tone: "bg-muted text-foreground/80" },
  arrived: { label: "At clinic", tone: "bg-primary/10 text-primary" },
  in_consultation: { label: "In room", tone: "bg-primary/10 text-primary" },
  done: { label: "Seen", tone: "bg-success/12 text-success" },
  no_show: { label: "Missed", tone: "bg-warning/14 text-warning" },
  cancelled: { label: "Cancelled", tone: "bg-destructive/10 text-destructive" },
};
const STATUS_ORDER = [
  "done",
  "no_show",
  "cancelled",
  "booked",
  "arrived",
  "in_consultation",
] as const;

const SOURCE_OPTIONS = [
  { value: "walkin", label: "Walk-in" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "web", label: "Desk / online booking" },
] as const;

const PAYMENT: Record<string, { label: string; tone: string }> = {
  paid: { label: "Paid", tone: "text-success" },
  free: { label: "Free", tone: "text-muted-foreground" },
  pending: { label: "Due", tone: "text-warning" },
};

const rupees = (value: number) =>
  `₹${Math.round(value).toLocaleString("en-IN")}`;

/** "Sat, 5 Dec"; the year only when it is not this year's. */
function dateLabel(iso: string, today: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** The booked slot, else when they came in, else when the visit was made. */
function timeLabel(row: VisitHistoryItem, timeZone: string) {
  if (row.timeSlot && /^\d{1,2}:\d{2}/.test(row.timeSlot)) {
    const [h, m] = row.timeSlot.split(":").map(Number);
    return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! < 12 ? "am" : "pm"}`;
  }
  const at = row.arrivedAt ?? row.createdAt;
  return new Date(at)
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    })
    .toLowerCase();
}

function who(row: VisitHistoryItem) {
  const gender =
    row.patientGender === "male"
      ? "M"
      : row.patientGender === "female"
        ? "F"
        : row.patientGender
          ? "O"
          : null;
  return [row.patientAge != null ? `${row.patientAge} y` : null, gender]
    .filter(Boolean)
    .join(" · ");
}

const csvCell = (value: string | number | null) => {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * History: every visit, walk-in or booked, over any period. Filters for doctor, what happened,
 * how they came and payment; a search for a name, number or queue number; download of what matches.
 */
export function HistoryScreen() {
  const session = useQuery(sessionQuery);
  const timeZone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const today = useClinicToday(timeZone);
  const isDoctor = session.data?.role === "doctor";
  const doctors = useQuery({
    ...doctorsQuery,
    enabled: Boolean(session.data) && !isDoctor,
  });

  const [preset, setPreset] = useState<Preset>("30d");
  const [custom, setCustom] = useState({
    from: addDays(today, -29),
    to: today,
  });
  const [doctorId, setDoctorId] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [payment, setPayment] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const range = rangeFor(preset, today, custom);
  const filter = {
    fromDate: range.from,
    toDate: range.to,
    doctorId,
    status,
    source,
    payment,
    q,
    pageSize,
  };
  const filterKey = JSON.stringify(filter);
  // Any change to the filters starts again from the first page.
  useEffect(() => setPage(1), [filterKey]);

  const history = useQuery({
    ...visitHistoryQuery({ ...filter, page }),
    enabled: Boolean(session.data),
    placeholderData: keepPreviousData,
  });
  const data = history.data;
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIndex = (page - 1) * pageSize;
  const pageNumbers = useMemo(() => {
    let start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + 4);
    start = Math.max(1, end - 4);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, totalPages]);

  const statusCount = (key: string) => data?.byStatus[key] ?? 0;
  const sourceCount = (key: string) => data?.bySource[key] ?? 0;
  // Status counts ignore the status filter, so their sum is every visit the other filters allow.
  const allInRange = Object.values(data?.byStatus ?? {}).reduce(
    (sum, n) => sum + n,
    0,
  );

  async function downloadCsv() {
    setExporting(true);
    try {
      const rows: VisitHistoryItem[] = [];
      // Up to 5,000 visits, a hundred at a time, with the filters on screen.
      for (let next = 1; next <= 50; next += 1) {
        const part = await fetchVisitHistory({
          ...filter,
          page: next,
          pageSize: 100,
        });
        rows.push(...part.items);
        if (rows.length >= part.total || part.items.length === 0) break;
      }
      const header = [
        "Date",
        "Time",
        "Queue no.",
        "Case ID",
        "Patient",
        "Age",
        "Gender",
        "Mobile",
        "Doctor",
        "Came by",
        "Status",
        "Fee",
        "Payment",
        "Paid by",
      ];
      const lines = rows.map((row) =>
        [
          row.visitDate,
          timeLabel(row, timeZone),
          row.tokenNo,
          row.caseId ?? "",
          row.patientName,
          row.patientAge,
          row.patientGender,
          row.patientPhoneMasked,
          row.doctorName,
          bookingSourceLabel(row.source, row.online),
          STATUS[row.status]?.label ?? row.status,
          row.consultationFee,
          PAYMENT[row.paymentStatus]?.label ?? row.paymentStatus,
          row.paymentMode,
        ]
          .map(csvCell)
          .join(","),
      );
      const blob = new Blob([[header.join(","), ...lines].join("\n")], {
        type: "text/csv;charset=utf-8",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `visit-history-${range.from}-to-${range.to}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not download the history.",
      );
    } finally {
      setExporting(false);
    }
  }

  const active = [doctorId, status, source, payment, search].filter(
    Boolean,
  ).length;

  return (
    <Page className="flex flex-col gap-3">
      <h1 className="sr-only">Visit history</h1>

      <FilterBar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Name, mobile, Case ID or queue no.",
        }}
        active={active}
        onClear={() => {
          setDoctorId("");
          setStatus("");
          setSource("");
          setPayment("");
          setSearch("");
        }}
        end={
          <button
            type="button"
            onClick={downloadCsv}
            disabled={exporting || total === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Download
          </button>
        }
      >
        {/^(?:case[- :]+[a-f0-9]{8}|c[- :]*\d{1,15}$)/i.test(q) ? (
          <span className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">Case ID · All dates</span>
        ) : <PeriodPicker
          value={preset}
          onChange={setPreset}
          from={range.from}
          to={range.to}
          max={today}
          presets={[
            { value: "today", label: "Today" },
            { value: "7d", label: "Last 7 days" },
            { value: "30d", label: "Last 30 days" },
            { value: "month", label: "This month" },
            { value: "last-month", label: "Last month" },
            { value: "90d", label: "Last 90 days" },
            { value: "custom", label: "Custom" },
          ]}
          custom={{ value: "custom", onApply: setCustom }}
        />}
        {!isDoctor ? (
          <FilterChip
            label="Doctor"
            icon={Stethoscope}
            value={doctorId}
            onChange={setDoctorId}
            allLabel="All doctors"
            options={(doctors.data ?? []).map((doctor) => ({
              value: doctor.id,
              label: doctor.name,
            }))}
          />
        ) : null}
        <FilterChip
          label="Visit"
          icon={ClipboardCheck}
          value={status}
          onChange={setStatus}
          allLabel="Any visit"
          options={STATUS_ORDER.map((key) => ({
            value: key,
            label: STATUS[key]!.label,
            hint: String(statusCount(key)),
          }))}
        />
        <FilterChip
          label="Came by"
          icon={Smartphone}
          value={source}
          onChange={setSource}
          allLabel="Any way"
          options={SOURCE_OPTIONS.map((option) => ({
            value: option.value,
            label: option.label,
            hint: String(sourceCount(option.value)),
          }))}
        />
        <FilterChip
          label="Payment"
          icon={CircleDollarSign}
          value={payment}
          onChange={setPayment}
          allLabel="Any payment"
          options={[
            { value: "paid", label: "Paid" },
            { value: "pending", label: "Due" },
            { value: "free", label: "Free" },
          ]}
        />
      </FilterBar>

      {/* What the period holds, at a glance; a tap filters the table. */}
      <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        {[
          { key: "", label: "All visits", count: allInRange },
          ...STATUS_ORDER.filter(
            (key) => statusCount(key) > 0 || status === key,
          ).map((key) => ({
            key,
            label: STATUS[key]!.label,
            count: statusCount(key),
          })),
        ].map((chip) => (
          <button
            key={chip.key || "all"}
            type="button"
            onClick={() => setStatus(chip.key)}
            aria-pressed={status === chip.key}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
              status === chip.key
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-card text-foreground/80 hover:border-foreground/25",
            )}
          >
            {chip.label}
            <span className="tabular-nums font-semibold">{chip.count}</span>
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border/70">
        {history.isPending ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((row) => (
              <Skeleton key={row} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : history.isError ? (
          <p className="p-6 text-sm text-destructive">
            {history.error instanceof ApiError
              ? history.error.message
              : "Could not load the history."}
          </p>
        ) : total === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <History className="size-5" />
            </span>
            <p className="text-[15px] font-semibold">No visits here</p>
            <p className="max-w-md text-[13px] text-muted-foreground">
              {active
                ? "Nothing matches these filters. Try a longer period or clear a filter."
                : "No walk-ins or bookings in this period. Pick a longer period."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table
                className={cn(
                  "w-full min-w-[56rem] text-left text-[13px] max-xl:block max-xl:min-w-0",
                  history.isFetching && "opacity-70",
                )}
              >
                <thead className="border-b border-border/70 bg-muted/30 text-[11.5px] font-semibold text-muted-foreground max-xl:hidden">
                  <tr>
                    <th className="w-12 px-4 py-2.5 font-semibold">No.</th>
                    <th className="px-3 py-2.5 font-semibold">
                      Date &amp; time
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Queue</th>
                    <th className="px-3 py-2.5 font-semibold">Patient</th>
                    {!isDoctor ? (
                      <th className="px-3 py-2.5 font-semibold">Doctor</th>
                    ) : null}
                    <th className="px-3 py-2.5 font-semibold">Came by</th>
                    <th className="px-3 py-2.5 font-semibold">Visit</th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Fee
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 max-xl:block max-xl:divide-y-0">
                  {(data?.items ?? []).map((row, index) => {
                    const state = STATUS[row.status] ?? {
                      label: row.status,
                      tone: "bg-muted text-foreground/80",
                    };
                    const pay = PAYMENT[row.paymentStatus] ?? PAYMENT.pending!;
                    return (
                      <tr
                        key={row.id}
                        className="align-middle transition-colors hover:bg-muted/30 max-xl:mb-2 max-xl:last:mb-0 max-xl:grid max-xl:grid-cols-[auto_minmax(0,1fr)_auto] max-xl:items-center max-xl:gap-x-3 max-xl:gap-y-1 max-xl:rounded-lg max-xl:border max-xl:border-border/70 max-xl:p-3"
                      >
                        <td className="px-4 py-3 text-muted-foreground tabular-nums max-xl:hidden">
                          {startIndex + index + 1}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap max-xl:col-span-3 max-xl:p-0 max-xl:text-[11.5px] max-xl:text-muted-foreground">
                          <span className="font-medium text-foreground max-xl:font-normal max-xl:text-muted-foreground">
                            {dateLabel(row.visitDate, today)}
                          </span>
                          <span className="block text-[11.5px] text-muted-foreground max-xl:inline max-xl:before:content-['_·_']">
                            {timeLabel(row, timeZone)}
                          </span>
                        </td>
                        <td className="px-3 py-3 max-xl:row-span-2 max-xl:p-0">
                          <span className="inline-grid min-w-9 place-items-center rounded-lg bg-muted px-2 py-1 text-[12.5px] font-bold tabular-nums">
                            #{row.tokenNo}
                          </span>
                        </td>
                        <td className="px-3 py-3 max-xl:p-0">
                          <Link
                            href={`/app/patients?patient=${row.patientId}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {row.patientName}
                          </Link>
                          {row.caseId && (
                            <button type="button" title={row.caseId + " · Copy full Case ID"} aria-label={"Copy " + row.caseId}
                              className="my-0.5 flex items-center gap-1 rounded text-[11.5px] font-medium tabular-nums text-primary hover:underline"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(row.caseId!);
                                  toast.success("Case ID copied");
                                } catch { toast.error(row.caseId!); }
                              }}>
                              {row.caseId} <Copy className="size-3" />
                            </button>
                          )}
                          <span className="block text-[11.5px] text-muted-foreground">
                            {[who(row), row.patientPhoneMasked]
                              .filter(Boolean)
                              .join(" · ")}
                            {isDoctor ? null : (
                              <span className="xl:hidden">
                                {" "}
                                · {row.doctorName}
                              </span>
                            )}
                          </span>
                        </td>
                        {!isDoctor ? (
                          <td className="px-3 py-3 whitespace-nowrap max-xl:hidden">
                            {row.doctorName}
                          </td>
                        ) : null}
                        <td className="px-3 py-3 whitespace-nowrap text-foreground/80 max-xl:hidden">
                          {bookingSourceLabel(row.source, row.online)}
                          {row.priority === "emergency" ? (
                            <span className="ml-1.5 rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-destructive">
                              Emergency
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 max-xl:p-0 max-xl:text-right">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold",
                              state.tone,
                            )}
                          >
                            {state.label}
                          </span>
                          <span className="hidden text-[11px] text-muted-foreground max-xl:block">
                            {bookingSourceLabel(row.source, row.online)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums max-xl:col-start-3 max-xl:p-0">
                          {row.paymentStatus === "free" ? (
                            <span className="text-muted-foreground">Free</span>
                          ) : row.consultationFee != null ? (
                            <>
                              <span className="font-semibold">
                                {rupees(row.consultationFee)}
                              </span>
                              <span
                                className={cn(
                                  "ml-1.5 text-[11.5px] font-medium",
                                  pay.tone,
                                )}
                              >
                                {pay.label}
                                {row.paymentStatus === "paid" && row.paymentMode
                                  ? ` · ${row.paymentMode.toUpperCase()}`
                                  : ""}
                              </span>
                            </>
                          ) : (
                            <span className="text-muted-foreground max-xl:hidden">
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              noun="visits"
              total={total}
              startIndex={startIndex}
              endIndex={startIndex + (data?.items.length ?? 0)}
              currentPage={page}
              totalPages={totalPages}
              pageNumbers={pageNumbers}
              pageSize={pageSize}
              onPage={setPage}
              onPageSize={setPageSize}
            />
          </>
        )}
      </section>
    </Page>
  );
}
