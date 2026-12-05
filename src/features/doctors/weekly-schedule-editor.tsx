"use client";

import { Input } from "@/components/ui/field";
import { createPortal } from "react-dom";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/api/client";
import { saveSchedule } from "@/api/doctors/doctors.api";
import { Button } from "@/components/ui/button";
import {
  CLINIC_HOUR_DAYS,
  clinicDayContainsRange,
  clinicDayHours,
  clinicTimeFromParts,
  clinicTimeParts,
  dayShifts,
  formatClinicRange12,
  formatClinicTime12,
  normalizeClinicWeeklyHours,
  timeToMinutes,
  type ClinicDayHours,
} from "@/lib/clinic-hours";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Check, Copy, Pencil, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

type Shift = { startTime: string; endTime: string; maxTokens: number };
type Row = { weekday: number; startTime: string; endTime: string; maxTokens: number };

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = [0, 15, 30, 45] as const;
const MAX_DOCTOR_SLOTS = 3;
const DEFAULT_MAX_TOKENS = 40;

function nearestQuarter(minute: number) {
  return MINUTES.reduce((best, value) =>
    Math.abs(value - minute) < Math.abs(best - minute) ? value : best,
  );
}

function AmPmTimeSelect({
  value,
  min,
  max,
  ariaLabel,
  onChange,
}: {
  value: string;
  min?: string;
  max?: string;
  ariaLabel: string;
  onChange: (next: string) => void;
}) {
  const parts = clinicTimeParts(value);
  const minute = nearestQuarter(parts.minute);
  const minMins = min ? timeToMinutes(min) : 0;
  const maxMins = max ? timeToMinutes(max) : 23 * 60 + 59;

  function commit(hour12: number, nextMinute: number, period: "AM" | "PM") {
    let next = clinicTimeFromParts(hour12, nextMinute, period);
    const mins = timeToMinutes(next);
    if (mins < minMins) next = min ?? next;
    if (timeToMinutes(next) > maxMins) next = max ?? next;
    onChange(next);
  }

  return (
    <div
      className="inline-flex h-9 items-stretch overflow-hidden rounded-xl border border-border/80 bg-background shadow-sm"
      aria-label={ariaLabel}
    >
      <select
        className="h-full cursor-pointer border-0 bg-transparent pl-2 pr-1 text-xs font-semibold outline-none"
        value={parts.hour12}
        onChange={(event) => commit(Number(event.target.value), minute, parts.period)}
      >
        {HOURS_12.map((hour) => (
          <option key={hour} value={hour}>
            {hour}
          </option>
        ))}
      </select>
      <span className="flex items-center text-xs font-semibold text-muted-foreground">:</span>
      <select
        className="h-full cursor-pointer border-0 bg-transparent px-1 text-xs font-semibold outline-none"
        value={minute}
        onChange={(event) => commit(parts.hour12, Number(event.target.value), parts.period)}
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, "0")}
          </option>
        ))}
      </select>
      <select
        className="h-full cursor-pointer border-0 border-l border-border/70 bg-primary/10 px-2 text-[11px] font-bold text-primary outline-none"
        value={parts.period}
        onChange={(event) => commit(parts.hour12, minute, event.target.value as "AM" | "PM")}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function toWeek(rows: Row[]) {
  const week = new Map<number, Shift[]>();
  for (const row of rows) {
    const list = week.get(row.weekday) ?? [];
    list.push({
      startTime: row.startTime.slice(0, 5),
      endTime: row.endTime.slice(0, 5),
      maxTokens: row.maxTokens,
    });
    week.set(
      row.weekday,
      list.sort((a, b) => a.startTime.localeCompare(b.startTime)),
    );
  }
  return week;
}

function clinicWindowsLabel(clinicDay: ClinicDayHours | null, fallbackOpen: string, fallbackClose: string) {
  if (!clinicDay || clinicDay.closed) return "Clinic closed";
  if (clinicDay.open24Hours) return "Open 24 hours";
  const shifts = dayShifts(clinicDay);
  if (shifts.length === 0) return `${formatClinicRange12(fallbackOpen, fallbackClose)}`;
  return shifts.map((s) => formatClinicRange12(s.openTime, s.closeTime)).join(" · ");
}

/** Defaults doctor shifts to the clinic's open windows for that weekday. */
function defaultsForClinicDay(
  clinicDay: ClinicDayHours | null,
  clinicOpenTime: string,
  clinicCloseTime: string,
): Shift[] {
  if (!clinicDay || clinicDay.closed) return [];
  if (clinicDay.open24Hours) {
    return [{ startTime: "00:00", endTime: "23:59", maxTokens: DEFAULT_MAX_TOKENS }];
  }
  const windows = dayShifts(clinicDay);
  if (windows.length === 0) {
    return [{ startTime: clinicOpenTime, endTime: clinicCloseTime, maxTokens: DEFAULT_MAX_TOKENS }];
  }
  return windows.slice(0, MAX_DOCTOR_SLOTS).map((window, index) => ({
    startTime: window.openTime,
    endTime: window.closeTime,
    maxTokens: index === 0 ? DEFAULT_MAX_TOKENS : 30,
  }));
}

function nextShiftFromClinic(
  existing: Shift[],
  clinicDay: ClinicDayHours | null,
  clinicOpenTime: string,
  clinicCloseTime: string,
): Shift | null {
  if (existing.length >= MAX_DOCTOR_SLOTS) return null;
  const lastEnd = existing[existing.length - 1]?.endTime ?? clinicOpenTime;
  const windows =
    clinicDay && !clinicDay.closed
      ? clinicDay.open24Hours
        ? [{ openTime: "00:00", closeTime: "23:59" }]
        : dayShifts(clinicDay)
      : [{ openTime: clinicOpenTime, closeTime: clinicCloseTime }];

  const unused = windows.find((window) => timeToMinutes(window.openTime) >= timeToMinutes(lastEnd));
  if (unused) {
    return { startTime: unused.openTime, endTime: unused.closeTime, maxTokens: 30 };
  }

  const lastWindow = windows[windows.length - 1];
  const close = lastWindow?.closeTime ?? clinicCloseTime;
  const startMin = timeToMinutes(lastEnd);
  const closeMin = timeToMinutes(close);
  if (closeMin - startMin < 30) return null;
  const start = lastEnd;
  const end =
    closeMin - startMin > 4 * 60
      ? `${String(Math.floor((startMin + 3 * 60) / 60)).padStart(2, "0")}:${String((startMin + 3 * 60) % 60).padStart(2, "0")}`
      : close;
  if (timeToMinutes(end) <= timeToMinutes(start)) return null;
  return { startTime: start, endTime: end, maxTokens: 30 };
}

function weekProblem(
  week: Map<number, Shift[]>,
  clinicOpenTime: string,
  clinicCloseTime: string,
  clinicWeek: ClinicDayHours[],
) {
  for (const day of CLINIC_HOUR_DAYS) {
    const shifts = week.get(day.weekday) ?? [];
    const clinicDay = clinicDayHours(clinicWeek, day.weekday);
    if (shifts.length > 0 && clinicDay?.closed) {
      return `${day.label}: clinic is closed. Turn the doctor off, or open the day in Settings → Clinic hours.`;
    }
    const windowLabel = clinicWindowsLabel(clinicDay, clinicOpenTime, clinicCloseTime);
    for (let i = 0; i < shifts.length; i += 1) {
      const shift = shifts[i]!;
      if (!shift.startTime || !shift.endTime) return `${day.label}: enter a start and end time.`;
      if (timeToMinutes(shift.endTime) <= timeToMinutes(shift.startTime)) {
        return `${day.label}: a shift must end after it starts.`;
      }
      if (!Number.isInteger(shift.maxTokens) || shift.maxTokens < 1) {
        return `${day.label}: patients per shift must be at least 1.`;
      }
      if (
        clinicDay
          ? !clinicDayContainsRange(clinicDay, shift.startTime, shift.endTime)
          : timeToMinutes(shift.startTime) < timeToMinutes(clinicOpenTime) ||
            timeToMinutes(shift.endTime) > timeToMinutes(clinicCloseTime)
      ) {
        return `${day.label}: stay inside clinic hours (${windowLabel}).`;
      }
      if (i > 0 && timeToMinutes(shift.startTime) < timeToMinutes(shifts[i - 1]!.endTime)) {
        return `${day.label}: shifts cannot overlap.`;
      }
    }
  }
  return null;
}

function openTimesLabel(shifts: Shift[]) {
  if (shifts.length === 0) return "Off";
  return shifts.map((s) => formatClinicRange12(s.startTime, s.endTime)).join(" · ");
}

function DayShiftEditor({
  label,
  shifts,
  clinicDay,
  clinicOpenTime,
  clinicCloseTime,
  onChange,
  onCancel,
  onSave,
}: {
  label: string;
  shifts: Shift[];
  clinicDay: ClinicDayHours | null;
  clinicOpenTime: string;
  clinicCloseTime: string;
  onChange: (next: Shift[]) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const clinicClosed = Boolean(clinicDay?.closed);
  const nextShift = nextShiftFromClinic(shifts, clinicDay, clinicOpenTime, clinicCloseTime);
  const draftProblem = (() => {
    if (clinicClosed && shifts.length > 0) return "Clinic is closed this day.";
    for (let i = 0; i < shifts.length; i += 1) {
      const shift = shifts[i]!;
      if (timeToMinutes(shift.endTime) <= timeToMinutes(shift.startTime)) {
        return "Each shift must end after it starts.";
      }
      if (clinicDay && !clinicDayContainsRange(clinicDay, shift.startTime, shift.endTime)) {
        return `Stay inside clinic hours (${clinicWindowsLabel(clinicDay, clinicOpenTime, clinicCloseTime)}).`;
      }
      if (i > 0 && timeToMinutes(shift.startTime) < timeToMinutes(shifts[i - 1]!.endTime)) {
        return "Shifts cannot overlap.";
      }
    }
    return null;
  })();

  function patch(index: number, patch: Partial<Shift>) {
    onChange(
      shifts.map((row, at) => {
        if (at !== index) return row;
        const next = { ...row, ...patch };
        if (timeToMinutes(next.endTime) <= timeToMinutes(next.startTime)) {
          const bump = timeToMinutes(next.startTime) + 60;
          next.endTime = `${String(Math.floor(bump / 60)).padStart(2, "0")}:${String(bump % 60).padStart(2, "0")}`;
        }
        return next;
      }),
    );
  }

  return (
    <div className="space-y-3 border-t border-border/60 bg-muted/15 px-3.5 py-3.5 sm:px-4">
      <p className="text-[11px] font-medium text-muted-foreground">
        Clinic · {clinicWindowsLabel(clinicDay, clinicOpenTime, clinicCloseTime)}
      </p>

      {clinicClosed ? (
        <p className="rounded-xl border border-border/70 bg-background px-3 py-2.5 text-xs text-muted-foreground">
          Clinic is closed on {label}. Open that day in Settings → Clinic hours first.
        </p>
      ) : (
        <div className="space-y-2">
          {shifts.map((shift, index) => {
            const openMin =
              index > 0 ? shifts[index - 1]!.endTime : clinicDay && !clinicDay.open24Hours
                ? dayShifts(clinicDay)[0]?.openTime ?? "00:00"
                : "00:00";
            const closeMax =
              clinicDay?.open24Hours
                ? "23:59"
                : clinicDay && !clinicDay.closed
                  ? dayShifts(clinicDay)[dayShifts(clinicDay).length - 1]?.closeTime ?? clinicCloseTime
                  : clinicCloseTime;
            return (
              <div
                key={index}
                className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border/70 bg-background px-3 py-2.5"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-[11px] font-bold text-primary">
                  {index + 1}
                </span>
                <AmPmTimeSelect
                  ariaLabel={`${label} shift ${index + 1} start`}
                  value={shift.startTime}
                  min={openMin}
                  max={closeMax}
                  onChange={(next) => patch(index, { startTime: next })}
                />
                <span className="text-xs font-medium text-muted-foreground">to</span>
                <AmPmTimeSelect
                  ariaLabel={`${label} shift ${index + 1} end`}
                  value={shift.endTime}
                  min={shift.startTime}
                  max={closeMax}
                  onChange={(next) => patch(index, { endTime: next })}
                />
                <label className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  Max
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    aria-label={`${label} shift ${index + 1} patients`}
                    className="h-9 w-14 py-0 text-center text-xs font-semibold"
                    value={shift.maxTokens}
                    onChange={(event) =>
                      patch(index, { maxTokens: Math.max(1, Number(event.target.value) || 1) })
                    }
                  />
                </label>
                {index > 0 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${label} shift ${index + 1}`}
                    onClick={() => onChange(shifts.filter((_, at) => at !== index))}
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="size-4" />
                  </button>
                ) : null}
              </div>
            );
          })}

          {nextShift ? (
            <button
              type="button"
              onClick={() => onChange([...shifts, nextShift])}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/35 bg-primary/[0.03] text-xs font-semibold text-primary transition-colors hover:bg-primary/8"
            >
              <Plus className="size-3.5" />
              Add shift · from {formatClinicTime12(shifts[shifts.length - 1]?.endTime ?? clinicOpenTime)}
            </button>
          ) : null}
        </div>
      )}

      {draftProblem ? (
        <p className="rounded-xl border border-destructive/20 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
          {draftProblem}
        </p>
      ) : shifts.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Open <span className="font-semibold text-foreground">{openTimesLabel(shifts)}</span>
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-xl px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
        <Button
          type="button"
          disabled={Boolean(draftProblem) || clinicClosed}
          onClick={onSave}
          size="sm"
        >
          <Check className="size-3.5" />
          Save {label}
        </Button>
      </div>
    </div>
  );
}

/**
 * Doctor OPD week: each day on/off, AM/PM shifts inside clinic hours, max patients per shift.
 */
export function WeeklyScheduleEditor({
  doctorId,
  schedules,
  onSaved,
  onCancel,
  clinicOpenTime = "09:00",
  clinicCloseTime = "21:00",
  clinicWeeklyHours,
  actionsTarget,
}: {
  /** Render Save in another place, such as a page's sticky action bar. */
  actionsTarget?: HTMLElement | null;
  doctorId: string;
  schedules: Row[];
  onSaved: () => Promise<void> | void;
  onCancel?: () => void;
  clinicOpenTime?: string;
  clinicCloseTime?: string;
  clinicWeeklyHours?: ClinicDayHours[] | null;
}) {
  const clinicWeek = useMemo(
    () => normalizeClinicWeeklyHours(clinicWeeklyHours, clinicOpenTime, clinicCloseTime),
    [clinicWeeklyHours, clinicOpenTime, clinicCloseTime],
  );

  const [week, setWeek] = useState(() => toWeek(schedules));
  const [editingWeekday, setEditingWeekday] = useState<number | null>(null);
  const [draft, setDraft] = useState<Shift[] | null>(null);
  const [savedWeekday, setSavedWeekday] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const problem = weekProblem(week, clinicOpenTime, clinicCloseTime, clinicWeek);
  const monday = week.get(1) ?? [];
  const workingDays = CLINIC_HOUR_DAYS.filter((day) => (week.get(day.weekday) ?? []).length > 0).length;

  const save = useMutation({
    mutationFn: () => {
      const rows: Row[] = [];
      for (const [weekday, shifts] of week) {
        for (const shift of shifts) rows.push({ weekday, ...shift });
      }
      return saveSchedule(doctorId, rows);
    },
    onSuccess: async () => {
      setError("");
      setSaved(true);
      toast.success("Weekly hours saved");
      setTimeout(() => setSaved(false), 2500);
      await onSaved();
    },
    onError: (reason) =>
      toast.error(reason instanceof ApiError ? reason.message : "The hours could not be saved. Please try again."),
  });

  function startEdit(weekday: number, shifts: Shift[]) {
    const clinicDay = clinicDayHours(clinicWeek, weekday);
    setEditingWeekday(weekday);
    setDraft(
      shifts.length > 0
        ? shifts.map((s) => ({ ...s }))
        : defaultsForClinicDay(clinicDay, clinicOpenTime, clinicCloseTime),
    );
    setSavedWeekday(null);
    setSaved(false);
  }

  function cancelEdit() {
    setEditingWeekday(null);
    setDraft(null);
  }

  function saveEdit() {
    if (editingWeekday == null || draft == null) return;
    setWeek((current) => {
      const copy = new Map(current);
      if (draft.length === 0) copy.delete(editingWeekday);
      else copy.set(editingWeekday, draft);
      return copy;
    });
    setSavedWeekday(editingWeekday);
    setEditingWeekday(null);
    setDraft(null);
    window.setTimeout(() => {
      setSavedWeekday((current) => (current === editingWeekday ? null : current));
    }, 1800);
  }

  function turnOff(weekday: number) {
    setWeek((current) => {
      const copy = new Map(current);
      copy.delete(weekday);
      return copy;
    });
    if (editingWeekday === weekday) cancelEdit();
    setSaved(false);
  }

  function turnOn(weekday: number) {
    const clinicDay = clinicDayHours(clinicWeek, weekday);
    if (clinicDay?.closed) return;
    const defaults = defaultsForClinicDay(clinicDay, clinicOpenTime, clinicCloseTime);
    setWeek((current) => {
      const copy = new Map(current);
      copy.set(weekday, defaults);
      return copy;
    });
    startEdit(weekday, defaults);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[15px] font-semibold tracking-tight text-foreground">
              {workingDays === 0
                ? "No OPD days yet"
                : `${workingDays} OPD day${workingDays === 1 ? "" : "s"}`}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Set a shorter time for a half day. Turn a day Off if this doctor never sees patients that weekday. For a single day away, add Leave instead.
            </p>
          </div>
          {monday.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSaved(false);
                setWeek((current) => {
                  const copy = new Map(current);
                  for (const day of CLINIC_HOUR_DAYS) {
                    if (day.weekday >= 1 && day.weekday <= 6) {
                      const clinicDay = clinicDayHours(clinicWeek, day.weekday);
                      if (clinicDay?.closed) {
                        copy.delete(day.weekday);
                        continue;
                      }
                      copy.set(
                        day.weekday,
                        monday.map((shift) => ({ ...shift })),
                      );
                    }
                  }
                  return copy;
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background px-2.5 text-[11px] font-semibold text-foreground hover:bg-muted"
            >
              <Copy className="size-3.5" />
              Copy Mon → Sat
            </button>
          ) : null}
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {CLINIC_HOUR_DAYS.map((day) => {
          const shifts = week.get(day.weekday) ?? [];
          const on = shifts.length > 0;
          const clinicDay = clinicDayHours(clinicWeek, day.weekday);
          const clinicClosed = Boolean(clinicDay?.closed);
          const isEditing = editingWeekday === day.weekday && draft != null;
          const justSaved = savedWeekday === day.weekday;

          return (
            <li
              key={day.weekday}
              className={cn(
                "overflow-hidden rounded-2xl border transition-shadow",
                isEditing
                  ? "border-primary/35 shadow-[0_0_0_3px_oklch(0.55_0.08_180/0.12)]"
                  : "border-border/80 bg-card",
                (!on || clinicClosed) && !isEditing && "bg-muted/25",
              )}
            >
              <div className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
                <div
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-2xl text-[11px] font-bold tracking-wide",
                    clinicClosed && "bg-muted text-muted-foreground",
                    !clinicClosed && on && "bg-primary/10 text-primary",
                    !clinicClosed && !on && "bg-muted text-muted-foreground",
                  )}
                >
                  {day.short}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">{day.label}</p>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        clinicClosed && "bg-muted text-muted-foreground",
                        !clinicClosed && on && "bg-primary/10 text-primary",
                        !clinicClosed && !on && "bg-muted text-muted-foreground",
                      )}
                    >
                      {clinicClosed ? "Clinic closed" : on ? "On duty" : "Off"}
                    </span>
                    {justSaved ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-success">
                        <Check className="size-3" />
                        Saved
                      </span>
                    ) : null}
                  </div>
                  {!isEditing ? (
                    <p className="mt-0.5 text-[13px] font-medium text-foreground/90">
                      {clinicClosed
                        ? "Open this day in Clinic hours first"
                        : on
                          ? openTimesLabel(shifts)
                          : "No bookings this day"}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[12px] font-medium text-primary">Editing…</p>
                  )}
                  {!isEditing && !clinicClosed ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Clinic · {clinicWindowsLabel(clinicDay, clinicOpenTime, clinicCloseTime)}
                    </p>
                  ) : null}
                </div>

                {!isEditing ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {on && !clinicClosed ? (
                      <>
                        <button
                          type="button"
                          disabled={editingWeekday != null}
                          onClick={() => startEdit(day.weekday, shifts)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={editingWeekday != null}
                          onClick={() => turnOff(day.weekday)}
                          className="inline-flex h-9 items-center rounded-xl px-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                        >
                          Off
                        </button>
                      </>
                    ) : !clinicClosed ? (
                      <Button
                        type="button"
                        disabled={editingWeekday != null}
                        onClick={() => turnOn(day.weekday)}
                        size="sm"
                      >
                        <Plus className="size-3.5" />
                        Set hours
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {isEditing && draft ? (
                <DayShiftEditor
                  label={day.label}
                  shifts={draft}
                  clinicDay={clinicDay}
                  clinicOpenTime={clinicOpenTime}
                  clinicCloseTime={clinicCloseTime}
                  onChange={setDraft}
                  onCancel={cancelEdit}
                  onSave={saveEdit}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      {problem || error ? (
        <p
          className="flex items-start gap-1.5 rounded-xl border border-destructive/20 bg-destructive/8 px-3.5 py-2.5 text-xs font-medium text-destructive"
          role="alert"
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" />
          {error || problem}
        </p>
      ) : (
        <p className="px-0.5 text-[11px] text-muted-foreground">
          Edit one day → Save → then Save hours below for the doctor.
        </p>
      )}

      {actionsTarget ? createPortal(actions(true), actionsTarget) : actions(false)}
    </div>
  );

  function actions(inBar: boolean) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {saved ? (
          <span className="mr-auto inline-flex items-center gap-1 text-xs font-medium text-success">
            <Check className="size-3.5" />
            Hours saved
          </span>
        ) : null}
        {onCancel ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="button"
          size={inBar ? "lg" : "sm"}
          disabled={Boolean(problem) || editingWeekday != null || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : "Save hours"}
        </Button>
      </div>
    );
  }
}
