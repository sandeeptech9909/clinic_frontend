"use client";

import { Select } from "@/components/ui/select";
import { sessionQuery } from "@/api/auth/auth.api";
import { doctorShiftRangesOnDate, type Doctor } from "@/api/doctors/doctors.api";
import { appointmentsQuery, bookAppointment, doctorAvailableDaysQuery, rescheduleAppointment, type AppointmentItem } from "@/api/appointments/appointments.api";
import { patientDetailQuery, revealPatient } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  clampRangesToClinicDay,
  effectiveClinicDayForDate,
  isClinicClosedOnDate,
  normalizeClinicHolidays,
  normalizeClinicWeeklyHours,
} from "@/lib/clinic-hours";
import { getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  TIME_OPTIONS,
  doctorSlotStartOptions,
  formatMinutesToTime,
  parseSlotRange,
  parseTimeMinutes,
  visitLogLine,
} from "../appointment-helpers";

// ------------------------------------------------------------------------------------------------
// MODAL 2: Reschedule / Next Appointment Modal
// ------------------------------------------------------------------------------------------------
export function RescheduleAppointmentModal({
  appointment,
  doctors,
  onClose,
  onSuccess,
  bookNext = false,
}: {
  appointment: AppointmentItem;
  doctors: Doctor[];
  onClose: () => void;
  onSuccess: (newDate: string, mode: "reschedule" | "next") => void;
  /** Book a further visit and keep this one, even while it is still booked. */
  bookNext?: boolean;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const isNextVisit = bookNext || appointment.status === "done";
  const priorSlot = appointment.timeSlot ? parseSlotRange(appointment.timeSlot) : null;
  const [newDate, setNewDate] = useState(today);
  const doctor = useMemo(
    () => doctors.find((row) => row.id === appointment.doctorId),
    [doctors, appointment.doctorId],
  );
  const slotMinutes = doctor?.avgConsultMinutes || 15;
  const [startTime, setStartTime] = useState(
    priorSlot ? formatMinutesToTime(priorSlot[0]) : "10:00 AM",
  );
  const [endTime, setEndTime] = useState(
    priorSlot ? formatMinutesToTime(priorSlot[0] + slotMinutes) : formatMinutesToTime(10 * 60 + slotMinutes),
  );
  const [error, setError] = useState<string | null>(null);
  const closedVisit =
    appointment.status === "cancelled" || appointment.status === "rescheduled";
  const clinicClosed = useMemo(
    () =>
      isClinicClosedOnDate(
        clinic?.clinicWeeklyHours,
        clinic?.clinicHolidays,
        newDate,
        clinic?.clinicOpenTime || "09:00",
        clinic?.clinicCloseTime || "21:00",
      ),
    [clinic, newDate],
  );
  const doctorShifts = useMemo(
    () => (doctor ? doctorShiftRangesOnDate(doctor, newDate) : []),
    [doctor, newDate],
  );
  const clinicDay = useMemo(
    () =>
      effectiveClinicDayForDate(
        normalizeClinicWeeklyHours(
          clinic?.clinicWeeklyHours,
          clinic?.clinicOpenTime || "09:00",
          clinic?.clinicCloseTime || "21:00",
        ),
        normalizeClinicHolidays(clinic?.clinicHolidays),
        newDate,
      ),
    [clinic, newDate],
  );
  const bookableShifts = useMemo(
    () => (clinicClosed ? [] : clampRangesToClinicDay(doctorShifts, clinicDay)),
    [clinicClosed, doctorShifts, clinicDay],
  );
  const startOptions = useMemo(
    () => doctorSlotStartOptions(bookableShifts, slotMinutes, TIME_OPTIONS),
    [bookableShifts, slotMinutes],
  );

  useEffect(() => {
    if (startOptions.length === 0) return;
    const nextStart = startOptions.includes(startTime) ? startTime : startOptions[0]!;
    if (nextStart !== startTime) setStartTime(nextStart);
    const start = parseTimeMinutes(nextStart) ?? 0;
    setEndTime(formatMinutesToTime(start + slotMinutes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newDate, slotMinutes, startOptions.join("|")]);

  const availableSlots = useQuery(doctorAvailableDaysQuery(appointment.doctorId));
  const history = useQuery(patientDetailQuery(appointment.patientId));
  const dayAppointments = useQuery({
    ...appointmentsQuery({ doctorId: appointment.doctorId, visitDate: newDate }),
    enabled: Boolean(appointment.doctorId && newDate),
  });

  const startMin = useMemo(() => parseTimeMinutes(startTime) ?? 600, [startTime]);
  const endMin = useMemo(() => parseTimeMinutes(endTime) ?? 615, [endTime]);
  const durationMins = Math.max(0, endMin - startMin);
  const finalTimeSlot = `${startTime} - ${endTime}`;

  const conflictInfo = useMemo(() => {
    if (!startTime || !endTime || endMin <= startMin) return null;
    const rows = dayAppointments.data ?? [];
    for (const appt of rows) {
      if (
        appt.id === appointment.id ||
        appt.status === "cancelled" ||
        appt.status === "rescheduled" ||
        appt.status === "no_show" ||
        !appt.timeSlot
      ) {
        continue;
      }
      const apptRange = parseSlotRange(appt.timeSlot);
      if (!apptRange) continue;
      if (startMin < apptRange[1] && endMin > apptRange[0]) {
        return {
          timeSlot: appt.timeSlot,
          tokenNo: appt.tokenNo,
          patientName: appt.patientName,
        };
      }
    }
    return null;
  }, [appointment.id, dayAppointments.data, endMin, endTime, startMin, startTime]);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      if (closedVisit) {
        throw new Error("This visit is closed and cannot be moved. Book a new appointment instead.");
      }
      if (!newDate) throw new Error("Please select a valid date");
      if (newDate < today) throw new Error("Choose today or a future date");
      if (clinicClosed) throw new Error("Clinic is closed on that date. All doctors are unavailable.");
      if (startOptions.length === 0) {
        throw new Error("No appointment slot fits this doctor's hours for that date.");
      }
      if (endMin <= startMin) throw new Error("End time must be after start time");
      if (conflictInfo) {
        throw new Error(
          `Slot overlaps ${conflictInfo.timeSlot} (${conflictInfo.patientName} · Token #${conflictInfo.tokenNo}). Pick another time.`,
        );
      }

      if (isNextVisit) {
        // Completed visits stay on record — book a fresh next appointment with a chosen slot.
        const revealed = await revealPatient(appointment.patientId);
        const phone = revealed.phone.replace(/\D/g, "");
        if (phone.length < 10) {
          throw new Error("Could not load patient phone to book the next visit.");
        }
        const nameParts = appointment.patientName.trim().split(/\s+/);
        const firstName =
          appointment.patientFirstName?.trim() || nameParts[0] || appointment.patientName;
        const lastName =
          appointment.patientLastName?.trim() ||
          (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
        await bookAppointment({
          doctorId: appointment.doctorId,
          patientId: appointment.patientId,
          visitDate: newDate,
          firstName,
          lastName,
          gender: appointment.patientGender ?? null,
          phone,
          age: appointment.patientAge ?? null,
          source: "web",
          consent: true,
          timeSlot: finalTimeSlot,
        });
        return { date: newDate, mode: "next" as const };
      }

      await rescheduleAppointment(appointment.id, newDate, finalTimeSlot);
      return { date: newDate, mode: "reschedule" as const };
    },
    onSuccess: (result) => {
      onSuccess(result.date, result.mode);
    },
    onError: (err: any) => {
      setError(
        err?.message ||
          (isNextVisit
            ? "Failed to book next appointment. Doctor may be unavailable."
            : "Failed to reschedule. Doctor may be unavailable."),
      );
    },
  });

  const canSubmit =
    !closedVisit &&
    !clinicClosed &&
    !mutation.isPending &&
    endMin > startMin &&
    !conflictInfo &&
    startOptions.length > 0 &&
    Boolean(newDate);

  return (
    <Modal
      open={true}
      title={isNextVisit ? "Book Next Appointment" : "Reschedule Appointment"}
      description={
        isNextVisit
          ? `Schedule the next visit for "${appointment.patientName}" with ${appointment.doctorName}. The completed visit stays on record.`
          : `Move appointment for "${appointment.patientName}" with ${appointment.doctorName}.`
      }
      onClose={onClose}
      size="md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4 mt-2"
      >
        {error && (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 flex items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-foreground text-sm">{appointment.patientName}</p>
            <p className="text-muted-foreground mt-0.5">
              Token #{appointment.tokenNo} · {appointment.visitDate} ·{" "}
              <span className="capitalize">{appointment.status.replaceAll("_", " ")}</span>
              {appointment.timeSlot ? ` · ${appointment.timeSlot}` : ""}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-1 text-[11px] font-bold text-primary">
            {appointment.doctorName}
          </span>
        </div>

        {appointment.status === "no_show" ? (
          <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            This visit was marked no-show. Confirming moves the patient to a new date with a fresh token.
          </p>
        ) : null}

        {isNextVisit ? (
          <p className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
            This visit is already done. Booking a next appointment keeps the completed visit on the patient history
            and issues a new token for the selected date.
          </p>
        ) : null}

        {closedVisit ? (
          <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            This visit is closed and cannot be moved.
          </p>
        ) : null}

        {history.data && history.data.visits.length > 0 && (
          <div className="max-h-36 overflow-auto rounded-2xl border border-border/70">
            {history.data.visits.slice(0, 6).map((visit, index) => (
              <div key={`${visit.visitDate}-${visit.tokenNo}-${index}`} className="flex items-start justify-between gap-3 border-b border-border/50 px-3 py-2 text-xs last:border-0">
                <div>
                  <p className="font-semibold text-foreground">{visit.visitDate} · #{visit.tokenNo}</p>
                  <p className="text-[10px] text-muted-foreground">{visitLogLine(visit) || visit.doctorName}</p>
                </div>
                <span className="capitalize text-muted-foreground">{visit.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-foreground mb-1 block">
            {isNextVisit ? "Next visit date *" : "Select new visit date *"}
          </label>
          <input
            type="date"
            required
            min={today}
            aria-label={isNextVisit ? "Next visit date" : "New visit date"}
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="field h-10 text-sm bg-card"
          />
        </div>

        {availableSlots.data && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {availableSlots.data.slice(0, 5).map((s) => (
              <button
                key={s.date}
                type="button"
                onClick={() => setNewDate(s.date)}
                className={cn(
                  "px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1",
                  s.date === newDate
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border/80 bg-card hover:bg-muted text-muted-foreground",
                )}
              >
                <span>{s.date}</span>
                <span className="text-[10px] opacity-80">({s.remaining} left)</span>
              </button>
            ))}
          </div>
        )}

        {clinicClosed ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>Clinic is closed on this date — pick another day.</span>
          </div>
        ) : null}

        <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-primary" />
              <span className="text-xs font-semibold text-foreground">Appointment slot *</span>
            </div>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
              {slotMinutes} min / visit
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">Start</span>
              <Select
                value={startOptions.includes(startTime) ? startTime : startOptions[0] || ""}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartTime(nextStart);
                  const nextStartMin = parseTimeMinutes(nextStart) ?? 600;
                  setEndTime(formatMinutesToTime(nextStartMin + slotMinutes));
                }}
                disabled={startOptions.length === 0}
                className="h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="Start time"
              >
                {startOptions.map((time) => (
                  <option key={`reschedule-start-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </Select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">
                End ({slotMinutes} min slot)
              </span>
              <div className="flex h-10 items-center rounded-xl border border-border/80 bg-background px-3 font-mono text-xs font-semibold text-foreground">
                {endTime}
              </div>
            </label>
          </div>

          {endMin <= startMin ? (
            <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="size-4 shrink-0 text-warning" />
              <span>End time must be after start time.</span>
            </div>
          ) : conflictInfo ? (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                Slot overlaps <strong>{conflictInfo.timeSlot}</strong> ({conflictInfo.patientName} · Token #
                {conflictInfo.tokenNo}). Pick another time.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                <span>
                  Available · <strong>{startTime} – {endTime}</strong> · {durationMins} mins
                </span>
              </div>
              <span className="rounded-md bg-success/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
                Free slot
              </span>
            </div>
          )}
        </section>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            {isNextVisit ? "Not now" : "Keep Existing Date"}
          </Button>
          <Button
            type="submit"
            disabled={!canSubmit}
            loading={mutation.isPending}
            loadingText={isNextVisit ? "Booking…" : "Rescheduling…"}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            {isNextVisit ? "Book Next Appointment" : "Confirm New Date"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
