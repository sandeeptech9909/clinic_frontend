import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/** The desktop table becomes labelled cards on narrow screens, retaining every cell. */
export function ResponsiveTable({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn(
    "w-full border-collapse tabular-nums max-lg:block max-lg:min-w-0 max-lg:table-auto",
    "max-lg:[&_thead]:sr-only max-lg:[&_tbody]:flex max-lg:[&_tbody]:flex-col max-lg:[&_tbody]:gap-2 max-lg:[&_tbody]:p-3",
    "max-lg:[&_tbody_tr]:grid max-lg:[&_tbody_tr]:grid-cols-2 max-lg:[&_tbody_tr]:gap-x-4 max-lg:[&_tbody_tr]:gap-y-3 max-lg:[&_tbody_tr]:rounded-lg max-lg:[&_tbody_tr]:border max-lg:[&_tbody_tr]:border-border/70 max-lg:[&_tbody_tr]:bg-card max-lg:[&_tbody_tr]:p-3",
    "max-lg:[&_td]:flex max-lg:[&_td]:w-auto max-lg:[&_td]:min-w-0 max-lg:[&_td]:flex-col max-lg:[&_td]:items-start max-lg:[&_td]:gap-1.5 max-lg:[&_td]:p-0 max-lg:[&_td]:text-left max-lg:[&_td]:wrap-anywhere max-lg:[&_td>*]:max-w-full",
    "max-lg:[&_td]:before:block max-lg:[&_td]:before:text-[10px] max-lg:[&_td]:before:font-medium max-lg:[&_td]:before:uppercase max-lg:[&_td]:before:tracking-wider max-lg:[&_td]:before:text-muted-foreground max-lg:[&_td]:before:content-[attr(data-label)]",
    "max-lg:[&_td[data-label=Subject]]:order-first max-lg:[&_td[data-label=Subject]]:col-span-2 max-lg:[&_td[data-label=Type]]:col-span-2 max-lg:[&_td[data-label=Doctor]]:col-span-2 max-lg:[&_td[data-label=Actions]]:col-span-2",
    "max-lg:[&_td[data-label=Actions]>div]:w-full max-lg:[&_td[data-label=Actions]>div]:flex-wrap max-lg:[&_td[data-label=Actions]>div]:justify-start max-lg:[&_td[data-label=Actions]_button]:min-h-[38px] max-lg:[&_td_.truncate]:whitespace-normal max-lg:[&_td_.truncate]:wrap-anywhere",
    className,
  )} {...props}/>;
}
