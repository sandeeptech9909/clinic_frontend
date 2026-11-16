export function getClinicToday(timeZone = "Asia/Kolkata", now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  }
}

export function kolkataToday(now = new Date()): string {
  return getClinicToday("Asia/Kolkata", now);
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekdayOf(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

export function formatClinicDate(
  isoDate: string,
  _dateFormat: "DD/MM/YYYY" = "DD/MM/YYYY",
  options?: { monthName?: boolean; includeWeekday?: boolean }
): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return isoDate;

  if (options?.monthName) {
    const date = new Date(Date.UTC(year, month - 1, day));
    const locale = "en-IN";
    return new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      weekday: options.includeWeekday ? "short" : undefined,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const yyyy = String(year);

  return `${dd}/${mm}/${yyyy}`;
}

export function formatDateLabel(
  isoDate: string,
  _dateFormat: "DD/MM/YYYY" = "DD/MM/YYYY"
): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  const locale = "en-IN";
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatClinicLiveTime(date: Date, timeZone = "Asia/Kolkata"): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(date)
      .replace(/\./g, "")
      .replace(/\s*(am|pm)/i, (_, period: string) => ` ${period.toLowerCase()}`)
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }
}

export function formatClinicLiveDate(
  date: Date,
  timeZone = "Asia/Kolkata",
  _dateFormat: "DD/MM/YYYY" = "DD/MM/YYYY"
): string {
  try {
    const locale = "en-IN";
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
    })
      .format(date)
      .replace(/\./g, "")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(date);
  }
}

export function formatTimeFromMinutes(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins.toString().padStart(2, "0")} ${period}`;
}

/** Minutes from midnight in the clinic timezone (for OPD open-window checks). */
export function getClinicNowMinutes(timeZone = "Asia/Kolkata", now = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
    return hour * 60 + minute;
  } catch {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
    return hour * 60 + minute;
  }
}


/** An ISO timestamp in the clinic's clock, as DD/MM/YYYY, h:mm am/pm. */
export function formatClinicDateTime(iso: string, timeZone = "Asia/Kolkata"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Instant → short calendar date in the clinic timezone (ledger / trial labels). */
export function formatClinicInstantDate(iso: string, timeZone = "Asia/Kolkata"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  }
}
