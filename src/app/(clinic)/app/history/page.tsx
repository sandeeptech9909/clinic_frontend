import { RoleGate } from "@/components/shell/role-gate";
import { HistoryScreen } from "@/features/history/history-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Visit history",
};

export default function HistoryPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.history} permission="queue">
      <HistoryScreen />
    </RoleGate>
  );
}
