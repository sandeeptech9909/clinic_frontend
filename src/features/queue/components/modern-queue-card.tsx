"use client";

import { bookingSourceLabel } from "@/lib/booking-source";
import { type QueueCard } from "@/api/queue/queue.api";
import { formatClinicLiveTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Activity, Banknote, BellRing, Calendar, Clock, DoorOpen, GripVertical, MessageCircle, Pause, Pill, UserCheck, Wallet } from "lucide-react";
import { canRemind, turnStatus } from "@/lib/turn-status";
import { useRef } from "react";
import { DragState } from "../queue-helpers";

const REPLY_BADGE = {
  coming: { label: "Confirmed", className: "bg-success/15 text-success" },
  on_way: { label: "On the way", className: "bg-primary/15 text-primary" },
  late: { label: "Running late", className: "bg-warning/20 text-warning" },
} as const;

/** What the patient tapped on WhatsApp, with the time, so the desk sees it without opening the inbox. */
function PatientReplyBadge({
  reply,
  at,
  timeZone,
}: {
  reply: keyof typeof REPLY_BADGE;
  at: string | null;
  timeZone: string;
}) {
  const badge = REPLY_BADGE[reply];
  const time = at ? formatClinicLiveTime(new Date(at), timeZone) : null;
  return (
    <span
      className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold", badge.className)}
      title={`Patient replied on WhatsApp${time ? ` at ${time}` : ""}`}
    >
      <MessageCircle className="size-2" />
      {badge.label}
      {time ? <span className="font-medium opacity-80">· {time}</span> : null}
    </span>
  );
}

export function ModernQueueCard({
  card,
  isServing,
  isDragging,
  onDragStart,
  onOpen,
  onRemind,
  reminding,
  onPayRemind,
  payReminding,
  timeZone = "Asia/Kolkata",
  onArrive,
  onCallIn,
  doctorLabel,
  onQuickPay,
  onTakeFee,
  large,
}: {
  /** Desk: the fee came in now, in cash or by UPI. */
  onQuickPay?: (card: QueueCard, mode: "cash" | "upi") => void;
  allowUpi?: boolean;
  /** Desk: no fee set yet, or an advance to settle: open the fee window. */
  onTakeFee?: (card: QueueCard) => void;
  /** Bigger numbers and names, readable from across the desk. */
  large?: boolean;
  /** Booked, now at the desk. */
  onArrive?: (card: QueueCard) => void;
  /** Into the doctor's room (only offered while the room is free). */
  onCallIn?: (card: QueueCard) => void;
  /** All-doctors view: whose patient this is. */
  doctorLabel?: string;
  card: QueueCard;
  isServing?: boolean;
  isDragging?: boolean;
  onDragStart: (drag: DragState) => void;
  onOpen: () => void;
  onPrint?: (card: QueueCard) => void;
  /** Waiting lane: ask the patient on WhatsApp to come in now. */
  onRemind?: (card: QueueCard) => void;
  reminding?: boolean;
  /** Due fee: ask the patient on WhatsApp to pay. */
  onPayRemind?: (card: QueueCard) => void;
  payReminding?: boolean;
  timeZone?: string;
}) {
  // A WhatsApp reply has its own badge; otherwise show what they were told.
  const told = !isServing && !card.patientReply ? turnStatus(card) : null;
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const dragTriggered = useRef(false);
  const currencySymbol = "₹";
  const waitingNow = !isServing && (card.status === "booked" || card.status === "arrived");
  const showCallIn = Boolean(onCallIn) && waitingNow && !card.isHold;
  const showArrive = Boolean(onArrive) && !isServing && card.status === "booked";
  const showRemind = Boolean(onRemind) && !isServing && canRemind(card);
  const remaining = Math.max(0, (card.consultationFee ?? 0) - (card.advancePaidInr ?? 0));
  const showPay =
    Boolean(onPayRemind) &&
    card.paymentStatus === "pending" &&
    (card.consultationFee ?? 0) > 0 &&
    remaining > 0 &&
    // Asking on WhatsApp is for a patient who already left without paying; at the desk, Cash/UPI.
    card.status === "done" &&
    card.hasWhatsApp !== false;
  const feeOpen = card.paymentStatus === "pending" && card.status !== "cancelled" && card.status !== "no_show";
  const simpleFee = feeOpen && (card.consultationFee ?? 0) > 0 && !(card.advancePaidInr ?? 0);
  const showQuickPay = Boolean(onQuickPay) && simpleFee;
  const showTakeFee = Boolean(onTakeFee) && feeOpen && !simpleFee;
  const hasVitals = Boolean(card.vitals && (card.vitals.bpSystolic || card.vitals.pulse));
  // At most two buttons on a card, the most useful first; everything else is in the visit window.
  const actions: Array<{ key: string; label: string; title: string; icon: typeof Wallet; className: string; busy?: boolean; run: () => void }> = [];
  if (showCallIn) actions.push({ key: "call", label: "Call in", title: `Call ${card.patientName} into the room`, icon: DoorOpen, className: "bg-primary text-primary-foreground ring-primary hover:bg-primary/90", run: () => onCallIn?.(card) });
  if (showArrive) actions.push({ key: "arrive", label: "Arrived", title: `${card.patientName} is at the clinic`, icon: UserCheck, className: "text-foreground hover:bg-muted", run: () => onArrive?.(card) });
  if (showQuickPay) actions.push({ key: "cash", label: `Cash ${currencySymbol}${card.consultationFee}`, title: `${currencySymbol}${card.consultationFee} received in cash (UPI and more in the visit window)`, icon: Banknote, className: "text-success hover:bg-success/10", run: () => onQuickPay?.(card, "cash") });
  if (showTakeFee) actions.push({ key: "fee", label: "Take fee", title: "Set the fee and take payment", icon: Wallet, className: "text-success hover:bg-success/10", run: () => onTakeFee?.(card) });
  if (showPay) actions.push({ key: "payask", label: "Pay reminder", title: `Ask ${card.patientName} on WhatsApp to pay the remaining fee`, icon: Wallet, className: "text-warning hover:bg-warning/10", busy: payReminding, run: () => onPayRemind?.(card) });
  if (showRemind) actions.push({ key: "remind", label: reminding ? "Sending…" : "Remind", title: `Ask ${card.patientName} on WhatsApp to come in now`, icon: BellRing, className: "text-primary hover:bg-primary/8", busy: reminding, run: () => onRemind?.(card) });
  const rxCount = card.digitalRx?.medicines.length ?? 0;
  const fee = feeLabel(card, currencySymbol);

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Open token ${card.tokenNo} details for ${card.patientName}`}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen();
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
        pointerDownPos.current = { x: event.clientX, y: event.clientY };
        dragTriggered.current = false;
      }}
      onPointerMove={(event) => {
        if (!pointerDownPos.current || dragTriggered.current) return;
        const dx = Math.abs(event.clientX - pointerDownPos.current.x);
        const dy = Math.abs(event.clientY - pointerDownPos.current.y);
        if (event.pointerType === "touch" && dy > dx && dy > 4) {
          pointerDownPos.current = null;
          return;
        }
        if (dx > 4 || dy > 4) {
          dragTriggered.current = true;
          onDragStart({ cardId: card.id, x: event.clientX, y: event.clientY, over: null });
        }
      }}
      onPointerUp={() => {
        if (!dragTriggered.current && pointerDownPos.current) {
          onOpen();
        }
        pointerDownPos.current = null;
        dragTriggered.current = false;
      }}
      onPointerCancel={() => {
        pointerDownPos.current = null;
        dragTriggered.current = false;
      }}
      className={cn(
        "group relative flex min-w-0 cursor-grab items-start gap-2 rounded-lg border p-2 sm:gap-2.5 sm:p-2.5 transition-[border-color,box-shadow,opacity,transform] duration-200 select-none touch-pan-y active:cursor-grabbing md:touch-none",
        isDragging
          ? "scale-95 border-dashed border-primary bg-primary/5 opacity-35"
          : card.priority === "emergency"
            ? "border-destructive/50 bg-destructive/5"
            : card.isHold
              ? "border-warning/50 bg-warning/5"
              : isServing
                ? "border-primary/40 bg-primary/5 shadow-2xs"
                : "border-border/70 bg-card hover:border-primary/40 hover:shadow-2xs",
      )}
    >
      {/* Queue number */}
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-xl font-semibold tabular-nums",
          large ? "size-14 text-[24px]" : "size-10 text-[15px]",
          card.priority === "emergency"
            ? "bg-destructive text-white"
            : card.priority === "high"
              ? "bg-purple-600 text-white"
              : isServing
                ? "bg-primary text-primary-foreground"
                : card.status === "arrived"
                  ? "bg-primary/12 text-primary"
                  : card.status === "done"
                    ? "bg-muted text-muted-foreground"
                    : "bg-warning/12 text-warning",
        )}
      >
        {card.tokenNo}
      </span>

      <div className="min-w-0 flex-1">
        {/* Name and its flags */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <p className={cn("truncate font-semibold text-foreground", large ? "text-[19px]" : "text-[14px]")}>{card.patientName}</p>
            {card.priority === "emergency" ? <Flag className="bg-destructive/15 text-destructive">Emergency</Flag> : null}
            {card.priority === "high" ? <Flag className="bg-purple-500/15 text-purple-700 dark:text-purple-300">High priority</Flag> : null}
            {/* Booked time now: goes ahead of walk-ins. Late: lost it. (A later time shows as "At …".) */}
            {card.timeSlot && (card.slotState === "due" || card.slotState === "late") && !isServing ? (
              <Flag className={card.slotState === "late" ? "bg-destructive/12 text-destructive" : "bg-primary/12 text-primary"}>
                <Clock className="size-2.5" />
                {card.slotState === "late" ? "Late · " : "Appt "}
                {card.timeSlot.split("-")[0]!.trim()}
              </Flag>
            ) : null}
            {card.isHold ? (
              <Flag className="bg-warning/15 text-warning">
                <Pause className="size-2.5" />
                {card.holdReason || "Hold"}
              </Flag>
            ) : null}
            {card.referredBy?.name ? (
              <Flag className="max-w-[9rem] truncate bg-sky-500/12 text-sky-800 dark:text-sky-200">Ref: {card.referredBy.name}</Flag>
            ) : null}
          </div>
          <StatusPill card={card} isServing={isServing} />
        </div>

        {/* Who, how they booked, how long */}
        <p className={cn("mt-0.5 flex flex-wrap items-center gap-x-1.5 text-muted-foreground", large ? "text-[14px]" : "text-[12px]")}>
          {card.caseId && <span className="font-medium tabular-nums">{card.caseId} ·</span>}
          {doctorLabel ? (
            <>
              <span className="font-medium text-foreground/80">{doctorLabel}</span>
              <span aria-hidden>·</span>
            </>
          ) : null}
          {[card.gender ? (card.gender === "male" ? "M" : card.gender === "female" ? "F" : "O") : null, card.age ? `${card.age}y` : null]
            .filter(Boolean)
            .join(" · ")}
          {card.gender || card.age ? <span aria-hidden>·</span> : null}
          {card.source === "whatsapp" ? (
            <span className="inline-flex items-center gap-0.5 font-medium text-success">
              <MessageCircle className="size-3" />
              WhatsApp
            </span>
          ) : (
            <span>{bookingSourceLabel(card.source, card.online)}</span>
          )}
          {card.online && card.phoneVerified === false ? <span className="font-medium text-warning">· Not verified</span> : null}
          {card.status !== "done" && !isServing ? (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3 opacity-70" />
                {card.waitLabel}
              </span>
            </>
          ) : null}
        </p>

        {/* What happened so far: WhatsApp reply or alert, fee, vitals, prescription, follow-up */}
        {card.patientReply || told || fee || hasVitals || rxCount || card.followUpDate ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {card.patientReply ? <PatientReplyBadge reply={card.patientReply} at={card.patientReplyAt ?? null} timeZone={timeZone} /> : null}
            {told ? <span className={cn("text-[11px] font-medium", told.tone)}>{told.text}</span> : null}
            {fee ? <Flag className={fee.className}>{fee.label}</Flag> : null}
            {fee?.advance ? <Flag className="bg-emerald-500/12 text-emerald-800 dark:text-emerald-200">Adv {currencySymbol}{fee.advance}</Flag> : null}
            {hasVitals ? (
              <Flag className="bg-info/12 text-info">
                <Activity className="size-2.5" />
                {card.vitals?.bpSystolic ? `${card.vitals.bpSystolic}/${card.vitals.bpDiastolic || ""}` : `${card.vitals?.pulse} bpm`}
              </Flag>
            ) : null}
            {rxCount ? (
              <Flag className="bg-success/12 text-success">
                <Pill className="size-2.5" />
                {rxCount} {rxCount === 1 ? "medicine" : "medicines"}
              </Flag>
            ) : null}
            {card.followUpDate ? (
              <Flag className="bg-success/12 text-success">
                <Calendar className="size-2.5" />
                Follow-up {card.followUpDate}
              </Flag>
            ) : null}
          </div>
        ) : null}

        {/* Quick actions; the whole card opens the rest */}
        {actions.length ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {actions.slice(0, 2).map((action) => (
              <ActionButton key={action.key} onClick={action.run} disabled={action.busy} title={action.title} className={action.className}>
                <action.icon className="size-3.5" />
                {action.label}
              </ActionButton>
            ))}
            <GripVertical className="ml-auto hidden size-4 text-muted-foreground/40 md:block md:opacity-0 md:group-hover:opacity-100" aria-hidden />
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** A small flag on a card: a priority, a fee, a medicine count. */
function Flag({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold", className)}>{children}</span>;
}

function ActionButton({ className, children, onClick, disabled, title }: { className?: string; children: React.ReactNode; onClick: () => void; disabled?: boolean; title: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn("inline-flex h-9 sm:h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold ring-1 ring-border/70 transition-colors disabled:opacity-50", className)}
    >
      {children}
    </button>
  );
}

/** Where the visit is, in one word. */
function StatusPill({ card, isServing }: { card: QueueCard; isServing?: boolean }) {
  if (isServing) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-semibold text-primary">
        <span className="size-1.5 animate-pulse rounded-full bg-primary" />
        In room
      </span>
    );
  }
  const map: Record<string, [string, string]> = {
    done: ["Done", "bg-success/12 text-success"],
    no_show: ["No-show", "bg-warning/12 text-warning"],
    cancelled: ["Cancelled", "bg-muted text-muted-foreground line-through"],
    arrived: ["Arrived", "bg-primary/10 text-primary"],
    booked: ["Booked", "bg-muted text-muted-foreground"],
  };
  const [label, className] = map[card.status] ?? map.booked!;
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", className)}>{label}</span>;
}

/** The fee as the desk reads it: amount and paid / due / free. */
function feeLabel(card: QueueCard, currencySymbol: string) {
  if (card.consultationFee === undefined || card.consultationFee === null) return null;
  const fee = card.consultationFee ?? 0;
  const advance = card.advancePaidInr ?? 0;
  const remaining = Math.max(0, Math.round((fee - advance) * 100) / 100);
  if (card.paymentStatus === "paid") return { label: `${currencySymbol}${fee} ${card.paidOnline ? "paid online" : "paid"}`, className: "bg-success/12 text-success", advance: 0 };
  if (card.paymentStatus === "free") return { label: "Free", className: "bg-purple-500/12 text-purple-700 dark:text-purple-300", advance: 0 };
  return { label: `${currencySymbol}${advance > 0 ? remaining : fee} due`, className: "bg-warning/12 text-warning", advance: card.paymentStatus === "pending" && advance > 0 ? advance : 0 };
}
