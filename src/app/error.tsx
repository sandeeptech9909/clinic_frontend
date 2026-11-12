"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center bg-gradient-to-b from-background via-background to-primary/[0.04]">
      <div className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive shadow-xs ring-1 ring-destructive/20">
        <AlertCircle className="size-7" />
      </div>
      <h1 className="font-sans text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Something Went Wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground leading-relaxed">
        {error.message || "The clinic desk hit an unexpected error. You can retry safely without losing session state."}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Button
          type="button"
          onClick={reset}
          className="gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-brand hover:bg-primary/90"
        >
          <RotateCcw className="size-3.5" />
          <span>Reload Desk</span>
        </Button>
      </div>
    </div>
  );
}
