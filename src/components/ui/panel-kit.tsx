"use client";

import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * The building blocks of the clinic app's cards: a heading with an icon tile, pill tabs, a person
 * row that can be selected, an icon + label + value row, and a strip of days. One look everywhere.
 */
export function PanelHead({ icon: Icon, title, hint, action, className }: { icon?: LucideIcon; title: ReactNode; hint?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-card text-primary shadow-2xs">
            <Icon className="size-[18px]" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground sm:text-[17px]">{title}</h2>
          {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  label = "View",
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; count?: number }>;
  onChange: (value: T) => void;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "flex w-full max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none]",
        className,
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-3 sm:text-[13px]",
              on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="truncate">{option.label}</span>
            {option.count !== undefined ? (
              <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] tabular-nums", on ? "bg-primary/10 text-primary" : "bg-background text-muted-foreground")}>
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** A person (doctor, patient) as a card in a list; the chosen one gets the brand border. */
export function PersonRow({
  avatar,
  title,
  subtitle,
  selected,
  onClick,
  trailing,
  meta,
}: {
  avatar: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  trailing?: ReactNode;
  meta?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-start gap-3">
        {avatar}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-foreground">{title}</p>
          {subtitle ? <p className="truncate text-[13px] text-muted-foreground">{subtitle}</p> : null}
        </div>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>
      {meta ? <div className="mt-3">{meta}</div> : null}
    </>
  );
  const classes = cn(
    "block w-full rounded-2xl border bg-card p-3.5 text-left transition-[border-color,box-shadow]",
    selected ? "border-primary shadow-[0_0_0_3px] shadow-primary/10" : "border-border/70 hover:border-primary/40",
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={selected} className={classes}>
      {body}
    </button>
  ) : (
    <div className={classes}>{body}</div>
  );
}

export function InfoRow({ icon: Icon, label, value }: { icon: LucideIcon; label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <div className="mt-0.5 truncate text-[15px] font-medium text-foreground">{value}</div>
      </div>
    </div>
  );
}

/** A metric with an icon tile, for "About" style facts. */
export function FactTile({ icon: Icon, label, value }: { icon: LucideIcon; label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-foreground/70">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        <div className="truncate text-[15px] font-semibold text-foreground">{value}</div>
      </div>
    </div>
  );
}

/** A row of days to pick one; arrows move the window. */
export function DateStrip({
  days,
  value,
  onChange,
  onPrev,
  onNext,
}: {
  days: Array<{ iso: string; weekday: string; day: string; muted?: boolean }>;
  value: string;
  onChange: (iso: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {onPrev ? (
        <button type="button" onClick={onPrev} aria-label="Earlier days" className="grid size-7 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" />
        </button>
      ) : null}
      <div className="flex min-w-0 flex-1 justify-between gap-1">
        {days.map((day) => {
          const on = day.iso === value;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => onChange(day.iso)}
              aria-pressed={on}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center rounded-xl px-1 py-2 transition-colors",
                on ? "bg-primary text-primary-foreground shadow-brand" : day.muted ? "text-muted-foreground/60" : "text-foreground hover:bg-muted",
              )}
            >
              <span className={cn("text-[11px]", on ? "text-primary-foreground/85" : "text-muted-foreground")}>{day.weekday}</span>
              <span className="text-[15px] font-semibold tabular-nums">{day.day}</span>
            </button>
          );
        })}
      </div>
      {onNext ? (
        <button type="button" onClick={onNext} aria-label="Later days" className="grid size-7 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground">
          <ChevronRight className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

export function EmptyNote({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {hint ? <p className="max-w-xs text-xs text-muted-foreground">{hint}</p> : null}
      {action}
    </div>
  );
}

/** A soft box for "nothing here yet" text inside a card. */
export const emptyClass = "rounded-2xl bg-muted/50 px-4 py-12 text-center text-sm text-muted-foreground";

const STAT_TONES = {
  default: { card: "border-border/60", tile: "border-primary/15 bg-primary/8 text-primary" },
  good: { card: "border-border/60", tile: "border-success/20 bg-success/10 text-success" },
  warn: { card: "border-border/60", tile: "border-warning/25 bg-warning/10 text-warning" },
  bad: { card: "border-destructive/35", tile: "border-destructive/20 bg-destructive/10 text-destructive" },
} as const;

/** A number with its label, an icon tile and a short hint: the one metric card on every page. Only "bad" colours the card edge, so an alert stands out. */
export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
  loading = false,
  compact = false,
  className,
}: {
  icon?: LucideIcon;
  label: ReactNode;
  value?: ReactNode;
  hint?: ReactNode;
  tone?: keyof typeof STAT_TONES;
  loading?: boolean;
  /** Smaller type for tight grids (a phone's collector screen). */
  compact?: boolean;
  className?: string;
}) {
  const colors = STAT_TONES[tone];
  return (
    <div className={cn("flex min-w-0 flex-col rounded-lg border bg-card shadow-card", compact ? "p-1.5 sm:p-2" : "p-3 sm:p-4", colors.card, className)}>
      <div className="flex items-start justify-between gap-1 sm:gap-2">
        <p className={cn("min-w-0 truncate font-semibold text-muted-foreground", compact ? "text-[9px] leading-tight sm:text-[10.5px]" : "text-[12.5px]")}>{label}</p>
        {Icon ? (
          <span className={cn("hidden shrink-0 place-items-center rounded-lg border sm:grid", compact ? "size-6" : "size-8", colors.tile)}>
            <Icon className={compact ? "size-3" : "size-3.5"} />
          </span>
        ) : null}
      </div>
      <div className={cn("font-bold leading-none tracking-tight tabular-nums text-foreground", compact ? "mt-1 text-sm sm:mt-1.5 sm:text-base" : "mt-2.5 text-xl sm:text-2xl")}>
        {loading ? <span className="inline-block h-5 w-10 animate-pulse rounded-md bg-muted sm:h-6 sm:w-14" /> : (value ?? "—")}
      </div>
      {hint ? <p className={cn("hidden truncate text-xs text-muted-foreground sm:mt-1 sm:block", !compact && "mt-1.5 block")}>{hint}</p> : null}
    </div>
  );
}
