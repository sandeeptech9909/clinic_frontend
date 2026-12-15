"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { canAccessRoles, type ClinicRole } from "@/lib/roles";
import { canUse, type Permission } from "@/lib/permissions";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

const emptySubscribe = () => () => {};

/**
 * Page-shaped placeholder while the session loads, so the layout does not jump from a blank
 * screen to a full page. Screen readers hear one "Loading" status instead of empty boxes.
 */
function PageSkeleton() {
  const block = "animate-pulse rounded-2xl bg-muted/70";
  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:p-6" role="status" aria-live="polite">
      <span className="sr-only">Loading desk…</span>
      <div className={`${block} h-28 w-full`} aria-hidden="true" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className={`${block} h-24`} />
        ))}
      </div>
      <div className="grid flex-1 gap-3 lg:grid-cols-2" aria-hidden="true">
        <div className={`${block} min-h-48`} />
        <div className={`${block} min-h-48`} />
      </div>
    </div>
  );
}

export function RoleGate({
  allow,
  children,
  fallbackHref = "/app",
  permission,
  requireRole = false,
}: {
  allow: readonly ClinicRole[];
  /** The owner's switch for this page. For reception and doctor logins it decides (the owner can give a page the role lacks). */
  permission?: Permission;
  requireRole?: boolean;
  children: ReactNode;
  fallbackHref?: string;
}) {
  const session = useQuery(sessionQuery);
  const router = useRouter();
  const role = session.data?.role;
  const deskLogin = role === "receptionist" || role === "doctor";
  const roleAllowed = canAccessRoles(role, allow, session.data?.soloDesk === true);
  const allowed = permission && deskLogin ? (!requireRole || roleAllowed) && canUse(session.data, permission) : roleAllowed;
  const ready = Boolean(session.data);
  // Keep SSR + first hydrate identical — session only exists in the browser cache.
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    if (!mounted || !ready || allowed) return;
    router.replace(fallbackHref);
  }, [mounted, ready, allowed, router, fallbackHref]);

  if (!mounted || !ready) return <PageSkeleton />;

  if (!allowed) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="grid size-12 place-items-center rounded-2xl border border-warning/30 bg-warning/10 text-warning">
          <ShieldAlert className="size-5" />
        </span>
        <h2 className="font-display text-xl font-semibold tracking-tight">This page is not open for you</h2>
        <p className="text-sm text-muted-foreground">Ask the clinic owner to give you access from the Reception or Doctors page.</p>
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
