import { RoleGate } from "@/components/shell/role-gate";
import { LabTestsScreen } from "@/features/lab/lab-tests-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Tests" };

export default function LabTestsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.lab}>
      <Suspense>
        <LabTestsScreen />
      </Suspense>
    </RoleGate>
  );
}
