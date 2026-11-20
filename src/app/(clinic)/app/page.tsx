import { RoleGate } from "@/components/shell/role-gate";
import { DashboardPageSkeleton } from "@/components/ui/modern-loader";
import { HomeScreen } from "@/features/dashboard/home-screen";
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
      <Suspense fallback={<DashboardPageSkeleton />}>
        <HomeScreen />
      </Suspense>
    </RoleGate>
  );
}
