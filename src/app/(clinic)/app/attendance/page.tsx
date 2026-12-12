import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { AttendanceScreen } from "@/features/care/attendance-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Staff attendance" };

export default function Page() {
  return (
    <RoleGate allow={["owner", "receptionist", "doctor"]} permission="attendance">
      <ToolGate tool="attendance" label="Staff attendance">
        <AttendanceScreen />
      </ToolGate>
    </RoleGate>
  );
}
