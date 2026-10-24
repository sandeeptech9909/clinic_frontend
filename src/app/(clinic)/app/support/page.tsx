import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { SupportScreen } from "@/features/support/support-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";

export default function SupportPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.support}>
      <Suspense fallback={<ModernPageLoader message="Loading support…" />}>
        <SupportScreen />
      </Suspense>
    </RoleGate>
  );
}
