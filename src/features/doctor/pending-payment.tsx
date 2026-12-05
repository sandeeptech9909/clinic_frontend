"use client";

import { Input } from "@/components/ui/field";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { updateAppointmentPayment } from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { IndianRupee } from "lucide-react";
import { useState } from "react";

/**
 * A visit issued with "Pay later": the doctor sees it and can take the fee during the visit,
 * which matters most in clinics with no receptionist.
 */
export function PendingPayment({
  appointmentId,
  fee,
  advancePaidInr,
  currencySymbol,
}: {
  appointmentId: string;
  fee: number | null | undefined;
  advancePaidInr?: number | null;
  currencySymbol: string;
}) {
  const queryClient = useQueryClient();
  const advance = advancePaidInr ?? 0;
  const remaining =
    fee != null && fee > 0 ? Math.max(0, Math.round((fee - advance) * 100) / 100) : null;
  const [amount, setAmount] = useState(remaining != null && remaining > 0 ? String(remaining) : fee != null && fee > 0 ? String(fee) : "");
  const [error, setError] = useState("");
  const pay = useMutation({
    mutationFn: (mode: "cash" | "upi") =>
      updateAppointmentPayment(appointmentId, {
        // Keep original bill when an online advance already sits on the visit.
        consultationFee: fee != null && fee > 0 && advance > 0 ? fee : Number(amount),
        paymentStatus: "paid",
        paymentMode: mode,
      }),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not mark it paid"),
  });
  const valid = Number.isFinite(Number(amount)) && Number(amount) > 0;
  return (
    <div className="rounded-2xl border border-warning/30 bg-warning/[0.06] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-warning">
          <IndianRupee className="size-4" />
          Fee not paid yet
          {remaining != null && remaining > 0
            ? ` · ${currencySymbol}${remaining}${advance > 0 ? ` left` : ""}`
            : fee != null && fee > 0
              ? ` · ${currencySymbol}${fee}`
              : ""}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {advance > 0
            ? `Online advance ${currencySymbol}${advance} received. Take the rest, then mark paid.`
            : "They chose pay later. Take it now and mark how they paid."}
        </p>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <label className="relative">
          <span className="sr-only">Fee collected</span>
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-muted-foreground">{currencySymbol}</span>
          <Input
            className="h-9 w-28 pl-6 text-[13px] font-semibold tabular-nums"
            inputMode="numeric"
            value={amount}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))}
            placeholder="Fee"
          />
        </label>
        <button
          type="button"
          disabled={!valid || pay.isPending}
          onClick={() => pay.mutate("cash")}
          className="h-9 rounded-lg bg-success px-3 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          Cash received
        </button>
        <button
          type="button"
          disabled={!valid || pay.isPending}
          onClick={() => pay.mutate("upi")}
          className="h-9 rounded-lg border border-success/50 bg-card px-3 text-[13px] font-semibold text-success disabled:opacity-50"
        >
          UPI received
        </button>
      </div>
      {error ? <p className="mt-1.5 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
