"use client";

import { ApiError } from "@/api/client";
import { saveSchedule } from "@/api/doctors/doctors.api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Check, Copy, Plus, X } from "lucide-react";
import { useState } from "react";

type Shift = { startTime: string; endTime: string; maxTokens: number };
type Row = { weekday: number; startTime: string; endTime: string; maxTokens: number };

/** Monday first, the way clinics plan their week. */
const DAYS = [
  { weekday: 1, label: "Monday" },
  { weekday: 2, label: "Tuesday" },
  { weekday: 3, label: "Wednesday" },
  { weekday: 4, label: "Thursday" },
  { weekday: 5, label: "Friday" },
  { weekday: 6, label: "Saturday" },
  { weekday: 0, label: "Sunday" },
] as const;

const DEFAULT_SHIFT: Shift = { startTime: "09:00", endTime: "13:00", maxTokens: 40 };
const EVENING_SHIFT: Shift = { startTime: "17:00", endTime: "20:00", maxTokens: 30 };

const minutes = (value: string) => {
  const [hours, mins] = value.split(":").map(Number);
  return (hours ?? 0) * 60 + (mins ?? 0);
};

function toWeek(rows: Row[]) {
  const week = new Map<number, Shift[]>();
  for (const row of rows) {
    const list = week.get(row.weekday) ?? [];
    list.push({ startTime: row.startTime.slice(0, 5), endTime: row.endTime.slice(0, 5), maxTokens: row.maxTokens });
    week.set(row.weekday, list.sort((a, b) => a.startTime.localeCompare(b.startTime)));
  }
  return week;
}

/** The first problem with the week, in words the owner can act on. */
function weekProblem(week: Map<number, Shift[]>) {
  for (const day of DAYS) {
    const shifts = week.get(day.weekday) ?? [];
    for (const shift of shifts) {
      if (!shift.startTime || !shift.endTime) return `${day.label}: enter a start and end time.`;
      if (minutes(shift.endTime) <= minutes(shift.startTime)) return `${day.label}: a shift must end after it starts.`;
      if (!Number.isInteger(shift.maxTokens) || shift.maxTokens < 1) return `${day.label}: patients per shift must be at least 1.`;
    }
    const sorted = [...shifts].sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
    for (let index = 1; index < sorted.length; index += 1) {
      if (minutes(sorted[index]!.startTime) < minutes(sorted[index - 1]!.endTime)) return `${day.label}: the two shifts overlap.`;
    }
  }
  return null;
}

/**
 * The doctor's whole week in one place: each day on or off, a morning shift and an optional
 * evening shift. Saving replaces the week, so changing a time edits it instead of adding a block.
 */
export function WeeklyScheduleEditor({
  doctorId,
  schedules,
  onSaved,
  onCancel,
}: {
  doctorId: string;
  schedules: Row[];
  onSaved: () => Promise<void> | void;
  onCancel?: () => void;
}) {
  const [week, setWeek] = useState(() => toWeek(schedules));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const problem = weekProblem(week);

  const save = useMutation({
    mutationFn: () => {
      const rows: Row[] = [];
      for (const [weekday, shifts] of week) for (const shift of shifts) rows.push({ weekday, ...shift });
      return saveSchedule(doctorId, rows);
    },
    onSuccess: async () => {
      setError("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      await onSaved();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "The hours could not be saved. Please try again."),
  });

  const update = (weekday: number, next: Shift[]) => {
    setSaved(false);
    setWeek((current) => {
      const copy = new Map(current);
      if (next.length === 0) copy.delete(weekday);
      else copy.set(weekday, next);
      return copy;
    });
  };
  const monday = week.get(1) ?? [];
  const workingDays = DAYS.filter((day) => (week.get(day.weekday) ?? []).length > 0).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {workingDays === 0 ? "No working day yet. Patients cannot book until at least one day is on." : `${workingDays} working day${workingDays === 1 ? "" : "s"} a week`}
        </p>
        {monday.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setWeek((current) => {
                const copy = new Map(current);
                for (const day of DAYS) if (day.weekday >= 1 && day.weekday <= 6) copy.set(day.weekday, monday.map((shift) => ({ ...shift })));
                return copy;
              });
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <Copy className="size-3.5" />
            Copy Monday to Mon–Sat
          </button>
        ) : null}
      </div>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {DAYS.map((day) => {
          const shifts = week.get(day.weekday) ?? [];
          const on = shifts.length > 0;
          return (
            <li key={day.weekday} className={cn("flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start", !on && "bg-muted/30")}>
              <div className="flex w-full items-center justify-between gap-2 sm:w-36 sm:shrink-0 sm:pt-1.5">
                <span className={cn("text-sm font-semibold", !on && "text-muted-foreground")}>{day.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${day.label} ${on ? "working" : "off"}`}
                  onClick={() => update(day.weekday, on ? [] : [{ ...DEFAULT_SHIFT }])}
                  className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}
                >
                  <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
                </button>
              </div>
              {on ? (
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {shifts.map((shift, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2">
                      <span className="w-16 text-[11px] font-medium text-muted-foreground">{index === 0 ? "Shift 1" : "Shift 2"}</span>
                      <input
                        type="time"
                        aria-label={`${day.label} shift ${index + 1} start`}
                        className="field h-9 w-32 py-0 text-xs"
                        value={shift.startTime}
                        onChange={(event) => update(day.weekday, shifts.map((row, at) => (at === index ? { ...row, startTime: event.target.value } : row)))}
                      />
                      <span className="text-xs text-muted-foreground">to</span>
                      <input
                        type="time"
                        aria-label={`${day.label} shift ${index + 1} end`}
                        className="field h-9 w-32 py-0 text-xs"
                        value={shift.endTime}
                        onChange={(event) => update(day.weekday, shifts.map((row, at) => (at === index ? { ...row, endTime: event.target.value } : row)))}
                      />
                      <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        Max
                        <input
                          type="number"
                          min={1}
                          max={500}
                          aria-label={`${day.label} shift ${index + 1} patients`}
                          className="field h-9 w-16 py-0 text-center text-xs"
                          value={shift.maxTokens}
                          onChange={(event) => update(day.weekday, shifts.map((row, at) => (at === index ? { ...row, maxTokens: Number(event.target.value) } : row)))}
                        />
                      </label>
                      {index === 1 ? (
                        <button
                          type="button"
                          onClick={() => update(day.weekday, shifts.slice(0, 1))}
                          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                          aria-label={`Remove ${day.label} shift 2`}
                        >
                          <X className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {shifts.length === 1 ? (
                    <button
                      type="button"
                      onClick={() => update(day.weekday, [...shifts, { ...EVENING_SHIFT }])}
                      className="inline-flex w-fit items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      <Plus className="size-3.5" />
                      Add evening shift
                    </button>
                  ) : null}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground sm:pt-1.5">Off: no bookings this day</span>
              )}
            </li>
          );
        })}
      </ul>

      {problem || error ? (
        <p className="flex items-start gap-1.5 text-xs text-destructive" role="alert">
          <AlertCircle className="mt-px size-3.5 shrink-0" />
          {error || problem}
        </p>
      ) : null}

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
        <Button type="button" size="sm" disabled={Boolean(problem) || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save hours"}
        </Button>
      </div>
    </div>
  );
}
