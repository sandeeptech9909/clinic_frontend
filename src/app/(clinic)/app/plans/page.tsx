import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { PlansScreen } from "@/features/care/plans-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Treatment plans" };

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist", "doctor"]} permission="plans">
      <ToolGate tool="plans" label="Treatment plans">
        <PlansScreen />
      </ToolGate>
    </RoleGate>
  );
}
