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
}: {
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
        "flex max-h-[60dvh] flex-col gap-2 rounded-2xl border bg-card p-2.5 select-none lg:h-full lg:min-h-0 lg:max-h-none lg:flex-1",
        // On a phone the lanes stack, so an empty one stays short instead of pushing the others off screen.
        cards.length === 0 ? "min-h-0" : "min-h-60",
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
            <h2 className="font-display text-sm font-bold tracking-tight text-foreground">
              {title}
            </h2>
            {subtitle && <p className="text-[10px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>

        <span className={cn("rounded-md border px-2 py-0.5 font-display text-xs font-bold tabular-nums", badgeColor)}>
          {cards.length}
        </span>
      </div>

      {/* Empty Lane State or Cards List */}
      {cards.length === 0 ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center p-4 text-center rounded-xl border border-dashed border-border/60 bg-muted/20 lg:p-6">
          <p className="text-xs font-medium text-muted-foreground">
            {drag && hot ? "Drop patient card here" : "No patients in this lane"}
          </p>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col gap-2 overflow-y-auto pr-1">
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
            />
          ))}
        </div>
      )}
    </section>
  );
}
