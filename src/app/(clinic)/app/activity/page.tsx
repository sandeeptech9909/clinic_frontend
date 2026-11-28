"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { ActivityScreen } from "@/features/team/activity-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner"]}>
      <ActivityScreen />
    </RoleGate>
  );
}
