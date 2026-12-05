import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * One block of the consultation (allergies, vitals, prescription, notes, past visits, fee).
 * Every block has the same card, a small heading on the left and its action on the right,
 * so the doctor reads the panel top to bottom without guessing what each part is.
 */
export function ConsultSection({
  icon: Icon,
  title,
  hint,
  action,
  tone = "default",
  className,
  bodyClassName,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "danger" | "warning";
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-2xl bg-card ring-1",
        tone === "danger" ? "bg-destructive/[0.05] ring-destructive/35" : tone === "warning" ? "bg-warning/[0.05] ring-warning/35" : "ring-border/70",
        className,
      )}
    >
      <header className="flex min-h-10 items-center gap-2 px-3.5 pt-2.5 pb-1.5">
        <Icon className={cn("size-4 shrink-0", tone === "danger" ? "text-destructive" : tone === "warning" ? "text-warning" : "text-primary")} />
        <h3 className={cn("shrink-0 text-[13px] font-semibold", tone === "danger" ? "text-destructive" : tone === "warning" ? "text-warning" : "text-foreground")}>{title}</h3>
        {hint ? <span className="min-w-0 truncate text-[12px] text-muted-foreground">{hint}</span> : null}
        {action ? <div className="ml-auto flex shrink-0 items-center gap-1">{action}</div> : null}
      </header>
      {children ? <div className={cn("px-3.5 pb-3", bodyClassName)}>{children}</div> : null}
    </section>
  );
}

/** The small text button that sits at the right of a section heading. */
export function SectionAction({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold text-primary transition-colors hover:bg-primary/8">
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}
