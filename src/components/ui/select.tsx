import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import type { ReactNode, SelectHTMLAttributes } from "react";

type Variant = "field" | "pill" | "compact";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  /**
   * field: a form field, same height and border as text inputs.
   * pill: a toolbar filter chip (doctor, status, sort), optionally with an icon.
   * compact: small inline control (rows per page).
   */
  variant?: Variant;
  /** Shown before the value in a pill. */
  icon?: ReactNode;
  wrapperClassName?: string;
};

const WRAPPER: Record<Variant, string> = {
  field: "relative block w-full min-w-0",
  pill: "relative inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-card pl-3 text-foreground/85 transition-colors hover:border-foreground/25 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15",
  compact: "relative inline-flex min-w-0",
};

const CONTROL: Record<Variant, string> = {
  // Same box as a text input (inputClass), so a form's fields line up.
  field: cn(inputClass, "cursor-pointer appearance-none pr-9"),
  pill: "h-9 min-w-0 max-w-[14rem] cursor-pointer appearance-none truncate bg-transparent pr-7 text-[12.5px] font-medium text-current outline-none disabled:cursor-not-allowed disabled:opacity-70",
  compact:
    "h-7 cursor-pointer appearance-none rounded-lg border border-border/80 bg-card pl-2 pr-6 text-xs font-semibold text-foreground outline-none hover:border-primary/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
};

const CHEVRON: Record<Variant, string> = {
  field: "right-3 size-4",
  pill: "right-2.5 size-3.5",
  compact: "right-1.5 size-3.5",
};

/**
 * The one dropdown of the desk. A native select underneath, so phones open their own picker and
 * forms, keyboards, and screen readers behave as expected, styled the same everywhere.
 */
export function Select({ variant = "field", icon, wrapperClassName, className, children, ...props }: SelectProps) {
  // A pill set to something other than its "all" choice is a live filter: show it in the brand colour.
  const active = variant === "pill" && props.value != null && props.value !== "" && props.value !== "all" && props.value !== "default";
  return (
    <span className={cn(WRAPPER[variant], active && "border-primary/35 bg-primary/8 text-primary", wrapperClassName)}>
      {variant === "pill" && icon ? <span className="flex shrink-0 opacity-80 [&>svg]:size-3.5 [&>svg]:text-current">{icon}</span> : null}
      <select className={cn(CONTROL[variant], className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", CHEVRON[variant])} />
    </span>
  );
}
