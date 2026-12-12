import { RoleGate } from "@/components/shell/role-gate";
import { ActivityScreen } from "@/features/team/activity-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Activity" };

export default function Page() {
  return (
    <RoleGate allow={["owner"]}>
      <ActivityScreen />
    </RoleGate>
  );
}
