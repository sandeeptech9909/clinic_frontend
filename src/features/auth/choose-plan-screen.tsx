"use client";

import { choosePlan, sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

const choices = [
  { plan: "starter", title: "Starter", seats: "1 doctor", detail: "No free trial; ClinicTurn switches it on for 1 month or 1 year." },
  { plan: "pro", title: "Pro", seats: "Up to 5 doctors", detail: "Free for 2 months, then a paid plan." },
  { plan: "enterprise", title: "Enterprise", seats: "Up to 50 doctors", detail: "No free trial; ask ClinicTurn." },
] as const;

export function ChoosePlanScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const [error, setError] = useState("");
  const clinic = session.data?.clinic;
  const prices = clinic?.planPrices;
  const symbol = "₹";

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
      <PageHeader title="Choose a plan" detail="Pick the plan that fits your clinic. Pro is free for 2 months; Starter and Enterprise are switched on by ClinicTurn." />
      <div className="grid gap-3 md:grid-cols-3">
        {choices.map((choice) => (
          <Panel key={choice.plan} className="flex flex-col gap-3 p-4">
            <div>
              <h2 className="text-lg font-semibold">{choice.title}</h2>
              <p className="mt-1 text-sm font-medium text-foreground">
                {choice.seats}
                {clinic?.planMessages ? ` · ${clinic.planMessages[choice.plan].toLocaleString("en-IN")} WhatsApp messages a month` : ""}
              </p>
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
