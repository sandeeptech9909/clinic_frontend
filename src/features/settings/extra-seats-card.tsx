"use client";

import { ApiError } from "@/api/client";
import { sessionQuery } from "@/api/auth/auth.api";
import { changeSeats, seatsQuery, type SeatKind, type SeatSummary } from "@/api/settings/settings.api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Headset, Minus, Plus, Stethoscope, Truck } from "lucide-react";
import { useState } from "react";

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

const ROWS: Record<SeatKind, { label: string; icon: typeof Stethoscope; price: keyof SeatSummary["prices"] }> = {
  doctors: { label: "Doctors", icon: Stethoscope, price: "doctor" },
  reception: { label: "Reception logins", icon: Headset, price: "reception" },
  collectors: { label: "Collector logins", icon: Truck, price: "collector" },
  branches: { label: "Branches", icon: Building2, price: "branch" },
};

/**
 * Settings → Plan → Extra seats: the owner adds seats on top of the plan (shared by all branches),
 * sees the new monthly total, and pays only for the days left in this period.
 */
export function ExtraSeatsCard() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const seats = useQuery({ ...seatsQuery, enabled: isOwner });
  if (!isOwner) return null;
  return (
    <section id="extra-seats" className="mt-4 rounded-2xl border border-border/70 bg-card p-4">
      <h3 className="text-sm font-semibold tracking-tight">Extra seats</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Seats are shared by all your branches. Need one more doctor or login? Add it here instead of changing plan.
      </p>
      {seats.isPending ? (
        <div className="mt-3 flex flex-col gap-2">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ) : seats.isError ? (
        <p className="mt-3 text-xs text-destructive">{seats.error instanceof ApiError ? seats.error.message : "Could not load seats."}</p>
      ) : (
        <SeatsEditor key={JSON.stringify(seats.data.extraSeats)} data={seats.data} />
      )}
    </section>
  );
}

function SeatsEditor({ data }: { data: SeatSummary }) {
  const queryClient = useQueryClient();
  const [wanted, setWanted] = useState(data.extraSeats);
  const save = useMutation({
    mutationFn: () => changeSeats(Object.fromEntries(data.kinds.map((key) => [key, wanted[key]]))),
    onSuccess: async (result) => {
      if (result.url) {
        window.location.assign(result.url);
        return;
      }
      queryClient.setQueryData(seatsQuery.queryKey, result.summary);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });

  const monthly = (seats: SeatSummary["extraSeats"]) => data.kinds.reduce((sum, key) => sum + seats[key] * data.prices[ROWS[key].price], 0);
  const changed = data.kinds.some((key) => wanted[key] !== data.extraSeats[key]);
  const adds = data.kinds.some((key) => wanted[key] > data.extraSeats[key]);
  const newMonthly = data.planMonthly + monthly(wanted);
  const period = data.months === 12 ? "year" : "month";
  const periodPrice = (amount: number) => (data.months === 12 ? amount * 10 : amount);

  return (
    <div className="mt-3 flex flex-col gap-2">
      <ul className="divide-y divide-border/70 rounded-xl border border-border/80">
        {data.kinds.map((key) => {
          const row = ROWS[key];
          const total = data.total[key] - data.extraSeats[key] + wanted[key];
          const lowest = Math.max(0, data.extraSeats[key] - Math.max(0, data.total[key] - data.inUse[key]));
          return (
            <li key={key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <row.icon className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{row.label}</p>
                <p className="text-[11px] text-muted-foreground">
                  Plan {data.planSeats[key]}
                  {data.bonusSeats[key] > 0 ? ` · ${data.bonusSeats[key]} free` : ""} · {data.inUse[key]} in use · {total} in all ·{" "}
                  {rupees(data.prices[row.price])}/month each
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`One ${row.label.toLowerCase()} seat less`}
                  disabled={wanted[key] <= lowest || save.isPending}
                  onClick={() => setWanted({ ...wanted, [key]: wanted[key] - 1 })}
                  className="grid size-8 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-label={`Extra ${row.label.toLowerCase()}`}>
                  +{wanted[key]}
                </span>
                <button
                  type="button"
                  aria-label={`One ${row.label.toLowerCase()} seat more`}
                  disabled={!data.canBuy || save.isPending}
                  onClick={() => setWanted({ ...wanted, [key]: wanted[key] + 1 })}
                  className="grid size-8 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl bg-muted/30 px-3 py-2.5 text-xs">
        <p className="flex justify-between gap-2">
          <span className="text-muted-foreground">Plan</span>
          <span className="tabular-nums">{rupees(data.planMonthly)}/month</span>
        </p>
        <p className="flex justify-between gap-2">
          <span className="text-muted-foreground">Extra seats</span>
          <span className="tabular-nums">{rupees(monthly(wanted))}/month</span>
        </p>
        <p className="mt-1 flex justify-between gap-2 border-t border-border/70 pt-1 font-semibold">
          <span>Next renewal</span>
          <span className="tabular-nums">
            {rupees(periodPrice(newMonthly))}/{period}
          </span>
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          GST extra. {data.months === 12 ? "A year of a seat costs 10 months. " : ""}
          {adds ? "New seats start once paid: you pay only for the days left in this period. " : ""}
          Fewer seats apply at once; there is no refund for the days left.
        </p>
      </div>

      {!data.canBuy && data.whyNot ? <p className="text-[11px] text-muted-foreground">{data.whyNot}</p> : null}
      {save.error ? <p className="text-xs text-destructive">{save.error instanceof ApiError ? save.error.message : "Could not save seats."}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          More than Enterprise? That is <b className="text-foreground">Custom</b>: Enterprise plus the extra seats you need.
        </p>
        <Button type="button" disabled={!changed || save.isPending} onClick={() => save.mutate()} className={cn("h-8 text-xs font-semibold")}>
          {save.isPending ? "Saving…" : adds ? "Pay and add seats" : "Save seats"}
        </Button>
      </div>
    </div>
  );
}
