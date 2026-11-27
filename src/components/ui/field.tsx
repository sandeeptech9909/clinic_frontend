import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

/**
 * Form controls for the clinic app, as Tailwind in one place instead of global CSS classes.
 * `inputClass` / `labelClass` are exported for the few controls that are not an <input>.
 */
export const inputClass =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3.5 text-sm text-foreground shadow-[0_1px_1px_oklch(0.3_0.04_190/0.04)] outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted-foreground/60 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-70 sm:h-10";

export const textareaClass =
  "w-full min-w-0 rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground shadow-[0_1px_1px_oklch(0.3_0.04_190/0.04)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/60 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:bg-muted/50";

export const labelClass = "flex flex-col gap-1.5 text-[13px] font-medium text-foreground/80";

/** A primary page action's size and shape (used with <Button>). */
export const actionClass = "h-11 rounded-xl px-5 font-medium shadow-2xs transition-colors duration-150 active:scale-[0.98]";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(textareaClass, className)} {...props} />;
}

/** A label above its control, with an optional hint or error under it. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn(labelClass, className)}>
      <span>{label}</span>
      {children}
      {error ? <span className="text-xs font-medium text-destructive">{error}</span> : hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
