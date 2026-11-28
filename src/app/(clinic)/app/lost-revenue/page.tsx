"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { LostRevenueScreen } from "@/features/care/lost-revenue-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner"]} permission="reports">
      <LostRevenueScreen />
    </RoleGate>
  );
}
