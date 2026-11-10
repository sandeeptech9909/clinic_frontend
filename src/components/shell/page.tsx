import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("clinic-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-1 flex-col gap-4 px-4 py-3 sm:gap-5 sm:p-3 lg:p-4 [&>*]:min-w-0", className)}>
      {children}
    </main>
  );
}
export function PageHeader({
  title,
  detail,
  action,
  hero = false,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  /** A branded band for a screen's landing view, such as the dashboard greeting. */
  hero?: boolean;
}) {
  if (hero) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-primary/15 bg-[radial-gradient(120%_140%_at_100%_0%,oklch(0.9_0.07_172/0.75)_0%,transparent_55%),linear-gradient(135deg,oklch(0.985_0.02_175),var(--card))] px-5 py-6 shadow-card sm:px-7 sm:py-7 dark:bg-[radial-gradient(120%_140%_at_100%_0%,oklch(0.35_0.06_180/0.6)_0%,transparent_55%),linear-gradient(135deg,var(--card),var(--card))]">
        <svg aria-hidden="true" viewBox="0 0 64 64" className="pointer-events-none absolute -right-6 -bottom-10 size-48 text-primary/[0.07] sm:size-56">
          <path d="M27 10h10v17h17v10H37v17H27V37H10V27h17V10Z" fill="currentColor" />
        </svg>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-balance text-[26px] font-bold leading-[1.1] tracking-[-0.035em] text-foreground sm:text-[32px]">{title}</h1>
            {detail ? <p className="mt-2 text-sm text-muted-foreground">{detail}</p> : null}
          </div>
          {action ? <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">{action}</div> : null}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 pb-1 pt-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-balance font-sans text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-foreground sm:text-[28px]">{title}</h1>
        {detail ? <p className="mt-1.5 max-w-[65ch] text-[13px] leading-relaxed text-muted-foreground sm:text-sm">{detail}</p> : null}
      </div>
      {action ? <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 [&>a]:min-h-10 [&>button]:min-h-10 [&>select]:max-w-full sm:w-auto sm:shrink-0">{action}</div> : null}
    </div>
  );
}
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-[border-color,box-shadow] sm:p-5", className)}>{children}</section>;
}
export function ErrorText({ children }: { children: ReactNode }) {
  return <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-2.5 text-sm font-medium text-destructive"><span className="size-1.5 shrink-0 rounded-full bg-destructive"/><span>{children}</span></div>;
}
