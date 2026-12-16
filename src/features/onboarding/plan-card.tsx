"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Check, Sparkles } from "lucide-react";
import { PLAN_CATALOG, planHasTrial, rupees, type Billing, type Plan } from "./plan-catalog";

type Choice = (typeof PLAN_CATALOG)[number];

/**
 * One plan. Solo, Starter and Pro start with the free trial (and can be paid now instead); Enterprise
 * is paid online, or requested from ClinicTurn where online payment is not set up.
 */
export function PlanCard({
  choice,
  billing,
  monthly,
  yearly,
  online,
  busy,
  disabled,
  onTrial,
  onPay,
  onRequest,
}: {
  choice: Choice;
  billing: Billing;
  monthly: number | null;
  yearly: number | null;
  online: boolean;
  busy: "trial" | "pay" | "request" | null;
  disabled: boolean;
  onTrial: (plan: Plan) => void;
  onPay: (plan: Plan) => void;
  onRequest: (plan: Plan) => void;
}) {
  const Icon = choice.icon;
  const isPro = choice.plan === "pro";
  const hasTrial = planHasTrial(choice.plan);
  const total = billing === 12 ? yearly : monthly;
  const perMonth = billing === 12 && yearly != null ? Math.round(yearly / 12) : monthly;
  const saving = billing === 12 && monthly != null && yearly != null ? monthly * 12 - yearly : 0;

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-2xl border bg-card p-5 shadow-card sm:p-6",
        isPro ? "border-primary/50 ring-2 ring-primary/15 shadow-pop" : "border-border/80",
      )}
      aria-labelledby={`plan-${choice.plan}`}
    >
      {isPro ? (
        <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-3 py-0.5 text-[11px] font-bold text-primary-foreground shadow-brand">
          <Sparkles className="size-3" /> Recommended · 2 months free
        </span>
      ) : null}

      <div className="flex items-center gap-3">
        <span
          className={cn(
            "grid size-10 place-items-center rounded-xl",
            isPro ? "bg-primary text-primary-foreground" : choice.plan === "enterprise" ? "bg-purple-500/10 text-purple-700 dark:text-purple-300" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-5" />
        </span>
        <div>
          <h2 id={`plan-${choice.plan}`} className="text-lg font-bold tracking-tight">
            {choice.title}
          </h2>
          <p className="text-xs text-muted-foreground">{choice.who}</p>
        </div>
      </div>

      <div className="mt-4 min-h-[68px] border-t border-border/60 pt-3">
        {perMonth != null ? (
          <p>
            <span className="text-2xl font-bold tracking-tight">{rupees(perMonth)}</span>
            <span className="text-sm text-muted-foreground"> / month</span>
          </p>
        ) : null}
        <p className="mt-0.5 text-xs text-muted-foreground">
          {billing === 12 && total != null ? (
            <>
              {rupees(total)} billed yearly{saving > 0 ? <span className="font-semibold text-success"> · save {rupees(saving)}</span> : null}
            </>
          ) : (
            "Billed monthly"
          )}
          {hasTrial ? <span className="font-semibold text-success"> · first 2 months free</span> : null}
        </p>
      </div>

      <ul className="mt-4 flex-1 space-y-1.5 text-[13px] text-foreground/90">
        {choice.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-2">
        {hasTrial ? (
          <>
            <Button
              type="button"
              variant={isPro ? "default" : "outline"}
              className={cn("h-11 w-full font-semibold", isPro && "shadow-brand")}
              disabled={disabled}
              loading={busy === "trial"}
              onClick={() => onTrial(choice.plan)}
            >
              Start 2-month free trial
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">No card needed. Pay only if you continue.</p>
            {online ? (
              <button
                type="button"
                className="w-full text-center text-xs font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-50"
                disabled={disabled}
                onClick={() => onPay(choice.plan)}
              >
                {busy === "pay" ? "Opening payment…" : `Skip the trial and pay ${total != null ? rupees(total) : "now"}`}
              </button>
            ) : null}
          </>
        ) : online ? (
          <>
            <Button type="button" variant="outline" className="h-11 w-full font-semibold" disabled={disabled} loading={busy === "pay"} onClick={() => onPay(choice.plan)}>
              Pay with Razorpay · {total != null ? rupees(total) : "start"}
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">UPI, cards, netbanking · plan starts when payment confirms</p>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" className="h-11 w-full font-semibold" disabled={disabled} loading={busy === "request"} onClick={() => onRequest(choice.plan)}>
              Continue with {choice.title}
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">
              Online pay is not set up yet on this server. ClinicTurn will call you to start this plan.
            </p>
          </>
        )}
      </div>
    </article>
  );
}
