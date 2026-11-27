"use client";

import { Input } from "@/components/ui/field";
import {
  addClinicShift,
  canAddClinicShift,
  clinicTimeFromParts,
  clinicTimeParts,
  defaultClinicShift,
  emptyClinicHoliday,
  formatClinicTime12,
  formatHolidaySummary,
  normalizeClinicHoliday,
  removeClinicShift,
  shiftOpenMin,
  timeToMinutes,
  updateClinicShift,
  type ClinicHoliday,
} from "@/lib/clinic-hours";
import { cn } from "@/lib/utils";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = [0, 15, 30, 45] as const;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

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
      className="inline-flex h-9 items-stretch overflow-hidden rounded-xl border border-border/80 bg-background shadow-sm"
      aria-label={ariaLabel}
    >
      <select
        className="h-full cursor-pointer border-0 bg-transparent pl-2.5 pr-1 text-xs font-semibold outline-none"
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
        className="h-full cursor-pointer border-0 border-l border-border/70 bg-primary/10 px-2.5 text-[11px] font-bold text-primary outline-none"
        value={parts.period}
        onChange={(event) => commit(parts.hour12, minute, event.target.value as "AM" | "PM")}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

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
    weekday: new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d))),
    day: String(d),
    month: new Intl.DateTimeFormat("en-IN", {
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d))),
  };
}

function monthLabel(y: number, m: number) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function clampHalf(shifts: ClinicHoliday["shifts"]) {
  return shifts.length > 0 ? shifts : [defaultClinicShift("09:00", "13:00")];
}

function HolidaySlotsEditor({
  row,
  onChange,
}: {
  row: ClinicHoliday;
  onChange: (next: ClinicHoliday) => void;
}) {
  const shifts = clampHalf(row.shifts);
  return (
    <div className="space-y-2">
      {shifts.map((shift, index) => {
        const openMin = shiftOpenMin(shifts, index);
        return (
          <div
            key={index}
            className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border/70 bg-background px-3 py-2.5"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-[11px] font-bold text-primary">
              {index + 1}
            </span>
            <AmPmTimeSelect
              ariaLabel={`${row.date} slot ${index + 1} opens`}
              value={shift.openTime}
              min={openMin}
              onChange={(next) =>
                onChange({
                  ...row,
                  closed: false,
                  shifts: updateClinicShift(shifts, index, "openTime", next),
                })
              }
            />
            <span className="text-xs font-medium text-muted-foreground">to</span>
            <AmPmTimeSelect
              ariaLabel={`${row.date} slot ${index + 1} closes`}
              value={shift.closeTime}
              min={shift.openTime}
              onChange={(next) =>
                onChange({
                  ...row,
                  closed: false,
                  shifts: updateClinicShift(shifts, index, "closeTime", next),
                })
              }
            />
            {index > 0 ? (
              <button
                type="button"
                aria-label={`Remove slot ${index + 1}`}
                onClick={() =>
                  onChange({
                    ...row,
                    closed: false,
                    shifts: removeClinicShift(shifts, index),
                  })
                }
                className="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        );
      })}
      {canAddClinicShift(shifts) ? (
        <button
          type="button"
          onClick={() =>
            onChange({
              ...row,
              closed: false,
              shifts: addClinicShift(shifts),
            })
          }
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/35 bg-primary/[0.03] text-xs font-semibold text-primary transition-colors hover:bg-primary/8"
        >
          <Plus className="size-3.5" />
          Add slot · from {formatClinicTime12(shifts[shifts.length - 1]!.closeTime)}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Calendar + detail panel for future holidays and custom/half days.
 */
export function ClinicHolidaysEditor({
  value,
  onChange,
  todayIso,
}: {
  value: ClinicHoliday[];
  onChange: (next: ClinicHoliday[]) => void;
  todayIso: string;
}) {
  const today = parseIso(todayIso);
  const [viewYear, setViewYear] = useState(today.y);
  const [viewMonth, setViewMonth] = useState(today.m);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, ClinicHoliday>();
    for (const row of value) map.set(row.date, row);
    return map;
  }, [value]);

  const upcoming = useMemo(
    () => value.filter((row) => row.date >= todayIso).sort((a, b) => a.date.localeCompare(b.date)),
    [value, todayIso],
  );

  const selected = selectedDate ? byDate.get(selectedDate) ?? null : null;
  const selectedIsPast = Boolean(selectedDate && selectedDate < todayIso);
  const badge = selectedDate ? formatDayBadge(selectedDate) : null;

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const leading: Array<{ iso: string | null; day: number | null }> = Array.from(
      { length: firstWeekday },
      () => ({ iso: null, day: null }),
    );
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

  function upsert(row: ClinicHoliday) {
    const next = normalizeClinicHoliday(row);
    if (!next) return;
    onChange([...value.filter((item) => item.date !== next.date), next].sort((a, b) => a.date.localeCompare(b.date)));
  }

  function remove(date: string) {
    onChange(value.filter((item) => item.date !== date));
    if (selectedDate === date) setSelectedDate(null);
  }

  function pickDate(iso: string) {
    if (iso < todayIso) return;
    setSelectedDate(iso);
  }

  function markClosed(iso: string) {
    upsert({ ...emptyClinicHoliday(iso), closed: true });
  }

  function markCustom(iso: string) {
    upsert({
      ...emptyClinicHoliday(iso),
      closed: false,
      open24Hours: false,
      shifts: [defaultClinicShift("09:00", "13:00")],
    });
  }

  function goToday() {
    setViewYear(today.y);
    setViewMonth(today.m);
    setSelectedDate(todayIso);
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(19rem,0.95fr)] lg:items-start lg:gap-5">
      {/* Calendar */}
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
            onClick={goToday}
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
              const holiday = byDate.get(cell.iso);
              const isPast = cell.iso < todayIso;
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isPast}
                  onClick={() => pickDate(cell.iso!)}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-center rounded-2xl text-[13px] font-semibold transition-all",
                    isPast && "cursor-not-allowed text-muted-foreground/30",
                    !isPast && !holiday && !isSelected && "text-foreground hover:bg-background/80",
                    isToday && !holiday && !isSelected && "bg-background shadow-sm ring-1 ring-primary/25",
                    isSelected && !holiday && "bg-primary text-primary-foreground shadow-md shadow-primary/20",
                    holiday?.closed &&
                      !isSelected &&
                      "bg-foreground text-background hover:bg-foreground/90",
                    holiday?.closed && isSelected && "bg-foreground text-background ring-2 ring-primary/50",
                    holiday &&
                      !holiday.closed &&
                      !isSelected &&
                      "bg-primary/12 text-primary hover:bg-primary/18",
                    holiday &&
                      !holiday.closed &&
                      isSelected &&
                      "bg-primary text-primary-foreground shadow-md shadow-primary/20",
                  )}
                >
                  <span>{cell.day}</span>
                  {holiday ? (
                    <span
                      className={cn(
                        "absolute bottom-1.5 h-1 w-1 rounded-full",
                        isSelected || holiday.closed
                          ? "bg-background/80"
                          : "bg-primary",
                      )}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-foreground" /> Closed holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-primary" /> Custom hours
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full ring-1 ring-primary/40" /> Today
            </span>
          </div>
        </div>
      </div>

      {/* Detail + upcoming */}
      <div className="flex flex-col gap-3.5">
        {selectedDate && !selectedIsPast && badge ? (
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="flex items-start gap-3 border-b border-border/50 bg-muted/20 px-4 py-3.5">
              <div
                className={cn(
                  "grid size-14 shrink-0 place-items-center rounded-2xl text-center",
                  selected?.closed
                    ? "bg-foreground text-background"
                    : selected
                      ? "bg-primary/12 text-primary"
                      : "bg-primary text-primary-foreground",
                )}
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                    {badge.weekday}
                  </p>
                  <p className="text-lg font-bold leading-none tracking-tight">{badge.day}</p>
                  <p className="mt-0.5 text-[10px] font-semibold opacity-80">{badge.month}</p>
                </div>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[15px] font-semibold tracking-tight text-foreground">
                  {formatDisplayDate(selectedDate)}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {selected
                    ? selected.label
                      ? `${selected.label} · ${formatHolidaySummary(selected)}`
                      : formatHolidaySummary(selected)
                    : "Choose how this day should work"}
                </p>
              </div>
              {selected ? (
                <button
                  type="button"
                  aria-label="Remove special day"
                  onClick={() => remove(selectedDate)}
                  className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              ) : null}
            </div>

            <div className="space-y-4 p-4">
              {!selected ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => markClosed(selectedDate)}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-border/80 bg-muted/20 p-3.5 text-left transition-all hover:border-foreground/30 hover:bg-muted/40"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-foreground text-background">
                      <CalendarDays className="size-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-foreground">Holiday</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                        Clinic closed all day. Bookings blocked.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => markCustom(selectedDate)}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-border/80 bg-primary/[0.04] p-3.5 text-left transition-all hover:border-primary/35 hover:bg-primary/8"
                  >
                    <span className="grid size-9 place-items-center rounded-xl bg-primary/12 text-primary">
                      <Clock3 className="size-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-foreground">Custom hours</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                        Half day or special open windows.
                      </span>
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      Label
                    </span>
                    <Input
                      className="h-10 text-sm"
                      placeholder="e.g. Diwali, Half day, Saturday camp"
                      value={selected.label}
                      maxLength={80}
                      onChange={(event) => upsert({ ...selected, label: event.target.value })}
                    />
                  </label>

                  <div>
                    <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      Day type
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={selected.closed}
                        onClick={() =>
                          upsert({
                            ...selected,
                            closed: true,
                            open24Hours: false,
                          })
                        }
                        className={cn(
                          "rounded-2xl border px-3 py-3 text-left transition-all",
                          selected.closed
                            ? "border-foreground bg-foreground text-background shadow-sm"
                            : "border-border/80 bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                        )}
                      >
                        <span className="block text-sm font-semibold">Holiday</span>
                        <span
                          className={cn(
                            "mt-0.5 block text-[11px]",
                            selected.closed ? "text-background/70" : "text-muted-foreground",
                          )}
                        >
                          Fully closed
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={!selected.closed}
                        onClick={() =>
                          upsert({
                            ...selected,
                            closed: false,
                            open24Hours: false,
                            shifts: clampHalf(selected.shifts),
                          })
                        }
                        className={cn(
                          "rounded-2xl border px-3 py-3 text-left transition-all",
                          !selected.closed
                            ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/20"
                            : "border-border/80 bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground",
                        )}
                      >
                        <span className="block text-sm font-semibold">Custom hours</span>
                        <span
                          className={cn(
                            "mt-0.5 block text-[11px]",
                            !selected.closed ? "text-primary-foreground/75" : "text-muted-foreground",
                          )}
                        >
                          Open with slots
                        </span>
                      </button>
                    </div>
                  </div>

                  {selected.closed ? (
                    <div className="rounded-2xl border border-border/70 bg-muted/25 px-3.5 py-3">
                      <p className="text-[13px] font-medium text-foreground">Clinic closed</p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">
                        No bookings on this date. Patients won&apos;t see it as available.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                        Open times
                      </span>
                      <HolidaySlotsEditor row={selected} onChange={upsert} />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-muted/15 px-5 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
              <CalendarDays className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">Pick a date on the calendar</p>
            <p className="mt-1 max-w-[16rem] text-[12px] leading-relaxed text-muted-foreground">
              Mark Diwali as closed, or set half-day / custom hours for any future day.
            </p>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Upcoming</p>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
              {upcoming.length}
            </span>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-4 py-5 text-[12px] text-muted-foreground">
              Nothing marked yet. Tap a date to add your first holiday or half day.
            </p>
          ) : (
            <ul className="divide-y divide-border/50">
              {upcoming.map((row) => {
                const itemBadge = formatDayBadge(row.date);
                return (
                  <li key={row.date}>
                    <button
                      type="button"
                      onClick={() => {
                        const { y, m } = parseIso(row.date);
                        setViewYear(y);
                        setViewMonth(m);
                        setSelectedDate(row.date);
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40",
                        selectedDate === row.date && "bg-primary/[0.06]",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-11 shrink-0 place-items-center rounded-xl text-center",
                          row.closed
                            ? "bg-foreground text-background"
                            : "bg-primary/12 text-primary",
                        )}
                      >
                        <span>
                          <span className="block text-[10px] font-bold leading-none opacity-80">
                            {itemBadge.month}
                          </span>
                          <span className="mt-0.5 block text-sm font-bold leading-none">
                            {itemBadge.day}
                          </span>
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-foreground">
                          {row.label || (row.closed ? "Holiday" : "Custom hours")}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {formatDisplayDate(row.date)} · {formatHolidaySummary(row)}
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
