"use client";

import { requestPlanChange, sessionQuery } from "@/api/auth/auth.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ClinicNotice = {
  id: string;
  name: string;
  plan: "solo" | "starter" | "pro" | "enterprise";
  timezone?: string;
  subscriptionStatus?: string;
  isTrialExpired?: boolean;
  trialDaysRemaining?: number;
  planRequest?: { plan: string } | null;
};

function clinicToday(timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  }
}

export function PlanExpiryPop({ clinic, owner }: { clinic: ClinicNotice; owner: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const days = clinic.trialDaysRemaining ?? 0;
  const pending = clinic.planRequest?.plan;

  useEffect(() => {
    if (clinic.isTrialExpired || clinic.subscriptionStatus === "active") return;
    if (days < 1 || days > 5) return;
    const key = `clinic-expiry-pop:${clinic.id}:${clinicToday(clinic.timezone || "Asia/Kolkata")}`;
    try {
      if (window.localStorage.getItem(key)) return;
    } catch {
      return;
    }
    setOpen(true);
  }, [clinic.id, clinic.isTrialExpired, clinic.subscriptionStatus, clinic.timezone, days]);

  function dismiss() {
    const key = `clinic-expiry-pop:${clinic.id}:${clinicToday(clinic.timezone || "Asia/Kolkata")}`;
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      // The popup can still close for this visit.
    }
    setOpen(false);
  }

  const ask = useMutation({
    mutationFn: () => requestPlanChange(clinic.plan),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      dismiss();
    },
  });

  const dayLabel = days === 1 ? "1 day" : `${days} days`;

  return (
    <Modal
      open={open}
      title={`Trial ends in ${dayLabel}`}
      description={`${clinic.name} needs a plan before the free trial ends. Renew, upgrade, and downgrade are accepted by ClinicTurn.`}
      onClose={dismiss}
    >
      <div className="mt-2 flex flex-col gap-2">
        {owner ? (
          pending ? (
            <p className="text-sm text-muted-foreground">A {pending} request is already waiting. You will get an email when it is accepted.</p>
          ) : (
            <Button type="button" disabled={ask.isPending} onClick={() => ask.mutate()}>
              {ask.isPending ? "Sending…" : "Ask to renew this plan"}
            </Button>
          )
        ) : (
          <p className="text-sm text-muted-foreground">Ask the clinic owner to request a plan from Settings.</p>
        )}
        {owner ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              dismiss();
              router.push("/app/settings");
            }}
          >
            Choose upgrade or downgrade
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={dismiss}>
          Remind me tomorrow
        </Button>
      </div>
    </Modal>
  );
}
