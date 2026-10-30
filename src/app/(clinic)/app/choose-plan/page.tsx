import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { ChoosePlanScreen } from "@/features/auth/choose-plan-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Choose plan",
};

export default function ChoosePlanPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.settings}>
      <Suspense fallback={<ModernPageLoader message="Loading plans…" />}>
        <ChoosePlanScreen />
      </Suspense>
    </RoleGate>
  );
}
