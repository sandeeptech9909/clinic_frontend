"use client";

import type { DashboardLane } from "@/api/dashboard/dashboard.api";
import type { QueueCard } from "@/api/queue/queue.api";
import { Panel } from "@/components/shell/page";
import { cn } from "@/lib/utils";
import { Banknote, CreditCard, Footprints, Globe, MessageCircle, QrCode, Wallet } from "lucide-react";
import { useMemo } from "react";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

type Totals = {
  collected: number;
  modes: { cash: number; upi: number; card: number; other: number };
  pending: { count: number; amount: number };
  sources: { walkin: number; whatsapp: number; web: number };
  visits: number;
};

function emptyTotals(): Totals {
  return { collected: 0, modes: { cash: 0, upi: 0, card: 0, other: 0 }, pending: { count: 0, amount: 0 }, sources: { walkin: 0, whatsapp: 0, web: 0 }, visits: 0 };
}

/** Adds one visit to the day's totals: money by payment mode, unpaid fees, and how it was booked. */
function addCard(totals: Totals, card: QueueCard) {
  if (card.status === "cancelled") return;
  totals.visits += 1;
  totals.sources[card.source] += 1;
  const fee = card.consultationFee ?? 0;
  if (card.paymentStatus === "paid" && fee > 0) {
    totals.collected += fee;
    const mode = card.paymentMode === "cash" || card.paymentMode === "upi" || card.paymentMode === "card" ? card.paymentMode : "other";
    totals.modes[mode] += fee;
  } else if (card.paymentStatus === "pending" && fee > 0 && card.status !== "booked" && card.status !== "no_show") {
    // Booked-but-not-arrived patients do not owe anything yet.
    totals.pending.count += 1;
    totals.pending.amount += fee;
  }
}

function laneCards(lane: DashboardLane): QueueCard[] {
  return [...(lane.nowServing ? [lane.nowServing] : []), ...lane.waiting, ...lane.done];
}

/**
 * Today's money and footfall at a glance: collected by cash, UPI and card, fees still pending,
 * how patients came in (walk-in, WhatsApp, QR), and each doctor's share. Built from the board the
 * dashboard already loaded, so it costs no extra request.
 */
export function TodayCollection({ lanes, title = "Today's collection" }: { lanes: DashboardLane[]; title?: string }) {
  const { all, byDoctor } = useMemo(() => {
    const all = emptyTotals();
    const byDoctor = lanes.map((lane) => {
      const totals = emptyTotals();
      for (const card of laneCards(lane)) {
        addCard(totals, card);
        addCard(all, card);
      }
      return { id: lane.doctor.id, name: lane.doctor.name, totals };
    });
    return { all, byDoctor: byDoctor.filter((row) => row.totals.visits > 0) };
  }, [lanes]);

  const modes = [
    { key: "cash", label: "Cash", icon: Banknote, value: all.modes.cash },
    { key: "upi", label: "UPI", icon: QrCode, value: all.modes.upi },
    { key: "card", label: "Card", icon: CreditCard, value: all.modes.card },
  ] as const;
  const maxDoctor = Math.max(1, ...byDoctor.map((row) => row.totals.collected));

  return (
    <Panel className="flex flex-col gap-4" aria-label={title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-foreground">{rupees(all.collected)}</p>
          <p className="text-xs text-muted-foreground">Fees marked paid today</p>
        </div>
        <div className={cn("rounded-2xl border px-4 py-2.5", all.pending.amount > 0 ? "border-warning/30 bg-warning/10" : "border-border bg-muted/30")}>
          <p className="text-[11px] font-semibold text-muted-foreground">Pending</p>
          <p className={cn("text-lg font-bold tabular-nums", all.pending.amount > 0 ? "text-warning" : "text-foreground")}>{rupees(all.pending.amount)}</p>
          <p className="text-[11px] text-muted-foreground">
            {all.pending.count} checked in or seen, not paid
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {modes.map((mode) => (
          <div key={mode.key} className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <mode.icon className="size-3.5" />
              {mode.label}
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">{rupees(mode.value)}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">How patients came today · {all.visits}</p>
        <div className="flex flex-wrap gap-2">
          <Source icon={Footprints} label="Walk-in" value={all.sources.walkin} />
          <Source icon={MessageCircle} label="WhatsApp" value={all.sources.whatsapp} />
          <Source icon={Globe} label="QR / online" value={all.sources.web} />
        </div>
      </div>

      {byDoctor.length > 1 ? (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">By doctor</p>
          <ul className="space-y-2">
            {byDoctor.map((row) => (
              <li key={row.id} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-foreground">{row.name}</span>
                  <span className="shrink-0 tabular-nums">
                    <b>{rupees(row.totals.collected)}</b>
                    {row.totals.pending.amount > 0 ? <span className="text-warning"> · {rupees(row.totals.pending.amount)} pending</span> : null}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-success" style={{ width: `${(row.totals.collected / maxDoctor) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {all.visits === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
          <Wallet className="size-4" /> No visits yet today. Payments show here as the desk marks them paid.
        </p>
      ) : null}
    </Panel>
  );
}

function Source({ icon: Icon, label, value }: { icon: typeof Globe; label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs">
      <Icon className="size-3.5 text-primary" />
      {label}
      <b className="tabular-nums">{value}</b>
    </span>
  );
}
