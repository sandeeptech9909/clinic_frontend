import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { PharmacyScreen } from "@/features/care/pharmacy-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Pharmacy stock" };

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist", "doctor"]} permission="pharmacy">
      <ToolGate tool="pharmacy" label="Pharmacy stock">
        <PharmacyScreen />
      </ToolGate>
    </RoleGate>
  );
}
