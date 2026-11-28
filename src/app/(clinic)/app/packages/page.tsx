"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { PackagesScreen } from "@/features/care/packages-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist"]} permission="packages">
      <ToolGate tool="packages" label="Packages">
        <PackagesScreen />
      </ToolGate>
    </RoleGate>
  );
}
