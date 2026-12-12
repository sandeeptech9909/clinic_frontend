import { AuthGate } from "@/components/shell/auth-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { DentalLabShell } from "@/features/dental-lab/desk/dental-lab-shell";
import { dehydrateClinicSession } from "@/lib/server/session";
import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

export const metadata: Metadata = { title: "Dental lab" };

/** The dental lab's own desk. A clinic or a diagnostic lab never opens it. */
export default function DentalLabLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ModernPageLoader message="Opening lab desk…" />}>
      <LabSession>{children}</LabSession>
    </Suspense>
  );
}

async function LabSession({ children }: { children: ReactNode }) {
  const dehydratedState = await dehydrateClinicSession();
  return (
    <HydrationBoundary state={dehydratedState}>
      <AuthGate>
        <DentalLabShell>
          <Suspense fallback={<ModernPageLoader message="Loading…" />}>{children}</Suspense>
        </DentalLabShell>
      </AuthGate>
    </HydrationBoundary>
  );
}
