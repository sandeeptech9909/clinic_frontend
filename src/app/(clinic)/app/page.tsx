import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { DashboardScreen } from "@/features/dashboard/dashboard-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

export default function DashboardPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.dashboard}>
      <Suspense fallback={<ModernPageLoader message="Connecting live desk & queue feed…" />}>
        <DashboardScreen />
      </Suspense>
    </RoleGate>
  );
}
