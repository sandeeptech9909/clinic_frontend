import { RoleGate } from "@/components/shell/role-gate";
import { TeamPageSkeleton } from "@/components/ui/modern-loader";
import { TeamScreen } from "@/features/team/team-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reception",
};

export default function TeamPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.team}>
      <Suspense fallback={<TeamPageSkeleton />}>
        <TeamScreen />
      </Suspense>
    </RoleGate>
  );
}
