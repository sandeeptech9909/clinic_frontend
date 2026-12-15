"use client";

import type { Doctor } from "@/api/doctors/doctors.api";
import type { QueueCard } from "@/api/queue/queue.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { WalkInForm } from "@/features/queue/walk-in-form";

/**
 * Compact walk-in entry (Patients / quick actions). Full desk flow lives on /app/walk-in.
 */
export function WalkInModal({
  open,
  doctors,
  defaultDoctorId,
  onClose,
  onCreated,
  initialPhone,
  preferPatientId,
}: {
  open: boolean;
  doctors: Doctor[];
  defaultDoctorId?: string;
  initialPhone?: string;
  preferPatientId?: string | null;
  onClose: () => void;
  onCreated?: (card: QueueCard, doctorName: string) => void;
}) {
  return (
    <Modal
      open={open}
      title="Register walk-in"
      description="Start with the WhatsApp number — a returning patient fills in by themselves."
      onClose={onClose}
      size="lg"
    >
      <WalkInForm
        active={open}
        doctors={doctors}
        defaultDoctorId={defaultDoctorId}
        initialPhone={initialPhone}
        preferPatientId={preferPatientId}
        onCancel={onClose}
        onCreated={onCreated}
        footer={({ priority, issueLabel, canIssue, pending, nextTokenNo, estWait, collectingNow, submit }) => (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
            <p className="hidden min-w-0 truncate text-[11px] text-muted-foreground sm:block">
              {collectingNow
                ? "Issuing the token records the payment as received."
                : priority === "emergency" ? "Emergency priority" : `Token #${nextTokenNo} · about ${estWait} min wait`}
            </p>
            <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
              <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
                Cancel
              </Button>
              <Button
                type="button"
                disabled={pending || !canIssue}
                loading={pending}
                loadingText={`Issuing #${nextTokenNo}…`}
                onClick={submit}
                className="h-10 min-w-0 flex-1 px-4 text-xs font-semibold sm:min-w-[12rem] sm:flex-none"
              >
                {issueLabel}
              </Button>
            </div>
          </div>
        )}
      />
    </Modal>
  );
}
