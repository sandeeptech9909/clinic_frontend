"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { finishAppointmentWithFollowUp, type QueueCard } from "@/api/queue/queue.api";
import { ErrorText } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { addDays, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CalendarCheck, CheckCircle2, FileText, MessageCircle } from "lucide-react";
import { useState } from "react";
import { messageOf } from "../queue-helpers";

export function FinishFollowUpModal({
  card,
  onClose,
}: {
  card: QueueCard;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [activeTab, setActiveTab] = useState<"recall" | "done">("recall");
  const [error, setError] = useState("");
  const [successNote, setSuccessNote] = useState("");

  const session = useQuery(sessionQuery);
  const clinicTz = session.data?.clinic?.timezone || "Asia/Kolkata";

  function setQuickDays(days: number) {
    setFollowUpDate(addDays(getClinicToday(clinicTz), days));
  }

  const finishMutation = useMutation({
    mutationFn: (withFollowUp: boolean) => {
      if (withFollowUp && !followUpDate) {
        throw new Error("Pick a follow-up date to book the next appointment");
      }
      return finishAppointmentWithFollowUp(card.id, {
        followUpDate: withFollowUp && followUpDate ? followUpDate : undefined,
        notes: withFollowUp && followUpNotes ? followUpNotes : undefined,
      });
    },
    onSuccess: async (result) => {
      setError("");
      await invalidateDeskQueries(queryClient);
      if (result.followUpDate && result.nextBooked && result.nextTokenNo != null) {
        setSuccessNote(`Visit completed. Next appointment booked for ${result.followUpDate} · Token #${result.nextTokenNo}.`);
        window.setTimeout(() => onClose(), 1200);
        return;
      }
      if (result.followUpDate && !result.nextBooked) {
        setSuccessNote(
          `Visit completed and recall saved for ${result.followUpDate}. Next appointment could not be auto-booked — use Appointments → Next appointment.`,
        );
        window.setTimeout(() => onClose(), 1800);
        return;
      }
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  return (
    <Modal
      open={true}
      size="lg"
      title="Complete Consultation & Discharge"
      description={`Finishing visit for Token #${card.tokenNo} · ${card.patientName}`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3.5">
        {/* Top Header: Patient Summary Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground text-sm font-mono">Token #{card.tokenNo}</span>
            <span className="font-semibold text-foreground">{card.patientName}</span>
            <span className="text-muted-foreground">({card.age ? `${card.age}y · ` : ""}{card.phoneMasked})</span>
          </div>
          <span className="rounded-full bg-primary/15 border border-primary/30 text-primary px-2.5 py-0.5 text-[11px] font-bold">
            Doctor Chamber · In Consultation
          </span>
        </div>

        {/* 2 Clear Options Toggle: (1) Reappointment / Recall vs (2) Direct Done */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border/70 bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("recall")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all cursor-pointer",
              activeTab === "recall"
                ? "bg-card text-foreground shadow-2xs border border-border/60"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarCheck className="size-4 text-primary" />
            <span>1. Schedule Follow-Up & Recall</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("done")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all cursor-pointer",
              activeTab === "done"
                ? "bg-card text-success shadow-2xs border border-border/60"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CheckCircle2 className="size-4 text-success" />
            <span>2. Consultation Done (Direct Discharge)</span>
          </button>
        </div>

        {/* Content Area */}
        {activeTab === "recall" ? (
          /* Mode 1: 2-Column Responsive Layout - Fits within screen without scrolling */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Left Column: Automated Recall Interval */}
            <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-border/80 bg-card p-3 shadow-2xs">
              <div>
                <label className="text-xs font-bold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="size-3.5 text-primary" />
                    Automated WhatsApp Recall
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    1-Tap Rebooking
                  </span>
                </label>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Pick return timeline. Patient automatically receives WhatsApp reminder with instant token reservation link.
                </p>

                {/* Quick Interval Pills */}
                <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                  <button
                    type="button"
                    onClick={() => setQuickDays(7)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
                        ? "bg-primary text-white border-primary shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickDays(15)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
                        ? "bg-primary text-white border-primary shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +15 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickDays(30)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
                        ? "bg-primary text-white border-primary shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +1 Month
                  </button>
                </div>
              </div>

              {/* Target Date Picker */}
              <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Target Date:</span>
                <input
                  type="date"
                  className="h-8 flex-1 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-bold text-foreground outline-none cursor-pointer"
                  aria-label="Follow-up date" value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            {/* Right Column: Digital Rx & Clinical Follow-up Advice */}
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-border/80 bg-card p-3 shadow-2xs">
              <label className="text-xs font-bold text-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <FileText className="size-3.5 text-primary" />
                  Clinical Advice & Digital Rx
                </span>
                <span className="text-[10px] text-muted-foreground">WhatsApp Delivery</span>
              </label>

              <textarea
                className="w-full flex-1 min-h-[4.5rem] rounded-xl border border-border/80 bg-background/90 p-2.5 text-xs font-medium leading-relaxed outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/50 resize-none"
                placeholder="e.g. Continue Tab Telmisartan 40mg OD morning. Review BP on follow-up visit."
                aria-label="Follow-up notes" value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
              />

              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
                <MessageCircle className="size-3.5 text-success shrink-0" />
                <span>Patient automatically receives instructions & recall notification.</span>
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: Direct Done Confirmation View */
          <div className="rounded-2xl border border-success/30 bg-success/5 p-4 text-center flex flex-col items-center justify-center gap-2">
            <div className="grid size-10 place-items-center rounded-2xl bg-success/15 text-success">
              <CheckCircle2 className="size-6" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-foreground">Mark Consultation Completed</p>
              <p className="text-xs text-muted-foreground max-w-md mt-0.5">
                Patient #{card.tokenNo} ({card.patientName}) will be discharged. Next patient in queue will advance, and a WhatsApp thank-you with 5-star Google review prompt will be dispatched.
              </p>
            </div>
          </div>
        )}

        {error ? <ErrorText>{error}</ErrorText> : null}
        {successNote ? (
          <p className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs font-medium text-success">
            {successNote}
          </p>
        ) : null}

        {/* Modal Actions Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-border/50 pt-3">
          <Button
            type="button"
            variant="ghost"
            className="w-full sm:w-auto text-xs font-semibold cursor-pointer"
            onClick={onClose}
            disabled={finishMutation.isPending || Boolean(successNote)}
          >
            Cancel
          </Button>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {activeTab === "recall" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={finishMutation.isPending || Boolean(successNote)}
                  className="w-full sm:w-auto text-xs font-semibold cursor-pointer rounded-xl border-border/80"
                  onClick={() => finishMutation.mutate(false)}
                >
                  Discharge without Recall
                </Button>
                <Button
                  type="button"
                  disabled={finishMutation.isPending || !followUpDate || Boolean(successNote)}
                  className="w-full sm:w-auto font-semibold bg-success hover:bg-success text-white shadow-xs text-xs gap-1.5 rounded-xl cursor-pointer"
                  onClick={() => finishMutation.mutate(true)}
                >
                  {finishMutation.isPending ? (
                    <>
                      <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Booking next…
                    </>
                  ) : (
                    <>
                      <CalendarCheck className="size-3.5" />
                      Complete & Book Next
                    </>
                  )}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={finishMutation.isPending}
                className="w-full sm:w-auto font-semibold bg-success hover:bg-success text-white shadow-xs text-xs gap-1.5 rounded-xl cursor-pointer"
                onClick={() => finishMutation.mutate(false)}
              >
                {finishMutation.isPending ? (
                  <>
                    <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Completing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    Complete Consultation (Done)
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
