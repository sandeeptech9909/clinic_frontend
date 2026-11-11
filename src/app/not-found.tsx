import Link from "next/link";

/** Keep `/_not-found` static under cacheComponents. */
export const instant = false;

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="font-display text-xl font-bold tracking-tight">Page not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">That clinic route does not exist.</p>
      <Link href="/app" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
        Back to desk
      </Link>
    </div>
  );
}
