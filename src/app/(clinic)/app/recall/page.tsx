import { RoleGate } from "@/components/shell/role-gate";
import { RecallScreen } from "@/features/care/recall-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Recall" };

export default function Page() {
  return (
    <RoleGate allow={["owner"]} permission="reports">
      <RecallScreen />
    </RoleGate>
  );
}
