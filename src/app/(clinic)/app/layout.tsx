import { AuthGate } from "@/components/shell/auth-gate";
import { ClinicShell } from "@/components/shell/clinic-shell";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { dehydrateClinicSession, readSessionToken } from "@/lib/server/session";
import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

export const metadata: Metadata = {
  title: "Desk",
};

/**
 * Outer layout stays instant (Cache Components / PPR).
 * Cookie + session prefetch run inside Suspense so the App Shell can stream.
 * @see https://nextjs.org/docs/app/getting-started/caching
 */
export default function ClinicLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ModernPageLoader message="Opening clinic workspace…" />}>
      <ClinicSessionShell>{children}</ClinicSessionShell>
    </Suspense>
  );
}

async function ClinicSessionShell({ children }: { children: ReactNode }) {
  const token = await readSessionToken();
  if (!token) redirect("/login");

  const dehydratedState = await dehydrateClinicSession();

  return (
    <HydrationBoundary state={dehydratedState}>
      <AuthGate>
        <ClinicShell>
          <Suspense fallback={<ModernPageLoader message="Loading…" />}>{children}</Suspense>
        </ClinicShell>
      </AuthGate>
    </HydrationBoundary>
  );
}
