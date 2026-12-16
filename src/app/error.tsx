"use client";

import { useEffect, useState } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canReloadForUpdate, isOldVersionError, reloadForUpdate } from "@/lib/old-version";
import { reportProblem } from "@/lib/report-problem";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // The app was updated while this tab was open: fetch the new version instead of showing an error.
  const [updating] = useState(() => canReloadForUpdate(error));
  useEffect(() => {
    if (updating) return reloadForUpdate();
    // The developers get the real error; the person gets a plain sentence.
    reportProblem({ kind: "crash", message: `${error.name}: ${error.message}`, detail: [error.digest, error.stack?.split("\n").slice(0, 6).join(" | ")].filter(Boolean).join(" · ") });
  }, [error, updating]);

  if (updating) {
    return (
      <div role="status" className="flex min-h-dvh items-center justify-center px-6 text-center text-sm text-muted-foreground">
        ClinicTurn was updated. Opening the new version…
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center bg-gradient-to-b from-background via-background to-primary/[0.04]">
      <div className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive shadow-xs ring-1 ring-destructive/20">
        <AlertCircle className="size-7" />
      </div>
      <h1 className="font-sans text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground leading-relaxed">
        This screen hit a problem. Your data is safe. Try again; our team has been told.
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Button
          type="button"
          onClick={() => (isOldVersionError(error) ? reloadForUpdate() : reset())}
          className="gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-brand hover:bg-primary/90"
        >
          <RotateCcw className="size-3.5" />
          <span>Try again</span>
        </Button>
      </div>
    </div>
  );
}
