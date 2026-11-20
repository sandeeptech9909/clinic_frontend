"use client";

import { ApiError } from "@/api/client";
import { orgMoneyQuery } from "@/api/org/org.api";
import { Panel } from "@/components/shell/page";
import { useQuery } from "@tanstack/react-query";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Enterprise: money across every branch in the org for the selected period. */
export function OrgMoneyPanel({ from, to, enabled }: { from: string; to: string; enabled: boolean }) {
  const money = useQuery(orgMoneyQuery(from, to, enabled && from <= to));

  if (!enabled) return null;
  if (money.isPending) {
    return (
      <Panel>
        <p className="text-sm font-semibold">All branches</p>
        <p className="mt-1 text-sm text-muted-foreground">Loading org totals…</p>
      </Panel>
    );
  }
  if (money.isError) {
    if (money.error instanceof ApiError && money.error.status === 403) return null;
    return (
      <Panel className="text-sm text-destructive">
        {money.error instanceof ApiError ? money.error.message : "Could not load org money."}
      </Panel>
    );
  }
  if (!money.data || money.data.branchCount < 1) return null;

  const { totals, branches } = money.data;

  return (
    <Panel className="flex flex-col gap-3" aria-label="Org money">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">All branches</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {money.data.branchCount} location{money.data.branchCount === 1 ? "" : "s"} · {totals.visits} visits ·{" "}
          {rupees(totals.collected)} collected · {rupees(totals.pendingAmount)} due
        </p>
      </div>
      <ul className="space-y-2">
        {branches.map((row) => (
          <li
            key={row.clinicId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">
                {row.name}
                {row.orgPrimary ? " · Primary" : ""}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {row.visits} visits · Cash {rupees(row.paymentModes.cash)} · UPI {rupees(row.paymentModes.upi)}
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-semibold">{rupees(row.collected)}</p>
              {row.pendingAmount > 0 ? (
                <p className="text-[11px] text-amber-800">Due {rupees(row.pendingAmount)}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
