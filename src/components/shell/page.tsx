import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cn(
        "clinic-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-1 flex-col gap-4 px-4 py-3 sm:gap-5 sm:p-4 lg:p-6 [&>*]:min-w-0",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function PageHeader({
  title,
  detail,
  action,
  hero = false,
  badge,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  /** A branded band for a screen's landing view, such as the dashboard greeting. */
  hero?: boolean;
  badge?: ReactNode;
}) {
  if (hero) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-[radial-gradient(120%_140%_at_100%_0%,oklch(0.92_0.06_180/0.8)_0%,transparent_55%),linear-gradient(135deg,oklch(0.99_0.015_180),var(--card))] px-5 py-6 shadow-card sm:px-7 sm:py-7 dark:bg-[radial-gradient(120%_140%_at_100%_0%,oklch(0.35_0.06_180/0.6)_0%,transparent_55%),linear-gradient(135deg,var(--card),var(--card))]">
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="pointer-events-none absolute -right-6 -bottom-10 size-48 text-primary/[0.08] sm:size-56"
        >
          <path d="M27 10h10v17h17v10H37v17H27V37H10V27h17V10Z" fill="currentColor" />
        </svg>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {badge ? <div className="mb-2">{badge}</div> : null}
            <h1 className="text-balance text-[24px] font-bold leading-[1.15] tracking-[-0.035em] text-foreground sm:text-[30px]">
              {title}
            </h1>
            {detail ? (
              <p className="mt-2 text-xs font-medium text-muted-foreground sm:text-sm">{detail}</p>
            ) : null}
          </div>
          {action ? (
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
              {action}
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  // The app header already names the page, so the page itself opens with its tools, not a second
  // title. The title stays for screen readers; a short fact (counts, the doctor) shows as a pill.
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <h1 className="sr-only">{title}</h1>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {badge}
        {detail ? (
          <span className="inline-flex max-w-full items-center truncate rounded-full border border-border/80 bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-2xs">
            {detail}
          </span>
        ) : null}
      </div>
      {action ? (
        <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 [&>a]:min-h-10 [&>button]:min-h-10 [&>select]:max-w-full sm:w-auto sm:shrink-0">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function Panel({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-[border-color,box-shadow] sm:p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionLabel({
  kicker,
  title,
  hint,
  action,
  className,
}: {
  kicker?: string;
  title?: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 pb-2", className)}>
      <div className="min-w-0">
        {kicker ? (
          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            <span className="size-1.5 rounded-full bg-primary" />
            {kicker}
          </p>
        ) : null}
        {title ? (
          <h2 className="text-[15px] font-bold tracking-tight text-foreground sm:text-base">
            {title}
          </h2>
        ) : null}
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function StatusDot({
  tone = "neutral",
  label,
  pulse = false,
  className,
}: {
  tone?: "ok" | "warn" | "danger" | "info" | "neutral" | "purple";
  label?: string;
  pulse?: boolean;
  className?: string;
}) {
  const styles = {
    ok: "bg-emerald-500 text-emerald-800 dark:text-emerald-300 ring-emerald-500/20",
    warn: "bg-amber-500 text-amber-800 dark:text-amber-300 ring-amber-500/20",
    danger: "bg-rose-500 text-rose-800 dark:text-rose-300 ring-rose-500/20",
    info: "bg-sky-500 text-sky-800 dark:text-sky-300 ring-sky-500/20",
    neutral: "bg-slate-400 text-slate-700 dark:text-slate-300 ring-slate-400/20",
    purple: "bg-purple-500 text-purple-800 dark:text-purple-300 ring-purple-500/20",
  }[tone];

  const dotBg = {
    ok: "bg-emerald-500",
    warn: "bg-amber-500",
    danger: "bg-rose-500",
    info: "bg-sky-500",
    neutral: "bg-slate-400",
    purple: "bg-purple-500",
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
        styles,
        className,
      )}
    >
      <span className="relative flex size-1.5 shrink-0">
        {pulse ? (
          <span
            className={cn(
              "absolute -inset-0.5 animate-ping rounded-full opacity-75",
              dotBg,
            )}
          />
        ) : null}
        <span className={cn("relative inline-flex size-1.5 rounded-full", dotBg)} />
      </span>
      {label ? <span>{label}</span> : null}
    </span>
  );
}

export function AvatarMark({
  name,
  className,
  tone = "teal",
}: {
  name: string;
  className?: string;
  tone?: "teal" | "purple" | "blue" | "amber";
}) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  const bgStyles = {
    teal: "bg-gradient-to-br from-primary to-[oklch(0.42_0.08_195)] text-primary-foreground shadow-brand",
    purple: "bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-xs",
    blue: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-xs",
    amber: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-xs",
  }[tone];

  return (
    <span
      className={cn(
        "grid size-9 shrink-0 select-none place-items-center rounded-xl text-xs font-bold ring-2 ring-card",
        bgStyles,
        className,
      )}
    >
      {initial}
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-2.5 text-sm font-medium text-destructive shadow-2xs"
    >
      <span className="size-1.5 shrink-0 rounded-full bg-destructive" />
      <span>{children}</span>
    </div>
  );
}
