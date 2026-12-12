import { RoleGate } from "@/components/shell/role-gate";
import { LabTeamScreen } from "@/features/dental-lab/desk/lab-team-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Team" };

export default function Page() {
  return (
    <RoleGate allow={["owner"]}>
      <LabTeamScreen />
    </RoleGate>
  );
}
