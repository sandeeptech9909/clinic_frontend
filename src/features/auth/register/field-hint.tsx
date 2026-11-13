import { Check, Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import type { FieldCheck } from "./use-availability";

/** The small line under a field: a plain hint, or a live "available / taken" result. */
export function FieldHint({
  id,
  check,
  hint,
  taken,
}: {
  id: string;
  check?: FieldCheck;
  hint: ReactNode;
  taken?: ReactNode;
}) {
  const base = "auth-register-hint flex items-center gap-1";
  if (check?.state === "checking") {
    return (
      <p id={id} className={base} aria-live="polite">
        <Loader2 className="size-3 animate-spin" aria-hidden /> Checking…
      </p>
    );
  }
  if (check?.state === "free") {
    return (
      <p id={id} className={`${base} text-[#0f766e]`} aria-live="polite">
        <Check className="size-3" aria-hidden /> Available
      </p>
    );
  }
  if (check?.state === "taken") {
    return (
      <p id={id} className={`${base} flex-wrap text-[#b54444]`} aria-live="polite">
        <X className="size-3" aria-hidden /> {taken}
      </p>
    );
  }
  return (
    <p id={id} className="auth-register-hint">
      {hint}
    </p>
  );
}
