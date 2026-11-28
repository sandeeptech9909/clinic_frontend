import { RoleGate } from "@/components/shell/role-gate";
import { AppointmentsPageSkeleton } from "@/components/ui/modern-loader";
import { AppointmentsScreen } from "@/features/appointments/appointments-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Appointments",
};

export default function AppointmentsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.appointments} permission="queue">
      <Suspense fallback={<AppointmentsPageSkeleton />}>
        <AppointmentsScreen />
      </Suspense>
    </RoleGate>
  );
}
