"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { type Doctor } from "@/api/doctors/doctors.api";
import { bookAppointment, rescheduleAppointment, type AppointmentItem } from "@/api/appointments/appointments.api";
import { patientDetailQuery, revealPatient } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { getClinicToday } from "@/lib/dates";
import { deskPaidOnVisit, onlineMoneyOnVisit } from "@/lib/visit-money-warning";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useMemo, useState } from "react";
import { SlotPicker, longDay } from "./slot-picker";
import { parseSlotRange, visitLogLine } from "../appointment-helpers";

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
  // A free time on the chosen day, from the picker (taken and past times never show).
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const closedVisit =
    appointment.status === "cancelled" || appointment.status === "rescheduled";
  const history = useQuery(patientDetailQuery(appointment.patientId));
  const finalTimeSlot = slot ?? "";
  void priorSlot;

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      if (closedVisit) {
        throw new Error("This visit is closed and cannot be moved. Book a new appointment instead.");
      }
      if (!newDate) throw new Error("Please select a valid date");
      if (newDate < today) throw new Error("Choose today or a future date");
      if (!slot) throw new Error("Choose a free time on that day.");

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

  const canSubmit = !closedVisit && !mutation.isPending && Boolean(newDate && slot);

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
      size="lg"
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
              Token #{appointment.tokenNo} · {longDay(appointment.visitDate)} ·{" "}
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

        {!isNextVisit && !closedVisit
          ? (() => {
              const online = onlineMoneyOnVisit(appointment);
              const deskPaid = deskPaidOnVisit(appointment);
              if (!online && !deskPaid) return null;
              return (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <p className="font-semibold">
                    {online
                      ? online.kind === "advance"
                        ? `Online advance on this visit: ₹${online.amount}`
                        : `Paid online on this visit: ₹${online.amount}`
                      : `Paid at desk on this visit: ₹${appointment.consultationFee ?? 0}`}
                  </p>
                  <p className="mt-1 opacity-90">
                    Moving the visit cancels this token. Money stays with the clinic — refund or carry forward outside ClinicTurn if needed.
                  </p>
                </div>
              );
            })()
          : null}

        {closedVisit ? (
          <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            This visit is closed and cannot be moved.
          </p>
        ) : null}

        {history.data && history.data.visits.length > 0 ? (
          <div className="rounded-2xl border border-border/70">
            <button
              type="button"
              onClick={() => setShowHistory((open) => !open)}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold"
              aria-expanded={showHistory}
            >
              Past visits ({history.data.visits.length})
              <span className="text-primary">{showHistory ? "Hide" : "Show"}</span>
            </button>
            {showHistory ? (
              <div className="max-h-36 overflow-auto border-t border-border/60">
                {history.data.visits.slice(0, 8).map((visit, index) => (
                  <div key={`${visit.visitDate}-${visit.tokenNo}-${index}`} className="flex items-start justify-between gap-3 border-b border-border/50 px-3 py-2 text-xs last:border-0">
                    <div>
                      <p className="font-semibold text-foreground">{longDay(visit.visitDate)} · #{visit.tokenNo}</p>
                      <p className="text-[10px] text-muted-foreground">{visitLogLine(visit) || visit.doctorName}</p>
                    </div>
                    <span className="capitalize text-muted-foreground">{visit.status.replaceAll("_", " ")}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {closedVisit ? null : (
          <SlotPicker
            doctor={doctor}
            date={newDate}
            onDateChange={setNewDate}
            value={slot}
            onChange={setSlot}
            excludeAppointmentId={isNextVisit ? undefined : appointment.id}
          />
        )}

        {slot && !closedVisit ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs">
            <CheckCircle2 className="size-4 text-primary" />
            {isNextVisit ? null : (
              <>
                <span className="text-muted-foreground line-through">
                  {longDay(appointment.visitDate)}
                  {appointment.timeSlot ? ` · ${appointment.timeSlot.split(" - ")[0]}` : ""}
                </span>
                <span className="text-muted-foreground">→</span>
              </>
            )}
            <b>
              {longDay(newDate)} · {slot.replace(" - ", " – ")}
            </b>
            <span className="text-muted-foreground">· {appointment.doctorName}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            {isNextVisit ? "Not now" : "Keep current date"}
          </Button>
          <Button
            type="submit"
            disabled={!canSubmit}
            loading={mutation.isPending}
            loadingText={isNextVisit ? "Booking…" : "Rescheduling…"}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            {isNextVisit ? "Book next appointment" : "Confirm new date & time"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
