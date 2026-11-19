import { RoleGate } from "@/components/shell/role-gate";
import { LabDeskScreen } from "@/features/lab/lab-desk-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Samples" };

export default function LabDeskPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.lab}>
      <Suspense>
        <LabDeskScreen />
      </Suspense>
    </RoleGate>
  );
}
