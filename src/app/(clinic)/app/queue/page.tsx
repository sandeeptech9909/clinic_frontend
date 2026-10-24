import { RoleGate } from "@/components/shell/role-gate";
import { QueuePageSkeleton } from "@/components/ui/modern-loader";
import { QueueScreen } from "@/features/queue/queue-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";

export const instant = false;

export default function QueuePage() {
  return (
    <RoleGate allow={ROUTE_ROLES.queue}>
      <Suspense fallback={<QueuePageSkeleton />}>
        <QueueScreen />
      </Suspense>
    </RoleGate>
  );
}
