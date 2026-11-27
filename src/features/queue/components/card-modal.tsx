"use client";

import { Input, actionClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { useRevealedPhone } from "@/api/patients/phone";
import {
  rescheduleAppointment,
  updateAppointmentHold,
  updateAppointmentPriority,
  updateAppointmentReferral,
  updateAppointmentStatus,
  type ApptPriority,
  type Queue,
  type QueueCard,
  type VisitStatus,
} from "@/api/queue/queue.api";
import { ErrorText } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { addDays, getClinicToday } from "@/lib/dates";
import { deskPaidOnVisit, onlineMoneyOnVisit } from "@/lib/visit-money-warning";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, Calendar, CheckCircle2, Lock, MessageCircle, Pause, Phone, Pill, Play, Printer, UserX, Workflow, X, DoorOpen, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { labelStatus, messageOf, playCallingChime, restoreQueue, snapshotQueue, writeVisit } from "../queue-helpers";

export function CardModal({
  card,
  canReschedule,
  onClose,
  onOpenHandoff,
  onOpenFinish,
  onOpenVitals,
  onOpenPayment,
  onOpenPrescription,
  onOpenPrint,
}: {
  card: QueueCard | null;
  canReschedule: boolean;
  onClose: () => void;
  onOpenHandoff?: (card: QueueCard) => void;
  onOpenFinish?: (card: QueueCard) => void;
  onOpenVitals?: (card: QueueCard) => void;
  onOpenPayment?: (card: QueueCard) => void;
  onOpenPrescription?: (card: QueueCard) => void;
  onOpenPrint?: (card: QueueCard) => void;
}) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const currencySymbol = "₹";
  const allowDigitalRx = session.data?.clinic?.allowDigitalRx !== false;
  const [visitDate, setVisitDate] = useState("");
  const [confirm, setConfirm] = useState<Extract<VisitStatus, "no_show" | "cancelled"> | null>(null);
  const [error, setError] = useState("");
  const [referralName, setReferralName] = useState("");
  const [referralPhone, setReferralPhone] = useState("");
  const revealed = useRevealedPhone(card?.patientId ?? "");
  const isClinic = session.data?.clinic?.kind !== "lab";

  useEffect(() => {
    setReferralName(card?.referredBy?.name ?? "");
    setReferralPhone(card?.referredBy?.phone?.replace(/\D/g, "").slice(-10) ?? "");
  }, [card?.id, card?.referredBy?.name, card?.referredBy?.phone]);

  const priorityMutation = useMutation({
    mutationFn: (priority: ApptPriority) => updateAppointmentPriority(card?.id ?? "", priority),
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const holdMutation = useMutation({
    mutationFn: (hold: boolean) => updateAppointmentHold(card?.id ?? "", hold, hold ? "Patient stepped out" : null),
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const referralMutation = useMutation({
    mutationFn: () => updateAppointmentReferral(card?.id ?? "", referralName.trim(), referralPhone.trim() || null),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["clinic-referrals"] });
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const status = useMutation({
    mutationFn: (next: VisitStatus) => updateAppointmentStatus(card?.id ?? "", next),
    onMutate: async (next) => {
      if (!card) return { previous: [] as Array<[readonly unknown[], Queue | undefined]> };
      const previous = await snapshotQueue(queryClient);
      writeVisit(queryClient, card.id, next);
      return { previous };
    },
    onSuccess: () => {
      setConfirm(null);
      setError("");
      onClose();
    },
    onError: (reason, _next, context) => {
      restoreQueue(queryClient, context?.previous);
      setError(messageOf(reason));
    },
    onSettled: async () => {
      await invalidateDeskQueries(queryClient);
    },
  });

  // Same steps as dropping a card on the "Now" lane, for touch screens and keyboards.
  const sendToRoom = useMutation({
    mutationFn: async () => {
      if (!card) return;
      if (card.status === "booked") await updateAppointmentStatus(card.id, "arrived");
      playCallingChime();
      await updateAppointmentStatus(card.id, "in_consultation");
    },
    onMutate: async () => {
      if (!card) return { previous: [] as Array<[readonly unknown[], Queue | undefined]> };
      const previous = await snapshotQueue(queryClient);
      writeVisit(queryClient, card.id, "in_consultation");
      return { previous };
    },
    onSuccess: () => {
      setError("");
      onClose();
    },
    onError: (reason, _next, context) => {
      restoreQueue(queryClient, context?.previous);
      setError(messageOf(reason));
    },
    onSettled: async () => {
      await invalidateDeskQueries(queryClient);
    },
  });

  const reschedule = useMutation({
    mutationFn: () => rescheduleAppointment(card?.id ?? "", visitDate),
    onSuccess: async () => {
      setVisitDate("");
      setError("");
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const open = Boolean(card);
  const canRescheduleVisit =
    card?.status === "booked" ||
    card?.status === "arrived" ||
    card?.status === "in_consultation" ||
    card?.status === "no_show";
  const canMarkTerminal =
    card?.status === "booked" || card?.status === "arrived" || card?.status === "in_consultation";
  const canHandoff =
    card?.status === "booked" || card?.status === "arrived" || card?.status === "in_consultation";
  const isServing = card?.status === "in_consultation";
  const clinicTz = session.data?.clinic?.timezone || "Asia/Kolkata";

  useEffect(() => {
    setVisitDate("");
    setConfirm(null);
    setError("");
  }, [card?.id]);

  function setQuickDate(daysAhead: number) {
    setVisitDate(addDays(getClinicToday(clinicTz), daysAhead));
  }

  return (
    <Modal
      open={open}
      title={card ? `Token #${card.tokenNo}` : "Token Details"}
      description={card ? `${card.patientName} · Appointment Details` : undefined}
      onClose={() => {
        setConfirm(null);
        setError("");
        onClose();
      }}
    >
      {card && confirm ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
            <p className="font-semibold">
              {confirm === "no_show" ? "Mark patient as No-Show?" : "Cancel this appointment?"}
            </p>
            <p className="mt-1 text-xs opacity-90">
              Token #{card.tokenNo} will be moved to the Completed lane as {confirm === "no_show" ? "no-show" : "cancelled"}.
            </p>
          </div>

          {(() => {
            const online = onlineMoneyOnVisit(card);
            const deskPaid = deskPaidOnVisit(card);
            if (!online && !deskPaid) return null;
            const action = confirm === "no_show" ? "Marking no-show" : "Cancelling";
            return (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-semibold">
                  {online
                    ? online.kind === "advance"
                      ? `Online advance already received: ₹${online.amount}`
                      : `Paid online: ₹${online.amount}`
                    : `Paid at desk: ₹${card.consultationFee ?? 0}`}
                </p>
                <p className="mt-1 text-xs opacity-90">
                  {online
                    ? `${action} does not refund automatically. Refund from the clinic’s Razorpay dashboard if the patient should get money back.`
                    : `${action} does not refund automatically. Settle any cash/UPI refund at the desk if needed.`}
                </p>
              </div>
            );
          })()}

          {error ? <ErrorText>{error}</ErrorText> : null}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
            <Button className={actionClass} type="button" variant="outline" onClick={() => setConfirm(null)}>
              Back
            </Button>
            <Button
              className={actionClass}
              type="button"
              variant="destructive"
              disabled={status.isPending}
              onClick={() => status.mutate(confirm)}
            >
              {status.isPending ? "Updating…" : "Confirm"}
            </Button>
          </div>
        </div>
      ) : card ? (
        <div className="flex flex-col gap-4">
          {/* Patient Card Box */}
          <div className="rounded-2xl border border-border/80 bg-muted/20 p-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold text-foreground">#{card.tokenNo}</span>
              <span className="rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-xs font-semibold capitalize text-foreground">
                {labelStatus(card)}
              </span>
            </div>

            <p className="mt-1.5 font-display text-lg font-bold text-foreground">{card.patientName}</p>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {card.gender ? (
                <>
                  <span className="capitalize font-semibold text-foreground">
                    {card.gender}
                  </span>
                  <span>·</span>
                </>
              ) : null}
              <span>{card.age ? `Age ${card.age}` : "Age not specified"}</span>
              <span>·</span>
              <span>Source: {card.source}</span>
              <span>·</span>
              <span>Status: {card.waitLabel}</span>
            </div>

            {/* Phone Info with Privacy Reveal */}
            <div className="mt-3 flex items-center justify-between rounded-xl border border-border/70 bg-card px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="size-3.5 text-muted-foreground" />
                <span className="font-mono font-medium text-foreground">
                  {revealed.phone || card.phoneMasked}
                </span>
              </div>
              {revealed.phone ? (
                <div className="flex items-center gap-1.5">
                  <a
                    href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Hello ${card.patientName}, this is regarding your visit (Token #${card.tokenNo}): `,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded-lg bg-success hover:bg-success text-white px-2.5 py-1 text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  >
                    <MessageCircle className="size-3" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`tel:${revealed.phone}`}
                    className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 hover:bg-muted text-foreground px-2 py-1 text-[11px] font-semibold transition-all"
                  >
                    <Phone className="size-3" />
                    <span>Call</span>
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  className="flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                  onClick={() => revealed.reveal.mutate()}
                  disabled={revealed.reveal.isPending}
                >
                  <Lock className="size-3" />
                  {revealed.reveal.isPending ? "Decrypting…" : "Reveal & WhatsApp"}
                </button>
              )}
            </div>
          </div>

          {isClinic ? (
            <div className="rounded-xl border border-border/80 bg-card p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Referred by (external doctor)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_110px_auto]">
                <Input
                  className="text-xs"
                  placeholder="Dr. Mehta"
                  value={referralName}
                  onChange={(e) => setReferralName(e.target.value)}
                  maxLength={80}
                />
                <Input
                  className="text-xs font-mono"
                  placeholder="Phone"
                  inputMode="numeric"
                  value={referralPhone}
                  onChange={(e) => setReferralPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={referralMutation.isPending}
                  onClick={() => referralMutation.mutate()}
                >
                  {referralMutation.isPending ? "…" : "Save"}
                </Button>
              </div>
            </div>
          ) : null}

          {/* Follow-Up Card if already assigned */}
          {card.followUpDate ? (
            <div className="rounded-xl border border-success/30 bg-success/5 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-success flex items-center gap-1.5">
                  <Calendar className="size-3.5" />
                  Follow-Up Scheduled: {card.followUpDate}
                </span>
                <span className="rounded-md bg-success/20 px-2 py-0.5 text-[10px] font-bold text-success uppercase">
                  {card.followUpStatus || "Scheduled"}
                </span>
              </div>
              {card.followUpNotes ? (
                <p className="mt-1.5 text-muted-foreground font-mono text-[11px] bg-background/60 p-2 rounded-lg border border-border/50">
                  {card.followUpNotes}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* OPD Clinical & Queue Control Toolbar */}
          <div className="rounded-2xl border border-border/80 bg-muted/10 p-3 space-y-2.5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
              OPD Controls & Clinical Actions
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Priority Button */}
              <button
                type="button"
                disabled={priorityMutation.isPending}
                onClick={() => {
                  const nextPriority: ApptPriority =
                    card.priority === "emergency" ? "normal" : card.priority === "normal" ? "high" : "emergency";
                  priorityMutation.mutate(nextPriority);
                }}
                className={cn(
                  "p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1",
                  card.priority === "emergency"
                    ? "border-destructive bg-destructive/15 text-destructive font-bold"
                    : card.priority === "high"
                    ? "border-purple-500 bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold"
                    : "border-border/80 bg-card text-foreground hover:bg-muted"
                )}
              >
                <AlertTriangle className={cn("size-4", card.priority === "emergency" ? "text-destructive animate-pulse" : "text-warning")} />
                <span className="text-[11px] font-bold">
                  {card.priority === "emergency" ? "⚡ Emergency" : card.priority === "high" ? "VIP Priority" : "Priority: Normal"}
                </span>
              </button>

              {/* Hold / Park Button */}
              <button
                type="button"
                disabled={holdMutation.isPending}
                onClick={() => holdMutation.mutate(!card.isHold)}
                className={cn(
                  "p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1",
                  card.isHold
                    ? "border-warning bg-warning/15 text-warning font-bold"
                    : "border-border/80 bg-card text-foreground hover:bg-muted"
                )}
              >
                {card.isHold ? <Play className="size-4 text-success" /> : <Pause className="size-4 text-warning" />}
                <span className="text-[11px] font-bold">
                  {card.isHold ? "▶️ Resume Call" : "⏸️ Hold / Park"}
                </span>
              </button>

              {/* Vitals Button */}
              <button
                type="button"
                onClick={() => onOpenVitals?.(card)}
                className="p-2.5 rounded-xl border border-border/80 bg-card text-foreground hover:bg-info/10 hover:border-info/40 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1"
              >
                <Activity className="size-4 text-info" />
                <span className="text-[11px] font-bold">
                  {card.vitals ? "🩺 Edit Vitals" : "🩺 Log Vitals"}
                </span>
              </button>

              {/* Payment Button */}
              <button
                type="button"
                onClick={() => onOpenPayment?.(card)}
                className="p-2.5 rounded-xl border border-border/80 bg-card text-foreground hover:bg-success/10 hover:border-success/40 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1"
              >
                <span className="font-bold text-sm text-success">{currencySymbol}</span>
                <span className="text-[11px] font-bold">
                  {card.paymentStatus === "paid" ? `${currencySymbol}${card.consultationFee || 0} Paid` : `${currencySymbol} OPD Billing`}
                </span>
              </button>
            </div>

            {/* Rx and Thermal Print Actions */}
            <div className={cn("grid gap-2 pt-0.5", allowDigitalRx && onOpenPrescription ? "grid-cols-2" : "grid-cols-1")}>
              {allowDigitalRx && onOpenPrescription ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenPrescription(card)}
                className="h-9 text-xs font-semibold border-success/40 text-success hover:bg-success/10 gap-1.5"
              >
                <Pill className="size-3.5 text-success" />
                <span>{card.digitalRx ? "Digital Rx Prescription" : "+ 1-Min Digital Rx"}</span>
              </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenPrint?.(card)}
                className="h-9 text-xs font-semibold border-border/80 hover:bg-muted gap-1.5"
              >
                <Printer className="size-3.5 text-muted-foreground" />
                <span>Print Token Slip</span>
              </Button>
            </div>
          </div>

          {/* Next step: the one move the desk makes most, without dragging the card. */}
          {card.status === "booked" || card.status === "arrived" || isServing ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {card.status === "booked" ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-1.5 text-xs font-semibold"
                  disabled={status.isPending || sendToRoom.isPending}
                  onClick={() => status.mutate("arrived")}
                >
                  <UserCheck className="size-3.5" />
                  <span>Mark arrived</span>
                </Button>
              ) : null}
              {card.status === "booked" || card.status === "arrived" ? (
                <Button
                  type="button"
                  className="h-10 gap-1.5 text-xs font-semibold"
                  loading={sendToRoom.isPending}
                  disabled={status.isPending || sendToRoom.isPending}
                  onClick={() => sendToRoom.mutate()}
                >
                  <DoorOpen className="size-3.5" />
                  <span>Send to room</span>
                </Button>
              ) : null}
              {isServing ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-1.5 text-xs font-semibold sm:col-span-2"
                  loading={status.isPending}
                  disabled={status.isPending}
                  onClick={() => status.mutate("done")}
                >
                  <CheckCircle2 className="size-3.5" />
                  <span>Mark done</span>
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Active Consultation Fast Actions */}
          {isServing ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-3.5">
              <span className="text-xs font-bold text-primary">
                Doctor Consultation Actions
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-0.5">
                {onOpenFinish ? (
                  <Button
                    type="button"
                    className="font-semibold bg-success hover:bg-success text-white shadow-2xs text-xs h-9 gap-1.5"
                    onClick={() => onOpenFinish(card)}
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>Complete & Recall</span>
                  </Button>
                ) : null}
                {onOpenHandoff ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="font-semibold border-primary/40 text-primary hover:bg-primary/10 text-xs h-9 gap-1.5"
                    onClick={() => onOpenHandoff(card)}
                  >
                    <Workflow className="size-3.5" />
                    <span>Refer to Chamber</span>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Reschedule & Referral */}
          {canRescheduleVisit || canHandoff ? (
            <div className="flex flex-col gap-3">
              {canHandoff && onOpenHandoff ? (
                <div className="flex items-center justify-between rounded-xl border border-border/70 bg-card p-3 text-xs">
                  <div>
                    <p className="font-semibold text-foreground">Cross-Chamber Referral</p>
                    <p className="text-muted-foreground text-[11px]">Transfer patient with a high priority token to another doctor.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 text-xs gap-1 font-medium border-border/80 hover:bg-muted shrink-0"
                    onClick={() => onOpenHandoff(card)}
                  >
                    <Workflow className="size-3 text-primary" />
                    <span>Refer</span>
                  </Button>
                </div>
              ) : null}

              {canReschedule && canRescheduleVisit ? (
                <div className="rounded-2xl border border-border/80 bg-card p-4">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Reschedule to Another Day
                  </p>
                  {onlineMoneyOnVisit(card) || deskPaidOnVisit(card) ? (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                      This visit already has money received. Moving it cancels this token — refund or carry forward outside ClinicTurn if needed.
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickDate(1)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate(2)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      In 2 days
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate(7)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      In 1 week
                    </button>
                  </div>

                  <form
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                    onSubmit={(event) => {
                      event.preventDefault();
                      setError("");
                      reschedule.mutate();
                    }}
                  >
                    <Input
                      className="flex-1"
                      type="date"
                      aria-label="New visit date" value={visitDate}
                      onChange={(event) => setVisitDate(event.target.value)}
                      required
                    />
                    <Button
                      className={cn(actionClass, "w-full sm:w-fit font-semibold")}
                      type="submit"
                      variant="outline"
                      disabled={reschedule.isPending || !visitDate}
                    >
                      {reschedule.isPending ? "Rescheduling…" : "Move Date"}
                    </Button>
                  </form>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? <ErrorText>{error}</ErrorText> : null}

          {/* Danger Actions: No-Show or Cancel */}
          {canMarkTerminal ? (
            <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:justify-end">
              <Button
                className="h-9 px-3 text-xs text-warning hover:bg-warning/10"
                type="button"
                variant="ghost"
                onClick={() => setConfirm("no_show")}
              >
                <UserX className="size-3.5 mr-1" />
                Mark as No-Show
              </Button>
              <Button
                className="h-9 px-3 text-xs text-destructive hover:bg-destructive/10"
                type="button"
                variant="ghost"
                onClick={() => setConfirm("cancelled")}
              >
                <X className="size-3.5 mr-1" />
                Cancel Appointment
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
