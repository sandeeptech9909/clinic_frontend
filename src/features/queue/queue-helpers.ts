"use client";

import { ApiError } from "@/api/client";
import { applyVisit, type Queue, type QueueCard, type VisitStatus } from "@/api/queue/queue.api";
import { type QueryClient } from "@tanstack/react-query";

export type Lane = "waiting" | "serving" | "done";

export type DropLane = "waiting" | "serving" | "done";

export type DragState = {
  cardId: string;
  x: number;
  y: number;
  over: DropLane | null;
};

export type QueueFilter = "all" | "waiting" | "emergency" | "hold" | "whatsapp" | "walkin" | "web";

export function playCallingChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.32);
  } catch {}
}

export function labelStatus(card: QueueCard) {
  if (card.status === "in_consultation") return "with doctor";
  if (card.status === "no_show") return "no-show";
  return card.status.replaceAll("_", " ");
}

export function acceptDrop(card: QueueCard, lane: string | null): DropLane | null {
  if (lane === "serving") {
    if (card.status !== "in_consultation") return "serving";
  }
  if (lane === "done") {
    if (card.status !== "done") return "done";
  }
  if (lane === "waiting") {
    if (card.status !== "arrived" && card.status !== "booked") return "waiting";
  }
  return null;
}

export function laneFromPoint(x: number, y: number) {
  const node = document.elementFromPoint(x, y);
  return node?.closest("[data-lane]")?.getAttribute("data-lane") ?? null;
}

export function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Something went wrong";
}

export async function snapshotQueue(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: ["queue"] });
  return queryClient.getQueriesData<Queue>({ queryKey: ["queue"] });
}

export function writeVisit(queryClient: QueryClient, cardId: string, status: VisitStatus) {
  queryClient.setQueriesData<Queue>({ queryKey: ["queue"] }, (current) =>
    current ? applyVisit(current, cardId, status) : current,
  );
}

export function restoreQueue(
  queryClient: QueryClient,
  previous: Array<[readonly unknown[], Queue | undefined]> | undefined,
) {
  previous?.forEach(([key, data]) => {
    queryClient.setQueryData(key, data);
  });
}
