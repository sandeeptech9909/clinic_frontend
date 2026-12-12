import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One Settings section: a card with a title bar, a scrolling body, and an optional footer (save bar). */
export function SettingsSection({
  title,
  detail,
  children,
  action,
  footer,
  wide = false,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  /** Tables and grids use the full width; forms keep a readable width. */
  wide?: boolean;
}) {
  const width = wide ? "w-full" : "w-full max-w-4xl";
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-card ring-1 ring-border/60">
      <div className="shrink-0 border-b border-border/60 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className={cn("flex items-start justify-between gap-3", width)}>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
            {detail ? <p className="mt-0.5 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">{detail}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className={width}>{children}</div>
      </div>
      {footer ? (
        <div className="shrink-0 border-t border-border/60 bg-muted/20 px-4 py-3 sm:px-6">
          <div className={width}>{footer}</div>
        </div>
      ) : null}
    </section>
  );
}
