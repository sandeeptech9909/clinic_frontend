import { RoleGate } from "@/components/shell/role-gate";
import { LabRevenueScreen } from "@/features/dental-lab/lab-revenue-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Revenue" };

export default function Page() {
  return (
    <RoleGate allow={["owner","receptionist"]}>
      <LabRevenueScreen />
    </RoleGate>
  );
}
