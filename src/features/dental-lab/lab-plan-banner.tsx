"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createPlanPaymentLink } from "@/api/settings/settings.api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LAB_ANNUAL, LAB_MONTHLY, labInr } from "@/features/dental-lab/lab-price";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";


/**
 * The dental lab's plan in its last 5 days (trial, paid or free), with Razorpay buttons for a year
 * or a month. Paying early adds on.
 */
export function LabPlanBanner() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const owner = session.data?.role === "owner";
  const pay = useMutation({
    mutationFn: (months: 1 | 12) => createPlanPaymentLink("pro", months),
    onSuccess: (link) => window.location.assign(link.url),
  });
  if (!clinic || clinic.kind !== "dental_lab") return null;
  const trialing = clinic.subscriptionStatus === "trialing";
  const days = trialing ? clinic.trialDaysRemaining : (clinic.planDaysRemaining ?? null);
  // As on a clinic's desk: the plan shows in the sidebar, and only its last 5 days get a notice here.
  if (days === null || days > 5) return null;
  const urgent = days <= 3;
  const when = days <= 0 ? "ends today" : days === 1 ? "ends tomorrow" : `ends in ${days} days`;
  return (
    <section
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
        urgent ? "border-destructive/30 bg-destructive/5" : "border-primary/25 bg-primary/5",
      )}
      role="status"
    >
      <div className="flex items-start gap-3">
        <CalendarClock className={cn("mt-0.5 size-5 shrink-0", urgent ? "text-destructive" : "text-primary")} />
        <div>
          <p className="text-sm font-semibold">{trialing ? `Your free trial ${when}` : `Your Dental Lab plan ${when}`}</p>
          <p className="text-xs text-muted-foreground">
            {owner
              ? `Pay ${labInr(LAB_ANNUAL)} for a year or ${labInr(LAB_MONTHLY)} for a month. The new period starts when this one ends, so paying early loses nothing.`
              : "Ask the lab owner to renew, so the desk stays open."}
          </p>
          {pay.isError ? <p className="mt-1 text-xs text-destructive">{pay.error instanceof ApiError ? pay.error.message : "Could not open the payment page."}</p> : null}
        </div>
      </div>
      {owner && clinic.onlinePaymentAvailable ? (
        <div className="flex shrink-0 gap-2">
          <Button size="sm" disabled={pay.isPending} onClick={() => pay.mutate(12)}>
            {labInr(LAB_ANNUAL)} / year
          </Button>
          <Button size="sm" variant="outline" disabled={pay.isPending} onClick={() => pay.mutate(1)}>
            {labInr(LAB_MONTHLY)} / month
          </Button>
        </div>
      ) : null}
    </section>
  );
}
