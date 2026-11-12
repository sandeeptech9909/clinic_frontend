"use client";

import { choosePlan, sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { ErrorText, Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Crown, Shield, Sparkles, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const choices = [
  {
    plan: "starter",
    title: "Starter",
    badge: "Solo Practitioner",
    icon: Shield,
    seats: "1 doctor seat",
    detail: "Direct clinic desk and WhatsApp patient pass on shared platform line.",
    features: ["1 Active Doctor", "Live Queue & TV display", "Shared WhatsApp QR pass", "Manual billing & thermal print"],
  },
  {
    plan: "pro",
    title: "Pro",
    badge: "Recommended · 2 Mo Free",
    icon: Zap,
    popular: true,
    seats: "Up to 5 doctor seats",
    detail: "Dedicated WhatsApp consultation line, automated reminders, and receptionist staff logins.",
    features: [
      "Up to 5 Active Doctors",
      "Receptionist team logins",
      "Dedicated WhatsApp number",
      "Auto turn alerts & reminders",
      "Staff notification inbox",
      "Desk UPI payment QR",
    ],
  },
  {
    plan: "enterprise",
    title: "Enterprise",
    badge: "Polyclinic & Hospitals",
    icon: Crown,
    seats: "Up to 50 doctor seats",
    detail: "Multi-department polyclinics with priority SLAs and dedicated support.",
    features: [
      "Up to 50 Active Doctors",
      "Unlimited staff logins",
      "Dedicated WhatsApp lines",
      "Priority support tickets",
      "Custom branding & analytics",
    ],
  },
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
    <Page className="gap-6 max-w-5xl">
      <PageHeader
        title="Choose your clinic plan"
        detail="Select the tier that fits your practice. Pro includes 2 months free trial with full automation."
      />

      <div className="grid gap-4 md:grid-cols-3 items-stretch">
        {choices.map((choice) => {
          const Icon = choice.icon;
          const isPro = choice.plan === "pro";
          const price = prices ? prices[choice.plan] : null;

          return (
            <Panel
              key={choice.plan}
              className={cn(
                "relative flex flex-col justify-between p-5 sm:p-6 transition-all duration-200",
                isPro
                  ? "border-primary/50 shadow-pop ring-2 ring-primary/20 bg-gradient-to-b from-primary/[0.04] to-card"
                  : "border-border/80 shadow-card",
              )}
            >
              {isPro ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-0.5 text-[11px] font-bold text-primary-foreground shadow-brand">
                    <Sparkles className="size-3" />
                    2 Months Free Trial
                  </span>
                </div>
              ) : null}

              <div>
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-xl",
                      isPro
                        ? "bg-primary text-primary-foreground shadow-brand"
                        : choice.plan === "enterprise"
                          ? "bg-purple-500/10 text-purple-700 dark:text-purple-300"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {choice.badge}
                  </span>
                </div>

                <div className="mt-4">
                  <h2 className="text-xl font-bold tracking-tight text-foreground">{choice.title}</h2>
                  <p className="mt-1 text-xs font-semibold text-primary">{choice.seats}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{choice.detail}</p>
                </div>

                {price != null ? (
                  <div className="mt-4 border-t border-border/60 pt-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">
                        {symbol}{price.toLocaleString("en-IN")}
                      </span>
                      <span className="text-xs text-muted-foreground">/ month</span>
                    </div>
                  </div>
                ) : null}

                <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Included features:</p>
                  <ul className="space-y-1.5 text-xs text-foreground/90">
                    {choice.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-2">
                <Button
                  type="button"
                  disabled={choose.isPending}
                  onClick={() => choose.mutate(choice.plan)}
                  className={cn(
                    "w-full h-10 text-xs font-semibold",
                    isPro ? "shadow-brand bg-primary hover:bg-primary/90 text-primary-foreground" : "",
                  )}
                  variant={isPro ? "default" : "outline"}
                >
                  {isPro ? "Start 2-Month Free Trial" : `Choose ${choice.title}`}
                </Button>
              </div>
            </Panel>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 text-xs text-muted-foreground leading-relaxed">
        <p>
          <strong className="text-foreground">Billing details:</strong> Starter and Enterprise plans require ClinicTurn administrative approval. Choosing Pro automatically activates your 2-month trial without requiring upfront credit card details.
        </p>
      </div>

      {error ? <ErrorText>{error}</ErrorText> : null}
    </Page>
  );
}
