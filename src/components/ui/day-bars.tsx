"use client";

import { cn } from "@/lib/utils";

type Segment = { name: string; value: number; className: string };

/**
 * One bar per day, its parts stacked. Money comes in on a day, not between days, so bars say it
 * plainly where a smooth line would draw amounts on days that had none.
 */
export function DayBars({
  days,
  height = 220,
  every = 1,
  format,
}: {
  days: Array<{ label: string; segments: Segment[] }>;
  height?: number;
  /** Show every Nth day's label under the bars. */
  every?: number;
  format: (value: number) => string;
}) {
  const totals = days.map((day) => day.segments.reduce((sum, part) => sum + part.value, 0));
  const top = niceTop(Math.max(1, ...totals));
  const ticks = [top, top / 2, 0];
  return (
    <div className="flex gap-2" style={{ height }}>
      <div className="flex shrink-0 flex-col justify-between pb-6 text-right text-[11px] text-muted-foreground tabular-nums">
        {ticks.map((tick) => (
          <span key={tick} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">
            {compact(tick)}
          </span>
        ))}
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className={cn("block border-t", tick === 0 ? "border-border" : "border-dashed border-border/60")} />
          ))}
        </div>
        <ol className="relative flex min-h-0 flex-1 items-end gap-[3px] sm:gap-1">
          {days.map((day, index) => {
            const total = totals[index]!;
            const tip = [day.label, ...day.segments.map((part) => `${part.name}: ${format(part.value)}`)].join(" · ");
            return (
              <li key={`${day.label}-${index}`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={tip}>
                <span className="sr-only">{tip}</span>
                <span
                  className="flex w-full max-w-10 flex-col-reverse overflow-hidden rounded-t-[4px] transition-opacity group-hover:opacity-80"
                  style={{ height: `${(total / top) * 100}%`, minHeight: total > 0 ? 3 : 0 }}
                  aria-hidden="true"
                >
                  {day.segments.map((part) =>
                    part.value > 0 ? (
                      <span key={part.name} className={cn("block w-full", part.className)} style={{ height: `${(part.value / total) * 100}%` }} />
                    ) : null,
                  )}
                </span>
              </li>
            );
          })}
        </ol>
        <ol className="flex h-6 shrink-0 items-end gap-[3px] sm:gap-1" aria-hidden="true">
          {days.map((day, index) => (
            <li key={`${day.label}-${index}`} className="min-w-0 flex-1 overflow-visible text-center text-[11px] whitespace-nowrap text-muted-foreground">
              {index % every === 0 ? day.label : ""}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** A round top for the scale: 500, 1k, 2.5k, 5k… */
function niceTop(max: number) {
  const power = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= max) return step * power;
  }
  return 10 * power;
}

function compact(value: number) {
  if (value >= 100_000) return `${+(value / 100_000).toFixed(1)}L`;
  if (value >= 1000) return `${+(value / 1000).toFixed(1)}k`;
  return String(value);
}
