"use client";

import { useEffect, useState } from "react";
import { canReloadForUpdate, reloadForUpdate } from "@/lib/old-version";
import { reportProblem } from "@/lib/report-problem";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  // The app was updated while this tab was open: fetch the new version instead of showing an error.
  const [updating] = useState(() => canReloadForUpdate(error));
  useEffect(() => {
    if (updating) return reloadForUpdate();
    reportProblem({ kind: "crash", message: `${error.name}: ${error.message}`, detail: error.digest });
  }, [error, updating]);
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white px-6 text-center text-zinc-900">
        <h1 className="text-xl font-bold tracking-tight">ClinicTurn could not load</h1>
        <p className="max-w-sm text-sm text-zinc-600">
          Please reload the page. If it happens again, our team has already been told.
        </p>
        <button
          type="button"
          onClick={() => reloadForUpdate()}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          Reload
        </button>
      </body>
    </html>
  );
}
