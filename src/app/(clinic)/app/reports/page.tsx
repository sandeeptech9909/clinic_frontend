import { RoleGate } from "@/components/shell/role-gate";
import { ReportsScreen } from "@/features/reports/reports-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.reports} permission="reports">
      <Suspense>
        <ReportsScreen />
      </Suspense>
    </RoleGate>
  );
}
