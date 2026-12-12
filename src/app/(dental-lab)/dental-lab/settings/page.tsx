import { RoleGate } from "@/components/shell/role-gate";
import { LabSettingsScreen } from "@/features/dental-lab/desk/lab-settings-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <RoleGate allow={["owner"]}>
      <LabSettingsScreen />
    </RoleGate>
  );
}
