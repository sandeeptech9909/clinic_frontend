import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { PatientsScreen } from "@/features/patients/patients-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Patients",
};

export default function PatientsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.patients}>
      <Suspense fallback={<ModernPageLoader message="Loading patient records & privacy vault…" />}>
        <PatientsScreen />
      </Suspense>
    </RoleGate>
  );
}
