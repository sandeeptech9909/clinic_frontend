import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/** The desktop table becomes labelled cards on narrow screens, retaining every cell. */
export function ResponsiveTable({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn(
    "w-full border-collapse tabular-nums max-md:block max-md:min-w-0 max-md:table-auto",
    "max-md:[&_thead]:sr-only max-md:[&_tbody]:flex max-md:[&_tbody]:flex-col max-md:[&_tbody]:gap-3 max-md:[&_tbody]:p-3",
    "max-md:[&_tbody_tr]:grid max-md:[&_tbody_tr]:grid-cols-2 max-md:[&_tbody_tr]:gap-x-4 max-md:[&_tbody_tr]:gap-y-3 max-md:[&_tbody_tr]:rounded-2xl max-md:[&_tbody_tr]:border max-md:[&_tbody_tr]:border-border/70 max-md:[&_tbody_tr]:bg-card max-md:[&_tbody_tr]:p-4",
    "max-md:[&_td]:flex max-md:[&_td]:w-auto max-md:[&_td]:min-w-0 max-md:[&_td]:flex-col max-md:[&_td]:items-start max-md:[&_td]:gap-1.5 max-md:[&_td]:p-0 max-md:[&_td]:text-left max-md:[&_td]:wrap-anywhere max-md:[&_td>*]:max-w-full",
    "max-md:[&_td]:before:block max-md:[&_td]:before:text-[10px] max-md:[&_td]:before:font-medium max-md:[&_td]:before:uppercase max-md:[&_td]:before:tracking-wider max-md:[&_td]:before:text-muted-foreground max-md:[&_td]:before:content-[attr(data-label)]",
    "max-md:[&_td[data-label=Subject]]:order-first max-md:[&_td[data-label=Subject]]:col-span-2 max-md:[&_td[data-label=Type]]:col-span-2 max-md:[&_td[data-label=Doctor]]:col-span-2 max-md:[&_td[data-label=Actions]]:col-span-2",
    "max-md:[&_td[data-label=Actions]>div]:w-full max-md:[&_td[data-label=Actions]>div]:flex-wrap max-md:[&_td[data-label=Actions]>div]:justify-start max-md:[&_td[data-label=Actions]_button]:min-h-[38px] max-md:[&_td_.truncate]:whitespace-normal max-md:[&_td_.truncate]:wrap-anywhere",
    className,
  )} {...props}/>;
}
