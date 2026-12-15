"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { doctorAvailableDaysQuery } from "@/api/appointments/appointments.api";
import { doctorShiftRangesOnDate, isDoctorOnLeave, type Doctor } from "@/api/doctors/doctors.api";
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

export function VisitDayPicker({ doctor, date, onDateChange, onAvailability, excludeDate }: {
  doctor?: Doctor;
  date: string;
  onDateChange: (date: string) => void;
  onAvailability: (available: boolean) => void;
  excludeDate?: string;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const earliest = today;
  const [month, setMonth] = useState(monthOf(date || earliest));
  // A day set from outside (a reset, a quick pick) brings its month into view.
  useEffect(() => {
    if (date) setMonth(monthOf(date));
  }, [date]);
  const remaining = useQuery({...doctorAvailableDaysQuery(doctor?.id ?? ""), refetchOnMount: "always", refetchInterval: 30000});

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
    if (iso === excludeDate) return "Already booked";
    if (remaining.isPending) return "Checking availability";
    if (remaining.isError) return "Availability unavailable";
    return left ? null : "No tokens available";
  };
  const dayClosed = date ? closedReason(date) : "Choose a day";
  const places = remaining.data?.find(row => row.date === date)?.remaining;
  useEffect(() => {
    onAvailability(!dayClosed);
  }, [dayClosed, onAvailability]);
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

      <section className="flex flex-col rounded-2xl border border-border/70 bg-card p-3" aria-label="Queue details">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <Clock className="size-4 text-primary" />
            {date ? longDay(date) : "Choose a day"}
          </p>
          {places && !dayClosed ? <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{places} left</span> : null}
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
        ) : (
          <div className="space-y-3 rounded-xl bg-primary/5 p-4 text-sm">
            <strong>Daily token · No fixed time</strong>
            <p>Check in at reception on arrival. Use the existing token instead of adding a walk-in.</p>
            <p className="text-xs text-muted-foreground">Bookings and walk-ins share one queue. Urgent cases may go first.</p>
          </div>
        )}
      </section>
    </div>
  );
}
