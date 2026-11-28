import { RoleGate } from "@/components/shell/role-gate";
import { PatientsPageSkeleton } from "@/components/ui/modern-loader";
import { PatientsScreen } from "@/features/patients/patients-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Patients",
};

export default function PatientsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.patients} permission="patients">
      <Suspense fallback={<PatientsPageSkeleton />}>
        <PatientsScreen />
      </Suspense>
    </RoleGate>
  );
}
