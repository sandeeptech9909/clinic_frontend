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
  dense = false,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  /** Tables and grids use the full width; forms keep a readable width. */
  wide?: boolean;
  /** Compact look matching lab list pages (Orders, Clinics, …). */
  dense?: boolean;
}) {
  const width = wide ? "w-full" : "w-full max-w-4xl";
  return (
    <section
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden bg-card",
        dense ? "rounded-lg border border-border shadow-card" : "rounded-xl ring-1 ring-border/60",
      )}
    >
      <div className={cn("shrink-0 border-b border-border/60", dense ? "px-3 py-2.5 sm:px-4" : "px-4 py-3.5 sm:px-6 sm:py-4")}>
        <div className={cn("flex items-start justify-between gap-3", width)}>
          <div className="min-w-0">
            <h2 className={cn("font-semibold tracking-[-0.01em] text-foreground", dense ? "text-[14px] sm:text-[15px]" : "text-[15.5px]")}>{title}</h2>
            {detail ? <p className={cn("mt-0.5 max-w-2xl leading-relaxed text-muted-foreground", dense ? "text-xs" : "text-[12.5px]")}>{detail}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      </div>
      <div className={cn("min-h-0 flex-1 overflow-y-auto", dense ? "px-3 py-3 sm:px-4 sm:py-3.5" : "px-4 py-4 sm:px-6 sm:py-5")}>
        <div className={width}>{children}</div>
      </div>
      {footer ? (
        <div className={cn("shrink-0 border-t border-border/60 bg-muted/20", dense ? "px-3 py-2.5 sm:px-4" : "px-4 py-3 sm:px-6")}>
          <div className={width}>{footer}</div>
        </div>
      ) : null}
    </section>
  );
}
