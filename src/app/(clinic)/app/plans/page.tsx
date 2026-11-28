"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { PlansScreen } from "@/features/care/plans-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist", "doctor"]} permission="plans">
      <ToolGate tool="plans" label="Treatment plans">
        <PlansScreen />
      </ToolGate>
    </RoleGate>
  );
}
