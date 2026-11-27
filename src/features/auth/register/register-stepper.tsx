import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import { stepsFor, type RegisterStep } from "./register-model";

/** The signup steps as a progress bar with names; done steps get a tick. */
export function RegisterStepper({ step, withMobile = false }: { step: RegisterStep; withMobile?: boolean }) {
  const STEPS = stepsFor(withMobile);
  const current = STEPS.findIndex((item) => item.id === step);
  return (
    <div className="mt-7" role="group" aria-label={`Step ${current + 1} of ${STEPS.length}: ${STEPS[current]?.label}`}>
      <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
        {STEPS.map((item, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={item.id} aria-current={active ? "step" : undefined} className="min-w-0">
              <span className={cn("block h-1.5 rounded-full transition-colors", done || active ? "bg-primary" : "bg-border")} />
              <span className={cn("mt-2 flex items-center gap-1 truncate text-[11px] font-semibold sm:text-xs", active ? "text-primary" : done ? "text-foreground/70" : "text-muted-foreground/70")}>
                {done ? <Check className="size-3 shrink-0" strokeWidth={3} /> : <span className="tabular-nums">{index + 1}.</span>}
                <span className="truncate">{item.label}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
