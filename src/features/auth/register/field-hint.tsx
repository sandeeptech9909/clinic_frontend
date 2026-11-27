import { Check, Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import type { FieldCheck } from "./use-availability";

/** The line under a field: a plain hint, or a live "checking / available / taken" result. */
export function FieldHint({ check, hint, taken }: { check?: FieldCheck; hint: ReactNode; taken?: ReactNode }) {
  if (check?.state === "checking") {
    return (
      <span className="flex items-center gap-1" aria-live="polite">
        <Loader2 className="size-3 animate-spin" aria-hidden /> Checking…
      </span>
    );
  }
  if (check?.state === "free") {
    return (
      <span className="flex items-center gap-1 font-medium text-success" aria-live="polite">
        <Check className="size-3" aria-hidden /> Available
      </span>
    );
  }
  if (check?.state === "taken") {
    return (
      <span className="flex flex-wrap items-center gap-1 font-medium text-destructive" aria-live="polite">
        <X className="size-3" aria-hidden /> {taken}
      </span>
    );
  }
  return <>{hint}</>;
}
