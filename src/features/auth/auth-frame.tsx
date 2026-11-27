import { ClinicTurnLogo } from "@/components/brand/logo";
import { BuiltByMark, ContactPhone } from "@/components/brand/built-by";
import { BellRing, CalendarCheck2, Check, MessageCircle, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The frame of the sign-in, sign-up and password pages: the form on a clean column, the product
 * on a light brand panel beside it (hidden on phones). Tailwind only.
 */
export function AuthFrame({ children, mode = "login" }: { children: ReactNode; mode?: "login" | "register" }) {
  const registering = mode === "register";
  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-background text-foreground">
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden bg-card lg:w-[56%] lg:flex-none" aria-label={registering ? "Create your clinic account" : "Clinic staff sign in"}>
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 py-5 sm:px-10 sm:py-7">
          <Link href="/login" className="inline-flex items-center gap-2.5">
            <ClinicTurnLogo className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-brand" iconClassName="size-8" />
            <span className="text-[22px] font-semibold tracking-[-0.03em] text-foreground">
              Clinic<span className="font-medium text-primary">Turn</span>
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            Clinic workspace
          </span>
        </header>

        <main className="mx-auto flex w-full max-w-[470px] flex-1 flex-col justify-center px-5 py-6 animate-rise sm:px-6 sm:py-10">{children}</main>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-muted-foreground sm:px-10">
          <span>© 2026 ClinicTurn</span>
          <ContactPhone />
          <BuiltByMark />
        </footer>
      </section>

      <aside className="relative hidden flex-1 items-center justify-center overflow-hidden border-l border-border/60 bg-[radial-gradient(120%_80%_at_100%_0%,oklch(0.9_0.06_182/0.7),transparent_60%),radial-gradient(90%_70%_at_0%_100%,oklch(0.93_0.05_200/0.8),transparent_65%),oklch(0.97_0.015_185)] px-10 py-12 lg:flex" aria-label="About the clinic workspace">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(oklch(0.51_0.09_186/0.12)_1px,transparent_1px)] bg-size-[22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative w-full max-w-[460px]">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/70 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-primary backdrop-blur">
            <span className="size-1.5 rounded-full bg-primary" />
            {registering ? "Set up in about two minutes" : "Less chaos. More care."}
          </span>
          <h2 className="mt-5 text-[40px] leading-[1.1] font-semibold tracking-[-0.035em] text-foreground">
            {registering ? (
              <>
                Give your clinic a <span className="text-primary">fresh start.</span>
              </>
            ) : (
              <>
                Your whole clinic day, <span className="text-primary">in one place.</span>
              </>
            )}
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            WhatsApp bookings, a live queue for reception, prescriptions for the doctor, and reminders for patients. No app for patients to install.
          </p>
          <DeskPreview />
          <ul className="mt-8 grid grid-cols-2 gap-3 text-[13px] text-foreground/80">
            {["WhatsApp-first booking", "Live queue and TV", "Digital prescriptions", "Reminders that go by themselves"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

/** A small, illustrative desk: three counts and the next patients, plus a WhatsApp nudge. */
function DeskPreview() {
  return (
    <div className="relative mt-8 pb-8" aria-hidden="true">
      <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-pop">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Today at the desk</p>
            <p className="text-[11px] text-muted-foreground">Illustration</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
            <span className="size-1.5 animate-pulse rounded-full bg-success" />
            Live
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "Waiting", value: "08", icon: Users },
            { label: "With doctor", value: "02", icon: CalendarCheck2 },
            { label: "Done", value: "24", icon: Check },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border/60 bg-background p-3">
              <stat.icon className="size-3.5 text-primary" />
              <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{stat.value}</p>
              <p className="text-[10px] text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
        <ul className="mt-3 divide-y divide-border/60">
          {[
            { token: "26", name: "Asha Mehta", status: "With doctor", tone: "bg-info/10 text-info" },
            { token: "27", name: "Ravi Patel", status: "Arrived", tone: "bg-warning/10 text-warning" },
            { token: "28", name: "Neha Joshi", status: "Booked", tone: "bg-muted text-muted-foreground" },
          ].map((row) => (
            <li key={row.token} className="flex items-center gap-3 py-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">#{row.token}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{row.name}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.tone}`}>{row.status}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute right-[-12px] bottom-0 flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3 pr-4 shadow-pop">
        <span className="grid size-9 place-items-center rounded-xl bg-[#25D366]/12 text-[#1fa855]">
          <MessageCircle className="size-[18px]" />
        </span>
        <div>
          <p className="text-[12px] font-semibold">Your turn is next</p>
          <p className="text-[10px] text-muted-foreground">WhatsApp alert to the patient</p>
        </div>
        <BellRing className="size-4 text-primary" />
      </div>
    </div>
  );
}

/** Heading block of each sign-in page. */
export function AuthHeading({ eyebrow, title, lead }: { eyebrow?: string; title: ReactNode; lead?: ReactNode }) {
  return (
    <div>
      {eyebrow ? <p className="mb-3 text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</p> : null}
      <h1 className="text-[30px] leading-[1.15] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">{title}</h1>
      {lead ? <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">{lead}</p> : null}
    </div>
  );
}

/** A red box for a form-level problem. */
export function AuthAlert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/25 bg-destructive/6 px-4 py-3 text-[13px] leading-relaxed text-destructive">
      {children}
    </div>
  );
}
