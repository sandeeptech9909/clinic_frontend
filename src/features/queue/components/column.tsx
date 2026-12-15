"use client";

import { type QueueCard } from "@/api/queue/queue.api";
import { cn } from "@/lib/utils";
import { DragState, Lane } from "../queue-helpers";
import { ModernQueueCard } from "./modern-queue-card";

export function Column({
  title,
  subtitle,
  badgeColor,
  topBorder,
  lane,
  isServingLane,
  cards,
  drag,
  onDragStart,
  onOpen,
  onPrint,
  onRemind,
  remindingId,
  onPayRemind,
  payRemindingId,
  timeZone = "Asia/Kolkata",
  emptyText = "No patients here",
  emptyHint,
  onArrive,
  onCallIn,
  doctorLabelOf,
  onQuickPay,
  allowUpi,
  onTakeFee,
  large,
  collapsed,
  onToggleCollapsed,
}: {
  onQuickPay?: (card: QueueCard, mode: "cash" | "upi") => void;
  allowUpi?: boolean;
  onTakeFee?: (card: QueueCard) => void;
  large?: boolean;
  /** Folded away: just the title and how many, with a button to open it. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onArrive?: (card: QueueCard) => void;
  /** Gets the card when that doctor's room is free; undefined hides Call in. */
  onCallIn?: (card: QueueCard) => ((card: QueueCard) => void) | undefined;
  doctorLabelOf?: (card: QueueCard) => string | undefined;
  emptyText?: string;
  emptyHint?: string;
  title: string;
  subtitle?: string;
  badgeColor: string;
  topBorder: string;
  lane: Lane;
  isServingLane?: boolean;
  cards: QueueCard[];
  drag: DragState | null;
  onDragStart: (drag: DragState) => void;
  onOpen: (id: string) => void;
  onPrint?: (card: QueueCard) => void;
  onRemind?: (card: QueueCard) => void;
  remindingId?: string | null;
  onPayRemind?: (card: QueueCard) => void;
  payRemindingId?: string | null;
  timeZone?: string;
}) {
  const hot = drag?.over === lane;

  return (
    <section
      data-lane={lane}
      className={cn(
        "flex max-h-[60dvh] min-w-0 flex-col gap-2 rounded-lg border bg-card p-2 sm:p-2.5 select-none lg:h-full lg:min-h-0 lg:max-h-none lg:flex-1",
        // On a phone the lanes stack, so an empty one stays short instead of pushing the others off screen.
        cards.length === 0 || collapsed ? "min-h-0" : "min-h-60",
        collapsed && "lg:h-auto lg:flex-none lg:self-start",
        topBorder,
        isServingLane
          ? "border-primary/40 bg-linear-to-b from-primary/5 via-card to-card"
          : "border-border/80",
        hot && "ring-2 ring-primary border-primary bg-primary/10 scale-[1.008] shadow-md",
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-1 py-0.5 border-b border-border/50 pb-2 shrink-0">
        <div className="flex items-center gap-2">
          {isServingLane ? (
            <span className="relative flex size-2.5">
              <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-primary" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
            </span>
          ) : (
            <span className="size-2 rounded-full bg-muted-foreground/40" />
          )}
          <div>
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
            {subtitle && <p className="text-[11.5px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={cn("min-w-7 rounded-full border px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums", badgeColor)}>
            {cards.length}
          </span>
          {onToggleCollapsed ? (
            <button type="button" onClick={onToggleCollapsed} className="rounded-lg px-2 py-1 text-[12px] font-semibold text-primary hover:bg-primary/8" aria-expanded={!collapsed}>
              {collapsed ? "Show" : "Hide"}
            </button>
          ) : null}
        </div>
      </div>

      {/* Empty Lane State or Cards List */}
      {collapsed ? null : cards.length === 0 ? (
        <div className={cn("flex flex-1 min-h-0 flex-col items-center justify-center rounded-xl p-5 text-center", hot ? "border border-dashed border-primary/50" : "")}>
          <p className="text-[13px] font-medium text-muted-foreground">{drag && hot ? "Drop the patient here" : emptyText}</p>
          {!drag && emptyHint ? <p className="mt-1 max-w-[16rem] text-[12px] text-muted-foreground/80">{emptyHint}</p> : null}
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto sm:pr-1">
          {cards.map((card) => (
            <ModernQueueCard
              key={card.id}
              card={card}
              isServing={isServingLane}
              isDragging={drag?.cardId === card.id}
              onDragStart={onDragStart}
              onOpen={() => onOpen(card.id)}
              onPrint={onPrint}
              onRemind={onRemind}
              reminding={remindingId === card.id}
              onPayRemind={onPayRemind}
              payReminding={payRemindingId === card.id}
              timeZone={timeZone}
              onArrive={onArrive}
              onCallIn={onCallIn?.(card)}
              doctorLabel={doctorLabelOf?.(card)}
              onQuickPay={onQuickPay}
              allowUpi={allowUpi}
              onTakeFee={onTakeFee}
              large={large}
            />
          ))}
        </div>
      )}
    </section>
  );
}
