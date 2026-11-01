"use client";

import { choosePlan, sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

const choices = [
  { plan: "starter", title: "Starter", detail: "One doctor. No free trial — ask ClinicTurn admin (1 month or 1 year)." },
  { plan: "pro", title: "Pro", detail: "Only self-serve free option: 2 months. After that, admin approves paid time." },
  { plan: "enterprise", title: "Enterprise", detail: "Larger clinics. No free trial — ask ClinicTurn admin." },
] as const;

export function ChoosePlanScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const [error, setError] = useState("");
  const clinic = session.data?.clinic;
  const prices = clinic?.planPrices;
  const symbol = clinic?.currencySymbol || "₹";

  const choose = useMutation({
    mutationFn: (plan: "starter" | "pro" | "enterprise") => choosePlan(plan),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save the plan."),
  });

  return (
    <Page className="gap-4">
      <PageHeader title="Choose a plan" detail="The clinic is empty until you add doctors from the desk." />
      <div className="grid gap-3 md:grid-cols-3">
        {choices.map((choice) => (
          <Panel key={choice.plan} className="flex flex-col gap-3 p-4">
            <div>
              <h2 className="text-lg font-semibold">{choice.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{choice.detail}</p>
              {prices ? <p className="mt-2 text-sm font-medium">{symbol}{prices[choice.plan].toLocaleString()} / month</p> : null}
            </div>
            <Button type="button" disabled={choose.isPending} onClick={() => choose.mutate(choice.plan)}>
              {choice.plan === "pro" ? "Start 2 months free" : `Ask for ${choice.title}`}
            </Button>
          </Panel>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Starter and Enterprise wait for admin to approve 1 month or 1 year — login stays locked after a lapsed trial until then. Choosing Pro starts the 2-month free trial.</p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </Page>
  );
}
