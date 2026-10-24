"use client";

import { MessageSquare, Tv, Users2, Zap } from "lucide-react";
import type { ReactNode } from "react";

export function AuthShowcase({
  mode = "login",
}: {
  mode?: "login" | "register";
}) {
  return (
    <div className="relative flex h-full flex-col justify-center p-4 text-foreground sm:p-6 lg:p-8" suppressHydrationWarning>
      <div className="pointer-events-none absolute -top-20 -left-20 size-80 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 -bottom-20 size-80 rounded-full bg-teal-500/10 blur-3xl" />

      <div className="relative z-10 max-w-lg space-y-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold leading-[1.2] tracking-tight text-foreground sm:text-3xl lg:text-4xl">
            {mode === "login" ? (
              <>
                Calm waiting rooms.
                <br />
                <span className="bg-linear-to-r from-emerald-600 via-teal-600 to-cyan-600 bg-clip-text text-transparent">
                  Zero queue chaos.
                </span>
              </>
            ) : (
              <>
                Open your clinic desk
                <br />
                <span className="bg-linear-to-r from-emerald-600 via-teal-600 to-cyan-600 bg-clip-text text-transparent">
                  in under 2 minutes.
                </span>
              </>
            )}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            WhatsApp queue passes, live turn alerts, and Smart TV lobby calling — built for busy OPD clinics.
          </p>
        </div>

        <div className="space-y-3.5 pt-1">
          <Feature
            icon={<Zap className="size-4" />}
            title="Fast patient check-in"
            detail="Issue tokens in seconds with wait estimates and chamber allocation."
            tone="emerald"
          />
          <Feature
            icon={<Tv className="size-4" />}
            title="Smart TV lobby calling"
            detail="Any browser TV or tablet shows the next patient with clear chimes."
            tone="teal"
          />
          <Feature
            icon={<MessageSquare className="size-4" />}
            title="WhatsApp live passes"
            detail="Patients track their turn on WhatsApp — no app download."
            tone="emerald"
          />
          <Feature
            icon={<Users2 className="size-4" />}
            title="Multi-doctor chambers"
            detail="Separate lanes and rosters per doctor with live consultation timers."
            tone="cyan"
          />
        </div>
      </div>
    </div>
  );
}

function Feature({
  icon,
  title,
  detail,
  tone,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  tone: "emerald" | "teal" | "cyan";
}) {
  const toneClass =
    tone === "teal"
      ? "bg-teal-500/10 text-teal-600 border-teal-500/20"
      : tone === "cyan"
        ? "bg-cyan-500/10 text-cyan-600 border-cyan-500/20"
        : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";

  return (
    <div className="flex items-start gap-3">
      <div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}>
        {icon}
      </div>
      <div>
        <h3 className="text-xs font-bold text-foreground sm:text-sm">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
