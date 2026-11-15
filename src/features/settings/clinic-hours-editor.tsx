"use client";

import {
  CLINIC_HOUR_DAYS,
  addClinicShift,
  canAddClinicShift,
  clinicDayProblem,
  clinicHoursProblem,
  clinicTimeFromParts,
  clinicTimeParts,
  dayShifts,
  defaultClinicShift,
  formatClinicRange12,
  formatClinicTime12,
  normalizeClinicDay,
  removeClinicShift,
  shiftOpenMin,
  summarizeClinicHours,
  timeToMinutes,
  updateClinicShift,
  type ClinicDayHours,
  type ClinicShift,
} from "@/lib/clinic-hours";
import { cn } from "@/lib/utils";
import { Check, Pencil, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

type DayMode = "closed" | "hours" | "24h";

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = [0, 15, 30, 45] as const;

function dayMode(row: ClinicDayHours): DayMode {
  if (row.closed) return "closed";
  if (row.open24Hours) return "24h";
  return "hours";
}

function openTimesLabel(shifts: ClinicShift[]) {
  if (shifts.length === 0) return "Closed";
  return shifts.map((s) => formatClinicRange12(s.openTime, s.closeTime)).join(" · ");
}

function nearestQuarter(minute: number) {
  return MINUTES.reduce((best, value) =>
    Math.abs(value - minute) < Math.abs(best - minute) ? value : best,
  );
}

function AmPmTimeSelect({
  value,
  min,
  ariaLabel,
  onChange,
}: {
  value: string;
  min?: string;
  ariaLabel: string;
  onChange: (next: string) => void;
}) {
  const parts = clinicTimeParts(value);
  const minute = nearestQuarter(parts.minute);
  const minMins = min ? timeToMinutes(min) : 0;

  function commit(hour12: number, nextMinute: number, period: "AM" | "PM") {
    let next = clinicTimeFromParts(hour12, nextMinute, period);
    if (timeToMinutes(next) < minMins) next = min ?? next;
    onChange(next);
  }

  return (
    <div
      className="inline-flex h-10 items-stretch overflow-hidden rounded-xl border border-border/80 bg-background shadow-xs"
      aria-label={ariaLabel}
    >
      <select
        className="h-full cursor-pointer border-0 bg-transparent pl-2.5 pr-1 text-sm font-semibold text-foreground outline-none"
        value={parts.hour12}
        onChange={(event) => commit(Number(event.target.value), minute, parts.period)}
      >
        {HOURS_12.map((hour) => (
          <option key={hour} value={hour}>
            {hour}
          </option>
        ))}
      </select>
      <span className="flex items-center text-sm font-semibold text-muted-foreground">:</span>
      <select
        className="h-full cursor-pointer border-0 bg-transparent px-1 text-sm font-semibold text-foreground outline-none"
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
        className="h-full cursor-pointer border-0 border-l border-border/70 bg-primary/8 px-2.5 text-[11px] font-bold tracking-wide text-primary outline-none"
        value={parts.period}
        onChange={(event) => commit(parts.hour12, minute, event.target.value as "AM" | "PM")}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function DayEditor({
  draft,
  label,
  onChange,
  onCancel,
  onSave,
}: {
  draft: ClinicDayHours;
  label: string;
  onChange: (next: ClinicDayHours) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const mode = dayMode(draft);
  const shifts = draft.shifts.length > 0 ? draft.shifts : [defaultClinicShift()];
  const error = clinicDayProblem(draft, label);
  const allowAdd = canAddClinicShift(shifts);

  function setMode(next: DayMode) {
    if (next === "closed") {
      onChange(normalizeClinicDay({ ...draft, closed: true, open24Hours: false }));
      return;
    }
    if (next === "24h") {
      onChange(normalizeClinicDay({ ...draft, closed: false, open24Hours: true }));
      return;
    }
    onChange(
      normalizeClinicDay({
        ...draft,
        closed: false,
        open24Hours: false,
        shifts: draft.shifts[0] ? [draft.shifts[0]] : [defaultClinicShift()],
      }),
    );
  }

  function patchShift(index: number, field: "openTime" | "closeTime", value: string) {
    onChange(
      normalizeClinicDay({
        ...draft,
        shifts: updateClinicShift(shifts, index, field, value),
      }),
    );
  }

  return (
    <div className="space-y-4 border-t border-border/60 bg-muted/15 px-4 py-4">
      <div className="inline-flex rounded-xl border border-border/80 bg-card p-1 shadow-xs">
        {(
          [
            { id: "closed", label: "Closed" },
            { id: "hours", label: "Hours" },
            { id: "24h", label: "24 hours" },
          ] as const
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={mode === option.id}
            onClick={() => setMode(option.id)}
            className={cn(
              "h-8 rounded-lg px-3 text-xs font-semibold transition-colors",
              mode === option.id
                ? option.id === "closed"
                  ? "bg-foreground text-background"
                  : "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {mode === "hours" ? (
        <div className="space-y-2.5">
          {shifts.map((shift, index) => {
            const openMin = shiftOpenMin(shifts, index);
            return (
              <div
                key={index}
                className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-3 py-2.5"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-[11px] font-bold text-primary">
                  {index + 1}
                </span>
                <AmPmTimeSelect
                  ariaLabel={`${label} slot ${index + 1} opens`}
                  value={shift.openTime}
                  min={openMin}
                  onChange={(next) => patchShift(index, "openTime", next)}
                />
                <span className="text-xs font-medium text-muted-foreground">to</span>
                <AmPmTimeSelect
                  ariaLabel={`${label} slot ${index + 1} closes`}
                  value={shift.closeTime}
                  min={shift.openTime}
                  onChange={(next) => patchShift(index, "closeTime", next)}
                />
                {index > 0 ? (
                  <button
                    type="button"
                    aria-label={`Remove slot ${index + 1}`}
                    onClick={() =>
                      onChange(
                        normalizeClinicDay({
                          ...draft,
                          shifts: removeClinicShift(shifts, index),
                        }),
                      )
                    }
                    className="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="size-4" />
                  </button>
                ) : null}
              </div>
            );
          })}

          {allowAdd ? (
            <button
              type="button"
              onClick={() => onChange(normalizeClinicDay({ ...draft, shifts: addClinicShift(shifts) }))}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-primary/[0.03] text-xs font-semibold text-primary transition-colors hover:bg-primary/8"
            >
              <Plus className="size-3.5" />
              Add slot · from {formatClinicTime12(shifts[shifts.length - 1]!.closeTime)}
            </button>
          ) : null}
        </div>
      ) : null}

      {mode === "24h" ? (
        <p className="text-xs text-muted-foreground">Open all day — doctors can use any hour.</p>
      ) : null}
      {mode === "closed" ? (
        <p className="text-xs text-muted-foreground">No OPD on {label}.</p>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-destructive/20 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : mode === "hours" ? (
        <p className="text-xs text-muted-foreground">
          Open{" "}
          <span className="font-semibold text-foreground">{openTimesLabel(shifts)}</span>
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-xl px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={Boolean(error)}
          onClick={onSave}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <Check className="size-3.5" />
          Save {label}
        </button>
      </div>
    </div>
  );
}

export function ClinicHoursEditor({
  value,
  onChange,
}: {
  value: ClinicDayHours[];
  onChange: (next: ClinicDayHours[]) => void;
}) {
  const problem = clinicHoursProblem(value);
  const openCount = value.filter((row) => !row.closed).length;
  const [editingWeekday, setEditingWeekday] = useState<number | null>(null);
  const [draft, setDraft] = useState<ClinicDayHours | null>(null);
  const [savedWeekday, setSavedWeekday] = useState<number | null>(null);

  const editingLabel = useMemo(
    () => CLINIC_HOUR_DAYS.find((day) => day.weekday === editingWeekday)?.label ?? "Day",
    [editingWeekday],
  );

  function startEdit(row: ClinicDayHours) {
    setEditingWeekday(row.weekday);
    setDraft(normalizeClinicDay(row));
    setSavedWeekday(null);
  }

  function cancelEdit() {
    setEditingWeekday(null);
    setDraft(null);
  }

  function saveEdit() {
    if (draft == null || editingWeekday == null) return;
    const nextDay = normalizeClinicDay(draft);
    if (clinicDayProblem(nextDay, editingLabel)) return;
    onChange(value.map((row) => (row.weekday === editingWeekday ? nextDay : row)));
    setSavedWeekday(editingWeekday);
    setEditingWeekday(null);
    setDraft(null);
    window.setTimeout(() => {
      setSavedWeekday((current) => (current === editingWeekday ? null : current));
    }, 1800);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3.5">
        <p className="text-[15px] font-semibold tracking-tight text-foreground">
          {summarizeClinicHours(value)}
        </p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          {openCount} open · {7 - openCount} closed · AM/PM
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {CLINIC_HOUR_DAYS.map((day) => {
          const row =
            value.find((item) => item.weekday === day.weekday) ??
            normalizeClinicDay({
              weekday: day.weekday,
              closed: true,
              open24Hours: false,
              shifts: [defaultClinicShift()],
            });
          const mode = dayMode(row);
          const isEditing = editingWeekday === day.weekday && draft != null;
          const justSaved = savedWeekday === day.weekday;
          const shifts = dayShifts(row);

          return (
            <li
              key={day.weekday}
              className={cn(
                "overflow-hidden rounded-2xl border transition-shadow",
                isEditing
                  ? "border-primary/35 shadow-[0_0_0_3px_oklch(0.55_0.08_180/0.12)]"
                  : "border-border/80 bg-card",
                mode === "closed" && !isEditing && "bg-muted/25",
              )}
            >
              <div className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
                <div
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-2xl text-[11px] font-bold tracking-wide",
                    mode === "closed" && "bg-muted text-muted-foreground",
                    mode === "hours" && "bg-primary/10 text-primary",
                    mode === "24h" && "bg-emerald-500/12 text-emerald-700",
                  )}
                >
                  {day.short}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">{day.label}</p>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                        mode === "closed" && "bg-muted text-muted-foreground",
                        mode === "hours" && "bg-primary/10 text-primary",
                        mode === "24h" && "bg-emerald-500/12 text-emerald-700",
                      )}
                    >
                      {mode === "closed" ? "Closed" : mode === "24h" ? "24h" : "Open"}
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
                      {mode === "closed"
                        ? "Closed"
                        : mode === "24h"
                          ? "Open all day"
                          : openTimesLabel(shifts)}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[12px] font-medium text-primary">Editing…</p>
                  )}
                </div>

                {!isEditing ? (
                  <button
                    type="button"
                    disabled={editingWeekday != null}
                    onClick={() => startEdit(row)}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </button>
                ) : null}
              </div>

              {isEditing ? (
                <DayEditor
                  draft={draft}
                  label={day.label}
                  onChange={setDraft}
                  onCancel={cancelEdit}
                  onSave={saveEdit}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      {problem ? (
        <p
          className="rounded-xl border border-destructive/20 bg-destructive/8 px-3.5 py-2.5 text-xs font-medium text-destructive"
          role="alert"
        >
          {problem}
        </p>
      ) : (
        <p className="px-0.5 text-[11px] text-muted-foreground">
          Edit one day → Save → then Save changes below for the clinic.
        </p>
      )}
    </div>
  );
}
