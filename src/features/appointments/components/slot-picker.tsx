"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { appointmentsQuery, doctorAvailableDaysQuery } from "@/api/appointments/appointments.api";
import { doctorShiftRangesOnDate, isDoctorOnLeave, type Doctor } from "@/api/doctors/doctors.api";
import { Select } from "@/components/ui/select";
import { useClinicNow } from "@/lib/clinic-clock";
import {
  clampRangesToClinicDay,
  effectiveClinicDayForDate,
  isClinicClosedOnDate,
  normalizeClinicHolidays,
  normalizeClinicWeeklyHours,
} from "@/lib/clinic-hours";
import { addDays, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  TIME_OPTIONS,
  clinicMinutesNow,
  doctorSlotStartOptions,
  formatMinutesToTime,
  parseSlotRange,
  parseTimeMinutes,
  upcomingStartOptions,
} from "../appointment-helpers";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (date: Date) => date.toISOString().slice(0, 10);
const monthOf = (iso: string) => iso.slice(0, 7);

function shiftMonth(month: string, by: number) {
  const [year, value] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, value - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const longDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(asDate(iso));

/** "10:30 AM - 10:40 AM" for a start time and the doctor's visit length. */
export function slotLabel(start: string, minutes: number) {
  const startMin = parseTimeMinutes(start) ?? 0;
  return `${start} - ${formatMinutesToTime(startMin + minutes)}`;
}

/**
 * The desk's day and time picker, in one place for booking and rescheduling: a month calendar
 * where only the doctor's open days can be picked (with how many places are left), and the free
 * times of the chosen day, as a dropdown and as quick picks. Taken and past times never show.
 */
export function SlotPicker({
  doctor,
  date,
  onDateChange,
  value,
  onChange,
  excludeAppointmentId,
  minDate,
}: {
  doctor: Doctor | undefined;
  date: string;
  onDateChange: (date: string) => void;
  /** "10:30 AM - 10:40 AM", or null when no free time is chosen. */
  value: string | null;
  onChange: (slot: string | null) => void;
  /** The visit being moved: its own time does not count as taken. */
  excludeAppointmentId?: string;
  /** The earliest day that can be picked (default today). */
  minDate?: string;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const earliest = minDate && minDate > today ? minDate : today;
  const [month, setMonth] = useState(monthOf(date || earliest));
  // A day set from outside (a reset, a quick pick) brings its month into view.
  useEffect(() => {
    if (date) setMonth(monthOf(date));
  }, [date]);
  const slotMinutes = doctor?.avgConsultMinutes || 15;
  const remaining = useQuery(doctorAvailableDaysQuery(doctor?.id ?? ""));
  const dayVisits = useQuery({ ...appointmentsQuery({ doctorId: doctor?.id, visitDate: date }), enabled: Boolean(doctor?.id && date) });
  const nowMinutes = clinicMinutesNow(timezone, useClinicNow(60_000));

  const weekly = useMemo(
    () => normalizeClinicWeeklyHours(clinic?.clinicWeeklyHours, clinic?.clinicOpenTime || "09:00", clinic?.clinicCloseTime || "21:00"),
    [clinic],
  );
  const holidays = useMemo(() => normalizeClinicHolidays(clinic?.clinicHolidays), [clinic]);

  /** Why a day cannot be picked, or null when it is open for this doctor. */
  const closedReason = (iso: string): string | null => {
    if (iso < earliest) return "Past";
    if (!doctor) return "Choose a doctor";
    if (isClinicClosedOnDate(clinic?.clinicWeeklyHours, clinic?.clinicHolidays, iso, clinic?.clinicOpenTime || "09:00", clinic?.clinicCloseTime || "21:00")) {
      return "Clinic closed";
    }
    if (isDoctorOnLeave(doctor, iso)) return "On leave";
    if (clampRangesToClinicDay(doctorShiftRangesOnDate(doctor, iso), effectiveClinicDayForDate(weekly, holidays, iso)).length === 0) return "No OPD";
    const left = remaining.data?.find((row) => row.date === iso)?.remaining;
    if (left === 0) return "Full";
    return null;
  };

  // The free times of the chosen day: the doctor's slots, minus past and taken ones.
  const freeSlots = useMemo(() => {
    if (!doctor || !date) return [];
    const shifts = clampRangesToClinicDay(doctorShiftRangesOnDate(doctor, date), effectiveClinicDayForDate(weekly, holidays, date));
    const starts = upcomingStartOptions(doctorSlotStartOptions(shifts, slotMinutes, TIME_OPTIONS), date, today, nowMinutes);
    const taken = (dayVisits.data ?? [])
      .filter((row) => row.id !== excludeAppointmentId && row.timeSlot && !["cancelled", "rescheduled", "no_show"].includes(row.status))
      .map((row) => parseSlotRange(row.timeSlot!))
      .filter((range): range is [number, number] => Boolean(range));
    return starts
      .filter((start) => {
        const from = parseTimeMinutes(start) ?? 0;
        const to = from + slotMinutes;
        return !taken.some(([a, b]) => from < b && to > a);
      })
      .map((start) => ({ start, slot: slotLabel(start, slotMinutes), minutes: parseTimeMinutes(start) ?? 0 }));
  }, [doctor, date, weekly, holidays, slotMinutes, today, nowMinutes, dayVisits.data, excludeAppointmentId]);

  const dayClosed = date ? closedReason(date) : "Choose a day";
  // Keep the chosen time valid: the first free one when the day changes or it is taken.
  useEffect(() => {
    if (dayVisits.isPending) return;
    if (dayClosed || freeSlots.length === 0) {
      if (value !== null) onChange(null);
      return;
    }
    if (!value || !freeSlots.some((row) => row.slot === value)) onChange(freeSlots[0]!.slot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, dayClosed, freeSlots.map((row) => row.slot).join("|"), dayVisits.isPending]);

  // Calendar cells for the shown month, from the Sunday before the 1st.
  const cells = useMemo(() => {
    const first = asDate(`${month}-01`);
    const start = new Date(first);
    start.setUTCDate(1 - first.getUTCDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + index);
      return isoOf(day);
    });
  }, [month]);
  const monthTitle = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(asDate(`${month}-01`));
  const groups = [
    { label: "Morning", rows: freeSlots.filter((row) => row.minutes < 12 * 60) },
    { label: "Afternoon", rows: freeSlots.filter((row) => row.minutes >= 12 * 60 && row.minutes < 17 * 60) },
    { label: "Evening", rows: freeSlots.filter((row) => row.minutes >= 17 * 60) },
  ].filter((group) => group.rows.length > 0);
  const quick = [today, addDays(today, 1)].filter((iso) => iso >= earliest);

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Calendar */}
      <section className="rounded-2xl border border-border/70 bg-card p-3" aria-label="Choose a day">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <CalendarDays className="size-4 text-primary" />
            {monthTitle}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              disabled={month <= monthOf(earliest)}
              onClick={() => setMonth(shiftMonth(month, -1))}
              className="grid size-8 place-items-center rounded-lg hover:bg-muted disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="grid size-8 place-items-center rounded-lg hover:bg-muted">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-muted-foreground">
          {WEEKDAYS.map((day, index) => (
            <span key={`${day}-${index}`} className="py-1">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5" role="grid">
          {cells.map((iso) => {
            const inMonth = monthOf(iso) === month;
            const reason = closedReason(iso);
            const left = remaining.data?.find((row) => row.date === iso)?.remaining;
            const selected = iso === date;
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                aria-selected={selected}
                aria-label={`${longDay(iso)}${reason ? ` · ${reason}` : left != null ? ` · ${left} left` : ""}`}
                disabled={Boolean(reason)}
                title={reason ?? (left != null ? `${left} places left` : "Open")}
                onClick={() => onDateChange(iso)}
                className={cn(
                  "relative flex h-10 flex-col items-center justify-center rounded-xl text-sm tabular-nums transition-colors",
                  !inMonth && "opacity-40",
                  selected
                    ? "bg-primary font-bold text-primary-foreground shadow-sm"
                    : reason
                      ? "cursor-not-allowed text-muted-foreground/45 line-through decoration-muted-foreground/30"
                      : "font-semibold text-foreground hover:bg-primary/10",
                  iso === today && !selected && "ring-1 ring-primary/50",
                )}
              >
                {Number(iso.slice(8, 10))}
                {!reason && left != null && left <= 5 && !selected ? <span className="absolute bottom-1 size-1 rounded-full bg-warning" aria-hidden /> : null}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {quick.map((iso, index) => (
            <button
              key={iso}
              type="button"
              disabled={Boolean(closedReason(iso))}
              onClick={() => {
                onDateChange(iso);
                setMonth(monthOf(iso));
              }}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40",
                date === iso ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {index === 0 ? "Today" : "Tomorrow"}
            </button>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-warning" /> 5 or fewer left
          </span>
        </div>
      </section>

      {/* Times */}
      <section className="flex flex-col rounded-2xl border border-border/70 bg-card p-3" aria-label="Choose a time">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <Clock className="size-4 text-primary" />
            {date ? longDay(date) : "Choose a day"}
          </p>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{slotMinutes} min / visit</span>
        </div>
        {doctor?.onDuty === false && date === today && !dayClosed ? (
          // Patients cannot book an off-duty doctor; the desk still can, so say so before it does.
          <p role="alert" className="mb-2 flex items-start gap-1.5 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-[11px] font-medium text-foreground">
            <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" />
            <span>
              {doctor.name} is <b>off duty</b> right now. A visit booked for today waits in the queue until they are back on duty. Pick a later day, or ask them first.
            </span>
          </p>
        ) : null}
        {dayClosed ? (
          <p className="rounded-xl bg-muted/50 px-3 py-6 text-center text-xs text-muted-foreground">
            {dayClosed === "Past" ? "Pick today or a later day." : `${dayClosed} on this day. Pick another day.`}
          </p>
        ) : dayVisits.isPending ? (
          <div className="h-24 animate-pulse rounded-xl bg-muted/50" />
        ) : freeSlots.length === 0 ? (
          <p className="rounded-xl bg-muted/50 px-3 py-6 text-center text-xs text-muted-foreground">No free time left on this day. Pick another day.</p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Available time · {freeSlots.length} free
              </span>
              <Select value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} aria-label="Available time" className="h-11 font-semibold">
                {groups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.rows.map((row) => (
                      <option key={row.slot} value={row.slot}>
                        {row.slot.replace(" - ", " – ")}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            </label>
            <p className="mt-3 mb-1.5 text-[11px] font-semibold text-muted-foreground">Next free times</p>
            <div className="grid grid-cols-3 gap-1.5">
              {freeSlots.slice(0, 9).map((row) => (
                <button
                  key={row.slot}
                  type="button"
                  aria-pressed={value === row.slot}
                  onClick={() => onChange(row.slot)}
                  className={cn(
                    "h-9 rounded-lg border text-xs font-semibold tabular-nums transition-colors",
                    value === row.slot ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/50",
                  )}
                >
                  {row.start}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
