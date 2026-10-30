import { RoleGate } from "@/components/shell/role-gate";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { MessagesScreen } from "@/features/messages/messages-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Messages",
};

export default function MessagesPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.messages}>
      <Suspense fallback={<ModernPageLoader message="Loading messages…" />}>
        <MessagesScreen />
      </Suspense>
    </RoleGate>
  );
}
