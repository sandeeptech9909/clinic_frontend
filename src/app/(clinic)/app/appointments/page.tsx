import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { AppointmentsScreen } from "@/features/appointments/appointments-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";

export default function AppointmentsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.appointments}>
      <Suspense fallback={<ModernPageLoader message="Loading appointment calendar & slot engine…" />}>
        <AppointmentsScreen />
      </Suspense>
    </RoleGate>
  );
}
