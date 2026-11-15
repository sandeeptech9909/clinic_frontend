"use client";

import { reportProblem } from "@/lib/report-problem";
import { useEffect } from "react";

/** Crashes that no screen caught still reach the developers, never the person at the desk. */
export function ProblemReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // Browser extensions and cross-origin scripts report as "Script error." with nothing useful.
      if (!event.message || event.message === "Script error.") return;
      reportProblem({ kind: "crash", message: event.message, detail: event.error instanceof Error ? event.error.stack?.split("\n").slice(0, 6).join(" | ") : undefined });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      // API refusals were already shown as a plain message where they happened.
      if (reason && typeof reason === "object" && "status" in reason) return;
      reportProblem({ kind: "crash", message: reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason).slice(0, 300) });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
