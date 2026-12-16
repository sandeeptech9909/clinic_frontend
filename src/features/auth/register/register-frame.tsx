import { cn } from "@/lib/utils";
import { Check, Gift } from "lucide-react";
import { AuthShell } from "../auth-frame";
import Link from "next/link";
import type { ReactNode } from "react";
import { stepsFor, type RegisterStep } from "./register-model";

/** One line under each step's name in the side list, so the owner knows what is coming. */
const STEP_NOTE: Record<string, string> = {
  clinic: "Name, specialty and mobile",
  owner: "Your name and email",
  verify: "A 6-digit code by email",
  mobile: "A code on WhatsApp",
  password: "Your sign-in password",
  plan: "Pick a plan, trial starts",
};

/**
 * The signup page: on a computer, the steps listed down the brand panel on the left and the current
 * step's form on the right; on a phone, a slim progress bar over the form.
 */
export function RegisterFrame({
  step,
  withMobile,
  title,
  lead,
  children,
}: {
  step: RegisterStep;
  withMobile: boolean;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  const steps = stepsFor(withMobile);
  const current = Math.max(0, steps.findIndex((item) => item.id === step));

  return (
    <AuthShell
      label="Create your clinic account"
      wash="strong"
      topLink={{ href: "/login", text: "Sign in", lead: "Already have an account?" }}
      rail={
        <>
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 [@media(max-height:860px)]:py-3">
            <p className="flex items-center gap-2 text-[13px] font-semibold">
              <Gift className="size-4 text-emerald-200" />
              First 2 months free
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-white/75 [@media(max-height:800px)]:hidden">
              On Solo, Starter and Pro, no card needed. WhatsApp booking, live queue and digital prescriptions from day one.
            </p>
          </div>
          <ol className="mt-8 flex-1 [@media(max-height:860px)]:mt-5" aria-label="Signup steps">
            {steps.map((item, index) => {
              const done = index < current;
              const active = index === current;
              const last = index === steps.length - 1;
              return (
                <li key={item.id} aria-current={active ? "step" : undefined} className="relative flex gap-3.5 pb-6 last:pb-0 [@media(max-height:860px)]:pb-3">
                  {!last ? <span className={cn("absolute top-8 bottom-1 left-[15px] w-px", done ? "bg-emerald-200/80" : "bg-white/20")} aria-hidden="true" /> : null}
                  <span
                    className={cn(
                      "relative grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold tabular-nums transition-colors",
                      done && "bg-emerald-200 text-emerald-900",
                      active && "bg-white text-teal-800 ring-4 ring-white/20",
                      !done && !active && "text-white/70 ring-1 ring-white/30",
                    )}
                  >
                    {done ? <Check className="size-4" strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="min-w-0 pt-1">
                    <span className={cn("block text-[14px] leading-tight font-semibold", !done && !active && "text-white/70")}>{item.label}</span>
                    <span className={cn("mt-0.5 block text-[12px] [@media(max-height:800px)]:hidden", active ? "text-white/80" : "text-white/55")}>{STEP_NOTE[item.id]}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      }
    >
      {/* Phone and tablet: where they are, as a bar. */}
      <div className="mb-5 lg:hidden" role="group" aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]?.label}`}>
        <p className="text-[12px] font-semibold text-primary">
          Step {current + 1} of {steps.length} · {steps[current]?.label}
        </p>
        <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((item, index) => (
            <span key={item.id} className={cn("h-1.5 rounded-full", index <= current ? "bg-primary" : "bg-border")} />
          ))}
        </div>
      </div>

      <p className="hidden text-[12px] font-semibold tracking-wide text-primary uppercase lg:block [@media(max-height:860px)]:lg:hidden">
        Step {current + 1} of {steps.length}
      </p>
      <h1 className="mt-1.5 text-[26px] [@media(max-height:860px)]:lg:mt-0 [@media(max-height:860px)]:lg:text-[26px] leading-tight font-semibold tracking-[-0.03em] text-balance sm:text-[30px]">{title}</h1>
      <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-muted-foreground [@media(max-height:820px)]:lg:hidden">{lead}</p>

      <div className="mt-6 w-full max-w-[520px] [@media(max-height:860px)]:mt-4">{children}</div>

      <p className="mt-auto pt-6 text-[13px] text-muted-foreground [@media(max-height:860px)]:pt-2 [@media(max-height:820px)]:lg:hidden">
        Already have a clinic?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
