import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { AddDoctorScreen } from "@/features/doctors/add-doctor-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Add doctor",
};

export default function NewDoctorPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.doctors}>
      <Suspense fallback={<ModernPageLoader message="Loading add doctor…" />}>
        <AddDoctorScreen />
      </Suspense>
    </RoleGate>
  );
}
