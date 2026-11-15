"use client";

import { ApiError } from "@/api/client";
import { addLeave, deleteLeave, type Doctor } from "@/api/doctors/doctors.api";
import {
  CLINIC_HOUR_DAYS,
  isClinicClosedOnDate,
  normalizeClinicHolidays,
  normalizeClinicWeeklyHours,
  type ClinicDayHours,
  type ClinicHoliday,
} from "@/lib/clinic-hours";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y: y ?? 0, m: m ?? 1, d: d ?? 1 };
}

function toIso(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function formatDisplayDate(iso: string) {
  const { y, m, d } = parseIso(iso);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function formatDayBadge(iso: string) {
  const { y, m, d } = parseIso(iso);
  return {
    weekday: new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, d)),
    ),
    day: String(d),
    month: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, d)),
    ),
  };
}

function monthLabel(y: number, m: number) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

type LeaveRow = Doctor["leaves"][number];

/**
 * Doctor leave calendar: mark future dates off even when the clinic is open.
 * Weekly "Off" is for recurring weekdays; leave is for one-off dates.
 */
export function DoctorLeavesEditor({
  doctorId,
  leaves,
  todayIso,
  clinicWeeklyHours,
  clinicOpenTime = "09:00",
  clinicCloseTime = "21:00",
  clinicHolidays,
  onChanged,
  onNotified,
}: {
  doctorId: string;
  leaves: LeaveRow[];
  todayIso: string;
  clinicWeeklyHours?: ClinicDayHours[] | null;
  clinicOpenTime?: string;
  clinicCloseTime?: string;
  clinicHolidays?: Array<Partial<ClinicHoliday> & { date?: string }> | null;
  onChanged: () => Promise<void> | void;
  onNotified?: (message: string) => void;
}) {
  const today = parseIso(todayIso);
  const [viewYear, setViewYear] = useState(today.y);
  const [viewMonth, setViewMonth] = useState(today.m);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const clinicWeek = useMemo(
    () => normalizeClinicWeeklyHours(clinicWeeklyHours, clinicOpenTime, clinicCloseTime),
    [clinicWeeklyHours, clinicOpenTime, clinicCloseTime],
  );
  const holidays = useMemo(() => normalizeClinicHolidays(clinicHolidays), [clinicHolidays]);

  const leaveByDate = useMemo(() => {
    const map = new Map<string, LeaveRow>();
    for (const row of leaves) map.set(row.leaveDate.slice(0, 10), row);
    return map;
  }, [leaves]);

  const upcoming = useMemo(
    () =>
      [...leaves]
        .map((row) => ({ ...row, leaveDate: row.leaveDate.slice(0, 10) }))
        .filter((row) => row.leaveDate >= todayIso)
        .sort((a, b) => a.leaveDate.localeCompare(b.leaveDate)),
    [leaves, todayIso],
  );

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const leading = Array.from({ length: firstWeekday }, () => ({ iso: null as string | null, day: null as number | null }));
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      return { iso: toIso(viewYear, viewMonth, day), day };
    });
    const total = leading.length + days.length;
    const trailing = Array.from({ length: (7 - (total % 7)) % 7 }, () => ({
      iso: null as string | null,
      day: null as number | null,
    }));
    return [...leading, ...days, ...trailing];
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  }

  function clinicClosedOn(iso: string) {
    // Holiday / special-open days override weekly closed (half-day open must not look closed).
    return isClinicClosedOnDate(clinicWeek, holidays, iso);
  }

  function weekdayLabel(iso: string) {
    const { y, m, d } = parseIso(iso);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return CLINIC_HOUR_DAYS.find((day) => day.weekday === wd)?.label ?? "Day";
  }

  const addMutation = useMutation({
    mutationFn: () => {
      if (!selectedDate) throw new ApiError("Pick a date", 400);
      if (selectedDate < todayIso) throw new ApiError("Leave must be today or a future date", 400);
      if (leaveByDate.has(selectedDate)) throw new ApiError("Leave is already marked for that day", 400);
      return addLeave(doctorId, selectedDate, reason.trim() || "Leave");
    },
    onSuccess: async (result) => {
      const day = selectedDate!;
      setError("");
      setReason("");
      await onChanged();
      const sent = result?.sent ?? 0;
      onNotified?.(
        sent > 0
          ? `Leave marked for ${formatDisplayDate(day)}. WhatsApp notice sent to ${sent} booked patient${sent === 1 ? "" : "s"}.`
          : `Leave marked for ${formatDisplayDate(day)}. No bookings that day — desk inbox alert saved.`,
      );
    },
    onError: (reasonErr) =>
      setError(reasonErr instanceof ApiError ? reasonErr.message : "Could not mark leave. Try again."),
  });

  const removeMutation = useMutation({
    mutationFn: (dateStr: string) => deleteLeave(doctorId, dateStr),
    onSuccess: async (_, dateStr) => {
      setError("");
      if (selectedDate === dateStr) setSelectedDate(null);
      await onChanged();
      onNotified?.(`Leave removed for ${formatDisplayDate(dateStr)}.`);
    },
    onError: (reasonErr) =>
      setError(reasonErr instanceof ApiError ? reasonErr.message : "Could not remove leave."),
  });

  const selectedLeave = selectedDate ? leaveByDate.get(selectedDate) ?? null : null;
  const selectedPast = Boolean(selectedDate && selectedDate < todayIso);
  const selectedClinicClosed = selectedDate ? clinicClosedOn(selectedDate) : false;
  const badge = selectedDate ? formatDayBadge(selectedDate) : null;

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(18rem,0.95fr)] lg:items-start lg:gap-5">
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-b from-muted/35 to-card shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
            <p className="min-w-[10rem] text-center text-[15px] font-semibold tracking-tight text-foreground">
              {monthLabel(viewYear, viewMonth)}
            </p>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setViewYear(today.y);
              setViewMonth(today.m);
              setSelectedDate(todayIso);
            }}
            className="inline-flex h-8 items-center rounded-full border border-border/70 bg-background px-3 text-[11px] font-bold text-foreground transition-colors hover:border-primary/30 hover:text-primary"
          >
            Today
          </button>
        </div>

        <div className="p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="pb-2 text-center text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground"
              >
                {day}
              </div>
            ))}
            {cells.map((cell, index) => {
              if (!cell.iso || cell.day == null) {
                return <div key={`empty-${index}`} className="aspect-square" />;
              }
              const isPast = cell.iso < todayIso;
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const onLeave = leaveByDate.has(cell.iso);
              const clinicClosed = clinicClosedOn(cell.iso);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => {
                    setSelectedDate(cell.iso);
                    setError("");
                    setReason("");
                  }}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-center rounded-2xl text-[13px] font-semibold transition-all",
                    isPast && "cursor-not-allowed text-muted-foreground/30",
                    !isPast && !onLeave && !isSelected && "text-foreground hover:bg-background/80",
                    isToday && !onLeave && !isSelected && "bg-background shadow-sm ring-1 ring-primary/25",
                    clinicClosed && !onLeave && !isPast && !isSelected && "text-muted-foreground/70",
                    isSelected && !onLeave && "bg-primary text-primary-foreground shadow-md shadow-primary/20",
                    onLeave && !isSelected && "bg-destructive/12 text-destructive hover:bg-destructive/18",
                    onLeave && isSelected && "bg-destructive text-white shadow-md",
                  )}
                >
                  <span>{cell.day}</span>
                  {onLeave ? (
                    <span
                      className={cn(
                        "absolute bottom-1.5 h-1 w-1 rounded-full",
                        isSelected ? "bg-white/80" : "bg-destructive",
                      )}
                    />
                  ) : clinicClosed && !isPast ? (
                    <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-muted-foreground/50" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-destructive" /> Doctor leave
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-muted-foreground/50" /> Clinic closed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full ring-1 ring-primary/40" /> Today
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        {selectedDate && !selectedPast && badge ? (
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="flex items-start gap-3 border-b border-border/50 bg-muted/20 px-4 py-3.5">
              <div
                className={cn(
                  "grid size-14 shrink-0 place-items-center rounded-2xl text-center",
                  selectedLeave ? "bg-destructive/12 text-destructive" : "bg-primary text-primary-foreground",
                )}
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">{badge.weekday}</p>
                  <p className="text-lg font-bold leading-none tracking-tight">{badge.day}</p>
                  <p className="mt-0.5 text-[10px] font-semibold opacity-80">{badge.month}</p>
                </div>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[15px] font-semibold tracking-tight text-foreground">
                  {formatDisplayDate(selectedDate)}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {selectedLeave
                    ? selectedLeave.reason?.trim() || "On leave"
                    : selectedClinicClosed
                      ? "Clinic is already closed — leave optional"
                      : `Clinic open · mark leave if doctor is off (${weekdayLabel(selectedDate)})`}
                </p>
              </div>
              {selectedLeave ? (
                <button
                  type="button"
                  aria-label="Remove leave"
                  disabled={removeMutation.isPending}
                  onClick={() => removeMutation.mutate(selectedDate)}
                  className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  {removeMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                </button>
              ) : null}
            </div>

            <div className="space-y-3 p-4">
              {selectedLeave ? (
                <div className="rounded-2xl border border-destructive/20 bg-destructive/8 px-3.5 py-3">
                  <p className="text-[13px] font-semibold text-destructive">Leave marked</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Bookings for this date are blocked. Patients already booked get a WhatsApp leave notice when leave is added.
                  </p>
                  {selectedLeave.reason ? (
                    <p className="mt-2 text-[12px] font-medium text-foreground">Reason: {selectedLeave.reason}</p>
                  ) : null}
                </div>
              ) : (
                <>
                  {selectedClinicClosed ? (
                    <p className="rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5 text-[12px] text-muted-foreground">
                      Clinic is closed this day, so patients already cannot book. You can still mark leave for the roster.
                    </p>
                  ) : (
                    <p className="rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5 text-[12px] text-muted-foreground">
                      Clinic is open, but this doctor will not take patients. Use weekly hours Off for every {weekdayLabel(selectedDate)}; use leave for one-off dates.
                    </p>
                  )}
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      Reason (optional)
                    </span>
                    <input
                      className="field h-10 text-sm"
                      placeholder="e.g. Personal, Conference, Family"
                      value={reason}
                      maxLength={200}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={addMutation.isPending}
                    onClick={() => addMutation.mutate()}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-destructive px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-destructive/90 disabled:opacity-50"
                  >
                    {addMutation.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    {addMutation.isPending ? "Marking leave…" : "Mark leave & notify bookings"}
                  </button>
                </>
              )}

              {error ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-destructive" role="alert">
                  <AlertCircle className="mt-px size-3.5 shrink-0" />
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-muted/15 px-5 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <CalendarDays className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">Pick a date for leave</p>
            <p className="mt-1 max-w-[17rem] text-[12px] leading-relaxed text-muted-foreground">
              When the clinic is open but this doctor is away for a day — mark leave here. Recurring off days stay in Weekly hours.
            </p>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Upcoming leave</p>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
              {upcoming.length}
            </span>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-4 py-5 text-[12px] text-muted-foreground">
              No leave marked. Tap a future date when the doctor will be away.
            </p>
          ) : (
            <ul className="divide-y divide-border/50">
              {upcoming.map((row) => {
                const itemBadge = formatDayBadge(row.leaveDate);
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => {
                        const { y, m } = parseIso(row.leaveDate);
                        setViewYear(y);
                        setViewMonth(m);
                        setSelectedDate(row.leaveDate);
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40",
                        selectedDate === row.leaveDate && "bg-destructive/[0.06]",
                      )}
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-destructive/12 text-center text-destructive">
                        <span>
                          <span className="block text-[10px] font-bold leading-none opacity-80">
                            {itemBadge.month}
                          </span>
                          <span className="mt-0.5 block text-sm font-bold leading-none">{itemBadge.day}</span>
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-foreground">
                          {row.reason?.trim() || "Leave"}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {formatDisplayDate(row.leaveDate)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
