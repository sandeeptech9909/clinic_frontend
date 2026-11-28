"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { RecallScreen } from "@/features/care/recall-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner"]} permission="reports">
      <RecallScreen />
    </RoleGate>
  );
}
