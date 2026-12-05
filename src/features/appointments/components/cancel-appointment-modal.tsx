"use client";

import { formatDateLabel } from "@/lib/dates";
import { actionClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { cancelAppointment, type AppointmentItem } from "@/api/appointments/appointments.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { deskPaidOnVisit, onlineMoneyOnVisit } from "@/lib/visit-money-warning";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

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

  const online = onlineMoneyOnVisit(appointment);
  const deskPaid = deskPaidOnVisit(appointment);

  return (
    <Modal
      open={true}
      title="Cancel this booking?"
      description={`${appointment.patientName} · #${appointment.tokenNo} with ${appointment.doctorName}, ${formatDateLabel(appointment.visitDate)}`}
      onClose={onClose}
      size="md"
    >
      <div className="flex flex-col gap-4 mt-2">
        <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
          <p className="font-semibold">The patient gets a WhatsApp that it is cancelled.</p>
          <p className="mt-1 opacity-90">Patients behind them move up one place.</p>
        </div>

        {online || deskPaid ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            <p className="font-semibold">
              {online
                ? online.kind === "advance"
                  ? `Online advance already received: ₹${online.amount}`
                  : `Paid online: ₹${online.amount}`
                : `Paid at desk: ₹${appointment.consultationFee ?? 0}`}
            </p>
            <p className="mt-1 opacity-90">
              {online
                ? "Cancelling does not refund automatically. Refund from the clinic’s Razorpay dashboard if needed."
                : "Cancelling does not refund automatically. Settle any cash/UPI refund at the desk if needed."}
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-xl border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
          <Button className={cn(actionClass, "w-full sm:w-fit")} type="button" variant="ghost" onClick={onClose}>
            Keep booking
          </Button>
          <Button
            className={cn(actionClass, "w-full sm:w-fit font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm")}
            type="button"
            loading={mutation.isPending}
            loadingText="Cancelling…"
            onClick={() => mutation.mutate()}
          >
            Yes, cancel it
          </Button>
        </div>
      </div>
    </Modal>
  );
}
