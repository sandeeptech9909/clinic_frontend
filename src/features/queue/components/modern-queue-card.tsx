"use client";

import { bookingSourceLabel } from "@/lib/booking-source";
import { type QueueCard } from "@/api/queue/queue.api";
import { formatClinicLiveTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Activity, BellRing, Calendar, CheckCircle2, Clock, GripVertical, MessageCircle, Pause, Pill, Printer, Wallet } from "lucide-react";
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
  onPrint,
  onRemind,
  reminding,
  onPayRemind,
  payReminding,
  timeZone = "Asia/Kolkata",
}: {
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
        "group relative flex items-center justify-between gap-3 rounded-xl border p-3 transition-all duration-200 cursor-grab active:cursor-grabbing select-none touch-pan-y md:touch-none",
        isDragging
          ? "opacity-35 scale-95 border-dashed border-primary bg-primary/5"
          : card.priority === "emergency"
          ? "border-destructive/60 bg-destructive/5 ring-1 ring-destructive/30"
          : card.isHold
          ? "border-warning/60 bg-warning/5 ring-1 ring-warning/30"
          : isServing
          ? "border-primary/50 bg-linear-to-r from-card via-card to-primary/10 ring-1 ring-primary/30 shadow-xs hover:shadow-sm"
          : "border-border/70 bg-card hover:border-primary/40 hover:shadow-2xs",
      )}
    >
      {/* Left: Token Badge & Patient Info */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Token Badge */}
        <div
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl font-display font-black leading-none tabular-nums shadow-2xs",
            card.priority === "emergency"
              ? "bg-destructive text-white ring-2 ring-destructive/50 text-base animate-pulse font-black"
              : card.priority === "high"
              ? "bg-purple-600 text-white ring-2 ring-purple-500/40 text-base font-black"
              : card.isHold
              ? "bg-warning/20 text-warning border border-warning/40 text-base"
              : isServing
              ? "bg-primary text-white ring-2 ring-primary/30 text-lg"
              : card.status === "arrived"
              ? "bg-primary/15 text-primary text-base"
              : card.status === "done"
              ? "bg-muted text-muted-foreground text-sm"
              : "bg-warning/10 text-warning border border-warning/20 text-base",
          )}
        >
          <span>#{card.tokenNo}</span>
        </div>

        {/* Patient Details */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="truncate font-semibold text-foreground text-xs sm:text-sm group-hover:text-primary transition-colors">
              {card.patientName}
            </p>
            {card.priority === "emergency" && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-destructive/20 text-destructive font-black px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
                ⚡ Emergency
              </span>
            )}
            {card.priority === "high" && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-300 font-bold px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
                VIP
              </span>
            )}
            {card.patientReply ? (
              <PatientReplyBadge reply={card.patientReply} at={card.patientReplyAt ?? null} timeZone={timeZone} />
            ) : null}
            {card.isHold && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-warning/20 text-warning font-bold px-1.5 py-0.5 text-[9px]">
                <Pause className="size-2" />
                <span>{card.holdReason || "Hold"}</span>
              </span>
            )}
            {card.referredBy?.name ? (
              <span
                className="inline-flex max-w-[9rem] items-center truncate rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-800 dark:text-sky-200"
                title={`Referred by ${card.referredBy.name}`}
              >
                Ref: {card.referredBy.name}
              </span>
            ) : null}
          </div>

          {told ? <p className={cn("mt-0.5 text-[10px] font-semibold leading-tight", told.tone)}>{told.text}</p> : null}
          <div className="mt-1 flex flex-wrap gap-1">
          {onRemind && !isServing && canRemind(card) ? (
            <button
              type="button"
              disabled={reminding}
              onClick={(e) => {
                e.stopPropagation();
                onRemind(card);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
              title={`Ask ${card.patientName} on WhatsApp to come in now`}
              aria-label={`Remind ${card.patientName} to come in`}
            >
              <BellRing className="size-3" />
              Remind
            </button>
          ) : null}
          {onPayRemind &&
          card.paymentStatus === "pending" &&
          (card.consultationFee ?? 0) > 0 &&
          Math.max(0, (card.consultationFee ?? 0) - (card.advancePaidInr ?? 0)) > 0 &&
          card.status !== "cancelled" &&
          card.status !== "no_show" &&
          card.hasWhatsApp !== false ? (
            <button
              type="button"
              disabled={payReminding}
              onClick={(e) => {
                e.stopPropagation();
                onPayRemind(card);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 transition-colors hover:bg-amber-500/25 disabled:opacity-50 dark:text-amber-100"
              title={`Ask ${card.patientName} on WhatsApp to pay the remaining fee`}
              aria-label={`Send pay reminder to ${card.patientName}`}
            >
              <Wallet className="size-3" />
              Pay
            </button>
          ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            {card.gender ? (
              <span className="font-semibold text-foreground/80">
                {card.gender === "male" ? "M" : card.gender === "female" ? "F" : "O"}
              </span>
            ) : null}
            {card.gender ? <span>·</span> : null}
            {card.age ? <span>{card.age}y</span> : null}
            {card.age ? <span>·</span> : null}

            {card.source === "whatsapp" ? (
              <span className="inline-flex items-center gap-0.5 text-success font-semibold">
                <MessageCircle className="size-2.5" />
                <span>WA</span>
              </span>
            ) : (
              <span className="text-muted-foreground font-medium">{bookingSourceLabel(card.source, card.online)}</span>
            )}
            {card.online && card.phoneVerified === false ? (
              <span className="rounded bg-warning/15 px-1 font-semibold text-warning" title="Booked online before WhatsApp codes were on: the number was not checked">
                Not verified
              </span>
            ) : null}

            <span>·</span>
            <span className="flex items-center gap-1 font-mono">
              <Clock className="size-2.5 opacity-70" />
              <span>{card.waitLabel}</span>
            </span>

            {card.consultationFee !== undefined && card.consultationFee !== null ? (
              <>
                <span>·</span>
                {(() => {
                  const fee = card.consultationFee ?? 0;
                  const adv = card.advancePaidInr ?? 0;
                  const remaining = Math.max(0, Math.round((fee - adv) * 100) / 100);
                  const dueLabel =
                    card.paymentStatus === "pending" && adv > 0
                      ? `${currencySymbol}${remaining} Due`
                      : `${currencySymbol}${fee} ${
                          card.paymentStatus === "paid"
                            ? card.paidOnline
                              ? "Paid online"
                              : "Paid"
                            : card.paymentStatus === "free"
                              ? "Free"
                              : "Due"
                        }`;
                  return (
                    <>
                      <span
                        className={cn(
                          "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                          card.paymentStatus === "paid"
                            ? "bg-success/15 text-success border border-success/30"
                            : card.paymentStatus === "free"
                              ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                              : "bg-warning/15 text-warning border border-warning/30",
                        )}
                      >
                        <span>{dueLabel}</span>
                      </span>
                      {card.paymentStatus === "pending" && adv > 0 ? (
                        <span
                          className="inline-flex items-center rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                          title={`Online advance ${currencySymbol}${adv}; bill ${currencySymbol}${fee}`}
                        >
                          Adv {currencySymbol}{adv}
                        </span>
                      ) : null}
                    </>
                  );
                })()}
              </>
            ) : null}

            {card.vitals && (card.vitals.bpSystolic || card.vitals.pulse) ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-info/15 text-info font-medium px-1.5 py-0.5 text-[10px]">
                  <Activity className="size-2.5" />
                  <span>{card.vitals.bpSystolic ? `${card.vitals.bpSystolic}/${card.vitals.bpDiastolic || ""}` : `${card.vitals.pulse}bpm`}</span>
                </span>
              </>
            ) : null}

            {card.digitalRx && card.digitalRx.medicines.length > 0 ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-success/15 text-success font-bold px-1.5 py-0.5 text-[10px]">
                  <Pill className="size-2.5" />
                  <span>{card.digitalRx.medicines.length} Meds</span>
                </span>
              </>
            ) : null}

            {card.followUpDate ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded-md bg-success/15 border border-success/30 px-1.5 py-0.5 text-[10px] font-bold text-success">
                  <Calendar className="size-2.5" />
                  <span>{card.followUpDate}</span>
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right: Actions, Status Pill & Drag Grip Indicator */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onPrint && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrint(card);
            }}
            className="grid min-h-10 min-w-10 place-items-center rounded-md text-muted-foreground/70 hover:text-success hover:bg-success/10 transition-colors cursor-pointer"
            title="Print OPD Token Slip"
          >
            <Printer className="size-3.5" />
          </button>
        )}

        {isServing ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/15 border border-primary/30 px-2.5 py-1 text-xs font-bold text-primary shadow-2xs">
            <span className="relative flex size-2">
              <span className="pulse-ring-active absolute inline-flex h-full w-full rounded-full bg-primary" />
              <span className="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
            <span>In Room</span>
          </span>
        ) : card.status === "done" ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-success/15 border border-success/30 px-2.5 py-1 text-xs font-bold text-success">
            <CheckCircle2 className="size-3.5" />
            <span>Done</span>
          </span>
        ) : card.status === "no_show" ? (
          <span className="inline-flex items-center rounded-lg bg-warning/15 border border-warning/30 px-2.5 py-1 text-xs font-bold text-warning">
            No-show
          </span>
        ) : card.status === "cancelled" ? (
          <span className="inline-flex items-center rounded-lg bg-muted border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground line-through decoration-muted-foreground/60">
            Cancelled
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-lg bg-muted/80 border border-border/80 px-2 py-1 text-xs font-medium text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground transition-colors">
            <GripVertical className="size-3 text-muted-foreground/60" />
            <span>{card.status === "booked" ? "Booked" : "Arrived"}</span>
          </span>
        )}
      </div>
    </article>
  );
}
