"use client";

import { Input, actionClass } from "@/components/ui/field";
import { canUse } from "@/lib/permissions";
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
import { Activity, AlertTriangle, Calendar, CalendarPlus, CheckCircle2, Lock, MessageCircle, Pause, Phone, Pill, Play, Printer, UserX, Wallet, Workflow, X, DoorOpen, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { labelStatus, messageOf, playCallingChime, restoreQueue, snapshotQueue, writeVisit } from "../queue-helpers";

export function CardModal({
  card,
  canReschedule,
  onClose,
  onOpenHandoff,
  onOpenFinish,
  onOpenDesk,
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
  onOpenDesk?: (card: QueueCard) => void;
  onOpenVitals?: (card: QueueCard) => void;
  onOpenPayment?: (card: QueueCard) => void;
  onOpenPrescription?: (card: QueueCard) => void;
  onOpenPrint?: (card: QueueCard) => void;
}) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const canViewPatients = canUse(session.data, "patients");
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

  /** The one move the desk makes most, kept in view at the bottom. */
  function nextStep() {
    if (!card) return null;
    const busy = status.isPending || sendToRoom.isPending;
    if (card.status === "booked" || card.status === "arrived") {
      return (
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {card.status === "booked" ? (
            <Button type="button" variant="outline" className="h-11 gap-1.5 rounded-xl font-semibold" disabled={busy} onClick={() => status.mutate("arrived")}>
              <UserCheck className="size-4" />
              Mark arrived
            </Button>
          ) : null}
          <Button type="button" className="h-11 gap-1.5 rounded-xl font-semibold" loading={sendToRoom.isPending} disabled={busy} onClick={() => sendToRoom.mutate()}>
            <DoorOpen className="size-4" />
            Send to room
          </Button>
        </div>
      );
    }
    if (isServing) {
      return (
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-11 gap-1.5 rounded-xl font-semibold" loading={status.isPending} disabled={busy} onClick={() => status.mutate("done")}>
            <CheckCircle2 className="size-4" />
            Mark done
          </Button>
          {onOpenFinish ? (
            <Button type="button" className="h-11 gap-1.5 rounded-xl font-semibold" onClick={() => onOpenFinish(card)}>
              <CalendarPlus className="size-4" />
              Done & set follow-up
            </Button>
          ) : null}
        </div>
      );
    }
    return null;
  }

  return (
    <Modal
      open={open}
      title={card ? card.patientName : "Visit"}
      description={card ? `Queue number ${card.tokenNo} · ${labelStatus(card).replace(/^./, (letter) => letter.toUpperCase())}` : undefined}
      footer={card && !confirm ? nextStep() : undefined}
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
          {/* Who: number, details, phone */}
          <div className="flex items-start gap-3">
            <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl text-[18px] font-semibold tabular-nums", isServing ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
              {card.tokenNo}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-muted-foreground">
                {[
                  card.caseId,
                  card.gender ? card.gender[0]!.toUpperCase() + card.gender.slice(1) : null,
                  card.age ? `${card.age} yrs` : null,
                  card.source === "whatsapp" ? "Booked on WhatsApp" : card.source === "walkin" ? "Walk-in" : "Booked online",
                  card.status === "booked" || card.status === "arrived" ? `waiting ${card.waitLabel}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/60 px-2.5 py-1 font-mono text-[12.5px] font-medium">
                  <Phone className="size-3.5 text-muted-foreground" />
                  {(canViewPatients && revealed.phone) || card.phoneMasked}
                </span>
                {!canViewPatients ? null : revealed.phone ? (
                  <>
                    <a
                      href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${card.patientName}, this is regarding your visit (queue number ${card.tokenNo}): `)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-success px-2.5 text-[12px] font-semibold text-white"
                    >
                      <MessageCircle className="size-3.5" />
                      WhatsApp
                    </a>
                    <a href={`tel:${revealed.phone}`} className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold ring-1 ring-border hover:bg-muted">
                      <Phone className="size-3.5" />
                      Call
                    </a>
                  </>
                ) : (
                  <button
                    type="button"
                    className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-primary hover:bg-primary/8"
                    onClick={() => revealed.reveal.mutate()}
                    disabled={revealed.reveal.isPending}
                  >
                    <Lock className="size-3.5" />
                    {revealed.reveal.isPending ? "Showing…" : "Show number"}
                  </button>
                )}
              </div>
            </div>
          </div>

          {card.followUpDate ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-success/8 px-3 py-2 text-[12.5px]">
              <span className="flex items-center gap-1.5 font-medium text-success">
                <Calendar className="size-3.5" />
                Follow-up {card.followUpDate}
              </span>
              <span className="text-[11.5px] font-semibold text-success capitalize">{card.followUpStatus || "scheduled"}</span>
            </div>
          ) : null}

          {isServing && onOpenDesk && <Button type="button" className="min-h-11 w-full" onClick={() => onOpenDesk(card)}>
            <DoorOpen className="size-4" /> Open Doctor Desk
          </Button>}

          {/* Everyday tools */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Tool
              icon={AlertTriangle}
              label={card.priority === "emergency" ? "Emergency" : card.priority === "high" ? "High priority" : "Priority: normal"}
              hint="Tap to change"
              tone={card.priority === "emergency" ? "danger" : card.priority === "high" ? "vip" : undefined}
              disabled={priorityMutation.isPending}
              onClick={() => priorityMutation.mutate(card.priority === "emergency" ? "normal" : card.priority === "normal" ? "high" : "emergency")}
            />
            <Tool
              icon={card.isHold ? Play : Pause}
              label={card.isHold ? "Resume" : "Put on hold"}
              hint={card.isHold ? "Back in the line" : "Stepped out"}
              tone={card.isHold ? "warn" : undefined}
              disabled={holdMutation.isPending}
              onClick={() => holdMutation.mutate(!card.isHold)}
            />
            {onOpenVitals && <Tool icon={Activity} label={card.vitals ? "Edit vitals" : "Add vitals"} hint="BP, pulse, weight" onClick={() => onOpenVitals(card)} />}
            <Tool
              icon={Wallet}
              label={card.paymentStatus === "paid" ? `${currencySymbol}${card.consultationFee || 0} paid` : card.paymentStatus === "free" ? "Free visit" : "Take fee"}
              hint="Bill and payment"
              tone={card.paymentStatus === "paid" ? "good" : undefined}
              onClick={() => onOpenPayment?.(card)}
            />
            {allowDigitalRx && onOpenPrescription ? (
              <Tool icon={Pill} label={card.digitalRx ? "Prescription" : "Write prescription"} hint={card.digitalRx ? `${card.digitalRx.medicines.length} medicines` : "Digital Rx"} tone={card.digitalRx ? "good" : undefined} onClick={() => onOpenPrescription(card)} />
            ) : null}
            <Tool icon={Printer} label="Print slip" hint="Queue number slip" onClick={() => onOpenPrint?.(card)} />
          </div>

          {/* Less common: another doctor, another day, an outside doctor's referral */}
          <div className="divide-y divide-border/60 rounded-xl ring-1 ring-border/60">
            {canHandoff && onOpenHandoff ? (
              <button type="button" onClick={() => onOpenHandoff(card)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-muted/40">
                <Workflow className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">Send to another doctor</span>
                  <span className="block text-[11.5px] text-muted-foreground">They join that doctor&apos;s line at the front</span>
                </span>
              </button>
            ) : null}

            {canReschedule && canRescheduleVisit ? (
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 hover:bg-muted/40">
                  <Calendar className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold">Move to another day</span>
                    <span className="block text-[11.5px] text-muted-foreground">This queue number is cancelled and a new one is made</span>
                  </span>
                </summary>
                <div className="space-y-2.5 px-3.5 pb-3.5">
                  {onlineMoneyOnVisit(card) || deskPaidOnVisit(card) ? (
                    <p className="rounded-lg bg-warning/10 px-2.5 py-1.5 text-[11.5px] text-warning">Money was already received for this visit. Refund or carry it forward outside ClinicTurn if needed.</p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      [1, "Tomorrow"],
                      [2, "In 2 days"],
                      [7, "In 1 week"],
                    ].map(([days, label]) => (
                      <button key={label} type="button" onClick={() => setQuickDate(Number(days))} className="rounded-lg px-2.5 py-1 text-[12px] font-medium ring-1 ring-border hover:bg-muted">
                        {label}
                      </button>
                    ))}
                  </div>
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                    onSubmit={(event) => {
                      event.preventDefault();
                      setError("");
                      reschedule.mutate();
                    }}
                  >
                    <Input className="flex-1" type="date" aria-label="New visit date" value={visitDate} onChange={(event) => setVisitDate(event.target.value)} required />
                    <Button className="h-10 rounded-xl font-semibold" type="submit" variant="outline" disabled={reschedule.isPending || !visitDate}>
                      {reschedule.isPending ? "Moving…" : "Move visit"}
                    </Button>
                  </form>
                </div>
              </details>
            ) : null}

            {isClinic ? (
              <details className="group" open={Boolean(card.referredBy?.name) || undefined}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 hover:bg-muted/40">
                  <UserCheck className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold">Referred by an outside doctor</span>
                    <span className="block text-[11.5px] text-muted-foreground">{card.referredBy?.name ? card.referredBy.name : "For your referral report"}</span>
                  </span>
                </summary>
                <div className="grid gap-2 px-3.5 pb-3.5 sm:grid-cols-[1fr_120px_auto]">
                  <Input className="text-[13px]" placeholder="Doctor's name" aria-label="Referring doctor's name" value={referralName} onChange={(e) => setReferralName(e.target.value)} maxLength={80} />
                  <Input className="font-mono text-[13px]" placeholder="Mobile" aria-label="Referring doctor's mobile" inputMode="numeric" value={referralPhone} onChange={(e) => setReferralPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
                  <Button type="button" variant="outline" className="h-10 rounded-xl" disabled={referralMutation.isPending || !referralName.trim()} onClick={() => referralMutation.mutate()}>
                    {referralMutation.isPending ? "Saving…" : "Save"}
                  </Button>
                </div>
              </details>
            ) : null}
          </div>

          {error ? <ErrorText>{error}</ErrorText> : null}

          {canMarkTerminal ? (
            <div className="flex flex-wrap justify-end gap-1">
              <Button className="h-8 px-2.5 text-[12px] text-warning hover:bg-warning/10" type="button" variant="ghost" onClick={() => setConfirm("no_show")}>
                <UserX className="mr-1 size-3.5" />
                Did not come
              </Button>
              <Button className="h-8 px-2.5 text-[12px] text-destructive hover:bg-destructive/10" type="button" variant="ghost" onClick={() => setConfirm("cancelled")}>
                <X className="mr-1 size-3.5" />
                Cancel visit
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

const TOOL_TONE = {
  danger: "border-destructive/40 bg-destructive/8 text-destructive",
  vip: "border-purple-500/40 bg-purple-500/8 text-purple-700 dark:text-purple-300",
  warn: "border-warning/40 bg-warning/10 text-warning",
  good: "border-success/40 bg-success/8 text-success",
} as const;

/** A square tool button in the visit window. */
function Tool({
  icon: Icon,
  label,
  hint,
  tone,
  disabled,
  onClick,
}: {
  icon: typeof Activity;
  label: string;
  hint: string;
  tone?: keyof typeof TOOL_TONE;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-[64px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50",
        tone ? TOOL_TONE[tone] : "border-border/80 bg-card hover:border-primary/40 hover:bg-muted/40",
      )}
    >
      <span className="flex items-center gap-1.5 text-[13px] font-semibold">
        <Icon className={cn("size-4", tone ? "" : "text-primary")} />
        {label}
      </span>
      <span className={cn("text-[11px]", tone ? "opacity-80" : "text-muted-foreground")}>{hint}</span>
    </button>
  );
}
