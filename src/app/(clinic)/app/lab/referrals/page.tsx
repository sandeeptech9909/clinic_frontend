import { RoleGate } from "@/components/shell/role-gate";
import { LabReferralsScreen } from "@/features/lab/lab-referrals-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Referrals" };

export default function LabReferralsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.lab}>
      <Suspense>
        <LabReferralsScreen />
      </Suspense>
    </RoleGate>
  );
}
