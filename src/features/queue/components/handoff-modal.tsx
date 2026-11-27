"use client";

import { textareaClass } from "@/components/ui/field";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { type Doctor } from "@/api/doctors/doctors.api";
import { handoffAppointment, type QueueCard } from "@/api/queue/queue.api";
import { ErrorText } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Sparkles, Workflow } from "lucide-react";
import { useState } from "react";
import { messageOf } from "../queue-helpers";

export function HandoffModal({
  card,
  doctors,
  onClose,
}: {
  card: QueueCard;
  doctors: Doctor[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [targetDoctorId, setTargetDoctorId] = useState(doctors[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const handoffMutation = useMutation({
    mutationFn: () =>
      handoffAppointment(card.id, {
        targetDoctorId,
        notes: notes || undefined,
      }),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const selectedDoctor = doctors.find((d) => d.id === targetDoctorId);

  return (
    <Modal
      open={true}
      title="Cross-Chamber Referral & Handoff"
      description={`Transfer Token #${card.tokenNo} (${card.patientName}) to another doctor or chamber.`}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4 mt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!targetDoctorId) {
            setError("Please select a target doctor");
            return;
          }
          setError("");
          handoffMutation.mutate();
        }}
      >
        {/* Patient Banner */}
        <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/30 p-3 text-xs">
          <div>
            <span className="font-bold text-foreground">Token #{card.tokenNo} · {card.patientName}</span>
            <p className="text-muted-foreground mt-0.5">{card.phoneMasked}</p>
          </div>
          <span className="rounded-md bg-warning/10 text-warning border border-warning/20 px-2 py-0.5 text-xs font-semibold">
            Chamber Transfer
          </span>
        </div>

        {/* Destination Doctor Selection */}
        <div className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-3.5">
          <label className="text-xs font-bold text-foreground flex items-center justify-between">
            <span>Select Destination Doctor & Chamber *</span>
          </label>
          {doctors.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No other active doctors found in this clinic for referral.
            </p>
          ) : (
            <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
              {doctors.map((doc) => {
                const isSelected = doc.id === targetDoctorId;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setTargetDoctorId(doc.id)}
                    className={cn(
                      "flex items-center justify-between p-2.5 rounded-xl border text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                        : "border-border/70 bg-card hover:bg-muted/40",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 place-items-center rounded-lg bg-primary/15 text-primary font-bold text-xs">
                        {doc.name.replace(/^(Dr\.?|Doctor)\s*/i, "").slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-xs text-foreground">{doc.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {doc.specialty || "Specialist"} {doc.roomNumber ? `· Room ${doc.roomNumber}` : ""}
                        </p>
                      </div>
                    </div>
                    {isSelected ? (
                      <Check className="size-4 text-primary shrink-0" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Priority Badge */}
        <div className="flex items-center gap-2.5 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs">
          <Sparkles className="size-4 text-warning shrink-0" />
          <p className="text-muted-foreground">
            <strong className="text-foreground">Priority Fast-Track Token:</strong> Patient will automatically receive a high-priority token for {selectedDoctor?.name ?? "the destination doctor"} so they don't have to wait from the back.
          </p>
        </div>

        {/* Referral Reason / Clinical Notes */}
        <div className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-3.5">
          <label className="text-xs font-bold text-foreground">
            Referral Reason & Notes
          </label>
          <div className="flex flex-wrap gap-1.5">
            {["ECG & Vitals Check", "Injection / Dressing", "Second Opinion", "Lab Investigations", "Follow-up Review"].map(
              (tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNotes((prev) => (prev ? `${prev}, ${tag}` : tag))}
                  className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium hover:bg-muted text-muted-foreground"
                >
                  + {tag}
                </button>
              ),
            )}
          </div>
          <textarea
            className={cn(textareaClass, "min-h-[4rem] text-xs leading-relaxed font-sans placeholder:text-muted-foreground/60 mt-1")}
            rows={2}
            placeholder="e.g. Referred for ECG & Echo review after preliminary BP check."
            aria-label="Referral notes" value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error ? <ErrorText>{error}</ErrorText> : null}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 border-t border-border/50 pt-3">
          <Button
            type="button"
            variant="ghost"
            className="w-full sm:w-auto text-xs"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={handoffMutation.isPending || !targetDoctorId || doctors.length === 0}
            className="w-full sm:w-auto font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs text-xs gap-1.5"
          >
            {handoffMutation.isPending ? (
              <>
                <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Transferring…
              </>
            ) : (
              <>
                <Workflow className="size-3.5" />
                Transfer & Issue Priority Token
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
