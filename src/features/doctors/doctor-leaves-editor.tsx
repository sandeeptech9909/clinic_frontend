"use client";

import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/api/client";
import { addLeaves, deleteLeave, getLeaveImpact, handoffDoctorToday, type Doctor } from "@/api/doctors/doctors.api";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { Select } from "@/components/ui/select";
import { LeaveTodayMover, VISIT_STATE } from "@/features/doctors/leave-today-mover";
import {
  CLINIC_HOUR_DAYS,
  isClinicClosedOnDate,
  normalizeClinicHolidays,
  normalizeClinicWeeklyHours,
  type ClinicDayHours,
  type ClinicHoliday,
} from "@/lib/clinic-hours";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  Users,
  X,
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

/** Every date from one ISO day to another, both included. */
function datesBetween(from: string, to: string) {
  const [start, end] = from <= to ? [from, to] : [to, from];
  const out: string[] = [];
  const { y, m, d } = parseIso(start);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  for (let guard = 0; guard < 400; guard += 1) {
    const iso = cursor.toISOString().slice(0, 10);
    out.push(iso);
    if (iso >= end) break;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

const MAX_DAYS = 60;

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
  doctorName = "The doctor",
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
  doctorName?: string;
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
  // A saved leave day the person opened (to see or remove it).
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  // Days picked for new leave: tap several, or tap a day and then shift-tap / "Fill the days between".
  const [picked, setPicked] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  // Leave today with patients still open: move them to this doctor ("" = ask them to pick another day).
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const queryClient = useQueryClient();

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
    mutationFn: async () => {
      const days = [...picked].sort();
      if (days.length === 0) throw new ApiError("Pick at least one date", 400);
      if (days[0]! < todayIso) throw new ApiError("Leave must be today or a future date", 400);
      // Today's patients move first, so they get the new doctor's token instead of a leave notice.
      const moved = days.includes(todayIso) && todayMoveTarget ? await handoffDoctorToday(doctorId, todayMoveTarget.id) : null;
      const added = await addLeaves(doctorId, days, reason.trim() || "Leave");
      return { ...added, moved };
    },
    onSuccess: async (result) => {
      const days = [...picked].sort();
      const span =
        days.length === 1 ? formatDisplayDate(days[0]!) : `${days.length} days (${formatDisplayDate(days[0]!)} to ${formatDisplayDate(days.at(-1)!)})`;
      setError("");
      setReason("");
      setPicked([]);
      setAnchor(null);
      setMoveTo(null);
      await Promise.all([onChanged(), invalidateDeskQueries(queryClient), queryClient.invalidateQueries({ queryKey: ["leave-impact"] })]);
      const sent = result?.sent ?? 0;
      const parts = [`Leave marked for ${span}.`];
      if (result.moved && result.moved.moved > 0) {
        parts.push(`${result.moved.moved} of today's patients moved to ${result.moved.targetDoctorName}.`);
      }
      parts.push(sent > 0 ? `WhatsApp notice sent to ${sent} booked patient${sent === 1 ? "" : "s"}.` : "No WhatsApp notice was needed.");
      const atClinic = (result.inClinic ?? 0) + (result.moved?.left.length ?? 0);
      if (atClinic > 0) parts.push(`${atClinic} still in today's queue: see the Queue.`);
      onNotified?.(parts.join(" "));
    },
    onError: (reasonErr) =>
      setError(reasonErr instanceof ApiError ? reasonErr.message : "Could not mark leave. Try again."),
  });

  /** Free days a person can still put on leave: today or later, not already on leave. */
  const canPick = (iso: string) => iso >= todayIso && !leaveByDate.has(iso);

  function togglePick(iso: string, range: boolean) {
    setSelectedDate(null);
    setError("");
    setPicked((current) => {
      if (range && anchor) {
        const span = datesBetween(anchor, iso).filter(canPick);
        return [...new Set([...current, ...span])].sort().slice(0, MAX_DAYS);
      }
      if (current.includes(iso)) return current.filter((day) => day !== iso);
      if (current.length >= MAX_DAYS) return current;
      return [...current, iso].sort();
    });
    setAnchor(iso);
  }

  const sortedPicked = useMemo(() => [...picked].sort(), [picked]);
  // Gaps between the first and last picked day, for "Fill the days between".
  const gapDays = useMemo(() => {
    if (sortedPicked.length < 2) return [];
    return datesBetween(sortedPicked[0]!, sortedPicked.at(-1)!).filter((day) => canPick(day) && !picked.includes(day));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedPicked, leaveByDate, todayIso]);
  const closedPicked = sortedPicked.filter((day) => clinicClosedOn(day)).length;

  // Who this leave touches, before it is saved.
  const impact = useQuery({
    queryKey: ["leave-impact", doctorId, sortedPicked.join(",")],
    queryFn: () => getLeaveImpact(doctorId, sortedPicked),
    enabled: sortedPicked.length > 0,
    placeholderData: keepPreviousData,
  });
  const impactDays = (impact.data?.days ?? []).filter((day) => sortedPicked.includes(day.date) && day.visits.length > 0);
  const impactCount = impactDays.reduce((sum, day) => sum + day.visits.length, 0);
  const todayVisits = impactDays.find((day) => day.date === todayIso)?.visits ?? [];
  const takers = todayVisits.length > 0 ? impact.data?.takers ?? [] : [];
  // Moving today's patients is the default when another doctor can take them.
  const todayMoveTarget = moveTo === "" ? null : takers.find((row) => row.id === moveTo) ?? takers[0] ?? null;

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
              if (leaveByDate.has(todayIso)) {
                setPicked([]);
                setSelectedDate(todayIso);
              } else if (!picked.includes(todayIso)) {
                togglePick(todayIso, false);
              }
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
              const isSelected = cell.iso === selectedDate || picked.includes(cell.iso);
              const onLeave = leaveByDate.has(cell.iso);
              const clinicClosed = clinicClosedOn(cell.iso);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  aria-pressed={!onLeave ? picked.includes(cell.iso) : undefined}
                  onClick={(event) => {
                    const iso = cell.iso!;
                    if (onLeave) {
                      setPicked([]);
                      setAnchor(null);
                      setSelectedDate(iso);
                      setError("");
                      return;
                    }
                    togglePick(iso, event.shiftKey);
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
        {selectedDate && selectedLeave && !selectedPast && badge ? (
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
              ) : null}
              {selectedLeave && selectedDate === todayIso ? (
                <LeaveTodayMover doctorId={doctorId} doctorName={doctorName} todayIso={todayIso} />
              ) : null}

              {error ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-destructive" role="alert">
                  <AlertCircle className="mt-px size-3.5 shrink-0" />
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        ) : sortedPicked.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="flex items-start justify-between gap-3 border-b border-border/50 bg-muted/20 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-tight text-foreground">
                  {sortedPicked.length === 1 ? formatDisplayDate(sortedPicked[0]!) : `${sortedPicked.length} days selected`}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {sortedPicked.length === 1
                    ? "Tap more days to add them, or a later day to make a range."
                    : `${formatDisplayDate(sortedPicked[0]!)} to ${formatDisplayDate(sortedPicked.at(-1)!)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPicked([]);
                  setAnchor(null);
                  setError("");
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Clear
              </button>
            </div>

            <div className="space-y-3 p-4">
              <ul className="flex flex-wrap gap-1.5" aria-label="Days selected for leave">
                {sortedPicked.map((day) => {
                  const chip = formatDayBadge(day);
                  return (
                    <li key={day}>
                      <button
                        type="button"
                        onClick={() => setPicked((current) => current.filter((row) => row !== day))}
                        className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/8 py-1 pr-1.5 pl-2.5 text-[11px] font-semibold text-foreground hover:border-destructive/40 hover:bg-destructive/8"
                        aria-label={`Remove ${formatDisplayDate(day)}`}
                      >
                        {chip.weekday} {chip.day} {chip.month}
                        <X className="size-3 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {gapDays.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPicked((current) => [...new Set([...current, ...gapDays])].sort().slice(0, MAX_DAYS))}
                  className="w-full rounded-xl border border-dashed border-primary/40 px-3 py-2 text-[12px] font-semibold text-primary hover:bg-primary/5"
                >
                  Fill the {gapDays.length} day{gapDays.length === 1 ? "" : "s"} between
                </button>
              ) : null}

              {closedPicked > 0 ? (
                <p className="rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5 text-[12px] text-muted-foreground">
                  {closedPicked === sortedPicked.length ? "The clinic is closed on these days" : `The clinic is closed on ${closedPicked} of these days`}, so
                  nobody can book then anyway. Leave still shows on the doctor&apos;s roster.
                </p>
              ) : null}

              <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5" aria-live="polite">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                  <Users className="size-3.5 text-muted-foreground" />
                  {impact.isPending
                    ? "Checking bookings…"
                    : impactCount === 0
                      ? "No patients booked on these days."
                      : `${impactCount} patient${impactCount === 1 ? "" : "s"} booked on these days`}
                </p>
                {impactCount > 0 ? (
                  <ul className="mt-1.5 space-y-0.5 text-[12px] text-muted-foreground">
                    {impactDays.map((day) => (
                      <li key={day.date} className="break-words">
                        <span className="font-semibold text-foreground/85">{day.date === todayIso ? "Today" : formatDisplayDate(day.date)}:</span>{" "}
                        {day.visits.map((visit) => `#${visit.tokenNo} ${visit.patientName}${visit.status !== "booked" ? ` (${VISIT_STATE[visit.status] ?? visit.status})` : ""}`).join(", ")}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {impactCount > todayVisits.length ? (
                  <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                    They get a WhatsApp message to pick another day or cancel. Ones who do not reply show as &quot;Doctor on leave&quot; in Appointments.
                  </p>
                ) : null}
              </div>

              {todayVisits.length > 0 ? (
                <fieldset className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2.5">
                  <legend className="sr-only">Today&apos;s patients</legend>
                  <p className="text-[12px] font-semibold text-foreground">
                    Today&apos;s {todayVisits.length} patient{todayVisits.length === 1 ? "" : "s"}
                  </p>
                  {takers.length > 0 ? (
                    <div className="mt-1.5 space-y-1.5 text-[12px]">
                      <label className="flex flex-wrap items-center gap-2">
                        <input type="radio" name="today-plan" checked={todayMoveTarget !== null} onChange={() => setMoveTo(takers[0]!.id)} />
                        <span>Move them to</span>
                        <Select
                          variant="compact"
                          aria-label="Doctor for today's patients"
                          value={todayMoveTarget?.id ?? takers[0]!.id}
                          onChange={(event) => setMoveTo(event.target.value)}
                        >
                          {takers.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name} ({row.free} free)
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="radio" name="today-plan" checked={todayMoveTarget === null} onChange={() => setMoveTo("")} />
                        <span>Ask them on WhatsApp to pick another day</span>
                      </label>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-[12px] text-muted-foreground">No other doctor works today with free places, so they are asked on WhatsApp to pick another day.</p>
                  )}
                  {todayVisits.some((visit) => visit.status !== "booked") && todayMoveTarget === null ? (
                    <p className="mt-1.5 text-[11.5px] text-muted-foreground">Patients already at the clinic get no message: tell them at the desk, or move them from the Queue.</p>
                  ) : null}
                </fieldset>
              ) : null}

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Reason (optional)</span>
                <Input
                  className="h-10 text-sm"
                  placeholder="e.g. Personal, Conference, Family"
                  value={reason}
                  maxLength={200}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <Button
                type="button"
                disabled={addMutation.isPending}
                onClick={() => addMutation.mutate()}
                variant="destructive"
                size="sm"
                className="w-full"
              >
                {addMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                {addMutation.isPending
                  ? "Marking leave…"
                  : todayVisits.length > 0 && todayMoveTarget
                    ? `Mark leave & move today's patients to ${todayMoveTarget.name}`
                    : impactCount === 0
                      ? sortedPicked.length === 1
                        ? "Mark leave"
                        : `Mark ${sortedPicked.length} days leave`
                      : sortedPicked.length === 1
                        ? "Mark leave & notify bookings"
                        : `Mark ${sortedPicked.length} days leave & notify bookings`}
              </Button>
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
            <p className="mt-3 text-sm font-semibold text-foreground">Pick the days for leave</p>
            <p className="mt-1 max-w-[18rem] text-[12px] leading-relaxed text-muted-foreground">
              Tap every day the doctor will be away. For a week off, tap the first and last day, then Fill the days between.
              Recurring off days stay in Weekly hours.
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
