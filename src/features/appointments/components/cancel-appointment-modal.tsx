"use client";

import { cancelAppointment, type AppointmentItem } from "@/api/appointments/appointments.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useMutation } from "@tanstack/react-query";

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
  const mutation = useMutation({
    mutationFn: () => cancelAppointment(appointment.id),
    onSuccess: () => onSuccess(),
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
