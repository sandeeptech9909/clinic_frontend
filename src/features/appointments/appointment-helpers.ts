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
