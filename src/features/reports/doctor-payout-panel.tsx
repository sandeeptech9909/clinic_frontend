"use client";

import { ApiError } from "@/api/client";
import { doctorPayoutsQuery, markDoctorPayoutPaid } from "@/api/reports/reports.api";
import { Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Enterprise: doctor (or lab counter) share of collected fees + mark paid. */
export function DoctorPayoutPanel({ from, to, enabled }: { from: string; to: string; enabled: boolean }) {
  const queryClient = useQueryClient();
  const payouts = useQuery(doctorPayoutsQuery(from, to, enabled && from <= to));

  const markPaid = useMutation({
    mutationFn: (doctorId: string) => markDoctorPayoutPaid({ doctorId, from, to }),
    onSuccess: async () => {
      toast.success("Payout marked paid.");
      await queryClient.invalidateQueries({ queryKey: ["doctor-payouts", from, to] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not mark payout"),
  });

  if (!enabled) return null;
  const isLab = payouts.data?.kind === "lab";
  const title = isLab ? "Counter payouts" : "Doctor payouts";
  const entity = isLab ? "counter" : "doctor";

  if (payouts.isPending) {
    return (
      <Panel>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">Loading share ledger…</p>
      </Panel>
    );
  }
  if (payouts.isError) {
    if (payouts.error instanceof ApiError && payouts.error.status === 403) return null;
    return (
      <Panel className="text-sm text-destructive">
        {payouts.error instanceof ApiError ? payouts.error.message : "Could not load payouts."}
      </Panel>
    );
  }
  if (!payouts.data) return null;

  const { doctors, history, totals } = payouts.data;
  const needsShare = doctors.some((row) => row.sharePercent == null);

  return (
    <Panel className="flex flex-col gap-3" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Gross {rupees(totals.grossInr)} · Share {rupees(totals.doctorShareInr)} · Still due{" "}
            {rupees(totals.balanceInr)}
          </p>
        </div>
        {needsShare ? (
          <Button render={<Link href="/app/doctors" />} nativeButton={false} size="sm" variant="outline">
            Set share %
          </Button>
        ) : null}
      </div>
      <ul className="space-y-2">
        {doctors.map((row) => (
          <li
            key={row.doctorId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{row.doctorName}</p>
              <p className="text-[11px] text-muted-foreground">
                {row.sharePercent == null
                  ? `Share % not set on this ${entity}`
                  : `${row.sharePercent}% of ${rupees(row.grossInr)} = ${rupees(row.doctorShareInr)}`}
                {row.alreadyPaidInr > 0 ? ` · paid ${rupees(row.alreadyPaidInr)}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums font-semibold">
                {row.sharePercent == null
                  ? "—"
                  : row.balanceInr > 0
                    ? rupees(row.balanceInr)
                    : "Settled"}
              </span>
              {row.balanceInr > 0 && row.sharePercent != null ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  loading={markPaid.isPending && markPaid.variables === row.doctorId}
                  disabled={markPaid.isPending}
                  onClick={() => markPaid.mutate(row.doctorId)}
                >
                  Mark paid
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {history.length > 0 ? (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold text-muted-foreground">Payout history ({history.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {history.slice(0, 12).map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {row.doctorName} · {row.fromDate} → {row.toDate}
                  {row.note ? ` · ${row.note}` : ""}
                </span>
                <span className="tabular-nums font-semibold">{rupees(row.amountPaidInr)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Panel>
  );
}
