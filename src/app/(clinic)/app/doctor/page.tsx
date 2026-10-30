import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { DoctorScreen } from "@/features/doctor/doctor-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Doctor desk",
};

export default function DoctorPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.doctor}>
      <Suspense fallback={<ModernPageLoader message="Connecting consultation desk…" />}>
        <DoctorScreen />
      </Suspense>
    </RoleGate>
  );
}
