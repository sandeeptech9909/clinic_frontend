import { ClinicTurnLogo } from "@/components/brand/logo";
import { BuiltByMark, CONTACT_PHONE_DISPLAY, CONTACT_PHONE_TEL } from "@/components/brand/built-by";
import { BellRing, CalendarCheck2, Lock, MessageCircle, Phone, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** Who uses ClinicTurn today. Set by hand: keep in step with the landing page. */
const TRUST_COUNTS = { clinics: 20, labs: 5 } as const;

/** On the green rail: how many use it, and that their data stays theirs. */
function RailTrust() {
  return (
    <div className="mt-8 rounded-2xl bg-white/8 p-4 ring-1 ring-white/12">
      <div className="flex items-end gap-5">
        <p>
          <b className="block text-[26px] leading-none font-semibold tabular-nums">{TRUST_COUNTS.clinics}</b>
          <span className="text-[11px] text-white/65">clinics</span>
        </p>
        <p>
          <b className="block text-[26px] leading-none font-semibold tabular-nums">{TRUST_COUNTS.labs}</b>
          <span className="text-[11px] text-white/65">labs</span>
        </p>
        <p className="pb-0.5 text-[11px] leading-snug text-white/65">use ClinicTurn every day</p>
      </div>
      <p className="mt-3 flex gap-2 border-t border-white/12 pt-3 text-[12px] leading-snug text-white/70">
        <ShieldCheck className="mt-px size-4 shrink-0 text-emerald-200" />
        <span>
          <span className="font-semibold text-white">Your data stays yours.</span> No other clinic, lab or our team can open your
          patients&apos; records. We never sell or share them.
        </span>
      </p>
    </div>
  );
}

/** Phone and tablet, under the card: the same trust lines and help, since the rail is hidden there. */
function CompactTrust() {
  return (
    <div className="mx-auto mt-4 grid w-full max-w-[560px] gap-2.5 text-[12px] text-muted-foreground sm:grid-cols-2 lg:hidden">
      <p className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card/80 px-3.5 py-3 backdrop-blur">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Users className="size-4" />
        </span>
        <span className="min-w-0 leading-snug">
          <b className="font-semibold text-foreground">
            {TRUST_COUNTS.clinics} clinics · {TRUST_COUNTS.labs} labs
          </b>
          <br />
          use ClinicTurn every day
        </span>
      </p>
      <p className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card/80 px-3.5 py-3 backdrop-blur">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Lock className="size-4" />
        </span>
        <span className="min-w-0 leading-snug">
          <b className="font-semibold text-foreground">Your data stays yours</b>
          <br />
          Never sold, never shared
        </span>
      </p>
      <a
        href={CONTACT_PHONE_TEL}
        className="flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary sm:col-span-2"
      >
        <Phone className="size-3.5" /> Need help? <span className="font-semibold text-primary">{CONTACT_PHONE_DISPLAY}</span>
      </a>
    </div>
  );
}

/**
 * The card every sign-in page sits in: a green rail on the left on a computer (logo, what the rail
 * is about, help), the page on the right; on a phone, the logo and one link above the page.
 */
export function AuthShell({
  rail,
  label,
  topLink,
  children,
}: {
  rail: ReactNode;
  label: string;
  topLink: { href: string; text: string };
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col overflow-y-auto bg-[radial-gradient(90%_60%_at_100%_0%,oklch(0.93_0.04_185/0.7),transparent_60%),radial-gradient(70%_50%_at_0%_100%,oklch(0.94_0.03_200/0.6),transparent_65%)] bg-background text-foreground dark:bg-none">
      <header className="mx-auto flex w-full max-w-[560px] items-center justify-between gap-3 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-0 lg:hidden">
        <Link href="/login" className="inline-flex items-center gap-2">
          <ClinicTurnLogo className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-brand" iconClassName="size-7" />
          <span className="text-[19px] font-semibold tracking-[-0.03em]">
            Clinic<span className="font-medium text-primary">Turn</span>
          </span>
        </Link>
        <Link href={topLink.href} className="text-[13px] font-semibold text-primary hover:underline">
          {topLink.text}
        </Link>
      </header>

      <div className="flex flex-1 flex-col items-center justify-start px-4 pt-5 pb-6 sm:px-6 md:justify-center lg:py-10">
        <div className="grid w-full max-w-[560px] overflow-hidden rounded-3xl border border-border/70 bg-card shadow-[0_24px_60px_-28px_oklch(0.35_0.06_190/0.35)] lg:min-h-[620px] lg:max-w-[1040px] lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="relative hidden flex-col overflow-hidden bg-linear-to-b from-emerald-800 via-teal-800 to-cyan-900 p-8 text-white lg:flex">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(oklch(1_0_0/0.08)_1px,transparent_1px)] bg-size-[18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
            <Link href="/login" className="relative inline-flex items-center gap-2.5">
              <ClinicTurnLogo className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12 text-white ring-1 ring-white/20" iconClassName="size-8" />
              <span className="text-[21px] font-semibold tracking-[-0.03em]">
                Clinic<span className="font-medium text-emerald-200">Turn</span>
              </span>
            </Link>
            <div className="relative mt-8 flex flex-1 flex-col">{rail}</div>
            <div className="relative">
              <RailTrust />
            </div>
            <div className="relative mt-8 space-y-1 border-t border-white/15 pt-5 text-[12px] text-white/70">
              <p>Need help?</p>
              <a href={CONTACT_PHONE_TEL} className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline">
                <Phone className="size-3.5" />
                {CONTACT_PHONE_DISPLAY}
              </a>
            </div>
          </aside>

          <section className="flex min-w-0 flex-col px-5 py-7 sm:px-9 sm:py-9 lg:px-12 lg:py-10" aria-label={label}>
            {children}
          </section>
        </div>
        <CompactTrust />
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs text-muted-foreground">
        <span>© 2026 ClinicTurn</span>
        <BuiltByMark />
      </footer>
    </div>
  );
}

const SIGN_IN_POINTS = [
  { icon: MessageCircle, title: "WhatsApp booking", text: "Patients book and get their turn on WhatsApp" },
  { icon: Users, title: "Live queue", text: "Reception and doctor see the same line" },
  { icon: CalendarCheck2, title: "Digital prescriptions", text: "Sent to the patient with the bill" },
  { icon: BellRing, title: "Reminders", text: "Visits, follow-ups and refills go by themselves" },
];

/** The sign-in, password and email pages: the product on the rail, the page's form on the right. */
export function AuthFrame({ children }: { children: ReactNode; mode?: "login" | "register" }) {
  return (
    <AuthShell
      label="Clinic staff sign in"
      topLink={{ href: "/register", text: "Create workspace" }}
      rail={
        <>
          <p className="text-[24px] leading-tight font-semibold tracking-[-0.02em] text-balance">Your whole clinic day, in one place.</p>
          <ul className="mt-7 space-y-4">
            {SIGN_IN_POINTS.map((point) => (
              <li key={point.title} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/12 ring-1 ring-white/15">
                  <point.icon className="size-4 text-emerald-200" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold leading-tight">{point.title}</span>
                  <span className="mt-0.5 block text-[12px] text-white/65">{point.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center">{children}</div>
    </AuthShell>
  );
}

/** Heading block of each sign-in page. */
export function AuthHeading({ eyebrow, title, lead }: { eyebrow?: string; title: ReactNode; lead?: ReactNode }) {
  return (
    <div>
      {eyebrow ? <p className="mb-3 text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</p> : null}
      <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[32px] lg:text-[34px]">{title}</h1>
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
