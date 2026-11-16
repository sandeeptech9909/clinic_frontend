/** One open window inside a day (e.g. 09:00–13:00). */
export type ClinicShift = {
  openTime: string;
  closeTime: string;
};

/** One weekday in the clinic's Google-style hours. weekday: 0=Sun … 6=Sat. */
export type ClinicDayHours = {
  weekday: number;
  closed: boolean;
  /** Open all day — no shift gaps. */
  open24Hours: boolean;
  shifts: ClinicShift[];
};

/** Monday-first order for desk UI (Google Business Profile style). */
export const CLINIC_HOUR_DAYS = [
  { weekday: 1, label: "Monday", short: "Mon" },
  { weekday: 2, label: "Tuesday", short: "Tue" },
  { weekday: 3, label: "Wednesday", short: "Wed" },
  { weekday: 4, label: "Thursday", short: "Thu" },
  { weekday: 5, label: "Friday", short: "Fri" },
  { weekday: 6, label: "Saturday", short: "Sat" },
  { weekday: 0, label: "Sunday", short: "Sun" },
] as const;

const HHMM = /^\d{2}:\d{2}$/;
/** Max open windows per day (morning / evening / late). */
export const MAX_CLINIC_SLOTS = 3;
/** Shortest allowed open window. */
export const MIN_SLOT_MINUTES = 15;
const DAY_END_MIN = 23 * 60 + 59;
const DEFAULT_SLOT_MINUTES = 3 * 60;
const EVENING_START_MIN = 17 * 60;
const AFTERNOON_CUTOFF_MIN = 15 * 60;

export function timeToMinutes(value: string) {
  const [hours, mins] = value.split(":").map(Number);
  return (hours ?? 0) * 60 + (mins ?? 0);
}

export function minutesToTime(total: number) {
  const clamped = Math.max(0, Math.min(DAY_END_MIN, total));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/** Display HH:mm as 12-hour clock, e.g. 09:00 → 9:00 AM, 13:30 → 1:30 PM. */
export function formatClinicTime12(hhmm: string): string {
  const total = timeToMinutes(hhmm);
  const hours24 = Math.floor(total / 60) % 24;
  const mins = total % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}

export function formatClinicRange12(openTime: string, closeTime: string): string {
  return `${formatClinicTime12(openTime)} – ${formatClinicTime12(closeTime)}`;
}

/** Build HH:mm from 12-hour parts used by the desk time picker. */
export function clinicTimeFromParts(hour12: number, minute: number, period: "AM" | "PM"): string {
  const h = Math.min(12, Math.max(1, hour12));
  const m = Math.min(59, Math.max(0, minute));
  let hours24 = h % 12;
  if (period === "PM") hours24 += 12;
  return minutesToTime(hours24 * 60 + m);
}

export function clinicTimeParts(hhmm: string): { hour12: number; minute: number; period: "AM" | "PM" } {
  const total = timeToMinutes(hhmm);
  const hours24 = Math.floor(total / 60) % 24;
  const minute = total % 60;
  const period: "AM" | "PM" = hours24 >= 12 ? "PM" : "AM";
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return { hour12, minute, period };
}

function parseHhmm(value: string | null | undefined): number | null {
  if (!value || !HHMM.test(value)) return null;
  const mins = timeToMinutes(value);
  if (mins < 0 || mins > DAY_END_MIN) return null;
  return mins;
}

/** Open vs closed segments across one day — for the hours timeline UI. */
export type ClinicDaySegment = {
  kind: "open" | "closed";
  openTime: string;
  closeTime: string;
};

export function clinicDaySegments(day: ClinicDayHours): ClinicDaySegment[] {
  if (day.closed) return [{ kind: "closed", openTime: "00:00", closeTime: "23:59" }];
  if (day.open24Hours) return [{ kind: "open", openTime: "00:00", closeTime: "23:59" }];
  const shifts = dayShifts(day);
  if (shifts.length === 0) return [{ kind: "closed", openTime: "00:00", closeTime: "23:59" }];
  const segments: ClinicDaySegment[] = [];
  let cursor = 0;
  for (const shift of shifts) {
    const open = timeToMinutes(shift.openTime);
    const close = timeToMinutes(shift.closeTime);
    if (open > cursor) {
      segments.push({ kind: "closed", openTime: minutesToTime(cursor), closeTime: shift.openTime });
    }
    if (close > open) {
      segments.push({ kind: "open", openTime: shift.openTime, closeTime: shift.closeTime });
      cursor = close;
    }
  }
  if (cursor < DAY_END_MIN) {
    segments.push({ kind: "closed", openTime: minutesToTime(cursor), closeTime: "23:59" });
  }
  return segments;
}

/** Single-day validation while editing (before saving that day). */
export function clinicDayProblem(day: ClinicDayHours, label = "Day"): string | null {
  if (day.closed || day.open24Hours) return null;
  const shifts = dayShifts(day);
  if (shifts.length === 0) return `${label}: add at least one open slot, or mark 24 hours.`;
  if (shifts.length > MAX_CLINIC_SLOTS) return `${label}: at most ${MAX_CLINIC_SLOTS} slots.`;
  for (let index = 0; index < shifts.length; index += 1) {
    const shift = shifts[index]!;
    const open = parseHhmm(shift.openTime);
    const close = parseHhmm(shift.closeTime);
    if (open == null || close == null) return `${label}: enter a valid open and close time.`;
    if (close - open < MIN_SLOT_MINUTES) {
      return `${label}: Slot ${index + 1} must be at least ${MIN_SLOT_MINUTES} minutes.`;
    }
    if (index > 0) {
      const prevClose = parseHhmm(shifts[index - 1]!.closeTime);
      if (prevClose == null) return `${label}: enter a valid open and close time.`;
      if (open < prevClose) {
        return `${label}: Slot ${index + 1} overlaps Slot ${index}. Start at ${formatClinicTime12(shifts[index - 1]!.closeTime)} or later.`;
      }
    }
  }
  return null;
}

export function defaultClinicShift(openTime = "09:00", closeTime = "21:00"): ClinicShift {
  return { openTime, closeTime };
}

export function dayShifts(day: ClinicDayHours): ClinicShift[] {
  if (day.closed) return [];
  if (day.open24Hours) return [{ openTime: "00:00", closeTime: "23:59" }];
  return day.shifts.length > 0 ? day.shifts : [];
}

export function defaultClinicWeeklyHours(
  openTime = "09:00",
  closeTime = "21:00",
): ClinicDayHours[] {
  return CLINIC_HOUR_DAYS.map(({ weekday }) => ({
    weekday,
    // Sunday off by default — owner can turn it on, Google-style.
    closed: weekday === 0,
    open24Hours: false,
    shifts: [{ openTime, closeTime }],
  }));
}

type RawClinicDay = {
  weekday: number;
  closed?: boolean;
  open24Hours?: boolean;
  openTime?: string;
  closeTime?: string;
  shifts?: Array<{ openTime?: string; closeTime?: string }>;
};

function normalizeShifts(
  raw: RawClinicDay,
  fallbackOpen: string,
  fallbackClose: string,
): ClinicShift[] {
  if (Array.isArray(raw.shifts) && raw.shifts.length > 0) {
    return raw.shifts.map((shift) => ({
      openTime: HHMM.test(shift.openTime ?? "") ? shift.openTime! : fallbackOpen,
      closeTime: HHMM.test(shift.closeTime ?? "") ? shift.closeTime! : fallbackClose,
    }));
  }
  return [
    {
      openTime: HHMM.test(raw.openTime ?? "") ? raw.openTime! : fallbackOpen,
      closeTime: HHMM.test(raw.closeTime ?? "") ? raw.closeTime! : fallbackClose,
    },
  ];
}

/**
 * Canonical day shape: closed / 24h / ordered non-overlapping slots.
 * Call this after every edit and before save.
 */
export function normalizeClinicDay(day: ClinicDayHours): ClinicDayHours {
  if (day.closed) {
    return {
      weekday: day.weekday,
      closed: true,
      open24Hours: false,
      shifts: day.shifts.length > 0 ? day.shifts.map((s) => ({ ...s })) : [defaultClinicShift()],
    };
  }
  if (day.open24Hours) {
    return {
      weekday: day.weekday,
      closed: false,
      open24Hours: true,
      shifts: [{ openTime: "00:00", closeTime: "23:59" }],
    };
  }
  return {
    weekday: day.weekday,
    closed: false,
    open24Hours: false,
    shifts: clampClinicShifts(day.shifts),
  };
}

export function normalizeClinicWeeklyHours(
  rows: RawClinicDay[] | null | undefined,
  fallbackOpen = "09:00",
  fallbackClose = "21:00",
): ClinicDayHours[] {
  const byDay = new Map<number, ClinicDayHours>();
  for (const row of rows ?? []) {
    if (row.weekday < 0 || row.weekday > 6) continue;
    const open24Hours = Boolean(row.open24Hours);
    byDay.set(
      row.weekday,
      normalizeClinicDay({
        weekday: row.weekday,
        closed: Boolean(row.closed),
        open24Hours,
        shifts: open24Hours
          ? [{ openTime: "00:00", closeTime: "23:59" }]
          : normalizeShifts(row, fallbackOpen, fallbackClose),
      }),
    );
  }
  return CLINIC_HOUR_DAYS.map(({ weekday }) => {
    const existing = byDay.get(weekday);
    if (existing) return existing;
    return normalizeClinicDay({
      weekday,
      closed: weekday === 0,
      open24Hours: false,
      shifts: [{ openTime: fallbackOpen, closeTime: fallbackClose }],
    });
  });
}

/** Earliest open / latest close across open days — used as the broad doctor clamp. */
export function clinicHoursWindow(rows: ClinicDayHours[]): { openTime: string; closeTime: string } {
  const openDays = rows.filter((row) => !row.closed);
  if (openDays.length === 0) return { openTime: "09:00", closeTime: "21:00" };
  if (openDays.some((day) => day.open24Hours)) return { openTime: "00:00", closeTime: "23:59" };
  let openTime = "23:59";
  let closeTime = "00:00";
  for (const day of openDays) {
    for (const shift of dayShifts(day)) {
      if (timeToMinutes(shift.openTime) < timeToMinutes(openTime)) openTime = shift.openTime;
      if (timeToMinutes(shift.closeTime) > timeToMinutes(closeTime)) closeTime = shift.closeTime;
    }
  }
  if (timeToMinutes(closeTime) <= timeToMinutes(openTime)) {
    return { openTime: "09:00", closeTime: "21:00" };
  }
  return { openTime, closeTime };
}

export function clinicDayHours(
  rows: ClinicDayHours[],
  weekday: number,
): ClinicDayHours | null {
  return rows.find((row) => row.weekday === weekday) ?? null;
}

/** True when a doctor range sits fully inside one clinic shift (or 24h day). */
export function clinicDayContainsRange(day: ClinicDayHours, start: string, end: string): boolean {
  if (day.closed) return false;
  if (day.open24Hours) return true;
  const startMin = timeToMinutes(start);
  const endMin = timeToMinutes(end);
  if (endMin <= startMin) return false;
  return dayShifts(day).some(
    (shift) => startMin >= timeToMinutes(shift.openTime) && endMin <= timeToMinutes(shift.closeTime),
  );
}

export function clinicHoursProblem(rows: ClinicDayHours[]): string | null {
  const openDays = rows.filter((row) => !row.closed);
  if (openDays.length === 0) return "Turn on at least one working day.";
  for (const day of openDays) {
    const label = CLINIC_HOUR_DAYS.find((item) => item.weekday === day.weekday)?.label ?? "Day";
    const issue = clinicDayProblem(day, label);
    if (issue) return issue;
  }
  return null;
}

/** Earliest open time allowed for a slot (previous slot's close, or midnight). */
export function shiftOpenMin(shifts: ClinicShift[], index: number): string {
  if (index <= 0) return "00:00";
  return shifts[index - 1]?.closeTime || "00:00";
}

/**
 * Keep slots ordered and non-overlapping.
 * If an earlier slot grows into a later one, the later slot is pushed forward
 * and keeps its duration when possible (never dropped silently mid-day unless no room).
 */
export function clampClinicShifts(shifts: ClinicShift[]): ClinicShift[] {
  const next: ClinicShift[] = [];
  for (const raw of shifts.slice(0, MAX_CLINIC_SLOTS)) {
    const floor = next.length === 0 ? 0 : timeToMinutes(next[next.length - 1]!.closeTime);
    if (DAY_END_MIN - floor < MIN_SLOT_MINUTES) break;

    let open = parseHhmm(raw.openTime);
    let close = parseHhmm(raw.closeTime);
    if (open == null) open = Math.max(floor, 9 * 60);
    if (close == null) close = open + DEFAULT_SLOT_MINUTES;

    const wantedDuration = Math.max(MIN_SLOT_MINUTES, close - open);

    if (open < floor) {
      open = floor;
      close = open + wantedDuration;
    }
    if (close <= open) close = open + MIN_SLOT_MINUTES;
    if (close > DAY_END_MIN) close = DAY_END_MIN;

    if (close - open < MIN_SLOT_MINUTES) {
      open = Math.min(open, DAY_END_MIN - MIN_SLOT_MINUTES);
      if (open < floor) open = floor;
      close = Math.min(open + wantedDuration, DAY_END_MIN);
      if (close - open < MIN_SLOT_MINUTES) break;
    }

    next.push({ openTime: minutesToTime(open), closeTime: minutesToTime(close) });
  }
  return next.length > 0 ? next : [defaultClinicShift()];
}

/** Patch one slot field, then re-normalize the whole chain. */
export function updateClinicShift(
  shifts: ClinicShift[],
  index: number,
  field: "openTime" | "closeTime",
  value: string,
): ClinicShift[] {
  if (index < 0 || index >= shifts.length) return clampClinicShifts(shifts);
  return clampClinicShifts(
    shifts.map((shift, at) => (at === index ? { ...shift, [field]: value } : shift)),
  );
}

/** True when there is still room after the last slot for another window. */
export function canAddClinicShift(shifts: ClinicShift[]): boolean {
  if (shifts.length >= MAX_CLINIC_SLOTS) return false;
  const last = shifts[shifts.length - 1];
  if (!last) return true;
  return DAY_END_MIN - timeToMinutes(last.closeTime) >= MIN_SLOT_MINUTES;
}

/**
 * Next slot never overlaps the previous one.
 * If the previous slot ended by mid-afternoon, prefer a 5 PM evening start.
 */
export function suggestNextShift(shifts: ClinicShift[]): ClinicShift | null {
  if (!canAddClinicShift(shifts)) return null;
  const last = shifts[shifts.length - 1];
  if (!last) return defaultClinicShift();

  const lastClose = timeToMinutes(last.closeTime);
  let open = lastClose;
  if (lastClose <= AFTERNOON_CUTOFF_MIN && EVENING_START_MIN >= lastClose) {
    open = EVENING_START_MIN;
  }

  const close = Math.min(open + DEFAULT_SLOT_MINUTES, DAY_END_MIN);
  if (close - open < MIN_SLOT_MINUTES) return null;
  return { openTime: minutesToTime(open), closeTime: minutesToTime(close) };
}

export function addClinicShift(shifts: ClinicShift[]): ClinicShift[] {
  const next = suggestNextShift(shifts);
  if (!next) return clampClinicShifts(shifts);
  return clampClinicShifts([...shifts, next]);
}

export function removeClinicShift(shifts: ClinicShift[], index: number): ClinicShift[] {
  if (index <= 0 || shifts.length <= 1) return clampClinicShifts(shifts);
  return clampClinicShifts(shifts.filter((_, at) => at !== index));
}

export function summarizeClinicHours(rows: ClinicDayHours[]): string {
  const open = rows.filter((row) => !row.closed);
  if (open.length === 0) return "Closed all week";
  if (open.every((day) => day.open24Hours) && open.length === 7) return "Open 24 hours daily";
  if (open.some((day) => day.open24Hours)) {
    return `${open.length} open day${open.length === 1 ? "" : "s"} (incl. 24h)`;
  }
  const first = dayShifts(open[0]!)[0];
  if (!first) return `${open.length} open day${open.length === 1 ? "" : "s"}`;
  const sameSimple = open.every((day) => {
    const shifts = dayShifts(day);
    return (
      shifts.length === 1 &&
      shifts[0]!.openTime === first.openTime &&
      shifts[0]!.closeTime === first.closeTime
    );
  });
  if (sameSimple && open.length === 7) {
    return `Open daily ${formatClinicRange12(first.openTime, first.closeTime)}`;
  }
  if (sameSimple) {
    const labels = open
      .map((row) => CLINIC_HOUR_DAYS.find((d) => d.weekday === row.weekday)?.short)
      .filter(Boolean)
      .join(", ");
    return `${labels} ${formatClinicRange12(first.openTime, first.closeTime)}`;
  }
  return `${open.length} open day${open.length === 1 ? "" : "s"} · split shifts OK`;
}

/** Payload shape stored / sent to the API (includes legacy open/close for older clients). */
export function serializeClinicWeeklyHours(rows: ClinicDayHours[]) {
  return rows.map((day) => {
    const normalized = normalizeClinicDay(day);
    const shifts = normalized.open24Hours
      ? [{ openTime: "00:00", closeTime: "23:59" }]
      : normalized.closed
        ? normalized.shifts.length > 0
          ? normalized.shifts
          : [defaultClinicShift()]
        : normalized.shifts;
    return {
      weekday: normalized.weekday,
      closed: normalized.closed,
      open24Hours: normalized.open24Hours,
      shifts,
      openTime: shifts[0]!.openTime,
      closeTime: shifts[shifts.length - 1]!.closeTime,
    };
  });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** One-off date: full holiday, or custom/half-day hours that override the weekly schedule. */
export type ClinicHoliday = {
  date: string;
  closed: boolean;
  open24Hours: boolean;
  shifts: ClinicShift[];
  label: string;
};

export function emptyClinicHoliday(date: string): ClinicHoliday {
  return {
    date,
    closed: true,
    open24Hours: false,
    shifts: [defaultClinicShift("09:00", "13:00")],
    label: "",
  };
}

export function normalizeClinicHoliday(raw: Partial<ClinicHoliday> & { date?: string }): ClinicHoliday | null {
  const date = (raw.date ?? "").trim();
  if (!ISO_DATE.test(date)) return null;
  const label = (raw.label ?? "").trim().slice(0, 80);
  if (raw.closed) {
    return {
      date,
      closed: true,
      open24Hours: false,
      shifts: clampClinicShifts(raw.shifts?.length ? raw.shifts : [defaultClinicShift("09:00", "13:00")]),
      label,
    };
  }
  if (raw.open24Hours) {
    return {
      date,
      closed: false,
      open24Hours: true,
      shifts: [{ openTime: "00:00", closeTime: "23:59" }],
      label,
    };
  }
  return {
    date,
    closed: false,
    open24Hours: false,
    shifts: clampClinicShifts(raw.shifts?.length ? raw.shifts : [defaultClinicShift("09:00", "13:00")]),
    label,
  };
}

export function normalizeClinicHolidays(rows: Array<Partial<ClinicHoliday>> | null | undefined): ClinicHoliday[] {
  const byDate = new Map<string, ClinicHoliday>();
  for (const row of rows ?? []) {
    const next = normalizeClinicHoliday(row);
    if (!next) continue;
    byDate.set(next.date, next);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function serializeClinicHolidays(rows: ClinicHoliday[], todayIso?: string) {
  const normalized = normalizeClinicHolidays(rows);
  const keep = todayIso ? normalized.filter((row) => row.date >= todayIso) : normalized;
  return keep.map((row) => ({
    date: row.date,
    closed: row.closed,
    open24Hours: row.open24Hours,
    shifts: row.shifts,
    openTime: row.shifts[0]?.openTime ?? "09:00",
    closeTime: row.shifts[row.shifts.length - 1]?.closeTime ?? "13:00",
    label: row.label || undefined,
  }));
}

export function clinicHolidayProblem(rows: ClinicHoliday[], todayIso: string): string | null {
  // Past dates are dropped on serialize/save — never block saving because yesterday's holiday is still in state.
  const normalized = normalizeClinicHolidays(rows).filter((row) => row.date >= todayIso);
  for (const row of normalized) {
    if (row.closed) continue;
    const asDay: ClinicDayHours = {
      weekday: 0,
      closed: false,
      open24Hours: row.open24Hours,
      shifts: row.shifts,
    };
    const issue = clinicDayProblem(asDay, row.label || row.date);
    if (issue) return issue;
  }
  return null;
}

export function holidayForDate(
  holidays: ClinicHoliday[] | null | undefined,
  isoDate: string,
): ClinicHoliday | null {
  return normalizeClinicHolidays(holidays).find((row) => row.date === isoDate) ?? null;
}

/** Weekly hours, overridden by a holiday/custom day when present. */
export function effectiveClinicDayForDate(
  weekly: ClinicDayHours[],
  holidays: ClinicHoliday[] | null | undefined,
  isoDate: string,
): ClinicDayHours {
  const holiday = holidayForDate(holidays, isoDate);
  const [y, m, d] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  if (holiday) {
    return normalizeClinicDay({
      weekday,
      closed: holiday.closed,
      open24Hours: holiday.open24Hours,
      shifts: holiday.shifts,
    });
  }
  const weeklyDay = weekly.find((row) => row.weekday === weekday);
  return normalizeClinicDay(
    weeklyDay ?? {
      weekday,
      closed: true,
      open24Hours: false,
      shifts: [defaultClinicShift()],
    },
  );
}

export function formatHolidaySummary(row: ClinicHoliday): string {
  if (row.closed) return "Closed (holiday)";
  if (row.open24Hours) return "Open 24 hours";
  return row.shifts.map((s) => formatClinicRange12(s.openTime, s.closeTime)).join(" · ");
}

/** True when the clinic is fully closed that calendar date (weekly closed or holiday closed). */
export function isClinicClosedOnDate(
  weekly: ClinicDayHours[] | null | undefined,
  holidays: Array<Partial<ClinicHoliday> & { date?: string }> | null | undefined,
  isoDate: string,
  fallbackOpen = "09:00",
  fallbackClose = "21:00",
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const day = effectiveClinicDayForDate(
    normalizeClinicWeeklyHours(weekly, fallbackOpen, fallbackClose),
    normalizeClinicHolidays(holidays),
    isoDate,
  );
  return day.closed;
}

/**
 * Clip doctor OPD windows to the clinic's effective day (weekly or holiday half-day).
 * Keeps appointment slots inside clinic open hours on custom / half days.
 */
export function clampRangesToClinicDay(
  ranges: Array<{ startMin: number; endMin: number }>,
  day: ClinicDayHours,
): Array<{ startMin: number; endMin: number }> {
  const valid = ranges.filter((row) => row.endMin > row.startMin);
  if (day.closed || valid.length === 0) return [];
  if (day.open24Hours) return valid.map((row) => ({ startMin: row.startMin, endMin: row.endMin }));
  const windows = dayShifts(day)
    .map((shift) => ({
      startMin: timeToMinutes(shift.openTime),
      endMin: timeToMinutes(shift.closeTime),
    }))
    .filter((row) => row.endMin > row.startMin);
  if (windows.length === 0) return [];
  const clipped: Array<{ startMin: number; endMin: number }> = [];
  for (const range of valid) {
    for (const window of windows) {
      const startMin = Math.max(range.startMin, window.startMin);
      const endMin = Math.min(range.endMin, window.endMin);
      if (endMin > startMin) clipped.push({ startMin, endMin });
    }
  }
  return clipped.sort((a, b) => a.startMin - b.startMin);
}
