import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { InboxScreen } from "@/features/inbox/inbox-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Inbox",
};

export default function InboxPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.inbox}>
      <Suspense fallback={<ModernPageLoader message="Loading inbox…" />}>
        <InboxScreen />
      </Suspense>
    </RoleGate>
  );
}
