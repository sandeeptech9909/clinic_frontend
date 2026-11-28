import { RoleGate } from "@/components/shell/role-gate";
import { PageSkeleton } from "@/components/ui/skeleton";
import { WalkInScreen } from "@/features/queue/walk-in-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Walk-in",
};

export default function WalkInPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.walkIn} permission="queue">
      <Suspense fallback={<PageSkeleton />}>
        <WalkInScreen />
      </Suspense>
    </RoleGate>
  );
}
