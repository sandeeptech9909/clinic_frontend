import { RoleGate } from "@/components/shell/role-gate";
import { DoctorsPageSkeleton } from "@/components/ui/modern-loader";
import { DoctorsScreen } from "@/features/doctors/doctors-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Doctors",
};

export default function DoctorsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.doctors}>
      <Suspense fallback={<DoctorsPageSkeleton />}>
        <DoctorsScreen />
      </Suspense>
    </RoleGate>
  );
}
