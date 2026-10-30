"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white px-6 text-center text-zinc-900">
        <h1 className="text-xl font-bold tracking-tight">ClinicTurn could not load</h1>
        <p className="max-w-sm text-sm text-zinc-600">
          {error.message || "A critical error stopped the app shell."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Reload
        </button>
      </body>
    </html>
  );
}
