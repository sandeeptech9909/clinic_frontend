import { AuthGate } from "@/components/shell/auth-gate";
import { ClinicShell } from "@/components/shell/clinic-shell";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { dehydrateClinicSession } from "@/lib/server/session";
import { HydrationBoundary } from "@tanstack/react-query";
import type { Session } from "@/api/auth/auth.api";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

export const metadata: Metadata = {
  title: "Desk",
};

/**
 * Cookie/session work stays inside Suspense so `/app/*` can partial-prerender
 * under `cacheComponents`. Do not call `redirect()` here — AuthGate sends
 * unsigned users to `/login` on the client.
 */
export default function ClinicLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ModernPageLoader message="Opening clinic workspace…" />}>
      <ClinicSessionShell>{children}</ClinicSessionShell>
    </Suspense>
  );
}

async function ClinicSessionShell({ children }: { children: ReactNode }) {
  const dehydratedState = await dehydrateClinicSession({ doctors: true });
  // A dental lab has its own desk: never a clinic page. Inside Suspense, after the session is read.
  const session = dehydratedState.queries.find((query) => query.queryKey[0] === "session")?.state.data as Session | undefined;
  if (session?.clinic?.kind === "dental_lab") redirect("/dental-lab/dashboard");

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
