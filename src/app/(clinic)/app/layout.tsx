import { AuthGate } from "@/components/shell/auth-gate";
import { ClinicShell } from "@/components/shell/clinic-shell";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { Suspense, type ReactNode } from "react";

export default function ClinicLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ModernPageLoader />}>
      <AuthGate>
        <ClinicShell>
          <Suspense fallback={<ModernPageLoader />}>{children}</Suspense>
        </ClinicShell>
      </AuthGate>
    </Suspense>
  );
}
