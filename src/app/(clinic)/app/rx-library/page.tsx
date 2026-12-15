import { RoleGate } from "@/components/shell/role-gate";
import { RxLibraryScreen } from "@/features/rx/rx-library-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Medicines & diagnoses" };

export default function RxLibraryPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.rxLibrary} permission="doctorDesk" requireRole>
      <RxLibraryScreen />
    </RoleGate>
  );
}
