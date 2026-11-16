"use client";

import { cancelAppointment, type AppointmentItem } from "@/api/appointments/appointments.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

// ------------------------------------------------------------------------------------------------
// MODAL 3: Cancel Appointment Modal
// ------------------------------------------------------------------------------------------------
export function CancelAppointmentModal({
  appointment,
  onClose,
  onSuccess,
}: {
  appointment: AppointmentItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => {
      setError(null);
      return cancelAppointment(appointment.id);
    },
    onSuccess: () => onSuccess(),
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not cancel. Refresh and try again.");
    },
  });

  return (
    <Modal
      open={true}
      title="Cancel Appointment?"
      description={`Are you sure you want to cancel the booking for "${appointment.patientName}"?`}
      onClose={onClose}
      size="md"
    >
      <div className="flex flex-col gap-4 mt-2">
        <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
          <p className="font-semibold">Patient will be notified via WhatsApp</p>
          <p className="mt-1 opacity-90">
            Token #{appointment.tokenNo} for {appointment.doctorName} on {appointment.visitDate} will be cancelled.
          </p>
        </div>

        {error ? (
          <p className="rounded-xl border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
          <Button className="action w-full sm:w-fit" type="button" variant="ghost" onClick={onClose}>
            Keep Appointment
          </Button>
          <Button
            className="action w-full sm:w-fit font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm"
            type="button"
            loading={mutation.isPending}
            loadingText="Cancelling…"
            onClick={() => mutation.mutate()}
          >
            Confirm Cancellation
          </Button>
        </div>
      </div>
    </Modal>
  );
}
