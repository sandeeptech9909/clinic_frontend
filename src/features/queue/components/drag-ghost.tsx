"use client";

import { type QueueCard } from "@/api/queue/queue.api";

export function DragGhost({ card, x, y }: { card: QueueCard; x: number; y: number }) {
  return (
    <div
      className="pointer-events-none fixed z-100 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/20 bg-linear-to-br from-primary to-primary/90 px-4 py-3 text-primary-foreground shadow-2xl backdrop-blur-md rotate-2"
      style={{ left: x, top: y }}
    >
      <div className="flex items-center gap-2">
        <span className="font-display text-3xl font-extrabold leading-none tabular-nums">#{card.tokenNo}</span>
        <span className="size-2 rounded-full bg-success/70 animate-pulse" />
      </div>
      <p className="mt-1 max-w-44 truncate text-xs font-semibold">{card.patientName}</p>
    </div>
  );
}
