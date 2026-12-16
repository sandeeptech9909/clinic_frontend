"use client";

import { choosePlan, deskEntryPath, sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createPlanPaymentLink } from "@/api/settings/settings.api";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { OnboardingFrame } from "./onboarding-frame";
import { PlanCard } from "./plan-card";
import { planCatalogFor, type Billing, type Plan } from "./plan-catalog";

export const SIGNUP_STEPS = ["Clinic", "You", "Verify", "Password", "Plan", "Setup"] as const;
/** How long to wait for Razorpay's webhook after the owner comes back from paying. */
const CONFIRM_WINDOW_MS = 2 * 60 * 1000;

/**
 * The last signup step, after the account exists and outside the desk. Solo, Starter and Pro start the free
 * trial; any plan can be paid now on Razorpay for 1 month or 1 year. Back from Razorpay (?paid=1), the page
 * waits for the payment webhook to open the plan, then enters the desk.
 */
export function OnboardingPlanScreen() {
  const router = useRouter();
  const search = useSearchParams();
  const queryClient = useQueryClient();
  const returnedFromPayment = search.get("paid") === "1";
  const [billing, setBilling] = useState<Billing>(12);
  const [busy, setBusy] = useState<{ plan: Plan; kind: "trial" | "pay" | "request" } | null>(null);
  const [error, setError] = useState("");
  const [waitedOut, setWaitedOut] = useState(false);

  const session = useQuery({
    ...sessionQuery,
    // While a payment is being confirmed, check every few seconds for the plan to open.
    refetchInterval: returnedFromPayment && !waitedOut ? 3000 : false,
  });
  const clinic = session.data?.clinic;
  const isOwner = session.data?.role === "owner";
  const online = Boolean(clinic?.onlinePaymentAvailable);

  useEffect(() => {
    if (session.isError) router.replace("/login");
  }, [session.isError, router]);

  // Plan already chosen (or the payment just opened it): straight to the desk.
  useEffect(() => {
    if (session.data && (!isOwner || clinic?.needsPlanChoice === false)) router.replace(deskEntryPath(session.data));
  }, [session.data, isOwner, clinic?.needsPlanChoice, router]);

  useEffect(() => {
    if (!returnedFromPayment) return;
    const timer = window.setTimeout(() => setWaitedOut(true), CONFIRM_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [returnedFromPayment]);

  const choose = useMutation({
    mutationFn: (plan: Plan) => choosePlan(plan),
    onSuccess: async () => {
      const next = await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
      router.replace(deskEntryPath(next));
    },
    onError: (reason) => {
      setBusy(null);
      setError(reason instanceof ApiError ? reason.message : "That did not save. Try again.");
    },
  });

  const pay = useMutation({
    mutationFn: (plan: Plan) => createPlanPaymentLink(plan, billing, "onboarding"),
    onSuccess: (result) => window.location.assign(result.url),
    onError: (reason) => {
      setBusy(null);
      setError(reason instanceof ApiError ? reason.message : "The payment page could not be opened. Try again.");
    },
  });

  const working = choose.isPending || pay.isPending;

  if (!session.data || clinic?.needsPlanChoice === false) {
    return (
      <OnboardingFrame>
        <div className="grid flex-1 place-items-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      </OnboardingFrame>
    );
  }

  if (returnedFromPayment && !waitedOut) {
    return (
      <OnboardingFrame who={session.data.name}>
        <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 text-center" role="status" aria-live="polite">
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
          <h1 className="text-xl font-semibold tracking-tight">Confirming your payment…</h1>
          <p className="text-sm text-muted-foreground">
            Razorpay is telling us the payment went through. This usually takes a few seconds; the desk opens on its own.
          </p>
          <button type="button" className="mt-2 text-xs font-semibold text-primary underline" onClick={() => router.replace("/onboarding/plan")}>
            The payment did not go through · choose again
          </button>
        </div>
      </OnboardingFrame>
    );
  }

  return (
    <OnboardingFrame who={session.data.name}>
      <ol className="mx-auto mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs" aria-label="Signup steps">
        {SIGNUP_STEPS.map((label, index) => {
          const last = index === SIGNUP_STEPS.indexOf("Plan");
          const ahead = index > SIGNUP_STEPS.indexOf("Plan");
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cn(
                  "grid size-6 place-items-center rounded-full text-[11px] font-bold",
                  last ? "bg-primary text-primary-foreground" : ahead ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                )}
                aria-current={last ? "step" : undefined}
              >
                {last || ahead ? index + 1 : <Check className="size-3.5" />}
              </span>
              <span className={last ? "font-semibold text-foreground" : "text-muted-foreground"}>{label === "Clinic" && clinic?.kind === "lab" ? "Pathology Lab" : label}</span>
              {index < SIGNUP_STEPS.length - 1 ? <span className="h-px w-6 bg-border" aria-hidden /> : null}
            </li>
          );
        })}
      </ol>

      <header className="mt-8 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Choose your plan</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
          {clinic?.name ? <b className="text-foreground">{clinic.name}</b> : "Your clinic"} is set up. Solo, Starter and Pro are free
          for the first 2 months. Pick the one that fits. You can switch any time from Settings.
        </p>
        {returnedFromPayment && waitedOut ? (
          <p className="mx-auto mt-3 max-w-xl rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning" role="alert">
            We have not heard from Razorpay yet. If money left your account, it will open the plan shortly; otherwise choose again.
          </p>
        ) : null}
      </header>

      <div className="mt-6 flex justify-center">
        <div className="inline-flex items-center rounded-full border border-border bg-muted/50 p-1" role="radiogroup" aria-label="Billing period">
          {([1, 12] as const).map((months) => (
            <button
              key={months}
              type="button"
              role="radio"
              aria-checked={billing === months}
              onClick={() => setBilling(months)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                billing === months ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {months === 1 ? "Monthly" : "Yearly · save more"}
            </button>
          ))}
        </div>
      </div>

      <div className={cn("mt-8 grid items-stretch gap-5", clinic?.kind === "clinic" ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3")}>
        {planCatalogFor(clinic?.kind === "dental_lab" ? "clinic" : clinic?.kind, clinic?.planSeats)
          // Solo is a doctor working alone: never offered to a lab.
          .filter((choice) => choice.plan !== "solo" || clinic?.kind === "clinic")
          .map((choice) => (
          <PlanCard
            key={choice.plan}
            choice={choice}
            billing={billing}
            monthly={clinic?.planPrices?.[choice.plan] ?? null}
            yearly={clinic?.planAnnualPrices?.[choice.plan] ?? null}
            online={online}
            disabled={working}
            busy={busy?.plan === choice.plan ? busy.kind : null}
            onTrial={(plan) => {
              setError("");
              setBusy({ plan, kind: "trial" });
              choose.mutate(plan);
            }}
            onPay={(plan) => {
              setError("");
              setBusy({ plan, kind: "pay" });
              pay.mutate(plan);
            }}
            onRequest={(plan) => {
              setError("");
              setBusy({ plan, kind: "request" });
              choose.mutate(plan);
            }}
          />
        ))}
      </div>

      {error ? (
        <p className="mx-auto mt-5 max-w-xl rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-center text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 text-primary" aria-hidden /> Payments are handled by Razorpay. A paid plan starts as soon as the payment is confirmed.
      </p>
    </OnboardingFrame>
  );
}
