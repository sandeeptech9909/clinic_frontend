"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { AttendanceScreen } from "@/features/care/attendance-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist", "doctor"]}>
      <ToolGate tool="attendance" label="Staff attendance">
        <AttendanceScreen />
      </ToolGate>
    </RoleGate>
  );
}
