import { bookingSourceLabel } from "@/lib/booking-source";
import { type PatientVisit } from "@/api/patients/patients.api";

export type StatusFilter = "all" | "booked" | "arrived" | "in_consultation" | "done" | "no_show" | "cancelled";

export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ------------------------------------------------------------------------------------------------
// TIME HELPERS & SLOTS FOR START-TO-END APPOINTMENT BOOKING
// ------------------------------------------------------------------------------------------------
export const TIME_OPTIONS = [
  "08:00 AM", "08:15 AM", "08:30 AM", "08:45 AM",
  "09:00 AM", "09:15 AM", "09:30 AM", "09:45 AM",
  "10:00 AM", "10:15 AM", "10:30 AM", "10:45 AM",
  "11:00 AM", "11:15 AM", "11:30 AM", "11:45 AM",
  "12:00 PM", "12:15 PM", "12:30 PM", "12:45 PM",
  "01:00 PM", "01:15 PM", "01:30 PM", "01:45 PM",
  "02:00 PM", "02:15 PM", "02:30 PM", "02:45 PM",
  "03:00 PM", "03:15 PM", "03:30 PM", "03:45 PM",
  "04:00 PM", "04:15 PM", "04:30 PM", "04:45 PM",
  "05:00 PM", "05:15 PM", "05:30 PM", "05:45 PM",
  "06:00 PM", "06:15 PM", "06:30 PM", "06:45 PM",
  "07:00 PM", "07:15 PM", "07:30 PM", "07:45 PM",
  "08:00 PM", "08:15 PM", "08:30 PM", "08:45 PM",
  "09:00 PM",
];

export function parseTimeMinutes(str: string): number | null {
  if (!str) return null;
  const match = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3]?.toUpperCase();
  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const m = totalMinutes % 60;
  let h = Math.floor(totalMinutes / 60) % 24;
  const period = h >= 12 ? "PM" : "AM";
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  const hh = h < 10 ? `0${h}` : `${h}`;
  const mm = m < 10 ? `0${m}` : `${m}`;
  return `${hh}:${mm} ${period}`;
}

export function parseSlotRange(slotStr: string): [number, number] | null {
  if (!slotStr) return null;
  const parts = slotStr.split("-").map((s) => s.trim());
  if (parts.length >= 2) {
    const start = parseTimeMinutes(parts[0]);
    const end = parseTimeMinutes(parts[1]);
    if (start !== null && end !== null) return [start, end];
  }
  const single = parseTimeMinutes(parts[0]);
  if (single !== null) return [single, single + 15];
  return null;
}

/** Start times that fit inside doctor shifts for a given appointment length. */
export function doctorSlotStartOptions(
  shiftRanges: Array<{ startMin: number; endMin: number }>,
  slotMinutes: number,
  timeOptions: string[] = TIME_OPTIONS,
): string[] {
  const duration = Math.max(5, slotMinutes || 15);
  if (shiftRanges.length === 0) return [];
  return timeOptions.filter((label) => {
    const start = parseTimeMinutes(label);
    if (start == null) return false;
    const end = start + duration;
    return shiftRanges.some((shift) => start >= shift.startMin && end <= shift.endMin);
  });
}

/** Minutes after midnight on the clinic's clock. */
export function clinicMinutesNow(timeZone: string, now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  return Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value ?? 0);
}

/** Today: only start times still ahead. Any other day keeps every start time. */
export function upcomingStartOptions(options: string[], visitDate: string, today: string, nowMinutes: number) {
  if (visitDate !== today) return options;
  return options.filter((label) => (parseTimeMinutes(label) ?? 0) > nowMinutes);
}

export function visitLogLine(visit: PatientVisit) {
  const bits = [
    visit.timeSlot || null,
    bookingSourceLabel(visit.source, (visit as { online?: boolean }).online),
    visit.paymentStatus || null,
    visit.consultationFee != null ? `₹${visit.consultationFee}` : null,
  ].filter(Boolean);
  const moved = visit.rescheduledToDate
    ? `Moved to ${visit.rescheduledToDate}${visit.rescheduledToToken ? ` · #${visit.rescheduledToToken}` : ""}`
    : visit.rescheduledFromDate
      ? `Moved from ${visit.rescheduledFromDate}${visit.rescheduledFromToken ? ` · #${visit.rescheduledFromToken}` : ""}`
      : null;
  return [moved, bits.join(" · ")].filter(Boolean).join(" · ");
}

export function canRescheduleAppointment(status: string) {
  // Done visits use "Next appointment" (new booking). Do not move/cancel a completed visit.
  return status === "booked" || status === "arrived" || status === "in_consultation" || status === "no_show";
}

/** A next visit can be booked from any live or finished visit; the current one stays as it is. */
export function canBookNextAppointment(status: string) {
  return status === "done" || status === "booked" || status === "arrived" || status === "in_consultation";
}
