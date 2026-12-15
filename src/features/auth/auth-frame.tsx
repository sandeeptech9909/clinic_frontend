import { ClinicTurnLogo } from "@/components/brand/logo";
import { BuiltByMark, CONTACT_PHONE_DISPLAY, CONTACT_PHONE_TEL } from "@/components/brand/built-by";
import { cn } from "@/lib/utils";
import { AlertCircle, BellRing, Lock, Phone, ShieldCheck, Stethoscope, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import doctorPhoto from "./assets/doctor-stethoscope.webp";

/** Who uses ClinicTurn today. Set by hand: keep in step with the landing page. */
const TRUST_COUNTS = { clinics: 20, labs: 5 } as const;

/** A heartbeat line across the brand panel, above the trust box: the one clinical touch in the design. */
function PulseLine() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 80"
      preserveAspectRatio="none"
      className="pointer-events-none relative -mx-8 mt-6 h-16 w-[calc(100%+4rem)] shrink-0 text-emerald-200/30 xl:-mx-10 xl:w-[calc(100%+5rem)] 2xl:-mx-12 2xl:w-[calc(100%+6rem)] [@media(max-height:860px)]:hidden"
    >
      <path
        d="M0 40 H190 L205 40 L215 18 L228 64 L242 6 L256 52 L266 40 H600"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** On the green panel: how many use it, and that their data stays theirs. */
function RailTrust() {
  return (
    <div className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/12 backdrop-blur-sm">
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

/** Phone and tablet, under the form: the same trust lines and help, since the panel is hidden there. */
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
 * Every sign-in page. On a computer the screen splits edge to edge: the brand panel on the left
 * (a doctor photo under a green wash, the logo, what the panel is about, trust, help) and the page on
 * the right. On a phone or tablet the page sits in a card under the logo, with the trust lines below it.
 */
export function AuthShell({
  rail,
  label,
  topLink,
  wash = "light",
  children,
}: {
  rail: ReactNode;
  label: string;
  /** "light" lets the photo show between logo and text; "strong" sits under a full list (signup steps). */
  wash?: "light" | "strong";
  topLink: { href: string; text: string; lead?: string };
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

      <div className="flex flex-1 flex-col items-center justify-start px-4 pt-5 pb-6 sm:px-6 md:justify-center lg:items-stretch lg:p-0">
        <div className="grid w-full max-w-[560px] overflow-hidden rounded-3xl border border-border/70 bg-card shadow-[0_24px_60px_-28px_oklch(0.35_0.06_190/0.35)] lg:min-h-dvh lg:max-w-none lg:grid-cols-[400px_minmax(0,1fr)] lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none xl:grid-cols-[460px_minmax(0,1fr)] 2xl:grid-cols-[540px_minmax(0,1fr)]">
          <aside className="relative hidden flex-col overflow-hidden bg-emerald-900 p-8 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh xl:p-10 2xl:p-12 [@media(max-height:860px)]:py-6">
            {/*
              Photo: Alexandr Podvalny on Unsplash (unsplash.com/photos/tE7_jvK-_YU), Unsplash Licence:
              free to use, no credit required. Saved here as a 34 KB WebP, never hotlinked.
              The green wash keeps white text above 4.5:1 on the photo's white coat and wall.
            */}
            <div className="pointer-events-none absolute inset-0">
              <Image src={doctorPhoto} alt="" fill priority unoptimized placeholder="blur" sizes="540px" className="object-cover object-[30%_40%]" />
            </div>
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0",
                wash === "light"
                  ? "bg-[linear-gradient(180deg,oklch(0.28_0.06_175/0.6)_0%,oklch(0.3_0.06_175/0.22)_20%,oklch(0.3_0.06_175/0.3)_40%,oklch(0.22_0.05_180/0.88)_60%,oklch(0.17_0.04_185/0.97)_100%)]"
                  : "bg-[linear-gradient(180deg,oklch(0.28_0.06_175/0.78)_0%,oklch(0.25_0.06_178/0.82)_50%,oklch(0.17_0.04_185/0.97)_100%)]",
              )}
            />
            <Link href="/login" className="relative inline-flex items-center gap-2.5">
              <ClinicTurnLogo className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12 text-white ring-1 ring-white/20" iconClassName="size-8" />
              <span className="text-[21px] font-semibold tracking-[-0.03em]">
                Clinic<span className="font-medium text-emerald-200">Turn</span>
              </span>
            </Link>
            <div className="relative mt-8 flex min-h-0 flex-1 flex-col [@media(max-height:860px)]:mt-5">{rail}</div>
            <PulseLine />
            <div className="relative mt-2 [@media(max-height:860px)]:mt-5">
              <RailTrust />
            </div>
            <div className="relative mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/15 pt-5 text-[12px] text-white/70 [@media(max-height:860px)]:mt-4 [@media(max-height:860px)]:pt-4">
              <span>Need help? We pick up.</span>
              <a href={CONTACT_PHONE_TEL} className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline">
                <Phone className="size-3.5" />
                {CONTACT_PHONE_DISPLAY}
              </a>
            </div>
          </aside>

          <section className="flex min-w-0 flex-col px-5 py-7 sm:px-9 sm:py-9 lg:px-12 lg:pt-8 lg:pb-6 xl:px-16 [@media(max-height:860px)]:lg:pt-5 [@media(max-height:860px)]:lg:pb-4 [@media(max-height:740px)]:lg:pt-3! [@media(max-height:740px)]:lg:pb-3!" aria-label={label}>
            <div className="mb-8 hidden items-center justify-end gap-3 [@media(max-height:860px)]:mb-3 text-[13px] text-muted-foreground lg:flex">
              {topLink.lead ? <span>{topLink.lead}</span> : null}
              <Link
                href={topLink.href}
                className="rounded-full border border-border bg-card px-4 py-2 font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                {topLink.text}
              </Link>
            </div>
            <div className="flex flex-1 flex-col lg:mx-auto lg:w-full lg:max-w-[600px]">{children}</div>
            <footer className="mt-10 hidden flex-wrap [@media(max-height:860px)]:mt-3 items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground lg:flex">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="size-3" /> Secure sign-in over HTTPS
              </span>
              <span>© 2026 ClinicTurn</span>
              <BuiltByMark />
            </footer>
          </section>
        </div>
        <CompactTrust />
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs text-muted-foreground lg:hidden">
        <span>© 2026 ClinicTurn</span>
        <BuiltByMark />
      </footer>
    </div>
  );
}

const SIGN_IN_POINTS = [
  { icon: Users, text: "Live queue" },
  { icon: Stethoscope, text: "Digital Rx" },
  { icon: BellRing, text: "Auto reminders" },
];

/** The sign-in, password and email pages: the product on the panel, the page's form on the right. */
export function AuthFrame({ children }: { children: ReactNode; mode?: "login" | "register" }) {
  return (
    <AuthShell
      label="Clinic staff sign in"
      topLink={{ href: "/register", text: "Create account", lead: "New to ClinicTurn?" }}
      rail={
        <>
          {/* The photo shows in the gap above; the words sit low, on the dark end of the wash. */}
          <div className="mt-auto">
            <p className="text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-balance xl:text-[32px] [text-shadow:0_1px_12px_oklch(0.15_0.04_180/0.5)]">
              Patients book on WhatsApp. <span className="text-emerald-200">Your desk runs itself.</span>
            </p>
          </div>
          <ul className="mt-5 flex flex-wrap gap-2 [@media(max-height:700px)]:hidden">
            {SIGN_IN_POINTS.map((point) => (
              <li key={point.text} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-medium ring-1 ring-white/15">
                <point.icon className="size-3.5 text-emerald-200" />
                {point.text}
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
      <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[32px] lg:text-[36px]">{title}</h1>
      {lead ? <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">{lead}</p> : null}
    </div>
  );
}

/** A box for a form-level problem: red for errors, amber for "wait and try again". */
export function AuthAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "warning" }) {
  return (
    <div
      role="alert"
      className={cn(
        "flex gap-2.5 rounded-xl border px-4 py-3 text-[13px] leading-relaxed",
        tone === "error" ? "border-destructive/25 bg-destructive/6 text-destructive" : "border-warning/30 bg-warning/8 text-foreground",
      )}
    >
      <AlertCircle className={cn("mt-0.5 size-4 shrink-0", tone === "warning" && "text-warning")} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
