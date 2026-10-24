"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { canAccessRoles, type ClinicRole } from "@/lib/roles";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

const emptySubscribe = () => () => {};

export function RoleGate({
  allow,
  children,
  fallbackHref = "/app",
}: {
  allow: readonly ClinicRole[];
  children: ReactNode;
  fallbackHref?: string;
}) {
  const session = useQuery(sessionQuery);
  const router = useRouter();
  const role = session.data?.role;
  const allowed = canAccessRoles(role, allow);
  const ready = Boolean(session.data);
  // Keep SSR + first hydrate identical — session only exists in the browser cache.
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    if (!mounted || !ready || allowed) return;
    router.replace(fallbackHref);
  }, [mounted, ready, allowed, router, fallbackHref]);

  if (!mounted || !ready) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading desk access…
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="grid size-12 place-items-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
          <ShieldAlert className="size-5" />
        </span>
        <h2 className="font-display text-xl font-semibold tracking-tight">Page not available for your role</h2>
        <p className="text-sm text-muted-foreground">
          Your account ({role ?? "staff"}) cannot open this page. Go back to the desk home.
        </p>
        <Link
          href={fallbackHref}
          className="mt-1 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
